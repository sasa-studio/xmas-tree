// 逛逛大家的樹：只列出主人自己選擇公開的樹（樹名、外觀、祝福數），不含任何留言。
import { api, DEMO } from './api.js';
import { $, $$, toast } from './ui.js';
import { esc, bgImage, LABELS } from './art.js';

let data = null;
let tab = 'top';

if (DEMO) $('#demoBar').hidden = false;

function card(t, i) {
  const rank = tab === 'top' ? `<span class="ex-rank${i < 3 ? ' medal' : ''}">${i + 1}</span>` : '';
  return `<a class="ex-card" href="tree.html?t=${encodeURIComponent(t.treeId)}">
    <span class="ex-thumb" style="background-image:url('${bgImage(t.background, true)}')">
      <img src="assets/trees/${encodeURIComponent(t.treeStyle || 'classic')}.webp" alt="" loading="lazy" decoding="async">
      ${rank}
    </span>
    <span class="ex-info">
      <b>${esc(t.name)}</b>
      <small>🎁 ${t.count} 份祝福 · ${esc(LABELS[t.background] || '')}</small>
    </span>
  </a>`;
}

function render() {
  $$('.seg [data-tab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
  const list = (data && data[tab]) || [];
  if (!list.length) {
    $('#grid').innerHTML = `<div class="ex-empty">
      <p>還沒有人公開自己的樹。</p>
      <p class="fine">種一棵樹，在「管理」打開「公開到排行榜」，就會出現在這裡。</p>
      <a class="btn primary" href="index.html">種一棵聖誕樹</a></div>`;
    return;
  }
  $('#grid').innerHTML = list.map(card).join('');
}

async function load() {
  try {
    data = await api('leaderboard', {});
    $('#randomBtn').disabled = !(data.pool && data.pool.length);
    render();
  } catch (e) {
    $('#grid').innerHTML = `<p class="ex-empty">${esc(e.message || '載入失敗，請稍後再試')}</p>`;
  }
}

$$('.seg [data-tab]').forEach(b => b.addEventListener('click', () => { tab = b.dataset.tab; render(); }));
$('#randomBtn').addEventListener('click', () => {
  const pool = (data && data.pool) || [];
  if (!pool.length) { toast('還沒有公開的樹'); return; }
  location.href = 'tree.html?t=' + encodeURIComponent(pool[Math.floor(Math.random() * pool.length)]);
});
load();
