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

function validate(project) {
    record(project, ["schemaVersion", "id", "name", "cabinet", "products", "collectibles", "units", "placements"]);
    check(project.schemaVersion === 1, "지원하지 않는 프로젝트 버전입니다.");
    label(project.name);
    const { cabinet, products, collectibles, units, placements } = project;
    record(cabinet, ["id", "type", "modules", "levels", "widthMm", "heightMm", "depthMm", "panelMm", "shelfMm"]);
    check([products, collectibles, units, placements].every(Array.isArray), "프로젝트 목록이 올바르지 않습니다.");
    const { surfaces } = cabinetGeometry(cabinet);
    const seen = new Set();
    for (const { id } of [project, cabinet, ...products, ...collectibles, ...units, ...placements, ...surfaces]) {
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
        record(placement, ["id", "unitId", "surfaceId", "positionMm", "rotationDeg"]);
        const { unitId, surfaceId, positionMm, rotationDeg } = placement;
        record(positionMm, ["x", "y", "z"]);
        const surface = surfaces.find(s => s.id === surfaceId);
        const item = unitOwners.get(unitId);
        check(item?.status === "owned" && item.category !== "keyring" && !placed.has(unitId),
            "배치된 개체의 참조, 보유 상태 또는 중복을 확인하세요.");
        check(surface && [positionMm.x, positionMm.y, positionMm.z].every(Number.isSafeInteger)
            && positionMm.y === surface.yMm, "지지면 또는 좌표가 유효하지 않습니다.");
        check(Number.isFinite(rotationDeg) && rotationDeg >= 0 && rotationDeg < 360, "회전값을 확인하세요.");
        placed.add(unitId);
    }
    return project;
}

export function createProject(name, spec) {
    return validate({ schemaVersion: 1, id: newId(), name: label(name),
        cabinet: { ...spec, id: newId() }, products: [], collectibles: [], units: [], placements: [] });
}

export function changeCabinet(project, spec) {
    return validate({ ...project, cabinet: { ...spec, id: project.cabinet.id } });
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
    return validate({ ...project, collectibles, units });
}

export function register(project, input) {
    return upsert(project, null, input);
}

export function edit(project, id, input) {
    const previous = project.collectibles.find(item => item.id === id);
    check(previous, "수집품을 찾을 수 없습니다.");
    return upsert(project, previous, input);
}

export const serialize = project => JSON.stringify(validate(project));
export const deserialize = json => validate(JSON.parse(json));
