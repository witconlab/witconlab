// Firebase 웹 앱 설정과 웹 푸시(VAPID) 공개 키 — 공개용 값이라 저장소에 둬도 된다.
// 비밀 값(서비스 계정 키)은 Apps Script 스크립트 속성 FCM_SA_JSON 에만 둔다.
export const firebaseConfig = {
  apiKey: 'AIzaSyAMDxD3wLJ_bg4KPW-DOj3B2knCutu_E4k',
  authDomain: 'berry-order.firebaseapp.com',
  projectId: 'berry-order',
  messagingSenderId: '958504645975',
  appId: '1:958504645975:web:e6aa00dfbbaa985294ba12',
};
export const VAPID_KEY = 'BDrDie9MER82JZawRB3w7gxMQOkbRh2c_uCHTAtaG_xjGRilEkneFM_pQ659ifgmJc4gsLIoLnIBSGeQfImWQiM';
export const firebaseReady = () => !JSON.stringify(firebaseConfig).includes('REPLACE') && !VAPID_KEY.includes('REPLACE');
