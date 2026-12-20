import test from "node:test";
import assert from "node:assert/strict";
import { Ray, Vector3, Box3, Texture } from "three";
import { dimension } from "../../js/domain/project.js";
import { footprint } from "../../js/domain/spatial.js";
import { placementMesh, shelfTarget } from "../../js/cabinet/placementView.js";

const shelves = [18,388].map(yMm => ({id:String(yMm),yMm,widthMm:864,depthMm:402,centerZMm:9,clearanceMm:354}));
const dimensions = {width:dimension(150,"measured"),height:dimension(240,"measured"),depth:dimension(50,"measured")};
const positionMm = {x:-135,y:388,z:20};

test("a narrow transparent photo fits the front elevation without shrinking its rotated hit box", () => {
    const texture=new Texture({width:50,height:200});
    const placement={positionMm,rotationDeg:45,unitId:"u"};
    const result={placement,item:{dimensions},state:"clear",surface:shelves[1]};
    const mesh=placementMesh(result,true,texture);
    assert.equal(mesh.geometry.parameters.depth,0.05);
    assert.equal(mesh.geometry.parameters.width,0.15);
    const plane=mesh.children.find(c=>c.material.map===texture);
    assert.ok(plane.material.transparent);
    assert.equal(plane.geometry.parameters.width,0.06);
    assert.equal(plane.geometry.parameters.height,0.24);
    assert.equal(mesh.rotation.y,Math.PI/4);
    assert.equal(placementMesh(result).material.visible,true);
});

test("oblique drag can land inside an open bay between projected support planes", () => {
    const grab = {offset:new Vector3(0.03,0.143,0.025),z:20};
    const eye = new Vector3(1.2,1.9,3.6);
    const rayAt = y => new Ray(eye,new Vector3(-0.105,y,0.045).sub(eye).normalize());
    assert.deepEqual(shelfTarget(rayAt(0.68),shelves,grab,false),{surfaceId:"388",x:-135,z:20});
    assert.equal(shelfTarget(rayAt(0.38),shelves,grab,false),null);
    assert.equal(shelfTarget(rayAt(1.1),shelves,grab,false),null);
});

test("rendered box uses the same bottom, XZ center and rotation as the domain", () => {
    for (const rotationDeg of [0,45,90]) {
        const placement = {id:"p",positionMm,rotationDeg,unitId:"u"};
        const mesh = placementMesh({ placement, item:{dimensions}, state:"clear",surface:shelves[1] });
        const bounds = new Box3().setFromObject(mesh);
        const size = bounds.getSize(new Vector3()).multiplyScalar(1000);
        const [w,d]=footprint({dimensions,rotationDeg});
        assert.ok(Math.abs(bounds.min.y*1000-388)<0.001);
        assert.ok(Math.abs(size.x-w)<0.001 && Math.abs(size.z-d)<0.001);
        assert.equal(mesh.position.x,-0.135);
        assert.equal(mesh.position.z,0.02);
        assert.equal(mesh.rotation.y,rotationDeg*Math.PI/180);
        assert.equal(mesh.userData.unitId,"u");
    }
});

test("unknown virtual items have a visible placeholder without changing the source", () => {
    const item={dimensions:{...dimensions,depth:dimension(null)}};
    const mesh=placementMesh({item,placement:{virtual:true,positionMm,rotationDeg:0},
        surface:shelves[1],state:"unknown"});
    assert.ok(mesh.geometry.parameters.depth>0);
    assert.ok(mesh.material.transparent);
    assert.equal(item.dimensions.depth.valueMm,null);
});

test("shelf ray preserves the grabbed point for oblique and front cameras across levels", () => {
    const grab = { offset:new Vector3(0.03,0.143,0.025), z:20 };
    for (const front of [true,false]) {
        for (const s of shelves) {
            const eye = new Vector3(front ? 0 : 1.2,front ? 0.75 : 1.9,3.6);
            const point = new Vector3(-0.135,s.yMm/1000,0.020).add(grab.offset);
            const ray = new Ray(eye,point.sub(eye).normalize());
            assert.deepEqual(shelfTarget(ray,shelves,grab,front),{surfaceId:s.id,x:-135,z:20});
        }
    }
    assert.equal(shelfTarget(new Ray(new Vector3(0,5,4),new Vector3(0,1,0)),shelves,grab,false),null);
});
