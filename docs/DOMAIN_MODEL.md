# 장식장과 수집품 도메인 모델

Phase 2B · 스키마 버전 1 · [제품 요구사항](PRD.md) · [검증 보고서](PHASE2B_REPORT.md)

[프로젝트](../js/domain/project.js)와 [장식장 계산](../js/domain/cabinet.js)은 Three.js, DOM, 파일 시스템을 사용하지 않는다. 폼 값은 적용 전까지 초안이다. 각 명령이 검증된 다음 프로젝트를 반환하면 앱이 현재 참조를 교체한다. 명령은 이전 객체를 수정하지 않는다. 검증에 실패하면 화면에는 오류가 나오고 적용한 치수와 3D가 유지된다.

## 좌표와 단위

원점은 외함 바닥의 중심이다. 정면에서 오른쪽이 +X(너비), 위가 +Y(높이), 사용자 쪽이 +Z(깊이)다. 바닥 외면은 Y=0이다. 전시물의 위치는 바닥 기준점이며 회전은 +Y축 오른손 방향으로 0도 이상 360도 미만이다. +90도는 +Z를 +X로 보낸다.

입력 길이는 양의 정수 mm, 배치 좌표는 부호 있는 정수 mm다. 부품의 중심은 두께와 너비에 따라 0.5 mm 단위일 수 있다. [3D 어댑터](../js/cabinet/view.js)에서만 길이와 중심 좌표를 1,000으로 나누어 Three.js 단위로 바꾼다. 카메라 배율이나 패널 색은 치수를 바꾸지 않는다.

## 장식장 계산

기준 외경을 W × H × D, 외판 두께를 P, 선반 두께를 S, 몸체당 칸 수를 L, 몸체 수를 M으로 쓴다. **칸 수에는 바닥 위 첫 칸도 포함한다.** 선반 판 수는 몸체당 L−1개다.

| 입력 | 의미 |
|---|---|
| `type: integrated` | M=1. W·H·D는 전체 외경이다. |
| `type: modular` | M=1~10. W·H·D는 동일 모듈 하나의 외경이다. 전체는 W × (H×M) × D다. 위 모듈 바닥판과 아래 모듈 천장판이 따로 있어 접합부의 합계는 2P다. 간극과 연결 철물은 가정하지 않는다. |
| `widthMm, heightMm, depthMm` | W, H, D. 앞이 열린 직육면체다. 문, 다리, 프레임 돌출은 모델에 없다. |
| `panelMm, shelfMm` | P는 위·아래·양옆·뒷판 공통 두께다. S는 내부 수평 선반에만 적용한다. L=1이면 선반은 0장이다. |
| `levels, modules` | L, M. 각각 정수 1~10이다. 모듈마다 칸 수와 치수는 같다. |

- 유효 너비는 W−2P, 깊이는 D−P다. 뒷판이 −Z 쪽을 차지하므로 지지면의 중심은 X=0, Z=P/2다.
- 모듈당 유효 높이 합 F=H−2P−(L−1)S다. 각 칸은 floor(F/L) mm로 시작하며 아래쪽 F mod L개 칸에 1 mm씩 더한다. 칸 사이 높이 차이는 최대 1 mm다.
- 아래에서부터 모듈 번호 m과 칸 번호 i는 0부터 센다. 첫 지지면 높이는 mH+P다. 다음 지지면 높이는 직전 지지면 높이에 직전 칸 유효 높이와 S를 더한 값이다. 마지막 칸의 상한은 (m+1)H−P다.
- 입력 치수와 두께는 항목당 1~100,000 mm로 제한했다. 유효 너비·깊이 또는 한 칸 높이가 1 mm보다 작으면 거부한다. 재료 강도와 하중 검증은 포함하지 않는다.
- 기본 편집 예시의 외경 900 × 1,500 × 420, P=18, S=16, L=4에서 칸 내경은 864 × 354 × 402 mm다. 사용자가 입력한 실측값으로 간주하지 않는다.

