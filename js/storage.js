import { serialize, validate } from "./domain/project.js";
import { validatePhotos, exportPhotos, importPhotos, photoRecords, readPhotoRecords } from "./photos.js";

export const MAX_BYTES = 4 * 1024 * 1024;
export const MAX_BACKUP_BYTES = 38 * 1024 * 1024;
const database = "smart-figure-planner";
const table = "projects";
const encoder = new TextEncoder();

function checkBytes(json) {
    if (typeof json !== "string" || json.length > MAX_BYTES || encoder.encode(json).length > MAX_BYTES)
        throw Error("백업은 4 MiB 이하의 JSON이어야 합니다.");
}

// Bound work before reference validation, pairwise spatial checks and mesh creation.
function checkLimits(p) {
    for (const [key,limit] of Object.entries({products:1000,collectibles:1000,units:20000,placements:500})) {
        if (!Array.isArray(p?.[key]) || p[key].length > limit)
            throw Error("프로젝트 목록 형식 또는 수량 제한을 확인하세요.");
        for (const entry of p[key]) {
            if (typeof entry?.id !== "string" || entry.id.length > 160)
                throw Error("목록 식별자가 올바르지 않습니다.");
        }
    }
    if (typeof p.id !== "string" || p.id.length > 160 ||
        typeof p.cabinet?.id !== "string" || p.cabinet.id.length > 160)
        throw Error("프로젝트 또는 장식장 식별자가 올바르지 않습니다.");
}

export function encode(project) {
    checkLimits(project);
    const json = serialize(project);
    checkBytes(json);
    return json;
}

export function decode(json) {
    checkBytes(json);
    let data;
    try { data = JSON.parse(json); }
    catch { throw Error("JSON 파일을 읽을 수 없습니다."); }
    checkLimits(data);
    return validate(data);
}

export async function encodeBackup({project,json,photos}) {
    if (!photos.size) return json;
    return JSON.stringify({backupVersion:1,project,photos:await exportPhotos(photos)});
}

export async function decodeBackup(json) {
    if (json.length > MAX_BACKUP_BYTES) throw Error("백업 파일이 너무 큽니다.");
    let data;
    try { data = JSON.parse(json); }
    catch { throw Error("JSON 파일을 읽을 수 없습니다."); }
    if (data?.backupVersion !== 1) return {project:decode(json),photos:new Map()};
    if (Object.keys(data).length !== 3) throw Error("백업 형식을 확인하세요.");
    const project = decode(JSON.stringify(data.project));
    return {project,photos:await importPhotos(project,data.photos)};
}

export function readRecord(row, id) {
    const version = row?.recordVersion;
    const images = version === 2 || version === 3;
    if ((!images && version !== 1) || Object.keys(row).length !== (images ? 6 : 5) || row.id !== id ||
        typeof row.revision !== "string" || !row.revision.trim() || row.revision.length > 160 ||
        !Number.isSafeInteger(row.updatedAt) || row.updatedAt < 0 || row.updatedAt > 8640000000000000)
        throw Error("지원하지 않거나 손상된 저장 기록입니다.");
    const project = decode(row.json);
    if (project.id !== id) throw Error("저장된 프로젝트 ID가 일치하지 않습니다.");
    const photos = version === 3 ? readPhotoRecords(project,row.photos) :
        images ? validatePhotos(project,row.photos) : new Map();
    if (images && !photos.size) throw Error("사진 목록이 누락됐습니다.");
    return { project, photos, revision:row.revision, updatedAt:row.updatedAt };
}

export function checkRevision(actual, expected) {
    if (actual !== expected)
        throw Error("다른 탭의 변경 또는 삭제가 감지됐습니다. JSON을 내려받고 저장본을 다시 여세요.");
}

export function storageError(error) {
    if (error?.name === "QuotaExceededError") return "저장 공간 부족 · JSON으로 백업하세요.";
    if (error?.name === "VersionError") return "더 최신 버전의 저장소입니다. 기존 기록을 유지합니다.";
    if (error?.name === "Error") return error.message;
    return "브라우저 저장소를 사용할 수 없습니다. JSON으로 백업하세요.";
}

function openDatabase() {
    return new Promise((resolve,reject) => {
        const request = indexedDB.open(database,1);
        let blocked = false;
        request.onupgradeneeded = event => {
            if (event.oldVersion === 0) request.result.createObjectStore(table,{keyPath:"id"});
        };
        request.onerror = () => reject(request.error);
        request.onblocked = () => {
            blocked = true;
            reject(Error("다른 탭에서 저장소를 사용 중입니다. 잠시 후 다시 시도하세요."));
        };
        request.onsuccess = () => {
            const db = request.result;
            db.onversionchange = () => db.close();
            if (blocked) db.close();
            else resolve(db);
        };
    });
}

// The request can succeed and the containing transaction still abort (e.g. quota).
async function transact(mode, operation) {
    const db = await openDatabase();
    try {
        return await new Promise((resolve,reject) => {
            const tx = db.transaction(table,mode);
            let result, failure;
            tx.oncomplete = () => resolve(result);
            tx.onerror = event => { failure ??= event.target.error; };
            tx.onabort = () => reject(failure ?? tx.error ?? Error("저장 작업이 중단되었습니다."));
            const guarded = fn => event => {
                try { fn(event.target.result); }
                catch (error) {
                    failure = error;
                    tx.abort();
                }
            };
            operation(tx.objectStore(table),guarded,value => { result = value; });
        });
    } finally {
        db.close();
    }
}

function write(id, expected, json, photos) {
    return transact("readwrite",(store,guard,done) => {
        store.get(id).onsuccess = guard(row => {
            const existing = row === undefined ? null : readRecord(row,id);
            checkRevision(existing?.revision ?? null,expected);
            if (json === undefined) {
                if (!existing) throw Error("삭제할 저장본이 없습니다.");
                store.delete(id);
                return;
            }
            // A fresh token also disambiguates deleting and re-importing the same ID.
            const revision = crypto.randomUUID();
            // One atomic row keeps the revision, photo bytes and layout in sync.
            const next = {id,recordVersion:1,revision,updatedAt:Date.now(),json};
            store.put(photos.size ? {...next,recordVersion:3,photos} : next);
            done(revision);
        });
    });
}

export const storage = {
    async put(project,expected,photos=new Map()) {
        const json = encode(project);
        const records = await photoRecords(project,photos);
        return write(project.id,expected,json,records);
    },
    remove(id,expected) { return write(id,expected); },
    get(id) {
        return transact("readonly",(store,guard,done) => {
            store.get(id).onsuccess = guard(row => done(row === undefined ? null : readRecord(row,id)));
        });
    },
    list() {
        return transact("readonly",(store,guard,done) => {
            const rows = [];
            let damaged = 0;
            store.openCursor().onsuccess = guard(cursor => {
                if (!cursor) return done({ rows:rows.sort((a,b)=>b.updatedAt-a.updatedAt), damaged });
                try {
                    const {project,revision,updatedAt}=readRecord(cursor.value,cursor.primaryKey);
                    rows.push({id:project.id,name:project.name,revision,updatedAt});
                } catch { damaged++; }
                cursor.continue();
            });
        });
    }
};
