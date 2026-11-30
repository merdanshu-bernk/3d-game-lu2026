import * as THREE from 'three';

// 1. SCENE, CAMERA & HIGH-FPS RENDERER (Partly Cloudy Baltic Sky with Pale Sunlight)
const scene = new THREE.Scene();
const skyCanvas = document.createElement('canvas');
skyCanvas.width = 512; skyCanvas.height = 256;
const sCtx = skyCanvas.getContext('2d');
const skyGrad = sCtx.createLinearGradient(0, 0, 0, 256);
skyGrad.addColorStop(0, '#7c93a6');
skyGrad.addColorStop(0.55, '#b6c2c9');
skyGrad.addColorStop(1, '#d8d5c8');
sCtx.fillStyle = skyGrad;
sCtx.fillRect(0, 0, 512, 256);

const sunGlow = sCtx.createRadialGradient(130, 75, 8, 130, 75, 115);
sunGlow.addColorStop(0, 'rgba(255, 248, 225, 0.92)');
sunGlow.addColorStop(0.35, 'rgba(255, 242, 204, 0.42)');
sunGlow.addColorStop(1, 'rgba(255, 242, 204, 0)');
sCtx.fillStyle = sunGlow;
sCtx.fillRect(0, 0, 512, 256);

sCtx.fillStyle = 'rgba(235, 240, 244, 0.35)';
[[90, 90, 75, 18], [240, 65, 95, 22], [380, 105, 85, 20], [180, 130, 110, 18]].forEach(([cx, cy, rx, ry]) => {
  sCtx.beginPath(); sCtx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); sCtx.fill();
});

scene.background = new THREE.CanvasTexture(skyCanvas);
scene.fog = new THREE.FogExp2(0xc4c9c7, 0.0052);

const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.5, 420);
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = false;
document.body.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xe6ecf0, 0x4b5852, 1.35));
const dirLight = new THREE.DirectionalLight(0xfff1d6, 1.25);
dirLight.position.set(-75, 85, 45);
scene.add(dirLight);

// 2. AUDIO SYSTEM
let audioCtx = null;
function initAudio() {
  if (audioCtx) return;
  audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  const buf = audioCtx.createBuffer(1, audioCtx.sampleRate * 2, audioCtx.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < data.length; i++) {
    last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
    data[i] = last * 1.6;
  }
  const src = audioCtx.createBufferSource();
  src.buffer = buf; src.loop = true;
  const filter = audioCtx.createBiquadFilter();
  filter.type = 'bandpass'; filter.frequency.value = 320;
  const gain = audioCtx.createGain();
  gain.gain.value = 0.12;
  src.connect(filter); filter.connect(gain); gain.connect(audioCtx.destination);
  src.start(0);
}

function playBeep(freq = 440, dur = 0.15) {
  if (!audioCtx) return;
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.08, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
  osc.connect(gain); gain.connect(audioCtx.destination);
  osc.start(now); osc.stop(now + dur);
}

