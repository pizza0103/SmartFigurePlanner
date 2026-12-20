# Phase 2F-2 전시 환경

[사선 보기](evidence/phase-2f-2/display-angled.png) · [데스크톱 정면](evidence/phase-2f-2/display-desktop.png) · [감상 모드](evidence/phase-2f-2/display-gallery.png) · [모바일 집중 보기](evidence/phase-2f-2/display-mobile.png) · [키링 편집](evidence/phase-2f-2/display-hook.png)

## 사용과 판정 기준

- **기본 규격 불러오기**에서 일체형 4칸, 적층형 3개, 탁상형 1칸을 선택한 뒤 외경·두께·칸 수·색상을 수정한다. 적층형은 모듈별 크기를 입력한다. 내경 계산에는 뒷판과 양쪽 판, 모듈마다 맞닿는 상·하판이 반영된다.
- **전시 용품**에서 설치할 칸과 중심 X·Z를 정한다. 받침대는 앞에서 뒤로 높아지는 1~10개 직육면체다. 공통 너비와 단별 깊이·높이를 입력하면 각 단의 지지 범위와 위쪽 여유를 검사한다. 걸이대는 10 mm 기둥과 가로대, 8 mm 길이의 고리 1~10개로 구성했다. 고리당 키링 하나를 걸고, 고리 포함 높이를 입력한다. 고리 선택과 드래그로 옮길 수 있다.
- 같은 칸의 모든 지지면을 함께 검사한다. 용품 관통과 경계 초과를 막고, 걸이 아래 빈 공간은 사용할 수 있다. 수집품 간 겹침은 기존 확인 절차를 유지한다. 연결이 끊기는 용품 변경은 배치 해제 후 가능하다. 프로젝트당 용품은 최대 100개다. 고정된 직육면체 기준으로 계산하며 하중·흔들림·재질 변형은 다루지 않는다.
- **한 칸 집중**은 원래 좌표를 유지한다. **감상 모드**는 치수와 판정 윤곽선을 숨기고 카메라 조작을 허용한다. 편집으로 돌아오면 경고가 다시 표시된다.
- 기존 v1 프로젝트와 사진 백업을 읽는다. 탁상형·사용자 색상·용품 적용 시 프로젝트 형식이 v2가 된다. 이전 앱에서는 v2를 열 수 없다. 사진 백업 형식과 IndexedDB 버전은 유지했다. [저장 규칙](PERSISTENCE.md)

## 브라우저 내 자동 배경 제거

**도입 보류.** 공개 자료 검토 결과 로컬 처리는 가능하지만, 재배포 권리와 모바일 성능 및 수집품별 품질을 추가 검증해야 한다. 모델과 의존성은 추가하지 않았다.

| 후보 | 라이선스와 다운로드 |
| --- | --- |
| [IMG.LY IS-Net](https://github.com/imgly/background-removal-js/blob/main/packages/web/README.md) | 웹 라이브러리는 AGPL. [원본 저장소](https://github.com/xuebinqin/DIS)는 코드·평가 지표에 Apache 2.0을 명시한다. 변환 가중치의 재배포 범위는 별도 확인이 필요하다. 양자화 약 40 MB, 기본 약 80 MB에 WASM이 추가된다. |
| [BRIA RMBG 1.4](https://huggingface.co/briaai/RMBG-1.4) | 공개 모델은 비상업적 사용 조건이며 상업적 이용은 별도 계약 대상이다. [ONNX 가중치](https://huggingface.co/briaai/RMBG-1.4/tree/main/onnx)는 양자화 44.4 MB, FP16 88.2 MB, 기본 176 MB다. |

- [IMG.LY의 M3 Max 측정](https://img.ly/blog/browser-background-removal-using-onnx-runtime-webgpu/)에서 FP16 반복 추론은 WebGPU 약 0.1초, WASM SIMD 16스레드 약 2.3초다. 20 Mbps에서 80 MB 전송만 이론상 32초다. 앱·휴대폰 실측값은 없다.
- [ONNX Runtime 지원표](https://onnxruntime.ai/docs/get-started/with-javascript/web.html#supported-versions)를 기준으로 iOS와 Android에서 WASM 대체 경로가 필요하다. 저사양 기기의 메모리, 발열과 취소 동작을 확인해야 한다. 도입한다면 명시적 선택 후 동일 출처에서 모델을 받고 사진과 마스크는 기기에만 둔다.
- 양자화 모델의 가장자리 오류가 보고됐다. 투명 아크릴·얇은 체인·받침대 보존은 미검증이다. 원본과 비교해 결과를 거절할 수 있어야 하며 물리 치수는 그대로 유지해야 한다.

## 진행과 검증

기준 브랜치 `v3-kickoff`를 로컬·원격 모두 승인 SHA `cb1edc0d6096a5bfec603bac7e59bcb66b13ba65`로 fast-forward했다. 별도 작업 트리 `codex/phase-2f-display`에 물리 모델 `8bdbab1`, 화면과 검증 `3470181`을 기록했다.

Windows · Node.js 24.20.0 · npm 11.19.0 · Edge 159.0.4402.72에서 `npm ci --no-audit --no-fund` 후 `npm run verify`를 실행했다.

- 단위 76/76 통과. 회전, 1 mm 침투, 고리 위치·중복, 지지면과 백업 변조, 집중 보기의 실제 판 두께를 검사했다. Phase 1 자료 32종·3모드 일치.
- Vite 8.2.6 빌드 통과. JS 603.42 kB, gzip 160.66 kB. 기존 500 kB 청크 경고가 남는다.
- 브라우저 34/34 통과. 선반·고리 간 이동과 취소, 실행 취소·다시 실행, 사진 3장·배치 9건·용품 2개의 새로고침과 JSON 재가져오기, 기존 백업 및 저장 실패 복구를 확인했다. [전시 시나리오](../verification/display.mjs)
- 캡처에는 테스트가 직접 그린 이미지를 사용했다. 모바일은 Edge 터치 에뮬레이션과 화면 크기 변경으로 확인했다. 실기기와 Safari·Firefox는 미검증이다.

다음 단계는 HQ 검토다. main, 이전 증거와 의존성을 유지했다. 병합·배포·Phase 3는 진행하지 않았다.
