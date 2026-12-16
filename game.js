// 御柱祭 3D — 山出し・木落し・川越し・建御柱
import * as THREE from './vendor/three.module.min.js';

// ================================================================ utils
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const DEG = Math.PI / 180;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];

// ================================================================ renderer
const app = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
app.appendChild(renderer.domElement);

const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 3000);
const hud = document.getElementById('hud');
const hc = hud.getContext('2d');
let VW = 1, VH = 1, HD = 1;
function resize() {
  VW = window.innerWidth; VH = window.innerHeight;
  renderer.setSize(VW, VH);
  camera.aspect = VW / VH;
  camera.fov = VW < VH ? 72 : 50;
  camera.updateProjectionMatrix();
  HD = Math.min(window.devicePixelRatio || 1, 2);
  hud.width = Math.round(VW * HD); hud.height = Math.round(VH * HD);
  hud.style.width = VW + 'px'; hud.style.height = VH + 'px';
}
window.addEventListener('resize', resize);
resize();

// ================================================================ textures
function canvasTex(w, h, draw, rx = 1, ry = 1) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return t;
}
function speckle(g, w, h, n, cols, sMin, sMax) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = pick(cols);
    const s = rand(sMin, sMax);
    g.fillRect(Math.random() * w, Math.random() * h, s, s);
  }
}
const TEX = {
  bark: canvasTex(256, 512, (g, w, h) => {
    g.fillStyle = '#5e4129'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 520; i++) {
      const x = Math.random() * w, c = Math.random();
      g.strokeStyle = c < .5 ? `rgba(40,25,14,${rand(.3, .8)})` : `rgba(140,110,80,${rand(.15, .45)})`;
      g.lineWidth = rand(.8, 3.2);
      g.beginPath(); let y = rand(-40, h); g.moveTo(x, y);
      const len = rand(30, 160), xx = x + rand(-4, 4);
      g.bezierCurveTo(x + rand(-3, 3), y + len * .33, xx + rand(-3, 3), y + len * .66, xx, y + len); g.stroke();
    }
    for (let i = 0; i < 7; i++) {
      const x = Math.random() * w, y = Math.random() * h;
      g.fillStyle = 'rgba(30,18,8,.8)'; g.beginPath(); g.ellipse(x, y, rand(4, 8), rand(8, 14), 0, 0, 7); g.fill();
      g.strokeStyle = 'rgba(150,110,70,.5)'; g.lineWidth = 2; g.stroke();
    }
  }, 4, 1),
  wood: canvasTex(256, 512, (g, w, h) => {
    g.fillStyle = '#e7cf9f'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) {
      g.strokeStyle = `rgba(${150 + rand(-20, 20)},${105 + rand(-20, 20)},60,${rand(.08, .3)})`; g.lineWidth = rand(.5, 2);
      const x = Math.random() * w; g.beginPath(); g.moveTo(x, 0);
      g.bezierCurveTo(x + rand(-8, 8), h * .3, x + rand(-8, 8), h * .7, x + rand(-6, 6), h); g.stroke();
    }
    for (let i = 0; i < 5; i++) { g.fillStyle = 'rgba(140,90,40,.55)'; g.beginPath(); g.ellipse(rand(0, w), rand(0, h), 4, 9, 0, 0, 7); g.fill(); }
  }, 3, 1),
  end: canvasTex(256, 256, (g, w) => {
    const r = w / 2; const gr = g.createRadialGradient(r, r, 4, r, r, r);
    gr.addColorStop(0, '#d9a86a'); gr.addColorStop(.85, '#e8c890'); gr.addColorStop(1, '#5a3a22');
    g.fillStyle = gr; g.fillRect(0, 0, w, w);
    for (let i = 4; i < r - 8; i += rand(3, 7)) { g.strokeStyle = `rgba(120,70,30,${rand(.2, .5)})`; g.lineWidth = rand(.6, 1.6); g.beginPath(); g.arc(r + rand(-1, 1), r + rand(-1, 1), i, 0, 7); g.stroke(); }
  }),
  grass: canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#5f7f3a'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 5000, ['#4f6f30', '#6f9046', '#587a36', '#7a9a50', '#4a6428'], 1, 3);
  }, 120, 120),
  dirt: canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#8a6a48'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 6000, ['#7a5c3c', '#9a7a56', '#6e5236', '#a88a64', '#5e452c'], 1, 3);
    speckle(g, w, h, 140, ['#b8a68c', '#8c8478', '#6a6258'], 3, 6);
  }, 3, 40),
  gravel: canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#b8b0a0'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 7000, ['#a8a090', '#cfc8b8', '#958d7e', '#ddd6c8', '#8a8274'], 1, 4);
  }, 40, 40),
  water: canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#3f7f99'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 160; i++) {
      g.strokeStyle = `rgba(220,240,255,${rand(.08, .35)})`; g.lineWidth = rand(1, 2.5);
      const x = Math.random() * w, y = Math.random() * h, l = rand(12, 50);
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l / 2, y + rand(-4, 4), x + l, y); g.stroke();
    }
  }, 30, 6),
  dot: canvasTex(64, 64, (g) => {
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.6, 'rgba(255,255,255,.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  }),
};
function bannerTex(text, bg = '#f6efe0', fg = '#7a1414') {
  return canvasTex(512, 128, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.strokeStyle = fg; g.lineWidth = 8; g.strokeRect(8, 8, w - 16, h - 16);
    g.fillStyle = fg; g.font = 'bold 76px "Hiragino Mincho ProN","Yu Mincho","Noto Serif JP",serif';
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 4);
  });
}

// ================================================================ geometry helpers
function mergeGeos(list) {
  const pos = [], nor = [];
  for (const g0 of list) {
    const g = g0.index ? g0.toNonIndexed() : g0;
    pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return out;
}
const FIR_GEO = (() => {
  const parts = [];
  const layers = [[2.4, 3.2, 2.6], [1.9, 2.8, 4.3], [1.4, 2.4, 5.9], [0.9, 2.0, 7.3]];
  for (const [r, h, y] of layers) { const c = new THREE.ConeGeometry(r, h, 8); c.translate(0, y, 0); parts.push(c); }
  return mergeGeos(parts);
})();
const TRUNK_GEO = new THREE.CylinderGeometry(0.22, 0.3, 3, 6).translate(0, 1.5, 0);

function forest(scene, positions) {
  const n = positions.length;
  const leaf = new THREE.InstancedMesh(FIR_GEO, new THREE.MeshLambertMaterial({ color: 0xffffff }), n);
  const trunk = new THREE.InstancedMesh(TRUNK_GEO, new THREE.MeshLambertMaterial({ color: 0x4a3220 }), n);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = V(), p = V(), c = new THREE.Color();
  positions.forEach(([x, y, z, sc], i) => {
    q.setFromAxisAngle(V(0, 1, 0), hash(i * 3.1) * 6.28);
    s.setScalar(sc); p.set(x, y, z); m.compose(p, q, s);
    leaf.setMatrixAt(i, m); trunk.setMatrixAt(i, m);
    c.setHSL(0.27 + hash(i) * 0.06, 0.45, 0.16 + hash(i * 7) * 0.08); leaf.setColorAt(i, c);
  });
  leaf.castShadow = true; trunk.castShadow = true;
  scene.add(leaf, trunk);
}
function mountains(scene, list) {
  const mat = new THREE.MeshLambertMaterial({ color: 0x6f86a0, flatShading: true });
  const snow = new THREE.MeshLambertMaterial({ color: 0xf4f7fb, flatShading: true });
  for (const [x, z, r, h] of list) {
    const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7, 1), mat); m.position.set(x, h / 2 - 2, z); m.rotation.y = hash(x) * 6;
    const s = new THREE.Mesh(new THREE.ConeGeometry(r * 0.26, h * 0.26, 7, 1), snow); s.position.set(0, h * 0.37 + 0.4, 0);
    m.add(s); scene.add(m);
  }
}
// terrain whose height depends only on z (slopes, river banks)
function terrain(scene, width, z0, z1, segZ, fy, tex, color = 0xffffff, rx, ry) {
  const g = new THREE.PlaneGeometry(width, z1 - z0, 8, segZ);
  g.rotateX(-Math.PI / 2);
  const pa = g.attributes.position;
  for (let i = 0; i < pa.count; i++) {
    const z = pa.getZ(i) + (z0 + z1) / 2;
    pa.setZ(i, z); pa.setY(i, fy(z, pa.getX(i)));
  }
  g.computeVertexNormals();
  const t = tex.clone(); t.needsUpdate = true; t.repeat.set(rx, ry);
  const mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: t, color }));
  mesh.receiveShadow = true; scene.add(mesh); return mesh;
}
function makeSky(top, bottom) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(top) }, bottom: { value: new THREE.Color(bottom) } },
    vertexShader: 'varying vec3 vP;void main(){vP=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader: 'uniform vec3 top;uniform vec3 bottom;varying vec3 vP;void main(){float h=clamp(vP.y*1.6+0.05,0.0,1.0);gl_FragColor=vec4(mix(bottom,top,h),1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 16), mat);
  m.frustumCulled = false; m.renderOrder = -1; return m;
}
function baseScene({ skyTop = '#5d9de0', skyBottom = '#e2eef6', fog = '#d3e3ee', near = 90, far = 700 } = {}) {
  const s = new THREE.Scene();
  s.fog = new THREE.Fog(fog, near, far);
  s.add(new THREE.HemisphereLight(0xdbeaff, 0x5a4a30, 1.15));
  const sun = new THREE.DirectionalLight(0xfff2dc, 2.1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera; sc.left = -45; sc.right = 45; sc.top = 45; sc.bottom = -45; sc.near = 1; sc.far = 260;
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
  s.add(sun, sun.target);
  s.userData.sun = sun;
  const sky = makeSky(skyTop, skyBottom); s.add(sky); s.userData.sky = sky;
  return s;
}
function aimSun(scene, focus) {
  const sun = scene.userData.sun;
  sun.position.set(focus.x + 60, focus.y + 110, focus.z - 40);
  sun.target.position.copy(focus);
}

// ================================================================ people (instanced)
const RIG = (() => {
  const O = () => new THREE.Object3D();
  const base = O(), hip = O(), up = O(), torso = O(), head = O(), aL = O(), aLm = O(), aR = O(), aRm = O(), hand = O(), lL = O(), lLm = O(), lR = O(), lRm = O();
  base.add(hip); hip.position.y = 0.8; hip.add(up);
  up.add(torso); torso.position.y = 0.3;
  up.add(head); head.position.y = 0.72;
  up.add(aL); aL.position.set(0.29, 0.52, 0); aL.add(aLm); aLm.position.y = -0.28;
  up.add(aR); aR.position.set(-0.29, 0.52, 0); aR.add(aRm); aRm.position.y = -0.28;
  aR.add(hand); hand.position.y = -0.58; hand.rotation.x = Math.PI;
  hip.add(lL); lL.position.x = 0.11; lL.add(lLm); lLm.position.y = -0.39;
  hip.add(lR); lR.position.x = -0.11; lR.add(lRm); lRm.position.y = -0.39;
  base.rotation.order = 'YXZ';
  return { base, hip, up, torso, head, aL, aLm, aR, aRm, hand, lL, lLm, lR, lRm };
})();
const GEO_P = {
  torso: new THREE.BoxGeometry(0.46, 0.58, 0.28),
  head: new THREE.SphereGeometry(0.13, 12, 9),
  hair: new THREE.SphereGeometry(0.137, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.45),
  band: new THREE.CylinderGeometry(0.139, 0.139, 0.05, 12, 1, true).translate(0, 0.03, 0),
  arm: new THREE.BoxGeometry(0.13, 0.6, 0.13),
  leg: new THREE.BoxGeometry(0.16, 0.78, 0.18),
};
const MAT_P = {
  cloth: new THREE.MeshLambertMaterial({ color: 0xffffff }),
  skin: new THREE.MeshLambertMaterial({ color: 0xe6be96 }),
  hair: new THREE.MeshLambertMaterial({ color: 0x1b1612 }),
  band: new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide }),
};
const HAPPI = ['#1f3f8c', '#b3242a', '#f2f0e8', '#e0b020', '#2d6b3a', '#5b2d7a', '#c8582a', '#203048'];
const PANTS = ['#1c2433', '#f0eee6', '#2a2a2a', '#3a3046'];
const CASUAL = ['#3c5a80', '#8a3a3a', '#d8d2c4', '#4f6a3a', '#6a5a8a', '#c09040', '#2f2f35', '#a07060', '#e0e0e0'];

