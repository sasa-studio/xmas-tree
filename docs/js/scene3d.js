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
  constructor(host, { onPick, topInset = 0, bottomInset = 0, capture = false } = {}) {
    this.bottomInset = bottomInset; // 下方被面板蓋住的高度（px）
    this.capture = capture;       // IG 圖卡用：保留畫面內容、不自動旋轉
    this.host = host;
    this.topInset = topInset;     // 上方被標題蓋住的高度（px），樹會往下讓開
    this.onPick = onPick;
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const mobile = this.mobile = matchMedia('(pointer: coarse)').matches;

    this.renderer = new THREE.WebGLRenderer({ antialias: capture || !mobile, alpha: true, powerPreference: 'low-power', preserveDrawingBuffer: capture });
    this.renderer.setPixelRatio(capture ? 1 : Math.min(devicePixelRatio || 1, mobile ? 1.5 : 2));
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
    this.controls.autoRotate = !this.reduced && !capture;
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
    this.critters = [];
    this.clock = new THREE.Clock();

    // 點選吊飾（拖曳旋轉時不算點選）
    this.ray = new THREE.Raycaster();
    let down = null;
    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; });
    // 用 click 而不是 pointerup：手機在 pointerup 之後還會補一個 click，
    // 如果在 pointerup 就打開抽屜，那個 click 會落在抽屜背景上把它關掉
    el.addEventListener('click', e => {
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) { down = null; return; }
      down = null;
      const hit = this.pick(e);
      if (hit && this.onPick) this.onPick(hit.userData.id);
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
    const bottom = Math.min(this.bottomInset, r.height * .2);
    const free = (r.height - inset - bottom) / r.height;
    const t = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const fit = Math.max(8.4 / (2 * t * free), 8.2 / (2 * t * this.camera.aspect)) * 1.0;
    // 視線往上抬，讓樹落在標題下方的中央
    const V = 2 * fit * t;
    this.controls.target.set(0, 3.5 + ((inset - bottom) / 2 / r.height) * V, 0);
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
  async setTree(tree, items = [], { grow = true, bare = false } = {}) {
    this.tree = tree;
    this.clear();
    const st = treeStyle(tree);
    const bg = BACKGROUNDS[tree.background] || BACKGROUNDS.night;
    const cc = tree.theme === 'chinchilla';
    const mat = c => new THREE.MeshStandardMaterial({ color: c, flatShading: true, roughness: .85 });

    // 地面：雪地上堆一圈邊緣淡出的雪，融進背景插畫；木地板、石板只留影子
    if (!bg.floor && !bare) {
      const mound = new THREE.Mesh(new THREE.CircleGeometry(5.6, 48), new THREE.MeshBasicMaterial({ map: radialTexture(rgba(bg.ground, .95), .55), transparent: true, depthWrite: false }));
      mound.rotation.x = -Math.PI / 2; mound.position.y = .005;
      this.root.add(mound);
    }
    this.addPresents(cc);

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.32, .4, 1.1, 10), mat(st.trunk));
    trunk.position.y = .5;
    this.root.add(trunk);
    // 地面柔影與樹裙
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(3.4, 40), new THREE.MeshBasicMaterial({ map: radialTexture(bg.floor ? 'rgba(0,0,0,.5)' : 'rgba(40,50,70,.35)'), transparent: true, depthWrite: false }));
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
    } else if (!this.legacy) {
      this.buildFir(st);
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
    if (!bare) await this.addTrainAndFriends(cc);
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
      const tinsel = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(tp), 360, .035, 6, false),
        new THREE.MeshStandardMaterial({ color: tree.treeStyle === 'gold' ? '#c0392b' : '#f0c75e', emissive: tree.treeStyle === 'gold' ? '#3a0a0a' : '#7a5a10', metalness: .5, roughness: .3 }));
      this.root.add(tinsel);
    }
    // 閃亮螺旋：沿著樹繞一圈圈細碎的金色亮點，兩組輪流閃爍
    const sp = [[], []];
    const curve2 = new THREE.CatmullRomCurve3(Array.from({ length: 160 }, (_, i) => {
      const t = i / 159, y = 6.0 - t * 5.2, a = t * Math.PI * 2 * 3.2 + 2.4;
      const r = this.radiusAt(y) + .14;
      return new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r);
    }));
    const NG = this.mobile ? 500 : 900;
    for (let i = 0; i < NG; i++) {
      const p = curve2.getPoint(i / NG);
      p.x += (Math.random() - .5) * .14; p.y += (Math.random() - .5) * .12; p.z += (Math.random() - .5) * .14;
      sp[i % 2].push(p.x, p.y, p.z);
    }
    this.glitter = sp.map((arr, k) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
      const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: .13, map: sparkTexture(), color: k ? '#fff2c2' : '#ffd36b', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      this.root.add(pts);
      return pts;
    });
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
      sp.scale.setScalar(this.ornScale = list.length > 24 ? .95 : 1.1);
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


  /** 寫實針葉樹：深色內芯 + 上千根往下垂的小枝（instanced），由下往上一層層。 */
  buildFir(st) {
    const H0 = .85, H1 = 6.3, R0 = 2.75;
    const tiersN = st.shape === 'jagged' ? 8 : 6;
    const prof = y => {
      const t = (y - H0) / (H1 - H0);
      if (t < 0 || t > 1) return 0;
      const ph = (t * tiersN) % 1;
      return R0 * Math.pow(1 - t, .95) * (.8 + .2 * (1 - ph)) + .06;
    };
    this.radiusAt = y => Math.max(.15, prof(Math.min(y, H1 - .05)) * .98 + .1);

    const cols = st.tiers.map(c => new THREE.Color(c));
    const colAt = t => {                     // t：0 = 底部、1 = 頂端
      const f = (1 - t) * (cols.length - 1), i = Math.floor(f);
      return cols[Math.min(i, cols.length - 1)].clone().lerp(cols[Math.min(i + 1, cols.length - 1)], f - i);
    };

    // 內芯：讓枝葉之間的縫看起來是深綠色，不會透光
    const core = new THREE.Mesh(new THREE.ConeGeometry(R0 * .78, H1 - H0 + .2, 28, 1),
      new THREE.MeshStandardMaterial({ color: colAt(.4).multiplyScalar(.45), roughness: 1 }));
    core.position.y = (H0 + H1) / 2 + .1;
    this.addPart(core, 0);

    const N = this.capture ? 5200 : this.mobile ? 2800 : 4200;
    const geo = branchlet();
    const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: .78, metalness: 0, flatShading: true }), N);
    const o = new THREE.Object3D(), c = new THREE.Color(), snowC = new THREE.Color(st.snow ? '#f3f8fd' : '#ffffff');
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < N; i++) {
      // 越下面越多（面積大）
      const t = 1 - Math.sqrt(Math.random());
      const y = H0 + t * (H1 - H0) + (Math.random() - .5) * .1;
      const R = prof(y);
      const a = Math.random() * Math.PI * 2;
      const depth = .5 + Math.random() * .45;
      const len = (.42 + Math.random() * .4) * (.55 + .45 * Math.min(1, R / 1.6));
      o.position.set(Math.sin(a) * R * depth, y, Math.cos(a) * R * depth);
      const droop = .15 + Math.random() * .45 + t * .15;
      const dir = new THREE.Vector3(Math.sin(a), -droop, Math.cos(a)).normalize();
      o.quaternion.setFromUnitVectors(up, dir);
      o.rotateY((Math.random() - .5) * 1.2);
      o.scale.set(len * (.9 + Math.random() * .3), len, len);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      c.copy(colAt(t)).offsetHSL((Math.random() - .5) * .03, (Math.random() - .5) * .08, (depth - .72) * .22 + (Math.random() - .5) * .08);
      if (st.snow && Math.random() < .28 + t * .2) c.lerp(snowC, .75 + Math.random() * .25);
      if (st.sparkle && Math.random() < .06) c.set(st.sparkle);
      if (st.petals && Math.random() < .1) c.set(Math.random() < .5 ? '#ffffff' : '#ffd1e0');
      m.setColorAt(i, c);
    }
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    this.addPart(m, 0);
    // 樹梢
    const tip = new THREE.Mesh(new THREE.ConeGeometry(.12, .7, 8), new THREE.MeshStandardMaterial({ color: colAt(1), roughness: .8 }));
    tip.position.y = H1 + .2;
    this.addPart(tip, 2);
  }

  /** 繞著樹跑的小火車，外圈還有賓士貓、母雞帶小雞、沙沙和米米在雪地上跑。 */
  async addTrainAndFriends(cc) {
    const R = 3.4;
    const std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .55, ...o });
    // 鐵軌
    const railM = std('#6b6f78', { metalness: .6, roughness: .35 });
    [R - .13, R + .13].forEach(r => {
      const rail = new THREE.Mesh(new THREE.TorusGeometry(r, .022, 4, 120), railM);
      rail.rotation.x = Math.PI / 2; rail.position.y = .05;
      this.root.add(rail);
    });
    const NT = 72;
    const ties = new THREE.InstancedMesh(new THREE.BoxGeometry(.11, .035, .42), std('#6a4630', { roughness: .9 }), NT);
    const o = new THREE.Object3D();
    for (let i = 0; i < NT; i++) {
      const a = i / NT * Math.PI * 2;
      o.position.set(Math.sin(a) * R, .02, Math.cos(a) * R);
      o.rotation.set(0, a, 0);
      o.updateMatrix(); ties.setMatrixAt(i, o.matrix);
    }
    this.root.add(ties);

    // 火車：車頭 + 兩節車廂
    const red = std(cc ? '#e06b8b' : '#c8323f'), black = std('#26262c', { metalness: .3 }), gold = std('#e7b94a', { metalness: .6, roughness: .3 });
    const wheelG = new THREE.CylinderGeometry(.075, .075, .04, 14);
    const wheels = (g, xs) => xs.forEach(x => [-.13, .13].forEach(z => {
      const w = new THREE.Mesh(wheelG, black); w.rotation.x = Math.PI / 2; w.position.set(x, .08, z); g.add(w);
    }));
    const loco = new THREE.Group();
    const boiler = new THREE.Mesh(new THREE.CylinderGeometry(.13, .13, .42, 16), black);
    boiler.rotation.z = Math.PI / 2; boiler.position.set(.1, .24, 0);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(.135, .135, .04, 16), gold);
    band.rotation.z = Math.PI / 2; band.position.set(.2, .24, 0);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(.24, .3, .3), red); cab.position.set(-.18, .27, 0);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(.3, .04, .34), black); roof.position.set(-.18, .44, 0);
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(.045, .06, .16, 10), black); stack.position.set(.24, .42, 0);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(.04, 8, 6), new THREE.MeshBasicMaterial({ color: '#fff3b0' })); lamp.position.set(.33, .26, 0);
    const base = new THREE.Mesh(new THREE.BoxGeometry(.66, .06, .3), red); base.position.set(0, .12, 0);
    loco.add(boiler, band, cab, roof, stack, lamp, base); wheels(loco, [-.2, 0, .2]);
    const car = (c, cargo) => {
      const g = new THREE.Group();
      const b = new THREE.Mesh(new THREE.BoxGeometry(.44, .18, .28), std(c)); b.position.y = .2;
      const trim = new THREE.Mesh(new THREE.BoxGeometry(.46, .03, .3), gold); trim.position.y = .3;
      const gift = new THREE.Mesh(new THREE.BoxGeometry(.18, .16, .18), std(cargo)); gift.position.set(-.08, .39, 0); gift.rotation.y = .4;
      const gift2 = new THREE.Mesh(new THREE.BoxGeometry(.13, .12, .13), std('#ffffff')); gift2.position.set(.11, .37, .03); gift2.rotation.y = -.3;
      g.add(b, trim, gift, gift2); wheels(g, [-.13, .13]);
      return g;
    };
    const train = [loco, car(cc ? '#9fb5d6' : '#2f7d4f', '#f2c14e'), car(cc ? '#f2c14e' : '#2a5ea8', '#d94457')];
    // 煙：幾團白色小球從煙囪往上飄
    const puffs = [];
    for (let i = 0; i < 5; i++) {
      const p = new THREE.Mesh(new THREE.SphereGeometry(.07, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .8, depthWrite: false }));
      this.root.add(p); puffs.push(p);
    }
    train.forEach((g, i) => { g.scale.setScalar(1.25); this.root.add(g); this.critters.push({ obj: g, R, w: .28, a0: -i * .2, hop: 0, train: true }); });
    this.critters.push({ puffs, loco, R, w: .28, a0: .05 });

    // 外圈的小動物
    const RF = 3.95;
    this.addCritter(tuxedoCat(std), RF, .34, 1.9, 9, .9);
    this.addCritter(hen(std), RF, .34, 3.6, 7, .6);
    for (let i = 0; i < 4; i++) this.addCritter(chick(std), RF, .34, 3.6 - .14 - i * .11, 11, .5, i * .8);
    await Promise.all(['sasa_hero', 'mimi'].map(texFor));
    ['sasa_hero', 'mimi'].forEach((k, i) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: texCache.get(k), transparent: true, depthWrite: false }));
      s.scale.setScalar(.85); s.center.set(.5, .08);
      this.root.add(s);
      this.critters.push({ obj: s, R: RF, w: .34, a0: 1.9 - .5 - i * .4, hop: .22, hz: 6 + i, phase: i * 1.3, sprite: true });
    });
    this.updateCritters(0);
  }

  addCritter(obj, R, w, a0, hz, hop, phase = 0) {
    this.root.add(obj);
    this.critters.push({ obj, R, w, a0, hz, hop: hop * .12, phase });
  }

  updateCritters(t) {
    this.critters.forEach(c => {
      const a = c.a0 + t * c.w;
      if (c.puffs) {
        // 煙從車頭的煙囪冒出來，往上飄、慢慢變大變淡
        const p0 = c.loco.localToWorld(new THREE.Vector3(.24, .5, 0));
        this.root.worldToLocal(p0);
        c.puffs.forEach((p, i) => {
          const k = ((t * .9 + i / c.puffs.length) % 1);
          p.position.set(p0.x - Math.cos(a) * k * .5, p0.y + k * .9, p0.z + Math.sin(a) * k * .5);
          p.scale.setScalar(.6 + k * 1.6);
          p.material.opacity = .75 * (1 - k);
        });
        return;
      }
      const y = c.hop ? Math.abs(Math.sin(t * (c.hz || 8) + (c.phase || 0))) * c.hop : 0;
      c.obj.position.set(Math.sin(a) * c.R, y, Math.cos(a) * c.R);
      if (!c.sprite) c.obj.rotation.y = a;
      if (c.obj.userData.tail) c.obj.userData.tail.rotation.x = Math.sin(t * 10) * .4;
    });
  }

  /** IG 圖卡用：把現在的畫面畫好並回傳 canvas。 */
  snapshot() {
    this.render();
    return this.renderer.domElement;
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
    this.sprites = []; this.lights = []; this.snow = null; this.critters = []; this.glitter = null;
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
      const sc = u.topper ? 1.5 : (this.ornScale || 1.1) * easeOutBack(appear);
      s.scale.setScalar(Math.max(.0001, sc));
    });

    this.lights.forEach(l => {
      const k = .55 + .45 * Math.sin(t * 2.2 + l.userData.phase);
      l.material.color.copy(l.userData.base).multiplyScalar(.6 + k * .7);
      l.userData.glow.material.opacity = .25 + k * .5;
    });
    this.glow.intensity = 2 + Math.sin(t * 1.3) * .5;
    if (this.glitter) this.glitter.forEach((g, k) => { g.material.opacity = .55 + .45 * Math.sin(t * 3.1 + k * Math.PI); });
    this.updateCritters(this.reduced ? 0 : t);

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


