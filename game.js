// 御柱祭 3D — 御柱に乗る「乗り手」となって、振り落とされずに祭りを乗り切る
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { t, setLang, detectLang, LANGS, LANG } from './i18n.js';
const QS = new URLSearchParams(location.search);
await setLang(detectLang());
// running as the Android / iOS app (Capacitor)? Native features are reached through window.Capacitor.Plugins
const NATIVE = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
const plugin = (name) => (NATIVE && window.Capacitor.Plugins ? window.Capacitor.Plugins[name] : null);
const Ads = window.Ads || { available: false, rewardAvailable: false, privacyOptionsRequired: false, initDone: Promise.resolve(), showInterstitial: async () => {}, showRewarded: async () => 'unavailable', showPrivacyOptions: async () => {}, setBanner() {} };
const MAX_RETRY = 3; // rewarded "ride this act again" per festival
// quality tier: phones / small screens skip ambient occlusion and use fewer grass blades
const LOW = QS.get('q') === 'low' || (QS.get('q') !== 'high' && (matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 600));

// ================================================================ utils
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const hash2 = (x, y) => hash(x * 157.31 + y * 311.77 + x * y * 0.013);
const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const DEG = Math.PI / 180;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];
function vnoise(x, y, P = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const w = (a) => (P ? ((a % P) + P) % P : a);
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(w(xi), w(yi)), b = hash2(w(xi + 1), w(yi)), c = hash2(w(xi), w(yi + 1)), d = hash2(w(xi + 1), w(yi + 1));
  return lerp(lerp(a, b, u), lerp(c, d, u), v);
}
function fbm(x, y, oct = 4, P = 0) { let s = 0, a = 0.5, f = 1, n = 0; for (let i = 0; i < oct; i++) { s += a * vnoise(x * f, y * f, P ? P * f : 0); n += a; f *= 2; a *= 0.5; } return s / n; }

// ================================================================ renderer
const app = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, LOW ? 1 : 1.75)); // phones: the 3D view at CSS resolution (MSAA keeps edges clean); the HUD stays sharp
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = LOW ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.9;
app.appendChild(renderer.domElement);
// if the GPU drops the context (low memory on phones), pause drawing instead of freezing; three re-uploads everything on restore
let glLost = false, glLostTimer = 0;
renderer.domElement.addEventListener('webglcontextlost', (e) => {
  e.preventDefault(); glLost = true;
  glLostTimer = setTimeout(() => { if (glLost && confirm(t('gl_lost'))) location.reload(); }, 4000);
}, false);
renderer.domElement.addEventListener('webglcontextrestored', () => { glLost = false; clearTimeout(glLostTimer); }, false);
const MAX_ANISO = Math.min(8, renderer.capabilities.getMaxAnisotropy());

