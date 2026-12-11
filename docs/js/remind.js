// 舊樹主補留信箱：主人看自己的樹（還沒解鎖、還沒留過信箱）時，顯示「留下信箱，提醒你開箱」。
import { api, getOwnerCode, safeGet, safeSet } from './api.js';
import { $, toast, modal, busy } from './ui.js';

/**
 * @param {object} o
 * @param {HTMLElement} o.btn     要顯示／隱藏的按鈕
 * @param {string} o.treeId
 * @param {object|null} o.owner   ownerGet 的結果
 * @param {boolean} o.unlocked
 * @param {boolean} o.lantern     天燈用不同文字
 */
export function setupRemind({ btn, treeId, owner, unlocked, lantern = false }) {
  const done = safeGet('xt_remind_' + treeId) === '1';
  btn.hidden = !owner || unlocked || owner.hasEmail || done;
  if (btn.dataset.bound) return;
  btn.dataset.bound = '1';
  btn.addEventListener('click', () => {
    const when = lantern ? '1/1 天燈升空' : '12/25 開箱';
    const m = modal(`
      <div class="remind">
        <img src="${lantern ? 'assets/lantern/sasa.webp' : 'assets/chars/xmas_sasa_gift.webp'}" alt="" width="96" height="96">
        <h2>${when}時寄信提醒你</h2>
        <p>留下信箱，時間到了沙沙會寄一封信，附上直接打開的連結。只寄這一封，不會亂寄。</p>
        <form id="remindForm">
          <label class="field"><span class="lbl">Email</span>
            <input id="remindEmail" type="email" maxlength="100" placeholder="you@example.com" autocomplete="email" required>
          </label>
          <label class="check"><input type="checkbox" id="remindNews"> 也想收到沙沙跟朋友的新作品通知，隨時可以取消</label>
          <p class="fine privacy-note">只用來提醒的信箱在活動結束 90 天後刪除。<a href="privacy.html" target="_blank" rel="noopener">個資說明</a></p>
          <button class="btn primary big block" id="remindSend" type="submit">提醒我</button>
        </form>
      </div>`, { label: '留下信箱提醒開箱' });
    $('#remindForm', m.el).addEventListener('submit', async e => {
      e.preventDefault();
      const b = $('#remindSend', m.el);
      busy(b, true, '送出中…');
      try {
        await api('ownerSubscribe', { treeId, ownerCode: getOwnerCode(treeId),
          email: $('#remindEmail', m.el).value.trim(), emailNews: $('#remindNews', m.el).checked });
        safeSet('xt_remind_' + treeId, '1');
        btn.hidden = true;
        m.close();
        toast(`好了，${when}時會寄信給你`);
      } catch (err) {
        busy(b, false);
        toast(err.message);
      }
    });
  });
}
