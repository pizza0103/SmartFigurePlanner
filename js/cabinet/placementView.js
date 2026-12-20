import * as THREE from "three";
import { provisional } from "../domain/spatial.js";

const toWorld = mm => mm / 1000;
const danger = r => ["overlap","outside","unsupported"].includes(r.state);

export function placementMesh(result, selected = false, texture) {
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
    if (surface.hook) mesh.userData.hangingMm = h;
    mesh.userData.rotationDeg = placement.rotationDeg;
    const stroke = { color: selected ? 0x00685c : 0x233151 };
    const material = placement.virtual
        ? new THREE.LineDashedMaterial({ ...stroke, dashSize:0.016, gapSize:0.008 })
        : new THREE.LineBasicMaterial(stroke);
    const outline = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry), material);
    outline.computeLineDistances();
    mesh.add(outline);
    if (texture) showPhoto(mesh,texture,result,selected);
    return mesh;
}

function showPhoto(mesh,texture,result,selected) {
    // Keep the box for raycasting. Fit the image inside the local XY elevation,
    // anchored at shelf height. Yaw is inherited from the physical proxy.
    const {width,height} = mesh.geometry.parameters;
    const image = texture.image;
    const scale = Math.min(width/image.width,height/image.height);
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(image.width*scale,image.height*scale),
        new THREE.MeshBasicMaterial({map:texture,side:THREE.DoubleSide,transparent:true,alphaTest:0.01}));
    plane.position.y = (image.height*scale-height)/2 * (result.surface.hook ? -1 : 1);
    mesh.material.visible = false;
    const outline = mesh.children[0].material;
    outline.color.copy(mesh.material.color);
    outline.transparent = true;
    outline.opacity = selected || danger(result) ? 1 : 0.38;
    mesh.add(plane);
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
        this.textures = new Map();
        this.fixtures = new THREE.Group();
        engine.scene.add(this.fixtures);
        this.boxes = new THREE.Group();
        this.focus = new THREE.Group();
        engine.scene.add(this.boxes, this.focus);
    }

    mesh(result,selected=false) {
        const mesh = placementMesh(result,selected);
        mesh.children[0].visible = !this.viewing;
        const photo = this.photos.get(result.item.id);
        if (!photo?.show) return mesh;
        const {blob} = photo;
        let entry = this.textures.get(blob);
        if (!entry) {
            const url = URL.createObjectURL(blob);
            entry = {url};
            this.textures.set(blob,entry);
            entry.texture = new THREE.TextureLoader().load(url, texture => {
                URL.revokeObjectURL(url);
                if (this.textures.get(blob) !== entry) return;
                texture.colorSpace = THREE.SRGBColorSpace;
                entry.ready = true;
                for (const group of [this.boxes,this.focus]) {
                    for (const node of group.children) {
                        if (node.photo === entry) showPhoto(node,texture,node.result,group === this.focus);
                    }
                }
                this.engine.requestRender();
            },undefined,() => URL.revokeObjectURL(url));
        }
        mesh.photo = entry;
        mesh.result = result;
        if (entry.ready) showPhoto(mesh,entry.texture,result,selected);
        return mesh;
    }

    collection(on) {
        this.viewing = on;
        for (const mesh of this.boxes.children) mesh.children[0].visible = !on;
        this.engine.requestRender();
    }

    sync(results, geometry, shelfId, photos=new Map()) {
        const visible = id => !shelfId || id===shelfId;
        this.surfaces = geometry.surfaces.filter(s=>visible(s.shelfId ?? s.id));
        for (const mesh of [...this.fixtures.children]) dispose(mesh);
        for (const p of geometry.parts) {
            if (!visible(p.shelfId)) continue;
            const {width,height,depth} = p.dimensions;
            const {x,y,z} = p.positionMm;
            const size = [width,height,depth].map(d=>toWorld(d.valueMm));
            const color = p.kind==="step" ? 0xb6d5d1 : p.kind==="pin" ? 0xffac43 : 0x354964;
            const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size),new THREE.MeshStandardMaterial({color}));
            mesh.position.set(toWorld(x),toWorld(y+height.valueMm/2),toWorld(z));
            this.fixtures.add(mesh);
        }
        this.photos = photos;
        for (const mesh of [...this.boxes.children]) dispose(mesh);
        for (const result of results) if (visible(result.shelf.id)) this.boxes.add(this.mesh(result));
        this.preview(null);
    }

    preview(result) {
        this.engine.requestRender();
        for (const node of [...this.focus.children]) dispose(node);
        for (const mesh of this.boxes.children) mesh.visible = mesh.userData.unitId !== result?.placement.unitId;
        if (!result) {
            const used = new Set(this.boxes.children.map(mesh=>mesh.photo));
            for (const [blob,entry] of this.textures) {
                if (used.has(entry)) continue;
                URL.revokeObjectURL(entry.url);
                entry.texture.dispose();
                this.textures.delete(blob);
            }
        }
        if (!result) return;
        const s = result.surface;
        const highlight = new THREE.Mesh(new THREE.PlaneGeometry(toWorld(s.hook?16:s.widthMm),toWorld(s.hook?16:s.depthMm)),
            new THREE.MeshBasicMaterial({ color:danger(result) ? 0xff5b4f : 0x009b8e,
                transparent:true, opacity:0.28, depthWrite:false, side:THREE.DoubleSide }));
        highlight.rotation.x = -Math.PI/2;
        highlight.position.set(toWorld(s.centerXMm??0),toWorld(s.yMm+(s.hook?-0.5:0.5)),toWorld(s.centerZMm));
        this.focus.add(highlight,this.mesh(result,true));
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
        return { unitId:mesh.userData.unitId, rotationDeg:mesh.userData.rotationDeg, hangingMm:mesh.userData.hangingMm,
            z:bottom.z*1000, offset:hit.point.sub(bottom) };
    }

    target(event, grab) {
        const rect = this.engine.renderer.domElement.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientY < rect.top ||
            event.clientX >= rect.right || event.clientY >= rect.bottom) return null;
        const ray = this.ray(event).ray;
        if (grab?.hangingMm) {
            // Match the grabbed point on the hanging box to the nearest projected peg.
            let best = null, limit = 36;
            for (const s of this.surfaces) {
                if (!s.hook) continue;
                const point = new THREE.Vector3(toWorld(s.centerXMm),toWorld(s.yMm-grab.hangingMm),toWorld(s.centerZMm))
                    .add(grab.offset).project(this.engine.camera);
                const distance = Math.hypot((point.x-this.engine.pointer.x)*rect.width/2,
                    (point.y-this.engine.pointer.y)*rect.height/2);
                if (distance<limit) {
                    best = {surfaceId:s.id,x:s.centerXMm,z:s.centerZMm};
                    limit = distance;
                }
            }
            return best;
        }
        const front = Math.abs(this.engine.camera.userData.phi - Math.PI/2) < 0.04;
        const floors = this.surfaces.filter(s=>!s.accessoryId);
        const steps = this.surfaces.filter(s=>s.accessoryId && !s.hook);
        // A tread takes precedence only inside its actual footprint.
        for (const s of steps.reverse()) {
            const hit = shelfTarget(ray,[s],grab,front);
            if (hit && Math.abs(hit.x-s.centerXMm)<=s.widthMm/2) return hit;
        }
        const hit = shelfTarget(ray,floors,grab,front);
        // The open compartment also accepts library drops and shelf clicks.
        return hit ?? (!grab ? shelfTarget(ray,floors,null,true) : null);
    }
}
