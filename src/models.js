// Low-poly mesh builders for the office. Everything is built from primitives,
// no external assets needed.
import * as THREE from 'three';
import { iconImage, whenIcon } from './icons.js';

const matCache = new Map();
export function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!matCache.has(key)) {
    matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0.05, ...opts }));
  }
  return matCache.get(key);
}

export function box(w, h, d, color, opts) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, opts));
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function cyl(rt, rb, h, color, seg = 12) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat(color));
  m.castShadow = true;
  return m;
}

// ---------------------------------------------------------------------------
// Canvas textures (emoji + labels)
// ---------------------------------------------------------------------------
const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
const emojiTex = new Map();
export function emojiTexture(emoji) {
  if (!emojiTex.has(emoji)) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    const img = iconImage(emoji); // our SVG icon (icons.js); the font only for anything unmapped
    if (img) whenIcon(img, () => { g.drawImage(img, 10, 10, 108, 108); t.needsUpdate = true; });
    else {
      g.font = `92px ${EMOJI_FONT}`;
      g.fillText(emoji, 64, 70);
    }
    emojiTex.set(emoji, t);
  }
  return emojiTex.get(emoji);
}

export function emojiSprite(emoji, size = 0.5) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: emojiTexture(emoji), depthWrite: false }));
  s.scale.set(size, size, 1);
  return s;
}

// World-anchored text labels. These are just anchors: ui.js draws them as DOM
// text so they stay sharp while the 3D canvas renders at 1x.
export const labels = [];
export function labelSprite(text, height = 0.32, bg = '#1d2533', fg = '#ffffff') {
  const o = new THREE.Object3D();
  o.userData = { text, height, bg, fg };
  labels.push(o);
  return o;
}
export function removeLabel(o) {
  labels.splice(labels.indexOf(o), 1);
  o.userData.el?.remove();
}

// ---------------------------------------------------------------------------
// People
// ---------------------------------------------------------------------------
const SKIN = [0xf1c27d, 0xe0ac69, 0xc68642, 0x8d5524, 0xffdbac];
const HAIR = [0x2b1b0e, 0x6b4423, 0xe6c35c, 0x111111, 0xa0522d, 0x888888];

export function makePerson({ shirt = 0x3366cc, pants = 0x2a2f3a, skin, hair, tie = false, bald = false, scale = 1 } = {}) {
  skin ??= SKIN[(Math.random() * SKIN.length) | 0];
  hair ??= HAIR[(Math.random() * HAIR.length) | 0];
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const legL = cyl(0.07, 0.07, 0.36, pants);
  const legR = legL.clone();
  legL.position.set(-0.09, 0.18, 0);
  legR.position.set(0.09, 0.18, 0);
  root.add(legL, legR);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.26, 4, 12), mat(shirt));
  torso.position.y = 0.6;
  torso.castShadow = true;
  body.add(torso);

  if (tie) {
    const t = box(0.06, 0.24, 0.02, 0xaa2222);
    t.position.set(0, 0.64, 0.2);
    body.add(t);
  }

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 16, 12), mat(skin));
  head.position.y = 1.0;
  head.castShadow = true;
  body.add(head);

  let hairM = null;
  if (!bald) {
    hairM = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2.2), mat(hair));
    hairM.position.y = 1.03;
    hairM.rotation.x = -0.25;
    body.add(hairM);
  }

  const eyeGeo = new THREE.SphereGeometry(0.025, 6, 6);
  const eyeL = new THREE.Mesh(eyeGeo, mat(0x111111));
  const eyeR = eyeL.clone();
  eyeL.position.set(-0.065, 1.02, 0.17);
  eyeR.position.set(0.065, 1.02, 0.17);
  body.add(eyeL, eyeR);

  const armL = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.26, 4, 8), mat(shirt));
  const armR = armL.clone();
  armL.position.set(-0.25, 0.62, 0);
  armR.position.set(0.25, 0.62, 0);
  body.add(armL, armR);

  root.scale.setScalar(scale);
  root.userData = { body, legL, legR, armL, armR, head, eyes: [eyeL, eyeR], hair: hairM };
  return root;
}

const GOATEE_SKIN = 0xd9a383;

// Bald with a goatee (moustache + chin beard). Eyes move onto the head so the
// face details all turn together. Head-local coords: head centre at origin.
function addGoatee(p) {
  const { head, eyes } = p.userData;
  for (const e of eyes) head.attach(e);
  const beard = 0x2b1b0e;
  const stache = box(0.11, 0.02, 0.03, beard);
  stache.position.set(0, -0.06, 0.175);
  const chin = box(0.07, 0.08, 0.04, beard);
  chin.position.set(0, -0.125, 0.14);
  chin.rotation.x = -0.4;
  for (const s of [-1, 1]) {
    const side = box(0.015, 0.06, 0.02, beard);
    side.position.set(s * 0.05, -0.095, 0.16);
    head.add(side);
  }
  head.add(stache, chin);
  return p;
}

// The exec in the boardroom: bald, goatee, white shirt, black pants and tie.
export function makeExec() {
  return addGoatee(makePerson({ shirt: 0xf7f7f5, pants: 0x151515, tie: true, skin: GOATEE_SKIN, bald: true, scale: 1.35 }));
}

// Business-shirt collar + buttons.
function addCollar(body) {
  for (const s of [-1, 1]) {
    const c = box(0.09, 0.05, 0.02, 0xffffff);
    c.position.set(s * 0.05, 0.84, 0.16);
    c.rotation.z = s * 0.5;
    body.add(c);
  }
  for (let i = 0; i < 3; i++) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 6), mat(0xd8d8d4));
    b.position.set(0, 0.76 - i * 0.09, 0.2);
    body.add(b);
  }
}

// A regular at the first desk block: white business shirt, black pants, brown
// business shoes, plain black hair.
export function makeNeatGuy() {
  const p = makePerson({ shirt: 0xf7f7f5, pants: 0x151515, hair: 0x141414 });
  const { body, legL, legR } = p.userData;
  addCollar(body);

  // brown leather business shoes (leg-local, so they follow seatPerson)
  for (const leg of [legL, legR]) {
    const upper = box(0.12, 0.07, 0.22, 0x6b4226);
    upper.position.set(0, -0.16, 0.04);
    const sole = box(0.125, 0.02, 0.23, 0x2a1a10);
    sole.position.set(0, -0.2, 0.04);
    leg.add(upper, sole);
  }
  return p;
}

// The regular by the lift: bald, goatee, glasses, white business shirt,
// jeans and black/red Jordans.
export function makeGoateeGuy() {
  const p = addGoatee(makePerson({ shirt: 0xf7f7f5, pants: 0x3d5f8c, skin: GOATEE_SKIN, bald: true }));
  const { body, head, legL, legR } = p.userData;

  addCollar(body);

  // rectangular glasses: a 4-segment torus turned 45° is a square frame, stretched wide
  const frame = mat(0x111111);
  for (const s of [-1, 1]) {
    const lens = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.007, 6, 4).rotateZ(Math.PI / 4), frame);
    lens.scale.set(1.25, 0.85, 1);
    lens.position.set(s * 0.065, 0.02, 0.18);
    const arm = box(0.008, 0.008, 0.17, 0x111111);
    arm.position.set(s * 0.115, 0.03, 0.09);
    head.add(lens, arm);
  }
  const bridge = box(0.04, 0.008, 0.008, 0x111111);
  bridge.position.set(0, 0.03, 0.185);
  head.add(bridge);

  // black/red Jordans on the end of each leg (leg-local, so they follow seatPerson)
  for (const leg of [legL, legR]) {
    const upper = box(0.13, 0.09, 0.22, 0x151515);
    upper.position.set(0, -0.15, 0.04);
    const sole = box(0.135, 0.025, 0.225, 0xc8102e);
    sole.position.set(0, -0.2, 0.04);
    const toe = box(0.135, 0.04, 0.06, 0xc8102e);
    toe.position.set(0, -0.17, 0.13);
    const heel = box(0.135, 0.06, 0.04, 0xc8102e);
    heel.position.set(0, -0.14, -0.06);
    leg.add(upper, sole, toe, heel);
  }
  return p;
}

