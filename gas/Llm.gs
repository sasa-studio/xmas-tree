/**
 * LLM 閘道：所有 AI 呼叫只能經過 llmChat_()。
 *
 * 支援兩個 OpenAI 相容的供應商，主要的掛掉或被擋就自動換備援：
 *   主要  LLM_BASE_URL  / LLM_API_KEY  / LLM_MODEL  / LLM_VERIFY_TLS
 *   備援  LLM2_BASE_URL / LLM2_API_KEY / LLM2_MODEL / LLM2_VERIFY_TLS（選填）
 *   例：備援用 Google AI Studio 的 Gemma
 *       LLM2_BASE_URL = https://generativelanguage.googleapis.com/v1beta/openai
 *       LLM2_MODEL    = 在 AI Studio 查到的 Gemma 模型 ID
 *   每個供應商有自己的熔斷；全域限速兩者共用。
 *
 * 依照 CWA LiteLLM 使用規範設計：
 *   規範 1  只打 POST /chat/completions（不打 /embeddings、/model/info 等）
 *   規範 2  Header 只帶 Authorization（Content-Type 由 contentType 選項帶出）
 *   規範 3  Content-Type 固定 application/json
 *   規範 4  JSON.stringify 一律是 UTF-8
 *   規範 5  Key 只放 Header，網址不帶任何參數
 *   規範 6  只用已知可用路徑
 *   規範 7  單次請求大小上限 MAX_PAYLOAD_BYTES
 *   規範 8  使用者內容先 wafSafe_() 去掉像攻擊語法的字元
 *   規範 9  不只看狀態碼，也檢查 Content-Type 與「Request Rejected」
 *   規範 10 被擋就熔斷 30 分鐘，不重試同一個供應商
 *
 * 另外的節流：
 *   - 同時只有 1 個請求在跑（全域 mutex）
 *   - 兩次請求之間至少間隔 MIN_GAP_MS
 *   - 每分鐘、每天上限（指令碼屬性 LLM_PER_MIN、LLM_PER_DAY）
 *   - 結果盡量快取在 Sheet，同樣的東西不問第二次
 */

var LLM = {
  MAX_PAYLOAD_BYTES: 12000,
  MIN_GAP_MS: 2500,
  BREAKER_MINUTES: 30,
  FAIL_TRIP: 2
};

function providers_() {
  var P = PropertiesService.getScriptProperties().getProperties();
  var list = [];
  [['p1', ''], ['p2', '2']].forEach(function (x) {
    var id = x[0], n = x[1];
    var base = String(P['LLM' + n + '_BASE_URL'] || '').replace(/\/+$/, '');
    var key = P['LLM' + n + '_API_KEY'];
    if (!base || !key) return;
    list.push({
      id: id, base: base, key: key,
      model: P['LLM' + n + '_MODEL'] || 'cwa_local-gemma-4-26b',
      verify: P['LLM' + n + '_VERIFY_TLS'] !== 'false',
      perDay: Number(P['LLM' + n + '_DAY_CAP'] || 0),     // 這個供應商自己的每日上限（0 = 不限）
      // 這個供應商只處理哪些功能（逗號分隔，空白 = 全部）。免費額度的內容可能被拿去訓練，
      // 所以預設只讓它做不含祝福內容的功能，例如 invite,design
      features: String(P['LLM' + n + '_FEATURES'] || '').split(/[,\s]+/).filter(Boolean)
    });
  });
  // LLM_ORDER：優先順序，例如 p2,p1 = 先用免費額度（p2），用完或暫停才換 CWA（p1）
  var order = String(P.LLM_ORDER || 'p1,p2').split(/[,\s]+/);
  list.sort(function (a, b) {
    var ia = order.indexOf(a.id), ib = order.indexOf(b.id);
    return (ia < 0 ? 9 : ia) - (ib < 0 ? 9 : ib);
  });
  return list;
}

