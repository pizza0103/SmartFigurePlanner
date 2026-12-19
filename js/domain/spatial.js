import { cabinetGeometry } from "./cabinet.js";

// Physical computations only. This tolerance compensates for sin/cos roundoff, not material play.
export const EPS_MM = 1e-7;
const dot = ([x,z], [u,v]) => x*u + z*v;

function axes({ rotationDeg }) {
    const radians = rotationDeg * Math.PI / 180;
    const c = Math.cos(radians), s = Math.sin(radians);
    return [[c,-s], [s,c]];
}

// Partial dimensions provide only a lower bound on the extent along an axis.
function radius(body, axis) {
    const [u,v] = axes(body);
    const { width, depth } = body.dimensions;
    let r = 0;
    if (width.valueMm !== null) r += width.valueMm * Math.abs(dot(u,axis)) / 2;
    if (depth.valueMm !== null) r += depth.valueMm * Math.abs(dot(v,axis)) / 2;
    return r;
}

export function footprint(body) {
    const { width, depth } = body.dimensions;
    if (width.valueMm === null || depth.valueMm === null) return null;
    return [2*radius(body,[1,0]), 2*radius(body,[0,1])];
}

export function provisional(dimensions) {
    return Object.values(dimensions).some(d => d.valueMm === null || d.source === "estimated");
}

export function bounds(surface, body) {
    const { x,y,z } = body.positionMm;
    const height = body.dimensions.height.valueMm;
    if (!surface || Math.abs(y - surface.yMm) > EPS_MM)
        return { state: "unsupported", edges: [] };
    const rx = radius(body,[1,0]), rz = radius(body,[0,1]);
    const half = surface.widthMm / 2;
    const back = surface.centerZMm - surface.depthMm / 2;
    const edges = [];
    if (x - rx < -half - EPS_MM) edges.push("left");
    if (x + rx > half + EPS_MM) edges.push("right");
    if (z - rz < back - EPS_MM) edges.push("back");
    if (z + rz > back + surface.depthMm + EPS_MM) edges.push("front");
    if (height !== null && height > surface.clearanceMm + EPS_MM) edges.push("top");
    return { state: edges.length ? "outside" : provisional(body.dimensions) ? "unknown" : "clear", edges };
}

// true = penetration, false = separated or touching, null = indeterminate.
export function intersects(a,b) {
    const p = a.positionMm, q = b.positionMm;
    const ha = a.dimensions.height.valueMm, hb = b.dimensions.height.valueMm;
    if ((ha !== null && p.y + ha <= q.y + EPS_MM) ||
        (hb !== null && q.y + hb <= p.y + EPS_MM)) return false;
    if (!footprint(a) || !footprint(b)) return null;
    const delta = [p.x - q.x, p.z - q.z];
    for (const axis of [...axes(a), ...axes(b)]) {
        if (Math.abs(dot(delta, axis)) >= radius(a,axis) + radius(b,axis) - EPS_MM) return false;
    }
    if (p.y !== q.y && (ha === null || hb === null)) return null;
    return true;
}

// Evaluate neighbours only on the same support. A valid object cannot span two compartments.
export function inspect(project) {
    const surfaces = new Map(cabinetGeometry(project.cabinet).surfaces.map(s => [s.id,s]));
    const items = new Map(project.collectibles.map(c => [c.id,c]));
    const units = new Map(project.units.map(u => [u.id,items.get(u.collectibleId)]));
    const groups = new Map();
    return project.placements.map(placement => {
        const item = units.get(placement.unitId);
        const surface = surfaces.get(placement.surfaceId);
        const body = { ...placement, dimensions: item.dimensions };
        const result = { placement, item, surface, body, ...bounds(surface,body), overlaps: [], uncertain: false };
        if (result.state === "outside" || result.state === "unsupported") return result;
        if (!groups.has(surface)) groups.set(surface, []);
        const others = groups.get(surface);
        for (const other of others) {
            const hit = intersects(body, other.body);
            if (hit) {
                result.overlaps.push(other.placement.id);
                other.overlaps.push(placement.id);
                result.state = other.state = "overlap";
            } else if (hit === null || provisional(body.dimensions) || provisional(other.body.dimensions)) {
                for (const r of [result, other]) {
                    r.uncertain = true;
                    if (r.state === "clear") r.state = "unknown";
                }
            }
        }
        others.push(result);
        return result;
    });
}

const edges = { left:"왼쪽", right:"오른쪽", front:"앞쪽", back:"뒤쪽", top:"높이" };
export function feedback(result) {
    switch (result.state) {
        case "outside": return result.edges.map(e => edges[e]).join(" · ") + " 한계 초과";
        case "unsupported": return "지지면을 벗어났습니다";
        case "overlap": return "겹침 " + result.overlaps.length + "건";
        case "unknown": return "치수 확인 필요 · 적합 여부 미확인";
        case "clear": return "입력 치수 기준 배치 가능";
    }
}
