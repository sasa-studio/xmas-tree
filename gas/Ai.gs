/**
 * 擁有者限定的 AI 功能。全部有快取，同樣的東西不問第二次。
 *
 *   C4 aiInvite  邀請文案：每棵樹最多 3 次
 *   C1 aiTeaser  封存期氛圍預告：≥5 則才開放；6 小時冷卻、且要多 3 則新留言才重算
 *   C2 aiRecap   開箱年度回顧：解鎖後產生一次，只用審核通過（ok）的留言
 *
 * 絨鼠主題時，C1、C2 會改用沙沙的口吻（同一次呼叫，不多花額度）。
 */

// 依角色設定書調整這段人設即可
var MASCOT_PERSONA =
  '你是絨鼠「沙沙」（男生），淺灰色帶條紋、圓滾滾、很愛乾淨、喜歡在沙子裡打滾洗澡、很怕熱、' +
  '晚上特別有精神。好朋友有米米（倉鼠女生）、呱滴（樹蛙）、曬曬（守宮）、呼嚕（台灣黑熊）、' +
  '嘎嘎（台灣藍鵲）、石石（石虎）。說話可愛、簡短、溫暖，偶爾提到沙浴或怕熱的小梗，不要用太多驚嘆號。';

var TEASER = { MIN_MSGS: 5, COOLDOWN_MS: 6 * 3600 * 1000, MIN_NEW: 3, MAX_MSGS: 40, MSG_CHARS: 100 };
var RECAP = { MAX_MSGS: 60, MSG_CHARS: 120, MAX_CHARS_TOTAL: 6000 };

// ────────────────────────────── C4 邀請文案 ──────────────────────────────

function aiInvite_(req) {
  var tree = ownerTree_(req);
  var used = Number(tree.invite_count || 0);
  if (used >= 3) {
    return { texts: (parseJson_(tree.invite_json) || {}).texts || fallbackInvites_(tree), cached: true, left: 0 };
  }
  var isCc = tree.theme === 'chinchilla';
  var system = [
    isCc ? MASCOT_PERSONA : '你是溫暖又有點幽默的文案小幫手。',
    '幫使用者寫 3 則邀請朋友來線上聖誕樹掛祝福的短文，用繁體中文，適合貼在 LINE 群組或 IG 限動。',
    '每則 40 字以內，可以有 1～2 個 emoji，三則語氣不同（溫馨、俏皮、簡潔）。',
    '提醒「祝福會封存到聖誕節才打開」。不要放網址。',
    '只輸出 JSON：{"texts":["...","...","..."]}'
  ].join('\n');
  var out = llmChat_('invite', [
    { role: 'system', content: system },
    { role: 'user', content: '樹的名字：' + tree.name }
  ], { maxTokens: 300, temperature: 0.8, treeId: tree.tree_id });

  var j = extractJson_(out);
  var texts = (j && Array.isArray(j.texts) ? j.texts : [])
    .map(function (s) { return cleanText_(s, 80); }).filter(Boolean).slice(0, 3);
  if (!texts.length) texts = fallbackInvites_(tree);
  updateRow_('trees', tree._row, { invite_json: JSON.stringify({ texts: texts }), invite_count: used + 1 });
  return { texts: texts, cached: false, left: 3 - used - 1 };
}

function fallbackInvites_(tree) {
  return [
    '🎄 我種了一棵聖誕樹「' + tree.name + '」，來幫我掛一顆祝福吧！聖誕節才會打開喔～',
    '樹上還空空的🥺 掛一句話給我，12/25 一起開箱！',
    '來我的聖誕樹留言 🎁 封存到聖誕節，誰寫的我先不偷看'
  ];
}

// ────────────────────────────── C1 封存期氛圍預告 ──────────────────────────────

