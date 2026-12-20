import * as THREE from "three";

export default class CameraControls {
    constructor(camera) {
        this.camera = camera;
        this.target = new THREE.Vector3();
        this.rotationSpeed = 0.005;
        this.zoomSpeed = 0.01;
        this.panSpeed = 0.01;
        this.minRadius = 2;
        this.maxRadius = 20;
    }

    orbit(dx, dy) {
        const state = this.camera.userData;
        state.theta -= dx * this.rotationSpeed;
        state.phi = THREE.MathUtils.clamp(state.phi - dy * this.rotationSpeed, 0.1, Math.PI - 0.1);
        this.updateCameraPosition();
    }

    pan(dx, dy) {
        const forward = this.camera.getWorldDirection(new THREE.Vector3());
        const right = new THREE.Vector3().crossVectors(forward, this.camera.up).normalize();
        const up = new THREE.Vector3().crossVectors(right, forward).normalize();
        const movement = right.multiplyScalar(-dx * this.panSpeed).addScaledVector(up, dy * this.panSpeed);
        this.camera.position.add(movement);
        this.target.add(movement);
        this.camera.lookAt(this.target);
        this.onChange?.();
    }

    zoom(deltaY) {
        const state = this.camera.userData;
        state.radius = THREE.MathUtils.clamp(
            state.radius + deltaY * this.zoomSpeed, this.minRadius, this.maxRadius
        );
        this.updateCameraPosition();
    }

    updateCameraPosition() {
        const { radius, phi, theta } = this.camera.userData;
        this.camera.position.setFromSphericalCoords(radius, phi, theta).add(this.target);
        this.camera.lookAt(this.target);
        this.onChange?.();
    }
}
