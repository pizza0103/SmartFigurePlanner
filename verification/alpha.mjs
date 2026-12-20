import assert from "node:assert/strict";
import { register, place, frame } from "./placement.mjs";

export async function alphaChecks({check,phone,layout,settle,capture}) {
    await check("three collection categories, shelf positions and responsive gallery",async page=>{
        await register(page,"숲속 탐험대",{quantity:2,size:[175,260,130]});
        await place(page,0,-195,2);
        await place(page,0,110,2);
        await register(page,"달빛 정원",{category:"acrylic",virtual:true,size:[205,210,75]});
        await place(page,1,-80,1);
        await register(page,"우주 캡슐",{category:"gashapon",quantity:3,size:[112,115,112]});
        await place(page,2,-180);
        await place(page,2,20);
        await place(page,2,220);
        await page.locator('#save-state[data-mode="saved"]').waitFor();
        assert.match(await page.innerText("#totals"),/배치 6개/);
        await page.reload();
        await page.locator(".place-unit").first().waitFor();
        await settle(page);
        await capture(page,"e-desktop");
        await page.setViewportSize({width:390,height:844});
        await layout(page);
        await capture(page,"e-mobile");
    },{},false);

    await check("registration errors, filtered list, preview shortcut and keyboard focus", async page=>{
        assert.match(await page.innerText("#save-state"), /새 프로젝트/);
        await register(page,"기존 모형");
        await page.fill("#search","일치하지 않음");
        await page.click("#add");
        await page.fill("#editor [name=name]","새 모형");
        await page.fill("#width","120");
        await page.click("#register-place");
        assert.equal(await page.locator(":focus").getAttribute("name"),"widthSource");
        assert.match(await page.innerText("#collectible .error"),/너비/);
        await page.selectOption("[name=widthSource]","measured");
        await page.click("#register-place");
        assert.match(await page.innerText("#selected-title"),/새 모형/);
        assert.equal(await page.getAttribute("#spatial","data-state"),"unknown");
        assert.ok(await page.locator("canvas:focus").count());
        await page.click("#close-placement");
        assert.equal(await page.innerText(".place-unit:focus"),"배치");
        assert.equal(await page.locator(".edit-item").count(),2);
        await page.click("#add");
        await page.selectOption("[name=category]","keyring");
        assert.ok(await page.isHidden("#register-place"));
        await page.click("#cancel");
        const initial = await frame(page);
        await page.click("#zoom-in");
        assert.ok(!initial.equals(await frame(page)));
        await page.click("#fit");
        assert.ok(initial.equals(await frame(page)));
    },{readPixels:true},false);

    await check("small phone registration, layout, expanded view and return to placement",async page=>{
        await page.setViewportSize({width:320,height:568});
        await page.tap("#start-item");
        await page.fill("#editor [name=name]","유리 정원");
        await page.tap("#register-place");
        await layout(page);
        assert.ok((await page.locator("canvas").boundingBox()).height>=200);
        await page.selectOption("#placement [name=surface]",{index:2});
        await page.tap("#quarter");
        await page.tap("#coordinates-toggle");
        assert.ok(await page.isVisible(".coordinates"));
        await page.fill("#placement [name=x]","70");
        await page.tap("#coordinates-toggle");
        await page.tap("#expand");
        await layout(page);
        assert.ok((await page.locator("canvas").boundingBox()).height>=400);
        await page.tap("#expand");
        assert.equal(await page.inputValue("#placement [name=x]"),"70");
        assert.equal(await page.inputValue("#placement [name=angle]"),"90");
        assert.equal(await page.inputValue("#placement [name=y]"),"758");
        await page.tap("#placement .primary");
        await page.locator("#inspector").waitFor({state:"hidden"});
        await page.locator('#save-state[data-mode="saved"]').waitFor();
        await page.reload();
        await page.tap("[data-tab=library]");
        assert.match(await page.innerText(".unit-actions option"),/3칸/);
        await page.tap(".place-unit");
        await settle(page);
        await capture(page,"e-small");
    },phone,false);
}
