import assert from "node:assert/strict";
import { frame, front, place } from "./placement.mjs";
import { backup, upload } from "./persistence.mjs";

// Original, procedurally drawn toy fixtures. No product images or network assets.
export async function toy(page,type="image/png",color="#009684") {
    const uri = await page.evaluate(([type,color])=>{
        const canvas=document.createElement("canvas");
        canvas.width=560;
        canvas.height=840;
        const ctx=canvas.getContext("2d");
        ctx.scale(4,4);
        function shape(x,y,w,h,r,fill,stroke=true) {
            ctx.beginPath();
            ctx.roundRect(x,y,w,h,r);
            ctx.fillStyle=fill;
            ctx.fill();
            if (stroke) {
                ctx.lineWidth=3;
                ctx.strokeStyle="#14304a";
                ctx.stroke();
            }
        }
        const cream="#fff2d7", ink="#14304a", gold="#ffb235";
        shape(67,11,6,28,3,ink);
        shape(60,3,20,20,10,gold);
        for (const x of [32,80]) {
            shape(x,149,28,49,12,cream);
            shape(x-7,180,42,27,10,color);
        }
        for (const x of [6,106]) shape(x,103,28,59,14,gold);
        shape(25,90,90,78,22,color);
        shape(42,113,56,37,10,cream);
        shape(52,126,22,9,4,ink,false);
        shape(80,126,9,9,4,gold,false);
        shape(4,33,132,73,28,cream);
        shape(18,46,104,46,20,ink,false);
        for (const x of [42,86]) shape(x,58,11,21,5,"#91fff0",false);
        return canvas.toDataURL(type);
    },[type,color]);
    return {name:"toy."+type.split("/")[1],mimeType:type,buffer:Buffer.from(uri.split(",")[1],"base64")};
}

const saved = page => page.locator('#save-state[data-mode="saved"]').waitFor();
const photo = async (page,file) => {
    await page.setInputFiles("#photo-file",file);
    await page.locator("#choose-photo:enabled").waitFor();
    assert.equal(await page.innerText("#item-error"),"");
    await page.locator("#photo-preview img").evaluate(img=>img.decode());
};
async function add(page,name,file) {
    await page.click("#add");
    await page.fill("#editor [name=name]",name);
    await photo(page,file);
    for (const [id,value] of [["width","180"],["height","270"],["depth","140"]]) await page.fill("#"+id,value);
    await page.selectOption("#common-source","measured");
    assert.ok(!await page.isVisible("#source-fields"));
    await page.click("#editor .primary");
}
const edit = page => page.locator(".edit-item").first().click();
const apply = page => page.click("#editor .primary");

