import * as THREE from "three";

const world = mm => mm / 1000;

export function cabinetView({ panels }) {
    const cabinet = new THREE.Group();
    for (const { kind, size, center } of panels) {
        const geometry = new THREE.BoxGeometry(...size.map(world));
        const colors = kind === "back" ? 0xb7c5df : 0xf5f6ff;
        const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: colors }));
        mesh.position.set(...center.map(world));
        mesh.name = kind;
        const lines = new THREE.LineSegments(new THREE.EdgesGeometry(geometry),
            new THREE.LineBasicMaterial({ color: 0x687999, transparent: true, opacity: 0.48 }));
        mesh.add(lines);
        cabinet.add(mesh);
    }
    return cabinet;
}

export class Studio {
    constructor(scene, controls, viewer) {
        this.scene = scene;
        this.controls = controls;
        this.viewer = viewer;
        this.camera = controls.camera;
        this.camera.fov = 30;
        scene.background = new THREE.Color(0xeff2fa);
        const key = new THREE.DirectionalLight(0xfff8f0, 2.15);
        key.position.set(-3, 6, 4);
        scene.add(new THREE.HemisphereLight(0xf9fbff, 0xa2b3d1, 1.75), key);
        this.guides = document.querySelector("#guides");
    }

    update(data) {
        const next = cabinetView(data);
        if (this.model) {
            this.scene.remove(this.model);
            this.model.traverse(node => {
                node.geometry?.dispose();
                node.material?.dispose();
            });
        }
        this.scene.add(next);
        this.model = next;
        this.outer = data.outer;
        this.fit();
    }

    fit(front = false) {
        const { camera, controls } = this;
        const [w,h,d] = this.outer.map(world);
        // Allow for perspective when the model is especially wide or deep.
        const span = Math.max(h + d * 0.35, (w + d * 0.55) / camera.aspect, d * 0.85, w * 0.48);
        const radius = span * 2.65;
        controls.target.set(0, h / 2, 0);
        Object.assign(camera.userData, { radius, theta: front ? 0 : 0.49, phi: Math.PI/2 - (front ? 0 : 0.26) });
        controls.minRadius = radius * 0.22;
        controls.maxRadius = radius * 5;
        controls.panSpeed = radius * 0.001;
        controls.zoomSpeed = radius * 0.0008;
        camera.near = radius / 1000;
        camera.far = radius * 15;
        camera.updateProjectionMatrix();
        controls.updateCameraPosition();
        this.lastFrame = null;
    }

    drawDimensions() {
        const { camera, viewer, guides } = this;
        if (guides.hidden || !viewer.clientWidth) return;
        camera.updateMatrixWorld();
        if (this.lastFrame?.equals(camera.matrixWorld)) return;
        this.lastFrame = camera.matrixWorld.clone();
        const [w,h,d] = this.outer.map(world);
        const point = (x,y,z) => {
            const v = new THREE.Vector3(x,y,z).project(camera);
            return [(1+v.x)*viewer.clientWidth/2, (1-v.y)*viewer.clientHeight/2];
        };
        const a = point(-w/2,0,d/2), b = point(w/2,0,d/2);
        const line = ([x,y],[u,v],offsetX,offsetY,label) => {
            const i = x + offsetX, j = y + offsetY, k = u + offsetX, l = v + offsetY;
            if (Math.hypot(k-i,l-j) < 24) return "";
            return `<path d="M${x},${y} L${i},${j} ${k},${l} ${u},${v}"/>
                <circle cx="${i}" cy="${j}" r="2"/><circle cx="${k}" cy="${l}" r="2"/>
                <text x="${(i+k)/2}" y="${(j+l)/2}">${label}</text>`;
        };
        const inset = Math.min(34, viewer.clientWidth * 0.075);
        guides.innerHTML = line(a,b,0,inset,this.outer[0]) +
            line(a,point(-w/2,h,d/2),-inset,0,this.outer[1]) +
            line(b,point(w/2,0,-d/2),inset/2,inset,this.outer[2]);
    }
}