class People {
  constructor(n, { shadow = true } = {}) {
    this.n = n;
    this.group = new THREE.Group();
    const mk = (geo, mat, colored) => {
      const m = new THREE.InstancedMesh(geo, mat, n);
      m.castShadow = shadow; m.frustumCulled = false;
      if (colored) for (let i = 0; i < n; i++) m.setColorAt(i, new THREE.Color(1, 1, 1));
      this.group.add(m); return m;
    };
    this.mTorso = mk(GEO_P.torso, MAT_P.cloth, true);
    this.mArmL = mk(GEO_P.arm, MAT_P.cloth, true);
    this.mArmR = mk(GEO_P.arm, MAT_P.cloth, true);
    this.mLegL = mk(GEO_P.leg, MAT_P.cloth, true);
    this.mLegR = mk(GEO_P.leg, MAT_P.cloth, true);
    this.mHead = mk(GEO_P.head, MAT_P.skin, false);
    this.mHair = mk(GEO_P.hair, MAT_P.hair, false);
    this.mBand = mk(GEO_P.band, MAT_P.band, false);
    this.ps = [];
    for (let i = 0; i < n; i++) {
      this.ps.push({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, lean: 0, pose: 'stand', ph: Math.random() * 6.28, s: 1, hidden: false, gohei: null });
    }
    this.zero = new THREE.Matrix4().makeScale(0, 0, 0);
  }
  color(i, top, legs) {
    const c = new THREE.Color(top);
    this.mTorso.setColorAt(i, c); this.mArmL.setColorAt(i, c); this.mArmR.setColorAt(i, c);
    const l = new THREE.Color(legs); this.mLegL.setColorAt(i, l); this.mLegR.setColorAt(i, l);
  }
  finishColors() { for (const m of [this.mTorso, this.mArmL, this.mArmR, this.mLegL, this.mLegR]) m.instanceColor.needsUpdate = true; }
  update() {
    const R = RIG;
    for (let i = 0; i < this.n; i++) {
      const p = this.ps[i];
      if (p.hidden) {
        for (const m of [this.mTorso, this.mArmL, this.mArmR, this.mLegL, this.mLegR, this.mHead, this.mHair, this.mBand]) m.setMatrixAt(i, this.zero);
        if (p.gohei) p.gohei.visible = false;
        continue;
      }
      R.base.position.set(p.x, p.y, p.z);
      R.base.rotation.set(p.pitch, p.yaw, p.roll);
      R.base.scale.setScalar(p.s);
      pose(p);
      R.base.updateMatrixWorld(true);
      this.mTorso.setMatrixAt(i, R.torso.matrixWorld);
      this.mHead.setMatrixAt(i, R.head.matrixWorld);
      this.mHair.setMatrixAt(i, R.head.matrixWorld);
      this.mBand.setMatrixAt(i, R.head.matrixWorld);
      this.mArmL.setMatrixAt(i, R.aLm.matrixWorld);
      this.mArmR.setMatrixAt(i, R.aRm.matrixWorld);
      this.mLegL.setMatrixAt(i, R.lLm.matrixWorld);
      this.mLegR.setMatrixAt(i, R.lRm.matrixWorld);
      if (p.gohei) { p.gohei.visible = true; p.gohei.matrix.copy(R.hand.matrixWorld); }
    }
    for (const m of [this.mTorso, this.mArmL, this.mArmR, this.mLegL, this.mLegR, this.mHead, this.mHair, this.mBand]) m.instanceMatrix.needsUpdate = true;
  }
}
function pose(p) {
  const R = RIG, ph = p.ph;
  let lean = 0, aLx = 0, aLz = 0.12, aRx = 0, aRz = -0.12, lLx = 0, lRx = 0, lLz = 0, lRz = 0, hipY = 0.8;
  switch (p.pose) {
    case 'pull': { const sw = Math.sin(ph); lean = 0.3; aLx = -0.8 + sw * 0.1; aRx = -0.8 - sw * 0.1; aLz = 0.05; aRz = -0.05; lLx = sw * 0.55; lRx = -sw * 0.55; hipY = 0.8 - Math.abs(Math.cos(ph)) * 0.04; break; }
    case 'brace': { lean = -0.35; aLx = -1.2; aRx = -1.2; lLx = -0.35; lRx = 0.25; break; }
    case 'up': { lean = -0.12; aLx = -2.95; aRx = -2.95; aLz = 0.3; aRz = -0.3; break; }
    case 'cheer': { const s = Math.sin(ph); aLx = -2.5 + s * 0.4; aRx = -2.5 - s * 0.4; aLz = 0.4; aRz = -0.4; break; }
    case 'wave': { aRx = -2.8; aRz = -0.2 + Math.sin(ph * 1.6) * 0.45; aLz = 0.2; break; }
    case 'sit': { hipY = 0.1; lLx = -0.55; lRx = -0.55; lLz = 0.95; lRz = -0.95; aLx = -0.5; aRx = -0.5; aLz = 0.55; aRz = -0.55; lean = 0.18; break; }
    case 'sitwave': { hipY = 0.1; lLx = -0.55; lRx = -0.55; lLz = 0.95; lRz = -0.95; aLx = -0.5; aLz = 0.55; aRx = -2.8; aRz = -0.2 + Math.sin(ph * 1.6) * 0.45; lean = 0.05; break; }
    case 'hold': { hipY = 0.1; lLx = -1.1; lRx = -1.1; lLz = 0.55; lRz = -0.55; aLx = -1.55; aRx = -1.55; aLz = 0.25; aRz = -0.25; lean = 0.25; break; }
    case 'swim': { lean = 1.3; aLx = -2.2 + Math.sin(ph) * 1.0; aRx = -2.2 - Math.sin(ph) * 1.0; lLx = Math.sin(ph * 2) * 0.3; lRx = -lLx; break; }
    case 'fall': { aLx = -2.4; aRx = -2.1; aLz = 1.1; aRz = -1.1; lLx = -0.7; lRx = 0.45; lLz = 0.3; lRz = -0.3; break; }
    default: break;
  }
  R.up.rotation.x = lean + (p.lean || 0);
  R.hip.position.y = hipY;
  R.aL.rotation.set(aLx, 0, aLz); R.aR.rotation.set(aRx, 0, aRz);
  R.lL.rotation.set(lLx, 0, lLz); R.lR.rotation.set(lRx, 0, lRz);
}
function makeGohei() {
  const g = new THREE.Group();
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 1.7, 6), new THREE.MeshLambertMaterial({ color: 0xd8c49a }));
  stick.position.y = 0.6; g.add(stick);
  const shape = new THREE.Shape();
  const zz = [[0, 0], [0.16, 0], [0.16, -0.14], [0.06, -0.14], [0.06, -0.3], [0.2, -0.3], [0.2, -0.46], [0.08, -0.46], [0.08, -0.62], [0.22, -0.62], [0.22, -0.8], [0.12, -0.8], [0.12, -0.64], [-0.02, -0.64], [-0.02, -0.48], [0.1, -0.48], [0.1, -0.32], [-0.04, -0.32], [-0.04, -0.16], [0, -0.16]];
  shape.moveTo(zz[0][0], zz[0][1]); for (const [x, y] of zz.slice(1)) shape.lineTo(x, y);
  const pg = new THREE.ShapeGeometry(shape);
  const pm = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide, emissive: 0x333333 });
  for (let k = 0; k < 4; k++) {
    const m = new THREE.Mesh(pg, pm); m.position.set(0, 1.42, 0); m.rotation.y = k * Math.PI / 2 + 0.3; m.scale.setScalar(1.6); g.add(m);
  }
  g.matrixAutoUpdate = false;
  return g;
}

// ================================================================ the log (御柱)
function makeLog({ len = 16, r = 0.55, kami = false, peeled = false, crown = false }) {
  const g = new THREE.Group();
  const bark = (peeled ? TEX.wood : TEX.bark).clone(); bark.needsUpdate = true; bark.repeat.set(peeled ? 3 : 4, len / 4);
  const side = new THREE.MeshLambertMaterial({ map: bark });
  const end = new THREE.MeshLambertMaterial({ map: TEX.end });
  // +Z = 元口 (thick base end, front while pulling)
  const geo = new THREE.CylinderGeometry(r, r * 0.8, len, 28, 10).rotateX(Math.PI / 2);
  const pa = geo.attributes.position;
  for (let i = 0; i < pa.count; i++) { // irregular trunk
    const x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i);
    const a = Math.atan2(y, x), k = 1 + 0.035 * Math.sin(a * 3 + z * 0.7) + 0.02 * Math.sin(z * 1.9);
    pa.setX(i, x * k); pa.setY(i, y * k);
  }
  geo.computeVertexNormals();
  const body = new THREE.Mesh(geo, [side, end, end]);
  body.castShadow = true; body.receiveShadow = true; g.add(body);
  if (crown) { // 冠落し: pointed top at the thin (-Z) end
    const c = new THREE.Mesh(new THREE.ConeGeometry(r * 0.8 * 1.02, 1.2, 4).rotateX(-Math.PI / 2).rotateZ(Math.PI / 4), new THREE.MeshLambertMaterial({ color: 0xe9d3a6 }));
    c.position.z = -len / 2 - 0.6; c.castShadow = true; g.add(c);
  }
  // rope bindings
  const ropeMat = new THREE.MeshLambertMaterial({ color: 0xcdb98a });
  for (const z of [len / 2 - 0.6, len / 2 - 1.1, -len / 2 + 0.7]) {
    const t = new THREE.Mesh(new THREE.TorusGeometry(r * 1.0, 0.07, 6, 24), ropeMat); t.position.z = z; g.add(t);
  }
  const anchors = { front: V(0, 0, len / 2 + 0.2), rear: V(0, 0, -len / 2 - 0.2), medo: [] };
  if (kami) { // めどでこ: V-shaped poles at front and rear
    const poleMat = new THREE.MeshLambertMaterial({ map: TEX.bark });
    const add = (a, b) => {
      const d = b.clone().sub(a); const L = d.length();
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, L, 10), poleMat);
      m.position.copy(a).add(b).multiplyScalar(0.5);
      m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize());
      m.castShadow = true; g.add(m);
      anchors.medo.push([a, b]);
    };
    const fz = len / 2 - 1.6, rz = -len / 2 + 1.6;
    add(V(0.3, r * 0.6, fz), V(1.9, r + 3.6, fz + 4.2));
    add(V(-0.3, r * 0.6, fz), V(-1.9, r + 3.6, fz + 4.2));
    add(V(0.3, r * 0.6, rz), V(1.7, r + 3.0, rz - 3.6));
    add(V(-0.3, r * 0.6, rz), V(-1.7, r + 3.0, rz - 3.6));
  }
  g.userData = { len, r, anchors };
  return g;
}
class Rope {
  constructor(scene, r = 0.07, color = 0xcbb48a) {
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshLambertMaterial({ color }));
    this.mesh.castShadow = true; this.mesh.frustumCulled = false; scene.add(this.mesh); this.r = r;
  }
  set(points) {
    const c = new THREE.CatmullRomCurve3(points);
    this.mesh.geometry.dispose();
    this.mesh.geometry = new THREE.TubeGeometry(c, Math.max(12, points.length * 8), this.r, 6, false);
  }
}
class Particles {
  constructor(scene, max, size, opacity = 1) {
    this.max = max; this.n = 0;
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3); this.life = new Float32Array(max); this.g = new Float32Array(max); this.drag = new Float32Array(max);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    this.geo = geo;
    this.pts = new THREE.Points(geo, new THREE.PointsMaterial({ size, map: TEX.dot, vertexColors: true, transparent: true, opacity, depthWrite: false }));
    this.pts.frustumCulled = false; scene.add(this.pts);
  }
  spawn(x, y, z, vx, vy, vz, life, color, g = 9.8, drag = 0) {
    if (this.n >= this.max) return;
    const i = this.n++, j = i * 3;
    this.pos[j] = x; this.pos[j + 1] = y; this.pos[j + 2] = z;
    this.vel[j] = vx; this.vel[j + 1] = vy; this.vel[j + 2] = vz;
    const c = color instanceof THREE.Color ? color : new THREE.Color(color);
    this.col[j] = c.r; this.col[j + 1] = c.g; this.col[j + 2] = c.b;
    this.life[i] = life; this.g[i] = g; this.drag[i] = drag;
  }
  update(dt) {
    for (let i = 0; i < this.n; i++) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        const last = --this.n;
        if (i !== last) {
          for (let k = 0; k < 3; k++) { this.pos[i * 3 + k] = this.pos[last * 3 + k]; this.vel[i * 3 + k] = this.vel[last * 3 + k]; this.col[i * 3 + k] = this.col[last * 3 + k]; }
          this.life[i] = this.life[last]; this.g[i] = this.g[last]; this.drag[i] = this.drag[last];
        }
        i--; continue;
      }
      const j = i * 3, d = Math.exp(-this.drag[i] * dt);
      this.vel[j + 1] -= this.g[i] * dt;
      this.vel[j] *= d; this.vel[j + 1] *= d; this.vel[j + 2] *= d;
      this.pos[j] += this.vel[j] * dt; this.pos[j + 1] += this.vel[j + 1] * dt; this.pos[j + 2] += this.vel[j + 2] * dt;
    }
    this.geo.setDrawRange(0, this.n);
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.color.needsUpdate = true;
  }
}
function fence(scene, x, z0, z1, fy) {
  const postMat = new THREE.MeshLambertMaterial({ color: 0x6b5038 });
  const pts = [];
  for (let z = z0; z <= z1; z += 4) {
    const y = fy(z);
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.1, 5), postMat); p.position.set(x, y + 0.55, z); scene.add(p);
    pts.push(V(x, y + 0.95, z));
  }
  if (pts.length > 1) { const r = new Rope(scene, 0.025, 0xe8e0c8); r.set(pts); }
}
function crowdAlong(ppl, start, list) { // list of {x,y,z,yaw}
  list.forEach((q, k) => {
    const i = start + k; if (i >= ppl.n) return;
    const p = ppl.ps[i]; Object.assign(p, q);
    p.pose = Math.random() < 0.15 ? 'wave' : 'stand';
    p.base = p.pose; p.s = rand(0.92, 1.06);
    ppl.color(i, pick(CASUAL), pick(['#2a2a33', '#3a3a48', '#5a4a3a', '#20283a']));
  });
}

