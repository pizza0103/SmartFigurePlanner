import test from "node:test";
import assert from "node:assert/strict";
import { createProject, dimension, register, place, move, rotate, removePlacement, reviewCabinet,
    reviewEdit, reviewDelete, rename, filterCollection, previewPlacement, serialize } from "../../js/domain/project.js";
import { cabinetGeometry } from "../../js/domain/cabinet.js";
import { History, HISTORY_LIMIT, Session } from "../../js/session.js";
import { decode, encode, readRecord, checkRevision, MAX_BYTES } from "../../js/storage.js";

const spec = { type:"integrated", modules:1, widthMm:900, heightMm:1500, depthMm:420,
    levels:4, panelMm:18, shelfMm:16 };
const start = () => createProject("전시",spec);

test("photo edits share immutable blobs, track dirty state and follow deletion through history", async () => {
    const project=register(start(),item);
    const id=project.collectibles[0].id;
    const blob=new Blob(["fixture"],{type:"image/png"});
    const photos=new Map([[id,{blob,show:true}]]);
    const writes=[];
    const session=new Session(project,"a",{put:async (p,r,images)=>{writes.push(images); return "b";}});
    assert.ok(session.commit(project,photos));
    assert.ok(session.dirty);
    await session.save();
    assert.equal(writes[0].get(id).blob,blob);
    session.commit(rename(project,"변경"));
    session.commit(reviewDelete(session.project,id).apply({confirm:true,removeAffected:true}));
    assert.equal(session.photos.size,0);
    session.undo();
    assert.equal(session.photos.get(id).blob,blob);
    session.undo();
    assert.equal(session.dirty,false);
    session.undo();
    assert.equal(session.photos.size,0);
    assert.ok(session.dirty);
    session.redo();
    assert.equal(session.dirty,false);
    assert.throws(()=>session.commit(project,new Map([["orphan",{blob,show:true}]])));
    assert.throws(()=>session.commit(project,new Map([[id,{blob:"https://example.org",show:true}]])));
});

test("legacy rows stay readable and image records reject missing, invalid or unbound photos", () => {
    const p=register(start(),item);
    const row={id:p.id,recordVersion:1,json:encode(p),revision:"r",updatedAt:1};
    assert.equal(readRecord(row,p.id).photos.size,0);
    const image={show:false,blob:new Blob(["a"],{type:"image/webp"})};
    const photos=new Map([[p.collectibles[0].id,image]]);
    const next={...row,recordVersion:2,photos};
    assert.equal(readRecord(next,p.id).photos.get(p.collectibles[0].id),image);
    for (const invalid of [null,{},new Map(),new Map([["wrong",image]]),
        new Map([[p.collectibles[0].id,{...image,show:1}]])])
        assert.throws(()=>readRecord({...next,photos:invalid},p.id));
});
const item = { name:"Figure A", category:"figure", status:"owned", quantity:2,
    dimensions:{ width:dimension(120,"measured"), height:dimension(190,"manufacturer"), depth:dimension(100,"seller") }};
test("binary photo records read the same bytes and reject invalid rows", async () => {
    const p=register(start(),item);
    const id=p.collectibles[0].id;
    const data=new Uint8Array([1,2,3]).buffer;
    const photo={type:"image/png",data,show:true};
    const record={id:p.id,recordVersion:3,json:encode(p),revision:"r",updatedAt:1,
        photos:new Map([[id,photo]])};
    const restored=readRecord(record,p.id).photos.get(id);
    assert.equal(restored.show,true);
    assert.equal(restored.blob.type,"image/png");
    assert.deepEqual(await restored.blob.arrayBuffer(),data);
    for (const invalid of [{...photo,data:"bad"},{...photo,data:new ArrayBuffer(0)},
        {...photo,type:"image/jpeg"},{...photo,show:"true"},{...photo,extra:true}]) {
        assert.throws(()=>readRecord({...record,photos:new Map([[id,invalid]])},p.id));
    }
    assert.throws(()=>readRecord({...record,photos:new Map([["orphan",photo]])},p.id));
});

