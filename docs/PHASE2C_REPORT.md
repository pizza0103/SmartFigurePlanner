# Phase 2C 결과 보고서

**상태** · HQ 검토 대기. [초안 PR #2](https://github.com/pizza0103/SmartFigurePlanner/pull/2)의 대상은 `v3-kickoff`이며 Phase 2C는 병합하지 않았다.

## 기준과 변경 범위

- Phase 2B 승인 SHA [133da0fbb2267cfa68e34a93aea3d4ad16d9f74a](https://github.com/pizza0103/SmartFigurePlanner/commit/133da0fbb2267cfa68e34a93aea3d4ad16d9f74a)와 원격 `codex/phase-2b-domain`이 일치했다. 기존 기준 [f5d05cb](https://github.com/pizza0103/SmartFigurePlanner/commit/f5d05cb0be4516d1e9f6d853daf996de8b9c00d9)이 승인본의 조상임을 확인했다. 분기된 커밋 0건, 전진 2건으로 `v3-kickoff`를 강제 푸시 없이 갱신했다.
- GitHub는 전진 후 [Phase 2B PR #1](https://github.com/pizza0103/SmartFigurePlanner/pull/1)을 병합 완료로 표시했다. PR 기록과 원본 브랜치를 보존했다.
- 갱신한 기준에서 분리한 작업 트리와 `codex/phase-2c-placement`만 사용했다. [구현 커밋 6bd4396c0f994d4a774f510c34e924e221c3d459](https://github.com/pizza0103/SmartFigurePlanner/commit/6bd4396c0f994d4a774f510c34e924e221c3d459)에 구현, 테스트, 판정 문서, 브라우저 캡처를 포함했다.
- `main`, 이전 단계 실험과 증거, 패키지 명세와 잠금 파일, CI 설정은 변경하지 않았다. 신규 의존성을 추가하지 않았다.

## 사용 흐름과 검증 기준

목록에서 개체 번호를 골라 배치하거나 데스크톱에서 배치 버튼을 선반으로 끌어 놓는다. 3D 상자를 선택해 다른 칸으로 이동할 수 있다. 정면 드래그는 Z를 유지한다. 사선 시점에서는 잡은 점의 높이와 중심 사이의 오프셋을 반영한다. 숫자 입력과 키보드로도 조정할 수 있다. 배치 해제 후에도 수집품은 목록에 남는다.

[공간 판정 규칙](SPATIAL_VALIDATION.md)에 지지면, 회전 투영, 분리축, 수치 오차와 예외를 정리했다. 경계·높이 위반과 지지면 이탈은 거부한다. 겹침은 사용자가 승인한 경우에만 확정하며 두 개체의 경고가 유지된다. 추정·미확인 치수로는 적합 판정을 내리지 않는다.

장식장과 수집품 변경 전에는 영향을 받는 개체 번호와 기존 칸, 좌표, 유지·해제 사유를 표시한다. 사용자가 취소하면 배치가 바뀌지 않는다. 변경을 진행할 때도 호환되는 배치의 ID와 좌표를 유지한다.

## Windows 검증

Node.js 24.20.0, npm 11.19.0, Edge 159.0.4402.55에서 잠금 파일을 기준으로 설치하고 프로덕션 빌드를 검사했다.

| 항목 | 측정 결과 |
| --- | --- |
| 변경 전 `npm run verify` | 기존 단위 테스트 37건, 브라우저 시나리오 8건 통과 |
| 변경 후 `npm run verify` | 단위 54/54 통과, 실패·건너뜀 0건. 기존 37건에 배치 도메인 14건과 3D 변환 3건 추가 |
| Phase 1 증거 일치 검사 | P1-02 제품 32건, 3개 모드 일치 |
| `npm run build` | Vite 8.2.6 성공. JS 562.82 kB, gzip 146.46 kB. 500 kB 청크 경고 유지 |
| 프로덕션 브라우저 검사 | 13/13 통과. 기존 8건, 신규 5건 |
| `npm audit --ignore-scripts` | 전체 의존성에서 알려진 취약점 0건 |
| `npm audit --omit=dev --ignore-scripts` | 프로덕션 의존성에서 알려진 취약점 0건 |

모바일 자동화에서 한 번의 큰 터치 이동 직후 목록 탭에 클릭이 전달되지 않는 실패를 재현했다. 탭의 터치 동작을 지정하고 입력을 중간 지점과 종료로 분리했다. 이동 후 선반 번호가 실제로 갱신됐는지 검사한다. 수정 후 모바일 시나리오는 단독 3회 연속 통과했고 전체 검증에서도 통과했다.

## 브라우저 증거

테스트용 수집품을 등록한 뒤 Edge에서 화면을 캡처했다. [신규 브라우저 검사](../verification/placement.mjs)는 화면뿐 아니라 좌표, 상태 문구, 경고 수, 변경 취소 및 픽셀 복귀를 검증한다.

| 캡처 | 확인한 내용 |
| --- | --- |
| [회전과 미검증 상자](evidence/phase-2c/c-placement.png) | 3칸에서 45° 회전한 추정 치수와 미확인 상자 표시. 보유는 실선, 구매 예정은 점선 |
| [선반 간 이동](evidence/phase-2c/c-drag.png) | 중심에서 35 mm 벗어난 지점을 잡아 1칸에서 2칸으로 이동. X 목표 120 mm, 결과 119 mm. Y 388 mm, Z 9 mm |
| [겹침 승인](evidence/phase-2c/c-overlap.png) | 승인 전 취소 가능. 승인 후 겹친 두 상자와 양쪽 목록에 경고. 분리 후 두 경고 해제 |
| [칸 수 변경](evidence/phase-2c/c-review.png) | 4칸에서 3칸으로 줄일 때 1번 개체 유지, 2번 개체만 해제 대상으로 표시 |
| [모바일 터치 이동](evidence/phase-2c/c-phone.png) | 390 × 844 뷰포트에서 2칸으로 이동. X −100 mm, Y 388 mm, Z 9 mm, 회전 180° |

드래그 중 휠 입력에도 상단 선반의 픽셀이 유지됐다. Esc, 포커스 상실, 포인터 취소, 캡처 상실, 경계 초과, 화면 밖 드롭의 여섯 경우 모두 하단 영역이 원래 화면으로 돌아왔다. 모바일 편집기를 연 상태에서 320 × 568, 844 × 390, 390 × 844 모두 캔버스 크기가 0보다 컸다.

## Linux CI

[Foundation regression 실행 50485683849](https://github.com/pizza0103/SmartFigurePlanner/actions/runs/50485683849)의 [linux 작업 155777096643](https://github.com/pizza0103/SmartFigurePlanner/actions/runs/50485683849/job/155777096643)이 **성공**했다. PR 검사용 임시 병합 커밋에서 구현본 `6bd4396`과 기준 `133da0f`를 함께 검사했다. 이 검사는 대상 브랜치를 갱신하지 않는다.

- Ubuntu 24.04.5, Node.js 24.20.0, npm 11.19.0, Chromium 151.0.7922.34
- 잠금 파일 기반 설치, Chromium 설치, `npm run verify`, `npm audit --ignore-scripts` 성공
- 단위 54/54, 브라우저 13/13, Phase 1 증거 일치, 프로덕션 빌드 성공, 알려진 취약점 0건
- 보고서 추가 후의 결과는 [PR #2 검사 목록](https://github.com/pizza0103/SmartFigurePlanner/pull/2/checks)에서 최종 커밋에 연결된 실행으로 확인할 수 있다.

## 제한 사항

- 물리 판정은 수직축으로 회전하는 직육면체와 수평 선반에 한정된다. 위시리스트도 같은 물리 판정을 사용한다. 키링은 등록만 가능하다.
- 정면 드래그의 깊이는 고정된다. 정확한 정수 위치 지정에는 수치 편집을 쓸 수 있다. 시점에 따라 칸의 투영이 겹치면 선반 선택 목록을 이용한다.
- 같은 칸에 치수가 불확실한 물체가 있으면 이웃도 보수적으로 미확인 처리한다. 실제 제품의 돌출부, 조립 여유, 하중은 판정 범위 밖이다.
- 같은 칸의 모든 쌍을 검사한다. 대규모 배치 성능과 실물 장식장 적합성은 **NOT TESTED**다.
- 모바일은 Chromium 계열 브라우저의 터치 에뮬레이션으로 확인했다. 실기기, Safari, Firefox는 **NOT TESTED**다.
- 프로젝트는 현재 탭의 메모리에서만 유지된다. 새로고침하면 사라진다. 영구 저장, 실행 취소 이력, 자동 배치, 외부 카탈로그, AI, 인증과 배포를 추가하지 않았다. Phase 2D는 시작하지 않았다.
