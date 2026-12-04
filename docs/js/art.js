// 所有圖都用 SVG 畫，主題、樹、吊飾、樹頂、背景都在這裡。
// 正式絨鼠 PNG 到位後，在 config.js 的 ASSET_OVERRIDES 填路徑即可替換。
import { CONFIG } from './config.js';

const INK = '#4a3640';          // 經典主題線條
const CC_INK = '#5b3a4a';       // 絨鼠主題：深紫灰線條（角色設定書）
const CC = { fur: '#c9d4e0', furDark: '#aebccb', belly: '#eef2f6', ear: '#f4b6c2', nose: '#f08da0', blush: '#f7a8b8', eye: '#2b2230' };

// ─────────────────────────────── 主題定義 ───────────────────────────────

export const THEMES = {
  classic: {
    label: '經典聖誕',
    ornaments: ['ball', 'bell', 'star', 'gift', 'candy', 'ginger', 'sock', 'flake', 'cocoa', 'mitten', 'cookie', 'pine'],
    toppers: ['star', 'bow', 'flake', 'bell'],
    trees: ['classic', 'snowy', 'pastel'],
    backgrounds: ['night', 'room', 'aurora']
  },
  chinchilla: {
    label: '絨鼠沙沙',
    ornaments: ['cc_santa', 'cc_scarf', 'cc_antler', 'cc_cocoa', 'cc_gift', 'cc_star', 'cc_snow', 'cc_sleep'],
    toppers: ['cc_head', 'star', 'bow'],
    trees: ['classic', 'snowy', 'pastel'],
    backgrounds: ['night', 'room', 'aurora']
  }
};

export const LABELS = {
  ball: '紅色彩球', bell: '金色鈴鐺', star: '小星星', gift: '禮物盒', candy: '拐杖糖', ginger: '薑餅人',
  sock: '聖誕襪', flake: '雪花', cocoa: '熱可可', mitten: '毛線手套', cookie: '巧克力餅乾', pine: '松果',
  cc_santa: '聖誕帽沙沙', cc_scarf: '圍巾沙沙', cc_antler: '麋鹿沙沙', cc_cocoa: '熱可可沙沙',
  cc_gift: '禮物盒沙沙', cc_star: '抱星星沙沙', cc_snow: '耳罩沙沙', cc_sleep: '睡覺沙沙',
  cc_head: '沙沙', bow: '蝴蝶結',
  classic: '經典綠', snowy: '白雪覆蓋', pastel: '粉嫩薄荷',
  night: '雪夜', room: '暖暖客廳', aurora: '極光'
};

export const BACKGROUNDS = {
  night:  { stops: ['#0e1a3a', '#1f3363', '#34508a'], ground: '#eef3fb', groundShade: '#d3ddef', snow: true },
  room:   { stops: ['#f7e7cf', '#efd2ac', '#e2b98b'], ground: '#c98f62', groundShade: '#b07a50', snow: false },
  aurora: { stops: ['#071a2a', '#0c4450', '#3b2c6e'], ground: '#e8f4f2', groundShade: '#c9e2de', snow: true }
};

const TREE_STYLES = {
  classic: { tiers: ['#2f8a57', '#2a7a4d', '#236a42'], trunk: '#8a5a3b', snow: false },
  snowy:   { tiers: ['#2c7b56', '#286f4d', '#215f42'], trunk: '#7d5236', snow: true },
  pastel:  { tiers: ['#a4dcc8', '#8fd0ba', '#7bc3ab'], trunk: '#e7a6b5', snow: false }
};

// 20 個吊飾位置（viewBox 400×520）
export const SLOTS = (() => {
  const rows = [
    [125, [0]],
    [178, [-34, 34]],
    [250, [-56, 0, 56]],
    [308, [-100, -34, 34, 100]],
    [372, [-98, -49, 0, 49, 98]],
    [428, [-128, -64, 0, 64, 128]]
  ];
  const out = [];
  rows.forEach(([y, xs], r) => xs.forEach((dx, i) => {
    const jx = ((r * 7 + i * 13) % 9) - 4, jy = ((r * 11 + i * 5) % 7) - 3;
    out.push({ x: 200 + dx + jx, y: y + jy });
  }));
  return out;
})();
export const PER_PAGE = SLOTS.length;