const target = (p,x=0,i=0) => ({ x,z:9,surfaceId:cabinetGeometry(p.cabinet).surfaces[i].id });
function example() {
    const a = register(start(),item);
    const b = register(a,{...item,name:"기념품",category:"custom",status:"wishlist",quantity:1});
    const c = place(b,b.units[0].id,target(b));
    return place(c,c.units[2].id,target(c,60),{allowOverlap:true});
}

test("history round trips registration, edits, quantity, placement, movement, rotation, removal and deletion", () => {
    const h = new History(start());
    const snapshots = [serialize(h.project)];
    for (const apply of [
        p=>rename(p,"새 이름"), p=>register(p,item),
        p=>reviewEdit(p,p.collectibles[0].id,{...item,name:"변경",quantity:3}).apply(),
        p=>place(p,p.units[2].id,target(p)),
        p=>move(p,p.placements[0].id,target(p,120,2)),
        p=>rotate(p,p.placements[0].id,45),
        p=>removePlacement(p,p.placements[0].id),
        p=>reviewDelete(p,p.collectibles[0].id).apply({confirm:true,removeAffected:true})
    ]) {
        h.commit(apply(h.project));
        snapshots.push(serialize(h.project));
    }
    for (const expected of snapshots.slice(0,-1).reverse()) {
        h.undo();
        assert.equal(serialize(h.project),expected);
    }
    assert.equal(h.canUndo,false);
    for (const expected of snapshots.slice(1)) {
        h.redo();
        assert.equal(serialize(h.project),expected);
    }
    assert.equal(h.canRedo,false);
});

test("compound cabinet edits restore deleted shelves and exact placements in one undo", () => {
    const a = register(start(),item);
    const b = place(a,a.units[0].id,target(a,200,3));
    const h = new History(b);
    const plan = reviewCabinet(b,{...spec,levels:1});
    assert.throws(()=>plan.apply());
    assert.equal(h.canUndo,false);
    h.commit(plan.apply({removeAffected:true}));
    assert.equal(h.project.placements.length,0);
    h.undo();
    assert.deepEqual(h.project,b);
    assert.equal(h.canUndo,false);
    h.redo();
    assert.equal(h.project.cabinet.levels,1);
});

test("deletion requires consent and preserves unrelated units while clearing stale overlap flags", () => {
    const p = example(), h = new History(p);
    const plan = reviewDelete(p,p.collectibles[0].id);
    assert.deepEqual(plan.removals,[p.placements[0].id]);
    assert.throws(()=>plan.apply());
    assert.throws(()=>plan.apply({confirm:true}));
    h.commit(plan.apply({confirm:true,removeAffected:true}));
    assert.deepEqual(h.project.units,[p.units[2]]);
    assert.equal(h.project.placements[0].id,p.placements[1].id);
    assert.equal(h.project.placements[0].overlapWith,undefined);
    h.undo();
    assert.deepEqual(h.project,p);
});

test("search combines filters and a partially displayed collectible matches both placement states", () => {
    const p = example();
    const results = opts => filterCollection(p,opts).map(c=>c.name);
    assert.deepEqual(results({query:"  FIGure ",category:"figure",status:"owned",display:"placed"}),["Figure A"]);
    assert.deepEqual(results({display:"unplaced"}),["Figure A"]);
    assert.deepEqual(results({status:"wishlist",display:"placed"}),["기념품"]);
    assert.deepEqual(results({status:"wishlist",category:"figure"}),[]);
});

test("previews, no-ops and invalid changes leave history intact and a new commit discards redo", () => {
    const p = register(start(),item);
    const h = new History(p);
    for (let x=0;x<15;x++) previewPlacement(p,p.units[0].id,target(p,x));
    h.commit(structuredClone(p));
    assert.throws(()=>h.commit({...p,name:""}));
    assert.equal(h.canUndo,false);
    h.commit(place(p,p.units[0].id,target(p,14)));
    h.undo();
    h.commit(rename(h.project,"새 전시"));
    assert.equal(h.canRedo,false);
    assert.throws(()=>h.commit(start()));
});

