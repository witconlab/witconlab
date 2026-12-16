// Apps Script 웹 앱 주소(apps-script/Code.gs 배포 주소). 내 컴퓨터에서 열면 연습 서버(node apps-script/test.mjs serve)를 쓴다.
window.JG_API = 'https://script.google.com/macros/s/AKfycbyIndZq5Ws1vHerjGBu0FRh8Wl6wTgGGlqPnkLfJQnC9Y6g11-HIbtVGDBS2qF3DTA/exec';
if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) window.JG_API = 'http://localhost:8799';