// ─────────────────────────────── 場景 ───────────────────────────────

/**
 * 產生整棵樹的 SVG 字串。
 * @param {object} tree  {theme, treeStyle, topper, background}
 * @param {Array}  items [{ornament, nickname, id}]（單頁，最多 20 個）
 * @param {object} opt   {interactive, showNames, forExport}
 */
export function renderScene(tree, items = [], opt = {}) {
  const base = TREE_STYLES[tree.treeStyle] || TREE_STYLES.classic;
  const custom = tree.custom || {};
  const st = custom.treeColor
    ? { ...base, tiers: [shade(custom.treeColor, 0.06), custom.treeColor, shade(custom.treeColor, -0.1)] }
    : base;
  const bg = BACKGROUNDS[tree.background] || BACKGROUNDS.night;
  const cc = tree.theme === 'chinchilla';
  const ink = cc ? CC_INK : 'none';
  const sw = cc ? 4 : 0;

  const tiers = [
    { apex: 230, bottom: 455, hw: 178 },
    { apex: 130, bottom: 335, hw: 138 },
    { apex: 62,  bottom: 212, hw: 92 }
  ];
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 520" class="scene-svg">`;
  // 地面
  svg += `<ellipse cx="200" cy="492" rx="200" ry="40" fill="${bg.groundShade}"/>`;
  svg += `<ellipse cx="200" cy="486" rx="190" ry="33" fill="${bg.ground}"/>`;
  // 樹幹
  svg += `<rect x="178" y="440" width="44" height="50" rx="8" fill="${st.trunk}" stroke="${ink}" stroke-width="${sw}"/>`;
  // 樹（由下往上畫）
  tiers.forEach((t, i) => {
    const color = st.tiers[2 - i];
    svg += `<path d="${tierPath(200, t.apex, t.bottom, t.hw)}" fill="${color}" stroke="${ink}" stroke-width="${sw}" stroke-linejoin="round"/>`;
    // 亮面
    svg += `<path d="${tierPath(200 - t.hw * 0.18, t.apex + 18, t.bottom - 16, t.hw * 0.42)}" fill="#ffffff" opacity="0.07"/>`;
    if (st.snow) {
      svg += `<path d="${snowEdge(200, t.bottom, t.hw)}" fill="#f7fbff" opacity="0.95"/>`;
      if (i === 2) {
        const h = (t.bottom - t.apex) * 0.3;
        svg += `<path d="${tierPath(200, t.apex - 2, t.apex + h, t.hw * h / (t.bottom - t.apex), 4, 7)}" fill="#f7fbff" opacity="0.95"/>`;
      }
    }
  });
  // 燈串
  svg += garland(tiers, opt.forExport, custom.lightColors);
  // 吊飾
  items.slice(0, PER_PAGE).forEach((it, i) => {
    const s = SLOTS[i];
    const size = 46;
    svg += `<g class="orn${opt.interactive ? ' clickable' : ''}" data-idx="${i}" data-id="${esc(it.id || '')}" style="--d:${(i % 5) * 0.4}s">`;
    svg += `<line x1="${s.x}" y1="${s.y - size / 2 - 6}" x2="${s.x}" y2="${s.y - size / 2 + 4}" stroke="#f3e3b5" stroke-width="1.5"/>`;
    svg += `<g class="orn-body" style="transform-origin:${s.x}px ${s.y - size / 2}px">`;
    svg += placeOrnament(it.ornament, s.x - size / 2, s.y - size / 2, size, opt);
    svg += `</g>`;
    if (opt.showNames && it.nickname) {
      svg += `<text x="${s.x}" y="${s.y + size / 2 + 11}" text-anchor="middle" font-size="11" font-weight="700" fill="#fff" stroke="rgba(0,0,0,.45)" stroke-width="3" paint-order="stroke" font-family="'Noto Sans TC',sans-serif">${esc(truncate(it.nickname, 6))}</text>`;
    }
    svg += `</g>`;
  });
  // 樹頂
  svg += `<g class="topper">${placeOrnament(tree.topper, 200 - 38, 6, 76, opt, true)}</g>`;
  svg += `</svg>`;
  return svg;
}