test("bounded history drops the oldest snapshot", () => {
    const h = new History(start());
    for (let i=0;i<HISTORY_LIMIT+3;i++) h.commit(rename(h.project,String(i)));
    let count=0;
    while(h.canUndo){ h.undo(); count++; }
    assert.equal(count,HISTORY_LIMIT);
    assert.equal(h.project.name,"2");
});

test("v1 backups preserve overlaps, source flags, wishlist, unknown axes and identity", () => {
    const p = register(example(),{...item,dimensions:{...item.dimensions,
        width:dimension(null),height:dimension(120,"estimated")}});
    const q = decode(encode(p));
    assert.deepEqual(q,p);
    assert.equal(q.placements[1].virtual,true);
    assert.equal(q.collectibles[2].dimensions.width.valueMm,null);
    assert.throws(()=>decode("{"));
    assert.throws(()=>decode(" ".repeat(MAX_BYTES+1)));
    assert.throws(()=>decode("가".repeat(Math.ceil(MAX_BYTES/3))));
});

test("backup rejects invalid references, versions, overlap lists, excessive counts and extra fields", () => {
    for (const corrupt of [
        p=>p.schemaVersion=2, p=>p.units[0].collectibleId="missing", p=>p.placements[1].overlapWith=[],
        p=>p.placements[0].overlapWith=null, p=>p.placements[0].surfaceId="missing",
        p=>p.units=Array(20001).fill(null), p=>p.extra="<script>", p=>p.placements[0].unitId=p.units[2].id
    ]) {
        const p = example();
        corrupt(p);
        assert.throws(()=>decode(JSON.stringify(p)));
    }
    const p=register(start(),item);
    const q=place(p,p.units[1].id,target(p));
    delete q.placements[0].virtual;
    assert.deepEqual(decode(encode(q)),q);
    q.placements[0].overlapWith=null;
    assert.throws(()=>decode(JSON.stringify(q)));
});

test("record validation rejects key mismatches, incompatible records and corrupted JSON", () => {
    const p=example();
    const row={recordVersion:1,id:p.id,revision:"r1",updatedAt:10,json:encode(p)};
    assert.deepEqual(readRecord(row,p.id).project,p);
    for(const change of [{recordVersion:2},{id:"wrong"},{json:"{}"},{revision:""},{updatedAt:null}])
        assert.throws(()=>readRecord({...row,...change},p.id));
});

test("revision mismatches block creation over an existing record, stale updates and resurrection", () => {
    checkRevision(null,null);
    checkRevision("a","a");
    for(const pair of [[null,"a"],["a",null],["a","b"]]) assert.throws(()=>checkRevision(...pair));
});

test("save completion cannot mark a newer edit saved, serial writes chain revisions", async () => {
    const writes=[];
    const db={put:(p,rev)=>new Promise(resolve=>writes.push({name:p.name,rev,resolve}))};
    const s=new Session(start(),null,db);
    s.commit(rename(s.project,"첫 번째"));
    const pending=s.save();
    assert.equal(s.dirty,true);
    assert.equal(s.revision,null);
    s.commit(rename(s.project,"두 번째"));
    writes[0].resolve("r1");
    await Promise.resolve();
    assert.equal(s.dirty,true);
    assert.equal(writes[1].rev,"r1");
    assert.equal(writes[1].name,"두 번째");
    writes[1].resolve("r2");
    await pending;
    assert.equal(s.revision,"r2");
    assert.equal(s.dirty,false);
});

test("failed save preserves last revision, history and the unsaved project for retry", async () => {
    const p=example();
    const db={put:async()=>{throw new Error("quota");}};
    const s=new Session(p,"r1",db);
    s.commit(rename(p,"편집 중"));
    await assert.rejects(s.save(),/quota/);
    assert.equal(s.dirty,true);
    assert.equal(s.revision,"r1");
    assert.equal(s.project.name,"편집 중");
    s.undo();
    assert.deepEqual(s.project,p);
    s.redo();
    db.put=async()=>"r2";
    await s.save();
    assert.equal(s.dirty,false);
});
