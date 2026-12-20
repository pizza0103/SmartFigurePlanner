import { cabinetGeometry } from "./domain/cabinet.js";
import { setAccessory, removeAccessory } from "./domain/project.js";

const $ = selector => document.querySelector(selector);
const names = {riser:"계단 받침대",rack:"키링 걸이대"};

export function accessoryEditor(read,update,view) {
    const dialog = $("#accessory-dialog");
    const form = $("#accessory");
    const f = form.elements;
    const error = $("#accessory-error");
    let kind, editing, shelves;
    function describe() {
        error.textContent = "";
        const shelf = shelves[f.bay.selectedIndex];
        const count = kind==="riser" ? f.amount.valueAsNumber : 1;
        const size = [f.span.valueAsNumber,f.rise.valueAsNumber*count,f.run.valueAsNumber*count];
        $("#accessory-size").textContent = "칸 내경　"+[shelf.widthMm,shelf.clearanceMm,shelf.depthMm].join(" × ")+" mm"+
            (size.every(Number.isFinite) ? "\n용품 외경　"+size.join(" × ")+" mm" : "");
    }
    function open(type,original) {
        kind = type;
        editing = original;
        const riser = kind==="riser";
        const a = original ?? {widthMm:riser?300:260,count:3,x:0};
        f.bay.replaceChildren(...shelves.map((s,i)=>new Option(i+1+"칸",s.id)));
        f.bay.value = a.shelfId || $("#focus-shelf").value || shelves[0].id;
        f.cx.value = a.x;
        f.cz.value = a.z ?? Math.round(shelves[0].centerZMm);
        f.span.value = a.widthMm;
        f.amount.value = a.count;
        f.rise.value = riser ? a.stepHeightMm ?? 45 : a.heightMm ?? 260;
        f.run.value = riser ? a.stepDepthMm ?? 80 : a.depthMm ?? 90;
        $("#accessory-title").textContent = names[kind]+(original ? " 수정" : " 추가");
        $("#rise-label").textContent = (riser?"단 높이":"높이")+" (mm)";
        $("#run-label").textContent = (riser?"단 깊이":"깊이")+" (mm)";
        $("#amount-label").textContent = (riser?"단":"고리")+" 수 (1~10)";
        $("#accessory-note").textContent = "장식장 중심 기준 · +X 오른쪽 · +Z 앞쪽. "+
            (riser ? "앞쪽 1단부터 뒤로 갈수록 높아집니다." :
                "기둥과 가로대 두께 10 mm, 고리 길이 8 mm. 고리마다 키링 하나를 걸 수 있습니다.");
        $("#remove-accessory").hidden = !original;
        describe();
        dialog.showModal();
    }
    function apply(remove) {
        try {
            const spec = {kind,shelfId:f.bay.value,x:f.cx.valueAsNumber,z:f.cz.valueAsNumber,
                widthMm:f.span.valueAsNumber,count:f.amount.valueAsNumber};
            if (editing) spec.id = editing.id;
            const h = f.rise.valueAsNumber, d = f.run.valueAsNumber;
            Object.assign(spec,kind==="riser" ? {stepHeightMm:h,stepDepthMm:d} : {heightMm:h,depthMm:d});
            update(remove ? removeAccessory(read(),editing.id) : setAccessory(read(),spec));
            dialog.close();
            view("stage");
        } catch (e) {
            error.textContent = e.message + (editing ? " 연결된 수집품이 있다면 배치를 먼저 해제하세요." : "");
        }
    }
    $("#add-riser").onclick = ()=>open("riser");
    $("#add-rack").onclick = ()=>open("rack");
    $("#cancel-accessory").onclick = ()=>dialog.close();
    $("#remove-accessory").onclick = ()=>apply(true);
    form.oninput = describe;
    form.onsubmit = e=>{ e.preventDefault(); apply(false); };
    return function sync() {
        shelves = cabinetGeometry(read().cabinet).surfaces;
        $("#accessories").replaceChildren(...(read().accessories ?? []).map((a,i)=>{
            const row = document.createElement("button");
            const bay = shelves.findIndex(s=>s.id===a.shelfId)+1;
            row.textContent = bay+"칸 · "+names[a.kind]+" "+(i+1)+" · "+a.count+(a.kind==="riser"?"단":"고리");
            row.onclick = ()=>open(a.kind,a);
            return row;
        }));
    };
}
