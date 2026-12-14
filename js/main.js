import * as THREE from 'three';

// =========================================================================
// 1. SCENE, CAMERA & HIGH-FPS RENDERER (Partly Cloudy Baltic Sky)
// =========================================================================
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
scene.fog = new THREE.FogExp2(0xc4c9c7, 0.0046);

const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.5, 460);
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = false;
document.body.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xe6ecf0, 0x4b5852, 1.35));
const dirLight = new THREE.DirectionalLight(0xfff1d6, 1.25);
dirLight.position.set(-75, 85, 45);
scene.add(dirLight);

// =========================================================================
// 2. AUDIO SYSTEM (Ambient Wind + UI Beeps + Synthesized Footsteps)
// =========================================================================
let audioCtx = null;
let stepNoiseBuf = null;

function initAudio() {
  if (audioCtx) {
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return;
  }
  audioCtx = new (window.AudioContext || window.webkitAudioContext)();

  // Ambient wind loop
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
  gain.gain.value = 0.10;
  src.connect(filter); filter.connect(gain); gain.connect(audioCtx.destination);
  src.start(0);

  // Short white-noise buffer for footsteps
  const stepLen = Math.floor(audioCtx.sampleRate * 0.09);
  stepNoiseBuf = audioCtx.createBuffer(1, stepLen, audioCtx.sampleRate);
  const sData = stepNoiseBuf.getChannelData(0);
  for (let i = 0; i < stepLen; i++) {
    sData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (stepLen * 0.35));
  }
}

function playFootstep(isRunning = false) {
  if (!audioCtx || !stepNoiseBuf) return;
  if (audioCtx.state === 'suspended') audioCtx.resume();
  const now = audioCtx.currentTime;

  const noise = audioCtx.createBufferSource();
  noise.buffer = stepNoiseBuf;
  noise.playbackRate.value = (isRunning ? 1.15 : 0.96) + (Math.random() * 0.14 - 0.07);

  const filter = audioCtx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(isRunning ? 620 : 480, now);
  filter.Q.value = 1.4;

  const gain = audioCtx.createGain();
  const peak = isRunning ? 0.14 : 0.09;
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(peak, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);

  noise.connect(filter);
  filter.connect(gain);
  gain.connect(audioCtx.destination);
  noise.start(now);
  noise.stop(now + 0.09);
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

// =========================================================================
// 3. TEXTURE & BUILDING HELPERS
// =========================================================================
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
        if ((r + col) % 3 === 0) {
          ctx.fillStyle = 'rgba(215, 228, 235, 0.72)';
          ctx.fillRect(x + pw * 0.1, y + ph * 0.14, pw * 0.8, ph * 0.38);
          ctx.strokeStyle = '#eceff1';
          ctx.strokeRect(x + pw * 0.1, y + ph * 0.14, pw * 0.8, ph * 0.38);
        }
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

function makePharmacyDoctorsFrontMat() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 384;
  const ctx = c.getContext('2d');

  // Building wall background
  ctx.fillStyle = '#dfe5e8';
  ctx.fillRect(0, 0, 512, 384);

  // 2nd Floor Header Band (Doctors)
  ctx.fillStyle = '#1f4e78';
  ctx.fillRect(0, 8, 512, 36);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 21px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('2. STĀVS · ĀRSTI / DOCTORS CLINIC', 256, 26);

  // 2nd Floor Clinic Windows
  [36, 168, 300, 404].forEach((wx, idx) => {
    const ww = idx === 3 ? 72 : 104;
    ctx.fillStyle = '#385869';
    ctx.fillRect(wx, 58, ww, 92);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.strokeRect(wx, 58, ww, 92);
    ctx.beginPath();
    ctx.moveTo(wx + ww / 2, 58);
    ctx.lineTo(wx + ww / 2, 150);
    ctx.stroke();
  });

  // Floor Divider
  ctx.fillStyle = '#b0bec5';
  ctx.fillRect(0, 174, 512, 12);

  // 1st Floor Header Band (Pharmacy)
  ctx.fillStyle = '#1b6e43';
  ctx.fillRect(0, 186, 512, 42);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 25px sans-serif';
  ctx.fillText('✚  APTIEKA · PHARMACY (1. STĀVS)', 256, 207);

  // 1st Floor Pharmacy Display Windows & Entrance Door
  const groundBoxes = [
    [28, 244, 150, 122],
    [206, 244, 100, 140],
    [334, 244, 150, 122]
  ];
  groundBoxes.forEach(([wx, wy, ww, wh], i) => {
    ctx.fillStyle = i === 1 ? '#233b47' : '#325a4c';
    ctx.fillRect(wx, wy, ww, wh);
    ctx.strokeStyle = '#cfd8dc';
    ctx.lineWidth = 4;
    ctx.strokeRect(wx, wy, ww, wh);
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

// =========================================================================
// 4. STREET GRID
// =========================================================================
const matAsphalt = new THREE.MeshLambertMaterial({ color: 0x373c40 });
const matRoof = new THREE.MeshLambertMaterial({ color: 0x32383c });
const ground = new THREE.Mesh(new THREE.PlaneGeometry(420, 260), new THREE.MeshLambertMaterial({ color: 0x545f56 }));
ground.rotation.x = -Math.PI / 2;
ground.position.z = -18;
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

addRoad(25, -52, 370, 6.2, 'Slimnīcas / Lēpju iela');
addRoad(25, -18, 370, 9.0, 'Parādes iela');
addRoad(25, 46, 370, 6.5, 'Birzes iela');
addRoad(-116, -24, 8.0, 175, 'Plēksnes iela', true);
addRoad(48, -24, 6.5, 175, 'Zviņu iela', true);
addRoad(178, -24, 7.5, 180, 'Birutas Baumanes aleja', true);

// =========================================================================
// 5. BUS STOPS & ARRIVAL NOTICE BOARD
// =========================================================================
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

createBusStopPole(28.5, -12.6, 'Zviņu\niela', 0);

const woodPostMat = new THREE.MeshLambertMaterial({ color: 0x5d4037 });
addBox(30.35, 1.15, -12.6, 0.1, 2.3, 0.1, woodPostMat, false);
addBox(32.05, 1.15, -12.6, 0.1, 2.3, 0.1, woodPostMat, false);
addBox(31.2, 2.28, -12.6, 1.95, 0.14, 0.35, matRoof, false);

const bCanvas = document.createElement('canvas'); bCanvas.width = 256; bCanvas.height = 192;
const bCtx = bCanvas.getContext('2d');
bCtx.fillStyle = '#a67b5b'; bCtx.fillRect(0, 0, 256, 192);
bCtx.strokeStyle = '#4e342e'; bCtx.lineWidth = 10; bCtx.strokeRect(0, 0, 256, 192);
[
  [20, 20, 62, 74, '#f5f5f5'], [94, 22, 68, 66, '#fff3cd'], [174, 20, 60, 78, '#e3f2fd'],
  [24, 108, 76, 62, '#ffebee'], [114, 102, 54, 68, '#e8f5e9'], [180, 110, 54, 58, '#ffffff']
].forEach(([px, py, pw, ph, col]) => {
  bCtx.fillStyle = col; bCtx.fillRect(px, py, pw, ph);
  bCtx.fillStyle = '#546e7a'; bCtx.fillRect(px + 8, py + 10, pw - 16, 8);
  bCtx.fillStyle = '#90a4ae'; bCtx.fillRect(px + 8, py + 24, pw - 22, 6);
  bCtx.fillRect(px + 8, py + 36, pw - 18, 6);
});
const boardMat = new THREE.MeshLambertMaterial({ map: new THREE.CanvasTexture(bCanvas) });
const noticeBoardMesh = addBox(31.2, 1.5, -12.6, 1.65, 1.2, 0.12, boardMat);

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
// Bus shelter stands independently on the open clearing next to the tree (X = -75, Z = -24.5)
createBusShelter(-75.0, -24.5, 'Zviņu\niela');

// =========================================================================
// 6. SOUTH SIDE SEQUENCE
// =========================================================================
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

addBox(18.5, 0.38, -8.5, 0.14, 0.76, 0.55, rustMetal, false);
const seesawGroup = new THREE.Group();
seesawGroup.position.set(18.5, 0.78, -8.5);
seesawGroup.rotation.z = 0.22;
const plank = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.1, 0.42), new THREE.MeshLambertMaterial({ color: 0xc97b36 }));
const handleL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.34), redRoofMat); handleL.position.set(-1.35, 0.2, 0);
const handleR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.34), redRoofMat); handleR.position.set(1.35, 0.2, 0);
seesawGroup.add(plank, handleL, handleR);
scene.add(seesawGroup);

addBox(22.2, 1.1, -8.5, 0.1, 2.2, 0.1, rustMetal, false);
addBox(24.0, 1.1, -8.5, 0.1, 2.2, 0.1, rustMetal, false);
addBox(23.1, 2.15, -8.5, 1.9, 0.08, 0.08, rustMetal, false);
addBox(25.4, 0.85, -8.5, 0.1, 1.7, 0.1, rustMetal, false);
addBox(24.7, 1.65, -8.5, 1.5, 0.08, 0.08, rustMetal, false);

const lowFenceMat = new THREE.MeshLambertMaterial({ color: 0x858d91 });
addBox(13.2, 0.65, -12.8, 7.4, 1.3, 0.14, lowFenceMat);
addBox(22.8, 0.65, -12.8, 7.4, 1.3, 0.14, lowFenceMat);
addBox(9.5, 0.65, -2.6, 0.14, 1.3, 20.4, lowFenceMat);
addBox(26.5, 0.65, -2.6, 0.14, 1.3, 20.4, lowFenceMat);
addBox(18, 0.65, 7.5, 17.0, 1.3, 0.14, lowFenceMat);

