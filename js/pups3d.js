// Biscuit and Plum in 3D: soft rounded pups, with hats, blankets and beds built from simple shapes. Forward is +z, the ground is y = 0.
import * as THREE from 'three';

const COLOR = {
  blush: '#F7C6D0', rose: '#EFA4B5', crust: '#E79AAB', cream: '#FFF4E3', lilac: '#CFC3EA', violet: '#B3A2DA',
  pale: '#EFE9FB', mint: '#BFE6D3', leaf: '#8FCFAE', lemon: '#FBE38E', moon: '#FCEBAA', dusk: '#4B4160',
  white: '#FFFFFF', berry: '#F3879B', cup: '#E6F3FF', sky: '#BCD9F5', night: '#93A5DE', cheek: '#F391A8',
  toast: '#F6D3A0', brown: '#C98F5E', honey: '#F7CB62', pea: '#B5DB8F', pod: '#86BE78', wing: '#F4EBD3',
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
const group = (...children) => {
  const g = new THREE.Group();
  if (children.length) g.add(...children);
  return g;
};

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
// How far forward a blob's surface is at (x, y), for placing things on it.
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

// Biscuit and Plum are built from soft rounded shapes: a big head on a tiny body.
// head is the neck the head nods around; hat sits on the crown; blanket is a dome over the body.
// eyes and cheeks are placed on the face by aiming at it from the front: [x, y] for the right side, mirrored for the left.
const HEAD = [1.03, 0.82, 0.86, 2.35];
const HEAD_Y = 1.66;
const BODY = [0.56, 0.5, 0.48, 2.3];
const BODY_Y = 0.56;
const FACE = { eyes: { at: [0.37, 1.5], size: [0.06, 0.078] }, cheeks: { at: [0.62, 1.32], size: [0.12, 0.07] }, mouth: [0, 1.25] };
const PUPS = {
  biscuit: { ...FACE, head: [0, 0.88, 0], hat: [0, 2.36, 0], hatSize: 1.2, turn: -0.3,
    blanket: { size: [0.8, 0.8, 0.74, 2.4], at: [0, 0.02, 0] } },
  plum: { ...FACE, head: [0, 0.88, 0], hat: [0, 2.36, 0], hatSize: 1.2, turn: -0.2,
    blanket: { size: [0.8, 0.8, 0.74, 2.4], at: [0, 0.02, 0] } },
};

const CREAM = '#FFF9F0';

// Unlit, so each colour stays flat like a drawing and the outline does the shaping.
const flats = {};
const flat = (color) => (flats[color] ??= new THREE.MeshBasicMaterial({ color }));
const ink = new THREE.MeshBasicMaterial({ color: COLOR.dusk, side: THREE.BackSide });
const ink2 = flat(COLOR.dusk);
const blush = flat('#F8B4C2');

// A cartoon outline: a slightly puffed-up copy drawn inside out, so only its rim shows around the edges.
// Its thickness wavers a little, like a pen line.
function soft(geometry, color, x = 0, y = 0, z = 0, turn = [0, 0, 0]) {
  const shell = geometry.clone();
  const { position, normal } = shell.attributes;
  // Where two faces meet at a corner, push both the same way so the line doesn't split.
  const shared = {};
  const corner = (i) => [position.getX(i), position.getY(i), position.getZ(i)].map((n) => Math.round(n * 1000)).join();
  for (let i = 0; i < position.count; i++) (shared[corner(i)] ??= new THREE.Vector3()).add(new THREE.Vector3().fromBufferAttribute(normal, i));
  for (const [i, out] of Array.from({ length: position.count }, (_, n) => [n, shared[corner(n)].clone().normalize()])) normal.setXYZ(i, out.x, out.y, out.z);
  for (let i = 0; i < position.count; i++) {
    const [px, py, pz] = [position.getX(i), position.getY(i), position.getZ(i)];
    const width = 0.036 * (1 + 0.22 * Math.sin(px * 9 + py * 7 + pz * 8));
    position.setXYZ(i, px + normal.getX(i) * width, py + normal.getY(i) * width, pz + normal.getZ(i) * width);
  }
  const part = group(mesh(geometry, flat(color), 0, 0, 0), new THREE.Mesh(shell, ink));
  part.position.set(x, y, z);
  part.rotation.set(...turn);
  return part;
}

// Where the face is at (x, y), looking at it along aim (straight in from the front unless the face slopes), and which way it faces there.
function onFace(target, x, y, aim = [0, 0, -1]) {
  const direction = new THREE.Vector3(...aim).normalize();
  const ray = new THREE.Raycaster(new THREE.Vector3(x, y, 0).addScaledVector(direction, -5), direction);
  const [hit] = ray.intersectObject(target, true);
  if (!hit) return null;
  return { point: hit.point, normal: hit.face.normal.clone().transformDirection(hit.object.matrixWorld) };
}

// Something flat-ish stuck onto the face, turned to lie along it.
function decal(geometry, material, { point, normal }, lift = 0.004) {
  const m = mesh(geometry, material);
  m.position.copy(point).addScaledVector(normal, lift);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
  m.castShadow = false;
  return m;
}

function features(head, { eyes, cheeks, mouth }) {
  const aim = eyes.aim;
  head.updateMatrixWorld(true);
  const awake = new THREE.Group();
  const asleep = new THREE.Group();
  const happy = new THREE.Group(); // eyes squeezed up into little arches, when petted
  const parts = group(awake, asleep, happy);
  for (const side of [-1, 1]) {
    const eye = onFace(head, (eyes.centre ?? 0) + side * eyes.at[0], eyes.at[1], aim);
    if (eye) {
      const [w, h] = eyes.size;
      awake.add(decal(blob(w, h, 0.03), ink2, eye, 0.012));
      const shine = onFace(head, side * eyes.at[0] + w * 0.25, eyes.at[1] + h * 0.35, aim);
      if (shine) awake.add(decal(blob(w * 0.3, w * 0.3, 0.012), flat(COLOR.white), shine, 0.045));
      const lid = [-1, -0.5, 0, 0.5, 1].map((t) => onFace(head, (eyes.centre ?? 0) + side * eyes.at[0] + t * w * 1.6, eyes.at[1] - h * 0.3 + t * t * h * 0.6, aim));
      const arch = [-1, -0.5, 0, 0.5, 1].map((t) => onFace(head, (eyes.centre ?? 0) + side * eyes.at[0] + t * w * 1.5, eyes.at[1] + h * 0.45 - t * t * h * 1.1, aim));
      if (arch.every(Boolean)) happy.add(line(arch.map(({ point, normal }) => point.clone().addScaledVector(normal, 0.012).toArray()), 0.02, ink2));
      if (lid.every(Boolean)) asleep.add(line(lid.map(({ point, normal }) => point.clone().addScaledVector(normal, 0.012).toArray()), 0.018, ink2));
    }
    const cheek = onFace(head, (cheeks.centre ?? 0) + side * cheeks.at[0], cheeks.at[1]);
    if (cheek) parts.add(decal(blob(...cheeks.size, 0.02), blush, cheek, 0.004));
  }
  const nose = onFace(head, mouth[0], mouth[1] + 0.11);
  if (nose) parts.add(decal(blob(0.075, 0.05, 0.035), ink2, nose, 0.012));
  // A tiny two-bump smile under the nose.
  const smile = [[-0.09, 0.015], [-0.045, -0.025], [0, 0.01], [0.045, -0.025], [0.09, 0.015]].map(([dx, dy]) => onFace(head, mouth[0] + dx, mouth[1] + dy));
  const lips = group();
  if (smile.every(Boolean)) lips.add(line(smile.map(({ point, normal }) => point.clone().addScaledVector(normal, 0.015).toArray()), 0.014, ink2));
  const yawn = group();
  const gape = onFace(head, mouth[0], mouth[1] - 0.05);
  if (gape) yawn.add(decal(blob(0.085, 0.1, 0.03), ink2, gape, 0.012), decal(blob(0.055, 0.05, 0.03), flat(COLOR.berry), onFace(head, mouth[0], mouth[1] - 0.09), 0.022));
  yawn.visible = happy.visible = false;
  parts.add(lips, yawn);
  return { parts, awake, asleep, happy, lips, yawn };
}

// Both pups have white fur. Each has its own ears, head trimmings and outfit.
const LOOKS = {
  biscuit: {
    outfit: COLOR.blush,
    // Short petal ears and a pink curl on top.
    head: () => [
      ...[-1, 1].map((side) => soft(blob(0.3, 0.52, 0.17, 2.2), COLOR.rose, side * 0.98, 1.72, -0.06, [0, 0, side * 0.5])),
    ],
    top: () => [
      line([[0, 2.48, 0.05], [0.02, 2.66, 0.08], [0.16, 2.7, 0.08], [0.18, 2.6, 0.08], [0.1, 2.58, 0.08]], 0.028, 'rose'),
    ],
    // A pink romper with a star.
    body: () => [starTag([0, 0.7, 0.53])],
  },
  plum: {
    outfit: COLOR.mint,
    // Long lop ears and a lemon bow.
    head: () => [
      ...[-1, 1].map((side) => soft(blob(0.23, 0.72, 0.15, 2.3), COLOR.violet, side * 1.04, 1.42, -0.04, [0, 0, side * 0.2])),
    ],
    top: () => [
      ...[-1, 1].map((side) => soft(blob(0.17, 0.12, 0.09, 2.4), COLOR.lemon, 0.42 + side * 0.15, 2.42, 0.22, [0, 0, side * 0.3 - 0.25])),
      soft(blob(0.075, 0.075, 0.07), COLOR.lemon, 0.42, 2.42, 0.28),
    ],
    // Dotted mint pyjamas.
    body: () => [[-0.27, 0.66], [0.24, 0.72], [0, 0.5], [-0.3, 0.36], [0.31, 0.42]].map(([x, y]) => {
      return mesh(blob(0.05, 0.05, 0.02), flat(COLOR.white), x, y, front(BODY, x, y - BODY_Y) + 0.004);
    }),
  },
};

function starTag(at) {
  const star = mesh(starShape(0.13), flat(COLOR.lemon));
  star.geometry.center();
  star.position.set(...at);
  star.rotation.x = -0.2;
  return star;
}

function build(kind) {
  const { head: neck, hat, hatSize, turn, blanket } = PUPS[kind];
  const look = LOOKS[kind];
  const romper = group(...look.body()); // hidden under pyjamas
  const top = group(...look.top()); // hidden under hats that cover the whole head
  const body = group(
    soft(blob(...BODY), look.outfit, 0, BODY_Y, 0),
    // Stubby arms and feet.
    ...[-1, 1].map((side) => soft(blob(0.16, 0.27, 0.16), COLOR.white, side * 0.55, 0.6, 0.1, [-0.2, 0, side * 0.5])),
    ...[-1, 1].map((side) => soft(blob(0.25, 0.17, 0.32, 2.3), COLOR.white, side * 0.29, 0.17, 0.2)),
    soft(blob(0.15, 0.15, 0.15), COLOR.white, 0, 0.45, -0.52),
    romper);
  const head = group(soft(blob(...HEAD), COLOR.white, 0, HEAD_Y, 0));
  const looks = features(head, PUPS[kind]); // placed while the head is still at the origin, in body coordinates
  const ears = look.head();
  ears.forEach((ear) => { ear.userData.rest = ear.rotation.z; });
  head.add(...ears, top, looks.parts);
  head.children.forEach((child) => child.position.sub(new THREE.Vector3(...neck)));
  head.position.set(...neck);
  const crown = new THREE.Vector3(...hat).sub(head.position);
  return { body, head, ears, romper, top, looks, crown, hatSize, turn, blanket, dozing: snores(), sparks: sparks() };
}

// Little z's that float up while a pup sleeps.
function snores() {
  const map = stamp((c) => {
    c.font = 'bold 52px system-ui, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('z', 32, 34);
  });
  return group(...[0, 1, 2].map(() => new THREE.Sprite(new THREE.SpriteMaterial({ map, color: COLOR.dusk, transparent: true, depthWrite: false }))));
}
// A little white picture, tinted by whatever uses it.
function stamp(draw) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const c = canvas.getContext('2d');
  c.fillStyle = '#fff';
  draw(c);
  return new THREE.CanvasTexture(canvas);
}
// A soft round light, bright in the middle.
function glowMap() {
  return stamp((c) => {
    const fade = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    fade.addColorStop(0, '#fff');
    fade.addColorStop(1, '#000');
    c.fillStyle = fade;
    c.fillRect(0, 0, 64, 64);
  });
}
const LAMPS = ['nightlight', 'fireflies'];

