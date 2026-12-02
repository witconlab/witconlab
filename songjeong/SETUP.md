# 송정다누리 마을 디자인단 워크숍 VOL.01

| 페이지 | 누가 | 주소 |
| --- | --- | --- |
| `deck.html` | 강사 발표 화면 (빔프로젝터) | https://witconlab.github.io/witconlab/songjeong/deck.html |
| `index.html` | 참여자 휴대폰 (QR) | https://witconlab.github.io/witconlab/songjeong/ |

## 발표 화면 쓰는 법

- → ↓ 스페이스: 다음 장 / ← ↑: 이전 장 / F 또는 화면 더블클릭: 전체 화면 / **N: 발표 메모 보기**
- 주소 끝에 `#4`처럼 번호를 붙이면 그 장부터 열립니다.
- LIVE 장의 응답 카드를 클릭하면 그 화면에서만 숨겨집니다. 부적절한 글이 올라왔을 때 씁니다.
- 이미지 교체: `img/` 폴더에서 같은 이름의 파일을 바꾸면 됩니다. 아직 없는 이미지는 화면에 "이미지 넣을 자리"로 보입니다.
  - `img/case3-1.jpg`: 사례 3 여성친화도시 시민참여단
  - `img/case2-yudeok.jpg`, `img/case2-hwajeong.jpg`: 사례 2 유덕동 발표 자료, 화정3동 AI 의제 발굴 (없으면 기존 사진이 대신 보임)
  - `img/tool-webzine.jpg`: 직접 만든 도구 · 광산구 기록자학교 주민 웹진
  - `img/case4-*.jpg`: 사례 4 평동 기획자학교 (노트북LM)
  - `img/tool-board.jpg`, `img/tool-phone.jpg`: 광산자치아고라 화면 (바꾸고 싶으면 덮어쓰기)

## 응답 저장 연결 (Apps Script, 약 5분)

`config.js`가 비어 있으면 **연습 모드**입니다. 같은 브라우저 안에서만 응답이 보여서, 다른 사람 휴대폰의 응답은 발표 화면에 뜨지 않습니다.

1. Google 드라이브에서 새 스프레드시트를 만듭니다. (예: `송정다누리 워크숍 응답`)
2. 메뉴 **확장 프로그램 → Apps Script**를 엽니다.
3. `apps-script/Code.gs` 내용을 전부 붙여 넣고 저장합니다.
4. 오른쪽 위 **배포 → 새 배포** → 유형 **웹 앱**
   - 실행 사용자: **나**
   - 액세스 권한: **모든 사용자**
5. 권한 승인 후 나오는 **웹 앱 URL**(…/exec)을 복사합니다.
6. `config.js`의 `window.SJ_API = '';` 따옴표 안에 붙여 넣고 GitHub에 다시 올립니다.

응답은 스프레드시트 `responses` 시트에 쌓입니다. 시트에서 행을 지우면 발표 화면에서도 사라집니다.