const abandonedMesh = addBox(18, 2.8, 1.5, 15, 5.6, 10, getFacadeMat(0xe5e8ea, 5, 2));
addBox(18, 5.7, 1.5, 15.6, 0.25, 10.6, matRoof, false);

addBox(37.5, 6.5, -5, 12, 13, 9, getFacadeMat(0xe6eaed, 4, 5));
addBox(-7, 6.5, -5, 12, 13, 9, getFacadeMat(0xe2e6e8, 4, 5));
addBox(-21, 6.5, -5, 12, 13, 9, getFacadeMat(0xb55d3d, 4, 5));

addBox(-38, 0.045, -6, 16, 0.09, 12, matAsphalt, false);
const clinicMesh = addBox(-38, 5.75, 6, 16, 11.5, 10, getFacadeMat(0xbcc2c4, 5, 4));
addSign(-38, 12.2, 0.8, 15, 2.0, makeTextTex('MEDICĪNAS CENTRS  APTIEKA', '#dce4e8', '#8c3b3b', 768, 96, 36), Math.PI);

addBox(-58, 4.2, -5, 20, 8.4, 9, getFacadeMat(0xe6eaed, 7, 3));

// Parking Lot "P" (X = -76) with 3 Parked Cars
addBox(-76, 0.05, -5, 12, 0.1, 13, matAsphalt, false);
addBox(-80, 1.5, -10.5, 0.08, 3.0, 0.08, new THREE.MeshLambertMaterial({ color: 0xeceff1 }), false);
addSign(-80, 2.8, -10.5, 0.85, 0.85, makeTextTex('P', '#1565c0', '#ffffff', 128, 128, 76), Math.PI);

function createParkedCar(cx, cz, bodyHex) {
  const car = new THREE.Group();
  car.position.set(cx, 0, cz);
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.68, 3.8), new THREE.MeshLambertMaterial({ color: bodyHex }));
  body.position.y = 0.56;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.55, 2.0), new THREE.MeshLambertMaterial({ color: 0x263238 }));
  cabin.position.set(0, 1.12, -0.15);
  const wGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.24, 10); wGeo.rotateZ(Math.PI / 2);
  const wMat = new THREE.MeshLambertMaterial({ color: 0x15181a });
  [[-0.92, 1.15], [0.92, 1.15], [-0.92, -1.15], [0.92, -1.15]].forEach(([wx, wz]) => {
    const w = new THREE.Mesh(wGeo, wMat); w.position.set(wx, 0.32, wz); car.add(w);
  });
  car.add(body, cabin);
  scene.add(car);
  colliders.push({ minX: cx - 1.1, maxX: cx + 1.1, minZ: cz - 2.1, maxZ: cz + 2.1 });
}
createParkedCar(-78.5, -4.5, 0x90a4ae);
createParkedCar(-75.2, -5.0, 0x1e3a5f);
createParkedCar(-71.8, -4.2, 0x7a2e2e);

// Maxima X (X = -96)
const maximaSideMat = new THREE.MeshLambertMaterial({ color: 0x42494f });
const maximaFrontMat = makeShopFrontMat('#42494f', '#1e3a6e');
addBox(-96, 3.1, -6, 18, 6.2, 11, [maximaSideMat, maximaSideMat, maximaSideMat, maximaSideMat, maximaSideMat, maximaFrontMat]);
addSign(-96, 5.55, -11.6, 10, 1.9, makeTextTex('MAXIMA X', '#1e3a6e', '#fff', 512, 128, 62), Math.PI);
const glassDoorMat = new THREE.MeshBasicMaterial({ color: 0x5c8496, transparent: true, opacity: 0.72 });
const frameMat = new THREE.MeshLambertMaterial({ color: 0xdce4e8 });
addBox(-96, 1.4, -11.58, 3.4, 2.7, 0.14, glassDoorMat, false);
addBox(-96, 1.4, -11.64, 0.12, 2.7, 0.18, frameMat, false);
addBox(-96, 2.85, -12.1, 4.4, 0.16, 1.1, new THREE.MeshLambertMaterial({ color: 0x1e3a6e }), false);

// =========================================================================
// 7. EAST OF ZVIŅU IELA (X = 52 TO 175): APARTMENTS + FULL VILLA DISTRICT
// =========================================================================
const aptColorMat = getFacadeMat(0xc5cacd, 6, 5, true);
const aptWhiteMat = getFacadeMat(0xe2e6e8, 6, 5);
addBox(72, 6.5, -6, 30, 13, 7, aptColorMat);
addBox(72, 6.5, 24, 30, 13, 7, aptColorMat);
addBox(60.5, 6.5, 9, 7, 13, 23, aptWhiteMat);
addBox(83.5, 6.5, 9, 7, 13, 23, aptWhiteMat);
addBox(72, 0.05, 9, 16, 0.1, 22, new THREE.MeshLambertMaterial({ color: 0x4b694a }), false);

const colorfulAptMesh = addBox(114, 6.5, 22, 30, 13, 7, aptColorMat);
addBox(102.5, 6.5, 6.5, 7, 13, 24, aptWhiteMat);
addBox(125.5, 6.5, 6.5, 7, 13, 24, aptWhiteMat);
addBox(114, 0.05, 6.5, 16, 0.1, 23, new THREE.MeshLambertMaterial({ color: 0x4b694a }), false);

addBox(153, 0.06, 8, 38, 0.12, 42, new THREE.MeshLambertMaterial({ color: 0x52754f }), false);

let villaTargetMesh = null;
function createDetachedHouse(x, z, style, fenceType = 'white') {
  const fMat = fenceType === 'white'
    ? new THREE.MeshLambertMaterial({ color: 0xf0f4f7 })
    : new THREE.MeshLambertMaterial({ color: 0x8c5a32 });

  const fw = 13.0, fd = 13.5, fh = 1.05;
  addBox(x - 3.6, fh / 2, z + fd / 2, 5.8, fh, 0.12, fMat);
  addBox(x + 3.6, fh / 2, z + fd / 2, 5.8, fh, 0.12, fMat);
  addBox(x, fh / 2, z - fd / 2, fw, fh, 0.12, fMat);
  addBox(x - fw / 2, fh / 2, z, 0.12, fh, fd, fMat);
  addBox(x + fw / 2, fh / 2, z, 0.12, fh, fd, fMat);

  let mainBody = null;
  if (style === 1) {
    mainBody = addBox(x, 2.2, z, 6.5, 4.4, 7.2, getFacadeMat(0xc9965b, 2, 2));
    const roof = new THREE.Mesh(new THREE.ConeGeometry(5.5, 2.5, 4), new THREE.MeshLambertMaterial({ color: 0x8c3b2b }));
    roof.position.set(x, 5.65, z); roof.rotation.y = Math.PI / 4;
    scene.add(roof);
  } else if (style === 2) {
    mainBody = addBox(x - 1.2, 2.4, z - 0.8, 7.2, 4.8, 5.0, getFacadeMat(0xeceff1, 3, 2));
    addBox(x + 1.8, 2.0, z + 2.0, 4.2, 4.0, 4.6, getFacadeMat(0xeceff1, 2, 2));
    addBox(x - 1.2, 4.95, z - 0.8, 7.6, 0.3, 5.4, matRoof, false);
    addBox(x + 1.8, 4.15, z + 2.0, 4.6, 0.3, 5.0, matRoof, false);
  } else if (style === 3) {
    mainBody = addBox(x, 2.8, z, 6.0, 5.6, 6.4, getFacadeMat(0xe3cf88, 2, 2));
    const roof = new THREE.Mesh(new THREE.ConeGeometry(5.0, 2.8, 4), new THREE.MeshLambertMaterial({ color: 0x3b4d3f }));
    roof.position.set(x, 7.0, z); roof.rotation.y = Math.PI / 4;
    scene.add(roof);
  } else {
    mainBody = addBox(x, 1.9, z, 8.2, 3.8, 5.8, getFacadeMat(0xa8553a, 3, 1));
    const roof = new THREE.Mesh(new THREE.ConeGeometry(5.8, 2.0, 4), new THREE.MeshLambertMaterial({ color: 0x454d52 }));
    roof.position.set(x, 4.8, z); roof.rotation.y = Math.PI / 4;
    scene.add(roof);
  }
  if (x === 106 && z === -31) villaTargetMesh = mainBody;
}

[
  [58, -31, 1, 'white'], [74, -31, 2, 'wood'], [90, -31, 3, 'white'], [106, -31, 4, 'wood'],
  [122, -31, 2, 'white'], [138, -31, 1, 'wood'], [154, -31, 3, 'white'], [168, -31, 4, 'wood']
].forEach(([vx, vz, st, fn]) => createDetachedHouse(vx, vz, st, fn));

[
  [60, -45, 3, 'wood'], [76, -45, 4, 'white'], [92, -45, 1, 'wood'], [108, -45, 2, 'white'],
  [124, -45, 3, 'wood'], [140, -45, 4, 'white'], [156, -45, 2, 'wood']
].forEach(([vx, vz, st, fn]) => createDetachedHouse(vx, vz, st, fn));

// =========================================================================
// 8. NORTH SIDE WEST OF ZVIŅU IELA (MEGO + PHARMACY/DOCTORS SHIFTED WEST TOWARD PLĒKSNES IELA)
// =========================================================================
// Mego shifted west toward Plēksnes iela (X = -102, spanning -111 to -93)
const megoSideMat = new THREE.MeshLambertMaterial({ color: 0xb0533c });
const megoFrontMat = makeShopFrontMat('#b0533c', '#1b4f9c');
addBox(-102, 3.8, -30, 18, 7.6, 12, [megoSideMat, megoSideMat, megoSideMat, megoSideMat, megoFrontMat, megoSideMat]);
addSign(-98, 6.85, -23.8, 6.5, 1.7, makeTextTex('mego', '#1b4f9c', '#f5c518', 256, 128, 72));
addBox(-102, 1.4, -23.92, 3.4, 2.7, 0.14, glassDoorMat, false);
addBox(-102, 1.4, -23.86, 0.12, 2.7, 0.18, frameMat, false);
addBox(-102, 2.85, -23.4, 4.4, 0.16, 1.1, new THREE.MeshLambertMaterial({ color: 0x1b4f9c }), false);

