import * as THREE from "three";

const world = mm => mm / 1000;

// Slice through the two real bounding panels without moving the layout origin.
export function focusedGeometry(data,id) {
    const s = data.surfaces.find(s=>s.id===id);
    if (!s) return data;
    const panels = data.panels.filter(p=>p.module===s.module);
    const floor = panels.find(p=>p.center[1]+p.size[1]/2===s.yMm && ["bottom","shelf"].includes(p.kind));
    const ceiling = panels.find(p=>p.center[1]-p.size[1]/2===s.yMm+s.clearanceMm && ["top","shelf"].includes(p.kind));
    const base = s.yMm-floor.size[1], height = floor.size[1]+s.clearanceMm+ceiling.size[1];
    const walls = panels.filter(p=>["back","side"].includes(p.kind)).map(p=>{
        const start = Math.max(base,p.center[1]-p.size[1]/2);
        const end = Math.min(base+height,p.center[1]+p.size[1]/2);
        return {...p,size:[p.size[0],end-start,p.size[2]],center:[p.center[0],(start+end)/2,p.center[2]]};
    });
    return {...data,base,outer:[data.outer[0],height,data.outer[2]],panels:[floor,ceiling,...walls],surfaces:[s]};
}

export function cabinetView({ panels, color }) {
    const cabinet = new THREE.Group();
    for (const { kind, size, center } of panels) {
        const geometry = new THREE.BoxGeometry(...size.map(world));
        const colors = kind === "back" ? 0xc3dad8 : color ?? 0xfff6e8;
        // Shade the recessed edges while retaining the exact panel geometry.
        const vertices = geometry.getAttribute("position");
        const tones = [];
        for (let i = 0; i < vertices.count; i++) {
            const tone = kind !== "back" && vertices.getZ(i) < 0 ? 0.68 : 1;
            tones.push(tone,tone,tone);
        }
        geometry.setAttribute("color",new THREE.Float32BufferAttribute(tones,3));
        const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: colors, vertexColors:true }));
        mesh.position.set(...center.map(world));
        mesh.name = kind;
        const lines = new THREE.LineSegments(new THREE.EdgesGeometry(geometry),
            new THREE.LineBasicMaterial({ color: 0x526460, transparent: true, opacity: 0.42 }));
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
        scene.background = new THREE.Color(0xe9f1f0);
        const key = new THREE.DirectionalLight(0xfffbef, 2.35);
        key.position.set(-3, 6, 4);
        scene.add(new THREE.HemisphereLight(0xf9fffe, 0xbdcccf, 1.85), key);
        // A soft contact shadow grounds the cabinet without a real-time shadow pass.
        const pad = document.createElement("canvas");
        pad.width = pad.height = 256;
        const ctx = pad.getContext("2d");
        ctx.filter = "blur(16px)";
        ctx.fillStyle = "#193e40";
        ctx.fillRect(36,36,184,184);
        this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(),
            new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(pad),transparent:true,
                opacity:0.24,depthWrite:false}));
        this.shadow.rotation.x = -Math.PI/2;
        scene.add(this.shadow);
        this.guides = document.querySelector("#guides");
    }

    update(data) {
        const next = cabinetView(data);
        // Bake shelf shading into a single reusable rear-panel texture per cabinet.
        const strip = document.createElement("canvas");
        strip.width = 1;
        strip.height = 1024;
        const ctx = strip.getContext("2d");
        const back = data.panels.find(p=>p.kind === "back");
        const top = back.center[1]+back.size[1]/2;
        const scale = strip.height/back.size[1];
        ctx.fillStyle = "#879899";
        ctx.fillRect(0,0,1,strip.height);
        for (const s of data.surfaces) {
            if (s.module !== back.module) continue;
            const y = (top-s.yMm-s.clearanceMm)*scale;
            const height = s.clearanceMm*scale;
            const shade = ctx.createLinearGradient(0,y,0,y+height);
            shade.addColorStop(0,"#9cadad");
            shade.addColorStop(0.38,"#e2e9ea");
            shade.addColorStop(0.92,"#ffffff");
            shade.addColorStop(1,"#d8e1df");
            ctx.fillStyle = shade;
            ctx.fillRect(0,y,1,height);
        }
        this.shade?.dispose();
        this.shade = new THREE.CanvasTexture(strip);
        this.shade.colorSpace = THREE.SRGBColorSpace;
        for (const mesh of next.children) if (mesh.name === "back") mesh.material.map = this.shade;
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
        this.base = world(data.base ?? 0);
        const [w,,d] = data.outer.map(world);
        this.shadow.scale.set(w*1.5,d*1.6,1);
        this.shadow.position.set(w*0.04,this.base-0.001,-d*0.08);
        this.fit();
    }

    fit(front = false) {
        const { camera, controls } = this;
        const [w,h,d] = this.outer.map(world);
        // Allow for perspective when the model is especially wide or deep.
        const span = Math.max(h + d * 0.35, (w + d * 0.55) / camera.aspect, d * 0.85, w * 0.48);
        const radius = span * (front ? 2.65 : 2.48);
        controls.target.set(0, this.base + h / 2, 0);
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
            const v = new THREE.Vector3(x,y+this.base,z).project(camera);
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
        const inset = Math.min(34, viewer.clientWidth * 0.075, viewer.clientHeight * 0.075);
        guides.innerHTML = line(a,b,0,inset,this.outer[0]) +
            line(a,point(-w/2,h,d/2),-inset,0,this.outer[1]) +
            line(b,point(w/2,0,-d/2),inset/2,inset,this.outer[2]);
    }
}
