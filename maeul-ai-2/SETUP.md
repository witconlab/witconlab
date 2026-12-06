# 마을을 움직이는 힘 · 2강 AI 활용 (2026.12.7)

| 페이지 | 누가 | 주소 |
| --- | --- | --- |
| `deck.html` | 강사 발표 화면 (빔프로젝터) | https://witconlab.github.io/witconlab/maeul-ai-2/deck.html?present |
| `index.html` | 참여자 휴대폰 (QR) | https://witconlab.github.io/witconlab/maeul-ai-2/ |

발표 화면: → ↓ 스페이스 다음 / ← ↑ 이전 / F 전체 화면 / N 발표 메모 / 주소 끝 `#7` 은 7번째 장부터.
LIVE 장의 응답 카드를 클릭하면 그 화면에서만 숨겨집니다.

## 응답 저장 연결 (약 5분)

`config.js`가 비어 있으면 연습 모드입니다(같은 브라우저에서만 보임).

1. Google 드라이브에서 새 스프레드시트를 만듭니다. (예: `2강 AI 활용 · 현장 응답`)
2. 그 시트의 **확장 프로그램 → Apps Script**를 엽니다.
3. `apps-script/Code.gs` 내용을 전부 붙여 넣고 저장합니다.
4. **배포 → 새 배포** → 유형 **웹 앱** · 실행 사용자 **나** · 액세스 권한 **모든 사용자**
5. 권한 승인 후 나오는 웹 앱 URL(…/exec)을 `config.js`의 `window.SJ_API = '';` 따옴표 안에 넣습니다.

응답은 `responses` 시트에 쌓이고, 행을 지우면 발표 화면에서도 사라집니다.