// Two-Story Building Next to Mego: 1st Floor Pharmacy, 2nd Floor Doctors (X = -85.5, spanning -92.25 to -78.75)
const pharmSideMat = new THREE.MeshLambertMaterial({ color: 0xcfd8dc });
const pharmFrontMat = makePharmacyDoctorsFrontMat();
addBox(-85.5, 4.1, -30, 13.5, 8.2, 11.5, [pharmSideMat, pharmSideMat, pharmSideMat, pharmSideMat, pharmFrontMat, pharmSideMat]);
addBox(-85.5, 8.3, -30, 14.0, 0.24, 12.0, matRoof, false);
addSign(-78.6, 3.4, -25.0, 1.2, 1.2, makeTextTex('✚', '#1b6e43', '#ffffff', 128, 128, 78), Math.PI / 2);
addSign(-85.5, 7.2, -24.15, 11.5, 1.15, makeTextTex('2. STĀVS · ĀRSTI / DOCTORS', '#1f4e78', '#ffffff', 512, 64, 28));
addSign(-85.5, 3.6, -24.15, 11.5, 1.15, makeTextTex('1. STĀVS · APTIEKA / PHARMACY', '#1b6e43', '#ffffff', 512, 64, 28));

// Courtyard behind Mego / Pharmacy
addBox(-97, 0.05, -45, 24, 0.1, 16, new THREE.MeshLambertMaterial({ color: 0xc2b280 }), false);

// Full Green Park & Playground West of Plēksnes iela (X = -134, Z = -40)
addBox(-134, 0.05, -40, 30, 0.1, 22, new THREE.MeshLambertMaterial({ color: 0x456347 }), false);
addBox(-132, 0.07, -39, 14, 0.14, 11, new THREE.MeshLambertMaterial({ color: 0xc2b280 }), false);
const barMat = new THREE.MeshLambertMaterial({ color: 0xcfd8dc });
addBox(-128, 1.3, -37, 0.12, 2.6, 0.12, barMat, false);
addBox(-130.5, 1.3, -37, 0.12, 2.6, 0.12, barMat, false);
addBox(-129.25, 2.55, -37, 2.6, 0.1, 0.1, barMat, false);
addBox(-137, 0.5, -39, 0.7, 0.18, 2.6, new THREE.MeshLambertMaterial({ color: 0x5d4037 }), false);
addBox(-137.3, 0.85, -39, 0.12, 0.65, 2.6, new THREE.MeshLambertMaterial({ color: 0x5d4037 }), false);
addBox(-137, 0.5, -44, 0.7, 0.18, 2.6, new THREE.MeshLambertMaterial({ color: 0x5d4037 }), false);
addBox(-137.3, 0.85, -44, 0.12, 0.65, 2.6, new THREE.MeshLambertMaterial({ color: 0x5d4037 }), false);

// Brown Apartment Buildings north of Slimnīcas iela (Z = -63)
const brownAptMat = getFacadeMat(0x6b4735, 5, 5);
addBox(-138, 6.5, -63, 18, 13, 9, brownAptMat);
addBox(-116, 6.5, -63, 18, 13, 9, brownAptMat);
addBox(-94, 6.5, -63, 18, 13, 9, brownAptMat);

// Stadium & Running Track (X = -54, Z = -34)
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

// Rīga Daugavgrīva School + Open Forecourt + Entrance Steps & Doors
const schoolMesh = addBox(-6, 4.75, -39, 22, 9.5, 13, getFacadeMat(0x8d9499, 7, 3));
addBox(-6, 0.045, -27.5, 24, 0.09, 10.5, new THREE.MeshLambertMaterial({ color: 0x7a8085 }), false);

const stepMat = new THREE.MeshLambertMaterial({ color: 0xb0b8bd });
addBox(-6, 0.12, -31.1, 4.8, 0.24, 1.5, stepMat, false);
addBox(-6, 0.24, -31.55, 4.4, 0.48, 1.1, stepMat, false);
addBox(-6, 0.36, -32.0, 4.0, 0.72, 0.75, stepMat, false);

const doorFrameMat = new THREE.MeshLambertMaterial({ color: 0x1e3a6e });
addBox(-6, 1.95, -32.42, 3.2, 2.6, 0.18, doorFrameMat, false);
addBox(-6, 1.95, -32.36, 2.75, 2.35, 0.14, glassDoorMat, false);
addBox(-6, 1.95, -32.32, 0.10, 2.35, 0.18, frameMat, false);
addBox(-6, 3.38, -31.65, 4.2, 0.20, 1.8, doorFrameMat, false);
addSign(-6, 7.8, -32.35, 12, 1.6, makeTextTex('RĪGAS DAUGAVGRĪVAS PAMATSKOLA', '#1e3a6e', '#ffffff', 512, 96, 30));

// Kindergarten Across the Street Behind the School
addBox(-6, 3.2, -83, 18, 6.4, 10, getFacadeMat(0xe5d3b3, 6, 2));
addBox(-6, 6.55, -83, 18.6, 0.3, 10.6, matRoof, false);
addBox(-6, 0.05, -67, 22, 0.1, 14, new THREE.MeshLambertMaterial({ color: 0xc2b280 }), false);

[[-0.65, -0.65], [0.65, -0.65], [-0.65, 0.65], [0.65, 0.65]].forEach(([dx, dz]) => {
  addBox(-11.5 + dx, 1.35, -67 + dz, 0.12, 2.7, 0.12, rustMetal, false);
});
addBox(-11.5, 1.85, -67, 1.45, 0.14, 1.45, rustMetal, false);
const kRoof2 = new THREE.Mesh(new THREE.ConeGeometry(1.15, 0.85, 4), redRoofMat);
kRoof2.position.set(-11.5, 3.1, -67); kRoof2.rotation.y = Math.PI / 4;
scene.add(kRoof2);
const kChute2 = new THREE.Group();
kChute2.position.set(-11.5, 1.02, -65.0);
kChute2.rotation.x = -0.56;
kChute2.add(
  new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.1, 3.3), slideChuteMat),
  new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.28, 3.3), yellowRailMat).translateX(-0.48).translateY(0.12),
  new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.28, 3.3), yellowRailMat).translateX(0.48).translateY(0.12)
);
scene.add(kChute2);

addBox(-7.2, 1.35, -66.5, 0.12, 2.7, 0.12, rustMetal, false);
addBox(-3.8, 1.35, -66.5, 0.12, 2.7, 0.12, rustMetal, false);
addBox(-5.5, 2.68, -66.5, 3.6, 0.12, 0.12, rustMetal, false);
[-6.2, -4.8].forEach(sx => {
  addBox(sx - 0.22, 1.65, -66.5, 0.04, 2.0, 0.04, barMat, false);
  addBox(sx + 0.22, 1.65, -66.5, 0.04, 2.0, 0.04, barMat, false);
  addBox(sx, 0.65, -66.5, 0.55, 0.08, 0.28, redRoofMat, false);
});

addBox(-0.6, 1.15, -66.5, 0.1, 2.3, 0.1, rustMetal, false);
addBox(1.2, 1.15, -66.5, 0.1, 2.3, 0.1, rustMetal, false);
addBox(0.3, 2.25, -66.5, 1.9, 0.08, 0.08, yellowRailMat, false);
addBox(2.6, 0.85, -66.5, 0.1, 1.7, 0.1, rustMetal, false);
addBox(1.9, 1.65, -66.5, 1.5, 0.08, 0.08, yellowRailMat, false);

const shrubMat = new THREE.MeshLambertMaterial({ color: 0x355e3b });
const shrubGeo = new THREE.SphereGeometry(0.85, 7, 6);
[
  [-17.5, -59], [-14.5, -59], [-11.5, -59], [-1.0, -59], [2.0, -59], [5.0, -59],
  [-18.2, -63], [-18.2, -67], [-18.2, -71], [-18.2, -75],
  [6.2, -63], [6.2, -67], [6.2, -71], [6.2, -75]
].forEach(([bx, bz]) => {
  const bush = new THREE.Mesh(shrubGeo, shrubMat);
  bush.scale.set(1.25, 0.85, 1.15);
  bush.position.set(bx, 0.55, bz);
  scene.add(bush);
});

// Red/White Apartments before Zviņu iela
addBox(22, 6.5, -30, 13, 13, 9, getFacadeMat(0xb55d3d, 5, 5));
addBox(38, 6.5, -30, 13, 13, 9, getFacadeMat(0xe2e6e8, 5, 5));