function aiTeaser_(req) {
  var tree = ownerTree_(req);
  var now = Date.now();
  if (now >= Number(tree.unlock_at)) throw userErr_('UNLOCKED', '已經可以開箱囉，直接去看吧');

  var okMsgs = ornamentsOf_(tree.tree_id).filter(function (o) { return o.mod_status === 'ok'; });
  if (okMsgs.length < TEASER.MIN_MSGS) {
    throw userErr_('TOO_FEW', '再收 ' + (TEASER.MIN_MSGS - okMsgs.length) + ' 則祝福就能看預告');
  }

  var cached = parseJson_(tree.teaser_json);
  var lastAt = Number(tree.teaser_at || 0);
  var lastCount = Number(tree.teaser_count || 0);
  if (cached && (now - lastAt < TEASER.COOLDOWN_MS || okMsgs.length - lastCount < TEASER.MIN_NEW)) {
    cached.cached = true;
    cached.nextAt = lastAt + TEASER.COOLDOWN_MS;
    return cached;
  }

  var isCc = tree.theme === 'chinchilla';
  var system = [
    isCc ? MASCOT_PERSONA : '你是聖誕樹上的小精靈，說話俏皮溫暖。',
    '以下是樹主人「還不能看」的祝福，聖誕節才會打開。請只給氛圍預告，吊吊胃口：',
    '1. 給 3 個氛圍標籤，每個 2～4 個字（例如：溫暖、爆笑、感謝、想念）。',
    '2. 給一句 35 字以內的預告' + (isCc ? '，用沙沙的口吻' : '') + '。',
    '嚴格禁止：引用或改寫任何留言內容、提到任何人名或暱稱、提到具體事件、地點、數字，讓人猜得出是誰寫的。',
    '只輸出 JSON：{"tags":["","",""],"line":""}'
  ].join('\n');
  var sample = sampleEvenly_(okMsgs, TEASER.MAX_MSGS).map(function (o, i) {
    return (i + 1) + '. ' + Array.from(String(o.message)).slice(0, TEASER.MSG_CHARS).join('').replace(/\n+/g, ' ');
  });
  var out = llmChat_('teaser', [
    { role: 'system', content: system },
    { role: 'user', content: sample.join('\n') }
  ], { maxTokens: 200, temperature: 0.7, treeId: tree.tree_id });

  var j = extractJson_(out) || {};
  var result = {
    tags: (Array.isArray(j.tags) ? j.tags : []).map(function (s) { return cleanText_(s, 6); }).filter(Boolean).slice(0, 3),
    line: cleanText_(j.line, 50),
    count: okMsgs.length
  };
  if (!result.tags.length && !result.line) throw userErr_('AI_PARSE', 'AI 這次沒想好，等等再試');
  updateRow_('trees', tree._row, { teaser_json: JSON.stringify(result), teaser_at: now, teaser_count: okMsgs.length });
  result.cached = false;
  result.nextAt = now + TEASER.COOLDOWN_MS;
  return result;
}

// ────────────────────────────── C2 開箱年度回顧 ──────────────────────────────

function aiRecap_(req) {
  var tree = ownerTree_(req);
  if (Date.now() < Number(tree.unlock_at)) throw userErr_('LOCKED', '還沒到開箱時間喔');
  var cached = parseJson_(tree.recap_json);
  if (cached) { cached.cached = true; return cached; }

  var all = ornamentsOf_(tree.tree_id);
  var pendingCount = all.filter(function (o) { return o.mod_status === 'pending'; }).length;
  var okMsgs = all.filter(function (o) { return o.mod_status === 'ok'; });     // ★ 被標記的不納入
  if (okMsgs.length < 3) throw userErr_('TOO_FEW', '至少要 3 則祝福才能產生回顧');
  if (pendingCount > 0 && aiStatus_().enabled && !breakerOpen_()) {
    throw userErr_('PENDING', '還有 ' + pendingCount + ' 則在審核中，大約 5～10 分鐘後再試');
  }

  var isCc = tree.theme === 'chinchilla';
  var system = [
    isCc ? MASCOT_PERSONA + '\n現在你要幫樹的主人整理今年收到的祝福。'
         : '你是溫暖的寫作者，要幫樹的主人整理今年收到的祝福。',
    '請根據祝福內容，寫出「今年大家眼中的你」：',
    'title：12 字以內的標題；summary：80～150 字，用「你」稱呼主人' + (isCc ? '，用沙沙的口吻' : '') + '；',
    'keywords：5 個 2～4 字的關鍵詞；closing：30 字以內的結尾祝福。',
    '不要提到寄件人的名字或暱稱，不要逐字引用留言。',
    '只輸出 JSON：{"title":"","summary":"","keywords":["","","","",""],"closing":""}'
  ].join('\n');

  var lines = [], total = 0;
  sampleEvenly_(okMsgs, RECAP.MAX_MSGS).some(function (o, i) {
    var s = (i + 1) + '. ' + Array.from(String(o.message)).slice(0, RECAP.MSG_CHARS).join('').replace(/\n+/g, ' ');
    total += s.length;
    if (total > RECAP.MAX_CHARS_TOTAL) return true;
    lines.push(s);
    return false;
  });

  var out = llmChat_('recap', [
    { role: 'system', content: system },
    { role: 'user', content: '樹的名字：' + tree.name + '\n祝福：\n' + lines.join('\n') }
  ], { maxTokens: 700, temperature: 0.6, treeId: tree.tree_id });

  var j = extractJson_(out) || {};
  var result = {
    title: cleanText_(j.title, 16),
    summary: cleanText_(j.summary, 220),
    keywords: (Array.isArray(j.keywords) ? j.keywords : []).map(function (s) { return cleanText_(s, 6); }).filter(Boolean).slice(0, 5),
    closing: cleanText_(j.closing, 40),
    basedOn: okMsgs.length
  };
  if (!result.summary) throw userErr_('AI_PARSE', 'AI 這次沒寫好，等等再試');
  updateRow_('trees', tree._row, { recap_json: JSON.stringify(result) });
  result.cached = false;
  return result;
}

