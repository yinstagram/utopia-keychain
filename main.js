import * as THREE from 'three';
import { OrbitControls } from './vendor/OrbitControls.js';
import { STLLoader } from './vendor/STLLoader.js';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';

// data-page="sign" is the page for choosing how many signatures go on the back
const signPage = document.body.dataset.page === 'sign';
// data-page="tracker": the thicker version with a tag inside, can be pulled apart
const trackerPage = document.body.dataset.page === 'tracker', small = signPage || trackerPage;
const stage = document.getElementById('stage'), hint = document.getElementById('hint');
const DIM = {
  keychain: { w: 45.9, h: 58.6, title: '4.6 × 5 cm', note: '連埋頂部個耳仔高 5.9 cm，厚 4 mm。' },
  keychain_english: { w: 45.9, h: 64.5, title: '4.6 × 5.6 cm', note: '連埋頂部個耳仔高 6.5 cm，厚 4 mm。英文原本細到印唔到，所以放大咗，字嘅位置照原 logo。' },
};
// the two tag versions share the plain keychain's front; r, h: tag size, d: depth of frame + lid behind the plate
const TAG = { itag: { d: 9.5, r: 19.3, long: 1.036, h: 7.3, files: 'keychain_itag' }, micflip: { d: 10.6, r: 16, long: 1, h: 8.4, files: 'keychain_tracker' },
  // concept: a bare 21 x 16 mm board, coin cell and buzzer straight in the case. bits: shape, size, x, y, z, colour
  board: { d: 6.2, files: 'keychain_board', bits: [['cyl', 10, 3.2, -9.4, 1.9, -2.3, 0xb9bec3], ['box', 16, 21, 10.6, 1.9, -3.2, 0x1f6b45], ['cyl', 6, 1.2, 0, -20.3, -3.2, 0xc9a24a]] } };
for (const k in TAG) DIM[k] = { w: 45.9, h: 58.6 };
let renderer;
try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); }
catch (e) { hint.textContent = '呢個瀏覽器開唔到 3D，請用 Safari 或者 Chrome 打開。'; throw e; }
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
stage.prepend(renderer.domElement);
renderer.domElement.setAttribute('aria-label', '鎖匙扣 3D 模型');

const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
const camera = new THREE.PerspectiveCamera(28, 1, 1, 1000);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; controls.enablePan = false;
controls.minDistance = 70; controls.maxDistance = 420;

const key = new THREE.DirectionalLight(0xffffff, 2.2);
key.position.set(-45, 70, 110); key.castShadow = true;
key.shadow.mapSize.set(2048, 2048); key.shadow.normalBias = 0.05; key.shadow.radius = 3;
Object.assign(key.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 10, far: 300 });
scene.add(key);

const matBlack = new THREE.MeshStandardMaterial({ color: 0x0d0d0e, roughness: 0.5, metalness: 0 });
const matGlow = new THREE.MeshStandardMaterial({ color: 0xeef0df, roughness: 0.6, emissive: 0xa9f5c4, emissiveIntensity: 0 });
const matTag = new THREE.MeshStandardMaterial({ color: 0x9aa3a8, roughness: 0.45 });
const matRing = new THREE.MeshStandardMaterial({ color: 0xc9ccd0, roughness: 0.22, metalness: 1 });

