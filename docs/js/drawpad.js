// 小畫板：手繪吊飾用。筆刷、顏色、橡皮擦、復原、清除，手機手指和電腦滑鼠都能畫。
// 每一筆都記成點的清單，復原就是拿掉最後一筆再整張重畫，所以不會越復原越糊。

const COLORS = ['#3a2734', '#e04e5a', '#f28c38', '#f6c453', '#5fb07a', '#5b8def', '#8e6cd8', '#ff7aa2', '#8a5a36', '#ffffff'];
const SIZES = [{ k: 's', w: 6, label: '細' }, { k: 'm', w: 14, label: '中' }, { k: 'l', w: 28, label: '粗' }];
const RES = 512;          // 畫布內部解析度（畫起來清楚）
const OUT = 192;          // 存檔尺寸（掛在樹上夠清楚，檔案又小）
const MAX_CHARS = 38000;  // 後端上限 40000，留一點餘裕

export class DrawPad {
  constructor(root) {
    this.root = root;
    this.strokes = [];
    this.color = COLORS[1];
    this.size = SIZES[1].w;
    this.erase = false;
    root.innerHTML = `
      <div class="dp-board"><canvas width="${RES}" height="${RES}" aria-label="畫板，用手指或滑鼠畫"></canvas>
        <p class="dp-empty">在這裡畫一顆吊飾<br><small>畫好會自動加上白色貼紙邊</small></p></div>
      <div class="dp-colors" role="group" aria-label="顏色">${COLORS.map((c, i) =>
        `<button type="button" class="dp-color${i === 1 ? ' on' : ''}" data-c="${c}" style="--c:${c}" aria-label="顏色 ${c}" aria-pressed="${i === 1}"></button>`).join('')}</div>
      <div class="dp-tools">
        <div class="dp-sizes" role="group" aria-label="筆刷粗細">${SIZES.map((s, i) =>
          `<button type="button" class="dp-size${i === 1 ? ' on' : ''}" data-w="${s.w}" aria-pressed="${i === 1}"><i style="--w:${Math.max(4, s.w / 2)}px"></i>${s.label}</button>`).join('')}</div>
        <button type="button" class="dp-btn" data-t="erase" aria-pressed="false">橡皮擦</button>
        <button type="button" class="dp-btn" data-t="undo">復原</button>
        <button type="button" class="dp-btn" data-t="clear">清除</button>
      </div>`;
    this.cv = root.querySelector('canvas');
    this.ctx = this.cv.getContext('2d');
    this.bindTools();
    this.bindDraw();
    this.redraw();
  }

  get empty() { return !this.strokes.some(s => !s.erase); }