function tierPath(cx, top, bottom, hw, n = 6, dip = 12) {
  let d = `M ${cx} ${top} L ${cx + hw} ${bottom}`;
  const step = (hw * 2) / n;
  for (let i = 0; i < n; i++) {
    const x1 = cx + hw - step * i, x2 = x1 - step;
    d += ` Q ${(x1 + x2) / 2} ${bottom + dip} ${x2} ${bottom}`;
  }
  return d + ' Z';
}

/** 每層樹底部的積雪：下緣跟著樹的波浪，上緣是小小的雪堆。 */
function snowEdge(cx, bottom, hw, n = 6, dip = 12) {
  const step = (hw * 2) / n;
  let d = `M ${cx - hw} ${bottom}`;
  for (let i = 0; i < n; i++) {
    const x1 = cx - hw + step * i, x2 = x1 + step;
    d += ` Q ${(x1 + x2) / 2} ${bottom + dip} ${x2} ${bottom}`;
  }
  const inset = hw * 0.06;
  d += ` L ${cx + hw - inset} ${bottom - 9}`;
  for (let i = 0; i < n; i++) {
    const x1 = cx + hw - inset - (step - inset * 2 / n) * i, x2 = x1 - (step - inset * 2 / n);
    d += ` Q ${(x1 + x2) / 2} ${bottom - 3} ${x2} ${bottom - 9}`;
  }
  return d + ' Z';
}

function garland(tiers, still, custom) {
  const colors = custom && custom.length ? custom : ['#ffd45e', '#ff7a7a', '#8fd3ff', '#ffb3e0', '#b7f07a'];
  let out = '';
  tiers.forEach((t, k) => {
    const y0 = t.apex + (t.bottom - t.apex) * 0.55, y1 = t.bottom - 18;
    const w0 = t.hw * 0.55, w1 = t.hw * 0.88;
    out += `<path d="M ${200 - w0} ${y0} Q 200 ${y1 + 22} ${200 + w1} ${y1}" fill="none" stroke="#f3e3b5" stroke-width="1.4" opacity=".7"/>`;
    for (let i = 0; i <= 7; i++) {
      const p = i / 7;
      const x = (1 - p) * (1 - p) * (200 - w0) + 2 * (1 - p) * p * 200 + p * p * (200 + w1);
      const y = (1 - p) * (1 - p) * y0 + 2 * (1 - p) * p * (y1 + 22) + p * p * y1;
      out += `<circle class="${still ? '' : 'light'}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4" fill="${colors[(i + k) % colors.length]}" style="animation-delay:${((i * 0.37 + k * 0.5) % 2).toFixed(2)}s"/>`;
    }
  });
  return out;
}

/** 放一顆吊飾到 (x,y,size)。有 PNG 覆蓋就用 <image>。 */
function placeOrnament(key, x, y, size, opt = {}, isTopper = false) {
  const override = CONFIG.ASSET_OVERRIDES && CONFIG.ASSET_OVERRIDES[key];
  if (override) {
    const href = (opt.inlined && opt.inlined[override]) || override;
    return `<image href="${href}" x="${x}" y="${y}" width="${size}" height="${size}" preserveAspectRatio="xMidYMid meet"/>`;
  }
  return `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 100 100" overflow="visible">${ornamentInner(key, isTopper)}</svg>`;
}

/** 單獨一顆吊飾的 SVG（選吊飾、開箱畫面用）。 */
export function ornamentSvg(key, size = 64) {
  const override = CONFIG.ASSET_OVERRIDES && CONFIG.ASSET_OVERRIDES[key];
  if (override) return `<img src="${override}" width="${size}" height="${size}" alt="${LABELS[key] || ''}" style="object-fit:contain">`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100" overflow="visible" role="img" aria-label="${LABELS[key] || key}">${ornamentInner(key)}</svg>`;
}

// ─────────────────────────────── 經典吊飾 ───────────────────────────────

