import assert from "node:assert/strict";
import test from "node:test";
import { cabinetGeometry } from "../../js/domain/cabinet.js";
import { createProject, changeCabinet, register, edit, dimension, serialize, deserialize } from "../../js/domain/project.js";

const spec = { type: "integrated", widthMm: 800, heightMm: 1200, depthMm: 400,
    panelMm: 18, shelfMm: 12, modules: 1, levels: 3 };
const project = () => createProject("작업실", spec);
const item = { name: "수집품", category: "figure", quantity: 2, status: "owned",
    dimensions: { width: dimension(80, "measured"), height: dimension(null), depth: dimension(40, "estimated") } };

test("integrated case has one rear, two sides, two caps and two shelves", () => {
    const { outer, surfaces, panels } = cabinetGeometry(project().cabinet);
    assert.deepEqual(outer, [800, 1200, 400]);
    assert.equal(panels.length, 7);
    assert.deepEqual(surfaces.map(s => [s.widthMm, s.clearanceMm, s.depthMm, s.yMm]),
        [[764,380,382,18], [764,380,382,410], [764,380,382,802]]);
    assert.deepEqual(panels.filter(p => p.kind === "shelf").map(p => p.size), [[764,12,382],[764,12,382]]);
});

for (const modules of [1,10]) {
    test("modular geometry with separate adjacent panels x" + modules, () => {
        const { outer, surfaces, panels } = cabinetGeometry({ ...spec, id: "case", type: "modular", modules, levels: 1 });
        assert.equal(outer[1], 1200 * modules);
        assert.equal(surfaces.length, modules);
        assert.equal(panels.length, 5 * modules);
        assert.equal(surfaces.at(-1).yMm, 1200 * (modules - 1) + 18);
        assert.equal(surfaces.at(-1).clearanceMm, 1164);
        assert.equal(new Set(surfaces.map(s => s.id)).size, modules);
    });
}

test("integer remainder and thickness changes conserve total height", () => {
    const before = project();
    const after = changeCabinet(before, { ...spec, heightMm: 1201, shelfMm: 15 });
    const original = cabinetGeometry(before.cabinet).surfaces;
    const next = cabinetGeometry(after.cabinet).surfaces;
    assert.deepEqual(next.map(s => s.id), original.map(s => s.id));
    assert.deepEqual(next.map(s => s.clearanceMm), [379,378,378]);
    assert.equal(next.at(-1).yMm + next.at(-1).clearanceMm, 1201 - 18);
    assert.equal(before.cabinet.heightMm, 1200);
});

test("impossible edits are atomic", () => {
    const p = project(), previous = serialize(p);
    for (const invalid of [{widthMm:36},{heightMm:62},{depthMm:18},{shelfMm:0},{panelMm:-1},
        {heightMm:0.5},{widthMm:Infinity},{levels:11},{modules:2},{type:"modular",modules:11},{modules:0}]) {
        assert.throws(() => changeCabinet(p, {...spec,...invalid}));
        assert.equal(serialize(p),previous);
    }
});

test("unknown axes stay unknown, numeric dimensions need provenance", () => {
    const p = register(project(),item);
    assert.deepEqual(p.collectibles[0].dimensions.height, { valueMm:null, source:"unknown" });
    assert.equal(p.collectibles[0].dimensions.depth.source,"estimated");
    for (const bad of [0,-1,0.5,"80",NaN]) assert.throws(() => dimension(bad,"measured"));
    assert.throws(() => dimension(1,"unknown"));
    assert.throws(() => dimension(null,"estimated"));
});

test("each category supports owned and planned units without adding placements", () => {
    let p = project();
    for (const category of ["figure","gashapon","acrylic","keyring","custom"]) {
        for (const status of ["owned","wishlist"]) p=register(p,{...item,category,status});
    }
    assert.equal(p.units.length,20);
    assert.equal(p.collectibles.filter(c=>c.status==="owned").length,5);
    assert.deepEqual(p.placements,[]);
});

test("editing preserves IDs of surviving units, product and provenance", () => {
    const p=project();
    p.products.push({id:"product",name:"원형"});
    const first=register(p,{...item,productId:"product"});
    const updated=edit(first,first.collectibles[0].id,{...item,quantity:3,status:"wishlist",name:"변경"});
    assert.deepEqual(updated.units.slice(0,2),first.units);
    assert.equal(updated.collectibles[0].productId,"product");
    assert.equal(updated.units.length,3);
    assert.equal(first.collectibles[0].name,item.name);
    assert.deepEqual(deserialize(serialize(updated)),updated);
    assert.deepEqual(edit(updated,updated.collectibles[0].id,item).units,first.units);
});

test("bad quantities, orphan references, duplicate IDs and future schemas are rejected", () => {
    for(const quantity of [0,1.2,-3,Infinity,"2",1e12]) assert.throws(()=>register(project(),{...item,quantity}));
    assert.throws(()=>register(project(),{...item,productId:"missing"}));
    const p=register(project(),item);
    assert.throws(()=>deserialize(JSON.stringify({...p,schemaVersion:999})));
    p.units[1].id=p.units[0].id;
    assert.throws(()=>serialize(p));
    assert.throws(()=>deserialize(JSON.stringify(p)));
});

test("placement contract rejects orphaned, repeated and wishlist units and invalid angles", () => {
    const p=register(project(),item);
    const surface=cabinetGeometry(p.cabinet).surfaces.at(-1);
    const placement={id:"one",unitId:p.units[1].id,surfaceId:surface.id,
        positionMm:{x:0,y:surface.yMm,z:0},rotationDeg:90};
    p.placements.push(placement);
    assert.deepEqual(deserialize(serialize(p)),p);
    assert.throws(()=>edit(p,p.collectibles[0].id,{...item,quantity:1}));
    assert.throws(()=>edit(p,p.collectibles[0].id,{...item,status:"wishlist"}));
    assert.throws(()=>changeCabinet(p,{...spec,levels:1}));
    for(const bad of [{unitId:"missing"},{rotationDeg:360},{surfaceId:"?"},{rotationDeg:-1}])
        assert.throws(()=>serialize({...p,placements:[{...placement,...bad}]}));
    assert.throws(()=>serialize({...p,placements:[placement,{...placement,id:"two"}]}));
});

test("the serialized contract excludes renderer data and rejects malformed arrays", () => {
    const p = register(project(), item);
    assert.throws(() => serialize({ ...p, camera: { zoom: 2 } }));
    assert.throws(() => serialize({ ...p, placements: "" }));
    assert.throws(() => deserialize(JSON.stringify({ ...p, products: {} })));
    p.collectibles[0].dimensions.width.mesh = {};
    assert.throws(() => serialize(p));
});

test("one and ten integrated levels have exact top clearances", () => {
    for (const levels of [1,10]) {
        const p = changeCabinet(project(), { ...spec, levels });
        const { surfaces, panels } = cabinetGeometry(p.cabinet);
        assert.equal(surfaces.length, levels);
        assert.equal(panels.filter(panel => panel.kind === "shelf").length, levels - 1);
        const top = surfaces.at(-1);
        assert.equal(top.yMm + top.clearanceMm + spec.panelMm, spec.heightMm);
    }
});
