// 小畫板：手繪吊飾用。手機手指和電腦滑鼠都能畫。
// 兩種畫法：
//   筆刷：自由畫線，可油漆桶塗滿、橡皮擦
//   像素格子：32×32 格，一格一格點（像素風小圖），也能油漆桶塗滿
// 復原用「操作前快照」：筆刷存整張圖、像素存格子顏色，兩種畫法各自記。

const COLORS = ['#3a2734', '#7b6874', '#ffffff', '#e04e5a', '#ff7aa2', '#ffc2d1', '#f28c38', '#f6c453', '#fff1a8',
  '#5fb07a', '#2f8f6a', '#9fd3f5', '#5b8def', '#8e6cd8', '#8a5a36', '#f3c9a0'];
const SIZES = [{ w: 6, label: '細' }, { w: 14, label: '中' }, { w: 28, label: '粗' }];
const RES = 480;          // 畫布內部解析度
const GRID = 32;          // 像素格數（32×32，每格 15px）
const CELL = RES / GRID;
const OUT = 192;          // 存檔尺寸
const MAX_CHARS = 38000;  // 後端上限 40000，留一點餘裕
const MAX_UNDO = { brush: 20, pixel: 60 };

// 像素範本：不會畫的人點一下就有底圖，再自己換色、加東西。
// 字母對應顏色；「.」是空白。
const TPL_COLORS = { K: '#3a2734', R: '#e04e5a', r: '#ffc2d1', P: '#ff7aa2', W: '#ffffff', Y: '#f6c453', G: '#5fb07a', g: '#2f8f6a',
  B: '#8a5a36', O: '#f28c38', S: '#a9a6b0', E: '#2a2530' };
const TEMPLATES = [
  { k: 'heart', label: '❤️ 愛心', rows: [
    '..KKK...KKK..', '.KRRRK.KRRRK.', 'KRWRRRKRRRRRK', 'KRWRRRRRRRRRK', 'KRRRRRRRRRRRK', '.KRRRRRRRRRK.',
    '..KRRRRRRRK..', '...KRRRRRK...', '....KRRRK....', '.....KRK.....', '......K......'] },
  { k: 'star', label: '⭐ 星星', rows: [
    '.......K.......', '......KYK......', '......KYK......', '.....KYYYK.....', 'KKKKKKYYYKKKKKK', '.KYYYYYYYYYYYK.',
    '..KYYYYYYYYYK..', '...KYYYYYYYK...', '...KYYYYYYYK...', '..KYYYYKYYYYK..', '..KYYYK.KYYYK..', '.KYYK.....KYYK.', '.KKK.......KKK.'] },
  { k: 'tree', label: '🎄 小樹', rows: [
    '......Y......', '.....YYY.....', '......K......', '.....KGK.....', '....KGGGK....', '...KGGRGGK...', '....KGGGK....',
    '...KGGGGGK...', '..KGYGGGPGK..', '...KGGGGGK...', '..KGGGGGGGK..', '.KGGRGGGYGGK.', 'KKKKKKKKKKKKK', '.....KBK.....', '.....KKK.....'] },
  { k: 'snowman', label: '⛄ 雪人', rows: [
    '....KKK....', '...KRRRK...', '..KKKKKKK..', '...KWWWK...', '..KWEWEWK..', '..KWWOWWK..', '...KWWWK...', '..KRRRRRK..',
    '.KWWWRWWWK.', 'KWWWWEWWWWK', 'KWWWWWWWWWK', 'KWWWWEWWWWK', '.KWWWWWWWK.', '..KKKKKKK..'] },
  { k: 'gift', label: '🎁 禮物', rows: [
    '...KK...KK...', '..KYYK.KYYK..', '...KKYKYKK...', 'KKKKKKYKKKKKK', 'KRRRRKYKRRRRK', 'KKKKKKYKKKKKK', '.KRRRKYKRRRK.',
    '.KRRRKYKRRRK.', '.KRRRKYKRRRK.', '.KRRRKYKRRRK.', '.KRRRKYKRRRK.', '.KKKKKKKKKKK.'] },
  { k: 'cat', label: '🐱 貓臉', rows: [
    '.KK..............KK.', 'KSSK............KSSK', 'KSPSK..........KSPSK', 'KSPPSKKKKKKKKKKSPPSK', 'KSSSSSSSSSSSSSSSSSSK',
    'KSSSSSSSSSSSSSSSSSSK', 'KSSSSEESSSSSSEESSSSK', 'KSSSSEWSSSSSSEWSSSSK', 'KSSSSEESSSSSSEESSSSK', 'KSSSSSSSSSSSSSSSSSSK',
    'KWWWWWWWWWWWWWWWWWWK', 'KWWrrWWWWPPWWWWrrWWK', 'KWWWWWWWKWWKWWWWWWWK', 'KWWWWWWWWKKWWWWWWWWK', 'KWWWWWWWWWWWWWWWWWWK', '.KKKKKKKKKKKKKKKKKK.'] }
];


