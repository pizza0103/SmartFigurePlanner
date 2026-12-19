import test from "node:test";
import assert from "node:assert/strict";
import { cabinetGeometry } from "../../js/domain/cabinet.js";
import { createProject, register, dimension, serialize, deserialize, changeCabinet, edit,
    place, move, rotate, removePlacement, reviewCabinet, reviewEdit } from "../../js/domain/project.js";
import { bounds, inspect, footprint, intersects } from "../../js/domain/spatial.js";

const spec = { type:"integrated", modules:1, levels:2, widthMm:840, heightMm:800,
    depthMm:420, panelMm:20, shelfMm:20 };
const cells = p => cabinetGeometry(p.cabinet).surfaces;
const dims = (w=100,h=160,d=60) => ({ width:dimension(w,"measured"),
    height:dimension(h,"measured"), depth:dimension(d,"measured") });
const item = { name:"상자", quantity:3, category:"figure", status:"owned", dimensions:dims() };
const start = overrides => register(createProject("테스트",spec),{...item,...overrides});
const target = (p,x=0,z=10,i=0,rotationDeg=0) => ({ surfaceId:cells(p)[i].id,x,z,rotationDeg });
const add = (p,index,...args) => place(p,p.units[index].id,target(p,...args));
const box = (x,z,rotationDeg=0,y=20,dimensions=dims()) => ({ positionMm:{x,y,z}, rotationDeg, dimensions });

test("projected width/depth at 0, 45, 90 degrees", () => {
    for (const [angle, w, d] of [[0,100,60],[45,160/Math.sqrt(2),160/Math.sqrt(2)],[90,60,100]]) {
        const size = footprint(box(0,0,angle));
        assert.ok(Math.abs(size[0]-w)<1e-7 && Math.abs(size[1]-d)<1e-7);
    }
});
test("offset shelf boundaries include exact contact and exclude 1 mm overhang", () => {
    const [s] = cells(start());
    for (const [x,z,dx,dz,edge] of [[350,0,1,0,"right"],[-350,0,-1,0,"left"],
        [0,180,0,1,"front"],[0,-160,0,-1,"back"]]) {
        assert.equal(bounds(s,box(x,z)).state,"clear");
        assert.deepEqual(bounds(s,box(x+dx,z+dz)).edges,[edge]);
    }
    assert.equal(bounds(s,box(360,10,90)).state,"clear");
    assert.equal(bounds(s,box(360,10,45)).state,"outside");
});
test("new depth and odd back panel use the actual half-mm center", () => {
    const [s]=cells(changeCabinet(start(),{...spec,panelMm:17,depthMm:301}));
    assert.equal(s.centerZMm,8.5);
    assert.equal(bounds(s,box(0,-103,0,17)).state,"clear");
    assert.equal(bounds(s,box(0,-104,0,17)).state,"outside");
});
test("support and headroom are independent of horizontal bounds", () => {
    const [s]=cells(start());
    for (const y of [19,21]) assert.equal(bounds(s,box(0,0,0,y)).state,"unsupported");
    assert.equal(bounds(s,box(0,0,0,20,dims(100,370))).state,"clear");
    assert.deepEqual(bounds(s,box(0,0,0,20,dims(100,371))).edges,["top"]);
});
test("SAT handles edge contact, vertical contact and thin rotated boxes with overlapping AABBs", () => {
    const a=box(0,0);
    assert.equal(intersects(a,box(100,0)),false);
    assert.equal(intersects(a,box(99,0)),true);
    assert.equal(intersects(a,box(0,0,0,180)),false);
    assert.equal(intersects(a,box(0,0,0,179)),true);
    assert.equal(intersects(a,box(80,0,90)),false);
    assert.equal(intersects(a,box(79,0,90)),true);
    assert.equal(intersects(box(0,0,45),box(45,45,45)),false);
    assert.equal(intersects(box(0,0,45),box(42,42,45)),true);
    assert.equal(intersects(box(0,0,45),box(0,0,135)),true);
});
test("one placement per unit, identity across moves, removal keeps the library", () => {
    const p=add(start(),0);
    const id=p.placements[0].id;
    assert.throws(()=>add(p,0,120));
    assert.throws(()=>place(p,"missing",target(p)));
    assert.throws(()=>move(p,id,{...target(p),surfaceId:"missing"}));
    assert.throws(()=>move(p,id,target(p,0.5)));
    assert.throws(()=>move(p,id,target(p,351)));
    const moved=rotate(move(p,id,target(p,345,10,1)),id,90);
    assert.equal(moved.placements[0].id,id);
    assert.equal(moved.placements[0].positionMm.y,410);
    assert.throws(()=>rotate(moved,id,45));
    assert.deepEqual(removePlacement(moved,id).units,p.units);
    assert.deepEqual(removePlacement(moved,id).collectibles,p.collectibles);
    assert.equal(p.placements[0].positionMm.y,20);
});
test("wishlist is explicit in JSON and keyrings are registration-only", () => {
    const p=add(start({status:"wishlist"}),0);
    assert.equal(deserialize(serialize(p)).placements[0].virtual,true);
    assert.throws(()=>add(start({category:"keyring"}),0));
    p.placements[0].virtual=false;
    assert.throws(()=>serialize(p));
});
test("overlap needs explicit permission, is symmetric, and clears when separated", () => {
    const p=add(add(start(),0),1,100);
    assert.throws(()=>add(p,2,50),/겹/);
    const q=place(p,p.units[2].id,target(p,50),{allowOverlap:true});
    assert.deepEqual(inspect(q).map(r=>r.state),["overlap","overlap","overlap"]);
    assert.deepEqual(deserialize(serialize(q)),q);
    const id=q.placements[2].id;
    assert.throws(()=>move(q,id,target(p,99)));
    assert.deepEqual(inspect(move(q,id,target(q,50,10,1))).map(r=>r.state),["clear","clear","clear"]);
    assert.deepEqual(inspect(removePlacement(q,id)).map(r=>r.state),["clear","clear"]);
});
test("unknown footprint cannot certify its neighbours, known bounds still apply", () => {
    const p=add(start(),0);
    const q=register(p,{...item,quantity:1,dimensions:{...dims(),depth:dimension(null)}});
    const r=add(q,3,120);
    assert.deepEqual(inspect(r).map(v=>v.state),["unknown","unknown"]);
    assert.throws(()=>add(q,3,-355));
    assert.throws(()=>add(q,3,0,211));
    const estimated=add(start({dimensions:{...dims(),height:dimension(100,"estimated")}}),0);
    assert.equal(inspect(estimated)[0].state,"unknown");
});
test("cabinet preview preserves unchanged IDs and never moves items silently", () => {
    const p=add(add(start(),0),1,300,10,1);
    const changes={...spec,widthMm:600,levels:1};
    assert.throws(()=>changeCabinet(p,changes));
    const review=reviewCabinet(p,changes);
    assert.deepEqual(review.removals,[p.placements[1].id]);
    assert.throws(()=>review.apply());
    const next=review.apply({removeAffected:true});
    assert.deepEqual(next.placements,[p.placements[0]]);
    assert.deepEqual(next.units,p.units);
    assert.equal(p.placements.length,2);
});
test("editing dimensions, category, quantity and ownership previews affected units", () => {
    const p=add(add(start(),0),2,300);
    const id=p.collectibles[0].id;
    for(const data of [{...item,dimensions:dims(220)}, {...item,quantity:2}]) {
        assert.throws(()=>edit(p,id,data));
        const review=reviewEdit(p,id,data);
        assert.deepEqual(review.removals,[p.placements[1].id]);
        assert.deepEqual(review.apply({removeAffected:true}).placements,[p.placements[0]]);
    }
    assert.equal(reviewEdit(p,id,{...item,category:"keyring"}).removals.length,2);
    const plan=reviewEdit(p,id,{...item,status:"wishlist"});
    assert.equal(plan.affected.length,2);
    assert.throws(()=>plan.apply());
    assert.ok(plan.apply({confirm:true}).placements.every(v=>v.virtual));
});
test("new overlaps from edits never discard a neighbour", () => {
    const p=add(register(add(start(),0),{...item,quantity:1}),3,110);
    const editSpec={...item,dimensions:dims(140)};
    const plan=reviewEdit(p,p.collectibles[0].id,editSpec);
    assert.deepEqual(plan.removals,[p.placements[0].id]);
    assert.deepEqual(plan.apply({removeAffected:true}).placements,[p.placements[1]]);
});

