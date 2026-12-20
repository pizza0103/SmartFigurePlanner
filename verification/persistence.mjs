import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { register, place, front, frame } from "./placement.mjs";

const saved = page => page.locator('#save-state[data-mode="saved"]').waitFor();
const failed = page => page.locator('#save-state[data-mode="error"]').waitFor();
const ready = page => page.locator("#projects[open]:not([data-busy])").waitFor();
const closed = page => page.locator("#projects").waitFor({state:"hidden"});
const cancel = page => page.click("#decision [value=cancel]");
const name = page => page.innerText("#current-name");

export async function projects(page) {
    await page.click("#manage");
    await ready(page);
}

async function named(page,value,action="#create") {
    await projects(page);
    await page.fill("#project-name",value);
    await page.click(action);
    await closed(page);
}

async function reload(page) {
    await page.reload();
    await page.locator("canvas").waitFor();
}

export async function backup(page) {
    await projects(page);
    const download = page.waitForEvent("download");
    await page.click("#export");
    const file = await download;
    assert.match(file.suggestedFilename(),/\.json$/);
    const data = JSON.parse(await readFile(await file.path(),"utf8"));
    await page.click("#close-projects");
    return data;
}

export async function upload(page,data) {
    const raw = typeof data === "string" ? data : JSON.stringify(data);
    await page.setInputFiles("#backup",{name:"test.json",mimeType:"application/json",buffer:Buffer.from(raw)});
}

async function records(page) {
    return page.evaluate(async () => {
        const db = await new Promise((resolve,reject)=>{
            const req=indexedDB.open("smart-figure-planner");
            req.onsuccess=()=>resolve(req.result);
            req.onerror=()=>reject(req.error);
        });
        const tx=db.transaction("projects");
        const all=tx.objectStore("projects").getAll();
        await new Promise((resolve,reject)=>{ tx.oncomplete=resolve; tx.onabort=reject; });
        db.close();
        return all.result;
    });
}

