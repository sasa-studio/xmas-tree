// 新年天燈：天燈頁（朋友寫願望、1/1 開燈）
import { CONFIG } from './config.js';
import { api, DEMO, senderToken, getOwnerCode, setOwnerCode, forgetOwnerCode, demoUnlocked, setDemoUnlocked, safeGet, safeSet } from './api.js';
import { $, $$, toast, modal, copyText, countdownText, busy, mountTurnstile } from './ui.js';
import { lineShareUrl, systemShare } from './share.js';
import { igCardHtml } from './promo.js';
import { setupRemind } from './remind.js';
import { esc } from './art.js';
import { LANTERNS, LANTERN_KEYS, lanternSrc, buddySrc, sceneKey, cardSrc, lanternUrl, WISH_TONES, randomWish, wishSpot } from './lantern-common.js';

const id = new URLSearchParams(location.search).get('t') || '';
const MAX_SHOW = 60;   // 天空最多畫幾盞小燈，其餘用數字表示

// 管理連結 #k=xxxx：存起來後立刻從網址拿掉
const hashCode = (location.hash.match(/k=([a-z0-9-]{8,40})/i) || [])[1];
let viaLink = false;   // 靠管理連結才拿到管理碼 → 驗證成功後提醒（防朋友誤傳管理連結）
if (hashCode && id) {
  viaLink = getOwnerCode(id) !== hashCode.toLowerCase();
  setOwnerCode(id, hashCode.toLowerCase());
  history.replaceState(null, '', location.pathname + location.search);
}

// 這台裝置確認過「我是天燈主人」：在這裡放的燈、或開燈前按過「這是我的天燈」。沒確認過就不顯示願望（同聖誕樹 PR #16）。
const ownerConfirmed = () => safeGet('xt_mine_' + id) === '1';
const confirmOwner = () => safeSet('xt_mine_' + id, '1');

const S = { tree: null, wishes: [], mine: [], owner: null, held: null, loading: false, nextTry: 0 };
const isOwner = () => !!S.owner;
const unlocked = () => (S.owner ? S.owner.unlocked : (demoUnlocked() || Date.now() >= S.tree.unlockAt));

if (DEMO) {
  $('#demoBar').hidden = false;
  document.body.classList.add('demo-on');
  $('#demoUnlock').checked = demoUnlocked();
  $('#demoUnlock').addEventListener('change', e => { setDemoUnlocked(e.target.checked); load({ launch: e.target.checked }); });
}

// ─────────────────────────── 載入 ───────────────────────────

async function load({ launch = false } = {}) {
  if (!id) return notFound();
  S.loading = true;
  try {
    const [pub, mine] = await Promise.all([
      api('getTree', { treeId: id }),
      api('getMine', { treeId: id, senderToken: senderToken() }).catch(() => [])
    ]);
    if (pub.tree.theme !== 'lantern') { location.replace('tree.html?t=' + encodeURIComponent(id)); return; }
    // 主人資料先放區域變數，全部拿到才一起換掉：重新載入的空檔裡 S.owner 不會變成 null（否則主人會被當成訪客、跳出「也放一盞」）
    let owner = null;
    const code = getOwnerCode(id);
    if (code) {
      try { owner = await api('ownerGet', { treeId: id, ownerCode: code }); }
      catch (e) { if (e.code === 'NOT_OWNER') forgetOwnerCode(id); }
    }
    S.tree = pub.tree; S.wishes = pub.ornaments; S.mine = mine; S.owner = owner; S.held = null;
    if (owner && owner.unlocked && !ownerConfirmed()) { S.held = owner; S.owner = null; }
  } catch (e) {
    if (e.code === 'NO_TREE') return notFound();
    toast(e.message);
    if (!S.tree) {   // 第一次就載入失敗：給一個再試的按鈕，不要一直停在「載入中」
      $('#name').textContent = '載入失敗';
      $('#pills').innerHTML = '<button type="button" class="pill" id="retry">再試一次</button>';
      $('#retry').addEventListener('click', () => { $('#name').textContent = '載入中'; $('#pills').innerHTML = ''; load({ launch }); });
    }
    return;
  } finally {
    S.loading = false;
  }
  render(launch);
  if (S.held) { viaLink = false; setTimeout(askOwner, launch ? 2600 : 600); }
  if (viaLink && S.owner) {
    viaLink = false;
    setTimeout(() => {
      const m = modal(`<h2>你用「管理連結」打開了這盞天燈</h2>
        <p>這台裝置現在可以管理「${esc(S.tree.name)}」，1/1 也能打開所有願望。</p>
        <p class="fine">如果這不是你的天燈（例如朋友不小心把管理連結傳給你），請按「這不是我的」，並提醒他之後只分享天燈的連結。</p>
        <div class="row-btns"><button class="btn primary" id="lnMine">這是我的天燈</button><button class="btn" id="lnNot">這不是我的</button></div>`, { label: '管理連結提醒' });
      $('#lnMine', m.el).addEventListener('click', () => { confirmOwner(); m.close(); });
      $('#lnNot', m.el).addEventListener('click', () => { m.close(); dropOwner(); });
    }, 600);
  }
}