// Long hair down the back and over both ears. Moves the hair cap and eyes onto
// the head so everything turns and bobs together with it.
function addLongHair(p, hair) {
  const { head } = p.userData;
  for (const o of [p.userData.hair, ...p.userData.eyes]) if (o) head.attach(o);
  const fall = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.22, 4, 12), mat(hair));
  fall.scale.set(1.25, 1, 0.55);
  fall.position.set(0, -0.14, -0.1);
  head.add(fall);
  for (const sx of [-1, 1]) {
    const side = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.2, 4, 10), mat(hair));
    side.scale.set(0.7, 1, 1.4);
    side.position.set(sx * 0.165, -0.08, -0.01);
    side.rotation.z = sx * 0.08;
    head.add(side);
  }
  return p;
}

// A person in a business suit: jacket in `suit`, white shirt V-neck with
// lapels. Men get matching trousers, a tie and black shoes; women get a
// pencil skirt, bare legs, black heels and long hair.
export function makeSuitPerson({ suit = 0x2b3344, tie = 0xaa2222, skin = 0xf1c27d, hair, woman = false, scale = 1 } = {}) {
  const p = makePerson({ shirt: suit, pants: woman ? skin : suit, skin, hair, scale });
  const { body, legL, legR } = p.userData;
  const shirt = box(0.13, 0.2, 0.02, 0xf4f4f2);
  shirt.position.set(0, 0.76, 0.19);
  body.add(shirt);
  if (!woman) {
    const t = box(0.05, 0.22, 0.02, tie);
    t.position.set(0, 0.7, 0.203);
    body.add(t);
  }
  for (const sx of [-1, 1]) {
    const lapel = box(0.05, 0.24, 0.02, new THREE.Color(suit).multiplyScalar(0.7).getHex());
    lapel.position.set(sx * 0.08, 0.74, 0.196);
    lapel.rotation.z = sx * 0.3;
    body.add(lapel);
  }
  if (woman) {
    addLongHair(p, hair);
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.18, 0.24, 14), mat(suit));
    skirt.position.y = 0.32;
    skirt.castShadow = true;
    p.add(skirt);
  }
  for (const leg of [legL, legR]) {
    const shoe = woman ? box(0.09, 0.06, 0.16, 0x111111) : box(0.12, 0.07, 0.2, 0x111111);
    shoe.position.set(0, -0.16, 0.03);
    leg.add(shoe);
  }
  return p;
}

// Fold a person's arms across their chest: short upper arms at the sides and
// two forearms crossed in front, one over the other, hands tucked at the elbows.
export function crossArms(p) {
  const { body, armL, armR, head } = p.userData;
  for (const a of [armL, armR]) {
    a.scale.y = 0.55;
    a.position.y = 0.7;
  }
  const fore = new THREE.CapsuleGeometry(0.055, 0.34, 4, 8);
  for (const [y, z, tilt, hx] of [[0.6, 0.21, 0.08, 0.2], [0.655, 0.24, -0.08, -0.2]]) {
    const f = new THREE.Mesh(fore, armL.material);
    f.rotation.z = Math.PI / 2 + tilt;
    f.position.set(0, y, z);
    f.castShadow = true;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), head.material);
    hand.position.set(hx, y + (hx > 0 ? 0.02 : -0.02), z + 0.02);
    body.add(f, hand);
  }
  return p;
}

// Patrizia, seated beside RJ in the boardroom: cream dress, long black hair.
// Returns her already in a chair, both facing +z.
export function makePatrizia() {
  const g = new THREE.Group();
  const chair = makeChair();
  chair.rotation.y = Math.PI; // backrest behind her
  g.add(chair);

  const dress = 0xf1e6cc, skin = 0xf3cfa8, hair = 0x111111;
  const p = seatPerson(makePerson({ shirt: dress, pants: skin, skin, hair }));
  const { body } = addLongHair(p, hair).userData;
  // dress over the lap, down to the knees
  const lap = box(0.32, 0.1, 0.3, dress);
  lap.position.set(0, 0.37, 0.13);
  p.add(lap);
  // small gold necklace
  const chain = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.008, 6, 20, Math.PI), mat(0xd4af37, { metalness: 0.8, roughness: 0.3 }));
  chain.rotation.set(Math.PI / 2 + 0.5, 0, Math.PI);
  chain.position.set(0, 0.86, 0.07);
  body.add(chain);
  g.add(p);
  g.userData.person = p;
  return g;
}

// Hacker in a black hoodie (hood down) with white drawstrings.
export function makeHacker() {
  const p = makePerson({ shirt: 0x161618, pants: 0x1e1f24 });
  for (const s of [-1, 1]) {
    const cord = box(0.012, 0.14, 0.012, 0xeeeeee);
    cord.position.set(s * 0.04, 0.74, 0.2);
    p.userData.body.add(cord);
  }
  return p;
}

// One shared "digital rain" terminal texture for the hackers' monitors,
// redrawn a few times a second from animateWorld.
let matrix = null;
export function matrixScreenMaterial() {
  if (!matrix) {
    const c = document.createElement('canvas');
    c.width = 384;
    c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = '#000';
    g.fillRect(0, 0, c.width, c.height);
    const size = 12;
    const drops = Array.from({ length: Math.ceil(c.width / size) }, () => Math.random() * -20);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    // the curved screen is seen from inside its cylinder, so mirror u back
    tex.wrapS = THREE.RepeatWrapping;
    tex.repeat.x = -1;
    matrix = { c, g, size, drops, tex, last: 0, mat: new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }) };
  }
  return matrix.mat;
}

const MATRIX_CHARS = 'ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄ0123456789$#@%&<>/\\{}=+*';
export function tickMatrix(t) {
  if (!matrix || t - matrix.last < 0.06) return;
  matrix.last = t;
  const { c, g, size, drops, tex } = matrix;
  g.fillStyle = 'rgba(0, 0, 0, 0.14)';
  g.fillRect(0, 0, c.width, c.height);
  g.font = `bold ${size}px monospace`;
  drops.forEach((y, i) => {
    const ch = MATRIX_CHARS[(Math.random() * MATRIX_CHARS.length) | 0];
    g.fillStyle = Math.random() < 0.1 ? '#d8ffd8' : '#22ff55';
    g.fillText(ch, i * size, y * size);
    drops[i] = y * size > c.height && Math.random() > 0.95 ? 0 : y + 1;
  });
  tex.needsUpdate = true;
  if (goatee) drawGoateeScreen();
}

// The goatee guy's monitor: two windows side by side, a Wests Tigers picture
// on the left and a terminal running the matrix rain on the right.
let goatee = null;
function windowFrame(g, x, y, w, h, title) {
  g.fillStyle = '#3a3f46';
  g.fillRect(x, y, w, h);
  g.fillStyle = '#e8e8e8';
  g.fillRect(x, y, w, 18);
  ['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => {
    g.fillStyle = c;
    g.beginPath();
    g.arc(x + 10 + i * 13, y + 9, 4, 0, Math.PI * 2);
    g.fill();
  });
  g.fillStyle = '#444';
  g.font = '11px sans-serif';
  g.textAlign = 'center';
  g.fillText(title, x + w / 2, y + 13);
}
function drawGoateeScreen() {
  const { c, g, pic } = goatee;
  const W = c.width, H = c.height, pad = 10, ww = W / 2 - pad * 1.5, wh = H - pad * 2;
  g.fillStyle = '#1b3a5c'; // desktop wallpaper
  g.fillRect(0, 0, W, H);
  windowFrame(g, pad, pad, ww, wh, 'tigers.jpg');
  g.drawImage(pic, pad + 2, pad + 18, ww - 4, wh - 20);
  const tx = W / 2 + pad / 2;
  windowFrame(g, tx, pad, ww, wh, 'zsh — 80×24');
  g.drawImage(matrix.c, 0, 0, matrix.c.width / 2, matrix.c.height, tx + 2, pad + 18, ww - 4, wh - 20);
  goatee.tex.needsUpdate = true;
}
export function goateeScreenMaterial() {
  if (!goatee) {
    matrixScreenMaterial(); // shares the rain canvas
    const c = document.createElement('canvas');
    c.width = 768;
    c.height = 256;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.repeat.x = -1; // seen from inside the curved screen's cylinder
    const pic = document.createElement('canvas');
    pic.width = 360;
    pic.height = 216;
    goatee = { c, g: c.getContext('2d'), pic, tex, mat: new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }) };
    drawGoateeScreen();
    // swap in the real Wests Tigers art once it loads: square, so fit it whole
    // and fill the sides with its dark jungle tone
    const img = new Image();
    img.onload = () => {
      const pg = pic.getContext('2d'), s = Math.min(pic.width / img.width, pic.height / img.height);
      pg.fillStyle = '#241915';
      pg.fillRect(0, 0, pic.width, pic.height);
      pg.drawImage(img, (pic.width - img.width * s) / 2, (pic.height - img.height * s) / 2, img.width * s, img.height * s);
      drawGoateeScreen();
    };
    img.src = `${import.meta.env.BASE_URL}wests-tigers.png`;
  }
  return goatee.mat;
}