// ================================================================ sound
const Snd = {
  ac: null, on: true, master: null, nbuf: null,
  unlock() {
    if (!this.ac) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      this.ac = new AC(); this.master = this.ac.createGain(); this.master.gain.value = this.on ? 0.7 : 0; this.master.connect(this.ac.destination);
      const len = this.ac.sampleRate; this.nbuf = this.ac.createBuffer(1, len, this.ac.sampleRate);
      const d = this.nbuf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ac.state === 'suspended') this.ac.resume();
  },
  toggle() { this.on = !this.on; if (this.master) this.master.gain.value = this.on ? 0.7 : 0; return this.on; },
  ok() { return this.ac && this.on && this.ac.state === 'running'; },
  noise(t, dur, freq, vol, type = 'bandpass', q = 1) {
    const s = this.ac.createBufferSource(); s.buffer = this.nbuf; s.loop = true;
    const f = this.ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = this.ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.02, dur / 4)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.master); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
    return g;
  },
  drum(vol = 1, when = 0) { // 太鼓
    if (!this.ok()) return; const t = this.ac.currentTime + when;
    const o = this.ac.createOscillator(), g = this.ac.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.28);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + 0.55);
    this.noise(t, 0.06, 1600, 0.25 * vol);
  },
  shout(vol = 1) { // 「ヨイサ！」 crowd shout
    if (!this.ok()) return; const t0 = this.ac.currentTime;
    const syl = [[0, 0.1, 1.0], [0.11, 0.09, 0.95], [0.21, 0.32, 1.15]];
    for (const [dt, dur, pm] of syl) {
      const t = t0 + dt;
      for (let k = 0; k < 6; k++) {
        const o = this.ac.createOscillator(); o.type = 'sawtooth';
        const f0 = rand(150, 290) * pm; o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(f0 * 0.85, t + dur);
        const f = this.ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = dt > 0.2 ? 750 : 1100; f.Q.value = 2.2;
        const g = this.ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05 * vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(f).connect(g).connect(this.master); o.start(t); o.stop(t + dur + 0.05);
      }
      this.noise(t, dur, 1800, 0.05 * vol);
    }
  },
  kiyari() { // 木遣り: high, melismatic solo voice
    if (!this.ok()) return; const t0 = this.ac.currentTime + 0.05;
    const notes = [[880, .25], [988, .5], [1175, .9], [988, .3], [880, .35], [988, .6], [784, .4], [880, 1.3]];
    const o = this.ac.createOscillator(); o.type = 'sawtooth';
    const o2 = this.ac.createOscillator(); o2.type = 'triangle';
    const lfo = this.ac.createOscillator(); lfo.frequency.value = 5.8; const lg = this.ac.createGain(); lg.gain.value = 14;
    lfo.connect(lg); lg.connect(o.frequency); lg.connect(o2.frequency);
    const f = this.ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2400; f.Q.value = 3;
    const g = this.ac.createGain(); g.gain.value = 0.0001;
    o.connect(f); o2.connect(f); f.connect(g).connect(this.master);
    let t = t0;
    for (const [hz, d] of notes) {
      o.frequency.setTargetAtTime(hz, t, 0.04); o2.frequency.setTargetAtTime(hz, t, 0.04);
      g.gain.setTargetAtTime(0.06, t, 0.03); g.gain.setTargetAtTime(0.035, t + d * 0.7, 0.05);
      t += d;
    }
    g.gain.setTargetAtTime(0.0001, t, 0.15);
    for (const x of [o, o2, lfo]) { x.start(t0); x.stop(t + 0.8); }
  },
  rappa() { // ラッパ隊 fanfare
    if (!this.ok()) return; let t = this.ac.currentTime + 0.05;
    const seq = [[392, .14], [523, .14], [659, .14], [784, .42], [659, .14], [784, .7]];
    for (const [hz, d] of seq) {
      for (const det of [-4, 4]) {
        const o = this.ac.createOscillator(); o.type = 'square'; o.frequency.value = hz; o.detune.value = det;
        const f = this.ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2200;
        const g = this.ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05, t + 0.02); g.gain.setValueAtTime(0.05, t + d - 0.04); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
        o.connect(f).connect(g).connect(this.master); o.start(t); o.stop(t + d + 0.02);
      }
      t += d + 0.02;
    }
  },
  cheer(vol = 1) { if (!this.ok()) return; const t = this.ac.currentTime; const g = this.noise(t, 2.2, 1300, 0.12 * vol, 'bandpass', 0.6); },
  splash() { if (!this.ok()) return; this.noise(this.ac.currentTime, 0.45, 900, 0.18, 'lowpass', 0.7); },
  thud() { if (!this.ok()) return; this.drum(0.6); this.noise(this.ac.currentTime, 0.3, 400, 0.15, 'lowpass'); },
  rumble(vol = 0.2) { if (!this.ok()) return; this.noise(this.ac.currentTime, 0.4, 120, vol, 'lowpass', 0.5); },
  creak() {
    if (!this.ok()) return; const t = this.ac.currentTime;
    const o = this.ac.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(70, t); o.frequency.linearRampToValueAtTime(95, t + 0.25);
    const f = this.ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 500; f.Q.value = 6;
    const g = this.ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.06, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    o.connect(f).connect(g).connect(this.master); o.start(t); o.stop(t + 0.35);
  },
  whistle() {
    if (!this.ok()) return; const t = this.ac.currentTime;
    const o = this.ac.createOscillator(); o.type = 'sine'; o.frequency.value = 2900;
    const g = this.ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.08, t + 0.02); g.gain.setValueAtTime(0.08, t + 0.35); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + 0.45);
  },
};

// ================================================================ input
const input = { down: { A: false, L: false, R: false }, hit: { A: false, L: false, R: false }, mode: 'A' };
const KEYMAP = { ' ': 'A', Enter: 'A', z: 'A', Z: 'A', ArrowUp: 'A', ArrowLeft: 'L', a: 'L', A: 'L', ArrowRight: 'R', d: 'R', D: 'R' };
const keyDown = { A: false, L: false, R: false };
const ptrs = new Map();
function refreshDown() {
  for (const k of ['A', 'L', 'R']) input.down[k] = keyDown[k];
  for (const z of ptrs.values()) input.down[z] = true;
}
window.addEventListener('keydown', (e) => {
  if (e.key === 'm' || e.key === 'M') { toggleMute(); return; }
  const k = KEYMAP[e.key]; if (!k) return;
  e.preventDefault(); Snd.unlock();
  if (cardVisible()) { if (!e.repeat) cardKey(k); return; }
  if (!e.repeat) input.hit[k] = true;
  keyDown[k] = true; refreshDown();
});
window.addEventListener('keyup', (e) => { const k = KEYMAP[e.key]; if (!k) return; keyDown[k] = false; refreshDown(); });
window.addEventListener('blur', () => { keyDown.A = keyDown.L = keyDown.R = false; ptrs.clear(); refreshDown(); });
const touch = document.getElementById('touch');
touch.addEventListener('pointerdown', (e) => {
  e.preventDefault(); Snd.unlock();
  const z = input.mode === 'LR' ? (e.clientX < VW / 2 ? 'L' : 'R') : 'A';
  ptrs.set(e.pointerId, z); input.hit[z] = true; refreshDown();
  try { touch.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
});
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) touch.addEventListener(ev, (e) => { ptrs.delete(e.pointerId); refreshDown(); });
touch.addEventListener('contextmenu', (e) => e.preventDefault());
const muteBtn = document.getElementById('mute');
function toggleMute() { Snd.unlock(); const on = Snd.toggle(); muteBtn.textContent = on ? '音 ON' : '音 OFF'; }
muteBtn.addEventListener('click', toggleMute);

// ================================================================ cards (DOM)
const card = document.getElementById('card');
let cardHandlers = {};
function showCard(html, handlers = {}) {
  card.innerHTML = html; card.classList.remove('hidden'); cardHandlers = handlers;
  card.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); Snd.unlock(); const h = cardHandlers[b.dataset.act]; if (h) h(b); }));
}
function hideCard() { card.classList.add('hidden'); cardHandlers = {}; }
function cardVisible() { return !card.classList.contains('hidden'); }
function cardKey(k) {
  if (k === 'A' && cardHandlers.go) cardHandlers.go();
  else if (k === 'L' && cardHandlers.left) cardHandlers.left();
  else if (k === 'R' && cardHandlers.right) cardHandlers.right();
}

// ================================================================ HUD helpers
const FONT_G = '"Hiragino Kaku Gothic ProN","Yu Gothic","Noto Sans JP","Meiryo",sans-serif';
const FONT_M = '"Hiragino Mincho ProN","Yu Mincho","YuMincho","Noto Serif JP",serif';
function txt(str, x, y, size, color = '#fff', align = 'center', font = FONT_G, strokeW = 4) {
  hc.font = `bold ${size}px ${font}`; hc.textAlign = align; hc.textBaseline = 'middle';
  if (strokeW) { hc.lineJoin = 'round'; hc.lineWidth = strokeW; hc.strokeStyle = 'rgba(20,10,5,.85)'; hc.strokeText(str, x, y); }
  hc.fillStyle = color; hc.fillText(str, x, y);
}
function rrect(x, y, w, h, r) { hc.beginPath(); hc.moveTo(x + r, y); hc.arcTo(x + w, y, x + w, y + h, r); hc.arcTo(x + w, y + h, x, y + h, r); hc.arcTo(x, y + h, x, y, r); hc.arcTo(x, y, x + w, y, r); hc.closePath(); }
function panel(x, y, w, h) { rrect(x, y, w, h, 10); hc.fillStyle = 'rgba(20,12,6,.55)'; hc.fill(); hc.strokeStyle = 'rgba(255,230,180,.35)'; hc.lineWidth = 1.5; hc.stroke(); }
function bar(x, y, w, h, f, color, bg = 'rgba(255,255,255,.18)') {
  rrect(x, y, w, h, h / 2); hc.fillStyle = bg; hc.fill();
  if (f > 0) { rrect(x, y, Math.max(h, w * clamp(f, 0, 1)), h, h / 2); hc.fillStyle = color; hc.fill(); }
}
const pops = [];
function popText(text, color = '#ffd34d', size = 40, y = 0.36) { pops.push({ text, color, size, t: 0, y }); }
function drawPops(dt) {
  for (let i = pops.length - 1; i >= 0; i--) {
    const p = pops[i]; p.t += dt;
    if (p.t > 0.9) { pops.splice(i, 1); continue; }
    const a = 1 - smooth(0.55, 0.9, p.t), sc = 1 + 0.4 * (1 - smooth(0, 0.15, p.t));
    hc.globalAlpha = a; txt(p.text, VW / 2, VH * p.y - p.t * 40, p.size * sc, p.color, 'center', FONT_M, 6); hc.globalAlpha = 1;
  }
}
function topBar(title, right) {
  const s = Math.min(1, VW / 700);
  panel(10, 10, 210 * s + 40, 44); txt(title, 24, 32, 22 * s + 4, '#ffe9b8', 'left', FONT_M, 0);
  if (right) txt(right, VW - 90, 32, 20, '#fff', 'right');
}
function hint(str, y = VH - 40) { txt(str, VW / 2, y, Math.min(20, VW / 26), '#fff'); }
function lrButtons(next) {
  const w = Math.min(130, VW * 0.28), h = 70, y = VH - h - 70;
  for (const [k, x, label] of [['L', 20, '←'], ['R', VW - 20 - w, '→']]) {
    rrect(x, y, w, h, 14);
    hc.fillStyle = input.down[k] ? 'rgba(255,210,120,.75)' : next === k ? 'rgba(255,255,255,.38)' : 'rgba(0,0,0,.35)'; hc.fill();
    hc.strokeStyle = next === k ? '#ffd34d' : 'rgba(255,255,255,.5)'; hc.lineWidth = next === k ? 4 : 2; hc.stroke();
    txt(label, x + w / 2, y + h / 2, 40, '#fff', 'center', FONT_G, 0);
  }
}

