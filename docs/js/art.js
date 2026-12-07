// 所有 2D 圖都在這裡：背景場景、樹、吊飾、絨鼠。
// 正式絨鼠 PNG 到位後，在 config.js 的 ASSET_OVERRIDES 填路徑即可替換。
import { CONFIG } from './config.js';

const INK = '#4a3640';
const CC_INK = '#5b3a4a';

// ─────────────────────────────── 選項 ───────────────────────────────

const TREE_KEYS = ['classic', 'snowy', 'pine', 'gold', 'frost', 'sakura', 'pastel', 'round', 'spiral'];
const BG_KEYS = ['night', 'village', 'castle', 'forest', 'mountain', 'aurora', 'city', 'room', 'sunset', 'blizzard', 'candy'];

// 聖誕版角色貼紙（Gemini 依角色總表產生）
export const XMAS_CHARS = ['xmas_sasa_ball', 'xmas_sasa_gift', 'xmas_sasa_star', 'xmas_mimi', 'xmas_guadi', 'xmas_hulu', 'xmas_hulu_elf', 'xmas_shaishai', 'xmas_gaga', 'xmas_gaga_gift', 'xmas_shishi'];

// 小配件：兩個主題都能用
export const ACCESSORIES = ['gift', 'letter', 'sock', 'candy', 'ball', 'bell', 'star', 'heart', 'wreath', 'snowman',
  'ginger', 'cocoa', 'mitten', 'cookie', 'flake', 'pine'];

// 角色貼圖（平常版）
export const CHAR_STICKERS = ['sasa_hi', 'sasa_love', 'sasa_great', 'sasa_congrats', 'sasa_ok', 'sasa_tea', 'sasa_think', 'sasa_wow',
  'sasa_huh', 'sasa_hungry', 'sasa_sleep', 'sasa_work', 'sasa_game', 'sasa_cry', 'sasa_angry', 'sasa_bye',
  'mimi', 'guadi', 'shaishai', 'hulu', 'gaga', 'shishi'];

// 兩個主題都能用全部的吊飾，主題只決定預設外觀與排序
export const THEMES = {
  classic: {
    label: '經典聖誕',
    ornaments: [...ACCESSORIES, ...XMAS_CHARS, ...CHAR_STICKERS],
    toppers: ['star', 'bow', 'flake', 'bell', 'xmas_sasa_star', 'xmas_hulu', 'sasa_hero'],
    trees: TREE_KEYS,
    backgrounds: BG_KEYS
  },
  chinchilla: {
    label: '沙沙與朋友們',
    ornaments: [...XMAS_CHARS, ...ACCESSORIES, ...CHAR_STICKERS],
    toppers: ['xmas_sasa_star', 'sasa_hero', 'xmas_hulu', 'mimi', 'guadi', 'shaishai', 'hulu', 'gaga', 'shishi', 'star', 'bow'],
    trees: TREE_KEYS,
    backgrounds: BG_KEYS
  }
};

// 自家角色（沙沙與朋友們）的圖檔，來自 LINE 貼圖與角色總表
export const CHAR_ASSETS = {};
['hi', 'great', 'wow', 'love', 'cry', 'angry', 'think', 'ok', 'sleep', 'hungry', 'huh', 'congrats', 'work', 'game', 'tea', 'bye', 'hero']
  .forEach(p => { CHAR_ASSETS['sasa_' + p] = 'assets/chars/sasa_' + p + '.webp'; });
['mimi', 'guadi', 'shaishai', 'hulu', 'gaga', 'shishi'].concat(XMAS_CHARS).forEach(k => { CHAR_ASSETS[k] = 'assets/chars/' + k + '.webp'; });

/** 吊飾的圖檔網址（config 覆蓋 > 自家角色），沒有就回傳 null（用 SVG 畫）。 */
export function assetUrl(key) {
  return (CONFIG.ASSET_OVERRIDES && CONFIG.ASSET_OVERRIDES[key]) || CHAR_ASSETS[key] || null;
}

export const SNOW_LEVELS = ['off', 'light', 'normal', 'heavy', 'blizzard'];
export const SONGS = ['none', 'jingle', 'wish', 'silent', 'deck', 'joy'];

/** 吊飾與樹頂的名稱（跟選項名稱分開，避免 candy、pine 這類同名的 key 互相覆蓋）。 */
export const ORN_LABELS = {
  ball: '紅色彩球', bell: '金色鈴鐺', star: '小星星', gift: '禮物盒', candy: '拐杖糖', ginger: '薑餅人',
  sock: '聖誕襪', flake: '雪花', letter: '小信封', wreath: '花圈', snowman: '雪人', heart: '愛心球', cocoa: '熱可可', mitten: '毛線手套', cookie: '巧克力餅乾', pine: '松果',
  sasa_hi: '哈囉沙沙', sasa_great: '太棒了沙沙', sasa_wow: '天啊沙沙', sasa_love: '喜歡沙沙', sasa_cry: '嗚嗚沙沙',
  sasa_angry: '生氣沙沙', sasa_think: '想想沙沙', sasa_ok: '好的沙沙', sasa_sleep: '想睡沙沙', sasa_hungry: '餓了沙沙',
  sasa_huh: '蛤？沙沙', sasa_congrats: '恭喜沙沙', sasa_work: '工作沙沙', sasa_game: '打電動沙沙', sasa_tea: '喝茶沙沙',
  sasa_bye: '掰掰沙沙', sasa_hero: '沙沙',
  xmas_sasa_ball: '聖誕帽沙沙', xmas_sasa_gift: '禮物盒沙沙', xmas_sasa_star: '摘星星沙沙', xmas_mimi: '圍巾米米', xmas_guadi: '麋鹿呱滴', xmas_hulu: '聖誕老公公呼嚕', xmas_hulu_elf: '小精靈呼嚕', xmas_shaishai: '鈴鐺曬曬', xmas_gaga: '聖誕帽嘎嘎', xmas_gaga_gift: '送禮嘎嘎', xmas_shishi: '熱可可石石',
  mimi: '米米', guadi: '呱滴', shaishai: '曬曬', hulu: '呼嚕', gaga: '嘎嘎', shishi: '石石',
  bow: '蝴蝶結', drawing: '自己畫的吊飾',
};
export const ornLabel = k => ORN_LABELS[k] || (String(k).startsWith('d_') ? '自己畫的吊飾' : k);

/** 手繪吊飾：把後端給的圖登記成一個專屬 key（d_吊飾id），2D、3D、圖卡就都能照一般貼圖畫。 */
export function registerDrawing(id, dataUrl) {
  const key = 'd_' + id;
  CHAR_ASSETS[key] = dataUrl;
  return key;
}