export class DrawPad {
  constructor(root) {
    this.root = root;
    this.mode = 'brush';
    this.tool = 'pen';
    this.color = '#e04e5a';
    this.size = SIZES[1].w;
    this.cells = new Array(GRID * GRID).fill(null);
    this.hist = { brush: [], pixel: [] };
    this.layer = document.createElement('canvas');
    this.layer.width = this.layer.height = RES;
    this.lctx = this.layer.getContext('2d', { willReadFrequently: true });

    root.innerHTML = `
      <div class="seg dp-mode" role="radiogroup" aria-label="畫法">
        <label><input type="radio" name="dpMode" value="brush" checked>✏️ 筆刷</label>
        <label><input type="radio" name="dpMode" value="pixel">▦ 像素格子</label>
      </div>
      <div class="dp-board"><canvas width="${RES}" height="${RES}" aria-label="畫板，用手指或滑鼠畫"></canvas>
        <p class="dp-empty"><span class="dp-hint-brush">在這裡畫一顆吊飾</span><span class="dp-hint-pixel">一格一格點出像素小圖</span><br><small>畫好會自動加上白色貼紙邊</small></p></div>
      <div class="dp-tpls" role="group" aria-label="像素範本"><span>不會畫？先套範本：</span>${TEMPLATES.map(t =>
        `<button type="button" class="dp-tpl" data-tpl="${t.k}">${t.label}</button>`).join('')}</div>
      <div class="dp-colors" role="group" aria-label="顏色">${COLORS.map(c =>
        `<button type="button" class="dp-color${c === this.color ? ' on' : ''}" data-c="${c}" style="--c:${c}" aria-label="顏色 ${c}"></button>`).join('')}<label class="dp-color dp-custom" style="--c:#4fb3a9" title="自選顏色"><input type="color" value="#4fb3a9" aria-label="自選顏色"></label></div>
      <div class="dp-tools">
        <button type="button" class="dp-btn on" data-tool="pen" aria-pressed="true">筆</button>
        <button type="button" class="dp-btn" data-tool="fill" aria-pressed="false">油漆桶</button>
        <button type="button" class="dp-btn" data-tool="erase" aria-pressed="false">橡皮擦</button>
        <span class="dp-sizes" role="group" aria-label="筆刷粗細">${SIZES.map((s, i) =>
          `<button type="button" class="dp-size${i === 1 ? ' on' : ''}" data-w="${s.w}" aria-pressed="${i === 1}"><i style="--w:${Math.max(4, s.w / 2)}px"></i>${s.label}</button>`).join('')}</span>
        <button type="button" class="dp-btn" data-t="undo">復原</button>
        <button type="button" class="dp-btn" data-t="clear">清除</button>
      </div>`;
    this.cv = root.querySelector('canvas');
    this.ctx = this.cv.getContext('2d');
    this.cv.dataset.cursor = 'pen';
    this.bindTools();
    this.bindDraw();
    this.render();
  }

