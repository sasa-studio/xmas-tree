import { CONFIG } from './config.js';
import { THEMES, LABELS, PER_PAGE, renderScene, ornamentSvg, bgCss, esc } from './art.js';
import { api, DEMO, senderToken, getOwnerCode, setOwnerCode, forgetOwnerCode, demoUnlocked, setDemoUnlocked } from './api.js';
import { RELATIONS, TONES, randomTemplate } from './templates.js';
import { $, $$, toast, modal, copyText, countdownText, fmtDate, busy, mountTurnstile } from './ui.js';
import { treeUrl, lineShareUrl, systemShare, downloadCard } from './share.js';

const treeId = new URLSearchParams(location.search).get('t') || '';

// 管理連結 #k=xxxx：存起來後立刻從網址拿掉，避免截圖或轉傳時外流
const hashCode = (location.hash.match(/k=([a-z0-9-]{8,40})/i) || [])[1];
if (hashCode && treeId) {
  setOwnerCode(treeId, hashCode.toLowerCase());
  history.replaceState(null, '', location.pathname + location.search);
}

const S = { tree: null, ornaments: [], mine: [], owner: null, page: 0, ai: { enabled: false } };

if (DEMO) {
  $('#demoBar').hidden = false;
  $('#demoUnlock').checked = demoUnlocked();
  $('#demoUnlock').addEventListener('change', e => { setDemoUnlocked(e.target.checked); load(); });
}

// ─────────────────────────── 載入 ───────────────────────────

async function load() {
  if (!treeId) return notFound();
  try {
    const [pub, mine, ai] = await Promise.all([
      api('getTree', { treeId }),
      api('getMine', { treeId, senderToken: senderToken() }).catch(() => []),
      api('aiStatus').catch(() => ({ enabled: false }))
    ]);
    S.tree = pub.tree; S.ornaments = pub.ornaments; S.mine = mine; S.ai = ai;
    const code = getOwnerCode(treeId);
    S.owner = null;
    if (code) {
      try { S.owner = await api('ownerGet', { treeId, ownerCode: code }); }
      catch (e) { if (e.code === 'NOT_OWNER') forgetOwnerCode(treeId); }
    }
    render();
  } catch (e) {
    if (e.code === 'NO_TREE') return notFound();
    $('#treeName').textContent = '載入失敗';
    $('#treeMeta').textContent = e.message;
  }
}

function notFound() {
  document.title = '找不到這棵樹';
  $('#treeName').textContent = '找不到這棵樹 🥲';
  $('#treeMeta').innerHTML = '連結可能有誤。<a href="index.html">自己種一棵？</a>';
  $('#actions').hidden = true;
}

const isOwner = () => !!S.owner;
const unlocked = () => (S.owner ? S.owner.unlocked : (demoUnlocked() || Date.now() >= S.tree.unlockAt));
const mineIds = () => new Set(S.mine.map(m => m.id));

/** 擁有者解鎖後用帶訊息的清單，其他人用公開清單。 */
function list() {
  if (S.owner && S.owner.ornaments) return S.owner.ornaments.filter(o => o.status !== 'hidden');
  return S.ornaments;
}

// ─────────────────────────── 畫面 ───────────────────────────

function render() {
  const t = S.tree;
  document.title = `${t.name}｜${CONFIG.SITE_NAME}`;
  document.body.dataset.theme = t.theme;
  $('#treeName').textContent = t.name;
  const lock = unlocked() ? '🎁 已經可以開箱囉' : `🔒 距離開箱還有 ${countdownText(t.unlockAt)}`;
  const recv = t.accepting ? `收件到 ${fmtDate(t.closeAt - 1)}` : '暫停收件中';
  $('#treeMeta').textContent = `${t.count} 份祝福 · ${lock} · ${recv}`;

  renderScene_();
  $('#addBtn').hidden = !t.accepting;
  $('#mineBtn').hidden = !S.mine.length;
  $('#mineBtn').textContent = `我掛的（${S.mine.length}）`;
  renderOwner();
}

