import { place, move, removePlacement, previewPlacement } from "./domain/project.js";
import { inspect, feedback, provisional, displayGeometry } from "./domain/spatial.js";
import { PlacementView } from "./cabinet/placementView.js";

const $ = selector => document.querySelector(selector);
const coordinates = ({ surfaceId, positionMm: { x,z }, rotationDeg }) => ({ surfaceId,x,z,rotationDeg });

export function decide(title, lines, action, accept, cancel = () => {}) {
    const dialog = $("#decision");
    $("#question").textContent = title;
    $("#consequences").replaceChildren(...lines.map(line => {
        const p = document.createElement("p");
        p.textContent = line;
        return p;
    }));
    $("#accept").textContent = action;
    dialog.returnValue = "cancel";
    dialog.onclose = () => dialog.returnValue === "accept" ? accept() : cancel();
    dialog.showModal();
}

export function confirmChange(plan, apply) {
    if (!plan.affected.length) return apply(plan.apply());
    const lines = plan.affected.map(({placement,item,reason,shelf,ordinal}) => {
        const { x,y,z } = placement.positionMm;
        const effect = plan.removals.includes(placement.id) ? "해제" : "위치 유지";
        return item.name + " #" + ordinal + " · " + shelf + "칸 (" + [x,y,z].join(", ") + ") mm · " + reason + " · " + effect;
    });
    const n = plan.removals.length;
    decide("기존 배치 " + lines.length + "건 확인", lines, n ? n + "건 해제 후 적용" : "위치 유지 후 적용",
        () => apply(plan.apply({ removeAffected: n > 0, confirm: true })));
}

