# Phase 1 실험 재현

[HQ 보고서](../../docs/PHASE1_FEASIBILITY.md) · [데이터 출처](../../docs/PRODUCT_DATA_SOURCES.md) · [표본](manifest.json) · [집계](results/audit.json) · [렌더링](results/render.json)

제품 사진을 읽거나 외부 카탈로그를 호출하지 않는다. 이 디렉터리에는 사진 인식기와 사용자 데이터 저장소가 없다. 실험 결과를 앱에 연결하지 않는다.

## 실행

저장소 루트의 깨끗한 별도 체크아웃을 사용한다. 관측 환경은 Windows x64, Node 24.20.0, npm 11.19.0, Three.js 0.185.1, Vite 8.2.2다. 표본 집계와 저장된 결과 검사는 Node만으로 실행 가능하다.

```sh
node experiments/phase1/run.mjs
node experiments/phase1/verify.mjs
node --test experiments/phase1/phase1.test.mjs
```

첫 명령은 표준 출력으로 새 JSON을 보낸다. 두 번째는 저장된 두 결과와 표본의 일관성을 검사한다. 마지막 명령은 원문을 다시 조회하지 않고 데이터와 공간 계산의 회귀를 검사한다. 기존 앱 테스트와 빌드에는 잠금 파일의 의존성이 필요하다. `npm ci`는 해당 체크아웃의 기존 설치 폴더를 교체한다.

```sh
npm ci --ignore-scripts --no-audit --no-fund --prefer-offline
npm test
npm run build
node experiments/phase1/browser.mjs
```

브라우저 실험은 이미 설치되어 Node의 `require('playwright')`로 해석되는 Playwright 1.62.1과 Edge 159.0.4402.55를 사용했다. 별도 설치본은 `NODE_PATH`로 해당 `node_modules`를 지정할 수 있다. `P1_BROWSER` 기본값은 `msedge`이며 `chrome` 또는 `chromium`도 지정 가능하다. 다른 조합은 미검증이다. 실행 파일·권한 또는 WebGL2가 없으면 해당 재실행은 **BLOCKED**다. 자동 설치나 원격 브라우저 연결은 없다.

재측정 결과는 우선 표준 출력으로 비교한다. 표본과 프로그램이 고정돼도 시간·픽셀 경계는 달라질 수 있다. 공개 결과를 갱신할 때만 두 명령의 성공한 JSON 출력을 UTF-8로 각각 `results/audit.json`과 `results/render.json`에 보관하고 `verify.mjs`를 다시 실행한다. 예외 로그에는 시스템 경로가 포함될 수 있으므로 공개하지 않는다.

## 표본 사전

- `P1-01`은 커밋 `ff3014e`에서 고정한 32개 제품과 별도 음성 대조 제품 2개다. `P1-02`는 동일 ID·변형·코드·지원 목록을 유지하고 가샤폰 근거를 보강했다. `run.mjs`는 LF로 정규화한 매니페스트의 SHA-256을 검사한다. 날짜는 KST 조사일이며 일부 웹 자료는 검색 색인에서 확인했다. 게시 시각과 현재 재고를 뜻하지 않는다.
- `id`는 익명 시험 ID, `manufacturer`는 제품을 표시한 제조사 또는 발매 브랜드, `title`과 `variant`는 판본 식별용이다. OEM 공장과 개별 생산 로트는 미확인이다. `sku`는 이 실험에서 단품을 식별하는 GTIN-13 문자열이다. 별도 품번은 `model`에 둔다. `retailerId`는 판매처 단품 식별자다. 시리즈 번호로 단품 코드를 생성하지 않는다.
- `source`와 `cross`는 공식 근거와 대조 출처다. G08의 수치 대조는 `dimensionCross`가 담당한다. `officialMm`과 `crossMm`은 폭 X, 높이 Y, 깊이 Z 순서다. cm는 10을 곱한다. `scope`로 조립·베이스 포함·포즈·앞면·시리즈를 구분한다. `retailerApprox`와 `seriesSizeRangeMm`은 별도 참고용이다.
- `unorderedMm`은 `unlabeledCheck`의 축 미지정 값이다. 불일치 경고에만 쓴다. `packageAsListedMm`은 대조 출처의 포장 세 변을 원문 순서로 기록하며 축 대응을 가정하지 않는다. `verifiedMm`은 별도 실측 근거 전용으로 전부 `null`이다. `shelfCandidateMm`은 교차 확인을 통과한 검토용 축이다. 이 값만으로 실제 적합 판정을 내릴 수 없다.
- `catalogImage: no-grant`는 공식 도판의 사용권 미확보다. `photo: null`은 동의받은 실사진이 없다는 뜻이다. 해시·보관 기한·촬영 상태·동의 문서도 생성하지 않았다. 실제 사진, 원본 메타데이터, 외부 서비스 키, 개인별 로그는 Git에 두지 않는다.
- `lookupCohort`는 문자를 직접 입력한 조회 대조군이다. `recognitionAllowlist`는 권한과 입력이 모두 갖춰진 인식 지원군으로 비어 있다. `negativeControls`는 조회 시험 전용인 실재 미등록 제품이다. 나머지 32개의 범주별 분모에는 넣지 않는다.

## 측정 정의

`catalog.mjs`는 체크 숫자·중복·출처·양의 정수·허용 범위를 검사한다. `run.mjs`는 단품 코드에서 ID만 찾는다. 사전 구축 이후 26개를 500회 순회하는 배치로 예열 10회, 기록 50회를 수행한다. 나노초 시계로 배치 총시간을 잰 뒤 13,000으로 나눈 평균을 µs로 환산한다. 개별 네트워크 요청의 분포로 해석할 수 없다. 중앙값은 중앙 두 값의 평균, p95는 오름차순에서 ⌈0.95n⌉번째다.

`browser.mjs`는 임시 브라우저에서 허용한 모듈만 로컬 파일로 응답하고 그 밖의 페이지 요청은 차단한다. 서버 포트를 열지 않는다. `render.mjs`는 X/Z ±500 mm, Y 0–500 mm 공간의 분석 사례와 별도 렌더 부하 장면을 시험한다. 카메라는 정사영이고 오브젝트는 8열 4행이다. 재질·도형과 256² RGBA 시험 패턴 한 장을 공유한다. 면은 물체의 로컬 XY 평면에 고정한다. 단순 메시는 받침·몸통·머리 도형 세 개다. 실제 제품 형상을 복원하지 않는다.

방식별 순서를 세 차례 순환하고 매회 10프레임 예열 후 60프레임을 1.5°씩 회전한다. 프레임마다 1픽셀 읽기로 렌더 완료를 동기화한다. 보이는 픽셀 수는 별도 0°·45°·90° 프레임에서 배경 검정을 제외한 합집합이다. `arrayBytes`는 공유된 정점·인덱스 배열의 바이트 합계, `textureBytes`는 시험 텍스처의 원시 바이트다. GPU 전체 메모리, 실사진 디코딩, 앱의 입력 지연은 측정하지 않는다.

`geometry.mjs`는 표시 메시를 입력받지 않는다. Y 구간과 회전된 사각형 두 개의 네 축으로 분리 여부를 검사한다. 부동소수점 비교 여유는 10⁻⁷ mm로, 물리적 안전 여유는 따로 정해야 한다. `clear`는 정해진 도형 조건에서 경계 초과·겹침이 없다는 의미만 가진다. 사용자에게 표시하는 실물 적합 인증이 아니다.
