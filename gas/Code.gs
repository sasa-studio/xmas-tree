/**
 * 絨鼠聖誕樹 — Google Apps Script 後端
 *
 * 部署方式見 README.md。所有 API 都走 POST（body 為 text/plain 的 JSON），
 * 前端用 fetch 呼叫時不會觸發 CORS preflight。
 *
 * 核心原則：
 *   1. 封存在後端執行：解鎖前，任何 API 都不會把訊息內容送給擁有者。
 *   2. 管理碼與寄件人 token 只存雜湊。
 *   3. 能機械化就機械化，AI 只用在必要的地方（見 Llm.gs）。
 */

// ────────────────────────────── 設定 ──────────────────────────────

var CFG = {
  MAX_NAME: 20,
  MAX_NICK: 12,
  MAX_MSG: 300,
  PER_SENDER_PER_TREE: 5,      // 同一位寄件人在同一棵樹最多掛幾顆
  PER_TREE_PER_DAY: 300,       // 單棵樹每天最多收幾顆（防灌爆）
  TREES_PER_HOUR: 60,          // 全站每小時最多建幾棵樹
  REPORT_HIDE_THRESHOLD: 2,    // 被檢舉幾次就從公開檢視隱藏
  MAX_DRAWING: 40000,          // 手繪吊飾 data URL 最長字數（約 30KB 圖檔，Sheets 一格上限 5 萬字）
  WRITES_PER_MIN: 40,          // 全站每分鐘最多幾次寫入（掛吊飾＋建樹），保護 Apps Script 配額
  DEFAULT_TZ: 'Asia/Taipei'
};

var TREE_KEYS = ['classic', 'snowy', 'pine', 'gold', 'frost', 'sakura', 'pastel', 'round', 'spiral'];
var BG_KEYS = ['night', 'village', 'castle', 'forest', 'mountain', 'aurora', 'city', 'room', 'sunset', 'blizzard', 'candy'];
var SNOW_LEVELS = ['off', 'light', 'normal', 'heavy', 'blizzard'];
var SONGS = ['none', 'jingle', 'wish', 'silent', 'deck', 'joy'];

var ACCESSORIES = ['gift', 'letter', 'sock', 'candy', 'ball', 'bell', 'star', 'heart', 'wreath', 'snowman',
  'ginger', 'cocoa', 'mitten', 'cookie', 'flake', 'pine'];

var XMAS_CHARS = ['xmas_sasa_ball', 'xmas_sasa_gift', 'xmas_sasa_star', 'xmas_mimi', 'xmas_guadi', 'xmas_hulu', 'xmas_hulu_elf',
  'xmas_shaishai', 'xmas_gaga', 'xmas_gaga_gift', 'xmas_shishi'];
var CHAR_STICKERS = ['sasa_hi', 'sasa_love', 'sasa_great', 'sasa_congrats', 'sasa_ok', 'sasa_tea', 'sasa_think', 'sasa_wow',
  'sasa_huh', 'sasa_hungry', 'sasa_sleep', 'sasa_work', 'sasa_game', 'sasa_cry', 'sasa_angry', 'sasa_bye',
  'mimi', 'guadi', 'shaishai', 'hulu', 'gaga', 'shishi'];

var THEMES = {
  classic: {
    ornaments: ACCESSORIES.concat(XMAS_CHARS, CHAR_STICKERS),
    toppers: ['star', 'bow', 'flake', 'bell', 'xmas_sasa_star', 'xmas_hulu', 'sasa_hero'],
    trees: TREE_KEYS,
    backgrounds: BG_KEYS
  },
  chinchilla: {
    ornaments: XMAS_CHARS.concat(ACCESSORIES, CHAR_STICKERS),
    toppers: ['xmas_sasa_star', 'sasa_hero', 'xmas_hulu', 'mimi', 'guadi', 'shaishai', 'hulu', 'gaga', 'shishi', 'star', 'bow'],
    trees: TREE_KEYS,
    backgrounds: BG_KEYS
  }
};

// 新年天燈：tree_style＝主燈款式、topper＝陪你放燈的角色、ornament＝朋友放的小天燈（同樣 6 款）
var LANTERN_STYLES = ['red', 'gold', 'pink', 'blue', 'white', 'sasa'];
var LANTERN_BGS = ['pingxi', 'seaside'];
THEMES.lantern = {
  ornaments: LANTERN_STYLES,
  toppers: ['sasa_hi', 'mimi', 'guadi', 'shaishai', 'hulu', 'gaga', 'shishi'],
  trees: LANTERN_STYLES,
  backgrounds: LANTERN_BGS,
  event: 'newyear'
};

