/**
 * A1 惡意留言預審
 *
 * 第一層（機械式，不花 AI）：送出當下立刻判定
 *   - 命中「強烈字詞」→ 直接 flagged，不送 AI
 *   - 很短又沒命中任何字詞（例如「聖誕快樂！」）→ 直接 ok
 *   - 其他 → pending，交給第二層
 *
 * 第二層（AI，批次）：排程每 5 分鐘一次，一次最多 10 則合併成「一個」請求。
 *   600 則留言大約只要 60 次呼叫。
 *
 * 狀態：pending → ok / flagged；擁有者可再改成 hidden 或 ok。
 * 解鎖時還沒審完的（AI 關閉或失敗）會以 pending 顯示「未經審核」。
 */

var MOD = {
  BATCH: 10,
  MAX_RUN_BATCHES: 3,      // 每次排程最多送幾批（= 最多幾次 AI 呼叫）
  SHORT_OK_LEN: 8,         // 這個長度以下、沒命中字詞的留言直接放行
  MAX_ATTEMPTS: 3
};

// 強烈字詞：命中就直接標記，不需要 AI 判斷
var STRONG_WORDS = [
  '去死', '死一死', '下地獄', '殺了你', '殺死你', '砍死', '幹你', '幹妳', '操你', '操妳', '你媽的', '妳媽的',
  '靠北', '靠杯', '雞掰', '機掰', '婊子', '賤人', '賤貨', '人渣', '狗東西', '腦殘', '智障', '白癡', '白痴',
  '廢物', '垃圾人', '醜八怪', '死胖子', '肥豬', '去吃屎', '吃屎', '滾開', '閉嘴', '噁爛',
  'fuck', 'fxck', 'f*ck', 'shit', 'bitch', 'asshole', 'retard', 'kys', 'kill yourself'
];

// 可能是玩笑也可能是惡意：交給 AI 看上下文
var SOFT_WORDS = [
  '垃圾', '噁心', '胖', '醜', '笨', '蠢', '討厭', '恨', '死', '滾', '87', '北七', '白目', '機車', '分手',
  '騙子', '小三', '肥', '矮', '禿', '老女人', '沒人要', '孤單一輩子', 'ugly', 'stupid', 'idiot', 'hate', 'die'
];

/** 第一層：送出當下呼叫，回傳 {status, reason}。 */
function mechanicalModeration_(msg) {
  var norm = normalizeForMatch_(msg);
  for (var i = 0; i < STRONG_WORDS.length; i++) {
    if (norm.indexOf(normalizeForMatch_(STRONG_WORDS[i])) >= 0) {
      return { status: 'flagged', reason: '含有不友善字詞' };
    }
  }
  var soft = SOFT_WORDS.some(function (w) { return norm.indexOf(normalizeForMatch_(w)) >= 0; });
  var len = Array.from(msg.replace(/\s/g, '')).length;
  if (!soft && len <= MOD.SHORT_OK_LEN) return { status: 'ok', reason: '' };
  if (!soft && onlyEmojiOrPunct_(msg)) return { status: 'ok', reason: '' };
  return { status: 'pending', reason: '' };
}

/** 去空白、全形轉半形、轉小寫，避免「去 死」「ＦＵＣＫ」繞過。 */
function normalizeForMatch_(s) {
  return String(s)
    .replace(/[！-～]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); })
    .replace(/[\s　._\-~・·*]+/g, '')
    .toLowerCase();
}

function onlyEmojiOrPunct_(s) {
  return !/[\p{L}\p{N}]/u.test(s);
}

// ────────────────────────────── 第二層：排程 ──────────────────────────────