/** 這個供應商今天的用量是否已達自訂上限（到了就換下一個，不必等對方回 429）。 */
function providerDayFull_(pv) {
  if (!pv.perDay) return false;
  var n = Number(PropertiesService.getScriptProperties().getProperty('llm:pday:' + pv.id + ':' + dayKey_()) || 0);
  return n >= pv.perDay;
}

function bumpProviderDay_(pv) {
  var p = PropertiesService.getScriptProperties();
  var k = 'llm:pday:' + pv.id + ':' + dayKey_();
  p.setProperty(k, String(Number(p.getProperty(k) || 0) + 1));
}

/** 額度用完（429）：暫停這個供應商，不寄信、不算故障。每日額度用完就停到隔天。 */
function pauseProvider_(id, ms, why) {
  var p = PropertiesService.getScriptProperties();
  p.setProperty('llm:breaker_until:' + id, String(Date.now() + ms));
  p.setProperty('llm:breaker_why:' + id, why + ' @ ' + new Date().toISOString());
}

function msUntilTomorrow_() {
  // Google 的免費額度在太平洋時間午夜重置，約是台灣 15:00～16:00；保守停到台灣時間 16:10
  var now = new Date();
  var tw = new Date(now.getTime() + 8 * 3600000);
  var target = Date.UTC(tw.getUTCFullYear(), tw.getUTCMonth(), tw.getUTCDate(), 16, 10) - 8 * 3600000;
  if (target <= now.getTime()) target += 86400000;
  return Math.min(target - now.getTime(), 24 * 3600000);
}

/**
 * @param {string} feature  記錄用（moderation / teaser / recap / invite / design）
 * @param {Array}  messages OpenAI 格式 [{role, content}]
 * @param {Object} opts     {maxTokens, temperature, treeId}
 * @return {string} 模型回覆文字
 */
function llmChat_(feature, messages, opts) {
  opts = opts || {};
  var P = PropertiesService.getScriptProperties().getProperties();
  if (P.AI_ENABLED !== 'true') throw aiErr_('AI_DISABLED', 'AI 功能目前關閉');
  var list = providers_().filter(function (p) {
    return !breakerOpen_(p.id) && !providerDayFull_(p) && (!p.features.length || p.features.indexOf(feature) >= 0);
  });
  if (!providers_().length) throw aiErr_('AI_DISABLED', 'AI 功能目前關閉');
  if (!list.length) throw aiErr_('AI_PAUSED', 'AI 休息中，稍後再試');

  var cleanMsgs = messages.map(function (m) { return { role: m.role, content: wafSafe_(m.content) }; });
  var lastErr = null;
  for (var i = 0; i < list.length; i++) {
    try {
      return callProvider_(list[i], feature, cleanMsgs, opts, P);
    } catch (err) {
      lastErr = err;
      // 只有「這個供應商不能用」才換下一個；額度、忙碌、內容太長等直接回報
      if (['AI_BLOCKED', 'AI_UPSTREAM', 'AI_QUOTA_PROVIDER'].indexOf(err.userCode) < 0) throw err;
    }
  }
  throw lastErr || aiErr_('AI_UPSTREAM', 'AI 暫時無法使用');
}

