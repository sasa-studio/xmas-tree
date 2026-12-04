// 舞台：背景場景 + 2D 或 3D 的樹 + 雪。建樹頁的預覽和樹頁共用。
import { renderBackdrop, renderScene, snowLevel, PER_PAGE, isDarkBg } from './art.js';

export const PER_PAGE_3D = 40;
import { Snow } from './snow.js';
import { safeGet, safeSet } from './api.js';

let Tree3DMod = null;
async function load3D() {
  if (!Tree3DMod) Tree3DMod = await import('./scene3d.js');
  return Tree3DMod;
}

export class Stage {
  /**
   * @param {HTMLElement} el
   * @param {object} o {interactive, showNames, onPick(id), onPage(page, pages)}
   */
  constructor(el, o = {}) {
    this.el = el;
    this.o = o;
    this.page = 0;
    this.items = [];
    this.mode = '2d';
    el.classList.add('stage');
    el.innerHTML = `<div class="stage-bg"></div><div class="stage-2d"></div><div class="stage-3d" hidden></div>`;
    this.bgEl = el.querySelector('.stage-bg');
    this.el2d = el.querySelector('.stage-2d');
    this.el3d = el.querySelector('.stage-3d');
    this.snow = new Snow(el);

    // 點樹身或空白處：搖一搖雪；點吊飾：打開
    this.el2d.addEventListener('click', e => {
      const g = e.target.closest('.orn.clickable');
      if (g) { this.o.onPick && this.o.onPick(g.dataset.id); return; }
      this.shake();
    });
    this.el2d.addEventListener('keydown', e => {
      const g = e.target.closest('.orn.clickable');
      if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); this.o.onPick && this.o.onPick(g.dataset.id); }
    });
  }

  /** 一頁掛幾顆：2D 20 顆；3D 樹比較大、可以轉，一頁 40 顆。 */
  get pageSize() { return this.mode === '3d' ? PER_PAGE_3D : PER_PAGE; }
  get pages() { return Math.max(1, Math.ceil(this.items.length / this.pageSize)); }
  pageItems() { return this.items.slice(this.page * this.pageSize, (this.page + 1) * this.pageSize); }

  /** 換樹或換吊飾。grow=true 時播放長樹動畫。 */
  async set(tree, items = [], { grow = false } = {}) {
    const bgChanged = !this.tree || this.tree.background !== tree.background;
    this.tree = tree;
    this.items = items;
    this.page = Math.min(this.page, this.pages - 1);
    if (bgChanged) this.bgEl.innerHTML = renderBackdrop(tree.background);
    this.el.dataset.dark = isDarkBg(tree.background) ? '1' : '0';
    this.render2d(grow);
    if (this.mode === '3d') await this.t3d.setTree(tree, this.pageItems(), { grow });
    this.snow.setLevel(this.mode === '3d' ? 'off' : snowLevel(tree));
    this.o.onPage && this.o.onPage(this.page, this.pages);
  }

  render2d(grow) {
    if (!this.tree) return;
    const slice = this.items.slice(this.page * PER_PAGE, (this.page + 1) * PER_PAGE);
    if (this.mode === '3d') return;
    this.el2d.innerHTML = renderScene(this.tree, slice, { interactive: this.o.interactive, showNames: this.o.showNames, grow });
  }

  go(delta) {
    this.page = (this.page + delta + this.pages) % this.pages;
    if (this.mode === '3d') {
      this.t3d.setTree(this.tree, this.pageItems(), { grow: true });
      this.o.onPage && this.o.onPage(this.page, this.pages);
      return;
    }
    this.render2d(false);
    this.el2d.firstElementChild.classList.add(delta > 0 ? 'slide-l' : 'slide-r');
    this.o.onPage && this.o.onPage(this.page, this.pages);
  }

  /** 切到某顆吊飾所在頁並播放掉落動畫。 */
  drop(id) {
    const idx = this.items.findIndex(i => i.id === id);
    if (idx < 0) return;
    if (this.mode === '3d') {
      const pg = Math.floor(idx / PER_PAGE_3D);
      if (pg !== this.page) {
        this.page = pg;
        this.t3d.setTree(this.tree, this.pageItems(), { grow: false }).then(() => this.t3d.dropIn(id));
        this.o.onPage && this.o.onPage(this.page, this.pages);
      } else this.t3d.dropIn(id);
      return;
    }
    this.page = Math.floor(idx / PER_PAGE);
    this.render2d(false);
    this.o.onPage && this.o.onPage(this.page, this.pages);
    const g = this.el2d.querySelector(`.orn[data-id="${CSS.escape(id)}"]`);
    if (g) g.classList.add('drop');
  }

  shake() {
    this.snow.shake();
    if (this.mode === '3d') { this.t3d && this.t3d.shake(); return; }
    const body = this.el2d.querySelector('.scene-svg');
    if (!body) return;
    body.classList.remove('wiggle'); void body.getBBox; body.getBoundingClientRect();
    body.classList.add('wiggle');
  }

  async setMode(mode) {
    if (mode === this.mode) return;
    if (mode === '3d') {
      const m = await load3D();
      if (!m.webglOk()) return false;
      this.el3d.hidden = false;
      if (!this.t3d) this.t3d = new m.Tree3D(this.el3d, { onPick: id => this.o.onPick && this.o.onPick(id), topInset: this.o.topInset || 0, bottomInset: this.o.bottomInset || 0 });
      this.mode = '3d';
      this.page = 0;
      this.el.classList.add('is-3d');
      this.el2d.hidden = true;
      if (this.tree) await this.t3d.setTree(this.tree, this.pageItems(), { grow: true });
      this.snow.setLevel('off');
    } else {
      this.mode = '2d';
      this.page = 0;
      this.el.classList.remove('is-3d');
      this.el2d.hidden = false;
      this.el3d.hidden = true;
      if (this.t3d) { this.t3d.dispose(); this.t3d = null; }
      this.render2d(true);
      if (this.tree) this.snow.setLevel(snowLevel(this.tree));
    }
    try { sessionStorage.setItem('xt_mode', mode); } catch (e) { /* 無痕模式等情況不記也沒關係 */ }
    this.o.onPage && this.o.onPage(this.page, this.pages);
    return true;
  }

  /** 預設 3D；這次瀏覽中切過 2D 就維持 2D，下次打開又回到 3D。 */
  static preferredMode() {
    let saved = null;
    try { saved = sessionStorage.getItem('xt_mode'); } catch (e) { /* ignore */ }
    return saved === '2d' ? '2d' : '3d';
  }
}
