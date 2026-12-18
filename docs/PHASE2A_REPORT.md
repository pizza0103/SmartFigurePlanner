# Phase 2A · 로컬 플래너 기반 안정화

2026-12-19 KST · `codex/phase-2a-foundation` · **HQ 검토 대기**

[Phase 0](BASELINE.md)에서 확인한 빈 공간 드래그 예외, 카메라와 물체의 동시 이동, 모바일 뷰어 소실을 수정했다. 대소문자가 다른 모듈 경로와 개발 의존성 경고도 처리했다. 현재 앱은 여전히 큐브 3개를 조작하는 데모다. 수동 등록·저장·배치 판정과 Phase 2B는 시작하지 않았다.

## 기준과 변경 범위

- `v3-kickoff`의 기존 커밋 `9e1f65c`가 [검토된 Phase 1](PHASE1_FEASIBILITY.md)의 공통 조상이었다. 차이는 3커밋 앞섬, 0커밋 뒤처짐이었다. 병합 커밋 없이 `ff2f59053bf1eeca88f85d7ebc9232d6283b094c`로 전진한 뒤 별도 워크트리에서 분기했다. Phase 2A는 통합하지 않았다.
- [출처와 이용 조건](PRODUCT_DATA_SOURCES.md), 실험 코드, 표본과 저장 결과를 그대로 유지했다. `experiments/phase1` 트리 SHA는 `5746b87c2445c436f7800083b5e116817af1e8c0`이다. 앱은 실험 모듈이나 표본을 가져오지 않는다. Windows 빌드 산출물은 HTML·CSS·JS 각 1개였고 JS에서 표본 식별자와 실험 경로를 찾지 못했다.
- `f0ef240`에서 JavaScript·Three.js 0.185.1·Vite를 유지하며 수정과 [단위 회귀 검사](../tests/engine/Engine.regression.test.mjs), [브라우저 검사](../verification/browser.mjs)를 추가했다. `66f8f6b`에서 [Ubuntu 검사](../.github/workflows/foundation.yml)를 등록했다. 서비스 배포, AI, 외부 상품 조회, 인증은 포함하지 않았다.

## 수정 전후

Windows x64에서 기존 14건과 Phase 1 6건은 수정 전에도 통과했다. 앱 수정 전에 추가한 단위 검사 2건과 Edge 브라우저 검사 4개는 모두 실패했다. 이후 팬과 줌 전환을 확인하는 추가 단위 검사에서도 초기 카메라 위치와 설정값의 불일치를 재현했다.

| 검사 | 수정 전 | 수정 후 |
|---|---|---|
| 모듈 경로 | `engine.js`가 `SceneManager.js` 참조 | Git 파일명과 같은 `sceneManager.js`. Windows에서도 상대 경로의 대소문자를 검사한다. |
| 빈 공간 | 1440×1000에서 (360,750)부터 (400,770)까지 5회 이동 시 `null.position` 예외 6회 | 예외 0회. 좌측 버튼 회전, 우측 버튼 팬, 휠 줌 각각 화면 변화 확인 |
| 선택한 큐브 | (700,473) 클릭 후 (780,483)까지 드래그하면 카메라도 회전 | 물체 이동 후 상단 선반 영역 800×160 픽셀 일치. 놓은 다음 포인터를 움직여도 화면 불변 |
| 취소와 종료 | 두 입력 경로에 독립 리스너가 있고 취소 처리 없음 | 캔버스 밖 캡처 유지, 다른 포인터의 종료 무시, Escape·pointercancel·창 blur·캡처 상실 시 물체 원위치, 이후 재드래그 확인 |
| 모바일 | 390×844에서 캔버스 폭 0px | 390×721px. 터치 탭으로 선택 후 큐브만 이동, 빈 공간 터치로 회전 확인 |

[입력 처리](../js/engine.js)는 주 포인터 하나만 캡처한다. 이미 선택한 대상에 유효한 평면 교차점이 있을 때만 물체 이동을 시작한다. 3 CSS px 미만의 움직임은 클릭 여유로 두고 실제 드래그 뒤에는 다시 선택하지 않는다. 조작 중 휠 입력은 무시한다. [카메라](../js/controls.js)는 초기 위치에서 구면 좌표를 계산하고 팬으로 옮긴 중심을 기준으로 회전·줌한다.

[레이아웃](../css/style.css)은 폭 900px 이하에서 양쪽 패널을 뷰어 위 한 줄에 놓는다. 캔버스 안에서만 브라우저 기본 터치 제스처를 끈다. 각 크기로 변경한 직후와 새로고침 후에 뷰어와 WebGL2 캔버스의 경계가 같은지 검사했다.

| Windows 화면 크기 | 뷰어 CSS 크기 |
|---|---|
| 320×568 | 320×445 |
| 390×844 | 390×721 |
| 844×390 | 844×267 |
| 900×640 | 900×517 |
| 1440×1000 | 840×890 |