// Sit a person (from makePerson) down: drop the hips onto a chair seat and
// swing the legs forward. Animations only touch the upper body, so this sticks.
export function seatPerson(p) {
  const { legL, legR } = p.userData;
  p.position.y = 0.13;
  for (const leg of [legL, legR]) {
    leg.rotation.x = -Math.PI / 2;
    leg.position.set(leg.position.x, 0.36, 0.17);
  }
  return p;
}

export function makePlayer(shirt = 0xf4f4f2) {
  // standard corporate: white shirt, red tie, charcoal suit trousers, black shoes
  const p = makePerson({ shirt, pants: 0x3a4556, skin: 0xf1c27d, hair: 0x2b1b0e, scale: 1.15 });
  const { body, legL, legR } = p.userData;
  const tie = box(0.05, 0.24, 0.015, 0xb3202a);
  tie.position.set(0, 0.67, 0.21);
  tie.rotation.x = -0.12;
  body.add(tie);
  const knot = box(0.06, 0.045, 0.025, 0x8f1a22);
  knot.position.set(0, 0.8, 0.195);
  knot.rotation.x = -0.35;
  body.add(knot);
  for (const leg of [legL, legR]) {
    const shoe = box(0.1, 0.05, 0.17, 0x111111);
    shoe.position.set(0, -0.17, 0.03);
    leg.add(shoe);
  }
  return p;
}

// ---------------------------------------------------------------------------
// Furniture & stations
// ---------------------------------------------------------------------------
export function makeDesk(top = 0xc9a77c) {
  const g = new THREE.Group();
  const t = box(0.96, 0.08, 0.96, top);
  t.position.y = 0.82;
  g.add(t);
  const front = box(0.92, 0.72, 0.9, 0xe8e4dc);
  front.position.y = 0.4;
  g.add(front);
  return g;
}

let kbTex = null;
function keyboardTexture() {
  if (kbTex) return kbTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 84;
  const g = c.getContext('2d');
  g.fillStyle = '#1c1c1e';
  g.fillRect(0, 0, 256, 84);
  g.fillStyle = '#4a4d55';
  for (let r = 0; r < 5; r++) {
    for (let k = 0; k < 15; k++) g.fillRect(6 + k * 16.5, 6 + r * 15, 13, 11);
  }
  g.fillRect(60, 6 + 5 * 15 - 15, 120, 11); // space bar row
  kbTex = new THREE.CanvasTexture(c);
  kbTex.colorSpace = THREE.SRGBColorSpace;
  return kbTex;
}

// Office chair: black seat + back on a gas lift with a star base.
export function makeChair() {
  const g = new THREE.Group();
  const black = 0x1a1a1c;
  const base = cyl(0.22, 0.22, 0.04, black, 5);
  base.position.y = 0.06;
  g.add(base);
  const pole = cyl(0.03, 0.03, 0.34, 0x333336);
  pole.position.y = 0.25;
  g.add(pole);
  const seat = box(0.42, 0.07, 0.4, black);
  seat.position.y = 0.45;
  g.add(seat);
  const back = box(0.4, 0.42, 0.06, black);
  back.position.set(0, 0.72, 0.2);
  back.rotation.x = 0.08;
  g.add(back);
  return g;
}

// Cubicle desk: white top, black legs, light-grey partitions on the back and
// sides, black chair tucked in. +z is the open (aisle) side.
export function makeCubicleDesk(computer = false) {
  const g = new THREE.Group();
  const top = box(0.94, 0.05, 0.9, 0xf5f5f3);
  top.position.y = 0.8;
  g.add(top);
  for (const x of [-0.42, 0.42]) {
    for (const z of [-0.38, 0.38]) {
      const leg = box(0.05, 0.78, 0.05, 0x111111);
      leg.position.set(x, 0.39, z);
      g.add(leg);
    }
  }
  const grey = 0xd3d5d8;
  const back = box(0.98, 1.2, 0.05, grey);
  back.position.set(0, 0.6, -0.47);
  g.add(back);
  for (const x of [-0.475, 0.475]) {
    const side = box(0.04, 1.0, 0.5, grey);
    side.position.set(x, 0.5, -0.21);
    g.add(side);
  }
  const trim = box(0.98, 0.03, 0.07, 0x9a9da2);
  trim.position.set(0, 1.21, -0.47);
  g.add(trim);

  const chair = makeChair();
  chair.position.set(0.05, 0, 0.36);
  chair.rotation.y = (Math.random() - 0.5) * 0.5;
  g.add(chair);
  g.userData.chair = chair;

  // curved ultra-wide monitor on every desk; dev workstations glow green, the
  // rest show a dim blue screensaver
  const R = 1.0, arc = 0.86 / R, MZ = -0.3;
  const curved = (r, h) => new THREE.CylinderGeometry(r, r, h, 24, 1, true, Math.PI - arc / 2, arc);
  const screen = new THREE.Mesh(curved(R, 0.28), new THREE.MeshBasicMaterial({ color: computer ? 0x0a3d2a : 0x14243d, side: THREE.DoubleSide }));
  screen.position.set(0, 1.1, MZ + R);
  g.add(screen);
  const casing = new THREE.Mesh(curved(R + 0.025, 0.31), mat(0x111111, { side: THREE.DoubleSide }));
  casing.position.set(0, 1.1, MZ + R);
  casing.castShadow = true;
  g.add(casing);
  const neck = box(0.05, 0.18, 0.04, 0x222222);
  neck.position.set(0, 0.92, MZ - 0.04);
  g.add(neck);
  const foot = box(0.26, 0.02, 0.14, 0x222222);
  foot.position.set(0, 0.835, MZ - 0.02);
  g.add(foot);

  // keyboard (with keys) + mouse on a pad, both wired back to the monitor
  const kb = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.025, 0.14), [
    mat(0x1c1c1e), mat(0x1c1c1e), new THREE.MeshStandardMaterial({ map: keyboardTexture(), roughness: 0.6 }),
    mat(0x1c1c1e), mat(0x1c1c1e), mat(0x1c1c1e),
  ]);
  kb.position.set(-0.05, 0.837, 0.02);
  kb.castShadow = true;
  g.add(kb);
  const pad = box(0.2, 0.006, 0.17, 0x2a2d33);
  pad.position.set(0.32, 0.828, 0.04);
  g.add(pad);
  const mouse = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 8), mat(0x1c1c1e));
  mouse.scale.set(1, 0.55, 1.5);
  mouse.position.set(0.32, 0.842, 0.05);
  mouse.castShadow = true;
  g.add(mouse);
  const cable = (pts) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 20, 0.006, 5), mat(0x0d0d0d)));
  };
  cable([[-0.05, 0.835, -0.05], [-0.08, 0.828, -0.14], [-0.02, 0.828, -0.24], [0, 0.84, MZ - 0.06]]);
  cable([[0.32, 0.836, -0.003], [0.3, 0.83, -0.1], [0.14, 0.828, -0.22], [0.03, 0.84, MZ - 0.06]]);
  g.userData.screen = screen;
  return g;
}

