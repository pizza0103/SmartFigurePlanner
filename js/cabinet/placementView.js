import * as THREE from "three";
import { provisional } from "../domain/spatial.js";

const toWorld = mm => mm / 1000;
const danger = r => ["overlap","outside","unsupported"].includes(r.state);

export function placementMesh(result, selected = false) {
    const { placement, item, surface } = result;
    const { x,y,z } = placement.positionMm;
    const { width, height, depth } = item.dimensions;
    // Stand-ins exist only in this rendering adapter.
    const w = width.valueMm ?? Math.min(90,surface.widthMm);
    const h = height.valueMm ?? Math.min(120,surface.clearanceMm);
    const d = depth.valueMm ?? Math.min(90,surface.depthMm);
    const uncertain = provisional(item.dimensions);
    const color = danger(result) ? 0xe15652 : uncertain ? 0xf2ac43 : placement.virtual ? 0x9865dc : 0x23a697;
    const transparent = uncertain || !!placement.virtual;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...[w,h,d].map(toWorld)),
        new THREE.MeshStandardMaterial({ color, transparent, opacity: transparent ? 0.62 : 1,
            emissive: selected ? 0x142a49 : 0x000000 }));
    mesh.position.set(toWorld(x),toWorld(y+h/2),toWorld(z));
    mesh.rotation.y = placement.rotationDeg * Math.PI/180;
    mesh.userData.unitId = placement.unitId;
    mesh.userData.rotationDeg = placement.rotationDeg;
    const stroke = { color: selected ? 0x00685c : 0x233151 };
    const material = placement.virtual
        ? new THREE.LineDashedMaterial({ ...stroke, dashSize:0.016, gapSize:0.008 })
        : new THREE.LineBasicMaterial(stroke);
    const outline = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry), material);
    outline.computeLineDistances();
    mesh.add(outline);
    return mesh;
}

const up = new THREE.Vector3(0,1,0);
const normal = new THREE.Vector3(0,0,1);

// Intersect at the actual grab height, then subtract all three components of the offset.
// In front view depth is ambiguous, so preserve Z and choose a compartment in elevation.
export function shelfTarget(ray, surfaces, grab, front) {
    const offset = grab?.offset ?? new THREE.Vector3();
    const point = new THREE.Vector3();
    const plane = new THREE.Plane();
    let best = null, score = Infinity;
    for (const s of surfaces) {
        const z = grab?.z ?? s.centerZMm;
        if (front || Math.abs(ray.direction.y) < 1e-5) {
            plane.set(normal, -toWorld(z)-offset.z);
            if (!ray.intersectPlane(plane,point)) continue;
            const elevation = point.y*1000;
            if (elevation < s.yMm-0.5 || elevation > s.yMm+s.clearanceMm+0.5) continue;
        } else {
            plane.set(up, -toWorld(s.yMm)-offset.y);
            if (!ray.intersectPlane(plane,point)) continue;
        }
        point.sub(offset).multiplyScalar(1000);
        if (Math.abs(point.z-s.centerZMm) > s.depthMm/2 + 0.5) continue;
        const distance = Math.abs(point.z-z);
        if (distance < score) {
            score = distance;
            best = { surfaceId:s.id, x:Math.round(point.x), z:Math.round(point.z) };
        }
    }
    // Oblique support planes project to narrow strips. Between them, accept
    // the open bay at the grabbed depth, leaving solid dividers unsupported.
    if (!best && !front && grab) return shelfTarget(ray,surfaces,grab,true);
    return best;
}

function dispose(node) {
    node.removeFromParent();
    node.traverse(part => {
        part.geometry?.dispose();
        part.material?.dispose();
    });
}

export class PlacementView {
    constructor(engine) {
        this.engine = engine;
        this.boxes = new THREE.Group();
        this.focus = new THREE.Group();
        engine.scene.add(this.boxes, this.focus);
    }

    sync(results, surfaces) {
        this.surfaces = surfaces;
        for (const mesh of [...this.boxes.children]) dispose(mesh);
        for (const result of results) this.boxes.add(placementMesh(result));
        this.preview(null);
    }

    preview(result) {
        this.engine.requestRender();
        for (const node of [...this.focus.children]) dispose(node);
        for (const mesh of this.boxes.children) mesh.visible = mesh.userData.unitId !== result?.placement.unitId;
        if (!result) return;
        const s = result.surface;
        const highlight = new THREE.Mesh(new THREE.PlaneGeometry(toWorld(s.widthMm),toWorld(s.depthMm)),
            new THREE.MeshBasicMaterial({ color:danger(result) ? 0xff5b4f : 0x009b8e,
                transparent:true, opacity:0.28, depthWrite:false, side:THREE.DoubleSide }));
        highlight.rotation.x = -Math.PI/2;
        highlight.position.set(0,toWorld(s.yMm+0.5),toWorld(s.centerZMm));
        this.focus.add(highlight,placementMesh(result,true));
    }

    ray(event) {
        this.engine.camera.updateMatrixWorld();
        this.engine.setRayFromPointer(event);
        return this.engine.raycaster;
    }

    pick(event) {
        this.boxes.updateMatrixWorld();
        this.focus.updateMatrixWorld();
        const objects = [...this.boxes.children,...this.focus.children].filter(m => m.visible && m.userData.unitId);
        const hit = this.ray(event).intersectObjects(objects,false)[0];
        if (!hit) return null;
        const mesh = hit.object;
        const bottom = mesh.position.clone();
        bottom.y -= mesh.geometry.parameters.height/2;
        return { unitId:mesh.userData.unitId, rotationDeg:mesh.userData.rotationDeg,
            z:bottom.z*1000, offset:hit.point.sub(bottom) };
    }

    target(event, grab) {
        const rect = this.engine.renderer.domElement.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientY < rect.top ||
            event.clientX >= rect.right || event.clientY >= rect.bottom) return null;
        const ray = this.ray(event).ray;
        const front = Math.abs(this.engine.camera.userData.phi - Math.PI/2) < 0.04;
        const hit = shelfTarget(ray,this.surfaces,grab,front);
        // The open compartment also accepts library drops and shelf clicks.
        return hit ?? (!grab ? shelfTarget(ray,this.surfaces,null,true) : null);
    }
}
