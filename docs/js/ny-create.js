// 新年天燈：建立頁
import { CONFIG } from './config.js';
import { api, DEMO, setOwnerCode, safeSet } from './api.js';
import { $, $$, toast, busy, copyText, mountTurnstile } from './ui.js';
import { lineShareUrl, systemShare } from './share.js';
import { igCardHtml, whenQrReady } from './promo.js';
import { LANTERNS, LANTERN_KEYS, lanternSrc, BUDDIES, BUDDY_KEYS, buddySrc, SCENES, SCENE_KEYS, sceneSrc, lanternUrl } from './lantern-common.js';

if (DEMO) { $('#demoBar').hidden = false; document.body.classList.add('demo-on'); }

// 1/1 之後文案要跟著換：1/1～1/7 還能放（願望馬上看得到），1/8 起到月底不收
const today = new Date();
const opened = today.getMonth() === 0;
const over = opened && today.getDate() >= 8;
if (opened) {
  $('.ny-hero p').innerHTML = over ? '今年的天燈已經放完了，謝謝大家一起許願。年底再來放一盞吧。'
    : '朋友在你的天燈旁放一盞小燈、寫下給你的新年願望。<b>天燈已經升空了</b>，現在寫的願望馬上就能打開，收到 1/7 晚上為止。';
  $('#createBtn').nextElementSibling.textContent = '建立後會拿到一組管理碼，看願望要用它，記得存好。';
  $('#email').closest('.field').hidden = true;   // 已經開燈，不用再提醒
  if (over) { $('#createBtn').disabled = true; $('#createBtn').textContent = '今年的天燈放完了'; }
}

const state = { style: 'red', buddy: 'sasa_hi', scene: 'pingxi' };

function pickHtml(name, keys, labels, src, cur) {
  return keys.map(k => `
    <label class="ny-pick${k === cur ? ' on' : ''}">
      <input type="radio" name="${name}" value="${k}" ${k === cur ? 'checked' : ''}>
      <img src="${src(k)}" alt="" loading="lazy"><span>${labels[k]}</span>
    </label>`).join('');
}
$('#lanternPick').innerHTML = pickHtml('style', LANTERN_KEYS, LANTERNS, lanternSrc, state.style);
$('#buddyPick').innerHTML = pickHtml('buddy', BUDDY_KEYS, BUDDIES, buddySrc, state.buddy);
$('#scenePick').innerHTML = pickHtml('scene', SCENE_KEYS, SCENES, sceneSrc, state.scene);

/** 換圖時播一下彈跳動畫 */
function swap(img, src) {
  img.src = src;
  img.classList.toggle('pop', false); void img.offsetWidth; img.classList.toggle('pop', true);
}

$('#nyForm').addEventListener('change', e => {
  const t = e.target;
  if (!(t.name in state)) return;
  state[t.name] = t.value;
  $$(`input[name=${t.name}]`).forEach(i => i.closest('.ny-pick').classList.toggle('on', i.checked));
  if (t.name === 'style') swap($('#pvLantern'), lanternSrc(t.value));
  if (t.name === 'buddy') swap($('#pvBuddy'), buddySrc(t.value));
  if (t.name === 'scene') $('#bg').dataset.scene = t.value;
});

const getTs = mountTurnstile($('#createTs'), CONFIG.TURNSTILE_SITEKEY);

$('#nyForm').addEventListener('submit', async e => {
  e.preventDefault();
  const name = $('#name').value.trim();
  if (!name) { toast('幫天燈取個名字吧'); $('#name').focus(); return; }
  const email = $('#email').value.trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { toast('Email 格式好像不太對'); $('#email').focus(); return; }
  const btn = $('#createBtn');
  busy(btn, true, '點火中…');
  try {
    const r = await api('createTree', {
      name, theme: 'lantern', treeStyle: state.style, topper: state.buddy, background: state.scene, custom: {},
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, turnstile: getTs(),
      email, emailNews: $('#emailNews').checked
    });
    setOwnerCode(r.treeId, r.ownerCode);
    safeSet('xt_mine_' + r.treeId, '1');   // 在這台裝置放的燈，開燈後不用再問「這是你的天燈嗎」
    showResult(r, name);
  } catch (err) {
    toast(err.message);
  } finally {
    busy(btn, false);
  }
});

function showResult(r, name) {
  const url = lanternUrl(r.treeId);
  const manageUrl = url + '#k=' + r.ownerCode;
  const text = `🏮 我放了一盞天燈「${name}」，來寫一句新年願望給我吧！${opened ? '' : '1/1 零點才會打開～'}`;
  $('#nyForm').hidden = true;
  const box = $('#result');
  box.hidden = false;
  box.innerHTML = `
    <h2>天燈點好了 🏮</h2>
    <p>把連結傳給朋友，請他們寫下給你的新年願望。</p>
    <div class="copy-row"><input readonly value="${url}" aria-label="分享連結"><button class="btn sm" id="cpUrl">複製</button></div>
    <div class="share-row">
      <a class="btn line" target="_blank" rel="noopener" href="${lineShareUrl(url, text)}">LINE 分享</a>
      <button class="btn" id="sys">其他分享</button>
      <a class="btn primary" href="${manageUrl}">看我的天燈</a>
    </div>
    <h3>你的管理碼</h3>
    <div class="owner-code">${r.ownerCode}</div>
    <p class="fine">看願望要用這組碼。在同一支手機會自動記住，換手機就要輸入，建議截圖存好。</p>
    <button class="btn sm" id="cpCode">複製管理連結</button>`;
  $('#cpUrl').addEventListener('click', () => copyText(url));
  $('#cpCode').addEventListener('click', () => copyText(manageUrl, '已複製管理連結，別傳給別人喔'));
  $('#sys').addEventListener('click', () => systemShare(url, text));
  box.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

whenQrReady(() => { $('#igSlot').innerHTML = igCardHtml({ text: '新的節日小遊戲、每天的療癒小日常都會先在 IG 公布' }); });