export function placementEditor(engine, read, update, view, readPhotos) {
    const layer = new PlacementView(engine);
    const canvas = engine.renderer.domElement;
    canvas.tabIndex = 0;
    canvas.setAttribute("aria-describedby","key-help");
    canvas.setAttribute("aria-label","장식장 3D 배치 화면");
    const form = $("#placement");
    const f = form.elements;
    const status = $("#spatial");
    const notice = $("#notice");
    const panel = $("#inspector");
    let selected, results, libraryDrag, noticeTimer, grabbing = false;
    const focus = $("#focus-shelf");
    let geometry;
    function surfaceLabel(s) {
        const number = geometry.shelves.findIndex(b=>b.id===(s.shelfId ?? s.id))+1;
        const bay = number+"칸";
        if (!s.accessoryId) return bay;
        const i = read().accessories.findIndex(a=>a.id===s.accessoryId)+1;
        return bay+(s.hook ? " · 걸이대 "+i+" · 고리 "+(s.index+1) : " · 받침대 "+i+" · "+(s.index+1)+"단");
    }
    const placed = new Map();
    const byItem = new Map();
    const current = unitId => placed.get(unitId);

    function message(text, state = "", persistent = false) {
        clearTimeout(noticeTimer);
        notice.hidden = !text;
        notice.textContent = text;
        notice.dataset.state = state;
        if (text && !persistent) noticeTimer = setTimeout(() => { notice.hidden = true; }, 3200);
    }

    function backToList() {
        const id = selected;
        close();
        view("library");
        const option = Array.from(document.querySelectorAll(".unit-actions option")).find(o=>o.value===id);
        if (option) {
            option.selected = true;
            option.parentElement.onchange();
        }
        (option?.closest(".unit-actions").querySelector("button") ?? $("#add")).focus();
    }

    function close() {
        selected = null;
        panel.hidden = true;
        $("#library").hidden = false;
        $("main").classList.remove("placing");
        layer.preview(null);
        message("");
    }

    function sync() {
        close();
        geometry = displayGeometry(read());
        results = inspect(read(),geometry);
        placed.clear();
        byItem.clear();
        for (const result of results) placed.set(result.placement.unitId,result);
        for (const unit of read().units) {
            if (!byItem.has(unit.collectibleId)) byItem.set(unit.collectibleId,[]);
            byItem.get(unit.collectibleId).push(unit);
        }
        layer.sync(results,geometry,focus.value,readPhotos());
        $("#library-help").hidden = !read().collectibles.some(item => item.category !== "keyring");
        $("#key").hidden = !results.length;
        const conflicts = results.filter(r => (!focus.value || r.shelf.id===focus.value) && r.overlaps.length).length;
        $("#conflicts").textContent = conflicts ? "겹침 경고 " + conflicts + "개" : "";
    }

    function target() {
        return { surfaceId:f.surface.value, x:f.x.valueAsNumber, z:f.z.valueAsNumber, rotationDeg:f.angle.valueAsNumber };
    }

    function setFields(t) {
        f.surface.value = t.surfaceId;
        f.x.value = t.x;
        f.z.value = t.z;
        f.angle.value = t.rotationDeg;
    }

    function describe(result) {
        const uncertain = provisional(result.item.dimensions);
        if (!uncertain && result.state === "unknown") return "같은 칸에 미검증 치수가 있어 적합 여부 미확인";
        return feedback(result) + (uncertain ? " · 미검증 상자" : "");
    }

    function preview() {
        const surface = layer.surfaces.find(s => s.id === f.surface.value);
        f.y.value = "";
        f.x.readOnly = f.z.readOnly = !!surface.hook;
        try {
            const result = previewPlacement(read(), selected, target());
            f.y.value = result.placement.positionMm.y;
            status.dataset.state = result.state;
            status.textContent = describe(result) + (result.state === "outside" ? " · 위치나 치수를 조정하세요." :
                result.state === "overlap" ? " · 위치를 옮기거나 확정할 때 겹침을 허용하세요." : "");
            layer.preview(result);
            return result;
        } catch (error) {
            status.dataset.state = "outside";
            status.textContent = error.message;
            layer.preview(null);
            return null;
        }
    }

    const toggle = $("#coordinates-toggle");
    function coordinatesMode(on) {
        toggle.setAttribute("aria-pressed",on);
        toggle.textContent = on ? "선반" : "좌표";
        panel.classList.toggle("positioning",on);
        panel.scrollTop = 0;
    }
    toggle.onclick = () => coordinatesMode(!panel.classList.contains("positioning"));

    function open(unitId, draft) {
        const project = read();
        const unit = project.units.find(u => u.id === unitId);
        const item = project.collectibles.find(c => c.id === unit.collectibleId);
        const existing = current(unitId);
        const hook = item.category==="keyring";
        if (focus.value && (existing ? existing.shelf.id!==focus.value :
            hook && !layer.surfaces.some(s=>s.hook))) {
            focus.value = existing?.shelf.id ?? "";
            focus.onchange();
        }
        const choices = layer.surfaces.filter(s=>!!s.hook===hook);
        f.surface.replaceChildren(...choices.map(s=>new Option(surfaceLabel(s),s.id)));
        const ordinal = byItem.get(item.id).indexOf(unit)+1;
        selected = unitId;
        message("");
        const old = existing;
        $("#selected-title").textContent = item.name + " #" + ordinal;
        $("#unit-label").textContent = (item.status === "owned" ? "보유" : "구매 예정 · 가상") +
            (old ? " · 위치 편집" : " · 배치 미리보기");
        $("#unplace").hidden = !old;
        $("#key-help").textContent = hook ? "걸이점을 선택하거나 키링을 다른 고리로 끌어 옮기세요. R 회전 · Enter 적용 · Esc 취소" :
            "3D 화면에서 방향키로 1 mm, Shift와 함께 10 mm 이동합니다. R 회전 · Enter 적용 · Esc 취소";
        $("#library").hidden = true;
        panel.hidden = false;
        coordinatesMode(false);
        $("main").classList.add("placing");
        view("stage");
        const first = choices.find(s=>!hook || !results.some(r=>r.surface.id===s.id)) ?? choices[0];
        setFields(draft ?? (old ? coordinates(old.placement) :
            { surfaceId:first.id, x:first.centerXMm??0, z:Math.round(first.centerZMm), rotationDeg:0 }));
        preview();
        canvas.focus({preventScroll:true});
    }

    function rollback(text) {
        if (selected) preview();
        else layer.preview(null);
        message(text, "outside");
    }

    function commit(unitId,t,dragged) {
        const result = previewPlacement(read(),unitId,t);
        if (["outside","unsupported"].includes(result.state)) {
            if (dragged) rollback(feedback(result) + " · 이전 위치 유지");
            return;
        }
        const old = current(unitId);
        const keepSelected = dragged && selected === unitId;
        const confirm = () => {
            const options = {allowOverlap:result.overlaps.length > 0};
            const project = old ? move(read(),old.placement.id,t,options) : place(read(),unitId,t,options);
            try {
                update(project);
                if (keepSelected) open(unitId);
                else if (selected) close();
            } catch (error) {
                rollback(error.message);
                return;
            }
            canvas.focus({preventScroll:true});
            message(result.item.name + " · " + (result.overlaps.length ? "겹침 허용됨" :
                result.state === "unknown" ? "임시 배치 · 치수 확인 필요" : "배치 완료"),result.state);
        };
        if (result.overlaps.length) {
            const names = results.filter(r => result.overlaps.includes(r.placement.id)).map(r => r.item.name);
            decide("다른 개체와 겹칩니다", ["겹치는 개체 · " + names.join(", "),
                "그대로 배치하면 양쪽에 겹침 경고가 남습니다."], "겹침 허용 후 배치", confirm,
                () => rollback("겹침 허용 취소 · 이전 위치 유지"));
        } else confirm();
    }

    form.oninput = event=>{
        if (event.target===f.surface) {
            const s = layer.surfaces.find(s=>s.id===f.surface.value);
            if (s.accessoryId) {
                f.x.value = s.centerXMm;
                f.z.value = Math.round(s.centerZMm);
            }
        }
        preview();
    };
    form.onsubmit = event => {
        event.preventDefault();
        if (preview()) commit(selected,target(),false);
    };
    $("#quarter").onclick = () => {
        f.angle.value = ((f.angle.valueAsNumber || 0)+90)%360;
        preview();
    };
    $("#close-placement").onclick = backToList;
    $("#unplace").onclick = () => {
        update(removePlacement(read(), current(selected).placement.id));
        canvas.focus({preventScroll:true});
        message("배치 해제 · 수집품은 목록에 유지됩니다.");
    };
    canvas.onkeydown = event => {
        if (!selected || grabbing || event.ctrlKey || event.metaKey || event.altKey) return;
        const step = event.shiftKey ? 10 : 1;
        const arrow = {ArrowLeft:["x",-step],ArrowRight:["x",step],ArrowUp:["z",-step],ArrowDown:["z",step]}[event.key];
        if (arrow && !f.x.readOnly) {
            event.preventDefault();
            const input = f[arrow[0]];
            if (Number.isFinite(input.valueAsNumber)) input.value = input.valueAsNumber + arrow[1];
            preview();
        } else if (event.key.toLowerCase() === "r") $("#quarter").click();
        else if (event.key === "Enter") form.requestSubmit();
    };
    window.addEventListener("keydown", event => {
        if (event.key === "Escape" && !event.defaultPrevented && selected && !$("dialog[open]")) close();
    });

    function pointerTarget(event, grab) {
        const hit = layer.target(event,grab);
        if (!hit) return null;
        return { ...hit, rotationDeg:grab?.rotationDeg ?? 0 };
    }

    function dragPreview(unitId,t) {
        if (!t) {
            // Keep the last preview while crossing a divider. Release always
            // raycasts again, so an invalid drop never commits a stale target.
            message("지지면 밖 · 놓으면 취소됩니다", "unsupported", true);
            return;
        }
        const result = previewPlacement(read(),unitId,t);
        layer.preview(result);
        const surface = layer.surfaces.find(s => s.id === t.surfaceId);
        message(surfaceLabel(surface) + " · X " + t.x + " / Z " + t.z + " · " + describe(result),result.state,true);
    }

    engine.placementInput = {
        pick(event) {
            if (layer.viewing) return null;
            const grab = layer.pick(event);
            grabbing = !!grab;
            return grab;
        },
        drag(event,grab) {
            dragPreview(grab.unitId,pointerTarget(event,grab));
        },
        finish(event,grab,moved,cancelled) {
            grabbing = false;
            if (cancelled) return rollback("이동 취소 · 이전 위치 유지");
            if (!moved) {
                if (selected !== grab.unitId) open(grab.unitId);
                return;
            }
            const t = pointerTarget(event,grab);
            if (!t) return rollback("선반 밖 · 이전 위치 유지");
            commit(grab.unitId,t,true);
        },
        click(event) {
            if (!selected || f.x.readOnly) return;
            const hit = layer.target(event,null);
            if (hit) {
                setFields({ ...target(), ...hit });
                preview();
            }
        }
    };

    canvas.ondragover = event => {
        if (!libraryDrag) return;
        event.preventDefault();
        dragPreview(libraryDrag,pointerTarget(event,null));
    };
    canvas.ondrop = event => {
        if (!libraryDrag) return;
        event.preventDefault();
        const unitId = libraryDrag;
        libraryDrag = null;
        const t = pointerTarget(event,null);
        if (t) commit(unitId,t,true);
        else rollback("선반을 선택해 주세요.");
    };

    function appendControls(li,item,display) {
        if (item.category === "keyring" && (!geometry.surfaces.some(s=>s.hook) || item.dimensions.height.valueMm===null)) {
            const note = document.createElement("p");
            note.className = "hint";
            note.textContent = item.dimensions.height.valueMm===null ? "고리를 포함한 키링 높이를 입력하세요." :
                "장식장 설정에서 키링 걸이대를 추가하세요.";
            li.append(note);
            return;
        }
        const row = document.createElement("div");
        row.className = "unit-actions";
        const units = byItem.get(item.id);
        const select = document.createElement("select");
        select.setAttribute("aria-label",item.name+" 개체 선택");
        const button = document.createElement("button");
        button.className = "place-unit";
        const flag = document.createElement("p");
        flag.className = "unit-flag";
        for (const [index,u] of units.entries()) {
            const result = current(u.id);
            const shelf = result && geometry.shelves.indexOf(result.shelf);
            select.add(new Option("#" + (index+1) + (result ? " · " + (shelf+1)+"칸" : " · 미배치"), u.id));
        }
        function refresh() {
            const result = current(select.value);
            button.textContent = result ? "위치 편집" : "배치";
            button.draggable = !result && item.category!=="keyring";
            button.setAttribute("aria-label",item.name+" "+button.textContent);
            const conflicts = units.filter(u => current(u.id)?.state === "overlap");
            flag.dataset.state = conflicts.length ? "overlap" : result?.state ?? "";
            flag.textContent = (item.status === "wishlist" ? "가상 배치 · " : "") +
                (result ? describe(result) : "미배치") +
                (conflicts.length && units.length > 1 ? " · 겹침 경고 " + conflicts.map(u=>"#"+(units.indexOf(u)+1)).join(", ") : "");
        }
        select.value = (units.find(u => !!current(u.id) === (display === "placed")) ?? units[0]).id;
        select.onchange = refresh;
        refresh();
        button.onclick = () => open(select.value);
        button.ondragstart = event => {
            libraryDrag = select.value;
            event.dataTransfer.setData("text/plain","수집품 배치");
        };
        button.ondragend = () => {
            if (libraryDrag) { libraryDrag = null; rollback("배치 취소"); }
        };
        row.append(select,button);
        li.append(row,flag);
    }

    sync();
    function collection(on) {
        close();
        layer.collection(on);
    }
    return { sync, close, appendControls, open, collection };
}