// Hearts for a petted pup, stars for a night well slept.
function sparks() {
  const heart = stamp((c) => {
    c.moveTo(32, 56);
    c.bezierCurveTo(-14, 26, 14, -4, 32, 18);
    c.bezierCurveTo(50, -4, 78, 26, 32, 56);
    c.fill();
  });
  const star = stamp((c) => {
    for (let i = 0; i < 10; i++) c.lineTo(32 + Math.sin((i * Math.PI) / 5) * (i % 2 ? 13 : 28), 32 - Math.cos((i * Math.PI) / 5) * (i % 2 ? 13 : 28));
    c.fill();
  });
  const all = group(...Array.from({ length: 9 }, () => new THREE.Sprite(new THREE.SpriteMaterial({ map: heart, transparent: true, depthTest: false }))));
  all.visible = false;
  all.userData.dress = (cheering) => all.children.forEach((s, i) => {
    s.material.map = cheering ? star : heart;
    s.material.color.set(cheering ? (i % 2 ? COLOR.honey : COLOR.lemon) : (i % 2 ? COLOR.berry : COLOR.rose));
    s.visible = cheering || i < 5;
  });
  return all;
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
  } else if (id === 'heartquilt') {
    fill('#FFF9F0', 0, 0, 128, 128);
    fill(COLOR.lilac, 0, 0, 64, 64);
    fill(COLOR.rose, 64, 64, 64, 64);
    for (const [x, y, color] of [[32, 32, '#FFFFFF'], [96, 96, '#FFFFFF'], [96, 32, COLOR.berry], [32, 96, COLOR.violet]]) {
      c.fillStyle = color;
      c.beginPath();
      c.moveTo(x, y + 19);
      c.bezierCurveTo(x - 34, y - 4, x - 14, y - 26, x, y - 9);
      c.bezierCurveTo(x + 14, y - 26, x + 34, y - 4, x, y + 19);
      c.fill();
    }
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
  if (COVERS[id]) return COVERS[id]();
  if (id === 'plain') return mesh(blob(...size, 0.56), new THREE.MeshStandardMaterial({ color: COLOR.sky, roughness: 0.95, side: THREE.DoubleSide }), ...at);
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
  if (id === 'heartquilt') for (let i = 0; i < position.count; i++) position.setY(i, Math.max(position.getY(i), 0.04));
  const cover = mesh(geometry, fabric(id), ...at);
  if (id !== 'heartquilt') return cover;
  // A puffy frill all the way round the hem.
  const frill = Array.from({ length: 22 }, (_, i) => {
    const a = (i / 22) * Math.PI * 2;
    return mesh(blob(0.13, 0.1, 0.13), 'white', Math.sin(a) * size[0] * 1.02, 0.1, Math.cos(a) * size[2] * 1.02);
  });
  return group(cover, ...frill);
}

// Part of a blob's surface, measured as an angle away from an axis: a cap near 0, all of it at PI.
// Used for things that have to fit a head or hold a pup.
function onBlob([rx, ry, rz, p], axis, away, around) {
  const d = new THREE.Vector3(Math.sin(away) * Math.cos(around), Math.sin(away) * Math.sin(around), Math.cos(away))
    .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...axis).normalize()));
  return d.multiplyScalar((Math.abs(d.x / rx) ** p + Math.abs(d.y / ry) ** p + Math.abs(d.z / rz) ** p) ** (-1 / p));
}
function shell(size, axis, from, to) {
  const [rows, columns] = [24, 64];
  const points = [];
  const index = [];
  for (let i = 0; i <= rows; i++) {
    for (let j = 0; j <= columns; j++) points.push(...onBlob(size, axis, from + ((to - from) * i) / rows, (j / columns) * Math.PI * 2));
  }
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < columns; j++) {
      const a = i * (columns + 1) + j;
      const b = a + columns + 1;
      index.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}
const loop = (points, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, true), 96, r, 12, true);
const rim = (size, axis, away, r) => loop(Array.from({ length: 40 }, (_, i) => onBlob(size, axis, away, (i / 40) * Math.PI * 2)), r);
const grown = ([rx, ry, rz, p], by) => [rx + by, ry + by, rz + by, p];

