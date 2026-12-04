import { CONFIG } from './config.js';
import { THEMES, LABELS, renderScene, ornamentSvg, bgCss, esc } from './art.js';
import { api, DEMO, setOwnerCode, senderToken } from './api.js';
import { keywordDesign } from './design.js';
import { $, toast, busy, copyText, modal, mountTurnstile } from './ui.js';
import { treeUrl, lineShareUrl, systemShare } from './share.js';

const state = {
  theme: 'chinchilla',
  treeStyle: 'snowy',
  topper: 'cc_head',
  background: 'night',
  custom: {}
};

const SAMPLE = {
  classic: ['ball', 'gift', 'candy', 'bell', 'ginger', 'star', 'sock', 'cocoa', 'flake'],
  chinchilla: ['cc_santa', 'cc_cocoa', 'cc_scarf', 'cc_gift', 'cc_antler', 'cc_star', 'cc_snow', 'cc_sleep', 'cc_santa']
};

if (DEMO) $('#demoBar').hidden = false;
const getCreateTs = mountTurnstile($('#createTs'), CONFIG.TURNSTILE_SITEKEY);
const getDesignTs = mountTurnstile($('#designTs'), CONFIG.TURNSTILE_SITEKEY);

// ─────────────────────────── 選項 ───────────────────────────

function renderThemeCards() {
  $('#themeCards').innerHTML = Object.entries(THEMES).map(([k, t]) => `
    <label class="theme-card${state.theme === k ? ' on' : ''}">
      <input type="radio" name="theme" value="${k}" ${state.theme === k ? 'checked' : ''}>
      <span class="tc-art">${ornamentSvg(k === 'chinchilla' ? 'cc_santa' : 'ball', 52)}</span>
      <span class="tc-name">${t.label}</span>
    </label>`).join('');
}

function chips(el, key, list) {
  el.innerHTML = list.map(v => `
    <label class="chip${state[key] === v ? ' on' : ''}">
      <input type="radio" name="${key}" value="${v}" ${state[key] === v ? 'checked' : ''}>
      ${key === 'topper' ? `<span class="chip-ico">${ornamentSvg(v, 26)}</span>` : ''}${LABELS[v] || v}
    </label>`).join('');
}

function renderOptions() {
  const T = THEMES[state.theme];
  if (!T.toppers.includes(state.topper)) state.topper = T.toppers[0];
  renderThemeCards();
  chips($('#treeChips'), 'treeStyle', T.trees);
  chips($('#topperChips'), 'topper', T.toppers);
  chips($('#bgChips'), 'background', T.backgrounds);
  renderPreview();
}

function renderPreview() {
  const items = SAMPLE[state.theme].map(o => ({ ornament: o }));
  const el = $('#preview');
  el.style.background = bgCss(state.background);
  el.dataset.bg = state.background;
  el.innerHTML = renderScene({ ...state }, items);
}

$('#createForm').addEventListener('change', e => {
  const t = e.target;
  if (t.name in state) {
    state[t.name] = t.value;
    if (t.name !== 'theme') state.custom = {};   // 手動改選項時，清掉 AI 給的自訂顏色
    renderOptions();
  }
});

// ─────────────────────────── 描述 → 設計 ───────────────────────────

let kwTimer;
$('#desc').addEventListener('input', () => {
  clearTimeout(kwTimer);
  kwTimer = setTimeout(() => {
    const kw = keywordDesign($('#desc').value);
    const hits = Object.keys(kw).length;
    Object.assign(state, kw);
    $('#kwHint').textContent = hits ? `已套用 ${hits} 個關鍵字` : '輸入時會自動套用關鍵字';
    if (hits) renderOptions();
  }, 300);
});

