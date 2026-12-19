import { projectPanel } from "./projectPanel.js";
import { placementEditor, confirmChange, decide } from "./placementEditor.js";
import Engine from "./engine.js";
import { demo } from "./demo.js";
import { cabinetGeometry } from "./domain/cabinet.js";
import { axes, sources, categories, createProject, reviewCabinet, register, reviewEdit, reviewDelete, filterCollection, dimension } from "./domain/project.js";

const $ = selector => document.querySelector(selector);
const engine = new Engine();
if (new URLSearchParams(location.search).get("demo") === "1") demo(engine);
else planner();

async function planner() {
    $("#app").inert = true;
    const blank = () => createProject("내 장식장", {
        type: "integrated", modules: 1, levels: 4, widthMm: 900, heightMm: 1500,
        depthMm: 420, panelMm: 18, shelfMm: 16
    });
    const projects = await projectPanel(blank,render,()=>engine.cancelGesture?.(),hasDraft);
    let project = projects.project;
    const form = $("#cabinet");
    const fields = form.elements;
    const editor = $("#editor");
    const itemForm = $("#collectible");
    const inputs = itemForm.elements;
    const labels = { figure:"피규어", gashapon:"가샤폰", acrylic:"아크릴 스탠드", keyring:"키링", custom:"기타" };
    const provenance = { measured:"직접 측정", manufacturer:"제조사", seller:"판매처", estimated:"추정", unknown:"미확인" };
    let editing = null;
    const numbers = ["widthMm","heightMm","depthMm","panelMm","shelfMm","levels","modules"];
    for (const key of [...numbers,"type"]) fields[key].value = project.cabinet[key];

    function hasDraft() {
        return !$("#inspector").hidden || fields.type.value !== project.cabinet.type ||
            numbers.some(k => (k !== "modules" || fields.type.value === "modular") &&
                fields[k].valueAsNumber !== project.cabinet[k]);
    }

    function view(tab) {
        if (tab !== "stage") placements.close();
        $("main").dataset.view = tab;
        for (const button of document.querySelectorAll("nav button"))
            button.setAttribute("aria-pressed", button.dataset.tab === tab);
    }
    for (const button of document.querySelectorAll("nav button")) {
        // A swipe on the canvas may suppress the next synthesized click on touch devices.
        // Accept a primary tap that ends on its original button, never a swipe or cancellation.
        let press;
        button.onpointerdown = event => {
            if (event.pointerType === "touch" && event.isPrimary) press = event;
        };
        button.onpointercancel = () => { press = null; };
        button.onpointerup = event => {
            if (press?.pointerId !== event.pointerId) return;
            const distance = Math.hypot(event.clientX-press.clientX,event.clientY-press.clientY);
            press = null;
            if (distance < 8 && document.elementFromPoint(event.clientX,event.clientY) === button)
                view(button.dataset.tab);
        };
        button.onclick = () => {
            if ($("main").dataset.view !== button.dataset.tab) view(button.dataset.tab);
        };
    }

    function mode() {
        const modular = fields.type.value === "modular";
        $("#module-field").hidden = !modular;
        $("#size-title").textContent = modular ? "모듈 하나의 외경 (mm)" : "전체 외경 (mm)";
        $("#level-title").textContent = modular ? "모듈당 칸 수" : "칸 수";
        $("#structure-note").textContent = modular
            ? "각각 1~10개 · 맞닿는 위판과 아래판을 모두 포함합니다."
            : "1~10칸 · 선반을 같은 간격으로 나눕니다.";
    }

    function applyGeometry(initial = false) {
        const { cabinet } = project;
        const data = cabinetGeometry(cabinet);
        if (initial) engine.start(data);
        else engine.studio.update(data);
        const { surfaces, outer } = data;
        const first = surfaces[0];
        const heights = [...new Set(surfaces.map(s => s.clearanceMm))].sort((a,b) => a-b).join("–");
        $("#outer").textContent = outer.join(" × ");
        $("#inner").textContent = [first.widthMm, heights, first.depthMm].join(" × ");
        $("#summary").textContent = "총 " + surfaces.length + "칸 · 칸별 높이 보기";
        $("#surfaces").replaceChildren(...surfaces.map((surface, index) => {
            const row = document.createElement("p");
            row.textContent = (index + 1) + "칸　바닥 " + surface.yMm + " · 유효 높이 " + surface.clearanceMm + " mm";
            return row;
        }));
        $("#stage-name").textContent = project.name;
        $("#stage-type").textContent = (cabinet.type === "modular" ? "적층형 " + cabinet.modules + "개" : "일체형")
            + " · " + surfaces.length + "칸";
        $("#stage-size").textContent = outer.join(" × ");
    }

    mode();
    applyGeometry(true);

    function render(next,switched) {
        const onlyName = !switched && project.name !== next.name;
        const rebuild = switched || JSON.stringify(project.cabinet) !== JSON.stringify(next.cabinet);
        project = next;
        if (onlyName) return;
        if (rebuild) {
            for (const key of [...numbers,"type"]) fields[key].value = project.cabinet[key];
            $("#cabinet .error").textContent = "";
            mode();
            applyGeometry();
        }
        if (switched) {
            $("#filters").reset();
            view("stage");
        }
        placements.sync();
        renderLibrary();
    }

    const update = projects.commit;
    const placements = placementEditor(engine, () => project, update, view);

    form.onchange = mode;
    form.oninput = () => { $("#cabinet .error").textContent = ""; };
    form.onsubmit = event => {
        event.preventDefault();
        const spec = Object.fromEntries(numbers.map(key => [key, fields[key].valueAsNumber]));
        spec.type = fields.type.value;
        if (spec.type === "integrated") spec.modules = 1;
        try {
            confirmChange(reviewCabinet(project, spec), next => {
                update(next);
                $("#cabinet .error").textContent = "";
                view("stage");
            });
        } catch (error) {
            $("#cabinet .error").textContent = error.message;
        }
    };
    $("#fit").onclick = () => engine.studio.fit();
    $("#front").onclick = () => engine.studio.fit(true);
    $("#measure").onclick = event => {
        const guides = $("#guides");
        guides.hidden = !guides.hidden;
        guides.style.display = guides.hidden ? "none" : "";
        event.currentTarget.setAttribute("aria-pressed", !guides.hidden);
    };

    for (const key of categories) {
        inputs.category.add(new Option(labels[key], key));
        $("#category-filter").add(new Option(labels[key], key));
    }
    for (const [i,key] of axes.entries()) {
        const name = ["너비 X", "높이 Y", "깊이 Z"][i];
        const row = document.createElement("div");
        row.className = "axis";
        row.innerHTML = `<label for="${key}">${name}</label>
            <input id="${key}" type="number" name="${key}" placeholder="미확인">
            <select name="${key}Source" aria-label="${name} 출처"></select>`;
        $("#axes").append(row);
        const select = row.querySelector("select");
        select.add(new Option("미확인", "unknown"));
        for (const source of sources) select.add(new Option(provenance[source], source));
        inputs[key].oninput = () => {
            select.disabled = inputs[key].value === "";
            if (select.disabled) select.value = "unknown";
            select.options[0].textContent = select.disabled ? "미확인" : "출처 선택";
        };
    }

    function openItem(item) {
        editing = item?.id ?? null;
        itemForm.reset();
        $("#delete-item").hidden = !editing;
        $("#collectible .error").textContent = "";
        $("#editor-title").textContent = editing ? "수집품 수정" : "수집품 등록";
        $("#collectible .primary").textContent = editing ? "수정 적용" : "등록";
        if (item) for (const field of ["name","category","quantity","status"]) inputs[field].value = item[field];
        for (const key of axes) {
            inputs[key].value = item?.dimensions[key].valueMm ?? "";
            inputs[key+"Source"].value = item?.dimensions[key].source ?? "unknown";
            inputs[key].oninput();
        }
        editor.showModal();
    }

    function renderLibrary() {
        $("#count").textContent = project.collectibles.length;
        $("#empty").hidden = project.collectibles.length > 0;
        const display = $("#display-filter").value;
        const matches = filterCollection(project,{
            query:$("#search").value, category:$("#category-filter").value, status:$("#status-filter").value, display
        });
        $("#filters").hidden = !project.collectibles.length;
        $("#no-match").hidden = !project.collectibles.length || matches.length > 0;
        $("#items").replaceChildren(...matches.map(item => {
            const li = document.createElement("li");
            const button = document.createElement("button");
            const title = document.createElement("strong");
            title.textContent = item.name;
            const meta = document.createElement("span");
            meta.textContent = labels[item.category] + " · " + (item.status === "owned" ? "보유" : "구매 예정") + " " + item.quantity + "개";
            const dims = document.createElement("span");
            const values = axes.map(axis => item.dimensions[axis]);
            dims.textContent = values.map(d => d.valueMm ?? "미확인").join(" × ") + " mm";
            const origins = document.createElement("span");
            origins.textContent = values.map(d => provenance[d.source]).join(" / ");
            if (values.some(d => d.valueMm === null || d.source === "estimated")) {
                origins.className = "unverified";
                origins.textContent += " · 치수 확인 필요";
            }
            button.append(title, meta, dims, origins);
            button.onclick = () => openItem(item);
            button.className = "edit-item";
            li.append(button);
            placements.appendControls(li, item, display);
            return li;
        }));
    }

    $("#filters").oninput = renderLibrary;
    $("#filters").onsubmit = event => event.preventDefault();
    $("#clear-filters").onclick = () => { $("#filters").reset(); renderLibrary(); };
    $("#delete-item").onclick = () => {
        const item = project.collectibles.find(c => c.id === editing);
        const plan = reviewDelete(project,editing);
        const lines = [item.name + " · " + item.quantity + "개와 배치 " + plan.removals.length + "건을 삭제합니다."];
        for (const {placement,shelf,ordinal} of plan.affected) {
            if (plan.removals.includes(placement.id))
                lines.push("#" + ordinal + " · " + shelf + "칸 · X " + placement.positionMm.x + " / Z " + placement.positionMm.z);
        }
        decide("수집품을 삭제할까요?",lines,"수집품 삭제",()=>{
            update(plan.apply({confirm:true,removeAffected:true}));
            editor.close();
        });
    };
    $("#add").onclick = () => openItem(null);
    $("#cancel").onclick = () => editor.close();
    itemForm.onsubmit = event => {
        event.preventDefault();
        try {
            const dimensions = {};
            for (const key of axes) {
                const field = inputs[key];
                if (field.validity.badInput) throw Error("치수는 숫자로 입력하세요.");
                dimensions[key] = dimension(field.value === "" ? null : field.valueAsNumber, inputs[key+"Source"].value);
            }
            const data = { name: inputs.namedItem("name").value, category: inputs.category.value,
                status: inputs.status.value, quantity: inputs.quantity.valueAsNumber, dimensions };
            const apply = next => {
                try {
                    update(next);
                    editor.close();
                } catch (error) {
                    $("#collectible .error").textContent = error.message;
                }
            };
            if (editing) confirmChange(reviewEdit(project, editing, data), apply);
            else apply(register(project, data));
        } catch (error) {
            $("#collectible .error").textContent = error.message;
        }
    };
    renderLibrary();
    $("#app").inert = false;
}
