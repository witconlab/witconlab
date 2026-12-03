# 딸기 주문 접수 시스템 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 손님용 주문 페이지 + 동생용 관리 PWA(대시보드·수확 입력·통계) + Apps Script 백엔드(구글 시트 저장, 알림톡, FCM 푸시, 마감 트리거)를 만든다.

**Architecture:** 정적 HTML 두 개(`index.html` 손님, `admin/` PWA)를 GitHub Pages로 올리고, 둘 다 Apps Script 웹 앱 하나에 `fetch POST {action,...}`로 말한다(웹진과 같은 방식). 계산 규칙은 `Logic.gs`(순수 함수), 시트·외부 호출은 `Code.gs`·`Notify.gs`에 둔다. Apps Script는 모든 .gs를 한 전역으로 합치므로 파일 간 import는 없다.

**Tech Stack:** 바닐라 HTML/CSS/JS(빌드 없음), Google Apps Script + Sheets, 솔라피 REST(알림톡+문자 대체), Firebase Cloud Messaging HTTP v1 + Firebase JS SDK(CDN, 관리 앱 푸시 등록만), 테스트는 `node --test` + vm 하네스.

**Spec:** `docs/superpowers/specs/2026-12-04-strawberry-order-design.md`

## Global Constraints
- 위치: 저장소 루트의 `strawberry-order/`. 브랜치 `feat/strawberry-order`(main에서). 스펙도 이 브랜치에 커밋.
- 의존성 추가 없음. 테스트는 `node --test strawberry-order/tests/`.
- 시간대 `Asia/Seoul` (`appsscript.json`의 `timeZone`). 날짜 로직은 `now`를 인자로 받아 테스트 가능하게.
- 상품 키(전 파일 공통): `P15`(택배 15구·중상과), `P29`(택배 29구·중하과), `DL`/`DM`/`DS`(직거래 대·중·소, kg). 택배 가격은 택배비 포함.
- 직거래: 매주 **수요일**만, **광주광역시 권역**, 그 수요일 접수 **5건 이상**(입금 무관)이면 확정, 마감 **화요일 20:00**(설정값)에 미달이면 취소.
- 미입금 리마인드: 주문 후 **24시간**(설정값). 손님에게 1회만.
- 비밀값(솔라피 키·시크릿, FCM 서비스 계정 JSON, ADMIN_PIN)은 Script Properties에만. 클라이언트 코드·시트에 두지 않는다.
- 관리자 PIN: 5회 실패 시 10분 잠금, 토큰 6시간 (웹진 `adminLogin_` 패턴).
- 개인정보: 주문 페이지에 수집 동의 체크 필수. 보관 기간(설정값, 기본 180일) 지난 주문은 이름·연락처·주소만 비움, 금액·수량 유지.
- 문구 고정:
  - 직거래 크기 안내: "수확 시기마다 크기가 다를 수 있습니다. 불편하신 분은 신청을 고민해 주세요."
  - 택배 안내: "날씨와 운송 상황에 따라 눌림이 생길 수 있습니다."
  - 입금 안내: "입금자명은 주문자 이름으로 해 주세요."
- 관리 화면은 숫자 버튼·토글만. 수확 입력은 [−] 숫자 [+], [어제와 같게], [저장]. 키보드 입력 없음(가격·설정 화면 제외).

## Review Focus
1. 같은 시간대·같은 재고를 두 손님이 동시에 주문 → 정원/재고 초과 없이 한쪽만 성공하고 다른 쪽은 "마감" 안내 (Task 2 테스트).
2. 수요일 당일·화요일 20:00 이후 주문 → 다음 주 수요일로만 선택 가능 (Task 1 테스트).
3. 취소된 주문 → 재고 복구, 직거래 건수에서 빠짐, 통계에서 제외 (Task 3 테스트).
4. 가격 변경 후 → 이전 주문 금액·통계는 주문 당시 가격 유지 (Task 3 테스트).
5. 알림톡 발송 실패(솔라피 오류) → 주문 저장은 성공, 실패는 `알림로그` 시트에 남고 관리 앱 할 일에 표시 (Task 4 테스트).

---

### Task 1: 계산 규칙 (Logic.gs)

**Files:**
- Create: `strawberry-order/apps-script/Logic.gs`, `strawberry-order/apps-script/appsscript.json`
- Create: `strawberry-order/tests/logic.test.mjs`