test("serialized overlap acknowledgement must match both members of the actual pair", () => {
    const p=add(start(),0);
    const q=place(p,p.units[1].id,target(p,99),{allowOverlap:true});
    const changed=structuredClone(q);
    changed.placements[0].overlapWith=[];
    assert.throws(()=>deserialize(JSON.stringify(changed)),/겹침/);
    q.placements[1].positionMm.x=100;
    assert.throws(()=>serialize(q),/겹침/);
    assert.throws(()=>place(p,p.units[2].id,target(p),{allowOverlap:"yes"}));
    assert.throws(()=>place(p,p.units[2].id,target(p,351),{allowOverlap:true}));
});

test("review identifies exact units, old shelves, status changes and newly uncertain neighbours", () => {
    const p=add(register(add(start(),2),{...item,name:"다른 상자",quantity:1}),3,110);
    const editSpec={...item,status:"wishlist",dimensions:{...dims(),depth:dimension(null)}};
    const plan=reviewEdit(p,p.collectibles[0].id,editSpec);
    assert.deepEqual(plan.affected.map(a=>[a.ordinal,a.shelf]),[[3,1],[1,1]]);
    assert.match(plan.affected[0].reason,/보유 → 구매 예정/);
    assert.match(plan.affected[1].reason,/미확인/);
    assert.deepEqual(plan.removals,[]);
    const after=plan.apply({confirm:true});
    assert.deepEqual(after.placements.map(p=>p.id),p.placements.map(p=>p.id));
    assert.deepEqual(inspect(after).map(r=>r.state),["unknown","unknown"]);
});