// 3. TEXTURE & BUILDING HELPERS
function makeTextTex(text, bg, fg, w = 512, h = 128, size = 40) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  if (bg !== 'transparent') { ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h); }
  ctx.fillStyle = fg;
  ctx.font = `bold ${size}px sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const lines = text.split('\n');
  lines.forEach((l, i) => ctx.fillText(l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * (size * 1.15)));
  const tex = new THREE.CanvasTexture(c);
  tex.minFilter = THREE.LinearFilter;
  return tex;
}

const facadeCache = new Map();
function getFacadeMat(hex, cols = 6, rows = 4, colorfulBalconies = false) {
  const key = `${hex}_${cols}_${rows}_${colorfulBalconies}`;
  if (facadeCache.has(key)) return facadeCache.get(key);
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#' + hex.toString(16).padStart(6, '0');
  ctx.fillRect(0, 0, 256, 256);
  const pw = 256 / cols, ph = 256 / rows;
  const panelColors = ['#e07a3f', '#e5b93b', '#3b73a8', '#5b8c6a', '#d95b43', '#4b89ac'];

  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const x = col * pw, y = r * ph;
      ctx.fillStyle = '#232e33';
      ctx.fillRect(x + pw * 0.2, y + ph * 0.16, pw * 0.6, ph * 0.45);
      if (colorfulBalconies && col % 2 === 0) {
        ctx.fillStyle = panelColors[(r * 3 + col) % panelColors.length];
        ctx.fillRect(x + pw * 0.1, y + ph * 0.52, pw * 0.8, ph * 0.42);
        ctx.strokeStyle = 'rgba(0,0,0,0.35)';
        ctx.strokeRect(x + pw * 0.1, y + ph * 0.52, pw * 0.8, ph * 0.42);
      }
    }
  }
  const mat = new THREE.MeshLambertMaterial({ map: new THREE.CanvasTexture(c) });
  facadeCache.set(key, mat);
  return mat;
}

function makeShopFrontMat(wallHex, accentHex) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = wallHex;
  ctx.fillRect(0, 0, 512, 256);
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, 512, 34);

  const winBoxes = [[24, 96, 155, 136], [333, 96, 155, 136], [202, 102, 108, 154]];
  winBoxes.forEach(([wx, wy, ww, wh], idx) => {
    const grad = ctx.createLinearGradient(wx, wy, wx + ww, wy + wh);
    grad.addColorStop(0, '#2a414d');
    grad.addColorStop(0.5, '#4c6d7d');
    grad.addColorStop(1, '#1f313b');
    ctx.fillStyle = grad;
    ctx.fillRect(wx, wy, ww, wh);

    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath();
    ctx.moveTo(wx + 14, wy); ctx.lineTo(wx + 42, wy);
    ctx.lineTo(wx + 12, wy + wh); ctx.lineTo(wx, wy + wh);
    ctx.fill();

    ctx.strokeStyle = '#cfd8dc';
    ctx.lineWidth = 4;
    ctx.strokeRect(wx, wy, ww, wh);
    ctx.beginPath();
    ctx.moveTo(wx + ww / 2, wy); ctx.lineTo(wx + ww / 2, wy + wh);
    if (idx < 2) {
      ctx.moveTo(wx, wy + wh * 0.35); ctx.lineTo(wx + ww, wy + wh * 0.35);
    }
    ctx.stroke();
  });

  const tex = new THREE.CanvasTexture(c);
  tex.minFilter = THREE.LinearFilter;
  return new THREE.MeshLambertMaterial({ map: tex });
}

const colliders = [];
const interactables = [];
function addBox(x, y, z, w, h, d, mat, solid = true) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  scene.add(mesh);
  if (solid) colliders.push({ minX: x - w / 2 - 0.6, maxX: x + w / 2 + 0.6, minZ: z - d / 2 - 0.6, maxZ: z + d / 2 + 0.6 });
  return mesh;
}

function addSign(x, y, z, w, h, tex, rotY = 0) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
  m.position.set(x, y, z); m.rotation.y = rotY;
  scene.add(m);
}

// 4. STREET GRID
const matAsphalt = new THREE.MeshLambertMaterial({ color: 0x373c40 });
const matRoof = new THREE.MeshLambertMaterial({ color: 0x32383c });
const ground = new THREE.Mesh(new THREE.PlaneGeometry(390, 210), new THREE.MeshLambertMaterial({ color: 0x545f56 }));
ground.rotation.x = -Math.PI / 2;
scene.add(ground);

function addRoad(x, z, w, d, name, vert = false) {
  addBox(x, 0.04, z, w, 0.08, d, matAsphalt, false);
  const plane = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 3.2),
    new THREE.MeshBasicMaterial({ map: makeTextTex(name.toUpperCase(), 'transparent', 'rgba(235,240,245,0.85)', 700, 128, 38), transparent: true, depthWrite: false })
  );
  plane.rotation.x = -Math.PI / 2;
  if (vert) plane.rotation.z = Math.PI / 2;
  plane.position.set(x, 0.095, z);
  scene.add(plane);
}

addRoad(40, -72, 340, 6.5, 'Slimnīcas / Lēpju iela');
addRoad(40, -18, 340, 9.0, 'Parādes iela');
addRoad(40, 46, 340, 6.5, 'Birzes iela');
addRoad(-116, -12, 8.0, 145, 'Plēksnes iela', true);
addRoad(48, -12, 6.5, 145, 'Zviņu iela', true);
addRoad(178, -12, 7.5, 155, 'Birutas Baumanes aleja', true);

// 5. BUS STOPS (REMOVED PLĒKSNES IELA POLES; ZVIŅU IELA POLE OUTSIDE KINDERGARTEN + NORTH SHELTER)
function createBusStopPole(x, z, stopName, rotY = 0) {
  const g = new THREE.Group();
  g.position.set(x, 0, z); g.rotation.y = rotY;

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.88, 8), new THREE.MeshLambertMaterial({ color: 0xf0f4f7 }));
  pole.position.y = 0.94;

  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1565c0'; ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(36, 36, 184, 184);
  ctx.fillStyle = '#11161a'; ctx.fillRect(68, 62, 120, 112);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(80, 76, 96, 46); ctx.fillRect(80, 142, 22, 16); ctx.fillRect(154, 142, 22, 16);
  ctx.fillStyle = '#11161a'; ctx.fillRect(82, 174, 22, 18); ctx.fillRect(152, 174, 22, 18);
  const iconMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c) });
  const blueMat = new THREE.MeshLambertMaterial({ color: 0x1565c0 });
  const topSign = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.62, 0.08), [blueMat, blueMat, blueMat, blueMat, iconMat, iconMat]);
  topSign.position.y = 2.72;

  const nameMat = new THREE.MeshBasicMaterial({ map: makeTextTex(stopName, '#ffffff', '#11161a', 256, 192, 34) });
  const whiteMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const botSign = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.48, 0.07), [whiteMat, whiteMat, whiteMat, whiteMat, nameMat, nameMat]);
  botSign.position.y = 2.12;

  g.add(pole, topSign, botSign);
  scene.add(g);
}

// Zviņu iela South Pole (outside kindergarten fence at X = 28.5, before white apartment & Zviņu iela road)
createBusStopPole(28.5, -12.6, 'Zviņu\niela', 0);

// Zviņu iela North Shelter (with rain shelter roof positioned BETWEEN Mego and Stadium at X = -81)
function createBusShelter(x, z, stopName) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const back = new THREE.Mesh(new THREE.BoxGeometry(3.6, 2.3, 0.12), new THREE.MeshBasicMaterial({ color: 0x78909c, transparent: true, opacity: 0.55 }));
  back.position.set(0, 1.15, -0.75);
  const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.3, 1.4), new THREE.MeshBasicMaterial({ color: 0x78909c, transparent: true, opacity: 0.55 }));
  sideL.position.set(-1.75, 1.15, -0.05);
  const sideR = sideL.clone(); sideR.position.x = 1.75;
  const roof = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.18, 1.8), matRoof);
  roof.position.set(0, 2.38, 0);
  const bench = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.12, 0.45), new THREE.MeshLambertMaterial({ color: 0x5d4037 }));
  bench.position.set(0, 0.5, -0.45);
  g.add(back, sideL, sideR, roof, bench);
  scene.add(g);
  createBusStopPole(x + 2.3, z + 0.4, stopName, Math.PI);
}
createBusShelter(-81, -24.5, 'Zviņu\niela');

// 6. SOUTH SIDE SEQUENCE (WALKING WEST TOWARD BUS ORIGIN)
// 1. Abandoned Kindergarten: Front Sandy Yard with Slide, Seesaw & Pull-up Bars + Low Gray Fence + White Schoolhouse in Back
addBox(18, 0.05, -8.5, 16, 0.1, 8.5, new THREE.MeshLambertMaterial({ color: 0xc2b280 }), false);

const rustMetal = new THREE.MeshLambertMaterial({ color: 0x6d7578 });
const yellowRailMat = new THREE.MeshLambertMaterial({ color: 0xd9a738 });
const redRoofMat = new THREE.MeshLambertMaterial({ color: 0xb54e38 });
const slideChuteMat = new THREE.MeshLambertMaterial({ color: 0x4b799e });

[[-0.65, -0.65], [0.65, -0.65], [-0.65, 0.65], [0.65, 0.65]].forEach(([dx, dz]) => {
  addBox(13.5 + dx, 1.35, -7.2 + dz, 0.12, 2.7, 0.12, rustMetal, false);
});
addBox(13.5, 1.85, -7.2, 1.45, 0.14, 1.45, rustMetal, false);
addBox(13.5, 2.25, -6.5, 1.45, 0.1, 0.1, yellowRailMat, false);
addBox(12.8, 2.25, -7.2, 0.1, 0.1, 1.45, yellowRailMat, false);
const towerRoof = new THREE.Mesh(new THREE.ConeGeometry(1.15, 0.85, 4), redRoofMat);
towerRoof.position.set(13.5, 3.1, -7.2); towerRoof.rotation.y = Math.PI / 4;
scene.add(towerRoof);
for (let s = 1; s <= 4; s++) {
  addBox(14.2 + s * 0.28, s * 0.38, -7.2, 0.18, 0.08, 0.9, yellowRailMat, false);
}
const chuteGroup = new THREE.Group();
chuteGroup.position.set(13.5, 1.02, -9.2);
chuteGroup.rotation.x = 0.56;
const chuteBed = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.1, 3.3), slideChuteMat);
const railL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.28, 3.3), yellowRailMat); railL.position.set(-0.48, 0.12, 0);
const railR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.28, 3.3), yellowRailMat); railR.position.set(0.48, 0.12, 0);
chuteGroup.add(chuteBed, railL, railR);
scene.add(chuteGroup);

// Seesaw (翹翹板)
addBox(18.5, 0.38, -8.5, 0.14, 0.76, 0.55, rustMetal, false);
const seesawGroup = new THREE.Group();
seesawGroup.position.set(18.5, 0.78, -8.5);
seesawGroup.rotation.z = 0.22;
const plank = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.1, 0.42), new THREE.MeshLambertMaterial({ color: 0xc97b36 }));
const handleL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.34), redRoofMat); handleL.position.set(-1.35, 0.2, 0);
const handleR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.34), redRoofMat); handleR.position.set(1.35, 0.2, 0);
seesawGroup.add(plank, handleL, handleR);
scene.add(seesawGroup);

// Pull-up Bars
addBox(22.2, 1.1, -8.5, 0.1, 2.2, 0.1, rustMetal, false);
addBox(24.0, 1.1, -8.5, 0.1, 2.2, 0.1, rustMetal, false);
addBox(23.1, 2.15, -8.5, 1.9, 0.08, 0.08, rustMetal, false);
addBox(25.4, 0.85, -8.5, 0.1, 1.7, 0.1, rustMetal, false);
addBox(24.7, 1.65, -8.5, 1.5, 0.08, 0.08, rustMetal, false);

// Low Gray Fence surrounding Abandoned Kindergarten compound (X = 9.5 to 26.5)
const lowFenceMat = new THREE.MeshLambertMaterial({ color: 0x858d91 });
addBox(13.2, 0.65, -12.8, 7.4, 1.3, 0.14, lowFenceMat);
addBox(22.8, 0.65, -12.8, 7.4, 1.3, 0.14, lowFenceMat);
addBox(9.5, 0.65, -2.6, 0.14, 1.3, 20.4, lowFenceMat);
addBox(26.5, 0.65, -2.6, 0.14, 1.3, 20.4, lowFenceMat);
addBox(18, 0.65, 7.5, 17.0, 1.3, 0.14, lowFenceMat);

// White Old Kindergarten Building set back behind the sandy yard
const abandonedMesh = addBox(18, 2.8, 1.5, 15, 5.6, 10, getFacadeMat(0xe5e8ea, 5, 2));
addBox(18, 5.7, 1.5, 15.6, 0.25, 10.6, matRoof, false);

// White Apartment between Zviņu iela bus stop (X=28.5) and Zviņu iela road (X=48)
addBox(37.5, 6.5, -5, 12, 13, 9, getFacadeMat(0xe6eaed, 4, 5));

// 2. Grove of Trees (X = 1 to 8) -> 3. White Apt (X = -7) -> 4. Red Apt (X = -21)
addBox(-7, 6.5, -5, 12, 13, 9, getFacadeMat(0xe2e6e8, 4, 5));
addBox(-21, 6.5, -5, 12, 13, 9, getFacadeMat(0xb55d3d, 4, 5));

// 5. Recessed Medical Center & Aptieka (X = -38, set back at Z = 6)
addBox(-38, 0.045, -6, 16, 0.09, 12, matAsphalt, false);
const clinicMesh = addBox(-38, 5.75, 6, 16, 11.5, 10, getFacadeMat(0xbcc2c4, 5, 4));
addSign(-38, 12.2, 0.8, 15, 2.0, makeTextTex('MEDICĪNAS CENTRS  APTIEKA', '#dce4e8', '#8c3b3b', 768, 96, 36), Math.PI);

// 6. Long Horizontal White Residential Building (X = -58)
addBox(-58, 4.2, -5, 20, 8.4, 9, getFacadeMat(0xe6eaed, 7, 3));

// 7. Parking Lot "P" (X = -76)
addBox(-76, 0.05, -5, 12, 0.1, 13, matAsphalt, false);
addBox(-80, 1.5, -10.5, 0.08, 3.0, 0.08, new THREE.MeshLambertMaterial({ color: 0xeceff1 }), false);
addSign(-80, 2.8, -10.5, 0.85, 0.85, makeTextTex('P', '#1565c0', '#ffffff', 128, 128, 76), Math.PI);

// 8. Maxima X with Detailed Glass Doors, Display Windows & Canopy (X = -96)
const maximaSideMat = new THREE.MeshLambertMaterial({ color: 0x42494f });
const maximaFrontMat = makeShopFrontMat('#42494f', '#1e3a6e');
const maximaMesh = addBox(-96, 3.1, -6, 18, 6.2, 11, [maximaSideMat, maximaSideMat, maximaSideMat, maximaSideMat, maximaSideMat, maximaFrontMat]);
addSign(-96, 5.55, -11.6, 10, 1.9, makeTextTex('MAXIMA X', '#1e3a6e', '#fff', 512, 128, 62), Math.PI);
const glassDoorMat = new THREE.MeshBasicMaterial({ color: 0x5c8496, transparent: true, opacity: 0.72 });
const frameMat = new THREE.MeshLambertMaterial({ color: 0xdce4e8 });
addBox(-96, 1.4, -11.58, 3.4, 2.7, 0.14, glassDoorMat, false);
addBox(-96, 1.4, -11.64, 0.12, 2.7, 0.18, frameMat, false);
addBox(-96, 2.85, -12.1, 4.4, 0.16, 1.1, new THREE.MeshLambertMaterial({ color: 0x1e3a6e }), false);

// 7. EAST OF ZVIŅU IELA (X = 52 TO 175):
// SOUTH SIDE: 口-SHAPED APARTMENT COMPLEX -> ㄇ-SHAPED APARTMENT COMPLEX -> LARGE GREEN LAWN -> BIRUTAS BAUMANES ALEJA
// A. 口-shaped (Courtyard Square) Apartment Complex (X = 56 to 88, Z = -6 to 26)
const aptColorMat = getFacadeMat(0xc5cacd, 6, 5, true);
const aptWhiteMat = getFacadeMat(0xe2e6e8, 6, 5);
addBox(72, 6.5, -6, 30, 13, 7, aptColorMat);  // North wing facing road
addBox(72, 6.5, 24, 30, 13, 7, aptColorMat);  // South wing
addBox(60.5, 6.5, 9, 7, 13, 23, aptWhiteMat); // West wing
addBox(83.5, 6.5, 9, 7, 13, 23, aptWhiteMat); // East wing
// Green courtyard inside 口-shaped complex
addBox(72, 0.05, 9, 16, 0.1, 22, new THREE.MeshLambertMaterial({ color: 0x4b694a }), false);

// B. ㄇ-shaped (U-shaped opening North toward Parādes iela) Apartment Complex (X = 98 to 130, Z = -6 to 24)
const colorfulAptMesh = addBox(114, 6.5, 22, 30, 13, 7, aptColorMat); // Back South horizontal bar
addBox(102.5, 6.5, 6.5, 7, 13, 24, aptWhiteMat); // West vertical arm
addBox(125.5, 6.5, 6.5, 7, 13, 24, aptWhiteMat); // East vertical arm
// Green courtyard inside ㄇ-shaped complex
addBox(114, 0.05, 6.5, 16, 0.1, 23, new THREE.MeshLambertMaterial({ color: 0x4b694a }), false);

// C. Large Open Green Lawn (X = 134 to 172) before Birutas Baumanes aleja (X = 178)
addBox(153, 0.06, 8, 38, 0.12, 42, new THREE.MeshLambertMaterial({ color: 0x52754f }), false);

// NORTH SIDE OPPOSITE APARTMENT COMPLEXES (X = 56 to 170):
// DETACHED HOUSES OF VARIED SHAPES WITH WHITE OR WOODEN FENCES
function createDetachedHouse(x, z, style, fenceType = 'white') {
  const g = new THREE.Group();
  g.position.set(x, 0, z);

  const fMat = fenceType === 'white'
    ? new THREE.MeshLambertMaterial({ color: 0xf0f4f7 })
    : new THREE.MeshLambertMaterial({ color: 0x8c5a32 });

  // Perimeter White or Wooden Fence (13m x 14m lot)
  const fw = 13.0, fd = 14.0, fh = 1.05;
  addBox(x - 3.6, fh / 2, z + fd / 2, 5.8, fh, 0.12, fMat); // Front left fence
  addBox(x + 3.6, fh / 2, z + fd / 2, 5.8, fh, 0.12, fMat); // Front right fence (driveway gap)
  addBox(x, fh / 2, z - fd / 2, fw, fh, 0.12, fMat);       // Back fence
  addBox(x - fw / 2, fh / 2, z, 0.12, fh, fd, fMat);       // Left fence
  addBox(x + fw / 2, fh / 2, z, 0.12, fh, fd, fMat);       // Right fence

  if (style === 1) {
    // Classic Gabled Wooden Cottage
    addBox(x, 2.2, z, 6.5, 4.4, 7.5, getFacadeMat(0xc9965b, 2, 2));
    const roof = new THREE.Mesh(new THREE.ConeGeometry(5.5, 2.5, 4), new THREE.MeshLambertMaterial({ color: 0x8c3b2b }));
    roof.position.set(x, 5.65, z); roof.rotation.y = Math.PI / 4;
    scene.add(roof);
  } else if (style === 2) {
    // L-Shaped White Stucco Villa with Dark Gray Hip Roof
    addBox(x - 1.2, 2.4, z - 0.8, 7.2, 4.8, 5.2, getFacadeMat(0xeceff1, 3, 2));
    addBox(x + 1.8, 2.0, z + 2.2, 4.2, 4.0, 4.8, getFacadeMat(0xeceff1, 2, 2));
    addBox(x - 1.2, 4.95, z - 0.8, 7.6, 0.3, 5.6, matRoof, false);
    addBox(x + 1.8, 4.15, z + 2.2, 4.6, 0.3, 5.2, matRoof, false);
  } else if (style === 3) {
    // Tall Two-Story Yellow/Cream House with Steep Pitched Roof
    addBox(x, 2.8, z, 6.0, 5.6, 6.5, getFacadeMat(0xe3cf88, 2, 2));
    const roof = new THREE.Mesh(new THREE.ConeGeometry(5.0, 2.8, 4), new THREE.MeshLambertMaterial({ color: 0x3b4d3f }));
    roof.position.set(x, 7.0, z); roof.rotation.y = Math.PI / 4;
    scene.add(roof);
  } else {
    // Wide Single-Story Brick & Timber Ranch House
    addBox(x, 1.9, z, 8.2, 3.8, 6.0, getFacadeMat(0xa8553a, 3, 1));
    const roof = new THREE.Mesh(new THREE.ConeGeometry(5.8, 2.0, 4), new THREE.MeshLambertMaterial({ color: 0x454d52 }));
    roof.position.set(x, 4.8, z); roof.rotation.y = Math.PI / 4;
    scene.add(roof);
  }
}

createDetachedHouse(60, -32, 1, 'white');
createDetachedHouse(77, -32, 2, 'wood');
createDetachedHouse(94, -32, 3, 'white');
createDetachedHouse(111, -32, 4, 'wood');
createDetachedHouse(128, -32, 2, 'white');
createDetachedHouse(145, -32, 1, 'wood');
createDetachedHouse(162, -32, 3, 'white');

// 8. NORTH SIDE SEQUENCE WEST OF ZVIŅU IELA (MEGO -> ZVIŅU SHELTER -> STADIUM -> SCHOOL -> APTS)
const megoSideMat = new THREE.MeshLambertMaterial({ color: 0xb0533c });
const megoFrontMat = makeShopFrontMat('#b0533c', '#1b4f9c');
const megoMesh = addBox(-96, 3.8, -30, 18, 7.6, 12, [megoSideMat, megoSideMat, megoSideMat, megoSideMat, megoFrontMat, megoSideMat]);
addSign(-92, 6.85, -23.8, 6.5, 1.7, makeTextTex('mego', '#1b4f9c', '#f5c518', 256, 128, 72));
addBox(-96, 1.4, -23.92, 3.4, 2.7, 0.14, glassDoorMat, false);
addBox(-96, 1.4, -23.86, 0.12, 2.7, 0.18, frameMat, false);
addBox(-96, 2.85, -23.4, 4.4, 0.16, 1.1, new THREE.MeshLambertMaterial({ color: 0x1b4f9c }), false);
addBox(-86.2, 1.05, -26.2, 1.1, 2.1, 2.8, new THREE.MeshLambertMaterial({ color: 0xd49b27 }));

// Parallel Playground near Slimnīcas iela (behind Mego at Z = -52)
addBox(-96, 0.05, -52, 22, 0.1, 18, new THREE.MeshLambertMaterial({ color: 0x495b4c }), false);
addBox(-96, 0.07, -52, 15, 0.14, 12, new THREE.MeshLambertMaterial({ color: 0x8f8370 }), false);
const barMat = new THREE.MeshLambertMaterial({ color: 0xcfd8dc });
addBox(-91, 1.3, -50, 0.12, 2.6, 0.12, barMat, false);
addBox(-93.5, 1.3, -50, 0.12, 2.6, 0.12, barMat, false);
addBox(-92.25, 2.55, -50, 2.6, 0.1, 0.1, barMat, false);
addBox(-101, 0.5, -52, 0.7, 0.18, 2.6, new THREE.MeshLambertMaterial({ color: 0x5d4037 }), false);
addBox(-101.3, 0.85, -52, 0.12, 0.65, 2.6, new THREE.MeshLambertMaterial({ color: 0x5d4037 }), false);

// Stadium & Running Track with Green Ball-Stop Netting (X = -54)
addBox(-54, 0.06, -34, 34, 0.12, 20, new THREE.MeshLambertMaterial({ color: 0x6e4d47 }), false);
addBox(-54, 0.08, -34, 25, 0.15, 13, new THREE.MeshLambertMaterial({ color: 0x4a6348 }), false);
addSign(-71.2, 1.5, -29, 4.2, 2.1, makeTextTex('RĪGAS FUTBOLA SKOLAS\nSPORTA BĀZE "DAUGAVGRĪVA"', '#167596', '#fff', 512, 256, 30), -Math.PI / 2);

const netCanvas = document.createElement('canvas');
netCanvas.width = 64; netCanvas.height = 64;
const nCtx = netCanvas.getContext('2d');
nCtx.strokeStyle = 'rgba(46, 125, 78, 0.82)';
nCtx.lineWidth = 3;
nCtx.strokeRect(2, 2, 60, 60);
nCtx.beginPath();
nCtx.moveTo(0, 32); nCtx.lineTo(64, 32);
nCtx.moveTo(32, 0); nCtx.lineTo(32, 64);
nCtx.stroke();
const netTex = new THREE.CanvasTexture(netCanvas);
netTex.wrapS = THREE.RepeatWrapping; netTex.wrapT = THREE.RepeatWrapping;
netTex.repeat.set(28, 4);
const greenNetMat = new THREE.MeshBasicMaterial({ map: netTex, transparent: true, side: THREE.DoubleSide, depthWrite: false });
const netPostMat = new THREE.MeshLambertMaterial({ color: 0x2e593f });

const netNorth = new THREE.Mesh(new THREE.PlaneGeometry(34.4, 4.2), greenNetMat); netNorth.position.set(-54, 2.1, -44.2);
const netWest = new THREE.Mesh(new THREE.PlaneGeometry(20.4, 4.2), greenNetMat); netWest.rotation.y = Math.PI / 2; netWest.position.set(-71.2, 2.1, -34);
const netEast = new THREE.Mesh(new THREE.PlaneGeometry(20.4, 4.2), greenNetMat); netEast.rotation.y = Math.PI / 2; netEast.position.set(-36.8, 2.1, -34);
const netSouthL = new THREE.Mesh(new THREE.PlaneGeometry(13, 4.2), greenNetMat); netSouthL.position.set(-64.7, 2.1, -23.8);
const netSouthR = new THREE.Mesh(new THREE.PlaneGeometry(13, 4.2), greenNetMat); netSouthR.position.set(-43.3, 2.1, -23.8);
scene.add(netNorth, netWest, netEast, netSouthL, netSouthR);

[[-71.2, -44.2], [-36.8, -44.2], [-71.2, -23.8], [-36.8, -23.8], [-58.2, -23.8], [-49.8, -23.8]].forEach(([px, pz]) => {
  addBox(px, 2.1, pz, 0.14, 4.2, 0.14, netPostMat, false);
});

// Rīga Daugavgrīva School (X = -6)
addBox(-6, 4.75, -34, 22, 9.5, 14, getFacadeMat(0x8d9499, 7, 3));
addSign(-6, 8.2, -26.8, 12, 1.6, makeTextTex('RĪGAS DAUGAVGRĪVAS PAMATSKOLA', '#1e3a6e', '#ffffff', 512, 96, 30));

// Red/White Apartments before Zviņu iela (X = 22 & X = 38)
addBox(22, 6.5, -30, 13, 13, 9, getFacadeMat(0xb55d3d, 5, 5));
addBox(38, 6.5, -30, 13, 13, 9, getFacadeMat(0xe2e6e8, 5, 5));

// Rich Green, Yellow & Bare Dead Trees
const trunkMat = new THREE.MeshLambertMaterial({ color: 0x3e3631 });
const deadWoodMat = new THREE.MeshLambertMaterial({ color: 0x5c534c });
const greenLeafMat = new THREE.MeshLambertMaterial({ color: 0x3b5943 });
const yellowLeafMat = new THREE.MeshLambertMaterial({ color: 0xd49b35 });
const gTrunk = new THREE.CylinderGeometry(0.18, 0.3, 4.8, 5);
const gCrownLow = new THREE.ConeGeometry(1.9, 2.8, 6);
const gCrownHigh = new THREE.ConeGeometry(1.4, 2.4, 6);
const gBranch = new THREE.CylinderGeometry(0.06, 0.14, 2.2, 4);

function spawnTree(tx, tz, type = 'green') {
  const tr = new THREE.Mesh(gTrunk, type === 'dead' ? deadWoodMat : trunkMat);
  tr.position.set(tx, 2.4, tz);
  scene.add(tr);
  if (type === 'dead') {
    const b1 = new THREE.Mesh(gBranch, deadWoodMat); b1.position.set(tx - 0.5, 4.5, tz); b1.rotation.z = 0.65;
    const b2 = new THREE.Mesh(gBranch, deadWoodMat); b2.position.set(tx + 0.55, 4.8, tz + 0.2); b2.rotation.z = -0.6;
    const b3 = new THREE.Mesh(gBranch, deadWoodMat); b3.position.set(tx, 5.1, tz - 0.45); b3.rotation.x = -0.55;
    scene.add(b1, b2, b3);
  } else {
    const mat = type === 'yellow' ? yellowLeafMat : greenLeafMat;
    const c1 = new THREE.Mesh(gCrownLow, mat); c1.position.set(tx, 4.6, tz);
    const c2 = new THREE.Mesh(gCrownHigh, mat); c2.position.set(tx, 6.0, tz);
    scene.add(c1, c2);
  }
}

[
  [7, -3, 'yellow'], [5, -8, 'green'], [2, -2, 'dead'], [8, -10, 'yellow'], [1, -9, 'green'], [4, -11, 'dead'],
  [11, -25, 'yellow'], [13, -33, 'green'], [30, -25, 'dead'], [44, -25, 'yellow'],
  [-14, -11, 'yellow'], [-29, -11, 'green'], [-48, -11, 'dead'], [-69, -11, 'yellow'], [-85, -11, 'green'],
  [-30, -24.5, 'yellow'], [-75, -24.5, 'green'], [-84, -44, 'yellow'], [-107, -44, 'green'], [-109, -26, 'dead'],
  [54, -11, 'yellow'], [92, -11, 'green'], [132, -11, 'dead'], [145, 2, 'yellow'], [162, 12, 'green'], [150, 22, 'yellow']
].forEach(([tx, tz, type]) => spawnTree(tx, tz, type));

// 9. PROTAGONIST, REALISTIC BUS 3 & 8 STORY FRAGMENTS
function makePerson(coatHex, hairHex, scale = 1, sit = false) {
  const g = new THREE.Group(); g.scale.set(scale, scale, scale);
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.95, 0.35), new THREE.MeshLambertMaterial({ color: coatHex }));
  body.position.y = sit ? 0.95 : 1.2;
  const legs = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.72, 0.3), new THREE.MeshLambertMaterial({ color: 0x263238 }));
  legs.position.set(0, sit ? 0.45 : 0.36, sit ? 0.2 : 0);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.36, 0.34), new THREE.MeshLambertMaterial({ color: 0xdcc0a8 }));
  head.position.y = sit ? 1.65 : 1.9;
  const hair = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.2, 0.38), new THREE.MeshLambertMaterial({ color: hairHex }));
  hair.position.y = sit ? 1.8 : 2.05;
  g.add(body, legs, head, hair); scene.add(g);
  return g;
}

const player = makePerson(0xdce1e5, 0x141414);
player.children[2].material.color.setHex(0x4a2e1b);
player.position.set(28.5, 0, -13.5);
player.rotation.y = -Math.PI / 2;

function makeBus() {
  const g = new THREE.Group();
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#e3e8ec'; ctx.fillRect(0, 0, 512, 82);
  ctx.fillStyle = '#1565c0'; ctx.fillRect(0, 82, 512, 46);
  ctx.fillStyle = '#1e272c';
  [28, 125, 200, 275, 395].forEach((x, i) => ctx.fillRect(x, 18, [78, 62, 62, 62, 85][i], 48));
  const sideMat = new THREE.MeshLambertMaterial({ map: new THREE.CanvasTexture(c) });
  const whiteMat = new THREE.MeshLambertMaterial({ color: 0xe3e8ec });
  const body = new THREE.Mesh(new THREE.BoxGeometry(10.6, 2.75, 2.55), [whiteMat, whiteMat, whiteMat, whiteMat, sideMat, sideMat]);
  body.position.y = 1.75;
  const led = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 0.42), new THREE.MeshBasicMaterial({ map: makeTextTex('3  DAUGAVGRĪVA', '#11161a', '#ffb300', 256, 64, 28) }));
  led.rotation.y = Math.PI / 2; led.position.set(5.32, 2.72, 0);
  const wGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.32, 10); wGeo.rotateX(Math.PI / 2);
  const wMat = new THREE.MeshLambertMaterial({ color: 0x1a1d20 });
  [[-3.2, 1.18], [-3.2, -1.18], [3.3, 1.18], [3.3, -1.18]].forEach(([wx, wz]) => {
    const w = new THREE.Mesh(wGeo, wMat); w.position.set(wx, 0.48, wz); g.add(w);
  });
  g.add(body, led); scene.add(g);
  return g;
}
const busEastbound = makeBus();
const busWestbound = makeBus(); busWestbound.rotation.y = Math.PI;

function addTarget(id, mesh, x, z, r, cat, title, text, photo = null, cap = '') {
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.85, 16), new THREE.MeshBasicMaterial({ color: 0x80cbc4, side: THREE.DoubleSide, transparent: true, opacity: 0.8 }));
  ring.rotation.x = -Math.PI / 2; ring.position.set(x, 0.16, z);
  scene.add(ring);
  interactables.push({ id, mesh, pos: new THREE.Vector3(x, 1, z), rSq: r * r, cat, title, text, photo, cap, ring });
}

addTarget('frag-abandoned', abandonedMesh, 18, -11.5, 5.5, 'URBAN MEMORY · ZVIŅU IELA STOP', 'Abandoned Kindergarten & Sandy Playground',
  'Right beside the Zviņu iela bus stop, a low gray fence surrounds a sandy yard with a slide, seesaw, and pull-up bars in front of the white former schoolhouse.');

addTarget('frag-clinic', clinicMesh, -38, -1, 6.2, 'HEALTHCARE · RECESSED COURTYARD', 'Medicīnas Centrs & Aptieka',
  'Walking back toward where the bus came from—past the trees, white apartment, and red apartment—this outpatient clinic sits recessed behind a quiet courtyard.', './photos/clinic.jpg', 'Medicīnas Centrs');

addTarget('frag-maxima', maximaMesh, -96, -13.0, 5.5, 'COMMERCIAL ANCHOR · PLĒKSNES CORNER', 'Maxima X & Parking Lot "P"',
  'Further west past the long horizontal white residential block and the P-signed parking lot, Maxima X faces Mego directly across Parādes iela.', './photos/maxima.jpg', 'Maxima X Facade');

const w1 = makePerson(0x37474f, 0x211814); w1.position.set(-88.5, 0, -23.2);
const w2 = makePerson(0x5c6bc0, 0xd4b468); w2.position.set(-90.0, 0, -23.2);
addTarget('frag-mego', w1, -89.2, -23.2, 4.8, 'RESIDENT DIALOGUE · MEGO', 'Elīna & Katrīna, Neighbors Outside Mego',
  '"Directly across from Maxima X, this corner outside Mego—right before the sheltered Zviņu iela bus stop—is our daily neighborhood meeting point."', './photos/mego.jpg', 'Mego & Omniva on Parādes iela');

const grandma = makePerson(0x6a3d7a, 0xcfd8dc, 1, true); grandma.position.set(-100.7, 0.1, -52); grandma.rotation.y = Math.PI / 2;
addTarget('frag-park', grandma, -99.5, -52, 4.8, 'RESIDENT DIALOGUE · SLIMNĪCAS IELA PLAYGROUND', 'Velta, Grandmother on the Playground Bench',
  '"Parallel to Mego toward Slimnīcas iela, this quiet playground with pull-up bars and benches lets children play safely away from the main bus road."', './photos/park.jpg', 'Playground Behind Mego');

const gmas = new THREE.Group();
const g1 = makePerson(0x546e7a, 0xeceff1); g1.position.x = -0.5;
const g2 = makePerson(0x795548, 0xb0bec5); g2.position.x = 0.5;
gmas.add(g1, g2); scene.add(gmas);
const stadTarget = { id: 'frag-stadium', mesh: gmas, pos: new THREE.Vector3(-54, 1, -25), rSq: 25, cat: 'RESIDENT DIALOGUE · STADIUM', title: 'Māra & Ludmila, Walking the Stadium Track',
  text: '"Inside the green ball-stop netting right past the Zviņu iela bus shelter, the red running track doubles as our evening neighborhood promenade."', photo: './photos/stadium.jpg', cap: 'Daugavgrīva Stadium Track', ring: null };
addTarget(stadTarget.id, gmas, -54, -25, 5.0, stadTarget.cat, stadTarget.title, stadTarget.text, stadTarget.photo, stadTarget.cap);
stadTarget.ring = interactables[interactables.length - 1].ring;

const kids = new THREE.Group();
const k1 = makePerson(0x2e5b88, 0x3e2723, 0.72); k1.position.x = -0.45;
const k2 = makePerson(0xad536a, 0xc9a85c, 0.70); k2.position.x = 0.45;
const bubble = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeTextTex('"I really want ice cream..."', 'rgba(245,248,250,0.92)', '#1c252c', 512, 96, 30), transparent: true }));
bubble.scale.set(4.2, 0.8, 1); bubble.position.y = 2.1;
kids.add(k1, k2, bubble); scene.add(kids);
const kidsTarget = { id: 'frag-kids', mesh: kids, pos: new THREE.Vector3(-6, 1, -24), rSq: 25, cat: 'AFTER-SCHOOL · RĪGAS DAUGAVGRĪVAS SCHOOL', title: 'Artūrs & Sofija, Schoolchildren',
  text: '"We just finished classes at Rīgas Daugavgrīvas pamatskola and were counting coins for ice cream at Mego or Maxima!"', photo: './photos/stadium_sign.jpg', cap: 'Rīgas Daugavgrīvas School', ring: null };
addTarget(kidsTarget.id, kids, -6, -24, 5.0, kidsTarget.cat, kidsTarget.title, kidsTarget.text, kidsTarget.photo, kidsTarget.cap);
kidsTarget.ring = interactables[interactables.length - 1].ring;

addTarget('frag-woodhouse', colorfulAptMesh, 114, -10, 6.5, 'SOVIET COURTYARD HOUSING · ZVIŅU TO BIRUTAS ALEJA', 'Courtyard Blocks & Detached Villas',
  'Past Zviņu iela, square (口) and U-shaped (ㄇ) apartment complexes with colorful balcony panels face a row of fenced detached houses before opening onto a broad green lawn toward Birutas Baumanes aleja.');

// 10. INPUT (DESKTOP + FULL MOBILE TOUCH & DIRECT TAP), MODALS & ANIMATION LOOP
const keys = {};
let isModalOpen = false, nearest = null, currentPhoto = null, camYaw = 1.35, camPitch = 0.36, dragging = false, px = 0, py = 0, vy = 0, grounded = true;
let joyX = 0, joyY = 0, lookTouchId = null, joyTouchId = null, tapStartX = 0, tapStartY = 0, tapStartTime = 0;
const collected = new Set();

window.addEventListener('keydown', e => {
  keys[e.code] = true;
  if (e.code === 'KeyE') { if (isModalOpen) closeModal(); else if (nearest) openModal(nearest); }
  if (e.code === 'Escape' && isModalOpen) closeModal();
});
window.addEventListener('keyup', e => { keys[e.code] = false; });
window.addEventListener('mousedown', e => { if (e.target.tagName !== 'BUTTON') { dragging = true; px = e.clientX; py = e.clientY; } });
window.addEventListener('mousemove', e => {
  if (!dragging || isModalOpen) return;
  camYaw -= (e.clientX - px) * 0.0055;
  camPitch = Math.max(0.08, Math.min(0.85, camPitch + (e.clientY - py) * 0.0045));
  px = e.clientX; py = e.clientY;
});
window.addEventListener('mouseup', () => { dragging = false; });

// Mobile Touch UI (Always create on touch-capable or narrow screens, z-index 9999 so nothing blocks it)
const isMobileOrTouch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0 || window.innerWidth <= 900;
if (isMobileOrTouch) {
  const mobileUI = document.createElement('div');
  mobileUI.id = 'mobile-controls';
  mobileUI.innerHTML = `
    <div id="joy-base" style="position:fixed;left:20px;bottom:24px;width:110px;height:110px;border-radius:50%;background:rgba(255,255,255,0.22);border:2px solid rgba(255,255,255,0.55);touch-action:none;z-index:9999;user-select:none;">
      <div id="joy-knob" style="position:absolute;left:34px;top:34px;width:42px;height:42px;border-radius:50%;background:rgba(255,255,255,0.85);pointer-events:none;"></div>
    </div>
    <button type="button" id="mob-interact" style="display:none;position:fixed;right:20px;bottom:104px;max-width:210px;padding:12px 16px;border-radius:24px;border:none;background:#26a69a;color:#fff;font-weight:bold;font-size:14px;line-height:1.25;box-shadow:0 4px 12px rgba(0,0,0,0.4);z-index:9999;touch-action:manipulation;cursor:pointer;">Read Story</button>
    <button type="button" id="mob-jump" style="position:fixed;right:20px;bottom:26px;width:64px;height:64px;border-radius:50%;border:2px solid rgba(255,255,255,0.6);background:rgba(255,255,255,0.25);color:#fff;font-weight:bold;font-size:14px;touch-action:manipulation;z-index:9999;user-select:none;">Bounce</button>
  `;
  document.body.appendChild(mobileUI);

  const joyBase = document.getElementById('joy-base');
  const joyKnob = document.getElementById('joy-knob');

  joyBase.addEventListener('touchstart', e => {
    e.preventDefault();
    e.stopPropagation();
    const t = e.changedTouches[0];
    joyTouchId = t.identifier;
  }, { passive: false });

  joyBase.addEventListener('touchmove', e => {
    e.preventDefault();
    e.stopPropagation();
    for (const t of e.changedTouches) {
      if (t.identifier === joyTouchId) {
        const rect = joyBase.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const maxR = 38;
        let dx = t.clientX - cx, dy = t.clientY - cy;
        const dist = Math.hypot(dx, dy);
        if (dist > maxR) { dx = (dx / dist) * maxR; dy = (dy / dist) * maxR; }
        joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
        joyX = dx / maxR;
        joyY = dy / maxR;
      }
    }
  }, { passive: false });

  const resetJoy = e => {
    for (const t of e.changedTouches) {
      if (t.identifier === joyTouchId) {
        joyTouchId = null; joyX = 0; joyY = 0;
        joyKnob.style.transform = 'translate(0px, 0px)';
      }
    }
  };
  joyBase.addEventListener('touchend', resetJoy);
  joyBase.addEventListener('touchcancel', resetJoy);

  const jumpBtn = document.getElementById('mob-jump');
  jumpBtn.addEventListener('touchstart', e => {
    e.preventDefault();
    e.stopPropagation();
    if (grounded && !isModalOpen) { vy = 7.8; grounded = false; }
  }, { passive: false });

  const mobInteractBtn = document.getElementById('mob-interact');
  const triggerMobInteract = e => {
    e.preventDefault();
    e.stopPropagation();
    if (isModalOpen) closeModal();
    else if (nearest) openModal(nearest);
  };
  mobInteractBtn.addEventListener('touchstart', triggerMobInteract, { passive: false });
  mobInteractBtn.addEventListener('click', triggerMobInteract);

  // Canvas Touch: Drag to rotate camera, Quick Tap to open nearest story
  renderer.domElement.style.touchAction = 'none';
  renderer.domElement.addEventListener('touchstart', e => {
    if (isModalOpen) return;
    for (const t of e.changedTouches) {
      if (t.identifier !== joyTouchId && lookTouchId === null) {
        lookTouchId = t.identifier;
        px = tapStartX = t.clientX;
        py = tapStartY = t.clientY;
        tapStartTime = performance.now();
      }
    }
  }, { passive: true });

  renderer.domElement.addEventListener('touchmove', e => {
    if (isModalOpen) return;
    for (const t of e.changedTouches) {
      if (t.identifier === lookTouchId) {
        camYaw -= (t.clientX - px) * 0.0075;
        camPitch = Math.max(0.08, Math.min(0.85, camPitch + (t.clientY - py) * 0.006));
        px = t.clientX; py = t.clientY;
      }
    }
  }, { passive: true });

  const endLook = e => {
    for (const t of e.changedTouches) {
      if (t.identifier === lookTouchId) {
        const moved = Math.hypot(t.clientX - tapStartX, t.clientY - tapStartY);
        const elapsed = performance.now() - tapStartTime;
        if (moved < 12 && elapsed < 300 && nearest && !isModalOpen) {
          openModal(nearest);
        }
        lookTouchId = null;
      }
    }
  };
  renderer.domElement.addEventListener('touchend', endLook);
  renderer.domElement.addEventListener('touchcancel', endLook);
}

function openModal(item) {
  isModalOpen = true;
  document.getElementById('story-category').textContent = item.cat;
  document.getElementById('story-title').textContent = item.title;
  document.getElementById('story-body').textContent = item.text;
  const pCol = document.getElementById('story-photo-col');
  const vBtn = document.getElementById('view-photo-btn');
  if (item.photo && pCol) {
    currentPhoto = { url: item.photo, cap: item.cap };
    document.getElementById('story-photo-thumb').src = item.photo;
    pCol.style.display = 'flex';
    if (vBtn) vBtn.style.display = 'inline-block';
  } else {
    currentPhoto = null;
    if (pCol) pCol.style.display = 'none';
    if (vBtn) vBtn.style.display = 'none';
  }
  document.getElementById('story-modal').style.display = 'block';
  document.getElementById('interact-prompt').style.display = 'none';
  const mobBtn = document.getElementById('mob-interact');
  if (mobBtn) mobBtn.style.display = 'none';
  playBeep(520, 0.2);

  if (!collected.has(item.id)) {
    collected.add(item.id);
    item.ring.material.color.setHex(0x546e7a);
    const li = document.getElementById(item.id);
    if (li) { li.classList.add('collected'); li.textContent = li.textContent.replace('○', '✔'); }
    const qc = document.getElementById('quest-count');
    if (qc) qc.textContent = `${collected.size} / ${interactables.length}`;
  }
}

function closeModal() {
  isModalOpen = false;
  document.getElementById('story-modal').style.display = 'none';
  const cb = document.getElementById('completion-banner');
  if (cb && collected.size === interactables.length && !cb.dataset.shown) {
    cb.dataset.shown = 'true'; cb.style.display = 'block';
  }
}

// Bind both click and touchend for reliable mobile button response
function bindTap(id, fn) {
  const el = document.getElementById(id);
  if (!el) return;
  el.style.touchAction = 'manipulation';
  el.addEventListener('click', fn);
}

bindTap('close-story-btn', closeModal);
bindTap('continue-btn', () => { document.getElementById('completion-banner').style.display = 'none'; });
bindTap('start-btn', () => { document.getElementById('intro-screen').style.display = 'none'; initAudio(); });
bindTap('view-photo-btn', () => {
  if (!currentPhoto) return;
  document.getElementById('lightbox-img').src = currentPhoto.url;
  document.getElementById('lightbox-caption').textContent = currentPhoto.cap;
  document.getElementById('photo-lightbox').style.display = 'flex';
});
bindTap('close-lightbox-btn', () => { document.getElementById('photo-lightbox').style.display = 'none'; });

function hitWall(nx, nz) {
  if (nx < -120 || nx > 195 || nz < -68 || nz > 42) return true;
  return colliders.some(b => nx > b.minX && nx < b.maxX && nz > b.minZ && nz < b.maxZ);
}

const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.getElapsedTime();

  const ec = t % 60;
  if (ec < 3.5) busEastbound.position.set(28.5, 0, -15.8);
  else if (ec < 24) busEastbound.position.set(28.5 + ((ec - 3.5) / 20.5) * 170, 0, -15.8);
  else busEastbound.position.set(-130 + ((ec - 24) / 36) * 158.5, 0, -15.8);

  const wc = (t + 30) % 60;
  busWestbound.position.set(wc < 3.5 ? -81 : 195 - ((wc - 3.5) / 56.5) * 325, 0, -20.2);

  if (!isModalOpen) {
    const ga = t * 0.22;
    gmas.position.set(-54 + Math.cos(ga) * 13, 0.15, -34 + Math.sin(ga) * 7.5);
    gmas.rotation.y = -ga;
    stadTarget.pos.set(gmas.position.x, 1, gmas.position.z);
    stadTarget.ring.position.set(gmas.position.x, 0.18, gmas.position.z);

    if (player.position.distanceToSquared(kids.position) > 20) {
      const kx = -14 + ((Math.sin(t * 0.25) + 1) / 2) * 16;
      kids.position.set(kx, 0, -24);
      kids.rotation.y = Math.cos(t * 0.25) >= 0 ? Math.PI / 2 : -Math.PI / 2;
      kidsTarget.pos.set(kx, 1, -24);
      kidsTarget.ring.position.set(kx, 0.16, -24);
    }

    const fwd = new THREE.Vector3(Math.sin(camYaw), 0, Math.cos(camYaw));
    const right = new THREE.Vector3(Math.cos(camYaw), 0, -Math.sin(camYaw));
    const dir = new THREE.Vector3();
    if (keys['KeyW'] || keys['ArrowUp']) dir.add(fwd);
    if (keys['KeyS'] || keys['ArrowDown']) dir.sub(fwd);
    if (keys['KeyA'] || keys['ArrowLeft']) dir.add(right);
    if (keys['KeyD'] || keys['ArrowRight']) dir.sub(right);
    if (Math.abs(joyY) > 0.12) dir.addScaledVector(fwd, -joyY);
    if (Math.abs(joyX) > 0.12) dir.addScaledVector(right, -joyX);

    const spd = (keys['ShiftLeft'] || keys['ShiftRight']) ? 13 : 7.2;
    if (dir.lengthSq() > 0) {
      dir.normalize();
      const nx = player.position.x + dir.x * spd * dt;
      const nz = player.position.z + dir.z * spd * dt;
      if (!hitWall(nx, player.position.z)) player.position.x = nx;
      if (!hitWall(player.position.x, nz)) player.position.z = nz;
      player.rotation.y = Math.atan2(dir.x, dir.z);
    }

    if (keys['Space'] && grounded) { vy = 7.8; grounded = false; }
    vy -= 20 * dt;
    player.position.y += vy * dt;
    if (player.position.y <= 0) { player.position.y = 0; vy = 0; grounded = true; }
  }

  nearest = null;
  let best = Infinity;
  for (const item of interactables) {
    const dSq = player.position.distanceToSquared(item.pos);
    if (dSq < item.rSq && dSq < best) { best = dSq; nearest = item; }
  }
  const prompt = document.getElementById('interact-prompt');
  const mobBtn = document.getElementById('mob-interact');
  if (nearest && !isModalOpen) {
    if (isMobileOrTouch) {
      if (prompt) prompt.style.display = 'none';
      if (mobBtn) {
        mobBtn.style.display = 'block';
        mobBtn.textContent = `點擊查看：${nearest.title}`;
      }
    } else {
      if (prompt) {
        prompt.style.display = 'block';
        prompt.innerHTML = `<kbd>E</kbd> ${nearest.title}`;
      }
      if (mobBtn) mobBtn.style.display = 'none';
    }
  } else {
    if (prompt) prompt.style.display = 'none';
    if (mobBtn) mobBtn.style.display = 'none';
  }
  
  const look = new THREE.Vector3(player.position.x, player.position.y + 1.8, player.position.z);
  const camPos = new THREE.Vector3(
    look.x - Math.sin(camYaw) * Math.cos(camPitch) * 7.5,
    look.y + Math.sin(camPitch) * 7.5,
    look.z - Math.cos(camYaw) * Math.cos(camPitch) * 7.5
  );
  camera.position.lerp(camPos, 0.25);
  camera.lookAt(look);

  renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

animate();