export function makeServerRack() {
  const g = new THREE.Group();
  const rack = box(0.84, 1.9, 0.8, 0x1b1e24, { metalness: 0.4, roughness: 0.4 });
  rack.position.y = 0.95;
  g.add(rack);
  const leds = [];
  for (let i = 0; i < 7; i++) {
    const u = box(0.7, 0.16, 0.02, 0x2a2f38);
    u.position.set(0, 0.35 + i * 0.22, 0.41);
    g.add(u);
    for (let j = 0; j < 3; j++) {
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.02), new THREE.MeshBasicMaterial({ color: 0x33ff66 }));
      led.position.set(0.2 + j * 0.07, 0.35 + i * 0.22, 0.425);
      g.add(led);
      leds.push(led);
    }
  }
  // shelf in front where tickets are dropped
  const shelf = box(0.84, 0.06, 0.3, 0x555b66);
  shelf.position.set(0, 0.82, 0.5);
  g.add(shelf);
  g.userData.leds = leds;
  return g;
}

export function makeCoffeeMachine() {
  const g = makeDesk(0x5a4a3a);
  const m = box(0.42, 0.55, 0.38, 0x2b2b2b, { metalness: 0.5, roughness: 0.3 });
  m.position.set(0, 1.13, -0.15);
  g.add(m);
  const spout = box(0.12, 0.06, 0.12, 0x888888);
  spout.position.set(0, 1.0, 0.07);
  g.add(spout);
  const cup = cyl(0.06, 0.05, 0.11, 0xffffff);
  cup.position.set(0, 0.92, 0.1);
  g.add(cup);
  return g;
}

// the folder tray: a low cabinet with an open tray of Project Folders on top
export function makeFolderTray() {
  const g = new THREE.Group();
  const c = box(0.9, 0.8, 0.7, 0x7d8794, { metalness: 0.4 });
  c.position.y = 0.4;
  g.add(c);
  for (let i = 0; i < 2; i++) {
    const h = box(0.24, 0.04, 0.04, 0xcccccc);
    h.position.set(0, 0.22 + i * 0.36, 0.37);
    g.add(h);
  }
  const tray = box(0.66, 0.03, 0.5, 0x2c3440);
  tray.position.set(0, 0.815, 0.05);
  g.add(tray);
  for (const [w, d, x, z] of [[0.66, 0.03, 0, -0.2], [0.03, 0.5, -0.33, 0.05], [0.03, 0.5, 0.33, 0.05]]) {
    const rim = box(w, 0.1, d, 0x2c3440);
    rim.position.set(x, 0.86, z);
    g.add(rim);
  }
  // a slightly untidy stack of folders, in the colour of the one you carry
  [0xf0b030, 0xe9a322, 0xf6c04a, 0xf0b030, 0xe9a322].forEach((col, i) => {
    const f = box(0.42, 0.035, 0.32, col);
    f.position.set((i % 2 ? 0.03 : -0.03), 0.85 + i * 0.037, 0.06);
    f.rotation.y = (i - 2) * 0.07;
    g.add(f);
  });
  return g;
}

export function makeShredder() {
  const g = new THREE.Group();
  const b = box(0.6, 0.8, 0.5, 0x333a44);
  b.position.y = 0.4;
  g.add(b);
  const top = box(0.62, 0.08, 0.52, 0x111111);
  top.position.y = 0.84;
  g.add(top);
  const slot = box(0.4, 0.02, 0.05, 0xff4444, { emissive: 0x661111 });
  slot.position.set(0, 0.89, 0);
  g.add(slot);
  return g;
}

// One 1-tile segment of a long oak ledge fixed to the window line: no legs,
// so a run of segments reads as one continuous slab.
export const OAK_DEPTH = 0.8;
export function makeOakTableSegment() {
  const g = new THREE.Group();
  const top = box(1.0, 0.07, OAK_DEPTH, 0xc9a77a, { roughness: 0.55 });
  top.position.y = 0.8;
  g.add(top);
  const apron = box(1.0, 0.1, 0.04, 0xa98a5e);
  apron.position.set(0, 0.72, OAK_DEPTH / 2 - 0.04);
  g.add(apron);
  return g;
}

// One 1-tile segment of a two-level planter: a low trough on the floor and a
// shelf trough stacked directly above it on a front upright, open at the back
// so the glass shows through. Same depth as the white wall so the two line up.
export const PLANTER_DEPTH = OAK_DEPTH * 0.8 * 0.5;
export function makePlanterSegment() {
  const g = new THREE.Group();
  const trough = 0xe2e0da;
  const greens = [0x3f9b3a, 0x57b947, 0x2f7d32, 0x6cc24a];
  const D = PLANTER_DEPTH, SHELF_Y = 1.3;
  const tiers = [
    { y: 0, h: 0.4 },
    { y: SHELF_Y, h: 0.18 },
  ];
  // one front upright per segment, so a run of segments reads as evenly spaced posts
  const post = box(0.05, SHELF_Y, 0.05, trough);
  post.position.set(-0.475, SHELF_Y / 2, D / 2 - 0.025);
  g.add(post);
  for (const t of tiers) {
    const b = box(1.0, t.h, D, trough);
    b.position.set(0, t.y + t.h / 2, 0);
    g.add(b);
    for (let i = 0; i < 5; i++) {
      const r = 0.1 + Math.random() * 0.07;
      // own material per leaf: chores.js browns them when the plants dry out
      const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), mat(greens[(Math.random() * greens.length) | 0]).clone());
      leaf.userData.green = leaf.material.color.clone();
      (g.userData.leaves ??= []).push(leaf);
      leaf.position.set(-0.4 + i * 0.2 + (Math.random() - 0.5) * 0.08, t.y + t.h + r * 0.6, (Math.random() - 0.5) * 0.06);
      leaf.rotation.set(Math.random() * 3, Math.random() * 3, 0);
      leaf.castShadow = true;
      g.add(leaf);
    }
  }
  return g;
}

export function makeMeetingTable() {
  const g = new THREE.Group();
  const t = box(1.0, 0.07, 0.9, 0x6b4a2f);
  t.position.y = 0.78;
  g.add(t);
  const leg = cyl(0.07, 0.1, 0.75, 0x333333);
  leg.position.y = 0.38;
  g.add(leg);
  const laptop = box(0.3, 0.02, 0.2, 0xaaaaaa);
  laptop.position.set(0.25, 0.83, 0.15);
  g.add(laptop);
  return g;
}

export function makeBoardroomWindow() {
  const g = new THREE.Group();
  const sill = box(1.0, 0.85, 0.8, 0x2a2a35);
  sill.position.y = 0.42;
  g.add(sill);
  const top = box(1.0, 0.07, 0.85, 0xd4af37, { metalness: 0.7, roughness: 0.3 });
  top.position.y = 0.88;
  g.add(top);
  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(1.0, 1.1, 0.05),
    new THREE.MeshStandardMaterial({ color: 0x99ccff, transparent: true, opacity: 0.25, roughness: 0.1, depthWrite: false })
  );
  glass.position.set(0, 1.5, -0.3);
  g.add(glass);
  const frame = box(1.0, 0.07, 0.08, 0xd4af37, { metalness: 0.7 });
  frame.position.set(0, 2.06, -0.3);
  g.add(frame);
  return g;
}

// One tile of floor-to-ceiling curtain-wall glazing (glass in the local x/y plane).
const glassMat = new THREE.MeshStandardMaterial({
  color: 0xb5dcf2, transparent: true, opacity: 0.16, roughness: 0.05, metalness: 0.2, depthWrite: false,
});
export function makeWindowWall() {
  const g = new THREE.Group();
  const sill = box(1, 0.2, 0.2, 0xaab2ba);
  sill.position.y = 0.1;
  g.add(sill);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(1, 2.0, 0.03), glassMat);
  glass.position.y = 0.2 + 1.0;
  glass.renderOrder = 2;
  g.add(glass);
  const mullion = box(0.045, 2.2, 0.08, 0xaab2ba);
  mullion.position.set(0.5, 1.1, 0);
  g.add(mullion);
  return g;
}

