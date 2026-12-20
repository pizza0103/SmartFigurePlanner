// Geometry shared by validation, attachment selection and the 3D scene.
// All accessory inputs are absolute shelf-local X/Z coordinates in cabinet mm.
export function accessoryGeometry(a, shelf) {
    const riser = a.kind === "riser";
    const sizes = riser ? ["stepDepthMm","stepHeightMm"] : ["depthMm","heightMm"];
    const keys = ["id","kind","shelfId","x","z","widthMm","count",...sizes];
    if ((!riser && a.kind !== "rack") || !shelf || typeof a.id !== "string" || !a.id.trim() ||
        a.id.length > 160 || Object.keys(a).length !== keys.length || !keys.every(k=>Object.hasOwn(a,k)))
        throw Error("전시 용품과 설치할 칸을 확인하세요.");
    const {x,z,count,widthMm:w} = a;
    if (![x,z].every(Number.isSafeInteger) || ![w,...sizes.map(k=>a[k])].every(n=>Number.isInteger(n) && n>0 && n<=100000)
        || !Number.isInteger(count) || count<1 || count>10)
        throw Error("위치는 정수, 치수는 양의 정수, 단 또는 고리 수는 1~10으로 입력하세요.");
    const floor = shelf.yMm;
    const parts = [], surfaces = [];
    function part(kind,cx,y,cz,width,height,depth) {
        parts.push({kind,shelfId:shelf.id,positionMm:{x:cx,y,z:cz},rotationDeg:0,
            dimensions:{width:{valueMm:width},height:{valueMm:height},depth:{valueMm:depth}}});
    }
    function support(index,centerXMm,yMm,centerZMm) {
        const id = a.id + ":" + a.kind + ":" + index;
        surfaces.push({...shelf,id,shelfId:shelf.id,accessoryId:a.id,index,centerXMm,centerZMm,yMm,
            hook:!riser,...(riser ? {widthMm:w,depthMm:a.stepDepthMm,
                clearanceMm:floor+shelf.clearanceMm-yMm} : {})});
    }
    if (riser) {
        for (let i=0;i<count;i++) {
            const height = (i+1)*a.stepHeightMm;
            const center = z+((count-1)/2-i)*a.stepDepthMm;
            part("step",x,floor,center,w,height,a.stepDepthMm);
            support(i,x,floor+height,center);
        }
    } else {
        // Freestanding frame with 10 mm uprights, 10 mm rail and 8 mm drops.
        const {heightMm:h,depthMm:d} = a;
        if (w<20+count*10 || h<=18 || d<10) throw Error("걸이대 기둥과 고리가 들어갈 공간이 부족합니다.");
        for (const sign of [-1,1]) part("post",x+sign*(w/2-5),floor,z,10,h-10,d);
        part("rail",x,floor+h-10,z,w,10,10);
        for (let i=0;i<count;i++) {
            const cx = x+Math.round((w-20)*((i+0.5)/count-0.5));
            part("pin",cx,floor+h-18,z,4,8,4);
            support(i,cx,floor+h-18,z);
        }
    }
    return {parts,surfaces};
}