/** 開燈後、看願望前先問一次：管理連結可能是朋友誤傳的，不是主人就不該看到內容。 */
function askOwner() {
  if (!S.held) return;
  const m = modal(`<h2>這是你的天燈嗎？</h2>
    <p>「${esc(S.tree.name)}」升空了。打開會看到朋友寫給天燈主人的所有願望，只有主人可以看。</p>
    <p class="fine">如果是朋友不小心把管理連結傳給你，請按「這不是我的」。</p>
    <div class="row-btns"><button class="btn primary" id="aoMine">這是我的天燈</button><button class="btn" id="aoNot">這不是我的</button></div>`, { label: '看願望前確認' });
  $('#aoMine', m.el).addEventListener('click', () => {
    confirmOwner();
    if (S.held) { S.owner = S.held; S.held = null; }
    m.close();
    render();
  });
  $('#aoNot', m.el).addEventListener('click', () => { m.close(); dropOwner(); });
}

/** 從這台裝置移除管理權（只刪本機存的管理碼，不影響天燈和主人）。 */
function dropOwner() {
  forgetOwnerCode(id);
  S.owner = S.held = null;
  toast('已從這台裝置移除管理權');
  load();
}

function notFound() {
  $('#name').textContent = '找不到這盞天燈';
  $('#scene').hidden = true;
  $('#pills').innerHTML = '<a class="pill" href="newyear.html">放一盞自己的天燈 →</a>';
  $('#dock').hidden = true;
}

/** 開燈後主人看得到全部願望；其他人只看得到公開且審核通過的。 */
function wishList() {
  if (S.owner && S.owner.ornaments) return S.owner.ornaments.filter(o => o.status !== 'hidden');
  return S.wishes;
}

function render(launch) {
  const t = S.tree;
  document.title = `${t.name}｜沙沙的新年天燈`;
  $('#name').textContent = t.name;
  $('#bg').dataset.scene = sceneKey(t.background);   // 背景圖由 CSS 依場景與螢幕直橫切換
  $('#mainImg').src = lanternSrc(t.treeStyle);
  $('#buddyImg').src = buddySrc(t.topper);
  document.body.classList.toggle('is-open', unlocked());
  renderPills();
  renderWishes(launch);
  $('#emptyHint').hidden = wishList().length > 0;
  $('#addBtn').hidden = !t.accepting;
  $('#mineBtn').hidden = !S.mine.length || isOwner();   // 主人的按鈕列放不下四顆，主人也很少寫給自己
  $('#mineBtn').innerHTML = `我寫的 <span class="badge">${S.mine.length}</span>`;
  $('#ownerBtn').hidden = !isOwner() && !S.held;
  $('#ownerBtn').textContent = unlocked() ? '看願望' : '管理';
  $('#ctaOwn').hidden = isOwner() || !!S.held || Date.now() >= t.closeAt;   // 截止後就建不了新的天燈
  setupRemind({ btn: $('#ctaRemind'), treeId: id, owner: S.owner, unlocked: unlocked(), lantern: true });
}

function renderPills() {
  const t = S.tree;
  const n = wishList().length;
  const state = unlocked() ? '🏮 已經升空了' : Date.now() >= t.unlockAt ? '🏮 正在升空…' : `🔒 ${countdownText(t.unlockAt)}後升空`;
  $('#pills').innerHTML = `<span class="pill">✨ ${n} 個願望</span><span class="pill" id="cd">${state}</span>`;
}