**Interfaces:**
- Produces (모두 전역 함수, 순수):
  - `nextDeliveryWed(now: Date, deadlineHour: number) -> string` — 주문 가능한 가장 가까운 수요일 `'YYYY-MM-DD'`. 화요일 `deadlineHour`시 이후·수요일 당일이면 다음 주.
  - `priceOrder(items: {key,qty}[], prices: {[key]:number}) -> {lines:{key,qty,unit,amount}[], total:number}` — qty는 1 이상 정수, 모르는 key나 0 이하면 throw `'BAD_ITEM'`.
  - `isGwangju(address: string) -> boolean` — "광주광역시" 또는 "광주 "로 시작하거나 "광주시 ○구"(동·서·남·북·광산) 포함. 경기 광주시(구 없음)는 false.
  - `validateOrder(o, settings) -> string|null` — 오류 코드 반환: `NAME`,`PHONE`(010 등 10~11자리),`ADDRESS`,`AGREE`,`TYPE`,`REGION`,`SLOT`,`CLOSED`.
  - `periodKey(date: Date, unit: 'day'|'week'|'month') -> string` — day `YYYY-MM-DD`, week 그 주 월요일 `YYYY-MM-DD`, month `YYYY-MM`.
  - `aggregate(orders, harvests, unit) -> {key, revenue, pending, count, byKey:{[product]:qty}, harvested:{[product]:qty}}[]` — 취소 제외, revenue=입금완료 합, pending=미입금 합, key 오름차순.

- [ ] **Step 1: 실패하는 테스트 작성** — `loadLogic()`로 vm에 Logic.gs만 올려 호출.
  - `nextDeliveryWed(2026-12-01 화 19:59) === '2026-12-02'`, `(화 20:00) === '2026-12-09'`, `(수 09:00) === '2026-12-09'`, `(목) === '2026-12-09'`.
  - `priceOrder([{key:'P15',qty:2},{key:'DM',qty:1}], {P15:30000,DM:15000}).total === 75000`; `qty:0`·`'XX'` → throws `BAD_ITEM`.
  - `isGwangju('광주광역시 북구 …')`, `('광주 광산구 …')` true; `('경기도 광주시 오포읍 …')`, `('서울 강남구')` false.
  - `validateOrder` 직거래 + 서울 주소 → `'REGION'`; 동의 false → `'AGREE'`; `settings.selling=false` → `'CLOSED'`.
  - `periodKey(2026-12-03 목, 'week') === '2026-11-30'`.
  - `aggregate`: 입금 1건 30000 + 미입금 1건 15000 + 취소 1건 → `revenue 30000, pending 15000, count 2`.
- [ ] **Step 2:** `node --test strawberry-order/tests/logic.test.mjs` → FAIL (함수 없음)
- [ ] **Step 3:** 위 시그니처대로 구현. `appsscript.json`: `timeZone: "Asia/Seoul"`, `runtimeVersion: "V8"`, webapp `executeAs: USER_DEPLOYING`, `access: ANYONE_ANONYMOUS`.
- [ ] **Step 4:** 같은 명령 → PASS
- [ ] **Step 5:** 커밋 `feat(strawberry): 주문 계산 규칙` (스펙 파일 포함)

### Task 2: 시트 저장 + 손님 API (Code.gs)

**Files:**
- Create: `strawberry-order/apps-script/Code.gs`
- Create: `strawberry-order/tests/gas-harness.mjs` (web-zine 하네스를 복사해 Drive 대신 SpreadsheetApp·UrlFetchApp 모의 추가, 여러 .gs를 순서대로 로드)
- Create: `strawberry-order/tests/order.test.mjs`

**Interfaces:**
- Consumes: Task 1 전부.
- Produces:
  - 시트: `주문`(열: `id, createdAt, type(택배|직거래), name, phone, address, items(JSON), total, wed, slot, status(접수|확정|취소|발송), paid(TRUE/FALSE), paidAt, tracking, remindedAt, memo`), `설정`(A열 키·B열 값), `재고`(열: `key, qty`), `수확`(열: `date, P15, P29, DL, DM, DS`), `알림로그`(열: `at, orderId, kind, ok, detail`).
  - `setup()` — 시트·헤더 생성, 설정 기본값: `selling=TRUE, minDirect=5, deadlineHour=20, remindHours=24, retainDays=180, slots='14:00|3,16:00|3,18:00|3'`(시각|정원), 가격 키 `price_P15` 등은 빈 값, `bank, account, holder, kakaopayLink`.
  - `doPost` → `dispatch_`: `config` → `{ok, prices, stock, slots:[{time, left}], wed, selling, bank, account, holder, kakaopayLink}`; `order {type, name, phone, address, items, slot?, agree}` → `{ok, id, total, wed?}` 또는 `fail_(code, 문구)`.
  - `readSettings_() -> object`, `readStock_() -> {[key]:number}`, `addStock_(deltas)`, `appendOrder_(o) -> id`, `ordersFor_(wed) -> row[]`.
  - `order`는 `locked_` 안에서: 검증 → 재고 확인(부족하면 `SOLD_OUT`, 남은 수량 포함) → 직거래면 그 수요일·시간대 정원 확인(`SLOT_FULL`) → 저장·재고 차감 → 잠금 밖에서 `notifyNewOrder_(id)`(Task 4, 이 태스크에선 빈 함수).

