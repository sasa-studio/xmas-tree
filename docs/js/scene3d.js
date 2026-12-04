// 3D 聖誕樹（Three.js）。吊飾直接沿用 2D 的 SVG 畫成貼圖，兩個版本長得一樣。
import * as THREE from 'three';
import { OrbitControls } from '../vendor/three/OrbitControls.js';
import { BACKGROUNDS, treeStyle, lightColors, snowLevel, ornamentSvg, assetUrl } from './art.js';

export function webglOk() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch (e) { return false; }
}

const SNOW_N = { off: 0, light: 300, normal: 700, heavy: 1400, blizzard: 2600 };
const texCache = new Map();

export class Tree3D {
  constructor(host, { onPick, topInset = 0 } = {}) {
    this.host = host;
    this.topInset = topInset;     // 上方被標題蓋住的高度（px），樹會往下讓開
    this.onPick = onPick;
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const mobile = matchMedia('(pointer: coarse)').matches;

    this.renderer = new THREE.WebGLRenderer({ antialias: !mobile, alpha: true, powerPreference: 'low-power' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, mobile ? 1.5 : 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.className = 'gl-canvas';
    host.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
    this.camera.position.set(0, 4.4, 14);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(0, 3.4, 0);
    this.controls.enablePan = false;
    this.controls.enableDamping = true;
    this.controls.dampingFactor = .08;
    this.controls.minPolarAngle = .5;
    this.controls.maxPolarAngle = 1.62;
    this.controls.autoRotate = !this.reduced;
    this.controls.autoRotateSpeed = .7;
    this.controls.addEventListener('start', () => { this.controls.autoRotate = false; clearTimeout(this.resumeT); });
    this.controls.addEventListener('end', () => {
      clearTimeout(this.resumeT);
      if (!this.reduced) this.resumeT = setTimeout(() => { this.controls.autoRotate = true; }, 5000);
    });

    this.scene.add(new THREE.HemisphereLight(0xeaf4ff, 0x30404a, 1.5));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(4, 10, 8);
    this.scene.add(sun);
    // 從樹裡面透出來的暖光（放在樹中心，只照亮內側，不會在表面打出亮點）
    this.glow = new THREE.PointLight(0xffd27a, 2.2, 6, 2);
    this.glow.position.set(0, 2.6, 0);
    this.scene.add(this.glow);

    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.parts = [];
    this.sprites = [];
    this.lights = [];
    this.clock = new THREE.Clock();

    // 點選吊飾（拖曳旋轉時不算點選）
    this.ray = new THREE.Raycaster();
    let down = null;
    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; });
    el.addEventListener('pointerup', e => {
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return;
      const hit = this.pick(e);
      if (hit && this.onPick) this.onPick(hit.userData.id);
      down = null;
    });
    el.addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse') return;
      el.style.cursor = this.pick(e) ? 'pointer' : 'grab';
    });

    this.resize = this.resize.bind(this);
    this.loop = this.loop.bind(this);
    this.ro = new ResizeObserver(this.resize);
    this.ro.observe(host);
    this.io = new IntersectionObserver(es => { this.visible = es[0].isIntersecting; if (this.visible) this.start(); });
    this.io.observe(host);
    this.resize();
  }

  pick(e) {
    const r = this.renderer.domElement.getBoundingClientRect();
    const v = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(v, this.camera);
    const hits = this.ray.intersectObjects(this.sprites.filter(s => s.userData.id), false);
    return hits[0] && hits[0].object;
  }

  resize() {
    const r = this.host.getBoundingClientRect();
    if (!r.width || !r.height) return;
    this.renderer.setSize(r.width, r.height, false);
    this.camera.aspect = r.width / r.height;
    // 上方 topInset 像素被標題蓋住：整棵樹（高約 8.2、寬約 7.8）要放進剩下的區域
    const inset = Math.min(this.topInset, r.height * .3);
    const free = (r.height - inset) / r.height;
    const t = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const fit = Math.max(8.4 / (2 * t * free), 7.6 / (2 * t * this.camera.aspect)) * 1.02;
    // 視線往上抬，讓樹落在標題下方的中央
    const V = 2 * fit * t;
    this.controls.target.set(0, 3.5 + (inset / 2 / r.height) * V, 0);
    const dir = this.camera.position.clone().sub(this.controls.target).normalize();
    if (!isFinite(dir.x)) dir.set(0, .08, 1).normalize();
    this.camera.position.copy(this.controls.target).addScaledVector(dir, fit);
    this.controls.minDistance = fit * .55;
    this.controls.maxDistance = fit * 1.35;
    this.camera.updateProjectionMatrix();
    this.fitDist = fit;
    this.render();
  }

  /** 重建整棵樹。items：[{id, ornament}] */
  async setTree(tree, items = [], { grow = true } = {}) {
    this.tree = tree;
    this.clear();
    const st = treeStyle(tree);
    const bg = BACKGROUNDS[tree.background] || BACKGROUNDS.night;
    const cc = tree.theme === 'chinchilla';
    const mat = c => new THREE.MeshStandardMaterial({ color: c, flatShading: true, roughness: .85 });

    // 地面與禮物
    const ground = new THREE.Mesh(new THREE.CylinderGeometry(6.5, 6.8, .3, 48), mat(bg.ground));
    ground.position.y = -.15;
    this.root.add(ground);
    this.addPresents(cc);

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.32, .4, 1.1, 10), mat(st.trunk));
    trunk.position.y = .5;
    this.root.add(trunk);
    // 地面柔影與樹裙
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(3.4, 40), new THREE.MeshBasicMaterial({ map: radialTexture('rgba(0,0,0,.35)'), transparent: true, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = .02;
    this.root.add(shadow);
    const skirtColor = cc ? '#e06b8b' : '#c8364a';
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.75, .12, 28), new THREE.MeshStandardMaterial({ color: skirtColor, roughness: .95 }));
    skirt.position.y = .06;
    this.root.add(skirt);
    const fur = new THREE.Mesh(new THREE.TorusGeometry(1.72, .09, 6, 40), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1 }));
    fur.rotation.x = Math.PI / 2; fur.position.y = .1;
    this.root.add(fur);

    // 樹身：記住每個高度的半徑，吊飾和燈串會貼著表面放
    this.parts = [];
    // 多層、下緣往下垂的枝葉：[半徑, 高, 中心高度]
    const tierDefs = st.shape === 'jagged'
      ? [[2.75, 1.9, 1.55], [2.4, 1.8, 2.35], [2.0, 1.7, 3.1], [1.6, 1.55, 3.8], [1.15, 1.4, 4.45], [0.7, 1.2, 5.05]]
      : [[2.7, 2.0, 1.6], [2.3, 1.9, 2.45], [1.92, 1.8, 3.25], [1.52, 1.65, 4.0], [1.12, 1.5, 4.7], [0.7, 1.3, 5.35]];
    if (st.shape === 'round') {
      [[2.3, 2.2], [1.75, 3.9], [1.2, 5.2]].forEach(([r, y], i) => {
        const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 2), mat(st.tiers[2 - i] || st.tiers[0]));
        m.position.y = y; m.scale.y = .92;
        this.addPart(m, i);
      });
      this.radiusAt = y => Math.max(.35, y < 3 ? Math.sqrt(Math.max(0, 2.3 ** 2 - (y - 2.2) ** 2)) : y < 4.6 ? Math.sqrt(Math.max(0, 1.75 ** 2 - (y - 3.9) ** 2)) : Math.sqrt(Math.max(0, 1.2 ** 2 - (y - 5.2) ** 2)));
    } else if (st.shape === 'spiral') {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(2.6, 5.6, 32, 1, true),
        new THREE.MeshStandardMaterial({ color: st.tiers[0], transparent: true, opacity: .25, side: THREE.DoubleSide }));
      cone.position.y = 3.6;
      this.addPart(cone, 0);
      this.radiusAt = y => Math.max(.1, 2.6 * (1 - (y - .8) / 5.6));
    } else {
      tierDefs.forEach(([r, h, y], i) => {
        const jag = st.shape === 'jagged';
        const seg = jag ? 13 : 20;
        const g = branchCone(r, h, seg, jag);
        const base = new THREE.Color(st.tiers[Math.min(st.tiers.length - 1, Math.floor((tierDefs.length - 1 - i) / tierDefs.length * st.tiers.length))] || st.tiers[0]);
        tintVertices(g, base, h);
        const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: .9, side: THREE.DoubleSide }));
        m.position.y = y;
        this.addPart(m, Math.floor(i / 2));
        if (st.snow && i % 2 === 0) {
          const ring = new THREE.Mesh(new THREE.TorusGeometry(r * .93, .07, 6, seg * 2), mat('#f7fbff'));
          ring.scale.z = .6;
          ring.rotation.x = Math.PI / 2; ring.position.y = y - h / 2 + .02;
          this.addPart(ring, Math.floor(i / 2));
        }
        if (st.snow && i === tierDefs.length - 1) {
          {
            const cap = new THREE.Mesh(new THREE.ConeGeometry(r * .42, h * .4, seg), mat('#f7fbff'));
            cap.position.y = y + h / 2 - h * .2 + .02;
            this.addPart(cap, Math.floor(i / 2));
          }
        }
      });
      this.radiusAt = y => {
        let best = .15;
        tierDefs.forEach(([r, h, cy]) => {
          const b = cy - h / 2, t = cy + h / 2;
          if (y >= b && y <= t) best = Math.max(best, r * (t - y) / h);
        });
        return best;
      };
    }

    this.addLights(tree, st);
    await this.addOrnaments(items, tree);
    this.setSnow(snowLevel(tree));

    // 長樹動畫
    this.growStart = grow && !this.reduced ? performance.now() : 0;
    this.start();
  }

  addPart(mesh, i) {
    mesh.userData.tier = i;
    mesh.userData.baseScale = mesh.scale.clone();
    this.parts.push(mesh);
    this.root.add(mesh);
  }

  addPresents(cc) {
    const cols = cc ? [['#e06b8b', '#ffffff'], ['#9fb5d6', '#e06b8b'], ['#f2c14e', '#5b3a4a']]
                    : [['#d94457', '#f2c14e'], ['#4fb3a9', '#ffffff'], ['#f2c14e', '#d94457']];
    [[-2.2, .6, 1.6, .8], [2.1, .8, 1.2, -.4], [-.9, .45, 2.4, .3]].forEach(([x, s, z, rot], i) => {
      const g = new THREE.Group();
      const box = new THREE.Mesh(new THREE.BoxGeometry(s, s * .8, s), new THREE.MeshStandardMaterial({ color: cols[i][0], roughness: .7 }));
      const rm = new THREE.MeshStandardMaterial({ color: cols[i][1], roughness: .5 });
      const r1 = new THREE.Mesh(new THREE.BoxGeometry(s * 1.02, s * .82, s * .16), rm);
      const r2 = new THREE.Mesh(new THREE.BoxGeometry(s * .16, s * .82, s * 1.02), rm);
      g.add(box, r1, r2);
      g.position.set(x, s * .4, z); g.rotation.y = rot;
      this.root.add(g);
    });
  }

  addLights(tree, st) {
    const colors = lightColors(tree);
    const geo = new THREE.SphereGeometry(.07, 10, 8);
    const glowTex = radialTexture('rgba(255,255,255,1)');
    const turns = st.shape === 'spiral' ? 6 : 5;
    const n = st.shape === 'spiral' ? 120 : 84;
    const pts = [];
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const y = 5.85 - t * 4.95;
      const a = t * Math.PI * 2 * turns;
      const r = this.radiusAt(y) + .05;
      const p = new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r);
      pts.push(p);
      const col = new THREE.Color(colors[i % colors.length]);
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col }));
      m.position.copy(p);
      // 燈泡旁邊的光暈（加法混色）
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: col, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: .55 }));
      glow.scale.setScalar(.55);
      m.add(glow);
      m.userData = { phase: Math.random() * Math.PI * 2, base: col.clone(), glow };
      this.lights.push(m);
      this.root.add(m);
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    this.root.add(new THREE.Mesh(new THREE.TubeGeometry(curve, n * 2, st.shape === 'spiral' ? .035 : .014, 4, false),
      new THREE.MeshBasicMaterial({ color: '#2f2a22', transparent: true, opacity: .6 })));
    // 金色彩帶：反方向繞，跟燈串交錯
    if (st.shape !== 'spiral') {
      const tp = [];
      for (let i = 0; i <= 120; i++) {
        const t = i / 120, y = 5.6 - t * 4.7, a = -t * Math.PI * 2 * 3.5 + 1;
        const r = this.radiusAt(y) + .08;
        tp.push(new THREE.Vector3(Math.sin(a) * r, y + Math.sin(t * 40) * .04, Math.cos(a) * r));
      }
      const tinsel = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(tp), 360, .055, 6, false),
        new THREE.MeshStandardMaterial({ color: tree.treeStyle === 'gold' ? '#c0392b' : '#f0c75e', emissive: tree.treeStyle === 'gold' ? '#3a0a0a' : '#5a3f08', metalness: .35, roughness: .35, flatShading: true }));
      this.root.add(tinsel);
    }
  }

  async addOrnaments(items, tree) {
    const list = items.slice(0, 90);
    const golden = Math.PI * (3 - Math.sqrt(5));
    const keys = [...new Set(list.map(i => i.ornament).concat([tree.topper]))];
    await Promise.all(keys.map(texFor));
    list.forEach((it, i) => {
      // 由下往上、黃金角分佈；第一顆放在正面
      const t = list.length > 1 ? i / Math.max(list.length - 1, 12) : 0;
      const y = 1.4 + t * 4.2;
      const a = i * golden;
      const r = this.radiusAt(y) + .45;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: texCache.get(it.ornament), transparent: true, depthWrite: false }));
      sp.renderOrder = 10;
      sp.position.set(Math.sin(a) * r, y, Math.cos(a) * r);
      sp.scale.setScalar(1.1);
      sp.userData = { id: it.id, baseY: y, phase: i * .9, i };
      this.sprites.push(sp);
      this.root.add(sp);
    });
    const top = new THREE.Sprite(new THREE.SpriteMaterial({ map: texCache.get(tree.topper), transparent: true, depthWrite: false }));
    top.position.set(0, 6.6, 0);
    top.scale.setScalar(1.5);
    top.userData = { baseY: 6.6, phase: 0, topper: true };
    this.sprites.push(top);
    this.root.add(top);
  }

  /** 新掛上的吊飾從天而降。 */
  dropIn(id) {
    const sp = this.sprites.find(s => s.userData.id === id);
    if (!sp) return;
    sp.userData.dropAt = performance.now();
  }

  setSnow(level) {
    if (this.snow) { this.root.remove(this.snow); this.snow.geometry.dispose(); this.snow = null; }
    const n = this.reduced ? Math.min(SNOW_N[level] || 0, 200) : (SNOW_N[level] || 0);
    this.snowLevel = level;
    if (!n) return;
    const pos = new Float32Array(n * 3);
    const seed = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = (Math.random() - .5) * 22;
      pos[i * 3 + 1] = Math.random() * 14;
      pos[i * 3 + 2] = (Math.random() - .5) * 22;
      seed[i] = Math.random();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.snowSeed = seed;
    this.snow = new THREE.Points(g, new THREE.PointsMaterial({
      size: level === 'blizzard' ? .11 : .16, map: flakeTexture(), transparent: true, depthWrite: false, opacity: .95
    }));
    this.root.add(this.snow);
  }

  /** 搖一下：雪往上噴、樹抖一下。 */
  shake() {
    if (this.reduced) return;
    this.shakeAt = performance.now();
    if (!this.snow) this.setSnow('light');
    this.start();
  }

  clear() {
    this.root.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      if (o.material && !o.isSprite) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.dispose());
    });
    this.root.clear();
    this.sprites = []; this.lights = []; this.snow = null;
  }

  start() {
    if (this.running) return;
    this.running = true;
    requestAnimationFrame(this.loop);
  }

  loop() {
    if (!this.visible || document.hidden) { this.running = false; return; }
    const t = this.clock.getElapsedTime();
    const now = performance.now();

    // 長樹：每層依序從 0 長到 1，吊飾隨後掉下來
    const g = this.growStart ? (now - this.growStart) / 1000 : 99;
    this.parts.forEach(p => {
      const k = easeOutBack(clamp01((g - p.userData.tier * .18) / .6));
      p.scale.set(p.userData.baseScale.x * k, p.userData.baseScale.y * k, p.userData.baseScale.z * k);
    });

    const shakeK = this.shakeAt ? Math.max(0, 1 - (now - this.shakeAt) / 1200) : 0;
    this.root.rotation.z = Math.sin(now / 60) * .03 * shakeK;

    // 吊飾是平面貼圖，貼著圓錐時會被樹身切掉一半：
    // 朝向鏡頭的那一半直接畫在樹上面，背面的才讓樹擋住
    const camDir = new THREE.Vector2(this.camera.position.x, this.camera.position.z).normalize();
    this.sprites.forEach(s => {
      const u = s.userData;
      if (!u.topper) {
        const d = new THREE.Vector2(s.position.x, s.position.z).normalize().dot(camDir);
        const front = d > -.15;
        if (s.material.depthTest === front) { s.material.depthTest = !front; s.material.needsUpdate = true; }
        s.material.opacity = front ? 1 : .92;
      }
      let y = u.baseY + Math.sin(t * 1.6 + u.phase) * .05;
      const appear = clamp01((g - .7 - (u.i || 0) * .03) / .5);
      if (u.dropAt) {
        const d = (now - u.dropAt) / 900;
        if (d < 1) y += (1 - easeOutBounce(d)) * 4; else u.dropAt = 0;
      }
      s.position.y = y;
      s.material.rotation = Math.sin(t * 1.3 + u.phase) * .04;
      const sc = (u.topper ? 1.5 : 1.1) * (u.topper ? 1 : easeOutBack(appear));
      s.scale.setScalar(Math.max(.0001, sc));
    });

    this.lights.forEach(l => {
      const k = .55 + .45 * Math.sin(t * 2.2 + l.userData.phase);
      l.material.color.copy(l.userData.base).multiplyScalar(.6 + k * .7);
      l.userData.glow.material.opacity = .25 + k * .5;
    });
    this.glow.intensity = 2 + Math.sin(t * 1.3) * .5;

    if (this.snow) {
      const p = this.snow.geometry.attributes.position.array;
      const speed = this.snowLevel === 'blizzard' ? .09 : this.snowLevel === 'heavy' ? .045 : .03;
      const wind = this.snowLevel === 'blizzard' ? .06 : .008;
      for (let i = 0; i < this.snowSeed.length; i++) {
        const s = this.snowSeed[i];
        p[i * 3 + 1] -= speed * (.6 + s) - shakeK * .18 * (s + .3);
        p[i * 3] += Math.sin(t + s * 10) * .006 + wind;
        if (p[i * 3 + 1] < 0) { p[i * 3 + 1] = 14; p[i * 3] = (Math.random() - .5) * 22; }
        if (p[i * 3 + 1] > 15) p[i * 3 + 1] = 0;
        if (p[i * 3] > 11) p[i * 3] = -11;
      }
      this.snow.geometry.attributes.position.needsUpdate = true;
    }

    this.controls.update();
    this.render();
    requestAnimationFrame(this.loop);
  }

  render() { this.renderer.render(this.scene, this.camera); }

  dispose() {
    this.running = false; this.visible = false;
    this.ro.disconnect(); this.io.disconnect();
    this.clear();
    this.controls.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}

