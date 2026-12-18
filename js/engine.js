import { createScene } from "./scene.js";
import { createCamera } from "./camera.js";
import { createRenderer } from "./renderer.js";
import CameraControls from "./controls.js";
import SceneManager from "./sceneManager.js";
import { FigureFactory } from "./figure/index.js";
import Cabinet from "./cabinet/Cabinet.js";
import * as THREE from "three";

export default class Engine {

    constructor() {
        this.viewer = document.getElementById("viewer");
        this.selectedFigure = null;
        this.isDragging = false;
        this.raycaster = new THREE.Raycaster();
        this.pointer = new THREE.Vector2();
        this.dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
        this.dragIntersection = new THREE.Vector3();
        this.dragOffset = new THREE.Vector3();
    }

    start() {

        const width = this.viewer.clientWidth;
        const height = this.viewer.clientHeight;

        this.scene = createScene();
        this.sceneManager = new SceneManager(this.scene);
        this.camera = createCamera(width, height);

        this.renderer = createRenderer(width, height);

        this.viewer.innerHTML = "";
        this.viewer.appendChild(this.renderer.domElement);
        this.controls = new CameraControls(this.camera);
        this.bindInput();
        window.addEventListener("resize", () => this.onResize());

        this.cabinet = new Cabinet();
        this.sceneManager.add(this.cabinet.getMesh());
        this.cabinet.getShelves().forEach(shelf => {

            this.sceneManager.add(shelf.getMesh());

        });

        const figures = [
            FigureFactory.create("figure_001", "Mario"),
            FigureFactory.create("figure_002", "Luigi"),
            FigureFactory.create("figure_003", "Peach")
        ];

        figures[0].position.set(-2, 0.5, 0);
        figures[1].position.set(0, 0.5, 0);
        figures[2].position.set(2, 0.5, 0);

        figures.forEach(figure => {

            figure.update();

            this.sceneManager.add(figure.getMesh());

        });
        this.animate();
    }

    bindInput() {
        const canvas = this.renderer.domElement;
        let active = null;

        const finish = (event, cancelled) => {
            if (!active || (event.pointerId != null && event.pointerId !== active.id)) return;
            const gesture = active;
            active = null;

            if (cancelled && gesture.origin) {
                this.selectedFigure.position.copy(gesture.origin);
                this.selectedFigure.update();
            }
            this.handleDragEnd(gesture);
            if (canvas.hasPointerCapture(gesture.id)) canvas.releasePointerCapture(gesture.id);

            // Native clicks also fire after captured drags. Select only on a stationary release.
            if (!cancelled && !gesture.moved && gesture.button === 0) {
                this.handleSelection(event);
            }
        };

        canvas.addEventListener("pointerdown", event => {
            if (active || !event.isPrimary || ![0, 2].includes(event.button)) return;
            canvas.setPointerCapture(event.pointerId);
            this.handleDragStart(event);
            active = {
                id: event.pointerId, button: event.button,
                x: event.clientX, y: event.clientY, moved: false,
                origin: this.isDragging ? this.selectedFigure.position.clone() : null
            };
        });
        canvas.addEventListener("pointermove", event => {
            if (!active || active.id !== event.pointerId) return;
            const dx = event.clientX - active.x;
            const dy = event.clientY - active.y;
            if (!active.moved && Math.hypot(dx, dy) < 3) return;
            active.moved = true;
            if (this.isDragging) this.handleDragMove(event);
            else if (active.button === 2) this.controls.pan(dx, dy);
            else this.controls.orbit(dx, dy);
            active.x = event.clientX;
            active.y = event.clientY;
        });
        canvas.addEventListener("pointerup", event => finish(event, false));
        canvas.addEventListener("pointercancel", event => finish(event, true));
        canvas.addEventListener("lostpointercapture", event => finish(event, true));
        window.addEventListener("blur", event => finish(event, true));
        window.addEventListener("keydown", event => {
            if (event.key === "Escape") finish(event, true);
        });
        canvas.addEventListener("contextmenu", event => event.preventDefault());
        canvas.addEventListener("wheel", event => {
            event.preventDefault();
            if (!active) this.controls.zoom(event.deltaY);
        }, { passive: false });
    }

    handleSelection(event) {

        this.selectedFigure = this.getFigureAt(event);

    }

    getFigureAt(event) {

        this.setRayFromPointer(event);

        const intersections = this.raycaster.intersectObjects(
            this.sceneManager.objects
        );

        return intersections[0]?.object.userData.figure ?? null;

    }

    setRayFromPointer(event) {

        const rect = this.renderer.domElement.getBoundingClientRect();

        this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

        this.raycaster.setFromCamera(this.pointer, this.camera);

    }

    handleDragStart(event) {

        this.isDragging =
            event.button === 0 &&
            this.selectedFigure != null &&
            this.getFigureAt(event) === this.selectedFigure;

        if (!this.isDragging || !this.updateDragIntersection(event)) {
            this.isDragging = false;
            return;
        }

        this.dragOffset
            .copy(this.selectedFigure.position)
            .sub(this.dragIntersection);

    }

    handleDragEnd(event) {

        if (event.button === 0) {
            this.isDragging = false;
        }

    }

    handleDragMove(event) {

        if (!this.isDragging) return;

        if (!this.updateDragIntersection(event)) return;

        this.selectedFigure.position
            .copy(this.dragIntersection)
            .add(this.dragOffset);

        this.selectedFigure.update();

    }

    updateDragIntersection(event) {

        this.setRayFromPointer(event);

        return this.raycaster.ray.intersectPlane(
            this.dragPlane,
            this.dragIntersection
        ) !== null;

    }

    onResize() {

        const width = this.viewer.clientWidth;
        const height = this.viewer.clientHeight;

        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();

        this.renderer.setSize(width, height, false);

    }

    animate = () => {

        requestAnimationFrame(this.animate);

        this.renderer.render(
            this.scene,
            this.camera
        );

    }

}