// ================================================================ game state
const game = { shrine: 'kami', results: [], order: [], idx: 0 };
const CALL = 'ヨイサ！';
const LYRICS = ['奥山の 大木 お願いだぁ〜', '氏子の皆様 お願いだぁ〜', '曳き出す御柱 お願いだぁ〜', '天下の大祭 お願いだぁ〜', '山の神様 お願いだぁ〜'];

class Stage {
  constructor() { this.phase = 'intro'; this.t = 0; this.pt = 0; this.scene = null; }
  init() {
    this.build();
    this.phase = 'intro'; this.t = 0;
    input.mode = 'A';
    const d = this.info();
    showCard(`<h2>${d.no}　${d.title}<span class="kana">${d.kana}</span></h2>${d.desc.map((p) => `<p>${p}</p>`).join('')}
      <div class="ctl">${d.ctl.join('<br>')}</div>
      <div class="row"><button data-act="go">はじめる</button></div>`, { go: () => this.begin() });
  }
  begin() { if (this.phase !== 'intro') return; hideCard(); this.phase = 'play'; this.pt = 0; Snd.rappa(); this.start(); }
  finish() {
    if (this.phase !== 'play') return;
    this.phase = 'result'; this.rt = 0; input.mode = 'A';
    const r = this.result(); r.score = Math.round(clamp(r.score, 0, 1000));
    game.results.push({ title: this.info().title, score: r.score });
    setTimeout(() => {
      if (cur !== this) return;
      showCard(`<h2>${r.head}</h2>${r.lines.map((l) => `<p>${l}</p>`).join('')}
        <div class="big">${r.score} 点</div>
        <div class="row"><button data-act="go">${game.idx + 1 < game.order.length ? '次の幕へ ▶' : '結果を見る ▶'}</button></div>`, { go: () => nextStage() });
    }, 1600);
  }
  update(dt) { this.t += dt; if (this.phase === 'play') this.pt += dt; this.tick(dt); }
  dispose() {
    if (!this.scene) return;
    const texKeep = new Set(Object.values(TEX));
    this.scene.traverse((o) => {
      if (o.geometry && !Object.values(GEO_P).includes(o.geometry) && o.geometry !== FIR_GEO && o.geometry !== TRUNK_GEO) o.geometry.dispose();
      if (o.material) for (const m of [].concat(o.material)) {
        if (Object.values(MAT_P).includes(m)) continue;
        if (m.map && !texKeep.has(m.map)) m.map.dispose();
        m.dispose();
      }
    });
  }
  cam(pos, look, k, dt) {
    camera.position.x = damp(camera.position.x, pos.x, k, dt); camera.position.y = damp(camera.position.y, pos.y, k, dt); camera.position.z = damp(camera.position.z, pos.z, k, dt);
    this._look = this._look || look.clone();
    this._look.x = damp(this._look.x, look.x, k, dt); this._look.y = damp(this._look.y, look.y, k, dt); this._look.z = damp(this._look.z, look.z, k, dt);
    camera.lookAt(this._look);
  }
  snapCam(pos, look) { camera.position.copy(pos); this._look = look.clone(); camera.lookAt(look); }
  hud() { }
}

// ---------------------------------------------------------------- 第一幕 山出し
class Yamadashi extends Stage {
  info() {
    return {
      no: '第一幕', title: '山出し', kana: 'やまだし',
      desc: ['奥山で伐り出した樅（もみ）の大木を、氏子たちが綱で曳いて里へと運び出す。',
        '木遣り（きやり）の声と太鼓に合わせ、皆で息をそろえて「ヨイサ！」と曳け。木落し坂まで曳き着ければ成功だ。'],
      ctl: ['<kbd>スペース</kbd> / 画面タップ：太鼓に合わせて「ヨイサ！」', '輪が重なった瞬間に押すと「最高！」 — 制限時間内に木落し坂へ'],
    };
  }
  build() {
    const kami = game.shrine === 'kami';
    const S = this.scene = baseScene({});
    this.goal = 170;
    terrain(S, 1400, -500, 900, 4, () => 0, TEX.grass, 0xffffff, 140, 140);
    const road = new THREE.Mesh(new THREE.PlaneGeometry(10, 380).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: (() => { const t = TEX.dirt.clone(); t.needsUpdate = true; t.repeat.set(2, 60); return t; })() }));
    road.position.set(0, 0.02, 150); road.receiveShadow = true; S.add(road);
    // forest
    const trees = [];
    for (let i = 0; i < 1100; i++) {
      const side = i % 2 ? 1 : -1, x = side * (15 + Math.pow(Math.random(), 1.5) * 160), z = rand(-120, 420);
      trees.push([x, 0, z, rand(1.4, 2.6)]);
    }
    for (let i = 0; i < 240; i++) { const a = rand(0, Math.PI * 2), d = rand(200, 380); trees.push([Math.cos(a) * d, 0, 160 + Math.sin(a) * d, rand(2, 3.2)]); }
    forest(S, trees);
    mountains(S, [[-160, 620, 170, 220], [40, 700, 210, 280], [230, 640, 160, 200], [-380, 450, 190, 180], [400, 420, 200, 210], [-420, -200, 200, 190], [380, -260, 220, 200], [0, -480, 260, 240]]);
    // spectators along the road
    const spec = this.spec = new People(560, { shadow: false });
    const list = [];
    for (let i = 0; i < 560; i++) {
      const side = i % 2 ? 1 : -1, row = (i >> 1) % 3, z = rand(-30, this.goal + 30);
      list.push({ x: side * (5.8 + row * 0.95 + rand(-0.2, 0.2)), y: 0, z, yaw: side > 0 ? -Math.PI / 2 : Math.PI / 2 });
    }
    crowdAlong(spec, 0, list); spec.finishColors(); S.add(spec.group);
    fence(S, 5.1, -30, this.goal + 30, () => 0); fence(S, -5.1, -30, this.goal + 30, () => 0);
    // goal gate with banner
    const gz = this.goal + 9, poleM = new THREE.MeshLambertMaterial({ map: TEX.bark });
    for (const x of [-4.6, 4.6]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 8, 10), poleM); p.position.set(x, 4, gz); p.castShadow = true; S.add(p); }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(11, 0.4, 0.4), poleM); beam.position.set(0, 7.6, gz); S.add(beam);
    const ban = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.5), new THREE.MeshLambertMaterial({ map: bannerTex('木落し坂'), side: THREE.DoubleSide })); ban.position.set(0, 6.4, gz); ban.rotation.y = Math.PI; S.add(ban);
    // convoy: log + riders + pullers + ropes (moves together)
    const cv = this.convoy = new THREE.Group(); S.add(cv);
    const log = this.log = makeLog({ kami }); log.position.y = log.userData.r; cv.add(log);
    const r = log.userData.r;
    const riders = this.riders = new People(12);
    let k = 0;
    const seat = (x, y, z, pose, yaw = 0) => { const p = riders.ps[k]; Object.assign(p, { x, y, z, pose, yaw }); riders.color(k, '#f2f0e8', '#1c2433'); k++; return p; };
    for (const z of [-5, -2.2, 0.6, 3.4]) seat(0, r * 2, z, 'sit');
    const leader = seat(0, r * 2, 6.6, 'wave'); leader.gohei = makeGohei(); cv.add(leader.gohei); riders.color(k - 1, '#b3242a', '#f0eee6');
    if (kami) {
      for (const [a, b] of log.userData.anchors.medo) {
        const ts = a.z > 0 ? [0.45, 0.82] : [0.7];
        for (const t of ts) { const q = a.clone().lerp(b, t); seat(q.x, q.y + r - 0.1, q.z, 'sit'); }
      }
    }
    for (; k < riders.n; k++) riders.ps[k].hidden = true;
    riders.finishColors(); cv.add(riders.group);
    // pullers: two ropes, files on both sides of each rope
    const N = 120, pull = this.pullers = new People(N); let j = 0;
    const districts = ['#1f3f8c', '#b3242a', '#e0b020', '#2d6b3a'];
    for (const rx of [-1.5, 1.5]) for (const off of [-0.45, 0.45]) for (let i = 0; i < 30; i++) {
      const p = pull.ps[j]; Object.assign(p, { x: rx + off, y: 0, z: 11 + i * 1.3 + rand(-0.2, 0.2), pose: 'pull', s: rand(0.93, 1.05) });
      pull.color(j, districts[Math.floor(i / 8) % 4], pick(PANTS)); j++;
    }
    pull.finishColors(); cv.add(pull.group);
    for (const sx of [-1, 1]) {
      const rope = new Rope(cv, 0.09);
      rope.set([V(sx * 0.2, 0.8, 8.2), V(sx * 0.8, 0.9, 9.6), V(sx * 1.5, 0.98, 11.5), V(sx * 1.5, 1.0, 30), V(sx * 1.5, 1.0, 50)]);
    }
    this.fx = new Particles(S, 400, 0.5, 0.7);
    // state
    Object.assign(this, { dist: 0, vel: 0, time: 55, clock: 0, P: 1, cur: 2.0, perfect: 0, good: 0, miss: 0, beats: 0, combo: 0, maxCombo: 0, cheer: 0, flash: 0, lyric: '', lyricT: 0, li: 0, cued: false, reached: false });
    this.snapCam(V(18, 9, -16), V(0, 1.5, 4));
  }
  start() { this.sing(); }
  sing() { this.lyric = LYRICS[this.li++ % LYRICS.length]; this.lyricT = 3.4; Snd.kiyari(); }
  judge(kind) {
    if (!this.cued) Snd.drum(1);
    this.beats++; this.cur += this.P; this.cued = false;
    if (kind === 'perfect') { this.vel += 2.7; this.perfect++; this.combo++; Snd.shout(1); popText('最高！', '#ffd34d', 46); this.cheer = 0.6; }
    else if (kind === 'good') { this.vel += 1.7; this.good++; this.combo++; Snd.shout(0.7); popText('良し', '#a6f0a0', 40); this.cheer = 0.4; }
    else { this.miss++; this.combo = 0; popText('ずれた…', '#e8a0a0', 32); }
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    if (this.beats % 8 === 0) this.sing();
  }
  tick(dt) {
    // physics
    this.vel *= Math.exp(-0.6 * dt); this.dist += this.vel * dt;
    this.convoy.position.z = this.dist;
    this.cheer = Math.max(0, this.cheer - dt); this.flash = Math.max(0, this.flash - dt); this.lyricT -= dt;
    if (this.phase === 'play') {
      this.clock += dt; this.time -= dt;
      this.P = lerp(1.0, 0.8, clamp(this.dist / this.goal, 0, 1));
      if (!this.cued && this.clock >= this.cur) { this.cued = true; Snd.drum(1); this.flash = 0.15; }
      if (input.hit.A) {
        const d = this.clock - this.cur, ad = Math.abs(d);
        if (ad <= 0.09) this.judge('perfect');
        else if (ad <= 0.2) this.judge('good');
        else if (d > -this.P * 0.5) { popText(d < 0 ? 'はやい' : 'おそい', '#ddd', 28); this.vel *= 0.85; this.combo = 0; }
      }
      if (this.clock > this.cur + 0.2) this.judge('miss');
      if (this.dist >= this.goal) { this.reached = true; Snd.cheer(1.2); Snd.rappa(); popText('木落し坂に到着！', '#ffd34d', 44); this.finish(); }
      else if (this.time <= 0) { this.time = 0; Snd.whistle(); popText('時間切れ', '#fff', 40); this.finish(); }
    }
    // animate people
    const step = this.vel * dt * 2.6;
    for (const p of this.pullers.ps) { p.ph += step + (this.phase === 'play' ? 0 : dt * 0.3); p.lean = this.cheer > 0.3 ? 0.15 : 0; }
    this.pullers.update();
    const bounce = Math.sin(this.t * 7) * Math.min(1, this.vel) * 0.03;
    this.log.rotation.z = Math.sin(this.dist * 0.9) * 0.012; this.log.position.y = this.log.userData.r + Math.abs(bounce);
    this.riders.ps.forEach((p) => { p.ph += dt * 3; if (p.pose === 'sit' || p.pose === 'sitwave') p.pose = this.cheer > 0.2 ? 'sitwave' : 'sit'; });
    this.riders.update();
    const sp = this.spec.ps;
    for (let i = 0; i < sp.length; i++) {
      const p = sp[i], near = Math.abs(p.z - this.dist) < 40;
      p.pose = near && this.cheer > 0 ? 'cheer' : p.base; p.ph += dt * 6;
    }
    this.spec.update();
    if (this.vel > 0.6) for (let i = 0; i < 2; i++) this.fx.spawn(rand(-0.6, 0.6), 0.2, this.dist - 8, rand(-1, 1), rand(0.5, 1.5), rand(-1, 0), 1.4, '#b8a07c', -0.3, 1);
    this.fx.update(dt);
    // camera
    const L = this.dist;
    if (this.phase === 'intro') { const a = this.t * 0.15; this.cam(V(Math.cos(a) * 20, 8, L + 2 + Math.sin(a) * 20), V(0, 1.5, L + 4), 2, dt); }
    else this.cam(V(9.5, 6.5, L - 11), V(0, 1.6, L + 7), 3, dt);
    aimSun(this.scene, V(0, 0, L + 8));
  }
  hud(dt) {
    topBar('第一幕　山出し', `残り ${Math.ceil(this.time)} 秒`);
    const w = Math.min(420, VW - 40), x = (VW - w) / 2;
    panel(x - 10, 62, w + 20, 34);
    bar(x, 72, w, 14, this.dist / this.goal, '#e8b64c');
    txt(`${Math.floor(this.dist)} / ${this.goal} m`, x + w / 2, 79, 13, '#fff', 'center', FONT_G, 3);
    if (this.phase === 'play') {
      const cx = VW / 2, cy = Math.min(190, VH * 0.3), R0 = 38;
      const f = clamp((this.cur - this.clock) / this.P, 0, 1);
      hc.beginPath(); hc.arc(cx, cy, R0, 0, 7); hc.fillStyle = this.flash > 0 ? 'rgba(255,210,80,.85)' : 'rgba(140,20,20,.7)'; hc.fill();
      hc.lineWidth = 4; hc.strokeStyle = '#ffe6b0'; hc.stroke();
      txt(CALL, cx, cy, 17, '#fff', 'center', FONT_M, 0);
      hc.beginPath(); hc.arc(cx, cy, R0 + 110 * f, 0, 7); hc.lineWidth = 5; hc.strokeStyle = `rgba(255,230,160,${0.25 + 0.75 * (1 - f)})`; hc.stroke();
      if (this.combo >= 3) txt(`${this.combo} 連続！`, cx, cy + R0 + 26, 20, '#ffd34d');
      hint('太鼓の輪が重なる瞬間に スペース / タップ');
    }
    if (this.lyricT > 0) {
      const a = Math.min(1, this.lyricT);
      hc.globalAlpha = a; panel(16, 66, Math.min(330, VW * 0.6), 56);
      txt('木遣り', 30, 82, 13, '#ffd34d', 'left', FONT_G, 0);
      txt('♪ ' + this.lyric, 30, 104, Math.min(19, VW / 24), '#fff', 'left', FONT_M, 0); hc.globalAlpha = 1;
    }
  }
  result() {
    const reached = this.reached, acc = (this.perfect + this.good * 0.5) / Math.max(1, this.beats);
    const score = (reached ? 550 : 550 * this.dist / this.goal) + 300 * acc + (reached ? Math.min(150, this.time * 10) : 0);
    return {
      head: reached ? '山出し　見事！' : '山出し　時間切れ', score,
      lines: [`曳いた距離：${Math.floor(Math.min(this.dist, this.goal))} m（残り時間 ${Math.ceil(this.time)} 秒）`, `最高 ${this.perfect}　良し ${this.good}　ずれ ${this.miss}　最大 ${this.maxCombo} 連続`],
    };
  }
}