// A soft pad lying on the front of a blob.
function pad(size, cx, cy, w, h, puff) {
  const points = [cx, cy, front(size, cx, cy) + puff];
  const index = [];
  const [rings, columns] = [10, 40];
  for (let i = 1; i <= rings; i++) {
    for (let j = 0; j < columns; j++) {
      const a = (j / columns) * Math.PI * 2;
      const x = cx + (w * i * Math.cos(a)) / rings;
      const y = cy + (h * i * Math.sin(a)) / rings;
      points.push(x, y, front(size, x, y) + puff * (1 - (i / rings) ** 4) - 0.005);
      const [here, next] = [(i - 1) * columns + 1 + j, (i - 1) * columns + 1 + ((j + 1) % columns)];
      if (i === 1) index.push(0, here, next);
      else index.push(here - columns, here, next, here - columns, next, next - columns);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

function heartShape(r) {
  const shape = new THREE.Shape();
  shape.moveTo(0, -r);
  shape.bezierCurveTo(-r * 1.8, r * 0.2, -r * 0.75, r * 1.4, 0, r * 0.5);
  shape.bezierCurveTo(r * 0.75, r * 1.4, r * 1.8, r * 0.2, 0, -r);
  return new THREE.ExtrudeGeometry(shape, { depth: r * 0.35, bevelSize: r * 0.12, bevelThickness: r * 0.12, bevelSegments: 3 });
}
// Little closed eyes, a w wide, for things that are asleep too.
const sleepyEyes = (x, y, z, apart, w, r = 0.014) => [-1, 1].map((side) =>
  line([-1, -0.5, 0, 0.5, 1].map((t) => [x + side * apart + t * w, y + t * t * w * 0.6, z]), r, ink2));

// Hats sit on the crown. Ones with userData.fitted are shaped around the head itself, and measured from its middle;
// userData.covers means there's no room underneath for a curl or a bow.
const fitted = (hat, covers = true) => Object.assign(hat, { userData: { ...hat.userData, fitted: true, covers } });
const HATS = {
  sleepmask() {
    const ring = Array.from({ length: 40 }, (_, i) => {
      const a = (i / 40) * Math.PI * 2;
      const [x, z] = [Math.sin(a), Math.cos(a)];
      const out = (Math.abs(x / HEAD[0]) ** HEAD[3] + Math.abs(z / HEAD[2]) ** HEAD[3]) ** (-1 / HEAD[3]);
      return new THREE.Vector3(x * out, -0.09, z * out);
    });
    const mask = group(soft(loop(ring, 0.035), COLOR.violet));
    for (const side of [-1, 1]) {
      mask.add(soft(pad(HEAD, side * 0.35, -0.11, 0.33, 0.19, 0.07), COLOR.lilac));
      const stitch = [-1, -0.5, 0, 0.5, 1].map((t) => [side * 0.36 + t * 0.15, -0.15 + t * t * 0.07]);
      const at = (x, y) => [x, y, front(HEAD, x, y) + 0.085];
      mask.add(line(stitch.map(([x, y]) => at(x, y)), 0.018, ink2));
      for (const t of [-0.8, 0, 0.8]) {
        const [x, y] = [side * 0.36 + t * 0.15, -0.15 + t * t * 0.07];
        mask.add(line([at(x, y), at(x + t * 0.03, y - 0.035), at(x + t * 0.06, y - 0.07)], 0.013, ink2));
      }
    }
    mask.add(soft(pad(HEAD, 0, -0.08, 0.12, 0.08, 0.065), COLOR.lilac));
    // Up on the forehead by day.
    mask.userData.wake = (awake) => { mask.rotation.x = awake ? -0.62 : 0; };
    return fitted(mask, false);
  },
  bearhood() {
    const size = grown(HEAD, 0.075);
    const axis = [0, -0.16, 1];
    const hood = group(soft(shell(size, axis, 0.98, Math.PI), COLOR.brown), soft(rim(size, axis, 0.98, 0.085), COLOR.toast));
    for (const side of [-1, 1]) {
      hood.add(soft(blob(0.27, 0.27, 0.13), COLOR.brown, side * 0.62, 0.8, -0.02, [0, 0, side * -0.3]),
        mesh(blob(0.16, 0.16, 0.05), flat(COLOR.toast), side * 0.62, 0.8, 0.1, [0, 0, side * -0.3]));
    }
    return fitted(hood);
  },
  beanie() {
    // A knitted strawberry that isn't quite ripe.
    const size = grown(HEAD, 0.07);
    const axis = [0, 1, -0.22];
    const hat = group(soft(shell(size, axis, 0, 1.13), COLOR.blush), soft(rim(size, axis, 1.13, 0.12), CREAM));
    for (let i = 0; i < 48; i++) { // ribs in the brim
      const a = (i / 48) * Math.PI * 2;
      const rib = [1.05, 1.13, 1.21].map((away, j) => onBlob(grown(size, j === 1 ? 0.125 : 0.085), axis, away, a).toArray());
      hat.add(line(rib, 0.012, flat('#E9D9C6')));
    }
    for (let i = 0; i < 26; i++) {
      const at = onBlob(grown(size, 0.005), axis, 0.36 + (i % 3) * 0.24, i * 2.4);
      const seed = mesh(blob(0.022, 0.045, 0.022), flat(COLOR.berry), ...at);
      seed.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(at.x, 0.9 - at.y, at.z).normalize());
      hat.add(seed);
    }
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      hat.add(soft(blob(0.11, 0.035, 0.24), COLOR.leaf, Math.sin(a) * 0.22, 0.87, -0.16 + Math.cos(a) * 0.22, [0.2, a, 0, 'YXZ']));
    }
    hat.add(soft(new THREE.CapsuleGeometry(0.045, 0.16, 8, 16), COLOR.leaf, 0.02, 1.02, -0.16, [0, 0, -0.25]));
    return fitted(hat);
  },
  daisychain() {
    // Picked in the garden: a loose chain that slips down over one ear, with a tail hanging.
    const size = grown(HEAD, 0.05);
    const axis = [0.3, 1, 0.12];
    const chain = group(mesh(rim(size, axis, 0.86, 0.022), flat(COLOR.leaf)));
    const daisy = (at, out, r) => {
      const flower = group(mesh(blob(0.07 * r, 0.07 * r, 0.05), flat(COLOR.lemon), 0, 0, 0.045));
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        flower.add(mesh(blob(0.045 * r, 0.1 * r, 0.025), flat(i % 2 ? COLOR.white : COLOR.blush), Math.sin(a) * 0.12 * r, Math.cos(a) * 0.12 * r, 0, [0, 0, -a]));
      }
      flower.add(mesh(new THREE.CircleGeometry(0.2 * r, 24), ink2, 0, 0, -0.03));
      flower.position.copy(at);
      flower.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), out.clone().normalize());
      chain.add(flower);
    };
    for (let i = 0; i < 13; i++) {
      const at = onBlob(grown(size, 0.04), axis, 0.86, (i / 13) * Math.PI * 2);
      daisy(at, at, i % 3 ? 0.85 : 1.1);
    }
    const tail = [[0.98, 0.32, 0.36], [1.12, 0.05, 0.42], [1.14, -0.25, 0.42], [1.1, -0.52, 0.42]];
    chain.add(line(tail, 0.018, flat(COLOR.leaf)));
    tail.slice(1).forEach((at, i) => daisy(new THREE.Vector3(...at), new THREE.Vector3(0.35, 0, 1), 0.85 - i * 0.12));
    return fitted(chain, false);
  },
  droopycap() {
    // Long enough to flop right down past the ear.
    const size = grown(HEAD, 0.06);
    const axis = [0, 1, -0.2];
    const stripe = (t) => (Math.floor(t * 7) % 2 ? 'violet' : 'lilac');
    const hat = group(soft(shell(size, axis, 0, 0.95), COLOR.lilac), soft(rim(size, axis, 0.95, 0.11), COLOR.white),
      taper([[0, 0.62, -0.15], [0.1, 1.05, -0.15], [0.62, 1.2, -0.05], [1.12, 0.85, 0.15], [1.36, 0.25, 0.32], [1.38, -0.2, 0.38]],
        (t) => 0.66 * (1 - t) ** 0.9 + 0.07, stripe));
    const puff = group(soft(blob(0.2, 0.2, 0.2), COLOR.lemon));
    for (let i = 0; i < 16; i++) {
      const y = 1 - (2 * (i + 0.5)) / 16;
      const r = Math.sqrt(1 - y * y);
      puff.add(mesh(blob(0.085, 0.085, 0.085), flat(i % 2 ? COLOR.lemon : COLOR.moon), Math.cos(i * 2.4) * r * 0.17, y * 0.17, Math.sin(i * 2.4) * r * 0.17));
    }
    puff.position.set(1.38, -0.36, 0.4);
    hat.add(puff);
    hat.userData.tick = (s) => { puff.rotation.z = Math.sin(s * 1.6) * 0.2; };
    return fitted(hat);
  },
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

