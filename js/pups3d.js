// Biscuit and Plum in 3D: soft rounded pups, with hats, blankets and beds built from simple shapes. Forward is +z, the ground is y = 0.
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
const FACE = { eyes: { at: [0.37, 1.5], size: [0.06, 0.078] }, cheeks: { at: [0.62, 1.32], size: [0.12, 0.07] }, mouth: [0, 1.25] };
const PUPS = {
  biscuit: { ...FACE, head: [0, 0.88, 0], hat: [0, 2.36, 0], hatSize: 1.2, turn: -0.3,
    blanket: { size: [0.8, 0.8, 0.74, 2.4], at: [0, 0.02, 0] } },
  plum: { ...FACE, head: [0, 0.88, 0], hat: [0, 2.36, 0], hatSize: 1.2, turn: -0.2,
    blanket: { size: [0.8, 0.8, 0.74, 2.4], at: [0, 0.02, 0] } },
};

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
  const parts = group(awake, asleep);
  for (const side of [-1, 1]) {
    const eye = onFace(head, (eyes.centre ?? 0) + side * eyes.at[0], eyes.at[1], aim);
    if (eye) {
      const [w, h] = eyes.size;
      awake.add(decal(blob(w, h, 0.03), ink2, eye, 0.012));
      const shine = onFace(head, side * eyes.at[0] + w * 0.25, eyes.at[1] + h * 0.35, aim);
      if (shine) awake.add(decal(blob(w * 0.3, w * 0.3, 0.012), flat(COLOR.white), shine, 0.045));
      const lid = [-1, -0.5, 0, 0.5, 1].map((t) => onFace(head, (eyes.centre ?? 0) + side * eyes.at[0] + t * w * 1.6, eyes.at[1] - h * 0.3 + t * t * h * 0.6, aim));
      if (lid.every(Boolean)) asleep.add(line(lid.map(({ point, normal }) => point.clone().addScaledVector(normal, 0.012).toArray()), 0.018, ink2));
    }
    const cheek = onFace(head, (cheeks.centre ?? 0) + side * cheeks.at[0], cheeks.at[1]);
    if (cheek) parts.add(decal(blob(...cheeks.size, 0.02), blush, cheek, 0.004));
  }
  const nose = onFace(head, mouth[0], mouth[1] + 0.11);
  if (nose) parts.add(decal(blob(0.075, 0.05, 0.035), ink2, nose, 0.012));
  // A tiny two-bump smile under the nose.
  const smile = [[-0.09, 0.015], [-0.045, -0.025], [0, 0.01], [0.045, -0.025], [0.09, 0.015]].map(([dx, dy]) => onFace(head, mouth[0] + dx, mouth[1] + dy));
  if (smile.every(Boolean)) parts.add(line(smile.map(({ point, normal }) => point.clone().addScaledVector(normal, 0.015).toArray()), 0.014, ink2));
  return { parts, awake, asleep };
}

const CREAM = '#FFF9F0';
const MILK = '#F8F4FF';