// ─────────────────────────── 工具 ───────────────────────────

const clamp01 = x => Math.max(0, Math.min(1, x));
function easeOutBack(x) { const c1 = 1.70158, c3 = c1 + 1; return x <= 0 ? 0 : 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); }
function easeOutBounce(x) {
  const n1 = 7.5625, d1 = 2.75;
  if (x < 1 / d1) return n1 * x * x;
  if (x < 2 / d1) return n1 * (x -= 1.5 / d1) * x + .75;
  if (x < 2.5 / d1) return n1 * (x -= 2.25 / d1) * x + .9375;
  return n1 * (x -= 2.625 / d1) * x + .984375;
}

/** 把頂點稍微打亂，讓樹看起來比較自然。 */
function wobble(geo, amt) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    if (Math.abs(y) < geo.parameters.height / 2 - .01) {
      p.setX(i, p.getX(i) * (1 + (Math.random() - .5) * amt));
      p.setZ(i, p.getZ(i) * (1 + (Math.random() - .5) * amt));
    }
  }
  geo.computeVertexNormals();
}

/** 下緣往下垂、呈波浪的枝葉圓錐。 */
function branchCone(r, h, seg, jag) {
  const g = new THREE.ConeGeometry(r, h, seg, 3, true);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const a = Math.atan2(z, x);
    const k = (h / 2 - y) / h;                        // 0 = 頂端、1 = 下緣
    let rr = 1 + (Math.random() - .5) * .07 * k;
    let dy = 0;
    if (y <= -h / 2 + 1e-4) {                        // 下緣：一瓣一瓣往下垂
      const wave = jag ? Math.abs(Math.sin(a * seg / 2)) : (1 + Math.cos(a * seg)) / 2;
      dy = -.16 - wave * .16;
      rr *= 1.02 + wave * .04;
    }
    p.setXYZ(i, x * rr, y + dy, z * rr);
  }
  g.computeVertexNormals();
  return g;
}

