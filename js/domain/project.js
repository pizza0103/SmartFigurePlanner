import { inspect, feedback, displayGeometry } from "./spatial.js";
import { cabinetGeometry } from "./cabinet.js";

export const axes = ["width", "height", "depth"];
export const categories = ["figure", "gashapon", "acrylic", "keyring", "custom"];
export const sources = ["measured", "manufacturer", "seller", "estimated"];
const newId = () => crypto.randomUUID();

function check(condition, message) {
    if (!condition) throw Error(message);
}

function label(value) {
    check(typeof value === "string" && value.trim().length && value.length <= 100, "이름을 1~100자로 입력하세요.");
    return value.trim();
}

function count(value) {
    check(Number.isInteger(value) && value >= 1 && value <= 9999, "수량은 1~9,999 사이의 정수로 입력하세요.");
    return value;
}

export function dimension(valueMm, source = "unknown") {
    if (valueMm === null) check(source === "unknown", "미상 치수의 출처를 확인하세요.");
    else {
        check(Number.isSafeInteger(valueMm) && valueMm > 0, "치수는 양의 정수로 입력하거나 비워 두세요.");
        check(sources.includes(source), "입력한 치수의 출처를 선택하세요.");
    }
    return { valueMm, source };
}

// Reject extra keys instead of serializing renderer data by accident.
function record(value, keys) {
    check(value && Object.getPrototypeOf(value) === Object.prototype &&
        Object.keys(value).length === keys.length && keys.every(k => Object.hasOwn(value, k)),
        "프로젝트 필드가 올바르지 않습니다.");
}

export function validate(project) {
    const display = project.schemaVersion === 2;
    record(project, ["schemaVersion", "id", "name", "cabinet", "products", "collectibles", "units", "placements",
        ...(display ? ["accessories"] : [])]);
    check(display || project.schemaVersion === 1, "지원하지 않는 프로젝트 버전입니다.");
    label(project.name);
    const { cabinet, products, collectibles, units, placements } = project;
    record(cabinet, ["id", "type", "modules", "levels", "widthMm", "heightMm", "depthMm", "panelMm", "shelfMm",
        ...(display && Object.hasOwn(cabinet,"color") ? ["color"] : [])]);
    check(display ? Array.isArray(project.accessories) : cabinet.type !== "desktop","전시 프로젝트 형식을 확인하세요.");
    check([products, collectibles, units, placements].every(Array.isArray), "프로젝트 목록이 올바르지 않습니다.");
    const geometry = displayGeometry(project);
    const { surfaces } = geometry;
    const seen = new Set();
    for (const { id } of [project, cabinet, ...products, ...collectibles, ...units, ...placements, ...(project.accessories ?? []), ...surfaces]) {
        check(typeof id === "string" && id.trim() && !seen.has(id), "식별자가 없거나 중복되었습니다.");
        seen.add(id);
    }
    const productIds = new Set(products.map(product => {
        record(product, ["id", "name"]);
        label(product.name);
        return product.id;
    }));
    const items = new Map(collectibles.map(c => [c.id, c]));
    const unitOwners = new Map();
    const counts = new Map();
    for (const unit of units) {
        record(unit, ["id", "collectibleId"]);
        check(items.has(unit.collectibleId), "수집품과 연결되지 않은 개체입니다.");
        unitOwners.set(unit.id, items.get(unit.collectibleId));
        counts.set(unit.collectibleId, (counts.get(unit.collectibleId) ?? 0) + 1);
    }
    for (const c of collectibles) {
        record(c, ["id", "name", "category", "status", "productId", "quantity", "dimensions"]);
        record(c.dimensions, axes);
        label(c.name);
        check(categories.includes(c.category) && ["owned", "wishlist"].includes(c.status), "분류와 보유 상태를 확인하세요.");
        check(c.productId === null || productIds.has(c.productId), "제품 참조를 확인하세요.");
        check(count(c.quantity) === counts.get(c.id), "수량과 개체 수가 일치하지 않습니다.");
        for (const axis of axes) {
            record(c.dimensions[axis], ["valueMm", "source"]);
            const { valueMm, source } = c.dimensions[axis];
            check(typeof source === "string", "치수 출처가 없습니다.");
            dimension(valueMm, source);
        }
    }
    const placed = new Set();
    for (const placement of placements) {
        const keys = ["id","unitId","surfaceId","positionMm","rotationDeg"];
        if (Object.hasOwn(placement, "virtual")) keys.push("virtual");
        if (Object.hasOwn(placement, "overlapWith")) keys.push("overlapWith");
        record(placement, keys);
        const { unitId, surfaceId, positionMm, rotationDeg } = placement;
        record(positionMm, ["x", "y", "z"]);
        const surface = surfaces.find(s => s.id === surfaceId);
        const item = unitOwners.get(unitId);
        check(item && (placement.virtual ?? false) === (item.status === "wishlist") &&
            (placement.virtual === undefined || typeof placement.virtual === "boolean") && !placed.has(unitId),
            "배치된 개체의 참조, 보유 상태 또는 중복을 확인하세요.");
        check(surface && [positionMm.x, positionMm.y, positionMm.z].every(Number.isSafeInteger), "지지면 또는 좌표가 유효하지 않습니다.");
        check(Number.isFinite(rotationDeg) && rotationDeg >= 0 && rotationDeg < 360, "회전값을 확인하세요.");
        placed.add(unitId);
    }
    for (const result of inspect(project,geometry)) {
        check(!["outside","unsupported"].includes(result.state), feedback(result));
        const { overlapWith: accepted = [] } = result.placement;
        check(Array.isArray(accepted) && accepted.length === result.overlaps.length &&
            result.overlaps.every(id => accepted.includes(id)), "겹침 확인이 필요합니다.");
    }
    return project;
}

