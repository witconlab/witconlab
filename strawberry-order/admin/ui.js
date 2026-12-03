import { splitProps } from './admin-util.js';
// Tiny DOM helpers. All data goes in through textContent / props, never innerHTML.
export const el = (tag, props = {}, ...kids) => {
  const { direct, attrs, dataset } = splitProps(props);
  const e = Object.assign(document.createElement(tag), direct);
  attrs.forEach(([k, v]) => e.setAttribute(k, v));
  Object.assign(e.dataset, dataset);
  const k = clean(kids);
  if (k.length) e.append(...k); // no kids: keep textContent set via props
  return e;
};

// Native append/replaceChildren stringify arrays and null; flatten and drop empties instead.
const clean = (kids) => kids.flat(Infinity).filter((k) => k != null && k !== false && k !== '');
export const fill = (node, ...kids) => {
  node.replaceChildren(...clean(kids));
  return node;
};

let toastTimer;
export function toast(msg, bad = false) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = 'toast' + (bad ? ' bad' : ' pop'); // 성공은 가운데 큰 ✓ 팝업
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 2800);
}

// buttons: [{text, kind:'ghost'|undefined, onclick(close)}]. Returns close().
export function dialog(title, bodyNodes, buttons) {
  const close = () => back.remove();
  const back = el('div', { className: 'modal-back', onclick: (e) => { if (e.target === back) close(); } },
    el('div', { className: 'modal', role: 'dialog', 'aria-modal': 'true' },
      el('h2', { textContent: title }), bodyNodes,
      el('div', { className: 'modal-btns' }, buttons.map((b) => el('button', { className: 'btn ' + (b.kind || ''), type: 'button', textContent: b.text, onclick: (e) => b.onclick(close, e.currentTarget) })))));
  document.body.append(back);
  return close;
}

export const num = (v) => Math.max(0, Math.min(9999, Math.floor(Number(v)) || 0));