/** 由時間觸發器每 5 分鐘呼叫一次（setup() 會建立）。 */
function processModerationQueue() {
  cleanupOldCounters_();
  var P = PropertiesService.getScriptProperties();
  if (P.getProperty('AI_ENABLED') !== 'true' || breakerOpen_()) return;

  var all = readAll_('ornaments');
  var pending = all.filter(function (o) {
    return o.mod_status === 'pending' && Number(o.mod_attempts || 0) < MOD.MAX_ATTEMPTS;
  });
  if (!pending.length) return;

  // 越快解鎖的樹優先
  var unlockOf = {};
  readAll_('trees').forEach(function (t) { unlockOf[t.tree_id] = Number(t.unlock_at); });
  pending.sort(function (a, b) {
    return (unlockOf[a.tree_id] || 0) - (unlockOf[b.tree_id] || 0) || Number(a.created_at) - Number(b.created_at);
  });

  for (var b = 0; b < MOD.MAX_RUN_BATCHES && pending.length; b++) {
    var batch = pending.splice(0, MOD.BATCH);
    try {
      var results = moderateBatch_(batch);
      batch.forEach(function (o, i) {
        var r = results[i];
        if (!r) {
          updateRow_('ornaments', o._row, { mod_attempts: Number(o.mod_attempts || 0) + 1 });
          return;
        }
        updateRow_('ornaments', o._row, {
          mod_status: r.label === 'flag' ? 'flagged' : 'ok',
          mod_reason: r.label === 'flag' ? (r.reason || 'AI 判定可能令人不舒服') : '',
          mod_attempts: Number(o.mod_attempts || 0) + 1
        });
      });
    } catch (err) {
      if (err && err.userCode === 'AI_BLOCKED') {
        // 被 WAF 擋：同樣的內容不再送第二次，改用機械判斷結案
        batch.forEach(function (o) {
          var r = resolveWithoutAi_(o);
          r.mod_attempts = MOD.MAX_ATTEMPTS;
          updateRow_('ornaments', o._row, r);
        });
        return;
      }
      // 其他錯誤（忙碌、額度）：這批維持 pending，下次排程再試
      batch.forEach(function (o) {
        updateRow_('ornaments', o._row, { mod_attempts: Number(o.mod_attempts || 0) + 1 });
      });
      return;
    }
  }
}

/**
 * 一次請求審 N 則，回傳與輸入同順序的陣列 [{label, reason}]。
 * 提示詞刻意寫得平鋪直敘：不列一長串負面字眼、不用 JSON 格式範例（引號、括號多容易被 WAF 誤判）。
 */
function moderateBatch_(batch) {
  var system = [
    '你幫忙看聖誕卡片上的祝福留言，判斷收到的人看了會不會不開心。',
    '朋友之間善意的玩笑、吐槽、自嘲、撒嬌都算可以。不確定時，以收到的人的感受為準。',
    '每則回覆一行，格式是 編號 可以，或 編號 不行 加上 10 字以內的原因。',
    '例如：',
    '1 可以',
    '2 不行 取笑外表',
    '只輸出這些行，不要其他文字。'
  ].join('\n');
  var lines = batch.map(function (o, i) {
    return (i + 1) + ' ' + modText_(o.message);
  });
  var out = llmChat_('moderation', [
    { role: 'system', content: system },
    { role: 'user', content: lines.join('\n') }
  ], { maxTokens: 40 + batch.length * 24, temperature: 0 });

  var results = [];
  String(out || '').split(/\n+/).forEach(function (line) {
    var m = line.match(/^\s*\D{0,3}?(\d{1,2})\D{0,3}?\s*(不行|可以)\s*[，,：:]?\s*(.*)$/);
    if (!m) return;
    var i = Number(m[1]) - 1;
    if (i >= 0 && i < batch.length && !results[i]) {
      results[i] = { label: m[2] === '不行' ? 'flag' : 'ok', reason: String(m[3] || '').slice(0, 20) };
    }
  });
  return results;
}

/** 送審用的文字：只留到 300 字、換行改空白、去掉看不見的字元、emoji 和容易被當成程式語法的符號。 */
function modText_(msg) {
  return Array.from(String(msg)).slice(0, 300).join('')
    .replace(/\n+/g, ' ')
    .replace(INVISIBLE_RE, '')
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, '')
    .replace(/["'`{}\[\]<>;=|$%\\]/g, ' ')
    .replace(/\s+/g, ' ').trim();
}

/** WAF 擋下時不重送同樣的內容：有「可能是玩笑也可能是惡意」字詞的先收起來，其餘放行。 */
function resolveWithoutAi_(o) {
  var norm = normalizeForMatch_(o.message);
  var soft = SOFT_WORDS.some(function (w) { return norm.indexOf(normalizeForMatch_(w)) >= 0; });
  return soft ? { mod_status: 'flagged', mod_reason: '自動檢查無法判斷，先幫你收起來' }
              : { mod_status: 'ok', mod_reason: '' };
}

/** 刪掉 3 天前的每日 AI 計數屬性，避免越積越多。 */
function cleanupOldCounters_() {
  var p = PropertiesService.getScriptProperties();
  var keep = {};
  for (var d = 0; d < 3; d++) {
    keep['llm:day:' + Utilities.formatDate(new Date(Date.now() - d * 86400000), 'Asia/Taipei', 'yyyyMMdd')] = 1;
  }
  p.getKeys().forEach(function (k) {
    if (k.indexOf('llm:day:') === 0 && !keep[k]) p.deleteProperty(k);
  });
}