/** 一小根冷杉枝：中間一支、兩側各一支往外斜，壓扁成扇形。尖端朝 +Y，根部在原點。 */
function branchlet() {
  const parts = [];
  const mk = (len, rad, rotZ, x) => {
    const g = new THREE.ConeGeometry(rad, len, 5, 1);
    g.translate(0, len / 2, 0);
    g.rotateZ(rotZ);
    g.translate(x, 0, 0);
    return g.toNonIndexed();
  };
  parts.push(mk(1, .13, 0, 0), mk(.62, .1, .55, 0), mk(.62, .1, -.55, 0), mk(.42, .08, .9, 0), mk(.42, .08, -.9, 0));
  let n = 0; parts.forEach(g => { n += g.attributes.position.count; });
  const pos = new Float32Array(n * 3); let off = 0;
  parts.forEach(g => { pos.set(g.attributes.position.array, off); off += g.attributes.position.array.length; g.dispose(); });
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.scale(1, 1, .45);
  out.computeVertexNormals();
  return out;
}

function tuxedoCat(std) {
  const g = new THREE.Group(), blk = std('#1e1e24', { roughness: .7 }), wht = std('#fbfbf7', { roughness: .8 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(.2, 14, 10), blk); body.scale.set(1.5, .9, .85); body.position.y = .24;
  const chest = new THREE.Mesh(new THREE.SphereGeometry(.12, 12, 8), wht); chest.position.set(.2, .2, 0); chest.scale.set(.7, 1, 1.1);
  const head = new THREE.Mesh(new THREE.SphereGeometry(.14, 14, 10), blk); head.position.set(.32, .38, 0);
  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(.07, 10, 8), wht); muzzle.position.set(.43, .34, 0); muzzle.scale.set(.8, .75, 1.3);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(.018, 6, 4), std('#f29aa8')); nose.position.set(.48, .37, 0);
  const earG = new THREE.ConeGeometry(.055, .11, 4);
  [-.07, .07].forEach(z => { const e = new THREE.Mesh(earG, blk); e.position.set(.3, .51, z); e.rotation.x = z * 2; g.add(e); });
  const eyeM = std('#f5d33c', { emissive: '#3a3000' });
  [-.055, .055].forEach(z => { const e = new THREE.Mesh(new THREE.SphereGeometry(.022, 8, 6), eyeM); e.position.set(.44, .41, z); g.add(e); });
  [[.16, -.08], [.16, .08], [-.16, -.08], [-.16, .08]].forEach(([x, z]) => {
    const l = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, .14, 6), blk); l.position.set(x, .08, z); g.add(l);
    const p = new THREE.Mesh(new THREE.SphereGeometry(.04, 8, 6), wht); p.position.set(x + .01, .02, z); g.add(p);
  });
  const tail = new THREE.Group();
  const tt = new THREE.Mesh(new THREE.CylinderGeometry(.025, .03, .34, 6), blk); tt.position.y = .17;
  tail.add(tt); tail.position.set(-.28, .3, 0); tail.rotation.z = .7;
  g.add(body, chest, head, muzzle, nose, tail);
  g.userData.tail = tail;
  g.scale.setScalar(1.15);
  return g;
}