// Polished white marble with soft grey veining, for the lift floor.
export function marbleTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#f1eee8';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 14; i++) {
    g.strokeStyle = `rgba(${110 + Math.random() * 40}, ${110 + Math.random() * 40}, ${120 + Math.random() * 40}, ${0.15 + Math.random() * 0.3})`;
    g.lineWidth = 0.6 + Math.random() * 2.2;
    g.beginPath();
    let px = Math.random() * 256, py = Math.random() * 256;
    g.moveTo(px, py);
    for (let k = 0; k < 4; k++) {
      const nx = px + (Math.random() - 0.3) * 140, ny = py + (Math.random() - 0.5) * 140;
      g.quadraticCurveTo(px + (Math.random() - 0.5) * 80, py + (Math.random() - 0.5) * 80, nx, ny);
      px = nx; py = ny;
    }
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Wall-mounted TV running the obligatory security dashboard. Screen faces +z.
// eAcademy "Timesheet Compliance Policy (Planview)": the module intro screen, then the slides: [headline, ...lines] each (see chores.js)
export const TRAINING_SLIDES = [
  ['Timesheets & You', 'A Planview compliance module.', 'Module 1 of 47.'],
  ['Why Planview?', "If it isn't in Planview,", "it didn't happen."],
  ['Log this training', 'In Planview. Then log the time', 'you spent logging it. In Planview.'],
  ['Quiz: timesheets go in…', 'A) Planview     B) Planview', 'C) Planview     D) All of the above'],
];

// What the wall TV cycles through when nobody's using it: [headline, ...lines]
export const TV_JOKES = [
  ['CVSS 11.0', 'New zero-day scores 11 out of 10.', 'Vendor: "Working as intended."'],
  ['Days since last incident: 0', 'Sign reset again this morning.', 'And once more after lunch.'],
  ['New zero-day exploit', 'Has a name, a logo and merch.', 'Patch: to be announced.'],
  ['Password policy update', 'Must now include a haiku,', 'a hieroglyph and a blood sample.'],
  ['Phishing test results', '94% clicked the link.', 'The other 6% were on leave.'],
  ['Zero Trust rollout', 'We now trust no one.', 'Especially not Dave.'],
  ['Patch Tuesday', 'Followed, as always,', 'by Outage Wednesday.'],
  ['AI-powered firewall', 'It blocked itself.', 'Marketing calls it "autonomous".'],
  ['Critical vuln found', 'In the vulnerability scanner.', 'Scanning the scanner now.'],
  ['MFA fatigue at 94%', 'Please stop approving prompts', "you didn't start."],
  ['Risk accepted', 'By someone who has since', 'left the company.'],
  ['Pen test complete', 'The password was "Password1".', 'Again.'],
  ['The cloud is down', "It's just someone else's computer", 'having a bad day.'],
  ['Compliance achieved', 'Security not included.', 'Batteries sold separately.'],
  ['Risk appetite: "medium-ish"', 'Board asks if we are secure yet.', 'Answer: "It depends."'],
];
const TV_JOKE_EVERY = 7; // seconds per joke

export function makeTV() {
  const g = new THREE.Group();
  const bezel = box(1.3, 0.76, 0.05, 0x0d0d0f);
  g.add(bezel);
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 288;
  const x = c.getContext('2d');
  const font = (px) => `bold ${px}px Helvetica, Arial, sans-serif`;
  // one screen: coloured strip on top, big headline, a couple of lines, footer strip (text squeezes to fit)
  const draw = ([head, ...lines], k) => {
    x.fillStyle = k.bg;
    x.fillRect(0, 0, 512, 288);
    x.fillStyle = k.bar;
    x.fillRect(0, 0, 512, 44);
    x.fillStyle = '#ffffff';
    x.font = font(18);
    x.fillText(k.title, 14, 29, 484);
    x.fillStyle = k.head;
    x.font = font(36);
    x.fillText(head, 20, 106, 472);
    x.fillStyle = k.text;
    x.font = font(22);
    lines.forEach((l, n) => x.fillText(l, 20, 152 + n * 34, 472));
    x.fillStyle = k.foot;
    x.fillRect(0, 252, 512, 36);
    x.fillStyle = k.footText;
    x.font = font(14);
    x.fillText(k.footer, 14, 275, 484);
  };
  const NEWS = { bg: '#0e1726', bar: '#b3261e', title: 'SECURITY OPERATIONS  •  LIVE', head: '#ffffff', text: '#9fc2ff', foot: '#1f2d44', footText: '#9fb3cc',
    footer: 'PATCH TUESDAY IS COMING  •  MFA FATIGUE AT 94%  •  PLEASE STOP CLICKING LINKS' };
  const DECK = { bg: '#ffffff', bar: '#5b2a86', title: 'eAcademy  •  MANDATORY TRAINING: OVERDUE', head: '#1d1d2b', text: '#3b3b4f', foot: '#ece6f3', footText: '#5b2a86' };
  let joke = Math.floor(Math.random() * TV_JOKES.length);
  draw(TV_JOKES[joke], NEWS);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.24, 0.7), new THREE.MeshBasicMaterial({ map: tex }));
  screen.position.z = 0.026;
  g.add(screen);
  // show(i, t): slide i of the training deck while it's being watched; otherwise (i < 0) a
  // different random joke every TV_JOKE_EVERY seconds of clock time t
  let showing = '';
  // p (0-1): training progress, drawn as a bar along the top of the footer
  g.userData.show = (i, t, p = 0) => {
    const step = Math.round(p * 120);
    const key = i >= 0 ? `slide${i}-${step}` : `joke${Math.floor(t / TV_JOKE_EVERY)}`;
    if (key === showing) return;
    showing = key;
    if (i >= 0) {
      draw(TRAINING_SLIDES[i], { ...DECK, footer: `${i ? `Slide ${i} of ${TRAINING_SLIDES.length - 1}` : 'Module intro'}  •  Timesheet Compliance Policy (Planview)  •  no skipping` });
      x.fillStyle = '#d6cbe3';
      x.fillRect(0, 246, 512, 8);
      x.fillStyle = '#9b6bd6';
      x.fillRect(0, 246, 512 * (step / 120), 8);
    } else {
      joke = (joke + 1 + Math.floor(Math.random() * (TV_JOKES.length - 1))) % TV_JOKES.length; // any but the last one
      draw(TV_JOKES[joke], NEWS);
    }
    tex.needsUpdate = true;
  };
  return g;
}

// Automatic single-pane glass sliding door in an aluminium frame, set into the
// glass line. The pane (userData.pane) slides along local x; the opening faces -z.
export function makeSlidingDoor() {
  const g = new THREE.Group();
  const alu = 0x8d949b;
  for (const sx of [-1, 1]) {
    const post = box(0.06, 2.2, 0.12, alu, { metalness: 0.6, roughness: 0.35 });
    post.position.set(sx * 0.5, 1.1, 0);
    g.add(post);
  }
  const header = box(1.06, 0.14, 0.14, alu, { metalness: 0.6, roughness: 0.35 });
  header.position.set(0, 2.13, 0);
  g.add(header);
  const sensor = box(0.16, 0.04, 0.05, 0x222222);
  sensor.position.set(0, 2.03, -0.08);
  g.add(sensor);

  const pane = new THREE.Group();
  pane.position.set(0, 0, -0.09); // just inside the glass line, so it slides past it cleanly
  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(0.94, 2.0, 0.025),
    new THREE.MeshStandardMaterial({ color: 0xcfe8f5, transparent: true, opacity: 0.28, roughness: 0.05, metalness: 0.2, depthWrite: false }),
  );
  glass.position.y = 1.03;
  pane.add(glass);
  for (const [w, h, x, y] of [[0.96, 0.04, 0, 2.03], [0.96, 0.04, 0, 0.03], [0.03, 2.04, -0.47, 1.03], [0.03, 2.04, 0.47, 1.03]]) {
    const edge = box(w, h, 0.035, alu, { metalness: 0.6, roughness: 0.35 });
    edge.position.set(x, y, 0);
    pane.add(edge);
  }
  g.add(pane);
  g.userData.pane = pane;

  // entrance mat just inside
  const mat_ = box(0.9, 0.012, 0.55, 0x2e3238);
  mat_.position.set(0, 0.006, -0.45);
  g.add(mat_);
  return g;
}

export function makePlant() {
  const g = new THREE.Group();
  const pot = cyl(0.2, 0.15, 0.35, 0xb5651d);
  pot.position.y = 0.18;
  g.add(pot);
  for (let i = 0; i < 5; i++) {
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.6, 6), mat(0x2e8b57));
    leaf.position.set(Math.cos(i * 1.3) * 0.08, 0.6, Math.sin(i * 1.3) * 0.08);
    leaf.rotation.set(Math.cos(i) * 0.4, 0, Math.sin(i) * 0.4);
    leaf.castShadow = true;
    g.add(leaf);
  }
  return g;
}