// ---------------------------------------------------------------- 第二幕 木落し
class Kiotoshi extends Stage {
  info() {
    const kami = game.shrine === 'kami';
    return {
      no: '第二幕', title: '木落し', kana: 'きおとし',
      desc: [kami ? '上社の木落し。めどでこに男たちがまたがり、御柱とともに坂を一気に下る。'
        : '下社・木落し坂。最大斜度35度ともいわれる急坂を、御柱に乗った男たちが滑り降りる、祭り最大の見せ場。',
        '坂の上で御柱を押し出し、滑走中は体勢を保て。崩れると乗り手が振り落とされる。'],
      ctl: ['① <kbd>スペース</kbd> / タップ 連打：御柱を坂へ押し出す', '② <kbd>←</kbd><kbd>→</kbd> / 画面の左右タップ：傾きと逆に体重をかけて体勢を保つ'],
    };
  }
  build() {
    const kami = game.shrine === 'kami';
    const a = this.a = (kami ? 27 : 34) * DEG, L = this.L = kami ? 60 : 95;
    const H = this.H = L * Math.sin(a), zEnd = this.zEnd = L * Math.cos(a);
    const gy = this.gy = (z) => (z < 0 ? H : z < zEnd ? H - z * Math.tan(a) : 0);
    const S = this.scene = baseScene({ near: 120, far: 800 });
    terrain(S, 420, -260, 420, 680, (z) => gy(z), TEX.grass, 0xffffff, 60, 100);
    terrain(S, 13, -30, zEnd + 60, 360, (z) => gy(z) + 0.06, TEX.dirt, 0xffffff, 2, 30);
    const trees = [];
    for (let i = 0; i < 900; i++) { const s = i % 2 ? 1 : -1, x = s * (34 + Math.pow(Math.random(), 1.4) * 170), z = rand(-240, 400); trees.push([x, gy(z), z, rand(1.5, 2.8)]); }
    for (let i = 0; i < 160; i++) { const x = rand(-180, 180), z = rand(-240, -45); if (Math.abs(x) > 20) trees.push([x, H, z, rand(1.6, 2.8)]); }
    forest(S, trees);
    mountains(S, [[-200, 700, 200, 240], [60, 760, 220, 300], [300, 640, 170, 210], [-500, 300, 210, 200], [520, 250, 210, 220]]);
    fence(S, 7, -20, zEnd + 40, gy); fence(S, -7, -20, zEnd + 40, gy);
    // spectators on both banks along the slope
    const spec = this.spec = new People(760, { shadow: false }); const list = [];
    for (let i = 0; i < 760; i++) {
      const s = i % 2 ? 1 : -1, x = s * (8 + Math.pow(Math.random(), 1.2) * 20), z = rand(-25, zEnd + 45);
      list.push({ x, y: gy(z), z, yaw: s > 0 ? -Math.PI / 2 + rand(-0.4, 0.4) : Math.PI / 2 + rand(-0.4, 0.4) });
    }
    crowdAlong(spec, 0, list); spec.finishColors(); S.add(spec.group);
    // log + riders
    const lg = this.logG = new THREE.Group(); S.add(lg);
    const log = this.log = makeLog({ kami }); lg.add(log);
    const r = log.userData.r;
    const riders = this.riders = new People(10); let k = 0;
    this.seats = [];
    const seat = (x, y, z, pose) => { const p = riders.ps[k]; Object.assign(p, { x, y, z, pose }); riders.color(k, pick(['#f2f0e8', '#1f3f8c', '#b3242a']), '#1c2433'); this.seats.push(k); k++; return p; };
    const tops = kami ? [-5, -2, 1, 4] : [-6.4, -4.6, -2.8, -1, 0.8, 2.6, 4.4, 6.2];
    for (const z of tops) seat(0, r, z, 'sit');
    if (kami) for (const [aa, bb] of log.userData.anchors.medo) { if (aa.z > 0) for (const t of [0.5, 0.85]) { const q = aa.clone().lerp(bb, t); seat(q.x, q.y - 0.1, q.z, 'sit'); } }
    for (let i = k; i < riders.n; i++) riders.ps[i].hidden = true;
    riders.finishColors(); lg.add(riders.group);
    this.total = this.seats.length; this.alive = this.total;
    const leader = riders.ps[this.seats[this.seats.length - 1]]; leader.gohei = makeGohei(); lg.add(leader.gohei); leader.pose = 'sitwave';
    this.fallen = new People(10); this.fallen.ps.forEach((p) => (p.hidden = true)); S.add(this.fallen.group); this.fallData = [];
    // pullers at bottom and rear holders on top
    const pull = this.pullers = new People(80); let j = 0;
    for (const rx of [-1.6, 1.6]) for (const off of [-0.45, 0.45]) for (let i = 0; i < 20; i++) {
      const p = pull.ps[j]; Object.assign(p, { x: rx + off, y: 0, z: zEnd + 12 + i * 1.4, pose: 'pull' }); pull.color(j, ['#1f3f8c', '#b3242a', '#2d6b3a'][i % 3], pick(PANTS)); j++;
    }
    pull.finishColors(); S.add(pull.group);
    const hold = this.holders = new People(24); j = 0;
    for (const rx of [-1.4, 1.4]) for (let i = 0; i < 12; i++) { const p = hold.ps[j]; Object.assign(p, { x: rx + (i % 2 ? 0.45 : -0.45), y: H, z: -16 - i * 1.3, pose: 'brace' }); hold.color(j, '#e0b020', '#1c2433'); j++; }
    hold.finishColors(); S.add(hold.group);
    this.ropes = [new Rope(S, 0.08), new Rope(S, 0.08), new Rope(S, 0.07), new Rope(S, 0.07)];
    this.fx = new Particles(S, 900, 0.7, 0.75);
    Object.assign(this, { s: -6.5, v: 0, push: 0, b: 0, bv: 0, bumpT: 0.6, danger: 0, sub: 'push', endT: 0, cheer: 0, pushTime: 0 });
    this.placeLog(0);
    this.snapCam(V(24, H + 8, -16), V(0, H - 2, 2));
  }
  path(s) { // center point of log bottom contact along the course and pitch
    const a = this.a, H = this.H, L = this.L, r = this.log.userData.r;
    const top = V(0, H + r, s), slope = V(0, H - s * Math.sin(a) + r * Math.cos(a), s * Math.cos(a) + r * Math.sin(a)), flat = V(0, r, this.zEnd + (s - L));
    const k1 = smooth(-2.5, 2.5, s), k2 = smooth(L - 3, L + 3, s);
    const p = top.lerp(slope, k1).lerp(flat, k2);
    const pitch = a * k1 * (1 - k2);
    return { p, pitch };
  }
  placeLog() {
    const { p, pitch } = this.path(this.s);
    this.logG.position.copy(p); this.logG.rotation.set(pitch, 0, this.b * 0.12);
    this.logG.updateMatrixWorld(true);
  }
  start() { Snd.kiyari(); popText('押し出せ！', '#ffd34d', 46); }
  dropRider() {
    const alive = this.seats.filter((i) => !this.riders.ps[i].hidden);
    if (!alive.length) return;
    const i = alive[alive.length > 1 ? (Math.random() * (alive.length - 1)) | 0 : 0];
    const p = this.riders.ps[i]; p.hidden = true; this.alive--;
    const w = this.logG.localToWorld(V(p.x, p.y + 0.6, p.z));
    const f = this.fallen.ps[this.fallData.length]; if (!f) return;
    Object.assign(f, { hidden: false, x: w.x, y: w.y, z: w.z, pose: 'fall' });
    this.fallen.color(this.fallData.length, '#f2f0e8', '#1c2433'); this.fallen.finishColors();
    const fwd = V(0, -Math.sin(this.path(this.s).pitch), Math.cos(this.path(this.s).pitch)).multiplyScalar(this.v * 0.7);
    this.fallData.push({ p: f, v: V(Math.sign(this.b || 1) * rand(2.5, 4), rand(2, 4), 0).add(fwd), spin: V(rand(-4, 4), rand(-2, 2), rand(-6, 6)), rest: false });
    Snd.thud(); Snd.cheer(0.8); popText('振り落とされた！', '#ff9a8a', 34, 0.3);
  }
  tick(dt) {
    const play = this.phase === 'play';
    this.cheer = Math.max(0, this.cheer - dt);
    if (play && this.sub === 'push') {
      input.mode = 'A'; this.pushTime += dt;
      if (input.hit.A) { this.s += 0.42; Snd.shout(0.8); Snd.creak(); this.cheer = 0.3; for (let i = 0; i < 6; i++) this.fx.spawn(rand(-1, 1), this.H + 0.2, this.s + 8, rand(-1, 1), rand(0.5, 1.5), rand(0, 2), 1, '#a08060', 3, 1); }
      this.s = Math.max(-7, this.s - 0.22 * dt);
      if (this.s >= 0) { this.sub = 'slide'; this.v = 1.5; Snd.cheer(1.4); Snd.rumble(0.4); popText('木落し！', '#ffd34d', 54); input.mode = 'LR'; }
    } else if (this.sub === 'slide') {
      if (play) input.mode = 'LR';
      const onSlope = this.s < this.L;
      if (onSlope) this.v = Math.min(this.v + (this.a > 30 * DEG ? 3.0 : 2.4) * dt, 17);
      else this.v = Math.max(0, this.v - 7 * dt);
      this.s += this.v * dt;
      // balance (unstable inverted pendulum + bumps)
      if (onSlope && this.alive > 0) {
        this.bumpT -= dt;
        if (this.bumpT <= 0) { this.bumpT = rand(0.4, 0.9); this.bv += rand(-1, 1) * (0.35 + this.v * 0.035); Snd.rumble(0.15); }
        this.bv += this.b * 1.6 * dt;
        if (play) { if (input.down.L) this.bv -= 4.2 * dt; if (input.down.R) this.bv += 4.2 * dt; }
      } else { this.bv += -this.b * 4 * dt; }
      this.bv *= Math.exp(-1.2 * dt); this.b += this.bv * dt;
      if (Math.abs(this.b) > 1) { this.b = Math.sign(this.b); this.bv *= -0.3; this.danger += 0.25; }
      if (Math.abs(this.b) > 0.68 && onSlope) { this.danger += dt; if (this.danger > 0.7) { this.danger = 0; this.dropRider(); } } else this.danger = Math.max(0, this.danger - dt * 0.5);
      if (this.v > 2) for (let i = 0; i < 3; i++) { const w = this.logG.localToWorld(V(rand(-0.6, 0.6), -0.4, rand(-8, 8))); this.fx.spawn(w.x, w.y, w.z, rand(-2, 2), rand(1, 3), rand(-1, 1), 1.6, '#a88a64', 2, 0.8); }
      if (!onSlope && this.v <= 0.05) { this.endT += dt; if (this.endT > 0.8 && play) { Snd.cheer(1.5); Snd.rappa(); popText('見事！', '#ffd34d', 54); this.finish(); } }
    }
    this.placeLog();
    // riders lean with balance
    for (const i of this.seats) { const p = this.riders.ps[i]; p.roll = -this.b * 0.5; p.ph += dt * 4; }
    this.riders.update();
    // fallen riders physics
    for (const f of this.fallData) {
      const p = f.p; if (f.rest) continue;
      f.v.y -= 9.8 * dt; p.x += f.v.x * dt; p.y += f.v.y * dt; p.z += f.v.z * dt;
      p.pitch += f.spin.x * dt; p.roll += f.spin.z * dt;
      const g = this.gy(p.z);
      if (p.y <= g) { p.y = g; f.v.multiplyScalar(0.55); f.v.y = Math.abs(f.v.y) * 0.2; f.spin.multiplyScalar(0.5); if (f.v.length() < 0.6) { f.rest = true; p.pitch = -Math.PI / 2; p.roll = 0; p.y = g + 0.15; } }
    }
    this.fallen.update();
    for (const p of this.pullers.ps) p.ph += (this.sub === 'slide' ? 4 : 0.6) * dt;
    this.pullers.update(); this.holders.update();
    const sp = this.spec.ps, lz = this.logG.position.z;
    for (const p of sp) { p.pose = (this.sub === 'slide' && Math.abs(p.z - lz) < 30) || this.cheer > 0 ? 'cheer' : p.base; p.ph += dt * 7; }
    this.spec.update();
    // ropes
    const fr = this.logG.localToWorld(this.log.userData.anchors.front.clone()), rr = this.logG.localToWorld(this.log.userData.anchors.rear.clone());
    for (let k = 0; k < 2; k++) {
      const sx = k ? 1 : -1, pts = [fr.clone().add(V(sx * 0.2, 0, 0))];
      const zt = this.zEnd + 12;
      for (let i = 1; i <= 6; i++) { const z = lerp(fr.z, zt, i / 6); pts.push(V(sx * lerp(0.3, 1.6, i / 6), this.gy(z) + lerp(0.6, 1, i / 6), z)); }
      if (fr.z > zt - 1) { pts.length = 1; pts.push(V(sx * 1.6, 1, fr.z + 3)); }
      this.ropes[k].set(pts);
      const pts2 = [rr.clone().add(V(sx * 0.2, 0, 0))];
      const ht = V(sx * 1.4, this.H + 1, -16);
      if (this.sub === 'push') { pts2.push(V(sx * 0.8, this.H + 0.8, lerp(rr.z, ht.z, 0.5)), ht); }
      else { const slack = rr.clone().lerp(ht, 0.5); slack.y = Math.max(this.gy(slack.z), this.H) + 0.2; pts2.push(slack, ht); }
      this.ropes[k + 2].set(pts2);
    }
    this.fx.update(dt);
    // camera
    const lp = this.logG.position;
    if (this.phase === 'intro') { const an = this.t * 0.12; this.cam(V(Math.cos(an) * 26, this.H + 10, -6 + Math.sin(an) * 26), V(0, this.H - 3, 6), 2, dt); }
    else if (this.sub === 'push') this.cam(V(16, this.H + 6, -14), V(0, this.H - 2, 4), 2, dt);
    else { const cz = lp.z - 12; this.cam(V(lp.x + 4.5, Math.max(lp.y, this.gy(cz)) + 6.5, cz), V(lp.x, lp.y - 1, lp.z + 8), 4, dt); }
    aimSun(this.scene, lp);
  }
  hud() {
    topBar('第二幕　木落し', `乗り手 ${this.alive} / ${this.total}`);
    if (this.phase !== 'play') return;
    if (this.sub === 'push') {
      const w = Math.min(360, VW - 60), x = (VW - w) / 2, y = Math.min(190, VH * 0.3);
      panel(x - 12, y - 36, w + 24, 64); txt('押し出し', VW / 2, y - 18, 16, '#ffe9b8');
      bar(x, y, w, 16, (this.s + 7) / 7, '#e8b64c');
      hint('スペース / タップ を連打して御柱を坂へ押し出せ！');
    } else if (this.s < this.L) {
      const w = Math.min(420, VW - 60), x = (VW - w) / 2, y = VH - 190;
      panel(x - 14, y - 34, w + 28, 70); txt('体勢', VW / 2, y - 18, 15, '#ffe9b8', 'center', FONT_G, 0);
      rrect(x, y, w, 18, 9); hc.fillStyle = 'rgba(255,255,255,.15)'; hc.fill();
      hc.fillStyle = 'rgba(220,60,40,.55)'; hc.fillRect(x, y, w * 0.16, 18); hc.fillRect(x + w * 0.84, y, w * 0.16, 18);
      hc.fillStyle = 'rgba(120,220,120,.4)'; hc.fillRect(x + w * 0.35, y, w * 0.3, 18);
      const mx = x + w / 2 + this.b * w / 2;
      hc.beginPath(); hc.arc(mx, y + 9, 13, 0, 7); hc.fillStyle = Math.abs(this.b) > 0.68 ? '#ff6a50' : '#ffd34d'; hc.fill(); hc.strokeStyle = '#000'; hc.lineWidth = 2; hc.stroke();
      lrButtons(this.b > 0.15 ? 'L' : this.b < -0.15 ? 'R' : null);
      hint('傾きと逆の ← / → で体勢を立て直せ', 150);
      const pct = clamp(this.s / this.L, 0, 1); txt(`${Math.floor(pct * this.L)} / ${this.L} m`, VW / 2, 124, 16);
    }
  }
  result() {
    const pushBonus = 150 * clamp(1 - (this.pushTime - 3) / 8, 0, 1);
    const score = 700 * this.alive / this.total + pushBonus + (this.alive === this.total ? 150 : 0);
    return { head: this.alive === this.total ? '木落し　全員乗り切った！' : '木落し　坂を下りきった', score, lines: [`乗り切った乗り手：${this.alive} / ${this.total} 人`, `押し出しまで ${this.pushTime.toFixed(1)} 秒`] };
  }
}

