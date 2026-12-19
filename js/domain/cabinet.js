// All lengths are millimeters. Panel centers may lie on half millimeters.
export function cabinetGeometry(cabinet) {
    const { id, type, modules, levels, widthMm: w, heightMm: h, depthMm: d,
        panelMm: p, shelfMm: s } = cabinet;
    if (!["integrated", "modular"].includes(type) || (type === "integrated" && modules !== 1))
        throw Error("일체형은 한 몸체의 전체 크기를 입력하세요.");
    if (![modules, levels].every(n => Number.isInteger(n) && n >= 1 && n <= 10))
        throw Error("모듈 수와 칸 수는 각각 1~10 사이의 정수로 입력하세요.");
    if (![w, h, d, p, s].every(n => Number.isInteger(n) && n > 0 && n <= 100000))
        throw Error("치수와 두께는 1~100,000 mm 사이의 정수로 입력하세요.");

    const widthMm = w - 2 * p;
    const depthMm = d - p;
    const free = h - 2 * p - (levels - 1) * s;
    if (widthMm < 1) throw Error("너비가 양쪽 판의 두께보다 커야 합니다.");
    if (depthMm < 1) throw Error("깊이가 뒷판 두께보다 커야 합니다.");
    if (free < levels) throw Error("판과 선반을 제외한 각 칸의 높이가 1 mm 이상이어야 합니다.");

    const surfaces = [], panels = [];
    for (let m = 0; m < modules; m++) {
        const base = h * m;
        const mid = base + h / 2;
        const panel = (kind, size, center) => panels.push({ module: m, kind, size, center });
        panel("bottom", [w,p,d], [0,base + p/2,0]);
        panel("top", [w,p,d], [0,base + h - p/2,0]);
        panel("back", [widthMm,h-2*p,p], [0,mid,(p-d)/2]);
        for (const side of [-1,1]) panel("side", [p,h-2*p,d], [side*(w-p)/2,mid,0]);

        let yMm = base + p;
        for (let i = 0; i < levels; i++) {
            const clearanceMm = Math.floor(free / levels) + (i < free % levels ? 1 : 0);
            surfaces.push({ id: id + ":" + m + ":" + i, module: m, level: i,
                widthMm, depthMm, clearanceMm, yMm, centerZMm: p / 2 });
            if (i < levels - 1) {
                yMm += clearanceMm;
                panel("shelf", [widthMm,s,depthMm], [0,yMm + s/2,p/2]);
                yMm += s;
            }
        }
    }
    return { outer: [w, h * modules, d], panels, surfaces };
}