// Trees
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
  [-16.8, -24.5, 'green'], [-16.8, -28.0, 'yellow'], [-16.8, -31.5, 'green'],
  [4.8, -24.5, 'green'], [4.8, -28.0, 'yellow'], [4.8, -31.5, 'green'],
  [-19.5, -60, 'green'], [-19.5, -66, 'yellow'], [-19.5, -72, 'green'], [-19.5, -78, 'yellow'],
  [7.5, -60, 'yellow'], [7.5, -66, 'green'], [7.5, -72, 'yellow'], [7.5, -78, 'green'],
  [-14, -89, 'green'], [-6, -89, 'yellow'], [2, -89, 'green'],
  [7, -3, 'yellow'], [5, -8, 'green'], [2, -2, 'dead'], [8, -10, 'yellow'], [1, -9, 'green'], [4, -11, 'dead'],
  [-14, -11, 'yellow'], [-29, -11, 'green'], [-48, -11, 'dead'], [-69, -11, 'yellow'], [-85, -11, 'green'],
  [11, -25, 'yellow'], [13, -33, 'green'], [30, -25, 'dead'], [44, -25, 'yellow'],
  [-30, -24.5, 'yellow'], [-73.5, -28.5, 'green'], [-111.5, -24.5, 'dead'],
  [-89, -39, 'green'], [-94, -42, 'yellow'], [-101, -40, 'green'], [-88, -47, 'yellow'], [-97, -48, 'green'], [-104, -46, 'dead'],
  [-123, -33, 'green'], [-126, -47, 'yellow'], [-132, -48, 'green'], [-141, -34, 'yellow'],
  [-144, -40, 'green'], [-143, -46, 'green'], [-135, -32, 'dead'], [-123, -42, 'yellow'],
  [56, -59, 'green'], [64, -62, 'yellow'], [72, -58, 'green'], [80, -61, 'green'], [88, -59, 'yellow'],
  [96, -62, 'green'], [104, -58, 'dead'], [112, -61, 'green'], [120, -59, 'yellow'], [128, -62, 'green'],
  [136, -58, 'green'], [144, -61, 'yellow'], [152, -59, 'green'], [160, -62, 'green'], [168, -59, 'yellow'],
  [54, -11, 'yellow'], [92, -11, 'green'], [132, -11, 'dead'], [145, 2, 'yellow'], [162, 12, 'green'], [150, 22, 'yellow']
].forEach(([tx, tz, type]) => spawnTree(tx, tz, type));

// =========================================================================
// 9. PROTAGONIST, AMBIENT LIFE & 12 FIELDWORK NODES
// =========================================================================
function makePerson(coatHex, hairHex, scale = 1, sit = false, longHair = false, backpackHex = null) {
  const g = new THREE.Group(); g.scale.set(scale, scale, scale);
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.95, 0.35), new THREE.MeshLambertMaterial({ color: coatHex }));
  body.position.y = sit ? 0.95 : 1.2;

  const legMat = new THREE.MeshLambertMaterial({ color: 0x263238 });
  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.72, 0.28), legMat);
  const legR = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.72, 0.28), legMat);
  legL.position.set(-0.13, sit ? 0.45 : 0.36, sit ? 0.2 : 0);
  legR.position.set(0.13, sit ? 0.45 : 0.36, sit ? 0.2 : 0);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.36, 0.34), new THREE.MeshLambertMaterial({ color: 0xdcc0a8 }));
  head.position.y = sit ? 1.65 : 1.9;
  const hairMat = new THREE.MeshLambertMaterial({ color: hairHex });
  const hair = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.2, 0.38), hairMat);
  hair.position.y = sit ? 1.8 : 2.05;

  g.add(body, legL, legR, head, hair);
  g.userData = { legL, legR, body, sit };

  if (longHair) {
    const backHair = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.72, 0.16), hairMat);
    backHair.position.set(0, sit ? 1.48 : 1.72, -0.15);
    g.add(backHair);
  }

  if (backpackHex !== null) {
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.56, 0.24), new THREE.MeshLambertMaterial({ color: backpackHex }));
    pack.position.set(0, sit ? 0.98 : 1.22, -0.28);
    g.add(pack);
  }

  scene.add(g);
  return g;
}

function animatePersonStride(personGroup, phase, moving = true) {
  const { legL, legR, body, sit } = personGroup.userData;
  if (sit || !legL || !legR) return;
  if (!moving) {
    legL.rotation.x = 0;
    legR.rotation.x = 0;
    body.position.y = 1.2;
    return;
  }
  const swing = Math.sin(phase) * 0.42;
  legL.rotation.x = swing;
  legR.rotation.x = -swing;
  body.position.y = 1.2 + Math.abs(Math.cos(phase)) * 0.04;
}

const player = makePerson(0xdce1e5, 0x141414);
player.children[3].material.color.setHex(0x4a2e1b);
player.position.set(28.5, 0, -13.5);
player.rotation.y = -Math.PI / 2;

function attachSpeechBubble(personGroup, text, width = 4.6, yPos = 2.65) {
  const spr = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: makeTextTex(text, 'rgba(245,248,250,0.92)', '#1c252c', 680, 96, 26),
      transparent: true
    })
  );
  spr.scale.set(width, 0.72, 1);
  spr.position.y = yPos;
  personGroup.add(spr);
}

// Ambient Pedestrians & School Kids
const standingPedestrians = [
  { x: -105.0, z: -12.2, rot: Math.PI, coat: 0x8e3b46, hair: 0xd4b468 },
  { x: 35.0, z: -12.8, rot: -Math.PI / 2, coat: 0xc49a3a, hair: 0x1b1b1b, msg: '"Welcome to Daugavgrīva!"' },
  { x: -11.5, z: -24.8, rot: Math.PI, coat: 0x3b596a, hair: 0x2c221e },
  { x: -1.8, z: -24.6, rot: Math.PI, coat: 0x4f6d5a, hair: 0x1b1b1b }
];
standingPedestrians.forEach(p => {
  const m = makePerson(p.coat, p.hair);
  m.position.set(p.x, 0, p.z);
  m.rotation.y = p.rot;
  if (p.msg) attachSpeechBubble(m, p.msg, 4.3, 2.65);
});

const kids = new THREE.Group();
const k1 = makePerson(0x2e5b88, 0x3e2723, 0.72, false, false, 0xd9534f); k1.position.x = -0.55;
const k2 = makePerson(0xad536a, 0xc9a85c, 0.70, false, true, 0x3b7a57); k2.position.x = 0.55;
const bubble = new THREE.Sprite(
  new THREE.SpriteMaterial({
    map: makeTextTex('"I really wanna some ice cream later"', 'rgba(245,248,250,0.92)', '#1c252c', 680, 96, 26),
    transparent: true
  })
);
bubble.scale.set(5.2, 0.75, 1); bubble.position.y = 2.1;
kids.add(k1, k2, bubble); scene.add(kids);

const walkers = [
  { mesh: makePerson(0x2b4c7e, 0x211814), minX: -68, maxX: -12, z: -12.6, speed: 0.14, phase: 0.2 },
  { mesh: makePerson(0xb56544, 0xc9a85c), minX: 55, maxX: 135, z: -12.6, speed: 0.11, phase: 1.5 },
  { mesh: makePerson(0x6c5b7b, 0x3e2723), minX: -68, maxX: -28, z: -23.6, speed: 0.13, phase: 2.8 }
];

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

function addNode({ id, group, mesh, x, z, r, cat, title, pages, photo = null, cap = '', topics = null }) {
  const ringColor = group === 'story' ? 0xffd54f : 0x80cbc4;
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.55, 0.85, 22),
    new THREE.MeshBasicMaterial({ color: ringColor, side: THREE.DoubleSide, transparent: true, opacity: 0.88 })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(x, 0.16, z);
  scene.add(ring);

  const node = {
    id,
    group,
    mesh,
    pos: new THREE.Vector3(x, 1, z),
    rSq: r * r,
    cat,
    title,
    pages,
    photo,
    cap,
    topics,
    ring
  };
  interactables.push(node);
  return node;
}

// =========================================================================
// GROUP A: 6 NPC STORY FRAGMENTS
// =========================================================================

// Story Fragment 1 - Abandoned Kindergarten
const npcStory1 = makePerson(0x6d4c41, 0xeceff1, 1, false, true);
npcStory1.position.set(22.2, 0, -13.4);
npcStory1.rotation.y = Math.PI;
addNode({
  id: 'story-1',
  group: 'story',
  mesh: npcStory1,
  x: 22.2,
  z: -13.4,
  r: 4.5,
  cat: 'STORY FRAGMENT 1 / 6 · RESIDENT DIALOGUE',
  title: 'Abandoned Kindergarten',
  pages: [
    { speaker: 'Player', line: 'Do you know anything about this abandoned kindergarten?' },
    { speaker: 'Resident', line: 'It used to be a specialised speech therapy kindergarten. My children attended it, my daughter worked there as a teacher, and my granddaughter went there too.' },
    { speaker: 'Player', line: 'Why was it closed?' },
    { speaker: 'Resident', line: 'They said there were not enough children. I think it was a great loss for our neighbourhood. It was a very good kindergarten.' }
  ]
});

// Story Fragment 2 - Medical Services (In front of Medicīnas Centrs Aptieka at X = -33.5, Z = -8.5)
const npcStory2 = makePerson(0x37474f, 0xb0bec5, 1, false, false);
npcStory2.position.set(-33.5, 0, -8.5);
npcStory2.rotation.y = Math.PI;
addNode({
  id: 'story-2',
  group: 'story',
  mesh: npcStory2,
  x: -33.5,
  z: -8.5,
  r: 4.5,
  cat: 'STORY FRAGMENT 2 / 6 · RESIDENT DIALOGUE',
  title: 'Medical Services',
  pages: [
    { speaker: 'Player', line: 'Is it easy to access medical services here?' },
    { speaker: 'Resident', line: 'Everything is quite close. There is a pharmacy on the first floor of a building near Mega, and doctors on the second floor. My doctor is here too.' },
    { speaker: 'Player', line: 'What about larger medical centres?' },
    { speaker: 'Resident', line: 'There is an outpatient clinic in Bolderāja. So, overall, everything is fine.' }
  ]
});

