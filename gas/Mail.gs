/**
 * 開箱提醒信與名單。
 *
 * 建樹時留 email 的人，在樹解鎖後（每小時檢查一次）會收到一封提醒信。
 * 每封信附「取消訂閱」連結（Web App 網址 ?unsub=…&sig=…），點了就不再寄任何信。
 * 過期信箱由 purgeOldEmails 每天清除（見個資說明頁 docs/privacy.html）。
 *
 * 指令碼屬性：
 *   SITE_URL       前端網址，例如 https://jacky26822865.github.io/xmas-tree/（結尾要有 /）
 *   MAIL_ENABLED   true 才會寄信（預設不寄，避免還沒設定好就寄出去）
 *   MAIL_PER_RUN   每次最多寄幾封（預設 80；免費 Gmail 每天上限約 100 封）
 */

/** 建立每小時一次的寄信排程（不重複建立）。setup() 會呼叫，也可以單獨執行。 */
function setupMail() {
  var exists = ScriptApp.getProjectTriggers().some(function (t) {
    return t.getHandlerFunction() === 'sendUnlockMails';
  });
  if (!exists) ScriptApp.newTrigger('sendUnlockMails').timeBased().everyHours(1).create();
  var purge = ScriptApp.getProjectTriggers().some(function (t) {
    return t.getHandlerFunction() === 'purgeOldEmails';
  });
  if (!purge) ScriptApp.newTrigger('purgeOldEmails').timeBased().everyDays(1).atHour(4).create();
}

/** 保存期限：只用來通知解鎖的信箱，解鎖後幾天刪除（個資說明頁寫 90 天，要改兩邊一起改）。 */
var EMAIL_KEEP_DAYS = 90;

/**
 * 每天執行：刪除過期的信箱。
 * 有勾「新作品通知」而且沒取消的人保留；其餘在樹解鎖 EMAIL_KEEP_DAYS 天後清空 email 欄。
 */
function purgeOldEmails() {
  var now = Date.now();
  var keepMs = EMAIL_KEEP_DAYS * 24 * 3600 * 1000;
  var trees = {};
  readAll_('trees').forEach(function (t) { trees[String(t.tree_id)] = t; });
  var n = 0;
  readAll_('subscribers').forEach(function (s) {
    if (!s.email || !s.tree_id) return;
    if (isTrue_(s.news) && !isTrue_(s.unsubscribed)) return;
    var t = trees[String(s.tree_id)];
    var unlockAt = t ? Number(t.unlock_at) : 0;
    if (t && !(unlockAt > 0)) return;            // 找得到樹但沒有解鎖時間：保守不刪
    if (t && now < unlockAt + keepMs) return;    // 還沒到期
    updateRow_('subscribers', s._row, { email: '' });  // 樹已不存在，或已過期
    n++;
  });
  if (n) console.log('已刪除過期信箱 ' + n + ' 筆');
}

/** 排程執行：寄開箱提醒信給已解鎖、還沒通知過的樹主人。 */
function sendUnlockMails() {
  if (prop_('MAIL_ENABLED') !== 'true') return;
  var site = String(prop_('SITE_URL') || '');
  if (!/^https:\/\//.test(site)) { console.warn('SITE_URL 沒設定，略過寄信'); return; }
  var limit = Number(prop_('MAIL_PER_RUN') || 80);
  var quota = MailApp.getRemainingDailyQuota();
  limit = Math.min(limit, quota - 5);       // 留幾封給異常通知
  if (limit <= 0) return;

  var now = Date.now();
  var trees = {};
  readAll_('trees').forEach(function (t) { trees[String(t.tree_id)] = t; });

  var sent = 0;
  readAll_('subscribers').some(function (s) {
    if (sent >= limit) return true;
    if (!s.tree_id || s.notified_at || isTrue_(s.unsubscribed)) return false;
    var t = trees[String(s.tree_id)];
    if (!t || now < Number(t.unlock_at)) return false;
    try {
      MailApp.sendEmail({
        to: s.email,
        name: '沙沙跟朋友',
        subject: t.theme === 'lantern' ? '你的天燈「' + t.name + '」升空了，新年快樂 🏮' : '你的聖誕樹「' + t.name + '」可以開箱了 🎄',
        htmlBody: unlockMailHtml_(t, site, s.email)
      });
      updateRow_('subscribers', s._row, { notified_at: now });
      sent++;
    } catch (e) {
      console.error('寄信失敗', s._row, e);
    }
    return false;
  });
  if (sent) console.log('開箱提醒寄出 ' + sent + ' 封');
}

function unlockMailHtml_(t, site, email) {
  var lantern = t.theme === 'lantern';
  var treeUrl = site + (lantern ? 'lantern.html' : 'tree.html') + '?t=' + encodeURIComponent(t.tree_id);
  var unsub = unsubUrl_(email);
  var esc = function (v) { return String(v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  return '<div style="font-family:sans-serif;line-height:1.7;color:#333;max-width:520px">' +
    (lantern
      ? '<p>新年快樂！</p><p>你的天燈「<b>' + esc(t.name) + '</b>」已經升空，朋友們寫給你的新年願望都可以打開了。</p>'
      : '<p>聖誕快樂！</p><p>你種的聖誕樹「<b>' + esc(t.name) + '</b>」已經解鎖，朋友們掛的祝福都可以打開了。</p>') +
    '<p><a href="' + esc(treeUrl) + '" style="display:inline-block;background:#e5486a;color:#fff;padding:10px 20px;border-radius:999px;text-decoration:none">去開箱</a></p>' +
    '<p style="font-size:13px;color:#888">開箱要用建樹時拿到的管理碼。如果是用同一支手機或電腦打開，通常會自動帶入。</p>' +
    '<p>— 沙沙跟朋友</p>' +
    '<hr style="border:0;border-top:1px solid #eee">' +
    '<p style="font-size:12px;color:#999">你會收到這封信，是因為建立時留了這個信箱。' +
    (unsub ? '<a href="' + esc(unsub) + '" style="color:#999">取消訂閱</a>' : '') + '</p></div>';
}

/** 取消訂閱連結：用 HASH_SALT 簽名，別人無法替你取消。 */
function unsubUrl_(email) {
  var base = ScriptApp.getService().getUrl();
  if (!base) return '';
  return base + '?unsub=' + encodeURIComponent(email) + '&sig=' + hash_('unsub:' + email).slice(0, 16);
}

/** doGet 收到 ?unsub= 時呼叫。回傳要顯示的文字。 */
function handleUnsub_(p) {
  var email = cleanEmail_(p.unsub);
  if (!email || String(p.sig || '') !== hash_('unsub:' + email).slice(0, 16)) return '連結無效。';
  var n = 0;
  readAll_('subscribers').forEach(function (s) {
    if (String(s.email) === email && !isTrue_(s.unsubscribed)) { updateRow_('subscribers', s._row, { unsubscribed: true }); n++; }
  });
  return '已取消訂閱，之後不會再寄信給 ' + email + '。';
}

/** 手動測試：寄一封範例信給部署者自己。 */
function testUnlockMail() {
  var me = Session.getEffectiveUser().getEmail();
  var site = String(prop_('SITE_URL') || 'https://example.com/');
  MailApp.sendEmail({ to: me, name: '沙沙跟朋友', subject: '[測試] 開箱提醒信',
    htmlBody: unlockMailHtml_({ tree_id: 'demo', name: '測試的樹' }, site, me) });
}
