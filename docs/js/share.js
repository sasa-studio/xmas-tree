// 分享：連結、LINE、系統分享、下載 IG 圖卡（1080×1350）。
import { renderScene, renderBackdrop, snowLevel, isDarkBg } from './art.js';
import { CONFIG } from './config.js';
import { copyText, toast } from './ui.js';

const FONT = `"Chiron GoRound TC", "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif`;

export function treeUrl(treeId) {
  const u = new URL('tree.html', location.href);
  u.search = '?t=' + treeId;
  u.hash = '';
  return u.toString();
}

export function lineShareUrl(url, text) {
  return 'https://social-plugins.line.me/lineit/share?url=' + encodeURIComponent(url) + '&text=' + encodeURIComponent(text || '');
}

export async function systemShare(url, text) {
  if (navigator.share) {
    try { await navigator.share({ title: CONFIG.SITE_NAME, text, url }); return; }
    catch (e) { if (e && e.name === 'AbortError') return; }
  }
  copyText(text ? text + '\n' + url : url, '已複製連結');
}

// ─────────────────────────── 圖卡 ───────────────────────────

/**
 * @param {object} o {tree, items, url, kind:'invite'|'recap', recap}
 */
export async function downloadCard(o) {
  await document.fonts.ready.catch(() => {});
  const W = 1080, H = 1350;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  const dark = isDarkBg(o.tree.background);

  // 背景場景（800×1000 跟圖卡 1080×1350 比例相同）
  const bgImg = await loadImage('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(renderBackdrop(o.tree.background, { still: true, uid: 'c' })));
  ctx.drawImage(bgImg, 0, 0, W, H);
  if (snowLevel(o.tree) !== 'off') {
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    ctx.fillStyle = 'rgba(255,255,255,.8)';
    for (let i = 0; i < 150; i++) {
      ctx.beginPath(); ctx.arc(rnd() * W, rnd() * H, 1.5 + rnd() * 3.5, 0, Math.PI * 2); ctx.fill();
    }
  }
  // 標題區加一層淡淡的暗角，字比較清楚
  const v = ctx.createLinearGradient(0, 0, 0, 260);
  v.addColorStop(0, dark ? 'rgba(0,0,0,.35)' : 'rgba(255,255,255,.55)'); v.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = v; ctx.fillRect(0, 0, W, 260);

  const ink = dark ? '#ffffff' : '#4a3640';
  const sub = dark ? 'rgba(255,255,255,.78)' : 'rgba(74,54,64,.75)';
  const isRecap = o.kind === 'recap' && o.recap;

  // 標題
  ctx.textAlign = 'center';
  ctx.fillStyle = ink;
  ctx.font = `900 64px ${FONT}`;
  ctx.fillText(fitText(ctx, isRecap ? (o.recap.title || o.tree.name) : o.tree.name, 940), W / 2, 112);
  ctx.font = `500 34px ${FONT}`;
  ctx.fillStyle = sub;
  ctx.fillText(isRecap ? `${o.tree.name} · 收到 ${o.tree.count} 份祝福`
                       : `已收到 ${o.tree.count} 份祝福 · 12/25 開箱`, W / 2, 166);

  // 樹
  const treeW = isRecap ? 520 : 600;
  const treeH = treeW * 520 / 400;
  const svg = await inlineAssets(renderScene(o.tree, o.items, { still: true, showNames: false }));
  const img = await loadImage('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg));
  ctx.drawImage(img, (W - treeW) / 2, 196, treeW, treeH);

  if (isRecap) {
    // 回顧卡片
    const y0 = 196 + treeH - 10, x0 = 70, w = W - 140, h = H - y0 - 60;
    roundRect(ctx, x0, y0, w, h, 36);
    ctx.fillStyle = 'rgba(255,255,255,.94)'; ctx.fill();
    ctx.fillStyle = '#4a3640';
    ctx.textAlign = 'left';
    ctx.font = `500 30px ${FONT}`;
    let y = wrapText(ctx, o.recap.summary || '', x0 + 50, y0 + 66, w - 100, 44, 6);
    // 關鍵字
    let x = x0 + 50; y += 74;
    ctx.font = `700 28px ${FONT}`;
    (o.recap.keywords || []).forEach(k => {
      const tw = ctx.measureText(k).width + 40;
      if (x + tw > x0 + w - 50) { x = x0 + 50; y += 60; }
      roundRect(ctx, x, y - 34, tw, 48, 24);
      ctx.fillStyle = '#ffe3ea'; ctx.fill();
      ctx.fillStyle = '#b8455e'; ctx.fillText(k, x + 20, y);
      x += tw + 14;
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = '#8a6b78'; ctx.font = `700 30px ${FONT}`;
    ctx.fillText(o.recap.closing || '', W / 2, Math.min(y + 80, y0 + h - 30));
  } else {
    // 邀請：QR code 放在下方白色卡片裡
    const py = 196 + treeH + 20, ph = H - py - 50;
    roundRect(ctx, 70, py, W - 140, ph, 36);
    ctx.fillStyle = 'rgba(255,255,255,.95)'; ctx.fill();
    const qrSize = Math.min(220, ph - 50), qx = 110, qy = py + (ph - qrSize) / 2;
    drawQr(ctx, o.url, qx, qy, qrSize);
    const tx = qx + qrSize + 50;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#3d2b35'; ctx.font = `900 46px ${FONT}`;
    ctx.fillText('掃描 QR Code', tx, qy + qrSize / 2 - 30);
    ctx.font = `500 34px ${FONT}`; ctx.fillStyle = '#7a6470';
    ctx.fillText('來幫我掛一顆祝福 🎁', tx, qy + qrSize / 2 + 26);
    ctx.font = `500 24px ${FONT}`;
    ctx.fillText(CONFIG.SITE_NAME, tx, qy + qrSize / 2 + 76);
  }

  const blob = await new Promise(r => c.toBlob(r, 'image/png'));
  const name = `${o.tree.name}-${isRecap ? '開箱回顧' : '邀請卡'}.png`.replace(/[^\p{L}\p{N}. _-]/gu, '');
  // 手機上優先用系統分享（可以直接存到相簿或分享到 IG）
  const file = new File([blob], name, { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] }) && /Mobi|Android|iPhone/i.test(navigator.userAgent)) {
    try { await navigator.share({ files: [file] }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  toast('圖卡已下載，可以分享到 IG 囉');
}

function drawQr(ctx, text, x, y, size) {
  if (!window.qrcode) { ctx.fillStyle = '#333'; ctx.font = `20px ${FONT}`; ctx.fillText('QR 載入失敗', x + 20, y + size / 2); return; }
  const qr = window.qrcode(0, 'M');
  qr.addData(text); qr.make();
  const n = qr.getModuleCount(), cell = size / n;
  ctx.fillStyle = '#2b2230';
  for (let r = 0; r < n; r++) for (let col = 0; col < n; col++) {
    if (qr.isDark(r, col)) ctx.fillRect(x + col * cell, y + r * cell, Math.ceil(cell), Math.ceil(cell));
  }
}

/** 把 SVG 裡引用的外部 PNG 換成 data URL，否則畫到 canvas 時不會顯示。 */
async function inlineAssets(svg) {
  const hrefs = [...new Set([...svg.matchAll(/<image href="([^"]+)"/g)].map(m => m[1]))].filter(h => !h.startsWith('data:'));
  for (const h of hrefs) {
    try {
      const blob = await (await fetch(h)).blob();
      const data = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(blob); });
      svg = svg.split(`href="${h}"`).join(`href="${data}"`);
    } catch (e) { /* 圖載不到就略過 */ }
  }
  return svg;
}

function loadImage(src) {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

function fitText(ctx, text, max) {
  if (ctx.measureText(text).width <= max) return text;
  const a = Array.from(text);
  while (a.length && ctx.measureText(a.join('') + '…').width > max) a.pop();
  return a.join('') + '…';
}

/** 中文逐字換行。回傳最後一行的 y。 */
function wrapText(ctx, text, x, y, maxW, lh, maxLines) {
  let line = '', lines = 0;
  for (const ch of Array.from(text)) {
    if (ctx.measureText(line + ch).width > maxW) {
      lines++;
      if (lines >= maxLines) { ctx.fillText(line.slice(0, -1) + '…', x, y); return y; }
      ctx.fillText(line, x, y); y += lh; line = ch;
    } else line += ch;
  }
  if (line) ctx.fillText(line, x, y);
  return y;
}
