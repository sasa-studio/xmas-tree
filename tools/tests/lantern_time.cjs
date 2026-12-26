// 天燈時間點測試：開燈前後、截止前後、管理連結外流。跑法：node tools/tests/lantern_time.cjs（需要 playwright）
// 前端用示範模式＋假時鐘；後端把 gas/*.gs 放進 vm 驗台灣時間。SHOTS=資料夾 會存截圖。
const fs = require('fs'), path = require('path'), http = require('http'), vm = require('vm'), assert = require('assert');
const { chromium, devices } = require('playwright');
const ROOT = path.join(__dirname, '..', '..');
const T = s => new Date(s + '+08:00').getTime();
const OPEN = T('2027-01-01T00:00:00'), CLOSE = T('2027-01-08T00:00:00');

function backend() {
  const rows = [];
  let now = 0;
  class FakeDate extends Date { constructor(...a) { super(...(a.length ? a : [now])); } static now() { return now; } }
  const fmt = (d, tz, f) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: 'numeric', timeZoneName: 'longOffset' }).formatToParts(d).map(x => [x.type, x.value]));
    return f === 'Z' ? (p.timeZoneName.replace('GMT', '').replace(':', '') || '+0000') : f === 'yyyy' ? p.year : p.month;
  };
  const c = vm.createContext({ console, Date: FakeDate, Utilities: { formatDate: fmt } });
  vm.runInContext(['Code', 'Llm', 'Moderation', 'Ai', 'Alert', 'Mail'].map(n => fs.readFileSync(path.join(ROOT, 'gas', n + '.gs'), 'utf8')).join('\n'), c);
  Object.assign(c, { verifyTurnstile_() {}, bumpCounter_() {}, prop_: () => '', hourKey_: () => '', hash_: s => 'H:' + s, appendRow_: (n, o) => rows.push(o),
    findTree_: () => rows[0], hasSubscriber_: () => false, randId_: n => 'a'.repeat(n),
    ornamentsOf_: () => [true, false].map((p, i) => ({ id: 'o' + i, seq: i, ornament: 'red', message: 'SECRET' + i, is_public: p, mod_status: 'ok', reported_count: 0 })) });
  const make = (at, tz = 'Asia/Taipei') => { now = at; rows.length = 0; return c.createTree_({ theme: 'lantern', name: '測試', timezone: tz }); };
  for (const at of ['2026-12-26T12:00:00', '2026-12-31T23:59:59', '2027-01-01T00:00:00', '2027-01-07T23:59:59']) {
    const r = make(T(at)); assert.deepStrictEqual([r.unlockAt, r.closeAt], [OPEN, CLOSE], at);
  }
  assert.throws(() => make(CLOSE), /收件期已經結束/);
  assert.strictEqual(make(T('2026-12-26T12:00:00'), '亂填').unlockAt, OPEN, '時區讀不到就用台灣時間');
  const code = make(T('2026-12-26T12:00:00')).ownerCode;
  const seen = at => { now = at; return [JSON.stringify(c.getTree_({ treeId: 'x' })).match(/SECRET\d/g), (c.ownerGet_({ treeId: 'x', ownerCode: code }).ornaments || []).length]; };
  assert.deepStrictEqual(seen(OPEN - 1000), [null, 0], '開燈前誰都看不到');
  assert.deepStrictEqual(seen(OPEN), [['SECRET0'], 2], '開燈後訪客只看得到寄件人選公開的');
  const add = at => { now = at; Object.assign(c, { LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) } }); return c.addOrnament_({ treeId: 'x', ornament: 'red', message: '好', senderToken: 'a'.repeat(20) }); };
  assert(add(CLOSE - 1000).id); assert.throws(() => add(CLOSE), /截止/);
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
  const ID = 'abcdefghjk', CODE = 'aaaa-bbbb-cccc-dddd';
  const tree = { treeId: ID, ownerCode: CODE, name: '測試天燈', theme: 'lantern', treeStyle: 'red', topper: 'sasa_hi', background: 'pingxi', custom: {}, unlockAt: OPEN, closeAt: CLOSE, accepting: true, inviteCount: 0 };
  const orns = ['ok', 'ok', 'flagged'].map((status, i) => ({ id: 'orn' + i, treeId: ID, seq: i + 1, ornament: ['gold', 'pink', 'blue'][i], nickname: '友' + i, message: 'SECRET' + i, isPublic: i === 0, sender: 'other', status, reported: 0 }));
  const db = JSON.stringify({ trees: { [ID]: tree }, ornaments: orns });
  const own = { ['xt_owner_' + ID]: CODE }, mine = { ...own, ['xt_mine_' + ID]: '1' };
  const PHONE = devices['iPhone 13'], PC = { viewport: { width: 1366, height: 768 } };
  const open = async (at, { ls = {}, page = 'lantern.html?t=' + ID, hash = '', dev = PHONE } = {}) => {
    const { defaultBrowserType, ...d } = dev;
    const p = await (await br.newContext({ ...d, timezoneId: 'Asia/Taipei', locale: 'zh-TW' })).newPage();
    p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
    await p.route(u => !u.href.startsWith(base) && !/^(data|blob):/.test(u.href), r => r.abort());
    await p.clock.install({ time: at });
    await p.addInitScript(o => { if (!localStorage.xt_demo_db) Object.entries(o).forEach(([k, v]) => localStorage.setItem(k, v)); }, { xt_demo_db: db, ...ls });
    await p.goto(base + page + hash);
    await p.clock.runFor(1500);
    return p;
  };
  const text = p => p.evaluate(() => document.body.innerText);
  const shot = (p, n) => process.env.SHOTS ? p.screenshot({ path: path.join(process.env.SHOTS, n + '.png') }) : null;
  const tap = async (p, id) => { await p.locator(`.ny-wish[data-id=${id}]`).dispatchEvent('click'); await p.clock.runFor(400); return text(p); };
  const click = async (p, s) => { await p.locator(s).dispatchEvent('click'); await p.clock.runFor(900); };
  const ok = p => assert.deepStrictEqual(p.errs, []);

  for (const [n, dev] of [['手機', PHONE], ['電腦', PC]]) {
    let p = await open(OPEN - 60000, { dev });                          // 12/31 23:59 訪客
    assert.match(await text(p), /0 分 \d+ 秒後升空/);
    assert(!(await tap(p, 'orn0')).includes('SECRET')); await shot(p, n + '_2359'); ok(p);
    await p.clock.runFor(75000);                                         // 開著等到零點：自己升空
    assert((await text(p)).includes('已經升空了')); await p.clock.runFor(4000); await shot(p, n + '_0000訪客');
    assert(!(await tap(p, 'orn1')).includes('SECRET'), '訪客看不到沒公開的'); assert((await tap(p, 'orn0')).includes('SECRET0')); ok(p);

    p = await open(OPEN - 60000, { dev, ls: mine });                    // 主人開著等到零點
    await click(p, '#ownerBtn'); assert(!(await text(p)).includes('SECRET')); await p.keyboard.press('Escape');
    await p.clock.runFor(75000);
    assert((await text(p)).includes('已經升空了'), '主人的頁面零點要自己打開'); assert(!(await text(p)).includes('這是你的天燈嗎'));
    await click(p, '#ownerBtn'); let t = await text(p); assert(t.includes('SECRET0') && t.includes('SECRET1') && !t.includes('SECRET2')); await shot(p, n + '_0000主人');
    await p.keyboard.press('Escape'); await p.clock.runFor(500);
    assert(!(await tap(p, 'orn2')).includes('SECRET'), '不友善的先收起來'); await click(p, '#fgShow'); assert((await text(p)).includes('SECRET2')); ok(p);

    p = await open(CLOSE - 60000, { dev }); assert(await p.locator('#addBtn').isVisible()); ok(p);
    p = await open(CLOSE, { dev }); assert(await p.locator('#addBtn').isHidden()); assert(await p.locator('#ctaOwn').isHidden()); assert((await tap(p, 'orn0')).includes('SECRET0')); await shot(p, n + '_截止後'); ok(p);

    for (const [k, at] of [['12月', OPEN - 5 * 864e5], ['開燈後', OPEN + 3600e3], ['截止後', CLOSE]]) {   // 建立頁
      p = await open(at, { dev, page: 'newyear.html' }); await shot(p, n + '_建立_' + k);
      if (at === CLOSE) { assert(await p.locator('#createBtn').isDisabled()); ok(p); continue; }
      await p.fill('#name', '新的燈'); await p.locator('#nyForm').evaluate(f => f.requestSubmit()); await p.clock.runFor(800);
      const href = await p.locator('#result a.primary').getAttribute('href');
      await p.goto(href); await p.clock.runFor(2000);
      assert((await text(p)).includes('新的燈')); assert(!(await text(p)).includes('這是你的天燈嗎'));
      await click(p, '#addBtn'); await p.fill('#msg', '願望一'); assert.strictEqual(await p.locator('#pub').isChecked(), false); await shot(p, n + '_寫願望_' + k);
      await click(p, '#send'); assert.match(await text(p), /1 個願望/); await shot(p, n + '_放好_' + k); ok(p);
    }
  }
  for (const [ls, hash] of [[own, ''], [{}, '#k=' + CODE]]) {            // 朋友誤拿到管理連結
    let p = await open(OPEN + 5000, { ls, hash }); await p.clock.runFor(3500);
    assert((await text(p)).includes('這是你的天燈嗎')); await shot(p, '誤傳管理連結');
    await p.keyboard.press('Escape'); await p.clock.runFor(500);
    assert(!(await tap(p, 'orn1')).includes('SECRET')); await p.clock.runFor(4000);
    await click(p, '#ownerBtn'); await click(p, '#aoNot'); await p.clock.runFor(1000);
    assert(await p.locator('#ownerBtn').isHidden()); assert.strictEqual(await p.evaluate(k => localStorage.getItem(k), 'xt_owner_' + ID), null); ok(p);
    p = await open(OPEN + 5000, { ls, hash }); await p.clock.runFor(3500);
    await click(p, '#aoMine'); await click(p, '#ownerBtn'); assert((await text(p)).includes('SECRET1')); ok(p);
  }
  await br.close(); srv.close();
  console.log('前端：通過');
}
backend();
frontend().catch(e => { console.error(e); process.exit(1); });