const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 6000);
let BASE_FOV = 52;
// ---- post-processing: MSAA HDR target -> ground-contact ambient occlusion -> soft bloom -> tone map -> grade
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: LOW ? 2 : 4 }));
const renderPass = new RenderPass(null, camera); composer.addPass(renderPass);
let gtao = null;
if (!LOW) {
  gtao = new GTAOPass(null, camera, 1, 1);
  gtao.blendIntensity = 1.0;
  gtao.updateGtaoMaterial({ radius: 0.9, distanceExponent: 1.6, thickness: 1.2, scale: 1.1, samples: 12 });
  gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, rings: 2, samples: 10 });
  const orig = gtao.render.bind(gtao); // keep the sky dome out of the depth/normal pass
  gtao.render = (...a) => { const sky = gtao.scene && gtao.scene.userData.sky; if (sky) sky.visible = false; orig(...a); if (sky) sky.visible = true; };
  composer.addPass(gtao);
}
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.2, 0.55, 0.9); composer.addPass(bloom);
composer.addPass(new OutputPass());
const GRADE = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, danger: { value: 0 }, fatigue: { value: 0 }, time: { value: 0 }, aspect: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float danger, fatigue, time, aspect; varying vec2 vUv;
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(c * vec3(0.95, 0.99, 1.05), c * vec3(1.04, 1.0, 0.95), smoothstep(0.15, 0.8, l)); // cool shadows, warm highlights
      c = clamp((c - 0.5) * 1.07 + 0.5, 0.0, 1.0);
      vec2 d = vUv - 0.5; d.x *= aspect; float r = length(d);
      c *= 1.0 - 0.22 * smoothstep(0.45, 1.05, r);
      // losing balance: colour drains and a red pulse closes in from the edges
      float g = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(c, vec3(g), danger * 0.6);
      c = mix(c, vec3(0.5, 0.03, 0.02), smoothstep(0.22, 0.85, r) * danger * (0.55 + 0.25 * sin(time * 11.0)));
      // exhausted grip: tunnel vision
      c *= 1.0 - fatigue * smoothstep(0.12, 0.75, r) * 0.9;
      gl_FragColor = vec4(c, 1.0);
    }`,
});
composer.addPass(GRADE);
const hud = document.getElementById('hud');
const hc = hud.getContext('2d');
let VW = 1, VH = 1, HD = 1;
function resize() {
  VW = window.innerWidth; VH = window.innerHeight;
  renderer.setSize(VW, VH); if (!LOW) { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(VW, VH); } GRADE.uniforms.aspect.value = VW / VH;
  camera.aspect = VW / VH; BASE_FOV = VW < VH ? 72 : 52; camera.fov = BASE_FOV; camera.updateProjectionMatrix();
  HD = Math.min(window.devicePixelRatio || 1, LOW ? 1.5 : 2); // phones: the HUD canvas at 1.5x is still crisp and much cheaper to redraw
  hud.width = Math.round(VW * HD); hud.height = Math.round(VH * HD);
  hud.style.width = VW + 'px'; hud.style.height = VH + 'px';
}
window.addEventListener('resize', resize);
resize();

// sky dome (gradient + sun + drifting clouds) and image based lighting from it
const SUN_DIR = new THREE.Vector3().setFromSphericalCoords(1, (90 - 38) * DEG, 200 * DEG);
const FOG_COLOR = new THREE.Color('#b9c8d6');
const SKY_MAT = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { sun: { value: SUN_DIR }, horizon: { value: FOG_COLOR }, time: { value: 0 } },
  vertexShader: `varying vec3 vDir;
    void main(){ vDir = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }`,
  fragmentShader: `uniform vec3 sun; uniform vec3 horizon; uniform float time; varying vec3 vDir;
    float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
      return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
    float fbm(vec2 p){ float s = 0.0, a = 0.5; for(int i=0;i<5;i++){ s += a*vn(p); p *= 2.03; a *= 0.5; } return s; }
    void main(){
      vec3 d = normalize(vDir); float h = d.y;
      vec3 zenith = vec3(0.16, 0.4, 0.95);
      vec3 col = h > 0.0 ? mix(horizon, zenith, pow(clamp(h, 0.0, 1.0), 0.5)) : mix(horizon, vec3(0.42,0.45,0.47), clamp(-h*3.0, 0.0, 1.0));
      float s = max(dot(d, normalize(sun)), 0.0);
      col += vec3(1.0, 0.85, 0.6) * pow(s, 6.0) * 0.18 + vec3(1.0, 0.95, 0.85) * pow(s, 1200.0) * 12.0;
      if (h > 0.0) {
        vec2 uv = d.xz / (h + 0.12) * 1.3 + vec2(time * 0.004, time * 0.0015);
        float c = smoothstep(0.56, 0.86, fbm(uv)) * smoothstep(0.0, 0.25, h);
        float shade = smoothstep(0.3, 0.8, fbm(uv * 1.7 + 4.0));
        vec3 cc = mix(vec3(0.78, 0.81, 0.87), vec3(1.3, 1.27, 1.2), shade) * (1.0 + pow(s, 4.0) * 0.5);
        col = mix(col, cc, c * 0.9);
      }
      gl_FragColor = vec4(col * 1.3, 1.0);
      #include <colorspace_fragment>
    }`,
});
function makeSkyMesh() { const m = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), SKY_MAT); m.frustumCulled = false; m.renderOrder = -10; return m; }
const ENV = (() => {
  const pm = new THREE.PMREMGenerator(renderer);
  const s = new THREE.Scene(); s.add(makeSkyMesh());
  const rt = pm.fromScene(s, 0.02); pm.dispose();
  return rt.texture;
})();


// ================================================================ procedural textures (with normal maps)
function normalFrom(src, strength) {
  const w = src.width, h = src.height, d = src.getContext('2d').getImageData(0, 0, w, h).data;
  const out = document.createElement('canvas'); out.width = w; out.height = h;
  const og = out.getContext('2d'), od = og.createImageData(w, h);
  const L = (x, y) => { x = (x + w) % w; y = (y + h) % h; const i = (y * w + x) * 4; return (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (L(x + 1, y) - L(x - 1, y)) * strength, dy = (L(x, y + 1) - L(x, y - 1)) * strength;
    const il = 1 / Math.hypot(dx, dy, 1), i = (y * w + x) * 4;
    od.data[i] = (-dx * il * 0.5 + 0.5) * 255; od.data[i + 1] = (dy * il * 0.5 + 0.5) * 255; od.data[i + 2] = (il * 0.5 + 0.5) * 255; od.data[i + 3] = 255;
  }
  og.putImageData(od, 0, 0);
  return out;
}
function texSet(w, h, draw, normal = 2) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
  const set = { map, normalMap: null };
  if (normal) set.normalMap = new THREE.CanvasTexture(normalFrom(c, normal));
  for (const t of [set.map, set.normalMap]) if (t) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = MAX_ANISO; }
  return set;
}
function pixels(g, w, h, fn) {
  const id = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const [r, gg, b] = fn(x, y), i = (y * w + x) * 4; id.data[i] = r; id.data[i + 1] = gg; id.data[i + 2] = b; id.data[i + 3] = 255; }
  g.putImageData(id, 0, 0);
}
const mixc = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const TEX = {
  grass: texSet(256, 256, (g, w, h) => {
    pixels(g, w, h, (x, y) => { const n = fbm(x / 32, y / 32, 4, 8), m = vnoise(x / 4, y / 4, 64); return mixc(mixc([62, 82, 34], [112, 132, 58], n), [88, 98, 52], m * 0.35); });
    for (let i = 0; i < 2600; i++) {
      const x = Math.random() * w, y = Math.random() * h, l = rand(3, 8);
      g.strokeStyle = `rgba(${rand(70, 150) | 0},${rand(110, 170) | 0},${rand(40, 70) | 0},${rand(0.3, 0.7)})`; g.lineWidth = 1;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + rand(-2, 2), y - l); g.stroke();
    }
  }, 1.5),
  dirt: texSet(256, 256, (g, w, h) => {
    pixels(g, w, h, (x, y) => { const n = fbm(x / 24, y / 24, 5, 10.6667), m = vnoise(x / 3, y / 3, 85.333); return mixc(mixc([102, 78, 54], [150, 120, 86], n), [80, 64, 48], m * 0.4); });
    for (let i = 0; i < 260; i++) {
      const x = Math.random() * w, y = Math.random() * h, r = rand(1.2, 4), c = rand(110, 190) | 0;
      g.fillStyle = `rgb(${c},${c - 8},${c - 18})`; g.beginPath(); g.ellipse(x, y, r, r * rand(0.6, 1), rand(0, 3), 0, 7); g.fill();
      g.fillStyle = 'rgba(255,255,255,.25)'; g.beginPath(); g.arc(x - r * 0.3, y - r * 0.3, r * 0.4, 0, 7); g.fill();
    }
  }, 3),
  gravel: texSet(256, 256, (g, w, h) => {
    g.fillStyle = '#8f887c'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      const x = Math.random() * w, y = Math.random() * h, r = rand(1.5, 4.5), c = rand(140, 225) | 0;
      const gr = g.createRadialGradient(x - r * 0.3, y - r * 0.3, 0, x, y, r);
      gr.addColorStop(0, `rgb(${c + 25},${c + 22},${c + 15})`); gr.addColorStop(1, `rgb(${c - 50},${c - 52},${c - 58})`);
      g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, r, r * rand(0.6, 1), rand(0, 3), 0, 7); g.fill();
    }
  }, 4),
  bark: texSet(256, 512, (g, w, h) => { // 樅の樹皮
    pixels(g, w, h, (x, y) => { const n = fbm(x / 20, y / 60, 4, 12.8); return mixc([70, 56, 44], [126, 108, 90], n); });
    for (let i = 0; i < 900; i++) {
      const x = Math.random() * w, y = Math.random() * h, pw = rand(6, 18), ph = rand(14, 46), c = rand(80, 150) | 0;
      g.fillStyle = `rgba(${c},${c - 14},${c - 26},${rand(0.4, 0.9)})`;
      g.beginPath(); g.ellipse(x, y, pw / 2, ph / 2, rand(-0.15, 0.15), 0, 7); g.fill();
      g.strokeStyle = 'rgba(25,16,10,.75)'; g.lineWidth = rand(1, 2.2); g.stroke();
    }
    for (let i = 0; i < 6; i++) { const x = Math.random() * w, y = Math.random() * h; g.fillStyle = 'rgba(30,20,12,.9)'; g.beginPath(); g.ellipse(x, y, 7, 11, 0, 0, 7); g.fill(); }
  }, 4),
  wood: texSet(256, 512, (g, w, h) => { // 皮を剥いた御柱
    pixels(g, w, h, (x, y) => { const n = vnoise(x / 3, y / 90, 85.333) * 0.6 + fbm(x / 40, y / 80, 3, 6.4) * 0.4; return mixc([214, 184, 132], [238, 214, 170], n); });
    for (let i = 0; i < 160; i++) {
      g.strokeStyle = `rgba(150,105,60,${rand(0.08, 0.28)})`; g.lineWidth = rand(0.6, 1.8);
      const x = Math.random() * w; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + rand(-8, 8), h * 0.3, x + rand(-8, 8), h * 0.7, x, h); g.stroke();
    }
    for (let i = 0; i < 4; i++) { g.fillStyle = 'rgba(130,80,35,.65)'; g.beginPath(); g.ellipse(rand(0, w), rand(0, h), 5, 10, 0, 0, 7); g.fill(); }
    for (let i = 0; i < 40; i++) { g.strokeStyle = 'rgba(120,80,40,.18)'; g.lineWidth = rand(2, 5); const y = rand(0, h); g.beginPath(); g.moveTo(rand(0, w), y); g.lineTo(rand(0, w), y + rand(-6, 6)); g.stroke(); }
  }, 1.2),
  end: texSet(256, 256, (g, w) => {
    const r = w / 2, gr = g.createRadialGradient(r, r, 4, r, r, r);
    gr.addColorStop(0, '#c89458'); gr.addColorStop(0.9, '#e2c28c'); gr.addColorStop(1, '#4e3424');
    g.fillStyle = gr; g.fillRect(0, 0, w, w);
    for (let i = 4; i < r - 6; i += rand(2.5, 6)) { g.strokeStyle = `rgba(120,70,30,${rand(0.2, 0.5)})`; g.lineWidth = rand(0.6, 1.6); g.beginPath(); g.arc(r + rand(-1, 1), r + rand(-1, 1), i, 0, 7); g.stroke(); }
    for (let i = 0; i < 6; i++) { g.strokeStyle = 'rgba(60,35,15,.5)'; g.lineWidth = 1.5; const a = rand(0, 6.28); g.beginPath(); g.moveTo(r, r); g.lineTo(r + Math.cos(a) * r * rand(0.4, 0.9), r + Math.sin(a) * r * rand(0.4, 0.9)); g.stroke(); }
  }, 1.5),
  rope: texSet(64, 256, (g, w, h) => {
    g.fillStyle = '#b89e70'; g.fillRect(0, 0, w, h);
    for (let y = -h; y < h * 2; y += 16) { g.strokeStyle = 'rgba(70,52,30,.7)'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y + 32); g.stroke(); g.strokeStyle = 'rgba(240,220,170,.5)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, y + 6); g.lineTo(w, y + 38); g.stroke(); }
  }, 3),
  waterN: texSet(256, 256, (g, w, h) => { pixels(g, w, h, (x, y) => { const n = fbm(x / 22, y / 22, 4, 11.636) * 0.7 + vnoise(x / 6, y / 6, 42.667) * 0.3; const c = n * 255; return [c, c, c]; }); }, 5),
  dot: texSet(64, 64, (g) => {
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  }, 0),
};
const SHARED_TEX = new Set();
for (const s of Object.values(TEX)) { SHARED_TEX.add(s.map); if (s.normalMap) SHARED_TEX.add(s.normalMap); }
function rep(set, rx, ry) {
  const o = {};
  for (const k of ['map', 'normalMap']) if (set[k]) { const t = set[k].clone(); t.needsUpdate = true; t.repeat.set(rx, ry); o[k] = t; }
  return o;
}
function stdMat(set, rx, ry, opts = {}) {
  const t = rep(set, rx, ry);
  return new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normalMap, roughness: 0.92, metalness: 0, ...opts });
}
function bannerTex(text, bg = '#f4ecd8', fg = '#7a1414') {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128; const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, 512, 128); g.strokeStyle = fg; g.lineWidth = 8; g.strokeRect(8, 8, 496, 112);
  g.fillStyle = fg; g.font = 'bold 76px "Hiragino Mincho ProN","Yu Mincho","Noto Serif JP",serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 256, 68);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// ================================================================ world helpers
function mergeGeos(list) {
  const pos = [], nor = [], col = [], uvs = [];
  for (const g0 of list) {
    const g = g0.index ? g0.toNonIndexed() : g0;
    pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array);
    const n = g.attributes.position.count, ca = g.attributes.color, ua = g.attributes.uv;
    for (let i = 0; i < n; i++) if (ua) uvs.push(ua.getX(i), ua.getY(i)); else uvs.push(0, 0);
    for (let i = 0; i < n; i++) if (ca) col.push(ca.getX(i), ca.getY(i), ca.getZ(i)); else col.push(1, 1, 1);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return out;
}
// alpha-tested foliage cards: drooping needle sprays for firs, leaf clusters for broadleaf / sakura
function foliageTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
  const normalMap = new THREE.CanvasTexture(normalFrom(c, 2.5));
  for (const t of [map, normalMap]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = MAX_ANISO; }
  return { map, normalMap };
}
const FOL = {
  needle: foliageTex(256, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h * 0.5); gr.addColorStop(0, '#6f6f6f'); gr.addColorStop(1, '#8a8a8a');
    g.fillStyle = gr; g.fillRect(0, 0, w, h * 0.42);
    for (let i = 0; i < 520; i++) { // sprays hang down; sparse toward the rim so the edge is ragged
      const x = Math.random() * w, y = Math.pow(Math.random(), 1.4) * h * 0.78, len = rand(26, 70), v = rand(70, 235) | 0;
      g.strokeStyle = `rgb(${v},${v},${v})`; g.lineWidth = rand(1.2, 2.4);
      const bx = rand(-6, 6);
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + bx * 0.5, y + len * 0.6, x + bx, y + len); g.stroke();
      g.lineWidth = 1;
      for (let k = 4; k < len; k += 3) { const t = k / len, px = x + bx * t * t, py = y + k, nl = (1 - t) * 6 + 2.5; g.beginPath(); g.moveTo(px, py); g.lineTo(px - nl, py + nl * 0.9); g.moveTo(px, py); g.lineTo(px + nl, py + nl * 0.9); g.stroke(); }
      for (const ox of [-w, w]) if (x + ox > -12 && x + ox < w + 12) { /* wrap seam */ g.beginPath(); g.moveTo(x + ox, y); g.lineTo(x + ox + bx, y + len); g.stroke(); }
    }
  }),
  leaf: foliageTex(256, 256, (g, w, h) => {
    for (let i = 0; i < 2600; i++) {
      const x = Math.random() * w, y = Math.random() * h, r = rand(3, 6.5), v = rand(150, 245) | 0, a = rand(0, 6.28);
      for (const ox of [0, -w, w]) for (const oy of [0, -h, h]) {
        const X = x + ox, Y = y + oy; if (X < -10 || X > w + 10 || Y < -10 || Y > h + 10) continue;
        const gr = g.createLinearGradient(X - Math.cos(a) * r, Y - Math.sin(a) * r, X + Math.cos(a) * r, Y + Math.sin(a) * r);
        gr.addColorStop(0, `rgb(${v * 0.8 | 0},${v * 0.8 | 0},${v * 0.8 | 0})`); gr.addColorStop(1, `rgb(${v},${v},${v})`);
        g.fillStyle = gr; g.beginPath(); g.ellipse(X, Y, r, r * 0.55, a, 0, 7); g.fill();
      }
    }
  }),
  blossom: foliageTex(256, 256, (g, w, h) => { // clusters of five-petalled cherry flowers, white to pale pink
    for (let i = 0; i < 1100; i++) {
      const x = Math.random() * w, y = Math.random() * h, r = rand(2.2, 4), rot = rand(0, 6.28), pk = Math.random();
      for (const ox of [0, -w, w]) for (const oy of [0, -h, h]) {
        const X = x + ox, Y = y + oy; if (X < -8 || X > w + 8 || Y < -8 || Y > h + 8) continue;
        g.fillStyle = `rgb(255,${240 - pk * 35 | 0},${246 - pk * 25 | 0})`;
        for (let k = 0; k < 5; k++) { const a = rot + (k / 5) * 6.28; g.beginPath(); g.ellipse(X + Math.cos(a) * r * 0.7, Y + Math.sin(a) * r * 0.7, r * 0.62, r * 0.42, a, 0, 7); g.fill(); }
        g.fillStyle = '#f4b6c4'; g.beginPath(); g.arc(X, Y, r * 0.3, 0, 7); g.fill();
      }
    }
    for (let i = 0; i < 160; i++) { g.strokeStyle = 'rgba(70,45,35,.8)'; g.lineWidth = rand(1, 2); const x = rand(0, w), y = rand(0, h); g.beginPath(); g.moveTo(x, y); g.lineTo(x + rand(-14, 14), y + rand(-14, 14)); g.stroke(); }
  }),
};
function puff(r, detail = 2) { // foliage blob with soft, rounded normals and leaf-card UVs
  const s = new THREE.IcosahedronGeometry(r, detail), pa = s.attributes.position, uv = s.attributes.uv;
  for (let k = 0; k < pa.count; k++) { const f = 1 + (vnoise(pa.getX(k) * 2 + 9, pa.getZ(k) * 2 + pa.getY(k)) - 0.5) * 0.35; pa.setXYZ(k, pa.getX(k) * f, pa.getY(k) * f, pa.getZ(k) * f); }
  for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * 3, uv.getY(k) * 2);
  const nor = s.attributes.normal; for (let k = 0; k < pa.count; k++) { const n = V(pa.getX(k), pa.getY(k) * 0.8 + r * 0.25, pa.getZ(k)).normalize(); nor.setXYZ(k, n.x, n.y, n.z); }
  return s;
}
const TREE = (() => {
  const fir = [], layers = LOW ? 7 : 11; // phones: fewer, coarser whorls
  for (let i = 0; i < layers; i++) { // 樅・杉: drooping, jagged whorls
    const t = i / (layers - 1), r = lerp(2.5, 0.35, Math.pow(t, 0.9)), h = lerp(2.4, 1.3, t), y = lerp(2.6, 11.2, t);
    const c = new THREE.ConeGeometry(r, h, LOW ? 9 : 18, LOW ? 1 : 2, true); c.translate(0, y, 0);
    const uv = c.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setX(k, uv.getX(k) * Math.max(2, Math.round(r * 2.4)));
    const pa = c.attributes.position;
    for (let k = 0; k < pa.count; k++) {
      const x = pa.getX(k), z = pa.getZ(k), yy = pa.getY(k), a = Math.atan2(z, x), rr = Math.hypot(x, z);
      const jag = 1 + 0.22 * Math.sin(a * 5 + i * 1.7) + 0.12 * Math.sin(a * 11 + i);
      pa.setX(k, Math.cos(a) * rr * jag); pa.setZ(k, Math.sin(a) * rr * jag); pa.setY(k, yy - (rr > r * 0.8 ? 0.25 * jag : 0));
    }
    c.computeVertexNormals();
    const cols = []; for (let k = 0; k < pa.count; k++) { const rr = Math.hypot(pa.getX(k), pa.getZ(k)) / r, s = lerp(0.45, 1, clamp(rr, 0, 1)) * lerp(0.8, 1.05, t); cols.push(s, s, s); }
    c.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    fir.push(c);
  }
  const trunk = new THREE.CylinderGeometry(0.16, 0.34, 11, 7).translate(0, 5.5, 0);
  const leaf = [];
  const NL = LOW ? 5 : 9;
  for (let i = 0; i < NL; i++) { // 広葉樹 (spring foliage)
    const s = puff(rand(1.3, 2.2) * (LOW ? 1.2 : 1), LOW ? 1 : 2), a = (i / NL) * 6.28;
    s.translate(Math.cos(a) * rand(0.6, 1.8), rand(4.2, 7.2), Math.sin(a) * rand(0.6, 1.8));
    leaf.push(s);
  }
  const ltrunk = new THREE.CylinderGeometry(0.12, 0.25, 5, 6).translate(0, 2.5, 0);
  return { fir: mergeGeos(fir), trunk, leaf: mergeGeos(leaf), ltrunk };
})();
const TREE_MAT = {
  fir: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide, map: FOL.needle.map, normalMap: FOL.needle.normalMap, alphaTest: 0.5, alphaToCoverage: true }),
  leaf: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide, map: FOL.leaf.map, normalMap: FOL.leaf.normalMap, alphaTest: 0.5, alphaToCoverage: true }),
  trunk: new THREE.MeshStandardMaterial({ color: 0x8a7464, roughness: 1, map: TEX.bark.map, normalMap: TEX.bark.normalMap }),
};
// ---- wind-blown grass clumps (instanced; sway computed in the vertex shader)
const GRASS_U = { value: 0 };
const GRASS_GEO = (() => {
  const pos = [], col = [], nor = [];
  for (let b = 0; b < 7; b++) {
    const a = rand(0, 6.28), ox = rand(-0.22, 0.22), oz = rand(-0.22, 0.22), h = rand(0.28, 0.6), w = rand(0.025, 0.045), lean = rand(0.05, 0.22);
    const dx = Math.cos(a), dz = Math.sin(a), px = -dz, pz = dx;
    const P = (t, side) => [ox + px * w * side * (1 - t) + dx * lean * t * t, h * t, oz + pz * w * side * (1 - t) + dz * lean * t * t];
    const v = [P(0, -1), P(0, 1), P(0.55, -1), P(0.55, 1), P(1, 0)];
    for (const tri of [[0, 1, 2], [2, 1, 3], [2, 3, 4]]) for (const i of tri) { pos.push(...v[i]); const t = v[i][1] / h, c = lerp(0.32, 1.05, t); col.push(c, c, c * 0.9); nor.push(0, 1, 0); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
})();
const GRASS_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.95 });
GRASS_MAT.onBeforeCompile = (sh) => {
  sh.uniforms.gTime = GRASS_U;
  sh.vertexShader = 'uniform float gTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    #ifdef USE_INSTANCING
      vec3 ip = vec3(instanceMatrix[3]);
    #else
      vec3 ip = vec3(0.0);
    #endif
    float gw = sin(gTime * 1.7 + ip.x * 0.31 + ip.z * 0.23) * 0.6 + sin(gTime * 3.3 + ip.x * 1.3 - ip.z * 0.7) * 0.25;
    transformed.xz += vec2(gw * 0.22, gw * 0.1) * position.y * position.y * 4.0;`);
};
function grassField(scene, ground, x0, x1, z0, z1, n, ok = () => true) {
  n = Math.round(n * (LOW ? 0.25 : 1));
  const im = new THREE.InstancedMesh(GRASS_GEO, GRASS_MAT, n), m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color(), up = V(0, 1, 0);
  let k = 0;
  for (let tries = 0; k < n && tries < n * 4; tries++) {
    const x = rand(x0, x1), z = rand(z0, z1); if (!ok(x, z)) continue;
    const s = rand(0.7, 1.35); q.setFromAxisAngle(up, rand(0, 6.28));
    m.compose(V(x, ground(x, z) - 0.03, z), q, V(s, s * rand(0.8, 1.3), s)); im.setMatrixAt(k, m);
    im.setColorAt(k, c.setHSL(0.2 + Math.random() * 0.07, 0.45 + Math.random() * 0.2, 0.26 + Math.random() * 0.12)); k++;
  }
  im.count = k; im.receiveShadow = true; im.frustumCulled = false; scene.add(im); return im;
}
function forest(scene, fir, broad = []) {
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = V(), p = V(), c = new THREE.Color(), e = new THREE.Euler();
  if (LOW) { const thin = (l) => l.filter((q, i) => Math.abs(q[0]) < 90 || hash(i * 7.7 + 3) < 0.4); fir = thin(fir); broad = thin(broad); } // phones: keep the trees near the course, 40% of the far ones
  const put = (geo, mat, list, colorFn) => {
    if (!list.length) return;
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach(([x, y, z, sc], i) => {
      q.setFromEuler(e.set((hash(i + x) - 0.5) * 0.06, hash(i * 3.1 + x) * 6.28, (hash(i * 1.7 + z) - 0.5) * 0.06));
      s.set(sc * (0.85 + hash(i * 2.3) * 0.3), sc, sc * (0.85 + hash(i * 4.1) * 0.3)); p.set(x, y - 0.3, z); m.compose(p, q, s);
      im.setMatrixAt(i, m); if (colorFn) im.setColorAt(i, colorFn(c, i));
    });
    im.castShadow = !LOW; im.receiveShadow = true; scene.add(im);
  };
  put(TREE.fir, TREE_MAT.fir, fir, (c, i) => c.setHSL(0.29 + hash(i) * 0.06, 0.42 + hash(i * 2) * 0.15, 0.13 + hash(i * 7) * 0.07));
  put(TREE.trunk, TREE_MAT.trunk, fir);
  put(TREE.leaf, TREE_MAT.leaf, broad, (c, i) => (hash(i * 5.3) < 0.18 ? c.setHSL(0.95, 0.55, 0.82) : c.setHSL(0.2 + hash(i) * 0.08, 0.5, 0.32 + hash(i * 3) * 0.12)));
  put(TREE.ltrunk, TREE_MAT.trunk, broad);
}
function terrainMesh(scene, x0, x1, z0, z1, nx, nz, fy, mat) {
  if (LOW) { nx = Math.ceil(nx * 0.55); nz = Math.ceil(nz * 0.55); } // phones: coarser far terrain
  const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, nx, nz); g.rotateX(-Math.PI / 2);
  const pa = g.attributes.position;
  for (let i = 0; i < pa.count; i++) { const x = pa.getX(i) + (x0 + x1) / 2, z = pa.getZ(i) + (z0 + z1) / 2; pa.setXYZ(i, x, fy(x, z), z); }
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, mat); mesh.receiveShadow = true; scene.add(mesh); return mesh;
}
function stripMesh(scene, width, z0, z1, nz, fy, mat, cx = 0) {
  const g = new THREE.PlaneGeometry(width, z1 - z0, 6, nz); g.rotateX(-Math.PI / 2);
  const pa = g.attributes.position;
  for (let i = 0; i < pa.count; i++) {
    const x = pa.getX(i) + cx, z = pa.getZ(i) + (z0 + z1) / 2, e = Math.abs(pa.getX(i)) / (width / 2);
    pa.setXYZ(i, x, fy(x, z) + 0.05 - e * e * 0.04, z);
  }
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, mat); mesh.receiveShadow = true; scene.add(mesh); return mesh;
}
function farRidge(scene, cx, cz, r0 = 650) { // distant mountains with forest / rock / snow bands
  const size = 6000, n = LOW ? 150 : 300, haze = new THREE.Color('#a7b9cb');
  const g = new THREE.PlaneGeometry(size, size, n, n); g.rotateX(-Math.PI / 2);
  const pa = g.attributes.position, cols = [];
  const cFor = new THREE.Color('#33462c'), cRock = new THREE.Color('#6d6a66'), cSnow = new THREE.Color('#eef2f6'), c = new THREE.Color();
  for (let i = 0; i < pa.count; i++) {
    const x = pa.getX(i), z = pa.getZ(i), d = Math.hypot(x, z);
    const ridged = 1 - Math.abs(fbm(x / 520 + 10, z / 520 + 3, 5) * 2 - 1), big = fbm(x / 1400, z / 1400, 3);
    let h = smooth(r0 + 400, r0 + 1300, d) * (Math.pow(ridged, 1.6) * 330 + big * 230) - 8;
    if (z > 1600) h += smooth(1600, 2800, z) * Math.pow(ridged, 2) * 650;
    pa.setY(i, h);
    const sn = smooth(520, 700, h + fbm(x / 60, z / 60, 2) * 120), rk = smooth(260, 400, h);
    c.copy(cFor).multiplyScalar(0.8 + fbm(x / 45, z / 45, 3) * 0.45).lerp(cRock, rk).lerp(cSnow, sn).lerp(haze, smooth(900, 2800, d) * 0.75); cols.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
  m.position.set(cx, 0, cz); scene.add(m); return m;
}
function baseScene({ near = 220, far = 2600 } = {}) {
  const s = new THREE.Scene();
  s.fog = new THREE.Fog(FOG_COLOR, near, far);
  s.environment = ENV; s.environmentIntensity = 0.75;
  s.userData.sky = makeSkyMesh(); s.add(s.userData.sky);
  s.add(new THREE.HemisphereLight(0xcfe0ff, 0x4a4030, 0.35));
  const sun = new THREE.DirectionalLight(0xfff0d8, 3.2);
  sun.castShadow = true; sun.shadow.mapSize.set(LOW ? 1024 : 2048, LOW ? 1024 : 2048);
  const sc = sun.shadow.camera; sc.left = -38; sc.right = 38; sc.top = 38; sc.bottom = -38; sc.near = 1; sc.far = 300;
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
  s.add(sun, sun.target); s.userData.sun = sun;
  return s;
}
function aimSun(scene, focus) { const sun = scene.userData.sun; sun.position.copy(focus).addScaledVector(SUN_DIR, 150); sun.target.position.copy(focus); }

// ================================================================ people (instanced, articulated)
const RIG = (() => {
  const O = (parent, x = 0, y = 0, z = 0) => { const o = new THREE.Object3D(); o.position.set(x, y, z); if (parent) parent.add(o); return o; };
  const base = O(); base.rotation.order = 'YXZ';
  const hip = O(base, 0, 0.92, 0), pelvis = O(hip, 0, -0.04, 0), spine = O(hip, 0, 0.02, 0), hem = O(hip, 0, -0.04, 0);
  const torso = O(spine, 0, 0.3, 0), obi = O(spine, 0, 0.05, 0), head = O(spine, 0, 0.72, 0.01);
  const arm = (sx) => {
    const sh = O(spine, sx * 0.22, 0.54, 0), sleeve = O(sh, 0, -0.15, 0), el = O(sh, 0, -0.29, 0), fore = O(el, 0, -0.13, 0), hand = O(el, 0, -0.29, 0);
    const grip = O(hand, 0, 0, 0); grip.rotation.x = Math.PI;
    return { sh, sleeve, el, fore, hand, grip };
  };
  const leg = (sx) => { const th = O(hip, sx * 0.1, -0.06, 0), thigh = O(th, 0, -0.21, 0), kn = O(th, 0, -0.43, 0), shin = O(kn, 0, -0.2, 0), foot = O(kn, 0, -0.41, 0.06); return { th, thigh, kn, shin, foot }; };
  return { base, hip, pelvis, hem, spine, torso, obi, head, L: arm(1), R: arm(-1), LL: leg(1), LR: leg(-1) };
})();
// ---- human body parts, built procedurally; 'hi' for people near the camera, 'lo' for distant crowds
function loft(rings, seg, { a0 = Math.PI, a1 = Math.PI * 3, ex = 2 } = {}) {
  // rings: [y, halfWidth(x), halfDepth(z), zOffset, angleFrom, angleTo]; angle 0 = front (+z); superellipse section
  const pos = [], uv = [], idx = [], n = rings.length, cols = seg + 1, full = Math.abs(a1 - a0 - Math.PI * 2) < 1e-6;
  for (let i = 0; i < n; i++) {
    const [y, w, d, zo = 0, A0 = a0, A1 = a1] = rings[i];
    for (let j = 0; j <= seg; j++) {
      const a = lerp(A0, A1, j / seg), s = Math.sin(a), c = Math.cos(a), k = 2 / ex;
      pos.push(Math.sign(s) * Math.pow(Math.abs(s), k) * w, y, Math.sign(c) * Math.pow(Math.abs(c), k) * d + zo); uv.push(j / seg, i / (n - 1));
    }
  }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < seg; j++) { const a = i * cols + j, b = a + cols; if (rings[i][0] > rings[i + 1][0]) idx.push(a, b, a + 1, a + 1, b, b + 1); else idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.computeVertexNormals();
  if (full) { const nr = g.attributes.normal; for (let i = 0; i < n; i++) { const p = i * cols, q = p + seg, v = V(nr.getX(p) + nr.getX(q), nr.getY(p) + nr.getY(q), nr.getZ(p) + nr.getZ(q)).normalize(); nr.setXYZ(p, v.x, v.y, v.z); nr.setXYZ(q, v.x, v.y, v.z); } }
  return g;
}
function ribbon(pts, outs, width) { // flat band through pts, lying on the surface whose outward normals are outs
  const pos = [], idx = [], uv = [];
  for (let i = 0; i < pts.length; i++) {
    const t = pts[Math.min(i + 1, pts.length - 1)].clone().sub(pts[Math.max(i - 1, 0)]).normalize(), across = V().crossVectors(t, outs[i]).normalize().multiplyScalar(width / 2);
    const p = pts[i]; pos.push(p.x - across.x, p.y - across.y, p.z - across.z, p.x + across.x, p.y + across.y, p.z + across.z); uv.push(0, i / (pts.length - 1), 1, i / (pts.length - 1));
    if (i) { const a = (i - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
const ell = (rx, ry, rz, ws, hs, x = 0, y = 0, z = 0) => new THREE.SphereGeometry(1, ws, hs).scale(rx, ry, rz).translate(x, y, z);
const cap = (r, len, ws) => new THREE.CapsuleGeometry(r, len, 2, ws);
function headPt(x, y, z) { // unit direction -> point on the head surface (head node space)
  let X = x * 0.076, Y = y * 0.112, Z = z * 0.097;
  const jaw = smooth(-0.15, -0.95, y);
  X *= (1 - 0.3 * jaw) * (1 + 0.05 * smooth(0, 0.7, y));
  if (z > 0) Z += 0.014 * smooth(-0.35, -0.95, y) * smooth(0.3, 0.95, z) - 0.012 * jaw * (1 - z);
  else Z *= 1 + 0.1 * smooth(-0.3, 0.5, y);
  if (z > 0) {
    const g = (a, b, sa, sb) => Math.exp(-((x - a) ** 2) / sa - ((y - b) ** 2) / sb);
    Z += 0.006 * (g(0.3, 0.24, 0.06, 0.008) + g(-0.3, 0.24, 0.06, 0.008));   // brow ridge
    Z -= 0.008 * (g(0.33, 0.07, 0.02, 0.012) + g(-0.33, 0.07, 0.02, 0.012)); // eye sockets
    Z += 0.005 * (g(0.48, -0.25, 0.04, 0.04) + g(-0.48, -0.25, 0.04, 0.04)); // cheekbones
    Z += 0.004 * g(0, -0.56, 0.03, 0.006);                                     // lips
  }
  return V(X, Y, Z);
}
function headGeo(ws, hs, scale = 1, map = null) {
  const g = new THREE.SphereGeometry(1, ws, hs), pa = g.attributes.position;
  for (let k = 0; k < pa.count; k++) { const d = V(pa.getX(k), pa.getY(k), pa.getZ(k)).normalize(), p = map ? map(d, headPt(d.x, d.y, d.z)) : headPt(d.x, d.y, d.z).multiplyScalar(scale); pa.setXYZ(k, p.x, p.y, p.z); }
  g.computeVertexNormals(); return g;
}
const onFace = (x, y, z, out = 0) => { const d = V(x, y, z).normalize(), p = headPt(d.x, d.y, d.z); return p.addScaledVector(d, out); };
function buildBody(lod) {
  const hi = lod === 'hi', S = hi ? 24 : lod === 'xlo' ? 6 : 12, merge = mergeGeos; // xlo: distant crowd on phones
  // torso: chest, waist, shoulders. The happi coat opens at the front in a V over a white undershirt.
  const T = [[-0.31, 0.158, 0.112], [-0.2, 0.162, 0.115], [-0.06, 0.172, 0.124, 0.006], [0.08, 0.186, 0.132, 0.014], [0.17, 0.196, 0.128, 0.01], [0.225, 0.192, 0.112, 0.002], [0.26, 0.165, 0.098], [0.29, 0.12, 0.082], [0.318, 0.075, 0.064], [0.332, 0.05, 0.05], [0.336, 0.002, 0.002]];
  const wedge = (y) => lerp(0.16, 0.85, smooth(0.0, 0.3, y));
  const shirt = loft(T.map(([y, w, d, zo]) => [y, w * 0.975, d * 0.975, zo]), S);
  const coatR = T.filter((r) => r[0] <= 0.3).map(([y, w, d, zo = 0]) => [y, w * 1.012, d * 1.02, zo, wedge(y), Math.PI * 2 - wedge(y)]);
  const coat = loft(coatR, S, { ex: 2.2 });
  // collar band (襟) along the coat's opening and round the back of the neck
  const surf = (y, a, f = 1.03) => { const r = coatR.find((q, i) => i === coatR.length - 1 || coatR[i + 1][0] > y) || coatR[0], i = coatR.indexOf(r), r2 = coatR[Math.min(i + 1, coatR.length - 1)], t = r2[0] > r[0] ? clamp((y - r[0]) / (r2[0] - r[0]), 0, 1) : 0, w = lerp(r[1], r2[1], t) * f, d = lerp(r[2], r2[2], t) * f, zo = lerp(r[3] || 0, r2[3] || 0, t), s = Math.sin(a), c = Math.cos(a); return V(Math.sign(s) * Math.pow(Math.abs(s), 0.9) * w, y, Math.sign(c) * Math.pow(Math.abs(c), 0.9) * d + zo); };
  const cp = [], co = [];
  for (let y = -0.3; y <= 0.29; y += hi ? 0.03 : 0.06) { cp.push(surf(y, wedge(y))); }
  const nb = hi ? 12 : 6;
  for (let k = 1; k < nb; k++) { const a = lerp(wedge(0.3), Math.PI * 2 - wedge(0.3), k / nb); cp.push(V(Math.sin(a) * 0.085, 0.31 + 0.015 * Math.sin((k / nb) * Math.PI), Math.cos(a) * 0.07 - 0.012)); }
  for (let y = 0.29; y >= -0.3; y -= hi ? 0.03 : 0.06) cp.push(surf(y, Math.PI * 2 - wedge(y)));
  for (const p of cp) co.push(V(p.x, p.y > 0.3 ? 0.4 : 0.05, p.z).normalize());
  const collar = ribbon(cp, co, 0.05);
  const hem = loft([[0.07, 0.185, 0.13, 0, 0.3, Math.PI * 2 - 0.3], [-0.06, 0.2, 0.145, 0, 0.32, Math.PI * 2 - 0.32], [-0.2, 0.218, 0.162, 0, 0.36, Math.PI * 2 - 0.36]], S, { ex: 2.2 });
  const obi = loft([[0.055, 0.19, 0.135], [0.045, 0.194, 0.139], [-0.045, 0.194, 0.139], [-0.055, 0.19, 0.135]], S, { ex: 2.2 });
  const pelvis = loft([[0.09, 0.165, 0.12], [0, 0.172, 0.126], [-0.08, 0.16, 0.12], [-0.12, 0.1, 0.08], [-0.13, 0.002, 0.002]], S);
  const sleeve = loft([[0.16, 0.05, 0.055], [0.11, 0.07, 0.072], [0.0, 0.08, 0.082], [-0.12, 0.088, 0.088], [-0.165, 0.09, 0.09], [-0.16, 0.075, 0.076]], S, { ex: 2.3 });
  const fore = merge([loft([[0.15, 0.002, 0.002], [0.145, 0.034, 0.032], [0.13, 0.043, 0.04], [0.06, 0.047, 0.042], [-0.03, 0.039, 0.035], [-0.12, 0.03, 0.025], [-0.15, 0.028, 0.022], [-0.155, 0.002, 0.002]], S >> 1)]);
  const hand = (side) => { // palm faces the body (-x for the left hand, +x for the right); four fingers and a thumb
    const parts = [loft([[0.03, 0.016, 0.026], [0.0, 0.019, 0.04], [-0.055, 0.017, 0.044], [-0.072, 0.013, 0.04], [-0.076, 0.002, 0.03]], S >> 1)];
    if (hi) {
      [[-0.03, 0.045], [-0.01, 0.054], [0.01, 0.052], [0.029, 0.043]].forEach(([z, l]) => { const f = cap(0.0085, l, 6).translate(0, -l / 2, 0).rotateZ(-side * 0.35).translate(0, -0.068, z); parts.push(f); });
    } else parts.push(ell(0.014, 0.04, 0.038, 6, 4, -side * 0.006, -0.09, 0));
    parts.push(cap(0.0105, 0.035, 6).translate(0, -0.02, 0).rotateX(0.7).rotateZ(-side * 0.5).translate(-side * 0.008, -0.01, 0.036));
    return merge(parts);
  };
  const thigh = loft([[0.24, 0.002, 0.002], [0.235, 0.08, 0.085], [0.15, 0.09, 0.094], [0.02, 0.078, 0.082], [-0.14, 0.063, 0.066], [-0.22, 0.056, 0.058], [-0.23, 0.002, 0.002]], S);
  const shin = loft([[0.22, 0.002, 0.002], [0.21, 0.056, 0.058], [0.12, 0.058, 0.064, -0.01], [0.03, 0.055, 0.06, -0.012], [-0.1, 0.043, 0.046, -0.004], [-0.2, 0.037, 0.04], [-0.21, 0.002, 0.002]], S);
  const foot = (() => { // 地下足袋: ankle cuff and a long, flat-soled foot
    const g = ell(0.046, 0.036, 0.125, S, S >> 1, 0, -0.005, 0.03), pa = g.attributes.position;
    for (let k = 0; k < pa.count; k++) { let y = pa.getY(k); const z = pa.getZ(k); if (y < -0.025) y = -0.025; pa.setXYZ(k, pa.getX(k) * (1 - 0.25 * smooth(0.06, 0.15, z)), y - (z > 0.08 ? 0.006 : 0), z); }
    g.computeVertexNormals();
    return merge([g, loft([[0.1, 0.042, 0.045], [0.0, 0.044, 0.05, -0.02]], S >> 1).translate(0, 0, -0.01)]);
  })();
  const HS = hi ? [40, 30] : lod === 'xlo' ? [8, 6] : [16, 12];
  const head = merge([headGeo(...HS),
    ell(0.011, 0.026, 0.017, 8, 6, 0, 0, 0).rotateX(-0.25).translate(0, -0.012, 0.1), // nose
    ell(0.013, 0.03, 0.019, 8, 6).translate(0.077, -0.005, -0.006), ell(0.013, 0.03, 0.019, 8, 6).translate(-0.077, -0.005, -0.006)]); // ears
  const neck = loft([[-0.05, 0.044, 0.046, -0.01], [-0.17, 0.05, 0.05, -0.01]], S >> 1);
  const face = merge([ // eyes and mouth
    ell(0.012, 0.008, 0.006, 8, 6).translate(...onFace(0.33, 0.08, 0.93, -0.001).toArray()), ell(0.012, 0.008, 0.006, 8, 6).translate(...onFace(-0.33, 0.08, 0.93, -0.001).toArray()),
    ell(0.019, 0.0035, 0.005, 8, 4).translate(...onFace(0, -0.58, 0.82, 0.0).toArray())]);
  // short hair: the head shape, swollen above the hairline and shrunk inside below it; eyebrows belong to the hair mesh
  const hair = merge([headGeo(HS[0], HS[1] >> 1 << 1, 1, (d, p) => { const line = d.z > 0 ? lerp(0.22, 0.52, smooth(0.2, 0.85, d.z)) : lerp(0.22, -0.6, smooth(0.15, 0.8, -d.z)); return p.multiplyScalar(lerp(0.96, 1.045, smooth(line - 0.05, line + 0.03, d.y))); }),
    ell(0.024, 0.006, 0.008, 6, 4).rotateZ(-0.12).translate(...onFace(0.33, 0.24, 0.9, 0.003).toArray()), ell(0.024, 0.006, 0.008, 6, 4).rotateZ(0.12).translate(...onFace(-0.33, 0.24, 0.9, 0.003).toArray())]);
  // hachimaki round the brow, knotted at the back with two tails
  const bp = [], bo = []; const nbn = hi ? 40 : 16;
  for (let k = 0; k <= nbn; k++) { const a = (k / nbn) * Math.PI * 2, y = lerp(0.36, 0.12, (1 - Math.cos(a)) / 2), d = V(Math.sin(a), y, Math.cos(a)).normalize(); bp.push(headPt(d.x, d.y, d.z).multiplyScalar(1.06)); bo.push(V(d.x, 0, d.z)); }
  const band = merge([ribbon(bp, bo, 0.032), ell(0.022, 0.017, 0.014, 8, 6, 0, 0.02, -0.11), cap(0.008, 0.09, 4).scale(2.2, 1, 0.4).rotateZ(0.35).translate(0.02, -0.025, -0.112), cap(0.008, 0.08, 4).scale(2.2, 1, 0.4).rotateZ(-0.25).translate(-0.018, -0.02, -0.113)]);
  return { coat, shirt, collar, hem, obi, pelvis, sleeve, fore, handL: hand(1), handR: hand(-1), thigh, shin, foot, head, neck, face, hair, band };
}
const GEO = { hi: buildBody(LOW ? 'lo' : 'hi'), lo: LOW ? buildBody('xlo') : buildBody('lo') }; // phones: the background crowd gets the coarsest body
const WEAVE = (() => { // fine cotton weave for clothing
  const t = texSet(128, 128, (g, w, h) => {
    g.fillStyle = '#f2f2f2'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 4) for (let x = 0; x < w; x += 4) { const o = ((x + y) >> 2) & 1, v = 200 + (Math.random() * 40 | 0); g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x + (o ? 0 : 1), y + (o ? 1 : 0), o ? 4 : 2, o ? 2 : 4); }
  }, 1.2);
  for (const k of ['map', 'normalMap']) t[k].repeat.set(14, 10);
  return t;
})();
// phones: plain PBR without the sheen lobe (the cloth sheen costs a lot on mobile GPUs)
function clothMat(o) { if (!LOW) return new THREE.MeshPhysicalMaterial(o); for (const k of ['sheen', 'sheenRoughness', 'sheenColor']) delete o[k]; return new THREE.MeshStandardMaterial(o); }
const MAT_P = {
  cloth: clothMat({ color: 0xffffff, roughness: 0.9, sheen: 0.5, sheenRoughness: 0.6, sheenColor: new THREE.Color(0x777777), map: WEAVE.map, normalMap: WEAVE.normalMap, normalScale: new THREE.Vector2(0.5, 0.5), side: THREE.DoubleSide }),
  skin: clothMat({ color: 0xffffff, roughness: 0.52, sheen: 0.35, sheenRoughness: 0.45, sheenColor: new THREE.Color(0xc0503a) }),
  hair: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 }),
  eye: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 }),
  tabi: new THREE.MeshStandardMaterial({ color: 0x1d1d22, roughness: 0.75, map: WEAVE.map }),
};
const HAPPI = ['#1d3a7a', '#a8232a', '#efece2', '#d9a521', '#2b6338', '#56306f', '#c25a2a', '#1f2c44'];
const PANTS = ['#1b2230', '#eeebe2', '#2a2a2a', '#36304a'];
const CASUAL = ['#3c5a80', '#8a3a3a', '#d8d2c4', '#4f6a3a', '#6a5a8a', '#c09040', '#2f2f35', '#a07060', '#e6e3dc', '#55708a', '#8c6d55'];
const PARTS = [
  ['coat', 'coat', 'cloth', (R) => R.torso], ['shirt', 'shirt', 'cloth', (R) => R.torso], ['collar', 'collar', 'cloth', (R) => R.torso],
  ['obi', 'obi', 'cloth', (R) => R.obi], ['hem', 'hem', 'cloth', (R) => R.hem], ['pelvis', 'pelvis', 'cloth', (R) => R.pelvis],
  ['sleeve', 'sleeveL', 'cloth', (R) => R.L.sleeve], ['sleeve', 'sleeveR', 'cloth', (R) => R.R.sleeve],
  ['fore', 'foreL', 'skin', (R) => R.L.fore], ['fore', 'foreR', 'skin', (R) => R.R.fore],
  ['handL', 'handL', 'skin', (R) => R.L.hand], ['handR', 'handR', 'skin', (R) => R.R.hand],
  ['thigh', 'thighL', 'cloth', (R) => R.LL.thigh], ['thigh', 'thighR', 'cloth', (R) => R.LR.thigh],
  ['shin', 'shinL', 'cloth', (R) => R.LL.shin], ['shin', 'shinR', 'cloth', (R) => R.LR.shin],
  ['foot', 'footL', 'tabi', (R) => R.LL.foot], ['foot', 'footR', 'tabi', (R) => R.LR.foot],
  ['head', 'head', 'skin', (R) => R.head], ['neck', 'neck', 'skin', (R) => R.head], ['face', 'face', 'eye', (R) => R.head],
  ['hair', 'hair', 'hair', (R) => R.head], ['band', 'band', 'cloth', (R) => R.head],
];
const _E = new THREE.Euler(), _Q = new THREE.Quaternion(), _UP = new THREE.Vector3(), _UP0 = new THREE.Vector3();
// sit a rider astride a めどでこ pole (a -> b, axis points in log space, shifted by off): face up the pole, seat on its surface
function seatMedo(p, a, b, t, off = 0) {
  const d = b.clone().sub(a).normalize(), q = a.clone().lerp(b, t); q.y += off;
  const up = V(0, 1, 0).addScaledVector(d, -d.y).normalize(), x = up.clone().cross(d);
  const rad = 0.19 - 0.06 * t; // the pole tapers 0.19 -> 0.13
  const e = new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, up, d));
  Object.assign(p, { x: q.x + up.x * rad, y: q.y + up.y * rad, z: q.z + up.z * rad, pitch: e.x, yaw: e.y, roll: e.z, roll0: e.z, rad, lean: 0.4 });
}
const SKINS = ['#e3b893', '#d9a982', '#eec7a4', '#c9946c'];
class People {
  constructor(n, { shadow = true, stride = 1, lod = shadow ? 'hi' : 'lo' } = {}) {
    if (LOW && !shadow) n = Math.ceil(n * 0.35); // phones: thinner background crowd
    if (LOW && n > 30) shadow = false; // phones: only the riders and nearby figures cast shadows
    this.n = n; this.stride = stride; this.frame = 0; this.first = true;
    this.group = new THREE.Group(); this.m = {};
    for (const [geo, key, mat] of PARTS) {
      const im = new THREE.InstancedMesh(GEO[lod][geo], MAT_P[mat], n);
      im.castShadow = shadow; im.receiveShadow = shadow; im.frustumCulled = false;
      if (mat !== 'tabi') for (let i = 0; i < n; i++) im.setColorAt(i, new THREE.Color(1, 1, 1));
      this.m[key] = im; this.group.add(im);
    }
    this.ps = [];
    for (let i = 0; i < n; i++) this.ps.push({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, lean: 0, pose: 'stand', ph: Math.random() * 6.28, s: 1, hidden: false, gohei: null });
    for (let i = 0; i < n; i++) this.color(i, '#888', '#222');
    this.zero = new THREE.Matrix4().makeScale(0, 0, 0);
  }
  color(i, top, pants, { obi = null, band = '#f6f4ee', skin = pick(SKINS), hair = pick(['#141110', '#1c1712', '#141110', '#56524e']), shirt = null, collar = null, casual = false } = {}) {
    const c = (k, v) => this.m[k].setColorAt(i, new THREE.Color(v));
    const light = new THREE.Color(top).getHSL({}).l > 0.6;
    for (const k of ['coat', 'hem', 'sleeveL', 'sleeveR']) c(k, top);
    c('shirt', shirt || (casual ? top : '#ece8dc')); c('collar', collar || (casual ? top : light ? '#1e2430' : '#f1ede3'));
    c('obi', obi || (casual ? pants : top));
    for (const k of ['pelvis', 'thighL', 'thighR', 'shinL', 'shinR']) c(k, pants);
    for (const k of ['foreL', 'foreR', 'handL', 'handR', 'head', 'neck']) c(k, skin);
    c('hair', hair); c('band', band); c('face', '#1a120e');
    this.dirtyColor = true;
  }
  update() {
    if (this.dirtyColor) { for (const k in this.m) if (this.m[k].instanceColor) this.m[k].instanceColor.needsUpdate = true; this.dirtyColor = false; }
    const R = RIG, st = this.first ? 1 : this.stride, f = this.frame++ % st;
    for (let i = f; i < this.n; i += st) {
      const p = this.ps[i];
      if (p.hidden) { for (const k in this.m) this.m[k].setMatrixAt(i, this.zero); if (p.gohei) p.gohei.visible = false; continue; }
      R.base.rotation.set(p.pitch, p.yaw, p.roll); R.base.scale.setScalar(p.s);
      R.base.position.set(p.x, p.y, p.z);
      if (p.rad) { // a rider leans by rolling round the log's axis (not the seat), so the body slides round the log instead of sinking into it
        _UP0.set(0, 1, 0).applyQuaternion(_Q.setFromEuler(_E.set(p.pitch, p.yaw, p.roll0 || 0)));
        _UP.set(0, 1, 0).applyQuaternion(R.base.quaternion);
        R.base.position.addScaledVector(_UP, p.rad * p.s).addScaledVector(_UP0, -p.rad * p.s);
      }
      pose(p);
      R.base.updateMatrixWorld(true);
      for (const [, key, , node] of PARTS) this.m[key].setMatrixAt(i, node(R).matrixWorld);
      if (p.gohei) { p.gohei.visible = true; p.gohei.matrix.copy(R.R.grip.matrixWorld); p.gohei.matrixWorldNeedsUpdate = true; }
    }
    this.first = false;
    for (const k in this.m) this.m[k].instanceMatrix.needsUpdate = true;
  }
}
function pose(p) {
  const R = RIG, ph = p.ph;
  let lean = 0, hipY = 0.92, sLx = 0.05, sLz = 0.1, sRx = 0.05, sRz = -0.1, eL = -0.15, eR = -0.15, hLx = 0, hLz = 0.02, hRx = 0, hRz = -0.02, kL = 0.05, kR = 0.05;
  switch (p.pose) {
    case 'pull': { const sw = Math.sin(ph); lean = 0.32; sLx = -0.75 + sw * 0.12; sRx = -0.75 - sw * 0.12; eL = eR = -0.7; sLz = 0.05; sRz = -0.05; hLx = sw * 0.5 - 0.15; hRx = -sw * 0.5 - 0.15; kL = 0.15 + Math.max(0, -sw) * 0.7; kR = 0.15 + Math.max(0, sw) * 0.7; hipY = 0.9 - Math.abs(Math.cos(ph)) * 0.03; break; }
    case 'brace': { lean = -0.35; sLx = sRx = -1.25; eL = eR = -0.25; hLx = -0.55; kL = 0.5; hRx = 0.3; kR = 0.25; hipY = 0.86; break; }
    case 'cheer': { const s = Math.sin(ph); sLx = -2.55 + s * 0.35; sRx = -2.55 - s * 0.35; sLz = 0.35; sRz = -0.35; eL = -0.35 - s * 0.2; eR = -0.35 + s * 0.2; break; }
    case 'clap': { const s = Math.abs(Math.sin(ph * 1.5)); sLx = sRx = -1.1; sLz = 0.45 - s * 0.35; sRz = -0.45 + s * 0.35; eL = eR = -1.2; break; }
    case 'wave': { sRx = -2.75; sRz = -0.2 + Math.sin(ph * 1.6) * 0.45; eR = -0.25; sLz = 0.18; break; }
    case 'sit': { hipY = 0.18; sLx = sRx = -0.55; sLz = 0.45; sRz = -0.45; eL = eR = -0.55; lean = 0.22; break; }
    case 'sitwave': { hipY = 0.18; sLx = -0.55; sLz = 0.45; eL = -0.55; sRx = -2.6; sRz = -0.25 + Math.sin(ph * 1.3) * 0.3; eR = -0.3; lean = 0.02; break; }
    case 'hold': { hipY = 0.17; sLx = sRx = -1.35; sLz = 0.32; sRz = -0.32; eL = eR = -1.05; lean = 0.55; break; }
    case 'teeter': { // losing balance: legs clamp the log, arms windmill
      hipY = 0.18;
      sLz = 1.35 + Math.sin(ph) * 0.45; sRz = -1.35 + Math.sin(ph + 1.7) * 0.45; sLx = -0.4 + Math.sin(ph * 1.3) * 0.9; sRx = -0.4 + Math.sin(ph * 1.3 + 2.1) * 0.9; eL = eR = -0.25; lean = -0.12; break;
    }
    case 'swim': { lean = 1.35; sLx = -2.2 + Math.sin(ph) * 1.0; sRx = -2.2 - Math.sin(ph) * 1.0; eL = eR = -0.3; hLx = Math.sin(ph * 2) * 0.3; hRx = -hLx; break; }
    case 'fall': { sLx = -2.4; sRx = -2.0; sLz = 1.1; sRz = -1.1; eL = eR = -0.4; hLx = -0.8; kL = 1.0; hRx = 0.4; kR = 0.3; hLz = 0.3; hRz = -0.3; break; }
    default: break;
  }
  if (p.smooth) { // the player's arms ease between poses instead of snapping (keeps the 御幣 from jumping about)
    const a = p._arm || (p._arm = [sLx, sLz, sRx, sRz, eL, eR, lean]), tg = [sLx, sLz, sRx, sRz, eL, eR, lean];
    for (let i = 0; i < 7; i++) a[i] += (tg[i] - a[i]) * 0.18;
    [sLx, sLz, sRx, sRz, eL, eR, lean] = a;
  }
  const seated = p.pose === 'sit' || p.pose === 'sitwave' || p.pose === 'hold' || p.pose === 'teeter';
  let kzL = 0, kzR = 0;
  if (seated) { // straddle: thighs out and down the sides of the log, shins turned back in to grip it
    const sq = p.pose === 'hold' ? 0.1 : p.pose === 'teeter' ? Math.sin(ph * 0.9) * 0.12 : 0;
    hLx = -0.35 - sq; hRx = -0.35 + sq; hLz = 1.0 - Math.abs(sq) * 0.5; hRz = -hLz; kL = kR = 0.8; kzL = -0.55; kzR = 0.55;
    R.hem.scale.set(1.12, 0.42, 1.06);
  } else R.hem.scale.set(1, 1, 1);
  R.LL.kn.rotation.z = kzL; R.LR.kn.rotation.z = kzR;
  R.hip.position.y = hipY;
  R.spine.rotation.x = lean + (p.lean || 0); R.spine.rotation.z = p.bend || 0;
  R.L.sh.rotation.set(sLx, 0, sLz); R.R.sh.rotation.set(sRx, 0, sRz); R.L.el.rotation.x = eL; R.R.el.rotation.x = eR;
  R.LL.th.rotation.set(hLx, 0, hLz); R.LR.th.rotation.set(hRx, 0, hRz); R.LL.kn.rotation.x = kL; R.LR.kn.rotation.x = kR;
  R.head.rotation.x = p.pose === 'hold' ? -0.35 : p.pose === 'pull' ? -0.2 : 0; R.head.rotation.z = -(p.bend || 0) * 0.8;
  const idle = p.pose === 'stand' || p.pose === 'clap' || p.pose === 'wave' || p.pose === 'sit' || p.pose === 'sitwave';
  R.head.rotation.y = idle ? Math.sin(ph * 0.21 + p.s * 47) * 0.45 + Math.sin(ph * 0.53 + p.s * 13) * 0.15 : 0;
  R.spine.rotation.x += Math.sin(ph * 0.6 + p.s * 9) * 0.018; // breathing
  if (p.pose === 'stand') { const w = Math.sin(ph * 0.17 + p.s * 23); R.LL.th.rotation.z += w * 0.05; R.LR.th.rotation.z += w * 0.05; R.LL.kn.rotation.x += Math.max(0, w) * 0.12; R.LR.kn.rotation.x += Math.max(0, -w) * 0.12; R.hip.rotation.z = -w * 0.03; } else R.hip.rotation.z = 0;
}
function makeGohei() { // 御幣
  const g = new THREE.Group();
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 1.3, 6), new THREE.MeshStandardMaterial({ color: 0xd8c49a, roughness: 0.7 }));
  stick.position.y = 0.45; g.add(stick);
  const shape = new THREE.Shape();
  const zz = [[0, 0], [0.16, 0], [0.16, -0.14], [0.06, -0.14], [0.06, -0.3], [0.2, -0.3], [0.2, -0.46], [0.08, -0.46], [0.08, -0.62], [0.22, -0.62], [0.22, -0.8], [0.12, -0.8], [0.12, -0.64], [-0.02, -0.64], [-0.02, -0.48], [0.1, -0.48], [0.1, -0.32], [-0.04, -0.32], [-0.04, -0.16], [0, -0.16]];
  shape.moveTo(...zz[0]); for (const [x, y] of zz.slice(1)) shape.lineTo(x, y);
  const pg = new THREE.ShapeGeometry(shape);
  const pm = new THREE.MeshStandardMaterial({ color: 0xf4f2ec, side: THREE.DoubleSide, roughness: 0.8, emissive: 0x111111 });
  for (let k = 0; k < 2; k++) { const m = new THREE.Mesh(pg, pm); m.position.set(0, 1.1, 0); m.rotation.set(0.06, k * Math.PI + 0.25, 0); m.scale.setScalar(0.8); g.add(m); } // two zigzag 紙垂, one each side
  g.matrixAutoUpdate = false;
  return g;
}