// ---------------------------------------------------------------- 第三幕 川越し（上社）
class Kawagoshi extends Stage {
  info() {
    return {
      no: '第三幕', title: '川越し', kana: 'かわごし',
      desc: ['上社ならではの見せ場。雪解け水で冷たい宮川へ御柱を曳き入れ、向こう岸へ渡す。', '流れに押されながらも、対岸の曳き子たちと力を合わせて一気に曳き上げろ。'],
      ctl: ['<kbd>←</kbd><kbd>→</kbd> を交互に連打 / 画面の左右を交互にタップ：綱を曳く', '同じ側の連打は力が出ない。流されすぎると減点'],
    };
  }
  build() {
    const S = this.scene = baseScene({ near: 100, far: 700 });
    const gy = this.gy = (z) => (z < -1 ? 0 : z < 3 ? lerp(0, -1.8, smooth(-1, 3, z)) : z < 25 ? -1.8 : z < 30 ? lerp(-1.8, 0, smooth(25, 30, z)) : 0);
    this.wy = -0.45;
    terrain(S, 700, -220, 330, 220, (z) => gy(z), TEX.grass, 0xffffff, 100, 80);
    terrain(S, 700, -1, 31, 64, (z) => gy(z) + 0.02, TEX.gravel, 0xb0a890, 100, 6);
    const wt = TEX.water.clone(); wt.needsUpdate = true; wt.repeat.set(40, 4); this.wt = wt;
    const water = new THREE.Mesh(new THREE.PlaneGeometry(700, 29).rotateX(-Math.PI / 2), new THREE.MeshPhongMaterial({ map: wt, color: 0x9fd0e6, transparent: true, opacity: 0.82, shininess: 80, specular: 0x88aacc }));
    water.position.set(0, this.wy, 14); S.add(water);
    const trees = [];
    for (let i = 0; i < 900; i++) { const x = rand(-300, 300), z = Math.random() < 0.5 ? rand(-200, -14) : rand(44, 300); if (Math.abs(x) > 12) trees.push([x, 0, z, rand(1.4, 2.6)]); }
    forest(S, trees);
    mountains(S, [[-200, 500, 200, 240], [80, 560, 230, 290], [320, 480, 170, 200], [-260, -300, 220, 220], [260, -320, 200, 210]]);
    const spec = this.spec = new People(500, { shadow: false }); const list = [];
    for (let i = 0; i < 500; i++) {
      const bank = i % 2, x = rand(-70, 70); if (Math.abs(x) < 8) continue;
      const z = bank ? rand(31, 38) : rand(-9, -2);
      list.push({ x, y: 0, z, yaw: bank ? Math.PI + rand(-.3, .3) : rand(-.3, .3) });
    }
    crowdAlong(spec, 0, list); for (let i = list.length; i < spec.n; i++) spec.ps[i].hidden = true; spec.finishColors(); S.add(spec.group);
    const lg = this.logG = new THREE.Group(); S.add(lg);
    const log = this.log = makeLog({ kami: true }); lg.add(log);
    const r = log.userData.r;
    const riders = this.riders = new People(9); let k = 0;
    for (const z of [-5, -2, 1, 4]) { Object.assign(riders.ps[k], { x: 0, y: r, z, pose: 'sit' }); riders.color(k, '#f2f0e8', '#1c2433'); k++; }
    for (const [aa, bb] of log.userData.anchors.medo) { const q = aa.clone().lerp(bb, 0.7); Object.assign(riders.ps[k], { x: q.x, y: q.y - 0.1, z: q.z, pose: 'sitwave' }); riders.color(k, '#b3242a', '#f0eee6'); k++; }
    const leader = riders.ps[0]; leader.pose = 'sitwave'; leader.gohei = makeGohei(); lg.add(leader.gohei);
    for (; k < riders.n; k++) riders.ps[k].hidden = true;
    riders.finishColors(); lg.add(riders.group);
    // swimmers around the log
    const sw = this.swim = new People(14); this.swimOff = [];
    for (let i = 0; i < sw.n; i++) { this.swimOff.push([(i % 2 ? 1 : -1) * rand(1.3, 3), rand(-7, 9)]); sw.ps[i].pose = 'swim'; sw.color(i, pick(['#f2f0e8', '#1f3f8c', '#b3242a']), '#1c2433'); }
    sw.finishColors(); S.add(sw.group);
    // pullers on the far bank (move back as they pull)
    const pg = this.pullG = new THREE.Group(); S.add(pg);
    const pull = this.pullers = new People(96); let j = 0;
    for (const rx of [-1.5, 1.5]) for (const off of [-0.45, 0.45]) for (let i = 0; i < 24; i++) { Object.assign(pull.ps[j], { x: rx + off, y: 0, z: i * 1.3, pose: 'pull' }); pull.color(j, ['#1f3f8c', '#b3242a', '#e0b020', '#2d6b3a'][(i / 6 | 0) % 4], pick(PANTS)); j++; }
    pull.finishColors(); pg.add(pull.group);
    this.ropes = [new Rope(S, 0.09), new Rope(S, 0.09)];
    this.fx = new Particles(S, 1200, 0.6, 0.85);
    Object.assign(this, { z: -12, x: 0, vz: 0, vx: 0, last: null, time: 35, goal: 40, maxDrift: 0, driftSum: 0, done: false, alt: 0, cheer: 0 });
    this.place();
    this.snapCam(V(26, 12, -18), V(0, 0, 8));
  }
  heightAt(z) { return Math.max(this.gy(z) + this.log.userData.r, this.wy + 0.12); }
  place() {
    const len = this.log.userData.len, yF = this.heightAt(this.z + len / 2 - 1), yB = this.heightAt(this.z - len / 2 + 1);
    this.logG.position.set(this.x, (yF + yB) / 2, this.z);
    this.logG.rotation.set(-Math.atan2(yF - yB, len - 2), -this.vx * 0.04, Math.sin(this.t * 1.3) * 0.02 * this.inWater());
    this.logG.updateMatrixWorld(true);
  }
  inWater() { const len = this.log.userData.len; return clamp((Math.min(this.z + len / 2, 25) - Math.max(this.z - len / 2, 1)) / len, 0, 1); }
  start() { Snd.kiyari(); popText('曳け！', '#ffd34d', 50); }
  tick(dt) {
    const play = this.phase === 'play';
    if (play) { input.mode = 'LR'; this.time -= dt; }
    this.cheer = Math.max(0, this.cheer - dt);
    const w = this.inWater();
    if (play && !this.done) {
      for (const k of ['L', 'R']) if (input.hit[k]) {
        const good = this.last !== k; this.last = k;
        this.vz += good ? 0.5 : 0.12; this.alt += good ? 1 : 0;
        if (good && this.alt % 2 === 0) { Snd.shout(0.6); this.cheer = 0.3; }
        if (w > 0.05) { Snd.splash(); for (let i = 0; i < 14; i++) this.fx.spawn(this.x + rand(-2, 2), this.wy + 0.2, this.z + rand(-6, 8), rand(-2, 2), rand(2.5, 5), rand(-1, 1.5), 1.1, '#e8f6ff', 9.8, 0.5); }
      }
    }
    this.vz *= Math.exp(-(0.9 + w * 0.4) * dt);
    this.vx += (2.6 * w - this.x * 0.35) * dt; this.vx *= Math.exp(-1.1 * dt);
    this.z += this.vz * dt; this.x += this.vx * dt;
    this.maxDrift = Math.max(this.maxDrift, Math.abs(this.x)); if (play) this.driftSum += Math.abs(this.x) * dt;
    if (play && !this.done) {
      if (this.z >= this.goal) { this.done = true; Snd.cheer(1.5); Snd.rappa(); popText('渡りきった！', '#ffd34d', 50); this.finish(); }
      else if (this.time <= 0) { this.time = 0; this.done = true; Snd.whistle(); popText('時間切れ', '#fff', 40); this.finish(); }
    }
    this.place();
    if (w > 0.05) for (let i = 0; i < 3; i++) this.fx.spawn(this.x + rand(-1.2, 1.2), this.wy + 0.1, this.z + rand(-7, 8), rand(-0.5, 2), rand(0.5, 1.5), rand(-0.5, 0.5), 0.8, '#ffffff', 6, 0.5);
    this.fx.update(dt);
    this.wt.offset.x -= dt * 0.12;
    this.riders.ps.forEach((p) => (p.ph += dt * 3)); this.riders.update();
    this.swim.ps.forEach((p, i) => {
      const [ox, oz] = this.swimOff[i], wz = this.z + oz;
      const inRiver = wz > 2.5 && wz < 25.5;
      p.hidden = !inRiver; p.x = this.x + ox; p.z = wz; p.y = this.wy - 1.15; p.ph += dt * 5; p.yaw = 0;
    });
    this.swim.update();
    this.pullG.position.set(this.x * 0.3, 0, Math.max(this.z + 16, 32));
    for (const p of this.pullers.ps) p.ph += this.vz * dt * 2.6 + dt * 0.4;
    this.pullers.update();
    for (const p of this.spec.ps) { if (p.hidden) continue; p.pose = this.cheer > 0 || w > 0.2 ? 'cheer' : p.base; p.ph += dt * 6; }
    this.spec.update();
    const fr = this.logG.localToWorld(this.log.userData.anchors.front.clone());
    const pz = this.pullG.position.z, px = this.pullG.position.x;
    for (let k = 0; k < 2; k++) {
      const sx = k ? 1 : -1, end = V(px + sx * 1.5, 1, pz + 1);
      const mid = fr.clone().lerp(end, 0.5); mid.x = lerp(fr.x, end.x, 0.7); mid.y = Math.max(this.gy(mid.z), this.wy) + 0.5;
      this.ropes[k].set([fr.clone().add(V(sx * 0.2, 0.2, 0)), mid, end, V(px + sx * 1.5, 1, pz + 30)]);
    }
    const lp = this.logG.position;
    if (this.phase === 'intro') { const an = this.t * 0.12; this.cam(V(Math.cos(an) * 30, 12, 12 + Math.sin(an) * 30), V(0, 0, 10), 2, dt); }
    else this.cam(V(lp.x + 19, 8, lp.z - 7), V(lp.x, 0, lp.z + 6), 3, dt);
    aimSun(this.scene, V(0, 0, lp.z));
  }
  hud() {
    topBar('第三幕　川越し', `残り ${Math.ceil(Math.max(0, this.time))} 秒`);
    const w = Math.min(420, VW - 40), x = (VW - w) / 2;
    panel(x - 10, 62, w + 20, 34);
    bar(x, 72, w, 14, (this.z + 12) / (this.goal + 12), '#7cc6e8');
    txt('宮川 渡河', x + w / 2, 79, 13, '#fff', 'center', FONT_G, 3);
    if (this.phase === 'play') {
      txt(`流され ${this.x.toFixed(1)} m`, VW / 2, 118, 16, Math.abs(this.x) > 3 ? '#ff9a8a' : '#fff');
      lrButtons(this.last === 'L' ? 'R' : 'L');
      hint('← → を交互に連打して曳け！', 150);
    }
  }
  result() {
    const reached = this.z >= this.goal;
    const avgDrift = this.driftSum / Math.max(1, this.pt);
    const score = (reached ? 500 : 500 * (this.z + 12) / (this.goal + 12)) + (reached ? Math.min(300, this.time * 18) : 0) + 200 * clamp(1 - avgDrift / 5, 0, 1);
    return { head: reached ? '川越し　見事に渡った！' : '川越し　時間切れ', score, lines: [`残り時間 ${Math.ceil(Math.max(0, this.time))} 秒`, `最大で ${this.maxDrift.toFixed(1)} m 流された`] };
  }
}