// blurred copy of the glowing shape: light spilling around it when the room is dark
function halo(rings, z, soft = 1) {
  const c = document.createElement('canvas'), K = 8, W = 90, H = 110; c.width = W * K; c.height = H * K;
  const g = c.getContext('2d');
  g.shadowColor = '#8fecb2'; g.shadowOffsetX = 5000; g.fillStyle = '#fff';
  for (const [blur, a] of [[12, 0.45], [44, 0.6]]) {
    g.shadowBlur = blur; g.globalAlpha = a * soft; g.beginPath();
    for (const r of rings) r.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo']((x + W / 2) * K - 5000, (H / 2 - y) * K));
    g.fill('evenodd');
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
  m.position.z = z;
  return m;
}
function boardBits(bits) {
  const g = new THREE.Group();
  const put = (geo, color, x, y, z, metal) => { const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: metal ? 0.3 : 0.6, metalness: metal ? 0.8 : 0 })); m.position.set(x, y, z); g.add(m); return m; };
  for (const [kind, a, b, x, y, z, c] of bits) {
    if (kind === 'cyl') put(new THREE.CylinderGeometry(a, a, b, 72), c, x, y, z, true).rotation.x = Math.PI / 2;
    else { put(new THREE.BoxGeometry(a, b, 0.8), c, x, y, z); put(new THREE.BoxGeometry(5, 5, 0.9), 0x15171a, x - 1, y + 1, z - 0.85); put(new THREE.BoxGeometry(3, 3, 0.8), 0x15171a, x + 3.5, y - 5, z - 0.8); }
  }
  return g;
}
const loader = new STLLoader(), models = {};
async function load(key, rings, sig) {
  const T = TAG[key], v = T ? 'keychain' : key;
  const [b, g, ...sg] = await Promise.all(['base', 'text', 'sig3', 'sig4', 'sig5'].map(p => loader.loadAsync(`files/${v}_${p}.stl`)));
  const grp = new THREE.Group(), front = new THREE.Group(), rear = new THREE.Group(), LID = T ? T.d : 0;
  if (T) {
    const [f, l] = await Promise.all(['frame', 'lid'].map(p => loader.loadAsync(`files/${T.files}_${p}.stl`)));
    f.rotateY(Math.PI).translate(0, 0, -2); l.translate(0, 0, -2 - LID);
    const mf = new THREE.Mesh(f, matBlack), ml = new THREE.Mesh(l, matBlack), tag = T.bits ? boardBits(T.bits) : new THREE.Mesh(new THREE.CylinderGeometry(T.r, T.r, T.h, 96), matTag);
    const tz = T.bits ? -2 : -2 - (T.d - 1.6) / 2; if (!T.bits) { tag.scale.z = T.long; tag.rotation.x = Math.PI / 2; tag.position.set(0, -4.3, tz); } grp.add(mf, tag); rear.add(ml);
    [mf, ml, ...(T.bits ? tag.children : [tag])].forEach(m => { m.castShadow = m.receiveShadow = true; });
    grp.userData.body = [mf, ml]; grp.userData.apart = T.bits ? [[front, 0, 10], [tag, tz, -13], [rear, 0, -46]] : [[front, 0, 15], [tag, tz, -15], [rear, 0, -30]];
  }
  for (const [geo, mat] of [[b, 'base'], [g, 'text']]) {
    geo.translate(0, 0, -2);
    const m = new THREE.Mesh(geo, matBlack); grp.userData[mat] = m; m.castShadow = m.receiveShadow = true; front.add(m);
  }
  // demo signatures: flush with the back in print, lifted a hair here so the two colours don't flicker
  grp.userData.sig = {};
  sg.forEach((geo, i) => {
    geo.translate(0, 0, -2.03 - LID); const m = new THREE.Mesh(geo, matGlow), h = halo(sig[`${v}_${i + 3}`], -2.06 - LID, 0.6);
    m.receiveShadow = true; m.userData.halo = h; grp.userData.sig[i + 3] = m; rear.add(m, h);
  });
  // split ring, 25 mm outside, through the 5 mm hole
  const y = DIM[key].h / 2 - 5.5;
  for (const dz of [-0.45, 0.45]) {
    const r = new THREE.Mesh(new THREE.TorusGeometry(11.6, 0.8, 16, 96), matRing);
    r.position.set(dz, y + 11.4, 0); r.rotation.y = Math.PI / 2; r.castShadow = true; front.add(r);
  }
  grp.userData.halo = { black: halo(rings.text, 0.46), white: halo(rings.plate, 0) };
  front.add(grp.userData.halo.black, grp.userData.halo.white); grp.add(front, rear);
  grp.children.forEach(c => { c.position.z += LID / 2; }); grp.userData.apart?.forEach(a => { a[1] += LID / 2; });
  grp.visible = false; scene.add(grp); models[key] = grp;
}