// ================================================================ the 御柱
function makeLog({ len = 16, r = 0.55, kami = false, peeled = false, crown = false }) {
  const g = new THREE.Group();
  const side = stdMat(peeled ? TEX.wood : TEX.bark, peeled ? 3 : 4, len / (peeled ? 5 : 3.2), { roughness: peeled ? 0.7 : 0.95, normalScale: new THREE.Vector2(1.4, 1.4) });
  const end = stdMat(TEX.end, 1, 1, { roughness: 0.8 });
  const geo = new THREE.CylinderGeometry(r, r * 0.78, len, 36, 24).rotateX(Math.PI / 2); // +Z = 元口
  const pa = geo.attributes.position;
  for (let i = 0; i < pa.count; i++) {
    const x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i);
    if (Math.hypot(x, y) < 0.05) continue;
    const a = Math.atan2(y, x), k = 1 + 0.03 * Math.sin(a * 3 + z * 0.7) + 0.018 * Math.sin(z * 1.9) + 0.012 * Math.sin(a * 7 - z * 2.3);
    pa.setX(i, x * k); pa.setY(i, y * k + Math.sin(z * 0.18) * 0.06);
  }
  geo.computeVertexNormals();
  const body = new THREE.Mesh(geo, [side, end, end]);
  body.castShadow = true; body.receiveShadow = true; g.add(body);
  if (crown) { // 冠落し
    const c = new THREE.Mesh(new THREE.ConeGeometry(r * 0.8 * 1.05, 1.3, 4).rotateX(-Math.PI / 2).rotateZ(Math.PI / 4), stdMat(TEX.wood, 1, 1, { roughness: 0.6 }));
    c.position.z = -len / 2 - 0.65; c.castShadow = true; g.add(c);
  }
  const ropeMat = stdMat(TEX.rope, 8, 1, { roughness: 0.9 });
  for (const z of [len / 2 - 0.5, len / 2 - 0.9, len / 2 - 1.3, -len / 2 + 0.7]) {
    const t = new THREE.Mesh(new THREE.TorusGeometry(r * (z > 0 ? 1.02 : 0.82), 0.075, 8, 28), ropeMat); t.position.z = z; t.castShadow = true; g.add(t);
  }
  const anchors = { front: V(0, 0, len / 2 + 0.2), rear: V(0, 0, -len / 2 - 0.2), medo: [] };
  if (kami) { // めどでこ
    const poleMat = stdMat(TEX.bark, 2, 3, { roughness: 0.95 });
    const add = (a, b) => {
      const d = b.clone().sub(a), L = d.length();
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.19, L, 14, 4), poleMat);
      m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize());
      m.castShadow = true; g.add(m); anchors.medo.push([a, b]);
      for (const t of [0.25, 0.55]) { const tie = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.04, 6, 14), ropeMat); tie.position.copy(a.clone().lerp(b, t)); tie.quaternion.copy(m.quaternion); tie.rotateX(Math.PI / 2); g.add(tie); }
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
const ROPE_MAT = stdMat(TEX.rope, 1, 30, { roughness: 0.9 });
const WIRE_MAT = new THREE.MeshStandardMaterial({ color: 0x8a8d90, roughness: 0.4, metalness: 0.8 });
class Rope {
  constructor(scene, r = 0.075, mat = ROPE_MAT) {
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat);
    this.mesh.castShadow = true; this.mesh.frustumCulled = false; scene.add(this.mesh); this.r = r;
  }
  set(points) {
    const c = new THREE.CatmullRomCurve3(points);
    this.mesh.geometry.dispose();
    this.mesh.geometry = new THREE.TubeGeometry(c, Math.max(16, points.length * 8), this.r, 7, false);
  }
}
class Particles {
  constructor(scene, max, size, opacity = 1) {
    this.max = max; this.n = 0;
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3); this.life = new Float32Array(max); this.g = new Float32Array(max); this.drag = new Float32Array(max);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    this.geo = geo;
    this.pts = new THREE.Points(geo, new THREE.PointsMaterial({ size, map: TEX.dot.map, vertexColors: true, transparent: true, opacity, depthWrite: false }));
    this.pts.frustumCulled = false; scene.add(this.pts);
  }
  spawn(x, y, z, vx, vy, vz, life, color, g = 9.8, drag = 0) {
    if (this.n >= this.max) return;
    const i = this.n++, j = i * 3;
    this.pos[j] = x; this.pos[j + 1] = y; this.pos[j + 2] = z; this.vel[j] = vx; this.vel[j + 1] = vy; this.vel[j + 2] = vz;
    const c = color instanceof THREE.Color ? color : new THREE.Color(color);
    this.col[j] = c.r; this.col[j + 1] = c.g; this.col[j + 2] = c.b; this.life[i] = life; this.g[i] = g; this.drag[i] = drag;
  }
  update(dt) {
    for (let i = 0; i < this.n; i++) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        const last = --this.n;
        if (i !== last) { for (let k = 0; k < 3; k++) { this.pos[i * 3 + k] = this.pos[last * 3 + k]; this.vel[i * 3 + k] = this.vel[last * 3 + k]; this.col[i * 3 + k] = this.col[last * 3 + k]; } this.life[i] = this.life[last]; this.g[i] = this.g[last]; this.drag[i] = this.drag[last]; }
        i--; continue;
      }
      const j = i * 3, d = Math.exp(-this.drag[i] * dt);
      this.vel[j + 1] -= this.g[i] * dt; this.vel[j] *= d; this.vel[j + 1] *= d; this.vel[j + 2] *= d;
      this.pos[j] += this.vel[j] * dt; this.pos[j + 1] += this.vel[j + 1] * dt; this.pos[j + 2] += this.vel[j + 2] * dt;
    }
    this.geo.setDrawRange(0, this.n);
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.color.needsUpdate = true;
  }
}
const POST_MAT = new THREE.MeshStandardMaterial({ color: 0x6b5038, roughness: 0.9 });
const LINE_MAT = new THREE.MeshStandardMaterial({ color: 0xe8e0c8, roughness: 0.8 });
function fence(scene, x, z0, z1, fy) {
  const pts = [];
  for (let z = z0; z <= z1; z += 4) {
    const y = fy(x, z);
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.15, 6), POST_MAT); p.position.set(x, y + 0.55, z); p.castShadow = true; scene.add(p);
    pts.push(V(x, y + 0.98, z));
  }
  if (pts.length > 1) { const r = new Rope(scene, 0.022, LINE_MAT); r.set(pts); }
}
function crowdAlong(ppl, list) {
  if (list.length > ppl.n) { const k = list.length / ppl.n; list = Array.from({ length: ppl.n }, (_, i) => list[Math.floor(i * k)]); } // keep the crowd spread over the whole course
  list.forEach((q, i) => {
    if (i >= ppl.n) return;
    const p = ppl.ps[i]; Object.assign(p, q);
    const r = Math.random(); p.base = r < 0.12 ? 'wave' : r < 0.25 ? 'clap' : 'stand'; p.pose = p.base; p.s = rand(0.9, 1.06);
    const happi = Math.random() < 0.3;
    const hair = pick(['#141110', '#1c1712', '#141110', '#56524e']);
    ppl.color(i, happi ? pick(HAPPI) : pick(CASUAL), pick(['#2a2a33', '#3a3a48', '#5a4a3a', '#20283a', '#4a4f5a']), { hair, band: happi ? '#f6f4ee' : hair, casual: !happi });
  });
  for (let i = list.length; i < ppl.n; i++) ppl.ps[i].hidden = true;
}
const SAKURA_MAT = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, side: THREE.DoubleSide, map: FOL.blossom.map, normalMap: FOL.blossom.normalMap, alphaTest: 0.5, alphaToCoverage: true });
function sakuraTree(scene, x, y, z, s = 1) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.scale.setScalar(s);
  const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.35, 3.2, 10), TREE_MAT.trunk); tr.position.y = 1.6; tr.castShadow = true; g.add(tr);
  for (let i = 0; i < 7; i++) { const b = new THREE.Mesh(puff(rand(1.0, 1.6)), SAKURA_MAT); const a = i / 7 * 6.28; b.position.set(Math.cos(a) * rand(0.6, 1.5), rand(3.2, 4.6), Math.sin(a) * rand(0.6, 1.5)); b.castShadow = true; g.add(b); }
  scene.add(g);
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
      this.makeScrape();
    }
    if (this.ac.state === 'suspended') this.ac.resume();
    Music.start();
  },
  // the pillar dragging over earth and stones: a low 「ズズズ…」 plus a gritty, grainy upper band, both following the log's speed
  makeScrape() {
    const ac = this.ac, src = ac.createBufferSource(); src.buffer = this.nbuf; src.loop = true;
    const lo = ac.createBiquadFilter(); lo.type = 'bandpass'; lo.frequency.value = 160; lo.Q.value = 0.9;
    const hi = ac.createBiquadFilter(); hi.type = 'bandpass'; hi.frequency.value = 950; hi.Q.value = 1.4;
    const hg = ac.createGain(); hg.gain.value = 0.35;
    const grain = ac.createGain(); grain.gain.value = 0.6; // amplitude wobble = the log catching on stones
    const lfo = ac.createOscillator(); lfo.type = 'triangle'; lfo.frequency.value = 7; const lg = ac.createGain(); lg.gain.value = 0.4; lfo.connect(lg).connect(grain.gain); lfo.start();
    const out = ac.createGain(); out.gain.value = 0;
    src.connect(lo).connect(grain); src.connect(hi).connect(hg).connect(grain); grain.connect(out).connect(this.master); src.start();
    this.scr = { out, lo, hi, lfo };
  },
  scrape(level) { // 0..1
    if (!this.scr) return; const t = this.ac.currentTime, L = clamp(level, 0, 1);
    this.scr.out.gain.setTargetAtTime(L * 0.55, t, 0.15);
    this.scr.lo.frequency.setTargetAtTime(130 + L * 120, t, 0.2); this.scr.hi.frequency.setTargetAtTime(800 + L * 700, t, 0.2);
    this.scr.lfo.frequency.setTargetAtTime(5 + L * 9 + Math.random() * 3, t, 0.3);
  },
  // UI buttons: a dry wooden 「カチッ」 like the festival's 拍子木 clappers
  click() {
    if (!this.ac || !this.on) return; const ac = this.ac, t = ac.currentTime + 0.01;
    for (const [f, v, d] of [[2350, 0.22, 0.05], [3480, 0.1, 0.035], [1180, 0.08, 0.06]]) {
      const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g).connect(this.master); o.start(t); o.stop(t + d + 0.02);
    }
    this.noise(t, 0.03, 3000, 0.12, 'highpass', 0.7);
  },
  // the player is thrown off: air rushing past, falling in pitch
  whoosh() {
    if (!this.ok()) return; const ac = this.ac, t = ac.currentTime;
    const s = ac.createBufferSource(); s.buffer = this.nbuf; s.loop = true; const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.6;
    f.frequency.setValueAtTime(2200, t); f.frequency.exponentialRampToValueAtTime(260, t + 0.75);
    const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.32, t + 0.12); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.8);
    s.connect(f).connect(g).connect(this.master); s.start(t); s.stop(t + 0.85);
  },
  // ...and lands hard: a deep body thump with a dusty scatter (or a splash in the river)
  bodyfall(wet = false) {
    if (!this.ok()) return; const ac = this.ac, t = ac.currentTime;
    const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.25);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.75, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + 0.4);
    this.noise(t, 0.22, 600, 0.3, 'lowpass', 0.8);
    if (wet) { this.noise(t + 0.01, 0.7, 1100, 0.35, 'bandpass', 0.6); this.noise(t + 0.05, 0.5, 2400, 0.12, 'bandpass', 1); }
    else this.noise(t + 0.03, 0.45, 1800, 0.07, 'bandpass', 0.7);
  },
  toggle() { this.on = !this.on; if (this.master) this.master.gain.value = this.on ? 0.7 : 0; return this.on; },
  ok() { return this.baking || (this.ac && this.on && this.ac.state === 'running'); },
  noise(t, dur, freq, vol, type = 'bandpass', q = 1) {
    const s = this.ac.createBufferSource(); s.buffer = this.nbuf; s.loop = true;
    const f = this.ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = this.ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.02, dur / 4)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.master); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  },
  drum(vol = 1) {
    if (!this.ok()) return; const t = this.ac.currentTime;
    const o = this.ac.createOscillator(), g = this.ac.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.28);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + 0.55);
    this.noise(t, 0.06, 1600, 0.25 * vol);
  },
  shout(vol = 1) { // 「ヨイサ！」
    if (!this.ok()) return; const t0 = this.ac.currentTime;
    for (const [dt, dur, pm] of [[0, 0.1, 1.0], [0.11, 0.09, 0.95], [0.21, 0.32, 1.15]]) {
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
  kiyari() { // 木遣り
    if (!this.ok()) return; const t0 = this.ac.currentTime + 0.05; Music.duck(4.5);
    const notes = [[880, 0.25], [988, 0.5], [1175, 0.9], [988, 0.3], [880, 0.35], [988, 0.6], [784, 0.4], [880, 1.3]];
    const o = this.ac.createOscillator(); o.type = 'sawtooth'; const o2 = this.ac.createOscillator(); o2.type = 'triangle';
    const lfo = this.ac.createOscillator(); lfo.frequency.value = 5.8; const lg = this.ac.createGain(); lg.gain.value = 14;
    lfo.connect(lg); lg.connect(o.frequency); lg.connect(o2.frequency);
    const f = this.ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2400; f.Q.value = 3;
    const g = this.ac.createGain(); g.gain.value = 0.0001; o.connect(f); o2.connect(f); f.connect(g).connect(this.master);
    let t = t0;
    for (const [hz, d] of notes) { o.frequency.setTargetAtTime(hz, t, 0.04); o2.frequency.setTargetAtTime(hz, t, 0.04); g.gain.setTargetAtTime(0.06, t, 0.03); g.gain.setTargetAtTime(0.035, t + d * 0.7, 0.05); t += d; }
    g.gain.setTargetAtTime(0.0001, t, 0.15);
    for (const x of [o, o2, lfo]) { x.start(t0); x.stop(t + 0.8); }
  },
  rappa() { // ラッパ隊
    if (!this.ok()) return; let t = this.ac.currentTime + 0.05;
    for (const [hz, d] of [[392, 0.14], [523, 0.14], [659, 0.14], [784, 0.42], [659, 0.14], [784, 0.7]]) {
      for (const det of [-4, 4]) {
        const o = this.ac.createOscillator(); o.type = 'square'; o.frequency.value = hz; o.detune.value = det;
        const f = this.ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2200;
        const g = this.ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05, t + 0.02); g.gain.setValueAtTime(0.05, t + d - 0.04); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
        o.connect(f).connect(g).connect(this.master); o.start(t); o.stop(t + d + 0.02);
      }
      t += d + 0.02;
    }
  },
  cheer(vol = 1) { if (!this.ok()) return; this.noise(this.ac.currentTime, 2.2, 1300, 0.12 * vol, 'bandpass', 0.6); },
  splash() { if (!this.ok()) return; this.noise(this.ac.currentTime, 0.45, 900, 0.18, 'lowpass', 0.7); },
  thud() { if (!this.ok()) return; this.drum(0.6); this.noise(this.ac.currentTime, 0.3, 400, 0.15, 'lowpass'); },
  rumble(vol = 0.2) { if (!this.ok()) return; this.noise(this.ac.currentTime, 0.5, 110, vol, 'lowpass', 0.5); },
  creak() {
    if (!this.ok()) return; const t = this.ac.currentTime;
    const o = this.ac.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(70, t); o.frequency.linearRampToValueAtTime(95, t + 0.25);
    const f = this.ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 500; f.Q.value = 6;
    const g = this.ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.06, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    o.connect(f).connect(g).connect(this.master); o.start(t); o.stop(t + 0.35);
  },
  echoBus() { // mountain echo for crowd voices and the conch
    if (this.echo) return this.echo;
    const ac = this.ac, d = ac.createDelay(1); d.delayTime.value = 0.34; const fb = ac.createGain(); fb.gain.value = 0.32; const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400;
    const inp = ac.createGain(); inp.gain.value = 0.35; inp.connect(d); d.connect(lp).connect(fb).connect(d); lp.connect(this.master);
    return (this.echo = inp);
  },
  voices(t0, dur, vol, n, F1, F2, { rise = 1.06, end = 0.92, lo = 95, hi = 200, spread = 0.09 } = {}) { // n men singing one vowel; F1/F2 = [start, end] formants
    if (LOW && !this.baking) n = Math.max(4, Math.round(n * 0.5)); // live on phones: half the singers (the level is normalised by √n, so it sounds as full)
    const ac = this.ac, out = ac.createGain(); out.gain.value = vol; out.connect(this.master); out.connect(this.echoBus());
    const fm = (F, q, g) => { const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(F[0], t0); f.frequency.linearRampToValueAtTime(F[1] ?? F[0], t0 + dur * 0.8); const gg = ac.createGain(); gg.gain.value = g; f.connect(gg).connect(out); return f; };
    const a = fm(F1, 4, 1.0), b = fm(F2, 6, 0.55), body = fm([F1[0] * 0.45, (F1[1] ?? F1[0]) * 0.45], 1.2, 0.35);
    const lfo = ac.createOscillator(); lfo.frequency.value = 5.2; const lg = ac.createGain(); lg.gain.value = 3; lfo.connect(lg); lfo.start(t0); lfo.stop(t0 + dur + 0.4);
    for (let k = 0; k < n; k++) {
      const o = ac.createOscillator(), g = ac.createGain(), f0 = rand(lo, hi), st = t0 + rand(0, spread), d = dur * rand(0.85, 1.1);
      o.type = 'sawtooth'; o.frequency.setValueAtTime(f0 * 0.9, st); o.frequency.linearRampToValueAtTime(f0 * rise, st + d * 0.35); o.frequency.linearRampToValueAtTime(f0 * end, st + d);
      lg.connect(o.frequency);
      const pk = 0.5 / Math.sqrt(n); g.gain.setValueAtTime(0.0001, st); g.gain.exponentialRampToValueAtTime(pk, st + 0.09); g.gain.setValueAtTime(pk * 0.85, st + d * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, st + d);
      o.connect(g); g.connect(a); g.connect(b); g.connect(body); o.start(st); o.stop(st + d + 0.05);
    }
    const s = ac.createBufferSource(); s.buffer = this.nbuf; s.loop = true; const sg = ac.createGain(); // breath / shout noise
    sg.gain.setValueAtTime(0.0001, t0); sg.gain.exponentialRampToValueAtTime(0.25, t0 + 0.08); sg.gain.exponentialRampToValueAtTime(0.0001, t0 + dur); s.connect(sg); sg.connect(a); sg.connect(b); s.start(t0); s.stop(t0 + dur + 0.05);
  },
  warcry(delay = 0, vol = 1) { // 「オーーッ！」 the whole crowd
    if (!this.ok()) return; const t = this.ac.currentTime + delay;
    this.voices(t, 1.5, 0.9 * vol, 18, [420, 520], [760, 880], { rise: 1.12 });
    this.voices(t + 0.06, 1.3, 0.5 * vol, 10, [380, 470], [700, 820], { lo: 150, hi: 260, rise: 1.1 }); // higher voices, boys and women
    this.noise(t, 1.4, 900, 0.05 * vol, 'bandpass', 0.6);
  },
  gasp(vol = 1) { // 落ちそう！ the crowd's rising 「オーッ…！」
    if (!this.ok()) return; const t = this.ac.currentTime;
    this.voices(t, 1.0, 0.75 * vol, 16, [400, 470], [740, 840], { rise: 1.25, end: 1.3, spread: 0.12 });
    this.voices(t + 0.05, 0.9, 0.4 * vol, 8, [380, 450], [720, 800], { lo: 160, hi: 270, rise: 1.2, end: 1.25 });
  },
  sigh(vol = 1, delay = 0.15) { // 落ちた… the crowd's falling 「アーー…」
    if (!this.ok()) return; const t = this.ac.currentTime + delay;
    if (vol >= 1) Music.duck(3.5); // the whole crowd groans: hold the bed down so it carries
    this.voices(t, 2.6, 1.25 * vol, 22, [800, 620], [1250, 1050], { rise: 1.05, end: 0.6, spread: 0.2 });
    this.voices(t + 0.05, 2.3, 0.7 * vol, 10, [780, 600], [1300, 1080], { lo: 160, hi: 270, rise: 1.04, end: 0.62 });
    this.noise(t, 2.0, 1000, 0.05 * vol, 'bandpass', 0.6);
  },
  kachidoki(delay = 0, vol = 1) { // 勝鬨「エイ、エイ、オーッ！」 (a leader calls, everyone answers)
    if (!this.ok()) return; const t = this.ac.currentTime + delay;
    for (const dt of [0, 0.62]) this.voices(t + dt, 0.36, 0.8 * vol, 6, [560, 330], [1750, 2250], { rise: 1.15, lo: 120, hi: 180, spread: 0.03 });
    this.voices(t + 1.25, 1.7, 1.0 * vol, 20, [430, 520], [760, 880], { rise: 1.14 });
    this.voices(t + 1.3, 1.5, 0.5 * vol, 10, [390, 470], [700, 820], { lo: 150, hi: 260 });
  },
  hyoshigi() { // 拍子木: warning clack-clack
    if (!this.ok()) return; const t0 = this.ac.currentTime;
    for (const dt of [0, 0.11]) {
      const t = t0 + dt, o = this.ac.createOscillator(), g = this.ac.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(2300, t); o.frequency.exponentialRampToValueAtTime(1900, t + 0.04);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.28, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
      o.connect(g).connect(this.master); o.start(t); o.stop(t + 0.08);
      this.noise(t, 0.04, 3000, 0.25, 'bandpass', 4);
    }
  },
  swish() { // 御幣 waving through the air
    if (!this.ok()) return; const t = this.ac.currentTime;
    const s = this.ac.createBufferSource(); s.buffer = this.nbuf; const f = this.ac.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2;
    f.frequency.setValueAtTime(500, t); f.frequency.exponentialRampToValueAtTime(2600, t + 0.16);
    const g = this.ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.06, t + 0.06); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    s.connect(f).connect(g).connect(this.master); s.start(t, Math.random()); s.stop(t + 0.22);
  },
  grip() { if (!this.ok()) return; this.creak(); this.noise(this.ac.currentTime, 0.12, 700, 0.06, 'bandpass', 2); },
  heartbeat() { if (!this.ok()) return; for (const [d, v] of [[0, 0.5], [0.16, 0.35]]) { const t = this.ac.currentTime + d, o = this.ac.createOscillator(), g = this.ac.createGain(); o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.12); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15); o.connect(g).connect(this.master); o.start(t); o.stop(t + 0.16); } },
  scream() { // 「うわぁーっ」
    if (!this.ok()) return; const t = this.ac.currentTime;
    const o = this.ac.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(420, t); o.frequency.linearRampToValueAtTime(520, t + 0.15); o.frequency.exponentialRampToValueAtTime(180, t + 1.0);
    const lfo = this.ac.createOscillator(); lfo.frequency.value = 7; const lg = this.ac.createGain(); lg.gain.value = 18; lfo.connect(lg).connect(o.frequency);
    const f1 = this.ac.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = 900; f1.Q.value = 4;
    const g = this.ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.05);
    o.connect(f1).connect(g).connect(this.master); for (const x of [o, lfo]) { x.start(t); x.stop(t + 1.1); }
  },
  ooh(vol = 1) { // crowd 「おおーっ」 swell
    if (!this.ok()) return; const t = this.ac.currentTime;
    for (let k = 0; k < 8; k++) {
      const o = this.ac.createOscillator(); o.type = 'sawtooth'; const f0 = rand(130, 260); o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(f0 * 1.08, t + 0.9);
      const f = this.ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 520; f.Q.value = 3;
      const g = this.ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.025 * vol, t + 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.3);
      o.connect(f).connect(g).connect(this.master); o.start(t + rand(0, 0.1)); o.stop(t + 1.4);
    }
  },
  whistle() {
    if (!this.ok()) return; const t = this.ac.currentTime;
    const o = this.ac.createOscillator(); o.type = 'sine'; o.frequency.value = 2900;
    const g = this.ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.07, t + 0.02); g.gain.setValueAtTime(0.07, t + 0.18); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + 0.25);
  },
};