function hen(std) {
  const g = new THREE.Group(), wht = std('#fffaf0', { roughness: .85 }), red = std('#e0393e'), yel = std('#f2a531');
  const body = new THREE.Mesh(new THREE.SphereGeometry(.2, 14, 10), wht); body.scale.set(1.2, 1, .9); body.position.y = .26;
  const tail = new THREE.Mesh(new THREE.ConeGeometry(.1, .22, 6), wht); tail.position.set(-.24, .36, 0); tail.rotation.z = .9;
  const head = new THREE.Mesh(new THREE.SphereGeometry(.1, 12, 8), wht); head.position.set(.18, .46, 0);
  const comb = new THREE.Mesh(new THREE.SphereGeometry(.05, 8, 6), red); comb.position.set(.18, .56, 0); comb.scale.set(1.3, .8, .5);
  const wattle = new THREE.Mesh(new THREE.SphereGeometry(.03, 6, 4), red); wattle.position.set(.25, .4, 0);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(.03, .08, 5), yel); beak.position.set(.29, .46, 0); beak.rotation.z = -Math.PI / 2;
  [-.05, .05].forEach(z => {
    const l = new THREE.Mesh(new THREE.CylinderGeometry(.015, .015, .12, 5), yel); l.position.set(0, .07, z); g.add(l);
    const e = new THREE.Mesh(new THREE.SphereGeometry(.016, 6, 4), std('#222')); e.position.set(.24, .48, z * 1.2); g.add(e);
  });
  g.add(body, tail, head, comb, wattle, beak);
  g.scale.setScalar(1.1);
  return g;
}