/** 各活動的開箱日與截止日（月份 0 起算）。year 是「這一季」的年份。 */
var EVENTS = {
  xmas:    { unlock: function (y) { return [y, 11, 25]; },    close: function (y) { return [y + 1, 0, 1]; } },
  newyear: { unlock: function (y) { return [y + 1, 0, 1]; },  close: function (y) { return [y + 1, 0, 8]; } }
};

var SHEETS = {
  trees: ['tree_id', 'name', 'theme', 'tree_style', 'topper', 'background', 'timezone',
          'unlock_at', 'close_at', 'owner_hash', 'accepting', 'created_at',
          'invite_json', 'invite_count', 'teaser_json', 'teaser_at', 'teaser_count', 'recap_json', 'custom_json', 'listed'],
  ornaments: ['id', 'tree_id', 'seq', 'ornament', 'nickname', 'message', 'is_public',
              'sender_hash', 'created_at', 'mod_status', 'mod_reason', 'mod_attempts', 'reported_count'],
  reports: ['ornament_id', 'tree_id', 'reason', 'created_at'],
  // 手繪吊飾的圖另外存：ornaments 表每次都整張讀，圖放這裡才不會拖慢所有請求
  drawings: ['ornament_id', 'tree_id', 'data', 'created_at'],
  ai_log: ['time', 'feature', 'tree_id', 'status', 'ms', 'note'],
  // 名單：開箱提醒（tree_id 有值）＋願意收新作品通知（news=true）。email 只存在這裡，不回傳給前端。
  subscribers: ['email', 'source', 'tree_id', 'news', 'created_at', 'notified_at', 'unsubscribed']
};

// ────────────────────────────── 初始化 ──────────────────────────────

/** 第一次部署時在編輯器手動執行一次。 */
function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet() || SpreadsheetApp.openById(prop_('SHEET_ID'));
  Object.keys(SHEETS).forEach(function (name) {
    var sh = ss.getSheetByName(name) || ss.insertSheet(name);
    var headers = SHEETS[name];
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
    sh.setFrozenRows(1);
  });

  var p = PropertiesService.getScriptProperties();
  var defaults = {
    HASH_SALT: Utilities.getUuid(),
    AI_ENABLED: 'false',
    LLM_BASE_URL: 'https://nidwedemon.cwa.gov.tw/litellm/v1',
    LLM_MODEL: 'cwa_local-gemma-4-26b',
    LLM_VERIFY_TLS: 'false',
    LLM_PER_MIN: '6',
    LLM_PER_DAY: '300',
    TEST_MODE: 'false',
    MAINTENANCE: 'false'
  };
  Object.keys(defaults).forEach(function (k) {
    if (!p.getProperty(k)) p.setProperty(k, defaults[k]);
  });

  // 背景審核排程：每 5 分鐘一次（不重複建立）
  var exists = ScriptApp.getProjectTriggers().some(function (t) {
    return t.getHandlerFunction() === 'processModerationQueue';
  });
  if (!exists) ScriptApp.newTrigger('processModerationQueue').timeBased().everyMinutes(5).create();
  setupMail();

  Logger.log('setup 完成。記得到「專案設定 → 指令碼屬性」填入 LLM_API_KEY，並把 AI_ENABLED 改成 true。');
}

// ────────────────────────────── 路由 ──────────────────────────────

var ROUTES = {
  createTree: createTree_,
  getTree: getTree_,
  addOrnament: addOrnament_,
  getMine: getMine_,
  report: report_,
  ownerGet: ownerGet_,
  ownerUpdate: ownerUpdate_,
  ownerHide: ownerHide_,
  ownerSubscribe: ownerSubscribe_,
  aiStatus: aiStatus_,
  aiInvite: aiInvite_,
  aiTeaser: aiTeaser_,
  aiRecap: aiRecap_,
  aiDesign: aiDesign_,
  leaderboard: leaderboard_
};

var WRITE_ACTIONS = {
  createTree: 'public', addOrnament: 'public', report: 'public', aiDesign: 'public',
  ownerUpdate: 'owner', ownerHide: 'owner', ownerSubscribe: 'owner', aiInvite: 'owner', aiTeaser: 'owner', aiRecap: 'owner'
};

function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.unsub) return HtmlService.createHtmlOutput('<meta name="viewport" content="width=device-width"><p style="font:16px sans-serif;padding:24px">' +
    handleUnsub_(p).replace(/[<>&]/g, '') + '</p>');
  return json_({ ok: true, service: 'chinchilla-xmas-tree', time: Date.now() });
}