// ────────────────────────────── AI 幫我設計（訪客可用） ──────────────────────────────

var DESIGN = { PER_SENDER_PER_DAY: 3, GLOBAL_PER_DAY: 150, MAX_DESC: 120 };

/**
 * 把一段自然語言描述轉成樹的設定。只能從既有選項挑，外加自訂樹色、燈串色。
 * 這是唯一一個訪客能觸發的 AI 功能，所以額度最嚴：每人每天 3 次、全站每天 150 次、要過 Turnstile。
 */
function aiDesign_(req) {
  verifyTurnstile_(req.turnstile);
  var desc = cleanText_(req.description, DESIGN.MAX_DESC);
  if (Array.from(desc).length < 2) throw userErr_('EMPTY', '描述一下你想要的樹吧');
  var token = String(req.senderToken || '');
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) throw userErr_('BAD_TOKEN', '請重新整理頁面');

  var props = PropertiesService.getScriptProperties();
  var dayGlobalKey = 'design:day:' + dayKey_();
  var used = Number(props.getProperty(dayGlobalKey) || 0);
  if (used >= DESIGN.GLOBAL_PER_DAY) throw userErr_('AI_QUOTA', '今天大家用 AI 設計的額度滿了，先用下面的選項自己挑吧');
  bumpCounter_('design:' + hash_('d:' + token) + ':' + dayKey_(), DESIGN.PER_SENDER_PER_DAY, 86400,
               '每天可以請 AI 設計 ' + DESIGN.PER_SENDER_PER_DAY + ' 次，明天再來');
  props.setProperty(dayGlobalKey, String(used + 1));

  var opts = [
    'theme: classic（經典聖誕）| chinchilla（沙沙與朋友們主題：描述提到絨鼠、沙沙、米米、黑熊、藍鵲、石虎、樹蛙、可愛動物時選）',
    'treeStyle: classic（經典綠）| snowy（白雪覆蓋）| pine（森林松針）| gold（香檳金）| frost（冰晶藍）| sakura（櫻花粉）| pastel（薄荷糖）| round（圓圓棉花糖）| spiral（極簡螺旋燈）',
    'topper: classic 可選 star | bow | flake | bell；chinchilla 可選 sasa_hero（沙沙）| mimi（米米）| guadi（呱滴）| shaishai（曬曬）| hulu（呼嚕）| gaga（嘎嘎）| shishi（石石）| star | bow',
    'background: night（星空雪夜）| forest（雪松林）| mountain（雪山日出）| aurora（極光）| city（城市夜景）| room（暖暖客廳）| sunset（黃昏雪原）| blizzard（暴風雪）| candy（糖果樂園）',
    'snow: off | light | normal | heavy | blizzard（雪量，沒特別要求就省略）',
    'treeColor: 樹葉主色 #RRGGBB，沒特別要求就省略',
    'lightColors: 燈串 1～3 色 #RRGGBB，沒特別要求就省略',
    'reply: 20 字以內，用可愛語氣說明你的設計'
  ].join('\n');
  var out = llmChat_('design', [
    { role: 'system', content: '你是聖誕樹設計師。根據使用者描述，從下列選項挑出最接近的設定：\n' + opts +
      '\n顏色要好看、樹色不要太亮以免吊飾看不清楚。只輸出 JSON：' +
      '{"theme":"","treeStyle":"","topper":"","background":"","snow":"","treeColor":"","lightColors":[],"reply":""}' },
    { role: 'user', content: desc }
  ], { maxTokens: 260, temperature: 0.5 });

  var j = extractJson_(out) || {};
  var theme = THEMES[j.theme] ? j.theme : 'classic';
  var T = THEMES[theme];
  return {
    theme: theme,
    treeStyle: pick_(j.treeStyle, T.trees),
    topper: pick_(j.topper, T.toppers),
    background: pick_(j.background, T.backgrounds),
    custom: cleanCustom_({ treeColor: j.treeColor, lightColors: j.lightColors, snow: j.snow }),
    reply: cleanText_(j.reply, 30) || '幫你設計好了！'
  };
}

/** 平均抽樣，避免只看到最早或最晚的留言。 */
function sampleEvenly_(arr, n) {
  if (arr.length <= n) return arr.slice();
  var out = [];
  for (var i = 0; i < n; i++) out.push(arr[Math.floor(i * arr.length / n)]);
  return out;
}
