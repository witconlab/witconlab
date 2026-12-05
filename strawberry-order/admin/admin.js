import { api, login, hasToken, clearToken, setAuthFailHandler } from './api.js';
import { el, toast, fill } from './ui.js';
import { firebaseConfig, VAPID_KEY, firebaseReady } from './firebase-config.js';
import { renderDash } from './screens/dash.js';
import { renderOrders } from './screens/orders.js';
import { renderStock } from './screens/stock.js';
import { renderStats } from './screens/stats.js';
import { renderPhotos } from './screens/photos.js';
import { openHarvest } from './screens/harvest.js';

const $ = (s) => document.querySelector(s);
const TABS = [['dash', '이번 주', renderDash], ['orders', '주문', renderOrders], ['stock', '재고·가격', renderStock], ['stats', '통계', renderStats], ['photos', '사진', renderPhotos]];
const ctx = { tab: 'dash', filter: 'all', note: '', unit: 'week', go };
let seq = 0;

// Register early: the SW also needs the (public) firebase config to show background pushes.
const swReg = 'serviceWorker' in navigator
  ? navigator.serviceWorker.register('./sw.js' + (firebaseReady() ? '?cfg=' + encodeURIComponent(JSON.stringify(firebaseConfig)) : '')).catch(() => null)
  : Promise.resolve(null);

async function go(tab, filter, note) {
  ctx.tab = tab;
  if (tab === 'orders') { ctx.filter = filter || 'all'; ctx.note = note || ''; }
  $('#nav').querySelectorAll('button').forEach((b) => { if (b.dataset.tab === tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  const mine = ++seq, root = $('#screen');
  fill(root, el('p', { className: 'loading', textContent: '불러오는 중이에요…' }));
  const holder = el('div');
  await TABS.find((t) => t[0] === tab)[2](holder, ctx);
  if (mine === seq) fill(root, pushBar(), holder);
}

function pushBar() {
  if (!('Notification' in window) || Notification.permission === 'granted') return '';
  return el('div', { className: 'push-bar' }, el('button', { type: 'button', className: 'btn ghost', textContent: '🔔 알림 받기', onclick: enablePush }));
}

async function enablePush() {
  if (!firebaseReady()) return toast('알림 설정 전이에요 (설정 안내서 참고)', true);
  try {
    if ((await Notification.requestPermission()) !== 'granted') return toast('알림이 꺼져 있어요. 브라우저 설정에서 허용해 주세요', true);
    const V = 'https://www.gstatic.com/firebasejs/10.12.2/';
    const [{ initializeApp }, { getMessaging, getToken }] = await Promise.all([import(V + 'firebase-app.js'), import(V + 'firebase-messaging.js')]);
    const fcmToken = await getToken(getMessaging(initializeApp(firebaseConfig)), { vapidKey: VAPID_KEY, serviceWorkerRegistration: await swReg });
    if (!fcmToken) return toast('알림 주소를 받지 못했어요', true);
    const r = await api('registerPush', { fcmToken });
    toast(r.ok ? '알림을 켰어요' : r.message || '알림을 켜지 못했어요', !r.ok);
    if (r.ok) go(ctx.tab, ctx.filter, ctx.note);
  } catch (e) { toast('알림을 켜지 못했어요', true); }
}

function showShell() {
  $('#login').hidden = true; $('#shell').hidden = false;
  go(ctx.tab, ctx.filter);
}

function showLogin(msg = '') {
  document.querySelectorAll('.modal-back').forEach((m) => m.remove()); // 열린 모달(수확·송장·취소)을 닫고
  $('#shell').hidden = true;
  const box = $('#login');
  box.hidden = false;
  let pin = '', busy = false;
  const dots = el('div', { className: 'dots' }, [0, 1, 2, 3, 4, 5].map(() => el('span', { className: 'dot' })));
  const err = el('p', { className: 'error', textContent: msg });
  const paint = () => dots.childNodes.forEach((d, i) => d.classList.toggle('on', i < pin.length));
  const press = async (d) => {
    if (busy) return;
    if (d === '⌫') pin = pin.slice(0, -1); else if (pin.length < 6) pin += d;
    paint();
    if (pin.length < 6) return;
    busy = true;
    const r = await login(pin);
    busy = false;
    if (r.ok) return showShell();
    pin = ''; paint(); err.textContent = r.message || '로그인하지 못했어요';
  };
  fill(box, el('div', { className: 'berry', style: 'font-size:48px', textContent: '🍓' }), el('h1', { textContent: '딸기 주문 관리' }),
    el('p', { className: 'note', textContent: '비밀번호 6자리를 눌러 주세요' }), dots, err,
    el('div', { className: 'pad' }, ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].map((d) =>
      d ? el('button', { type: 'button', textContent: d, 'aria-label': d === '⌫' ? '지우기' : d, onclick: () => press(d) }) : el('span'))));
}

$('#logout').onclick = () => { clearToken(); showLogin('로그아웃했어요.'); };
setAuthFailHandler(() => showLogin('다시 로그인해 주세요.'));
fill($('#nav'), ...TABS.map(([k, t]) => el('button', { type: 'button', textContent: t, onclick: () => go(k, 'all'), dataset: { tab: k } })));
$('#harvest').onclick = () => openHarvest(() => go(ctx.tab, ctx.filter, ctx.note));
if (hasToken()) showShell(); else showLogin();
