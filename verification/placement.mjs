import assert from "node:assert/strict";
import { PerspectiveCamera, Vector3 } from "three";

const button = ".place-unit";
const field = key => "#placement [name=" + key + "]";
const apply = "#placement .primary";
const text = (page,key) => page.inputValue(field(key));

export async function register(page,name,options = {}) {
    await page.click("#add");
    await page.fill("#editor [name=name]", name);
    if (options.category) await page.selectOption("[name=category]",options.category);
    if (options.virtual) await page.selectOption("[name=status]", "wishlist");
    if (options.quantity) await page.fill("[name=quantity]", String(options.quantity));
    await page.click("#sources summary");
    for (const [index,axis] of ["width","height","depth"].entries()) {
        const value = (options.size ?? [160,240,100])[index];
        if (value == null) continue;
        await page.fill("#" + axis, String(value));
        await page.selectOption("[name=" + axis + "Source]", options.estimated ? "estimated" : "measured");
    }
    await page.click("#editor .primary");
}

export async function place(page,index,x,level=0) {
    await page.locator(button).nth(index).click();
    await page.selectOption(field("surface"), { index:level });
    await page.fill(field("x"),String(x));
    await page.click(apply);
}

// Read the complete WebGL frame after the scheduled render, before compositing
// the HTML overlays. Check for actual cabinet pixels so two cleared buffers cannot pass.
export async function frame(page) {
    const snapshot = await page.locator("canvas").evaluate(canvas => new Promise(resolve => {
        requestAnimationFrame(() => {
            const copy = document.createElement("canvas");
            copy.width = canvas.width;
            copy.height = canvas.height;
            const context = copy.getContext("2d");
            context.drawImage(canvas,0,0);
            const { data } = context.getImageData(0,0,copy.width,copy.height);
            let painted = 0;
            for (let i=0;i<data.length;i+=4)
                if (data[i+3] && data[i] !== data[0]) painted++;
            resolve({painted,png:copy.toDataURL()});
        });
    }));
    assert.ok(snapshot.painted > 1000,"missing rendered cabinet");
    return Buffer.from(snapshot.png.split(",")[1],"base64");
}

// Project a known point on the default cabinet's front-facing box in CSS pixels.
export async function front(page,settle) {
    await page.click("#front");
    await settle(page);
    const r = await page.locator("canvas").boundingBox();
    const radius = Math.max(1500 + 420*0.35, (900 + 420*0.55)*r.height/r.width)*2.65;
    const focal = r.height/(2*Math.tan(Math.PI/12));
    return (x,y,z=59) => ({
        x:r.x + r.width/2 + x*focal/(radius-z),
        y:r.y + r.height/2 - (y-750)*focal/(radius-z)
    });
}

