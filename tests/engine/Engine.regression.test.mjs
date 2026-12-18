import assert from "node:assert/strict";
import test from "node:test";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { createCamera } from "../../js/camera.js";
import CameraControls from "../../js/controls.js";
import Engine from "../../js/engine.js";

test("relative imports match filename case even on Windows", () => {
    const files = readdirSync("js", { recursive: true }).filter(f => f.endsWith(".js"));
    for (const file of files) {
        const source = readFileSync(join("js", file), "utf8");
        for (const [, specifier] of source.matchAll(/from\s+["'](\.[^"']+)["']/g)) {
            const target = normalize(join(dirname(file), specifier));
            assert.ok(files.includes(target), file + " imports " + specifier);
        }
    }
});

test("empty press with no selection never starts an object drag", () => {
    const engine = Object.create(Engine.prototype);
    engine.selectedFigure = null;
    engine.getFigureAt = () => null;
    engine.updateDragIntersection = () => true;
    engine.dragOffset = { copy() { assert.fail("no offset for empty space"); } };
    engine.handleDragStart({ button: 0 });
    assert.equal(engine.isDragging, false);
});

test("pan preserves the orbit center and zoom starts at the rendered distance", () => {
    const camera = createCamera(800, 600);
    const controls = new CameraControls(camera);
    const radius = camera.position.length();
    const initial = camera.position.clone();
    controls.pan(20, 40);
    assert.ok(controls.target.length() > 0);
    controls.orbit(0, 0);
    assert.ok(camera.position.clone().sub(controls.target).distanceTo(initial) < 1e-9);
    controls.zoom(100);
    assert.ok(Math.abs(camera.position.distanceTo(controls.target) - radius - 1) < 1e-9);
});