// Keep v1 snapshots unchanged until a display feature is used.
function withCabinet(project, spec) {
    const cabinet = {...spec,id:project.cabinet?.id ?? newId()};
    if (project.schemaVersion===2 || spec.type==="desktop" || Object.hasOwn(spec,"color"))
        return {...project,cabinet,schemaVersion:2,accessories:project.accessories ?? []};
    return {...project,cabinet};
}

export function createProject(name, spec) {
    return validate(withCabinet({ schemaVersion: 1, id: newId(), name: label(name),
        products: [], collectibles: [], units: [], placements: [] },spec));
}

export function setAccessory(project,input) {
    const list = project.accessories ?? [];
    if (input.id) check(list.some(a=>a.id===input.id),"전시 용품을 찾을 수 없습니다.");
    const accessories = input.id ? list.map(a=>a.id===input.id ? {...input} : a)
        : [...list,{...input,id:newId()}];
    return validate({...project,schemaVersion:2,accessories});
}

export function removeAccessory(project,id) {
    const {surfaces} = displayGeometry(project);
    check(project.accessories?.some(a=>a.id===id),"전시 용품을 찾을 수 없습니다.");
    const supports = new Set(surfaces.filter(s=>s.accessoryId===id).map(s=>s.id));
    check(!project.placements.some(p=>supports.has(p.surfaceId)),"용품 위의 수집품 배치를 먼저 해제하세요.");
    return validate({...project,accessories:project.accessories.filter(a=>a.id!==id)});
}

export function changeCabinet(project, spec) {
    return reviewCabinet(project, spec).apply();
}

function upsert(project, previous, input) {
    const id = previous?.id ?? newId();
    const quantity = count(input.quantity);
    const dimensions = Object.fromEntries(axes.map(axis => {
        const { valueMm, source } = input.dimensions[axis];
        return [axis, dimension(valueMm, source)];
    }));
    const item = { id, name: label(input.name), category: input.category, status: input.status,
        productId: previous ? previous.productId : input.productId ?? null, quantity, dimensions };
    const collectibles = previous ? project.collectibles.map(c => c.id === id ? item : c)
        : [...project.collectibles, item];
    const old = project.units.filter(u => u.collectibleId === id);
    const kept = old.slice(0, quantity);
    while (kept.length < quantity) kept.push({ id: newId(), collectibleId: id });
    const units = [...project.units.filter(u => u.collectibleId !== id), ...kept];
    return { ...project, collectibles, units };
}

export function register(project, input) {
    return validate(upsert(project, null, input));
}

export function edit(project, id, input) {
    return reviewEdit(project, id, input).apply();
}