// Oak-frame armchair with light-blue cushions (open box arms, solid front panel).
// Faces +z.
export function makeArmchair() {
  const g = new THREE.Group();
  const oak = 0x96673a, fabric = 0x9fcbea;
  const wood = (w, h, d, x, y, z) => {
    const b = box(w, h, d, oak, { roughness: 0.55 });
    b.position.set(x, y, z);
    g.add(b);
    return b;
  };
  for (const s of [-1, 1]) {
    const x = s * 0.33;
    wood(0.05, 0.6, 0.05, x, 0.3, 0.3);    // front post
    wood(0.05, 0.64, 0.05, x, 0.32, -0.3); // back post
    wood(0.07, 0.04, 0.72, x, 0.61, 0);    // armrest
    wood(0.04, 0.05, 0.6, x, 0.12, 0);     // lower side rail
  }
  wood(0.66, 0.16, 0.04, 0, 0.2, 0.31);    // front panel
  wood(0.66, 0.05, 0.04, 0, 0.3, -0.31);   // back rail
  wood(0.62, 0.05, 0.6, 0, 0.27, 0);       // seat deck
  const seat = box(0.6, 0.13, 0.56, fabric, { roughness: 0.95 });
  seat.position.set(0, 0.36, 0.03);
  g.add(seat);
  const back = box(0.58, 0.44, 0.13, fabric, { roughness: 0.95 });
  back.position.set(0, 0.64, -0.24);
  back.rotation.x = -0.16;
  g.add(back);
  return g;
}

// Potted Christmas tree: stacked fir tiers, baubles, gold star.
export function makeMiniTree() {
  const g = new THREE.Group();
  const pot = cyl(0.26, 0.2, 0.42, 0xb3202a);
  pot.position.y = 0.21;
  g.add(pot);
  const trunk = cyl(0.05, 0.05, 0.3, 0x7a5434);
  trunk.position.y = 0.55;
  g.add(trunk);
  const baubles = [0xe02b2b, 0xf2c230, 0x3d7fe0, 0xf1efe9];
  // tiers: [base y, radius, height], overlapping so it reads as one fir
  [[0.6, 0.55, 0.7], [1.0, 0.44, 0.6], [1.35, 0.33, 0.5], [1.65, 0.22, 0.45]].forEach(([y, r, h], t) => {
    const tier = new THREE.Mesh(new THREE.ConeGeometry(r, h, 10), mat(t % 2 ? 0x1f6b34 : 0x2a7d3c, { flatShading: true }));
    tier.position.y = y + h / 2;
    tier.castShadow = true;
    g.add(tier);
    // baubles hanging around the skirt of each tier
    const n = 6 - t;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + t * 0.7, c = baubles[(i + t) % baubles.length];
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), mat(c, { emissive: c, emissiveIntensity: 0.35, roughness: 0.3 }));
      b.position.set(Math.cos(a) * r * 0.85, y + h * 0.12, Math.sin(a) * r * 0.85);
      g.add(b);
    }
  });
  const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.1), mat(0xffd84a, { emissive: 0xffb400, emissiveIntensity: 0.8 }));
  star.position.y = 2.17;
  g.add(star);
  return g;
}

// handwriting straight on a wall: black marker, a little crooked (lines split on \n)
export function makeMarkerNote(text, width = 1.5) {
  const lines = text.split('\n');
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 150 * lines.length;
  const g = c.getContext('2d');
  g.font = "110px 'Marker Felt', 'Bradley Hand', 'Segoe Print', 'Comic Sans MS', cursive"; // whatever handwriting the machine has
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#15151a';
  lines.forEach((l, i) => g.fillText(l, 512, 75 + i * 150, 1000));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(width, (width * c.height) / c.width), new THREE.MeshBasicMaterial({ map: t, transparent: true }));
  m.rotation.z = -0.035;
  return m;
}

export function makePoster(text, color) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 320;
  const g = c.getContext('2d');
  g.fillStyle = color;
  g.fillRect(0, 0, 256, 320);
  g.strokeStyle = '#fff';
  g.lineWidth = 10;
  g.strokeRect(12, 12, 232, 296);
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.font = 'bold 34px Helvetica, Arial';
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const words = text.split('\n');
  words.forEach((w, i) => {
    const y = 150 - (words.length - 1) * 20 + i * 42;
    // an emoji in the line (e.g. "WE ❤") is drawn as our icon, centred with the text
    const [before, emoji] = w.split(/\s*([^\x00-\x7F]+)$/);
    const img = emoji && iconImage(emoji);
    if (!img) return g.fillText(w, 128, y);
    const tw = g.measureText(before).width, s = 34, gap = 8, x0 = 128 - (tw + gap + s) / 2;
    g.textAlign = 'left';
    g.fillText(before, x0, y);
    g.textAlign = 'center';
    whenIcon(img, () => { g.drawImage(img, x0 + tw + gap, y - s * 0.82, s, s); t.needsUpdate = true; });
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.75), new THREE.MeshStandardMaterial({ map: t }));
  return m;
}

// A small framed photograph for the office's table-top displays and lift art.
// The image loads asynchronously through Three's texture loader; keeping the
// frame as real geometry means it still has a convincing silhouette and shadow.
export function makePhotoPoster(url, { width = 1.5, height = 1, frame = 0.055 } = {}) {
  const g = new THREE.Group();
  const backing = box(width + frame * 2, height + frame * 2, 0.035, 0x171717, {
    roughness: 0.45,
    metalness: 0.15,
  });
  g.add(backing);

  const texture = new THREE.TextureLoader().load(url);
  texture.colorSpace = THREE.SRGBColorSpace;
  const photo = new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshStandardMaterial({ map: texture, roughness: 0.62, metalness: 0 })
  );
  photo.position.z = 0.021;
  photo.castShadow = true;
  g.add(photo);
  return g;
}

// The "Employee of the Month" board. One photograph of the whole board is the
// texture; every raised part (title plaque, month and name plates, portraits)
// shows its own rectangle of it, so the wording is exactly the picture's.
// All rectangles are in image pixels: [left, top, right, bottom].
const EOTM = {
  w: 1535, h: 1024, board: [24, 18, 1528, 978], title: [248, 56, 1314, 184],
  rows: [
    { month: [218, 264], name: [500, 541], cols: [[102, 281], [342, 520], [581, 755], [816, 993], [1053, 1228], [1287, 1461]] },
    { month: [583, 625], name: [867, 908], cols: [[102, 281], [342, 520], [582, 757], [817, 994], [1054, 1230], [1290, 1464]] },
  ],
};
// Building blocks for a wall piece made from one photograph. Rectangles are in
// image pixels; (cx, cy) is the pixel at the group's origin, s is metres per pixel.
function photoKit(g, url, iw, ih, s, cx, cy) {
  const texture = new THREE.TextureLoader().load(url);
  texture.colorSpace = THREE.SRGBColorSpace;
  // these hang on walls that face away from the sun, so everything carries some of its own light
  const picture = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.6, metalness: 0, emissive: 0xffffff, emissiveMap: texture, emissiveIntensity: 0.55 });
  const at = (x, y) => [(x - cx) * s, (cy - y) * s];
  const put = (m, x0, y0, x1, y1, z) => {
    m.position.set(...at((x0 + x1) / 2, (y0 + y1) / 2), z);
    g.add(m);
  };
  // a solid block over that rectangle, standing `depth` proud of z
  const block = (x0, y0, x1, y1, z, depth, color) => put(box(Math.abs(x1 - x0) * s, Math.abs(y1 - y0) * s, depth, color, { roughness: 0.55, emissive: color, emissiveIntensity: 0.5 }), x0, y0, x1, y1, z + depth / 2);
  // that rectangle of the photograph as a flat panel (not yet placed)
  const crop = (x0, y0, x1, y1) => {
    const geo = new THREE.PlaneGeometry((x1 - x0) * s, (y1 - y0) * s), uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (x0 + uv.getX(i) * (x1 - x0)) / iw, 1 - (y1 - uv.getY(i) * (y1 - y0)) / ih);
    return new THREE.Mesh(geo, picture);
  };
  const face = (x0, y0, x1, y1, z) => put(crop(x0, y0, x1, y1), x0, y0, x1, y1, z);
  // a raised plate with its piece of the photograph on the front
  const plate = (x0, y0, x1, y1, z, depth, color) => { block(x0, y0, x1, y1, z, depth, color); face(x0, y0, x1, y1, z + depth + 0.001); };
  // four bars around a rectangle, `t` pixels thick
  const frame = (x0, y0, x1, y1, t, z, depth, color) => {
    block(x0, y0, x1, y0 + t, z, depth, color);
    block(x0, y1 - t, x1, y1, z, depth, color);
    block(x0, y0 + t, x0 + t, y1 - t, z, depth, color);
    block(x1 - t, y0 + t, x1, y1 - t, z, depth, color);
  };
  return { at, block, crop, face, plate, frame };
}

