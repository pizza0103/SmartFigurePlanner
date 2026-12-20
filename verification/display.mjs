import assert from "node:assert/strict";
import { backup, upload } from "./persistence.mjs";
import { toy } from "./photos.mjs";
import { frame, front, register } from "./placement.mjs";

const saved = page => page.locator('#save-state[data-mode="saved"]').waitFor();
async function fixture(page,name,category,size,color,quantity) {
    await page.click("#add");
    await page.fill("#editor [name=name]",name);
    await page.selectOption("#editor [name=category]",category);
    await page.fill("#editor [name=quantity]",String(quantity));
    await page.setInputFiles("#photo-file",await toy(page,"image/png",color));
    await page.locator("#photo-preview img").waitFor();
    for (const [i,axis] of ["width","height","depth"].entries()) await page.fill("#"+axis,String(size[i]));
    await page.selectOption("#common-source","measured");
    await page.click("#editor .primary");
}
async function put(page,i,label,x) {
    await page.locator(".place-unit").nth(i).click();
    await page.selectOption("#placement [name=surface]",{label});
    if (x!==undefined) await page.fill("#placement [name=x]",String(x));
    assert.equal(await page.getAttribute("#spatial","data-state"),"clear",await page.innerText("#spatial"));
    await page.click("#placement .primary");
}

export async function displayChecks({check,phone,settle,capture,layout}) {
    await check("display supports, hooks, history, focus, collection and photo backup",async page=>{
        await page.selectOption("#preset","modular");
        await page.fill("[name=widthMm]","720");
        await page.fill("#finish","#c59870");
        await page.click("#cabinet .primary");
        assert.equal(await page.innerText("#outer"),"720 × 1200 × 350");
        await page.selectOption("#focus-shelf",{index:2});
        await page.click("#add-riser");
        await page.fill("#accessory [name=cx]","-135");
        await page.fill("#accessory [name=span]","360");
        await page.click("#accessory .primary");
        await page.click("#add-rack");
        await page.fill("#accessory [name=cx]","-100");
        await page.click("#accessory .primary");
        assert.match(await page.innerText("#accessory-error"),/겹/);
        await page.fill("#accessory [name=cx]","193");
        await page.click("#accessory .primary");
        await page.click("#undo");
        assert.equal(await page.locator("#accessories button").count(),1);
        await page.click("#redo");
        assert.equal(await page.locator("#accessories button").count(),2);
        await fixture(page,"민트 탐사대","figure",[100,150,60],"#078e83",3);
        await fixture(page,"살구 캡슐","gashapon",[78,117,56],"#ed7442",3);
        await fixture(page,"라벤더 키링","keyring",[62,93,15],"#9072de",3);
        for (let i=0;i<3;i++) {
            await put(page,0,"2칸 · 받침대 1 · 3단",-255+i*120);
            await put(page,1,"2칸 · 받침대 1 · 1단",-255+i*120);
            await put(page,2,"2칸 · 걸이대 2 · 고리 "+(i+1));
        }
        await saved(page);
        await page.reload();
        await page.waitForSelector(".thumbnail");
        const data=await backup(page);
        assert.equal(data.project.placements.length,9);
        assert.equal(data.project.accessories.length,2);
        assert.equal(data.project.cabinet.color,"#c59870");
        await page.click("#manage");
        await upload(page,data);
        await page.click("#accept");
        await page.locator("#projects").waitFor({state:"hidden"});
        assert.deepEqual(await backup(page),data);
        await page.selectOption("#focus-shelf",{index:1});
        const empty=await frame(page);
        await page.selectOption("#focus-shelf",{index:2});
        await settle(page);
        assert.ok(!empty.equals(await frame(page)),"the focused shelf must show its own contents");
        await capture(page,"display-angled");
        await page.click("#front");
        await settle(page);
        await capture(page,"display-desktop");
        await page.click("#collection");
        assert.ok(await page.isHidden("#guides"));
        assert.ok(await page.isHidden("#key"));
        await page.click("#front");
        await settle(page);
        await capture(page,"display-gallery");
        await page.keyboard.press("Control+z");
        await page.mouse.click(720,500);
        assert.ok(await page.isHidden("#inspector"));
        await page.keyboard.press("Escape");
        assert.ok(await page.isVisible("#key"));
        assert.ok(await page.isVisible("#guides"));
        assert.deepEqual(await backup(page),data);
        await page.locator(".place-unit").last().click();
        await page.selectOption("#placement [name=surface]",{index:1});
        assert.match(await page.innerText("#spatial"),/사용 중/);
        await page.click("#placement .primary");
        assert.ok(await page.isVisible("#inspector"));
        await page.click("#close-placement");
        await page.setViewportSize({width:390,height:844});
        await page.click("[data-tab=stage]");
        await layout(page);
        await page.click("#front");
        await page.click("#zoom-in");
        await settle(page);
        await capture(page,"display-mobile");
        await page.click("[data-tab=library]");
        await page.locator(".place-unit").last().click();
        assert.ok(await page.isVisible("#inspector"));
        assert.equal(await page.inputValue("#placement [name=y]"),"561");
        assert.equal(await page.locator("#placement [name=surface]").evaluate(el=>el.selectedIndex),0);
        await page.click("#front");
        await settle(page);
        await capture(page,"display-hook");
    },{readPixels:true},false);

    await check("display peg drag snaps and cancel restores the previous anchor", async page=>{
        await page.click("#add-rack");
        await page.click("#accessory .primary");
        await register(page,"테스트 키링",{category:"keyring",size:[60,100,10]});
        await put(page,0,"1칸 · 걸이대 1 · 고리 1");
        await page.click(".place-unit");
        const screen = await front(page,settle);
        const start = screen(-80,210,14), end = screen(80,210,14);
        const x = ()=>page.inputValue("#placement [name=x]");
        await page.mouse.move(start.x,start.y);
        await page.mouse.down();
        await page.mouse.move(end.x,end.y,{steps:5});
        assert.match(await page.innerText("#notice"),/고리 3/);
        await page.keyboard.press("Escape");
        await page.mouse.up();
        assert.equal(await x(),"-80");
        await page.mouse.move(start.x,start.y);
        await page.mouse.down();
        await page.mouse.move(end.x,end.y,{steps:5});
        await page.mouse.up();
        assert.equal(await x(),"80");
        await page.click("#undo");
        await page.click(".place-unit");
        assert.equal(await x(),"-80");
    },{},false);

    await check("display desktop case on touch and accessory editing",async page=>{
        await page.tap("[data-tab=settings]");
        await page.selectOption("#preset","desktop");
        await page.tap("#cabinet .primary");
        await page.tap("[data-tab=settings]");
        assert.equal(await page.innerText("#inner"),"488 × 308 × 274");
        await page.tap("#add-riser");
        await page.tap("#accessory .primary");
        await page.tap("[data-tab=settings]");
        await page.tap("#accessories button");
        await page.fill("#accessory [name=amount]","2");
        await page.tap("#accessory .primary");
        await page.tap("[data-tab=settings]");
        assert.match(await page.innerText("#accessories"),/2단/);
        await page.tap("#accessories button");
        await page.tap("#remove-accessory");
        assert.equal(await page.locator("#accessories button").count(),0);
        await layout(page);
    },phone,false);
}