function ornamentInner(key, isTopper) {
  const s = `stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"`;
  switch (key) {
    case 'ball': return `
      <rect x="42" y="14" width="16" height="12" rx="2" fill="#e9c46a" ${s}/>
      <circle cx="50" cy="58" r="34" fill="#e04e5a" ${s}/>
      <path d="M18 56 Q50 70 82 56" fill="none" stroke="#ffd166" stroke-width="5"/>
      <ellipse cx="38" cy="44" rx="8" ry="11" fill="#fff" opacity=".45" transform="rotate(30 38 44)"/>`;
    case 'bell': return `
      <circle cx="50" cy="14" r="6" fill="none" ${s}/>
      <path d="M50 20 C30 20 26 40 26 56 C26 66 18 70 16 78 L84 78 C82 70 74 66 74 56 C74 40 70 20 50 20 Z" fill="#f2c14e" ${s}/>
      <circle cx="50" cy="84" r="8" fill="#e0a526" ${s}/>
      <path d="M36 34 Q34 48 34 60" fill="none" stroke="#fff" stroke-width="5" opacity=".5"/>
      <path d="M40 70 Q50 66 60 70" fill="none" stroke="#c0392b" stroke-width="4"/>`;
    case 'star': {
      return `<path d="${starPath(50, 52, 44, 19)}" fill="#ffd45e" ${s}/>
        <path d="${starPath(50, 52, 24, 10)}" fill="#fff3b0" opacity=".7"/>
`;
    }
    case 'gift': return `
      <rect x="18" y="40" width="64" height="48" rx="4" fill="#4fb3a9" ${s}/>
      <rect x="14" y="30" width="72" height="16" rx="3" fill="#67c7bc" ${s}/>
      <rect x="45" y="30" width="10" height="58" fill="#f25f7a"/>
      <path d="M50 30 C36 12 22 22 34 30 Z M50 30 C64 12 78 22 66 30 Z" fill="#f25f7a" ${s}/>`;
    case 'candy': return `
      <path d="M38 88 L38 36 A16 16 0 0 1 70 36 L70 42" fill="none" stroke="${INK}" stroke-width="17" stroke-linecap="round"/>
      <path d="M38 88 L38 36 A16 16 0 0 1 70 36 L70 42" fill="none" stroke="#fff" stroke-width="11" stroke-linecap="round"/>
      <path d="M38 88 L38 36 A16 16 0 0 1 70 36 L70 42" fill="none" stroke="#e04e5a" stroke-width="11" stroke-dasharray="7 7" stroke-linecap="butt"/>`;
    case 'ginger': return `
      <path d="M50 10 a14 14 0 1 1 -0.1 0 Z M36 34 L16 40 a6 6 0 0 0 4 12 L34 48 L28 84 a7 7 0 0 0 13 3 L50 66 L59 87 a7 7 0 0 0 13 -3 L66 48 L80 52 a6 6 0 0 0 4 -12 L64 34 Z" fill="#c98a52" ${s}/>
      <circle cx="45" cy="22" r="2.5" fill="${INK}"/><circle cx="55" cy="22" r="2.5" fill="${INK}"/>
      <path d="M44 29 Q50 34 56 29" fill="none" stroke="${INK}" stroke-width="2.5"/>
      <circle cx="50" cy="46" r="3.5" fill="#e04e5a"/><circle cx="50" cy="58" r="3.5" fill="#4fb3a9"/>
      <path d="M20 44 l6 2 M78 44 l-6 2" stroke="#fff" stroke-width="3"/>`;
    case 'sock': return `
      <path d="M34 14 L68 14 L68 56 C68 66 74 72 80 76 C90 84 82 96 70 92 L40 82 C30 78 30 70 34 60 Z" fill="#e04e5a" ${s}/>
      <rect x="30" y="8" width="42" height="18" rx="6" fill="#fff" ${s}/>
      <path d="M38 40 l6 6 l6 -6 l6 6 l6 -6" fill="none" stroke="#fff" stroke-width="3.5"/>`;
    case 'flake': return `
      <g stroke="#e8f6ff" stroke-width="7" stroke-linecap="round">${[0, 60, 120].map(a => `<line x1="50" y1="12" x2="50" y2="88" transform="rotate(${a} 50 50)"/>`).join('')}</g>
      <g stroke="#9fd3f5" stroke-width="3.5" stroke-linecap="round">${[0, 60, 120].map(a => `<line x1="50" y1="12" x2="50" y2="88" transform="rotate(${a} 50 50)"/>`).join('')}
      ${[0, 60, 120, 180, 240, 300].map(a => `<path d="M42 24 L50 32 L58 24" fill="none" transform="rotate(${a} 50 50)"/>`).join('')}</g>
      <circle cx="50" cy="50" r="7" fill="#fff" stroke="#9fd3f5" stroke-width="3"/>`;
    case 'cocoa': return `
      <path d="M40 22 q-6 -8 0 -14 M52 22 q-6 -8 0 -14 M64 22 q-6 -8 0 -14" fill="none" stroke="#fff" stroke-width="3" opacity=".8"/>
      <path d="M22 30 L74 30 L70 82 C69 88 64 90 58 90 L38 90 C32 90 27 88 26 82 Z" fill="#e8574f" ${s}/>
      <path d="M74 42 C92 42 92 68 72 68" fill="none" ${s} stroke-width="5"/>
      <ellipse cx="48" cy="31" rx="25" ry="5" fill="#7a4a2e" ${s}/>
      <circle cx="40" cy="29" r="5" fill="#fff"/><circle cx="52" cy="28" r="5" fill="#fff"/>
      <path d="M32 56 h30" stroke="#fff" stroke-width="4" opacity=".6"/>`;
    case 'mitten': return `
      <path d="M30 82 L28 40 C26 20 46 12 56 20 C62 24 62 32 62 38 L64 46 C70 38 82 40 80 52 L70 70 L70 82 Z" fill="#5b8def" ${s}/>
      <rect x="24" y="78" width="50" height="14" rx="5" fill="#fff" ${s}/>
      <path d="M36 50 l6 -6 l6 6 l6 -6" fill="none" stroke="#fff" stroke-width="3.5"/>`;
    case 'cookie': return `
      <circle cx="50" cy="52" r="36" fill="#d9a066" ${s}/>
      ${[[38, 40], [60, 36], [50, 58], [34, 62], [66, 60], [54, 76]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5" fill="#5a3825"/>`).join('')}
      <path d="M26 40 Q34 26 48 22" fill="none" stroke="#fff" stroke-width="3" opacity=".4"/>`;
    case 'pine': return `
      <path d="M50 12 C76 24 80 60 50 92 C20 60 24 24 50 12 Z" fill="#9b6a43" ${s}/>
      ${[30, 44, 58, 72].map((y, i) => `<path d="M${30 + i * 2} ${y} Q50 ${y + 10} ${70 - i * 2} ${y}" fill="none" stroke="#6e4528" stroke-width="3"/>`).join('')}
      <path d="M44 14 Q50 4 58 10" fill="none" stroke="#3f8f5a" stroke-width="5" stroke-linecap="round"/>`;
    case 'bow': return `
      <path d="M50 46 C30 20 8 30 14 50 C18 64 40 56 50 46 Z" fill="#e04e5a" ${s}/>
      <path d="M50 46 C70 20 92 30 86 50 C82 64 60 56 50 46 Z" fill="#e04e5a" ${s}/>
      <path d="M46 50 L34 90 L44 84 L50 92 L52 54 Z M54 50 L66 90 L56 84 L50 92 Z" fill="#c63d4a" ${s}/>
      <circle cx="50" cy="47" r="9" fill="#f06a76" ${s}/>`;
    default:
      if (key && key.indexOf('cc_') === 0) return chinchilla(key.slice(3), isTopper);
      return `<circle cx="50" cy="50" r="30" fill="#ccc"/>`;
  }
}

function starPath(cx, cy, R, r) {
  let d = '';
  for (let i = 0; i < 10; i++) {
    const rad = (i % 2 ? r : R), a = Math.PI / 5 * i - Math.PI / 2;
    d += (i ? 'L' : 'M') + (cx + rad * Math.cos(a)).toFixed(1) + ' ' + (cy + rad * Math.sin(a)).toFixed(1) + ' ';
  }
  return d + 'Z';
}

// ─────────────────────────────── 絨鼠沙沙 ───────────────────────────────
// 依角色設定書：淺灰藍、粉紅耳內與鼻子、深紫灰線條、平塗、大黑眼、腮紅、條紋蓬鬆尾巴。

function chinchilla(variant, isTopper) {
  const s = `stroke="${CC_INK}" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round"`;
  const sleepy = variant === 'sleep';
  const head = variant === 'head';
  let g = '';

  // 尾巴（條紋蓬鬆）
  if (!head) {
    g += `<path d="M66 78 C88 80 96 58 88 44 C84 36 76 38 78 46 C82 58 76 68 64 70 Z" fill="${CC.fur}" ${s}/>
          <path d="M84 48 Q80 52 82 58 M86 58 Q80 62 78 68" fill="none" stroke="${CC.belly}" stroke-width="3"/>`;
  }
  // 身體
  if (!head) {
    g += `<ellipse cx="50" cy="74" rx="27" ry="21" fill="${CC.fur}" ${s}/>
          <ellipse cx="50" cy="78" rx="15" ry="13" fill="${CC.belly}"/>`;
  }
  // 耳朵
  g += `<circle cx="29" cy="22" r="13.5" fill="${CC.fur}" ${s}/><circle cx="71" cy="22" r="13.5" fill="${CC.fur}" ${s}/>
        <circle cx="29" cy="23" r="8" fill="${CC.ear}"/><circle cx="71" cy="23" r="8" fill="${CC.ear}"/>`;
  // 頭
  g += `<ellipse cx="50" cy="46" rx="29" ry="26" fill="${CC.fur}" ${s}/>`;
  // 臉
  if (sleepy) {
    g += `<path d="M36 47 Q41 51 46 47 M54 47 Q59 51 64 47" fill="none" stroke="${CC.eye}" stroke-width="3" stroke-linecap="round"/>`;
  } else {
    g += `<circle cx="40" cy="46" r="6" fill="${CC.eye}"/><circle cx="60" cy="46" r="6" fill="${CC.eye}"/>
          <circle cx="42.2" cy="43.6" r="2.2" fill="#fff"/><circle cx="62.2" cy="43.6" r="2.2" fill="#fff"/>`;
  }
  g += `<ellipse cx="32" cy="56" rx="5.5" ry="3.2" fill="${CC.blush}" opacity=".85"/><ellipse cx="68" cy="56" rx="5.5" ry="3.2" fill="${CC.blush}" opacity=".85"/>`;
  const noseColor = variant === 'antler' ? '#e0444f' : CC.nose;
  const noseR = variant === 'antler' ? 4.2 : 2.8;
  g += `<ellipse cx="50" cy="54" rx="${noseR}" ry="${noseR * 0.8}" fill="${noseColor}"/>
        <path d="M46 58 Q48 61 50 58 Q52 61 54 58" fill="none" stroke="${CC_INK}" stroke-width="2" stroke-linecap="round"/>
        <path d="M26 52 L14 50 M26 56 L14 58 M74 52 L86 50 M74 56 L86 58" stroke="${CC.furDark}" stroke-width="1.6" stroke-linecap="round"/>`;
  // 腳
  if (!head && variant !== 'gift') {
    g += `<ellipse cx="38" cy="93" rx="8" ry="4.5" fill="${CC.fur}" ${s}/><ellipse cx="62" cy="93" rx="8" ry="4.5" fill="${CC.fur}" ${s}/>`;
  }

  // 配件
  switch (variant) {
    case 'santa':
    case 'head':
      g += `<path d="M24 30 C30 8 60 0 80 14 C86 18 90 24 90 30 Z" fill="#e04e5a" ${s}/>
            <circle cx="90" cy="30" r="7" fill="#fff" ${s}/>
            <path d="M20 30 Q50 22 82 30 Q84 37 80 38 Q50 30 22 38 Q18 36 20 30 Z" fill="#fff" ${s}/>`;
      break;
    case 'scarf':
      g += `<path d="M28 64 Q50 74 72 64 L72 72 Q50 82 28 72 Z" fill="#e04e5a" ${s}/>
            <path d="M60 70 L66 92 L56 92 L54 72 Z" fill="#e04e5a" ${s}/>
            <path d="M36 67 v6 M46 70 v6 M56 70 v6 M66 67 v6" stroke="#fff" stroke-width="3"/>`;
      break;
    case 'antler':
      g += `<path d="M30 14 C26 4 18 4 14 0 M30 14 C34 4 30 -2 32 -6 M24 8 C18 8 14 12 10 10" fill="none" stroke="#8a5a3b" stroke-width="5" stroke-linecap="round"/>
            <path d="M70 14 C74 4 82 4 86 0 M70 14 C66 4 70 -2 68 -6 M76 8 C82 8 86 12 90 10" fill="none" stroke="#8a5a3b" stroke-width="5" stroke-linecap="round"/>`;
      break;
    case 'cocoa':
      g += `<path d="M38 70 L62 70 L60 92 L40 92 Z" fill="#f2f2f2" ${s}/>
            <path d="M62 74 C70 74 70 86 61 86" fill="none" ${s}/>
            <ellipse cx="50" cy="70" rx="12" ry="3" fill="#7a4a2e" ${s}/>
            <path d="M44 66 q-4 -6 0 -10 M54 66 q-4 -6 0 -10" fill="none" stroke="#fff" stroke-width="2.5" opacity=".8"/>
            <path d="M44 80 l3 3 l6 -6" fill="none" stroke="#e04e5a" stroke-width="2.5"/>`;
      break;
    case 'gift':
      g += `<rect x="18" y="66" width="64" height="30" rx="3" fill="#4fb3a9" ${s}/>
            <rect x="45" y="66" width="10" height="30" fill="#f25f7a"/>
            <rect x="14" y="62" width="72" height="10" rx="3" fill="#67c7bc" ${s}/>
            <ellipse cx="34" cy="62" rx="6" ry="5" fill="${CC.fur}" ${s}/><ellipse cx="66" cy="62" rx="6" ry="5" fill="${CC.fur}" ${s}/>`;
      break;
    case 'star':
      g += `<path d="${starPath(50, 78, 18, 8)}" fill="#ffd45e" ${s}/>
            <ellipse cx="36" cy="76" rx="6" ry="5" fill="${CC.fur}" ${s}/><ellipse cx="64" cy="76" rx="6" ry="5" fill="${CC.fur}" ${s}/>`;
      break;
    case 'snow':
      g += `<path d="M22 32 C24 6 76 6 78 32" fill="none" stroke="#c9a7e8" stroke-width="5"/>
            <circle cx="22" cy="34" r="10" fill="#f7b6d2" ${s}/><circle cx="78" cy="34" r="10" fill="#f7b6d2" ${s}/>
            <g stroke="#fff" stroke-width="2.4" stroke-linecap="round"><path d="M88 66 l8 8 M96 66 l-8 8 M92 64 v12"/><path d="M8 76 l6 6 M14 76 l-6 6 M11 74 v10"/></g>`;
      break;
    case 'sleep':
      g += `<path d="M22 30 C28 10 62 2 80 18 C84 22 86 28 84 32 Z" fill="#7c8fd6" ${s}/>
            <circle cx="88" cy="36" r="6" fill="#ffd45e" ${s}/>
            <path d="M20 30 Q50 22 84 32 Q84 38 80 38 Q50 30 22 38 Z" fill="#fff" ${s}/>
            <text x="78" y="6" font-size="16" font-weight="900" fill="#fff" font-family="sans-serif">z</text>
            <text x="88" y="-6" font-size="12" font-weight="900" fill="#fff" font-family="sans-serif">z</text>`;
      break;
  }
  return g;
}

// ─────────────────────────────── 工具 ───────────────────────────────

export function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function truncate(s, n) {
  const a = Array.from(String(s));
  return a.length > n ? a.slice(0, n).join('') + '…' : a.join('');
}

/** 調亮(+)或調暗(-)一個 #RRGGBB。 */
export function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const f = c => Math.max(0, Math.min(255, Math.round(amt >= 0 ? c + (255 - c) * amt : c * (1 + amt))));
  const r = f(n >> 16), g = f((n >> 8) & 255), b = f(n & 255);
  return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
}

/** 背景的 CSS 漸層。 */
export function bgCss(key) {
  const b = BACKGROUNDS[key] || BACKGROUNDS.night;
  return `linear-gradient(180deg, ${b.stops[0]} 0%, ${b.stops[1]} 55%, ${b.stops[2]} 100%)`;
}