// ================================================================ BGM: crowd, taiko and conch (no melody) + ambience
// 16th-note step sequencer scheduled ahead on the audio clock. Melody in the yo scale (D E G A B).
// The BGM is the festival itself: a crowd roar that rises with the danger, sparse taiko, and conch calls
// sounding from different directions, with no melody.
const MOODS = { // crowd: base excitement 0..1, drum: 0 none / 1 sparse / 2 driving / 3 frantic, tempo: drum speed
  title: { crowd: 0.3, drum: 1, tempo: 0.9, river: 0, wind: 0.01 },
  intro: { crowd: 0.25, drum: 1, tempo: 0.85, river: 0, wind: 0.01 },
  yamadashi: { crowd: 0.42, drum: 2, tempo: 1, river: 0, wind: 0.01 },
  wait: { crowd: 0.5, drum: 1, tempo: 0.75, river: 0, wind: 0.015 },
  slide: { crowd: 0.95, drum: 3, tempo: 1.5, river: 0, wind: 0.05 },
  kawagoshi: { crowd: 0.5, drum: 2, tempo: 1.1, river: 0.14, wind: 0.01 },
  tate: { crowd: 0.4, drum: 1, tempo: 0.9, river: 0, wind: 0.02 },
  finale: { crowd: 1, drum: 3, tempo: 1.3, river: 0, wind: 0.05 },
  fallen: { crowd: 0.18, drum: 0, tempo: 0.7, river: 0, wind: 0.01 },
  result: { crowd: 0.6, drum: 2, tempo: 1, river: 0, wind: 0.01 },
};
const DRUM_PAT = { 1: [0.9, 0.45, 1.35], 2: [0.42, 0.18, 0.18, 0.42, 0.66], 3: [0.26, 0.13, 0.13, 0.26, 0.13, 0.13, 0.13, 0.39] };
const Music = {
  timer: null, bus: null, amb: null, crowd: null, mood: MOODS.title, moodName: 'title', extraWind: 0, danger: 0, boost: 0,
  drumT: 0, beat: 0, nextHorn: 0, lastCrowd: 0,
  start() {
    const ac = Snd.ac; if (!ac || this.timer) return;
    this.bus = ac.createGain(); this.bus.gain.value = 0.5; this.bus.connect(Snd.master);
    const bed = (type, f, q) => {
      const src = ac.createBufferSource(); src.buffer = Snd.nbuf; src.loop = true;
      const fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
      const g = ac.createGain(); g.gain.value = 0; src.connect(fl).connect(g).connect(Snd.master); src.start(); return g;
    };
    this.amb = { river: bed('lowpass', 520, 0.7), wind: bed('bandpass', 380, 0.4) };
    this.startCrowd();
    this.drumT = ac.currentTime + 0.3; this.nextHorn = ac.currentTime + 6;
    this.timer = setInterval(() => this.pump(), 40);
    this.set(this.moodName);
  },
  startCrowd() { // many men's voices through vowel formants, plus the hiss of a crowd
    const ac = Snd.ac, out = ac.createGain(); out.gain.value = 0; out.connect(Snd.master); out.connect(Snd.echoBus());
    const n = ac.createBufferSource(); n.buffer = Snd.nbuf; n.loop = true;
    const nf = ac.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 800; nf.Q.value = 0.8;
    const ng = ac.createGain(); ng.gain.value = 0.45; n.connect(nf).connect(ng).connect(out); n.start();
    const f1 = ac.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = 760; f1.Q.value = 4;
    const f2 = ac.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.value = 1180; f2.Q.value = 5;
    const vg = ac.createGain(); vg.gain.value = 1.6; this.vgK = LOW ? 1.4 : 1; f1.connect(vg); f2.connect(vg); vg.connect(out);
    this.vg = vg;
    const voices = [];
    for (let i = 0; i < (LOW ? 8 : 16); i++) { // phones: 8 voices (each a little louder)
      const base = 115 + Math.random() * 190, o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = base;
      const lfo = ac.createOscillator(); lfo.frequency.value = 3 + Math.random() * 4; const lg = ac.createGain(); lg.gain.value = base * 0.03;
      lfo.connect(lg).connect(o.frequency);
      const g = ac.createGain(); g.gain.value = 0; o.connect(g); g.connect(f1); g.connect(f2); o.start(); lfo.start();
      voices.push({ o, g, base });
    }
    this.crowd = { out, nf, f1, f2, voices };
  },
  set(name) { const m = MOODS[name]; if (!m) return; this.moodName = name; this.mood = m; },
  swell(amt) { this.boost = Math.max(this.boost, amt); this.lastCrowd = 0; }, // a momentary 「ワーッ」
  duck(sec = 3) { if (!this.bus || Snd.baking) return; const t = Snd.ac.currentTime; this.bus.gain.cancelScheduledValues(t); this.bus.gain.setTargetAtTime(0.25, t, 0.15); this.bus.gain.setTargetAtTime(0.5, t + sec, 0.6); },
  pump() {
    const ac = Snd.ac; if (!ac || ac.state !== 'running') return;
    const t = ac.currentTime, m = this.mood;
    // taiko: a pattern of gaps, never a tune
    while (m.drum > 0 && this.drumT < t + 0.6) { // schedule 0.6 s ahead: a slow frame on a phone must not leave a hole in the drumming
      const pat = DRUM_PAT[m.drum], gap = pat[this.beat % pat.length] / m.tempo;
      const accent = this.beat % pat.length === 0;
      this.odaiko(Math.max(this.drumT, t), accent ? 0.9 : 0.55);
      if (m.drum >= 2 && !accent && Math.random() < 0.5) this.kara(Math.max(this.drumT, t) + gap * 0.5, 0.6);
      if (m.drum >= 3 && Math.random() < 0.6) this.shime(Math.max(this.drumT, t) + gap * 0.5, 0.45);
      this.drumT += gap; this.beat++;
    }
    if (m.drum === 0) this.drumT = Math.max(this.drumT, t);
    // conch calls from somewhere along the route
    if (t > this.nextHorn) { this.nextHorn = t + rand(14, 26); this.horn(rand(0.35, 0.9), rand(-0.9, 0.9)); }
    // the crowd: louder and higher as the rider gets into trouble; near a fall the 「ワー」 turns into 「オー」
    const c = this.crowd;
    if (t - this.lastCrowd >= 0.15) {
      const dt = Math.min(0.5, t - this.lastCrowd); this.lastCrowd = t;
      this.boost = Math.max(0, this.boost - dt * 0.35);
      const L = clamp(Math.max(m.crowd, this.boost, m.crowd * 0.5 + this.danger * 0.95), 0, 1), o = clamp(this.danger * 1.3, 0, 1);
      c.out.gain.setTargetAtTime(0.03 + Math.pow(L, 1.3) * 0.55, t, 0.35);
      c.nf.frequency.setTargetAtTime(700 + L * 700, t, 0.4);
      this.vg.gain.setTargetAtTime((1.6 + o * 0.8) * this.vgK, t, 0.3); c.f1.frequency.setTargetAtTime(lerp(760, 450, o), t, 0.3); c.f2.frequency.setTargetAtTime(lerp(1180, 800, o), t, 0.3);
      for (const v of c.voices) {
        if (Math.random() < 0.25 + L * 0.4) { const on = Math.random() < 0.3 + L * 0.65; v.g.gain.setTargetAtTime(on ? 0.05 + Math.random() * 0.1 : 0.004, t, 0.15 + Math.random() * 0.3); }
        v.o.frequency.setTargetAtTime(v.base * (1 + L * 0.35 + o * 0.15) * (0.94 + Math.random() * 0.12), t, 0.3);
      }
    }
    this.amb.river.gain.setTargetAtTime(m.river * (0.85 + 0.3 * vnoise(t * 0.6, 1)), t, 0.4);
    this.amb.wind.gain.setTargetAtTime((m.wind + this.extraWind) * (0.6 + 0.8 * vnoise(t * 0.3, 5)), t, 0.5);
  },
  horn(vol, pan, calls = [rand(2.2, 3)]) { // one long low 「ブォーーー」, muffled with distance
    const ac = Snd.ac, lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500 + vol * 1500;
    let dest = lp;
    if (ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = pan; lp.connect(p).connect(Snd.master); } else lp.connect(Snd.master);
    let t = ac.currentTime + 0.05;
    for (const d of calls) { this.horagai(t, d, vol, d < 1, dest); t += d + 0.3; }
  },
  odaiko(t, v) {
    const ac = Snd.ac, o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.35);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.9 * v, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    o.connect(g).connect(this.bus); o.start(t); o.stop(t + 0.95);
    const n = ac.createBufferSource(); n.buffer = Snd.nbuf; const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 300;
    const ng = ac.createGain(); ng.gain.setValueAtTime(0.5 * v, t); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    n.connect(f).connect(ng).connect(this.bus); n.start(t, Math.random()); n.stop(t + 0.15);
  },
  shime(t, v) {
    const ac = Snd.ac, o = ac.createOscillator(), g = ac.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(520, t); o.frequency.exponentialRampToValueAtTime(330, t + 0.06);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.32 * v, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    o.connect(g).connect(this.bus); o.start(t); o.stop(t + 0.14);
    const n = ac.createBufferSource(); n.buffer = Snd.nbuf; const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2600; f.Q.value = 1.5;
    const ng = ac.createGain(); ng.gain.setValueAtTime(0.22 * v, t); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    n.connect(f).connect(ng).connect(this.bus); n.start(t, Math.random()); n.stop(t + 0.07);
  },
  kara(t, v) { // wooden click on the drum's rim
    const ac = Snd.ac, o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(1500, t); o.frequency.exponentialRampToValueAtTime(1100, t + 0.03);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.14 * v, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    o.connect(g).connect(this.bus); o.start(t); o.stop(t + 0.06);
    const n = ac.createBufferSource(); n.buffer = Snd.nbuf; const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 5;
    const ng = ac.createGain(); ng.gain.setValueAtTime(0.12 * v, t); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
    n.connect(f).connect(ng).connect(this.bus); n.start(t, Math.random()); n.stop(t + 0.04);
  },
  horagai(t, dur, v = 1, short = false, dest = null) { // 法螺貝: one low, steady 「ブォーーー」 — fixed pitch, fixed tone colour
    const ac = Snd.ac, f0 = 98, d = Math.max(1.2, dur);
    const o1 = ac.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = f0;
    const o2 = ac.createOscillator(); o2.type = 'square'; o2.frequency.value = f0; o2.detune.value = 4;
    const mix = ac.createGain(); const m2 = ac.createGain(); m2.gain.value = 0.45;
    o1.connect(mix); o2.connect(m2).connect(mix);
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.9; lp.frequency.value = 900;
    const fm = ac.createBiquadFilter(); fm.type = 'peaking'; fm.frequency.value = 450; fm.Q.value = 1.2; fm.gain.value = 6;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.2 * v, t + 0.25); g.gain.setValueAtTime(0.2 * v, t + d - 0.35); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    mix.connect(lp).connect(fm).connect(g).connect(dest || this.bus); if (dest) g.connect(Snd.echoBus());
    const n = ac.createBufferSource(); n.buffer = Snd.nbuf; n.loop = true; const nf = ac.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 600; nf.Q.value = 0.8;
    const ng = ac.createGain(); ng.gain.setValueAtTime(0.0001, t); ng.gain.exponentialRampToValueAtTime(0.02 * v, t + 0.2); ng.gain.exponentialRampToValueAtTime(0.0001, t + d);
    n.connect(nf).connect(ng).connect(dest || this.bus);
    for (const x of [o1, o2, n]) { x.start(t); x.stop(t + d + 0.05); }
  },
  blast(dur = 2.4, v = 1.3, delay = 0) { if (this.bus && Snd.ok()) this.horagai(Snd.ac.currentTime + 0.05 + delay, dur, v, false, Snd.master); },
};