- [ ] **Step 1: 실패하는 테스트** — `order.test.mjs`:
  - `config`가 설정한 가격·재고·남은 자리를 돌려준다.
  - 택배 주문 → `주문` 행 1개, `재고.P15` 감소, `total` = 서버 계산값(클라이언트가 보낸 금액 무시).
  - 재고 1인데 qty 2 → `SOLD_OUT`, 시트 변화 없음.
  - **동시성:** `lockState.onLock`으로 다른 주문이 먼저 마지막 재고를 가져간 상황 → 두 번째는 `SOLD_OUT`.
  - 정원 1인 시간대에 두 번째 직거래 → `SLOT_FULL`.
  - `selling=FALSE` → `CLOSED`.
- [ ] **Step 2:** `node --test strawberry-order/tests/` → FAIL
- [ ] **Step 3:** 구현. 서버는 시각을 `new Date()`로 받아 `nextDeliveryWed`로 `wed`를 정한다(클라이언트 날짜 불신).
- [ ] **Step 4:** PASS
- [ ] **Step 5:** 커밋 `feat(strawberry): 시트 저장과 주문 접수 API`

### Task 3: 관리자 API (Admin.gs)

**Files:**
- Create: `strawberry-order/apps-script/Admin.gs`
- Create: `strawberry-order/tests/admin.test.mjs`

**Interfaces:**
- Consumes: Task 2 도우미, Task 1 `aggregate`.
- Produces (모두 `adminToken` 필요, 없으면 `AUTH`):
  - `adminLogin {pin}` → `{ok, adminToken}` (5회 실패 10분 잠금)
  - `dashboard` → `{week:{revenue, pending, count, unpaid}, stock, harvestedTotal:{[key]:n}, wed:{date, count, confirmed}, todo:{unpaid:n, toShip:n, notifyFailed:n}}`
  - `orders {filter:'all'|'unpaid'|'toShip'|'direct'}` → 행 목록(최근 순)
  - `markPaid {id, paid:boolean}`, `cancel {id}`(재고 복구), `setTracking {id, tracking}`(status=발송, 손님 알림 `notifyShipped_`)
  - `harvest {date, qty:{P15,P29,DL,DM,DS}}` → 같은 날짜 행이 있으면 차이만큼 재고 조정(덮어쓰기), 없으면 추가. `lastHarvest` → 가장 최근 행(“어제와 같게”용)
  - `adjustStock {key, qty}` (절대값 설정), `saveSettings {prices, slots, selling, bank, account, holder, kakaopayLink, minDirect, deadlineHour}`
  - `stats {unit}` → `aggregate(...)`
  - `registerPush {fcmToken}` → Script Properties `FCM_TOKENS`(JSON 배열, 중복 제거)

- [ ] **Step 1: 실패하는 테스트**:
  - 토큰 없이 `dashboard` → `AUTH`; 틀린 PIN 5회 → `LOCKED`.
  - `cancel` → 재고 복구, `dashboard.wed.count` 감소, `stats` 매출 제외.
  - 가격 변경 후 `stats` → 이전 주문 금액 그대로.
  - `harvest` 같은 날짜 두 번(6→4) → 재고는 +4만 반영.
  - `setTracking` → status `발송`, `notifyShipped_` 호출 1회(스파이).
  - `stats {unit:'month'}` 키가 `YYYY-MM`.
- [ ] **Step 2:** FAIL
- [ ] **Step 3:** 구현
- [ ] **Step 4:** PASS
- [ ] **Step 5:** 커밋 `feat(strawberry): 관리자 API(대시보드·수확·재고·통계)`

