import { displayChecks } from "./display.mjs";
import { alphaChecks } from "./alpha.mjs";
import { photoChecks } from "./photos.mjs";
import { persistenceChecks } from "./persistence.mjs";
import { frame, placementChecks } from "./placement.mjs";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium, firefox, webkit } from "playwright";
import { releaseChecks } from "./release.mjs";
import { preview } from "vite";

const output = "output/playwright";
await mkdir(output, { recursive: true });
const server = await preview({ preview: { host: "127.0.0.1", port: 0, open: false } });
const url = server.resolvedUrls.local[0];
const engine = process.env.SFP_ENGINE || "chromium";
const engines = { chromium, firefox, webkit };
let browser;
let failures = 0;
const desktop = { width: 1440, height: 1000 };
const settle = page => page.evaluate(() => new Promise(resolve =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
const capture = (page, name) => page.screenshot({ path: output + "/" + name + ".png", scale: "css" });

async function check(name, run, options = {}, demo = true) {
    if (process.env.SFP_CHECK && !process.env.SFP_CHECK.split(",").some(filter => name.includes(filter))) return;
    const {readPixels,prepare,ready="#viewer canvas",...contextOptions} = options;
    const context = await browser.newContext({ viewport: desktop, ...contextOptions });
    // Keep the last frame readable between on-demand draws only for pixel comparisons.
    if (readPixels) await context.addInitScript(()=>{
        const original = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function(type,options) {
            return original.call(this,type,type==="webgl2" ? {...options,preserveDrawingBuffer:true} : options);
        };
    });
    if (prepare) await context.addInitScript(prepare);
    const page = await context.newPage();
    const errors = [];
    context.on("weberror", event => errors.push(event.error().message));
    page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
    context.on("response", response => {
        if (response.status() >= 400) errors.push(response.status() + " " + response.url());
    });
    try {
        page.setDefaultTimeout(7000);
        await page.goto(demo ? url + "?demo=1" : url);
        await page.locator(ready).waitFor({ state: "attached", timeout: 10000 });
        await settle(page);
        await run(page);
        assert.deepEqual(errors, []);
        console.log("PASS", name);
    } catch (error) {
        failures++;
        const status = await page.locator("#storage-note").textContent({timeout:1000}).catch(()=>null);
        console.error("FAIL", name, error.stack, errors, status);
    } finally {
        await context.close();
    }
}

async function drag(page, x, y, dx, dy, button = "left") {
    await page.mouse.move(x, y);
    await page.mouse.down({ button });
    await page.mouse.move(x + dx, y + dy, { steps: 5 });
    await page.mouse.up({ button });
    await settle(page);
}

async function layout(page) {
    await settle(page);
    const rect = await page.locator("#viewer").boundingBox();
    const canvas = await page.locator("canvas").boundingBox();
    console.log("viewport", page.viewportSize(), "viewer", rect);
    assert.ok(rect.width > 0 && rect.height > 0, "collapsed viewport");
    assert.deepEqual(canvas, rect);
    assert.ok(rect.x >= 0 && rect.x + rect.width <= page.viewportSize().width);
    assert.ok(await page.evaluate(() => {
        const c = document.querySelector("canvas");
        return c.width > 0 && c.height > 0 && c.getContext("webgl2") !== null
            && document.documentElement.scrollWidth <= innerWidth;
    }));
}

try {
    assert.ok(Object.hasOwn(engines,engine),"SFP_ENGINE must be chromium, firefox or webkit");
    browser = await engines[engine].launch(engine === "chromium" ? {
        channel: process.env.P2A_BROWSER || (process.platform === "win32" ? "msedge" : "chromium"),
        args: ["--enable-unsafe-swiftshader"]
    } : {});
    console.log("Browser", browser.version());
    await check("desktop, empty orbit, right pan and wheel zoom", async page => {
        await layout(page);
        const before = await capture(page, "desktop");
        await drag(page, 360, 750, 40, 20);
        const orbit = await page.screenshot();
        assert.ok(!before.equals(orbit), "orbit inactive");
        await drag(page, 850, 700, -60, -20, "right");
        const pan = await page.screenshot();
        assert.ok(!orbit.equals(pan), "pan inactive");
        await page.mouse.wheel(0, 120);
        await settle(page);
        assert.ok(!pan.equals(await page.screenshot()), "zoom inactive");
    });
    await check("selected cube moves while shelves stay fixed", async page => {
        // A strip of shelves above the cubes must be pixel-identical throughout the drag.
        const shelves = () => page.screenshot({ clip: { x: 300, y: 120, width: 800, height: 160 } });
        const before = await shelves();
        const initial = await page.screenshot();
        await page.mouse.click(700, 473);
        await drag(page, 700, 473, 80, 10);
        const moved = await capture(page, "dragged");
        assert.ok(!moved.equals(initial), "cube did not move");
        assert.ok(before.equals(await shelves()), "camera moved with cube");
        await page.mouse.move(880, 520);
        assert.ok(moved.equals(await page.screenshot()), "drag stuck after release");
    });
    await check("capture, secondary pointer, cancellation and recovery", async page => {
        const canvas = page.locator("canvas");
        await canvas.evaluate(c => c.addEventListener("gotpointercapture", e => {
            c.dataset.captured = e.pointerId;
        }));
        const captured = () => canvas.evaluate(c => c.hasPointerCapture(Number(c.dataset.captured)));
        await page.mouse.click(700, 473);
        const initial = await page.screenshot();
        for (const reason of ["Escape", "pointercancel", "blur", "capture loss"]) {
            await page.mouse.move(700, 473);
            await page.mouse.down();
            await page.mouse.move(780, 483);
            assert.ok(await captured(), "pointer not captured");
            await canvas.dispatchEvent("pointerup", { pointerId: 999, button: 0 });
            await page.mouse.wheel(0, 100);
            await settle(page);
            assert.ok(!initial.equals(await page.screenshot()), "drag inactive before " + reason);
            if (reason === "Escape") {
                await page.mouse.move(1200, 500);
                assert.ok(await captured(), "capture lost outside canvas");
                await page.keyboard.press("Escape");
            } else if (reason === "pointercancel") {
                await canvas.dispatchEvent("pointercancel", { pointerId: Number(await canvas.getAttribute("data-captured")) });
            } else if (reason === "blur") {
                await page.evaluate(() => window.dispatchEvent(new Event("blur")));
            } else {
                await canvas.evaluate(c => c.releasePointerCapture(Number(c.dataset.captured)));
            }
            await page.mouse.move(800, 500);
            await page.mouse.up();
            await settle(page);
            assert.ok(!await captured(), "capture stuck");
            assert.ok(initial.equals(await page.screenshot()), "rollback failed after " + reason);
        }
        await drag(page, 700, 473, 80, 10);
        assert.ok(!initial.equals(await page.screenshot()), "cannot drag after cancellation");
    });
    await check("resize and reload", async page => {
        for (const [width, height] of [[390,844], [320,568], [844,390], [900,640], [1440,1000]]) {
            await page.setViewportSize({ width, height });
            await layout(page);
            await page.reload();
            await layout(page);
        }
    });
    const phone = { viewport: { width: 390, height: 844 }, isMobile: engine !== "firefox", hasTouch: true, deviceScaleFactor: 2 };
    await check("mobile tap selects and touch drag moves only the cube", async page => {
        const shelves = () => page.screenshot({ clip: { x: 10, y: 130, width: 370, height: 120 } });
        const fixed = await shelves();
        const before = await page.screenshot();
        const session = await page.context().newCDPSession(page);
        const center = await page.locator("canvas").evaluate(canvas => {
            const rect = canvas.getBoundingClientRect();
            return Math.round(rect.top + rect.height * 0.46);
        });
        await page.touchscreen.tap(195, center);
        for (const [type, x] of [["touchStart", 195], ["touchMove", 225], ["touchMove", 245], ["touchEnd", null]]) {
            await session.send("Input.dispatchTouchEvent", { type, touchPoints: x ? [{ x, y: center }] : [] });
        }
        await settle(page);
        assert.ok(!before.equals(await page.screenshot()), "mobile cube did not move");
        assert.ok(fixed.equals(await shelves()), "touch drag also moved the camera");
    }, phone);
    await check("mobile portrait and touch orbit", async page => {
        await layout(page);
        await capture(page, "mobile");
        const initial = await page.screenshot();
        const session = await page.context().newCDPSession(page);
        for (const [type, x] of [["touchStart", 50], ["touchMove", 110], ["touchEnd", null]]) {
            await session.send("Input.dispatchTouchEvent", { type, touchPoints: x ? [{ x, y: 600 }] : [] });
        }
        await settle(page);
        assert.ok(!initial.equals(await page.screenshot()), "touch orbit inactive");
    }, phone);
    await check("planner geometry, rejection, camera and empty project", async page => {
        await layout(page);
        const text = selector => page.locator(selector).innerText();
        const scene = () => frame(page);
        assert.equal(await text("#outer"), "900 × 1500 × 420");
        assert.equal(await text("#inner"), "864 × 354 × 402");
        assert.equal(await text("#count"), "0");
        await capture(page, "planner");
        const initial = await scene();
        await page.fill("[name=widthMm]", "30");
        await page.click("#cabinet button");
        assert.match(await text("#cabinet .error"), /너비/);
        assert.equal(await text("#outer"), "900 × 1500 × 420");
        assert.ok(initial.equals(await scene()), "invalid edit changed the scene");
        await page.check("input[name=type][value=modular]");
        for (const [key,value] of Object.entries({widthMm:720, heightMm:400, depthMm:350, modules:3, levels:1}))
            await page.fill("[name=" + key + "]", String(value));
        await page.click("#cabinet button");
        await settle(page);
        assert.equal(await text("#outer"), "720 × 1200 × 350");
        assert.equal(await text("#inner"), "684 × 364 × 332");
        assert.equal(await page.locator("#surfaces p").count(), 3);
        const modular = await scene();
        assert.ok(!initial.equals(modular), "module geometry unchanged");
        await page.click("#front");
        assert.ok(!modular.equals(await scene()));
        await page.click("#fit");
        await drag(page, 520, 510, 70, 10);
        assert.ok(!modular.equals(await scene()), "planner orbit inactive");
        await page.click("#fit");
        await page.click("#measure");
        assert.ok(!await page.locator("#guides").isVisible());
        await page.click("#measure");
        assert.ok(await page.locator("#guides").isVisible());
        await page.click("#add");
        await page.fill("[name=name]", "미니어처 A");
        await page.fill("[name=width]", "80");
        await page.click("#editor .primary");
        assert.match(await text("#editor .error"), /출처/);
        await page.selectOption("[name=widthSource]", "measured");
        await page.fill("[name=height]", "182");
        await page.selectOption("[name=heightSource]", "manufacturer");
        await page.fill("[name=quantity]", "2");
        await page.click("#editor .primary");
        assert.match(await text("#items"), /보유 2개/);
        assert.match(await text("#items"), /80 × 182 × 미확인/);
        assert.ok(modular.equals(await scene()), "registration should not place anything");
        await page.click("#items .edit-item");
        assert.equal(await page.inputValue("[name=widthSource]"), "measured");
        await page.selectOption("[name=status]", "wishlist");
        await page.fill("[name=quantity]", "0");
        await page.click("#editor .primary");
        assert.match(await text("#editor .error"), /수량/);
        await page.fill("[name=quantity]", "3");
        await page.click("#editor .primary");
        assert.equal(await text("#count"), "1");
        assert.match(await text("#items"), /구매 예정 3개/);
        await capture(page, "modular");
        await page.fill("[name=modules]", "10");
        await page.click("#cabinet button");
        assert.equal(await text("#outer"), "720 × 4000 × 350");
        assert.equal(await page.locator("#surfaces p").count(), 10);
        assert.match(await text("#items"), /구매 예정 3개/);
        await page.waitForSelector('#save-state[data-mode="saved"]');
        await page.reload();
        await page.locator("canvas").waitFor();
        assert.equal(await text("#count"), "1");
        assert.equal(await text("#outer"), "720 × 4000 × 350");
        assert.match(await text("#items"), /구매 예정 3개/);
    }, {readPixels:true}, false);

    await check("responsive planner, mobile registration and edits", async page => {
        for (const [width,height] of [[320,568],[844,390],[960,620],[1024,768],[390,844]]) {
            await page.setViewportSize({width,height});
            await layout(page);
        }
        await capture(page, "phone");
        await page.tap("[data-tab=settings]");
        await page.fill("[name=levels]", "5");
        await page.tap("#cabinet button");
        await layout(page);
        assert.match(await page.innerText("#stage-type"), /5칸/);
        await page.tap("[data-tab=library]");
        await page.tap("#add");
        await page.fill("[name=name]", "별 모양 키링");
        await page.selectOption("[name=category]", "keyring");
        await page.fill("[name=height]", "55");
        await page.tap("#sources summary");
        await page.selectOption("[name=heightSource]", "estimated");
        await page.waitForTimeout(450); // Let the native tap highlight fade before capture.
        await capture(page, "registration");
        await page.tap("#editor .primary");
        assert.match(await page.innerText("#items"), /치수 확인 필요/);
        assert.equal(await page.locator(".place-unit").count(),0);
        await page.tap("#items .edit-item");
        await page.fill("[name=height]", "");
        await page.tap("#editor .primary");
        assert.match(await page.innerText("#items"), /미확인 × 미확인 × 미확인/);
        await page.tap("[data-tab=stage]");
        await layout(page);
    }, phone, false);
    await releaseChecks({check});
    await displayChecks({check,phone,settle,capture,layout});
    await alphaChecks({check,phone,layout,settle,capture});
    await placementChecks({check,settle,capture,drag,layout,phone});
    await persistenceChecks({check,settle,capture,drag,layout,phone});
    await photoChecks({check,settle,capture,drag,layout,phone});
    assert.equal(failures, 0, failures + " browser checks failed");
} finally {
    await browser?.close();
    await server.close();
}