[초기 화면](evidence/phase-2a/desktop.png) · [물체 이동 후](evidence/phase-2a/dragged.png) · [모바일](evidence/phase-2a/mobile.png)

초기 화면의 SHA-256은 Phase 0 데스크톱 캡처와 일치했다. 캡처 3장은 기본 도형만 포함하며 PNG 부가 메타데이터가 없다. 비교는 동일 실행 내에서 수행하고 기기 간 픽셀 일치를 요구하지 않는다.

## 검증 결과

두 환경 모두 Node.js 24.20.0, npm 11.19.0, Playwright 1.62.1로 확인했다. 검사 대상은 Vite로 빌드한 앱이다.

| 환경 | 단위 검사 | 빌드 | 브라우저 | 전체 npm 감사 |
|---|---|---|---|---|
| Windows x64 · Edge 159.0.4402.55 | 23/23 | 19개 모듈, 237ms | 6/6 | 0건 |
| [Ubuntu 24.04.5 x64 · Chromium 151.0.7922.34](https://github.com/pizza0103/SmartFigurePlanner/actions/runs/50342212375) | 23/23 | 161ms | 6/6 | 0건 |

- 단위 검사 구성은 기존 14건, Phase 1 6건, 이번 회귀 3건이다. 두 환경에서 P1-02 표본 32개와 표현 3종의 저장 결과가 일치했다. Windows에서 기존 Phase 1 브라우저 실험도 다시 실행했고 페이지 오류는 0건이었다. 저장 결과를 덮어쓰지 않았다.
- 두 환경 모두 앱 페이지 예외와 검사 중 감지된 HTTP 400 이상 응답이 없었다. 390×844의 Ubuntu 뷰어는 390×723이었다. 모바일은 DPR 2의 터치 에뮬레이션이다. 창 포커스 상실과 pointercancel은 이벤트를 주입했고 캡처 상실은 캔버스가 직접 캡처를 해제해 검사했다.
- **남은 한계** — 두 환경 모두 최소화 JS 527.47 kB, gzip 132.56 kB로 Vite의 500 kB 경고가 남는다. 임계값은 바꾸지 않았다. 물리 휴대폰, 운영체제 수준의 앱 전환, Safari·Firefox, 다양한 실제 GPU 성능은 미검증이다. 겹침과 장식장 밖 배치를 막는 기능은 이번 범위에 없다.

## 개발 의존성 감사

변경 전 전체 감사는 종료 1이었다. 영향 패키지는 2개로 Vite가 critical, source-map-js가 high였다. Vite에는 여러 권고가 함께 표시됐다. 다음은 각 패키지의 대표 권고다.

| 경로 | 변경과 판단 |
|---|---|
| [Vite 개발 서버](https://github.com/advisories/GHSA-p4f5-76q4-ffq7) | 네트워크에 노출된 개발 서버에 영향을 준다. 8.2 계열 수정 기준은 8.2.5다. 8.2.2에서 8.2.6으로 패치하고 Rolldown 1.2.6 → 1.2.19를 확인했다. Node 엔진 조건은 유지됐다. |
| [PostCSS → source-map-js](https://github.com/advisories/GHSA-68fv-2mgg-jv7q) | 특정 인덱스 소스맵 처리 중 이벤트 루프가 정지할 수 있다. 수정 기준은 1.2.2다. PostCSS 8.5.26의 허용 범위 `^1.2.1` 안에서 1.2.1 → 1.3.0으로 잠금 파일을 갱신했다. |

강제 업그레이드는 사용하지 않았다. 변경 후 Windows에서 전체와 운영 전용 감사가 모두 종료 0, 보고 0건이었다. Linux에서도 전체 감사가 종료 0이었다. 감사 수치는 실행 당시 npm이 알고 있는 권고 범위다. 검증 서버는 루프백에서만 열었다.

## 재현

깨끗한 체크아웃에서 [.nvmrc](../.nvmrc)의 Node를 사용한다. Windows 기본 브라우저는 설치된 Edge다. Ubuntu에서는 아래 Chromium 설치 단계가 필요하다.

```sh
npm ci --ignore-scripts --no-audit --no-fund
# Ubuntu
npx --no-install playwright install chromium
npm run verify
npm audit --ignore-scripts
npm audit --omit=dev --ignore-scripts
```

`npm run verify`는 `npm test`, Phase 1 저장 증거 검사, `npm run test:browser`를 순서대로 실행한다. 마지막 명령은 새로 빌드하고 브라우저를 실행한다. 다른 Chromium 계열 채널은 `P2A_BROWSER`로 지정한다. 로컬 캡처는 `output/playwright/`에 생성되며 공개 증거를 자동으로 교체하지 않는다.

다음 결정은 HQ의 Phase 2A 검토와 통합 승인이다. 현재 브랜치에서 서비스 출시나 다음 단계 착수는 진행하지 않는다.
