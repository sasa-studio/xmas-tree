import { CONFIG } from './config.js';
import { igCardHtml, whenQrReady } from './promo.js';
import { THEMES, LABELS, ornLabel, SNOW_LEVELS, BACKGROUNDS, renderBackdrop, renderScene, ornamentSvg, snowLevel, isDarkBg, esc } from './art.js';
import { api, DEMO, setOwnerCode, safeSet, senderToken } from './api.js';
import { keywordDesign } from './design.js';
import { $, toast, busy, copyText, mountTurnstile } from './ui.js';
import { treeUrl, lineShareUrl, systemShare } from './share.js';
import { Stage } from './stage.js';
import { music, SONG_IDS } from './music.js';

const state = {
  theme: 'chinchilla',
  treeStyle: 'snowy',
  topper: 'xmas_sasa_star',
  background: 'night',
  custom: { song: 'jingle' }
};

const SAMPLE = {
  classic: ['ball', 'gift', 'candy', 'bell', 'ginger', 'star', 'sock', 'cocoa', 'flake', 'mitten', 'cookie', 'pine'],
  chinchilla: ['xmas_sasa_ball', 'xmas_mimi', 'letter', 'xmas_hulu', 'gift', 'xmas_gaga', 'xmas_shishi', 'sock', 'xmas_guadi', 'xmas_shaishai', 'candy', 'xmas_sasa_gift']
};

if (DEMO) { $('#demoBar').hidden = false; document.body.classList.add('demo-on'); }
const getCreateTs = mountTurnstile($('#createTs'), CONFIG.TURNSTILE_SITEKEY);
const getDesignTs = mountTurnstile($('#designTs'), CONFIG.TURNSTILE_SITEKEY);

const stage = window.__stage = new Stage($('#stage'), { topInset: matchMedia('(max-width: 900px)').matches ? 90 : 190, bottomInset: matchMedia('(max-width: 900px)').matches ? 70 : 0 });
let firstPaint = true;

// ─────────────────────────── 選項 ───────────────────────────

function renderOptions() {
  const T = THEMES[state.theme];
  if (!T.toppers.includes(state.topper)) state.topper = T.toppers[0];
  document.body.dataset.theme = state.theme;

  $('#themeCards').innerHTML = Object.entries(THEMES).map(([k, t]) => `
    <label class="theme-card"><input type="radio" name="theme" value="${k}" ${state.theme === k ? 'checked' : ''}>
      ${ornamentSvg(k === 'chinchilla' ? 'sasa_hi' : 'ball', 46)}<b>${t.label}</b></label>`).join('');

  $('#treePicker').innerHTML = T.trees.map(v => `
    <label class="opt tree"><input type="radio" name="treeStyle" value="${v}" ${state.treeStyle === v ? 'checked' : ''}>
      <span class="thumb"><img src="assets/trees/${v}.webp" alt="" loading="lazy" decoding="async"></span>${LABELS[v]}</label>`).join('');

  $('#bgPicker').innerHTML = T.backgrounds.map(v => `
    <label class="opt"><input type="radio" name="background" value="${v}" ${state.background === v ? 'checked' : ''}>
      <span class="thumb">${renderBackdrop(v, { thumb: true, uid: 't' })}</span>${LABELS[v]}</label>`).join('');

  $('#topPicker').innerHTML = T.toppers.map(v => `
    <label class="opt icon"><input type="radio" name="topper" value="${v}" ${state.topper === v ? 'checked' : ''}>
      <span class="thumb">${ornamentSvg(v, 48)}</span>${ornLabel(v)}</label>`).join('');

  const snow = snowLevel(state);
  $('#snowSeg').innerHTML = SNOW_LEVELS.map(v => `
    <label><input type="radio" name="snow" value="${v}" ${snow === v ? 'checked' : ''}>${LABELS[v]}</label>`).join('');

  $('#song').innerHTML = ['none', ...SONG_IDS].map(v => `<option value="${v}" ${state.custom.song === v ? 'selected' : ''}>${LABELS[v]}</option>`).join('');
  renderPreview();
}

function renderPreview() {
  document.body.dataset.dark = isDarkBg(state.background) ? '1' : '0';
  $('.create-stage').dataset.dark = document.body.dataset.dark;
  stage.set({ ...state }, SAMPLE[state.theme].map((o, i) => ({ ornament: o, id: 's' + i })), { grow: firstPaint });
  firstPaint = false;
}