// Things worn on the body, in the body's own coordinates.
const OUTFITS = {
  cloudpjs() {
    const size = grown(BODY, 0.035);
    const suit = group(soft(blob(...size), COLOR.sky, 0, BODY_Y, 0));
    for (const side of [-1, 1]) {
      suit.add(soft(blob(0.195, 0.23, 0.195), COLOR.sky, side * 0.53, 0.66, 0.07, [-0.2, 0, side * 0.5]),
        soft(blob(0.23, 0.13, 0.12, 2.4), COLOR.white, side * 0.17, 0.93, 0.36, [0.5, 0, side * -0.35]));
    }
    const clouds = [[-0.3, 0.68], [0.3, 0.62], [-0.16, 0.42], [0.2, 0.34], [-0.42, 0.4]];
    for (const back of [1, -1]) {
      for (const [x, y] of clouds) {
        const z = back * (front(size, x, y - BODY_Y) + 0.004);
        for (const [dx, dy, r] of [[-0.055, 0, 0.045], [0, 0.02, 0.06], [0.06, 0, 0.042]]) suit.add(mesh(blob(r, r * 0.85, 0.018), flat(COLOR.white), x + dx, y + dy, z));
      }
    }
    for (const y of [0.76, 0.6, 0.44]) suit.add(mesh(blob(0.032, 0.032, 0.02), flat(COLOR.lemon), 0.02, y, front(size, 0, y - BODY_Y) + 0.012));
    return suit;
  },
};
const NECKWEAR = {
  scarf() {
    // Two fat strands of wool twisted round each other.
    const strand = (turn) => loop(Array.from({ length: 80 }, (_, i) => {
      const a = (i / 80) * Math.PI * 2;
      const twist = a * 11 + turn;
      const r = 0.6 + Math.cos(twist) * 0.055;
      return new THREE.Vector3(Math.sin(a) * r, 0.88 + Math.sin(twist) * 0.055, Math.cos(a) * r * 0.9);
    }), 0.085);
    const scarf = group(soft(strand(0), COLOR.berry), soft(strand(Math.PI), COLOR.blush));
    for (let i = 0; i < 5; i++) {
      for (const side of [-1, 1]) {
        scarf.add(soft(blob(0.1, 0.075, 0.07), side > 0 ? COLOR.berry : COLOR.blush, 0.27 + side * 0.065, 0.76 - i * 0.1, 0.57 + i * 0.012, [0, 0, side * 0.6]));
      }
    }
    for (const x of [0.15, 0.23, 0.31, 0.39]) scarf.add(pill(0.02, 0.09, flat(COLOR.berry), x, 0.24, 0.62));
    return scarf;
  },
};
const FOOTWEAR = {
  slippers() {
    const pair = group();
    for (const side of [-1, 1]) {
      const slipper = group(soft(blob(0.29, 0.2, 0.38, 2.3), COLOR.blush), mesh(blob(0.05, 0.035, 0.03), flat(COLOR.berry), 0, 0.04, 0.375));
      for (const ear of [-1, 1]) {
        slipper.add(soft(blob(0.075, 0.2, 0.05), COLOR.blush, ear * 0.12, 0.27, 0.12, [-0.35, 0, ear * -0.25]),
          mesh(blob(0.035, 0.13, 0.02), flat(COLOR.rose), ear * 0.12, 0.28, 0.165, [-0.35, 0, ear * -0.25]),
          mesh(blob(0.022, 0.03, 0.02), ink2, ear * 0.11, 0.07, 0.345));
      }
      slipper.position.set(side * 0.32, 0.2, 0.3);
      slipper.rotation.y = side * 0.14;
      pair.add(slipper);
    }
    return pair;
  },
};
const BACKWEAR = {
  beepack() {
    const bee = group(soft(blob(0.46, 0.42, 0.4), COLOR.honey));
    for (const x of [-0.17, 0.12]) { // stripes run round it, like a real bee's
      const r = Math.sqrt(1 - (x / 0.46) ** 2);
      bee.add(mesh(blob(0.07, 0.42 * r + 0.012, 0.4 * r + 0.012, 3), flat(COLOR.dusk), x, 0, 0));
    }
    bee.add(soft(blob(0.27, 0.27, 0.26), COLOR.honey, 0.52, 0.12, 0), ...[-1, 1].flatMap((side) => [
      line([[0.6, 0.34, side * 0.08], [0.68, 0.5, side * 0.1], [0.78, 0.54, side * 0.12]], 0.018, ink2), ball(0.04, ink2, 0.79, 0.55, side * 0.12)]));
    bee.add(mesh(blob(0.03, 0.04, 0.02), ink2, 0.62, 0.15, -0.235), mesh(blob(0.05, 0.03, 0.02), blush, 0.5, 0.06, -0.255));
    const wings = [-1, 1].map((side) => soft(blob(0.17, 0.36, 0.04), '#F3FAFF', -0.06 + side * 0.13, 0.55, 0, [0, 0, side * -0.5]));
    bee.add(...wings);
    bee.position.set(-0.1, 0.62, -0.84);
    const pack = group(bee);
    for (const side of [-1, 1]) {
      pack.add(line([[side * 0.3, 0.88, -0.5], [side * 0.32, 1.02, 0], [side * 0.33, 0.85, 0.4], [side * 0.35, 0.6, 0.475], [side * 0.43, 0.38, 0.36], [side * 0.5, 0.34, -0.1]], 0.045, flat(COLOR.brown)));
    }
    pack.userData.tick = (s) => wings.forEach((wing, i) => { wing.rotation.z = (i ? -1 : 1) * (0.5 + Math.sin(s * 9) * 0.07); });
    return pack;
  },
  mothwings() {
    const moth = group();
    const halos = [];
    const sides = [-1, 1].map((side) => {
      const wing = group();
      const leaf = (w, h, x, y, lean, spot) => {
        const part = group(soft(blob(w, h, 0.045, 2.2), COLOR.wing));
        const inner = (shape, color, at, lift) => part.add(mesh(shape, flat(color), 0, at, lift));
        inner(blob(w * 0.82, h * 0.82, 0.03, 2.2), COLOR.lilac, 0, 0.022);
        inner(blob(w * 0.66, h * 0.66, 0.03, 2.2), COLOR.wing, 0, 0.03);
        inner(blob(spot, spot, 0.03), COLOR.violet, h * 0.22, 0.045);
        inner(blob(spot * 0.62, spot * 0.62, 0.03), COLOR.lemon, h * 0.22, 0.06);
        const halo = mesh(new THREE.CircleGeometry(spot * 1.5, 32), new THREE.MeshBasicMaterial({ color: COLOR.lemon, transparent: true, depthWrite: false }), 0, h * 0.22, 0.095);
        halo.castShadow = false;
        halos.push(halo);
        part.add(halo);
        part.position.set(side * x, y, 0);
        part.rotation.z = side * lean;
        wing.add(part);
      };
      leaf(0.46, 0.62, 0.95, 0.12, 2.0, 0.16);
      leaf(0.62, 0.98, 1.05, 0.95, -0.85, 0.21);
      wing.position.set(0, 0.55, -0.62);
      moth.add(wing);
      return wing;
    });
    moth.userData.tick = (s) => {
      sides.forEach((wing, i) => { wing.rotation.y = (i ? 1 : -1) * (0.12 + Math.sin(s * 1.5) * 0.1); });
      halos.forEach((halo) => { halo.material.opacity = 0.35 + Math.sin(s * 1.8) * 0.2; });
    };
    moth.userData.wide = true;
    return moth;
  },
};

// Covers that aren't just a cloth over the pup.
const COVERS = {
  toast() {
    const slice = (w, h, depth, color, z) => {
      const shape = new THREE.Shape();
      shape.moveTo(-w * 0.86, 0);
      shape.lineTo(w * 0.86, 0);
      shape.quadraticCurveTo(w * 0.94, 0, w * 0.94, h * 0.12);
      shape.lineTo(w * 0.9, h * 0.58);
      shape.bezierCurveTo(w * 1.14, h * 0.72, w * 1.02, h * 1.04, w * 0.6, h);
      shape.quadraticCurveTo(0, h * 0.93, -w * 0.6, h);
      shape.bezierCurveTo(-w * 1.02, h * 1.04, -w * 1.14, h * 0.72, -w * 0.9, h * 0.58);
      shape.lineTo(-w * 0.94, h * 0.12);
      shape.quadraticCurveTo(-w * 0.94, 0, -w * 0.86, 0);
      return soft(new THREE.ExtrudeGeometry(shape, { depth, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 4, curveSegments: 20 }), color, 0, 0, z);
    };
    // One slice in front to snuggle under, one behind to lean on, and butter for a pillow.
    const bread = group(slice(0.86, 0.92, 0.1, COLOR.brown, 0));
    const crumb = slice(0.72, 0.76, 0.05, COLOR.toast, 0.1);
    crumb.children.pop().geometry.dispose(); // only the crust gets an outline
    crumb.position.y = 0.08;
    const butter = soft(blob(0.21, 0.17, 0.05, 5), COLOR.lemon, 0.2, 0.55, 0.22, [0, 0, 0.3]);
    const melt = mesh(blob(0.31, 0.22, 0.02, 2.4), flat(COLOR.moon), 0.18, 0.49, 0.2);
    bread.add(crumb, melt, butter);
    bread.position.set(0, 0.02, 0.62);
    bread.rotation.x = -0.1;
    const back = slice(0.86, 0.92, 0.1, COLOR.brown, -0.78);
    const pillow = group(soft(blob(1.3, 0.98, 0.22, 6), COLOR.lemon), mesh(blob(1.05, 0.75, 0.05, 6), flat(COLOR.moon), 0, 0, 0.2));
    pillow.position.set(0, 1.72, -0.98);
    pillow.rotation.z = 0.1;
    return group(bread, back, pillow);
  },
  peapod() {
    const size = [1.62, 0.56, 0.72, 2];
    const hull = shell(size, [0, -1, 0], 0, 1.5);
    const pod = group(soft(hull, COLOR.pod), mesh(hull.clone(), new THREE.MeshBasicMaterial({ color: COLOR.pea, side: THREE.BackSide })),
      soft(rim(size, [0, -1, 0], 1.5, 0.055), COLOR.pod));
    pod.children[1].scale.setScalar(0.985);
    for (const [x, r] of [[-0.98, 0.33], [0.98, 0.33], [-1.36, 0.17], [1.36, 0.17]]) {
      const pea = group(soft(blob(r, r, r), COLOR.pea));
      if (r > 0.2) pea.add(...sleepyEyes(0, 0.08, r * 0.95, 0.1, 0.045), ...[-1, 1].map((side) => mesh(blob(0.045, 0.028, 0.02), blush, side * 0.18, 0.02, r * 0.83)));
      pea.position.set(x, r > 0.2 ? 0.08 : 0.06, 0.12);
      pod.add(pea);
    }
    // A stalk with a curl at one end, a point at the other.
    pod.add(soft(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-1.6, 0, 0], [-1.8, 0.12, 0], [-1.86, 0.32, 0], [-1.72, 0.38, 0]].map((p) => new THREE.Vector3(...p))), 20, 0.05, 10), COLOR.pod),
      soft(blob(0.15, 0.07, 0.07), COLOR.pod, 1.68, 0.05, 0, [0, 0, 0.5]));
    pod.position.y = 0.6;
    const bag = group(pod);
    bag.userData.wide = true;
    return bag;
  },
};

