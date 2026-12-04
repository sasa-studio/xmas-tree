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
      // AI 不可用：這批維持 pending，下次排程再試；熔斷時直接結束
      batch.forEach(function (o) {
        updateRow_('ornaments', o._row, { mod_attempts: Number(o.mod_attempts || 0) + 1 });
      });
      return;
    }
  }
}

/** 一次請求審 N 則，回傳與輸入同順序的陣列 [{label, reason}]。 */
function moderateBatch_(batch) {
  var system = [
    '你是線上聖誕樹留言的審核員。收件人會在聖誕節打開這些祝福，有些是匿名的。',
    '請判斷每則留言會不會讓收件人難過、受傷或不舒服，例如：人身攻擊、羞辱外貌或身材、詛咒、威脅、',
    '騷擾、性暗示、歧視、惡意嘲諷、揭露隱私、挑撥感情。',
    '朋友之間明顯善意的玩笑、吐槽、自嘲、撒嬌，算 ok。不確定時，以收件人的感受為準。',
    '只輸出 JSON 陣列，不要其他文字，格式：',
    '[{"i":0,"label":"ok"},{"i":1,"label":"flag","reason":"12 字以內的原因"}]'
  ].join('\n');
  var lines = batch.map(function (o, i) {
    return '[' + i + '] ' + Array.from(String(o.message)).slice(0, 300).join('').replace(/\n+/g, ' ');
  });
  var out = llmChat_('moderation', [
    { role: 'system', content: system },
    { role: 'user', content: lines.join('\n') }
  ], { maxTokens: 60 + batch.length * 40, temperature: 0 });

  var arr = extractJson_(out);
  var results = [];
  if (Array.isArray(arr)) {
    arr.forEach(function (r) {
      var i = Number(r && r.i);
      if (i >= 0 && i < batch.length && (r.label === 'ok' || r.label === 'flag')) {
        results[i] = { label: r.label, reason: String(r.reason || '').slice(0, 20) };
      }
    });
  }
  return results;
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
