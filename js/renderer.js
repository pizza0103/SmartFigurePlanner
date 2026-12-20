import * as THREE from "three";

export function createRenderer(width, height) {

    const canvas = document.createElement("canvas");
    const context = canvas.getContext("webgl2", { alpha: false, antialias: true });
    if (!context) return null;
    const renderer = new THREE.WebGLRenderer({ canvas, context });

    renderer.setSize(width, height);

    renderer.setPixelRatio(window.devicePixelRatio);

    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";

    return renderer;

}