`cabinetGeometry`가 외경 `outer`, 판 목록 `panels`, 지지면 목록 `surfaces`를 계산한다. 판의 `size`와 `center`는 X/Y/Z 순서다. 지지면은 `id, module, level, widthMm, depthMm, clearanceMm, yMm, centerZMm`를 가진다. ID 형식은 `cabinetId:module:level`이다. 같은 위치의 지지면은 치수를 바꿔도 ID가 같다. 이 파생값은 JSON에 중복 저장하지 않는다.

## 프로젝트 레코드

| 레코드 | 필드와 규칙 |
|---|---|
| Project | `schemaVersion: 1, id, name, cabinet, products, collectibles, units, placements`. 한 프로젝트에는 장식장 하나가 있다. |
| Cabinet | `id, type, modules, levels, widthMm, heightMm, depthMm, panelMm, shelfMm`. 변경 시 ID를 유지한다. |
| Product | `id, name`. 선택적 제품 참조용 최소 계약이다. 초기 제품 목록은 비어 있다. |
| Collectible | `id, name, category, quantity, status, productId, dimensions`. 제품 연결이 없으면 productId는 null이다. 이름은 1~100자, 수량은 개체 생성 비용을 제한하기 위해 1~9,999개로 한다. |
| CollectibleUnit | `id, collectibleId`. 수량만큼 고유 ID를 갖는다. 보유 상태는 연결된 수집품에서 읽는다. 같은 제품의 보유분과 구매 예정분은 별도 수집품으로 등록한다. |
| Placement | `id, unitId, surfaceId, positionMm: {x,y,z}, rotationDeg`. 계약만 검증한다. 보유 개체 1개당 최대 1건이며 지지면이 존재하고 y가 해당 지지면 높이와 같아야 한다. 구매 예정 개체와 키링은 제외한다. |

일반 ID는 생성 시 UUID를 할당한다. 프로젝트 내 중복을 거부한다. 수량 증가 시 새 개체만 만들고 감소 시 뒤에서부터 제외한다. 남은 개체의 ID는 유지된다. 기존 배치가 참조하는 개체나 지지면이 사라지거나 높이가 달라지는 편집은 거부한다. 경계 및 충돌 판정은 수행하지 않는다.

### 치수와 출처

`category` 값은 figure, gashapon, acrylic, keyring, custom이다. `status`는 owned 또는 wishlist다. `dimensions`는 전시 상태의 외곽 치수이며 포장 규격을 자동으로 대입하지 않는다.

```json
{
  "width":  { "valueMm": 80, "source": "measured" },
  "height": { "valueMm": 182, "source": "manufacturer" },
  "depth":  { "valueMm": null, "source": "unknown" }
}
```

각 축에 직접 측정(measured), 제조사(manufacturer), 판매처(seller), 추정(estimated) 중 하나를 사용자가 선택한다. 출처는 사용자 진술이다. URL·시점·과거 수정 이력은 이 버전에 없다. 빈 값은 null과 unknown으로 함께 표현한다. 0이나 임의의 대체 치수를 쓰지 않는다. 추정 또는 미상 축이 있으면 ‘치수 확인 필요’를 표시한다.

## 상태 경계와 재현

- `createProject`, `changeCabinet`, `register`, `edit`는 도메인 명령이다. `serialize`와 `deserialize`는 JSON 왕복과 검증에 사용한다. 버전 불일치, 스키마 외 필드, 끊어진 참조와 수량 불일치는 거부한다. 브라우저 저장이나 파일 가져오기 UI는 없다.
- [앱](../js/app.js)은 도메인에서 목록과 치수를 읽고, 같은 계산 결과를 3D에 전달한다. 새 판을 만들 때 기존 판의 GPU 자원을 해제한다. 표시용 재질과 치수선, 카메라, 포인터 상태는 프로젝트에 넣지 않는다.
- [데모](../js/demo.js)는 `?demo=1`에서만 예제 큐브를 만든다. 기본 프로젝트에는 수집품과 배치가 없다. 등록 동작으로 배치를 만들지 않는다. 실험 디렉터리는 앱에서 참조하지 않는다.
- 저장소 루트에서 `npm test`로 도메인·메시 검사까지, `npm run verify`로 기존 실험 증거와 브라우저 검사까지 실행한다.