  bindTools() {
    const r = this.root;
    r.querySelectorAll('.dp-color').forEach(b => b.addEventListener('click', () => {
      this.color = b.dataset.c;
      this.setErase(false);
      r.querySelectorAll('.dp-color').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); });
    }));
    r.querySelectorAll('.dp-size').forEach(b => b.addEventListener('click', () => {
      this.size = Number(b.dataset.w);
      r.querySelectorAll('.dp-size').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); });
    }));
    r.querySelector('[data-t=erase]').addEventListener('click', () => this.setErase(!this.erase));
    r.querySelector('[data-t=undo]').addEventListener('click', () => { this.strokes.pop(); this.redraw(); });
    r.querySelector('[data-t=clear]').addEventListener('click', () => { if (this.strokes.length) { this.strokes = []; this.redraw(); } });
  }

  setErase(v) {
    this.erase = v;
    const b = this.root.querySelector('[data-t=erase]');
    b.classList.toggle('on', v); b.setAttribute('aria-pressed', String(v));
    this.cv.classList.toggle('erasing', v);
  }

  bindDraw() {
    const cv = this.cv;
    let cur = null;
    const pt = e => {
      const r = cv.getBoundingClientRect();
      return [(e.clientX - r.left) * RES / r.width, (e.clientY - r.top) * RES / r.height];
    };
    cv.addEventListener('pointerdown', e => {
      if (e.button > 0) return;
      e.preventDefault();
      cv.setPointerCapture(e.pointerId);
      cur = { color: this.color, w: this.size * (this.erase ? 1.6 : 1), erase: this.erase, pts: [pt(e)] };
      this.strokes.push(cur);
      this.redraw();
    });
    cv.addEventListener('pointermove', e => {
      if (!cur) return;
      e.preventDefault();
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      (evs.length ? evs : [e]).forEach(ev => cur.pts.push(pt(ev)));
      this.redraw();
    });
    const end = () => { cur = null; };
    cv.addEventListener('pointerup', end);
    cv.addEventListener('pointercancel', end);
    cv.addEventListener('lostpointercapture', end);
  }

  /** 把全部筆畫畫到某個 context（縮放倍率 k）。 */
  paint(ctx, k = 1) {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const s of this.strokes) {
      ctx.globalCompositeOperation = s.erase ? 'destination-out' : 'source-over';
      ctx.strokeStyle = ctx.fillStyle = s.color;
      ctx.lineWidth = s.w * k;
      const p = s.pts;
      if (p.length === 1) {   // 點一下就是一個圓點
        ctx.beginPath(); ctx.arc(p[0][0] * k, p[0][1] * k, s.w * k / 2, 0, Math.PI * 2); ctx.fill();
        continue;
      }
      // 用中點做二次曲線，手指畫的線才會圓滑
      ctx.beginPath();
      ctx.moveTo(p[0][0] * k, p[0][1] * k);
      for (let i = 1; i < p.length - 1; i++) {
        const mx = (p[i][0] + p[i + 1][0]) / 2, my = (p[i][1] + p[i + 1][1]) / 2;
        ctx.quadraticCurveTo(p[i][0] * k, p[i][1] * k, mx * k, my * k);
      }
      const l = p[p.length - 1];
      ctx.lineTo(l[0] * k, l[1] * k);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  redraw() {
    const c = this.ctx;
    c.clearRect(0, 0, RES, RES);
    this.paint(c);
    this.root.classList.toggle('has-ink', !this.empty);
  }

  /** 匯出：裁到畫的範圍、置中、加白色貼紙邊，回傳 WebP（不支援就 PNG）的 data URL。 */
  export() {
    if (this.empty) return null;
    const box = this.bounds();
    if (!box) return null;
    const pad = 14;                            // 輸出圖四周留給白邊的空間
    const side = Math.max(box.w, box.h);
    const k = (OUT - pad * 2) / side;
    const ox = pad + (OUT - pad * 2 - box.w * k) / 2 - box.x * k;
    const oy = pad + (OUT - pad * 2 - box.h * k) / 2 - box.y * k;

    // 1) 只有圖案
    const art = document.createElement('canvas'); art.width = art.height = OUT;
    const a = art.getContext('2d');
    a.translate(ox, oy);
    this.paint(a, k);

    // 2) 白邊：把圖案的輪廓往外擴一圈塗白，再把圖案疊上去
    const out = document.createElement('canvas'); out.width = out.height = OUT;
    const o = out.getContext('2d');
    const sil = document.createElement('canvas'); sil.width = sil.height = OUT;
    const s = sil.getContext('2d');
    s.drawImage(art, 0, 0);
    s.globalCompositeOperation = 'source-in';
    s.fillStyle = '#ffffff'; s.fillRect(0, 0, OUT, OUT);
    const r = 6;
    for (let i = 0; i < 24; i++) {
      const t = i / 24 * Math.PI * 2;
      o.drawImage(sil, Math.cos(t) * r, Math.sin(t) * r);
    }
    o.drawImage(sil, 0, 0);
    // 白邊外再一圈很淡的陰影，掛在白雪背景上也看得出邊
    o.globalCompositeOperation = 'destination-over';
    o.shadowColor = 'rgba(60,40,50,.28)'; o.shadowBlur = 3;
    o.drawImage(out, 0, 0);
    o.shadowColor = 'transparent';
    o.globalCompositeOperation = 'source-over';
    o.drawImage(art, 0, 0);

    for (const [type, q] of [['image/webp', .9], ['image/webp', .75], ['image/png']]) {
      const url = out.toDataURL(type, q);
      if (!url.startsWith('data:' + type)) continue;   // 舊 Safari 不支援 WebP 會回 PNG，跳過換下一種
      if (url.length <= MAX_CHARS) return url;
    }
    return null;
  }

  /** 墨水範圍（用像素算，橡皮擦擦掉的地方不算）。 */
  bounds() {
    const d = this.ctx.getImageData(0, 0, RES, RES).data;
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
    x0 = Math.max(0, x0 - 2); y0 = Math.max(0, y0 - 2);
    return { x: x0, y: y0, w: Math.max(24, x1 - x0 + 4), h: Math.max(24, y1 - y0 + 4) };
  }
}
