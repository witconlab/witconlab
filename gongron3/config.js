// 송정다누리 워크숍 때 배포한 Apps Script를 그대로 씁니다(질문 키 pj·q1·q2·q3·vote A/B/C).
// 응답은 같은 스프레드시트에 쌓이고, 발표 화면은 '오늘' 응답만 보여 줍니다(R 키로 지금부터 새로 시작).
// 비워 두면 같은 브라우저 안에서만 동작하는 연습 모드입니다.
window.SJ_API = 'https://script.google.com/macros/s/AKfycbxUCq9sT-HiNUuJ036Uo964n53tQtLRThKVelgIM_1VpeKnwNMVeMBlYMGNNFe8brO9bQ/exec';
// 주소 끝에 ?demo 를 붙이면 시트에 쓰지 않는 연습 모드(리허설용)
if (/[?&]demo\b/.test(location.search)) window.SJ_API = '';
