// Biscuit and Plum in 3D, built from simple shapes. Forward is +z, the ground is y = 0.
import * as THREE from 'three';

const COLOR = {
  blush: '#F7C6D0', rose: '#EFA4B5', crust: '#E79AAB', cream: '#FFF4E3', lilac: '#CFC3EA', violet: '#B3A2DA',
  pale: '#EFE9FB', mint: '#BFE6D3', leaf: '#8FCFAE', lemon: '#FBE38E', moon: '#FCEBAA', dusk: '#4B4160',
  white: '#FFFFFF', berry: '#F3879B', cup: '#E6F3FF', sky: '#BCD9F5', night: '#93A5DE', cheek: '#F391A8',
};
const materials = {};
const paint = (name) => (materials[name] ??= new THREE.MeshStandardMaterial({ color: COLOR[name], roughness: 0.8 }));

function mesh(geometry, material, x = 0, y = 0, z = 0, turn = [0, 0, 0]) {
  const m = new THREE.Mesh(geometry, typeof material === 'string' ? paint(material) : material);
  m.position.set(x, y, z);
  m.rotation.set(...turn);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
const group = (...children) => new THREE.Group().add(...children);

// A sphere squared off by p: 2 is round, 4 is nearly a box. cut < 1 keeps only the top part.
function blob(rx, ry, rz, p = 2, cut = 1) {
  const geometry = new THREE.SphereGeometry(1, 48, 32, 0, Math.PI * 2, 0, Math.PI * cut);
  const at = geometry.attributes.position;
  const normal = geometry.attributes.normal;
  const v = new THREE.Vector3();
  const slope = (n) => Math.sign(n) * Math.abs(n) ** (p - 1);
  for (let i = 0; i < at.count; i++) {
    v.fromBufferAttribute(at, i);
    v.multiplyScalar((Math.abs(v.x) ** p + Math.abs(v.y) ** p + Math.abs(v.z) ** p) ** (-1 / p));
    at.setXYZ(i, v.x * rx, v.y * ry, v.z * rz);
    v.set(slope(v.x) / rx, slope(v.y) / ry, slope(v.z) / rz).normalize();
    normal.setXYZ(i, v.x, v.y, v.z);
  }
  return geometry;
}
// How far forward a blob's surface is at (x, y), for placing faces on it.
const front = ([rx, ry, rz, p], x, y) => rz * Math.max(0, 1 - Math.abs(x / rx) ** p - Math.abs(y / ry) ** p) ** (1 / p);

const ball = (r, material, ...rest) => mesh(blob(r, r, r), material, ...rest);
const pill = (r, length, material, ...rest) => mesh(new THREE.CapsuleGeometry(r, length, 8, 20), material, ...rest);
const line = (points, r, material) =>
  mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), 24, r, 10), material);

// A tube along a curve whose thickness and colour change on the way.
function taper(points, radius, colorAt) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const steps = 80;
  const geometry = new THREE.TubeGeometry(curve, steps, 1, 24);
  const at = geometry.attributes.position;
  const colors = [];
  const v = new THREE.Vector3();
  for (let i = 0; i < at.count; i++) {
    const t = Math.floor(i / 25) / steps;
    const centre = curve.getPointAt(t);
    v.fromBufferAttribute(at, i).sub(centre).multiplyScalar(radius(t)).add(centre);
    at.setXYZ(i, v.x, v.y, v.z);
    colors.push(...new THREE.Color(COLOR[colorAt(t)]).toArray());
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }));
}

function face(shape, { eyeX, eyeY, cheekX, cheekY }) {
  const awake = new THREE.Group();
  const asleep = new THREE.Group();
  const parts = group(awake, asleep);
  for (const side of [-1, 1]) {
    const x = side * eyeX;
    const z = front(shape, x, eyeY);
    awake.add(mesh(blob(0.085, 0.1, 0.05), 'dusk', x, eyeY, z), ball(0.028, 'white', x + 0.03, eyeY + 0.04, z + 0.045));
    asleep.add(line([-0.12, -0.06, 0, 0.06, 0.12].map((dx) => {
      const y = eyeY - 0.06 + (dx / 0.12) ** 2 * 0.06;
      return [x + dx, y, front(shape, x + dx, y) + 0.01];
    }), 0.022, 'dusk'));
    const cx = side * cheekX;
    parts.add(mesh(blob(0.12, 0.08, 0.03), 'cheek', cx, cheekY, front(shape, cx, cheekY) - 0.005, [0, side * 0.5, 0]));
  }
  return { parts, awake, asleep };
}