function doPost(e) {
  try {
    var req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var fn = ROUTES[req.action];
    if (!fn) throw userErr_('UNKNOWN_ACTION', '未知的操作');
    // 緊急維護開關：指令碼屬性 MAINTENANCE=true 時，只開放讀取
    if (WRITE_ACTIONS[req.action] && prop_('MAINTENANCE') === 'true') {
      throw userErr_('MAINTENANCE', '系統維護中，暫時無法寫入，請稍後再來');
    }
    if (WRITE_ACTIONS[req.action] === 'public') {
      bumpCounter_('writes:' + Math.floor(Date.now() / 60000), CFG.WRITES_PER_MIN, 120, '現在人有點多，請過一分鐘再試');
    }
    var data = fn(req);
    return json_({ ok: true, data: data, now: Date.now() });
  } catch (err) {
    if (err && err.userCode) return json_({ ok: false, code: err.userCode, error: err.message });
    console.error(err && err.stack || err);
    return json_({ ok: false, code: 'SERVER_ERROR', error: '伺服器忙碌，請稍後再試' });
  }
}

// ────────────────────────────── 建樹 ──────────────────────────────

function createTree_(req) {
  verifyTurnstile_(req.turnstile);
  bumpCounter_('trees:' + hourKey_(), CFG.TREES_PER_HOUR, 3600, '目前建樹的人太多了，請稍後再試');

  var theme = THEMES[req.theme] ? req.theme : 'classic';
  var T = THEMES[theme];
  var name = cleanText_(req.name, CFG.MAX_NAME);
  if (!name) throw userErr_('BAD_NAME', '請輸入樹的名字');
  var tz = validTz_(req.timezone);

  var now = Date.now();
  var ev = EVENTS[T.event || 'xmas'];
  var season = seasonYear_(now, tz);
  var u = ev.unlock(season), c = ev.close(season);
  var unlockAt = localMidnight_(u[0], u[1], u[2], tz);
  var closeAt = localMidnight_(c[0], c[1], c[2], tz);
  if (prop_('TEST_MODE') === 'true') {      // 測試模式：5 分鐘後解鎖、7 天後截止
    unlockAt = now + 5 * 60 * 1000;
    closeAt = now + 7 * 86400 * 1000;
  }
  if (now >= closeAt) throw userErr_('SEASON_OVER', '今年的收件期已經結束囉');

  var treeId = randId_(10);
  var ownerCode = [randId_(4), randId_(4), randId_(4), randId_(4)].join('-');

  appendRow_('trees', {
    tree_id: treeId,
    name: name,
    theme: theme,
    tree_style: pick_(req.treeStyle, T.trees),
    topper: pick_(req.topper, T.toppers),
    background: pick_(req.background, T.backgrounds),
    timezone: tz,
    unlock_at: unlockAt,
    close_at: closeAt,
    owner_hash: hash_(ownerCode),
    accepting: true,
    created_at: now,
    invite_count: 0,
    teaser_count: 0,
    custom_json: JSON.stringify(cleanCustom_(req.custom))
  });

  var email = cleanEmail_(req.email);
  if (email) {
    appendRow_('subscribers', { email: email, source: theme === 'lantern' ? 'lantern-create' : 'xmas-create', tree_id: treeId, news: !!req.emailNews,
                                created_at: now, notified_at: '', unsubscribed: false });
  }

  return { treeId: treeId, ownerCode: ownerCode, unlockAt: unlockAt, closeAt: closeAt };
}