$('#createForm').addEventListener('change', e => {
  const t = e.target;
  if (t.name === 'snow') { state.custom = { ...state.custom, snow: t.value }; renderPreview(); return; }
  if (t.id === 'song') { state.custom = { ...state.custom, song: t.value }; if (music.playing) playSong(); return; }
  if (!(t.name in state)) return;
  state[t.name] = t.value;
  if (t.name === 'treeStyle') { const { treeColor, lightColors, ...rest } = state.custom; state.custom = rest; }   // 手動換樹時，清掉 AI 給的顏色
  if (t.name === 'background') { const { snow, ...rest } = state.custom; state.custom = rest; }    // 換背景時，雪量回到該背景的預設
  if (t.name === 'theme') renderOptions();
  else {
    if (t.name === 'background') {
      const s = snowLevel(state);
      $('#snowSeg').querySelectorAll('input').forEach(i => { i.checked = i.value === s; });
    }
    renderPreview();
  }
});

// ─────────────────────────── 2D／3D、音樂 ───────────────────────────

async function setMode(m) {
  const ok = await stage.setMode(m);
  if (ok === false) { toast('這台裝置不支援 3D，先用 2D 看看'); return; }
  $('#modeBtn .mode-label').textContent = stage.mode === '3d' ? '2D' : '3D';
  $('#modeBtn').setAttribute('aria-label', stage.mode === '3d' ? '切換成 2D' : '切換成 3D');
}
$('#modeBtn').addEventListener('click', () => setMode(stage.mode === '3d' ? '2d' : '3d'));

function playSong() {
  const s = state.custom.song;
  if (!s || s === 'none') { music.stop(); $('#musicBtn').classList.remove('playing', 'on'); return; }
  music.play(s);
  $('#musicBtn').classList.add('playing', 'on');
}
$('#musicBtn').addEventListener('click', () => {
  if (music.playing) { music.stop(); $('#musicBtn').classList.remove('playing', 'on'); }
  else { if (!state.custom.song || state.custom.song === 'none') { state.custom.song = 'jingle'; $('#song').value = 'jingle'; } playSong(); }
});

// ─────────────────────────── 描述 → 設計 ───────────────────────────

let kwTimer;
$('#desc').addEventListener('input', () => {
  clearTimeout(kwTimer);
  kwTimer = setTimeout(() => {
    const kw = keywordDesign($('#desc').value);
    const hits = Object.keys(kw).length;
    if (kw.custom) { state.custom = { ...state.custom, ...kw.custom }; delete kw.custom; }
    Object.assign(state, kw);
    $('#kwHint').textContent = hits ? `已依照描述幫你挑了 ${hits} 項` : '打字時會自動幫你挑';
    if (hits) renderOptions();
  }, 350);
});

$('#aiDesignBtn').addEventListener('click', async () => {
  const desc = $('#desc').value.trim();
  if (desc.length < 2) { toast('先描述一下你想要的樹'); $('#desc').focus(); return; }
  const btn = $('#aiDesignBtn');
  busy(btn, true, '設計中…');
  try {
    const r = await api('aiDesign', { description: desc, senderToken: senderToken(), turnstile: getDesignTs() });
    Object.assign(state, { theme: r.theme, treeStyle: r.treeStyle, topper: r.topper, background: r.background,
                           custom: { ...(r.custom || {}), song: state.custom.song } });
    const reply = $('#aiReply');
    reply.hidden = false;
    reply.textContent = r.reply;
    renderOptions();
  } catch (e) {
    const kw = keywordDesign(desc);
    if (kw.custom) { state.custom = { ...state.custom, ...kw.custom }; delete kw.custom; }
    Object.assign(state, kw);
    renderOptions();
    toast(e.message + '，先用描述裡的關鍵字幫你挑', 3600);
  } finally {
    busy(btn, false);
  }
});

// ─────────────────────────── 建立 ───────────────────────────