// Story Fragment 3 - A Neighbourhood We Love
const gmas = new THREE.Group();
const g1 = makePerson(0x546e7a, 0xeceff1, 1, false, true); g1.position.x = -0.45;
const g2 = makePerson(0x795548, 0xcfd8dc, 1, false, false); g2.position.x = 0.45;
gmas.add(g1, g2);
scene.add(gmas);
const stadStoryNode = addNode({
  id: 'story-3',
  group: 'story',
  mesh: gmas,
  x: -54,
  z: -25,
  r: 5.0,
  cat: 'STORY FRAGMENT 3 / 6 · RESIDENT DIALOGUE',
  title: 'A Neighbourhood We Love',
  pages: [
    { speaker: 'Player', line: 'What do you like most about living in Daugavgrīva?' },
    { speaker: 'Resident', line: 'We love our neighbourhood. We are proud of it. Many people here enjoy walking by the sea.' },
    { speaker: 'Player', line: 'Do people from other neighbourhoods come here too?' },
    { speaker: 'Resident', line: 'Of course! We have a nice promenade now. In summer, many people come here from the city.' }
  ]
});

// Story Fragment 4 - A Neighbourhood Within a Neighbourhood (Outside Mego at X = -98.2)
const w1 = makePerson(0x37474f, 0x1b1614, 1, false, true); w1.position.set(-97.5, 0, -23.2);
const w2 = makePerson(0x5c6bc0, 0xe6c35c, 1, false, true); w2.position.set(-99.0, 0, -23.2);
addNode({
  id: 'story-4',
  group: 'story',
  mesh: w1,
  x: -98.2,
  z: -23.2,
  r: 4.8,
  cat: 'STORY FRAGMENT 4 / 6 · RESIDENT DIALOGUE',
  title: 'Neighbourhood Within a Neighbourhood',
  pages: [
    { speaker: 'Player', line: 'Have you ever considered moving closer to the city centre?' },
    { speaker: 'Resident', line: 'Why would I? Once, my friend and I went to the city centre on a Sunday. It was completely empty.' },
    { speaker: 'Player', line: 'Do you prefer living here?' },
    { speaker: 'Resident', line: 'Yes. At least people walk around here. We have many shops, and the people are nice. We are satisfied.' }
  ]
});

// Story Fragment 5 - Memories of the Naval Base
const npcStory5 = makePerson(0x455a64, 0xeceff1, 1, false, false);
npcStory5.position.set(66.0, 0, -13.2);
npcStory5.rotation.y = Math.PI;
addNode({
  id: 'story-5',
  group: 'story',
  mesh: npcStory5,
  x: 66.0,
  z: -13.2,
  r: 4.8,
  cat: 'STORY FRAGMENT 5 / 6 · RESIDENT DIALOGUE',
  title: 'Memories of the Naval Base',
  pages: [
    { speaker: 'Player', line: 'Has Daugavgrīva always looked like this?' },
    { speaker: 'Resident', line: 'No, everything was different back then. There used to be a naval base here, and a checkpoint on the old bridge.' },
    { speaker: 'Player', line: 'What was life like at that time?' },
    { speaker: 'Resident', line: 'Girls from Riga used to come here to dances and to look for husbands. There were many sailors here.' }
  ]
});

// Story Fragment 6 - Changing Street Names
const grandma = makePerson(0x6a3d7a, 0xcfd8dc, 1, true, true);
grandma.position.set(-136.7, 0.1, -39);
grandma.rotation.y = Math.PI / 2;
addNode({
  id: 'story-6',
  group: 'story',
  mesh: grandma,
  x: -135.5,
  z: -39,
  r: 5.2,
  cat: 'STORY FRAGMENT 6 / 6 · RESIDENT DIALOGUE',
  title: 'Changing Street Names',
  pages: [
    { speaker: 'Player', line: 'How do you feel about the renaming of streets that were named after Russian writers?' },
    { speaker: 'Resident', line: 'I am quite calm about it. Why should I get upset? Does anyone ask us?' },
    { speaker: 'Player', line: 'Do you use the new street names?' },
    { speaker: 'Resident', line: 'They renamed Gogoļa Street, but we still call it Gogoļa Street anyway.' }
  ]
});

// =========================================================================
// GROUP B: 6 LANDMARKS
// =========================================================================

// Landmark 1 — Abandoned Kindergarten (Riga Preschool No. 8)
addNode({
  id: 'lm-kindergarten',
  group: 'landmark',
  mesh: abandonedMesh,
  x: 15.5,
  z: -11.5,
  r: 5.2,
  cat: 'LANDMARK 1 / 6 · INSTITUTIONAL & URBAN MEMORY',
  title: 'Preschool No. 8 (Abandoned Kindergarten)',
  photo: './photos/kindergarten.jpg',
  cap: 'Former Riga Preschool No. 8 on Parādes iela 24A',
  pages: [
    {
      heading: '2026 Closure & Institutional Reorganization',
      text: 'In February 2026, Riga City Council approved the closure and reorganisation of several preschool institutions due to declining birth rates, decreasing enrolment and increasing maintenance costs. Among the affected institutions was Riga Preschool No. 8 in Daugavgrīva, whose educational programmes were scheduled to be transferred to Riga Preschool No. 197 on 31 August 2026.'
    },
    {
      heading: 'Specialized Speech Therapy Heritage & Civic Debate',
      text: 'Located at Parādes iela 24A, Riga Preschool Educational Institution No. 8 was a municipal specialised preschool supporting children with speech and language disorders, intellectual disabilities and mixed developmental disorders.\n\nA citizens’ initiative on ManaBalss.lv called for the preservation of Preschool No. 8 and Saulstariņi preschool in Bolderāja to maintain a stable environment for children with developmental difficulties.'
    }
  ]
});

// Landmark 2 — Medical Centres (Daugavgrīva & Bolderāja)
addNode({
  id: 'lm-clinic',
  group: 'landmark',
  mesh: clinicMesh,
  x: -39.5,
  z: -1.5,
  r: 6.2,
  cat: 'LANDMARK 2 / 6 · HEALTHCARE INFRASTRUCTURE',
  title: 'Medical Centres & Bolderāja Relocation',
  photo: './photos/clinic.jpg',
  cap: 'Outpatient Clinic & Pharmacy Courtyard in Daugavgrīva',
  pages: [
    {
      heading: 'Bolderāja Healthcare & Social Housing Complex (2020)',
      text: 'On 14 July 2020, the Bolderāja branch of Riga Health Centre began operating in a newly constructed building at Mežrozīšu iela 43, bringing together services previously provided at Kapteiņu iela 7, Slimnīcas iela 2–1A, and Mežrozīšu iela 22.\n\nThe 4,000 m² medical centre—part of a 12,832 m² municipal complex combining healthcare, social housing and social assistance—serves residents of Daugavgrīva, Bolderāja, Buļļi, Vakarbuļļi, Voleri and Krēmeri.'
    },
    {
      heading: 'Former Daugavgrīva Medical Centre (Slimnīcas iela 2)',
      text: 'Operations at Slimnīcas iela 2 were interrupted at the beginning of the COVID-19 pandemic. In 2022, it reopened as the Daugavgrīva Service Centre, providing rehabilitation and physical medicine services closer to residents’ homes.\n\nHowever, the official Riga Health Centre website now announces its closure from 10 October and directs patients to the Bolderāja branch instead.'
    }
  ]
});

// Landmark 3 — Daugavgrīva History Archive & Local Memory Sketches
addNode({
  id: 'lm-board',
  group: 'landmark',
  mesh: noticeBoardMesh,
  x: 31.2,
  z: -13.6,
  r: 4.4,
  cat: 'LANDMARK 3 / 6 · COMMUNITY ARCHIVE & SKETCHES',
  title: 'Daugavgrīva History Archive',
  photo: null,
  pages: ['Select a topic below to explore Daugavgrīva’s history or view Local Memory & Sketches.'],
  topics: [
    {
      label: '1. Location & Significance',
      pages: [
        '• Located in northwestern Riga, near the mouth of the Daugava.\n• Occupies the northeastern part of Buļļu Island, between the Gulf of Riga and the Buļļupe.',
        '• Historically called the "key to Riga" because it controlled maritime access and trade.\n\nSource: Apkaimes — Daugavgrīva Vēsture (apkaimes.lv/daugavgriva/vesture/)'
      ]
    },
    {
      label: '2. Origins & Star Fortress',
      pages: [
        '• 1205: A Cistercian monastery was founded near the former river mouth, at a different site from today’s fortress.\n• 1567: The Daugava changed course, increasing the importance of the new river mouth.',
        '• 1608: Swedish forces built a defensive position there.\n• 1624: The Swedish king ordered its reconstruction; subsequent development produced a star-shaped fortress.\n\nSources: Nacionālā enciklopēdija; Apkaimes'
      ]
    },
    {
      label: '3. Port & Settlement',
      pages: [
        '• The settlement probably developed around soldiers’ families and craftsmen.\n• Port activities, ship repair and railway connections supported nineteenth-century growth.',
        '• In 1909, approximately 2,000 civilians lived there, including port workers, factory workers, sailors and fishermen.\n\nSource: Nacionālā enciklopēdija — Daugavgrīva'
      ]
    },
    {
      label: '4. Twentieth-Century Changes',
      pages: [
        '• Military use continued under the Russian Empire, independent Latvia and the Soviet Union.\n• 1924: Incorporated into Riga.',
        '• 1945: Residents were forcibly relocated for a Soviet naval base and housing for naval officers’ families.\n• Post-war construction transformed the neighbourhood; high-rise prefabricated housing construction began in the 1970s.\n\nSource: Nacionālā enciklopēdija — Daugavgrīva'
      ]
    },
    {
      label: '5. Present-Day Features & Sources',
      pages: [
        '• The partly ruined fortress retains ramparts and surviving buildings.\n• Guided tours and occasional cultural events give the former military site new uses.\n• Nearby protected coastal habitats within Piejūra Nature Park support rare plants and birds.',
        'Sources:\n[1] Nacionālā enciklopēdija — Daugavgrīva (enciklopedija.lv)\n[2] Apkaimes — Daugavgrīva Vēsture (apkaimes.lv)\n[3] LiveRiga — Daugavgrīva Fortress (liveriga.com)'
      ]
    },
    {
      label: '6. Local Memory & Sketches',
      pages: [
        {
          heading: 'Sketch I · Stadium Walking Loop & Coastal Air',
          text: 'Field sketch and visual memory around the Daugavgrīva stadium track, where older residents and young athletes share the same neighbourhood path.',
          inlinePhoto: './photos/story1.jpg',
          inlineCap: 'Local Memory & Sketch 1 / 3 — Stadium Field Observation'
        },
        {
          heading: 'Sketch II · Everyday Crossroads at Mego',
          text: 'Field sketch capturing the lively street corner outside Mego and the pharmacy/doctors building, where neighbours meet daily.',
          inlinePhoto: './photos/story2.jpg',
          inlineCap: 'Local Memory & Sketch 2 / 3 — Mego Corner & Daily Life'
        },
        {
          heading: 'Sketch III · West Park & Quiet Courtyards',
          text: 'Field sketch of the green park and playground west of Mego, sheltered beneath mature trees beside the brown apartment blocks.',
          inlinePhoto: './photos/story3.jpg',
          inlineCap: 'Local Memory & Sketch 3 / 3 — West Park & Playground'
        }
      ]
    }
  ]
});