// Each bed says how high it lifts the pup. One that rocks takes the pup with it.
const BEDS = {
  // For a pup that's tucked in and hasn't earned a bed yet.
  cushion() {
    return { bed: group(soft(blob(1.3, 0.24, 1.05, 2.8), COLOR.lilac, 0, 0.24, 0), mesh(blob(1.02, 0.08, 0.8, 2.6), flat(COLOR.pale), 0, 0.45, 0)), lift: 0.36 };
  },
  teaparty() {
    const lathe = (points, material, y = 0) => mesh(new THREE.LatheGeometry(new THREE.SplineCurve(points.map((p) => new THREE.Vector2(...p))).getPoints(60), 72), material, 0, y, -0.1);
    const china = new THREE.MeshStandardMaterial({ color: '#FFF1F3', roughness: 0.35, side: THREE.DoubleSide });
    const gold = new THREE.MeshStandardMaterial({ color: COLOR.honey, roughness: 0.4 });
    const ring = (r, y) => mesh(new THREE.TorusGeometry(r, 0.045, 10, 72), gold, 0, y, -0.1, [Math.PI / 2, 0, 0]);
    const bed = group(lathe([[0.02, 0.06], [1.2, 0.06], [1.6, 0.1], [2.1, 0.24], [2.4, 0.34], [2.42, 0.29], [2.1, 0.16], [1.5, 0.02], [0.02, 0.02]], china), ring(2.41, 0.32),
      lathe([[0.02, 0.34], [0.8, 0.36], [1.3, 0.52], [1.58, 0.82], [1.7, 1.12], [1.76, 1.1], [1.64, 0.78], [1.36, 0.42], [0.9, 0.22], [0.85, 0.08]], china), ring(1.73, 1.12));
    const handle = line([[1.6, 0.98, -0.1], [2.0, 1.1, -0.1], [2.22, 0.85, -0.1], [2.0, 0.58, -0.1], [1.52, 0.6, -0.1]], 0.085, gold);
    bed.add(handle);
    for (let i = 0; i < 9; i++) { // painted roses
      const a = (i / 9) * Math.PI * 2 + 0.17;
      const rose = group(mesh(blob(0.17, 0.16, 0.04), 'rose'), mesh(blob(0.11, 0.1, 0.05), 'blush', 0.01, 0.01, 0.012), mesh(blob(0.05, 0.045, 0.05), 'berry', 0.01, 0.01, 0.03),
        ...[-1, 1].map((side) => mesh(blob(0.11, 0.05, 0.03), 'leaf', side * 0.2, -0.08, -0.005, [0, 0, side * 0.5])));
      rose.position.set(Math.sin(a) * 1.625, 0.78, -0.1 + Math.cos(a) * 1.625);
      rose.rotation.set(0.42, a, 0, 'YXZ');
      bed.add(rose);
    }
    // A biscuit and a spoon on the saucer.
    const biscuit = group(mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.1, 32), 'toast'), ...[[0, 0], [0.15, 0.08], [-0.12, 0.13], [0.03, -0.17], [-0.17, -0.07]].map(([x, z]) => ball(0.035, 'brown', x, 0.05, z)));
    biscuit.position.set(-1.45, 0.34, 1.32);
    biscuit.rotation.set(0.25, 0, 0.2);
    const spoon = group(mesh(blob(0.17, 0.035, 0.12), gold), pill(0.028, 0.75, gold, 0.5, 0.02, 0, [0, 0, Math.PI / 2]));
    spoon.position.set(-0.35, 0.33, 1.92);
    spoon.rotation.y = 0.12;
    bed.add(biscuit, spoon);
    return { bed, lift: 0.5, shelf: 0.27 };
  },
  rockingmoon() {
    // A moon standing up, curled round the pup, on a pair of wooden rockers.
    const [cx, cy, outer] = [0, 2.08, 1.95];
    const [ix, iy, inner] = [0.32, 2.42, 1.62];
    const gap = Math.hypot(ix - cx, iy - cy);
    const towards = Math.atan2(iy - cy, ix - cx);
    const half = Math.acos((gap * gap + outer * outer - inner * inner) / (2 * gap * outer));
    const inside = Math.PI - Math.acos((gap * gap + inner * inner - outer * outer) / (2 * gap * inner));
    const crescent = new THREE.Shape();
    crescent.absarc(cx, cy, outer, towards + half, towards - half + Math.PI * 2, false);
    crescent.absarc(ix, iy, inner, towards - inside + Math.PI * 2, towards + inside, true);
    const bed = group(mesh(new THREE.ExtrudeGeometry(crescent, { depth: 0.9, bevelSize: 0.08, bevelThickness: 0.14, bevelSegments: 8, curveSegments: 64 }), 'night', 0, 0, -0.6));
    for (const [x, y, r] of [[-1.55, 2.5, 0.12], [-1.62, 1.7, 0.09], [-1.2, 0.98, 0.14], [-0.55, 0.45, 0.1], [0.35, 0.42, 0.12], [1.15, 0.78, 0.09]]) {
      const star = mesh(starShape(r), glow('lemon', 0.35), x, y, 0.44);
      star.rotation.z = x;
      bed.add(star);
    }
    bed.add(mesh(blob(0.85, 0.2, 0.55, 2.6), 'blush', 0.05, 0.86, 0)); // a cushion to sit on
    const tip = towards + half;
    bed.add(ball(0.17, 'lemon', cx + Math.cos(tip) * outer, cy + Math.sin(tip) * outer - 0.03, -0.15));
    for (const z of [-0.75, 0.55]) {
      bed.add(line([-1.7, -1, 0, 1, 1.7].map((x) => [x, 0.08 + (x / 1.7) ** 2 * 0.24, z]), 0.075, 'brown'));
      for (const side of [-1, 1]) bed.add(line([[side * 0.95, 0.15, z], [side * 0.85, 0.4, z * 0.8], [side * 0.72, 0.62, z * 0.5]], 0.06, 'brown'));
    }
    return { bed, lift: 1.0, rocks: true };
  },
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

const glow = (name, strength = 0.7) => new THREE.MeshStandardMaterial({ color: COLOR[name], emissive: COLOR[name], emissiveIntensity: strength, roughness: 0.6 });
function starShape(r) {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5;
    shape[i ? 'lineTo' : 'moveTo'](Math.sin(a) * (i % 2 ? r * 0.45 : r), Math.cos(a) * (i % 2 ? r * 0.45 : r));
  }
  return new THREE.ExtrudeGeometry(shape, { depth: r * 0.3, bevelSize: r * 0.08, bevelThickness: r * 0.08, bevelSegments: 2 });
}
// A droopy string pinned up out of sight at both ends, with a few points along it to hang things from.
function swag(width, low, back) {
  const curve = new THREE.CatmullRomCurve3([[-width - 0.9, 4.4, back], [-width, 3.3, back], [0, low, back], [width, 3.3, back], [width + 0.9, 4.4, back]]
    .map((p) => new THREE.Vector3(...p)));
  const string = mesh(new THREE.TubeGeometry(curve, 80, 0.012, 6), 'dusk');
  return { string, along: (n) => Array.from({ length: n }, (_, i) => curve.getPointAt(0.22 + (0.56 * i) / (n - 1))) };
}

