import test from "node:test";
import assert from "node:assert/strict";
import { presets, cabinetGeometry } from "../../js/domain/cabinet.js";
import { displayGeometry, inspect } from "../../js/domain/spatial.js";
import { createProject, register, place, move, reviewEdit, changeCabinet, dimension,
    setAccessory, removeAccessory } from "../../js/domain/project.js";
import { encode, decode, decodeBackup, encodeBackup } from "../../js/storage.js";
import { History } from "../../js/session.js";

const blank = () => createProject("전시",presets.integrated);
const shelf = p => cabinetGeometry(p.cabinet).surfaces[0];
const riser = p => ({kind:"riser",shelfId:shelf(p).id,x:100,z:0,widthMm:240,
    stepDepthMm:80,stepHeightMm:50,count:3});
const rack = p => ({kind:"rack",shelfId:shelf(p).id,x:0,z:10,widthMm:300,
    heightMm:220,depthMm:80,count:3});
const item = (category="figure",w=60,h=100,d=40) => ({name:"샘플",category,status:"owned",quantity:2,
    dimensions:Object.fromEntries(["width","height","depth"].map((k,i)=>[k,dimension([w,h,d][i],"measured")]))});
const put = (p,i,s,x=s.centerXMm,z=s.centerZMm,rotationDeg=0) =>
    place(p,p.units[i].id,{surfaceId:s.id,x,z,rotationDeg});
const supports = p => displayGeometry(p).surfaces.slice(4);

test("editable cabinet sizes, stack seams and color survive serialization",()=>{
    for (const [type,spec] of Object.entries(presets)) {
        const p=createProject("치수",{...spec,widthMm:555,color:"#d0c0ab"});
        assert.equal(p.cabinet.type,type);
        assert.deepEqual(decode(encode(p)),p);
        const data=cabinetGeometry(p.cabinet);
        assert.deepEqual(data.outer,[555,spec.heightMm*spec.modules,spec.depthMm]);
        assert.equal(shelf(p).widthMm,555-2*spec.panelMm);
        assert.equal(data.surfaces.at(-1).yMm+data.surfaces.at(-1).clearanceMm,data.outer[1]-spec.panelMm);
    }
    assert.throws(()=>createProject("오류",{...presets.desktop,color:"red"}));
});

test("each solid step supports exactly its tread, including rotated edges and headroom",()=>{
    const base=blank(), p=register(setAccessory(base,riser(base)),item("gashapon"));
    const steps=supports(p);
    assert.deepEqual(steps.map(s=>[s.centerXMm,s.yMm,s.centerZMm]),[[100,68,80],[100,118,0],[100,168,-80]]);
    const q=put(p,0,steps[1],190,20);
    assert.equal(inspect(q)[0].state,"clear");
    assert.throws(()=>put(p,0,steps[1],191,20));
    assert.throws(()=>put(p,0,steps[1],190,20,90));
    assert.throws(()=>put(p,0,shelf(p),100,0));
    assert.throws(()=>put(register(p,item("figure",50,205)),2,steps[2]));
    assert.throws(()=>removeAccessory(q,q.accessories[0].id));
    assert.throws(()=>changeCabinet(q,{...presets.desktop,widthMm:300}));
    assert.throws(()=>setAccessory(q,{...riser(p),x:150}));
    assert.throws(()=>setAccessory(p,{...riser(p),count:0}));
    assert.throws(()=>setAccessory(p,{...rack(p),x:400}));
});

test("rack opening stays usable, hooks anchor the top and reject invalid attachments",()=>{
    const base=blank(), p=register(setAccessory(base,rack(base)),item("keyring"));
    const [a,b]=supports(p);
    const q=put(p,0,b);
    assert.equal(q.placements[0].positionMm.y+100,b.yMm);
    assert.throws(()=>put(p,0,b,1,10));
    assert.throws(()=>put(p,0,shelf(p),0,10));
    assert.throws(()=>put(register(p,item()),2,b));
    assert.throws(()=>put(register(p,item("keyring",30,230)),2,a));
    assert.throws(()=>place(q,q.units[1].id,{surfaceId:b.id,x:0,z:10},{allowOverlap:true}));
    const r=register(q,item("figure",60,110));
    assert.throws(()=>put(r,2,shelf(p),0,10),/겹/);
    assert.throws(()=>put(r,2,shelf(p),140,10));
    assert.doesNotThrow(()=>put(r,2,shelf(p),80,10));
    const moved=move(q,q.placements[0].id,{surfaceId:a.id,x:a.centerXMm,z:a.centerZMm});
    assert.equal(inspect(moved)[0].state,"clear");
    const edit=reviewEdit(q,q.collectibles[0].id,item("keyring",60,110));
    assert.equal(edit.apply().placements[0].positionMm.y,b.yMm-110);
});

test("physical parts block placements on edits, including 1 mm intersections between supports",()=>{
    const base=blank();
    const p=setAccessory(base,rack(base));
    const hanging=put(register(p,item("keyring")),0,supports(p)[1]);
    const q=put(register(hanging,item("figure",50,102)),2,shelf(p),0,10);
    assert.deepEqual(inspect(q).map(r=>r.state),["clear","clear"]);
    const plan=reviewEdit(q,q.collectibles[1].id,item("figure",50,103));
    assert.deepEqual(plan.removals,[q.placements[1].id]);
    assert.throws(()=>setAccessory(q,{...p.accessories[0],heightMm:219}));
    assert.throws(()=>setAccessory(q,{...riser(q),widthMm:80,x:0}));
    const tooWide=register(p,item("keyring",122));
    assert.throws(()=>put(tooWide,0,supports(p)[0]));
    const stacked=register(setAccessory(base,riser(base)),item());
    const t=supports(stacked)[0];
    assert.throws(()=>place(stacked,stacked.units[0].id,{surfaceId:t.id,x:100,z:101},{allowOverlap:true}));
    const occupied=put(stacked,0,t);
    assert.throws(()=>setAccessory(occupied,{...occupied.accessories[0],stepHeightMm:52}));
});

test("legacy backups, history, accessory edits and malformed restores",async()=>{
    const base=blank(), history=new History(base);
    const p=setAccessory(base,rack(base));
    history.commit(p);
    history.commit(setAccessory(p,{...p.accessories[0],count:5}));
    history.undo();
    assert.deepEqual(history.project,p);
    history.undo();
    assert.deepEqual(history.project,base);
    history.redo();
    const json=await encodeBackup(history);
    assert.deepEqual((await decodeBackup(json)).project,p);
    assert.equal(removeAccessory(p,p.accessories[0].id).accessories.length,0);
    for(const change of [{count:1e6},{kind:"other"},{shelfId:"invalid"},{heightMm:NaN},{extra:true}])
        assert.throws(()=>decode(JSON.stringify({...p,accessories:[{...p.accessories[0],...change}]})));
    const placed=put(register(p,item("keyring")),0,supports(p)[0]);
    for(const axis of ["x","y","z"]) {
        const clone=structuredClone(placed);
        clone.placements[0].positionMm[axis]++;
        assert.throws(()=>decode(JSON.stringify(clone)));
    }
});