export async function placementChecks({check,settle,capture,drag,layout,phone}) {
    await check("oblique shelf transfer retains active selection across the divider", async page => {
        await register(page,"이동 모형");
        await place(page,0,0);
        await page.click(button);
        await settle(page);
        const r = await page.locator("canvas").boundingBox();
        const camera = new PerspectiveCamera(30,r.width/r.height,1,100000);
        camera.position.setFromSphericalCoords(Math.max(1647,1131/camera.aspect)*2.48,Math.PI/2-0.26,0.49);
        camera.position.y += 750;
        camera.lookAt(0,750,0);
        camera.updateMatrixWorld();
        const point = (x,y) => {
            const p = new Vector3(x,y,59).project(camera);
            return [r.x+(1+p.x)*r.width/2,r.y+(1-p.y)*r.height/2];
        };
        await page.mouse.move(...point(0,138));
        await page.mouse.down();
        await page.mouse.move(...point(0,310),{steps:6});
        assert.match(await page.innerText("#notice"),/1칸/);
        await page.mouse.move(...point(0,380));
        assert.match(await page.innerText("#notice"),/취소/);
        await page.mouse.move(...point(120,650),{steps:8});
        assert.match(await page.innerText("#notice"),/2칸/);
        await page.mouse.up();
        assert.ok(await page.isVisible("#inspector"));
        assert.equal(await text(page,"y"),"388");
        assert.equal(await text(page,"z"),"9");
        assert.ok(Math.abs(Number(await text(page,"x"))-120)<6);
        await capture(page,"f-transfer");
    }, {}, false);
    await check("preview, integer input, rotation, keyboard and unplace", async page => {
        await register(page,"전시 피규어");
        const scene = () => frame(page);
        const initial = await scene();
        await page.click(button);
        assert.equal(await text(page,"z"),"9");
        await page.keyboard.press("Shift+ArrowLeft");
        await page.keyboard.press("ArrowDown");
        await page.keyboard.press("r");
        assert.equal(await text(page,"x"),"-10");
        assert.equal(await text(page,"z"),"10");
        assert.equal(await text(page,"angle"),"90");
        await page.keyboard.press("Enter");
        assert.equal(await page.innerText(button),"위치 편집");
        await page.click(button);
        assert.equal(await text(page,"z"),"10");
        await page.fill(field("x"),"0.5");
        assert.match(await page.innerText("#spatial"), /정수/);
        await page.fill(field("x"),"390");
        await page.click(apply);
        assert.match(await page.innerText("#spatial"), /오른쪽/);
        await page.keyboard.press("Escape");
        await page.click(button);
        assert.equal(await text(page,"x"),"-10");
        await page.fill(field("angle"),"45");
        await page.fill(field("x"),"-174");
        await page.fill(field("z"),"40");
        await page.selectOption(field("surface"),{index:2});
        assert.equal(await text(page,"y"),"758");
        assert.equal(await page.getAttribute("#spatial","data-state"),"clear");
        await page.click(apply);
        assert.ok(!initial.equals(await scene()));
        await page.click(button);
        assert.equal(await text(page,"x"),"-174");
        assert.equal(await text(page,"angle"),"45");
        await page.click("#unplace");
        assert.equal(await page.innerText(button),"배치");
        assert.equal(await page.innerText("#count"),"1");
        await page.locator("#notice").waitFor({state:"hidden"});
        await page.locator('#save-state[data-mode="saved"]').waitFor();
        assert.ok(initial.equals(await scene()),"removal must restore the empty cabinet");
    }, {readPixels:true}, false);

    await check("wishlist, overlap consent, persistent warnings and provisional boxes", async page => {
        await register(page,"소장 피규어");
        await place(page,0,-100,1);
        await register(page,"아크릴 미니어처",{virtual:true, size:[200,185,90]});
        await place(page,1,30,1);
        assert.match(await page.innerText("#question"), /겹/);
        await page.click("#decision [value=cancel]");
        await page.locator("#decision").waitFor({state:"hidden"});
        assert.match(await page.innerText("#unit-label"),/구매 예정 · 가상/);
        await page.click("#close-placement");
        assert.equal(await page.locator(button).nth(1).innerText(),"배치");
        await place(page,1,30,1);
        await page.click("#accept");
        await page.locator("#library").waitFor();
        assert.equal(await page.locator(".unit-flag[data-state=overlap]").count(),2);
        await capture(page,"c-overlap");
        await place(page,1,150,1);
        assert.equal(await page.locator(".unit-flag[data-state=clear]").count(),2);
        await register(page,"크기 미확인",{size:[null,null,null]});
        await place(page,2,-190,0);
        await register(page,"추정 치수",{size:[155,205,90],estimated:true});
        await place(page,3,120,2);
        assert.equal(await page.locator(".unit-flag[data-state=unknown]").count(),2);
        await page.locator(button).nth(3).click();
        await page.fill(field("angle"),"45");
        assert.match(await page.innerText("#spatial"),/미검증/);
        await settle(page);
        await capture(page,"c-placement");
    }, {}, false);

    await check("cabinet and collectible changes preview and remove only affected placements", async page => {
        await register(page,"장식용 상자",{quantity:2});
        await place(page,0,-120);
        await place(page,0,300,3);
        await page.fill("[name=levels]","3");
        await page.click("#cabinet button");
        assert.match(await page.innerText("#consequences"), /지지면/);
        assert.match(await page.innerText("#accept"), /^1건/);
        await capture(page,"c-review");
        await page.click("#decision [value=cancel]");
        assert.match(await page.innerText("#summary"),/총 4칸/);
        await page.click(".edit-item");
        await page.fill("[name=quantity]","1");
        await page.click("#editor .primary");
        assert.match(await page.innerText("#consequences"), /수량 감소/);
        await page.click("#decision [value=cancel]");
        await page.fill("[name=quantity]","2");
        await page.selectOption("[name=status]","wishlist");
        await page.click("#editor .primary");
        await page.click("#accept");
        await page.locator("#editor").waitFor({state:"hidden"});
        assert.match(await page.innerText(".unit-flag"),/가상/);
        await page.click("#cabinet button");
        await page.click("#accept");
        await page.waitForFunction(() => document.querySelector("#summary").textContent.includes("총 3칸"));
        assert.deepEqual(await page.locator(".unit-actions option").allTextContents(),["#1 · 1칸","#2 · 미배치"]);
        await page.selectOption(".unit-actions select",{index:0});
        await page.click(button);
        assert.equal(await text(page,"x"),"-120");
        await page.click("#close-placement");
        await page.click(".edit-item");
        await page.fill("#height","600");
        await page.click("#editor .primary");
        assert.match(await page.innerText("#consequences"),/높이/);
        await page.click("#accept");
        await page.locator("#editor").waitFor({state:"hidden"});
        assert.equal(await page.innerText(button),"배치");
        assert.match(await page.innerText(".edit-item"), /구매 예정 2개/);
    }, {}, false);

    await check("library drop, cross-shelf offset, camera lock and cancelled or invalid drag", async page => {
        await register(page,"드래그 상자");
        const project = await front(page,settle);
        const canvas = page.locator("canvas");
        const rect = await canvas.boundingBox();
        const start = project(0,138,9);
        await page.locator(button).dragTo(canvas,{ targetPosition:{x:start.x-rect.x,y:start.y-rect.y} });
        assert.equal(await page.innerText(button),"위치 편집");
        const a = project(35,138);
        const b = project(155,508);
        const fixed = () => page.screenshot({clip:{x:480,y:280,width:480,height:120}});
        const emptyTop = await fixed();
        const lower = () => page.screenshot({clip:{x:520,y:500,width:400,height:310}});
        const before = await lower();
        await canvas.evaluate(c => c.addEventListener("gotpointercapture",e => c.dataset.id=e.pointerId));
        for (const reason of ["Escape","blur","pointercancel","lostcapture","outside","offscreen"]) {
            await page.mouse.move(a.x,a.y);
            await page.mouse.down();
            await page.mouse.move(b.x,b.y,{steps:3});
            await page.mouse.wheel(0,100);
            await settle(page);
            assert.match(await page.innerText("#notice"),/2칸/);
            assert.ok(!before.equals(await lower()), "preview did not move");
            if (reason === "Escape") await page.keyboard.press("Escape");
            if (reason === "blur") await page.evaluate(() => window.dispatchEvent(new Event("blur")));
            if (reason === "pointercancel")
                await canvas.dispatchEvent("pointercancel",{pointerId:Number(await canvas.getAttribute("data-id"))});
            if (reason === "lostcapture")
                await canvas.evaluate(c => c.releasePointerCapture(Number(c.dataset.id)));
            const endX = reason === "outside" ? project(480,138).x : reason === "offscreen" ? 1300 : b.x;
            await page.mouse.move(endX, b.y);
            await page.mouse.up();
            await settle(page);
            assert.ok(before.equals(await lower()), "failed to roll back " + reason);
            assert.ok(emptyTop.equals(await fixed()), "camera changed during " + reason);
        }
        await drag(page,a.x,a.y,b.x-a.x,b.y-a.y);
        assert.ok(emptyTop.equals(await fixed()), "camera moved with placement");
        assert.ok(!before.equals(await lower()));
        await page.mouse.click(b.x,b.y);
        await page.locator("#inspector").waitFor();
        assert.equal(await text(page,"y"),"388");
        assert.equal(await text(page,"z"),"9");
        assert.ok(Math.abs(Number(await text(page,"x"))-120)<=5,"lost horizontal grab offset");
        await capture(page,"c-drag");
    }, {}, false);

    await check("mobile placement, touch transfer and responsive inspector", async page => {
        await page.tap("[data-tab=library]");
        await register(page,"모바일 피규어");
        await page.tap(button);
        for (const [width,height] of [[320,568],[844,390],[390,844]]) {
            await page.setViewportSize({width,height});
            await layout(page);
        }
        await page.tap("#quarter");
        assert.equal(await text(page,"angle"),"90");
        await page.tap("#quarter");
        await page.tap(apply);
        await page.locator("#inspector").waitFor({state:"hidden"});
        await settle(page);
        const project = await front(page,settle);
        const session = await page.context().newCDPSession(page);
        const a = project(0,138);
        const b = project(-100,508);
        const touch = (type,p) => session.send("Input.dispatchTouchEvent",{type,touchPoints:p ? [p] : []});
        await touch("touchStart",a);
        await touch("touchMove",project(-50,323));
        await touch("touchMove",b);
        await settle(page);
        await touch("touchEnd");
        await session.detach();
        await page.waitForFunction(() => document.querySelector(".unit-actions option").textContent.includes("2칸"));
        await settle(page);
        await page.tap("[data-tab=library]");
        await page.locator("#library").waitFor();
        await page.tap(button);
        assert.equal(await text(page,"y"),"388");
        assert.ok(Math.abs(Number(await text(page,"x"))+100)<=6);
        assert.equal(await text(page,"angle"),"180");
        await page.waitForTimeout(450);
        await capture(page,"c-phone");
        await page.tap("#unplace");
        await page.tap("[data-tab=library]");
        assert.equal(await page.innerText(button),"배치");
    }, phone, false);
}
