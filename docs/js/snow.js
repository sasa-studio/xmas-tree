// 雪花引擎：canvas、三層景深、風、點一下搖出一陣雪（像雪球）。
const PRESETS = {
  off:      { n: 0,   speed: 0,   size: 0,   wind: 0 },
  light:    { n: 45,  speed: .45, size: 2.4, wind: .15 },
  normal:   { n: 110, speed: .7,  size: 2.8, wind: .25 },
  heavy:    { n: 220, speed: 1.0, size: 3.2, wind: .4 },
  blizzard: { n: 420, speed: 2.1, size: 2.6, wind: 2.2 }
};

export class Snow {
  constructor(host) {
    this.host = host;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'snow-canvas';
    this.canvas.setAttribute('aria-hidden', 'true');
    host.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d');
    this.flakes = [];
    this.level = 'off';
    this.gust = 0;          // 搖雪時的額外風速
    this.burst = 0;         // 搖雪時的額外速度
    this.pointerX = 0;      // 滑鼠帶動的微風
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.resize = this.resize.bind(this);
    this.tick = this.tick.bind(this);
    new ResizeObserver(this.resize).observe(host);
    host.addEventListener('pointermove', e => {
      const r = host.getBoundingClientRect();
      this.pointerX = ((e.clientX - r.left) / r.width - .5) * 0.8;
    });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.start(); });
    this.resize();
  }

  setLevel(level) {
    this.level = PRESETS[level] ? level : 'normal';
    const p = PRESETS[this.level];
    const n = this.reduced ? Math.min(p.n, 30) : p.n;
    while (this.flakes.length < n) this.flakes.push(this.spawn(true));
    this.flakes.length = n;
    this.start();
  }

  spawn(anywhere) {
    const z = Math.random();                         // 0 = 遠、1 = 近
    return {
      x: Math.random() * this.w,
      y: anywhere ? Math.random() * this.h : -10,
      z,
      r: (.5 + z) * (PRESETS[this.level] || PRESETS.normal).size * (.6 + Math.random() * .6),
      phase: Math.random() * Math.PI * 2,
      sway: .3 + Math.random() * .9
    };
  }

  /** 搖一下：雪花往上噴再落下。 */
  shake(strength = 1) {
    if (this.reduced) return;
    if (!this.flakes.length) { this.level = 'light'; for (let i = 0; i < 60; i++) this.flakes.push(this.spawn(true)); this.tempUntil = performance.now() + 4000; }
    this.gust = (Math.random() > .5 ? 1 : -1) * 3 * strength;
    this.burst = -4 * strength;
    this.start();
  }

  resize() {
    const r = this.host.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio || 1, 2);
    this.w = r.width; this.h = r.height;
    this.canvas.width = r.width * dpr; this.canvas.height = r.height * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  start() {
    if (this.running || document.hidden) return;
    this.running = true;
    this.last = performance.now();
    requestAnimationFrame(this.tick);
  }

  tick(now) {
    if (document.hidden) { this.running = false; return; }
    const dt = Math.min(50, now - this.last) / 16.67;
    this.last = now;
    const p = PRESETS[this.level] || PRESETS.normal;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.w, this.h);
    this.gust *= .96; this.burst *= .95;
    const wind = p.wind + this.pointerX + this.gust;
    ctx.fillStyle = '#fff';
    for (const f of this.flakes) {
      f.phase += .02 * dt * f.sway;
      const depth = .35 + f.z * .9;
      f.y += (p.speed * depth + this.burst * (1 - f.z * .3)) * dt * (this.reduced ? .3 : 1);
      f.x += (Math.sin(f.phase) * .4 * f.sway + wind * depth) * dt;
      if (f.y > this.h + 10) Object.assign(f, this.spawn(false), { x: Math.random() * this.w });
      if (f.y < -40) f.y = this.h + 5;
      if (f.x > this.w + 10) f.x = -10;
      if (f.x < -10) f.x = this.w + 10;
      ctx.globalAlpha = .35 + f.z * .6;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (this.tempUntil && now > this.tempUntil) { this.tempUntil = 0; this.flakes.length = 0; this.level = 'off'; }
    if (this.flakes.length) requestAnimationFrame(this.tick);
    else { ctx.clearRect(0, 0, this.w, this.h); this.running = false; }
  }
}
