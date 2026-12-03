# 딸기 주문 시스템 배포·설정 안내 (운영자용)

구성: 손님 주문 페이지(`index.html`) + 관리 앱(`admin/`, PWA) + 구글 Apps Script 백엔드(`apps-script/`, 구글 시트 저장).
두 페이지는 정적 파일이라 GitHub Pages에 그대로 올리면 됩니다.

## 0. 로컬에서 먼저 확인

```
node strawberry-order/tests/dev-server.mjs      # 포트 8787, PIN 123456, 더미 데이터
node --test 'strawberry-order/tests/*.test.mjs' # 자동 테스트
```

## 1. 구글 시트 만들기

1. 새 구글 스프레드시트 생성 (이름 자유).
2. 파일 → 설정 → 시간대를 **서울(Asia/Seoul)** 로.
3. 확장 프로그램 → Apps Script (시트에 붙은 스크립트가 됩니다).
   - 별도 프로젝트로 만들 경우: Script Properties에 `SHEET_ID`(시트 주소의 ID)를 넣으면 그 시트를 씁니다. 없으면 붙어 있는 시트를 씁니다.

## 2. 코드 붙여넣기 & setup()

1. `apps-script/`의 `Logic.gs`, `Code.gs`, `Admin.gs`, `Notify.gs`를 각각 같은 이름의 스크립트 파일로 붙여넣기.
2. 프로젝트 설정 → "appsscript.json 매니페스트 파일 표시" 켜고 `appsscript.json` 내용으로 교체 (timeZone `Asia/Seoul`).
3. 편집기에서 함수 `setup` 선택 → 실행 (권한 승인). 이 한 번으로
   시트 5개(주문·설정·재고·수확·알림로그)와 헤더, 글자 서식, 기본 설정이 만들어지고 매시간 `hourlyJob` 트리거가 설치됩니다. 다시 실행해도 기존 값은 유지됩니다.

## 3. 설정 탭 값 채우기

`설정` 시트의 value 칸에 입력 (대부분 나중에 관리 앱의 재고·가격 화면에서도 수정 가능).

| key | 설명 |
|---|---|
| price_P15, price_P29, price_DL, price_DM, price_DS | 15구·29구·대과·중과·소과 가격(원) |
| slots | 수령 시간대와 정원. 예: `14:00\|3,16:00\|3,18:00\|3` |
| bank, account, holder | 입금 계좌(은행·계좌번호·예금주). 이 문서에는 적지 않으니 설정 탭 또는 관리 앱 재고·가격에서 직접 입력 |
| kakaopayLink | 카카오페이 송금 링크 (선택, https만) |
| minDirect | 직거래 최소 주문 수 (기본 5, 미달 시 마감 후 자동 취소) |
| deadlineHour | 화요일 마감 시각 (기본 17) |
| remindHours | 미입금 안내까지 시간 (기본 24) |
| retainDays | 주문 보관 일수 (기본 180) |
| selling | 판매 중 여부 (TRUE/FALSE) |

## 4. Script Properties (프로젝트 설정 → 스크립트 속성)

| 이름 | 내용 |
|---|---|
| ADMIN_PIN | 관리 앱 비밀번호, **숫자 6자리** (동생에게 알려줄 번호). 5번 틀리면 10분 잠기고 사장님 폰에 푸시가 갑니다 |
| SOLAPI_KEY, SOLAPI_SECRET | 솔라피 API 키 |
| SOLAPI_FROM | 솔라피에 등록·인증한 발신번호 (동생 휴대폰, 숫자만) |
| FCM_PROJECT_ID | Firebase 프로젝트 ID |
| FCM_SA_JSON | Firebase 서비스 계정 JSON 전체 |
| FCM_TOKENS | 자동으로 채워짐 (건드리지 않기) |

SOLAPI_* 가 없어도 주문은 정상 동작합니다. 알림은 `알림로그`에 `NOT_CONFIGURED`로 남고, 관리 앱 할 일에 "알림 실패"로 보입니다.

## 5. 웹 앱 배포

1. 배포 → 새 배포 → 유형 "웹 앱", 실행: **나**, 액세스: **모든 사용자**.
2. 나온 `.../exec` 주소를 `strawberry-order/js/config.js`의 `API_URL`에 넣기. 관리 앱도 같은 파일을 씁니다.
3. 코드를 고칠 때마다 "배포 관리 → 새 버전"으로 다시 배포 (주소는 유지됨).

