import { rename } from "./domain/project.js";
import { Session } from "./session.js";
import { storage, storageError, encodeBackup, decodeBackup, MAX_BACKUP_BYTES } from "./storage.js";
import { decide } from "./placementEditor.js";

const $ = selector => document.querySelector(selector);
const lastKey = "sfp.current-project";
const confirmAction = (title,lines,action) => new Promise(resolve =>
    decide(title,lines,action,()=>resolve(true),()=>resolve(false)));

function remember(id) {
    try {
        if (id) sessionStorage.setItem(lastKey,id);
        else sessionStorage.removeItem(lastKey);
    } catch { /* The tab hint is optional. Project data lives in IndexedDB. */ }
}

async function initial(blank) {
    let id;
    try { id = sessionStorage.getItem(lastKey); } catch { /* use latest valid record */ }
    try {
        if (!id) {
            const list = await storage.list();
            if (list.damaged) throw Error("읽지 못한 저장본이 있습니다. 프로젝트 목록을 확인하세요.");
            id = list.rows[0]?.id;
        }
        if (id) {
            const row = await storage.get(id);
            if (!row) throw Error("기존 저장본을 찾지 못했습니다. 프로젝트 목록을 확인하세요.");
            return row;
        }
    } catch (error) {
        return {project:blank(),revision:null,warning:storageError(error)};
    }
    return {project:blank(),revision:null};
}