function biscuit() {
  const legs = [[-0.45, 0.45], [0.45, 0.45], [-0.45, -1.15], [0.45, -1.15]].map(([x, z]) => pill(0.21, 0.2, 'blush', x, 0.31, z));
  const slashes = [-0.35, -0.75, -1.15].map((z) => pill(0.045, 0.5, 'crust', 0, 1.67, z, [0, 0.35, Math.PI / 2]));
  const body = group(
    mesh(blob(0.8, 0.66, 1.25, 3.6), 'blush', 0, 1.02, -0.4), mesh(blob(0.68, 0.4, 1.1, 3.4), 'cream', 0, 0.72, -0.4),
    ball(0.17, 'blush', 0, 1.3, -1.7), ...legs, ...slashes);

  const shape = [0.92, 0.78, 0.72, 2.7];
  const looks = face(shape, { eyeX: 0.36, eyeY: 0.1, cheekX: 0.6, cheekY: -0.16 });
  const muzzle = [0.36, 0.25, 0.2, 2.2];
  const mz = front(shape, 0, -0.24) - 0.06;
  const head = group(mesh(blob(...shape), 'blush'), looks.parts,
    mesh(blob(...muzzle), 'cream', 0, -0.24, mz), mesh(blob(0.1, 0.07, 0.06), 'dusk', 0, -0.12, mz + 0.18),
    line([[-0.13, -0.25], [-0.07, -0.3], [0, -0.25], [0.07, -0.3], [0.13, -0.25]].map(([x, y]) => [x, y, mz + front(muzzle, x, y + 0.24) + 0.005]), 0.018, 'dusk'));
  for (const side of [-1, 1]) {
    head.add(mesh(blob(0.27, 0.32, 0.13, 2.3), 'rose', side * 0.88, 0.5, -0.02, [0, side * 0.25, side * -0.75]));
  }
  head.position.set(0, 1.72, 0.95);
  return { body, head, looks, hatY: 0.64, turn: -0.6, blanket: { size: [0.9, 0.8, 1.02, 3.6], at: [0, 0.99, -0.62] } };
}

function plum() {
  const body = new THREE.Group();
  const segments = [0.62, 0.7, 0.74, 0.72, 0.62, 0.48, 0.34];
  segments.forEach((r, i) => {
    const angle = 2.2 + i * 0.68;
    body.add(mesh(blob(r * 0.72, r * 0.9, r, 2.2), i === 6 ? 'pale' : 'lilac',
      0.5 + Math.cos(angle) * 0.95, r * 0.9, -0.55 + Math.sin(angle) * 0.95, [0, Math.PI / 2 - angle + Math.PI / 2, 0]));
  });
  for (const x of [-0.5, 0.12]) body.add(mesh(blob(0.2, 0.16, 0.32, 2.2), 'lilac', x, 0.16, 0.95));
  const scarf = mesh(new THREE.TorusGeometry(0.5, 0.15, 16, 40), 'mint', -0.18, 0.78, 0.38, [Math.PI / 2 - 0.25, 0, 0]);
  body.add(scarf, mesh(blob(0.13, 0.32, 0.06, 3), 'mint', 0.28, 0.5, 0.92, [-0.2, 0, 0.35]));

  const shape = [0.82, 0.74, 0.7, 2.2];
  const looks = face(shape, { eyeX: 0.32, eyeY: -0.02, cheekX: 0.5, cheekY: -0.24 });
  const nz = front(shape, 0, -0.18);
  const head = group(mesh(blob(...shape), 'lilac'), looks.parts, mesh(blob(0.1, 0.07, 0.06), 'dusk', 0, -0.18, nz),
    line([[-0.12, -0.3], [0, -0.36], [0.12, -0.3]].map(([x, y]) => [x, y, front(shape, x, y) + 0.005]), 0.018, 'dusk'));
  for (const [x, y, r] of [[-0.52, 0.36, 0.2], [-0.28, 0.34, 0.23], [0, 0.32, 0.24], [0.28, 0.34, 0.23], [0.52, 0.36, 0.2], [-0.3, 0.6, 0.26], [0.05, 0.64, 0.28], [0.36, 0.56, 0.25]]) {
    head.add(mesh(blob(r, r * 1.15, r * 0.8), 'pale', x, y, front(shape, x, y) - 0.09));
  }
  for (const side of [-1, 1]) {
    head.add(taper([[side * 0.55, 0.45, 0], [side * 0.92, 0.25, 0.02], [side * 0.98, -0.2, 0.06], [side * 0.9, -0.55, 0.08], [side * 1.02, -0.8, 0.1]],
      (t) => 0.27 * Math.sin(Math.PI * (0.12 + t * 0.88)) ** 0.5, () => 'violet'));
  }
  head.position.set(-0.18, 1.45, 0.5);
  return { body, head, looks, hatY: 0.64, turn: -0.2, blanket: { size: [1.35, 1.42, 1.0, 2.5], at: [0.55, 0.08, -0.72] } };
}