// Landmark 4 — Soviet Apt. Shield Balconies
addNode({
  id: 'lm-balcony',
  group: 'landmark',
  mesh: colorfulAptMesh,
  x: 114,
  z: -10,
  r: 6.5,
  cat: 'LANDMARK 4 / 6 · RESIDENTIAL ARCHITECTURE',
  title: 'Soviet Apt. Shield Balconies',
  photo: './photos/shieldbalconyapt.jpg',
  cap: 'Prefabricated Apartment Block with Balcony Shields',
  pages: [
    {
      heading: 'Soviet-Era Housing Development (1960s–)',
      text: 'Daugavgrīva’s residential zone is shaped by Soviet-era apartment blocks built from the 1960s onward to house a growing urban population, replacing older wooden homes through rapid, standardised designs.'
    },
    {
      heading: 'Balcony Shields & Resident Modifications',
      text: 'Constructed mainly from brick and prefabricated reinforced concrete panels, some balconies feature external protective shields:\n• Wind & Weather Protection against strong Baltic Sea and Daugava winds.\n• Privacy & Enclosure for year-round comfort.\n• Individual resident additions layered onto standardized facades.'
    }
  ]
});

// Landmark 5 — Villa District
addNode({
  id: 'lm-villa',
  group: 'landmark',
  mesh: villaTargetMesh,
  x: 106,
  z: -23.5,
  r: 6.2,
  cat: 'LANDMARK 5 / 6 · NEIGHBOURHOOD CONTRAST',
  title: 'Villa District',
  photo: './photos/redvila.jpg',
  cap: 'Detached Single-Family Villa Opposite the High-Rise Blocks',
  pages: [
    {
      heading: 'Low-Rise Houses Across Parādes iela',
      text: 'Directly across from the high-rise Soviet apartment blocks stands a quiet district of detached single-family villas enclosed by white picket and timber fences.'
    },
    {
      heading: 'Contrasting Urban Scales',
      text: 'Combining pitched-roof masonry homes, timber cottages, and small private gardens, this low-density enclave highlights Daugavgrīva’s historical shift from individual coastal housing to collective prefabricated blocks.'
    }
  ]
});

// Landmark 6 — Rīgas Daugavgrīvas Pamatskola & Stadium (Photo set to school.jpg)
addNode({
  id: 'lm-school',
  group: 'landmark',
  mesh: schoolMesh,
  x: -6,
  z: -26,
  r: 5.5,
  cat: 'LANDMARK 6 / 6 · EDUCATION & SPORTS BASE',
  title: 'Rīgas Daugavgrīvas School & Stadium',
  photo: './photos/school.jpg',
  cap: 'Rīgas Daugavgrīvas Pamatskola & RFS Sporta Bāze "Daugavgrīva"',
  pages: [
    {
      heading: 'Rīgas Daugavgrīvas Pamatskola',
      text: 'Serving families across the prefabricated apartment blocks and villa streets, the local primary school anchors the northern side of Parādes iela with a wide pedestrian forecourt.'
    },
    {
      heading: 'RFS Sporta Bāze "Daugavgrīva"',
      text: 'Immediately west of the school stands the green-netted football pitch and red running track—a shared civic space used by youth football teams as well as older residents out for daily walks.'
    }
  ]
});

// =========================================================================
// 10. HUD TABS, SMART IMAGE LOADER, INPUT, MODALS & ANIMATION LOOP
// =========================================================================
const keys = {};
let isModalOpen = false, nearest = null, activeItem = null, currentPage = 0;
let currentPhotoUrl = '', currentPhotoCap = '';
let activePages = [];
let camYaw = 1.35, camPitch = 0.36, dragging = false, px = 0, py = 0, vy = 0, grounded = true;
let joyX = 0, joyY = 0, lookTouchId = null, joyTouchId = null, tapStartX = 0, tapStartY = 0, tapStartTime = 0;
let walkCycle = 0;
let lastStepHalfCycle = 0;
const collectedStories = new Set();
const collectedLandmarks = new Set();

function setSmartImageSrc(imgEl, primaryUrl, onResolved = null) {
  if (!imgEl || !primaryUrl) return;
  const base = primaryUrl.replace(/\.[^/.]+$/, '');
  const altBase = base.includes('redvila')
    ? base.replace('redvila', 'redvilla')
    : (base.includes('redvilla') ? base.replace('redvilla', 'redvila') : null);

  const candidates = [primaryUrl, `${base}.JPG`, `${base}.jpeg`, `${base}.png`, `${base}.PNG`];
  if (altBase) {
    candidates.push(`${altBase}.jpg`, `${altBase}.JPG`, `${altBase}.jpeg`, `${altBase}.png`);
  }
  const uniqueList = [...new Set(candidates)];
  let idx = 0;

  imgEl.onerror = () => {
    idx++;
    if (idx < uniqueList.length) {
      imgEl.src = uniqueList[idx];
    } else {
      imgEl.onerror = null;
      imgEl.alt = `Image not found: ${primaryUrl}`;
    }
  };
  imgEl.onload = () => {
    if (onResolved) onResolved(imgEl.src);
  };
  imgEl.src = uniqueList[0];
}

// Dual-Tab HUD Switching
let currentHudTab = 'stories';
function switchHudTab(tabName, forceExpand = true) {
  currentHudTab = tabName;
  document.querySelectorAll('.hud-tab').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tab === tabName);
  });
  const listStories = document.getElementById('list-stories');
  const listLandmarks = document.getElementById('list-landmarks');
  if (listStories) listStories.classList.toggle('active', tabName === 'stories');
  if (listLandmarks) listLandmarks.classList.toggle('active', tabName === 'landmarks');

  const hudBody = document.getElementById('hud-body');
  const toggleBtn = document.getElementById('hud-toggle-btn');
  if (forceExpand && hudBody && hudBody.classList.contains('collapsed')) {
    hudBody.classList.remove('collapsed');
    if (toggleBtn) toggleBtn.textContent = '▾';
  }
}

const questHud = document.getElementById('quest-hud');
if (questHud) {
  ['mousedown', 'touchstart', 'click'].forEach(evt => {
    questHud.addEventListener(evt, e => e.stopPropagation(), { passive: true });
  });
}

document.getElementById('tab-stories')?.addEventListener('click', () => {
  switchHudTab('stories', true);
  playBeep(560, 0.08);
});
document.getElementById('tab-landmarks')?.addEventListener('click', () => {
  switchHudTab('landmarks', true);
  playBeep(620, 0.08);
});
document.getElementById('hud-toggle-btn')?.addEventListener('click', () => {
  const hudBody = document.getElementById('hud-body');
  const toggleBtn = document.getElementById('hud-toggle-btn');
  if (!hudBody) return;
  const isCollapsed = hudBody.classList.toggle('collapsed');
  if (toggleBtn) toggleBtn.textContent = isCollapsed ? '▸' : '▾';
  playBeep(500, 0.07);
});

const topHintBtn = document.getElementById('bottom-task-hint');
if (topHintBtn) {
  ['mousedown', 'touchstart'].forEach(evt => {
    topHintBtn.addEventListener(evt, e => e.stopPropagation(), { passive: true });
  });
  topHintBtn.addEventListener('click', e => {
    e.stopPropagation();
    const hudBody = document.getElementById('hud-body');
    if (hudBody && hudBody.classList.contains('collapsed')) {
      switchHudTab(currentHudTab, true);
    } else {
      switchHudTab(currentHudTab === 'stories' ? 'landmarks' : 'stories', true);
    }
    playBeep(600, 0.09);
  });
}

window.addEventListener('keydown', e => {
  keys[e.code] = true;
  if (e.code === 'KeyE' || (isModalOpen && e.code === 'ArrowRight')) {
    if (isModalOpen) advanceOrCloseModal();
    else if (nearest) openModal(nearest);
  }
  if (isModalOpen && e.code === 'ArrowLeft') {
    stepBackModal();
  }
  if (e.code === 'Escape') {
    const lb = document.getElementById('photo-lightbox');
    if (lb && lb.style.display === 'flex') lb.style.display = 'none';
    else if (isModalOpen) closeModal();
  }
});
window.addEventListener('keyup', e => { keys[e.code] = false; });
window.addEventListener('mousedown', e => {
  if (e.target.closest('button') || e.target.closest('#quest-hud') || e.target.closest('#story-modal')) return;
  dragging = true; px = e.clientX; py = e.clientY;
});
window.addEventListener('mousemove', e => {
  if (!dragging || isModalOpen) return;
  camYaw -= (e.clientX - px) * 0.0055;
  camPitch = Math.max(0.08, Math.min(0.85, camPitch + (e.clientY - py) * 0.0045));
  px = e.clientX; py = e.clientY;
});
window.addEventListener('mouseup', () => { dragging = false; });

