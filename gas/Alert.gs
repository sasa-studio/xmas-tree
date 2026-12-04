/**
 * 異常通知：寄 Email 給 ALERT_EMAIL（沒填就寄給部署者）。
 * 同一類事件 30 分鐘內最多寄一封。
 *
 * 指令碼屬性：
 *   ALERT_EMAIL          收件信箱
 *   ALERT_LIMIT_HITS     1 小時內被限流擋下幾次就通知（預設 30）
 *   ALERT_CAPTCHA_FAILS  1 小時內 Turnstile 失敗幾次就通知（預設 30）
 *   AUTO_LOCKDOWN        true = 10 分鐘內被擋超過 LOCKDOWN_HITS 次就自動開維護模式（預設 false）
 *   LOCKDOWN_HITS        預設 200
 */

var ALERT = { COOLDOWN_SEC: 1800 };

/** 寄通知（有冷卻）。type 用來做冷卻分組。 */
function alert_(type, subject, body) {
  try {
    var cache = CacheService.getScriptCache();
    if (cache.get('alert:' + type)) return;
    cache.put('alert:' + type, '1', ALERT.COOLDOWN_SEC);
    var to = prop_('ALERT_EMAIL') || Session.getEffectiveUser().getEmail();
    if (!to) return;
    var sheetUrl = '';
    try { sheetUrl = ss_().getUrl(); } catch (e) {}
    MailApp.sendEmail({
      to: to,
      subject: '[聖誕樹] ' + subject,
      body: body + '\n\n時間：' + Utilities.formatDate(new Date(), 'Asia/Taipei', 'yyyy-MM-dd HH:mm:ss') +
            '\n試算表：' + sheetUrl +
            '\n\n緊急處理：Apps Script → 專案設定 → 指令碼屬性，把 MAINTENANCE 改成 true 就會停止所有寫入。'
    });
  } catch (e) {
    console.error('alert failed', e);
  }
}

/** 被限流擋下時呼叫：累計、超過門檻就通知，必要時自動封鎖。 */
function noteLimitHit_(key) {
  try {
    var cache = CacheService.getScriptCache();
    var hk = 'hits:h:' + hourKey_();
    var tk = 'hits:10m:' + Math.floor(Date.now() / 600000);
    var h = Number(cache.get(hk) || 0) + 1;
    var t = Number(cache.get(tk) || 0) + 1;
    cache.put(hk, String(h), 3700);
    cache.put(tk, String(t), 700);
    var last = 'hits:last';
    cache.put(last, String(key).slice(0, 80), 3700);

    var threshold = Number(prop_('ALERT_LIMIT_HITS') || 30);
    if (h === threshold || (h > threshold && h % (threshold * 5) === 0)) {
      alert_('limit', '疑似灌爆：1 小時內已擋下 ' + h + ' 次請求',
        '最近被擋的類型：' + key + '\n\n限流已在運作，資料不會被灌爆；若持續增加可以考慮開啟維護模式。');
    }
    if (prop_('AUTO_LOCKDOWN') === 'true' && t >= Number(prop_('LOCKDOWN_HITS') || 200) && prop_('MAINTENANCE') !== 'true') {
      PropertiesService.getScriptProperties().setProperty('MAINTENANCE', 'true');
      alert_('lockdown', '已自動開啟維護模式',
        '10 分鐘內被擋下 ' + t + ' 次請求，系統已自動停止所有寫入（讀取仍正常）。\n' +
        '確認狀況後，把指令碼屬性 MAINTENANCE 改回 false 即可恢復。');
    }
  } catch (e) { /* 通知失敗不影響主流程 */ }
}

function noteCaptchaFail_() {
  try {
    var cache = CacheService.getScriptCache();
    var k = 'captcha:h:' + hourKey_();
    var n = Number(cache.get(k) || 0) + 1;
    cache.put(k, String(n), 3700);
    var threshold = Number(prop_('ALERT_CAPTCHA_FAILS') || 30);
    if (n === threshold) {
      alert_('captcha', '機器人驗證失敗次數異常（1 小時 ' + n + ' 次）',
        '可能有程式在嘗試自動送出。驗證失敗的請求都已被擋下，不會寫入資料。');
    }
  } catch (e) {}
}

/** 在編輯器手動執行：測試能不能收到通知信。 */
function testAlert() {
  CacheService.getScriptCache().remove('alert:test');
  alert_('test', '通知測試', '如果你收到這封信，代表異常通知設定成功。');
  Logger.log('已寄出測試信');
}