// ---------------------------------------------------------------- 第四幕 建御柱
class Tatemashira extends Stage {
  info() {
    const no = game.shrine === 'kami' ? '第四幕' : '第三幕';
    return {
      no, title: '建御柱', kana: 'たてみはしら',
      desc: ['祭りの締めくくり。冠落し（かんむりおとし）で先端を三角に整えた御柱を、社殿の四隅に垂直に建てる。', '御柱には氏子が乗ったまま。ゆっくり確実に引き起こし、天に向かって建て上げよ。'],
      ctl: ['<kbd>スペース</kbd> / 画面を長押し：綱を巻き上げる（離すと減速）', '速く巻きすぎると柱が揺れて乗り手が落ちる。速度計を緑の範囲に'],
    };
  }
  build() {
    const S = this.scene = baseScene({ near: 80, far: 600 });
    terrain(S, 800, -400, 400, 4, () => 0, TEX.grass, 0xffffff, 120, 120);
    const yard = new THREE.Mesh(new THREE.PlaneGeometry(80, 70).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: (() => { const t = TEX.gravel.clone(); t.needsUpdate = true; t.repeat.set(12, 10); return t; })() }));
    yard.position.set(-14, 0.02, 4); yard.receiveShadow = true; S.add(yard);
    this.L = 16;
    // shrine hall
    const woodM = new THREE.MeshLambertMaterial({ color: 0x6a4a30 }), roofM = new THREE.MeshLambertMaterial({ color: 0x3e3226 }), whiteM = new THREE.MeshLambertMaterial({ color: 0xece4d2 });
    const hall = new THREE.Group(); hall.position.set(-14, 0, 11); S.add(hall);
    const base = new THREE.Mesh(new THREE.BoxGeometry(12, 1, 9), new THREE.MeshLambertMaterial({ color: 0x8a8070 })); base.position.y = 0.5; hall.add(base);
    const body = new THREE.Mesh(new THREE.BoxGeometry(10, 4, 7), woodM); body.position.y = 3; body.castShadow = true; hall.add(body);
    for (const x of [-4.6, -1.5, 1.5, 4.6]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 4, 8), whiteM); c.position.set(x, 3, 3.6); hall.add(c); }
    const roofShape = new THREE.Shape(); roofShape.moveTo(-7.5, 0); roofShape.quadraticCurveTo(-4, 1.2, 0, 3.8); roofShape.quadraticCurveTo(4, 1.2, 7.5, 0); roofShape.lineTo(-7.5, 0);
    const roof = new THREE.Mesh(new THREE.ExtrudeGeometry(roofShape, { depth: 10, bevelEnabled: false }), roofM); roof.position.set(0, 5, -5); roof.castShadow = true; hall.add(roof);
    const shime = new Rope(hall, 0.18, 0xe8dcae); shime.set([V(-5.2, 4.6, 3.8), V(0, 4.1, 4.1), V(5.2, 4.6, 3.8)]);
    // torii
    const toriiM = new THREE.MeshLambertMaterial({ color: 0x5a4636 }), tg = new THREE.Group(); tg.position.set(-14, 0, -24); S.add(tg);
    for (const x of [-3, 3]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.4, 7, 12), toriiM); p.position.set(x, 3.5, 0); p.castShadow = true; tg.add(p); }
    const kasagi = new THREE.Mesh(new THREE.BoxGeometry(9, 0.6, 0.8), toriiM); kasagi.position.y = 7.1; tg.add(kasagi);
    const nuki = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.4, 0.4), toriiM); nuki.position.y = 5.8; tg.add(nuki);
    // other three pillars already standing at the corners
    for (const [x, z, h] of [[-28, 0, 15], [-28, 22, 13], [0, 22, 14]]) {
      const p = makeLog({ peeled: true, crown: true, len: h, r: 0.45 }); p.rotation.x = Math.PI / 2; p.position.set(x, h / 2, z); S.add(p);
    }
    // sacred cedars
    const trees = [];
    for (let i = 0; i < 500; i++) { const a = rand(0, 6.28), d = rand(46, 220); trees.push([-14 + Math.cos(a) * d, 0, 4 + Math.sin(a) * d, rand(2, 3.4)]); }
    forest(S, trees);
    mountains(S, [[-250, 450, 220, 240], [100, 520, 240, 280], [380, 300, 200, 220], [-400, -200, 200, 210]]);
    // tower (やぐら) with pulley, winch and pullers
    const tower = new THREE.Group(); tower.position.set(0, 0, -13); S.add(tower);
    const tm = new THREE.MeshLambertMaterial({ color: 0x8a6a48 });
    for (const [x, z] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 20, 6), tm); p.position.set(x * 0.6, 10, z * 0.6); p.rotation.set(-z * 0.02, 0, x * 0.02); p.castShadow = true; tower.add(p); }
    for (let y = 3; y < 20; y += 3.5) for (const rot of [0, Math.PI / 2]) { const b = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 0.12), tm); b.position.y = y; b.rotation.y = rot; tower.add(b); }
    this.pulley = V(0, 20, -13);
    const winch = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 2.4, 14).rotateZ(Math.PI / 2), tm); winch.position.set(0, 0.9, -24); winch.castShadow = true; S.add(winch); this.winch = winch;
    // pivot & pillar
    const piv = this.pivot = new THREE.Group(); S.add(piv);
    const hole = new THREE.Mesh(new THREE.CircleGeometry(1.2, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x2a2018 })); hole.position.y = 0.04; S.add(hole);
    const pillar = this.pillar = makeLog({ peeled: true, crown: true, len: this.L, r: 0.55 });
    pillar.rotation.x = Math.PI / 2; pillar.position.y = this.L / 2 - 1.2; piv.add(pillar);
    // riders on the pillar (pivot local: axis +Y, top side = -Z when lying)
    const riders = this.riders = new People(8); this.rh = [];
    const hs = [4.5, 6.5, 8.5, 10.5, 12.5, 13.6], top = this.L - 1.2 - 0.6;
    hs.forEach((h, i) => { Object.assign(riders.ps[i], { x: 0, y: h, z: -0.5, pose: 'hold' }); riders.color(i, pick(['#f2f0e8', '#1f3f8c', '#b3242a']), '#1c2433'); this.rh.push(i); });
    for (const [i, x] of [[6, 0.35], [7, -0.35]]) { Object.assign(riders.ps[i], { x, y: top, z: -0.5, pose: 'hold' }); riders.color(i, '#f2f0e8', '#1c2433'); this.rh.push(i); }
    const gp = riders.ps[6]; gp.gohei = makeGohei(); piv.add(gp.gohei);
    riders.finishColors(); piv.add(riders.group);
    this.total = this.rh.length; this.alive = this.total;
    this.fallen = new People(8); this.fallen.ps.forEach((p) => (p.hidden = true)); S.add(this.fallen.group); this.fallData = [];
    const pull = this.pullers = new People(72); let j = 0;
    for (const rx of [-1.2, 1.2]) for (const off of [-0.45, 0.45]) for (let i = 0; i < 18; i++) { Object.assign(pull.ps[j], { x: rx + off, y: 0, z: -27 - i * 1.3, yaw: Math.PI, pose: 'pull' }); pull.color(j, ['#1f3f8c', '#b3242a', '#e0b020'][(i / 6 | 0) % 3], pick(PANTS)); j++; }
    pull.finishColors(); S.add(pull.group);
    const spec = this.spec = new People(520, { shadow: false }); const list = [];
    for (let i = 0; i < 520; i++) {
      const a = rand(0, 6.28), d = rand(28, 44), x = -14 + Math.cos(a) * d, z = 4 + Math.sin(a) * d;
      if (Math.abs(x) < 4 && z < -8) continue;
      list.push({ x, y: 0, z, yaw: Math.atan2(-14 - x, 4 - z) });
    }
    crowdAlong(spec, 0, list); for (let i = list.length; i < spec.n; i++) spec.ps[i].hidden = true; spec.finishColors(); S.add(spec.group);
    this.ropes = [new Rope(S, 0.07, 0x9a9a9a), new Rope(S, 0.07, 0x9a9a9a), new Rope(S, 0.09)];
    this.fx = new Particles(S, 1500, 0.55, 1);
    Object.assign(this, { th: 8, rate: 0, sway: 0, time: 40, danger: 0, done: false, doneT: 0, maxRate: 0 });
    this.place();
    this.snapCam(V(26, 10, 10), V(-2, 5, 4));
  }
  place() {
    const wob = this.sway * Math.sin(this.t * 4.2);
    this.pivot.rotation.set((90 - this.th) * DEG + wob * DEG * 0.4, 0, wob * DEG);
    this.pivot.updateMatrixWorld(true);
  }
  start() { Snd.kiyari(); popText('建て起こせ！', '#ffd34d', 48); }
  dropRider() {
    const alive = this.rh.filter((i) => !this.riders.ps[i].hidden); if (!alive.length) return;
    const i = alive[0]; const p = this.riders.ps[i]; p.hidden = true; this.alive--;
    const w = this.pivot.localToWorld(V(p.x, p.y, p.z - 0.4));
    const f = this.fallen.ps[this.fallData.length]; if (!f) return;
    Object.assign(f, { hidden: false, x: w.x, y: w.y, z: w.z, pose: 'fall' }); this.fallen.color(this.fallData.length, '#f2f0e8', '#1c2433'); this.fallen.finishColors();
    this.fallData.push({ p: f, v: V(rand(-2, 2), rand(0, 2), rand(-3, -1)), spin: V(rand(-4, 4), 0, rand(-5, 5)), rest: false });
    Snd.thud(); Snd.cheer(0.6); popText('振り落とされた！', '#ff9a8a', 34, 0.3);
  }
  tick(dt) {
    const play = this.phase === 'play';
    input.mode = 'A';
    const limit = this.th > 70 ? 7 : 10;
    if (play && !this.done) {
      this.time -= dt;
      if (input.down.A) { this.rate = Math.min(this.rate + 7 * dt, 22); if (Math.random() < dt * 6) Snd.creak(); }
      else this.rate = Math.max(0, this.rate - 12 * dt);
      this.maxRate = Math.max(this.maxRate, this.rate);
      this.th = Math.min(90, this.th + this.rate * dt);
      this.sway += Math.max(0, this.rate - limit) * 0.55 * dt;
      if (Math.random() < dt * 0.25) this.sway += rand(0.2, 0.7);
      if (this.sway > 3.2) { this.danger += dt; if (this.danger > 0.7) { this.danger = 0; this.dropRider(); } } else this.danger = 0;
      if (this.th >= 90) { this.done = true; this.rate = 0; Snd.cheer(2); Snd.rappa(); Snd.kiyari(); popText('建御柱、成る！', '#ffd34d', 54); }
      else if (this.time <= 0) { this.time = 0; this.done = true; this.rate = 0; Snd.whistle(); popText('時間切れ', '#fff', 40); this.finish(); }
    }
    if (this.done && this.th >= 90 && play) {
      this.doneT += dt;
      if (this.doneT > 4.5) this.finish();
    }
    this.sway *= Math.exp(-(this.done ? 0.9 : 0.35) * dt);
    this.place();
    this.winch.rotation.x -= this.rate * dt * 0.3;
    // riders stay upright, hugging the pillar
    const pr = (90 - this.th) * DEG;
    for (const i of this.rh) { const p = this.riders.ps[i]; p.pitch = -pr; p.ph += dt * 4; if (this.th >= 90 && p.gohei) p.pose = 'wave'; }
    if (this.th >= 90) for (const i of this.rh) if (!this.riders.ps[i].gohei) this.riders.ps[i].pose = 'hold';
    this.riders.update();
    for (const f of this.fallData) {
      const p = f.p; if (f.rest) continue;
      f.v.y -= 9.8 * dt; p.x += f.v.x * dt; p.y += f.v.y * dt; p.z += f.v.z * dt; p.pitch += f.spin.x * dt; p.roll += f.spin.z * dt;
      if (p.y <= 0) { p.y = 0.15; f.rest = true; p.pitch = -Math.PI / 2; p.roll = 0; }
    }
    this.fallen.update();
    for (const p of this.pullers.ps) p.ph += this.rate * dt * 0.5;
    this.pullers.update();
    for (const p of this.spec.ps) { if (p.hidden) continue; p.pose = this.th >= 90 ? 'cheer' : p.base; p.ph += dt * 6; }
    this.spec.update();
    // ropes: pillar -> pulley -> winch ; winch -> pullers
    const tip = this.pivot.localToWorld(V(0, this.L * 0.78, 0));
    this.ropes[0].set([tip, tip.clone().lerp(this.pulley, 0.5).add(V(0, -0.3, 0)), this.pulley]);
    this.ropes[1].set([this.pulley, this.pulley.clone().lerp(this.winch.position, 0.5), this.winch.position.clone().add(V(0, 0.6, 0))]);
    this.ropes[2].set([V(0, 0.9, -24), V(-0.5, 1, -26), V(-1.2, 1, -28), V(-1.2, 1, -52)]);
    if (this.th >= 90 && this.doneT < 3.5) for (let i = 0; i < 6; i++) this.fx.spawn(rand(-8, 8), rand(16, 22), rand(-8, 8), rand(-1, 1), rand(-1, 1), rand(-1, 1), 4, new THREE.Color().setHSL(Math.random(), 0.8, 0.6), 1.2, 1.2);
    this.fx.update(dt);
    if (this.phase === 'intro') { const an = this.t * 0.12; this.cam(V(-6 + Math.cos(an) * 34, 12, 4 + Math.sin(an) * 34), V(-4, 5, 4), 2, dt); }
    else if (this.th >= 90) { const an = this.t * 0.2; this.cam(V(Math.cos(an) * 24, 6, Math.sin(an) * 24), V(0, 11, 0), 1.5, dt); }
    else this.cam(V(24, 7 + this.th * 0.06, 9), V(0, 3 + this.th * 0.07, 3), 2, dt);
    aimSun(this.scene, V(-6, 0, 2));
  }
  hud() {
    topBar(`${this.info().no}　建御柱`, `残り ${Math.ceil(Math.max(0, this.time))} 秒`);
    txt(`乗り手 ${this.alive} / ${this.total}`, VW - 90, 62, 16, '#fff', 'right');
    if (this.phase !== 'play') return;
    const w = Math.min(380, VW - 60), x = (VW - w) / 2;
    panel(x - 14, 64, w + 28, 132);
    txt(`角度 ${Math.floor(this.th)}°`, VW / 2, 82, 18, '#ffe9b8');
    bar(x, 96, w, 12, this.th / 90, '#e8b64c');
    const limit = this.th > 70 ? 7 : 10;
    txt('巻き上げ速度', x, 126, 13, '#fff', 'left', FONT_G, 0);
    rrect(x, 136, w, 14, 7); hc.fillStyle = 'rgba(255,255,255,.15)'; hc.fill();
    hc.fillStyle = 'rgba(120,220,120,.45)'; hc.fillRect(x + w * 3 / 22, 136, w * (limit - 3) / 22, 14);
    hc.fillStyle = 'rgba(220,60,40,.35)'; hc.fillRect(x + w * limit / 22, 136, w * (22 - limit) / 22, 14);
    hc.fillStyle = '#ffd34d'; hc.fillRect(x + w * this.rate / 22 - 3, 132, 6, 22);
    txt('揺れ', x, 170, 13, '#fff', 'left', FONT_G, 0);
    bar(x + 40, 164, w - 40, 12, this.sway / 4.5, this.sway > 3.2 ? '#ff6a50' : '#8ad0ff');
    if (!this.done) hint('スペース / 長押し で巻き上げ。速度を緑に保て');
  }
  result() {
    const up = this.th >= 90;
    const score = (up ? 400 : 400 * (this.th - 8) / 82) + 450 * this.alive / this.total + (up ? Math.min(150, this.time * 8) : 0);
    return { head: up ? '建御柱　天を衝く！' : '建御柱　時間切れ', score, lines: [`角度 ${Math.floor(this.th)}°（残り ${Math.ceil(Math.max(0, this.time))} 秒）`, `最後まで乗っていた乗り手：${this.alive} / ${this.total} 人`] };
  }
}

