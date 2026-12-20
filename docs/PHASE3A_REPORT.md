# Phase 3A 비공개 베타 사전 QA

기준은 HQ 승인 커밋 `4a99410f75443235568a0df971a5375067d46098`이다. 로컬과 원격 `v3-kickoff`를 이 커밋으로 fast-forward했다. QA는 `codex/phase-3a-release-qa`의 격리 작업 트리에서 수행했다.

## 출시 차단 결함과 수정

| 결함 | 수정 및 확인 |
| --- | --- |
| WebGL 2 초기화 실패 시 화면 전체가 잠겨 백업을 꺼낼 수 없었음 | 3D 편집 제한을 화면에 알리고 프로젝트 열기와 JSON 가져오기·내보내기를 유지했다. 강제 실패 상태에서 가져오기 → 새로고침 → 동일 JSON 내보내기를 확인했다. |
| Windows Playwright WebKit에서 사진이 있으면 IndexedDB 저장 실패 | 앱 없이도 같은 Blob 쓰기 오류를 재현했다. 사진 바이트를 ArrayBuffer로 같은 트랜잭션에 저장하도록 바꿨다. 기존 행 1·2를 읽고 사진 행 3은 쓰기가 성공할 때만 반영된다. 프로젝트와 사진 백업 형식은 그대로다. 사진 포함 v1 → 프로젝트 v2 전환, 실행 취소, 재로드, 재가져오기를 확인했다. |
| 정적 번들에 런타임 라이선스 전문 누락 | Three.js와 Vite의 modulepreload 코드에 해당하는 MIT 전문을 빌드 산출물에 포함했다. |

Chromium의 장식장 회귀 검사에서 페이지 합성 캡처가 달라진 사례는 WebGL 프레임의 픽셀을 직접 비교하도록 수정했다. 기존 일치·불일치 조건을 유지하며 빈 프레임도 거부한다.

## 브라우저 호환성

Windows, Node.js 24.20.0, npm 11.19.0, Playwright 1.62.1. PASS 범위는 아래 시나리오에 한정된다.

| 환경 | 핵심 배치·회전·받침대·키링·감상 | 사진·저장·JSON·실패 복구 | 모바일 폭과 입력 |
| --- | --- | --- | --- |
| Chromium 151.0.7922.34 | PASS | PASS | PASS · 320/390px, 가로 화면, 터치 탭·드래그 에뮬레이션 |
| Firefox 153.0 | PASS | PASS | PASS · 작은 화면과 터치 탭 에뮬레이션. 터치 드래그 **NOT TESTED** |
| Playwright WebKit 26.5 | PASS | PASS | PASS · 작은 화면과 터치 탭 에뮬레이션. 터치 드래그 **NOT TESTED** |
| Android·iOS 실기기, macOS/iOS Safari, 네이티브 카메라 | **NOT TESTED** | **NOT TESTED** | **NOT TESTED** |

- Windows Chromium 단위 77건, 브라우저 36건. Firefox·WebKit은 기존 시나리오에서 선정한 각 12건을 실행했다. `SFP_ENGINE`과 `SFP_CHECK`로 엔진과 이름을 지정할 수 있다. [브라우저 검증](../verification/browser.mjs) · [QA 시나리오](../verification/release.mjs)
- 테스트는 콘솔 오류, 처리되지 않은 예외와 HTTP 오류를 확인한다. 사진 등록·교체·복원 중 HTTP 요청은 같은 출처의 GET만 관측했다. 저장 할당량 초과·트랜잭션 중단, 손상·미지원 백업, 다른 탭의 리비전 충돌을 검사했다.
- 프로젝트 대화상자의 접근 가능한 이름, 키보드 열기·Esc·포커스 복귀, 등록창 초점과 수치 배치를 확인했다. 스크린리더 실사용 및 전체 WCAG 적합성은 **NOT TESTED**다.
- Chromium의 `WEBGL_lose_context`로 일시 손실 후 같은 프레임 복원을 확인했다. Edge의 300종·1,200개 목록 측정에서 30행씩 렌더링, 2초 유휴 중 WebGL 드로콜 0건, 검색 이벤트 중앙값 7.5 ms였다. 저사양 실기기와 사진 용량 상한 부근 성능은 **NOT TESTED**다.
- JS 604.75 kB, gzip 160.99 kB. 기존 Vite 500 kB 경고가 남는다. 산출물의 사진·모델·소스맵과 소스·번들의 주요 자격증명 패턴을 확인했고 해당 항목은 발견되지 않았다. SVG는 저장소에서 관리한다. Vite와 Playwright는 개발 의존성이다. 배포 파일에는 라이선스 고지 두 건을 포함한다.