function callProvider_(pv, feature, msgs, opts, P) {
  if (!/^https:\/\/[^?#\s]+$/.test(pv.base)) throw aiErr_('AI_CONFIG', 'LLM 網址設定錯誤');
  // Gemma 在 Gemini API 上不支援 system 角色：併進第一則 user 訊息
  if (/gemma/i.test(pv.model) && /generativelanguage\.googleapis\.com/.test(pv.base)) {
    var sys = msgs.filter(function (m) { return m.role === 'system'; }).map(function (m) { return m.content; }).join('\n');
    var rest = msgs.filter(function (m) { return m.role !== 'system'; }).map(function (m) { return { role: m.role, content: m.content }; });
    if (sys && rest.length) rest[0].content = sys + '\n\n' + rest[0].content;
    msgs = rest.length ? rest : [{ role: 'user', content: sys }];
  }
  // Google 上的 Gemma 4 會先輸出 <thought>…</thought> 思考內容，而且無法關閉：多留額度給它
  var thinks = /gemma-4/i.test(pv.model) && /generativelanguage\.googleapis\.com/.test(pv.base);
  var payload = JSON.stringify({
    model: pv.model,
    messages: msgs,
    max_tokens: (opts.maxTokens || 400) + (thinks ? 1200 : 0),
    temperature: opts.temperature == null ? 0.3 : opts.temperature,
    stream: false
  });
  if (Utilities.newBlob(payload).getBytes().length > LLM.MAX_PAYLOAD_BYTES) {
    throw aiErr_('AI_TOO_LARGE', '內容太長');
  }

  acquireSlot_(Number(P.LLM_PER_MIN || 6), Number(P.LLM_PER_DAY || 300));
  var t0 = Date.now();
  var tag = feature + '@' + pv.id;
  bumpProviderDay_(pv);
  try {
    var res = UrlFetchApp.fetch(pv.base + '/chat/completions', {
      method: 'post',
      contentType: 'application/json',
      headers: { Authorization: 'Bearer ' + pv.key },
      payload: payload,
      muteHttpExceptions: true,
      followRedirects: false,
      validateHttpsCertificates: pv.verify
    });
    var code = res.getResponseCode();
    var h = res.getHeaders();
    var ct = String(h['Content-Type'] || h['content-type'] || '');
    var text = res.getContentText('UTF-8');

    // 規範 9：WAF 擋下時回的是 HTTP 200 + HTML
    if (/Request Rejected/i.test(text) || (code === 200 && !/application\/json/i.test(ct))) {
      var supportId = (text.match(/support ID is:\s*([0-9]+)/i) || [])[1] || '';
      tripBreaker_(pv.id, 'waf');
      aiLog_(tag, opts.treeId, 'waf_blocked', Date.now() - t0, supportId);
      alert_('waf_' + pv.id, 'AI 請求被 WAF 擋下（' + pv.id + '），已暫停該供應商 ' + LLM.BREAKER_MINUTES + ' 分鐘',
        '功能：' + feature + '\nSupport ID：' + (supportId || '（未取得）') +
        '\n\n這個供應商會自動暫停、不會重試；有設定備援的話會改用備援。若持續發生，可以拿 Support ID 跟服務提供者確認。');
      throw aiErr_('AI_BLOCKED', 'AI 暫時無法使用');
    }
    if (code === 429) {
      // 額度用完：每日額度 → 停到明天；每分鐘額度 → 停 2 分鐘。都直接換下一個供應商
      var daily = /per.?day|PerDay|daily|requests_per_day/i.test(text);
      pauseProvider_(pv.id, daily ? msUntilTomorrow_() : 2 * 60000, daily ? 'quota_day' : 'quota_min');
      aiLog_(tag, opts.treeId, daily ? 'quota_day' : 'quota_min', Date.now() - t0, text.slice(0, 120));
      throw aiErr_('AI_QUOTA_PROVIDER', 'AI 暫時無法使用');
    }
    if (code >= 500) {
      countFail_(pv.id);
      aiLog_(tag, opts.treeId, 'http_' + code, Date.now() - t0, '');
      throw aiErr_('AI_UPSTREAM', 'AI 暫時無法使用');
    }
    if (code >= 400) {
      aiLog_(tag, opts.treeId, 'http_' + code, Date.now() - t0, text.slice(0, 120));
      throw aiErr_('AI_UPSTREAM', 'AI 暫時無法使用');
    }

    var j = JSON.parse(text);
    var content = stripThought_((((j.choices || [])[0] || {}).message || {}).content || '');
    if (content === null) {            // 思考還沒結束就被截斷：當作這家失敗，換下一個
      aiLog_(tag, opts.treeId, 'thought_cut', Date.now() - t0, '');
      throw aiErr_('AI_UPSTREAM', 'AI 暫時無法使用');
    }
    resetFail_(pv.id);
    aiLog_(tag, opts.treeId, 'ok', Date.now() - t0, (j.usage && j.usage.total_tokens) || '');
    return content;
  } catch (err) {
    if (!err.userCode) {               // 連線逾時、DNS 失敗等
      countFail_(pv.id);
      aiLog_(tag, opts.treeId, 'error', Date.now() - t0, String(err).slice(0, 120));
      throw aiErr_('AI_UPSTREAM', 'AI 暫時無法使用');
    }
    throw err;
  } finally {
    releaseSlot_();
  }
}

/** 規範 8：把容易被 WAF 當成攻擊的字元換掉。 */
function wafSafe_(s) {
  return String(s == null ? '' : s)
    .replace(/</g, '＜').replace(/>/g, '＞')
    .replace(/&/g, '＆')
    .replace(/`/g, '‘')
    .replace(/\\/g, '＼')
    .replace(/\.\.\//g, '．．／')
    .replace(/[{}]/g, function (c) { return c === '{' ? '｛' : '｝'; })
    .replace(/;/g, '；').replace(/\|/g, '｜').replace(/\$/g, '＄')
    .replace(/--/g, '－－').replace(/\/\*/g, '／＊')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(INVISIBLE_RE, '');
}

/**
 * 看不見的格式字元：零寬空白、字詞連接符（U+2060，常夾在網路複製來的顏文字裡）、
 * 文字方向控制、BOM、變體選擇符等。對模型沒有意義，又容易被 WAF 當成規避手法，
 * 所以送出前一律拿掉（只影響送給 AI 的文字，留言本身不變）。
 * 2026-12-06 被 WAF 擋下的那則留言「◉⁠‿⁠◉」就夾著兩個 U+2060。
 */
var INVISIBLE_RE = /[\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180B-\u180E\u200B-\u200F\u202A-\u202E\u2060-\u206F\u3164\uFE00-\uFE0F\uFEFF\uFFA0\uFFF0-\uFFFB]/g;

/** 從模型回覆中取出第一段 JSON（模型偶爾會加 ```json 包裝）。 */
function extractJson_(text) {
  text = String(text || '').replace(/```(?:json)?/gi, '');
  var start = text.search(/[\[{]/);
  if (start < 0) return null;
  var open = text.charAt(start), close = open === '[' ? ']' : '}';
  var end = text.lastIndexOf(close);
  if (end <= start) return null;
  try { return JSON.parse(text.slice(start, end + 1)); } catch (e) { return null; }
}

// ────────────────────────────── 節流與熔斷 ──────────────────────────────

/** 全域 mutex + 間隔 + 每分鐘/每天上限。拿不到就直接放棄，不排隊硬等。 */
function acquireSlot_(perMin, perDay) {
  var cache = CacheService.getScriptCache();
  var props = PropertiesService.getScriptProperties();
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) throw aiErr_('AI_BUSY', 'AI 忙碌中，請稍後再試');
  try {
    if (cache.get('llm:busy')) throw aiErr_('AI_BUSY', 'AI 忙碌中，請稍後再試');
    var minKey = 'llm:min:' + Math.floor(Date.now() / 60000);
    var nMin = Number(cache.get(minKey) || 0);
    if (nMin >= perMin) throw aiErr_('AI_BUSY', 'AI 忙碌中，請一分鐘後再試');
    var dayKey = 'llm:day:' + dayKey_();
    var nDay = Number(props.getProperty(dayKey) || 0);
    if (nDay >= perDay) {
      alert_('quota', 'AI 今日額度已用完（' + perDay + ' 次）',
        '今天剩下的 AI 請求都會被拒絕，留言審核會排到明天。若不是預期中的用量，請檢查 ai_log 工作表。');
      throw aiErr_('AI_QUOTA', '今天的 AI 額度用完了，明天再來');
    }

    var last = Number(cache.get('llm:last') || 0);
    var wait = last + LLM.MIN_GAP_MS - Date.now();
    if (wait > 0) Utilities.sleep(Math.min(wait, LLM.MIN_GAP_MS));

    cache.put('llm:busy', '1', 90);                 // 90 秒後自動釋放，避免卡死
    cache.put(minKey, String(nMin + 1), 120);
    props.setProperty(dayKey, String(nDay + 1));
  } finally {
    lock.releaseLock();
  }
}

function releaseSlot_() {
  var cache = CacheService.getScriptCache();
  cache.put('llm:last', String(Date.now()), 600);
  cache.remove('llm:busy');
}

/** 不帶 id = 「所有供應商都熔斷了嗎」。 */
function breakerOpen_(id) {
  var p = PropertiesService.getScriptProperties();
  if (!id) {
    var list = providers_();
    return list.length > 0 && list.every(function (x) { return breakerOpen_(x.id); });
  }
  return Date.now() < Number(p.getProperty('llm:breaker_until:' + id) || 0);
}

function tripBreaker_(id, why) {
  var p = PropertiesService.getScriptProperties();
  p.setProperty('llm:breaker_until:' + id, String(Date.now() + LLM.BREAKER_MINUTES * 60000));
  p.setProperty('llm:breaker_why:' + id, why + ' @ ' + new Date().toISOString());
  p.setProperty('llm:fails:' + id, '0');
}

function countFail_(id) {
  var p = PropertiesService.getScriptProperties();
  var n = Number(p.getProperty('llm:fails:' + id) || 0) + 1;
  if (n >= LLM.FAIL_TRIP) {
    tripBreaker_(id, 'upstream_fail');
    alert_('upstream_' + id, 'AI 連續失敗（' + id + '），已暫停該供應商 ' + LLM.BREAKER_MINUTES + ' 分鐘',
      'LLM 服務連續 ' + n + ' 次逾時或回傳錯誤（5xx／429），可能是服務忙碌或連不到。詳細記錄在 ai_log 工作表。');
  } else {
    p.setProperty('llm:fails:' + id, String(n));
  }
}

function resetFail_(id) {
  PropertiesService.getScriptProperties().setProperty('llm:fails:' + id, '0');
}

function aiErr_(code, msg) { return userErr_(code, msg); }

/** 拿掉模型的思考段落；思考沒有收尾（被截斷）回 null。 */
function stripThought_(text) {
  var t = String(text || '');
  t = t.replace(/<(thought|think|thinking)>[\s\S]*?<\/\1>/gi, '');
  if (/<(thought|think|thinking)>/i.test(t)) return null;
  return t.replace(/^\s+/, '');
}

function aiLog_(feature, treeId, status, ms, note) {
  try {
    appendRow_('ai_log', { time: new Date(), feature: feature, tree_id: treeId || '', status: status, ms: ms, note: note });
  } catch (e) { /* 記錄失敗不影響主流程 */ }
}

/** 公開狀態：讓前端決定 AI 按鈕要不要變灰。 */
function aiStatus_() {
  var P = PropertiesService.getScriptProperties().getProperties();
  return {
    enabled: P.AI_ENABLED === 'true' && providers_().length > 0,
    paused: breakerOpen_()
  };
}

/** 在編輯器手動執行：解除所有熔斷。 */
function resetAiBreaker() {
  var p = PropertiesService.getScriptProperties();
  p.getKeys().forEach(function (k) {
    if (k.indexOf('llm:breaker_until:') === 0 || k.indexOf('llm:fails:') === 0) p.deleteProperty(k);
  });
  Logger.log('已解除 AI 熔斷');
}

/** 在編輯器手動執行：分別測試每個供應商（每個會消耗 1 次額度）。 */
function testLlm() {
  var P = PropertiesService.getScriptProperties().getProperties();
  providers_().forEach(function (pv) {
    try {
      var out = callProvider_(pv, 'test', [{ role: 'user', content: '請只回覆「OK」兩個字' }],
                              { maxTokens: 10, temperature: 0 }, P);
      Logger.log(pv.id + ' (' + pv.model + ')：' + out);
    } catch (e) {
      Logger.log(pv.id + ' 失敗：' + e.message);
    }
  });
}
