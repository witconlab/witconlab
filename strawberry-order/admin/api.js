import { API_URL } from '../js/config.js';

const TK = 'strawberry_admin_token';
const TIMEOUT_MS = 30000;
let onAuthFail = () => {};
export const setAuthFailHandler = (f) => { onAuthFail = f; };
export const hasToken = () => !!localStorage.getItem(TK);
export const clearToken = () => localStorage.removeItem(TK);

// text/plain avoids the CORS preflight Apps Script cannot answer.
async function raw(payload) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const r = await fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload), signal: ctl.signal });
    return await r.json();
  } catch (e) {
    return { ok: false, error: 'NETWORK', message: '연결이 불안정해요. 잠시 후 다시 해 주세요.' };
  } finally { clearTimeout(timer); }
}

export async function login(pin) {
  const r = await raw({ action: 'adminLogin', pin });
  if (r.ok) localStorage.setItem(TK, r.adminToken);
  return r;
}

export async function api(action, body = {}) {
  const r = await raw({ action, ...body, adminToken: localStorage.getItem(TK) || '' });
  if (r.error === 'AUTH') { clearToken(); onAuthFail(); }
  return r;
}