const isMobileOrTouch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0 || window.innerWidth <= 900;
if (isMobileOrTouch) {
  const mobileUI = document.createElement('div');
  mobileUI.id = 'mobile-controls';
  mobileUI.innerHTML = `
    <div id="joy-base" style="position:fixed;left:20px;bottom:24px;width:106px;height:106px;border-radius:50%;background:rgba(255,255,255,0.22);border:2px solid rgba(255,255,255,0.55);touch-action:none;z-index:8800;user-select:none;">
      <div id="joy-knob" style="position:absolute;left:32px;top:32px;width:42px;height:42px;border-radius:50%;background:rgba(255,255,255,0.85);pointer-events:none;"></div>
    </div>
    <button type="button" id="mob-interact" style="display:none;position:fixed;right:20px;bottom:102px;max-width:210px;padding:12px 16px;border-radius:24px;border:none;background:#26a69a;color:#fff;font-weight:bold;font-size:14px;line-height:1.25;box-shadow:0 4px 12px rgba(0,0,0,0.4);z-index:8800;touch-action:manipulation;cursor:pointer;">Interact</button>
    <button type="button" id="mob-jump" style="position:fixed;right:20px;bottom:24px;width:62px;height:62px;border-radius:50%;border:2px solid rgba(255,255,255,0.6);background:rgba(255,255,255,0.25);color:#fff;font-weight:bold;font-size:14px;touch-action:manipulation;z-index:8800;user-select:none;">Jump</button>
  `;
  document.body.appendChild(mobileUI);

  const joyBase = document.getElementById('joy-base');
  const joyKnob = document.getElementById('joy-knob');

  joyBase.addEventListener('touchstart', e => {
    e.preventDefault(); e.stopPropagation();
    initAudio();
    joyTouchId = e.changedTouches[0].identifier;
  }, { passive: false });

  joyBase.addEventListener('touchmove', e => {
    e.preventDefault(); e.stopPropagation();
    for (const t of e.changedTouches) {
      if (t.identifier === joyTouchId) {
        const rect = joyBase.getBoundingClientRect();
        const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2, maxR = 36;
        let dx = t.clientX - cx, dy = t.clientY - cy;
        const dist = Math.hypot(dx, dy);
        if (dist > maxR) { dx = (dx / dist) * maxR; dy = (dy / dist) * maxR; }
        joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
        joyX = dx / maxR; joyY = dy / maxR;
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

  document.getElementById('mob-jump').addEventListener('touchstart', e => {
    e.preventDefault(); e.stopPropagation();
    if (grounded && !isModalOpen) { vy = 7.8; grounded = false; }
  }, { passive: false });

  const mobInteractBtn = document.getElementById('mob-interact');
  const triggerMobInteract = e => {
    e.preventDefault(); e.stopPropagation();
    if (isModalOpen) advanceOrCloseModal();
    else if (nearest) openModal(nearest);
  };
  mobInteractBtn.addEventListener('touchstart', triggerMobInteract, { passive: false });
  mobInteractBtn.addEventListener('click', triggerMobInteract);

  renderer.domElement.style.touchAction = 'none';
  renderer.domElement.addEventListener('touchstart', e => {
    if (isModalOpen) return;
    for (const t of e.changedTouches) {
      if (t.identifier !== joyTouchId && lookTouchId === null) {
        lookTouchId = t.identifier;
        px = tapStartX = t.clientX; py = tapStartY = t.clientY;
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
        if (moved < 12 && elapsed < 300 && nearest && !isModalOpen) openModal(nearest);
        lookTouchId = null;
      }
    }
  };
  renderer.domElement.addEventListener('touchend', endLook);
  renderer.domElement.addEventListener('touchcancel', endLook);
}

function openLightbox(url, cap) {
  if (!url) return;
  const lb = document.getElementById('photo-lightbox');
  const lbImg = document.getElementById('lightbox-img');
  const lbCap = document.getElementById('lightbox-caption');
  setSmartImageSrc(lbImg, url);
  if (lbCap) lbCap.textContent = cap || '';
  if (lb) lb.style.display = 'flex';
}

function showTopicMenu(item) {
  activePages = [];
  const topicsEl = document.getElementById('story-topics');
  const wrapEl = document.getElementById('story-content-wrap');
  const nextBtn = document.getElementById('next-story-btn');
  const backBtn = document.getElementById('back-topics-btn');
  const pageInd = document.getElementById('story-page-indicator');

  document.getElementById('story-title').textContent = item.title;
  if (pageInd) pageInd.textContent = `${item.topics.length} Topics`;
  if (nextBtn) nextBtn.style.display = 'none';
  if (backBtn) backBtn.style.display = 'none';
  if (wrapEl) wrapEl.style.display = 'none';

  topicsEl.innerHTML = '';
  topicsEl.style.display = 'flex';
  item.topics.forEach(topic => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'topic-btn';
    btn.textContent = topic.label;
    btn.addEventListener('click', () => {
      topicsEl.style.display = 'none';
      if (wrapEl) wrapEl.style.display = 'flex';
      if (backBtn) backBtn.style.display = 'inline-block';
      document.getElementById('story-title').textContent = topic.label;
      activePages = topic.pages;
      currentPage = 0;
      renderStoryPage();
      playBeep(580, 0.12);
    });
    topicsEl.appendChild(btn);
  });
}

function renderStoryPage() {
  if (!activePages.length) return;
  const bodyEl = document.getElementById('story-body');
  const inlineWrap = document.getElementById('story-inline-photo-wrap');
  const inlineImg = document.getElementById('story-inline-photo');
  const inlineCap = document.getElementById('story-inline-caption');

  const pageData = activePages[currentPage];
  bodyEl.innerHTML = '';
  if (inlineWrap) inlineWrap.style.display = 'none';

  if (typeof pageData === 'object' && pageData !== null && ('speaker' in pageData)) {
    const isResident = pageData.speaker === 'Resident';
    const turnBox = document.createElement('div');
    turnBox.className = isResident ? 'dlg-turn resident' : 'dlg-turn player';
    const speakerEl = document.createElement('div');
    speakerEl.className = 'dlg-speaker';
    speakerEl.textContent = pageData.speaker;
    const lineEl = document.createElement('div');
    lineEl.style.cssText = 'font-size:1.0rem;line-height:1.65;';
    lineEl.textContent = pageData.line;
    turnBox.append(speakerEl, lineEl);
    bodyEl.appendChild(turnBox);
  } else if (typeof pageData === 'object' && pageData !== null && ('heading' in pageData)) {
    const subEl = document.createElement('div');
    subEl.textContent = pageData.heading;
    subEl.style.cssText = 'color:#ffd54f;font-size:1.06rem;font-weight:700;margin-bottom:8px;';
    const mainEl = document.createElement('div');
    mainEl.textContent = pageData.text;
    mainEl.style.cssText = 'color:#eef3f6;font-size:0.95rem;line-height:1.62;white-space:pre-line;';
    bodyEl.append(subEl, mainEl);

    if (pageData.inlinePhoto && inlineWrap && inlineImg) {
      setSmartImageSrc(inlineImg, pageData.inlinePhoto);
      inlineImg.onclick = () => openLightbox(pageData.inlinePhoto, pageData.inlineCap || pageData.heading);
      if (inlineCap) inlineCap.textContent = pageData.inlineCap || '';
      inlineWrap.style.display = 'block';
    }
  } else {
    bodyEl.textContent = String(pageData);
  }

  const pageInd = document.getElementById('story-page-indicator');
  if (pageInd) pageInd.textContent = `${currentPage + 1} / ${activePages.length}`;

  const nextBtn = document.getElementById('next-story-btn');
  if (nextBtn) {
    if (currentPage < activePages.length - 1) {
      nextBtn.style.display = 'inline-block';
      nextBtn.textContent = `Next (${currentPage + 1}/${activePages.length}) ▸`;
    } else {
      nextBtn.style.display = 'none';
    }
  }
}

function openModal(item) {
  isModalOpen = true;
  activeItem = item;
  currentPage = 0;
  currentPhotoUrl = item.photo || '';
  currentPhotoCap = item.cap || item.title;

  document.getElementById('story-category').textContent = item.cat;

  const pCol = document.getElementById('story-photo-col');
  const thumb = document.getElementById('story-photo-thumb');
  if (item.photo && pCol && thumb) {
    setSmartImageSrc(thumb, item.photo, resolvedUrl => { currentPhotoUrl = resolvedUrl; });
    pCol.style.display = 'flex';
  } else if (pCol) {
    pCol.style.display = 'none';
  }

  const topicsEl = document.getElementById('story-topics');
  const wrapEl = document.getElementById('story-content-wrap');
  const backBtn = document.getElementById('back-topics-btn');

  if (item.topics && item.topics.length > 0) {
    showTopicMenu(item);
  } else {
    if (topicsEl) topicsEl.style.display = 'none';
    if (backBtn) backBtn.style.display = 'none';
    if (wrapEl) wrapEl.style.display = 'flex';
    document.getElementById('story-title').textContent = item.title;
    activePages = item.pages;
    renderStoryPage();
  }

  document.getElementById('story-modal').style.display = 'block';
  document.getElementById('interact-prompt').style.display = 'none';
  const mobBtn = document.getElementById('mob-interact');
  if (mobBtn) mobBtn.style.display = 'none';
  playBeep(520, 0.2);

  const targetSet = item.group === 'story' ? collectedStories : collectedLandmarks;
  if (!targetSet.has(item.id)) {
    targetSet.add(item.id);
    item.ring.material.color.setHex(0x546e7a);
    item.ring.material.opacity = 0.42;
    item.ring.scale.set(1, 1, 1);

    const li = document.getElementById(item.id);
    if (li) {
      li.classList.add('collected');
      li.textContent = li.textContent.replace('○', '✔');
    }

    const sc = document.getElementById('story-count');
    const lc = document.getElementById('landmark-count');
    if (sc) sc.textContent = `(${collectedStories.size}/6)`;
    if (lc) lc.textContent = `(${collectedLandmarks.size}/6)`;
  }
}

function advanceOrCloseModal() {
  if (!activeItem) return closeModal();
  if (activePages.length > 0 && currentPage < activePages.length - 1) {
    currentPage++;
    renderStoryPage();
    playBeep(620, 0.12);
  } else if (activeItem.topics && activeItem.topics.length > 0 && activePages.length > 0) {
    showTopicMenu(activeItem);
    playBeep(480, 0.12);
  } else {
    closeModal();
  }
}

function stepBackModal() {
  if (!activeItem) return;
  if (activePages.length > 0 && currentPage > 0) {
    currentPage--;
    renderStoryPage();
    playBeep(540, 0.12);
  } else if (activeItem.topics && activeItem.topics.length > 0 && activePages.length > 0) {
    showTopicMenu(activeItem);
    playBeep(480, 0.12);
  }
}

function closeModal() {
  isModalOpen = false;
  activeItem = null;
  activePages = [];
  document.getElementById('story-modal').style.display = 'none';
  const cb = document.getElementById('completion-banner');
  const totalDone = collectedStories.size + collectedLandmarks.size;
  if (cb && totalDone === interactables.length && !cb.dataset.shown) {
    cb.dataset.shown = 'true';
    cb.style.display = 'block';
  }
}

function bindTap(id, fn) {
  const el = document.getElementById(id);
  if (!el) return;
  el.style.touchAction = 'manipulation';
  el.addEventListener('click', fn);
}

bindTap('back-topics-btn', () => { if (activeItem && activeItem.topics) showTopicMenu(activeItem); });
bindTap('next-story-btn', advanceOrCloseModal);
bindTap('close-story-btn', closeModal);
bindTap('continue-btn', () => { document.getElementById('completion-banner').style.display = 'none'; });
function enterGame() {
  const intro = document.getElementById('intro-screen');
  if (!intro || intro.style.display === 'none') return;
  vy = 0;
  grounded = true;
  intro.style.display = 'none';
  initAudio();
}

bindTap('start-btn', e => {
  if (e) { e.preventDefault(); e.stopPropagation(); }
  enterGame();
});

// 額外保險：滑鼠點擊起始遮罩背景或按鈕本身，以及按 Enter / Space 鍵都能直接進入
const introEl = document.getElementById('intro-screen');
if (introEl) {
  introEl.addEventListener('pointerdown', e => {
    if (e.target.id === 'start-btn' || e.target.closest('#start-btn')) {
      e.preventDefault();
      enterGame();
    }
  });
}

window.addEventListener('keydown', e => {
  const intro = document.getElementById('intro-screen');
  if (intro && intro.style.display !== 'none' && (e.code === 'Enter' || e.code === 'Space')) {
    e.preventDefault();
    enterGame();
  }
});
bindTap('story-photo-thumb', () => openLightbox(currentPhotoUrl, currentPhotoCap));
bindTap('view-photo-btn', () => openLightbox(currentPhotoUrl, currentPhotoCap));
bindTap('close-lightbox-btn', () => { document.getElementById('photo-lightbox').style.display = 'none'; });

function hitWall(nx, nz) {
  if (nx < -152 || nx > 195 || nz < -92 || nz > 42) return true;
  return colliders.some(b => nx > b.minX && nx < b.maxX && nz > b.minZ && nz < b.maxZ);
}

const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.getElapsedTime();

  const pulseScale = 1 + Math.sin(t * 3.2) * 0.12;
  const pulseOpacity = 0.68 + Math.sin(t * 3.2) * 0.22;
  for (const item of interactables) {
    const done = item.group === 'story' ? collectedStories.has(item.id) : collectedLandmarks.has(item.id);
    if (!done) {
      item.ring.scale.set(pulseScale, pulseScale, 1);
      item.ring.material.opacity = pulseOpacity;
    }
  }

  // Bus 3 Eastbound & Westbound (aligned with the bus shelter at X = -75)
  const ec = t % 60;
  if (ec < 3.5) busEastbound.position.set(28.5, 0, -15.8);
  else if (ec < 24) busEastbound.position.set(28.5 + ((ec - 3.5) / 20.5) * 170, 0, -15.8);
  else busEastbound.position.set(-145 + ((ec - 24) / 36) * 173.5, 0, -15.8);

  const wc = (t + 30) % 60;
  busWestbound.position.set(wc < 3.5 ? -75.0 : 195 - ((wc - 3.5) / 56.5) * 340, 0, -20.2);

  walkers.forEach(w => {
    const s = Math.sin(t * w.speed + w.phase);
    const c = Math.cos(t * w.speed + w.phase);
    w.mesh.position.set(w.minX + ((s + 1) / 2) * (w.maxX - w.minX), 0, w.z);
    w.mesh.rotation.y = c >= 0 ? Math.PI / 2 : -Math.PI / 2;
    animatePersonStride(w.mesh, t * 7.5 + w.phase, Math.abs(c) > 0.08);
  });

  const introOpen = document.getElementById('intro-screen')?.style.display !== 'none';
  if (!isModalOpen && !introOpen) {
    const ga = t * 0.22;
    gmas.position.set(-54 + Math.cos(ga) * 13, 0.15, -34 + Math.sin(ga) * 7.5);
    gmas.rotation.y = -ga;
    animatePersonStride(g1, t * 6.5, true);
    animatePersonStride(g2, t * 6.5 + 1.4, true);
    stadStoryNode.pos.set(gmas.position.x, 1, gmas.position.z);
    stadStoryNode.ring.position.set(gmas.position.x, 0.18, gmas.position.z);

    const cycle = (t * 0.16) % 1;
    const kz = -31.5 + cycle * 7.5;
    const ky = Math.max(0, (1 - cycle / 0.2) * 0.36);
    const kx = -6 + Math.sin(cycle * Math.PI * 2) * 0.8;
    kids.position.set(kx, ky, kz);
    animatePersonStride(k1, t * 7.5, true);
    animatePersonStride(k2, t * 7.5 + 1.3, true);

    const fwd = new THREE.Vector3(Math.sin(camYaw), 0, Math.cos(camYaw));
    const right = new THREE.Vector3(Math.cos(camYaw), 0, -Math.sin(camYaw));
    const dir = new THREE.Vector3();
    if (keys['KeyW'] || keys['ArrowUp']) dir.add(fwd);
    if (keys['KeyS'] || keys['ArrowDown']) dir.sub(fwd);
    if (keys['KeyA'] || keys['ArrowLeft']) dir.add(right);
    if (keys['KeyD'] || keys['ArrowRight']) dir.sub(right);
    if (Math.abs(joyY) > 0.12) dir.addScaledVector(fwd, -joyY);
    if (Math.abs(joyX) > 0.12) dir.addScaledVector(right, -joyX);

    const isRunning = keys['ShiftLeft'] || keys['ShiftRight'];
    const spd = isRunning ? 13 : 7.2;
    if (dir.lengthSq() > 0) {
      dir.normalize();
      const nx = player.position.x + dir.x * spd * dt;
      const nz = player.position.z + dir.z * spd * dt;
      if (!hitWall(nx, player.position.z)) player.position.x = nx;
      if (!hitWall(player.position.x, nz)) player.position.z = nz;
      player.rotation.y = Math.atan2(dir.x, dir.z);

      walkCycle += dt * (isRunning ? 15 : 10);
      animatePersonStride(player, walkCycle, grounded);

      // Footstep audio triggered on each half-stride cycle when grounded
      const halfCycle = Math.floor(walkCycle / Math.PI);
      if (grounded && halfCycle !== lastStepHalfCycle) {
        lastStepHalfCycle = halfCycle;
        playFootstep(isRunning);
      }
    } else {
      animatePersonStride(player, 0, false);
      lastStepHalfCycle = 0;
    }

    if (keys['Space'] && grounded) { vy = 7.8; grounded = false; }
    vy -= 20 * dt;
    player.position.y += vy * dt;
    if (player.position.y <= 0) { player.position.y = 0; vy = 0; grounded = true; }
  } else {
    animatePersonStride(player, 0, false);
  }

  nearest = null;
  let best = Infinity;
  for (const item of interactables) {
    const dSq = player.position.distanceToSquared(item.pos);
    if (dSq < item.rSq && dSq < best) { best = dSq; nearest = item; }
  }
  const prompt = document.getElementById('interact-prompt');
  const mobBtn = document.getElementById('mob-interact');
  if (nearest && !isModalOpen && !introOpen) {
    const labelPrefix = nearest.group === 'story' ? 'Talk:' : 'Inspect:';
    if (isMobileOrTouch) {
      if (prompt) prompt.style.display = 'none';
      if (mobBtn) {
        mobBtn.style.display = 'block';
        mobBtn.textContent = `${labelPrefix} ${nearest.title}`;
      }
    } else {
      if (prompt) {
        prompt.style.display = 'block';
        prompt.innerHTML = `<kbd>E</kbd> ${labelPrefix} ${nearest.title}`;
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
    Math.max(0.9, look.y + Math.sin(camPitch) * 7.5),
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