function renderWishes(launch) {
  const list = wishList();
  const show = list.slice(-MAX_SHOW);
  const open = unlocked();
  const taken = [];
  $('#wishes').innerHTML = show.map(w => {
    const p = wishSpot(w.id, taken, show.length);
    taken.push(p);
    const mine = S.mine.some(m => m.id === w.id);
    return `<button class="ny-wish${mine ? ' mine' : ''}" data-id="${esc(w.id)}"
      style="--x:${p.x.toFixed(1)}%;--y:${p.y.toFixed(1)}%;--s:${p.s.toFixed(2)};--d:${p.d.toFixed(2)}s;--t:${p.tilt.toFixed(1)}deg"
      aria-label="${open ? '打開願望' : '封存中的願望'}${w.nickname ? '，來自 ' + esc(w.nickname) : ''}">
      <img src="${lanternSrc(w.ornament)}" alt=""></button>`;
  }).join('') + (list.length > MAX_SHOW ? `<span class="ny-more">還有 ${list.length - MAX_SHOW} 盞</span>` : '');
  if (launch && open) launchAll();
}

/** 升空動畫：所有小燈從下方飛上去，主燈一起上升。 */
function launchAll() {
  document.body.classList.remove('launch'); void document.body.offsetWidth;
  document.body.classList.add('launch');
  setTimeout(() => document.body.classList.remove('launch'), 4200);
}

// 點小天燈：開燈前顯示封存提示，開燈後打開願望
$('#wishes').addEventListener('click', e => {
  const b = e.target.closest('.ny-wish');
  if (!b) return;
  const w = wishList().find(x => x.id === b.dataset.id);
  if (!w) return;
  if (!unlocked()) {
    const mine = S.mine.find(m => m.id === w.id);
    if (mine) return showWish(mine, '你寫的願望（只有你和天燈主人看得到）');
    return toast(`這盞燈封存中，${countdownText(S.tree.unlockAt)}後才會打開`);
  }
  if (w.status === 'flagged') return showFlagged(w);
  if (!w.message) return toast(isOwner() ? '這個願望被隱藏了' : '這個願望只有天燈主人看得到');
  showWish(w);
});

$('#mainLantern').addEventListener('click', () => {
  if (isOwner() && unlocked()) return openOwner();
  const el = $('#mainLantern'); el.classList.remove('wiggle'); void el.offsetWidth; el.classList.add('wiggle');
});

function showWish(w, sub = '') {
  modal(`
    <div class="ny-card-view">
      <div class="ny-wishcard" style="background-image:url(${cardSrc(w.ornament)})">
        <p class="ny-msg">${esc(w.message)}</p>
        <p class="ny-from">— ${w.nickname ? esc(w.nickname) : '匿名的朋友'}</p>
      </div>
      ${sub ? `<p class="fine">${sub}</p>` : ''}
    </div>`, { label: '新年願望' });
}

/** 被標記的願望先收起來，主人自己決定要不要看。 */
function showFlagged(w) {
  const m = modal(`<h2>這則可能不太友善</h2><p>已經先收起來了，你可以選擇不看。</p>
    <div class="row-btns"><button class="btn primary" id="fgSkip">不看</button><button class="btn" id="fgShow">還是要看</button></div>`, { label: '不友善的願望' });
  $('#fgSkip', m.el).addEventListener('click', () => m.close());
  $('#fgShow', m.el).addEventListener('click', () => { m.close(); showWish(w); });
}

// ─────────────────────────── 寫願望 ───────────────────────────

