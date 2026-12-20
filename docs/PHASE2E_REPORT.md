# Phase 2E 로컬 알파

[검토용 초안 PR #4](https://github.com/pizza0103/SmartFigurePlanner/pull/4) · [데스크톱 1440 × 1000](evidence/phase-2e/e-desktop.png) · [모바일 390 × 844](evidence/phase-2e/e-mobile.png) · [배치 편집 320 × 568](evidence/phase-2e/e-small.png)

## 사용 방법

작업 트리에서 `npm ci --ignore-scripts --no-audit --no-fund`로 설치하고 `npm run build` 후 `npm run preview -- --host 127.0.0.1 --port 4173 --strictPort`로 실행한다. 같은 브라우저 프로필과 주소를 사용해야 이전 프로젝트를 불러올 수 있다. 폴더 메뉴에서 JSON 백업을 받을 수 있다.

장식장 크기를 적용하고 **수집품 등록**에서 이름을 입력한다. **등록**은 목록에만 추가한다. **등록 후 배치**는 첫 번째 개체를 첫 칸에서 미리 보여 준다. 선반과 위치를 정하고 **배치 확정**을 누른다. 미리보기를 취소해도 등록한 항목은 남는다.

- 모바일은 하단 탭으로 이동한다. 작은 화면에서는 **좌표**와 **선반**을 전환하고 대각선 화살표로 3D 영역을 넓힐 수 있다. 320 × 568에서 배치 중 3D 높이는 이전 약 84px에서 224px로 늘었다. 넓게 보기에서는 508px다.
- 등록 오류가 난 축과 입력란을 표시한다. 저장 대기와 완료를 구분하고 실패 시 재시도와 백업을 안내한다. 미확인·추정 치수와 겹침은 계속 경고한다.

## 검증과 성능

Windows에서 Node.js 24.20.0, npm 11.19.0, Edge 159.0.4402.72로 `npm run verify`를 실행했다. 단위 66/66, 브라우저 27/27, Phase 1 증거 32종·3모드, Vite 8.2.6 빌드가 통과했다. JS 581.15 kB, gzip 153.07 kB로 기존 500 kB 청크 경고가 남는다. 픽셀 비교 두 건에만 테스트용으로 WebGL 버퍼를 보존했다.

[구현 커밋의 Linux CI](https://github.com/pizza0103/SmartFigurePlanner/actions/runs/50567503688/job/156031594988)는 Ubuntu 24.04와 Chromium 151.0.7922.34에서 단위 66/66, 브라우저 27/27, 증거 일치 검사와 빌드를 통과했다. 의존성 감사에서 알려진 취약점은 0건이었다. 보고서가 포함된 최종 실행은 [PR 검사 목록](https://github.com/pizza0103/SmartFigurePlanner/pull/4/checks)에서 확인할 수 있다.

[성능 검사](../verification/performance.mjs)는 빌드 후 `node verification/performance.mjs`로 실행한다. 같은 PC의 Edge 1440 × 900에서 합성 수집품 300종·1,200개, 배치 0건으로 측정했다.

| 측정 항목 | 승인본 | Phase 2E |
| --- | ---: | ---: |
| 2초간 유휴 WebGL 그리기 호출 | 1,936회 | 0회 |
| 300종 모두 일치하는 검색 11회, 입력 이벤트부터 레이아웃 계산까지 중앙값 | 460.4 ms | 18.3 ms |

변경 시에만 화면을 다시 그리고 개체와 배치 조회에 인덱스를 사용한다. 검색은 전체를 대상으로 하며 화면에 만드는 행은 300개에서 한 페이지 30개로 줄였다. 페이지 왕복, 마지막 항목 검색과 배치 미리보기를 확인했다. 측정값은 기기별로 달라지며 전체 목록 표시 시간이나 최대 배치 부하를 뜻하지 않는다.

## 변경 범위와 다음 단계

원격 Phase 2D와 승인 SHA `d11a8fd680c048243ec4b1aecc4ed1a062e5f9b3`가 일치했다. `v3-kickoff`를 `0d73645`에서 3커밋 전진한 뒤 별도 작업 트리에서 [구현 커밋 ebc7426](https://github.com/pizza0103/SmartFigurePlanner/commit/ebc74261aa8c3daf334f1ab79d31419cdcf29e02)을 만들었다. `main`의 기존 변경·미추적 파일 20개는 전후 해시가 일치했다. 이전 브랜치와 증거, 도메인·충돌 판정, 저장 형식, 의존성과 CI 설정을 유지했다.

모바일은 터치 에뮬레이션으로 검증했다. 실기기, Safari·Firefox, 보조공학 기기와 저장 한도 근처의 성능은 미검증이다. 사진 기반 2.5D와 키링 전용 배치는 공개 베타 전 별도 과제로 남긴다. HQ 검토를 기다리며 병합·배포와 Phase 3 진행을 보류한다.