// ---- pre-rendered crowd voices: the many-oscillator shouts are rendered once, offline, while the title is up,
// then played back as plain buffers. Nothing heavy is built during play, so a busy phone no longer drops audio.
const BAKE = [ // name, variants, seconds (with the echo tail), how to render it
  ['shout', 3, 0.9, () => Snd.shout(1)], ['warcry', 3, 2.4, () => Snd.warcry(0, 1)], ['gasp', 3, 1.9, () => Snd.gasp(1)],
  ['sigh', 2, 3.6, () => Snd.sigh(1, 0)], ['kachidoki', 1, 3.8, () => Snd.kachidoki(0, 1)], ['ooh', 3, 1.7, () => Snd.ooh(1)],
  ['scream', 2, 1.4, () => Snd.scream()], ['kiyari', 1, 5.6, () => Snd.kiyari()], ['rappa', 1, 1.7, () => Snd.rappa()],
];
const Baked = { buf: {}, ready: false, done: 0, total: BAKE.reduce((a, b) => a + b[1], 0), waiters: [] };
const LIVE = {}; for (const [name] of BAKE) LIVE[name] = Snd[name];
function playBaked(name, vol = 1, delay = 0) {
  if (!Snd.ok()) return; const list = Baked.buf[name], ac = Snd.ac;
  const s = ac.createBufferSource(); s.buffer = list[Math.floor(Math.random() * list.length)];
  const g = ac.createGain(); g.gain.value = vol; s.connect(g).connect(Snd.master); s.start(ac.currentTime + delay);
}
async function bakeSounds() {
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (OAC) {
    try {
      const SR = 32000;
      for (const [name, variants, dur, fn] of BAKE) {
        Baked.buf[name] = [];
        for (let v = 0; v < variants; v++) {
          const oc = new OAC(1, Math.ceil(SR * dur), SR);
          const save = { ac: Snd.ac, master: Snd.master, echo: Snd.echo, nbuf: Snd.nbuf };
          const nb = oc.createBuffer(1, SR, SR), d = nb.getChannelData(0); for (let i = 0; i < SR; i++) d[i] = Math.random() * 2 - 1;
          Snd.ac = oc; Snd.master = oc.createGain(); Snd.master.connect(oc.destination); Snd.echo = null; Snd.nbuf = nb; Snd.baking = true;
          try { fn(); } finally { Object.assign(Snd, save); Snd.baking = false; }
          Baked.buf[name].push(await oc.startRendering());
          Baked.done++; Baked.onProgress && Baked.onProgress();
        }
        Snd[name] = name === 'kiyari' ? function () { if (!Snd.ok()) return; Music.duck(4.5); playBaked('kiyari', 1, 0.05); }
          : name === 'sigh' ? function (vol = 1, delay = 0.15) { if (!Snd.ok()) return; if (vol >= 1) Music.duck(3.5); playBaked('sigh', vol, delay); }
          : name === 'warcry' || name === 'kachidoki' ? function (delay = 0, vol = 1) { playBaked(name, vol, delay); }
          : function (vol = 1) { playBaked(name, vol); };
      }
    } catch (e) { console.warn('sound bake failed; using live synthesis', e); for (const k in LIVE) Snd[k] = LIVE[k]; }
  }
  Baked.ready = true; Baked.done = Baked.total; Baked.onProgress && Baked.onProgress();
  for (const w of Baked.waiters) w(); Baked.waiters.length = 0;
}
const soundsReady = () => (Baked.ready ? Promise.resolve() : new Promise((r) => Baked.waiters.push(r)));
bakeSounds();

// ================================================================ input
const input = { down: { A: false, L: false, R: false }, hit: { A: false, L: false, R: false }, mode: 'A' };
const KEYMAP = { ' ': 'A', Enter: 'A', z: 'A', Z: 'A', ArrowUp: 'A', ArrowDown: 'A', ArrowLeft: 'L', a: 'L', A: 'L', ArrowRight: 'R', d: 'R', D: 'R' };
const keyDown = { A: false, L: false, R: false };
const ptrs = new Map();
function refreshDown() { for (const k of ['A', 'L', 'R']) input.down[k] = keyDown[k]; for (const z of ptrs.values()) input.down[z] = true; }
window.addEventListener('keydown', (e) => {
  if (e.key === 'm' || e.key === 'M') { toggleMute(); return; }
  if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') { if (game.screen === 'play') setPaused(true); else if (game.screen === 'pause') resumeFromPause(); return; }
  const k = KEYMAP[e.key]; if (!k) return;
  e.preventDefault(); Snd.unlock();
  if (cardVisible()) { if (!e.repeat) cardKey(k); return; }
  if (!e.repeat) input.hit[k] = true;
  keyDown[k] = true; refreshDown();
});
window.addEventListener('keyup', (e) => { const k = KEYMAP[e.key]; if (!k) return; keyDown[k] = false; refreshDown(); });
window.addEventListener('blur', () => { keyDown.A = keyDown.L = keyDown.R = false; ptrs.clear(); refreshDown(); });
const touch = document.getElementById('touch');
function zoneAt(x) { if (input.mode === 'LRA') return x < VW * 0.3 ? 'L' : x > VW * 0.7 ? 'R' : 'A'; if (input.mode === 'LR') return x < VW / 2 ? 'L' : 'R'; return 'A'; }
touch.addEventListener('pointerdown', (e) => {
  e.preventDefault(); Snd.unlock(); if (e.pointerType !== 'mouse') input.touch = true;
  const z = zoneAt(e.clientX); ptrs.set(e.pointerId, z); input.hit[z] = true; refreshDown();
  try { touch.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
});
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) touch.addEventListener(ev, (e) => { ptrs.delete(e.pointerId); refreshDown(); });
touch.addEventListener('contextmenu', (e) => e.preventDefault());
const muteBtn = document.getElementById('mute');
function refreshMuteLabel() { muteBtn.textContent = t(Snd.on ? 'mute_on' : 'mute_off'); muteBtn.setAttribute('aria-label', t('mute_label')); }
function toggleMute() { Snd.unlock(); Snd.toggle(); refreshMuteLabel(); Snd.click(); }
refreshMuteLabel();
muteBtn.addEventListener('click', toggleMute);

// ================================================================ cards
const card = document.getElementById('card');
let cardHandlers = {};
function showCard(html, handlers = {}) {
  card.innerHTML = html; card.classList.remove('hidden'); cardHandlers = handlers;
  card.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); Snd.unlock(); Snd.click(); const h = cardHandlers[b.dataset.act]; if (h) h(b); }));
  Ads.setBanner(!!handlers.banner);
}
function hideCard() { card.classList.add('hidden'); cardHandlers = {}; Ads.setBanner(false); }
function cardVisible() { return !card.classList.contains('hidden'); }
function cardKey(k) { if (k === 'A' && cardHandlers.go) cardHandlers.go(card.querySelector('[data-act=go]')); else if (k === 'L' && cardHandlers.left) cardHandlers.left(); else if (k === 'R' && cardHandlers.right) cardHandlers.right(); }

// ================================================================ HUD helpers
const STREAKS = Array.from({ length: 46 }, () => ({ a: Math.random() * 6.283, r: Math.random(), l: 0.4 + Math.random() * 0.6 }));
function speedLines(sp) { // streaks rushing past the edges of the view
  const k = clamp((sp - 2) / 10, 0, 1); if (k <= 0) return;
  const cx = VW / 2, cy = VH * 0.45, R = Math.hypot(VW, VH) / 2;
  hc.save(); hc.lineCap = 'round';
  for (const s of STREAKS) {
    s.r += 0.035 + sp * 0.004; if (s.r > 1) { s.r = 0; s.a = Math.random() * 6.283; s.l = 0.4 + Math.random() * 0.6; }
    const r0 = R * (0.45 + s.r * 0.55), r1 = r0 + R * 0.12 * s.l * (0.5 + k), c = Math.cos(s.a), si = Math.sin(s.a);
    hc.strokeStyle = `rgba(255,255,255,${0.6 * k * Math.sin(s.r * Math.PI)})`; hc.lineWidth = 1.5 + 2.5 * s.l;
    hc.beginPath(); hc.moveTo(cx + c * r0, cy + si * r0); hc.lineTo(cx + c * r1, cy + si * r1); hc.stroke();
  }
  hc.restore();
}
const FONT_G = '"Hiragino Kaku Gothic ProN","Yu Gothic","Noto Sans JP","Meiryo",sans-serif';
const FONT_M = '"Hiragino Mincho ProN","Yu Mincho","YuMincho","Noto Serif JP",serif';
function txt(str, x, y, size, color = '#fff', align = 'center', font = FONT_G, strokeW = 4) {
  hc.font = `bold ${size}px ${font}`; hc.textAlign = align; hc.textBaseline = 'middle';
  if (strokeW) { hc.lineJoin = 'round'; hc.lineWidth = strokeW; hc.strokeStyle = 'rgba(20,10,5,.85)'; hc.strokeText(str, x, y); }
  hc.fillStyle = color; hc.fillText(str, x, y);
}
function rrect(x, y, w, h, r) { hc.beginPath(); hc.moveTo(x + r, y); hc.arcTo(x + w, y, x + w, y + h, r); hc.arcTo(x + w, y + h, x, y + h, r); hc.arcTo(x, y + h, x, y, r); hc.arcTo(x, y, x + w, y, r); hc.closePath(); }
function panel(x, y, w, h) { rrect(x, y, w, h, 10); hc.fillStyle = 'rgba(20,12,6,.55)'; hc.fill(); hc.strokeStyle = 'rgba(255,230,180,.35)'; hc.lineWidth = 1.5; hc.stroke(); }
function bar(x, y, w, h, f, color, bg = 'rgba(255,255,255,.18)') { rrect(x, y, w, h, h / 2); hc.fillStyle = bg; hc.fill(); if (f > 0) { rrect(x, y, Math.max(h, w * clamp(f, 0, 1)), h, h / 2); hc.fillStyle = color; hc.fill(); } }
const pops = [];
function popText(text, color = '#ffd34d', size = 40, y = 0.36) { pops.push({ text, color, size, t: 0, y }); }
function drawPops(dt) {
  for (let i = pops.length - 1; i >= 0; i--) {
    const p = pops[i]; p.t += dt;
    if (p.t > 1.0) { pops.splice(i, 1); continue; }
    const a = 1 - smooth(0.6, 1.0, p.t), sc = 1 + 0.4 * (1 - smooth(0, 0.15, p.t));
    let size = Math.min(p.size, VW / 9) * sc;
    hc.font = `bold ${size}px ${FONT_M}`; const w = hc.measureText(p.text).width + 12; if (w > VW * 0.92) size *= VW * 0.92 / w; // long pop-ups ("神業！ +286　12連続") shrink to fit
    hc.globalAlpha = a; txt(p.text, VW / 2, VH * p.y - p.t * 40, size, p.color, 'center', FONT_M, 6); hc.globalAlpha = 1;
  }
}
function topBar(title, right) { // returns the y the score line ended up on (it drops below the progress bar when the screen is too narrow)
  const s = Math.min(1, VW / 700), ts = 22 * s + 4;
  hc.font = `bold ${ts}px ${FONT_M}`; const tw = hc.measureText(title).width;
  panel(10, 10, tw + 28, 44); txt(title, 24, 32, ts, '#ffe9b8', 'left', FONT_M, 0);
  if (!right) return 32;
  const rs = Math.min(20, VW / 22); hc.font = `bold ${rs}px ${FONT_G}`; const rw = hc.measureText(right).width;
  const mx = VW - Math.max(86, muteBtn.offsetWidth + 26); // left edge of the sound button (its label is longer in some languages)
  const fits = 10 + tw + 28 + 16 + rw <= mx;
  const y = fits ? 32 : 116;
  txt(right, fits ? mx : VW - 16, y, rs, '#ffd34d', 'right');
  return y;
}
function btn(x, y, w, h, label, on, hl, size = 34) {
  rrect(x, y, w, h, 14);
  hc.fillStyle = on ? 'rgba(255,200,110,.75)' : hl ? 'rgba(255,255,255,.3)' : 'rgba(0,0,0,.32)'; hc.fill();
  hc.strokeStyle = hl ? '#ffd34d' : 'rgba(255,255,255,.5)'; hc.lineWidth = hl ? 4 : 2; hc.stroke();
  txt(label, x + w / 2, y + h / 2, size, '#fff', 'center', FONT_G, 0);
}

// ================================================================ the rider (player) model
// difficulty: later acts shake harder (k = base + step * act progress 0..1); a tired grip lets more of a jolt through
// 難しさ：後の幕ほど揺れが強い（base + step × 幕の進み具合）。mul は幕ごとの元々の難しさの差をならす補正、slide は木落しの滑走中の揺れ
const HARD = { base: 0.8, step: 0.5, leak: 0.0, slide: 0.75, mul: { Kiotoshi: 0.92, Kawagoshi: 0.7, Tatemashira: 1.35 } };
function actLevel() { const n = game.order.length; return n > 1 ? clamp(game.idx / (n - 1), 0, 1) : 0; }
class Rider {
  constructor() {
    this.b = 0; this.bv = 0; this.grip = false; this.stam = 1; this.fallen = false; this.mie = 0; this.jolts = []; this.bumpT = 0.6; this.shake = 0; this.mieStep = 0; this.onJolt = null; this.saved = 0; this.hit = 0;
    this.hard = 1; this.waza = 0; this.combo = 0; this.maxCombo = 0; this.gripAt = -9; this.grades = { kami: 0, mi: 0, ok: 0 };
  }
  get mult() { return 1 + 0.25 * Math.min(this.combo, 8); } // up to ×3 for a streak of well-timed grips
  schedule(t, str, label, dir) { this.jolts.push({ t, str, label, dir: dir || (Math.random() < 0.5 ? -1 : 1), done: false }); }
  upcoming(now) { let best = null; for (const j of this.jolts) if (!j.done && j.t - now <= 1.25 && (!best || j.t < best.t)) best = j; return best; }
  update(dt, now, active, env) {
    if (this.fallen) return;
    if (!active) { this.grip = false; this.bv += -this.b * 4 * dt; this.bv *= Math.exp(-3 * dt); this.b += this.bv * dt; this.stam = Math.min(1, this.stam + dt * 0.3); this.shake *= Math.exp(-5 * dt); return; }
    const g = input.down.A && this.stam > 0.01;
    if (g && !this.grip) { Snd.grip(); this.gripAt = now; this.stam = Math.max(0, this.stam - 0.06); } // each new grab costs a little: no free mashing
    this.grip = g;
    for (const j of this.jolts) if (!j.warned && !j.done && j.t - now <= 1.25) { j.warned = true; Snd.hyoshigi(); }
    if (g && this.stam < 0.3) { this.hbT = (this.hbT || 0) - dt; if (this.hbT <= 0) { this.hbT = 0.7; Snd.heartbeat(); } }
    if (g) this.stam = Math.max(0, this.stam - dt * 0.3 * (env.drain || 1));
    else this.stam = Math.min(1, this.stam + dt * 0.24 * (env.recover ?? 1));
    this.bumpT -= dt;
    if (this.bumpT <= 0) { this.bumpT = rand(0.3, 0.75); this.bv += rand(-1, 1) * (env.noise ?? 0.3) * (g ? 0.35 : 1); }
    this.bv += this.b * (env.instab ?? 1.2) * (g ? 0.35 : 1) * dt;
    const pw = g ? 2.0 : 4.2;
    if (input.down.L) this.bv -= pw * dt;
    if (input.down.R) this.bv += pw * dt;
    if (g) this.bv += -this.b * 1.4 * dt;
    this.bv *= Math.exp(-1.3 * dt); this.b += this.bv * dt;
    for (const j of this.jolts) {
      if (j.done || now < j.t) continue;
      j.done = true;
      this.bv += j.dir * j.str * this.hard * (g ? 0.2 + HARD.leak * (1 - this.stam) : 1); this.shake = 0.12 + 0.18 * j.str;
      if (g) { // the later you grab before the jolt, the better
        const lead = now - this.gripAt, grade = lead >= 0.06 && lead <= 0.4 ? 'kami' : lead <= 0.8 ? 'mi' : 'ok';
        this.saved++; this.grades[grade]++;
        if (grade !== 'ok') { this.combo++; this.maxCombo = Math.max(this.maxCombo, this.combo); }
        const pts = Math.round({ kami: 60, mi: 30, ok: 10 }[grade] * j.str * this.mult); this.waza += pts;
        const [txt, col] = { kami: [t('g_kami'), '#ffe14d'], mi: [t('g_mi'), '#a6f0a0'], ok: [t('g_ok'), '#d8e8d0'] }[grade];
        popText(`${txt} +${pts}${this.combo >= 2 ? `　${t('combo_n', { n: this.combo })}` : ''}`, col, grade === 'kami' ? 42 : 34, 0.42);
        if (grade === 'kami') Snd.ooh(0.9);
      } else { this.hit++; this.combo = 0; popText(t('hit'), '#ffb08a', 40, 0.42); }
      Snd.rumble(0.25 + j.str * 0.1); Snd.creak(); Music.swell(0.55 + j.str * 0.15); if (this.onJolt) this.onJolt(j);
    }
    if (!g && Math.abs(this.b) < 0.7) { // 見栄: waving the 御幣. Riskier leans earn more, and a streak multiplies it
      this.mie += dt * 6 * (env.cheer ?? 1) * (1 + 2.5 * Math.abs(this.b)) * this.mult;
      this.swT = (this.swT || 0) - dt; if (this.swT <= 0) { this.swT = 0.45; Snd.swish(); }
      if (this.mie >= this.mieStep + 100) { this.mieStep += 100; popText(t(Math.abs(this.b) > 0.45 ? 'mie_big' : 'mie'), '#ffd34d', 28, 0.5); Snd.ooh(0.8); Music.swell(0.8); }
    }
    this.gaspT = (this.gaspT || 0) - dt;
    if (Math.abs(this.b) > 0.72 && !this.wasEdge && this.gaspT <= 0) { this.gaspT = 2.2; Snd.gasp(0.7 + Math.abs(this.b) * 0.4); }
    this.wasEdge = Math.abs(this.b) > 0.6;
    this.shake *= Math.exp(-5 * dt);
    if (Math.abs(this.b) >= 1) { this.b = Math.sign(this.b); this.fallen = true; }
  }
}

// ================================================================ stages
const game = { shrine: 'kami', results: [], order: [], idx: 0, retries: 0, screen: 'title', paused: false };
const once = (f) => { let busy = false; return async (...a) => { if (busy) return; busy = true; try { await f(...a); } finally { busy = false; } }; };
const LYRICS = ['lyr1', 'lyr2', 'lyr3', 'lyr4', 'lyr5']; // i18n keys
const TOUCH_FIRST = NATIVE || matchMedia('(pointer: coarse)').matches; // phones: explain the on-screen controls, not the keyboard
const HOWTO = () => `<h2>${t('howto')}</h2>
  <p>${t('ht_intro')}</p>
  <h3>${t('ht_ctl')}</h3>
  <table>${[['ctl_lean', '<kbd>←</kbd> <kbd>→</kbd>', 'ctl_lean_touch'], ['ctl_grip', t('ctl_grip_key'), 'ctl_grip_touch'], ['ctl_mute', '<kbd>M</kbd>', 'ctl_mute_touch']]
    .map(([k, key, tk]) => `<tr><td>${t(k)}</td>${TOUCH_FIRST ? `<td>${t(tk)}</td>` : `<td>${key}</td><td>${t(tk)}</td>`}</tr>`).join('')}</table>
  <h3>${t('ht_read')}</h3>
  <p>${t('read_intro')}</p>
  <ul>${['read_tilt', 'read_danger', 'read_jolt', 'read_tired'].map((k) => `<li>${t(k)}</li>`).join('')}</ul>
  <h3>${t('ht_score')}</h3>
  <table>${['dist', 'waza', 'combo', 'mie', 'clear'].map((k) => `<tr><td>${t('sc_' + k + '_k')}</td><td>${t('sc_' + k)}</td></tr>`).join('')}</table>
  <h3>${t('ht_tips')}</h3>
  <ul>${['tip1', 'tip2', 'tip3'].map((k) => `<li>${t(k)}</li>`).join('')}</ul>
  <h3>${t('ht_flow')}</h3>
  <table>${[1, 2, 3, 4].map((i) => `<tr><td>${t('s' + i)}</td><td>${t('flow' + i)}</td></tr>`).join('')}</table>
  <p>${t('ht_shrines')}</p>
  <div class="row foot"><button data-act="back">${t('back')}</button></div>`;