function chick(std) {
  const g = new THREE.Group(), yel = std('#ffd84a', { roughness: .9 }), org = std('#f29b2c');
  const body = new THREE.Mesh(new THREE.SphereGeometry(.08, 10, 8), yel); body.position.y = .09;
  const head = new THREE.Mesh(new THREE.SphereGeometry(.055, 10, 8), yel); head.position.set(.06, .17, 0);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(.015, .04, 4), org); beak.position.set(.12, .17, 0); beak.rotation.z = -Math.PI / 2;
  g.add(body, head, beak);
  return g;
}

function rgba(hex, a) {
  const c = new THREE.Color(hex);
  return `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${a})`;
}

let _spark;
function sparkTexture() {
  if (_spark) return _spark;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.2, 'rgba(255,255,255,.7)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  x.fillStyle = 'rgba(255,255,255,.9)';
  x.fillRect(31, 4, 2, 56); x.fillRect(4, 31, 56, 2);
  _spark = new THREE.CanvasTexture(c);
  return _spark;
}

const _radial = new Map();
function radialTexture(color, solid = 0) {
  const key = color + solid;
  if (_radial.has(key)) return _radial.get(key);
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, color); if (solid) g.addColorStop(solid, color); g.addColorStop(1, color.replace(/[\d.]+\)$/, '0)'));
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  _radial.set(key, t);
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