  // ─────────────── 工具列 ───────────────

  bindTools() {
    const r = this.root;
    const setColor = (c, el) => {
      this.color = c;
      if (this.tool === 'erase') this.setTool('pen');
      r.querySelectorAll('.dp-color').forEach(x => x.classList.toggle('on', x === el));
    };
    r.querySelectorAll('button.dp-color').forEach(b => b.addEventListener('click', () => setColor(b.dataset.c, b)));
    const custom = r.querySelector('.dp-custom');
    const ci = custom.querySelector('input');
    const useCustom = () => { custom.style.setProperty('--c', ci.value); setColor(ci.value, custom); };
    ci.addEventListener('input', useCustom);
    ci.addEventListener('change', useCustom);
    ci.addEventListener('click', useCustom);
    r.querySelectorAll('.dp-size').forEach(b => b.addEventListener('click', () => {
      this.size = Number(b.dataset.w);
      r.querySelectorAll('.dp-size').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); });
      if (this.tool === 'fill') this.setTool('pen');
    }));
    r.querySelectorAll('.dp-btn[data-tool]').forEach(b => b.addEventListener('click', () => this.setTool(b.dataset.tool)));
    r.querySelector('[data-t=undo]').addEventListener('click', () => this.undo());
    r.querySelector('[data-t=clear]').addEventListener('click', () => this.clear());
    r.querySelectorAll('.dp-tpl').forEach(b => b.addEventListener('click', () => this.applyTemplate(b.dataset.tpl)));
    r.querySelectorAll('input[name=dpMode]').forEach(i => i.addEventListener('change', () => {
      this.mode = i.value;
      r.classList.toggle('pixel', this.mode === 'pixel');
      this.render();
    }));
  }

  setTool(t) {
    this.tool = t;
    this.root.querySelectorAll('.dp-btn[data-tool]').forEach(x => { const on = x.dataset.tool === t; x.classList.toggle('on', on); x.setAttribute('aria-pressed', String(on)); });
    this.cv.dataset.cursor = t;
  }

  // ─────────────── 畫 ───────────────

  bindDraw() {
    const cv = this.cv;
    let drawing = false, last = null, lastMid = null, lastCell = null;
    const pt = e => {
      const b = cv.getBoundingClientRect();
      return [Math.min(RES - 1, Math.max(0, (e.clientX - b.left) * RES / b.width)), Math.min(RES - 1, Math.max(0, (e.clientY - b.top) * RES / b.height))];
    };
    const cellOf = p => [Math.min(GRID - 1, Math.floor(p[0] / CELL)), Math.min(GRID - 1, Math.floor(p[1] / CELL))];

    cv.addEventListener('pointerdown', e => {
      if (e.button > 0) return;
      e.preventDefault();
      const p = pt(e);
      this.snapshot();
      if (this.tool === 'fill') {
        if (this.mode === 'pixel') { const c = cellOf(p); this.fillCells(c[0], c[1]); }
        else this.fillBrush(p[0], p[1]);
        this.render();
        return;
      }
      cv.setPointerCapture(e.pointerId);
      drawing = true;
      if (this.mode === 'pixel') { lastCell = cellOf(p); this.setCell(lastCell); }
      else { last = p; lastMid = p; this.dot(p); }
      this.render();
    });
    cv.addEventListener('pointermove', e => {
      if (!drawing) return;
      e.preventDefault();
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
      for (const ev of (evs.length ? evs : [e])) {
        const p = pt(ev);
        if (this.mode === 'pixel') {
          const c = cellOf(p);
          this.lineCells(lastCell, c);
          lastCell = c;
        } else {
          // 用上一個點當控制點、畫到兩點中點，線條會圓滑
          const mid = [(last[0] + p[0]) / 2, (last[1] + p[1]) / 2];
          this.seg(lastMid, last, mid);
          last = p; lastMid = mid;
        }
      }
      this.render();
    });
    const end = () => {
      if (drawing && this.mode === 'brush' && last) { this.seg(lastMid, last, last); this.render(); }
      drawing = false; last = lastMid = lastCell = null;
    };
    cv.addEventListener('pointerup', end);
    cv.addEventListener('pointercancel', end);
    cv.addEventListener('lostpointercapture', end);
  }

  brushStyle() {
    const c = this.lctx;
    const er = this.tool === 'erase';
    c.globalCompositeOperation = er ? 'destination-out' : 'source-over';
    c.strokeStyle = c.fillStyle = this.color;
    c.lineWidth = this.size * (er ? 1.6 : 1);
    c.lineCap = 'round'; c.lineJoin = 'round';
    return c;
  }

  dot(p) {
    const c = this.brushStyle();
    c.beginPath(); c.arc(p[0], p[1], c.lineWidth / 2, 0, Math.PI * 2); c.fill();
    c.globalCompositeOperation = 'source-over';
  }

  seg(a, ctrl, b) {
    const c = this.brushStyle();
    c.beginPath(); c.moveTo(a[0], a[1]); c.quadraticCurveTo(ctrl[0], ctrl[1], b[0], b[1]); c.stroke();
    c.globalCompositeOperation = 'source-over';
  }

  setCell([x, y]) { this.cells[y * GRID + x] = this.tool === 'erase' ? null : this.color; }

  /** Bresenham 連線：手指滑太快也不會跳格。 */
  lineCells(a, b) {
    let [x0, y0] = a; const [x1, y1] = b;
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.setCell([x0, y0]);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }

  /** 像素油漆桶：相連、同顏色（含空白）的格子一起換色。 */
  fillCells(x, y) {
    const from = this.cells[y * GRID + x];
    const to = this.tool === 'erase' ? null : this.color;
    if (from === to) return;
    const st = [[x, y]];
    while (st.length) {
      const [cx, cy] = st.pop();
      if (cx < 0 || cy < 0 || cx >= GRID || cy >= GRID) continue;
      const i = cy * GRID + cx;
      if (this.cells[i] !== from) continue;
      this.cells[i] = to;
      st.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
    }
  }

  /** 筆刷油漆桶：顏色相近的相連區域塗滿，再往外多塗 1px，蓋掉線條內側的半透明邊。 */
  fillBrush(px, py) {
    const x0 = Math.floor(px), y0 = Math.floor(py);
    const img = this.lctx.getImageData(0, 0, RES, RES);
    const d = img.data;
    const s = (y0 * RES + x0) * 4;
    const sr = d[s], sg = d[s + 1], sb = d[s + 2], sa = d[s + 3];
    const near = m => {
      const i = m * 4;
      if (Math.abs(d[i + 3] - sa) > 60) return false;
      return sa < 30 || Math.abs(d[i] - sr) + Math.abs(d[i + 1] - sg) + Math.abs(d[i + 2] - sb) < 90;
    };
    const mask = new Uint8Array(RES * RES);
    const st = [x0, y0];
    while (st.length) {
      const y = st.pop(), x = st.pop();
      if (mask[y * RES + x] || !near(y * RES + x)) continue;
      let l = x, r = x;
      while (l > 0 && !mask[y * RES + l - 1] && near(y * RES + l - 1)) l--;
      while (r < RES - 1 && !mask[y * RES + r + 1] && near(y * RES + r + 1)) r++;
      for (let i = l; i <= r; i++) {
        mask[y * RES + i] = 1;
        if (y > 0 && !mask[(y - 1) * RES + i]) st.push(i, y - 1);
        if (y < RES - 1 && !mask[(y + 1) * RES + i]) st.push(i, y + 1);
      }
    }
    const erase = this.tool === 'erase';
    const n = parseInt(this.color.slice(1), 16);
    const cr = n >> 16 & 255, cg = n >> 8 & 255, cb = n & 255;
    for (let y = 0; y < RES; y++) {
      for (let x = 0; x < RES; x++) {
        const m = y * RES + x;
        const inside = mask[m];
        const edge = !inside && ((x > 0 && mask[m - 1]) || (x < RES - 1 && mask[m + 1]) || (y > 0 && mask[m - RES]) || (y < RES - 1 && mask[m + RES]));
        if (!inside && !edge) continue;
        const i = m * 4;
        if (erase) { if (inside) d[i + 3] = 0; continue; }
        if (edge && d[i + 3] > 200) continue;     // 實心的線條本身不蓋
        d[i] = cr; d[i + 1] = cg; d[i + 2] = cb; d[i + 3] = 255;
      }
    }
    this.lctx.putImageData(img, 0, 0);
  }

  /** 套用像素範本：放大到盡量大（整數倍）、置中；可復原。 */
  applyTemplate(key) {
    const t = TEMPLATES.find(x => x.k === key);
    if (!t) return;
    this.snapshot();
    const h = t.rows.length, w = t.rows[0].length;
    const k = Math.max(1, Math.floor((GRID - 4) / Math.max(w, h)));
    const ox = Math.floor((GRID - w * k) / 2), oy = Math.floor((GRID - h * k) / 2);
    this.cells.fill(null);
    t.rows.forEach((row, y) => [...row].forEach((ch, x) => {
      const c = TPL_COLORS[ch];
      if (!c) return;
      for (let dy = 0; dy < k; dy++) for (let dx = 0; dx < k; dx++) this.cells[(oy + y * k + dy) * GRID + ox + x * k + dx] = c;
    }));
    this.render();
  }

  // ─────────────── 復原、清除 ───────────────

  snapshot() {
    const h = this.hist[this.mode];
    h.push(this.mode === 'pixel' ? this.cells.slice() : this.lctx.getImageData(0, 0, RES, RES));
    if (h.length > MAX_UNDO[this.mode]) h.shift();
  }

  undo() {
    const h = this.hist[this.mode];
    if (!h.length) return;
    const s = h.pop();
    if (this.mode === 'pixel') this.cells = s; else this.lctx.putImageData(s, 0, 0);
    this.render();
  }

  clear() {
    if (this.empty) return;
    this.snapshot();
    if (this.mode === 'pixel') this.cells.fill(null); else this.lctx.clearRect(0, 0, RES, RES);
    this.render();
  }

  // ─────────────── 顯示 ───────────────

  /** 目前這種畫法有沒有畫東西（送出的是目前畫法的那張）。 */
  get empty() {
    return this.mode === 'pixel' ? !this.cells.some(Boolean) : !this.inkBox();
  }

  render() {
    const c = this.ctx;
    c.clearRect(0, 0, RES, RES);
    if (this.mode === 'pixel') {
      for (let i = 0; i < this.cells.length; i++) {
        if (!this.cells[i]) continue;
        c.fillStyle = this.cells[i];
        c.fillRect((i % GRID) * CELL, Math.floor(i / GRID) * CELL, CELL, CELL);
      }
      c.strokeStyle = 'rgba(58,39,52,.13)'; c.lineWidth = 1;
      c.beginPath();
      for (let k = 1; k < GRID; k++) { c.moveTo(k * CELL + .5, 0); c.lineTo(k * CELL + .5, RES); c.moveTo(0, k * CELL + .5); c.lineTo(RES, k * CELL + .5); }
      c.stroke();
    } else {
      c.drawImage(this.layer, 0, 0);
    }
    this.root.classList.toggle('has-ink', !this.empty);
  }

  /** 筆刷層的墨水範圍（每 2px 抽樣）。 */
  inkBox() {
    const d = this.lctx.getImageData(0, 0, RES, RES).data;
    let x0 = RES, y0 = RES, x1 = -1, y1 = -1;
    for (let y = 0; y < RES; y += 2) {
      for (let x = 0; x < RES; x += 2) {
        if (d[(y * RES + x) * 4 + 3] > 20) {
          if (x < x0) x0 = x; if (x > x1) x1 = x;
          if (y < y0) y0 = y; if (y > y1) y1 = y;
        }
      }
    }
    if (x1 < 0) return null;
    x0 = Math.max(0, x0 - 3); y0 = Math.max(0, y0 - 3);
    return { x: x0, y: y0, w: Math.min(RES - x0, Math.max(24, x1 - x0 + 6)), h: Math.min(RES - y0, Math.max(24, y1 - y0 + 6)) };
  }

  // ─────────────── 匯出 ───────────────

  /** 裁到畫的範圍、置中、加白色貼紙邊，回傳 WebP（不支援就 PNG）的 data URL。 */
  export() {
    if (this.empty) return null;
    const pad = 14;
    const art = document.createElement('canvas'); art.width = art.height = OUT;
    const a = art.getContext('2d');
    if (this.mode === 'pixel') {
      let x0 = GRID, y0 = GRID, x1 = -1, y1 = -1;
      this.cells.forEach((v, i) => {
        if (!v) return;
        const x = i % GRID, y = Math.floor(i / GRID);
        x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
      });
      const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
      const k = Math.floor((OUT - pad * 2) / Math.max(bw, bh, 6));   // 整數倍放大，像素才銳利
      const ox = Math.round((OUT - bw * k) / 2), oy = Math.round((OUT - bh * k) / 2);
      this.cells.forEach((v, i) => {
        if (!v) return;
        a.fillStyle = v;
        a.fillRect(ox + (i % GRID - x0) * k, oy + (Math.floor(i / GRID) - y0) * k, k, k);
      });
    } else {
      const b = this.inkBox();
      const k = (OUT - pad * 2) / Math.max(b.w, b.h);
      a.imageSmoothingQuality = 'high';
      a.drawImage(this.layer, b.x, b.y, b.w, b.h,
        (OUT - b.w * k) / 2, (OUT - b.h * k) / 2, b.w * k, b.h * k);
    }

    // 白邊：圖案輪廓往外擴一圈塗白、加一點淡陰影，最後疊上圖案
    const sil = document.createElement('canvas'); sil.width = sil.height = OUT;
    const s = sil.getContext('2d');
    s.drawImage(art, 0, 0);
    s.globalCompositeOperation = 'source-in';
    s.fillStyle = '#ffffff'; s.fillRect(0, 0, OUT, OUT);
    const rim = document.createElement('canvas'); rim.width = rim.height = OUT;
    const r = rim.getContext('2d');
    for (let i = 0; i < 24; i++) { const t = i / 24 * Math.PI * 2; r.drawImage(sil, Math.cos(t) * 6, Math.sin(t) * 6); }
    r.drawImage(sil, 0, 0);
    const out = document.createElement('canvas'); out.width = out.height = OUT;
    const o = out.getContext('2d');
    o.shadowColor = 'rgba(60,40,50,.28)'; o.shadowBlur = 3;
    o.drawImage(rim, 0, 0);
    o.shadowColor = 'transparent';
    o.drawImage(art, 0, 0);

    // 像素圖用 PNG 最銳利也最小；筆刷圖用 WebP
    const tries = this.mode === 'pixel' ? [['image/png'], ['image/webp', .95], ['image/webp', .8]] : [['image/webp', .92], ['image/webp', .75], ['image/png']];
    for (const [type, q] of tries) {
      const url = out.toDataURL(type, q);
      if (!url.startsWith('data:' + type)) continue;   // 舊 Safari 不支援 WebP 會回 PNG，換下一種
      if (url.length <= MAX_CHARS) return url;
    }
    return null;
  }
}