### Task 4: 알림과 시간 트리거 (Notify.gs)

**Files:**
- Create: `strawberry-order/apps-script/Notify.gs`
- Create: `strawberry-order/tests/notify.test.mjs`

**Interfaces:**
- Consumes: Task 2·3.
- Produces:
  - `sendAlimtalk_(orderId, kind, phone, vars) -> boolean` — 솔라피 `POST https://api.solapi.com/messages/v4/send`, 헤더 `Authorization: HMAC-SHA256 apiKey=…, date=…, salt=…, signature=hex(HMAC_SHA256(date+salt, secret))`, 본문 `{message:{to, from:SOLAPI_FROM, kakaoOptions:{pfId:SOLAPI_PFID, templateId: TPL_<kind>, variables}}}`(문자 대체는 솔라피 기본). 결과를 `알림로그`에 기록. 예외는 삼키고 false.
  - `kind` ∈ `RECEIVED`(주문내용·금액·계좌·입금안내), `CONFIRMED`(수요일·시간대), `CANCELED`(이번 주 취소), `SHIPPED`(송장번호), `REMIND`(입금 안내). 템플릿 ID는 Script Properties `TPL_RECEIVED` 등.
  - `pushOwner_(title, body)` — 서비스 계정 JWT(RS256, `Utilities.computeRsaSha256Signature`) → OAuth 토큰(캐시 50분) → `https://fcm.googleapis.com/v1/projects/<id>/messages:send`를 `FCM_TOKENS` 각각에. 404/UNREGISTERED 토큰은 제거.
  - `notifyNewOrder_(id)`: 손님 `RECEIVED` + 동생 푸시. 직거래면 그 수요일 접수가 `minDirect`에 처음 도달한 순간 전원 `CONFIRMED`·status 확정, 이미 확정된 수요일의 새 주문은 바로 `CONFIRMED`.
  - `notifyShipped_(id)`: `SHIPPED`.
  - `hourlyJob()`(시간 트리거, `setup`에서 1시간 간격 설치): ① 화 `deadlineHour` 이후 다음날 수요일 미달 → 전원 `CANCELED`·status 취소·재고 복구 + 동생 푸시, ② 미입금 `remindHours` 초과·`remindedAt` 빈 주문 → `REMIND` 1회, ③ `retainDays` 지난 주문 개인정보 비우기.

- [ ] **Step 1: 실패하는 테스트** (UrlFetchApp 모의가 요청을 기록, 응답 코드 조절 가능):
  - 5번째 직거래 주문 → `CONFIRMED` 5건 발송, 6번째는 자기 것 1건만.
  - 화 20:00 이후 4건인 수요일 → `CANCELED` 4건, 재고 복구, 같은 잡 두 번 돌려도 중복 발송 없음.
  - 솔라피 500 → 주문 `ok:true`, `알림로그.ok=false`, `dashboard.todo.notifyFailed === 1`.
  - 미입금 리마인드는 1회만.
  - 솔라피 서명 헤더가 고정 date·salt에 대해 기대 hex와 같다.
- [ ] **Step 2:** FAIL
- [ ] **Step 3:** 구현 (하네스에 `Utilities.computeHmacSha256Signature`, `computeRsaSha256Signature`, `ScriptApp.newTrigger` 모의 추가)
- [ ] **Step 4:** PASS
- [ ] **Step 5:** 커밋 `feat(strawberry): 알림톡·푸시·마감 트리거`

### Task 5: 손님 주문 페이지

**Files:**
- Create: `strawberry-order/index.html`, `strawberry-order/css/order.css`, `strawberry-order/js/order.js`, `strawberry-order/js/config.js`(`export const API_URL = '…'`)

**Interfaces:**
- Consumes: `config`, `order` API.
- 흐름: 로드 시 `config` → [택배]/[직거래] 탭 → 상품별 [−][+] 수량(남은 재고 넘지 못함, 0이면 "마감") → 직거래는 크기 안내 문구 + 수요일 날짜 표시 + 남은 자리 있는 시간대 버튼 → 이름·연락처·주소 → 동의 체크 → 합계 실시간 표시 → [주문하기].
- 완료 화면: 주문번호, 금액, 계좌(은행·번호·예금주), **[계좌번호 복사]**(`navigator.clipboard.writeText('<은행> <계좌>')`, 실패 시 텍스트 선택), **[토스로 송금]** `supertoss://send?bank=<은행>&accountNo=<계좌>&amount=<금액>`(안드로이드에서 앱 없으면 그대로 실패, 복사 버튼이 기본), `kakaopayLink` 설정 시 **[카카오페이 송금]**. 입금자명 안내 문구.
- 서버 오류 코드 → 한국어 문구(`SOLD_OUT`은 남은 수량과 함께 수량 자동 조정).

