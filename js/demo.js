import { FigureFactory } from "./figure/index.js";
import Cabinet from "./cabinet/Cabinet.js";

// Separate disposable scene. It has no access to planner state.
export function demo(engine) {
    document.body.className = "demo";
    document.querySelector("#app").innerHTML = `
        <header>카메라와 큐브 조작 데모</header>
        <main><aside>큐브를 선택한 뒤 드래그하세요.</aside>
        <section id="viewer"></section><aside>데모 전용</aside></main>
        <footer>이 화면은 내 장식장에 영향을 주지 않습니다.</footer>`;
    engine.viewer = document.querySelector("#viewer");
    if (!engine.start()) {
        const notice = document.createElement("p");
        notice.setAttribute("role","alert");
        notice.textContent = "이 브라우저에서 WebGL 2를 사용할 수 없어 3D 데모를 열 수 없습니다.";
        engine.viewer.append(notice);
        return;
    }
    const cabinet = new Cabinet();
    engine.sceneManager.add(cabinet.getMesh());
    for (const shelf of cabinet.getShelves()) engine.sceneManager.add(shelf.getMesh());
    for (const x of [-2, 0, 2]) {
        const figure = FigureFactory.create("demo_" + x, "Cube");
        figure.position.set(x, 0.5, 0);
        figure.update();
        engine.sceneManager.add(figure.getMesh());
    }
}