export function reviewEdit(project, id, input) {
    const previous = project.collectibles.find(item => item.id === id);
    check(previous, "수집품을 찾을 수 없습니다.");
    return reviewChange(project, upsert(project, previous, input), id);
}

export function rename(project, name) {
    return validate({ ...project, name: label(name) });
}

export function reviewDelete(project, id) {
    check(project.collectibles.some(c => c.id === id), "수집품을 찾을 수 없습니다.");
    const next = { ...project,
        collectibles: project.collectibles.filter(c => c.id !== id),
        units: project.units.filter(u => u.collectibleId !== id) };
    const plan = reviewChange(project, next, id);
    return { ...plan, apply(options) {
        check(options?.confirm === true, "수집품 삭제를 확인하세요.");
        return plan.apply(options);
    }};
}

export function filterCollection(project, { query = "", category, status, display } = {}) {
    const term = query.trim().toLowerCase();
    const placed = new Set(project.placements.map(p => p.unitId));
    const counts = new Map();
    for (const u of project.units) {
        if (placed.has(u.id)) counts.set(u.collectibleId,(counts.get(u.collectibleId) ?? 0)+1);
    }
    return project.collectibles.filter(c => {
        const n = counts.get(c.id) ?? 0;
        return (!category || c.category === category) && (!status || c.status === status)
            && c.name.toLowerCase().includes(term)
            && (display !== "placed" || n > 0) && (display !== "unplaced" || n < c.quantity);
    });
}

export const serialize = project => JSON.stringify(validate(project));
export const deserialize = json => validate(JSON.parse(json));

// Rebuild pair acknowledgements after a confirmed overlap or removal, never on unreviewed edits.
function reconcile(project) {
    const placements = inspect(project).map(({ placement, overlaps }) => {
        const { overlapWith, ...rest } = placement;
        return overlaps.length ? { ...rest, overlapWith: overlaps } : rest;
    });
    return validate({ ...project, placements });
}

export function reviewCabinet(project, spec) {
    return reviewChange(project,withCabinet(project,spec));
}

function reviewChange(project, next, editedId) {
    const units = new Map(next.units.map(u => [u.id,u.collectibleId]));
    const items = new Map(next.collectibles.map(c => [c.id,c]));
    const previous = inspect(project);
    const candidates = [];
    const affected = [];
    const removals = [];
    const changed = new Set();
    const cabinetChanged = !editedId && Object.keys(project.cabinet).some(k => next.cabinet[k] !== project.cabinet[k]);
    for (const { item, placement, surface } of previous) {
        const replacement = items.get(units.get(placement.unitId));
        if (!replacement || (replacement.category === "keyring") !== !!surface.hook ||
            (surface.hook && replacement.dimensions.height.valueMm === null)) {
            affected.push({ placement, item, reason: !replacement ? (items.has(item.id) ? "수량 감소" : "수집품 삭제") : "걸이 방식 또는 높이 변경" });
            removals.push(placement.id);
            continue;
        }
        if (editedId === item.id || cabinetChanged) changed.add(placement.id);
        const virtual = replacement.status === "wishlist";
        let candidate = virtual === !!placement.virtual ? placement : { ...placement, virtual };
        if (surface.hook && editedId===item.id) {
            const y = surface.yMm-replacement.dimensions.height.valueMm;
            candidate = {...candidate,positionMm:{...placement.positionMm,y}};
        }
        candidates.push(candidate);
    }
    const results = inspect({ ...next, placements: candidates });
    for (const result of results) {
        const { placement, item, state, overlaps } = result;
        if (!changed.has(placement.id)) continue;
        const invalid = ["unsupported","outside"].includes(state) ||
            overlaps.some(id => !placement.overlapWith?.includes(id));
        if (invalid) removals.push(placement.id);
        affected.push({ placement, item, reason: feedback(result) });
    }
    const retained = candidates.filter(p => !removals.includes(p.id));
    const final = inspect({ ...next, placements: retained });
    const prior = new Map(previous.map(r => [r.placement.id,r]));
    for (const result of final) {
        const { placement, item } = result;
        const old = prior.get(placement.id);
        if (!changed.has(placement.id) && old.state === result.state && old.overlaps.length === result.overlaps.length)
            continue;
        const entry = affected.find(a => a.placement.id === placement.id);
        const transition = old.item.status === item.status ? "" :
            (placement.virtual ? "보유 → 구매 예정(가상) · " : "구매 예정 → 보유 · ");
        const reason = transition + feedback(result);
        if (entry) entry.reason = reason;
        else affected.push({ placement, item, reason });
    }
    const surfaces = cabinetGeometry(project.cabinet).surfaces;
    for (const entry of affected) {
        const { placement, item } = entry;
        const old = prior.get(placement.id);
        entry.shelf = 1 + surfaces.findIndex(s => s.id === old.shelf.id);
        entry.ordinal = 1 + project.units.filter(u => u.collectibleId === item.id).findIndex(u => u.id === placement.unitId);
    }
    return {
        affected, removals,
        apply({ removeAffected = false, confirm = false } = {}) {
            check(!removals.length || removeAffected === true, "호환되지 않는 배치를 먼저 확인하세요.");
            const ownershipChanged = candidates.some(p => {
                const old = project.placements.find(o => o.id === p.id);
                return !!p.virtual !== !!old.virtual;
            });
            check(!ownershipChanged || confirm === true, "보유 상태 변경을 확인하세요.");
            return reconcile({ ...next, placements: retained });
        }
    };
}

