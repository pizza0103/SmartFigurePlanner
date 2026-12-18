import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";
import { preview } from "vite";

const output = "output/playwright";
await mkdir(output, { recursive: true });
const server = await preview({ preview: { host: "127.0.0.1", port: 0, open: false } });
const url = server.resolvedUrls.local[0];
let browser;
let failures = 0;
const desktop = { width: 1440, height: 1000 };
const settle = page => page.evaluate(() => new Promise(resolve =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
const capture = (page, name) => page.screenshot({ path: output + "/" + name + ".png", scale: "css" });

async function check(name, run, options = {}) {
    const page = await browser.newPage({ viewport: desktop, ...options });
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("response", response => {
        if (response.status() >= 400) errors.push(response.status() + " " + response.url());
    });
    try {
        await page.goto(url);
        await page.locator("#viewer canvas").waitFor({ state: "attached", timeout: 10000 });
        await settle(page);
        await run(page);
        assert.deepEqual(errors, []);
        console.log("PASS", name);
    } catch (error) {
        failures++;
        console.error("FAIL", name, error.message, errors);
    } finally {
        await page.close();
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
    browser = await chromium.launch({
        channel: process.env.P2A_BROWSER || (process.platform === "win32" ? "msedge" : "chromium"),
        args: ["--enable-unsafe-swiftshader"]
    });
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
    const phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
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
    assert.equal(failures, 0, failures + " browser checks failed");
} finally {
    await browser?.close();
    await server.close();
}
