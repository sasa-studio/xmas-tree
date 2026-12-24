import { CONFIG } from './config.js';
import { THEMES, LABELS, ornLabel, PER_PAGE, SNOW_LEVELS, CHAR_ASSETS, XMAS_CHARS, renderScene, renderBackdrop, ornamentSvg, snowLevel, isDarkBg, esc, withDrawings } from './art.js';
import { api, DEMO, senderToken, getOwnerCode, setOwnerCode, forgetOwnerCode, safeGet, safeSet, demoUnlocked, setDemoUnlocked } from './api.js';
import { RELATIONS, TONES, randomTemplate } from './templates.js';
import { $, $$, toast, modal, copyText, countdownText, fmtDate, busy, mountTurnstile } from './ui.js';
import { treeUrl, lineShareUrl, systemShare, downloadCard } from './share.js';
import { Stage } from './stage.js';
import { music, SONG_IDS } from './music.js';
import { igCardHtml } from './promo.js';
import { setupRemind } from './remind.js';

const treeId = new URLSearchParams(location.search).get('t') || '';

// 管理連結 #k=xxxx：存起來後立刻從網址拿掉，避免截圖或轉傳時外流
const hashCode = (location.hash.match(/k=([a-z0-9-]{8,40})/i) || [])[1];
// 這台裝置原本沒有這棵樹的管理碼、是靠連結才拿到 → 驗證成功後提醒對方（常見情況：樹主把管理連結誤傳給朋友）
let viaLink = false;
if (hashCode && treeId) {
  viaLink = getOwnerCode(treeId) !== hashCode.toLowerCase();
  setOwnerCode(treeId, hashCode.toLowerCase());
  history.replaceState(null, '', location.pathname + location.search);
}

// 這台裝置確認過「我是樹主」：在這裡種的樹、或開箱前按過「這是我的樹」。沒確認過就不顯示祝福內容。
// 寫在這裡而不是 api.js：瀏覽器可能還快取著舊 api.js，少一個 export 整頁會壞掉。
const ownerConfirmed = id => safeGet('xt_mine_' + id) === '1';
const confirmOwner = id => safeSet('xt_mine_' + id, '1');

const S = { tree: null, ornaments: [], mine: [], owner: null, held: null, ai: { enabled: false }, loaded: false };

const stage = window.__stage = new Stage($('#stage'), {
  interactive: true,
  showNames: true,
  topInset: 120,
  onPick: id => showOrnament(id),
  onPage: (p, n) => {
    const show = n > 1;
    $('#prevPg').hidden = $('#nextPg').hidden = $('#dots').hidden = !show;
    $('#dots').innerHTML = Array.from({ length: n }, (_, i) => `<i class="${i === p ? 'on' : ''}"></i>`).join('');
  }
});
$('#prevPg').addEventListener('click', () => stage.go(-1));
$('#nextPg').addEventListener('click', () => stage.go(1));
// 左右滑動換頁（2D）
let sx = null;
$('#stage').addEventListener('touchstart', e => { sx = e.touches[0].clientX; }, { passive: true });
$('#stage').addEventListener('touchend', e => {
  if (sx == null || stage.mode !== '2d' || stage.pages < 2) return;
  const dx = e.changedTouches[0].clientX - sx; sx = null;
  if (Math.abs(dx) > 60) stage.go(dx < 0 ? 1 : -1);
});

if (DEMO) {
  $('#demoBar').hidden = false;
  document.body.classList.add('demo-on');
  $('#demoUnlock').checked = demoUnlocked();
  $('#demoUnlock').addEventListener('change', e => { setDemoUnlocked(e.target.checked); load(); });
}

// ─────────────────────────── 載入 ───────────────────────────

async function load({ grow = false } = {}) {
  if (!treeId) return notFound();
  try {
    const [pub, mine, ai] = await Promise.all([
      api('getTree', { treeId }),
      api('getMine', { treeId, senderToken: senderToken() }).catch(() => []),
      api('aiStatus').catch(() => ({ enabled: false }))
    ]);
    if (pub.tree.theme === 'lantern') { location.replace('lantern.html?t=' + encodeURIComponent(treeId) + location.hash); return; }
    S.tree = pub.tree; S.ornaments = withDrawings(pub.ornaments); S.mine = withDrawings(mine); S.ai = ai;
    const code = getOwnerCode(treeId);
    S.owner = S.held = null;
    if (code) {
      try {
        S.owner = await api('ownerGet', { treeId, ownerCode: code });
        if (S.owner.ornaments) S.owner.ornaments = withDrawings(S.owner.ornaments);
      }
      catch (e) { if (e.code === 'NOT_OWNER') forgetOwnerCode(treeId); }
    }
    // 解鎖後、這台裝置還沒確認過是樹主：先不顯示任何祝福，問過再打開（擋誤傳的管理連結）
    if (S.owner && S.owner.unlocked && !ownerConfirmed(treeId)) { S.held = S.owner; S.owner = null; }
    await render(grow);
    if (S.held) { viaLink = false; setTimeout(askOwner, 600); }
    if (viaLink && S.owner) { viaLink = false; setTimeout(linkNotice, 600); }
  } catch (e) {
    if (e.code === 'NO_TREE') return notFound();
    $('#treeName').textContent = '載入失敗';
    $('#pills').innerHTML = `<span class="pill">${esc(e.message)}</span>`;
  }
}