export async function photoChecks({check,settle,capture,drag,phone}) {
    await check("photo upload, alpha, replacement, deletion, undo and portable backup",async page=>{
        const traffic=[];
        const origin=new URL(page.url()).origin;
        page.on("request",request=>{
            if (/^https?:/.test(request.url()))
                traffic.push({method:request.method(),origin:new URL(request.url()).origin});
        });
        const png=await toy(page);
        const webp=await toy(page,"image/webp","#f26845");
        await add(page,"민트 탐사 로봇",png);
        await place(page,0,-100,1);
        await saved(page);
        await page.reload();
        await page.locator(".thumbnail").waitFor();
        const pixels = () => page.locator("#items img").evaluate(async img=>{
            await img.decode();
            const c=document.createElement("canvas");
            c.width=img.naturalWidth;
            c.height=img.naturalHeight;
            const ctx=c.getContext("2d");
            ctx.drawImage(img,0,0);
            return [c.height,ctx.getImageData(0,0,1,1).data[3],...ctx.getImageData(c.width/2,c.height*0.75,1,1).data];
        });
        const first=await pixels();
        assert.deepEqual(first.slice(0,2),[640,0]);
        assert.ok(first[3]>first[2]);
        await front(page,settle);
        const visual=await frame(page);
        await edit(page);
        await page.uncheck("#show-photo");
        await apply(page);
        await settle(page);
        assert.ok(!visual.equals(await frame(page)),"photo mode must change rendered pixels");
        assert.deepEqual(await pixels(),first);
        await edit(page);
        await photo(page,webp);
        await page.check("#show-photo");
        await apply(page);
        const second=await pixels();
        assert.equal(second[1],0);
        assert.ok(second[2]>second[3]);
        await saved(page);
        await page.reload();
        assert.deepEqual(await pixels(),second);
        const copy=await backup(page);
        assert.equal(copy.photos.length,1);
        assert.equal(copy.project.collectibles[0].dimensions.depth.valueMm,140);
        await edit(page);
        await page.click("#remove-photo");
        await apply(page);
        assert.equal(await page.locator("#items img").count(),0);
        await page.click("#undo");
        assert.deepEqual(await pixels(),second);
        await page.click("#redo");
        await saved(page);
        await page.reload();
        await page.locator(".place-unit").waitFor();
        assert.equal(await page.locator("#items img").count(),0);
        assert.deepEqual(await backup(page),copy.project);
        await page.click("#manage");
        await page.locator("#projects:not([data-busy])").waitFor();
        for (const data of ["https://example.invalid/x","data:image/png;base64,AAAA"]) {
            await upload(page,{...copy,photos:[{...copy.photos[0],data}]});
            await page.locator("#project-error:not(:empty)").waitFor();
            assert.ok(!await page.isVisible("#decision"));
        }
        await upload(page,copy);
        await page.click("#accept");
        await page.locator("#projects").waitFor({state:"hidden"});
        assert.deepEqual(await pixels(),second);
        assert.deepEqual(await backup(page),copy);
        assert.deepEqual(traffic.filter(request=>request.method!=="GET" || request.origin!==origin),[]);
    },{readPixels:true},false);

    await check("photo shelf collision and rotation use the physical box",async page=>{
        await add(page,"민트 탐사 로봇",await toy(page));
        await place(page,0,-120,0);
        await add(page,"산호 탐사 로봇",await toy(page,"image/webp","#f26950"));
        await place(page,1,50,1);
        await add(page,"보라 탐사 로봇",await toy(page,"image/png","#8664ce"));
        await place(page,2,-100,2);
        const point=await front(page,settle);
        await page.locator("#notice").waitFor({state:"hidden"});
        await capture(page,"f-desktop");
        const a=point(-120,153,79), b=point(-100,523,79);
        await drag(page,a.x,a.y,b.x-a.x,b.y-a.y);
        assert.match(await page.innerText("#question"),/겹/);
        await page.click("#decision [value=cancel]");
        assert.match(await page.locator(".unit-actions option").first().innerText(),/1칸/);
        await page.locator(".place-unit").first().click();
        await page.selectOption("#placement [name=surface]",{index:1});
        await page.fill("#placement [name=x]","-120");
        assert.equal(await page.getAttribute("#spatial","data-state"),"overlap");
        await page.click("#quarter");
        assert.equal(await page.getAttribute("#spatial","data-state"),"clear");
        await page.fill("#placement [name=z]","130");
        assert.equal(await page.getAttribute("#spatial","data-state"),"outside");
        await page.fill("#placement [name=z]","9");
        await page.fill("#placement [name=x]","-80");
        await capture(page,"f-overlap");
        await page.click("#placement .primary");
        await page.click("#accept");
        await page.locator("#library").waitFor();
        assert.equal(await page.locator(".unit-flag[data-state=overlap]").count(),2);
    },{},false);

    await check("mobile photo registration, invalid replacements and reload",async page=>{
        await page.tap("#start-item");
        await page.fill("#editor [name=name]","햇살 탐사 로봇");
        await photo(page,await toy(page,"image/webp","#f49723"));
        assert.equal(await page.inputValue("#height"),"");
        await capture(page,"f-mobile");
        const png=await toy(page);
        const huge=Buffer.from(png.buffer);
        huge.writeUInt32BE(100000,16);
        for (const file of [{...png,mimeType:"image/jpeg"},{...png,buffer:huge},
            {...png,buffer:Buffer.from("not a photo")},{...png,buffer:Buffer.alloc(10485761)}]) {
            await page.setInputFiles("#photo-file",file);
            await page.locator("#item-error:not(:empty)").waitFor();
            assert.ok(await page.isVisible("#photo-preview img"));
        }
        await page.tap("#editor .primary");
        await saved(page);
        await page.reload();
        await page.tap("[data-tab=library]");
        await page.locator("#items img").waitFor();
        assert.match(await page.innerText("#items"),/미확인 × 미확인 × 미확인/);
        await edit(page);
        await photo(page,await toy(page,"image/jpeg"));
        await page.tap("#cancel");
        await page.tap(".place-unit");
        assert.equal(await page.getAttribute("#spatial","data-state"),"unknown");
    },phone,false);
}
