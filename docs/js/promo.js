// 宣傳區塊：「你也可以種一棵」入口、IG 追蹤 QR code。建樹頁和樹頁共用。
import { CONFIG } from './config.js';

const IG_HANDLE = CONFIG.IG_HANDLE || 'sasa.and.friends';
export const IG_URL = `https://www.instagram.com/${IG_HANDLE}/`;

/** 產生 QR code 的 SVG（用 vendor/qrcode.js，沒載入時回傳空字串）。 */
export function qrSvg(text, size = 120) {
  if (!window.qrcode) return '';
  const qr = window.qrcode(0, 'M');
  qr.addData(text); qr.make();
  const n = qr.getModuleCount(), q = 2, total = n + q * 2;
  let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + q} ${r + q}h1v1h-1z`;
  return `<svg class="qr" width="${size}" height="${size}" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges" role="img" aria-label="IG QR Code">
    <rect width="${total}" height="${total}" fill="#fff"/><path d="${d}" fill="#3a2734"/></svg>`;
}

/** IG 追蹤卡：手機上點連結、電腦上掃 QR。 */
export function igCardHtml({ title = '追蹤沙沙跟朋友', text = '每天的療癒小日常、新的節日小遊戲都會先在 IG 公布' } = {}) {
  return `<a class="ig-card" href="${IG_URL}" target="_blank" rel="noopener">
    <img class="ig-face" src="assets/chars/sasa_hi.webp" alt="" width="64" height="64">
    <span class="ig-txt"><b>${title}</b><small>${text}</small><span class="ig-handle">@${IG_HANDLE} ↗</span></span>
    <span class="ig-qr">${qrSvg(IG_URL, 92)}</span>
  </a>`;
}

/** vendor/qrcode.js 是 defer 載入，等它好了再畫。 */
export function whenQrReady(fn) {
  if (window.qrcode) return fn();
  window.addEventListener('load', fn, { once: true });
}