// Things that stand beside the pup on the ground, about knee high.
const BEDSIDE = {
  books() {
    const stack = group();
    [['violet', 0.68, 0.13, 0.12], ['mint', 0.6, 0.11, -0.2], ['berry', 0.63, 0.14, 0.08], ['sky', 0.5, 0.1, -0.12]].reduce((y, [color, w, h, turn]) => {
      const book = group(mesh(blob(w / 2, h / 2, 0.23, 12), color), mesh(new THREE.BoxGeometry(w * 0.94, h * 0.62, 0.45), 'cream', 0.035, 0, 0.012));
      book.position.set(0, y + h / 2, 0);
      book.rotation.y = turn;
      stack.add(book);
      return y + h;
    }, 0);
    const glasses = group(...[-1, 1].flatMap((side) => [
      mesh(new THREE.TorusGeometry(0.085, 0.016, 10, 32), 'dusk', side * 0.115, 0, 0),
      line([[side * 0.2, 0.02, 0], [side * 0.21, 0.02, -0.12], [side * 0.2, -0.03, -0.26]], 0.013, 'dusk')]),
    line([[-0.035, 0.02, 0], [0, 0.04, 0], [0.035, 0.02, 0]], 0.014, 'dusk'));
    glasses.position.set(0, 0.575, 0.14);
    glasses.rotation.set(-0.12, -0.12, 0);
    stack.add(glasses);
    return stack;
  },
  snail() {
    const foot = group(soft(blob(0.4, 0.1, 0.17, 2.6), COLOR.moon, 0, 0.11, 0), soft(blob(0.17, 0.2, 0.16), COLOR.moon, 0.32, 0.27, 0.02));
    for (const side of [-1, 1]) {
      foot.add(line([[0.32 + side * 0.06, 0.42, 0.02], [0.34 + side * 0.1, 0.56, 0.02]], 0.022, flat(COLOR.lemon)), ball(0.042, flat(COLOR.lemon), 0.34 + side * 0.1, 0.58, 0.02));
    }
    foot.add(...sleepyEyes(0.34, 0.27, 0.185, 0.06, 0.032, 0.011), ...[-1, 1].map((side) => mesh(blob(0.032, 0.02, 0.015), blush, 0.34 + side * 0.1, 0.21, 0.16)));
    const home = group(soft(blob(0.32, 0.32, 0.17), COLOR.rose));
    const swirl = Array.from({ length: 34 }, (_, i) => {
      const a = i * 0.4;
      const r = 0.02 + i * 0.0074;
      const [x, y] = [Math.cos(a) * r, Math.sin(a) * r];
      return [x, y, front([0.32, 0.32, 0.17, 2], x, y) + 0.012];
    });
    home.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(swirl.map((p) => new THREE.Vector3(...p))), 120, 0.024, 8), flat(CREAM)));
    home.position.set(-0.1, 0.42, 0);
    const snail = group(foot, home);
    snail.userData.tick = (s) => { home.scale.setScalar(1 + Math.sin(s * 1.6) * 0.018); };
    return snail;
  },
  fireflies() {
    const glass = new THREE.MeshStandardMaterial({ color: '#9CC4E8', transparent: true, opacity: 0.5, roughness: 0.1, depthWrite: false });
    const jar = group(...[[0.09, 0.35], [-0.1, 0.22], [0.02, 0.5], [-0.08, 0.42], [0.1, 0.16]].map(([x, y]) => {
      const fly = group(ball(0.035, glow('lemon', 1), 0, 0, 0), mesh(blob(0.085, 0.085, 0.085), new THREE.MeshBasicMaterial({ color: COLOR.honey, transparent: true, depthWrite: false })));
      fly.children[1].castShadow = false;
      fly.position.set(x, y, 0);
      return fly;
    }));
    const flies = [...jar.children];
    const homes = flies.map((fly) => fly.position.clone());
    jar.add(...[-0.05, 0.03, 0.1].map((x, i) => line([[x, 0.03, 0.02], [x + 0.03, 0.14, 0.03], [x + (i - 1) * 0.06, 0.24, 0.02]], 0.012, 'leaf')),
      mesh(blob(0.26, 0.31, 0.26, 3.4), glass, 0, 0.32, 0), mesh(new THREE.TorusGeometry(0.2, 0.025, 10, 32), 'white', 0, 0.6, 0, [Math.PI / 2, 0, 0]),
      mesh(blob(0.23, 0.06, 0.23, 4), 'berry', 0, 0.68, 0), mesh(new THREE.TorusGeometry(0.21, 0.02, 8, 32), 'cream', 0, 0.63, 0, [Math.PI / 2, 0, 0]));
    jar.userData.tick = (s) => flies.forEach((fly, i) => {
      fly.position.set(homes[i].x + Math.sin(s * 0.7 + i * 2) * 0.05, homes[i].y + Math.sin(s * 0.9 + i * 1.3) * 0.05, Math.cos(s * 0.6 + i * 2.1) * 0.09);
      fly.children[1].material.opacity = 0.25 + 0.4 * Math.sin(s * 1.4 + i * 1.9) ** 2;
    });
    return jar;
  },
  nightlight() {
    const cap = mesh(blob(0.34, 0.26, 0.34, 2.2, 0.52), glow('berry', 0.35), 0, 0.36, 0);
    const lamp = group(pill(0.11, 0.2, 'cream', 0, 0.2, 0), cap);
    [[0.15, 0.5, 0.18], [-0.12, 0.55, 0.2], [0.02, 0.6, -0.2], [-0.24, 0.44, -0.04]].forEach(([x, y, z]) => lamp.add(ball(0.05, glow('white', 0.4), x, y, z)));
    lamp.userData.tick = (s) => { cap.material.emissiveIntensity = 0.35 + Math.sin(s * 1.2) * 0.1; };
    return lamp;
  },
  milk() {
    const cup = new THREE.MeshStandardMaterial({ color: COLOR.sky, roughness: 0.35 });
    const steam = [-0.06, 0.08].map((x) => line([0, 0.1, 0.2, 0.3].map((y, i) => [x + (i % 2 ? 0.05 : -0.05), 0.5 + y, 0]), 0.022,
      new THREE.MeshStandardMaterial({ color: COLOR.white, transparent: true, opacity: 0.7 })));
    const mug = group(mesh(new THREE.CylinderGeometry(0.2, 0.18, 0.4, 32), cup, 0, 0.2, 0),
      mesh(new THREE.CircleGeometry(0.18, 32), 'cream', 0, 0.37, 0, [-Math.PI / 2, 0, 0]),
      mesh(new THREE.TorusGeometry(0.1, 0.035, 10, 24, Math.PI), cup, 0.2, 0.2, 0, [0, 0, -Math.PI / 2]), ...steam);
    mug.userData.tick = (s) => steam.forEach((wisp, i) => { wisp.position.y = ((s * 0.15 + i * 0.5) % 1) * 0.12; });
    return mug;
  },
  lavender() {
    const pot = group(mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.34, 28), 'crust', 0, 0.17, 0), mesh(new THREE.TorusGeometry(0.22, 0.05, 10, 28), 'blush', 0, 0.34, 0, [Math.PI / 2, 0, 0]));
    for (const [lean, turn] of [[0, 0], [0.3, 0.4], [0.32, 2.4], [0.28, 4.3]]) {
      const sprig = group(pill(0.015, 0.5, 'leaf', 0, 0.25, 0));
      for (let i = 0; i < 6; i++) sprig.add(mesh(blob(0.045, 0.06, 0.045), 'violet', (i % 2 ? 0.03 : -0.03), 0.38 + i * 0.07, 0));
      sprig.position.y = 0.3;
      sprig.rotation.set(lean, turn, 0, 'YXZ');
      pot.add(sprig);
    }
    pot.userData.tick = (s) => pot.children.slice(2).forEach((sprig, i) => { sprig.rotation.z = Math.sin(s * 0.9 + i) * 0.04; });
    return pot;
  },
};

