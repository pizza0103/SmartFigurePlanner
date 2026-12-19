import { placementEditor, confirmChange } from "./placementEditor.js";
import Engine from "./engine.js";
import { demo } from "./demo.js";
import { cabinetGeometry } from "./domain/cabinet.js";
import { axes, sources, categories, createProject, reviewCabinet, register, reviewEdit, dimension } from "./domain/project.js";

const $ = selector => document.querySelector(selector);
const engine = new Engine();
if (new URLSearchParams(location.search).get("demo") === "1") demo(engine);
else planner();

function planner() {
    let project = createProject("내 장식장", {
        type: "integrated", modules: 1, levels: 4, widthMm: 900, heightMm: 1500,
        depthMm: 420, panelMm: 18, shelfMm: 16
    });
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

    function view(tab) {
        if (tab !== "stage") placements.close();
        $("main").dataset.view = tab;
        for (const button of document.querySelectorAll("nav button"))
            button.setAttribute("aria-pressed", button.dataset.tab === tab);
    }
    for (const button of document.querySelectorAll("nav button")) button.onclick = () => view(button.dataset.tab);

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

    function update(next) {
        project = next;
        placements.sync();
        renderLibrary();
    }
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
                applyGeometry();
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

    for (const key of categories) inputs.category.add(new Option(labels[key], key));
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
        $("#items").replaceChildren(...project.collectibles.map(item => {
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
            placements.appendControls(li, item);
            return li;
        }));
    }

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
                update(next);
                editor.close();
            };
            if (editing) confirmChange(reviewEdit(project, editing, data), apply);
            else apply(register(project, data));
        } catch (error) {
            $("#collectible .error").textContent = error.message;
        }
    };
}