$('#addBtn').addEventListener('click', () => {
  let chosen = LANTERN_KEYS[Math.floor(Math.random() * LANTERN_KEYS.length)];
  let tone = 'warm';
  const m = modal(`
    <h2>寫一句新年願望給「${esc(S.tree.name)}」</h2>
    <h3>選一盞小天燈</h3>
    <div class="ny-picks small">${LANTERN_KEYS.map(k => `
      <button type="button" class="ny-pick${k === chosen ? ' on' : ''}" data-k="${k}" aria-pressed="${k === chosen}">
        <img src="${lanternSrc(k)}" alt=""><span>${LANTERNS[k]}</span></button>`).join('')}
    </div>
    <h3>寫下願望</h3>
    <div class="tpl-bar">
      <select id="tone" aria-label="語氣">${Object.entries(WISH_TONES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
      <button type="button" class="btn sm" id="tplBtn">給我一句</button>
    </div>
    <textarea id="msg" rows="4" maxlength="300" placeholder="${unlocked() ? '想祝他新的一年怎麼樣？' : '想祝他新的一年怎麼樣？1/1 零點才會打開'}"></textarea>
    <div class="counter"><span id="cnt">0</span>/300</div>
    <label class="field inline"><span class="lbl">暱稱</span><input id="nick" maxlength="12" placeholder="留空就是匿名"></label>
    <label class="check"><input type="checkbox" id="pub"> 開燈後也讓其他訪客看得到（預設只有天燈主人看得到）</label>
    <div id="addTs" class="ts"></div>
    <button class="btn primary big block" id="send">放上天空</button>
    <p class="fine">送出後不能修改。不友善的內容會被標記，天燈主人可以選擇不看。</p>`, { wide: true, label: '寫下新年願望' });

  const getTs = mountTurnstile($('#addTs', m.el), CONFIG.TURNSTILE_SITEKEY);
  const ta = $('#msg', m.el);
  ta.addEventListener('input', () => { $('#cnt', m.el).textContent = Array.from(ta.value).length; });
  $$('.ny-pick', m.el).forEach(b => b.addEventListener('click', () => {
    $$('.ny-pick', m.el).forEach(x => { x.classList.remove('on'); x.setAttribute('aria-pressed', 'false'); });
    b.classList.add('on'); b.setAttribute('aria-pressed', 'true'); chosen = b.dataset.k;
  }));
  $('#tone', m.el).addEventListener('change', e => { tone = e.target.value; });
  $('#tplBtn', m.el).addEventListener('click', () => { ta.value = randomWish(tone, ta.value); ta.dispatchEvent(new Event('input')); });

  $('#send', m.el).addEventListener('click', async e => {
    const message = ta.value.trim();
    if (!message) { toast('寫一句話吧'); ta.focus(); return; }
    const btn = e.currentTarget;
    busy(btn, true, '放燈中…');
    try {
      const r = await api('addOrnament', {
        treeId: id, ornament: chosen, message, nickname: $('#nick', m.el).value.trim(),
        isPublic: $('#pub', m.el).checked, senderToken: senderToken(), turnstile: getTs()
      });
      m.close();
      toast(unlocked() ? '放上去了，天燈主人現在就看得到' : isOwner() ? '放上去了，1/1 零點跟大家的願望一起升空' : '放上去了，1/1 零點他就會看到');
      await load();
      const el = $(`.ny-wish[data-id="${CSS.escape(r.id)}"]`);
      if (el) el.classList.add('rise-in');
      setTimeout(showAfterWish, 1800);
    } catch (err) {
      toast(err.message);
      busy(btn, false);
    }
  });
});

/** 寫完願望後：邀請訪客也放一盞自己的燈，順便追蹤 IG。每次瀏覽一次。 */
let afterShown = false;
function showAfterWish() {
  if (afterShown || isOwner() || S.held || Date.now() >= S.tree.closeAt) return;
  afterShown = true;
  const m = modal(`
    <div class="after-hang">
      <img src="assets/lantern/sasa.webp" alt="" width="110" height="110">
      <h2>願望放上去了！</h2>
      <p>你也想收到朋友的新年願望嗎？${unlocked() ? '放一盞自己的天燈，1/8 前都收得到。' : '放一盞自己的天燈，1/1 零點一起升空。'}</p>
      <a class="btn primary big block" href="newyear.html">免費放一盞我的天燈</a>
      <button class="btn block" id="later">先不用，繼續看這盞燈</button>
    </div>
    ${igCardHtml()}`, { label: '也放一盞自己的天燈' });
  $('#later', m.el).addEventListener('click', () => m.close());
}

$('#mineBtn').addEventListener('click', () => {
  modal(`<h2>我寫的願望</h2>${S.mine.map(o => `
    <div class="mine-item"><img src="${lanternSrc(o.ornament)}" alt="" width="56" height="56"><div><p>${esc(o.message)}</p>
    <small>${o.nickname ? '署名 ' + esc(o.nickname) : '匿名'}，${o.isPublic ? '開燈後公開' : '只有天燈主人看得到'}</small></div></div>`).join('')}`);
});