export function makeEmployeeBoard(url, width = 1.8) {
  const g = new THREE.Group();
  const [bx0, by0, bx1, by1] = EOTM.board, s = width / (bx1 - bx0);
  const { block, face, plate, frame } = photoKit(g, url, EOTM.w, EOTM.h, s, (bx0 + bx1) / 2, (by0 + by1) / 2);

  const BACK = 0.03; // the walnut panel everything is mounted on
  block(bx0, by0, bx1, by1, 0, BACK, 0x3a180a);
  frame(bx0, by0, bx1, by1, 36, BACK, 0.03, 0x5a2a14);
  plate(...EOTM.title, BACK, 0.02, 0x231c15);
  for (const { month, name, cols } of EOTM.rows) {
    for (const [x0, x1] of cols) {
      // each month: a framed portrait with a brass plate above and below
      frame(x0 - 16, month[0] - 14, x1 + 16, name[1] + 14, 12, BACK, 0.032, 0x6a3418);
      face(x0 - 4, month[0] - 2, x1 + 4, name[1] + 2, BACK + 0.004);
      plate(x0, month[0], x1, month[1], BACK + 0.004, 0.012, 0xad7a29);
      plate(x0, name[0], x1, name[1], BACK + 0.004, 0.012, 0xad7a29);
    }
  }
  return g;
}

// The trophy wall: the game's own title screen in a gilt frame under two brass
// picture lights, and a first-place cup on a walnut shelf. The screen and the
// cup's plaque are rectangles of one picture (pixels below); everything else is
// modelled. The group's origin is the foot of the wall, +z out into the room.
const AWARD = { w: 1672, h: 941, screen: [160, 164, 1188, 700], plaque: [1327, 631, 1569, 728], shelf: 785, lamps: [450, 950], cup: 1440, left: 96, right: 1618 };
export function makeTrophyWall(url, width = 1.9, shelfTop = 0.98) {
  const g = new THREE.Group();
  const s = width / (AWARD.right - AWARD.left); // the frame's left edge to the cup's right handle fills the wall
  const { at, block, crop, face, frame } = photoKit(g, url, AWARD.w, AWARD.h, s, (AWARD.left + AWARD.right) / 2, AWARD.shelf + shelfTop / s);
  const GOLD = 0xd9a13a, WALNUT = 0x5a2c14;
  const gold = mat(0xf2bd3c, { roughness: 0.3, metalness: 0.25, emissive: 0x7a5810, emissiveIntensity: 1, side: THREE.DoubleSide });
  const add = (m, x, y, z, to = g) => { m.position.set(x, y, z); to.add(m); return m; };

  // --- shelf ---
  const SHELF = 0.34;
  add(box(width + 0.06, 0.055, SHELF, 0x8a5530, { roughness: 0.4, emissive: 0x8a5530, emissiveIntensity: 0.35 }), 0, shelfTop - 0.0275, SHELF / 2);

  // --- the framed screen: walnut, a gilt fillet, a dark bevel, then the picture ---
  const [x0, y0, x1, y1] = AWARD.screen;
  block(x0 - 60, y0 - 60, x1 + 60, y1 + 60, 0, 0.012, 0x120c08);
  face(x0, y0, x1, y1, 0.014);
  frame(x0 - 60, y0 - 60, x1 + 60, y1 + 60, 28, 0, 0.055, WALNUT);
  frame(x0 - 32, y0 - 32, x1 + 32, y1 + 32, 12, 0, 0.045, GOLD);
  frame(x0 - 20, y0 - 20, x1 + 20, y1 + 20, 20, 0, 0.03, 0x1c120c);
  // gilt corner brackets, each with a stud
  for (const [x, dx] of [[x0 - 66, 1], [x1 + 66, -1]]) {
    for (const [y, dy] of [[y0 - 66, 1], [y1 + 66, -1]]) {
      block(x, y, x + dx * 92, y + dy * 32, 0, 0.066, GOLD);
      block(x, y, x + dx * 32, y + dy * 92, 0, 0.066, GOLD);
      add(new THREE.Mesh(new THREE.SphereGeometry(0.011, 10, 8), gold), ...at(x + dx * 17, y + dy * 17), 0.068);
    }
  }
  // crest over the top rail: a navy shield with a little monitor, between laurels
  const [mx, cy] = at((x0 + x1) / 2, y0 - 52);
  const shield = (k, depth, material) => {
    const sh = new THREE.Shape();
    sh.moveTo(0, 0.07 * k);
    sh.lineTo(0.054 * k, 0.05 * k);
    sh.lineTo(0.052 * k, -0.012 * k);
    sh.quadraticCurveTo(0.044 * k, -0.05 * k, 0, -0.072 * k);
    sh.quadraticCurveTo(-0.044 * k, -0.05 * k, -0.052 * k, -0.012 * k);
    sh.lineTo(-0.054 * k, 0.05 * k);
    sh.closePath();
    add(new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false }), material), mx, cy, 0.05);
  };
  shield(1, 0.03, gold);
  shield(0.8, 0.036, mat(0x16264a, { roughness: 0.5, emissive: 0x16264a, emissiveIntensity: 0.6 }));
  add(new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.028, 0.004), gold), mx, cy + 0.008, 0.088);
  add(new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.017, 0.005), mat(0x16264a)), mx, cy + 0.008, 0.089);
  add(new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.012, 0.004), gold), mx, cy - 0.012, 0.088);
  add(new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.004, 0.004), gold), mx, cy - 0.019, 0.088);
  const leafGeo = new THREE.SphereGeometry(0.02, 8, 6);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const a = -0.75 + i * 0.4; // up the arc, from under the shield to beside its top
      const leaf = add(new THREE.Mesh(leafGeo, gold), mx + side * 0.092 * Math.cos(a), cy + 0.092 * Math.sin(a), 0.062);
      leaf.scale.set(1, 0.36, 0.3);
      leaf.rotation.z = side * (a + 1.05);
    }
  }
  // a blue gem between gilt wings on the bottom rail
  const [, by] = at(0, y1 + 44);
  const gem = add(new THREE.Mesh(new THREE.OctahedronGeometry(0.026), mat(0x2a62d8, { roughness: 0.2, emissive: 0x2a62d8, emissiveIntensity: 0.7 })), mx, by, 0.064);
  gem.scale.z = 0.5;
  for (const side of [-1, 1]) {
    add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.012, 0.012), gold), mx + side * 0.085, by, 0.062);
    add(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.008, 0.01), gold), mx + side * 0.075, by - 0.016, 0.06);
  }

  // --- two brass picture lights: an arm off the wall, a shade, a bulb, and real light on the frame ---
  for (const px of AWARD.lamps) {
    const [lx, ly] = at(px, 30);
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.012, 12), gold), lx, ly + 0.02, 0.006).rotation.x = Math.PI / 2;
    add(new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.2), gold), lx, ly + 0.02, 0.1);
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.058, 0.07, 14, 1, true), gold), lx, ly - 0.012, 0.19);
    add(new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 8), new THREE.MeshBasicMaterial({ color: 0xfff1c4 })), lx, ly - 0.04, 0.19);
    const light = add(new THREE.SpotLight(0xffd9a0, 2.4, 2.6, 1.05, 0.6, 1.4), lx, ly - 0.04, 0.2);
    add(light.target, lx, ly - 0.7, 0.02);
  }

  // --- the cup, on a walnut plinth with its brass plaque ---
  const T = add(new THREE.Group(), at(AWARD.cup, 0)[0], shelfTop, SHELF / 2);
  const wood = (w, h, d, color) => box(w, h, d, color, { roughness: 0.5, emissive: color, emissiveIntensity: 0.45 });
  add(wood(0.445, 0.065, 0.29, 0x3a1c0e), 0, 0.0325, 0, T);
  add(new THREE.Mesh(new THREE.BoxGeometry(0.415, 0.012, 0.262), gold), 0, 0.071, 0, T);
  add(wood(0.385, 0.16, 0.24, WALNUT), 0, 0.157, 0, T);
  add(wood(0.405, 0.014, 0.255, 0x6a3418), 0, 0.244, 0, T);
  const [px0, py0, px1, py1] = AWARD.plaque;
  add(new THREE.Mesh(new THREE.BoxGeometry((px1 - px0) * s + 0.008, (py1 - py0) * s + 0.008, 0.008), gold), 0, 0.157, 0.124, T);
  add(crop(px0, py0, px1, py1), 0, 0.157, 0.129, T);
  // foot, stem, knop and bowl turned on a lathe; the last points come back down inside, so it is hollow
  const profile = [[0.001, 0], [0.085, 0], [0.085, 0.012], [0.06, 0.02], [0.028, 0.045], [0.022, 0.07], [0.04, 0.082], [0.04, 0.092], [0.02, 0.105], [0.024, 0.14],
    [0.06, 0.165], [0.105, 0.21], [0.128, 0.28], [0.138, 0.36], [0.142, 0.405], [0.146, 0.412], [0.14, 0.414], [0.132, 0.4], [0.12, 0.3], [0.09, 0.22], [0.001, 0.19]];
  const CUP = 0.251;
  const cup = add(new THREE.Mesh(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 28), gold), 0, CUP, 0, T);
  cup.castShadow = true;
  for (const side of [-1, 1]) {
    const arc = Math.PI * 1.25;
    const handle = add(new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.012, 8, 18, arc), gold), side * 0.168, CUP + 0.3, 0, T);
    handle.rotation.z = (side > 0 ? 0 : Math.PI) - arc / 2;
    handle.scale.y = 1.45;
  }
  // "1st" in a laurel wreath, wrapped round the front of the bowl
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = '#3d1f02';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.font = 'bold 150px Georgia, "Times New Roman", serif';
  x.fillText('1', 104, 128);
  x.font = 'bold 60px Georgia, "Times New Roman", serif';
  x.fillText('st', 170, 98);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 9; i++) {
      const a = 0.3 + i * 0.25; // from the bottom of the wreath up each side
      x.save();
      x.translate(128 + side * 108 * Math.sin(a), 128 + 108 * Math.cos(a));
      x.rotate(-side * (a + 0.55));
      x.beginPath();
      x.ellipse(0, 0, 15, 6, 0, 0, Math.PI * 2);
      x.fill();
      x.restore();
    }
  }
  const first = new THREE.CanvasTexture(c);
  first.colorSpace = THREE.SRGBColorSpace;
  // a strip of the bowl's own curve, a hair outside it, so the lettering never sinks into the gold
  const strip = [[0.117, 0.24], [0.1313, 0.29], [0.1375, 0.34], [0.1427, 0.39]].map(([r, y]) => new THREE.Vector2(r, y));
  add(new THREE.Mesh(new THREE.LatheGeometry(strip, 20, -0.62, 1.24), new THREE.MeshBasicMaterial({ map: first, transparent: true, side: THREE.DoubleSide })), 0, CUP, 0, T);
  return g;
}

