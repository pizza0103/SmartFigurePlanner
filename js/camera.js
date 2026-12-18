import * as THREE from "three";

export function createCamera(width, height) {
    const camera = new THREE.PerspectiveCamera(
        60,
        width / height,
        0.1,
        1000
    );

    camera.position.set(5, 5, 5);

    camera.lookAt(0, 0, 0);

    const { radius, theta, phi } = new THREE.Spherical().setFromVector3(camera.position);
    Object.assign(camera.userData, { radius, theta, phi });
    return camera;
}