const fabrics = {};
function fabric(id) {
  if (fabrics[id]) return fabrics[id];
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const c = canvas.getContext('2d');
  const fill = (color, ...box) => { c.fillStyle = color; c.fillRect(...box); };
  if (id === 'gingham') {
    fill('#F4FCF8', 0, 0, 128, 128);
    c.globalAlpha = 0.5;
    fill('#7CC9A4', 0, 0, 64, 128);
    fill('#7CC9A4', 0, 0, 128, 64);
  } else if (id === 'patchwork') {
    [COLOR.blush, COLOR.lemon, COLOR.mint, COLOR.sky].forEach((color, i) => fill(color, (i % 2) * 64, (i >> 1) * 64, 64, 64));
    c.strokeStyle = '#fff';
    c.lineWidth = 5;
    c.setLineDash([10, 6]);
    for (const n of [0, 64, 128]) { c.beginPath(); c.moveTo(n, 0); c.lineTo(n, 128); c.moveTo(0, n); c.lineTo(128, n); c.stroke(); }
  } else {
    fill(COLOR.night, 0, 0, 128, 128);
    c.fillStyle = COLOR.lemon;
    for (const [x, y] of [[34, 34], [98, 98]]) {
      c.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI) / 5;
        c.lineTo(x + Math.sin(a) * (i % 2 ? 9 : 20), y - Math.cos(a) * (i % 2 ? 9 : 20));
      }
      c.fill();
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return (fabrics[id] = new THREE.MeshStandardMaterial({ map, roughness: 0.95, side: THREE.DoubleSide }));
}

function blanket(id, { size, at }) {
  const geometry = blob(...size, 0.56);
  const { position, uv } = geometry.attributes;
  const repeat = id === 'gingham' ? 2.4 : 1.3;
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    uv.setXY(i, Math.atan2(x, y + 0.5) * repeat, Math.atan2(z, y + 0.5) * repeat);
    if (i >= position.count - 49 * 3) { // a wavy hem
      const row = 3 - Math.floor((position.count - 1 - i) / 49);
      position.setY(i, y + Math.sin((i % 49) * (Math.PI / 4)) * 0.025 * row);
    }
  }
  return mesh(geometry, fabric(id), ...at);
}

