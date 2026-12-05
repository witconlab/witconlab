import { api } from '../api.js';
import { el, toast, fill } from '../ui.js';

// 긴 쪽 1200px JPEG(base64)로 줄인다. 다시 그리면서 사진 속 위치(GPS) 정보도 빠진다.
async function shrink(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const s = Math.min(1, 1200 / Math.max(bmp.width, bmp.height));
  const c = el('canvas', { width: Math.round(bmp.width * s), height: Math.round(bmp.height * s) });
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  const url = c.toDataURL('image/jpeg', 0.82);
  return url.slice(url.indexOf(',') + 1);
}

export async function renderPhotos(root) {
  const r = await api('photos');
  if (!r.ok) return fill(root, el('p', { className: 'error', textContent: r.message || '불러오지 못했어요' }));
  const again = () => renderPhotos(root);

  const caption = el('input', { type: 'text', maxLength: 40, placeholder: '예: 12월 하우스 모습', 'aria-label': '사진 설명' });
  const status = el('p', { className: 'note', role: 'status' });
  const pick = el('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true });
  const btn = el('button', { type: 'button', className: 'btn', textContent: '📷 사진 고르기', onclick: () => pick.click() });
  pick.onchange = async () => {
    const files = [...pick.files];
    pick.value = '';
    if (!files.length) return;
    btn.disabled = true;
    let done = 0;
    for (const f of files) {
      status.textContent = `올리는 중이에요… (${done + 1}/${files.length})`;
      let data;
      try { data = await shrink(f); } catch (e) { toast('이 사진은 열 수 없어요. 다른 사진을 골라 주세요', true); continue; }
      const res = await api('addPhoto', { data, caption: caption.value.trim() });
      if (!res.ok) { toast(res.message || '올리지 못했어요', true); break; }
      done++;
    }
    btn.disabled = false; status.textContent = '';
    if (done) { toast(`사진 ${done}장 올렸어요`); again(); }
  };

  const act = async (action, body, msg) => {
    const res = await api(action, body);
    if (!res.ok) return toast(res.message || '하지 못했어요', true);
    if (msg) toast(msg);
    again();
  };
  const n = r.photos.length;
  const rows = r.photos.map((p, i) => el('div', { className: 'ph-row' },
    el('img', { src: p.url, alt: p.caption || '농장 사진', loading: 'lazy' }),
    el('div', { className: 'ph-cap', textContent: p.caption || '(설명 없음)' }),
    el('div', { className: 'ph-btns' },
      el('button', { type: 'button', className: 'btn sm ghost', textContent: '↑', 'aria-label': '앞으로', disabled: i === 0, onclick: () => act('movePhoto', { id: p.id, dir: -1 }) }),
      el('button', { type: 'button', className: 'btn sm ghost', textContent: '↓', 'aria-label': '뒤로', disabled: i === n - 1, onclick: () => act('movePhoto', { id: p.id, dir: 1 }) }),
      el('button', { type: 'button', className: 'btn sm ghost', textContent: '삭제', onclick: () => { if (confirm('이 사진을 지울까요?')) act('deletePhoto', { id: p.id }, '사진을 지웠어요'); } }))));

  fill(root,
    el('div', { className: 'card' }, el('h2', { textContent: '사진 올리기' }),
      el('label', { className: 'field' }, '사진 설명 (선택)', caption), btn, pick, status,
      el('p', { className: 'note', textContent: '하우스·딸기 사진을 올리면 손님 주문 화면의 "농장 소식"에 바로 보여요. 사진 속 위치 정보는 지워져요.' })),
    el('div', { className: 'card' }, el('h2', { textContent: `손님에게 보이는 사진 (${n}/${r.max})` }),
      n ? rows : el('p', { className: 'note', textContent: '아직 올린 사진이 없어요.' })));
}
