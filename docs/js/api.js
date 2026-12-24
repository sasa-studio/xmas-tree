// 前端 API：有 API_URL 就打 Apps Script，沒有就用瀏覽器內的示範後端。
import { CONFIG } from './config.js';
import { THEMES } from './art.js';

export const DEMO = !CONFIG.API_URL;

// 換網址搬家：舊網址的轉址頁會把本機資料（管理碼、寄件識別）放在 #mig= 帶過來，這裡收下後從網址拿掉
(function importMigration() {
  const m = location.hash.match(/(?:^#|&)mig=([A-Za-z0-9_-]+)/);
  if (!m) return;
  try {
    const json = decodeURIComponent(escape(atob(m[1].replace(/-/g, '+').replace(/_/g, '/'))));
    const data = JSON.parse(json);
    Object.keys(data).forEach(k => {
      if (/^xt_(owner_[A-Za-z0-9_-]{1,40}|sender|remind_[A-Za-z0-9_-]{1,40})$/.test(k) && typeof data[k] === 'string' && data[k].length < 200 &&
          !localStorage.getItem(k)) localStorage.setItem(k, data[k]);
    });
  } catch (e) { /* 壞掉的資料就略過 */ }
  const rest = location.hash.replace(/(^#|&)mig=[A-Za-z0-9_-]+/, '$1').replace(/^#&/, '#').replace(/^#$/, '');
  history.replaceState(null, '', location.pathname + location.search + rest);
})();

export class ApiError extends Error {
  constructor(code, msg) { super(msg); this.code = code; }
}

export async function api(action, payload = {}) {
  if (DEMO) return mock(action, payload);
  let res;
  try {
    res = await fetch(CONFIG.API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },   // 不觸發 CORS preflight
      body: JSON.stringify({ action, ...payload })
    });
  } catch (e) {
    throw new ApiError('NETWORK', '連線失敗，請檢查網路');
  }
  let j;
  try { j = await res.json(); } catch (e) { throw new ApiError('BAD_RESPONSE', '伺服器回應異常'); }
  if (!j.ok) throw new ApiError(j.code, j.error || '發生錯誤');
  return j.data;
}

// ─────────────────────────── 本機身分 ───────────────────────────

export function senderToken() {
  let t = safeGet('xt_sender');
  if (!t) {
    const a = new Uint8Array(24);
    crypto.getRandomValues(a);
    t = Array.from(a, b => 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_'[b % 64]).join('');
    safeSet('xt_sender', t);
  }
  return t;
}

export function getOwnerCode(treeId) { return safeGet('xt_owner_' + treeId); }
export function setOwnerCode(treeId, code) { safeSet('xt_owner_' + treeId, code); }
export function forgetOwnerCode(treeId) {
  try { localStorage.removeItem('xt_owner_' + treeId); localStorage.removeItem('xt_mine_' + treeId); } catch (e) {}
}

export function safeGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
export function safeSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

// ─────────────────────────── 示範後端 ───────────────────────────
// 模擬 Apps Script 的行為（包含封存），讓沒有後端時也能預覽完整流程。

const DB_KEY = 'xt_demo_db';
function db() {
  try { return JSON.parse(localStorage.getItem(DB_KEY)) || { trees: {}, ornaments: [] }; }
  catch (e) { return { trees: {}, ornaments: [] }; }
}
function save(d) { safeSet(DB_KEY, JSON.stringify(d)); }
export function demoUnlocked() { return safeGet('xt_demo_unlock') === '1'; }
export function setDemoUnlocked(v) { safeSet('xt_demo_unlock', v ? '1' : '0'); }

const rid = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');
const STRONG = ['去死', '幹你', '白癡', '白痴', '智障', '廢物', '醜八怪', '死胖子', 'fuck', 'bitch'];

function localMidnight(y, m, d) { return new Date(y, m, d).getTime(); }

async function mock(action, p) {
  await new Promise(r => setTimeout(r, 180));
  const d = db();
  const now = Date.now();
  const tree = p.treeId ? d.trees[p.treeId] : null;
  const needTree = () => { if (!tree) throw new ApiError('NO_TREE', '找不到這棵樹'); };
  const isUnlocked = t => demoUnlocked() || now >= t.unlockAt;
  const needOwner = () => { needTree(); if (p.ownerCode !== tree.ownerCode) throw new ApiError('NOT_OWNER', '管理碼不正確'); };
  const pub = t => ({ ...t, ownerCode: undefined, count: d.ornaments.filter(o => o.treeId === t.treeId).length,
                      accepting: t.accepting && now < t.closeAt });
  const ornsOf = id => d.ornaments.filter(o => o.treeId === id);

  switch (action) {
    case 'createTree': {
      const theme = THEMES[p.theme] || p.theme === 'lantern' ? p.theme : 'classic';
      const y = new Date().getMonth() === 0 ? new Date().getFullYear() - 1 : new Date().getFullYear();
      const ny = theme === 'lantern';   // 新年天燈：1/1 開燈、1/8 截止
      const t = {
        treeId: rid(10), ownerCode: [rid(4), rid(4), rid(4), rid(4)].join('-'),
        name: String(p.name || '').slice(0, 20), theme, treeStyle: p.treeStyle, topper: p.topper,
        background: p.background, timezone: p.timezone, custom: p.custom || {}, unlockAt: ny ? localMidnight(y + 1, 0, 1) : localMidnight(y, 11, 25),
        closeAt: ny ? localMidnight(y + 1, 0, 8) : localMidnight(y + 1, 0, 1), accepting: true, listed: false, createdAt: Date.now(), invite: null, inviteCount: 0, teaser: null, recap: null,
        email: /@/.test(p.email || '') ? String(p.email) : ''
      };
      if (!t.name) throw new ApiError('BAD_NAME', '請輸入樹的名字');
      d.trees[t.treeId] = t; save(d);
      return { treeId: t.treeId, ownerCode: t.ownerCode, unlockAt: t.unlockAt, closeAt: t.closeAt };
    }
    case 'getTree': {
      needTree();
      return {
        tree: pub(tree),
        ornaments: ornsOf(tree.treeId).map(o => ({
          id: o.id, seq: o.seq, ornament: o.ornament, nickname: o.nickname, isPublic: o.isPublic,
          message: tree.theme === 'lantern' && isUnlocked(tree) && o.isPublic && o.status === 'ok' ? o.message : null,
          drawing: o.status !== 'hidden' && (o.reported || 0) < 2 ? (o.drawing || null) : null
        }))
      };
    }
    case 'addOrnament': {
      needTree();
      if (!tree.accepting) throw new ApiError('PAUSED', '這棵樹暫停收件中');
      const msg = String(p.message || '').trim().slice(0, 300);
      if (!msg) throw new ApiError('EMPTY', '請寫下你的祝福');
      if (ornsOf(tree.treeId).filter(o => o.sender === p.senderToken).length >= 5) throw new ApiError('TOO_MANY', tree.theme === 'lantern' ? '每個人最多放 5 盞小天燈喔' : '每個人在同一棵樹最多掛 5 顆喔');
      let drawing = null;
      if (p.ornament === 'drawing') {
        drawing = String(p.drawing || '');
        if (!/^data:image\/(png|webp);base64,/.test(drawing) || drawing.length > 40000) throw new ApiError('BAD_DRAWING', '畫的圖讀不到，請再畫一次');
      }
      const flagged = STRONG.some(w => msg.toLowerCase().replace(/\s/g, '').includes(w));
      const o = { id: rid(12), treeId: tree.treeId, seq: ornsOf(tree.treeId).length + 1, ornament: p.ornament,
                  nickname: String(p.nickname || '').trim().slice(0, 12), message: msg, isPublic: !!p.isPublic,
                  sender: p.senderToken, createdAt: now, drawing, status: flagged ? 'flagged' : 'ok',
                  reason: flagged ? '含有不友善字詞' : '', reported: 0 };
      d.ornaments.push(o); save(d);
      return { id: o.id, seq: o.seq };
    }
    case 'getMine':
      needTree();
      return ornsOf(tree.treeId).filter(o => o.sender === p.senderToken)
        .map(o => ({ id: o.id, seq: o.seq, ornament: o.ornament, nickname: o.nickname, message: o.message, isPublic: o.isPublic, createdAt: o.createdAt, drawing: o.drawing || null }));
    case 'report': {
      needTree();
      const o = d.ornaments.find(x => x.id === p.ornamentId); if (o) { o.reported++; save(d); }
      return { reported: true };
    }
    case 'ownerGet': {
      needOwner();
      const list = ornsOf(tree.treeId);
      const unlocked = isUnlocked(tree);
      const stats = { total: list.length, ok: 0, pending: 0, flagged: 0, hidden: 0 };
      list.forEach(o => { stats[o.status] = (stats[o.status] || 0) + 1; });
      return {
        tree: pub(tree), unlocked, stats, invite: tree.invite, inviteLeft: 3 - tree.inviteCount,
        teaser: tree.teaser, recap: unlocked ? tree.recap : null, hasEmail: !!tree.email,
        ornaments: unlocked ? list.map(o => ({ id: o.id, seq: o.seq, ornament: o.ornament, nickname: o.nickname,
          message: o.message, isPublic: o.isPublic, createdAt: o.createdAt, status: o.status, reason: o.reason, reported: o.reported, drawing: o.drawing || null })) : null
      };
    }
    case 'ownerUpdate': {
      needOwner();
      ['treeStyle', 'topper', 'background', 'name'].forEach(k => { if (p[k]) tree[k] = p[k]; });
      if (p.custom) {
        tree.custom = { ...(tree.custom || {}) };
        Object.entries(p.custom).forEach(([k, v]) => { if (v === null) delete tree.custom[k]; else if (v !== undefined) tree.custom[k] = v; });
      }
      if (typeof p.accepting === 'boolean') tree.accepting = p.accepting;
      if (typeof p.listed === 'boolean') {
        if (p.listed && STRONG.some(w => String(tree.name).includes(w))) throw new ApiError('BAD_NAME', '樹的名字有不適合公開的字，改個名字再公開吧');
        tree.listed = p.listed;
      }
      save(d); return { updated: true };
    }
    case 'ownerSubscribe': {
      needOwner();
      if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(String(p.email || '').trim())) throw new ApiError('BAD_EMAIL', 'Email 格式好像不太對，再檢查一下');
      tree.email = String(p.email).trim(); save(d); return { subscribed: true };
    }
    case 'ownerHide': {
      needOwner();
      const o = d.ornaments.find(x => x.id === p.ornamentId);
      if (o) { o.status = p.hidden ? 'hidden' : 'ok'; o.reason = p.hidden ? '擁有者隱藏' : '擁有者確認'; save(d); }
      return { hidden: !!p.hidden };
    }
    case 'leaderboard': {
      const cards = Object.values(d.trees).filter(t => t.listed && now < t.closeAt && t.theme !== 'lantern').map(t => ({
        treeId: t.treeId, name: t.name, theme: t.theme, treeStyle: t.treeStyle, topper: t.topper, background: t.background,
        count: ornsOf(t.treeId).filter(o => o.status !== 'hidden').length, createdAt: t.createdAt || 0, unlockAt: t.unlockAt }));
      return {
        top: cards.slice().sort((a, b) => b.count - a.count || a.createdAt - b.createdAt).slice(0, 20),
        fresh: cards.slice().sort((a, b) => b.createdAt - a.createdAt).slice(0, 12),
        total: cards.length, pool: cards.map(c => c.treeId).slice(-60), at: now
      };
    }
    case 'aiStatus': return { enabled: true, paused: false, demo: true };
    case 'aiInvite': {
      needOwner();
      const cc = tree.theme === 'chinchilla';
      tree.invite = { texts: cc ? [
        '沙沙在「' + tree.name + '」等你掛祝福 🐭🎄 聖誕節才會打開喔',
        '樹上還空空的，沙沙好怕熱也好怕寂寞…來陪我們一下嘛 ❄️',
        '掛一句話給我，12/25 一起開箱 🎁'
      ] : [
        '🎄 我種了一棵「' + tree.name + '」，來掛一顆祝福吧！聖誕節才打開～',
        '樹上還空空的🥺 寫一句話給我，12/25 開箱！',
        '來我的聖誕樹留言 🎁 誰寫的我先不偷看'
      ] };
      tree.inviteCount++; save(d);
      return { texts: tree.invite.texts, left: 3 - tree.inviteCount, demo: true };
    }
    case 'aiTeaser': {
      needOwner();
      const okN = ornsOf(tree.treeId).filter(o => o.status === 'ok').length;
      if (okN < 5) throw new ApiError('TOO_FEW', `再收 ${5 - okN} 則祝福就能看預告`);
      tree.teaser = { tags: ['溫暖', '爆笑', '想念'], count: okN,
        line: tree.theme === 'chinchilla' ? '沙沙偷偷聞了一下，這些祝福暖到我都要中暑了…' : '樹上有好多藏不住的笑聲，聖誕節見分曉！' };
      save(d); return { ...tree.teaser, demo: true };
    }
    case 'aiRecap': {
      needOwner();
      if (!isUnlocked(tree)) throw new ApiError('LOCKED', '還沒到開箱時間喔');
      const okN = ornsOf(tree.treeId).filter(o => o.status === 'ok').length;
      if (okN < 3) throw new ApiError('TOO_FEW', '至少要 3 則祝福才能產生回顧');
      tree.recap = tree.recap || {
        title: '被好多人放在心上',
        summary: '今年你收到的祝福裡，最常出現的是感謝和想念。大家記得你總是默默幫忙、笑點很低又很會照顧人，也有人偷偷說希望明年能多約你出來走走。（這是示範模式的假資料，接上 AI 後會依真實祝福產生。）',
        keywords: ['可靠', '溫柔', '笑點低', '感謝', '想念'],
        closing: '明年也要被好好愛著喔！', basedOn: okN
      };
      save(d); return { ...tree.recap, demo: true };
    }
    case 'aiDesign': {
      const k = 'xt_demo_design_' + new Date().toDateString();
      const n = Number(safeGet(k) || 0);
      if (n >= 3) throw new ApiError('RATE_LIMIT', '每天可以請 AI 設計 3 次，明天再來');
      safeSet(k, String(n + 1));
      const { keywordDesign } = await import('./design.js');
      const kw = keywordDesign(String(p.description || ''));
      const theme = kw.theme || 'classic';
      return {
        theme, treeStyle: kw.treeStyle || 'snowy', topper: kw.topper || THEMES[theme].toppers[0],
        background: kw.background || 'aurora',
        custom: { lightColors: (kw.custom && kw.custom.lightColors) || ['#ffd45e', '#ffb3e0'], snow: (kw.custom && kw.custom.snow) || 'heavy' },
        reply: '（示範）幫你配了一棵有點夢幻的樹！', left: 2 - n, demo: true
      };
    }
    default: throw new ApiError('UNKNOWN_ACTION', '未知的操作');
  }
}