const HATS = {
  nightcap() {
    const cone = taper([[0, 0, 0], [0.02, 0.4, -0.05], [0.25, 0.8, -0.1], [0.68, 0.88, -0.05], [0.98, 0.55, 0.05]],
      (t) => 0.6 * (1 - t) ** 0.8 + 0.05, (t) => (Math.floor(t * 9) % 2 ? 'white' : 'mint'));
    return group(cone, mesh(new THREE.TorusGeometry(0.58, 0.13, 16, 40), 'white', 0, 0.02, 0, [Math.PI / 2, 0, 0]), ball(0.17, 'lemon', 1, 0.45, 0.05));
  },
  daisies() {
    const crown = group(mesh(new THREE.TorusGeometry(0.64, 0.05, 10, 40), 'leaf', 0, 0, 0, [Math.PI / 2, 0, 0]));
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const daisy = group(ball(0.085, 'lemon', 0, 0, 0.05));
      for (let p = 0; p < 6; p++) {
        const b = (p / 6) * Math.PI * 2;
        daisy.add(mesh(blob(0.085, 0.085, 0.045), 'white', Math.cos(b) * 0.12, Math.sin(b) * 0.12, 0));
      }
      daisy.position.set(Math.sin(a) * 0.68, 0.04, Math.cos(a) * 0.68);
      daisy.rotation.set(-0.35, a, 0, 'YXZ');
      crown.add(daisy);
    }
    crown.position.y = -0.1;
    return crown;
  },
  beret() {
    const size = [0.8, 0.36, 0.76, 2.4];
    const hat = group(mesh(blob(...size), 'berry', 0, 0.22, 0), pill(0.04, 0.14, 'leaf', 0.03, 0.72, 0, [0, 0, -0.3]));
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.3;
      hat.add(mesh(blob(0.13, 0.04, 0.27), 'leaf', Math.sin(a) * 0.2, 0.57, Math.cos(a) * 0.2, [0.12, a, 0]));
    }
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4;
      const x = Math.sin(a) * (0.5 + (i % 3) * 0.09);
      const z = Math.cos(a) * (0.5 + (i % 3) * 0.09);
      const up = size[1] * Math.max(0, 1 - Math.abs(x / size[0]) ** 2.4 - Math.abs(z / size[2]) ** 2.4) ** (1 / 2.4);
      hat.add(mesh(blob(0.03, 0.03, 0.045), 'lemon', x, 0.22 + up, z));
    }
    hat.rotation.z = -0.12;
    return hat;
  },
};

// Each bed says how high it lifts the pup.
const BEDS = {
  cloud() {
    const bed = group(mesh(blob(1.75, 0.38, 1.75, 2.6), 'white', 0.1, 0.4, -0.25));
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const r = 0.42 + (i % 3) * 0.06;
      bed.add(mesh(blob(r * 1.15, r, r * 1.15), 'white', 0.1 + Math.cos(a) * 1.6, 0.42, -0.25 + Math.sin(a) * 1.6));
    }
    return { bed, lift: 0.62 };
  },
  teacup() {
    const wall = [[0.02, 0.14], [0.9, 0.14], [1.35, 0.35], [1.75, 0.85], [1.95, 1.4], [2.03, 1.43], [2.08, 1.38], [1.88, 0.8], [1.45, 0.22], [0.9, 0.02]];
    const china = new THREE.MeshStandardMaterial({ color: COLOR.cup, roughness: 0.35, side: THREE.DoubleSide });
    const bed = group(mesh(new THREE.LatheGeometry(new THREE.SplineCurve(wall.map((p) => new THREE.Vector2(...p))).getPoints(60), 64), china, 0.1, 0.08, -0.25),
      mesh(new THREE.TorusGeometry(2.02, 0.05, 10, 64), 'white', 0.1, 1.49, -0.25, [Math.PI / 2, 0, 0]),
      mesh(new THREE.TorusGeometry(0.42, 0.11, 14, 32), 'sky', 2.25, 0.95, -0.25),
      mesh(new THREE.CylinderGeometry(2, 1.7, 0.1, 64), 'white', 0.1, 0.05, -0.25));
    return { bed, lift: 0.75 };
  },
  moon() {
    // A crescent lying on its back: the outer edge is one circle, the seat a wider one.
    const crescent = new THREE.Shape();
    crescent.absarc(0, 2, 1.9, Math.PI * 1.03, Math.PI * 1.97, false);
    crescent.absarc(0, 4.35, 3.2, -Math.PI * 0.3, -Math.PI * 0.7, true);
    const solid = new THREE.ExtrudeGeometry(crescent, { depth: 1.1, bevelSize: 0.12, bevelThickness: 0.2, bevelSegments: 8, curveSegments: 48 });
    const bed = group(mesh(solid, 'moon', 0, 0, -0.55));
    for (const side of [-1, 1]) {
      bed.add(line([-0.15, -0.075, 0, 0.075, 0.15].map((dx) => [side * 0.42 + dx, 0.68 + (dx / 0.15) ** 2 * 0.08, 0.76]), 0.026, 'dusk'),
        mesh(blob(0.14, 0.09, 0.02), 'cheek', side * 0.78, 0.6, 0.75));
    }
    bed.add(line([[-0.1, 0.52, 0.76], [0, 0.46, 0.76], [0.1, 0.52, 0.76]], 0.024, 'dusk'));
    bed.position.set(0.1, 0, -0.2);
    return { bed, lift: 1.18 };
  },
};