// Things that hang above and behind the pup.
const OVERHEAD = {
  raincloud() {
    const cloud = group(...[[0, 0, 0.42, 0.3], [-0.45, -0.06, 0.32, 0.23], [0.46, -0.05, 0.34, 0.25], [-0.2, 0.2, 0.32, 0.27], [0.23, 0.23, 0.35, 0.3]].map(([x, y, w, h]) =>
      mesh(blob(w, h, 0.25), flat('#FBFDFF'), x, y, 0)));
    // One outline round the lot: every puff's rim sits behind all the puffs.
    for (const puff of [...cloud.children]) {
      const back = mesh(puff.geometry.clone(), ink2, puff.position.x, puff.position.y, -0.06);
      const { x: w, y: h } = new THREE.Box3().setFromObject(puff).getSize(new THREE.Vector3());
      back.scale.set(1 + 0.08 / w, 1 + 0.08 / h, 0.1);
      cloud.add(back);
    }
    cloud.add(...sleepyEyes(0, -0.02, 0.27, 0.16, 0.06, 0.016), ...[-1, 1].map((side) => mesh(blob(0.07, 0.04, 0.02), blush, side * 0.31, -0.08, 0.24)));
    cloud.position.set(0, 3.5, -0.35);
    const drops = Array.from({ length: 8 }, (_, i) => {
      const heart = mesh(heartShape(0.085), flat([COLOR.berry, COLOR.rose, COLOR.violet][i % 3]), 0, 0, 0);
      heart.geometry.center();
      return heart;
    });
    const rain = group(cloud, line([[-0.35, 3.75, -0.35], [-0.35, 5.2, -0.35]], 0.01, 'dusk'), line([[0.35, 3.75, -0.35], [0.35, 5.2, -0.35]], 0.01, 'dusk'), ...drops);
    rain.userData.tick = (s) => {
      cloud.position.y = 3.5 + Math.sin(s * 0.9) * 0.03;
      drops.forEach((heart, i) => { // they fan out as they fall, to land either side of the pup
        const t = (s * 0.16 + i * 0.381) % 1;
        const side = i % 2 ? 1 : -1;
        heart.position.set(side * (0.25 + (i % 4) * 0.1 + t ** 0.6 * 1.05), 3.25 - t * 1.9, 0.1 + t * 0.4);
        heart.rotation.z = Math.sin(s * 1.5 + i) * 0.25;
        heart.scale.setScalar(Math.min(1, t * 8, (1 - t) * 5) || 0.001);
      });
    };
    rain.userData.tick(0);
    return rain;
  },
  planets() {
    const crescent = new THREE.Shape();
    crescent.absarc(0, 0, 0.38, Math.PI * 0.28, Math.PI * 1.72, false);
    crescent.absarc(0.2, 0, 0.314, Math.PI * 1.65, Math.PI * 0.35, true);
    const moon = mesh(new THREE.ExtrudeGeometry(crescent, { depth: 0.05, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2, curveSegments: 32 }), 'moon');
    // Paper balls, folded in slices like a lantern.
    const paper = (r, color, trim) => {
      const planet = group(ball(r, color));
      for (let i = 0; i < 6; i++) planet.add(mesh(new THREE.TorusGeometry(r * 1.005, 0.008, 6, 40), trim, 0, 0, 0, [0, (i / 6) * Math.PI, 0]));
      return planet;
    };
    const ringed = paper(0.24, 'rose', 'crust');
    const hoop = mesh(new THREE.TorusGeometry(0.37, 0.035, 8, 48), 'lemon', 0, 0, 0, [Math.PI / 2 - 0.35, 0.25, 0]);
    hoop.scale.z = 0.4;
    ringed.add(hoop);
    const hung = [[-1.45, 3.1, ringed], [-0.55, 3.55, paper(0.15, 'mint', 'leaf')], [0.25, 3.35, moon], [1.05, 3.6, paper(0.13, 'lemon', 'moon')], [1.5, 3.05, paper(0.2, 'violet', 'lilac')]]
      .map(([x, y, thing], i) => {
        thing.position.y = y - 5.2;
        const thread = group(line([[0, 0, 0], [0, y - 5.0, 0]], 0.009, 'dusk'), thing);
        thread.position.set(x, 5.2, -0.6 + (i % 2) * 0.25);
        return thread;
      });
    const sky = group(...hung);
    sky.userData.tick = (s) => hung.forEach((thread, i) => {
      thread.rotation.z = Math.sin(s * 0.7 + i * 1.4) * 0.025;
      thread.children[1].rotation.y = i === 2 ? Math.sin(s * 0.5) * 0.5 : s * 0.3 + i;
    });
    return sky;
  },
  garland() {
    const { string, along } = swag(1.7, 2.75, -1);
    const stars = along(5).map((p, i) => {
      const star = mesh(starShape(0.17), 'lemon', p.x, p.y - 0.22, p.z);
      star.geometry.center();
      return group(line([[p.x, p.y, p.z], [p.x, p.y - 0.12, p.z]], 0.008, 'dusk'), star);
    });
    const hung = group(string, ...stars);
    hung.userData.tick = (s) => stars.forEach((star, i) => { star.children[1].rotation.y = Math.sin(s * 0.8 + i * 1.3) * 0.5; });
    return hung;
  },
  mobile() {
    const arms = group(pill(0.02, 1.5, 'dusk', 0, 0, 0, [0, 0, Math.PI / 2]));
    const hang = (x, z, drop, thing) => {
      arms.add(line([[x, 0, z], [x, -drop, z]], 0.008, 'dusk'));
      thing.position.set(x, -drop - 0.12, z);
      arms.add(thing);
    };
    const cloud = () => group(mesh(blob(0.22, 0.12, 0.12), 'white'), ball(0.12, 'white', -0.08, 0.07, 0), ball(0.09, 'white', 0.09, 0.06, 0));
    const moon = new THREE.Shape();
    moon.absarc(0, 0, 0.18, Math.PI * 0.35, Math.PI * 1.65, false);
    moon.absarc(0.1, 0, 0.14, Math.PI * 1.45, Math.PI * 0.55, true);
    hang(-0.75, 0, 0.35, cloud());
    hang(0.75, 0, 0.35, cloud());
    hang(0, 0, 0.55, mesh(new THREE.ExtrudeGeometry(moon, { depth: 0.06, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 }), glow('lemon', 0.3)));
    arms.position.set(0, 3.85, -0.2);
    const mobile = group(line([[0, 3.85, -0.2], [0, 5, -0.2]], 0.01, 'dusk'), arms);
    mobile.userData.tick = (s) => { arms.rotation.y = s * 0.25; };
    return mobile;
  },
  fairylights() {
    const { string, along } = swag(1.8, 2.85, -0.9);
    const hues = ['lemon', 'berry', 'mint', 'sky'];
    const bulbs = along(9).map((p, i) => mesh(blob(0.075, 0.11, 0.075), glow(hues[i % 4], 0.8), p.x, p.y - 0.08, p.z));
    const lights = group(string, ...bulbs);
    lights.userData.tick = (s) => bulbs.forEach((bulb, i) => { bulb.material.emissiveIntensity = 0.5 + 0.5 * Math.sin(s * 2 + i * 1.7) ** 2; });
    return lights;
  },
};

const WORN = { neck: NECKWEAR, outfit: OUTFITS, back: BACKWEAR, feet: FOOTWEAR };

function discard(object) {
  object.traverse((node) => node.geometry?.dispose());
  object.removeFromParent();
}