IndexedDB는 브라우저 프로필과 사이트 주소에 묶인다. 데이터 삭제·공간 회수 전에 사진을 포함한 JSON을 보관해야 한다. 2.5D 사진은 회전 시 얇게 보이며, 배치 판정은 입력 치수와 직육면체 기준이다. 베타 대상 기기의 실제 조작 확인과 접근 정책 검증은 배포 전 점검 항목이다.

## 무료 호스팅과 운영 절차

2026-12-20 기준 공식 문서를 검토했다. **Cloudflare Pages Free + Cloudflare Access Free**를 추천한다. Access는 호스팅 URL에 적용한다.

| 후보 | 약관·한도·접근·롤백 |
| --- | --- |
| Cloudflare Pages | 월 500 빌드, 파일 20,000개·개당 25 MiB. 정적 요청은 무료·무제한으로 문서화돼 있다. Access 무료 50명. 기본 주소와 미리보기 주소를 각각 보호할 수 있다. 보존된 프로덕션 버전으로 롤백할 수 있다. 무료 서비스는 약관에 따라 종료될 수 있다. [한도](https://developers.cloudflare.com/pages/platform/limits/) · [정적 요청](https://developers.cloudflare.com/pages/functions/pricing/#static-asset-requests) · [Access](https://developers.cloudflare.com/pages/platform/known-issues/#enable-access-on-your-pagesdev-domain) · [요금](https://www.cloudflare.com/plans/zero-trust-services/) · [롤백](https://developers.cloudflare.com/pages/configuration/rollbacks/) · [약관](https://www.cloudflare.com/terms/) |
| Vercel Hobby | 개인·비상업 용도, 월 전송 100 GB 포함. Vercel 계정 권한 기반 접근과 바로 이전 프로덕션 롤백을 지원한다. Standard Protection에서는 프로덕션 도메인이 공개된다. [약관](https://vercel.com/legal/terms) · [한도](https://vercel.com/docs/plans/hobby) · [접근](https://vercel.com/docs/deployment-protection) · [롤백](https://vercel.com/docs/instant-rollback) |
| GitHub Pages | 사이트 1 GB, 월 전송 소프트 한도 100 GB. 무료 공개 Pages에 일반 초대 기반 접근 제한이 없고 비공개 게시에는 Enterprise Cloud 조건이 있다. 상업 SaaS 용도에 제약이 있다. 복구는 직전 검증 산출물을 재게시한다. [한도·용도](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) · [공개 범위](https://docs.github.com/en/enterprise-cloud@latest/pages/getting-started-with-github-pages/changing-the-visibility-of-your-github-pages-site) |

1. HQ 승인과 최종 Linux CI 성공 후 SHA를 고정한다. `npm ci --ignore-scripts`, `npm run verify`, `npm audit --ignore-scripts`를 확인한다. `dist/`만 SHA·체크섬과 함께 보관한다.
2. 빈 안내 페이지만 올려 기본 `pages.dev`와 미리보기 호스트 양쪽에 Access 이메일 허용 목록을 적용한다. 비로그인·미초대 계정으로 HTML과 JS/CSS 직접 URL이 거부되는지 확인한다. 승인된 테스터로 정상 접근을 확인한 뒤 앱을 같은 HTTPS 주소에 올린다.
3. 승인된 테스터 5~10명에게 테스트용 자료로 아래 체크리스트를 수행하도록 안내한다. 호스팅 제공자는 초대 이메일·접속 로그를 처리할 수 있다. 이슈에는 브라우저·기기·재현 단계만 공유하고 실제 사진과 백업은 사용자 기기에 보관한다.
4. 저장 손실, 접근 우회, 시작 실패가 확인되면 초대를 중단한다. 같은 주소에서 저장 형식 호환성이 검증된 직전 정적 버전만 복원한다. 호환 버전이 없으면 접근을 닫고 복구본을 준비한다. 브라우저 저장소 삭제 없이 JSON을 먼저 확보한다.

**테스터 체크리스트** · 장식장 규격 편집 → 사진 등록 → 받침대와 키링 배치 → 충돌 경고 및 감상 모드 → 실행 취소·다시 실행 → 새로고침 → JSON 내려받기·다시 열기 → 모바일에서 터치 및 글자 잘림 확인. 오류가 나면 단계와 기기·브라우저 버전을 기록한다.

Linux 결과는 [Foundation regression 워크플로](https://github.com/pizza0103/SmartFigurePlanner/actions)와 QA 초안 PR에서 확인한다. 운영 환경과 접근 정책은 **NOT TESTED**다.