/** 只接受一般 email 格式，其餘當成沒填（不報錯，免得擋到建樹）。 */
function cleanEmail_(v) {
  var e = String(v || '').trim().toLowerCase();
  if (e.length > 100 || !/^[^\s@<>"',;]+@[^\s@<>"',;]+\.[a-z]{2,}$/.test(e)) return '';
  return e;
}

// ────────────────────────────── 公開檢視 ──────────────────────────────

function getTree_(req) {
  var tree = findTree_(req.treeId);
  var orns = ornamentsOf_(tree.tree_id);
  var pics = hasDrawing_(orns) ? drawingsOf_(tree.tree_id) : {};
  return {
    tree: publicTree_(tree, orns.length),
    ornaments: orns.map(function (o) {
      // 手繪吊飾：被樹主隱藏、或被檢舉達門檻，就只顯示預設外框
      var showPic = o.mod_status !== 'hidden' && Number(o.reported_count || 0) < CFG.REPORT_HIDE_THRESHOLD;
      // 聖誕樹：祝福內容只給樹主（ownerGet）和寄件人自己（getMine），這裡一律不回傳，舊資料選了公開也一樣。
      // 新年天燈：開燈後才回傳寄件人選擇公開的願望。
      var showMsg = tree.theme === 'lantern' && Date.now() >= Number(tree.unlock_at) && isTrue_(o.is_public) && o.mod_status === 'ok' &&
                    Number(o.reported_count || 0) < CFG.REPORT_HIDE_THRESHOLD;
      return {
        id: o.id,
        seq: Number(o.seq),
        ornament: o.ornament,
        nickname: o.nickname || '',
        isPublic: isTrue_(o.is_public),
        message: showMsg ? o.message : null,
        drawing: o.ornament === 'drawing' && showPic ? (pics[o.id] || null) : null
      };
    })
  };
}

function publicTree_(t, count) {
  return {
    treeId: t.tree_id,
    name: t.name,
    theme: t.theme,
    treeStyle: t.tree_style,
    topper: t.topper,
    background: t.background,
    timezone: t.timezone,
    unlockAt: Number(t.unlock_at),
    closeAt: Number(t.close_at),
    accepting: isTrue_(t.accepting) && Date.now() < Number(t.close_at),
    custom: parseJson_(t.custom_json) || {},
    listed: isTrue_(t.listed),
    count: count
  };
}

/** 自訂外觀：顏色只接受 #RRGGBB（燈串最多 3 色），雪量與音樂只接受固定選項。 */
function cleanCustom_(c) {
  c = c || {};
  var hex = function (v) { return /^#[0-9a-fA-F]{6}$/.test(String(v || '')) ? String(v).toLowerCase() : null; };
  var out = {};
  if (hex(c.treeColor)) out.treeColor = hex(c.treeColor);
  if (Array.isArray(c.lightColors)) {
    var l = c.lightColors.map(hex).filter(Boolean).slice(0, 3);
    if (l.length) out.lightColors = l;
  }
  if (SNOW_LEVELS.indexOf(c.snow) >= 0) out.snow = c.snow;
  if (SONGS.indexOf(c.song) >= 0) out.song = c.song;
  return out;
}

// ────────────────────────────── 掛吊飾 ──────────────────────────────

function addOrnament_(req) {
  verifyTurnstile_(req.turnstile);
  var tree = findTree_(req.treeId);
  var now = Date.now();
  if (!isTrue_(tree.accepting)) throw userErr_('PAUSED', '這棵樹暫停收件中');
  if (now >= Number(tree.close_at)) throw userErr_('CLOSED', '這棵樹已經截止收件');

  var T = THEMES[tree.theme] || THEMES.classic;
  var drawing = null;
  if (req.ornament === 'drawing' && tree.theme !== 'lantern') {
    drawing = cleanDrawing_(req.drawing);
    if (!drawing) throw userErr_('BAD_DRAWING', '畫的圖讀不到，請再畫一次');
  } else if (T.ornaments.indexOf(req.ornament) < 0) throw userErr_('BAD_ORNAMENT', '請選一顆吊飾');
  var msg = cleanText_(req.message, CFG.MAX_MSG, true);
  if (!msg) throw userErr_('EMPTY', '請寫下你的祝福');
  var nick = cleanText_(req.nickname, CFG.MAX_NICK);
  var token = String(req.senderToken || '');
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) throw userErr_('BAD_TOKEN', '請重新整理頁面');
  var senderHash = hash_(tree.tree_id + ':' + token);

  bumpCounter_('tree:' + tree.tree_id + ':' + dayKey_(), CFG.PER_TREE_PER_DAY, 86400,
               '這棵樹今天收到太多吊飾了，明天再來吧');

  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var orns = ornamentsOf_(tree.tree_id);
    var mine = orns.filter(function (o) { return o.sender_hash === senderHash; }).length;
    if (mine >= CFG.PER_SENDER_PER_TREE) {
      throw userErr_('TOO_MANY', tree.theme === 'lantern' ? '每個人最多放 ' + CFG.PER_SENDER_PER_TREE + ' 盞小天燈喔' : '每個人在同一棵樹最多掛 ' + CFG.PER_SENDER_PER_TREE + ' 顆喔');
    }
    var pre = mechanicalModeration_(msg);   // 見 Moderation.gs
    var row = {
      id: randId_(12),
      tree_id: tree.tree_id,
      seq: orns.length + 1,
      ornament: req.ornament,
      nickname: nick,
      message: msg,
      is_public: !!req.isPublic,
      sender_hash: senderHash,
      created_at: now,
      mod_status: pre.status,
      mod_reason: pre.reason || '',
      mod_attempts: 0,
      reported_count: 0
    };
    appendRow_('ornaments', row);
    if (drawing) appendRow_('drawings', { ornament_id: row.id, tree_id: tree.tree_id, data: drawing, created_at: now });
    return { id: row.id, seq: row.seq };
  } finally {
    lock.releaseLock();
  }
}

/** 寄件人隨時看得到自己寫的內容。 */
function getMine_(req) {
  var tree = findTree_(req.treeId);
  var token = String(req.senderToken || '');
  if (!token) return [];
  var h = hash_(tree.tree_id + ':' + token);
  var mine = ornamentsOf_(tree.tree_id).filter(function (o) { return o.sender_hash === h; });
  var pics = hasDrawing_(mine) ? drawingsOf_(tree.tree_id) : {};
  return mine.map(function (o) {
      return { id: o.id, seq: Number(o.seq), ornament: o.ornament, nickname: o.nickname,
               message: o.message, isPublic: isTrue_(o.is_public), createdAt: Number(o.created_at),
               drawing: o.ornament === 'drawing' ? (pics[o.id] || null) : null };
    });
}

function report_(req) {
  var tree = findTree_(req.treeId);
  var reason = cleanText_(req.reason, 100) || '未填寫';
  bumpCounter_('report:' + tree.tree_id + ':' + hourKey_(), 30, 3600, '檢舉次數過多，請稍後再試');
  var r = findOrnamentRow_(tree.tree_id, req.ornamentId);
  appendRow_('reports', { ornament_id: r.obj.id, tree_id: tree.tree_id, reason: reason, created_at: Date.now() });
  updateRow_('ornaments', r.row, { reported_count: Number(r.obj.reported_count || 0) + 1 });
  return { reported: true };
}

// ────────────────────────────── 擁有者 ──────────────────────────────

function ownerGet_(req) {
  var tree = ownerTree_(req);
  var orns = ornamentsOf_(tree.tree_id);
  var unlocked = Date.now() >= Number(tree.unlock_at);
  var stats = { total: orns.length, ok: 0, pending: 0, flagged: 0, hidden: 0 };
  orns.forEach(function (o) {
    var s = o.mod_status;
    if (s === 'ok') stats.ok++;
    else if (s === 'flagged') stats.flagged++;
    else if (s === 'hidden') stats.hidden++;
    else stats.pending++;
  });

  var out = {
    tree: publicTree_(tree, orns.length),
    unlocked: unlocked,
    stats: stats,
    invite: parseJson_(tree.invite_json),
    inviteLeft: Math.max(0, 3 - Number(tree.invite_count || 0)),
    teaser: parseJson_(tree.teaser_json),
    recap: unlocked ? parseJson_(tree.recap_json) : null,
    ornaments: null,
    hasEmail: hasSubscriber_(tree.tree_id)
  };

  // ★ 封存：解鎖前絕不回傳訊息內容
  if (unlocked) {
    var pics = hasDrawing_(orns) ? drawingsOf_(tree.tree_id) : {};
    out.ornaments = orns.map(function (o) {
      return {
        drawing: o.ornament === 'drawing' ? (pics[o.id] || null) : null,
        id: o.id, seq: Number(o.seq), ornament: o.ornament, nickname: o.nickname || '',
        message: o.message, isPublic: isTrue_(o.is_public), createdAt: Number(o.created_at),
        status: o.mod_status, reason: o.mod_reason || '', reported: Number(o.reported_count || 0)
      };
    });
  }
  return out;
}

/** 收件開關、改外觀、改名字（不影響已收到的吊飾）。 */
function ownerUpdate_(req) {
  var tree = ownerTree_(req);
  var T = THEMES[tree.theme] || THEMES.classic;
  var patch = {};
  if (typeof req.accepting === 'boolean') patch.accepting = req.accepting;
  if (typeof req.listed === 'boolean') {
    // 上榜前先用字詞清單檢查樹名，不友善的名字不能公開
    if (req.listed && mechanicalModeration_(String(req.name || tree.name)).status === 'flagged') {
      throw userErr_('BAD_NAME', '樹的名字有不適合公開的字，改個名字再公開吧');
    }
    patch.listed = req.listed;
  }
  if (req.treeStyle && T.trees.indexOf(req.treeStyle) >= 0) patch.tree_style = req.treeStyle;
  if (req.topper && T.toppers.indexOf(req.topper) >= 0) patch.topper = req.topper;
  if (req.background && T.backgrounds.indexOf(req.background) >= 0) patch.background = req.background;
  if (req.name) {
    var n = cleanText_(req.name, CFG.MAX_NAME);
    if (n) patch.name = n;
  }
  if (req.custom) {
    var merged = parseJson_(tree.custom_json) || {};
    var inc = req.custom;
    ['treeColor', 'lightColors', 'snow', 'song'].forEach(function (k) {
      if (inc[k] === null) delete merged[k];
      else if (inc[k] !== undefined) merged[k] = inc[k];
    });
    patch.custom_json = JSON.stringify(cleanCustom_(merged));
  }
  if (patch.name && isTrue_(tree.listed) && patch.listed !== false &&
      mechanicalModeration_(patch.name).status === 'flagged') {
    patch.listed = false;          // 改成不友善的名字就自動下榜
  }
  updateRow_('trees', tree._row, patch);
  if ('listed' in patch || patch.name) CacheService.getScriptCache().remove('leaderboard:v1');
  return { updated: Object.keys(patch) };
}

/** 這棵樹是否已有（沒取消的）提醒信箱。 */
function hasSubscriber_(treeId) {
  return readAll_('subscribers').some(function (s) {
    return String(s.tree_id) === String(treeId) && !isTrue_(s.unsubscribed);
  });
}

/** 舊樹主補留信箱：解鎖時寄開箱提醒。每棵樹最多 3 個信箱。 */
function ownerSubscribe_(req) {
  var tree = ownerTree_(req);
  var email = cleanEmail_(req.email);
  if (!email) throw userErr_('BAD_EMAIL', 'Email 格式好像不太對，再檢查一下');
  var rows = readAll_('subscribers').filter(function (s) { return String(s.tree_id) === String(tree.tree_id); });
  var same = rows.filter(function (s) { return String(s.email) === email; })[0];
  if (same) {
    if (isTrue_(same.unsubscribed)) updateRow_('subscribers', same._row, { unsubscribed: false });
    return { subscribed: true };
  }
  if (rows.length >= 3) throw userErr_('TOO_MANY', '這棵樹已經留了好幾個信箱了');
  appendRow_('subscribers', { email: email, source: tree.theme === 'lantern' ? 'lantern-owner' : 'xmas-owner', tree_id: tree.tree_id,
                              news: !!req.emailNews, created_at: Date.now(), notified_at: '', unsubscribed: false });
  return { subscribed: true };
}

/** 擁有者手動隱藏或還原某顆吊飾。 */
function ownerHide_(req) {
  var tree = ownerTree_(req);
  var r = findOrnamentRow_(tree.tree_id, req.ornamentId);
  updateRow_('ornaments', r.row, {
    mod_status: req.hidden ? 'hidden' : 'ok',
    mod_reason: req.hidden ? '擁有者隱藏' : '擁有者確認'
  });
  return { hidden: !!req.hidden };
}

function ownerTree_(req) {
  var tree = findTree_(req.treeId);
  var code = String(req.ownerCode || '').trim().toLowerCase();
  if (!code || hash_(code) !== tree.owner_hash) throw userErr_('NOT_OWNER', '管理碼不正確');
  return tree;
}

// ────────────────────────────── 時間 ──────────────────────────────

/** 該時區的某日 00:00 對應的 epoch ms（處理夏令時間）。 */
function localMidnight_(y, m, d, tz) {
  var guess = Date.UTC(y, m, d);
  var off = tzOffsetMin_(new Date(guess), tz);
  var t = guess - off * 60000;
  var off2 = tzOffsetMin_(new Date(t), tz);
  if (off2 !== off) t = guess - off2 * 60000;
  return t;
}

function tzOffsetMin_(date, tz) {
  var z = Utilities.formatDate(date, tz, 'Z');      // 例如 +0800
  var sign = z.charAt(0) === '-' ? -1 : 1;
  return sign * (Number(z.substr(1, 2)) * 60 + Number(z.substr(3, 2)));
}

/** 1 月建的樹算上一季（避免 1/1 之後建出明年才開的樹）。 */
function seasonYear_(now, tz) {
  var y = Number(Utilities.formatDate(new Date(now), tz, 'yyyy'));
  var m = Number(Utilities.formatDate(new Date(now), tz, 'M'));
  return m === 1 ? y - 1 : y;
}

function validTz_(tz) {
  tz = String(tz || '');
  if (!/^[A-Za-z_]+(\/[A-Za-z0-9_+-]+){0,2}$/.test(tz)) return CFG.DEFAULT_TZ;
  try { Utilities.formatDate(new Date(), tz, 'Z'); return tz; } catch (e) { return CFG.DEFAULT_TZ; }
}

function dayKey_() { return Utilities.formatDate(new Date(), 'Asia/Taipei', 'yyyyMMdd'); }
function hourKey_() { return Utilities.formatDate(new Date(), 'Asia/Taipei', 'yyyyMMddHH'); }

// ────────────────────────────── Sheet 工具 ──────────────────────────────

var _ss = null;
function ss_() {
  if (_ss) return _ss;
  _ss = SpreadsheetApp.getActiveSpreadsheet() || SpreadsheetApp.openById(prop_('SHEET_ID'));
  ensureHeaders_(_ss);
  return _ss;
}

/** 新增欄位時自動補上標題列（每 6 小時最多檢查一次）。 */
function ensureHeaders_(ss) {
  var cache = CacheService.getScriptCache();
  if (cache.get('hdr:v4')) return;
  Object.keys(SHEETS).forEach(function (name) {
    var sh = ss.getSheetByName(name) || ss.insertSheet(name);
    var want = SHEETS[name];
    var have = sh.getRange(1, 1, 1, want.length).getValues()[0];
    if (want.some(function (h, i) { return have[i] !== h; })) sh.getRange(1, 1, 1, want.length).setValues([want]);
  });
  cache.put('hdr:v4', '1', 21600);
}

function readAll_(name) {
  var sh = ss_().getSheetByName(name);
  var values = sh.getDataRange().getValues();
  var headers = values.shift() || [];
  return values.map(function (row, i) {
    var o = { _row: i + 2 };
    headers.forEach(function (h, j) { o[h] = row[j]; });
    return o;
  });
}

function appendRow_(name, obj) {
  var headers = SHEETS[name];
  var row = headers.map(function (h) { return obj[h] === undefined ? '' : obj[h]; });
  // 以 ' 開頭的字串會被 Sheets 當成文字，避免使用者輸入 =公式 被執行
  row = row.map(function (v) { return (typeof v === 'string' && /^[=+\-@]/.test(v)) ? "'" + v : v; });
  ss_().getSheetByName(name).appendRow(row);
}

function updateRow_(name, rowIndex, patch) {
  var sh = ss_().getSheetByName(name);
  var headers = SHEETS[name];
  Object.keys(patch).forEach(function (k) {
    var col = headers.indexOf(k);
    if (col < 0) return;
    var v = patch[k];
    if (typeof v === 'string' && /^[=+\-@]/.test(v)) v = "'" + v;
    sh.getRange(rowIndex, col + 1).setValue(v);
  });
}

function findTree_(treeId) {
  treeId = String(treeId || '');
  if (!/^[a-z0-9]{6,16}$/.test(treeId)) throw userErr_('NO_TREE', '找不到這棵樹');
  var t = readAll_('trees').filter(function (r) { return String(r.tree_id) === treeId; })[0];
  if (!t) throw userErr_('NO_TREE', '找不到這棵樹');
  return t;
}

function ornamentsOf_(treeId) {
  return readAll_('ornaments')
    .filter(function (o) { return String(o.tree_id) === String(treeId); })
    .sort(function (a, b) { return Number(a.seq) - Number(b.seq); });
}

function findOrnamentRow_(treeId, ornamentId) {
  var o = ornamentsOf_(treeId).filter(function (x) { return String(x.id) === String(ornamentId); })[0];
  if (!o) throw userErr_('NO_ORNAMENT', '找不到這顆吊飾');
  return { row: o._row, obj: o };
}

// ────────────────────────────── 手繪吊飾 ──────────────────────────────

/** 只收 PNG／WebP 的 data URL，檢查長度與檔頭，其餘一律拒收。 */
function cleanDrawing_(v) {
  var s = String(v || '');
  if (s.length > CFG.MAX_DRAWING) return null;
  var m = s.match(/^data:image\/(png|webp);base64,([A-Za-z0-9+\/]+={0,2})$/);
  if (!m) return null;
  var b;
  try { b = Utilities.base64Decode(m[2]); } catch (e) { return null; }
  if (b.length < 32) return null;
  var hex = function (i, n) { return b.slice(i, i + n).map(function (x) { return ('0' + (x & 255).toString(16)).slice(-2); }).join(''); };
  var ok = m[1] === 'png' ? hex(0, 8) === '89504e470d0a1a0a' : (hex(0, 4) === '52494646' && hex(8, 4) === '57454250');
  return ok ? s : null;
}

function hasDrawing_(orns) {
  return orns.some(function (o) { return o.ornament === 'drawing'; });
}

/** 這棵樹的手繪圖 { ornament_id: data }。用 TextFinder 只讀相關列，不整張讀。 */
function drawingsOf_(treeId) {
  var sh = ss_().getSheetByName('drawings');
  var out = {};
  var last = sh.getLastRow();
  if (last < 2) return out;
  var cells = sh.getRange(2, 2, last - 1, 1).createTextFinder(String(treeId)).matchEntireCell(true).findAll();
  if (!cells.length) return out;
  var rows = cells.map(function (c) { return 'A' + c.getRow() + ':C' + c.getRow(); });
  sh.getRangeList(rows).getRanges().forEach(function (r) {
    var v = r.getValues()[0];
    out[v[0]] = v[2];
  });
  return out;
}

// ────────────────────────────── 排行榜 ──────────────────────────────

/**
 * 公開的樹（主人自己打開「公開到排行榜」才會出現）。只回傳樹名、外觀與祝福數，不含任何留言。
 * 結果快取 5 分鐘，人多時不會每次都掃整張試算表。
 */
function leaderboard_() {
  var cache = CacheService.getScriptCache();
  var hit = cache.get('leaderboard:v1');
  if (hit) return JSON.parse(hit);
  var now = Date.now();
  var trees = readAll_('trees').filter(function (t) {
    return isTrue_(t.listed) && now < Number(t.close_at) && t.theme !== 'lantern';   // 天燈不進聖誕樹排行榜
  });
  var counts = {};
  readAll_('ornaments').forEach(function (o) {
    if (o.mod_status === 'hidden') return;
    counts[o.tree_id] = (counts[o.tree_id] || 0) + 1;
  });
  var card = function (t) {
    return {
      treeId: String(t.tree_id), name: String(t.name), theme: t.theme, treeStyle: t.tree_style,
      topper: t.topper, background: t.background, count: counts[t.tree_id] || 0,
      createdAt: Number(t.created_at), unlockAt: Number(t.unlock_at)
    };
  };
  var all = trees.map(card);
  var out = {
    top: all.slice().sort(function (a, b) { return b.count - a.count || a.createdAt - b.createdAt; }).slice(0, 20),
    fresh: all.slice().sort(function (a, b) { return b.createdAt - a.createdAt; }).slice(0, 12),
    total: all.length,
    // 隨便逛逛用：最多 60 棵的 id
    pool: all.map(function (c) { return c.treeId; }).slice(-60),
    at: now
  };
  cache.put('leaderboard:v1', JSON.stringify(out), 300);
  return out;
}

// ────────────────────────────── 雜項工具 ──────────────────────────────

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function userErr_(code, msg) { var e = new Error(msg); e.userCode = code; return e; }

function prop_(k) { return PropertiesService.getScriptProperties().getProperty(k); }

function isTrue_(v) { return v === true || v === 'TRUE' || v === 'true'; }

function pick_(v, list) { return list.indexOf(v) >= 0 ? v : list[0]; }

function parseJson_(s) {
  if (!s) return null;
  try { return JSON.parse(s); } catch (e) { return null; }
}

/** 去掉控制字元、修剪長度。multiline=true 時保留換行（最多 3 個連續）。 */
function cleanText_(s, max, multiline) {
  s = String(s == null ? '' : s);
  s = s.replace(/[\u0000-\u0009\u000B-\u001F\u007F​-‏‪-‮]/g, '');
  s = multiline ? s.replace(/\n{4,}/g, '\n\n\n') : s.replace(/\s+/g, ' ');
  s = s.trim();
  return Array.from(s).slice(0, max).join('');
}

function randId_(n) {
  var chars = 'abcdefghijkmnpqrstuvwxyz23456789';   // 去掉容易看錯的 l、o、0、1
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Math.random());
  var out = '';
  for (var i = 0; out.length < n; i++) out += chars.charAt((bytes[i % bytes.length] + 256 + i * 7) % chars.length);
  return out;
}