/** 把清單裡有圖的手繪吊飾換成專屬 key；圖被隱藏的保留 'drawing'（畫成空白畫框）。 */
export function withDrawings(list) {
  return (list || []).map(o => (o.ornament === 'drawing' && o.drawing ? { ...o, ornament: registerDrawing(o.id, o.drawing) } : o));
}

export const LABELS = {
  classic: '經典綠', snowy: '白雪覆蓋', pine: '森林松針', gold: '香檳金', frost: '冰晶藍', sakura: '櫻花粉',
  pastel: '薄荷糖', round: '棉花糖', spiral: '螺旋燈',
  night: '星空雪夜', forest: '雪松林', mountain: '雪山日出', aurora: '極光', city: '城市夜景',
  room: '木屋壁爐', sunset: '黃昏雪原', blizzard: '風雪小屋', candy: '糖果雪國', castle: '雪夜城堡', village: '聖誕市集',
  off: '不下雪', light: '小雪', normal: '下雪', heavy: '大雪',
  none: '不放音樂', jingle: 'Jingle Bells', wish: 'We Wish You a Merry Christmas', silent: 'Silent Night',
  deck: 'Deck the Halls', joy: 'Joy to the World'
};

/** 背景：插畫（Gemini 繪製）、載入前的底色、地面、預設雪量、是不是深色。
 *  floor：地面不是雪（木地板、石板）時，樹下就不堆雪，只留影子。 */
export const BACKGROUNDS = {
  night:    { sky: ['#0b1a3a', '#1c3164', '#36508a'], ground: '#eef3fb', shade: '#cdd8ec', snow: 'normal', dark: true },
  village:  { sky: ['#0e1630', '#1b2645', '#5a4636'], ground: '#e9e4dc', shade: '#8f7a68', snow: 'light', dark: true, floor: true },
  castle:   { sky: ['#0c1a38', '#22406e', '#8fa6c8'], ground: '#eaf1fb', shade: '#b9c9e0', snow: 'normal', dark: true },
  forest:   { sky: ['#5a5560', '#8c8a93', '#d9dde4'], ground: '#f1f4f8', shade: '#cfd8e2', snow: 'normal', dark: true },
  mountain: { sky: ['#b8c6d6', '#e8dccd', '#f3ece6'], ground: '#f6f2ef', shade: '#ddd4d3', snow: 'light', dark: false },
  aurora:   { sky: ['#061428', '#0b3444', '#28305e'], ground: '#e6f3f1', shade: '#a9c2cc', snow: 'light', dark: true },
  city:     { sky: ['#160f36', '#2e2462', '#5a4690'], ground: '#efe9f4', shade: '#c6bcd8', snow: 'normal', dark: true },
  room:     { sky: ['#3e2518', '#6b4128', '#8a5a36'], ground: '#b97f55', shade: '#6b4128', snow: 'off', dark: true, floor: true },
  sunset:   { sky: ['#8a6fb0', '#e48f8a', '#f6c89a'], ground: '#f7e3e2', shade: '#c9a5bf', snow: 'light', dark: true },
  blizzard: { sky: ['#8ea2b2', '#b8c6d0', '#e9eef2'], ground: '#f4f7fa', shade: '#d3dce4', snow: 'blizzard', dark: false },
  candy:    { sky: ['#a48eaa', '#e9c9d9', '#f6e9f1'], ground: '#fbf2f7', shade: '#e6cfe0', snow: 'light', dark: false }
};
/** 背景插畫的網址（thumb = 選單用的小圖）。 */
export function bgImage(key, thumb) {
  const k = BACKGROUNDS[key] ? key : 'night';
  return `assets/bg/${k}${thumb ? '_s' : ''}.webp`;
}

const TREE_STYLES = {
  classic: { shape: 'tiered', tiers: ['#2f8a57', '#2a7a4d', '#236a42'], trunk: '#8a5a3b' },
  snowy:   { shape: 'tiered', tiers: ['#2c7b56', '#286f4d', '#215f42'], trunk: '#7d5236', snow: true },
  pine:    { shape: 'jagged', tiers: ['#2e6b4a', '#275e41', '#1f5036', '#1a4430'], trunk: '#6e4529' },
  gold:    { shape: 'tiered', tiers: ['#e9cf8e', '#dcbb6e', '#c9a452'], trunk: '#8a6a3b', sparkle: '#fff6d6' },
  frost:   { shape: 'tiered', tiers: ['#cfe7f5', '#b5d8ee', '#99c6e4'], trunk: '#7f95ab', snow: true, sparkle: '#ffffff' },
  sakura:  { shape: 'tiered', tiers: ['#f7c1d2', '#f2a9c0', '#ea93ae'], trunk: '#8a5a5f', petals: true },
  pastel:  { shape: 'tiered', tiers: ['#a4dcc8', '#8fd0ba', '#7bc3ab'], trunk: '#e7a6b5' },
  round:   { shape: 'round',  tiers: ['#6cc59c', '#58b68a', '#46a378'], trunk: '#a8724c' },
  spiral:  { shape: 'spiral', tiers: ['#2b5a4c'], trunk: '#6e4529' }
};

// 20 個吊飾位置（viewBox 400×520）
export const SLOTS = (() => {
  const rows = [
    [128, [0]],
    [182, [-34, 34]],
    [252, [-56, 0, 56]],
    [310, [-100, -34, 34, 100]],
    [372, [-98, -49, 0, 49, 98]],
    [428, [-128, -64, 0, 64, 128]]
  ];
  const out = [];
  rows.forEach(([y, xs], r) => xs.forEach((dx, i) => {
    const jx = ((r * 7 + i * 13) % 5) - 2, jy = ((r * 11 + i * 5) % 5) - 2;
    out.push({ x: 200 + dx + jx, y: y + jy });
  }));
  // 掛的順序：從樹的中段往外擴散，前幾顆就會平均分佈在樹身上，不會全擠在樹頂
  const d = p => Math.hypot((p.x - 200) * 1.1, (p.y - 318) * .9);
  return out.sort((a, b) => d(a) - d(b));
})();
export const PER_PAGE = SLOTS.length;

export function treeStyle(tree) {
  const base = TREE_STYLES[tree.treeStyle] || TREE_STYLES.classic;
  const c = tree.custom || {};
  if (c.treeColor && base.shape !== 'spiral') {
    return { ...base, tiers: [shade(c.treeColor, 0.08), c.treeColor, shade(c.treeColor, -0.1), shade(c.treeColor, -0.18)] };
  }
  return base;
}

