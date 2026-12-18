# Phase 1 제품 데이터 출처와 이용 조건

2026-12-18 KST · [검토 표본 P1-02](../experiments/phase1/manifest.json) · [판정과 실험 결과](PHASE1_FEASIBILITY.md)

**권고 순서**는 사용자 실측 → 개별 코드로 찾은 공식 사양과 원문 링크 제시 → 권한을 확인한 카탈로그에서만 후보 검색이다. 공식몰에서 개별 상품을 찾을 수 있어도 자동 조회·캐시·이미지 표시·학습에 필요한 권한은 각각 따로 확인한다. 아래는 공개 자료를 대조한 기술 검토다. 공급 계약과 법률 검토는 미완료다.

## 1. 표본에서 실제로 찾은 정보

일본 시장에서 서로 다른 실물을 지정할 수 있고 제조사 또는 브랜드의 공개 근거를 찾을 수 있는 사례를 목적 표집했다. 특정 브랜드와 크기 표기가 좋은 상품이 많다. 한국 유통판, 전체 생산량, 장기 단종품 또는 사용자 보유 비율을 대표하지 않는다. 제품별 전체 URL·변형·수치·제약은 매니페스트에 있다. 아래 수치는 독립 실측 이전의 공표값이다.

| 공급처와 표본 | 확인한 범위 | 운영상 제약과 결정 |
|---|---|---|
| SHIBUYA SCRAMBLE FIGURE F01–04 | [브랜드 상품](https://ec.shibuya-scramble-figure.com/shop/products/4580769941708)과 [판매처의 동일 JAN](https://www.amiami.jp/top/detail/review?gcode=FIGURE-171608) 등 4/4에서 H·W·D가 일치했다. 완성품 자세 기준이며 베이스 포함 여부는 별도 미확인이다. | [브랜드 발표](https://cyber-z.co.jp/news/information/2024/0621_17340.html)와 상품의 판매원 표기에 따라 CyberZ를 기록했다. 유통처에는 eStream도 보인다. [공식몰 폐쇄 공지](https://ec.shibuya-scramble-figure.com/shop/information/026)는 2026-11-13 영업 종료와 운영 이관을 명시한다. 검색 색인으로 표기를 확인했어도 향후 링크 유지나 공급을 기대할 수 없다. 장기 연동 보류. |
| Kotobukiya F05–08 | [제조사 제품 정보](https://www.kotobukiya.co.jp/product/detail/p4934054065448/)와 [공식몰](https://shop.kotobukiya.co.jp/shop/g/g4934054065448/) 등 4/4에서 베이스 포함 높이, 폭·깊이 0/4. | [F08 재생산 공지](https://shop.kotobukiya.co.jp/shop/g/g4934054025114/)처럼 베이스·포장·JAN이 함께 바뀔 수 있다. 이름과 스케일만 같은 재판은 분리한다. 높이 제안까지 허용할 후보. |
| Bandai 및 NAMCO Parks G01–08 | [G03 전체 길이](https://www.bandai.co.jp/catalog/item.php?jan_cd=4582769847745000), [G04 종별 길이](https://parks2.bandainamco-am.co.jp/category/GASHAPON_PRICE/ITEM_A4582769890147.html), [G05 다른 변형의 길이](https://parks2.bandainamco-am.co.jp/category/GASHAPON_SAITAN/ITEM_4582769720031.html)는 대상의 W/H/D에 쓰지 않았다. [G06](https://parks2.bandainamco-am.co.jp/item/PRE_4582769898440.html)은 시리즈 높이, G08은 변형군 높이까지 확인했다. | 8개 시리즈에서 각 1개 변형을 선정했다. [판매처 단품 번호 예시](https://www.suruga-ya.jp/product/detail/601211803)는 변형 대조용이다. 상품군 URL의 숫자나 판매처 번호를 개별 제조사 SKU로 자동 변환하지 않는다. [가샤폰 공식 사이트 이용 조건](https://gashapon.jp/news/info_260603/)은 사전 허가 없는 자동 취득·사용과 AI 2차 사용을 제한한다. 해당 사이트는 수집·AI 연동 대상에서 제외한다. |
| COSPA A01–08 | [A03 조립 시 사양](https://www.cospa.com/nijigencospa/detail/id/00000112005)처럼 8/8이 조립 W/H/D를 명시했다. [A07](https://www.cospa.com/cospa/detail/id/00000127635)은 재료 두께 5 mm, 조립 깊이 100 mm다. | 4개 폭에 충돌 신호가 있다. 공식 페이지의 이미지·텍스트 무단 전재 금지 고지를 따른다. 도판·설명은 복제하지 않는다. 허가된 사양 파일과 기준일을 받아야 자동 갱신을 검토할 수 있다. |
| COSPA K01–08 | [K01](https://www.cospa.com/cospa/detail/id/00000080559) 등 8/8에 가로·세로가 있다. 고리 포함 길이, 두께, 고정점에서 최하단까지의 낙차와 회전 범위는 불명이다. | 앞면 참고용으로 구분한다. 선반 판정과 매달기 판정에 사용하지 않는다. 동일 디자인의 키홀더와 스탠드를 구별한다. |
| 유통·중고 카탈로그 | AmiAmi, Hobby Search, HLJ, GEE!STORE, Suruga-ya 등으로 대조했다. [K04의 포장 사양](https://www.1999.co.jp/11244002)은 129 × 104 × 14 mm이고 [공식 상품](https://www.cospa.com/nijigencospa/detail/id/00000138756)은 가로 70, 세로 100 mm다. | 원제조사 설명을 그대로 전재하거나 같은 유통망을 쓸 수 있다. 다른 도메인의 일치는 독립적인 계측 증명이 되지 않는다. 단품·세트, 포장, 재판, 중고 상태를 구별하고 검색 결과만으로 자동 확정하지 않는다. |

제조사 및 소매 페이지의 공개 열람에는 이번 조사에서 사용료가 들지 않았다. 위 상품군의 자동화·지속 저장·재배포까지 허용한 공개 피드나 계약은 확보하지 못했다. 처리량과 비용은 미정이다. 라이선스가 필요하면 공급사에 지역·상업 이용·갱신 주기·캐시 유효기간·철회와 삭제·이미지 가공·추론·재배포·최소 보장료를 구분해 확인한다. 협상과 계정 개설은 하지 않았다.

## 2. 모순 및 범위 감사

| 항목 | 대조 결과와 처리 |
|---|---|
| A01, A04 | 공식 폭 [80](https://www.cospa.com/nijigencospa/detail/id/00000112013), [90](https://www.cospa.com/nijigencospa/detail/id/00000112008) mm. Hobby Search의 [A01](https://www.1999.co.jp/10856583)과 [A04](https://www.1999.co.jp/10856588)는 같은 JAN에서 각각 75 mm를 명시한다. 폭은 보류한다. |
| A02, A05 | COSPA와 GEE!STORE는 각각 90, 60 mm로 일치한다. HLJ의 [A02](https://www.hlj.com/date-a-live-yamai-tempest-cover-design-acrylic-stand-cspr24490)와 [A05](https://www.hlj.com/date-a-live-yoshino-puppet-cover-design-acrylic-stand-cspr24493)는 축 이름 없이 조립 후 120 × 75 × 30 mm를 제시한다. 90과 60이 어느 축에도 없어서 폭을 보류했다. 75를 폭으로 대입하지 않았다. |
| G06–08 | [G06 판매처](https://www.suruga-ya.jp/product/detail/601211803)의 약 70 mm는 공식 시리즈 설명과 일치하나 개별 공식 치수로 채택하지 않았다. [G07](https://parks2.bandainamco-am.co.jp/item/PRE_4570118197016.html)은 시리즈 설명과 크기 범위 120–140 mm가 함께 있어 특정 변형에 적용할 수 없다. [G08 공식 판매처](https://parks2.bandainamco-am.co.jp/category/GASHAPON_TOP_TAG/PRE_4582769918063.html)와 [전문 매체](https://hobby.dengeki.com/news/2871939/)는 자쿠 계열 약 52 mm로 일치한다. 해당 군의 높이 후보로만 남겼다. |
| K04, K05 | 두 제품의 가로·세로는 같지만 [K05 포장](https://www.1999.co.jp/11244001)은 128 × 104 × 13 mm로 K04와 다르다. 포장값은 원문 순서로 격리한다. |

상충 시 평균·최솟값·브랜드 우선 자동 선택을 하지 않는다. 정정 공지, 변형별 도면 또는 사용자가 확인한 실측을 받을 때까지 해당 축을 비운다. 배송 규격, 스케일 비율, 캡슐 지름, 사진 픽셀에서 전시 치수를 환산하지 않는다.

## 3. 바코드와 사용 허가가 필요한 API

| 경로 | 가능 범위 | 권한·비용·판정 |
|---|---|---|
| 로컬 JAN/GTIN-13 입력 | 체크 숫자는 전사 오류 일부만 잡는다. 정확한 변형 키가 있으면 허가된 로컬 색인과 조인할 수 있다. | 테스트 명세 내부 대조만 실행했다. 배포용 상품 DB 권리는 별도다. **GO** 사용자가 입력한 코드를 보관하고 검토 후보를 표시하는 설계. |
| [Verified by GS1](https://support.gs1.org/support/solutions/articles/43000734070/) | 발급 주체와 등록된 경우의 제품 정보. 전시 크기나 변형까지 제공된다는 보장은 없다. | [공개 조회 약관](https://www.gs1.org/docs/verified-by-gs1/public-verified-by-gs1-tou.pdf)상 24시간에 단건 조회 최대 30회 무료, 결과는 내부 사용에 한정되며 게시·배포 불가. [고급 접근](https://support.gs1.org/support/solutions/articles/43000734075-how-many-queries-can-a-user-perform-using-the-verified-by-gs1-service-on-gs1-org-)은 지역 GS1 기관에 조건 및 견적 확인. 공개 DB 구축 **NO-GO**. |
| [Yahoo! 쇼핑 일본 상품 검색 v3](https://developer.yahoo.co.jp/webapi/shopping/v3/itemsearch.html) | Client ID, `jan_code`와 키워드 검색, JSON 판매 목록. 매물·세트·제목 중복에 유의한다. | 문서상 1쿼리/초 주의. [연결된 약관](https://developer.yahoo.co.jp/webapi/shopping/api_contract.html) 제3·4조의 신청·목적 제한과 제8조의 무상 제공 문구를 검토했다. 플래너 단독 서비스 이용과 캐시 허용은 미확인. 서면 확인 전 **BLOCKED**. |
| [Rakuten Product Search](https://webservice.rakuten.co.jp/documentation/ichiba-product-search) | 제품 코드·상품 ID, JAN 필드가 있어 후보 탐색에 유용하다. 정확한 조립 규격은 별도 대조한다. | [이용 안내](https://webservice.rakuten.co.jp/index.php/guide)에 따른 계정·앱 등록, 앱별 ID와 접근 키, 용도와 예상 QPS, 브랜드 표시 검토가 필요하다. 요금·승인량·장기 보관권 미확정. **BLOCKED**. |
| [Barcode Lookup](https://www.barcodelookup.com/api) | EAN-13 등의 상용 조회 서비스. 일본 한정판·캡슐 변형의 매칭 범위는 미측정이다. | 조사 시 Starter 월 5,000회에 USD 99. 전량 소진 가정 시 회당 USD 0.0198이며 실제 사용료 측정값이 아니다. [API 명세](https://www.barcodelookup.com/api-documentation)와 결과 재사용 계약을 별도 검토해야 한다. 예산 0원에서 **NO-GO**. |

외부 제품 API 실호출은 0건이다. 공급자별 적중률, 응답 지연, 오류율, 유효 등록당 비용은 **NOT TESTED**다. 공급자 비교를 재개할 때는 승인된 단일 제품 ID만 보내고, 판매자 설명을 신뢰할 수 없는 입력으로 처리한다. 제품 페이지·개인 사진·프롬프트를 통째로 보내지 않는다. 승인 없는 자동 페이지 수집 및 실패 시 우회 수집은 금지한다.

## 4. 도구 선택

- **사용** — 기존 잠금 파일의 Three.js와 Node 내장 테스트, 별도로 설치되어 있던 Playwright와 Edge를 사용했다. 브라우저 페이지 요청은 실험 모듈에 한정했다. Git은 로컬 작업 트리와 브랜치 동기화에 사용했다. 프로젝트 의존성·잠금 파일 변경 및 MCP 신규 설치는 0건이다.
- **후보** — [ZXing-C++](https://github.com/zxing-cpp/zxing-cpp)는 Apache-2.0, EAN-13 디코딩 후보이며 브라우저용 빌드·용량 검증이 필요하다. [Tesseract](https://github.com/tesseract-ocr/tesseract)는 Apache-2.0, 오프라인 OCR 후보이며 한·일·영 언어 데이터의 출처·권리·정확도·회전 대응을 따로 확인해야 한다. 두 도구의 실사진 성능은 **NOT TESTED**다. 테스트용 실사진부터 확보한다.
- **보류** — [GitHub MCP](https://github.com/github/github-mcp-server)는 MIT이며 읽기 전용 도구 제한이 가능하다. 현재 Git 명령으로 충분하다. [Playwright MCP](https://github.com/microsoft/playwright-mcp)는 Apache-2.0이며 브라우저 상태에 접근한다. 출처 필터만으로 격리를 보장하지 못하므로 정해진 실험에는 기존 로컬 스크립트를 쓴다. 별도 카탈로그 MCP는 승인된 데이터 공급원과 권리·권한 범위가 없어 도입하지 않는다. 이후에도 읽기 전용 직접 API를 먼저 비교한다.