/** 用管理連結打開時說清楚：這台裝置現在能管理這棵樹；不是自己的樹可以一鍵移除。 */
function linkNotice() {
  const m = modal(`<h2>你用「管理連結」打開了這棵樹</h2>
    <p>這台裝置現在可以管理「${esc(S.tree.name)}」：開箱、暫停收件、換裝飾。</p>
    <p class="fine">如果這不是你的樹（例如朋友不小心把管理連結傳給你），請按「這不是我的樹」，並提醒他之後只分享樹的連結。</p>
    <div class="row-btns"><button class="btn primary" id="lnMine">這是我的樹</button><button class="btn" id="lnNot">這不是我的樹</button></div>`, { label: '管理連結提醒' });
  $('#lnMine', m.el).addEventListener('click', () => { confirmOwner(treeId); m.close(); });
  $('#lnNot', m.el).addEventListener('click', () => { m.close(); dropOwner(); });
}

/** 開箱前確認一次：這台裝置有管理碼，但沒確認過是不是樹主。 */
function askOwner() {
  if (!S.held) return;
  const m = modal(`<h2>這是你的樹嗎？</h2>
    <p>「${esc(S.tree.name)}」可以開箱了。打開會看到朋友寫給樹主的所有祝福，只有樹主可以看。</p>
    <p class="fine">如果是朋友不小心把管理連結傳給你，請按「這不是我的樹」。</p>
    <div class="row-btns"><button class="btn primary" id="aoMine">這是我的樹</button><button class="btn" id="aoNot">這不是我的樹</button></div>`, { label: '開箱前確認' });
  $('#aoMine', m.el).addEventListener('click', () => {
    confirmOwner(treeId);
    S.owner = S.held; S.held = null;
    m.close();
    render();
  });
  $('#aoNot', m.el).addEventListener('click', () => { m.close(); dropOwner(); });
}

/** 從這台裝置移除管理權（只刪本機存的管理碼，不影響樹和樹主）。 */
function dropOwner() {
  forgetOwnerCode(treeId);
  S.owner = S.held = null;
  toast('已從這台裝置移除管理權');
  load();
}

function notFound() {
  document.title = '找不到這棵樹';
  $('#treeName').textContent = '找不到這棵樹';
  $('#pills').innerHTML = `<a class="pill" href="index.html">連結可能有誤，自己種一棵？</a>`;
  $('#dock').hidden = true;
  stage.set({ theme: 'chinchilla', treeStyle: 'snowy', topper: 'sasa_cry', background: 'night' }, []);
}

const isOwner = () => !!S.owner;
const unlocked = () => (S.owner ? S.owner.unlocked : (demoUnlocked() || Date.now() >= S.tree.unlockAt));

/** 擁有者解鎖後用帶訊息的清單，其他人用公開清單。 */
function list() {
  if (S.owner && S.owner.ornaments) return S.owner.ornaments.filter(o => o.status !== 'hidden');
  return S.ornaments;
}

// ─────────────────────────── 畫面 ───────────────────────────

async function render(grow) {
  const t = S.tree;
  document.title = `${t.name}｜${CONFIG.SITE_NAME}`;
  document.body.dataset.theme = t.theme;
  document.body.dataset.dark = isDarkBg(t.background) ? '1' : '0';
  $('#treeName').textContent = t.name;
  renderPills();

  await stage.set(t, list(), { grow });
  $('#emptyHint').hidden = list().length > 0;
  $('#addBtn').hidden = !t.accepting;
  $('#mineBtn').hidden = !S.mine.length;
  $('#mineBtn').innerHTML = `我掛的 <span class="badge">${S.mine.length}</span>`;
  $('#ownerBtn').hidden = !isOwner() && !S.held;
  $('#ctaOwn').hidden = isOwner() || !!S.held;
  setupRemind({ btn: $('#ctaRemind'), treeId: treeId, owner: S.owner, unlocked: unlocked(), lantern: false });
  if (S.held) $('#ownerBtn').textContent = '開箱';
  if (isOwner()) {
    const f = S.owner.stats.flagged;
    $('#ownerBtn').innerHTML = unlocked() ? '開箱' : `管理${f ? ` <span class="badge">${f}</span>` : ''}`;
  }
  const song = (t.custom || {}).song;
  $('#musicBtn').hidden = !song || song === 'none';
}

