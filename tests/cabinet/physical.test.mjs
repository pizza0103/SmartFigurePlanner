import assert from "node:assert/strict";
import test from "node:test";
import { Box3, Vector3 } from "three";
import { cabinetGeometry } from "../../js/domain/cabinet.js";
import { cabinetView } from "../../js/cabinet/view.js";

for (const modules of [1, 10]) {
    test("every mesh matches its physical panel and support plane x" + modules, () => {
        const data = cabinetGeometry({ id:"case", type:"modular", modules, levels:3,
            widthMm:720, heightMm:1101, depthMm:350, panelMm:17, shelfMm:13 });
        const group = cabinetView(data);
        const box = new Box3().setFromObject(group);
        const mm = vector => vector.toArray().map(v => Math.round(v * 1000));
        assert.deepEqual(mm(box.getSize(new Vector3())), data.outer);
        assert.equal(group.children.length, data.panels.length);
        for (const [index, mesh] of group.children.entries()) {
            const bounds = new Box3().setFromObject(mesh);
            assert.deepEqual(mm(bounds.getSize(new Vector3())), data.panels[index].size);
            if (["shelf","bottom"].includes(data.panels[index].kind))
                assert.ok(data.surfaces.some(surface => surface.yMm === Math.round(bounds.max.y * 1000)));
        }
    });
}
