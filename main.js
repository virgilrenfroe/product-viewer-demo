import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';

const FINISHES = {
  oak: {
    label: 'White Oak',
    price: 890,
    // Use the model's own warm-oak albedo; no remapping.
    useSourceAlbedo: true,
    mid: [198, 176, 138],
    contrast: 1.0,
    gain: 1.0,
    roughness: 0.5,
    clearcoat: 0.1,
    clearcoatRoughness: 0.45,
  },
  walnut: {
    label: 'Walnut',
    price: 1140,
    mid: [92, 56, 34],
    contrast: 1.08,
    gain: 1.05,
    roughness: 0.48,
    clearcoat: 0.12,
    clearcoatRoughness: 0.4,
  },
  smoked: {
    label: 'Smoked Oak',
    price: 1040,
    mid: [108, 97, 84],
    contrast: 1.08,
    gain: 1.02,
    roughness: 0.5,
    clearcoat: 0.1,
    clearcoatRoughness: 0.45,
  },
  ebonized: {
    label: 'Ebonized Oak',
    price: 1240,
    mid: [44, 40, 36],
    contrast: 1.18,
    gain: 1.02,
    roughness: 0.42,
    clearcoat: 0.14,
    clearcoatRoughness: 0.42,
  },
};

const priceLine = document.getElementById('price-line');
const loaderEl = document.getElementById('loader');
const form = document.getElementById('finishes');
const addBtn = document.getElementById('add');
const bagNote = document.getElementById('bag-note');
const canvas = document.getElementById('view');

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: false,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
renderer.setClearColor(0xf3efe8, 1);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.AgXToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xf3efe8);

const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 20);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.enablePan = false;
controls.minPolarAngle = 0.25;
controls.maxPolarAngle = Math.PI / 2 - 0.06;
controls.rotateSpeed = 0.72;
controls.zoomSpeed = 0.7;
controls.touchRotateSpeed = 0.7;

let dirty = true;
let pointerDown = false;
let visible = true;
let userMoved = false;
let frameCamera = () => {};

function requestRender() {
  dirty = true;
}

function formatPrice(n) {
  return `$${n.toLocaleString('en-US')}`;
}

function setPriceLine(finish) {
  priceLine.textContent = `${finish.label} — ${formatPrice(finish.price)}`;
}

function srgbToLinear(c) {
  const x = c / 255;
  return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
}

function linearToSrgb(x) {
  const y = x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055;
  return Math.round(Math.min(1, Math.max(0, y)) * 255);
}

function recolorWood(image, finish) {
  const width = image.width;
  const height = image.height;
  const canvas2 = document.createElement('canvas');
  canvas2.width = width;
  canvas2.height = height;
  const ctx = canvas2.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, 0, 0);
  const data = ctx.getImageData(0, 0, width, height);
  const px = data.data;

  let sum = 0;
  const count = width * height;
  for (let i = 0; i < px.length; i += 4) {
    const r = srgbToLinear(px[i]);
    const g = srgbToLinear(px[i + 1]);
    const b = srgbToLinear(px[i + 2]);
    sum += 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  const avg = Math.max(1e-4, sum / count);
  const mid = finish.mid.map(srgbToLinear);
  const contrast = finish.contrast;
  const gain = finish.gain;

  for (let i = 0; i < px.length; i += 4) {
    const r = srgbToLinear(px[i]);
    const g = srgbToLinear(px[i + 1]);
    const b = srgbToLinear(px[i + 2]);
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    // Compress source contrast so baked-in shelf patches do not crush to stains.
    const raw = (lum / avg) ** contrast;
    const variation = 1 + (raw - 1) * 0.68;
    px[i] = linearToSrgb(mid[0] * variation * gain);
    px[i + 1] = linearToSrgb(mid[1] * variation * gain);
    px[i + 2] = linearToSrgb(mid[2] * variation * gain);
  }

  ctx.putImageData(data, 0, 0);
  const map = new THREE.CanvasTexture(canvas2);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = renderer.capabilities.getMaxAnisotropy();
  map.needsUpdate = true;
  return map;
}

function makeContactShadow(width) {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.08, size / 2, size / 2, size * 0.48);
  g.addColorStop(0, 'rgba(26, 23, 20, 0.28)');
  g.addColorStop(0.45, 'rgba(26, 23, 20, 0.1)');
  g.addColorStop(1, 'rgba(26, 23, 20, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    opacity: 0.9,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, width), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.001;
  mesh.renderOrder = -1;
  return mesh;
}

function applyFinish(material, maps, key) {
  const finish = FINISHES[key];
  const nextMap = finish.useSourceAlbedo ? maps.oak : recolorWood(maps.source, finish);
  if (material.map && material.map !== maps.oak && material.map !== nextMap) {
    material.map.dispose();
  }
  material.map = nextMap;
  material.color.set(0xffffff);
  material.roughness = finish.roughness;
  material.metalness = 0;
  material.clearcoat = finish.clearcoat;
  material.clearcoatRoughness = finish.clearcoatRoughness;
  material.envMapIntensity = 0.8;
  material.needsUpdate = true;
  setPriceLine(finish);
  requestRender();
}

