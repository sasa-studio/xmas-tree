// 「描述你想要的樹」：先用關鍵字即時對應（免費），按下按鈕才問 AI（每天 3 次）。
import { THEMES } from './art.js';

const RULES = [
  { re: /絨鼠|沙沙|鼠|chinchilla|可愛動物/i, set: { theme: 'chinchilla' } },
  { re: /雪|白色|冬天|冷/, set: { treeStyle: 'snowy' } },
  { re: /粉|馬卡龍|薄荷|夢幻|少女|淡/, set: { treeStyle: 'pastel' } },
  { re: /經典|傳統|綠/, set: { treeStyle: 'classic' } },
  { re: /極光|北歐|紫|神秘|宇宙|星空/, set: { background: 'aurora' } },
  { re: /客廳|溫暖|暖|壁爐|家|木頭|咖啡/, set: { background: 'room' } },
  { re: /夜|晚上|藍|雪夜/, set: { background: 'night' } },
  { re: /星星|星/, set: { topper: 'star' } },
  { re: /蝴蝶結|緞帶|禮物/, set: { topper: 'bow' } },
  { re: /雪花/, set: { topper: 'flake' } },
  { re: /鈴鐺|鈴/, set: { topper: 'bell' } }
];

const COLORS = [
  { re: /金色?|金黃/, hex: '#e0b84a' }, { re: /銀/, hex: '#c9d1dc' }, { re: /紅/, hex: '#e04e5a' },
  { re: /粉紅|粉/, hex: '#f6a5c0' }, { re: /藍/, hex: '#7cc4ff' }, { re: /紫/, hex: '#b590ff' },
  { re: /白/, hex: '#fff7e0' }, { re: /橘|橙/, hex: '#ffaa55' }, { re: /綠/, hex: '#9be27a' }
];

/** 機械式對應：回傳要套用的設定（只包含有命中的欄位）。 */
export function keywordDesign(text) {
  const out = {};
  RULES.forEach(r => { if (r.re.test(text)) Object.assign(out, r.set); });
  // 「X色的燈」→ 燈串色
  const lightPart = (text.match(/([^，,。\s]{0,6})(燈|燈串|燈泡)/) || [])[1] || '';
  const lights = COLORS.filter(c => c.re.test(lightPart)).map(c => c.hex).slice(0, 3);
  if (lights.length) out.custom = { lightColors: lights };
  // 絨鼠主題時，樹頂若不在可選範圍就換成沙沙
  const theme = out.theme || 'classic';
  if (out.topper && THEMES[theme].toppers.indexOf(out.topper) < 0) delete out.topper;
  if (out.theme === 'chinchilla' && !out.topper) out.topper = 'cc_head';
  return out;
}