class Stage {
  constructor() { this.phase = 'intro'; this.t = 0; this.pt = 0; this.scene = null; this.fallData = []; this.done = false; }
  init() {
    this.build();
    this.phase = 'intro'; this.t = 0; input.mode = 'A'; Music.set('intro'); Music.extraWind = 0;
    const d = this.info();
    game.screen = 'intro';
    showCard(`<h2>${d.no}　${d.title}<span class="kana">${d.kana}</span></h2>
      <div class="row"><button data-act="go">${t('ride')}</button></div>`, { go: () => this.begin() });
  }
  begin() { if (this.phase !== 'intro') return; hideCard(); game.screen = 'play'; this.phase = 'play'; this.pt = 0; Music.blast(1.9); Snd.warcry(1.7); Music.swell(0.8); Music.set(this.mood || 'yamadashi'); this.start(); }
  finish() {
    if (this.phase !== 'play') return;
    this.phase = 'result'; input.mode = 'A';
    if (!this.R.fallen) { Music.set('result'); Snd.kachidoki(0.6); }
    const r = this.result(); r.score = Math.round(Math.max(0, r.score));
    const showResult = () => {
      if (cur !== this) return;
      game.results.push({ title: this.info().title, score: r.score, ok: !this.R.fallen });
      game.screen = 'stageResult';
      const last = game.idx + 1 >= game.order.length;
      showCard(`<h2>${r.head}</h2>${r.lines.map((l) => `<p>${l}</p>`).join('')}<div class="big">${t('pts', { n: r.score })}</div>
        <div class="row foot"><button data-act="go">${t(last ? 'see_results' : 'next_act')}</button></div>`,
      { banner: true, go: once(async () => { if (!last) await Ads.showInterstitial(); nextStage(); }) });
    };
    if (this.R.fallen && Ads.rewardAvailable && game.retries < MAX_RETRY) this.offerRetry(showResult);
    else setTimeout(showResult, this.R.fallen ? 400 : 1800);
  }
  offerRetry(next) { // the most painful miss is being thrown off: a rewarded ad lets you ride this act again (from its start)
    game.screen = 'retry';
    let left = 7, done = false;
    const finishWith = (f) => { if (done) return; done = true; clearInterval(timer); f(); };
    const draw = () => showCard(`<h2>${t('fell')}</h2><p style="text-align:center">${t('retry_q')}</p>
      <div class="row"><button data-act="retry">${t('retry_btn', { n: MAX_RETRY - game.retries })}</button><button class="alt" data-act="go">${t('give_up')}　${left}</button></div>`,
    { retry: () => finishWith(async () => {
      const res = await Ads.showRewarded();
      if (res === 'rewarded' && cur === this) { game.retries++; setStage(new game.order[game.idx]()); } else next();
    }), go: () => finishWith(next) });
    const timer = setInterval(() => { left--; if (left <= 0) finishWith(next); else if (!done && game.screen === 'retry') { const b = card.querySelector('[data-act=go]'); if (b) b.textContent = `${t('give_up')}　${left}`; } }, 1000);
    draw();
  }
  update(dt) { this.t += dt; if (this.phase === 'play') this.pt += dt; this.tick(dt); }
  dispose() {
    if (!this.scene) return;
    const keepGeo = new Set([...Object.values(GEO.hi), ...Object.values(GEO.lo), TREE.fir, TREE.trunk, TREE.leaf, TREE.ltrunk, GRASS_GEO]);
    const keepMat = new Set([SKY_MAT, GRASS_MAT, ...Object.values(MAT_P), ...Object.values(TREE_MAT), ROPE_MAT, WIRE_MAT, POST_MAT, LINE_MAT, SAKURA_MAT]);
    this.scene.traverse((o) => {
      if (o.geometry && !keepGeo.has(o.geometry)) o.geometry.dispose();
      if (o.material) for (const m of [].concat(o.material)) {
        if (keepMat.has(m)) continue;
        for (const k of ['map', 'normalMap']) if (m[k] && !SHARED_TEX.has(m[k])) m[k].dispose();
        m.dispose();
      }
    });
  }
  cam(pos, look, k, dt) {
    const c = camera.position;
    c.set(damp(c.x, pos.x, k, dt), damp(c.y, pos.y, k, dt), damp(c.z, pos.z, k, dt));
    this._look = this._look || look.clone();
    this._look.set(damp(this._look.x, look.x, k, dt), damp(this._look.y, look.y, k, dt), damp(this._look.z, look.z, k, dt));
    camera.lookAt(this._look);
  }
  snapCam(pos, look) { camera.position.copy(pos); this._look = look.clone(); camera.lookAt(look); }
  // ---- player rider plumbing
  setupRider(group, ppl, idx, ground) {
    this.rg = group; this.rp = ppl; this.ri = idx; this.ground = ground;
    this.R = new Rider(); this.fallBody = null; this.fallT = 0; this.progAtFall = 0;
    const p = ppl.ps[idx]; p.hidden = false;
    p.gohei = makeGohei(); group.add(p.gohei); p.smooth = true;
    ppl.color(idx, '#b3242a', '#f2efe6', { obi: '#f2efe6', band: '#f6f4ee', skin: '#e3b893', hair: '#141110' });
    this.fallenP = new People(12); this.fallenP.ps.forEach((q) => (q.hidden = true)); this.scene.add(this.fallenP.group);
    this.npc = []; for (let i = 0; i < ppl.n; i++) if (i !== idx && !ppl.ps[i].hidden) this.npc.push(i);
    this.R.onJolt = (j) => { if (Math.random() < 0.18 * j.str) this.dropNPC(); };
  }
  npcAlive() { return this.npc.filter((i) => !this.rp.ps[i].hidden).length; }
  riderTick(dt, env) {
    const R = this.R, play = this.phase === 'play', active = play && !this.done;
    if (play) input.mode = 'LRA';
    const k = (HARD.base + HARD.step * actLevel()) * (HARD.mul[this.constructor.name] ?? 1); R.hard = k;
    env = { ...env, instab: (env.instab ?? 1.2) * k, noise: (env.noise ?? 0.3) * k };
    if (!R.fallen) { R.update(dt, this.pt, active, env); if (R.fallen) this.playerFall(); }
    const p = this.rp.ps[this.ri];
    if (!R.fallen) {
      const tee = active && !R.grip && Math.abs(R.b) > 0.7, tired = R.grip ? Math.pow(1 - R.stam, 2) : 0;
      p.pose = R.grip ? 'hold' : tee ? 'teeter' : active || this.done ? 'sitwave' : 'sit';
      this.leanV = damp(this.leanV || 0, R.b, 14, dt);
      p.roll = (p.roll0 || 0) + this.leanV * 1.05 + (Math.random() - 0.5) * tired * 0.12; // trembling arms when the grip is giving out
      p.bend = this.leanV * 0.5;
      p.ph += dt * (tee ? 6 + Math.abs(R.b) * 8 : 4);
    }
    const warn = active && !R.fallen && R.upcoming(this.pt); // co-riders grab the log when they see a jolt coming
    for (const i of this.npc) {
      const q = this.rp.ps[i]; if (q.pose0 === undefined) q.pose0 = q.pose;
      q.pose = warn ? 'hold' : q.pose0; q.ph += dt * 3; q.roll = (q.roll0 || 0) + Math.sin(this.t * 2 + i) * 0.04 + R.b * 0.15;
    }
    if (R.fallen && play) { this.fallT += dt; if (this.fallT > 2.8) this.finish(); }
    this.fallTick(dt);
  }
  velocity() { return V(); }
  playerFall() {
    const p = this.rp.ps[this.ri]; p.hidden = true;
    this.progAtFall = this.progress();
    const w = this.rg.localToWorld(V(p.x, p.y + 0.7, p.z));
    const o = this.rg.localToWorld(V()), sd = this.rg.localToWorld(V(-Math.sign(this.R.b || 1), 0, 0)).sub(o).normalize();
    const vel = this.velocity().multiplyScalar(0.7).addScaledVector(sd, rand(3, 4.5)).add(V(0, rand(2.5, 4), 0));
    this.fallBody = this.spawnFallen(w, vel, '#b3242a', '#f2efe6');
    if (this.fallBody) this.fallBody.player = true;
    Snd.whoosh(); Snd.scream(); Snd.sigh(1.3, 0.55); Music.set('fallen'); popText(t('fell'), '#ff8a7a', 50);
  }
  spawnFallen(w, vel, top, pants) {
    const i = this.fallData.length, f = this.fallenP.ps[i]; if (!f) return null;
    Object.assign(f, { hidden: false, x: w.x, y: w.y, z: w.z, pose: 'fall', pitch: 0, roll: 0 }); this.fallenP.color(i, top, pants);
    const d = { p: f, v: vel, spin: V(rand(-4, 4), 0, rand(-6, 6)), rest: false }; this.fallData.push(d); return d;
  }
  dropNPC() {
    const alive = this.npc.filter((i) => !this.rp.ps[i].hidden); if (!alive.length) return;
    const i = pick(alive), p = this.rp.ps[i]; p.hidden = true;
    const w = this.rg.localToWorld(V(p.x, p.y + 0.7, p.z)), o = this.rg.localToWorld(V());
    const sd = this.rg.localToWorld(V(pick([-1, 1]), 0, 0)).sub(o).normalize();
    this.spawnFallen(w, this.velocity().multiplyScalar(0.6).addScaledVector(sd, rand(2.5, 4)).add(V(0, rand(2, 3.5), 0)), '#efece2', '#1b2230');
    popText(t('mate_fell'), '#ffc0a0', 30, 0.3); Snd.sigh(0.6);
  }
  fallTick(dt) {
    if (!this.fallenP) return;
    for (const f of this.fallData) {
      if (f.rest) continue; const p = f.p;
      f.v.y -= 9.8 * dt; p.x += f.v.x * dt; p.y += f.v.y * dt; p.z += f.v.z * dt; p.pitch += f.spin.x * dt; p.roll += f.spin.z * dt;
      const g = this.ground(p.x, p.z);
      if (p.y <= g) { if (!f.landed) { f.landed = true; if (f.player) Snd.bodyfall(this instanceof Kawagoshi && (this.wet || 0) > 0.3); else Snd.thud(); } p.y = g; f.v.multiplyScalar(0.5); f.v.y = Math.abs(f.v.y) * 0.25; f.spin.multiplyScalar(0.5); if (f.v.length() < 0.7) { f.rest = true; p.pitch = -Math.PI / 2; p.roll = 0; p.y = g + 0.14; } }
    }
    this.fallenP.update();
  }
  visual() {
    const R = this.R; if (!R || this.phase !== 'play' || R.fallen) return { danger: 0, fatigue: 0 };
    return { danger: smooth(0.5, 0.95, Math.abs(R.b)), fatigue: R.grip ? Math.pow(1 - R.stam, 1.6) * 0.95 : Math.max(0, 0.35 - R.stam) };
  }
  camRoll(dt) { // the camera rides with the player: the horizon tilts as they lean
    const R = this.R, tgt = R && !R.fallen && this.phase !== 'intro' ? -R.b * 0.3 : 0;
    this.rollV = damp(this.rollV || 0, tgt, 7, dt); camera.rotateZ(this.rollV);
  }
  playerWorld() { const p = this.rp.ps[this.ri]; return this.rg.localToWorld(V(p.x, p.y + 1.1, p.z)); }
  riderCam(dt, { back = 4.3, up = 1.5, ahead = 8, lookDown = 1.5, k = 5, minY = null, flat = 0.5, side = null } = {}) {
    if (this.R.fallen && this.fallBody) { const fp = this.fallBody.p; this.cam(V(fp.x + 6, fp.y + 4, fp.z - 7), V(fp.x, fp.y + 0.5, fp.z), 3, dt); return; }
    const pw = this.playerWorld(), o = this.rg.localToWorld(V());
    const fwd = this.rg.localToWorld(V(0, 0, 1)).sub(o); fwd.y *= flat; fwd.normalize();
    const pos = pw.clone().addScaledVector(fwd, -back); pos.y += up;
    const px = this.rp.ps[this.ri].x, rt = this.rg.localToWorld(V(1, 0, 0)).sub(o); rt.y = 0; rt.normalize();
    pos.addScaledVector(rt, side ?? (px > 0.2 ? 0.9 : px < -0.2 ? -0.9 : 0.7));
    if (minY) pos.y = Math.max(pos.y, minY(pos));
    const look = pw.clone().addScaledVector(fwd, ahead); look.y -= lookDown;
    const j = this.R.upcoming(this.pt), sh = this.R.shake + (j && this.phase === 'play' ? 0.03 * (1 - clamp((j.t - this.pt) / 1.25, 0, 1)) : 0); // the log starts to tremble before a jolt
    // speed: the view widens, the camera buzzes and the wind roars the faster the pillar goes
    const sp = this.R.fallen ? 0 : Math.min(24, this.velocity().length()); this.speed = sp;
    const sv = sh + sp * 0.0025;
    pos.x += rand(-sv, sv); pos.y += rand(-sv, sv); pos.z += rand(-sv, sv);
    camera.fov = damp(camera.fov, BASE_FOV + sp * 0.8, 3, dt); camera.updateProjectionMatrix();
    if (!(this instanceof Tatemashira)) Music.extraWind = sp * 0.0045;
    this.scrapeL = this instanceof Tatemashira ? 0 : clamp(this.velocity().length() / 14, 0, 1) * (1 - 0.75 * clamp(this.wet || 0, 0, 1)); // floating in the river: less scraping
    this.cam(pos, look, k, dt); this.camRoll(dt);
  }
  riderHud(title, prog, label) {
    const R = this.R;
    speedLines(this.phase === 'play' ? this.speed || 0 : 0);
    const sy = this.scoreY = topBar(title, t('hud_score', { w: Math.floor(R.waza), m: Math.floor(R.mie) }));
    if (R.combo >= 2 && this.phase === 'play' && !R.fallen) txt(t('hud_combo', { n: R.combo, x: R.mult.toFixed(2).replace(/0$/, '') }), VW - 16, sy > 32 ? sy + 26 : 116, 18, '#ffe14d', 'right', FONT_M, 4);
    const w = Math.min(420, VW - 40), x = (VW - w) / 2;
    panel(x - 10, 62, w + 20, 34); bar(x, 72, w, 14, prog, '#e8b64c'); txt(label, x + w / 2, 79, 13, '#fff', 'center', FONT_G, 3);
    if (this.phase !== 'play' || R.fallen) return;
    if (input.touch) {
      const bw = Math.min(110, VW * 0.24), bh = 58, yb = VH - bh - 18;
      hc.globalAlpha = 0.55;
      btn(14, yb, bw, bh, '←', input.down.L, false);
      btn(VW - 14 - bw, yb, bw, bh, '→', input.down.R, false);
      const gw = Math.min(180, VW * 0.34); btn((VW - gw) / 2, yb, gw, bh, t('grip_btn'), R.grip, false, Math.min(20, VW / 20));
      hc.globalAlpha = 1;
    } else if (this.pt < 7) {
      hc.globalAlpha = clamp(7 - this.pt, 0, 1) * 0.9;
      txt(t('hint_pc'), VW / 2, VH - 26, Math.min(16, VW / 40), '#fff', 'center', FONT_G, 3);
      hc.globalAlpha = 1;
    }
  }
  result() {
    const R = this.R, ok = !R.fallen, prog = ok ? 1 : this.progAtFall, clean = ok && R.hit === 0;
    const score = 500 * prog + R.waza + R.mie + (ok ? 100 : 0) + (clean ? 100 : 0);
    const ti = this.info().title, G = R.grades;
    return {
      head: t(ok ? 'res_ok' : 'res_fail', { t: ti }), score,
      lines: [ok ? t('res_line_ok') + (clean ? '　' + t('res_clean') : '') : t('res_line_fail', { p: Math.floor(prog * 100) }),
        t('res_waza', { w: Math.floor(R.waza), k: G.kami, m: G.mi, o: G.ok, c: R.maxCombo }),
        t('res_mie', { m: Math.floor(R.mie), a: this.npcAlive(), n: this.npc.length })],
    };
  }
  lyricHud() {
    if (this.lyricT > 0 && this.phase === 'play') {
      const y = this.scoreY > 32 ? 160 : 104; // below the score line when that had to drop down (narrow screens)
      hc.globalAlpha = Math.min(1, this.lyricT); panel(16, y, Math.min(330, VW - 32), 56);
      txt(t('kiyari'), 30, y + 16, 13, '#ffd34d', 'left', FONT_G, 0); txt('♪ ' + this.lyric, 30, y + 38, Math.min(19, VW / 24), '#fff', 'left', FONT_M, 0); hc.globalAlpha = 1;
    }
  }
}

// ---------------------------------------------------------------- 第一幕 山出し
class Yamadashi extends Stage {
  info() {
    return {
      no: t('act1'), title: t('s1'), kana: t('s1_sub'),
    };
  }
  build() {
    const kami = game.shrine === 'kami';
    const S = this.scene = baseScene({});
    this.goal = 150;
    const ground = this.groundF = (x, z) => {
      const ax = Math.abs(x);
      return smooth(10, 60, ax) * ((ax - 10) * 0.12 + (fbm(x / 70, z / 70, 4) - 0.4) * 34) + smooth(4.5, 9, ax) * 0.25 + (fbm(x / 9, z / 9, 2) - 0.5) * 0.25 * smooth(5, 8, ax);
    };
    terrainMesh(S, -520, 520, -420, 620, 150, 150, ground, stdMat(TEX.grass, 160, 160));
    stripMesh(S, 9.5, -80, 300, 190, ground, stdMat(TEX.dirt, 2.5, 80));
    grassField(S, ground, -32, 32, -40, 200, 15000, (x) => Math.abs(x) > 5.3);
    farRidge(S, 0, 100);
    const fir = [], broad = [];
    for (let i = 0; i < 2600; i++) { const s = i % 2 ? 1 : -1, x = s * (13 + Math.pow(Math.random(), 1.3) * 480), z = rand(-400, 600); (Math.random() < 0.82 ? fir : broad).push([x, ground(x, z), z, rand(1.2, 2.3)]); }
    forest(S, fir, broad);
    for (let i = 0; i < 10; i++) { const s = i % 2 ? 1 : -1, x = s * rand(11, 16), z = rand(10, 180); sakuraTree(S, x, ground(x, z), z, rand(0.9, 1.3)); }
    const spec = this.spec = new People(480, { shadow: false, stride: 3 }), list = [];
    for (let i = 0; i < 480; i++) { const s = i % 2 ? 1 : -1, row = (i >> 1) % 3, z = rand(-30, this.goal + 30), x = s * (5.7 + row * 0.85 + rand(-0.2, 0.2)); list.push({ x, y: ground(x, z), z, yaw: s > 0 ? -Math.PI / 2 + rand(-0.4, 0.4) : Math.PI / 2 + rand(-0.4, 0.4) }); }
    crowdAlong(spec, list); S.add(spec.group);
    fence(S, 5.05, -30, this.goal + 30, ground); fence(S, -5.05, -30, this.goal + 30, ground);
    const gz = this.goal + 12, poleM = stdMat(TEX.bark, 1, 2);
    for (const x of [-4.6, 4.6]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 8, 12), poleM); p.position.set(x, 4, gz); p.castShadow = true; S.add(p); }
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 11, 10).rotateZ(Math.PI / 2), poleM); beam.position.set(0, 7.6, gz); S.add(beam);
    const ban = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.5), new THREE.MeshStandardMaterial({ map: bannerTex('木落し坂'), side: THREE.DoubleSide, roughness: 0.8 })); ban.position.set(0, 6.4, gz); ban.rotation.y = Math.PI; S.add(ban);
    const cv = this.convoy = new THREE.Group(); S.add(cv);
    const log = this.log = makeLog({ kami }); log.position.y = log.userData.r; cv.add(log);
    const r = log.userData.r;
    const riders = this.riders = new People(12); let k = 0, player = -1;
    const seat = (x, y, z) => { Object.assign(riders.ps[k], { x, y, z, pose: 'sit', rad: r }); riders.color(k, pick(['#efece2', '#efece2', '#1d3a7a']), '#1b2230'); return k++; };
    for (const z of [-5, -2.2, 0.6, 3.4]) seat(0, r * 2, z);
    if (kami) { for (const [a, b] of log.userData.anchors.medo) for (const t of a.z > 0 ? [0.5, 0.82] : [0.7]) { const i = seat(0, 0, 0); seatMedo(riders.ps[i], a, b, t, r); if (player < 0 && a.x > 0 && a.z > 0 && t === 0.5) player = i; } }
    else player = seat(0, r * 2, 6.2);
    for (let i = k; i < riders.n; i++) riders.ps[i].hidden = true;
    cv.add(riders.group);
    const pull = this.pullers = new People(120, { stride: 2 }); let j = 0;
    const districts = ['#1d3a7a', '#a8232a', '#d9a521', '#2b6338'];
    for (const rx of [-1.5, 1.5]) for (const off of [-0.45, 0.45]) for (let i = 0; i < 30; i++) {
      Object.assign(pull.ps[j], { x: rx + off, y: 0, z: 11 + i * 1.3 + rand(-0.2, 0.2), pose: 'pull', s: rand(0.93, 1.05) });
      pull.color(j, districts[Math.floor(i / 8) % 4], pick(PANTS), { obi: '#f2efe6' }); j++;
    }
    cv.add(pull.group);
    for (const sx of [-1, 1]) { const rope = new Rope(cv, 0.085); rope.set([V(sx * 0.2, 0.8, 8.2), V(sx * 0.8, 0.9, 9.6), V(sx * 1.5, 0.98, 11.5), V(sx * 1.5, 1.0, 30), V(sx * 1.5, 1.0, 50)]); }
    this.fx = new Particles(S, 500, 0.6, 0.55);
    Object.assign(this, { dist: 0, vel: 0, pullT: 1.2, beats: 0, cheer: 0, lyric: '', lyricT: 0, li: 0 });
    this.setupRider(cv, riders, player, ground);
    this.snapCam(V(18, 9, -16), V(0, 1.5, 4));
  }
  get mood() { return 'yamadashi'; }
  progress() { return clamp(this.dist / this.goal, 0, 1); }
  velocity() { return V(0, 0, this.vel); }
  start() {
    this.sing();
    for (let t = 3; t < 27; t += rand(2.2, 3.4)) this.R.schedule(t, rand(1.3, 2.0), pick(['大曳き', 'くぼみ', '石を踏んだ', '綱が張った']));
  }
  sing() { this.lyric = t(LYRICS[this.li++ % LYRICS.length]); this.lyricT = 3.4; Snd.kiyari(); }
  tick(dt) {
    const play = this.phase === 'play';
    if (play && !this.done && !this.R.fallen) {
      this.pullT -= dt;
      if (this.pullT <= 0) { this.pullT = 0.8; this.beats++; Snd.drum(1); Snd.shout(0.8); Music.swell(0.6); this.vel += 2.7; this.cheer = 0.45; this.R.bv += rand(-0.22, 0.22); if (this.beats % 8 === 0) this.sing(); }
    }
    this.vel *= Math.exp(-0.6 * dt); this.dist += this.vel * dt;
    this.convoy.position.z = this.dist; this.convoy.updateMatrixWorld(true);
    this.cheer = Math.max(0, this.cheer - dt); this.lyricT -= dt;
    this.riderTick(dt, { instab: 1.1, noise: 0.32, cheer: 1.4 });
    if (play && !this.done && !this.R.fallen && this.dist >= this.goal) { this.done = true; Snd.cheer(1.4); Snd.rappa(); popText(t('arrived1'), '#ffd34d', 46); this.finish(); }
    for (const p of this.pullers.ps) { p.ph += this.vel * dt * 2.6 + dt * 0.2; p.lean = this.cheer > 0.3 ? 0.12 : 0; }
    this.pullers.update();
    this.log.rotation.z = Math.sin(this.dist * 0.9) * 0.015 + this.R.b * 0.03; this.log.position.y = this.log.userData.r + Math.abs(Math.sin(this.t * 7)) * Math.min(1, this.vel) * 0.025;
    this.riders.update();
    for (const p of this.spec.ps) { const near = Math.abs(p.z - this.dist) < 35; p.pose = near && this.cheer > 0 ? 'cheer' : p.base; p.ph += dt * 6; }
    this.spec.update();
    if (this.vel > 0.6) for (let i = 0; i < 2; i++) this.fx.spawn(rand(-0.6, 0.6), 0.25, this.dist - 8, rand(-1, 1), rand(0.4, 1.2), rand(-1, 0), 1.6, '#c2ab8a', -0.25, 1);
    this.fx.update(dt);
    if (this.phase === 'intro') { const a = this.t * 0.25; this.cam(V(Math.sin(a) * 4.5, 7 + Math.sin(a * 0.7) * 1.5, this.dist - 17), V(0, 1.6, this.dist + 4), 2, dt); }
    else this.riderCam(dt);
    aimSun(this.scene, V(0, 0, this.dist + 6));
  }
  hud() { this.riderHud(`${t('act1')}　${t('s1')}`, this.progress(), t('hud1', { d: Math.floor(this.dist), g: this.goal })); this.lyricHud(); }
}

