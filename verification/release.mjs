import assert from "node:assert/strict";
import { backup, projects, upload } from "./persistence.mjs";
import { createProject } from "../js/domain/project.js";
import { presets } from "../js/domain/cabinet.js";
import { toy } from "./photos.mjs";

export async function releaseChecks({check}) {
    await check("release v1 photo project upgrades to v2 and survives undo and restore",async page=>{
        await page.getByRole("button",{name:"수집품 등록"}).press("Enter");
        assert.equal(await page.locator("#editor :focus").getAttribute("name"),"name");
        await page.locator("#editor [name=name]").fill("이전 사진");
        await page.setInputFiles("#photo-file",await toy(page));
        await page.locator("#photo-preview img").waitFor();
        await page.getByRole("button",{name:"등록",exact:true}).click();
        const old = await backup(page);
        assert.equal(old.project.schemaVersion,1);
        assert.equal(old.photos.length,1);
        await page.click("#add-riser");
        await page.click("#accessory .primary");
        const upgraded = await backup(page);
        assert.equal(upgraded.project.schemaVersion,2);
        assert.equal(upgraded.project.accessories.length,1);
        assert.deepEqual(upgraded.photos,old.photos);
        assert.deepEqual(upgraded.project.collectibles,old.project.collectibles);
        await page.getByRole("button",{name:"실행 취소",exact:true}).press("Enter");
        assert.deepEqual(await backup(page),old);
        await page.getByRole("button",{name:"다시 실행",exact:true}).press("Enter");
        await page.locator("#save-state[data-mode=saved]").waitFor();
        await page.reload();
        await page.locator("#save-state[data-mode=saved]").waitFor();
        assert.deepEqual(await backup(page),upgraded);
    },{},false);

    await check("release recovery when WebGL is unavailable",async page=>{
        const status = page.locator("#graphics-error");
        await status.waitFor({state:"visible",timeout:3500});
        assert.match(await status.innerText(),/WebGL 2/);
        assert.equal(await status.getAttribute("role"),"alert");
        assert.equal(await page.locator("#viewer canvas").count(),0);
        const project = createProject("WebGL 복구 검사",presets.integrated);
        await projects(page);
        await upload(page,project);
        await page.locator("#projects").waitFor({state:"hidden"});
        await page.reload();
        await page.locator("#graphics-error").waitFor();
        assert.deepEqual(await backup(page),project);
    },{
        ready:"#manage",
        prepare: () => {
            const getContext = HTMLCanvasElement.prototype.getContext;
            HTMLCanvasElement.prototype.getContext = function(type,...args) {
                return type.startsWith("webgl") ? null : getContext.call(this,type,...args);
            };
        }
    },false);
}