## 6. Firebase (관리자 푸시)

1. Firebase 콘솔에서 프로젝트 생성 → 웹 앱 추가.
2. 웹 앱의 `firebaseConfig`와 프로젝트 설정 → 클라우드 메시징의 웹 푸시 인증서(VAPID 키)를 `strawberry-order/admin/firebase-config.js`에 입력. (REPLACE가 남아 있으면 푸시만 꺼지고 앱은 동작)
3. 프로젝트 설정 → 서비스 계정 → 새 비공개 키 JSON을 `FCM_SA_JSON`에, 프로젝트 ID를 `FCM_PROJECT_ID`에.
4. 배포할 때마다 `admin/sw.js`의 `CACHE` 값(예: `strawberry-admin-v2` → `v3`)을 올려야 폰이 새 파일을 받습니다.

## 7. 호스팅 (GitHub Pages)

`strawberry-order/`를 GitHub Pages로 게시 (상대 경로라 하위 폴더여도 됨).
- 손님 링크: `<pages 주소>/strawberry-order/`
- 관리 앱: `<pages 주소>/strawberry-order/admin/`

게시 위치가 다르면 그 위치 기준으로 링크를 잡으세요. 동생에게는 관리 앱 링크 + PIN을 `GUIDE-동생.md`와 함께 전달.

## 8. 외부 준비 (손님 문자)

손님에게는 알림톡이 아니라 일반 문자(SMS/LMS)로 알립니다. 문구는 `Notify.gs`에 고정되어 있고 길이에 따라 솔라피가 SMS/LMS를 자동으로 고릅니다.

1. 솔라피 가입.
2. 발신번호(동생 휴대폰) 등록·인증.
3. API 키 발급 → `SOLAPI_KEY`, `SOLAPI_SECRET`, `SOLAPI_FROM`에 입력.
4. 문자 비용: 건당 SMS 약 20원, LMS 약 50원 수준 (정확한 금액은 솔라피 요금표 확인). 주문 1건당 보통 접수 문자 1통(길어서 LMS일 수 있음) + 확정/발송 등 1통입니다. 솔라피에 잔액을 충전해 두세요.

발송에 실패하면 `알림로그`에 기록되고 관리 앱 할 일에 "알림 실패"로 뜹니다.

### 나중에 알림톡으로 바꾸려면
카카오톡 채널 생성 → 비즈니스 인증 → 솔라피에 채널(발신프로필) 연결 → 템플릿 심사·승인이 필요합니다(며칠 소요). 그 뒤 `sendSms_`의 본문을 `kakaoOptions:{pfId, templateId, variables}` 방식으로 바꾸고 `SOLAPI_PFID`, `TPL_*` 속성을 추가하면 됩니다(코드 수정 필요).

## 9. 알려진 한계

- 토스 송금 버튼은 비공식 딥링크입니다. 실제 폰에서 꼭 시험하세요 (계좌 복사 버튼은 항상 동작).
- 푸시는 Android 크롬에서 홈 화면에 추가한 뒤에만 옵니다.
- 수확 보정 뒤 재고가 마이너스가 될 수 있습니다. 관리 앱의 재고 조정으로 바로잡으세요.

## 10. 배포 후 점검

1. 손님 링크에서 시험 주문 → 시트 `주문`에 행, 관리 앱에 표시되는지.
2. 관리 앱 비밀번호(6자리) 로그인 → 위쪽 "🔔 알림 받기" 누르고 허용 → 푸시 도착.
3. `알림로그` 확인 (`OK` 또는 `NOT_CONFIGURED`).
4. 시험 데이터 삭제 후 `selling`을 TRUE로. 시험 주문은 먼저 관리 앱에서 **[취소]**(재고 복구) → 시트에서 **행 삭제**(내용 지우기가 아니라 행 자체를 삭제)합니다.
5. 첫 재고 입력: 설정 직후 `재고` 시트가 비어 있어 모든 상품이 "마감"으로 보입니다. 관리 앱 **[오늘 수확]** 또는 **재고·가격**에서 첫 재고를 입력하세요.
