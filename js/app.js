import { projectPanel } from "./projectPanel.js";
import { photoEditor, thumbnail } from "./photoEditor.js";
import { placementEditor, confirmChange, decide } from "./placementEditor.js";
import Engine from "./engine.js";
import { demo } from "./demo.js";
import { accessoryEditor } from "./accessoryEditor.js";
import { focusedGeometry } from "./cabinet/view.js";
import { cabinetGeometry, presets } from "./domain/cabinet.js";
import { axes, sources, categories, createProject, reviewCabinet, register, reviewEdit, reviewDelete, filterCollection, dimension } from "./domain/project.js";

const $ = selector => document.querySelector(selector);
const engine = new Engine();
if (new URLSearchParams(location.search).get("demo") === "1") demo(engine);
else planner();

async function planner() {
    $("#app").inert = true;
    const blank = () => createProject("내 장식장",presets.integrated);
    const projects = await projectPanel(blank,render,()=>engine.cancelGesture?.(),hasDraft);
    let project = projects.project;
    let graphicsUnavailable = false;
    const form = $("#cabinet");
    const fields = form.elements;
    const editor = $("#editor");
    const itemForm = $("#collectible");
    const inputs = itemForm.elements;
    const photo = photoEditor();
    const labels = { figure:"피규어", gashapon:"가샤폰", acrylic:"아크릴 스탠드", keyring:"키링", custom:"기타" };
    const provenance = { measured:"직접 측정", manufacturer:"제조사", seller:"판매처", estimated:"추정", unknown:"미확인" };
    let editing = null;
    const numbers = ["widthMm","heightMm","depthMm","panelMm","shelfMm","levels","modules"];
    const finish = $("#finish");
    const focus = $("#focus-shelf");
    const loadSpec = spec => {
        for (const key of [...numbers,"type"]) fields[key].value = spec[key];
        finish.value = spec.color ?? finish.defaultValue;
        mode();
    };
    loadSpec(project.cabinet);
    $("#preset").onchange = event=>{
        if (event.target.value) loadSpec(presets[event.target.value]);
        event.target.value = "";
    };

    function hasDraft() {
        if (graphicsUnavailable) return false;
        return !$("#inspector").hidden || finish.value !== (project.cabinet.color ?? finish.defaultValue) || fields.type.value !== project.cabinet.type ||
            numbers.some(k => (k !== "modules" || fields.type.value === "modular") &&
                fields[k].valueAsNumber !== project.cabinet[k]);
    }

    function collection(on) {
        engine.cancelGesture();
        placements.collection(on);
        $("#app").classList.toggle("viewing",on);
        $("#collection").setAttribute("aria-pressed",on);
        $("#collection").textContent = on ? "편집으로" : "감상 모드";
        expand(on);
    }
    $("#collection").onclick = ()=>collection(!$("#app").classList.contains("viewing"));
    function expand(on) {
        $("#app").classList.toggle("expanded",on);
        $("#expand").setAttribute("aria-pressed",on);
        $("#expand").title = on ? "편집 화면으로 돌아가기" : "넓게 보기";
    }
    $("#expand").onclick = () => expand(!$("#app").classList.contains("expanded"));
    $("#zoom-in").onclick = () => engine.controls.zoom(-180);
    $("#zoom-out").onclick = () => engine.controls.zoom(180);
    window.addEventListener("keydown",event=>{
        if (event.key === "Escape" && $("#app").classList.contains("expanded") && !event.defaultPrevented && !$("dialog[open]")) {
            event.preventDefault();
            if ($("#app").classList.contains("viewing")) {
                collection(false);
                $("#collection").focus();
            } else {
                expand(false);
                $("#expand").focus();
            }
        }
    });

    function view(tab) {
        expand(false);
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
        const full = {...cabinetGeometry(cabinet),color:cabinet.color};
        const previous = focus.value;
        focus.replaceChildren(new Option("전체 보기",""),...full.surfaces.map((s,i)=>new Option(i+1+"칸 집중",s.id)));
        if (full.surfaces.some(s=>s.id===previous)) focus.value = previous;
        const data = focusedGeometry(full,focus.value);
        if (initial) {
            if (!engine.start(data)) return false;
        } else engine.studio.update(data);
        const { surfaces, outer } = full;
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
        $("#stage-type").textContent = (cabinet.type === "modular" ? "적층형 " + cabinet.modules + "개" : cabinet.type==="desktop" ? "탁상형" : "일체형")
            + " · " + surfaces.length + "칸";
        $("#stage-size").textContent = (focus.value ? "선택 칸 외경 " : "") + data.outer.join(" × ");
        return true;
    }

    if (!applyGeometry(true)) {
        graphicsUnavailable = true;
        $("#app").classList.add("graphics-unavailable");
        $("#graphics-error").hidden = false;
        $("#app").inert = false;
        return;
    }

    function render(next,switched) {
        if (graphicsUnavailable) {
            project = next;
            return;
        }
        const onlyName = !switched && project.name !== next.name;
        const rebuild = switched || JSON.stringify(project.cabinet) !== JSON.stringify(next.cabinet);
        project = next;
        if (onlyName) return;
        if (rebuild) {
            loadSpec(project.cabinet);
            $("#cabinet .error").textContent = "";
            applyGeometry();
        }
        if (switched) {
            offset = 0;
            $("#filters").reset();
            view("stage");
        }
        syncAccessories();
        placements.sync();
        renderLibrary();
    }

    const update = projects.commit;
    const placements = placementEditor(engine, () => project, update, view, () => projects.photos);

    const syncAccessories = accessoryEditor(()=>project,update,view);
    syncAccessories();
    focus.onchange = ()=>{
        engine.cancelGesture();
        applyGeometry();
        placements.sync();
    };
    form.onchange = mode;
    form.oninput = () => { $("#cabinet .error").textContent = ""; };
    form.onsubmit = event => {
        event.preventDefault();
        const spec = Object.fromEntries(numbers.map(key => [key, fields[key].valueAsNumber]));
        spec.type = fields.type.value;
        if (spec.type !== "modular") spec.modules = 1;
        if (finish.value!==finish.defaultValue) spec.color = finish.value;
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
        engine.requestRender();
        guides.style.display = guides.hidden ? "none" : "";
        event.currentTarget.setAttribute("aria-pressed", !guides.hidden);
    };

    for (const key of categories) {
        inputs.category.add(new Option(labels[key], key));
        $("#category-filter").add(new Option(labels[key], key));
    }
    const axisNames = ["너비 X", "높이 Y", "깊이 Z"];
    const common = $("#common-source");
    const detailed = $("#sources");
    for (const source of sources) common.add(new Option(provenance[source],source));
    common.onchange = () => {
        for (const key of axes) {
            if (inputs[key].value) inputs[key+"Source"].value = common.value;
        }
        common.options[0].textContent = "출처 선택";
    };
    function reflectSources() {
        const values = new Set(axes.filter(k=>inputs[k].value).map(k=>inputs[k+"Source"].value));
        common.value = values.size === 1 ? [...values][0] : "unknown";
        common.options[0].textContent = values.size > 1 ? "축별 설정" : "출처 선택";
    }
    for (const [i,key] of axes.entries()) {
        const name = axisNames[i];
        const label = document.createElement("label");
        label.innerHTML = `${name}<input id="${key}" type="number" name="${key}" placeholder="미확인">`;
        $("#axes").append(label);
        const row = document.createElement("label");
        row.innerHTML = `${name}<select name="${key}Source" aria-label="${name} 출처"></select>`;
        $("#source-fields").append(row);
        const select = row.querySelector("select");
        select.onchange = reflectSources;
        select.add(new Option("미확인", "unknown"));
        for (const source of sources) select.add(new Option(provenance[source], source));
        inputs[key].oninput = () => {
            if (select.disabled && inputs[key].value) select.value = common.value;
            select.disabled = inputs[key].value === "";
            if (select.disabled) select.value = "unknown";
            select.options[0].textContent = select.disabled ? "미확인" : "출처 선택";
        };
    }

    function clearItemError() {
        $("#item-error").textContent = "";
        for (const field of itemForm.querySelectorAll("[aria-invalid]")) {
            field.removeAttribute("aria-invalid");
            field.removeAttribute("aria-describedby");
        }
    }
    function placementChoice() {
        $("#register-place").hidden = !!editing || (inputs.category.value==="keyring" &&
            (!inputs.height.value || !project.accessories?.some(a=>a.kind==="rack")));
    }
    itemForm.oninput = ()=>{ clearItemError(); placementChoice(); };
    inputs.category.onchange = placementChoice;

    function openItem(item) {
        editing = item?.id ?? null;
        itemForm.reset();
        photo.reset(projects.photos.get(editing));
        $("#delete-item").hidden = !editing;
        clearItemError();
        $("#editor-title").textContent = editing ? "수집품 수정" : "수집품 등록";
        $("#collectible .primary").textContent = editing ? "수정 적용" : "등록";
        if (item) for (const field of ["name","category","quantity","status"]) inputs[field].value = item[field];
        for (const key of axes) {
            inputs[key].value = item?.dimensions[key].valueMm ?? "";
            inputs[key+"Source"].disabled = false;
            inputs[key+"Source"].value = item?.dimensions[key].source ?? "unknown";
            inputs[key].oninput();
        }
        reflectSources();
        detailed.open = common.value === "unknown" && axes.some(k=>inputs[k].value);
        placementChoice();
        editor.showModal();
    }

    const batch = 30;
    let offset = 0;
    function renderLibrary() {
        const total = project.collectibles.length;
        $("#start-item").hidden = total > 0;
        $("#totals").textContent = total ? "배치 " + project.placements.length + "개　미배치 " +
            (project.units.length-project.placements.length) + "개" : "";
        $("#count").textContent = project.collectibles.length;
        $("#empty").hidden = project.collectibles.length > 0;
        const display = $("#display-filter").value;
        const matches = filterCollection(project,{
            query:$("#search").value, category:$("#category-filter").value, status:$("#status-filter").value, display
        });
        $("#filters").hidden = !project.collectibles.length;
        $("#no-match").hidden = !project.collectibles.length || matches.length > 0;
        const list = $("#items");
        const pages = Math.ceil(matches.length/batch);
        offset = Math.min(offset,Math.max(0,(pages-1)*batch));
        $("#pages").hidden = pages <= 1;
        $("#previous").disabled = offset === 0;
        $("#more").disabled = offset+batch >= matches.length;
        $("#page-number").textContent = (offset/batch+1)+" / "+pages;
        $("#result-count").textContent = matches.length && matches.length !== total ? "검색 결과 "+matches.length+"종" : "";
        list.replaceChildren(...matches.slice(offset,offset+batch).map(item => {
            const li = document.createElement("li");
            const button = document.createElement("button");
            const title = document.createElement("strong");
            title.textContent = item.name;
            button.dataset.category = item.category;
            button.title = item.name+" 수정";
            const meta = document.createElement("span");
            meta.textContent = labels[item.category] + " · " + (item.status === "owned" ? "보유" : "구매 예정") + " " + item.quantity + "개";
            const dims = document.createElement("span");
            const values = axes.map(axis => item.dimensions[axis]);
            dims.textContent = values.map(d => d.valueMm ?? "미확인").join(" × ") + " mm";
            const origins = document.createElement("span");
            origins.textContent = values.every(d=>d.source === values[0].source)
                ? "치수 출처 · "+provenance[values[0].source]
                : values.map(d => provenance[d.source]).join(" / ");
            if (values.some(d => d.valueMm === null || d.source === "estimated")) {
                origins.className = "unverified";
                origins.textContent += " · 치수 확인 필요";
            }
            const image = projects.photos.get(item.id);
            if (image) button.append(thumbnail(image.blob));
            button.append(title, meta, dims, origins);
            button.onclick = () => openItem(item);
            button.className = "edit-item";
            li.append(button);
            placements.appendControls(li, item, display);
            return li;
        }));
    }

    function turnPage(step) {
        offset += step * batch;
        renderLibrary();
        $("#items").firstElementChild.querySelector("button").focus();
    }
    $("#more").onclick = () => turnPage(1);
    $("#previous").onclick = () => turnPage(-1);
    function filterChanged() {
        offset = 0;
        renderLibrary();
        $("#items").scrollTop = 0;
    }
    $("#filters").oninput = filterChanged;
    $("#filters").onsubmit = event => event.preventDefault();
    $("#clear-filters").onclick = () => { $("#filters").reset(); filterChanged(); };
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
    $("#start-item").onclick = () => {
        view("library");
        $("#add").focus();
        openItem(null);
    };
    $("#cancel").onclick = () => editor.close();
    itemForm.onsubmit = event => {
        event.preventDefault();
        if ($("#choose-photo").disabled) return;
        let field;
        let axisName;
        try {
            const dimensions = {};
            for (const key of axes) {
                field = inputs[key];
                axisName = axisNames[axes.indexOf(key)];
                if (field.validity.badInput) throw Error("치수는 숫자로 입력하세요.");
                const value = field.value === "" ? null : field.valueAsNumber;
                const source = inputs[key+"Source"];
                if (Number.isSafeInteger(value) && value>0 && source.value === "unknown") field = source;
                dimensions[key] = dimension(value, source.value);
            }
            const data = { name: inputs.namedItem("name").value, category: inputs.category.value,
                status: inputs.status.value, quantity: inputs.quantity.valueAsNumber, dimensions };
            axisName = null;
            field = !Number.isInteger(data.quantity) || data.quantity < 1 || data.quantity > 9999 ?
                inputs.quantity : !data.name.trim() ? inputs.namedItem("name") : null;
            const apply = next => {
                try {
                    const quickPlace = event.submitter === $("#register-place") && !editing;
                    const id = editing ?? next.collectibles.at(-1).id;
                    update(next,photo.changes(projects.photos,id));
                    editor.close();
                    if (!editing) {
                        const item = next.collectibles.at(-1);
                        const unit = next.units.find(u=>u.collectibleId===item.id);
                        // Reveal the new row, even if the previous search excluded it.
                        if ($("#search").value ||
                            Array.from($("#filters").querySelectorAll("select")).some(s=>s.value) ||
                            next.collectibles.length > offset+batch) {
                            $("#filters").reset();
                            offset = Math.floor((next.collectibles.length-1)/batch)*batch;
                            renderLibrary();
                        }
                        if (quickPlace) placements.open(unit.id);
                        else $("#items").lastElementChild.querySelector("button").focus();
                    }
                } catch (error) {
                    $("#collectible .error").textContent = error.message;
                }
            };
            const original = project.collectibles.find(c=>c.id === editing);
            if (original && Object.keys(data).every(key=>JSON.stringify(data[key]) === JSON.stringify(original[key])))
                apply(project);
            else if (editing) confirmChange(reviewEdit(project, editing, data), apply);
            else apply(register(project, data));
        } catch (error) {
            $("#item-error").textContent = (axisName ? axisName+" · " : "") + error.message;
            if (field) {
                if (detailed.contains(field)) detailed.open = true;
                field.setAttribute("aria-invalid","true");
                field.setAttribute("aria-describedby","item-error");
                field.focus();
            }
        }
    };
    renderLibrary();
    $("#app").inert = false;
}