- [ ] **Step 1:** `python3 -m http.server`로 띄우고 `API_URL`을 배포한 테스트 웹 앱으로 설정.
- [ ] **Step 2:** 브라우저(모바일 375px)로 택배·직거래 주문 각 1건 → 시트에 행, 완료 화면 복사 버튼이 클립보드에 계좌를 넣는지 확인.
- [ ] **Step 3:** 서울 주소로 직거래 → 지역 안내, 재고 0 상품 → "마감" 표시 확인.
- [ ] **Step 4:** 커밋 `feat(strawberry): 손님 주문 페이지`

### Task 6: 관리 PWA (대시보드·수확·주문·설정·통계)

**Files:**
- Create: `strawberry-order/admin/index.html`, `admin/admin.css`, `admin/admin.js`, `admin/manifest.webmanifest`(name "딸기 주문 관리", display standalone, 아이콘 192/512), `admin/sw.js`(정적 파일 캐시 + `firebase-messaging` 백그라운드 알림 표시), `admin/icons/`

**Interfaces:**
- Consumes: Task 3 관리자 API 전부, `registerPush`.
- 화면(하단 탭 4개): **이번 주**(스펙의 대시보드 그림 그대로: 매출·대기·주문·미입금, 재고 막대, 수요일 n/5, 할 일 → 탭하면 필터된 주문 목록), **주문**(필터 칩, 행마다 [입금✓] 토글·[송장 입력]·[취소] 확인창), **재고·가격**(재고 숫자 직접 수정, 가격·시간대·계좌·판매 중 토글), **통계**([일][주][월] 탭, 매출 막대그래프는 `<div>` 막대로 직접 그림, 수확 대비 판매 표, 택배/직거래 비율).
- 상단 고정 큰 버튼 **[오늘 수확]** → 상품 5줄 [−] 숫자 [+](버튼 최소 56px), [어제와 같게](`lastHarvest`), [저장].
- 첫 진입: PIN 4자리 숫자패드 → 토큰 localStorage. 로그인 후 "알림 받기" 버튼 → Firebase `getToken({vapidKey})` → `registerPush`.

- [ ] **Step 1:** 로컬에서 PIN 로그인 → 대시보드 숫자가 Task 2 테스트 데이터와 맞는지 확인.
- [ ] **Step 2:** [오늘 수확] 6/4/8/… 저장 → 재고 막대 반영, 다시 열면 [어제와 같게]가 값을 채움.
- [ ] **Step 3:** 주문 [입금✓]·[취소]·[송장 입력] → 대시보드·통계 반영.
- [ ] **Step 4:** 안드로이드 크롬(또는 에뮬레이션)에서 홈 화면 추가 가능(Lighthouse PWA installable) + 손님 주문 시 푸시 수신.
- [ ] **Step 5:** 커밋 `feat(strawberry): 관리 앱(PWA)`

### Task 7: 배포·설정 안내서

**Files:**
- Create: `strawberry-order/SETUP.md`

- [ ] **Step 1:** 순서대로 작성: 구글 시트 만들기 → Apps Script에 .gs 4개·appsscript.json 붙여넣기 → `setup()` 실행 → Script Properties(`ADMIN_PIN, SOLAPI_KEY, SOLAPI_SECRET, SOLAPI_FROM, SOLAPI_PFID, TPL_RECEIVED/CONFIRMED/CANCELED/SHIPPED/REMIND, FCM_PROJECT_ID, FCM_SA_JSON`) → 웹 앱 배포 → `config.js`에 URL → GitHub Pages. 외부 준비: 동생 카톡 채널 생성·위트 관리자 추가, 비즈니스 인증, 솔라피 발신프로필 연결, 알림톡 템플릿 5종 문구(본 문서에 초안 포함)·심사, Firebase 프로젝트·웹 앱·VAPID 키·서비스 계정. 동생용 1장 안내: 링크 열기 → 홈 화면 추가 → 알림 허용 → PIN.
- [ ] **Step 2:** `node --test strawberry-order/tests/` 전체 PASS 확인
- [ ] **Step 3:** 커밋 `docs(strawberry): 배포·설정 안내`
