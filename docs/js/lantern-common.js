// 新年天燈共用：款式、角色、網址、許願範本。
export const LANTERNS = {
  red: '紅色祥紋', gold: '金色', pink: '粉紅櫻花', blue: '星空藍', white: '和紙白', sasa: '沙沙臉'
};
export const LANTERN_KEYS = Object.keys(LANTERNS);
export const lanternSrc = k => `assets/lantern/${LANTERN_KEYS.includes(k) ? k : 'red'}.webp`;

export const BUDDIES = {
  sasa_hi: '沙沙', mimi: '米米', guadi: '呱滴', shaishai: '曬曬', hulu: '呼嚕', gaga: '嘎嘎', shishi: '石石'
};
export const BUDDY_KEYS = Object.keys(BUDDIES);
export const buddySrc = k => `assets/chars/${BUDDY_KEYS.includes(k) ? k : 'sasa_hi'}.webp`;

export const SCENES = { pingxi: '平溪山谷', seaside: '東北角海邊' };
export const SCENE_KEYS = Object.keys(SCENES);
export const sceneKey = k => (SCENES[k] ? k : 'pingxi');
export const sceneSrc = k => `assets/lantern/bg_${sceneKey(k)}.webp`;

// 願望卡：每款小天燈對應一張同色系的許願卡
const CARD_OF = { red: 'red', gold: 'gold', pink: 'pink', blue: 'blue', white: 'cream', sasa: 'green' };
export const cardSrc = k => `assets/lantern/cards/${CARD_OF[k] || 'cream'}.webp`;

export function lanternUrl(id) {
  const u = new URL('lantern.html', location.href);
  u.search = '?t=' + id; u.hash = '';
  return u.toString();
}

// 許願範本：不用 AI，按「給我一句」隨機挑
const WISHES = {
  warm: [
    '新的一年，願你被溫柔對待，也記得對自己溫柔一點。',
    '謝謝你今年一直都在。2027，我們也要一起好好的。',
    '願你想去的地方都去得成，想見的人都見得到。',
    '新年快樂！願你健康、順利，每天都有一件小小的好事。',
    '今年辛苦了，明年換好運來找你。'
  ],
  fun: [
    '祝你 2027 錢包變胖、體重不變，這是我最大的願望。',
    '新的一年請繼續當我的飯友，我會努力不搶你的最後一口。',
    '願你明年的薪水跟我的思念一樣多（很多）。',
    '新年願望：你中發票的時候記得我。',
    '祝你新的一年少加班、多放假，然後約我出去玩。'
  ],
  dream: [
    '願你把今年的星星都收好，明年一顆一顆實現。',
    '天燈飛多高，你的好運就有多高。',
    '新的一年，願你勇敢一點點，就會遇見很多很多光。'
  ]
};
export const WISH_TONES = { warm: '溫馨', fun: '搞笑', dream: '夢幻' };
export function randomWish(tone, current = '') {
  const list = WISHES[tone] || WISHES.warm;
  let s = current;
  for (let i = 0; i < 6 && s === current; i++) s = list[Math.floor(Math.random() * list.length)];
  return s;
}

/**
 * 依 id 算出固定的小天燈位置（同一盞每次都在同一個地方）。
 * 避開上方標題區和中間主燈，並盡量不跟已經放好的燈（taken）疊在一起。
 */
export function wishSpot(id, taken = [], total = 1) {
  let h = 2166136261;
  for (const c of String(id)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  const r = n => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 1000) / 1000 * n; };
  // 主燈在中間、陪放燈的角色在左下：都要避開
  const inMain = (x, y) => (x > 25 && x < 75 && y > 23 && y < 63) || (x < 32 && y > 62);
  const gap = (x, y) => Math.min(99, ...taken.map(t => Math.hypot((t.x - x) * 1, (t.y - y) * 1.6)));
  let best = null;
  for (let i = 0; i < 16; i++) {
    const x = 7 + r(86), y = 30 + r(42);   // 上緣留給標題與「你也可以放一盞」按鈕
    if (inMain(x, y)) continue;
    const g = gap(x, y);
    if (!best || g > best.g) best = { x, y, g };
    if (g > 14) break;
  }
  if (!best) best = { x: 40 + r(52), y: 66 + r(5) };
  const shrink = total > 30 ? 0.72 : total > 15 ? 0.85 : 1;   // 燈多的時候小一點，比較不會擠在一起
  return { x: best.x, y: best.y, s: (0.75 + r(0.45)) * shrink, d: r(6), tilt: r(10) - 5 };
}