function renderPills() {
  const t = S.tree;
  const lock = unlocked() ? '已經可以開箱' : `${countdownText(t.unlockAt)}後開箱`;
  $('#pills').innerHTML = `
    <span class="pill">🎁 ${t.count} 份祝福</span>
    <span class="pill">${unlocked() ? '🔓' : '🔒'} ${lock}</span>
    ${t.accepting ? '' : '<span class="pill">暫停收件中</span>'}`;
}

function showHint(text) {
  const h = $('#hint');
  h.hidden = false; h.textContent = text;
  h.style.animation = 'none'; void h.offsetWidth; h.style.animation = '';
}

// ─────────────────────────── 2D／3D、音樂 ───────────────────────────

async function setMode(m, quiet) {
  const ok = await stage.setMode(m);
  if (ok === false) { if (!quiet) toast('這台裝置不支援 3D，先用 2D 看看'); return; }
  $('#modeBtn .mode-label').textContent = stage.mode === '3d' ? '2D' : '3D';
  if (!quiet) showHint(stage.mode === '3d' ? '拖曳可以轉動樹，點吊飾看看' : '點吊飾看看，點樹會下雪');
}
$('#modeBtn').addEventListener('click', () => setMode(stage.mode === '3d' ? '2d' : '3d'));

$('#musicBtn').addEventListener('click', () => {
  const b = $('#musicBtn');
  if (music.playing) { music.stop(); b.classList.remove('playing', 'on'); }
  else { music.play(S.tree.custom.song); b.classList.add('playing', 'on'); }
});

// ─────────────────────────── 看一顆吊飾 ───────────────────────────

function showOrnament(id) {
  const o = list().find(x => x.id === id);
  if (!o) return;
  const mine = S.mine.find(m => m.id === id);
  const who = o.nickname ? esc(o.nickname) : '匿名';
  let body;
  if (isOwner() && unlocked()) {
    body = messageBlock(o);
  } else if (mine) {
    body = `<p class="msg">${esc(mine.message)}</p><p class="fine">這是你寫的，只有你和樹的主人看得到。</p>`;
  } else {
    body = `<p class="sealed">這是寫給「${esc(S.tree.name)}」的祝福<br>${unlocked() ? '只有樹的主人看得到' : '聖誕節才會打開'}</p>`;
  }
  // 手繪吊飾大家都看得到圖：樹主可以先隱藏，其他人可以檢舉
  const drawn = String(o.ornament).startsWith('d_');
  if (drawn && !mine) {
    body += isOwner()
      ? (unlocked() ? '' : `<div class="row center"><button class="btn sm" data-act="hide" data-id="${esc(o.id)}">隱藏這張畫</button></div>`)
      : `<p class="fine center"><a href="#" class="report" data-id="${esc(o.id)}" data-what="畫">檢舉這張畫</a></p>`;
  }
  const m = modal(`
    <div class="orn-view">
      <div class="orn-big">${ornamentSvg(o.ornament, 132)}</div>
      <p class="from">來自 <b>${who}</b>　${esc(ornLabel(o.ornament))}</p>
      ${body}
    </div>`, { label: '吊飾' });
  bindMessageActions(m);
}

function messageBlock(o) {
  const tag = o.status === 'pending' ? '<span class="tag gray">還沒經過 AI 檢查</span>' : '';
  if (o.status === 'flagged') {
    return `<div class="flag-gate">
        <p>這則可能會讓你不舒服<br><small>${esc(o.reason || 'AI 判斷內容不太友善')}</small></p>
        <div class="row center">
          <button class="btn sm" data-act="reveal">還是要看</button>
          <button class="btn sm" data-act="hide" data-id="${esc(o.id)}">直接隱藏</button>
        </div>
      </div>
      <p class="msg" hidden>${esc(o.message)}</p>
      <div class="row center" data-after hidden>
        <button class="btn sm" data-act="ok" data-id="${esc(o.id)}">這則沒問題</button>
        <button class="btn sm" data-act="hide" data-id="${esc(o.id)}">隱藏</button>
      </div>`;
  }
  return `${tag}<p class="msg">${esc(o.message)}</p>
    <div class="row center"><button class="btn sm" data-act="hide" data-id="${esc(o.id)}">隱藏這則</button></div>`;
}