// One pup on its own see-through canvas. Drag to turn it, tap to pet it.
export async function makeStage(kind) {
  const pup = build(kind);
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  const canvas = renderer.domElement;
  canvas.className = 'stage';
  canvas.setAttribute('role', 'button');
  canvas.tabIndex = 0;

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

  const animal = group(pup.body, pup.head);
  pup.dozing.position.copy(pup.crown).add(pup.head.position).add(new THREE.Vector3(1.05, -0.1, 0.4));
  pup.sparks.position.set(0, pup.head.position.y + 0.9, 0.9);
  animal.add(pup.dozing, pup.sparks);
  const cradle = group(animal); // the pup and its bed, which may rock together
  const turntable = group(cradle);
  turntable.rotation.y = pup.turn;
  scene.add(turntable);
  const headY = pup.head.position.y;
  // Lights off: a sheet of dusk multiplied over whatever has been drawn, leaving the see-through parts alone.
  // Lamps are drawn after it, so they stay bright, and the ones that shine warm the pup beside them.
  const sheet = (color, blending) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshBasicMaterial({ color, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, ...blending }));
    m.visible = false;
    camera.add(m);
    return m;
  };
  scene.add(camera);
  const dusk = sheet('#CFCDF1', { blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  dusk.position.z = -3;
  dusk.renderOrder = 500;
  const lamplight = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap(), color: '#7A5426', transparent: true, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }));
  lamplight.renderOrder = 501;
  lamplight.visible = false;
  scene.add(lamplight);
  pup.dozing.children.concat(pup.sparks.children).forEach((s) => { s.renderOrder = 510; });
  let settle = null; // when it was tucked in, while it settles down
  const worn = {};
  let asleep = true;
  let tucked = false; // put to bed with Goodnight, rather than just not up yet
  let drowsy = false; // up, but short of sleep
  let lift = 0; // how high the bed holds the pup
  let joy = null; // { from, long, cheering } while it's being petted or celebrating
  let guide = null; // gives how full a breath is, 0 to 1, while someone breathes along
  let last = 0;

  function draw(ms = last) {
    // A sleeping pup hardly moves, so draw it less often and spare the battery.
    if (asleep && !joy && !guide && settle === null && ms > last && ms - last < 40) return;
    last = ms;
    const s = ms / 1000;
    const breath = asleep ? Math.sin(s * 1.6) : 0;
    const full = guide ? guide() : 0;
    // Being tucked in: a big yawn, then the blanket comes up and the head goes down.
    const settled = settle === null || calm.matches ? 1 : Math.min(1, (performance.now() - settle) / 3400);
    if (settled === 1) settle = null;
    const ease = (n) => { const c = Math.min(1, Math.max(0, n)); return c * c * (3 - 2 * c); };
    const cosy = tucked ? ease((settled - 0.4) / 0.6) : 0;
    const nodding = settled < 0.4 ? Math.sin((settled / 0.4) * Math.PI) : 0;
    if (worn.cover) worn.cover.object.scale.y = tucked ? 0.05 + cosy * 0.95 : 1;
    pup.body.scale.set(1 + full * 0.1, 1 + breath * 0.015 + full * 0.1, 1 + full * 0.1);
    pup.head.position.y = headY + breath * 0.012 + full * 0.13 - cosy * 0.05;
    const t = joy ? Math.min(1, (performance.now() - joy.from) / joy.long) : 1;
    const moving = joy && !calm.matches ? 1 - t : 0;
    const yawning = nodding || (!asleep && drowsy && !joy && s % 11 > 9 ? Math.sin((((s % 11) - 9) / 2) * Math.PI) : 0);
    pup.head.rotation.set(yawning ? yawning * -0.12 : asleep ? 0.05 + cosy * 0.1 : 0, asleep || calm.matches ? 0 : Math.sin(s * 0.45) * 0.14, asleep ? cosy * 0.17 : Math.sin(s * 1.3) * 0.05 + Math.sin(t * 28) * 0.07 * moving);
    pup.ears.forEach((ear, i) => {
      const side = i ? 1 : -1;
      ear.rotation.z = ear.userData.rest + side * ((asleep ? 0 : Math.sin(s * 1.3) * 0.025) + Math.abs(Math.sin(t * 16)) * 0.22 * moving);
    });
    animal.position.y = lift + (asleep ? 0 : Math.abs(Math.sin(t * Math.PI * (joy?.cheering ? 4 : 2))) * (joy?.cheering ? 0.45 : 0.2) * moving);
    const glad = Boolean(joy);
    pup.looks.happy.visible = glad && !asleep;
    pup.looks.asleep.visible = asleep || (!glad && yawning > 0.25);
    pup.looks.awake.visible = !pup.looks.happy.visible && !pup.looks.asleep.visible;
    pup.looks.yawn.visible = yawning > 0.25;
    pup.looks.lips.visible = !pup.looks.yawn.visible;
    pup.looks.awake.scale.y = !asleep && s % 4 > 3.88 ? 0.1 : 1; // blink
    pup.sparks.visible = glad;
    if (glad) {
      pup.sparks.children.forEach((spark, i) => {
        const go = Math.min(1, Math.max(0, t * 1.5 - i * 0.05));
        const out = ((i * 0.618) % 1) * 2 - 1;
        spark.position.set(out * (joy.cheering ? 0.6 + go * 1.1 : 0.9 + go * 0.2), go * (joy.cheering ? 1.5 : 1.2) - (joy.cheering ? go * go * 0.7 : 0), 0);
        spark.scale.setScalar((joy.cheering ? 0.32 : 0.26) * (0.6 + go * 0.4));
        spark.material.opacity = Math.sin(Math.PI * go);
      });
    }
    pup.dozing.children.forEach((z, i) => { // each z drifts up and fades, one after another
      const up = (s / 3 + i / 3) % 1;
      z.position.set(up * 0.35, up * 0.9, 0);
      z.scale.setScalar(0.18 + up * 0.2);
      z.material.opacity = Math.sin(Math.PI * up);
    });
    for (const { object } of Object.values(worn)) object.userData.tick?.(s);
    cradle.rotation.z = worn.bed?.rocks ? Math.sin(s * 1.1) * 0.05 : 0;
    renderer.render(scene, camera);
  }
  const still = () => draw();
  // For someone who asked for less movement, the face changes and nothing hops.
  function enjoy(cheering) {
    if (joy?.cheering && !cheering) return;
    pup.sparks.userData.dress(cheering);
    const mine = (joy = { from: performance.now(), long: cheering ? 2400 : 1500, cheering });
    setTimeout(() => {
      if (joy !== mine) return;
      joy = null;
      still();
    }, mine.long);
    still();
  }
  let night = false;
  // Things that glow are drawn over the dusk. A lamp beside the pup, or lights above it, also shine on it.
  function light() {
    dusk.visible = night;
    for (const { object } of Object.values(worn)) {
      object.traverse(({ material }) => { if (material?.emissive?.getHex()) material.transparent = true; });
      object.traverse((part) => { if (part.material?.emissive?.getHex()) part.renderOrder = 502; });
    }
    const beside = LAMPS.includes(worn.bedside?.id);
    const above = worn.overhead?.id === 'fairylights';
    lamplight.visible = night && (beside || above);
    lamplight.scale.setScalar(above ? 6.5 : 5.5);
    if (above) lamplight.position.set(0, lift + 2.6, 1);
    else if (beside) lamplight.position.copy(worn.bedside.object.position).add(new THREE.Vector3(0, 0.45, 0.3));
  }
  const wide = () => Object.values(worn).some(({ object }) => object.userData.wide);
  // Step back far enough to fit whatever the pup is wearing.
  function frame() {
    const top = lift + (worn.overhead && worn.hat && !worn.hat.object.userData.fitted ? 4.5 : worn.overhead ? 3.9 : worn.hat ? 3.85 : 2.8);
    const middle = top / 2 - 0.1;
    const distance = Math.max(top * 2.35, worn.bed && worn.bed.id !== 'cushion' ? 11.6 : wide() ? 10 : 8.6);
    camera.position.set(0, middle + distance * 0.17, distance);
    camera.lookAt(0, middle, 0);
  }
  let known = false; // drawn at least once, so a change can be acted out
  let onScreen = false;
  const animate = () => renderer.setAnimationLoop(onScreen && (!calm.matches || guide) ? draw : null);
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

  let dragged = 0;
  const pet = () => {
    enjoy(false);
    navigator.vibrate?.(12);
  };
  canvas.addEventListener('pointerdown', (e) => {
    dragged = 0;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointerup', () => { if (dragged < 8) pet(); });
  canvas.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    pet();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!canvas.hasPointerCapture(e.pointerId)) return;
    dragged += Math.abs(e.movementX) + Math.abs(e.movementY);
    turntable.rotation.y += e.movementX * 0.012;
    still();
  });

  return {
    canvas,
    cheer: () => enjoy(true),
    breathe(level) {
      guide = level;
      animate();
      still();
    },
    // Indoors with the lights off: pale z's, and a deeper shadow. style.css dims the pup itself.
    dim(dark) {
      pup.dozing.children.forEach((z) => z.material.color.set(dark ? COLOR.pale : COLOR.dusk));
      ground.material.opacity = dark ? 0.3 : 0.16;
      night = dark;
      light();
      still();
    },
    update({ awake, tucked: bedded, tired, hat, neck, outfit, back, feet, blanket: cover, bed, bedside, overhead, label }) {
      canvas.setAttribute('aria-label', label);
      if (bedded && !tucked && known) settle = performance.now();
      known = true;
      tucked = Boolean(bedded);
      // Everyone gets a cushion and a blanket at bedtime.
      if (tucked) { cover ??= 'plain'; bed ??= 'cushion'; }
      asleep = !awake;
      drowsy = Boolean(tired);
      pup.dozing.visible = !awake;
      const next = { hat, neck, outfit, back, feet, cover, bed, bedside, overhead };
      for (const [slot, id] of Object.entries(next)) {
        if (worn[slot]?.id === id) continue;
        if (worn[slot]) discard(worn[slot].object);
        delete worn[slot];
        if (slot === 'bed') lift = 0;
        if (!id) continue;
        let object;
        let rocks = false;
        try {
          if (slot === 'hat') {
            object = HATS[id]();
            if (object.userData.fitted) object.position.y = HEAD_Y - headY;
            else {
              object.position.add(pup.crown);
              object.scale.setScalar(pup.hatSize);
            }
            pup.head.add(object);
          } else if (slot in WORN) {
            object = WORN[slot][id]();
            pup.body.add(object);
          } else if (slot === 'cover') {
            object = blanket(id, pup.blanket);
            pup.body.add(object);
          } else if (slot === 'bedside') {
            object = BEDSIDE[id]();
            turntable.add(object);
          } else if (slot === 'overhead') {
            object = OVERHEAD[id]();
            animal.add(object);
          } else {
            const made = BEDS[id]();
            object = made.bed;
            object.userData.shelf = made.shelf;
            rocks = made.rocks;
            lift = made.lift;
            cradle.add(object);
          }
        } catch (error) { // one thing that can't be built shouldn't take the pups down with it
          console.error(`Couldn't make the ${id}.`, error);
          continue;
        }
        worn[slot] = { id, object, rocks };
      }
      // Bedside things stand just clear of the bed, or of the pup if there's no bed.
      worn.bedside?.object.position.set(worn.bed?.rocks ? 2.2 : worn.bed?.id === 'cushion' ? 1.6 : worn.bed ? 1.95 : wide() ? 1.45 : 1.1, worn.bed?.object.userData.shelf ?? 0, worn.bed?.rocks ? 0.1 : wide() ? 1.05 : 0.75);
      worn.hat?.object.userData.wake?.(awake);
      pup.top.visible = !worn.hat?.object.userData.covers;
      pup.romper.visible = !worn.outfit;
      if (worn.overhead) worn.overhead.object.position.y = worn.hat && !worn.hat.object.userData.fitted ? 0.6 : 0;
      frame();
      light();
      still();
    },
  };
}
