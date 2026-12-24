// 開箱隱私測試：祝福只給樹主看。跑法：node tools/tests/unbox_privacy.cjs（需要 playwright）
// 前端用 docs/ 複本的示範模式；後端把 gas/Code.gs 放進 vm，用假的試算表資料跑。
const fs = require('fs'), path = require('path'), http = require('http'), vm = require('vm'), assert = require('assert');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..', '..');

function backend() {
  const now = Date.now();
  const run = (theme, unlockAt) => {
    const c = vm.createContext({ console });
    const all = ['Code', 'Llm', 'Moderation', 'Ai', 'Alert', 'Mail'].map(n => fs.readFileSync(path.join(ROOT, 'gas', n + '.gs'), 'utf8')).join('\n');
    vm.runInContext(all, c);
    c.findTree_ = () => ({ tree_id: 'abcdefgh', theme, unlock_at: unlockAt, close_at: now + 1e9, owner_hash: 'H:right' });
    c.ornamentsOf_ = () => [true, false].map((p, i) => ({ id: 'o' + i, seq: i + 1, ornament: 'star', message: 'SECRET' + i, is_public: p, mod_status: 'ok', reported_count: 0, sender_hash: 'H:abcdefgh:me' + i }));
    c.hasSubscriber_ = () => false;
    c.hash_ = s => 'H:' + s;
    return c;
  };
  const x = run('classic', now - 1000);
  assert(!JSON.stringify(x.getTree_({ treeId: 'abcdefgh' })).includes('SECRET'), '訪客不該拿到任何祝福內容');
  assert.strictEqual(x.ownerGet_({ treeId: 'abcdefgh', ownerCode: 'right' }).ornaments.filter(o => /SECRET/.test(o.message)).length, 2, '樹主要看得到全部');
  assert.throws(() => x.ownerGet_({ treeId: 'abcdefgh', ownerCode: 'wrong' }));
  const mine = x.getMine_({ treeId: 'abcdefgh', senderToken: 'me0' });
  assert.deepStrictEqual([mine.length, mine[0].message], [1, 'SECRET0'], '寄件人只看得到自己的');
  assert.strictEqual(run('classic', now + 1e6).ownerGet_({ treeId: 'abcdefgh', ownerCode: 'right' }).ornaments, null, '解鎖前樹主也看不到');
  const l = run('lantern', now - 1000).getTree_({ treeId: 'abcdefgh' }).ornaments.map(o => o.message);
  assert.strictEqual(JSON.stringify(l), '["SECRET0",null]', '天燈維持原規則');
  console.log('後端：通過');
}

async function frontend() {
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp' };
  const srv = http.createServer((q, r) => {
    const f = path.join(ROOT, 'docs', decodeURIComponent(q.url.split('?')[0]));
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
    let b = fs.readFileSync(f);
    if (f.endsWith('config.js')) b = String(b).replace(/API_URL: '[^']*'/, "API_URL: ''");
    r.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' }); r.end(b);
  }).listen(0);
  const base = `http://localhost:${srv.address().port}/`;
  const br = await chromium.launch();
  const t0 = Date.now();
  const T = { treeId: 'abcdefghjk', ownerCode: 'aaaa-bbbb-cccc-dddd', name: '測試樹', theme: 'classic', treeStyle: 'classic', topper: 'star', background: 'night', custom: {}, unlockAt: t0 - 1000, closeAt: t0 + 1e9, accepting: true, inviteCount: 0 };
  const orns = [true, false].map((p, i) => ({ id: 'orn' + i, treeId: T.treeId, seq: i + 1, ornament: 'star', nickname: '友' + i, message: 'SECRET' + i, isPublic: p, sender: i ? 'other' : 'me', status: 'ok', reported: 0 }));
  const open = async (extra, hash = '') => {
    const p = await (await br.newContext({ viewport: { width: 390, height: 844 } })).newPage();
    p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
    await p.route(u => !u.href.startsWith(base) && !u.href.startsWith('data:') && !u.href.startsWith('blob:'), r => r.abort());
    await p.addInitScript(d => { sessionStorage.setItem('xt_mode', '2d'); if (!localStorage.xt_demo_db) Object.entries(d).forEach(([k, v]) => localStorage.setItem(k, v)); },
      { xt_demo_db: JSON.stringify({ trees: { [T.treeId]: T }, ornaments: orns }), ...extra });
    await p.goto(base + 'tree.html?t=' + T.treeId + hash);
    await p.waitForFunction(() => document.querySelector('#treeName').textContent === '測試樹');
    await p.waitForTimeout(1300);
    return p;
  };
  const tap = (p, id) => p.evaluate(i => window.__stage.o.onPick(i), id);
  const text = p => p.evaluate(() => document.body.innerText);
  const code = { ['xt_owner_' + T.treeId]: T.ownerCode };

  let p = await open({ xt_sender: 'stranger' });                       // 訪客
  for (const id of ['orn0', 'orn1']) { await tap(p, id); assert(!(await text(p)).includes('SECRET')); assert((await text(p)).includes('只有樹的主人看得到')); await p.keyboard.press('Escape'); }
  assert(await p.locator('#ownerBtn').isHidden()); assert.deepStrictEqual(p.errs, []);

  p = await open({ xt_sender: 'me' });                                 // 寄件人
  await tap(p, 'orn0'); assert((await text(p)).includes('SECRET0'));

  for (const [ex, h] of [[code, ''], [{}, '#k=' + T.ownerCode]]) {     // 有管理碼但沒確認過（含用管理連結打開）
    p = await open({ xt_sender: 'stranger', ...ex }, h);
    assert((await text(p)).includes('這是你的樹嗎'));
    if (h) await p.screenshot({ path: process.env.SHOT || '/tmp/ask.png' });
    await p.click('#aoNot'); await p.waitForTimeout(900);
    await tap(p, 'orn1'); assert(!(await text(p)).includes('SECRET'));
    assert.strictEqual(await p.evaluate(k => localStorage.getItem(k), 'xt_owner_' + T.treeId), null);
  }
  p = await open({ xt_sender: 'stranger', ...code });                  // 真正的樹主：先關掉詢問、再從按鈕打開
  await p.keyboard.press('Escape'); await p.waitForTimeout(500);
  await tap(p, 'orn1'); assert(!(await text(p)).includes('SECRET')); await p.keyboard.press('Escape'); await p.waitForTimeout(500);
  await p.click('#ownerBtn'); await p.click('#aoMine'); await p.waitForTimeout(600);
  await p.click('#ownerBtn'); await p.click('#unboxBtn'); await p.waitForTimeout(600);
  assert((await text(p)).includes('SECRET0')); await p.click('#ubNext'); assert((await text(p)).includes('SECRET1'));
  await p.reload(); await p.waitForTimeout(1800); assert(!(await text(p)).includes('這是你的樹嗎')); assert.deepStrictEqual(p.errs, []);

  p = await open({ xt_sender: 'stranger' });                           // 新掛的祝福沒有公開選項
  await p.click('#addBtn'); assert.strictEqual(await p.locator('#pub').count(), 0);
  await p.fill('#msg', '新祝福'); await p.click('#send'); await p.waitForTimeout(1200);
  assert.strictEqual(await p.evaluate(() => JSON.parse(localStorage.xt_demo_db).ornaments.pop().isPublic), false);
  assert.deepStrictEqual(p.errs, []);
  await br.close(); srv.close();
  console.log('前端：通過');
}
backend();
frontend().catch(e => { console.error(e); process.exit(1); });