export async function persistenceChecks({check,settle,capture,drag,layout,phone}) {
    const planner=(title,fn,options={})=>check(title,fn,options,false);

    await planner("autosave and exact reload of virtual overlaps, provenance, unknowns and JSON",async page=>{
        await named(page,"거실 장식장");
        await register(page,"피규어 A");
        await place(page,0,-80,1);
        await register(page,"미니어처 B",{virtual:true});
        await page.locator(".place-unit").nth(1).click();
        await page.selectOption("#placement [name=surface]",{index:1});
        await page.fill("#placement [name=angle]","45");
        await page.click("#placement .primary");
        await page.click("#accept");
        await page.locator("#library").waitFor();
        await register(page,"크기 확인 중",{size:[null,175,90],estimated:true});
        await saved(page);
        const expected=await backup(page);
        assert.equal(expected.placements[1].virtual,true);
        assert.equal(expected.placements[1].rotationDeg,45);
        assert.equal(expected.placements[0].overlapWith[0],expected.placements[1].id);
        assert.equal(expected.collectibles[2].dimensions.width.valueMm,null);
        assert.equal(expected.collectibles[2].dimensions.height.source,"estimated");
        assert.deepEqual(JSON.parse((await records(page))[0].json),expected);
        await reload(page);
        await saved(page);
        assert.equal(await name(page),"거실 장식장");
        assert.equal(await page.locator(".unit-flag[data-state=overlap]").count(),2);
        assert.deepEqual(await backup(page),expected);
        await capture(page,"d-reload");
        await named(page,"임시 이름","#rename");
        await saved(page);
        await projects(page);
        await upload(page,expected);
        await cancel(page);
        await ready(page);
        assert.equal(await name(page),"임시 이름");
        await upload(page,expected);
        await page.click("#accept");
        await closed(page);
        await reload(page);
        assert.deepEqual(await backup(page),expected);
        assert.equal((await records(page)).length,1);
    });

    await planner("multiple projects, rename, explicit deletion, import and isolated demo",async page=>{
        await named(page,"첫 장식장");
        await register(page,"기념 상자");
        await page.click("#save");
        await saved(page);
        const original=await backup(page);
        await named(page,"두 번째");
        await named(page,"작업실","#rename");
        await saved(page);
        assert.equal(await page.innerText("#count"),"0");
        await projects(page);
        assert.equal(await page.locator(".open-project").count(),2);
        await capture(page,"d-projects");
        await page.locator(".open-project").filter({hasText:"첫 장식장"}).click();
        await closed(page);
        await reload(page);
        assert.deepEqual(await backup(page),original);
        const before=await records(page);
        const demo=await page.context().newPage();
        try {
            await demo.addInitScript(()=>{
                Object.defineProperty(window,"indexedDB",{get(){ window.attempted=true; throw Error("demo storage"); }});
            });
            await demo.goto(page.url()+"?demo=1");
            await demo.waitForSelector(".demo canvas");
            await drag(demo,700,473,40,10);
            assert.equal(await demo.locator("#save").count(),0);
            assert.equal(await demo.evaluate(()=>!!window.attempted),false);
            assert.deepEqual(await records(page),before);
        } finally { await demo.close(); }
        await projects(page);
        const remove=page.locator("#project-list li").filter({hasText:"첫 장식장"}).locator(".delete-project");
        await remove.click();
        await cancel(page);
        await ready(page);
        assert.equal((await records(page)).length,2);
        await remove.click();
        await page.click("#accept");
        await closed(page);
        assert.equal((await records(page)).length,1);
        await projects(page);
        await upload(page,original);
        await closed(page);
        assert.deepEqual(await backup(page),original);
        assert.equal((await records(page)).length,2);
    });

    await planner("filters, reviewed collectible deletion, undo and redo without intercepting typing",async page=>{
        await register(page,"피규어 Alpha",{quantity:2});
        await place(page,0,10);
        await register(page,"수집 예정",{virtual:true});
        await page.fill("#search","alpha");
        await page.selectOption("#category-filter","figure");
        await page.selectOption("#status-filter","owned");
        await page.selectOption("#display-filter","placed");
        assert.equal(await page.locator(".edit-item").count(),1);
        assert.equal(await page.innerText(".place-unit"),"위치 편집");
        await capture(page,"d-filters");
        await page.selectOption("#display-filter","unplaced");
        assert.equal(await page.innerText(".place-unit"),"배치");
        await page.selectOption("#status-filter","wishlist");
        assert.ok(await page.locator("#no-match").isVisible());
        await page.click("#clear-filters");
        const before=await backup(page);
        await page.locator(".edit-item").first().click();
        await page.fill("#editor [name=name]","입력 중");
        await page.keyboard.press("Control+z");
        await page.click("#delete-item");
        assert.match(await page.innerText("#consequences"),/#1 · 1칸/);
        await cancel(page);
        await page.click("#delete-item");
        await page.click("#accept");
        await page.locator("#editor").waitFor({state:"hidden"});
        assert.equal(await page.innerText("#count"),"1");
        await page.click("#undo");
        assert.deepEqual(await backup(page),before);
        await page.click("#redo");
        assert.equal(await page.innerText("#count"),"1");
        await page.focus("#search");
        await page.keyboard.press("Control+z");
        assert.equal(await page.innerText("#count"),"1");
        await page.focus("canvas");
        await page.keyboard.press("Control+z");
        assert.equal(await page.innerText("#count"),"2");
        await page.keyboard.press("Control+Shift+z");
        assert.equal(await page.innerText("#count"),"1");
    });

    await planner("one drag, compound cabinet change and 3D restoration share history",async page=>{
        await register(page,"회전 상자");
        await place(page,0,0);
        const point=await front(page,settle);
        const a=point(20,138), b=point(140,508);
        const scene=()=>frame(page);
        await page.locator("#notice").waitFor({state:"hidden"});
        const before=await scene();
        const coordinatesBefore=await backup(page);
        await drag(page,a.x,a.y,b.x-a.x,b.y-a.y);
        assert.ok(!before.equals(await scene()),"drag must change rendered pixels");
        await page.click("#undo");
        await saved(page);
        assert.deepEqual(await backup(page),coordinatesBefore);
        assert.ok(before.equals(await scene()),"drag undo did not restore the original mesh");
        await page.click("#redo");
        const moved=await backup(page);
        assert.equal(moved.placements[0].positionMm.y,388);
        await page.fill("[name=levels]","1");
        await page.click("#cabinet button");
        await page.click("#accept");
        await page.locator("#decision").waitFor({state:"hidden"});
        assert.equal((await backup(page)).placements.length,0);
        await page.click("#undo");
        assert.equal(await page.inputValue("[name=levels]"),"4");
        assert.deepEqual(await backup(page),moved);
        await page.click("#front");
        await page.mouse.click(b.x,b.y);
        await page.locator("#inspector").waitFor();
        assert.equal(await page.inputValue("#placement [name=y]"),"388");
        await page.keyboard.press("Escape");
        await drag(page,420,540,45,20);
        assert.ok(await page.isEnabled("#redo"));
        await page.click("#redo");
        assert.equal(await page.inputValue("[name=levels]"),"1");
        await page.click("#undo");
        await saved(page);
        await reload(page);
        assert.deepEqual(await backup(page),moved);
    },{readPixels:true});

    await planner("invalid and oversized imports never replace good data, names stay inert",async page=>{
        await named(page,"안전한 원본");
        await register(page,"원본");
        await place(page,0,0);
        await saved(page);
        const source=await backup(page);
        const original=await records(page);
        await projects(page);
        const bad = structuredClone(source);
        bad.placements[0].overlapWith=["unknown"];
        for (const data of ["{bad", {...source,schemaVersion:888}, {...source,units:[]}, bad,
            " ".repeat(4194305), {...source,placements:[...source.placements,...source.placements]}]) {
            await upload(page,data);
            await page.locator("#project-error:not(:empty)").waitFor();
            await ready(page);
            assert.equal(await page.locator("#decision[open]").count(),0);
        }
        assert.deepEqual(await records(page),original);
        await page.click("#close-projects");
        assert.deepEqual(await backup(page),source);
        const label='<img src=x onerror="window.injected=1">';
        const safe = {...source,name:label,id:"distinct-import"};
        safe.collectibles[0].name=label;
        await projects(page);
        await upload(page,safe);
        await closed(page);
        assert.equal(await name(page),label);
        assert.equal(await page.locator("#items img,header img").count(),0);
        assert.equal(await page.evaluate(()=>!!window.injected),false);
        assert.deepEqual(await backup(page),safe);
    });

    await planner("aborted transaction, quota error, unsaved switch guard and successful retry",async page=>{
        await named(page,"다른 작업");
        await named(page,"보호할 원본");
        const before=await records(page);
        await page.evaluate(()=>{
            window.failMode="abort";
            window.savedSignals=[];
            const status=document.querySelector("#save-state");
            new MutationObserver(()=>savedSignals.push(status.dataset.mode)).observe(status,{attributes:true});
            const put=IDBObjectStore.prototype.put;
            IDBObjectStore.prototype.put=function(...args) {
                if(window.failMode==="quota") throw new DOMException("full","QuotaExceededError");
                const request=put.apply(this,args);
                if(window.failMode==="abort") request.addEventListener("success",()=>this.transaction.abort());
                return request;
            };
        });
        await register(page,"아직 저장 전");
        await failed(page);
        assert.deepEqual(await records(page),before);
        assert.ok(!await page.evaluate(()=>savedSignals.includes("saved")));
        await page.evaluate(()=>window.failMode="quota");
        await page.click("#save");
        await failed(page);
        assert.match(await page.innerText("#storage-note"),/공간 부족/);
        await projects(page);
        await page.locator(".open-project").filter({hasText:"다른 작업"}).click();
        await page.locator("#decision").waitFor();
        await capture(page,"d-quota");
        await cancel(page);
        await page.click("#close-projects");
        assert.equal(await name(page),"보호할 원본");
        assert.equal((await backup(page)).collectibles[0].name,"아직 저장 전");
        assert.deepEqual(await records(page),before);
        await page.evaluate(()=>window.failMode="");
        await page.click("#save");
        await saved(page);
        await reload(page);
        assert.equal(await page.innerText("#count"),"1");
    });

    await planner("concurrent tabs cannot overwrite or delete a newer revision",async page=>{
        await named(page,"공유 장식장");
        const other=await page.context().newPage();
        try {
            other.setDefaultTimeout(7000);
            await other.goto(page.url());
            await other.locator("canvas").waitFor();
            assert.equal(await name(other),"공유 장식장");
            await named(page,"첫 탭의 수정","#rename");
            await saved(page);
            const latest=await records(page);
            await register(other,"다른 탭의 작업");
            await failed(other);
            assert.match(await other.innerText("#storage-note"),/다른 탭/);
            assert.deepEqual(await records(page),latest);
            assert.equal((await backup(other)).collectibles.length,1);
            await projects(other);
            await other.click(".delete-project");
            await other.click("#accept");
            await other.locator("#project-error:not(:empty)").waitFor();
            assert.deepEqual(await records(page),latest);
            await other.click(".open-project");
            await other.click("#accept");
            await closed(other);
            assert.equal(await name(other),"첫 탭의 수정");
            assert.equal(await other.innerText("#count"),"0");
        } finally { await other.close(); }
    });

    await planner("incompatible and damaged records survive recovery, blocked storage supports export",async page=>{
        await named(page,"정상 저장본");
        await page.evaluate(async ()=>{
            const req=indexedDB.open("smart-figure-planner");
            const db=await new Promise(resolve=>req.onsuccess=()=>resolve(req.result));
            const tx=db.transaction("projects","readwrite");
            const row={id:"broken",recordVersion:1,revision:"a",updatedAt:0,json:"{bad"};
            tx.objectStore("projects").put(row);
            tx.objectStore("projects").put({...row,id:"future",recordVersion:99});
            await new Promise(resolve=>tx.oncomplete=resolve);
            db.close();
            sessionStorage.setItem("sfp.current-project","broken");
        });
        const before=await records(page);
        await reload(page);
        await failed(page);
        await projects(page);
        assert.match(await page.innerText("#project-error"),/2건/);
        assert.equal(await page.locator(".open-project").count(),1);
        await page.click(".open-project");
        await closed(page);
        assert.equal(await name(page),"정상 저장본");
        assert.deepEqual(await records(page),before);
        await page.addInitScript(()=>Object.defineProperty(window,"indexedDB",{
            get(){throw new DOMException("disabled","SecurityError");}
        }));
        await reload(page);
        await failed(page);
        await register(page,"오프라인 편집");
        await page.click("#save");
        await failed(page);
        assert.equal((await backup(page)).collectibles[0].name,"오프라인 편집");
    });

    await planner("unapplied cabinet and placement drafts survive cancelled project switches",async page=>{
        await named(page,"프로젝트 A");
        await named(page,"프로젝트 B");
        await page.fill("[name=widthMm]","678");
        await projects(page);
        await page.locator(".open-project").filter({hasText:"프로젝트 A"}).click();
        assert.match(await page.innerText("#question"),/작성 중/);
        await cancel(page);
        await page.click("#close-projects");
        assert.equal(await page.inputValue("[name=widthMm]"),"678");
        assert.equal(await name(page),"프로젝트 B");
        assert.equal((await backup(page)).cabinet.widthMm,900);
        await page.fill("[name=widthMm]","900");
        await register(page,"미리보기");
        await page.click(".place-unit");
        await page.fill("#placement [name=x]","127");
        await projects(page);
        await page.locator(".open-project").filter({hasText:"프로젝트 A"}).click();
        await cancel(page);
        await page.click("#close-projects");
        assert.equal(await page.inputValue("#placement [name=x]"),"127");
        await page.keyboard.press("Escape");
        await page.click("#undo");
        assert.equal(await page.innerText("#count"),"0");
    });

    await planner("replacement rechecks the revision after the user approves",async page=>{
        await named(page,"교체 전");
        const copy=await backup(page);
        const other=await page.context().newPage();
        try {
            other.setDefaultTimeout(7000);
            await other.goto(page.url());
            await other.locator("canvas").waitFor();
            await projects(page);
            await upload(page,{...copy,name:"가져올 이름"});
            await page.locator("#decision").waitFor();
            await named(other,"검토 중 저장한 이름","#rename");
            await saved(other);
            await page.click("#accept");
            await page.locator("#project-error:not(:empty)").waitFor();
            assert.match(await page.innerText("#project-error"),/다른 탭/);
            assert.equal(JSON.parse((await records(page))[0].json).name,"검토 중 저장한 이름");
            assert.equal(await name(page),"교체 전");
        } finally { await other.close(); }
    });

    await planner("mobile projects, manual save, reopen and touch history",async page=>{
        // A touch can deliver pointer events without the usual follow-up click.
        const tab = page.locator("[data-tab=library]");
        const r = await tab.boundingBox();
        const tap = {pointerId:25,pointerType:"touch",isPrimary:true,clientX:r.x+15,clientY:r.y+15};
        await tab.dispatchEvent("pointerdown",tap);
        await tab.dispatchEvent("pointercancel",tap);
        await tab.dispatchEvent("pointerup",tap);
        assert.equal(await page.getAttribute("main","data-view"),"stage");
        await tab.dispatchEvent("pointerdown",tap);
        await tab.dispatchEvent("pointerup",tap);
        assert.equal(await page.getAttribute("main","data-view"),"library");
        await page.tap("[data-tab=stage]");
        await page.tap("#manage");
        await ready(page);
        await page.fill("#project-name","작은 전시");
        await page.tap("#create");
        await closed(page);
        await page.tap("[data-tab=library]");
        await register(page,"작은 상자");
        await page.tap("#undo");
        assert.equal(await page.innerText("#count"),"0");
        await page.tap("#redo");
        await page.tap("#save");
        await saved(page);
        await reload(page);
        await layout(page);
        await page.tap("[data-tab=library]");
        assert.equal(await page.innerText("#count"),"1");
        await page.tap("#manage");
        await ready(page);
        await page.waitForTimeout(400);
        await capture(page,"d-phone");
        await page.tap(".open-project");
        await closed(page);
        assert.equal(await name(page),"작은 전시");
        await layout(page);
    },phone);
}