function discard(object) {
  object.traverse((node) => node.geometry?.dispose());
  object.removeFromParent();
}

// One pup on its own see-through canvas. Drag to turn it.
export function makeStage(kind) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  const canvas = renderer.domElement;
  canvas.className = 'stage';
  canvas.setAttribute('role', 'img');

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(27, 1, 0.1, 40);
  scene.add(new THREE.HemisphereLight('#FFFFFF', '#F3EAF2', 2.9));
  const sun = new THREE.DirectionalLight('#FFF6E8', 1.7);
  sun.position.set(-3, 7, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.radius = 6;
  sun.shadow.normalBias = 0.04;
  Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 });
  const ground = mesh(new THREE.PlaneGeometry(14, 14), new THREE.ShadowMaterial({ color: COLOR.dusk, opacity: 0.16 }), 0, 0, 0, [-Math.PI / 2, 0, 0]);
  scene.add(sun, ground);

  const pup = kind === 'biscuit' ? biscuit() : plum();
  const animal = group(pup.body, pup.head);
  const turntable = group(animal);
  turntable.rotation.y = pup.turn;
  scene.add(turntable);
  const headY = pup.head.position.y;
  const worn = {};
  let asleep = true;

  function draw(ms = 0) {
    const s = ms / 1000;
    const breath = asleep ? Math.sin(s * 1.6) : 0;
    pup.body.scale.y = 1 + breath * 0.015;
    pup.head.position.y = headY + breath * 0.02 - (asleep ? 0.1 : 0);
    pup.head.rotation.set(asleep ? 0.12 : 0, 0, asleep ? 0 : Math.sin(s * 1.3) * 0.06);
    pup.looks.awake.scale.y = !asleep && s % 4 > 3.88 ? 0.1 : 1; // blink
    renderer.render(scene, camera);
  }
  const still = () => draw(0);
  // Step back far enough to fit whatever the pup is wearing.
  function frame() {
    const top = animal.position.y + (worn.hat ? 3.6 : 2.8);
    const middle = top / 2 - 0.1;
    const distance = Math.max(top * 2.35, worn.bed ? 11.6 : 8.6);
    camera.position.set(0, middle + distance * 0.17, distance);
    camera.lookAt(0, middle, 0);
  }
  let onScreen = false;
  const animate = () => renderer.setAnimationLoop(onScreen && !calm.matches ? draw : null);
  new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting; animate(); }).observe(canvas);
  calm.addEventListener('change', () => { animate(); still(); });
  new ResizeObserver(([entry]) => {
    const { width, height } = entry.contentRect;
    if (!width) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    still();
  }).observe(canvas);

  canvas.addEventListener('pointerdown', (e) => canvas.setPointerCapture(e.pointerId));
  canvas.addEventListener('pointermove', (e) => {
    if (!canvas.hasPointerCapture(e.pointerId)) return;
    turntable.rotation.y += e.movementX * 0.012;
    still();
  });

  return {
    canvas,
    update({ awake, hat, blanket: cover, bed, label }) {
      canvas.setAttribute('aria-label', label);
      asleep = !awake;
      pup.looks.awake.visible = awake;
      pup.looks.asleep.visible = !awake;
      const next = { hat, cover, bed };
      for (const [slot, id] of Object.entries(next)) {
        if (worn[slot]?.id === id) continue;
        if (worn[slot]) discard(worn[slot].object);
        delete worn[slot];
        if (slot === 'bed') animal.position.y = 0;
        if (!id) continue;
        let object;
        if (slot === 'hat') {
          object = HATS[id]();
          object.position.y += pup.hatY;
          pup.head.add(object);
        } else if (slot === 'cover') {
          object = blanket(id, pup.blanket);
          pup.body.add(object);
        } else {
          const made = BEDS[id]();
          object = made.bed;
          animal.position.y = made.lift;
          turntable.add(object);
        }
        worn[slot] = { id, object };
      }
      frame();
      still();
    },
  };
}