$('#aiDesignBtn').addEventListener('click', async () => {
  const desc = $('#desc').value.trim();
  if (desc.length < 2) { toast('先描述一下你想要的樹'); $('#desc').focus(); return; }
  const btn = $('#aiDesignBtn');
  busy(btn, true, 'AI 設計中…');
  try {
    const r = await api('aiDesign', { description: desc, senderToken: senderToken(), turnstile: getDesignTs() });
    Object.assign(state, { theme: r.theme, treeStyle: r.treeStyle, topper: r.topper, background: r.background, custom: r.custom || {} });
    const reply = $('#aiReply');
    reply.hidden = false;
    reply.textContent = '🎨 ' + r.reply;
    renderOptions();
  } catch (e) {
    // 退回關鍵字結果
    Object.assign(state, keywordDesign(desc));
    renderOptions();
    toast(e.message + '（已改用關鍵字幫你挑）', 3600);
  } finally {
    busy(btn, false);
  }
});

// ─────────────────────────── 建立 ───────────────────────────

$('#createForm').addEventListener('submit', async e => {
  e.preventDefault();
  const name = $('#name').value.trim();
  if (!name) { toast('幫你的樹取個名字吧'); $('#name').focus(); return; }
  const btn = $('#createBtn');
  busy(btn, true, '種樹中…');
  try {
    const r = await api('createTree', {
      name, theme: state.theme, treeStyle: state.treeStyle, topper: state.topper, background: state.background,
      custom: state.custom, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, turnstile: getCreateTs()
    });
    setOwnerCode(r.treeId, r.ownerCode);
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
  $('#createForm').closest('.create-grid').hidden = true;
  const el = $('#result');
  el.hidden = false;
  el.innerHTML = `
    <h2>🎉 你的樹種好了！</h2>
    <div class="result-tree scene" style="background:${bgCss(state.background)}">${renderScene({ ...state }, [])}</div>

    <h3>1. 分享給朋友</h3>
    <div class="copy-row"><input readonly value="${esc(url)}"><button class="btn sm" data-copy="${esc(url)}">複製</button></div>
    <div class="share-row">
      <a class="btn line" target="_blank" rel="noopener" href="${esc(lineShareUrl(url, shareText))}">LINE 分享</a>
      <button class="btn ghost" id="sysShare">其他分享</button>
      <button class="btn ghost" id="inviteBtn">✨ AI 幫我寫邀請文</button>
    </div>
    <div id="inviteBox"></div>

    <h3>2. 保存你的管理碼 🔑</h3>
    <div class="owner-code">${esc(r.ownerCode)}</div>
    <p class="fine">開箱、暫停收件、換裝飾都要用它。<b>遺失就無法開箱</b>，建議截圖或把下面的管理連結存到記事本（不要分享出去）。</p>
    <div class="copy-row"><input readonly value="${esc(manageUrl)}"><button class="btn sm" data-copy="${esc(manageUrl)}">複製管理連結</button></div>

    <a class="btn primary big" href="${esc(url)}">前往我的樹 →</a>`;

  el.addEventListener('click', ev => {
    const c = ev.target.closest('[data-copy]');
    if (c) copyText(c.dataset.copy);
  });
  $('#sysShare').addEventListener('click', () => systemShare(url, shareText));
  $('#inviteBtn').addEventListener('click', async ev => {
    const b = ev.currentTarget;
    busy(b, true, 'AI 撰寫中…');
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
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

$('#howLink').addEventListener('click', e => {
  e.preventDefault();
  modal(`<h2>怎麼玩？</h2>
    <ol class="how">
      <li><b>種一棵樹</b>：取名字、挑主題和裝飾，或直接描述你想要的樣子。</li>
      <li><b>分享連結</b>：丟到 LINE 群組或下載圖卡貼到 IG。</li>
      <li><b>朋友掛吊飾</b>：選一顆吊飾、寫一句話，不用登入，可以匿名。</li>
      <li><b>12/25 開箱</b>：聖誕節當天，你才看得到大家寫了什麼。</li>
    </ol>
    <p class="fine">不友善的留言會先由 AI 標記起來，開箱時由你決定要不要看。</p>`);
});

renderOptions();