// Two unframed halves of one photograph. Each half has its own geometry UVs
// but shares a texture, so attaching them to a pair of sliding doors keeps the
// image seamless while closed and makes it separate naturally as they open.
export function makeSplitPhoto(url, { width = 0.92, height = width / 1.5, caption } = {}) {
  const texture = caption ? captionedPhoto(url, caption) : new THREE.TextureLoader().load(url);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.72, metalness: 0 });
  return [0, 1].map((half) => {
    const geometry = new THREE.PlaneGeometry(width / 2, height);
    const uv = geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 0.5 + half * 0.5);
    const panel = new THREE.Mesh(geometry, material);
    panel.castShadow = true;
    return panel;
  });
}

// Photo with a movie-poster tagline over a dark fade along the bottom.
// Westpac-style lettering for the lift-door caption: Montserrat ExtraBold, a free
// lookalike for the (licensed) Westpac typeface, bundled in public/fonts
let captionFont = null;
const loadCaptionFont = () => (captionFont ??= new FontFace('Westpac Lookalike', `url(${import.meta.env.BASE_URL}fonts/montserrat-800-latin.woff2)`, { weight: '800' })
  .load().then((f) => document.fonts.add(f)).catch(() => {})); // fall back to the system font

function captionedPhoto(url, caption) {
  const c = document.createElement('canvas');
  const tex = new THREE.Texture(); // image set on load, so it's uploaded once at full size
  const img = new Image();
  img.onload = async () => {
    await loadCaptionFont(); // measure and draw in the real font, or the line wrap is wrong
    c.width = img.width; c.height = img.height;
    const g = c.getContext('2d'), w = c.width, h = c.height;
    g.drawImage(img, 0, 0);
    const size = Math.round(w * 0.065);
    g.font = `800 ${size}px "Westpac Lookalike", system-ui, sans-serif`;
    // too wide for one line at this size: break at the space nearest the middle
    let lines = [caption];
    if (g.measureText(caption).width > w * 0.94) {
      const mid = caption.length / 2;
      const at = [...caption].reduce((best, ch, i) => (ch === ' ' && Math.abs(i - mid) < Math.abs(best - mid) ? i : best), -1);
      if (at > 0) lines = [caption.slice(0, at), caption.slice(at + 1)];
    }
    const top = h * 0.93 - (lines.length - 1) * size * 1.1;
    const fade = g.createLinearGradient(0, top - size * 2.2, 0, h);
    fade.addColorStop(0, 'rgba(0,0,0,0)');
    fade.addColorStop(1, 'rgba(0,0,0,0.85)');
    g.fillStyle = fade;
    g.fillRect(0, top - size * 2.2, w, h);
    g.textAlign = 'center';
    g.fillStyle = '#fff';
    g.shadowColor = 'rgba(0,0,0,0.9)';
    g.shadowBlur = w * 0.01;
    lines.forEach((line, i) => g.fillText(line, w / 2, top + i * size * 1.1, w * 0.94));
    tex.image = c;
    tex.needsUpdate = true;
  };
  img.src = url;
  return tex;
}

// ---------------------------------------------------------------------------
// Items
// ---------------------------------------------------------------------------
// the fire extinguisher: the one you pick up (the Incident Response Playbook) and the one in the player's hands
export function makeExtinguisher() {
  const g = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({ color: 0xd8261c, roughness: 0.35, metalness: 0.2 });
  const black = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.6 });
  const can = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.34, 14), red);
  can.castShadow = true;
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), red);
  cap.position.y = 0.17;
  const valve = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.12), black);
  valve.position.set(0, 0.25, 0.03);
  const horn = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.16, 10, 1, true), black);
  horn.rotation.x = -Math.PI / 2; // wide end forward
  horn.position.set(0, 0.25, 0.16);
  const nozzle = new THREE.Object3D();
  nozzle.position.set(0, 0.25, 0.25);
  g.add(can, cap, valve, horn, nozzle);
  g.userData.nozzle = nozzle;
  return g;
}

export function makeItemMesh(def) {
  const g = new THREE.Group();
  let base;
  if (def.container) {
    base = box(0.42, 0.06, 0.32, def.color);
    const tab = box(0.14, 0.06, 0.06, def.color);
    tab.position.set(-0.1, 0, -0.18);
    g.add(tab);
  } else if (def.tool) {
    base = makeExtinguisher();
    base.scale.setScalar(1.4);
    base.rotation.y = Math.PI / 2; // side-on, so the horn reads
    base.position.y = 0.17 * 1.4;
  } else if (def.name === 'Coffee') {
    base = cyl(0.09, 0.07, 0.2, 0xffffff);
    base.position.y = 0.08;
  } else {
    base = box(0.3, 0.08, 0.3, def.color);
  }
  g.add(base);
  const icon = emojiSprite(def.emoji, 0.46);
  icon.position.y = def.tool ? 0.95 : 0.42;
  g.add(icon);
  g.userData.icon = icon;
  return g;
}