// ---------------------------------------------------------------- 第二幕 木落し
class Kiotoshi extends Stage {
  info() {
    return {
      no: t('act2'), title: t('s2'), kana: t('s2_sub'),
    };
  }
  build() {
    const kami = game.shrine === 'kami';
    const a = this.a = (kami ? 27 : 34) * DEG, L = this.L = kami ? 60 : 95;
    const H = this.H = L * Math.sin(a), zEnd = this.zEnd = L * Math.cos(a);
    const gy = this.gy = (z) => (z < 0 ? H : z < zEnd ? H - z * Math.tan(a) : 0);
    const ground = this.groundF = (x, z) => { const ax = Math.abs(x); return gy(z) + smooth(28, 70, ax) * ((ax - 28) * 0.3 + (fbm(x / 60, z / 60, 4) - 0.4) * 30) + (fbm(x / 8, z / 8, 2) - 0.5) * 0.3 * smooth(7, 10, ax); };
    const S = this.scene = baseScene({});
    terrainMesh(S, -500, 500, -420, 560, 160, 420, ground, stdMat(TEX.grass, 160, 160));
    stripMesh(S, 13, -30, zEnd + 60, 360, ground, stdMat(TEX.dirt, 3, 50));
    grassField(S, ground, -34, 34, -30, zEnd + 50, 13000, (x) => Math.abs(x) > 7.2);
    farRidge(S, 0, 100);
    const fir = [], broad = [];
    for (let i = 0; i < 2600; i++) { const s = i % 2 ? 1 : -1, x = s * (32 + Math.pow(Math.random(), 1.3) * 460), z = rand(-400, 540); (Math.random() < 0.8 ? fir : broad).push([x, ground(x, z), z, rand(1.2, 2.4)]); }
    for (let i = 0; i < 260; i++) { const x = rand(-200, 200), z = rand(-400, -40); if (Math.abs(x) > 16) fir.push([x, ground(x, z), z, rand(1.4, 2.4)]); }
    forest(S, fir, broad);
    for (let i = 0; i < 8; i++) { const s = i % 2 ? 1 : -1, x = s * rand(26, 32), z = rand(-20, zEnd + 30); sakuraTree(S, x, ground(x, z), z, rand(1, 1.4)); }
    fence(S, 7, -20, zEnd + 40, ground); fence(S, -7, -20, zEnd + 40, ground);
    const spec = this.spec = new People(720, { shadow: false, stride: 3 }), list = [];
    for (let i = 0; i < 720; i++) { const s = i % 2 ? 1 : -1, x = s * (8 + Math.pow(Math.random(), 1.2) * 19), z = rand(-25, zEnd + 45); list.push({ x, y: ground(x, z), z, yaw: s > 0 ? -Math.PI / 2 + rand(-0.5, 0.5) : Math.PI / 2 + rand(-0.5, 0.5) }); }
    crowdAlong(spec, list); S.add(spec.group);
    const lg = this.logG = new THREE.Group(); S.add(lg);
    const log = this.log = makeLog({ kami }); lg.add(log);
    const r = log.userData.r;
    const riders = this.riders = new People(10); let k = 0, player = -1;
    const seat = (x, y, z) => { Object.assign(riders.ps[k], { x, y, z, pose: 'sit', rad: r }); riders.color(k, pick(['#efece2', '#1d3a7a', '#a8232a']), '#1b2230'); return k++; };
    for (const z of kami ? [-5, -2, 1, 4] : [-6.4, -4.6, -2.8, -1, 0.8, 2.6, 4.4]) seat(0, r, z);
    if (kami) { for (const [aa, bb] of log.userData.anchors.medo) if (aa.z > 0) for (const t of [0.5, 0.82]) { const i = seat(0, 0, 0); seatMedo(riders.ps[i], aa, bb, t); if (player < 0 && aa.x > 0 && t === 0.5) player = i; } }
    else player = seat(0, r, 6.3);
    for (let i = k; i < riders.n; i++) riders.ps[i].hidden = true;
    lg.add(riders.group);
    const pull = this.pullers = new People(80, { stride: 2 }); let j = 0;
    for (const rx of [-1.6, 1.6]) for (const off of [-0.45, 0.45]) for (let i = 0; i < 20; i++) { Object.assign(pull.ps[j], { x: rx + off, y: 0, z: zEnd + 12 + i * 1.4, pose: 'pull' }); pull.color(j, ['#1d3a7a', '#a8232a', '#2b6338'][i % 3], pick(PANTS)); j++; }
    S.add(pull.group);
    const hold = this.holders = new People(24); j = 0;
    for (const rx of [-1.4, 1.4]) for (let i = 0; i < 12; i++) { Object.assign(hold.ps[j], { x: rx + (i % 2 ? 0.45 : -0.45), y: H, z: -16 - i * 1.3, pose: 'brace' }); hold.color(j, '#d9a521', '#1b2230'); j++; }
    S.add(hold.group);
    this.ropes = [new Rope(S), new Rope(S), new Rope(S, 0.07), new Rope(S, 0.07)];
    this.fx = new Particles(S, 1000, 0.8, 0.6);
    Object.assign(this, { s: -6.5, sT: -6.5, v: 0, sub: 'wait', endT: 0, cheer: 0, landSched: false, heaves: 0, heaveT: 0, lyric: '', lyricT: 0 });
    this.setupRider(lg, riders, player, ground);
    this.placeLog();
    this.snapCam(V(24, H + 8, -16), V(0, H - 2, 2));
  }
  get mood() { return 'wait'; }
  progress() { return clamp((this.s + 6.5) / (this.L + 6.5), 0, 1); }
  velocity() { const { pitch } = this.path(this.s); return V(0, -Math.sin(pitch), Math.cos(pitch)).multiplyScalar(this.v); }
  path(s) {
    const a = this.a, H = this.H, L = this.L, r = this.log.userData.r;
    const top = V(0, H + r, s), slope = V(0, H - s * Math.sin(a) + r * Math.cos(a), s * Math.cos(a) + r * Math.sin(a)), flat = V(0, r, this.zEnd + (s - L));
    const k1 = smooth(-2.5, 2.5, s), k2 = smooth(L - 3, L + 3, s);
    return { p: top.lerp(slope, k1).lerp(flat, k2), pitch: a * k1 * (1 - k2) };
  }
  placeLog() { const { p, pitch } = this.path(this.s); this.logG.position.copy(p); this.logG.rotation.set(pitch, 0, this.R ? this.R.b * 0.06 : 0); this.logG.updateMatrixWorld(true); }
  start() {
    Snd.kiyari(); this.lyric = t('lyr_kiotoshi'); this.lyricT = 3.4;
    for (let k = 0; k < 5; k++) this.R.schedule(1.8 + k * 0.7, k === 4 ? 2.0 : rand(0.5, 0.8), k === 4 ? '傾くぞ！' : 'ヨイサ');
  }
  scheduleSlide() {
    const acc = this.a > 30 * DEG ? 4.6 : 3.7, dur = Math.sqrt(2 * this.L / acc);
    for (let t = 0.7; t < dur - 0.7; t += rand(0.6, 1.0)) this.R.schedule(this.slideStart + t, rand(1.3, 2.1) * HARD.slide, pick(['段差', 'うねり', '大揺れ', '跳ねた']));
  }
  tick(dt) {
    const play = this.phase === 'play', R = this.R;
    this.cheer = Math.max(0, this.cheer - dt); this.lyricT -= dt;
    let env = { instab: 0.9, noise: 0.22, cheer: 1.3 };
    if (play && this.sub === 'wait' && this.pt > 1.8) this.sub = 'push';
    if (this.sub === 'push') {
      this.heaveT -= dt;
      if (play && this.heaveT <= 0 && this.heaves < 5) { this.heaveT = 0.7; this.heaves++; this.sT += 1.38; Snd.shout(0.9); Snd.creak(); this.cheer = 0.35; for (let i = 0; i < 8; i++) this.fx.spawn(rand(-1, 1), this.H + 0.2, this.s + 8, rand(-1, 1), rand(0.5, 1.5), rand(0, 2), 1.2, '#b09474', 3, 1); }
      this.s = damp(this.s, this.sT, 7, dt);
      if (this.s >= -0.02) { this.s = 0; this.sub = 'slide'; this.v = 1.5; Snd.cheer(1.5); Snd.rumble(0.5); popText(t('pop_kiotoshi'), '#ffd34d', 56); Music.set('slide'); Music.blast(2.2); Snd.warcry(0.2, 1.2); Music.swell(1); this.slideStart = this.pt; this.scheduleSlide(); }
    } else if (this.sub === 'slide') {
      const onSlope = this.s < this.L;
      if (onSlope) this.v = Math.min(this.v + (this.a > 30 * DEG ? 4.6 : 3.7) * dt, 24); else this.v = Math.max(0, this.v - 7 * dt);
      this.s += this.v * dt;
      if (!this.landSched && onSlope && (this.L - this.s) / Math.max(this.v, 1) < 1.15) { this.landSched = true; R.schedule(this.pt + (this.L - this.s) / Math.max(this.v, 1), 2.2, '着地！'); }
      env = onSlope ? { instab: 1.5, noise: 0.45 + this.v * 0.025, cheer: 3 } : { instab: 0.8, noise: 0.15, cheer: 2 };
      if (this.v > 2) for (let i = 0; i < 4; i++) { const w = this.logG.localToWorld(V(rand(-0.6, 0.6), -0.45, rand(-8, 8))); this.fx.spawn(w.x, w.y, w.z, rand(-2, 2), rand(1, 3.5), rand(-1, 1), 2, '#b8a07e', 1.5, 0.8); }
      if (!onSlope && this.v <= 0.05 && play && !this.done && !R.fallen) { this.endT += dt; if (this.endT > 0.6) { this.done = true; Snd.cheer(1.6); Snd.rappa(); popText(t('made_it'), '#ffd34d', 54); this.finish(); } }
    }
    this.riderTick(dt, env);
    this.placeLog();
    this.riders.update();
    for (const p of this.pullers.ps) p.ph += (this.sub === 'slide' ? 4 : 0.6) * dt;
    this.pullers.update(); this.holders.update();
    const lz = this.logG.position.z;
    for (const p of this.spec.ps) { p.pose = (this.sub === 'slide' && Math.abs(p.z - lz) < 30) || this.cheer > 0 ? 'cheer' : p.base; p.ph += dt * 7; }
    this.spec.update();
    const fr = this.logG.localToWorld(this.log.userData.anchors.front.clone()), rr = this.logG.localToWorld(this.log.userData.anchors.rear.clone());
    for (let k = 0; k < 2; k++) {
      const sx = k ? 1 : -1, pts = [fr.clone().add(V(sx * 0.2, 0, 0))], zt = this.zEnd + 12;
      if (fr.z > zt - 1) pts.push(V(sx * 1.6, 1, fr.z + 3));
      else for (let i = 1; i <= 6; i++) { const z = lerp(fr.z, zt, i / 6); pts.push(V(sx * lerp(0.3, 1.6, i / 6), this.gy(z) + lerp(0.6, 1, i / 6), z)); }
      this.ropes[k].set(pts);
      const ht = V(sx * 1.4, this.H + 1, -16), pts2 = [rr.clone().add(V(sx * 0.2, 0, 0))];
      if (this.sub !== 'slide') pts2.push(V(sx * 0.8, this.H + 0.8, lerp(rr.z, ht.z, 0.5)), ht);
      else { const sl = rr.clone().lerp(ht, 0.5); sl.y = Math.max(this.gy(sl.z), this.H) + 0.2; pts2.push(sl, ht); }
      this.ropes[k + 2].set(pts2);
    }
    this.fx.update(dt);
    if (this.phase === 'intro') { const an = this.t * 0.12; this.cam(V(Math.cos(an) * 26, this.H + 10, -6 + Math.sin(an) * 26), V(0, this.H - 3, 6), 2, dt); }
    else this.riderCam(dt, { flat: 0.6, minY: (p) => this.groundF(p.x, p.z) + 1.4 });
    aimSun(this.scene, this.logG.position);
  }
  hud() { this.riderHud(`${t('act2')}　${t('s2')}`, this.progress(), this.sub === 'slide' ? `${Math.floor(clamp(this.s, 0, this.L))} / ${this.L} m` : t('hud2_top')); this.lyricHud(); }
}

// ---------------------------------------------------------------- 第三幕 川越し（上社）
class Kawagoshi extends Stage {
  info() {
    return {
      no: t('act3'), title: t('s3'), kana: t('s3_sub'),
    };
  }
  build() {
    const S = this.scene = baseScene({});
    const prof = this.gy = (z) => (z < -1 ? 0 : z < 3 ? lerp(0, -1.8, smooth(-1, 3, z)) : z < 25 ? -1.8 + (fbm(z / 4, 3, 2) - 0.5) * 0.4 : z < 30 ? lerp(-1.8, 0, smooth(25, 30, z)) : 0);
    const bank = (x, z) => (fbm(x / 11, z / 5 + 7, 3) - 0.5) * 0.9 * (Math.exp(-((z - 1.5) ** 2) / 6) + Math.exp(-((z - 27.5) ** 2) / 6)) * smooth(3, 8, Math.abs(x));
    const ground = this.groundF = (x, z) => prof(z) + bank(x, z) + smooth(45, 140, Math.abs(z - 14)) * ((fbm(x / 70, z / 70, 4) - 0.35) * 40 + (Math.abs(z - 14) - 45) * 0.1) + (z < -2 || z > 30 ? (fbm(x / 8, z / 8, 2) - 0.5) * 0.3 : 0);
    this.wy = -0.45;
    terrainMesh(S, -520, 520, -420, 460, 160, 300, ground, stdMat(TEX.grass, 160, 140));
    stripMesh(S, 1040, -2.5, 31.5, 70, (x, z) => ground(x, z) - 0.03, stdMat(TEX.gravel, 200, 8));
    grassField(S, ground, -60, 60, -30, 60, 13000, (x, z) => z < -3 || z > 32.5);
    const wn = rep(TEX.waterN, 60, 4); this.wn = wn.normalMap;
    const wmat = new THREE.MeshPhysicalMaterial({ color: 0x1f454b, roughness: 0.04, metalness: 0, normalMap: wn.normalMap, normalScale: new THREE.Vector2(0.4, 0.4), transparent: true, opacity: 0.84, envMapIntensity: 1.3 });
    const wt = this.wTime = { value: 0 };
    wmat.onBeforeCompile = (sh) => { // two ripple layers at different scales and speeds, so the pattern never visibly repeats
      sh.uniforms.wTime = wt;
      sh.fragmentShader = 'uniform float wTime;\n' + sh.fragmentShader.replace('#include <normal_fragment_maps>', `
        vec3 n1 = texture2D(normalMap, vNormalMapUv).xyz * 2.0 - 1.0;
        vec3 n2 = texture2D(normalMap, vNormalMapUv * 0.31 + vec2(wTime * 0.011, -wTime * 0.017)).xyz * 2.0 - 1.0;
        vec3 n3 = texture2D(normalMap, vNormalMapUv * 2.3 + vec2(-wTime * 0.06, wTime * 0.023)).xyz * 2.0 - 1.0;
        vec3 mapN = normalize(vec3(n1.xy + n2.xy * 1.2 + n3.xy * 0.5, n1.z));
        mapN.xy *= normalScale;
        normal = normalize(tbn * mapN);`);
    };
    const water = new THREE.Mesh(new THREE.PlaneGeometry(1040, 30).rotateX(-Math.PI / 2), wmat);
    water.position.set(0, this.wy, 14); S.add(water);
    { // river stones: on the banks and breaking the surface mid-stream
      const rg = new THREE.IcosahedronGeometry(1, 2), pa = rg.attributes.position;
      for (let k = 0; k < pa.count; k++) { const x = pa.getX(k), y = pa.getY(k), z = pa.getZ(k), f = 0.8 + vnoise(x * 1.7 + 3, z * 1.7 + y * 2) * 0.45; pa.setXYZ(k, x * f, y * f * 0.6, z * f); }
      rg.computeVertexNormals();
      const list = [];
      for (let i = 0; i < 260; i++) { const x = rand(-110, 110), z = Math.random() < 0.5 ? rand(-1.5, 3.5) : rand(25, 30); if (Math.abs(x) > 5) list.push([x, ground(x, z), z, rand(0.25, 1.1)]); }
      for (let i = 0; i < 50; i++) { const x = rand(-90, 90), z = rand(5, 23); if (Math.abs(x) > 6) list.push([x, this.wy - 0.15, z, rand(0.35, 0.9)]); }
      const im = new THREE.InstancedMesh(rg, stdMat(TEX.gravel, 0.6, 0.6, { color: 0x9a948a, roughness: 0.85 }), list.length), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color();
      list.forEach(([x, y, z, sc], i) => { q.setFromEuler(new THREE.Euler(rand(-0.2, 0.2), rand(0, 6.28), rand(-0.2, 0.2))); m4.compose(V(x, y - sc * 0.15, z), q, V(sc * rand(0.9, 1.5), sc, sc)); im.setMatrixAt(i, m4); im.setColorAt(i, col.setHSL(0.08, 0.06, rand(0.35, 0.6))); });
      im.castShadow = im.receiveShadow = true; S.add(im);
    }
    farRidge(S, 0, 50);
    const fir = [], broad = [];
    for (let i = 0; i < 2400; i++) { const x = rand(-500, 500), z = Math.random() < 0.5 ? rand(-400, -16) : rand(46, 450); if (Math.abs(x) > 14 || Math.abs(z - 14) > 60) (Math.random() < 0.75 ? fir : broad).push([x, ground(x, z), z, rand(1.2, 2.3)]); }
    forest(S, fir, broad);
    for (let i = 0; i < 8; i++) { const x = rand(-60, 60), z = i % 2 ? rand(36, 42) : rand(-14, -9); if (Math.abs(x) > 10) sakuraTree(S, x, ground(x, z), z, rand(1, 1.4)); }
    const spec = this.spec = new People(480, { shadow: false, stride: 3 }), list = [];
    for (let i = 0; i < 480; i++) { const bank = i % 2, x = rand(-70, 70); if (Math.abs(x) < 8) continue; const z = bank ? rand(31, 38) : rand(-9, -2); list.push({ x, y: ground(x, z), z, yaw: bank ? Math.PI + rand(-0.4, 0.4) : rand(-0.4, 0.4) }); }
    crowdAlong(spec, list); S.add(spec.group);
    const lg = this.logG = new THREE.Group(); S.add(lg);
    const log = this.log = makeLog({ kami: true }); lg.add(log);
    const r = log.userData.r;
    const riders = this.riders = new People(9); let k = 0, player = -1;
    for (const z of [-5, -2, 1, 4]) { Object.assign(riders.ps[k], { x: 0, y: r, z, pose: 'sit', rad: r }); riders.color(k, '#efece2', '#1b2230'); k++; }
    for (const [aa, bb] of log.userData.anchors.medo) { Object.assign(riders.ps[k], { pose: 'sit' }); seatMedo(riders.ps[k], aa, bb, aa.z > 0 ? 0.5 : 0.7); riders.color(k, '#a8232a', '#efece2'); if (player < 0 && aa.x > 0 && aa.z > 0) player = k; k++; }
    for (; k < riders.n; k++) riders.ps[k].hidden = true;
    lg.add(riders.group);
    const sw = this.swim = new People(14); this.swimOff = [];
    for (let i = 0; i < sw.n; i++) { this.swimOff.push([(i % 2 ? 1 : -1) * rand(1.4, 3.2), rand(-7, 9)]); sw.ps[i].pose = 'swim'; sw.color(i, pick(['#efece2', '#1d3a7a', '#a8232a']), '#1b2230'); }
    S.add(sw.group);
    const pg = this.pullG = new THREE.Group(); S.add(pg);
    const pull = this.pullers = new People(96, { stride: 2 }); let j = 0;
    for (const rx of [-1.5, 1.5]) for (const off of [-0.45, 0.45]) for (let i = 0; i < 24; i++) { Object.assign(pull.ps[j], { x: rx + off, y: 0, z: i * 1.3, pose: 'pull' }); pull.color(j, ['#1d3a7a', '#a8232a', '#d9a521', '#2b6338'][(i / 6 | 0) % 4], pick(PANTS)); j++; }
    pg.add(pull.group);
    this.ropes = [new Rope(S), new Rope(S)];
    this.fx = new Particles(S, 1400, 0.6, 0.8);
    Object.assign(this, { z: -12, x: 0, vz: 0, vx: 0, goal: 40, pullT: 1.0, pulls: 0, rockT: 2, enterSched: false, exitSched: false, coldT: 3, cheer: 0 });
    this.setupRider(lg, riders, player, (x, z) => Math.max(ground(x, z), this.wy - 0.75));
    this.place();
    this.snapCam(V(26, 12, -18), V(0, 0, 8));
  }
  get mood() { return 'kawagoshi'; }
  progress() { return clamp((this.z + 12) / (this.goal + 12), 0, 1); }
  velocity() { return V(this.vx, 0, this.vz); }
  heightAt(z) { return Math.max(this.gy(z) + this.log.userData.r, this.wy + 0.1); }
  inWater() { const len = this.log.userData.len; return clamp((Math.min(this.z + len / 2, 25) - Math.max(this.z - len / 2, 1)) / len, 0, 1); }
  place() {
    const len = this.log.userData.len, yF = this.heightAt(this.z + len / 2 - 1), yB = this.heightAt(this.z - len / 2 + 1), w = this.inWater();
    this.logG.position.set(this.x, (yF + yB) / 2 + Math.sin(this.t * 2.1) * 0.05 * w, this.z);
    this.logG.rotation.set(-Math.atan2(yF - yB, len - 2), -this.vx * 0.04, Math.sin(this.t * 1.3) * 0.05 * w + (this.R ? this.R.b * 0.08 : 0));
    this.logG.updateMatrixWorld(true);
  }
  start() { Snd.kiyari(); popText(t('pop_haul'), '#ffd34d', 50); }
  tick(dt) {
    const play = this.phase === 'play', R = this.R, w = this.inWater(), len = this.log.userData.len;
    this.cheer = Math.max(0, this.cheer - dt);
    if (play && !this.done && !R.fallen) {
      this.pullT -= dt;
      if (this.pullT <= 0) { this.pullT = 0.45; this.pulls++; this.vz += 0.75; if (this.pulls % 2 === 0) { Snd.shout(0.7); this.cheer = 0.3; } }
      const front = this.z + len / 2, back = this.z - len / 2;
      if (!this.enterSched && front > -2 && this.vz > 0.2) { const tt = (2 - front) / this.vz; if (tt < 1.2) { this.enterSched = true; R.schedule(this.pt + Math.max(0.3, tt), 1.9, '入水！'); Snd.warcry(Math.max(0, tt - 0.4), 1.1); } }
      if (!this.exitSched && front > 21 && this.vz > 0.2) { const tt = (25 - front) / this.vz; if (tt < 1.2) { this.exitSched = true; R.schedule(this.pt + Math.max(0.3, tt), 1.8, '岸に乗り上げる'); } }
      this.wet = w;
      if (w > 0.3 && back < 22) { this.rockT -= dt; if (this.rockT <= 0) { this.rockT = rand(1.5, 2.3); R.schedule(this.pt + 1.2, rand(1.3, 1.9), pick(['川底の石', '流れが強い', '大波'])); } }
      if (w > 0.3) { this.coldT -= dt; if (this.coldT <= 0) { this.coldT = rand(2.5, 4); R.stam = Math.max(0, R.stam - 0.12); popText(t('cold'), '#bfe6ff', 30, 0.55); Snd.splash(); const p = this.playerWorld(); for (let i = 0; i < 30; i++) this.fx.spawn(p.x + rand(-1, 1), p.y - 0.8, p.z + rand(-1, 1), rand(-2, 2), rand(2, 5), rand(-2, 2), 1.1, '#eaf7ff', 9.8, 0.4); } }
    }
    this.vz *= Math.exp(-(0.9 + w * 0.4) * dt);
    this.vx += (2.4 * w - this.x * 0.35) * dt; this.vx *= Math.exp(-1.1 * dt);
    this.z += this.vz * dt; this.x += this.vx * dt;
    this.place();
    this.riderTick(dt, { instab: 1.1 + w * 0.7, noise: 0.3 + w * 0.4, recover: 1 - w * 0.55, cheer: 2 });
    if (play && !this.done && !R.fallen && this.z >= this.goal) { this.done = true; Snd.cheer(1.5); Snd.rappa(); popText(t('crossed'), '#ffd34d', 50); this.finish(); }
    if (w > 0.05) for (let i = 0; i < 4; i++) this.fx.spawn(this.x + rand(-1.2, 1.2), this.wy + 0.1, this.z + rand(-7, 8), rand(-0.5, 2), rand(0.6, 1.8), rand(-0.5, 0.5), 0.9, '#ffffff', 6, 0.5);
    this.fx.update(dt);
    this.wn.offset.x -= dt * 0.05; this.wn.offset.y += dt * 0.01; this.wTime.value += dt;
    this.riders.update();
    this.swim.ps.forEach((p, i) => { const [ox, oz] = this.swimOff[i], wz = this.z + oz; p.hidden = !(wz > 2.5 && wz < 25.5); p.x = this.x + ox; p.z = wz; p.y = this.wy - 1.2; p.ph += dt * 5; });
    this.swim.update();
    this.pullG.position.set(this.x * 0.3, 0, Math.max(this.z + 16, 32));
    for (const p of this.pullers.ps) p.ph += this.vz * dt * 2.6 + dt * 0.3;
    this.pullers.update();
    for (const p of this.spec.ps) { if (p.hidden) continue; p.pose = this.cheer > 0 || w > 0.2 ? 'cheer' : p.base; p.ph += dt * 6; }
    this.spec.update();
    const fr = this.logG.localToWorld(this.log.userData.anchors.front.clone()), pz = this.pullG.position.z, px = this.pullG.position.x;
    for (let k = 0; k < 2; k++) {
      const sx = k ? 1 : -1, end = V(px + sx * 1.5, 1, pz + 1), mid = fr.clone().lerp(end, 0.5);
      mid.x = lerp(fr.x, end.x, 0.7); mid.y = Math.max(this.gy(mid.z), this.wy) + 0.5;
      this.ropes[k].set([fr.clone().add(V(sx * 0.2, 0.2, 0)), mid, end, V(px + sx * 1.5, 1, pz + 30)]);
    }
    if (this.phase === 'intro') { const an = this.t * 0.12; this.cam(V(Math.cos(an) * 26, 16, 12 + Math.sin(an) * 26), V(0, 0, 10), 2, dt); }
    else this.riderCam(dt);
    aimSun(this.scene, this.logG.position);
  }
  hud() { this.riderHud(`${t('act3')}　${t('s3')}`, this.progress(), t('hud3')); }
}