function resize() {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (width === 0 || height === 0) return;
  const pr = Math.min(2, window.devicePixelRatio || 1);
  renderer.setPixelRatio(pr);
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  requestRender();
}

function tick() {
  if (!visible) {
    requestAnimationFrame(tick);
    return;
  }
  const damping = controls.update();
  if (dirty || damping || pointerDown) {
    renderer.render(scene, camera);
    dirty = false;
  }
  requestAnimationFrame(tick);
}

async function init() {
  resize();

  const [hdr, gltf] = await Promise.all([
    new HDRLoader().loadAsync('./assets/hdri/studio_small_08_1k.hdr'),
    new GLTFLoader().loadAsync('./assets/models/side_table_01_2k.glb'),
  ]);

  hdr.mapping = THREE.EquirectangularReflectionMapping;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromEquirectangular(hdr).texture;
  scene.environment = env;
  hdr.dispose();
  pmrem.dispose();

  const model = gltf.scene;
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  model.position.x -= center.x;
  model.position.z -= center.z;
  model.position.y -= box.min.y;

  let tableMat = null;
  model.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.castShadow = false;
    obj.receiveShadow = false;
    const src = obj.material;
    const physical = new THREE.MeshPhysicalMaterial();
    physical.map = src.map;
    physical.normalMap = src.normalMap;
    physical.roughnessMap = src.roughnessMap;
    physical.metalnessMap = src.metalnessMap;
    physical.aoMap = src.metalnessMap || src.roughnessMap;
    physical.aoMapIntensity = 0.7;
    physical.normalScale = src.normalScale ? src.normalScale.clone() : new THREE.Vector2(1, 1);
    physical.side = THREE.FrontSide;
    if (physical.aoMap && obj.geometry.attributes.uv && !obj.geometry.attributes.uv2) {
      obj.geometry.setAttribute('uv2', obj.geometry.attributes.uv);
    }
    if (physical.map) physical.map.anisotropy = renderer.capabilities.getMaxAnisotropy();
    if (physical.normalMap) physical.normalMap.anisotropy = renderer.capabilities.getMaxAnisotropy();
    obj.material = physical;
    tableMat = physical;
    src.dispose();
  });

  if (!tableMat || !tableMat.map || !tableMat.map.image) {
    throw new Error('The table loaded without a usable albedo map.');
  }

  const sourceImage = tableMat.map.image;
  const oakMap = tableMat.map;
  if (oakMap) oakMap.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const maps = { source: sourceImage, oak: oakMap };

  scene.add(model);
  const shadowWidth = Math.max(size.x, size.z) * 2.1;
  scene.add(makeContactShadow(shadowWidth));

  const height = size.y;
  const span = Math.max(size.x, size.y, size.z);
  camera.near = span * 0.05;
  camera.far = span * 30;

  frameCamera = function frameCamera() {
    const radius = Math.sqrt(size.x * size.x + size.y * size.y + size.z * size.z) * 0.5;
    const fov = (camera.fov * Math.PI) / 180;
    const fitH = radius / Math.tan(fov / 2);
    const fitW = fitH / Math.max(0.35, camera.aspect);
    const dist = Math.max(fitH, fitW) * 1.28;
    const target = new THREE.Vector3(0, height * 0.5, 0);
    const dir = new THREE.Vector3(1.05, 0.58, 1.28).normalize();
    controls.target.copy(target);
    camera.position.copy(target).add(dir.multiplyScalar(dist));
    controls.minDistance = dist * 0.7;
    controls.maxDistance = dist * 2.2;
    camera.updateProjectionMatrix();
    controls.update();
    requestRender();
  }

  frameCamera();
  applyFinish(tableMat, maps, form.elements.finish.value);

  form.addEventListener('change', () => {
    applyFinish(tableMat, maps, form.elements.finish.value);
  });

  loaderEl.classList.add('is-done');
  setTimeout(() => loaderEl.remove(), 450);
  requestRender();
}

addBtn.addEventListener('click', () => {
  bagNote.hidden = false;
  bagNote.textContent = 'Demo only — nothing was added to a bag.';
});

controls.addEventListener('start', () => {
  pointerDown = true;
  userMoved = true;
  requestRender();
});
controls.addEventListener('end', () => {
  pointerDown = false;
  requestRender();
});
controls.addEventListener('change', requestRender);

function onResize() {
  resize();
  if (!userMoved) frameCamera();
}

window.addEventListener('resize', onResize);
window.addEventListener('orientationchange', onResize);

document.addEventListener('visibilitychange', () => {
  visible = document.visibilityState === 'visible';
  if (visible) requestRender();
});

tick();

init().catch((err) => {
  console.error(err);
  if (loaderEl) {
    loaderEl.classList.remove('is-done');
    loaderEl.textContent = 'The table could not be loaded.';
  }
});