$('#createForm').addEventListener('submit', async e => {
  e.preventDefault();
  const name = $('#name').value.trim();
  if (!name) { toast('幫你的樹取個名字吧'); $('#name').focus(); return; }
  const email = $('#email').value.trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { toast('Email 格式好像不太對'); $('#email').focus(); return; }
  const btn = $('#createBtn');
  busy(btn, true, '種樹中…');
  try {
    const r = await api('createTree', {
      name, theme: state.theme, treeStyle: state.treeStyle, topper: state.topper, background: state.background,
      custom: state.custom, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, turnstile: getCreateTs(),
      email, emailNews: $('#emailNews').checked
    });
    setOwnerCode(r.treeId, r.ownerCode);
    safeSet('xt_mine_' + r.treeId, '1');   // 在這台裝置種的樹：開箱前不用再確認（見 tree.js）
    showResult(r, name);
  } catch (err) {
    toast(err.message);
  } finally {
    busy(btn, false);
  }
});

function showResult(r, name) {
  const url = treeUrl(r.treeId);
  const manageUrl = url + '#k=' + r.ownerCode;
  const shareText = `🎄 來我的聖誕樹「${name}」掛一顆祝福吧！聖誕節才會打開～`;
  $('#createForm').hidden = true;
  stage.set({ ...state }, [], { grow: true });
  stage.shake();
  const el = $('#result');
  el.hidden = false;
  el.innerHTML = `
    <div class="result-head">${ornamentSvg(state.theme === 'chinchilla' ? 'sasa_congrats' : 'gift', 64)}<h2>樹種好了</h2></div>
    <p class="fine">現在把連結傳給朋友，請大家來掛祝福。</p>

    <div class="step"><span class="step-no">1</span><h2>分享給朋友</h2><div class="step-body">
      <div class="copy-row"><input readonly value="${esc(url)}" aria-label="樹的連結"><button class="btn sm" data-copy="${esc(url)}">複製</button></div>
      <div class="share-row">
        <a class="btn line" target="_blank" rel="noopener" href="${esc(lineShareUrl(url, shareText))}">LINE 分享</a>
        <button class="btn" id="sysShare">其他分享</button>
        <button class="btn" id="inviteBtn">AI 幫我寫邀請文</button>
      </div>
      <div id="inviteBox"></div>
    </div></div>

    <div class="step"><span class="step-no">2</span><h2>存好管理碼</h2><div class="step-body">
      <div class="owner-code">${esc(r.ownerCode)}</div>
      <p class="fine">開箱、暫停收件、換裝飾都要用它。遺失就沒辦法開箱，建議截圖，或把下面的管理連結存到記事本。</p>
      <p class="warn-note">⚠️ 管理連結只給自己。<b>要分享給朋友，請用上面第 1 步的連結</b>；管理連結傳出去，別人就能管理你的樹，聖誕節後還能看到所有祝福。</p>
      <div class="copy-row manage"><input readonly value="${esc(manageUrl)}" aria-label="管理連結（只給自己）"><button class="btn sm" data-copy="${esc(manageUrl)}" data-msg="已複製管理連結，只給自己用，別傳給朋友喔">複製管理連結</button></div>
    </div></div>

    <a class="btn primary big block" href="${esc(url)}">前往我的樹</a>`;

  el.addEventListener('click', ev => {
    const c = ev.target.closest('[data-copy]');
    if (c) copyText(c.dataset.copy, c.dataset.msg);
  });
  $('#sysShare').addEventListener('click', () => systemShare(url, shareText));
  $('#inviteBtn').addEventListener('click', async ev => {
    const b = ev.currentTarget;
    busy(b, true, '撰寫中…');
    try {
      const inv = await api('aiInvite', { treeId: r.treeId, ownerCode: r.ownerCode });
      $('#inviteBox').innerHTML = `<div class="invite-list">${inv.texts.map(t => `
        <div class="invite-item"><p>${esc(t)}</p><button class="btn sm" data-copy="${esc(t + '\n' + url)}">複製</button></div>`).join('')}</div>
        <p class="fine">還可以重新產生 ${inv.left ?? 0} 次</p>`;
      if (!inv.left) b.hidden = true;
    } catch (e) {
      toast(e.message);
    } finally {
      busy(b, false);
    }
  });
  el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

renderOptions();
setMode(Stage.preferredMode());

// IG 追蹤卡（QR code 要等 qrcode.js 載入）
whenQrReady(() => { $('#igSlot').innerHTML = igCardHtml(); });
