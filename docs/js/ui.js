// 共用 UI：彈窗、提示、複製、倒數。
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

export function toast(msg, ms = 2600) {
  let el = $('#toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    el.setAttribute('role', 'status');
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.remove('show'); void el.offsetWidth;
  el.classList.add('show');
  if (navigator.vibrate && /掛好|已|成功/.test(msg)) navigator.vibrate(12);
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('show'), ms);
}

/**
 * 底部抽屜（手機）／置中卡片（桌機）。可以往下拖曳關閉。回傳 {el, close}。
 */
export function modal(html, { wide = false, onClose, label = '' } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap';
  wrap.innerHTML = `<div class="sheet${wide ? ' wide' : ''}" role="dialog" aria-modal="true" aria-label="${label}">
      <button class="grab" aria-label="往下拖曳關閉"></button>
      <button class="sheet-x" aria-label="關閉">✕</button>${html}</div>`;
  document.body.appendChild(wrap);
  document.body.classList.add('no-scroll');
  const sheet = $('.sheet', wrap);
  const prevFocus = document.activeElement;
  requestAnimationFrame(() => requestAnimationFrame(() => wrap.classList.add('open')));
  setTimeout(() => { const f = sheet.querySelector('input, textarea, button:not(.grab):not(.sheet-x)'); f && f.focus({ preventScroll: true }); }, 350);

  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    wrap.classList.remove('open');
    sheet.style.removeProperty('--drag');
    document.removeEventListener('keydown', onKey);
    setTimeout(() => {
      wrap.remove();
      if (!document.querySelector('.sheet-wrap')) document.body.classList.remove('no-scroll');
      prevFocus && prevFocus.focus && prevFocus.focus({ preventScroll: true });
    }, 380);
    onClose && onClose();
  };
  const onKey = e => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  // 點背景關閉：按下和放開都要在背景上，而且要等抽屜打開後才算。
  // 手機點 3D 吊飾時，放開手指後瀏覽器會再補一個 click，會剛好落在剛打開的背景上，不能把它當成關閉。
  const openedAt = performance.now();
  let downOnWrap = false;
  wrap.addEventListener('pointerdown', e => { downOnWrap = e.target === wrap; });
  wrap.addEventListener('click', e => {
    if (e.target === wrap && downOnWrap && performance.now() - openedAt > 450) close();
    downOnWrap = false;
  });
  $('.sheet-x', sheet).addEventListener('click', close);

  // 拖曳把手或在最上方往下拉 → 關閉
  let startY = null, dy = 0;
  const down = e => {
    if (!(e.target.closest('.grab') || sheet.scrollTop <= 0 && e.target === sheet)) return;
    startY = e.clientY; dy = 0; sheet.classList.add('dragging'); sheet.setPointerCapture(e.pointerId);
  };
  const move = e => {
    if (startY == null) return;
    dy = Math.max(0, e.clientY - startY);
    sheet.style.setProperty('--drag', dy + 'px');
  };
  const up = () => {
    if (startY == null) return;
    startY = null; sheet.classList.remove('dragging');
    if (dy > 110) close(); else sheet.style.setProperty('--drag', '0px');
  };
  sheet.addEventListener('pointerdown', down);
  sheet.addEventListener('pointermove', move);
  sheet.addEventListener('pointerup', up);
  sheet.addEventListener('pointercancel', up);
  return { el: sheet, close };
}

export async function copyText(text, okMsg = '已複製') {
  try {
    await navigator.clipboard.writeText(text);
  } catch (e) {
    const ta = document.createElement('textarea');
    ta.value = text; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); } catch (e2) {}
    ta.remove();
  }
  toast(okMsg);
}

export function countdownText(target, now = Date.now()) {
  let s = Math.max(0, Math.floor((target - now) / 1000));
  const d = Math.floor(s / 86400); s %= 86400;
  const h = Math.floor(s / 3600); s %= 3600;
  const m = Math.floor(s / 60);
  if (d > 0) return `${d} 天 ${h} 小時`;
  if (h > 0) return `${h} 小時 ${m} 分`;
  return `${m} 分 ${s % 60} 秒`;
}

export function fmtDate(ms) {
  const d = new Date(ms);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

export function busy(btn, on, text) {
  if (!btn) return;
  if (on) { btn.dataset.t = btn.innerHTML; btn.disabled = true; btn.innerHTML = text || '處理中…'; }
  else { btn.disabled = false; if (btn.dataset.t) btn.innerHTML = btn.dataset.t; }
}

/** Cloudflare Turnstile：有設定 site key 才載入。 */
export function mountTurnstile(container, sitekey) {
  if (!sitekey || !container) return () => '';
  let token = '';
  const render = () => window.turnstile.render(container, { sitekey, callback: t => { token = t; } });
  if (window.turnstile) render();
  else {
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js';
    s.async = true; s.onload = render;
    document.head.appendChild(s);
  }
  return () => token;
}