function bindMessageActions(m) {
  m.el.addEventListener('click', async e => {
    const a = e.target.closest('[data-act], .report');
    if (!a) return;
    e.preventDefault();
    if (a.classList.contains('report')) return reportFlow(a.dataset.id, m, a.dataset.what);
    if (a.dataset.act === 'reveal') {
      const scope = a.closest('.ub-card, .orn-view') || m.el;
      $('.flag-gate', scope).hidden = true;
      $('.msg', scope).hidden = false;
      $('[data-after]', scope).hidden = false;
      return;
    }
    const hidden = a.dataset.act === 'hide';
    busy(a, true, '…');
    try {
      await api('ownerHide', { treeId, ownerCode: getOwnerCode(treeId), ornamentId: a.dataset.id, hidden });
      toast(hidden ? '已隱藏' : '已標記為沒問題');
      m.close();
      load();
    } catch (err) { toast(err.message); busy(a, false); }
  });
}

function reportFlow(id, parent, what = '則留言') {
  parent.close();
  const reasons = ['騷擾或霸凌', '色情或不雅', '仇恨或歧視', '詐騙或廣告', '其他'];
  const m = modal(`<h2>檢舉這${what === '畫' ? '張畫' : what}</h2>
    <div class="seg" style="flex-wrap:wrap;border-radius:18px">${reasons.map((r, i) =>
      `<label><input type="radio" name="rr" value="${r}" ${i ? '' : 'checked'}>${r}</label>`).join('')}</div>
    <p></p><button class="btn primary block" id="doReport">送出檢舉</button>`);
  $('#doReport', m.el).addEventListener('click', async () => {
    const reason = ($('input[name=rr]:checked', m.el) || {}).value;
    try { await api('report', { treeId, ornamentId: id, reason }); toast('已送出檢舉，謝謝你'); m.close(); load(); }
    catch (e) { toast(e.message); }
  });
}

// ─────────────────────────── 掛吊飾 ───────────────────────────