// ---------------------------------------------------------------- 第四幕 建御柱
class Tatemashira extends Stage {
  info() {
    const no = t(game.shrine === 'kami' ? 'act4' : 'act3');
    return {
      no, title: t('s4'), kana: t('s4_sub'),
    };
  }
  build() {
    const S = this.scene = baseScene({});
    const ground = this.groundF = (x, z) => { const d = Math.hypot(x + 14, z - 4); return smooth(70, 220, d) * ((fbm(x / 80, z / 80, 4) - 0.3) * 60 + (d - 70) * 0.12); };
    terrainMesh(S, -520, 520, -520, 520, 170, 170, ground, stdMat(TEX.grass, 170, 170));
    const yard = new THREE.Mesh(new THREE.PlaneGeometry(84, 74).rotateX(-Math.PI / 2), stdMat(TEX.gravel, 22, 20, { roughness: 1 }));
    yard.position.set(-14, 0.03, 4); yard.receiveShadow = true; S.add(yard);
    grassField(S, ground, -80, 52, -60, 68, 12000, (x, z) => Math.abs(x + 14) > 42.5 || Math.abs(z - 4) > 37.5);
    farRidge(S, 0, 0);
    this.L = 16;
    const woodM = new THREE.MeshStandardMaterial({ color: 0x6a4a30, roughness: 0.75 }), roofM = new THREE.MeshStandardMaterial({ color: 0x4a3a2c, roughness: 0.95 }), stoneM = stdMat(TEX.gravel, 3, 1, { color: 0xb0aaa0 });
    const hall = new THREE.Group(); hall.position.set(-14, 0, 11); S.add(hall);
    const base = new THREE.Mesh(new THREE.BoxGeometry(13, 1, 10), stoneM); base.position.y = 0.5; base.receiveShadow = true; hall.add(base);
    const body = new THREE.Mesh(new THREE.BoxGeometry(10, 4, 7), woodM); body.position.y = 3; body.castShadow = true; hall.add(body);
    for (const x of [-4.6, -1.5, 1.5, 4.6]) for (const z of [3.6, -3.6]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 4, 12), woodM); c.position.set(x, 3, z); c.castShadow = true; hall.add(c); }
    const rs = new THREE.Shape(); rs.moveTo(-7.8, -0.2); rs.quadraticCurveTo(-3.5, 0.9, 0, 4); rs.quadraticCurveTo(3.5, 0.9, 7.8, -0.2); rs.lineTo(7.8, 0.3); rs.quadraticCurveTo(3.5, 1.4, 0, 4.4); rs.quadraticCurveTo(-3.5, 1.4, -7.8, 0.3);
    const roof = new THREE.Mesh(new THREE.ExtrudeGeometry(rs, { depth: 10.5, bevelEnabled: false }), roofM); roof.position.set(0, 5, -5.25); roof.castShadow = true; hall.add(roof);
    const gable = new THREE.Shape(); gable.moveTo(-7.3, 0.2); gable.quadraticCurveTo(-3.5, 1.3, 0, 4.2); gable.quadraticCurveTo(3.5, 1.3, 7.3, 0.2);
    for (const z of [-5.1, 5.1]) { const gm = new THREE.Mesh(new THREE.ShapeGeometry(gable), woodM); gm.position.set(0, 5, z); hall.add(gm); }
    const shime = new Rope(hall, 0.2); shime.set([V(-5.2, 4.7, 4.1), V(0, 4.15, 4.4), V(5.2, 4.7, 4.1)]);
    const paperM = new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide, roughness: 0.6 });
    for (const x of [-3, -1, 1, 3]) { const sh = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.6), paperM); sh.position.set(x, 3.95, 4.45); hall.add(sh); }
    const toriiM = new THREE.MeshStandardMaterial({ color: 0x4e3e30, roughness: 0.8 }), tg = new THREE.Group(); tg.position.set(-14, 0, -26); S.add(tg);
    for (const x of [-3, 3]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.4, 7.2, 16), toriiM); p.position.set(x, 3.6, 0); p.castShadow = true; tg.add(p); }
    const ks = new THREE.Shape(); ks.moveTo(-5, 0); ks.quadraticCurveTo(0, -0.25, 5, 0); ks.lineTo(5.1, 0.55); ks.quadraticCurveTo(0, 0.2, -5.1, 0.55);
    const kasagi = new THREE.Mesh(new THREE.ExtrudeGeometry(ks, { depth: 0.8, bevelEnabled: false }), toriiM); kasagi.position.set(0, 7.0, -0.4); kasagi.castShadow = true; tg.add(kasagi);
    const nuki = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.4, 0.4), toriiM); nuki.position.y = 5.8; tg.add(nuki);
    for (const [x, z, h] of [[-28, 0, 15], [-28, 22, 13], [0, 22, 14]]) { const p = makeLog({ peeled: true, crown: true, len: h, r: 0.45 }); p.rotation.x = Math.PI / 2; p.position.set(x, h / 2 - 1, z); S.add(p); }
    const fir = [], broad = [];
    for (let i = 0; i < 2200; i++) { const a = rand(0, 6.28), d = rand(48, 500), x = -14 + Math.cos(a) * d, z = 4 + Math.sin(a) * d; (Math.random() < 0.85 ? fir : broad).push([x, ground(x, z), z, d < 90 ? rand(2.2, 3.4) : rand(1.3, 2.4)]); }
    forest(S, fir, broad);
    const tower = new THREE.Group(); tower.position.set(0, 0, -13); S.add(tower);
    const tm = stdMat(TEX.wood, 1, 4, { color: 0xb09070 });
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 20.5, 8), tm); p.position.set(x * 0.95, 10.2, z * 0.95); p.castShadow = true; tower.add(p); }
    for (let y = 2.5; y < 20; y += 3) for (const rot of [0, 1]) for (const o of [-0.95, 0.95]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.2, 6).rotateZ(Math.PI / 2), tm); if (rot) { b.rotation.y = Math.PI / 2; b.position.set(o, y, 0); } else b.position.set(0, y, o); tower.add(b); }
    const pul = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.1, 8, 16), WIRE_MAT); pul.position.set(0, 20, 0); pul.rotation.y = Math.PI / 2; tower.add(pul);
    this.pulley = V(0, 20, -13);
    const winch = this.winch = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 2.4, 18).rotateZ(Math.PI / 2), tm); winch.position.set(0, 0.9, -24); winch.castShadow = true; S.add(winch);
    const piv = this.pivot = new THREE.Group(); S.add(piv);
    const hole = new THREE.Mesh(new THREE.CircleGeometry(1.2, 24).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x2a2018, roughness: 1 })); hole.position.y = 0.05; S.add(hole);
    const pillar = this.pillar = makeLog({ peeled: true, crown: true, len: this.L, r: 0.55 });
    pillar.rotation.x = Math.PI / 2; pillar.position.y = this.L / 2 - 1.2; piv.add(pillar);
    const riders = this.riders = new People(8); const top = this.L - 1.2 - 0.7;
    [4.5, 6.5, 8.5, 10.5, 12.3].forEach((h, i) => { Object.assign(riders.ps[i], { x: 0, y: h, z: -0.5, pose: 'hold' }); riders.color(i, pick(['#efece2', '#1d3a7a', '#a8232a']), '#1b2230'); });
    Object.assign(riders.ps[5], { x: -0.4, y: top - 0.4, z: -0.5, pose: 'hold' }); riders.color(5, '#efece2', '#1b2230');
    Object.assign(riders.ps[6], { x: 0.4, y: top, z: -0.5, pose: 'sit' });
    riders.ps[7].hidden = true;
    piv.add(riders.group);
    const pull = this.pullers = new People(72, { stride: 2 }); let j = 0;
    for (const rx of [-1.2, 1.2]) for (const off of [-0.45, 0.45]) for (let i = 0; i < 18; i++) { Object.assign(pull.ps[j], { x: rx + off, y: 0, z: -27 - i * 1.3, yaw: Math.PI, pose: 'pull' }); pull.color(j, ['#1d3a7a', '#a8232a', '#d9a521'][(i / 6 | 0) % 3], pick(PANTS)); j++; }
    S.add(pull.group);
    const spec = this.spec = new People(560, { shadow: false, stride: 3 }), list = [];
    for (let i = 0; i < 560; i++) { const a = rand(0, 6.28), d = rand(26, 44), x = -14 + Math.cos(a) * d, z = 4 + Math.sin(a) * d; if (Math.abs(x) < 4 && z < -8) continue; list.push({ x, y: ground(x, z), z, yaw: Math.atan2(-14 - x, 4 - z) }); }
    crowdAlong(spec, list); S.add(spec.group);
    this.ropes = [new Rope(S, 0.05, WIRE_MAT), new Rope(S, 0.05, WIRE_MAT), new Rope(S, 0.085)];
    this.fx = new Particles(S, 1600, 0.5, 1);
    Object.assign(this, { th: 8, rate: 0, sway: 0, winding: false, nextWind: 0, windEnd: 0, doneT: 0 });
    this.setupRider(piv, riders, 6, ground);
    this.place();
    this.snapCam(V(26, 10, 10), V(-2, 5, 4));
  }
  get mood() { return 'tate'; }
  progress() { return clamp((this.th - 8) / 82, 0, 1); }
  velocity() { return V(0, this.rate * DEG * 10, -this.rate * DEG * 4); }
  place() {
    const wob = this.sway * Math.sin(this.t * 3.6);
    this.pivot.rotation.set((90 - this.th) * DEG + wob * DEG * 0.4, 0, wob * DEG + (this.R ? this.R.b * 0.6 * DEG : 0));
    this.pivot.updateMatrixWorld(true);
  }
  start() { Snd.kiyari(); popText(t('pop_raise'), '#ffd34d', 46); this.nextWind = this.pt + 2.2; this.R.schedule(this.nextWind, 1.5, 'ワイヤーが張る'); }
  tick(dt) {
    const play = this.phase === 'play', R = this.R;
    let finale = false;
    if (play && !R.fallen) {
      if (this.th < 90) {
        if (!this.winding && this.pt >= this.nextWind) { this.winding = true; this.windEnd = this.pt + 1.8; Snd.whistle(); Snd.shout(0.9); }
        if (this.winding && this.pt >= this.windEnd) {
          this.winding = false;
          if (this.th < 86) { this.nextWind = this.pt + rand(0.9, 1.3); R.schedule(this.nextWind, this.th > 55 ? rand(1.6, 2.2) : rand(1.2, 1.7), pick(['ワイヤーが張る', 'ぐっと起きる', '柱がきしむ'])); }
          else this.nextWind = this.pt + 0.3;
        }
        this.rate = damp(this.rate, this.winding ? 9 : 0, 4, dt);
        if (this.winding && Math.random() < dt * 5) Snd.creak();
        this.th = Math.min(90, this.th + this.rate * dt);
        if (this.winding) this.sway += dt * 0.4 * (0.5 + this.th / 90);
        if (this.th >= 90) { this.rate = 0; this.sway += 1.5; Snd.cheer(2); Snd.rappa(); Snd.kiyari(); popText(t('raised'), '#ffd34d', 46); Music.set('finale'); Music.blast(3); Snd.warcry(1.2, 1.3); Music.swell(1); }
      } else { finale = true; this.doneT += dt; if (this.doneT > 6) { this.done = true; this.finish(); } }
    }
    this.sway *= Math.exp(-(this.th >= 90 ? 0.6 : 0.3) * dt);
    Music.extraWind = (this.th / 90) * 0.06;
    const f = this.th / 90;
    const env = finale ? { instab: 0.7, noise: 0.2, cheer: 6 } : { instab: 1.0 + f * 0.8, noise: 0.25 + f * 0.35 + this.sway * 0.05, drain: 1 + f * 0.9, cheer: 1.6 };
    this.place();
    this.riderTick(dt, env);
    this.winch.rotation.x -= this.rate * dt * 0.3;
    const pr = (90 - this.th) * DEG;
    for (let i = 0; i < 7; i++) this.riders.ps[i].pitch = -pr;
    this.riders.update();
    for (const p of this.pullers.ps) p.ph += this.rate * dt * 0.6;
    this.pullers.update();
    for (const p of this.spec.ps) { if (p.hidden) continue; p.pose = this.th >= 90 ? 'cheer' : p.base; p.ph += dt * 6; }
    this.spec.update();
    const tip = this.pivot.localToWorld(V(0, this.L * 0.78, 0));
    this.ropes[0].set([tip, tip.clone().lerp(this.pulley, 0.5).add(V(0, -0.2, 0)), this.pulley]);
    this.ropes[1].set([this.pulley, this.pulley.clone().lerp(this.winch.position, 0.5), this.winch.position.clone().add(V(0, 0.6, 0))]);
    this.ropes[2].set([V(0, 0.9, -24), V(-0.5, 1, -26), V(-1.2, 1, -28), V(-1.2, 1, -52)]);
    if (this.th >= 90 && this.doneT < 5) for (let i = 0; i < 5; i++) this.fx.spawn(rand(-8, 8), rand(17, 23), rand(-8, 8), rand(-1, 1), rand(-1, 1), rand(-1, 1), 4, new THREE.Color().setHSL(Math.random(), 0.75, 0.65), 1.1, 1.2);
    this.fx.update(dt);
    if (this.phase === 'intro') { const an = this.t * 0.12; this.cam(V(-10 + Math.cos(an) * 24, 13, 4 + Math.sin(an) * 24), V(-4, 6, 4), 2, dt); }
    else if (R.fallen && this.fallBody) { const fp = this.fallBody.p; this.cam(V(fp.x + 7, fp.y + 5, fp.z - 6), V(fp.x, fp.y, fp.z), 3, dt); }
    else {
      const pw = this.playerWorld(), sh = R.shake;
      const pos = pw.clone().add(V(5.2 + f * 1.5, 1.6 - f * 0.4, -4.5 + f * 1.5)); pos.x += rand(-sh, sh); pos.y += rand(-sh, sh);
      this.cam(pos, pw.clone().add(V(-1, -1.2 - f * 2.5, 2)), 4, dt); this.camRoll(dt);
    }
    aimSun(this.scene, V(-6, 0, 2));
  }
  hud() { this.riderHud(`${this.info().no}　${t('s4')}`, this.progress(), this.th >= 90 ? t('hud4_wave') : t('hud4_angle', { n: Math.floor(this.th) })); }
}

// ================================================================ flow
let cur = null;
function setStage(s) { if (cur) cur.dispose(); cur = s; camera.fov = BASE_FOV; camera.updateProjectionMatrix(); s.init(); }
function stageList() { return game.shrine === 'kami' ? [Yamadashi, Kiotoshi, Kawagoshi, Tatemashira] : [Yamadashi, Kiotoshi, Tatemashira]; }
function startGame() { game.retries = 0; game.paused = false; game.results = []; game.order = stageList(); game.idx = 0; setStage(new game.order[0]()); }
function nextStage() { hideCard(); game.idx++; if (game.idx < game.order.length) setStage(new game.order[game.idx]()); else showFinal(); }
const RANKS = [3200, 2200, 1500, 1000]; // average points per act
const bestKey = () => 'onbashira-best-' + game.shrine;
function getBest() { try { return +localStorage.getItem(bestKey()) || 0; } catch (_) { return 0; } }
function setBest(v) { try { localStorage.setItem(bestKey(), String(v)); } catch (_) { /* private mode */ } }
function rankOf(avg, allOk) {
  if (avg >= RANKS[0] && allOk) return [t('r1'), t('m1')];
  if (avg >= RANKS[1]) return [t('r2'), t('m2')];
  if (avg >= RANKS[2]) return [t('r3'), t('m3')];
  if (avg >= RANKS[3]) return [t('r4'), t('m4')];
  return [t('r5'), t('m5')];
}
function showFinal() {
  const total = game.results.reduce((a, r) => a + r.score, 0), avg = total / Math.max(1, game.results.length);
  const [rank, msg] = rankOf(avg, game.results.every((r) => r.ok));
  const best = getBest(), isNew = total > best; if (isNew) setBest(total);
  const rows = game.results.map((r) => `<tr><td>${r.title}${r.ok ? '' : t('fell_tag')}</td><td class="s">${t('pts', { n: r.score })}</td></tr>`).join('');
  Snd.rappa(); Music.set('result'); game.screen = 'final';
  showCard(`<h2>${t('final_h')}</h2><table>${rows}</table>${game.retries ? `<p class="note">${t('retries_tag', { n: game.retries })}</p>` : ''}<div class="big">${t('total', { n: total })}</div><p style="text-align:center">${isNew ? `<b style="color:#8b1d1d">${t('new_best')}</b>${best ? t('prev_best', { n: best }) : ''}` : t('best', { n: best })}</p>
    <div class="rank">${t('rank', { r: rank })}</div><p style="text-align:center">${msg}</p>${playLink()}
    <div class="foot"><div class="row share"><button class="sh" data-act="share">${t('share')}</button><button class="sh x" data-act="x">${t('post_x')}</button></div>
    <div class="row"><button data-act="go">${t('again')}</button><button class="alt" data-act="title">${t('to_title')}</button></div></div>`,
  { banner: true, go: once(async () => { await Ads.showInterstitial(); hideCard(); startGame(); }), title: once(async () => { await Ads.showInterstitial(); showTitle(); }), share: (b) => shareResult(total, rank, b), x: () => postToX(total, rank) });
  keepLink(card);
  cur.phase = 'final';
}
// ---- sharing the result
const shareUrl = () => 'https://techgymjp.github.io/onbashira/'; // the web version of the game (GitHub Pages)
function shareText(total, rank) {
  const where = t(game.shrine), all = game.results.every((r) => r.ok);
  const retry = game.retries ? ` ${t('retries_tag', { n: game.retries })}` : '';
  return `${t('share_text', { where, all: all ? t('share_all') : '', n: total, r: rank })}${retry} ${t('share_tags')}`;
}
function postToX(total, rank) {
  const u = `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText(total, rank))}&url=${encodeURIComponent(shareUrl())}`;
  window.open(u, '_blank', 'noopener');
}
async function shareResult(total, rank, btn) {
  const text = shareText(total, rank), url = shareUrl();
  const nativeShare = plugin('Share'); // the app: Android / iOS share sheet
  if (nativeShare) { try { await nativeShare.share({ title: t('game_name'), text, url, dialogTitle: t('share') }); } catch (_) { /* cancelled */ } return; }
  if (navigator.share) { try { await navigator.share({ title: t('game_name'), text, url }); } catch (_) { /* cancelled */ } return; }
  try { await navigator.clipboard.writeText(`${text} ${url}`); btn.textContent = t('copied'); }
  catch (_) { postToX(total, rank); }
}
class TitleStage extends Yamadashi { init() { this.build(); this.phase = 'intro'; this.t = 0; } hud() { } }
// the start button waits until the crowd voices are rendered, showing how far along that is
function soundLabel() { return `${t('loading_snd')} ${Math.round(100 * Baked.done / Baked.total)}%`; }
Baked.onProgress = () => {
  const b = game.screen === 'title' && card.querySelector('button[data-act=go]'); if (!b) return;
  if (Baked.ready) { b.disabled = false; b.textContent = t('start'); } else b.textContent = soundLabel();
};
// link to the Android app on Google Play: web version only. The app build drops the two @web-only lines, so the app has no link to another store at all
let playLink = () => '';
const PLAY_URL = 'https://play.google.com/store/apps/details?id=jp.techgym.onbashira'; // @web-only
playLink = () => (NATIVE ? '' : `<div class="gplay"><a href="${PLAY_URL}" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 2.5v19l17-9.5z" fill="#34a853"/><path d="M4 2.5l10.2 9.5L4 21.5z" fill="#4285f4"/><path d="M14.2 12L21 12.5 4 21.5z" fill="#ea4335"/><path d="M14.2 12L4 2.5 21 12.5z" fill="#fbbc04"/></svg><span>${t('get_play')}</span></a></div>`); // @web-only
const keepLink = (root) => root.querySelectorAll('a[target]').forEach((a) => a.addEventListener('click', (e) => e.stopPropagation()));
function showTitle() {
  if (!(cur instanceof TitleStage)) setStage(new TitleStage());
  Music.set('title'); game.paused = false;
  const render = () => {
    game.screen = 'title';
    const k = game.shrine === 'kami';
    const best = getBest();
    showCard(`<h1>御柱祭</h1><div class="sub">${t('sub')}</div>
      <p style="text-align:center">${t('tagline')}</p>
      <div class="shrines">
        <button data-act="kami" class="${k ? 'sel' : 'alt'}"><b>${t('kami')}</b><span class="acts">${t('acts', { n: 4 })}</span></button>
        <button data-act="shimo" class="${!k ? 'sel' : 'alt'}"><b>${t('shimo')}</b><span class="acts">${t('acts', { n: 3 })}</span></button>
      </div>
      ${best ? `<p class="note">${t('best', { n: best })}</p>` : ''}
      ${playLink()}
      <div class="foot"><div class="row"><button data-act="go"${Baked.ready ? '' : ' disabled'}>${Baked.ready ? t('start') : soundLabel()}</button><button class="alt" data-act="howto">${t('howto')}</button></div>
      <div class="lang"><label>🌐 <select aria-label="${t('language')}">${LANGS.map(([c, n]) => `<option value="${c}"${c === LANG ? ' selected' : ''}>${n}</option>`).join('')}</select></label></div>
      <div class="legal">${window.APP_VERSION && window.APP_VERSION !== 'dev' ? `<span>${window.APP_VERSION}</span>` : ''}<a href="${LANG === 'ja' ? 'https://techgym.jp/privacy-policy/' : 'https://techgym.jp/privacy-policy-en/'}" target="_blank" rel="noopener">${t('privacy')}</a>${Ads.privacyOptionsRequired ? `<a href="#" data-act="adprivacy">${t('ad_settings')}</a>` : ''}</div></div>`,
    { kami: () => { game.shrine = 'kami'; render(); }, shimo: () => { game.shrine = 'shimo'; render(); }, left: () => { game.shrine = 'kami'; render(); }, right: () => { game.shrine = 'shimo'; render(); }, banner: true, go: once(async () => { await Ads.showInterstitial(); hideCard(); startGame(); }),
      howto: () => { game.screen = 'howto'; const back = once(async () => { await Ads.showInterstitial(); render(); }); showCard(HOWTO(), { banner: true, back, go: back }); },
      adprivacy: () => Ads.showPrivacyOptions() });
    keepLink(card);
    const sel = card.querySelector('.lang select');
    sel.addEventListener('click', (e) => e.stopPropagation());
    sel.addEventListener('change', async () => { await setLang(sel.value, true); refreshMuteLabel(); render(); });
  };
  render();
  titleRender = render;
  Ads.initDone.then(() => { if (Ads.privacyOptionsRequired && game.screen === 'title') render(); }); // EU etc.: offer the ad consent settings
}
let titleRender = null;

// ---- pause (app back button, switching away, Esc / P on the web)
function setPaused(on) {
  if (on) {
    if (game.screen !== 'play' || game.paused) return;
    game.paused = true; game.screen = 'pause';
    for (const k of ['A', 'L', 'R']) keyDown[k] = false; ptrs.clear(); refreshDown();
    if (Snd.ac) Snd.ac.suspend().catch(() => {});
    showCard(`<h2>${t('pause_h')}</h2><div class="row"><button data-act="go">${t('resume')}</button><button class="alt" data-act="title">${t('to_title')}</button></div>`,
      { banner: true, go: resumeFromPause, title: once(async () => { await Ads.showInterstitial(); game.paused = false; showTitle(); }) });
  }
}
const resumeFromPause = once(async () => {
  if (game.screen !== 'pause') return;
  await Ads.showInterstitial();
  hideCard(); game.paused = false; game.screen = 'play'; last = performance.now();
  if (Snd.ac && !document.hidden) Snd.ac.resume().catch(() => {});
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { setPaused(true); if (Snd.ac) Snd.ac.suspend().catch(() => {}); }
  else if (Snd.ac && !game.paused && !Ads.showing) Snd.ac.resume().catch(() => {});
});
Ads.onSuspend = () => { if (Snd.ac) Snd.ac.suspend().catch(() => {}); };
Ads.onResume = () => { if (Snd.ac && !game.paused && !document.hidden) Snd.ac.resume().catch(() => {}); };
if (plugin('App')) { // Android back button: pause / resume while riding, back out of sub-screens, quit from the title or the results
  plugin('App').addListener('backButton', () => {
    const sc = game.screen;
    if (sc === 'title' || sc === 'final') plugin('App').exitApp();
    else if (sc === 'play') setPaused(true);
    else if (sc === 'pause') resumeFromPause();
    else if (sc === 'howto' && cardHandlers.back) cardHandlers.back();
    else if (sc === 'retry' && cardHandlers.go) cardHandlers.go();
  });
}

// ================================================================ loop
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame); // schedule first: one bad frame must never stop the game
  if (glLost) { last = now; return; }
  try { step(now); } catch (e) { console.error(e); }
  input.hit.A = input.hit.L = input.hit.R = false;
}
// phones skip the GRADE pass: the same vignette, danger pulse and exhausted tunnel vision as 2D gradients on the HUD
function gradeHud(danger, fatigue, time) {
  const cx = VW / 2, cy = VH / 2, R = VH; // the shader measures radius in screen heights
  const ring = (r0, r1, rgb, a) => { if (a < 0.01) return; const g = hc.createRadialGradient(cx, cy, r0 * R, cx, cy, r1 * R); g.addColorStop(0, `rgba(${rgb},0)`); g.addColorStop(1, `rgba(${rgb},${Math.min(1, a)})`); hc.fillStyle = g; hc.fillRect(0, 0, VW, VH); };
  ring(0.45, 1.05, '0,0,0', 0.22);
  ring(0.22, 0.85, '128,8,5', danger * (0.55 + 0.25 * Math.sin(time * 11)));
  ring(0.12, 0.75, '0,0,0', fatigue * 0.9);
}
// phones: dynamic resolution. If frames run slow, render the 3D view at a lower resolution (down to 60%); raise it again when there is room
const DYN = { pr: 1, acc: 0, n: 0, t: 0 };
function dynRes(raw) {
  if (!LOW || raw > 0.25) return; // ignore pauses and tab switches
  DYN.acc += raw; DYN.n++; DYN.t += raw; if (DYN.t < 1.5) return;
  const avg = DYN.acc / DYN.n; DYN.acc = DYN.n = DYN.t = 0;
  const cap = Math.min(window.devicePixelRatio || 1, 1);
  const next = avg > 1 / 40 ? Math.max(0.6, DYN.pr - 0.1) : avg < 1 / 55 ? Math.min(cap, DYN.pr + 0.05) : DYN.pr;
  if (Math.abs(next - DYN.pr) > 0.01) { DYN.pr = next; renderer.setPixelRatio(next); renderer.setSize(VW, VH); }
}
function step(now) {
  const raw = (now - last) / 1000; if (cur && cur.phase === 'play' && !game.paused) dynRes(raw);
  const dt = Math.min(0.05, raw); last = now;
  SKY_MAT.uniforms.time.value = now / 1000;
  if (cur) {
    if (!game.paused) cur.update(dt);
    Snd.scrape(!game.paused && cur.phase === 'play' ? cur.scrapeL || 0 : 0);
    GRASS_U.value = now / 1000; GRADE.uniforms.time.value = now / 1000;
    const vis = cur.visual ? cur.visual() : { danger: 0, fatigue: 0 };
    GRADE.uniforms.danger.value = damp(GRADE.uniforms.danger.value, vis.danger, 6, dt);
    GRADE.uniforms.fatigue.value = damp(GRADE.uniforms.fatigue.value, vis.fatigue, 4, dt);
    Music.danger = vis.danger;
    renderPass.scene = cur.scene; if (gtao) gtao.scene = cur.scene;
    if (LOW) renderer.render(cur.scene, camera); else composer.render(dt);
    hc.setTransform(HD, 0, 0, HD, 0, 0); hc.clearRect(0, 0, VW, VH);
    if (LOW) gradeHud(GRADE.uniforms.danger.value, GRADE.uniforms.fatigue.value, now / 1000);
    if (cur.phase === 'play' || cur.phase === 'result') cur.hud(dt);
    drawPops(dt);
  }
}
const qs = QS;
if (qs.get('shrine') === 'shimo') game.shrine = 'shimo';
document.getElementById('loading').remove();
let deep = false;
if (qs.get('stage')) { deep = true; game.results = []; game.order = stageList(); game.idx = clamp(+qs.get('stage') - 1, 0, game.order.length - 1); setStage(new game.order[game.idx]()); } // @web-only (development: start from an act)
if (!deep) showTitle();
window.__g = { HARD, Music, Snd, camera, game, get cur() { return cur; }, input, showFinal, renderer, step, pops, popText, Baked }; // @web-only (automated tests and screenshots; stripped from the app build)
requestAnimationFrame(frame);