function renderScene_() {
  const all = list();
  const pages = Math.max(1, Math.ceil(all.length / PER_PAGE));
  S.page = Math.min(S.page, pages - 1);
  const items = all.slice(S.page * PER_PAGE, (S.page + 1) * PER_PAGE);
  const el = $('#scene');
  el.style.background = bgCss(S.tree.background);
  el.dataset.bg = S.tree.background;
  el.innerHTML = renderScene(S.tree, items, { interactive: true, showNames: true }) +
    (all.length ? '' : `<div class="empty-hint">樹上還空空的<br>當第一個掛吊飾的人吧！</div>`);
  $('#pager').hidden = pages <= 1;
  $('#pgInfo').textContent = `${S.page + 1} / ${pages}`;
}

$('#prevPg').addEventListener('click', () => { const n = Math.ceil(list().length / PER_PAGE); S.page = (S.page - 1 + n) % n; renderScene_(); });
$('#nextPg').addEventListener('click', () => { const n = Math.ceil(list().length / PER_PAGE); S.page = (S.page + 1) % n; renderScene_(); });
$('#scene').addEventListener('click', e => {
  const g = e.target.closest('.orn');
  if (g) showOrnament(g.dataset.id);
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
    body = `<p class="msg">${esc(mine.message)}</p><p class="fine">🔐 這是你寫的，只有你和樹的主人看得到${mine.isPublic ? '（你選擇了公開）' : ''}。</p>`;
  } else if (o.message) {
    body = `<p class="msg">${esc(o.message)}</p><p class="fine">寄件人選擇公開這則祝福。 <a href="#" class="report" data-id="${esc(o.id)}">檢舉</a></p>`;
  } else {
    body = `<p class="sealed">🔒 這是寫給「${esc(S.tree.name)}」的祝福<br>${unlocked() ? '只有樹的主人看得到' : '聖誕節才會打開'}</p>`;
  }

  const m = modal(`
    <div class="orn-view">
      <div class="orn-big">${ornamentSvg(o.ornament, 120)}</div>
      <p class="from">來自 <b>${who}</b> · ${esc(LABELS[o.ornament] || '')}</p>
      ${body}
    </div>`);
  bindMessageActions(m, o);
}

/** 擁有者看訊息：被標記的先折起來。 */
function messageBlock(o) {
  const tag = o.status === 'pending' ? '<span class="tag gray">未經 AI 審核</span>' : '';
  if (o.status === 'flagged') {
    return `<div class="flag-gate">
        <p>⚠️ 這則可能會讓你不舒服<br><small>${esc(o.reason || 'AI 判定內容不太友善')}</small></p>
        <div class="row center">
          <button class="btn sm ghost" data-act="reveal">還是要看</button>
          <button class="btn sm" data-act="hide" data-id="${esc(o.id)}">直接隱藏</button>
        </div>
      </div>
      <p class="msg" hidden>${esc(o.message)}</p>
      <div class="row center" data-after hidden>
        <button class="btn sm ghost" data-act="ok" data-id="${esc(o.id)}">這則沒問題</button>
        <button class="btn sm" data-act="hide" data-id="${esc(o.id)}">隱藏</button>
      </div>`;
  }
  return `${tag}<p class="msg">${esc(o.message)}</p>
    <div class="row center"><button class="btn sm ghost" data-act="hide" data-id="${esc(o.id)}">隱藏這則</button></div>`;
}