function hash_(s) {
  var salt = prop_('HASH_SALT') || '';
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + '|' + s, Utilities.Charset.UTF_8);
  return bytes.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}

/** 用 CacheService 做計數器型限流。 */
function bumpCounter_(key, max, ttlSec, msg) {
  var cache = CacheService.getScriptCache();
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var n = Number(cache.get('c:' + key) || 0);
    if (n >= max) {
      noteLimitHit_(key.split(':')[0]);
      throw userErr_('RATE_LIMIT', msg);
    }
    cache.put('c:' + key, String(n + 1), ttlSec);
  } finally {
    lock.releaseLock();
  }
}

/** 有設定 TURNSTILE_SECRET 才驗證（Cloudflare Turnstile，免費）。 */
function verifyTurnstile_(token) {
  var secret = prop_('TURNSTILE_SECRET');
  if (!secret) return;
  if (!token) { noteCaptchaFail_(); throw userErr_('CAPTCHA', '請先完成驗證'); }
  var res = UrlFetchApp.fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'post',
    payload: { secret: secret, response: token },
    muteHttpExceptions: true
  });
  var j = parseJson_(res.getContentText()) || {};
  if (!j.success) { noteCaptchaFail_(); throw userErr_('CAPTCHA', '驗證失敗，請再試一次'); }
}