$('#addBtn').addEventListener('click', () => {
  const T = THEMES[S.tree.theme] || THEMES.classic;
  // 全部混在一起（依主題排序），上方的篩選只是方便找
  const groups = [
    { label: '全部', keys: T.ornaments },
    { label: '聖誕版', keys: T.ornaments.filter(k => XMAS_CHARS.includes(k)) },
    { label: '角色', keys: T.ornaments.filter(k => CHAR_ASSETS[k] && !XMAS_CHARS.includes(k)) },
    { label: '小配件', keys: T.ornaments.filter(k => !CHAR_ASSETS[k]) }
  ];
  // 第一格是「自己畫」，選了就打開小畫板
  const picks = ['drawing', ...T.ornaments];
  groups[0].keys = picks;
  let chosen = T.ornaments[0];
  let pad = null;
  let rel = 'friend', tone = 'warm';
  const m = modal(`
    <h2>掛一顆祝福給「${esc(S.tree.name)}」</h2>
    <h3>選一顆吊飾</h3>
    <div class="seg tabs" role="tablist">${groups.map((g, i) => `<label><input type="radio" name="og" value="${i}" ${i ? '' : 'checked'}>${g.label}</label>`).join('')}</div>
    <div class="orn-grid">${picks.map(k => `
      <button type="button" class="orn-pick${k === chosen ? ' on' : ''}${k === 'drawing' ? ' draw-pick' : ''}" data-k="${k}" aria-pressed="${k === chosen}">${ornamentSvg(k, 58)}<span>${k === 'drawing' ? '自己畫' : ornLabel(k)}</span></button>`).join('')}
    </div>
    <div id="drawBox" class="drawpad" hidden></div>
    <h3>寫下祝福</h3>
    <div class="tpl-bar">
      <select id="tplRel" aria-label="你們的關係">${Object.entries(RELATIONS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
      <select id="tplTone" aria-label="語氣">${Object.entries(TONES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
      <button type="button" class="btn sm" id="tplBtn">給我一句</button>
    </div>
    <textarea id="msg" rows="4" maxlength="300" placeholder="想對他說什麼？聖誕節才會打開"></textarea>
    <div class="counter"><span id="cnt">0</span>/300</div>
    <label class="field inline"><span class="lbl">暱稱</span><input id="nick" maxlength="12" placeholder="留空就是匿名"></label>
    <p class="fine">祝福內容只有樹的主人看得到。</p>
    <div id="addTs" class="ts"></div>
    <button class="btn primary big block" id="send">掛上去</button>
    <p class="fine">送出後不能修改。不友善的內容會被 AI 標記，樹的主人可以選擇不看。</p>`, { wide: true, label: '掛上祝福' });

  const getTs = mountTurnstile($('#addTs', m.el), CONFIG.TURNSTILE_SITEKEY);
  m.el.addEventListener('change', e => {
    if (e.target.name !== 'og') return;
    const keep = new Set(groups[Number(e.target.value)].keys);
    $$('.orn-pick', m.el).forEach(b => { b.hidden = !keep.has(b.dataset.k); });
  });
  const ta = $('#msg', m.el);
  ta.addEventListener('input', () => { $('#cnt', m.el).textContent = Array.from(ta.value).length; });
  $$('.orn-pick', m.el).forEach(b => b.addEventListener('click', () => {
    $$('.orn-pick', m.el).forEach(x => { x.classList.remove('on'); x.setAttribute('aria-pressed', 'false'); });
    b.classList.add('on'); b.setAttribute('aria-pressed', 'true'); chosen = b.dataset.k;
    const box = $('#drawBox', m.el);
    box.hidden = chosen !== 'drawing';
    if (chosen === 'drawing') {
      if (!pad) import('./drawpad.js').then(mod => { pad = new mod.DrawPad(box); box.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); });
      else box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }));
  $('#tplRel', m.el).addEventListener('change', e => { rel = e.target.value; });
  $('#tplTone', m.el).addEventListener('change', e => { tone = e.target.value; });
  $('#tplBtn', m.el).addEventListener('click', () => {
    ta.value = randomTemplate(rel, tone, ta.value);
    ta.dispatchEvent(new Event('input'));
  });

  $('#send', m.el).addEventListener('click', async e => {
    const message = ta.value.trim();
    let drawing;
    if (chosen === 'drawing') {
      drawing = pad && pad.export();
      if (!drawing) { toast('先在畫板上畫一點東西吧'); $('#drawBox', m.el).scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    }
    if (!message) { toast('寫一句話吧'); ta.focus(); return; }
    const btn = e.currentTarget;
    busy(btn, true, '掛上去中…');
    try {
      const r = await api('addOrnament', {
        treeId, ornament: chosen, drawing, message, nickname: $('#nick', m.el).value.trim(),
        senderToken: senderToken(), turnstile: getTs()
      });
      m.close();
      toast('掛好了，聖誕節他就會看到');
      await load();
      stage.drop(r.id);
      stage.snow.shake(.6);
      setTimeout(showAfterHang, 1600);
    } catch (err) {
      toast(err.message);
      busy(btn, false);
    }
  });
});

/** 掛完祝福後：邀請訪客也種一棵自己的樹，順便追蹤 IG。每次瀏覽只出現一次。 */
let afterHangShown = false;
function showAfterHang() {
  if (afterHangShown || isOwner()) return;
  afterHangShown = true;
  const m = modal(`
    <div class="after-hang">
      <img src="assets/chars/xmas_sasa_gift.webp" alt="" width="120" height="120">
      <h2>祝福掛好了！</h2>
      <p>你也想收到朋友的祝福嗎？種一棵自己的聖誕樹，分享給朋友，12/25 一起開箱。</p>
      <a class="btn primary big block" href="index.html">免費種一棵我的樹</a>
      <button class="btn block" id="later">先不用，繼續看這棵樹</button>
    </div>
    ${igCardHtml()}`, { label: '也種一棵自己的樹' });
  $('#later', m.el).addEventListener('click', () => m.close());
}

$('#mineBtn').addEventListener('click', () => {
  modal(`<h2>我掛的祝福</h2>${S.mine.map(o => `
    <div class="mine-item">${ornamentSvg(o.ornament, 56)}<div><p>${esc(o.message)}</p>
    <small>${o.nickname ? '署名 ' + esc(o.nickname) : '匿名'}，只有樹的主人看得到</small></div></div>`).join('')}`);
});

// ─────────────────────────── 分享 ───────────────────────────

$('#shareBtn').addEventListener('click', () => {
  const url = treeUrl(treeId);
  const text = `🎄 來「${S.tree.name}」掛一顆祝福吧！聖誕節才會打開～`;
  const m = modal(`
    <h2>分享這棵樹</h2>
    <div class="copy-row"><input readonly value="${esc(url)}" aria-label="連結"><button class="btn sm" id="cp">複製</button></div>
    <div class="share-row">
      <a class="btn line" target="_blank" rel="noopener" href="${esc(lineShareUrl(url, text))}">LINE 分享</a>
      <button class="btn" id="sys">其他分享</button>
      <button class="btn" id="card">下載 IG 圖卡</button>
    </div>
    ${isOwner() ? `<h3>邀請文</h3><button class="btn" id="inv" ${S.ai.enabled ? '' : 'disabled'}>AI 幫我寫邀請文</button><div id="invBox"></div>` : ''}
    ${igCardHtml()}`);
  $('#cp', m.el).addEventListener('click', () => copyText(url));
  $('#sys', m.el).addEventListener('click', () => systemShare(url, text));
  $('#card', m.el).addEventListener('click', async e => {
    const b = e.currentTarget;
    busy(b, true, '產生中…');
    try { await downloadCard({ tree: S.tree, items: list(), url, kind: 'invite' }); }
    catch (err) { toast('圖卡產生失敗'); }
    busy(b, false);
  });
  const inv = $('#inv', m.el);
  if (inv) {
    const show = d => { $('#invBox', m.el).innerHTML = `<div class="invite-list">${d.texts.map(t => `
      <div class="invite-item"><p>${esc(t)}</p><button class="btn sm" data-copy="${esc(t + '\n' + url)}">複製</button></div>`).join('')}</div>`; };
    if (S.owner.invite) show(S.owner.invite);
    if (!S.owner.inviteLeft) inv.hidden = true;
    inv.addEventListener('click', async () => {
      busy(inv, true, '撰寫中…');
      try { const d = await api('aiInvite', { treeId, ownerCode: getOwnerCode(treeId) }); show(d); S.owner.invite = d; S.owner.inviteLeft = d.left; if (!d.left) inv.hidden = true; }
      catch (err) { toast(err.message); }
      busy(inv, false);
    });
    m.el.addEventListener('click', e => { const c = e.target.closest('[data-copy]'); if (c) copyText(c.dataset.copy); });
  }
});

// ─────────────────────────── 樹主人 ───────────────────────────

$('#ownerBtn').addEventListener('click', () => (S.held ? askOwner() : ownerSheet()));

function ownerSheet() {
  const o = S.owner, st = o.stats, t = S.tree;
  const aiOff = !S.ai.enabled || S.ai.paused;
  const before = `
    <div class="countdown"><small>距離開箱</small><b>${countdownText(t.unlockAt)}</b></div>
    <div id="teaser">${o.teaser ? teaserHtml(o.teaser) : `<p class="fine">收到 5 則以上祝福後，可以偷看大家的氛圍，不會透露內容。</p>`}</div>
    <button class="btn block" id="teaserBtn" ${aiOff ? 'disabled' : ''}>偷看氛圍</button>`;
  const after = `
    <button class="btn primary big block" id="unboxBtn" ${st.total ? '' : 'disabled'}>開始開箱（${st.total - st.hidden} 則）</button>
    ${st.flagged ? `<p class="fine">有 ${st.flagged} 則被 AI 標記為可能不友善，開箱時會先折起來。</p>` : ''}
    <div id="recap">${o.recap ? recapHtml(o.recap) : ''}</div>
    <div class="row">
      <button class="btn" id="recapBtn" ${aiOff && !o.recap ? 'disabled' : ''}>今年大家眼中的你</button>
      <button class="btn" id="recapCard" ${o.recap ? '' : 'hidden'}>下載回顧圖卡</button>
    </div>`;
  const m = modal(`
    <h2>樹主人專區</h2>
    <div class="stats">
      <div><b>${st.total}</b><small>全部</small></div>
      <div><b>${st.ok}</b><small>檢查通過</small></div>
      <div><b>${st.pending}</b><small>檢查中</small></div>
      <div><b>${st.flagged}</b><small>被標記</small></div>
    </div>
    ${o.unlocked ? after : before}
    <div class="owner-tools">
      <label class="switch"><input type="checkbox" id="accepting" ${t.accepting ? 'checked' : ''}> 開放收件</label>
      <label class="switch" title="打開後，樹名和祝福數會出現在「逛逛大家的樹」，陌生人也能來掛祝福。留言內容一樣不會公開。"><input type="checkbox" id="listed" ${t.listed ? 'checked' : ''}> 公開到排行榜</label>
      <button class="btn sm" id="lookBtn">換裝飾</button>
      <button class="btn sm" id="manageBtn">管理連結</button>
    </div>
    <p class="fine owner-drop">不是你的樹？<button type="button" class="linklike" id="dropBtn">從這台裝置移除管理權</button></p>
    ${aiOff ? '<p class="fine">AI 功能暫時休息中，其他功能都能正常使用。</p>' : ''}`, { label: '樹主人專區' });

  $('#accepting', m.el).addEventListener('change', async e => {
    try { await api('ownerUpdate', { treeId, ownerCode: getOwnerCode(treeId), accepting: e.target.checked }); toast(e.target.checked ? '已開放收件' : '已暫停收件'); load(); }
    catch (err) { toast(err.message); e.target.checked = !e.target.checked; }
  });
  $('#listed', m.el).addEventListener('change', async e => {
    try {
      await api('ownerUpdate', { treeId, ownerCode: getOwnerCode(treeId), listed: e.target.checked });
      toast(e.target.checked ? '已公開到排行榜，大約 5 分鐘內會出現' : '已從排行榜移除');
      S.tree.listed = e.target.checked;
    } catch (err) { toast(err.message); e.target.checked = !e.target.checked; }
  });
  $('#lookBtn', m.el).addEventListener('click', () => { m.close(); lookEditor(); });
  $('#dropBtn', m.el).addEventListener('click', () => { m.close(); dropOwner(); });
  $('#manageBtn', m.el).addEventListener('click', () => {
    const link = treeUrl(treeId) + '#k=' + getOwnerCode(treeId);
    m.close();
    const mm = modal(`<h2>管理連結</h2><p class="fine"><b>只給自己用</b>：在你的其他裝置打開這個連結，就能管理和開箱。傳給別人，別人也能管理你的樹、聖誕節後看到所有祝福。</p>
      <div class="owner-code">${esc(getOwnerCode(treeId))}</div>
      <div class="copy-row"><input readonly value="${esc(link)}" aria-label="管理連結"><button class="btn sm" id="cpm">複製</button></div>`);
    $('#cpm', mm.el).addEventListener('click', () => copyText(link, '已複製管理連結，只給自己用，別傳給朋友喔'));
  });
  const tb = $('#teaserBtn', m.el);
  if (tb) tb.addEventListener('click', async () => {
    busy(tb, true, '偷看中…');
    try { const d = await api('aiTeaser', { treeId, ownerCode: getOwnerCode(treeId) }); S.owner.teaser = d; $('#teaser', m.el).innerHTML = teaserHtml(d); if (d.cached) toast('氛圍還沒什麼變化，晚點再來看'); }
    catch (e) { toast(e.message); }
    busy(tb, false);
  });
  const ub = $('#unboxBtn', m.el);
  if (ub) ub.addEventListener('click', () => { m.close(); setTimeout(unbox, 250); });
  const rb = $('#recapBtn', m.el);
  if (rb) rb.addEventListener('click', async () => {
    busy(rb, true, '整理中…');
    try {
      const d = await api('aiRecap', { treeId, ownerCode: getOwnerCode(treeId) });
      S.owner.recap = d;
      $('#recap', m.el).innerHTML = recapHtml(d);
      $('#recapCard', m.el).hidden = false;
    } catch (e) { toast(e.message, 3600); }
    busy(rb, false);
  });
  const rc = $('#recapCard', m.el);
  if (rc) rc.addEventListener('click', async () => {
    busy(rc, true, '產生中…');
    try { await downloadCard({ tree: S.tree, items: list(), url: treeUrl(treeId), kind: 'recap', recap: S.owner.recap }); }
    catch (e) { toast('圖卡產生失敗'); }
    busy(rc, false);
  });
}

function teaserHtml(d) {
  const face = S.tree.theme === 'chinchilla' ? ornamentSvg('sasa_think', 46) : ornamentSvg('star', 40);
  return `<div class="card"><div class="tags">${(d.tags || []).map(t => `<span>#${esc(t)}</span>`).join('')}</div>
    <p class="say">${face}<span>${esc(d.line || '')}</span></p></div>`;
}

function recapHtml(d) {
  return `<div class="card"><h3>${esc(d.title)}</h3><p>${esc(d.summary)}</p>
    <div class="tags">${(d.keywords || []).map(k => `<span>${esc(k)}</span>`).join('')}</div>
    <p class="closing">${esc(d.closing)}</p></div>`;
}

function lookEditor() {
  const T = THEMES[S.tree.theme] || THEMES.classic;
  const cur = { treeStyle: S.tree.treeStyle, topper: S.tree.topper, background: S.tree.background,
                snow: snowLevel(S.tree), song: (S.tree.custom || {}).song || 'none' };
  const m = modal(`<h2>換裝飾</h2><p class="fine">已經收到的吊飾都會保留，改完馬上會在背景看到。</p>
    <h3>樹</h3><div class="picker">${T.trees.map(v => `<label class="opt tree"><input type="radio" name="treeStyle" value="${v}" ${cur.treeStyle === v ? 'checked' : ''}><span class="thumb"><img src="assets/trees/${v}.webp" alt="" loading="lazy" decoding="async"></span>${LABELS[v]}</label>`).join('')}</div>
    <h3>背景</h3><div class="picker">${T.backgrounds.map(v => `<label class="opt"><input type="radio" name="background" value="${v}" ${cur.background === v ? 'checked' : ''}><span class="thumb">${renderBackdrop(v, { thumb: true, uid: 'e' })}</span>${LABELS[v]}</label>`).join('')}</div>
    <h3>樹頂</h3><div class="picker">${T.toppers.map(v => `<label class="opt icon"><input type="radio" name="topper" value="${v}" ${cur.topper === v ? 'checked' : ''}><span class="thumb">${ornamentSvg(v, 48)}</span>${ornLabel(v)}</label>`).join('')}</div>
    <h3>雪</h3><div class="seg">${SNOW_LEVELS.map(v => `<label><input type="radio" name="snow" value="${v}" ${cur.snow === v ? 'checked' : ''}>${LABELS[v]}</label>`).join('')}</div>
    <h3>音樂</h3><select id="songSel">${['none', ...SONG_IDS].map(v => `<option value="${v}" ${cur.song === v ? 'selected' : ''}>${LABELS[v]}</option>`).join('')}</select>
    <p></p><button class="btn primary big block" id="saveLook">儲存</button>`, { wide: true, label: '換裝飾',
    onClose: () => { if (!saved) stage.set(S.tree, list()); } });
  let saved = false;
  const preview = () => stage.set({ ...S.tree, treeStyle: cur.treeStyle, topper: cur.topper, background: cur.background,
    custom: { ...(S.tree.custom || {}), treeColor: undefined, lightColors: undefined, snow: cur.snow } }, list());
  m.el.addEventListener('change', e => {
    if (e.target.id === 'songSel') { cur.song = e.target.value; return; }
    if (!(e.target.name in cur)) return;
    cur[e.target.name] = e.target.value;
    preview();
  });
  $('#saveLook', m.el).addEventListener('click', async () => {
    try {
      await api('ownerUpdate', { treeId, ownerCode: getOwnerCode(treeId), treeStyle: cur.treeStyle, topper: cur.topper,
        background: cur.background, custom: { treeColor: null, lightColors: null, snow: cur.snow, song: cur.song } });
      saved = true; toast('已儲存'); m.close(); load();
    } catch (e) { toast(e.message); }
  });
}

// ─────────────────────────── 開箱 ───────────────────────────

function unbox() {
  const items = list().slice().sort((a, b) => a.seq - b.seq);
  if (!items.length) return;
  let i = 0;
  const m = modal(`<div class="unbox">
      <div class="ub-progress"><i id="ubBar"></i></div>
      <div id="ubStage"></div>
      <div class="row center">
        <button class="btn" id="ubPrev">上一顆</button>
        <button class="btn primary" id="ubNext">下一顆</button>
      </div>
    </div>`, { wide: true, label: '開箱' });
  const show = () => {
    const o = items[i];
    $('#ubBar', m.el).style.width = ((i + 1) / items.length * 100) + '%';
    $('#ubStage', m.el).innerHTML = `
      <div class="ub-gift">${ornamentSvg(o.ornament, 150)}</div>
      <div class="ub-card">
        <p class="from">第 ${i + 1} 顆，來自 <b>${o.nickname ? esc(o.nickname) : '匿名'}</b></p>
        ${messageBlock(o)}
      </div>`;
    $('#ubPrev', m.el).disabled = i === 0;
    $('#ubNext', m.el).textContent = i === items.length - 1 ? '全部開完了' : '下一顆';
  };
  bindMessageActions(m);
  $('#ubPrev', m.el).addEventListener('click', () => { if (i > 0) { i--; show(); } });
  $('#ubNext', m.el).addEventListener('click', () => {
    if (i < items.length - 1) { i++; show(); stage.snow.shake(.4); }
    else { m.close(); stage.shake(); toast('全部開完了，看看「今年大家眼中的你」'); }
  });
  show();
}

setInterval(() => { if (S.tree) renderPills(); }, 60000);

(async () => {
  await setMode(Stage.preferredMode(), true);
  await load({ grow: true });
  showHint(stage.mode === '3d' ? '拖曳可以轉動樹，點吊飾看看' : '點吊飾看看，點樹會下雪');
})();