function bindMessageActions(m, o) {
  m.el.addEventListener('click', async e => {
    const a = e.target.closest('[data-act], .report');
    if (!a) return;
    e.preventDefault();
    if (a.classList.contains('report')) return reportFlow(a.dataset.id, m);
    if (a.dataset.act === 'reveal') {
      $('.flag-gate', m.el).hidden = true;
      $('.msg', m.el).hidden = false;
      $('[data-after]', m.el).hidden = false;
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

function reportFlow(id, parent) {
  parent.close();
  const m = modal(`<h2>檢舉這則留言</h2>
    <div class="chips col">${['騷擾或霸凌', '色情或不雅', '仇恨或歧視', '詐騙或廣告', '其他'].map((r, i) =>
      `<label class="chip"><input type="radio" name="rr" value="${r}" ${i ? '' : 'checked'}>${r}</label>`).join('')}</div>
    <button class="btn primary" id="doReport">送出檢舉</button>`);
  $('#doReport', m.el).addEventListener('click', async () => {
    const reason = ($('input[name=rr]:checked', m.el) || {}).value;
    try { await api('report', { treeId, ornamentId: id, reason }); toast('已收到檢舉，謝謝你'); m.close(); load(); }
    catch (e) { toast(e.message); }
  });
}

// ─────────────────────────── 掛吊飾 ───────────────────────────

$('#addBtn').addEventListener('click', () => {
  const T = THEMES[S.tree.theme] || THEMES.classic;
  let chosen = T.ornaments[0];
  let rel = 'friend', tone = 'warm';
  const m = modal(`
    <h2>掛一顆祝福給「${esc(S.tree.name)}」</h2>
    <p class="step">1. 選一顆吊飾</p>
    <div class="orn-grid">${T.ornaments.map((k, i) => `
      <button type="button" class="orn-pick${i ? '' : ' on'}" data-k="${k}" aria-label="${LABELS[k]}">${ornamentSvg(k, 54)}<span>${LABELS[k]}</span></button>`).join('')}
    </div>
    <p class="step">2. 寫下祝福</p>
    <div class="tpl-bar">
      <select id="tplRel" aria-label="關係">${Object.entries(RELATIONS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
      <select id="tplTone" aria-label="語氣">${Object.entries(TONES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
      <button type="button" class="btn sm ghost" id="tplBtn">💡 給我一句</button>
    </div>
    <textarea id="msg" rows="4" maxlength="300" placeholder="想對他說什麼？（聖誕節才會打開）"></textarea>
    <div class="counter"><span id="cnt">0</span>/300</div>
    <label class="field inline"><span>暱稱</span><input id="nick" maxlength="12" placeholder="留空就是匿名"></label>
    <label class="check"><input type="checkbox" id="pub"> 讓其他訪客也看得到（預設只有樹的主人看得到）</label>
    <div id="addTs" class="ts"></div>
    <button class="btn primary big" id="send">掛上去 🎄</button>
    <p class="fine">送出後就不能修改。不友善的內容會被 AI 標記，樹的主人可以選擇不看。</p>`, { wide: true });

  const getTs = mountTurnstile($('#addTs', m.el), CONFIG.TURNSTILE_SITEKEY);
  const ta = $('#msg', m.el);
  ta.addEventListener('input', () => { $('#cnt', m.el).textContent = Array.from(ta.value).length; });
  $$('.orn-pick', m.el).forEach(b => b.addEventListener('click', () => {
    $$('.orn-pick', m.el).forEach(x => x.classList.remove('on'));
    b.classList.add('on'); chosen = b.dataset.k;
  }));
  $('#tplRel', m.el).addEventListener('change', e => { rel = e.target.value; });
  $('#tplTone', m.el).addEventListener('change', e => { tone = e.target.value; });
  $('#tplBtn', m.el).addEventListener('click', () => {
    ta.value = randomTemplate(rel, tone, ta.value);
    ta.dispatchEvent(new Event('input'));
  });

  $('#send', m.el).addEventListener('click', async e => {
    const message = ta.value.trim();
    if (!message) { toast('寫一句話吧'); ta.focus(); return; }
    const btn = e.currentTarget;
    busy(btn, true, '掛上去中…');
    try {
      const r = await api('addOrnament', {
        treeId, ornament: chosen, message, nickname: $('#nick', m.el).value.trim(),
        isPublic: $('#pub', m.el).checked, senderToken: senderToken(), turnstile: getTs()
      });
      m.close();
      toast('掛好了！聖誕節他就會看到 🎁');
      await load();
      // 跳到新吊飾所在頁並播放掉落動畫
      S.page = Math.floor((r.seq - 1) / PER_PAGE);
      renderScene_();
      const g = $(`.orn[data-id="${CSS.escape(r.id)}"]`);
      if (g) g.classList.add('drop');
    } catch (err) {
      toast(err.message);
      busy(btn, false);
    }
  });
});

$('#mineBtn').addEventListener('click', () => {
  modal(`<h2>我掛的祝福</h2><div class="mine-list">${S.mine.map(o => `
    <div class="mine-item">${ornamentSvg(o.ornament, 48)}<div><p>${esc(o.message)}</p>
    <small>${o.nickname ? '署名 ' + esc(o.nickname) : '匿名'} · ${o.isPublic ? '公開' : '只有樹主人看得到'}</small></div></div>`).join('')}</div>`);
});

// ─────────────────────────── 分享 ───────────────────────────

$('#shareBtn').addEventListener('click', () => {
  const url = treeUrl(treeId);
  const text = `🎄 來「${S.tree.name}」掛一顆祝福吧！聖誕節才會打開～`;
  const m = modal(`
    <h2>分享這棵樹</h2>
    <div class="copy-row"><input readonly value="${esc(url)}"><button class="btn sm" id="cp">複製</button></div>
    <div class="share-row">
      <a class="btn line" target="_blank" rel="noopener" href="${esc(lineShareUrl(url, text))}">LINE 分享</a>
      <button class="btn ghost" id="sys">其他分享</button>
      <button class="btn ghost" id="card">📸 下載 IG 圖卡</button>
    </div>
    ${isOwner() ? `<button class="btn ghost" id="inv" ${S.ai.enabled ? '' : 'disabled'}>✨ AI 幫我寫邀請文</button><div id="invBox"></div>` : ''}`);
  $('#cp', m.el).addEventListener('click', () => copyText(url));
  $('#sys', m.el).addEventListener('click', () => systemShare(url, text));
  $('#card', m.el).addEventListener('click', async e => {
    busy(e.currentTarget, true, '產生中…');
    try { await downloadCard({ tree: S.tree, items: list().slice(0, PER_PAGE), url, kind: 'invite' }); }
    catch (err) { toast('圖卡產生失敗'); }
    busy(e.currentTarget, false);
  });
  const inv = $('#inv', m.el);
  if (inv) {
    const show = d => { $('#invBox', m.el).innerHTML = `<div class="invite-list">${d.texts.map(t => `
      <div class="invite-item"><p>${esc(t)}</p><button class="btn sm" data-copy="${esc(t + '\n' + url)}">複製</button></div>`).join('')}</div>`; };
    if (S.owner.invite) show(S.owner.invite);
    if (!S.owner.inviteLeft) inv.hidden = true;
    inv.addEventListener('click', async () => {
      busy(inv, true, 'AI 撰寫中…');
      try { const d = await api('aiInvite', { treeId, ownerCode: getOwnerCode(treeId) }); show(d); S.owner.invite = d; S.owner.inviteLeft = d.left; if (!d.left) inv.hidden = true; }
      catch (err) { toast(err.message); }
      busy(inv, false);
    });
    m.el.addEventListener('click', e => { const c = e.target.closest('[data-copy]'); if (c) copyText(c.dataset.copy); });
  }
});

// ─────────────────────────── 擁有者面板 ───────────────────────────

function renderOwner() {
  const el = $('#ownerPanel');
  if (!isOwner()) { el.hidden = true; return; }
  const o = S.owner, st = o.stats, t = S.tree;
  el.hidden = false;
  const aiOff = !S.ai.enabled || S.ai.paused;

  const before = `
    <div class="countdown"><small>距離開箱</small><b>${countdownText(t.unlockAt)}</b></div>
    <div class="teaser" id="teaser">${o.teaser ? teaserHtml(o.teaser) : `<p class="fine">收到 5 則以上祝福後，可以偷看大家的「氛圍」，不會透露內容。</p>`}</div>
    <button class="btn ghost" id="teaserBtn" ${aiOff ? 'disabled' : ''}>✨ 偷看氛圍</button>`;

  const after = `
    <button class="btn primary big" id="unboxBtn" ${st.total ? '' : 'disabled'}>🎁 開始開箱（${st.total - st.hidden} 則）</button>
    ${st.flagged ? `<p class="fine">⚠️ 有 ${st.flagged} 則被 AI 標記為可能不友善，開箱時會先折起來。</p>` : ''}
    <div id="recap">${o.recap ? recapHtml(o.recap) : ''}</div>
    <div class="row">
      <button class="btn ghost" id="recapBtn" ${aiOff && !o.recap ? 'disabled' : ''}>✨ 今年大家眼中的你</button>
      <button class="btn ghost" id="recapCard" ${o.recap ? '' : 'hidden'}>📸 下載回顧圖卡</button>
    </div>`;

  el.innerHTML = `
    <h2>🔑 樹主人專區</h2>
    <div class="stats">
      <div><b>${st.total}</b><small>全部</small></div>
      <div><b>${st.ok}</b><small>審核通過</small></div>
      <div><b>${st.pending}</b><small>審核中</small></div>
      <div><b>${st.flagged}</b><small>被標記</small></div>
    </div>
    ${o.unlocked ? after : before}
    <div class="owner-tools">
      <label class="switch"><input type="checkbox" id="accepting" ${t.accepting ? 'checked' : ''}> 開放收件</label>
      <button class="btn sm ghost" id="lookBtn">🎨 換裝飾</button>
      <button class="btn sm ghost" id="manageBtn">管理連結</button>
    </div>
    ${aiOff ? '<p class="fine">AI 功能暫時休息中，其他功能都能正常使用。</p>' : ''}`;

  $('#accepting').addEventListener('change', async e => {
    try { await api('ownerUpdate', { treeId, ownerCode: getOwnerCode(treeId), accepting: e.target.checked }); toast(e.target.checked ? '開放收件' : '已暫停收件'); load(); }
    catch (err) { toast(err.message); e.target.checked = !e.target.checked; }
  });
  $('#lookBtn').addEventListener('click', lookEditor);
  $('#manageBtn').addEventListener('click', () => {
    const link = treeUrl(treeId) + '#k=' + getOwnerCode(treeId);
    const m = modal(`<h2>管理連結</h2><p class="fine">在別的裝置打開這個連結，就能管理和開箱。<b>不要分享給別人。</b></p>
      <div class="owner-code">${esc(getOwnerCode(treeId))}</div>
      <div class="copy-row"><input readonly value="${esc(link)}"><button class="btn sm" id="cpm">複製</button></div>`);
    $('#cpm', m.el).addEventListener('click', () => copyText(link));
  });

  const tb = $('#teaserBtn');
  if (tb) tb.addEventListener('click', async () => {
    busy(tb, true, 'AI 偷看中…');
    try { const d = await api('aiTeaser', { treeId, ownerCode: getOwnerCode(treeId) }); S.owner.teaser = d; $('#teaser').innerHTML = teaserHtml(d); if (d.cached) toast('氛圍沒什麼變化，下次再來看看'); }
    catch (e) { toast(e.message); }
    busy(tb, false);
  });
  const ub = $('#unboxBtn');
  if (ub) ub.addEventListener('click', unbox);
  const rb = $('#recapBtn');
  if (rb) rb.addEventListener('click', async () => {
    busy(rb, true, 'AI 整理中…');
    try {
      const d = await api('aiRecap', { treeId, ownerCode: getOwnerCode(treeId) });
      S.owner.recap = d;
      $('#recap').innerHTML = recapHtml(d);
      $('#recapCard').hidden = false;
    } catch (e) { toast(e.message, 3600); }
    busy(rb, false);
  });
  const rc = $('#recapCard');
  if (rc) rc.addEventListener('click', async () => {
    busy(rc, true, '產生中…');
    try { await downloadCard({ tree: S.tree, items: list().slice(0, PER_PAGE), url: treeUrl(treeId), kind: 'recap', recap: S.owner.recap }); }
    catch (e) { toast('圖卡產生失敗'); }
    busy(rc, false);
  });
}

function teaserHtml(d) {
  return `<div class="teaser-card">
    <div class="tags">${(d.tags || []).map(t => `<span>#${esc(t)}</span>`).join('')}</div>
    <p>${S.tree.theme === 'chinchilla' ? `<span class="cc-say">${ornamentSvg('cc_head', 34)}</span>` : '🧝 '}${esc(d.line || '')}</p>
  </div>`;
}

function recapHtml(d) {
  return `<div class="recap-card">
    <h3>${esc(d.title)}</h3>
    <p>${esc(d.summary)}</p>
    <div class="tags">${(d.keywords || []).map(k => `<span>${esc(k)}</span>`).join('')}</div>
    <p class="closing">${esc(d.closing)}</p>
  </div>`;
}

function lookEditor() {
  const T = THEMES[S.tree.theme] || THEMES.classic;
  const cur = { treeStyle: S.tree.treeStyle, topper: S.tree.topper, background: S.tree.background };
  const group = (key, arr) => `<div class="chips">${arr.map(v => `
    <label class="chip${cur[key] === v ? ' on' : ''}"><input type="radio" name="${key}" value="${v}" ${cur[key] === v ? 'checked' : ''}>${LABELS[v]}</label>`).join('')}</div>`;
  const m = modal(`<h2>換裝飾</h2><p class="fine">已收到的吊飾都會保留。</p>
    <div class="scene mini" id="lookPrev"></div>
    <p class="step">樹的樣式</p>${group('treeStyle', T.trees)}
    <p class="step">樹頂</p>${group('topper', T.toppers)}
    <p class="step">背景</p>${group('background', T.backgrounds)}
    <button class="btn primary" id="saveLook">儲存</button>`, { wide: true });
  const prev = () => {
    const t = { ...S.tree, ...cur, custom: {} };
    const el = $('#lookPrev', m.el);
    el.style.background = bgCss(t.background);
    el.innerHTML = renderScene(t, list().slice(0, PER_PAGE));
  };
  prev();
  m.el.addEventListener('change', e => {
    if (!(e.target.name in cur)) return;
    cur[e.target.name] = e.target.value;
    $$(`input[name=${e.target.name}]`, m.el).forEach(i => i.parentElement.classList.toggle('on', i.checked));
    prev();
  });
  $('#saveLook', m.el).addEventListener('click', async () => {
    try { await api('ownerUpdate', { treeId, ownerCode: getOwnerCode(treeId), ...cur, custom: {} }); toast('換好了'); m.close(); load(); }
    catch (e) { toast(e.message); }
  });
}

// ─────────────────────────── 開箱 ───────────────────────────

function unbox() {
  const items = list().slice().sort((a, b) => a.seq - b.seq);
  if (!items.length) return;
  let i = 0;
  const m = modal(`<div class="unbox">
      <div class="ub-progress"><span id="ubIdx"></span></div>
      <div class="ub-stage" id="ubStage"></div>
      <div class="row center">
        <button class="btn ghost" id="ubPrev">‹ 上一顆</button>
        <button class="btn primary" id="ubNext">下一顆 ›</button>
      </div>
    </div>`, { wide: true });
  const show = () => {
    const o = items[i];
    $('#ubIdx', m.el).textContent = `${i + 1} / ${items.length}`;
    $('#ubStage', m.el).innerHTML = `
      <div class="ub-gift">${ornamentSvg(o.ornament, 140)}</div>
      <div class="ub-card">
        <p class="from">來自 <b>${o.nickname ? esc(o.nickname) : '匿名'}</b></p>
        ${messageBlock(o)}
      </div>`;
    $('#ubPrev', m.el).disabled = i === 0;
    $('#ubNext', m.el).textContent = i === items.length - 1 ? '開完了 🎉' : '下一顆 ›';
  };
  bindMessageActions(m, null);
  $('#ubPrev', m.el).addEventListener('click', () => { if (i > 0) { i--; show(); } });
  $('#ubNext', m.el).addEventListener('click', () => {
    if (i < items.length - 1) { i++; show(); }
    else { m.close(); toast('全部開完了！試試「今年大家眼中的你」✨'); }
  });
  show();
}

// 每分鐘更新倒數
setInterval(() => { if (S.tree) render(); }, 60000);

load();