// Each pup's own head trimmings and outfit.
const LOOKS = {
  biscuit: {
    fur: CREAM,
    paws: CREAM,
    outfit: COLOR.blush,
    // Short petal ears and a pink curl on top.
    head: () => [
      ...[-1, 1].map((side) => soft(blob(0.3, 0.52, 0.17, 2.2), COLOR.rose, side * 0.98, 1.72, -0.06, [0, 0, side * 0.5])),
      line([[0, 2.48, 0.05], [0.02, 2.66, 0.08], [0.16, 2.7, 0.08], [0.18, 2.6, 0.08], [0.1, 2.58, 0.08]], 0.028, 'rose'),
    ],
    // A pink romper with a star.
    body: () => [starTag([0, 0.7, 0.53])],
  },
  plum: {
    fur: MILK,
    paws: MILK,
    outfit: COLOR.mint,
    // Long lop ears and a lemon bow.
    head: () => [
      ...[-1, 1].map((side) => soft(blob(0.23, 0.72, 0.15, 2.3), COLOR.violet, side * 1.04, 1.42, -0.04, [0, 0, side * 0.2])),
      ...[-1, 1].map((side) => soft(blob(0.17, 0.12, 0.09, 2.4), COLOR.lemon, 0.42 + side * 0.15, 2.42, 0.22, [0, 0, side * 0.3 - 0.25])),
      soft(blob(0.075, 0.075, 0.07), COLOR.lemon, 0.42, 2.42, 0.28),
    ],
    // Dotted mint pyjamas.
    body: () => [[-0.27, 0.66], [0.24, 0.72], [0, 0.5], [-0.3, 0.36], [0.31, 0.42]].map(([x, y]) => {
      const z = 0.48 * Math.max(0, 1 - Math.abs(x / 0.56) ** 2.3 - Math.abs((y - 0.56) / 0.5) ** 2.3) ** (1 / 2.3);
      return mesh(blob(0.05, 0.05, 0.02), flat(COLOR.white), x, y, z + 0.004);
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
  const body = group(
    soft(blob(0.56, 0.5, 0.48, 2.3), look.outfit, 0, 0.56, 0),
    // Stubby arms and feet.
    ...[-1, 1].map((side) => soft(blob(0.16, 0.27, 0.16), look.paws, side * 0.55, 0.6, 0.1, [-0.2, 0, side * 0.5])),
    ...[-1, 1].map((side) => soft(blob(0.25, 0.17, 0.32, 2.3), look.paws, side * 0.29, 0.17, 0.2)),
    soft(blob(0.15, 0.15, 0.15), look.paws, 0, 0.45, -0.52),
    ...look.body());
  const head = group(soft(blob(1.03, 0.82, 0.86, 2.35), look.fur, 0, 1.66, 0));
  const looks = features(head, PUPS[kind]); // placed while the head is still at the origin, in body coordinates
  head.add(...look.head(), looks.parts);
  head.children.forEach((child) => child.position.sub(new THREE.Vector3(...neck)));
  head.position.set(...neck);
  const crown = new THREE.Vector3(...hat).sub(head.position);
  return { body, head, looks, crown, hatSize, turn, blanket, dozing: snores() };
}

// Little z's that float up while a pup sleeps.
function snores() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const c = canvas.getContext('2d');
  c.fillStyle = COLOR.dusk;
  c.font = 'bold 52px system-ui, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText('z', 32, 34);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const zs = [0, 1, 2].map(() => new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false })));
  return group(...zs);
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

function discard(object) {
  object.traverse((node) => node.geometry?.dispose());
  object.removeFromParent();
}

// One pup on its own see-through canvas. Drag to turn it.
export async function makeStage(kind) {
  const pup = build(kind);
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

  const animal = group(pup.body, pup.head);
  pup.dozing.position.copy(pup.crown).add(pup.head.position).add(new THREE.Vector3(1.05, -0.1, 0.4));
  animal.add(pup.dozing);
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
    pup.head.position.y = headY + breath * 0.012;
    pup.head.rotation.set(asleep ? 0.05 : 0, 0, asleep ? 0 : Math.sin(s * 1.3) * 0.05);
    pup.looks.awake.scale.y = !asleep && s % 4 > 3.88 ? 0.1 : 1; // blink
    pup.dozing.children.forEach((z, i) => { // each z drifts up and fades, one after another
      const t = (s / 3 + i / 3) % 1;
      z.position.set(t * 0.35, t * 0.9, 0);
      z.scale.setScalar(0.18 + t * 0.2);
      z.material.opacity = Math.sin(Math.PI * t);
    });
    for (const { object } of Object.values(worn)) object.userData.tick?.(s);
    renderer.render(scene, camera);
  }
  const still = () => draw(0);
  // Step back far enough to fit whatever the pup is wearing.
  function frame() {
    const top = animal.position.y + (worn.overhead ? 3.9 : worn.hat ? 3.6 : 2.8);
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
    update({ awake, hat, blanket: cover, bed, bedside, overhead, label }) {
      canvas.setAttribute('aria-label', label);
      asleep = !awake;
      pup.dozing.visible = !awake;
      pup.looks.awake.visible = awake;
      pup.looks.asleep.visible = !awake;
      const next = { hat, cover, bed, bedside, overhead };
      for (const [slot, id] of Object.entries(next)) {
        if (worn[slot]?.id === id) continue;
        if (worn[slot]) discard(worn[slot].object);
        delete worn[slot];
        if (slot === 'bed') animal.position.y = 0;
        if (!id) continue;
        let object;
        if (slot === 'hat') {
          object = HATS[id]();
          object.position.add(pup.crown);
          object.scale.setScalar(pup.hatSize);
          pup.head.add(object);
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
          animal.position.y = made.lift;
          turntable.add(object);
        }
        worn[slot] = { id, object };
      }
      // Bedside things stand just clear of the bed, or of the pup if there's no bed.
      worn.bedside?.object.position.set(worn.bed ? 1.95 : 1.1, 0, 0.75);
      frame();
      still();
    },
  };
}