/** 頂端亮、下緣暗、左右略有色差，讓平面著色也有層次。 */
function tintVertices(g, base, h) {
  const p = g.attributes.position, cols = new Float32Array(p.count * 3), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const k = (h / 2 - p.getY(i)) / h;
    c.copy(base).offsetHSL((Math.random() - .5) * .02, 0, .08 - k * .16 + (Math.random() - .5) * .05);
    cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
}

const _radial = new Map();
function radialTexture(color) {
  if (_radial.has(color)) return _radial.get(color);
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, color); g.addColorStop(1, color.replace(/[\d.]+\)$/, '0)'));
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  _radial.set(color, t);
  return t;
}

let _flake;
function flakeTexture() {
  if (_flake) return _flake;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.45, 'rgba(255,255,255,.85)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  _flake = new THREE.CanvasTexture(c);
  return _flake;
}

/** 吊飾貼圖：PNG 覆蓋優先，否則把 SVG 畫到 canvas。 */
function texFor(key) {
  if (texCache.has(key)) return Promise.resolve(texCache.get(key));
  const src = assetUrl(key) || 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(ornamentSvg(key, 256));
  return new Promise(res => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = c.height = 256;
      c.getContext('2d').drawImage(img, 0, 0, 256, 256);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      texCache.set(key, tex);
      res(tex);
    };
    img.onerror = () => { const t = new THREE.Texture(); texCache.set(key, t); res(t); };
    img.src = src;
  });
}