// ================================================================ flow
let cur = null;
function setStage(s) { if (cur) cur.dispose(); cur = s; s.init(); }
function stageList() { return game.shrine === 'kami' ? [Yamadashi, Kiotoshi, Kawagoshi, Tatemashira] : [Yamadashi, Kiotoshi, Tatemashira]; }
function startGame() { game.results = []; game.order = stageList(); game.idx = 0; setStage(new game.order[0]()); }
function nextStage() {
  hideCard();
  game.idx++;
  if (game.idx < game.order.length) setStage(new game.order[game.idx]());
  else showFinal();
}
function rankOf(avg) {
  if (avg >= 880) return ['天下の大総代', '諏訪の神々もご照覧。文句なしの大祭だ！'];
  if (avg >= 740) return ['名人 木遣り衆', '息の合った見事な曳行だった。'];
  if (avg >= 580) return ['頼れる氏子', '次の寅年・申年が待ち遠しい。'];
  if (avg >= 400) return ['元気な曳き子', 'まだまだ伸びしろあり。ヨイサ！'];
  return ['見習い曳き子', 'まずは木遣りの声を聞くところから。'];
}
function showFinal() {
  const total = game.results.reduce((a, r) => a + r.score, 0), avg = total / Math.max(1, game.results.length);
  const [rank, msg] = rankOf(avg);
  const rows = game.results.map((r) => `<tr><td>${r.title}</td><td class="s">${r.score} 点</td></tr>`).join('');
  Snd.rappa();
  showCard(`<h2>御柱祭　結果</h2><table>${rows}</table>
    <div class="big">合計 ${total} 点</div>
    <div class="rank">称号「${rank}」</div><p style="text-align:center">${msg}</p>
    <div class="row"><button data-act="go">もう一度</button><button class="alt" data-act="title">タイトルへ</button></div>`,
  { go: () => { hideCard(); startGame(); }, title: () => showTitle() });
  cur.phase = 'final';
}
class TitleStage extends Yamadashi { // reuses the 山出し world as a backdrop
  init() { this.build(); this.phase = 'intro'; this.t = 0; }
  hud() { }
}
function showTitle() {
  if (!(cur instanceof TitleStage)) setStage(new TitleStage());
  const render = () => {
    const k = game.shrine === 'kami';
    showCard(`<h1>御柱祭</h1><div class="sub">— 諏訪大社　式年造営御柱大祭 —</div>
      <p>寅と申の年、数えで七年目ごとに行われる諏訪大社の大祭。山から樅の大木を曳き出し、社殿の四隅に建てる。氏子となって、天下の大祭に挑め！</p>
      <div class="shrines">
        <button data-act="kami" class="${k ? 'sel' : 'alt'}"><b>上社</b>（本宮・前宮）<br>山出し → 木落し → 川越し → 建御柱<br><small>めどでこ付きの御柱</small></button>
        <button data-act="shimo" class="${!k ? 'sel' : 'alt'}"><b>下社</b>（春宮・秋宮）<br>山出し → 木落し → 建御柱<br><small>名物・急坂の木落し</small></button>
      </div>
      <div class="row"><button data-act="go">祭りをはじめる</button></div>
      <div class="note">操作：<kbd>スペース</kbd> <kbd>←</kbd><kbd>→</kbd> ／ スマホは画面タップ　・　<kbd>M</kbd> で音のオン・オフ</div>`,
    { kami: () => { game.shrine = 'kami'; render(); }, shimo: () => { game.shrine = 'shimo'; render(); }, left: () => { game.shrine = 'kami'; render(); }, right: () => { game.shrine = 'shimo'; render(); }, go: () => { hideCard(); startGame(); } });
  };
  render();
}

// ================================================================ loop
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (cur) {
    cur.update(dt);
    cur.scene.userData.sky.position.copy(camera.position);
    renderer.render(cur.scene, camera);
    hc.setTransform(HD, 0, 0, HD, 0, 0); hc.clearRect(0, 0, VW, VH);
    if (cur.phase === 'play' || cur.phase === 'result') cur.hud(dt);
    drawPops(dt);
  }
  input.hit.A = input.hit.L = input.hit.R = false;
  requestAnimationFrame(frame);
}

// debug / deep link: ?shrine=shimo&stage=2
const qs = new URLSearchParams(location.search);
if (qs.get('shrine') === 'shimo') game.shrine = 'shimo';
document.getElementById('loading').remove();
if (qs.get('stage')) { game.results = []; game.order = stageList(); game.idx = clamp(+qs.get('stage') - 1, 0, game.order.length - 1); setStage(new game.order[game.idx]()); }
else showTitle();
window.__g = { game, get cur() { return cur; }, input };
requestAnimationFrame(frame);