export async function projectPanel(blank,render,cancelGesture,hasDraft) {
    const first = await initial(blank);
    let session = new Session(first.project,first.revision,storage,first.photos);
    if (first.revision) remember(first.project.id);
    let warning = first.warning;
    let touched = false, timer;
    const dialog = $("#projects");
    const list = $("#project-list");
    const input = $("#project-name");
    const error = $("#project-error");
    const status = $("#save-state");
    const undo = $("#undo");
    const redo = $("#redo");

    function refresh() {
        $("#current-name").textContent = session.project.name;
        $("#stage-name").textContent = session.project.name;
        undo.disabled = !session.canUndo;
        redo.disabled = !session.canRedo;
        $("#save").disabled = !!session.pending;
        status.dataset.mode = session.pending ? "saving" : warning ? "error" :
            session.dirty ? "dirty" : "saved";
        status.textContent = session.pending ? "저장 중…" : warning ? "저장 확인 필요" :
            session.dirty ? (touched ? "저장 대기 중" : "새 프로젝트") : "이 브라우저에 저장됨";
        $("#save").textContent = warning && !session.pending ? "재시도" : "저장";
        $("#storage-note").textContent = warning ? warning+" 프로젝트 메뉴에서 JSON으로 백업할 수 있습니다." : "확정한 변경은 이 브라우저에 자동 저장됩니다. 프로젝트 메뉴에서 JSON 백업을 내려받을 수 있습니다.";
        $("#storage-note").classList.toggle("error",!!warning);
    }

    async function save() {
        clearTimeout(timer);
        const active = session;
        const pending = active.save();
        refresh();
        try {
            await pending;
            if (active !== session) return false;
            remember(active.project.id);
            warning = "";
            return true;
        } catch (e) {
            warning = storageError(e);
            return false;
        } finally {
            refresh();
        }
    }

    function schedule() {
        clearTimeout(timer);
        if (session.dirty && touched && !session.pending) timer = setTimeout(save,600);
    }

    function change(operation) {
        if (!operation()) return;
        touched = true;
        render(session.project,false);
        refresh();
        schedule();
    }

    function travel(direction) {
        cancelGesture();
        change(()=>session[direction]());
    }

    undo.onclick = () => travel("undo");
    redo.onclick = () => travel("redo");
    $("#save").onclick = save;
    window.addEventListener("keydown",event => {
        if (document.querySelector('#app.viewing') || !event.ctrlKey || event.altKey || event.key.toLowerCase() !== "z" ||
            event.isComposing || event.target.isContentEditable ||
            event.target.closest?.("input,textarea,select") || $("dialog[open]")) return;
        event.preventDefault();
        travel(event.shiftKey ? "redo" : "undo");
    });
    window.addEventListener("beforeunload",event => {
        if (session.pending || (touched && session.dirty)) {
            event.preventDefault();
            event.returnValue = true;
        }
    });
    document.addEventListener("visibilitychange",() => {
        if (document.hidden && !dialog.open && touched && session.dirty && !warning) save();
    });

    function activate(project,revision,photos) {
        clearTimeout(timer);
        session = new Session(project,revision,storage,photos);
        touched = false;
        warning = "";
        remember(revision ? project.id : null);
        render(project,true);
        refresh();
        dialog.close();
    }

    // Never change sessions until the destination has been validated and any write has committed.
    async function canLeave() {
        if (hasDraft() && !await confirmAction("작성 중인 입력이 있습니다",
            ["적용 전인 장식장 설정과 배치 미리보기는 저장되지 않습니다."],"입력 버리고 계속")) return false;
        if (!touched || !session.dirty || await save()) return true;
        return confirmAction("저장하지 않고 전환할까요?",
            [warning,"계속하면 현재 탭에서 저장하지 못한 변경이 사라집니다. 취소 후 JSON으로 백업할 수 있습니다."],
            "변경 버리고 계속");
    }

    async function run(task) {
        if (dialog.dataset.busy) return;
        dialog.dataset.busy = "true";
        $("#project-actions").inert = true;
        error.textContent = "";
        clearTimeout(timer);
        try {
            if (session.pending) await save();
            await task();
        } catch (e) {
            error.textContent = storageError(e);
        } finally {
            delete dialog.dataset.busy;
            $("#project-actions").inert = false;
            if (!dialog.open && !warning) schedule();
        }
    }

    async function openSaved(id) {
        if (!await canLeave()) return;
        const row = await storage.get(id);
        if (!row) throw Error("저장본이 삭제되었습니다. 목록을 다시 여세요.");
        activate(row.project,row.revision,row.photos);
    }

    async function remove(row) {
        const current = row.id === session.project.id;
        const lines = [row.name + " · 이 기기의 저장본을 삭제합니다. 이 작업은 실행 취소할 수 없습니다."];
        if (current && (session.dirty || hasDraft())) lines.push("현재 저장하지 않은 변경도 사라집니다.");
        if (!await confirmAction("프로젝트를 삭제할까요?",lines,"프로젝트 삭제")) return;
        await storage.remove(row.id,current ? session.revision : row.revision);
        if (current) activate(blank(),null);
        else await showList();
    }

    async function showList() {
        list.replaceChildren();
        const {rows,damaged} = await storage.list();
        if (damaged) error.textContent = "손상되었거나 지원하지 않는 기록 " + damaged + "건을 원본 그대로 보존했습니다.";
        if (!rows.length) list.textContent = "열 수 있는 저장본이 없습니다.";
        for (const row of rows) {
            const li = document.createElement("li");
            const open = document.createElement("button");
            open.className = "open-project";
            const name = document.createElement("strong");
            name.textContent = row.name;
            const meta = document.createElement("span");
            meta.textContent = (row.id === session.project.id ? "현재 · 다시 열기 · " : "") +
                new Date(row.updatedAt).toLocaleString("ko-KR");
            open.append(name,meta);
            open.onclick = () => run(()=>openSaved(row.id));
            const del = document.createElement("button");
            del.className = "delete-project";
            del.textContent = "삭제";
            del.onclick = () => run(()=>remove(row));
            li.append(open,del);
            list.append(li);
        }
    }

    $("#manage").onclick = () => {
        cancelGesture();
        input.value = session.project.name;
        dialog.showModal();
        run(async () => {
            if (touched && session.dirty && !warning) await save();
            await showList();
        });
    };
    dialog.oncancel = event => { if (dialog.dataset.busy) event.preventDefault(); };
    dialog.onclose = () => { if (!warning) schedule(); };
    $("#close-projects").onclick = () => dialog.close();
    $("#rename").onclick = () => run(() => {
        const next = rename(session.project,input.value);
        change(()=>session.commit(next));
        dialog.close();
    });
    $("#create").onclick = () => run(async () => {
        const project = rename(blank(),input.value);
        if (!await canLeave()) return;
        activate(project,await storage.put(project,null));
    });

    $("#export").onclick = () => run(async () => {
        const url = URL.createObjectURL(new Blob([await encodeBackup(session)],{type:"application/json"}));
        const link = document.createElement("a");
        link.href = url;
        link.download = "smart-figure-planner.json";
        link.click();
        setTimeout(()=>URL.revokeObjectURL(url),30000);
    });
    $("#import").onclick = () => $("#backup").click();
    $("#backup").onchange = event => {
        const file = event.target.files[0];
        event.target.value = "";
        if (!file) return;
        run(async () => {
            if (file.size > MAX_BACKUP_BYTES) throw Error("38 MiB 이하의 JSON 파일을 선택하세요.");
            let json;
            try { json = new TextDecoder("utf-8",{fatal:true}).decode(await file.arrayBuffer()); }
            catch { throw Error("UTF-8 JSON 파일을 읽을 수 없습니다."); }
            const {project,photos} = await decodeBackup(json);
            if (!await canLeave()) return;
            const existing = await storage.get(project.id);
            if (existing && !await confirmAction("기존 프로젝트를 교체할까요?",
                [existing.project.name + " → " + project.name,
                    "동일한 ID의 저장본이 교체됩니다. 실행 취소할 수 없습니다."],"저장본 교체")) return;
            const revision = await storage.put(project,existing?.revision ?? null,photos);
            activate(project,revision,photos);
        });
    };
    refresh();
    return {
        project:session.project,
        get photos() { return session.photos; },
        commit(next,photos) {
            change(()=>session.commit(next,photos));
        }
    };
}