export function lightColors(tree) {
  const c = tree.custom || {};
  if (c.lightColors && c.lightColors.length) return c.lightColors;
  if (tree.treeStyle === 'gold') return ['#fff3c4', '#ffe08a'];
  if (tree.treeStyle === 'frost') return ['#ffffff', '#bfe6ff', '#d9ccff'];
  if (tree.treeStyle === 'sakura') return ['#fff0f5', '#ffd1e0', '#ffe9a8'];
  return ['#ffd45e', '#ff7a7a', '#8fd3ff', '#ffb3e0', '#b7f07a'];
}

export function snowLevel(tree) {
  const c = tree.custom || {};
  if (SNOW_LEVELS.includes(c.snow)) return c.snow;
  return (BACKGROUNDS[tree.background] || BACKGROUNDS.night).snow;
}

// ─────────────────────────────── 背景場景 ───────────────────────────────

/** 背景 SVG（viewBox 800×1000，用 slice 鋪滿容器、底部對齊）。 */
export function renderBackdrop(key, opt = {}) {
  const b = BACKGROUNDS[key] || BACKGROUNDS.night;
  const id = 'bg' + key + (opt.uid || '');
  const anim = !opt.still;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 1000" preserveAspectRatio="xMidYMax slice" class="backdrop-svg">
    <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${b.sky[0]}"/><stop offset=".6" stop-color="${b.sky[1]}"/><stop offset="1" stop-color="${b.sky[2]}"/>
    </linearGradient></defs>
    <rect width="800" height="1000" fill="url(#${id})"/>`;
  // 插畫是正方形：高度撐滿 1000，左右各裁掉 100，地平線落在畫面中下方
  if (!opt.vector) {
    // 橫的螢幕改成置中裁切，才看得到地平線
    return s.replace('xMidYMax slice', 'xMidYMid slice') + `<image href="${bgImage(key, opt.thumb)}" x="-100" y="0" width="1000" height="1000" preserveAspectRatio="xMidYMax slice"/></svg>`;
  }
  const rnd = seeded(key.length * 97 + key.charCodeAt(0));
  const stars = (n, h, op = 1) => {
    let o = '';
    for (let i = 0; i < n; i++) {
      const r = rnd() * 1.6 + .5;
      o += `<circle class="${anim ? 'star' : ''}" cx="${(rnd() * 800).toFixed(0)}" cy="${(rnd() * h).toFixed(0)}" r="${r.toFixed(1)}" fill="#fff" opacity="${(op * (.4 + rnd() * .6)).toFixed(2)}" style="animation-delay:${(rnd() * 4).toFixed(1)}s"/>`;
    }
    return o;
  };
  const hills = (y, color, amp = 30, seg = 5, op = 1) => {
    let d = `M0 ${y}`;
    for (let i = 0; i < seg; i++) {
      const x1 = (i + .5) * 800 / seg, x2 = (i + 1) * 800 / seg;
      d += ` Q${x1.toFixed(0)} ${(y - amp * (0.5 + rnd())).toFixed(0)} ${x2.toFixed(0)} ${(y + (rnd() - .5) * amp * .6).toFixed(0)}`;
    }
    return `<path d="${d} L800 1000 L0 1000Z" fill="${color}" opacity="${op}"/>`;
  };
  const pines = (y, n, h, color, op = 1) => {
    let o = '';
    for (let i = 0; i < n; i++) {
      const x = (i + rnd() * .8) * 800 / n, hh = h * (.7 + rnd() * .5), w = hh * .38;
      o += `<path d="M${x.toFixed(0)} ${(y - hh).toFixed(0)} L${(x + w).toFixed(0)} ${y} L${(x - w).toFixed(0)} ${y}Z M${x.toFixed(0)} ${(y - hh * .72).toFixed(0)} L${(x + w * 1.15).toFixed(0)} ${(y - hh * .2).toFixed(0)} L${(x - w * 1.15).toFixed(0)} ${(y - hh * .2).toFixed(0)}Z" fill="${color}" opacity="${op}"/>`;
      o += `<path d="M${x.toFixed(0)} ${(y - hh).toFixed(0)} L${(x + w * .35).toFixed(0)} ${(y - hh * .7).toFixed(0)} L${(x - w * .35).toFixed(0)} ${(y - hh * .7).toFixed(0)}Z" fill="#fff" opacity="${op * .8}"/>`;
    }
    return o;
  };

  switch (key) {
    case 'night':
      s += stars(90, 620);
      s += `<circle cx="640" cy="170" r="54" fill="#fff6d8"/><circle cx="662" cy="152" r="52" fill="${b.sky[0]}" opacity=".95"/>`;
      s += hills(800, '#5a74a8', 40, 4, .55) + hills(860, '#8aa2cf', 30, 5, .5);
      break;
    case 'forest':
      s += stars(30, 400, .6);
      s += hills(760, '#5d7f90', 30, 4, .6);
      s += pines(800, 11, 170, '#4a6b7b', .8) + pines(860, 9, 210, '#2e4e5c', .95) + pines(930, 7, 250, '#1d3a46');
      break;
    case 'mountain':
      s += `<circle cx="560" cy="430" r="70" fill="#fff1d6" opacity=".9"/>`;
      s += `<path d="M-40 820 L180 480 L270 600 L400 380 L560 640 L650 520 L860 820Z" fill="#8ea5c8"/>`;
      s += `<path d="M180 480 L222 545 L200 540 L180 560 L160 538 L140 545Z M400 380 L460 476 L430 470 L405 495 L380 468 L348 470Z M650 520 L690 580 L668 575 L650 592 L630 572Z" fill="#fff"/>`;
      s += hills(840, '#b5c7e2', 30, 4) + hills(900, '#dbe5f2', 26, 5);
      break;
    case 'aurora':
      s += stars(80, 700);
      s += `<g class="${anim ? 'aurora-band' : ''}" opacity=".8">
        <path d="M-50 320 C150 200 300 420 480 260 S760 220 860 300 L860 420 C700 340 560 460 420 400 S120 380 -50 470Z" fill="#5df2b3" opacity=".35"/>
        <path d="M-50 260 C180 160 320 320 520 200 S760 160 860 220 L860 300 C660 260 540 360 380 320 S100 290 -50 360Z" fill="#9b7bff" opacity=".28"/>
        <path d="M-50 380 C200 300 360 460 560 360 S800 340 860 380 L860 440 C680 420 520 500 360 460 S80 450 -50 500Z" fill="#46d6ff" opacity=".2"/></g>`;
      s += hills(800, '#1d3b4a', 50, 4) + hills(870, '#2d5260', 30, 5, .9);
      break;
    case 'city': {
      s += stars(40, 380, .7);
      s += `<circle cx="150" cy="180" r="40" fill="#fff3d0" opacity=".9"/>`;
      const bld = (x, w, h, color, lit) => {
        let o = `<rect x="${x.toFixed(0)}" y="${(900 - h).toFixed(0)}" width="${w.toFixed(0)}" height="${(h + 100).toFixed(0)}" fill="${color}"/>`;
        for (let yy = 900 - h + 14; yy < 880; yy += 22) for (let xx = x + 8; xx < x + w - 10; xx += 18) {
          if (rnd() < lit) o += `<rect class="${anim ? 'win' : ''}" x="${xx.toFixed(0)}" y="${yy.toFixed(0)}" width="8" height="10" rx="1.5" fill="#ffd98a" opacity="${(.5 + rnd() * .5).toFixed(2)}" style="animation-delay:${(rnd() * 6).toFixed(1)}s"/>`;
        }
        return o;
      };
      let x = -20;
      while (x < 820) { const w = 50 + rnd() * 60; s += bld(x, w, 180 + rnd() * 200, '#3b2f73', .35); x += w + 4; }
      s += `<path d="M386 900 L386 470 L396 470 L398 420 L402 420 L404 470 L414 470 L414 900Z" fill="#4a3c88"/>`;
      x = -10;
      while (x < 820) { const w = 60 + rnd() * 70; s += bld(x, w, 90 + rnd() * 130, '#251c55', .45); x += w + 6; }
      break;
    }
    case 'room':
      s += `<g opacity=".25">${Array.from({ length: 9 }, (_, i) => `<rect x="${i * 90 + 30}" y="0" width="40" height="1000" fill="#e8caa2"/>`).join('')}</g>`;
      s += `<rect x="470" y="170" width="260" height="330" rx="14" fill="#1c3164"/>`;
      for (let i = 0; i < 26; i++) s += `<circle cx="${(480 + rnd() * 240).toFixed(0)}" cy="${(180 + rnd() * 310).toFixed(0)}" r="${(1.5 + rnd() * 2.5).toFixed(1)}" fill="#fff" opacity=".85"/>`;
      s += `<path d="M470 470 Q600 440 730 470 L730 500 L470 500Z" fill="#eef3fb"/>`;
      s += `<rect x="470" y="170" width="260" height="330" rx="14" fill="none" stroke="#fffaf2" stroke-width="16"/><path d="M600 170 V500 M470 335 H730" stroke="#fffaf2" stroke-width="10"/>`;
      s += `<path d="M30 120 Q180 190 330 120 Q480 190 630 120 Q720 165 800 130" fill="none" stroke="#3f8f5a" stroke-width="10" stroke-linecap="round"/>`;
      ['#e04e5a', '#ffd45e', '#5bb7e6', '#e04e5a', '#ffd45e', '#5bb7e6', '#e04e5a'].forEach((c, i) => {
        s += `<circle class="${anim ? 'star' : ''}" cx="${80 + i * 110}" cy="${150 + (i % 2) * 14}" r="9" fill="${c}" style="animation-delay:${i * .3}s"/>`;
      });
      s += `<rect x="0" y="860" width="800" height="140" fill="#c48a5e"/>`;
      s += `<g opacity=".2">${Array.from({ length: 8 }, (_, i) => `<path d="M0 ${870 + i * 18} H800" stroke="#7a4f30" stroke-width="2"/>`).join('')}</g>`;
      s += `<ellipse cx="400" cy="900" rx="330" ry="44" fill="#a8423f" opacity=".75"/>`;
      break;
    case 'sunset':
      s += `<circle cx="400" cy="640" r="120" fill="#fff4dd" opacity=".85"/>`;
      s += `<g fill="#fff" opacity=".7"><ellipse cx="160" cy="260" rx="90" ry="22"/><ellipse cx="220" cy="246" rx="60" ry="22"/><ellipse cx="620" cy="330" rx="110" ry="24"/><ellipse cx="680" cy="314" rx="60" ry="22"/></g>`;
      s += hills(780, '#e9c8d6', 40, 4) + hills(850, '#f4e2ea', 26, 5);
      s += pines(860, 6, 120, '#b98ca5', .55);
      break;
    case 'blizzard':
      s += pines(840, 9, 200, '#8aa0b4', .45) + pines(900, 7, 240, '#728aa0', .5);
      s += `<rect y="500" width="800" height="500" fill="#e9eef3" opacity=".35"/>`;
      s += hills(860, '#e6edf3', 30, 4, .9);
      break;
    case 'candy': {
      s += `<g fill="#fff" opacity=".9"><ellipse cx="160" cy="220" rx="80" ry="30"/><ellipse cx="220" cy="200" rx="56" ry="34"/><ellipse cx="610" cy="280" rx="90" ry="30"/><ellipse cx="660" cy="262" rx="50" ry="30"/></g>`;
      const lolly = (x, y, r, c) => `<rect x="${x - 4}" y="${y}" width="8" height="${900 - y}" fill="#fff"/><circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/><path d="M${x - r * .6} ${y} a${r * .6} ${r * .6} 0 1 1 ${r * 1.2} 0" fill="none" stroke="#fff" stroke-width="5" opacity=".8"/>`;
      s += lolly(90, 620, 46, '#ff9cc7') + lolly(720, 580, 54, '#8fd8ff') + lolly(640, 700, 34, '#ffd36e') + lolly(170, 720, 30, '#b9a3ff');
      s += `<path d="M40 900 V700 a26 26 0 0 1 52 0" fill="none" stroke="#fff" stroke-width="14" stroke-linecap="round"/><path d="M40 900 V700 a26 26 0 0 1 52 0" fill="none" stroke="#ff5f87" stroke-width="14" stroke-dasharray="12 12"/>`;
      s += hills(860, '#ffe1ee', 26, 5);
      break;
    }
  }
  return s + '</svg>';
}

// ─────────────────────────────── 樹 ───────────────────────────────

/**
 * 樹（含地面、禮物、吊飾、樹頂）的 SVG，背景透明，疊在 renderBackdrop 上。
 * @param {object} tree {theme, treeStyle, topper, background, custom}
 * @param {Array}  items [{ornament, nickname, id}]（單頁，最多 20 個）
 * @param {object} opt   {interactive, showNames, still, grow, inlined}
 */
let _uid = 0;

export function renderScene(tree, items = [], opt = {}) {
  const st = treeStyle(tree);
  const bg = BACKGROUNDS[tree.background] || BACKGROUNDS.night;
  const cc = tree.theme === 'chinchilla';
  const ink = cc ? CC_INK : 'none';
  const sw = cc ? 4 : 0;
  const tiers = [
    { apex: 230, bottom: 455, hw: 178 },
    { apex: 130, bottom: 335, hw: 138 },
    { apex: 62, bottom: 212, hw: 92 }
  ];

  const u = 't' + (++_uid);                // 每張 SVG 自己的 id，避免頁面上多棵樹互相干擾
  const fill = c => `url(#${u}g${c.slice(1)})`;
  const grads = [...new Set(st.tiers)].map(c => `<linearGradient id="${u}g${c.slice(1)}" x1="0" y1="0" x2="1" y2=".25">
      <stop offset="0" stop-color="${shade(c, .16)}"/><stop offset=".45" stop-color="${c}"/><stop offset="1" stop-color="${shade(c, -.24)}"/></linearGradient>`).join('');
  const dark = bg.dark;

  let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 520" class="scene-svg${opt.grow ? ' grow' : ''}" overflow="visible">
    <defs>${grads}
      <radialGradient id="${u}halo"><stop offset="0" stop-color="#ffe7a8" stop-opacity="${dark ? .38 : .22}"/><stop offset="1" stop-color="#ffe7a8" stop-opacity="0"/></radialGradient>
      <radialGradient id="${u}glow"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset=".35" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
      <radialGradient id="${u}shadow"><stop offset="0" stop-color="#000" stop-opacity="${bg.floor ? .42 : .26}"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
      <radialGradient id="${u}mound"><stop offset="0" stop-color="${bg.ground}"/><stop offset=".62" stop-color="${bg.ground}" stop-opacity=".92"/><stop offset="1" stop-color="${bg.shade}" stop-opacity="0"/></radialGradient>
      <radialGradient id="${u}moundHi"><stop offset="0" stop-color="#fff" stop-opacity=".8"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
    </defs>`;
  // 樹後面的暖光
  svg += `<ellipse cx="200" cy="290" rx="230" ry="250" fill="url(#${u}halo)"/>`;
  // 地面：雪地上堆一圈柔軟的雪，邊緣淡出、融進背景插畫；木地板、石板只留影子
  if (!bg.floor) {
    svg += `<ellipse cx="200" cy="490" rx="236" ry="44" fill="url(#${u}mound)"/>`;
    svg += `<ellipse cx="200" cy="484" rx="150" ry="22" fill="url(#${u}moundHi)"/>`;
  }
  svg += `<ellipse cx="200" cy="486" rx="190" ry="26" fill="url(#${u}shadow)"/>`;
  // 樹裙
  const skirt = cc ? ['#e06b8b', '#fff'] : ['#c8364a', '#fff'];
  svg += `<path d="M110 476 Q200 446 290 476 Q296 492 280 496 Q200 510 120 496 Q104 492 110 476Z" fill="${skirt[0]}"/>
    <path d="M112 488 Q200 512 288 488" fill="none" stroke="${skirt[1]}" stroke-width="7" stroke-linecap="round" stroke-dasharray="1 9"/>`;
  svg += presents(tree);
  svg += `<g class="tree-body">`;
  svg += `<rect x="181" y="436" width="38" height="50" rx="6" fill="${st.trunk}" stroke="${ink}" stroke-width="${sw}"/>
    <path d="M190 446 v30 M200 442 v36 M210 448 v28" stroke="${shade(st.trunk, -.3)}" stroke-width="2" opacity=".5" stroke-linecap="round"/>`;

  const rnd = seeded(7);
  // 針葉：短短的亮色、暗色筆觸，讓表面不再是一整片平塗
  const needles = (cx, top, bottom, hw, base, n) => {
    let o = '';
    for (let k = 0; k < n; k++) {
      const yy = top + 14 + rnd() * (bottom - top - 22);
      const ww = hw * (yy - top) / (bottom - top) * .86;
      const xx = cx + (rnd() * 2 - 1) * ww;
      const light = xx < cx;
      o += `<path d="M${xx.toFixed(1)} ${yy.toFixed(1)} l${(light ? -4 : 4)} 6" stroke="${shade(base, light ? .3 : -.3)}" stroke-width="2" stroke-linecap="round" opacity=".55"/>`;
    }
    return o;
  };
  // 枝葉層次：每層內部再畫兩道往下彎的弧線
  const layers = (cx, top, bottom, hw, base) => {
    let o = '';
    [.42, .72].forEach(f => {
      const y = top + (bottom - top) * f, w = hw * f * .92, n = 4, step = w * 2 / n;
      let d = `M${(cx - w).toFixed(1)} ${y.toFixed(1)}`;
      for (let k = 0; k < n; k++) d += ` Q${(cx - w + step * (k + .5)).toFixed(1)} ${(y + 9).toFixed(1)} ${(cx - w + step * (k + 1)).toFixed(1)} ${y.toFixed(1)}`;
      o += `<path d="${d}" fill="none" stroke="${shade(base, -.28)}" stroke-width="2.4" stroke-linecap="round" opacity=".45"/>`;
      o += `<path d="${d}" transform="translate(0 -2.5)" fill="none" stroke="${shade(base, .22)}" stroke-width="1.6" stroke-linecap="round" opacity=".4"/>`;
    });
    return o;
  };

  if (st.shape === 'round') {
    [[200, 360, 150], [200, 238, 116], [200, 138, 78]].forEach(([cx, cy, r], i) => {
      const c = st.tiers[2 - i] || st.tiers[0];
      svg += `<g class="tier" style="--i:${i}"><circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill(c)}" stroke="${ink}" stroke-width="${sw}"/>
        <circle cx="${cx - r * .35}" cy="${cy - r * .38}" r="${r * .3}" fill="#fff" opacity=".14"/>
        ${needles(cx, cy - r * .8, cy + r * .8, r * .9, c, 26)}</g>`;
    });
  } else if (st.shape === 'spiral') {
    svg += `<g class="tier" style="--i:0"><path d="M200 60 L370 455 L30 455Z" fill="${st.tiers[0]}" opacity=".28"/>
      <path d="M200 60 L370 455 M200 60 L30 455" stroke="#f6e7b8" stroke-width="1.2" opacity=".35"/></g>`;
  } else if (st.shape === 'jagged') {
    const jt = [{ apex: 260, bottom: 460, hw: 182 }, { apex: 180, bottom: 370, hw: 150 }, { apex: 110, bottom: 285, hw: 115 }, { apex: 58, bottom: 200, hw: 80 }];
    jt.forEach((t, i) => {
      const c = st.tiers[3 - i] || st.tiers[0];
      svg += `<g class="tier" style="--i:${i}"><path d="${jaggedPath(200, t.apex, t.bottom, t.hw)}" fill="${fill(c)}" stroke="${ink}" stroke-width="${sw}" stroke-linejoin="round"/>
        ${needles(200, t.apex, t.bottom, t.hw, c, 34)}</g>`;
    });
  } else {
    tiers.forEach((t, i) => {
      const c = st.tiers[2 - i];
      svg += `<g class="tier" style="--i:${i}">`;
      // 下緣的陰影，讓上一層看起來蓋在下一層上面
      if (i < 2) svg += `<path d="${tierPath(200, t.apex + 10, t.bottom + 8, t.hw * .96)}" fill="#000" opacity=".16"/>`;
      svg += `<path d="${tierPath(200, t.apex, t.bottom, t.hw)}" fill="${fill(c)}" stroke="${ink}" stroke-width="${sw}" stroke-linejoin="round"/>`;
      svg += layers(200, t.apex, t.bottom, t.hw, c);
      svg += needles(200, t.apex, t.bottom, t.hw, c, 30);
      if (st.snow) {
        svg += `<path d="${snowEdge(200, t.bottom, t.hw)}" fill="#f7fbff" opacity="0.96"/>`;
        svg += `<path d="${snowEdge(200, t.bottom, t.hw)}" fill="none" stroke="#c9d8ea" stroke-width="1.2" opacity=".7"/>`;
        if (i === 2) {
          const h = (t.bottom - t.apex) * 0.3;
          svg += `<path d="${tierPath(200, t.apex - 2, t.apex + h, t.hw * h / (t.bottom - t.apex), 4, 7)}" fill="#f7fbff" opacity="0.96"/>`;
        }
      }
      svg += `</g>`;
    });
  }
  if (st.sparkle) {
    for (let i = 0; i < 26; i++) {
      const y = 90 + rnd() * 360, w = (y - 60) * 0.42, x = 200 + (rnd() * 2 - 1) * w;
      svg += `<path class="${opt.still ? '' : 'twinkle'}" d="M${x.toFixed(1)} ${(y - 5).toFixed(1)} l1.4 3.6 l3.6 1.4 l-3.6 1.4 l-1.4 3.6 l-1.4 -3.6 l-3.6 -1.4 l3.6 -1.4Z" fill="${st.sparkle}" style="animation-delay:${(rnd() * 3).toFixed(1)}s"/>`;
    }
  }
  if (st.petals) {
    for (let i = 0; i < 30; i++) {
      const y = 90 + rnd() * 360, w = (y - 60) * 0.42, x = 200 + (rnd() * 2 - 1) * w;
      svg += `<ellipse cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" rx="4" ry="2.6" fill="#fff" opacity=".7" transform="rotate(${(rnd() * 180).toFixed(0)} ${x.toFixed(0)} ${y.toFixed(0)})"/>`;
    }
  }
  svg += garland(tree, st, tiers, opt.still, u);
  svg += `</g>`;

  items.slice(0, PER_PAGE).forEach((it, i) => {
    const s = SLOTS[i];
    const size = 46;
    const sticker = !!CHAR_ASSETS[it.ornament] && !(CONFIG.ASSET_OVERRIDES || {})[it.ornament];
    const dur = (3.2 + ((i * 37) % 17) / 10).toFixed(2);
    svg += `<g class="orn${sticker ? ' sticker' : ''}${opt.interactive ? ' clickable' : ''}" data-idx="${i}" data-id="${esc(it.id || '')}" ${opt.interactive ? 'tabindex="0" role="button"' : ''} aria-label="${esc((it.nickname || '匿名') + '的' + (ORN_LABELS[it.ornament] || '吊飾'))}" style="--d:${(-(i * 0.73) % 3).toFixed(2)}s;--dur:${dur}s;--i:${i}">`;
    if (sticker) {
      // 貼紙：直接貼在樹上、置中，輕輕上下浮動
      const k = 1.3, w = size * k;
      svg += `<g class="orn-body" style="transform-origin:${s.x}px ${s.y}px">`;
      svg += `<ellipse cx="${s.x}" cy="${s.y + w * .44}" rx="${w * .3}" ry="${w * .07}" fill="#000" opacity=".16"/>`;
      svg += `<image href="${CHAR_ASSETS[it.ornament]}" x="${(s.x - w / 2).toFixed(1)}" y="${(s.y - w / 2).toFixed(1)}" width="${w.toFixed(1)}" height="${w.toFixed(1)}" preserveAspectRatio="xMidYMid meet"/>`;
      if (opt.showNames && it.nickname) svg += nameTag(s.x, s.y + w / 2 + 8, it.nickname);
    } else {
      svg += `<g class="orn-body" style="transform-origin:${s.x}px ${s.y - size / 2 - 8}px">`;
      svg += `<line x1="${s.x}" y1="${s.y - size / 2 - 8}" x2="${s.x}" y2="${s.y - size / 2 + 4}" stroke="#f3e3b5" stroke-width="1.5"/>`;
      svg += placeOrnament(it.ornament, s.x - size / 2, s.y - size / 2, size, opt);
      if (opt.showNames && it.nickname) svg += nameTag(s.x, s.y + size / 2 + 11, it.nickname);
    }
    svg += `</g></g>`;
  });
  svg += `<g class="topper"><g class="topper-body" style="transform-origin:200px 80px">${placeOrnament(tree.topper || 'star', 200 - 38, 4, 76, opt, true)}</g></g>`;
  return svg + `</svg>`;
}