// ─────────────────────────── 分享 ───────────────────────────

$('#shareBtn').addEventListener('click', () => {
  const url = lanternUrl(id);
  const text = `🏮 來「${S.tree.name}」寫一句新年願望吧！${unlocked() ? '' : '1/1 零點才會打開～'}`;
  const m = modal(`
    <h2>分享這盞天燈</h2>
    <div class="copy-row"><input readonly value="${esc(url)}" aria-label="連結"><button class="btn sm" id="cp">複製</button></div>
    <div class="share-row">
      <a class="btn line" target="_blank" rel="noopener" href="${esc(lineShareUrl(url, text))}">LINE 分享</a>
      <button class="btn" id="sys">其他分享</button>
    </div>
    ${igCardHtml()}`);
  $('#cp', m.el).addEventListener('click', () => copyText(url));
  $('#sys', m.el).addEventListener('click', () => systemShare(url, text));
});

// ─────────────────────────── 主人 ───────────────────────────

$('#ownerBtn').addEventListener('click', openOwner);

function openOwner() {
  if (S.held) return askOwner();
  const o = S.owner;
  if (!o) return;
  if (!o.unlocked) {
    const m = modal(`
      <h2>管理我的天燈</h2>
      <p>目前收到 <b>${o.stats.total}</b> 個願望。願望封存到 1/1 零點，到時候這裡就能一個一個打開。</p>
      <label class="check"><input type="checkbox" id="acc" ${S.tree.accepting ? 'checked' : ''}> 開放朋友寫願望</label>
      <p class="fine">管理碼存在這支手機裡。換手機要用建立時拿到的管理連結，那個連結只給自己，別傳給朋友。</p>
      <p class="fine">不是你的天燈？<button type="button" class="linklike" id="dropBtn">從這台裝置移除管理權</button></p>`);
    $('#dropBtn', m.el).addEventListener('click', () => { m.close(); dropOwner(); });
    $('#acc', m.el).addEventListener('change', async e => {
      try { await api('ownerUpdate', { treeId: id, ownerCode: getOwnerCode(id), accepting: e.target.checked }); toast(e.target.checked ? '已開放' : '已暫停'); load(); }
      catch (err) { toast(err.message); e.target.checked = !e.target.checked; }
    });
    return;
  }
  const list = o.ornaments || [];
  modal(`
    <h2>朋友給你的 ${list.length} 個新年願望 🏮</h2>
    ${list.length ? '' : '<p>這次沒有收到願望，明年再一起放燈吧！</p>'}
    <div class="ny-list">${list.map(w => `
      <div class="ny-list-item${w.status === 'flagged' ? ' flagged' : ''}">
        <img src="${lanternSrc(w.ornament)}" alt="" width="48" height="48">
        <div><p>${w.status === 'flagged' ? '<i>（這則可能不太友善，已先收起來）</i>' : esc(w.message)}</p>
        <small>— ${w.nickname ? esc(w.nickname) : '匿名的朋友'}</small></div>
      </div>`).join('')}</div>`, { wide: true, label: '新年願望' });
}

// 倒數：剩不到一小時每秒更新，其他時候每 30 秒。時間一到自動重新載入並播放升空。
// 主人的「開了沒」以後端為準，所以要重新載入才會開；沒開成（網路或伺服器忙）每 30 秒再試。
// 開燈瞬間大家會同時重新載入，隨機錯開 2～8 秒。
const spread = 2000 + Math.random() * 6000;
let tick = 0;
setInterval(() => {
  tick++;
  if (!S.tree || document.body.classList.contains('is-open')) return;
  const left = S.tree.unlockAt - Date.now();
  if (left < 3600e3 || tick % 30 === 0) renderPills();
  if (left + spread > 0 || S.loading || Date.now() < S.nextTry) return;
  S.nextTry = Date.now() + 30000;
  load({ launch: true });
}, 1000);

load({ launch: !DEMO && Date.now() - (Number(sessionStorage.getItem('ny_seen_' + id)) || 0) > 3600e3 });
try { sessionStorage.setItem('ny_seen_' + id, String(Date.now())); } catch (e) { /* 無痕模式 */ }