function findPlacement(project, id) {
    const p = project.placements.find(p => p.id === id);
    check(p, "배치를 찾을 수 없습니다.");
    return p;
}

// A preview is transient. Commands re-evaluate against the current project before committing.
export function previewPlacement(project, unitId, target) {
    const old = project.placements.find(p => p.unitId === unitId);
    const unit = project.units.find(u => u.id === unitId);
    const item = project.collectibles.find(c => c.id === unit?.collectibleId);
    check(item, "배치할 수 없는 개체입니다.");
    const { surfaceId, x, z, rotationDeg = old?.rotationDeg ?? 0 } = target;
    check([x,z].every(Number.isSafeInteger), "X와 Z를 정수 mm로 입력하세요.");
    check(Number.isFinite(rotationDeg) && rotationDeg >= 0 && rotationDeg < 360, "회전은 0° 이상 360° 미만입니다.");
    const geometry = displayGeometry(project);
    const surface = geometry.surfaces.find(s => s.id === surfaceId);
    check(surface, "선반을 찾을 수 없습니다.");
    check(!!surface.hook === (item.category==="keyring"),"키링은 걸이점에만 배치할 수 있습니다.");
    const height = item.dimensions.height.valueMm;
    check(!surface.hook || height!==null,"키링의 고리 포함 높이를 입력하세요.");
    const placement = { id: old?.id ?? newId(), unitId, surfaceId, rotationDeg,
        positionMm: { x, y:surface.hook ? surface.yMm-height : surface.yMm, z }, virtual: item.status === "wishlist" };
    const placements = [...project.placements.filter(p => p !== old), placement];
    return inspect({ ...project, placements },geometry).at(-1);
}

function commitPlacement(project, unitId, target, { allowOverlap = false } = {}) {
    const result = previewPlacement(project, unitId, target);
    check(!["outside","unsupported"].includes(result.state), feedback(result));
    check(!result.overlaps.length || allowOverlap === true, "다른 배치와 겹칩니다. 명시적으로 확인하세요.");
    const placements = project.placements.filter(p => p.unitId !== unitId);
    return reconcile({ ...project, placements: [...placements, result.placement] });
}

export function place(project, unitId, target, options) {
    check(!project.placements.some(p => p.unitId === unitId), "이미 배치한 개체입니다.");
    return commitPlacement(project, unitId, target, options);
}

export function move(project, id, target, options) {
    return commitPlacement(project, findPlacement(project,id).unitId, target, options);
}

export function rotate(project, id, rotationDeg, options) {
    const { surfaceId, positionMm: { x,z } } = findPlacement(project,id);
    return move(project, id, { surfaceId, x,z,rotationDeg }, options);
}

export function removePlacement(project, id) {
    const removed = findPlacement(project,id);
    return reconcile({ ...project, placements: project.placements.filter(p => p !== removed) });
}