let current = trackerPage ? 'itag' : 'keychain', colour = 'black', back = signPage, count = 3, turn = signPage ? Math.PI : 0, open = 0, openTarget = 0, dark = 0, darkTarget = 0, idle = true, sway = 0, t0 = performance.now();
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
function frame() {
  const w = stage.clientWidth, h = stage.clientHeight; renderer.setSize(w, h, false); camera.aspect = w / h;
  const usable = 1 - ((small ? 275 : 250) + (trackerPage ? 60 : 0)) / h, half = Math.tan(THREE.MathUtils.degToRad(14));
  const tall = DIM[current].h + 14, d = Math.max(tall / 2 / half / usable, 58 / 2 / half / camera.aspect);
  camera.setViewOffset(w, h, 0, (small ? 22 : 30) + (trackerPage ? 30 : 0), w, h);
  camera.updateProjectionMatrix();
  const dir = camera.position.lengthSq() ? camera.position.clone().sub(controls.target).normalize() : (openTarget ? (current === 'board' ? new THREE.Vector3(-1, 0.45, 0.62) : new THREE.Vector3(-1, 0.3, 0.75)) : new THREE.Vector3(-0.42, 0.12, 1)).normalize();
  controls.target.set(0, 5, openTarget && current === 'board' ? 16 : 0); camera.position.copy(dir.multiplyScalar(openTarget ? d * (current === 'board' ? 1.36 : 1.12) : d)).add(controls.target); controls.update();
}
function show(v, c) {
  current = v; colour = c;
  for (const k in models) {
    const u = models[k].userData, black = c === 'black'; models[k].visible = k === v;
    if (u.body) u.body.forEach(m => { m.material = black ? matBlack : matGlow; });
    u.base.material = black ? matBlack : matGlow; u.text.material = black ? matGlow : matBlack;
    u.halo.black.visible = black; u.halo.white.visible = !black;
    for (const n in u.sig) { const m = u.sig[n]; m.visible = +n === count && k !== 'board'; m.material = black ? matGlow : matBlack; m.userData.halo.visible = m.visible && black; }
  }
  document.querySelectorAll('[data-c]').forEach(b => b.setAttribute('aria-pressed', b.dataset.c === c));
  document.querySelectorAll('[data-v]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v));
  document.querySelectorAll('[data-n]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.n === count));
  document.querySelectorAll('[data-side]').forEach(b => b.setAttribute('aria-pressed', (b.dataset.side === 'back') === back));
  if (!small) { document.getElementById('dim').textContent = DIM[v].title; document.getElementById('dimnote').textContent = DIM[v].note; }
  frame();
}
// turn the piece itself and put the camera back in front, so the chosen side always ends up facing the viewer
function face(b) { back = b; camera.position.set(0, 0, 0); show(current, colour); }
document.querySelectorAll('[data-side]').forEach(b => b.addEventListener('click', () => face(b.dataset.side === 'back')));
document.querySelectorAll('[data-n]').forEach(b => b.addEventListener('click', () => { count = +b.dataset.n; face(true); }));
document.querySelectorAll('[data-v]').forEach(b => b.addEventListener('click', () => { current = b.dataset.v; face(openTarget && current === 'board' ? true : back); }));
document.querySelectorAll('[data-c]').forEach(b => b.addEventListener('click', () => show(current, b.dataset.c)));
const apart = document.getElementById('apart');
apart?.addEventListener('click', () => {
  openTarget = openTarget ? 0 : 1; apart.setAttribute('aria-pressed', !!openTarget); apart.textContent = openTarget ? '合返埋' : '拆開睇'; face(openTarget && current === 'board' ? true : back);
});
const light = document.getElementById('light');
light.addEventListener('click', () => {
  darkTarget = darkTarget ? 0 : 1; document.documentElement.classList.toggle('off', !!darkTarget);
  light.setAttribute('aria-pressed', !!darkTarget); light.textContent = darkTarget ? '開返燈' : '熄燈睇夜光';
});
controls.addEventListener('start', () => { idle = false; hint.style.opacity = 0; });
new ResizeObserver(frame).observe(stage);

function tick(now) {
  dark += (darkTarget - dark) * 0.09;
  key.intensity = 2.2 * (1 - dark) + 0.05 * dark; scene.environmentIntensity = 0.75 * (1 - dark) + 0.05 * dark;
  matGlow.emissiveIntensity = dark * 1.15;
  const m = models[current];
  turn += ((back ? Math.PI : 0) - turn) * (calm ? 1 : 0.1);
  open += (openTarget - open) * (calm ? 1 : 0.1);
  sway = idle && !calm && !openTarget ? Math.sin((now - t0) / 1900) * 0.38 : sway * 0.94;
  if (m) {
    m.userData.halo[colour].material.opacity = dark * 0.85; m.userData.sig[count].userData.halo.material.opacity = dark * 0.85;
    m.rotation.y = turn + sway; m.userData.apart?.forEach(([g, z, dz]) => { g.position.z = z + dz * open; });
  }
  controls.update(); renderer.render(scene, camera); requestAnimationFrame(tick);
}
try {
  const o = await (await fetch('outline.json')).json();
  const sig = await (await fetch('sig.json')).json();
  await Promise.all((trackerPage ? Object.keys(TAG) : signPage ? ['keychain'] : ['keychain', 'keychain_english']).map(v => load(v, o[TAG[v] ? 'keychain' : v], sig)));
  hint.textContent = '用手指拖住轉，兩隻手指縮放'; show(current, 'black'); requestAnimationFrame(tick);
} catch (e) { hint.textContent = '模型載入唔到，請重新整理個網頁。'; console.error(e); }
