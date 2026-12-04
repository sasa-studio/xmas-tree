// 「描述你想要的樹」：先用關鍵字即時對應（免費），按下按鈕才問 AI（每天 3 次）。
import { THEMES } from './art.js';

const RULES = [
  { re: /絨鼠|沙沙|米米|呱滴|曬曬|呼嚕|嘎嘎|石石|黑熊|藍鵲|石虎|樹蛙|守宮|倉鼠|鼠|chinchilla|可愛動物|動物/i, set: { theme: 'chinchilla' } },
  { re: /經典|傳統/, set: { treeStyle: 'classic' } },
  { re: /白雪|積雪|覆蓋/, set: { treeStyle: 'snowy' } },
  { re: /森林|松|寫實/, set: { treeStyle: 'pine', background: 'forest' } },
  { re: /金|香檳|奢華|閃亮/, set: { treeStyle: 'gold' } },
  { re: /冰|水晶|冰雪奇緣/, set: { treeStyle: 'frost' } },
  { re: /櫻|粉|少女/, set: { treeStyle: 'sakura' } },
  { re: /薄荷|馬卡龍|夢幻/, set: { treeStyle: 'pastel' } },
  { re: /圓|胖|棉花/, set: { treeStyle: 'round' } },
  { re: /極簡|簡約|螺旋|現代/, set: { treeStyle: 'spiral' } },
  { re: /星空|夜晚|晚上|雪夜|月亮/, set: { background: 'night' } },
  { re: /城堡|公主|王子|童話/, set: { background: 'castle' } },
  { re: /市集|小鎮|歐洲|德國|街/, set: { background: 'village' } },
  { re: /雪山|山|日出/, set: { background: 'mountain' } },
  { re: /極光|北歐|神秘/, set: { background: 'aurora' } },
  { re: /城市|都市|夜景|大樓|101/, set: { background: 'city' } },
  { re: /客廳|室內|壁爐|家裡|窗/, set: { background: 'room' } },
  { re: /黃昏|夕陽|傍晚/, set: { background: 'sunset' } },
  { re: /暴風雪|風雪/, set: { background: 'blizzard', snow: 'blizzard' } },
  { re: /糖果|甜|薑餅/, set: { background: 'candy', treeStyle: 'pastel' } },
  { re: /大雪/, set: { snow: 'heavy' } },
  { re: /小雪|飄雪/, set: { snow: 'light' } },
  { re: /不要雪|沒有雪|不下雪/, set: { snow: 'off' } },
  { re: /星星|星/, set: { topper: 'star' } },
  { re: /蝴蝶結|緞帶|禮物/, set: { topper: 'bow' } },
  { re: /雪花/, set: { topper: 'flake' } },
  { re: /米米/, set: { topper: 'mimi' } }, { re: /呼嚕|黑熊/, set: { topper: 'hulu' } }, { re: /嘎嘎|藍鵲/, set: { topper: 'gaga' } },
  { re: /石石|石虎/, set: { topper: 'shishi' } }, { re: /呱滴|樹蛙/, set: { topper: 'guadi' } }, { re: /曬曬|守宮/, set: { topper: 'shaishai' } },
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
  // 「X色的燈」→ 燈串色；雪量也放進 custom
  const lightPart = (text.match(/([^，,。\s]{0,6})(燈|燈串|燈泡)/) || [])[1] || '';
  const lights = COLORS.filter(c => c.re.test(lightPart)).map(c => c.hex).slice(0, 3);
  if (lights.length || out.snow) out.custom = {};
  if (lights.length) out.custom.lightColors = lights;
  if (out.snow) { out.custom.snow = out.snow; delete out.snow; }
  // 絨鼠主題時，樹頂若不在可選範圍就換成沙沙
  const theme = out.theme || 'classic';
  if (out.topper && THEMES[theme].toppers.indexOf(out.topper) < 0) delete out.topper;
  if (out.theme === 'chinchilla' && !out.topper) out.topper = 'xmas_sasa_star';
  return out;
}