function nameTag(x, y, name) {
  return `<text x="${x}" y="${y.toFixed(1)}" text-anchor="middle" font-size="11" font-weight="700" fill="#fff" stroke="rgba(0,0,0,.45)" stroke-width="3" paint-order="stroke" font-family="'Chiron GoRound TC','Noto Sans TC',sans-serif">${esc(truncate(name, 6))}</text>`;
}

function presents(tree) {
  const cols = tree.theme === 'chinchilla'
    ? [['#e06b8b', '#fff'], ['#9fb5d6', '#e06b8b'], ['#f2c14e', '#5b3a4a']]
    : [['#d94457', '#f2c14e'], ['#4fb3a9', '#fff'], ['#f2c14e', '#d94457']];
  const box = (x, y, w, h, [c, r]) => `<g class="present"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="${c}"/>
    <rect x="${x + w / 2 - 3}" y="${y}" width="6" height="${h}" fill="${r}"/><rect x="${x}" y="${y + h * .35}" width="${w}" height="5" fill="${r}"/>
    <path d="M${x + w / 2} ${y} c-10 -12 -18 -2 -8 2 Z M${x + w / 2} ${y} c10 -12 18 -2 8 2 Z" fill="${r}"/></g>`;
  return box(84, 462, 40, 30, cols[0]) + box(272, 456, 46, 36, cols[1]) + box(120, 474, 28, 22, cols[2]);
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

function jaggedPath(cx, top, bottom, hw) {
  const n = 9, step = (hw * 2) / n;
  let d = `M ${cx} ${top} L ${cx + hw} ${bottom}`;
  for (let i = 0; i < n; i++) {
    const x = cx + hw - step * (i + 1);
    d += ` L ${(x + step * .5).toFixed(1)} ${bottom - 14} L ${x.toFixed(1)} ${bottom + (i % 2 ? 6 : 2)}`;
  }
  return d + ' Z';
}

function snowEdge(cx, bottom, hw, n = 6, dip = 12) {
  const step = (hw * 2) / n;
  let d = `M ${cx - hw} ${bottom}`;
  for (let i = 0; i < n; i++) {
    const x1 = cx - hw + step * i, x2 = x1 + step;
    d += ` Q ${(x1 + x2) / 2} ${bottom + dip} ${x2} ${bottom}`;
  }
  const inset = hw * 0.06, s2 = step - inset * 2 / n;
  d += ` L ${cx + hw - inset} ${bottom - 9}`;
  for (let i = 0; i < n; i++) {
    const x1 = cx + hw - inset - s2 * i, x2 = x1 - s2;
    d += ` Q ${(x1 + x2) / 2} ${bottom - 3} ${x2} ${bottom - 9}`;
  }
  return d + ' Z';
}

function garland(tree, st, tiers, still, u) {
  const colors = lightColors(tree);
  const cls = still ? '' : 'light';
  let out = '';
  if (st.shape === 'spiral') {
    let d = '', k = 0;
    for (let i = 0; i <= 100; i++) {
      const t = i / 100, y = 70 + t * 380, w = 12 + t * 160, a = t * Math.PI * 9;
      const x = 200 + Math.sin(a) * w, yy = y + Math.cos(a) * 8;
      d += (i ? ' L' : 'M') + x.toFixed(1) + ' ' + yy.toFixed(1);
      if (i % 3 === 0) {
        const front = Math.cos(a) > -0.2;
        out += `<circle class="${cls}" cx="${x.toFixed(1)}" cy="${yy.toFixed(1)}" r="${front ? 5 : 3}" fill="${colors[k++ % colors.length]}" opacity="${front ? 1 : .45}" style="animation-delay:${((k * .29) % 2).toFixed(2)}s"/>`;
      }
    }
    return `<path d="${d}" fill="none" stroke="#f6e7b8" stroke-width="2.4" opacity=".75"/>` + out;
  }
  let rows;
  if (st.shape === 'round') rows = [[150, 120, 230], [250, 330, 160], [350, 445, 210]].map(([a, b, w]) => ({ y0: a, y1: b - 10, w0: w * .4, w1: w * .55 }));
  else {
    const ts = st.shape === 'jagged' ? [{ apex: 260, bottom: 460, hw: 182 }, { apex: 180, bottom: 370, hw: 150 }, { apex: 110, bottom: 285, hw: 115 }] : tiers;
    rows = ts.map(t => ({ y0: t.apex + (t.bottom - t.apex) * 0.55, y1: t.bottom - 18, w0: t.hw * 0.55, w1: t.hw * 0.88 }));
  }
  rows.forEach(({ y0, y1, w0, w1 }, k) => {
    const d = `M ${200 - w0} ${y0} Q 200 ${y1 + 22} ${200 + w1} ${y1}`;
    // 金色珠串（另一條往反方向垂下）
    const bead = `M ${200 + w0 * .9} ${y0 - 6} Q 200 ${y1 + 8} ${200 - w1 * .92} ${y1 - 4}`;
    out += `<path d="${bead}" fill="none" stroke="#a8832e" stroke-width="5" stroke-linecap="round" stroke-dasharray="0 7" opacity=".6"/>`;
    out += `<path d="${bead}" fill="none" stroke="#f6d46b" stroke-width="3.6" stroke-linecap="round" stroke-dasharray="0 7"/>`;
    out += `<path d="${d}" fill="none" stroke="#3b3a30" stroke-width="1.4" opacity=".55"/>`;
    for (let i = 0; i <= 7; i++) {
      const p = i / 7;
      const x = (1 - p) * (1 - p) * (200 - w0) + 2 * (1 - p) * p * 200 + p * p * (200 + w1);
      const y = (1 - p) * (1 - p) * y0 + 2 * (1 - p) * p * (y1 + 22) + p * p * y1;
      const delay = ((i * 0.37 + k * 0.5) % 2).toFixed(2);
      if (u) out += `<circle class="${cls}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="11" fill="url(#${u}glow)" opacity=".55" style="animation-delay:${delay}s"/>`;
      out += `<ellipse class="${cls}" cx="${x.toFixed(1)}" cy="${(y + 1).toFixed(1)}" rx="3.6" ry="4.6" fill="${colors[(i + k) % colors.length]}" style="animation-delay:${delay}s"/>
        <circle cx="${(x - 1).toFixed(1)}" cy="${(y - .5).toFixed(1)}" r="1.2" fill="#fff" opacity=".8"/>`;
    }
  });
  return out;
}

function placeOrnament(key, x, y, size, opt = {}, isTopper = false) {
  const url = assetUrl(key);
  if (url) {
    // 貼紙風格的角色圖稍微放大一點
    const k = isTopper ? 1.2 : 1.34, d = size * (k - 1) / 2;
    return `<image href="${url}" x="${x - d}" y="${y - d * 1.4}" width="${size * k}" height="${size * k}" preserveAspectRatio="xMidYMid meet"/>`;
  }
  return `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 100 100" overflow="visible">${ornamentInner(key, isTopper)}</svg>`;
}

/** 單獨一顆吊飾的 SVG（選吊飾、開箱、3D 貼圖用）。 */
export function ornamentSvg(key, size = 64) {
  const url = assetUrl(key);
  if (url) return `<img src="${url}" width="${size}" height="${size}" alt="${ORN_LABELS[key] || ''}" class="orn-img" draggable="false">`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="-6 -12 112 112" overflow="visible" role="img" aria-label="${ORN_LABELS[key] || key}">${ornamentInner(key)}</svg>`;
}

// ─────────────────────────────── 經典吊飾 ───────────────────────────────

function ornamentInner(key) {
  // 同一個元素不能重複 stroke-width：3D 模式把 SVG 當獨立圖檔載入，屬性重複會整張載入失敗（看不到圖示）
  const sw = w => `stroke="${INK}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;
  const s = sw(3);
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
    case 'star':
      return `<path d="${starPath(50, 52, 44, 19)}" fill="#ffd45e" ${s}/>
        <path d="${starPath(50, 52, 24, 10)}" fill="#fff3b0" opacity=".7"/>`;
    case 'gift': return `
      <rect x="18" y="40" width="64" height="48" rx="4" fill="#4fb3a9" ${s}/>
      <rect x="14" y="30" width="72" height="16" rx="3" fill="#67c7bc" ${s}/>
      <rect x="45" y="30" width="10" height="58" fill="#f25f7a"/>
      <path d="M50 30 C36 12 22 22 34 30 Z M50 30 C64 12 78 22 66 30 Z" fill="#f25f7a" ${s}/>`;
    case 'candy': return `
      <path d="M38 88 L38 36 A16 16 0 0 1 70 36 L70 42" fill="none" stroke="${INK}" stroke-width="17" stroke-linecap="round"/>
      <path d="M38 88 L38 36 A16 16 0 0 1 70 36 L70 42" fill="none" stroke="#fff" stroke-width="11" stroke-linecap="round"/>
      <path d="M38 88 L38 36 A16 16 0 0 1 70 36 L70 42" fill="none" stroke="#e04e5a" stroke-width="11" stroke-dasharray="7 7"/>`;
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
      <path d="M74 42 C92 42 92 68 72 68" fill="none" ${sw(5)}/>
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
    case 'drawing': return `
      <rect x="16" y="14" width="68" height="72" rx="8" fill="#fffaf0" ${s}/>
      <rect x="25" y="23" width="50" height="46" rx="4" fill="#e8f3fb" stroke="${INK}" stroke-width="2" opacity=".9"/>
      <path d="M28 64 L42 46 L52 58 L60 50 L72 64 Z" fill="#9fd3a8" opacity=".9"/>
      <circle cx="62" cy="33" r="6" fill="#ffd45e"/>
      <path d="M58 92 L82 68 L90 76 L66 100 L56 102 Z" fill="#f2a65a" ${sw(2.4)}/>
      <path d="M82 68 L86 64 L94 72 L90 76 Z" fill="#e04e5a" ${sw(2.4)}/>`;
    case 'letter': return `
      <rect x="12" y="26" width="76" height="54" rx="6" fill="#fff6e6" ${s}/>
      <path d="M14 30 L50 58 L86 30" fill="none" ${s}/>
      <path d="M14 78 L40 54 M86 78 L60 54" fill="none" stroke="${INK}" stroke-width="2.4" opacity=".5"/>
      <path d="M50 64 c-8 -8 -16 -2 -10 6 l10 9 l10 -9 c6 -8 -2 -14 -10 -6 Z" fill="#e04e5a" ${sw(2.4)}/>
      <rect x="66" y="32" width="14" height="12" rx="2" fill="#7cc4ff" opacity=".8"/>`;
    case 'wreath': return `
      <circle cx="50" cy="52" r="32" fill="none" stroke="${INK}" stroke-width="22"/>
      <circle cx="50" cy="52" r="32" fill="none" stroke="#3f8f5a" stroke-width="16"/>
      ${[0, 45, 90, 135, 180, 225, 270, 315].map(a => `<ellipse cx="50" cy="20" rx="7" ry="4" fill="#5fb07a" transform="rotate(${a + 20} 50 52)"/>`).join('')}
      ${[30, 150, 260].map(a => `<circle cx="${50 + 32 * Math.cos(a * Math.PI / 180)}" cy="${52 + 32 * Math.sin(a * Math.PI / 180)}" r="4.5" fill="#e04e5a"/>`).join('')}
      <path d="M50 82 C40 72 30 80 36 88 Z M50 82 C60 72 70 80 64 88 Z" fill="#e04e5a" ${sw(2.4)}/>
      <circle cx="50" cy="82" r="4.5" fill="#f06a76" ${sw(2)}/>`;
    case 'snowman': return `
      <circle cx="50" cy="70" r="24" fill="#fff" ${s}/>
      <circle cx="50" cy="36" r="17" fill="#fff" ${s}/>
      <rect x="36" y="10" width="28" height="12" rx="2" fill="#3a2734" ${s}/><rect x="30" y="20" width="40" height="5" rx="2" fill="#3a2734" ${s}/>
      <circle cx="44" cy="34" r="2.4" fill="${INK}"/><circle cx="56" cy="34" r="2.4" fill="${INK}"/>
      <path d="M50 39 L62 42 L50 43 Z" fill="#ff9a3c"/>
      <path d="M34 50 Q50 58 66 50 L66 56 Q50 64 34 56 Z" fill="#e04e5a" ${sw(2.4)}/>
      <circle cx="50" cy="66" r="2.6" fill="${INK}"/><circle cx="50" cy="76" r="2.6" fill="${INK}"/>`;
    case 'heart': return `
      <rect x="43" y="8" width="14" height="10" rx="2" fill="#e9c46a" ${s}/>
      <path d="M50 92 C20 70 10 50 18 34 C26 20 44 22 50 34 C56 22 74 20 82 34 C90 50 80 70 50 92 Z" fill="#ff7aa2" ${s}/>
      <ellipse cx="34" cy="40" rx="6" ry="9" fill="#fff" opacity=".45" transform="rotate(25 34 40)"/>`;
    case 'bow': return `
      <path d="M50 46 C30 20 8 30 14 50 C18 64 40 56 50 46 Z" fill="#e04e5a" ${s}/>
      <path d="M50 46 C70 20 92 30 86 50 C82 64 60 56 50 46 Z" fill="#e04e5a" ${s}/>
      <path d="M46 50 L34 90 L44 84 L50 92 L52 54 Z M54 50 L66 90 L56 84 L50 92 Z" fill="#c63d4a" ${s}/>
      <circle cx="50" cy="47" r="9" fill="#f06a76" ${s}/>`;
    default:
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

// ─────────────────────────────── 工具 ───────────────────────────────

export function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function truncate(s, n) {
  const a = Array.from(String(s));
  return a.length > n ? a.slice(0, n).join('') + '…' : a.join('');
}

function seeded(seed) {
  let x = seed % 2147483647 || 1;
  return () => (x = (x * 16807) % 2147483647) / 2147483647;
}

/** 調亮(+)或調暗(-)一個 #RRGGBB。 */
export function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const f = c => Math.max(0, Math.min(255, Math.round(amt >= 0 ? c + (255 - c) * amt : c * (1 + amt))));
  const r = f(n >> 16), g = f((n >> 8) & 255), b = f(n & 255);
  return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
}

export function isDarkBg(key) { return (BACKGROUNDS[key] || BACKGROUNDS.night).dark; }
