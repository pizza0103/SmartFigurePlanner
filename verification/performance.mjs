import { chromium } from "playwright";
import { preview } from "vite";
import { createProject, dimension } from "../js/domain/project.js";
import assert from "node:assert/strict";

const project = createProject("목록 성능 측정", {
    type:"integrated", modules:1, levels:4, widthMm:900, heightMm:1500, depthMm:420, panelMm:18, shelfMm:16
});
for (let i=0;i<300;i++) {
    const id = "c"+i;
    project.collectibles.push({ id, name:"전시 모형 "+i, category:"figure", status:"owned",
        productId:null, quantity:4, dimensions:{width:dimension(null),height:dimension(null),depth:dimension(null)} });
    for (let j=0;j<4;j++) project.units.push({id:id+"-"+j,collectibleId:id});
}

const server = await preview({preview:{host:"127.0.0.1",port:0,open:false}});
let browser;
try {
    browser = await chromium.launch({channel:process.env.P2A_BROWSER || (process.platform==="win32"?"msedge":"chromium"),
        args:["--enable-unsafe-swiftshader"]});
    const page = await browser.newPage({viewport:{width:1440,height:900}});
    await page.addInitScript(()=>{
        window.draws = 0;
        const gl = WebGL2RenderingContext.prototype;
        for (const name of ["drawElements","drawArrays"]) {
            const original = gl[name];
            gl[name] = function (...args) { window.draws++; return original.apply(this,args); };
        }
    });
    await page.goto(server.resolvedUrls.local[0]);
    await page.click("#manage");
    await page.waitForSelector("#projects:not([data-busy])");
    await page.setInputFiles("#backup",{name:"bench.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(project))});
    await page.waitForFunction(()=>document.querySelector("#count").textContent==="300");
    await page.waitForTimeout(500);
    const start = await page.evaluate(()=>window.draws);
    assert.ok(start>0);
    await page.waitForTimeout(2000);
    const idle = await page.evaluate(()=>window.draws)-start;
    await page.click("#front");
    await page.waitForFunction(n=>window.draws>n,start+idle);
    const stats = await page.evaluate(()=>{
        const field = document.querySelector("#search");
        const times = [];
        for(let i=0;i<11;i++) {
            field.value = i%2 ? "전" : "전시";
            const start = performance.now();
            field.dispatchEvent(new Event("input",{bubbles:true}));
            document.querySelector("#items").getBoundingClientRect();
            times.push(performance.now()-start);
        }
        times.sort((a,b)=>a-b);
        return {medianMs:times[5],rows:document.querySelectorAll("#items li").length};
    });
    console.log({browser:browser.version(),idleDraws2s:idle,...stats});
    if (await page.locator("#pages").count()) {
        assert.equal(idle,0);
        assert.equal(stats.rows,30);
        await page.click("#more");
        assert.equal(await page.locator(".edit-item strong").first().textContent(),"전시 모형 30");
        await page.click("#previous");
        assert.equal(await page.locator(".edit-item strong").first().textContent(),"전시 모형 0");
        await page.fill("#search","모형 299");
        assert.equal(await page.locator(".edit-item").count(),1);
        await page.click(".place-unit");
        assert.match(await page.innerText("#selected-title"),/299/);
        console.log("PASS pagination, search and preview of last item");
    }
} finally {
    await browser?.close();
    await server.close();
}
