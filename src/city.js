// The world outside the office: Westpac Place (275 Kent St, Sydney) and its
// neighbourhood, stylised + distance-compressed so it reads from the game camera.
//
// Orientation: the map's "up" faces WEST towards Darling Harbour.
//   -z = west (water)   +z = east (Kent St / CBD core)
//   +x = north (Barangaroo, Harbour Bridge)   -x = south (Cockle Bay)
// The office floor is y = 0, roughly level 14 of the tower: about three quarters of
// the way up the Amex building across the road. 1 unit ≈ 1.5 m.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';

// Red "W" from the official Westpac logo (Westpac_logo.svg on Wikimedia Commons, fill #ed1a3a)
const WESTPAC_W = 'M 298.9375,517.98718 C 299.74873,518.32968 300.28125,520.42468 300.28125,520.42468 L 305.3125,537.92468 C 305.89249,540.11468 307.7275,541.26843 309.78125,541.26843 L 320.8125,541.26843 C 320.02252,541.12718 319.15625,538.79968 319.15625,538.79968 L 313.5625,521.39343 C 312.75748,518.73468 311.4,517.98718 309.34375,517.98718 L 298.9375,517.98718 z M 345.625,517.98718 C 343.56375,517.98718 342.23001,518.73468 341.4375,521.39343 L 335.8125,538.79968 C 335.8125,538.79968 334.95498,541.12718 334.15625,541.26843 L 345.1875,541.26843 C 347.25125,541.26843 349.06875,540.11468 349.65625,537.92468 L 354.6875,520.42468 C 354.6875,520.42468 355.23623,518.32968 356.0625,517.98718 L 345.625,517.98718 z M 321.375,518.11218 L 321.375,541.26843 L 333.65625,541.26843 L 333.65625,518.11218 L 321.375,518.11218 z';

export const GROUND = -34;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];

// ---------------------------------------------------------------------------
// Textures
// ---------------------------------------------------------------------------
function canvasTex(w, h, draw, repeat = true) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

function seeded(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// A small set of painted cloud textures gives us soft volume without
// the cost of transparent 3D particle fields (important on phones).
function cloudTexture(seed) {
  const rnd = seeded(seed);
  return canvasTex(512, 256, (g, w, h) => {
    const puff = (x, y, rx, ry, inner, outer) => {
      g.save();
      g.translate(x, y);
      g.scale(rx, ry);
      const grad = g.createRadialGradient(-0.12, -0.2, 0.04, 0, 0, 1);
      grad.addColorStop(0, inner);
      grad.addColorStop(0.62, inner);
      grad.addColorStop(1, outer);
      g.fillStyle = grad;
      g.beginPath();
      g.arc(0, 0, 1, 0, Math.PI * 2);
      g.fill();
      g.restore();
    };

    // A soft blue-grey underside gives the white billows just enough depth to
    // remain visible against the original overcast sky.
    for (let i = 0; i < 14; i++) {
      const x = 65 + i * 30 + (rnd() - 0.5) * 24;
      puff(x, 170 + rnd() * 20, 48 + rnd() * 48, 22 + rnd() * 18,
        'rgba(150,162,177,.5)', 'rgba(150,162,177,0)');
    }
    for (let i = 0; i < 22; i++) {
      const x = 48 + rnd() * 416;
      const arch = Math.abs(x - w / 2) / (w / 2);
      const y = 100 + arch * 48 + rnd() * 50;
      const size = 42 + rnd() * 48;
      puff(x, y, size, size * (0.55 + rnd() * 0.2),
        'rgba(232,237,242,.96)', 'rgba(205,214,224,0)');
    }
    for (let i = 0; i < 12; i++) {
      const x = 70 + rnd() * 372;
      const y = 86 + rnd() * 70;
      const size = 25 + rnd() * 37;
      puff(x, y, size, size * 0.62,
        'rgba(255,255,255,.98)', 'rgba(225,232,239,0)');
    }
  }, false);
}

function cloudSky(world) {
  const skyGeo = new THREE.SphereGeometry(1400, 32, 16);
  const cols = [];
  const top = new THREE.Color(0x8a9bb0), hor = new THREE.Color(0xb4bac4);
  const pos = skyGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const k = Math.max(0, pos.getY(i) / 1400);
    const c = hor.clone().lerp(top, Math.pow(k, 0.6));
    cols.push(c.r, c.g, c.b);
  }
  skyGeo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  const dome = new THREE.Mesh(skyGeo, new THREE.MeshBasicMaterial({
    vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false,
  }));
  dome.renderOrder = -10;
  world.add(dome);

  const cloudMaps = [cloudTexture(11), cloudTexture(29), cloudTexture(47)];
  const clouds = new THREE.Group();
  const sprites = [];
  const rnd = seeded(90210);
  for (let i = 0; i < 19; i++) {
    const angle = (i / 19) * Math.PI * 2 + (rnd() - 0.5) * 0.24;
    const radius = 390 + rnd() * 390;
    const y = 105 + rnd() * 260;
    const width = 120 + rnd() * 220;
    const cloud = new THREE.Sprite(new THREE.SpriteMaterial({
      map: cloudMaps[i % cloudMaps.length], transparent: true,
      opacity: 0.78 + rnd() * 0.18, depthWrite: false, fog: false,
    }));
    cloud.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
    cloud.scale.set(width, width * (0.38 + rnd() * 0.1), 1);
    cloud.renderOrder = -5;
    cloud.userData.baseY = y;
    cloud.userData.phase = rnd() * Math.PI * 2;
    clouds.add(cloud);
    sprites.push(cloud);
  }
  world.add(clouds);
  return { clouds, sprites };
}

// One texture tile = one structural bay wide x one floor high.
function curtainWall({ glass, mullion, spandrel, spandrelH = 0.28, vary = 0.1 }) {
  return canvasTex(64, 64, (g, w, h) => {
    g.fillStyle = mullion;
    g.fillRect(0, 0, w, h);
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, shade(glass, 1 + vary));
    grad.addColorStop(1, shade(glass, 1 - vary));
    g.fillStyle = grad;
    g.fillRect(3, 3, w - 6, h * (1 - spandrelH) - 3);
    g.fillStyle = spandrel;
    g.fillRect(0, h * (1 - spandrelH), w, h * spandrelH);
  });
}

function punchedWindows({ wall, glass, cols = 2, winW = 0.55, winH = 0.55 }) {
  return canvasTex(64, 64, (g, w, h) => {
    g.fillStyle = wall;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < cols; i++) {
      const cw = w / cols;
      g.fillStyle = glass;
      g.fillRect(i * cw + (cw * (1 - winW)) / 2, h * 0.18, cw * winW, h * winH);
    }
  });
}

function shade(hex, k) {
  const c = new THREE.Color(hex);
  c.multiplyScalar(k);
  return `#${c.getHexString()}`;
}

function streetTexture() {
  // one tile = one 30x30 city block, roads around the edge
  return canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#2c2f33'; // asphalt
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#a7a49a'; // footpath
    g.fillRect(12, 12, w - 24, h - 24);
    g.fillStyle = '#8f8d86'; // block / plaza
    g.fillRect(16, 16, w - 32, h - 32);
    g.fillStyle = '#e9e6d8'; // lane markings
    for (let i = 0; i < w; i += 12) {
      g.fillRect(i, 0, 6, 1.5);
      g.fillRect(0, i, 1.5, 6);
    }
    g.fillStyle = '#d9d9d9'; // pedestrian crossings
    for (let i = 0; i < 5; i++) {
      g.fillRect(14 + i * 3, 2, 1.5, 9);
      g.fillRect(2, 14 + i * 3, 9, 1.5);
    }
  });
}

// ---------------------------------------------------------------------------
// Geometry helpers
// ---------------------------------------------------------------------------
// Box whose UVs are in "bays x floors" so facade textures tile at true scale.
function facadeBox(w, h, d, bay = 1, floor = 1) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) {
    const [du, dv] = dims[f];
    for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      uv.setXY(i, (uv.getX(i) * du) / bay, (uv.getY(i) * dv) / floor);
    }
  }
  return geo;
}

function lambert(opts) {
  return new THREE.MeshLambertMaterial(opts);
}

const roofMat = lambert({ color: 0x9a9b9c });
const plantMat = lambert({ color: 0xb9babb });

function addBuilding(scene, { x, z, w, d, h, mats, base = GROUND, roofKit = true }) {
  const m = new THREE.Mesh(facadeBox(w, h, d), mats);
  m.position.set(x, base + h / 2, z);
  scene.add(m);
  if (roofKit && w > 6 && d > 6) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(w * rand(0.25, 0.45), rand(1.2, 2.5), d * rand(0.25, 0.45)), plantMat);
    p.position.set(x + rand(-w, w) * 0.15, base + h + p.geometry.parameters.height / 2, z + rand(-d, d) * 0.15);
    scene.add(p);
  }
  return m;
}

function roundedRect(w, d, r) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -d / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + d - r);
  s.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
  s.lineTo(x + r, y + d);
  s.quadraticCurveTo(x, y + d, x, y + d - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

// Vertical prism from a 2D shape (shape x -> world x, shape y -> world -z).
function prism(shape, h, mat, segs = 8) {
  const geo = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false, curveSegments: segs });
  geo.rotateX(-Math.PI / 2);
  return new THREE.Mesh(geo, mat);
}

// ---------------------------------------------------------------------------
// Landmarks
// ---------------------------------------------------------------------------
let wpGlass;
function westpacGlass() {
  if (!wpGlass) {
    const tex = curtainWall({ glass: '#3f6f86', mullion: '#c9d3d8', spandrel: '#2c4756', spandrelH: 0.3 });
    tex.repeat.set(1 / 1.5, 1 / 2.5);
    wpGlass = lambert({ map: tex });
  }
  return wpGlass;
}

function westpacPlace(scene, W, H, liftX) {
  // Blue-green glass curtain wall with a spandrel band at every floor.
  const glass = westpacGlass();
  const mats = [glass, glass, roofMat, roofMat, glass, glass];

  // main tower under our floor
  const tower = new THREE.Mesh(facadeBox(W, -GROUND - 0.05, H, 1, 1), mats);
  tower.position.set(0, GROUND / 2 - 0.05, 0);
  scene.add(tower);
  // slab edge just under the office floor
  const slab = new THREE.Mesh(new THREE.BoxGeometry(W + 0.3, 0.5, H + 0.3), lambert({ color: 0xdfe3e6 }));
  slab.position.y = -0.3;
  scene.add(slab);

  // The Westpac logo on the south (Kent St) face, just under our floor.
  // Exact vector path of the red W from Westpac_logo.svg (Wikimedia Commons).
  const { paths } = new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${WESTPAC_W}"/></svg>`);
  const logoW = 16, depth = 0.6;
  const s = logoW / 57.125; // the W is 57.125 x 23.28 SVG units, origin (298.9375, 517.98718)
  const red = new THREE.MeshStandardMaterial({ color: 0xed1a3a, emissive: 0x4a0812, roughness: 0.45 });
  for (const shape of SVGLoader.createShapes(paths[0])) {
    const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 10 });
    geo.translate(-(298.9375 + 57.125 / 2), -517.98718, 0);
    geo.scale(s, -s, -1); // SVG y points down; flipping z too keeps the faces the right way out
    geo.translate(0, -1.3, H / 2 + depth);
    scene.add(new THREE.Mesh(geo, red));
  }

  // Westpac Place is two connected towers: the lower north tower sits beside us
  const northH = -GROUND * 0.7;
  addBuilding(scene, { x: W / 2 + 10, z: 0, w: 18, d: H + 4, h: northH, mats });
  // glazed link between them, a few floors below the north tower's roof
  const link = new THREE.Mesh(new THREE.BoxGeometry(4, 8, 6), lambert({ color: 0x5d8aa0 }));
  link.position.set(W / 2 + 0.5, GROUND + northH - 6, 0);
  scene.add(link);
  // podium + forecourt on Kent St, in three pieces: a recess is left open at the lift, so its glass
  // shaft runs all the way down to a door on the pavement (where the town hall intro starts)
  const pod = { h: 8, mats: [glass, glass, lambert({ color: 0x7f8c86 }), roofMat, glass, glass], roofKit: false };
  const x0 = 4 - (W + 26) / 2, x1 = 4 + (W + 26) / 2, D = H + 10, a = liftX - 2.4, b = liftX + 2.4;
  addBuilding(scene, { ...pod, x: (x0 + a) / 2, z: 0, w: a - x0, d: D });
  addBuilding(scene, { ...pod, x: (b + x1) / 2, z: 0, w: x1 - b, d: D });
  addBuilding(scene, { ...pod, x: liftX, z: (H / 2 - 1 - D / 2) / 2, w: b - a, d: D / 2 + H / 2 - 1 }); // behind the recess, back wall inside the tower
}

function amexBuilding(scene) {
  // 12 Shelley St, King Street Wharf (CoxCrone, 11 storeys, ~48 m). Wedge-shaped
  // footprint (OSM way 335696947): straight west face on Shelley St, wide north
  // end, and a long diagonal east face tracking the Western Distributor. North
  // and west are near-black glass + zinc with orange frames and an orange crown;
  // east is charcoal precast with punched windows behind the orange
  // "chopsticks"; south is solid charcoal precast.
  const cx = -8, cz = -48, h = 46; // taller than the real 11 storeys; our floor sits in its upper half
  // footprint corners [x north, z east], metres / 1.5, relative to (cx, cz)
  const NW = [14.5, -14], NE = [16.5, 13.5], SE = [-16, 2], SW = [-17.5, -11];
  const pts = [NW, NE, SE, SW].map(([x, z]) => [cx + x, cz + z]);
  const [mx, mz] = [pts.reduce((a, p) => a + p[0], 0) / 4, pts.reduce((a, p) => a + p[1], 0) / 4];

  const gz = curtainWall({ glass: '#1d262e', mullion: '#3b434a', spandrel: '#e2611c', spandrelH: 0.12, vary: 0.2 });
  gz.repeat.set(1 / 1.8, 1 / 2.9);
  const glassZinc = lambert({ map: gz });
  const pc = punchedWindows({ wall: '#5c6065', glass: '#26323b', cols: 3, winW: 0.5, winH: 0.5 });
  pc.repeat.set(1 / 3.5, 1 / 2.9);
  const precastWin = lambert({ map: pc });
  const precast = lambert({ color: 0x5f6368 });
  const orange = lambert({ color: 0xec661e });

  // one flat facade between two footprint corners, facing away from the centre
  const wall = (a, b, mat) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let nx = b[1] - a[1], nz = -(b[0] - a[0]);
    if (nx * ((a[0] + b[0]) / 2 - mx) + nz * ((a[1] + b[1]) / 2 - mz) < 0) { nx = -nx; nz = -nz; }
    const geo = new THREE.PlaneGeometry(len, h);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * len, uv.getY(i) * h);
    const m = new THREE.Mesh(geo, mat);
    m.position.set((a[0] + b[0]) / 2, GROUND + h / 2, (a[1] + b[1]) / 2);
    m.rotation.y = Math.atan2(nx, nz);
    scene.add(m);
    return { len, angle: m.rotation.y, n: [nx / len, nz / len] };
  };
  const [pNW, pNE, pSE, pSW] = pts;
  const north = wall(pNW, pNE, glassZinc);
  const east = wall(pNE, pSE, precastWin);
  wall(pSE, pSW, precast);
  const west = wall(pSW, pNW, glassZinc);

  const roof = new THREE.Mesh(new THREE.ShapeGeometry(shapeFrom(pts)), roofMat);
  roof.rotation.x = -Math.PI / 2;
  roof.position.y = GROUND + h;
  scene.add(roof);
  const plant = new THREE.Mesh(new THREE.BoxGeometry(9, 2.5, 7), plantMat);
  plant.position.set(mx + 3, GROUND + h + 1.25, mz - 2);
  scene.add(plant);

  // orange crown wrapping the top of the glass faces
  for (const [a, b, f] of [[pNW, pNE, north], [pSW, pNW, west]]) {
    const c = new THREE.Mesh(new THREE.BoxGeometry(f.len + 1.2, 2.6, 1.2), orange);
    c.position.set((a[0] + b[0]) / 2 + f.n[0] * 0.4, GROUND + h - 0.9, (a[1] + b[1]) / 2 + f.n[1] * 0.4);
    c.rotation.y = f.angle;
    scene.add(c);
  }

  // leaning, irregularly spaced chopsticks standing just off the east face,
  // all stopping short of the sign band at the top
  const signW = 20, signH = 2.4;
  for (let t = 1; t < east.len - 0.5; t += rand(0.8, 2.2)) {
    const k = t / east.len, len = h - signH - 1 - rand(0, 4);
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.35, len, 0.35), orange);
    m.position.set(
      pNE[0] + (pSE[0] - pNE[0]) * k + east.n[0] * 1.1,
      GROUND + len / 2,
      pNE[1] + (pSE[1] - pNE[1]) * k + east.n[1] * 1.1,
    );
    m.rotation.set(0, east.angle, rand(-0.09, 0.09));
    scene.add(m);
  }

  // "AMERICAN EXPRESS" in white letters at the top right (north end) of the east
  // face, the side we look at from Westpac Place, mounted just proud of the chopsticks
  const signK = (signW / 2 + 1.5) / east.len; // sign centre, as a fraction along NE -> SE
  const signTex = canvasTex(1024, 128, (g, w, hh) => {
    g.fillStyle = g.strokeStyle = '#ffffff';
    g.font = '900 88px "Helvetica Neue", Helvetica, Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 5; // a white outline on top of the heaviest weight: thicker strokes
    g.lineJoin = 'round';
    g.fillText('AMERICAN EXPRESS', w / 2, hh / 2 + 4, w - 40);
    g.strokeText('AMERICAN EXPRESS', w / 2, hh / 2 + 4, w - 40);
  }, false);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(signW, signH), lambert({ map: signTex, transparent: true, alphaTest: 0.1 }));
  sign.position.set(
    pNE[0] + (pSE[0] - pNE[0]) * signK + east.n[0] * 1.6,
    GROUND + h - signH / 2 - 0.6,
    pNE[1] + (pSE[1] - pNE[1]) * signK + east.n[1] * 1.6,
  );
  sign.rotation.y = east.angle;
  scene.add(sign);
}

function internationalTower(scene, { x, z, h, w, d, rot, fins }) {
  // Rogers Stirk Harbour: rounded corners, dark tinted glass, three stacked
  // sections, red/yellow vertical fins as brise-soleil, white expressed core.
  const g = new THREE.Group();
  g.position.set(x, GROUND, z);
  g.rotation.y = rot;
  scene.add(g);
  const tex = curtainWall({ glass: '#26323b', mullion: '#55616a', spandrel: '#1d262d', spandrelH: 0.2, vary: 0.25 });
  tex.repeat.set(1 / 1.5, 1 / 2.6);
  const glass = lambert({ map: tex });
  const white = lambert({ color: 0xf1f1ee });
  const finMats = fins.map((c) => lambert({ color: c }));

  const secH = h / 3;
  const offsets = [[0, 0, 1], [1.5, -1, 0.95], [-1, 0.8, 0.9]];
  offsets.forEach(([ox, oz, s], i) => {
    const sw = w * s, sd = d * s;
    const sec = prism(roundedRect(sw, sd, 4), secH - 1.2, glass);
    sec.position.set(ox, i * secH, oz);
    g.add(sec);
    const band = prism(roundedRect(sw - 0.8, sd - 0.8, 3.6), 1.2, white);
    band.position.set(ox, i * secH + secH - 1.2, oz);
    g.add(band);
    // fins on the long east face and the north end
    const fm = finMats[i % finMats.length];
    const gap = 2.6, thick = 0.18;
    for (let t = -sw / 2 + 4; t <= sw / 2 - 4; t += gap) {
      const f = new THREE.Mesh(new THREE.BoxGeometry(thick, secH - 2, 0.9), fm);
      f.position.set(ox + t, i * secH + (secH - 2) / 2 + 0.4, oz + sd / 2 + 0.6);
      g.add(f);
    }
    for (let t = -sd / 2 + 4; t <= sd / 2 - 4; t += gap) {
      const f = new THREE.Mesh(new THREE.BoxGeometry(0.9, secH - 2, thick), fm);
      f.position.set(ox + sw / 2 + 0.6, i * secH + (secH - 2) / 2 + 0.4, oz + t);
      g.add(f);
    }
  });
  // expressed white service core on the harbour (west) side
  const core = new THREE.Mesh(new THREE.BoxGeometry(w * 0.35, h + 5, 3), white);
  core.position.set(0, (h + 5) / 2, -d / 2 - 1.2);
  g.add(core);
  const crown = new THREE.Mesh(new THREE.BoxGeometry(w * 0.5, 4, d * 0.4), white);
  crown.position.set(0, h + 2, 0);
  g.add(crown);
}

function crownSydney(scene, x, z) {
  // One Barangaroo: a sculpted, twisting three-petal glass tower.
  const H = 175, N = 34;
  const mat = lambert({ color: 0xdce7ee });
  const edge = lambert({ color: 0xf7fafc });
  const petal = (r) => {
    const s = new THREE.Shape();
    for (let i = 0; i <= 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      const rr = r * (1 + 0.22 * Math.cos(3 * a));
      const px = Math.cos(a) * rr, py = Math.sin(a) * rr;
      if (i === 0) s.moveTo(px, py); else s.lineTo(px, py);
    }
    return s;
  };
  for (let i = 0; i < N; i++) {
    const t = i / N;
    const r = 7 * (0.72 + 0.5 * Math.sin(Math.PI * Math.pow(t, 0.85)));
    const m = prism(petal(r), H / N - 0.25, i % 6 === 5 ? edge : mat, 4);
    m.position.set(x, GROUND + 10 + t * H, z);
    m.rotation.y = t * 1.1;
    scene.add(m);
  }
  addBuilding(scene, { x, z, w: 26, d: 22, h: 10, mats: lambert({ color: 0xcfd6da }), roofKit: false });
}

function aonTower(scene) {
  // Maritime Trade Towers, 201-207 Kent St (Peddle Thorp, 1988): Aon Tower is
  // 128 m / 35 floors of dark tinted glass on all four sides, with the 24-floor
  // 207 Kent St beside it and a 5-storey wing on its north. They stand north of
  // us; nudged west of the true line so the whole footprint stays at z < -2,
  // clear of every sightline from our floor to the Harbour Bridge (z > 0 here).
  const x = 78, z = -13, w = 22, h = 85;
  const tex = curtainWall({ glass: '#2f4250', mullion: '#8d989f', spandrel: '#22303a', spandrelH: 0.25, vary: 0.2 });
  tex.repeat.set(1 / 1.5, 1 / 2.4);
  const glass = lambert({ map: tex });
  const mats = [glass, glass, roofMat, roofMat, glass, glass];
  addBuilding(scene, { x, z, w, d: w, h, mats, roofKit: false });
  addBuilding(scene, { x: x - 23, z: z + 1, w: 16, d: 16, h: 58, mats }); // 207 Kent St
  addBuilding(scene, { x: x + 16, z, w: 10, d: 18, h: 12, mats, roofKit: false }); // north wing
  // plant-room crown carrying the red Aon logo, facing us (south) and Kent St (east)
  const crownH = 5, cw = w - 3;
  const crown = new THREE.Mesh(new THREE.BoxGeometry(cw, crownH, cw), lambert({ color: 0xe4e6e6 }));
  crown.position.set(x, GROUND + h + crownH / 2, z);
  scene.add(crown);
  const signTex = canvasTex(256, 128, (g, sw, sh) => {
    g.fillStyle = '#eb0017'; // Aon red
    g.font = 'bold 120px "Helvetica Neue", Helvetica, Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('AON', sw / 2, sh / 2 + 8, sw - 16);
  }, false);
  const signMat = lambert({ map: signTex, transparent: true, alphaTest: 0.1 });
  for (const [dx, dz, ry] of [[-1, 0, -Math.PI / 2], [0, 1, 0]]) {
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(8, 4), signMat);
    sign.position.set(x + dx * (cw / 2 + 0.05), GROUND + h + crownH / 2, z + dz * (cw / 2 + 0.05));
    sign.rotation.y = ry;
    scene.add(sign);
  }
}

function harbourBridge(scene) {
  // Sydney Harbour Bridge, modelled from photos, in its real proportions (503 m
  // span, arch top 134 m, deck 49 m, pylons 89 m): a two-hinged steel arch truss,
  // deep at the ends and shallow at the crown, with the bottom chord springing
  // from hinges at the shoreline. The deck runs through the arch, hung from it
  // in the middle and propped on posts near the ends. Granite pylons, a pair at
  // each end, then steel truss approach spans on granite piers. Hinges sit on
  // the south (CBD) and north shores either side of the water.
  const L = 160, k = L / 503; // span in units, units per metre
  const g = new THREE.Group();
  g.position.set(215, GROUND, 40);
  scene.add(g);
  const steelMat = lambert({ color: 0x8b9297 });
  const stoneTex = canvasTex(64, 64, (c, w, h) => {
    c.fillStyle = '#e6dcc2';
    c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(120, 100, 70, 0.3)'; // stone courses
    for (let y = 0; y < h; y += 8) c.fillRect(0, y, w, 1);
  });
  stoneTex.repeat.set(1, 6);
  const granite = lambert({ map: stoneTex });
  const dark = lambert({ color: 0x3a3226 });

  const steel = [], stone = [], holes = [], rails = [];
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const beam = (p, q, w, list = steel) => {
    const geo = new THREE.BoxGeometry(w, p.distanceTo(q), w);
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), q.clone().sub(p).normalize()));
    list.push(geo.translate((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2));
  };
  const box = (x, y, z, w, h, d, list = stone) => list.push(new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z));

  const deckY = 49 * k, W = 49 * k, trussZ = 15 * k; // the two arch trusses are 30 m apart, the deck overhangs them
  const hinge = 2, crownTop = 134 * k, crownBot = 116 * k, endTop = hinge + 57 * k;
  const top = (x) => endTop + (crownTop - endTop) * (1 - (2 * x / L) ** 2);
  const bot = (x) => hinge + (crownBot - hinge) * (1 - (2 * x / L) ** 2);
  const P = 28; // panels
  const xs = Array.from({ length: P + 1 }, (_, i) => -L / 2 + (i / P) * L);

  for (const z of [-trussZ, trussZ]) {
    xs.forEach((x, i) => {
      beam(V(x, bot(x), z), V(x, top(x), z), 0.5); // posts
      if (i < P) {
        const n = xs[i + 1];
        beam(V(x, top(x), z), V(n, top(n), z), 1.1); // top chord
        beam(V(x, bot(x), z), V(n, bot(n), z), 1.4); // bottom chord
        // diagonals lean towards the crown on each half
        if (x + n < 0) beam(V(x, bot(x), z), V(n, top(n), z), 0.4);
        else beam(V(x, top(x), z), V(n, bot(n), z), 0.4);
      }
      // hangers down to the deck in the middle, posts up to it near the ends
      if (Math.abs(x) < L / 2 - 0.1) beam(V(x, bot(x), z), V(x, deckY, z), bot(x) > deckY ? 0.25 : 0.6);
    });
  }
  // wind bracing between the two trusses
  xs.forEach((x, i) => {
    beam(V(x, top(x), -trussZ), V(x, top(x), trussZ), 0.4);
    if (bot(x) > deckY + 2) beam(V(x, bot(x), -trussZ), V(x, bot(x), trussZ), 0.4);
    if (i < P) {
      const n = xs[i + 1];
      beam(V(x, top(x), -trussZ), V(n, top(n), trussZ), 0.25);
      beam(V(x, top(x), trussZ), V(n, top(n), -trussZ), 0.25);
    }
  });
  // flags on the crown
  for (const dz of [-1.2, 1.2]) beam(V(0, crownTop, dz), V(0, crownTop + 3, dz), 0.1);

  // deck through the arch and over both approaches
  const pylonX = L / 2 + 4.5, approach = 34, end = pylonX + 4 + approach;
  box(0, deckY - 1.2, 0, 2 * end, 1.2, W, steel);
  for (const z of [-W / 2, W / 2]) beam(V(-end, deckY + 0.5, z), V(end, deckY + 0.5, z), 0.25, rails); // parapets

  for (const sx of [-1, 1]) {
    // hinge bearings on the shore
    box(sx * (L / 2 + 1), 0, 0, 6, hinge + 0.5, 2 * trussZ + 4);
    // pylons, one either side of the deck: plinth, tapering shaft, string course,
    // upper stage with its arched opening facing along the bridge, stepped cap
    for (const sz of [-1, 1]) {
      const px = sx * pylonX, pz = sz * (W / 2 + 3.2);
      const H = 89 * k;
      box(px, 0, pz, 9, 3, 7.4);
      box(px, 3, pz, 8, H * 0.62, 6.4);
      box(px, 3 + H * 0.62, pz, 8.4, 0.7, 6.8);
      box(px, 3.7 + H * 0.62, pz, 7.4, H * 0.25, 5.8);
      box(px, 3.7 + H * 0.87, pz, 7.8, 0.6, 6.2);
      box(px, 4.3 + H * 0.87, pz, 6, 1.4, 4.6);
      for (const fx of [-1, 1]) box(px + fx * 3.72, 3.7 + H * 0.62 + 1.5, pz, 0.1, H * 0.15, 2.4, holes); // arched opening
    }
    // approach spans: a Warren truss under each deck edge, on granite piers
    const x0 = sx * (pylonX + 4), x1 = sx * end, d = 4;
    for (const z of [-W / 2 + 1, W / 2 - 1]) {
      beam(V(x0, deckY - 1.2 - d, z), V(x1, deckY - 1.2 - d, z), 0.6);
      const n = 10;
      for (let i = 0; i < n; i++) {
        const xa = x0 + ((x1 - x0) * i) / n, xb = x0 + ((x1 - x0) * (i + 1)) / n;
        beam(V(xa, deckY - 1.2 - (i % 2 ? 0 : d), z), V(xb, deckY - 1.2 - (i % 2 ? d : 0), z), 0.35);
      }
    }
    for (let i = 1; i <= 3; i++) box(x0 + ((x1 - x0) * i) / 3, 0, 0, 3, deckY - 1.2 - d, W - 1);
  }

  g.add(new THREE.Mesh(mergeGeometries(steel), steelMat));
  g.add(new THREE.Mesh(mergeGeometries(stone), granite));
  g.add(new THREE.Mesh(mergeGeometries(holes), dark));
  g.add(new THREE.Mesh(mergeGeometries(rails), lambert({ color: 0x5c6268 })));
}

function sydneyTower(scene, x, z) {
  // Centrepoint (Sydney Tower Eye), Pitt & Market St, south-east of us, modelled
  // from photos: a thin bronze core in a lattice of bronze cables (fanned out to
  // the Westfield roof, pinched in up top), a gold turret with dark window bands
  // that flares slightly outwards, a dark underside, a narrower gold upper drum
  // with the red Westfield sign and a ring of white dishes, then a white spire
  // with an antenna cage. Height compressed so the turret sits in frame from our floor.
  const g = new THREE.Group();
  g.position.set(x, GROUND, z);
  scene.add(g);
  const podium = lambert({ color: 0xd9d3c4 });
  const glass = lambert({ color: 0x33414b });
  const bronze = lambert({ color: 0x4a2f1c });
  const cableMat = lambert({ color: 0xd9b980 });
  const gold = lambert({ color: 0xe8d29c }); // pale champagne anodised cladding
  // turret windows: dark panes between gold mullions, wrapped round each window band
  const winTex = canvasTex(32, 32, (c, w, h) => {
    c.fillStyle = '#e8d29c';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#1e2429';
    c.fillRect(3, 1, w - 6, h - 2);
  });
  winTex.repeat.set(56, 1);
  const windows = lambert({ map: winTex });
  const dark = lambert({ color: 0x23282c });
  const white = lambert({ color: 0xf2f2ee });
  const cyl = (r1, r2, h, y, mat, segs = 32) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, segs), mat);
    m.position.y = y + h / 2;
    g.add(m);
    return m;
  };
  const ring = (r, y, tube, mat) => {
    const m = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 6, 32), mat);
    m.rotation.x = Math.PI / 2;
    m.position.y = y;
    g.add(m);
  };
  const rod = (from, to, r) => {
    const geo = new THREE.CylinderGeometry(r, r, from.distanceTo(to), 4);
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize()));
    return geo.translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2);
  };
  const at = (r, a, y) => new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);

  // Westfield Sydney podium: a pale block with a dark glazed band
  const podH = 10, shaftTop = 132, collar = podH + (shaftTop - podH) * 0.4;
  const pod = new THREE.Mesh(new THREE.BoxGeometry(26, podH, 26), podium);
  pod.position.y = podH / 2;
  const band = new THREE.Mesh(new THREE.BoxGeometry(26.2, 2.4, 26.2), glass);
  band.position.y = podH * 0.62;
  g.add(pod, band);

  // core
  cyl(2, 2, shaftTop - podH, podH, bronze, 16);
  // cables: a wide fan from the podium roof up to a collar, then two opposite-twisted
  // sets from the collar to the turret, which cross into the lattice (a hyperboloid)
  const cables = [];
  const N = 18;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    cables.push(rod(at(8, a, podH), at(3.6, a, collar), 0.07));
    for (const twist of [0.7, -0.7]) cables.push(rod(at(3.6, a, collar), at(4, a + twist, shaftTop), 0.06));
  }
  g.add(new THREE.Mesh(mergeGeometries(cables), cableMat));
  ring(3.7, collar, 0.3, bronze);
  ring(3.4, collar + (shaftTop - collar) * 0.6, 0.2, bronze);

  // turret underside: lift collar, then a broad dark dish
  cyl(4.1, 4.1, 1.2, shaftTop, dark);
  cyl(7.8, 4, 2.6, shaftTop + 1.2, dark);
  // main turret: gold, flaring outwards, with four dark window bands
  let y = shaftTop + 3.8;
  const bodyH = 10.8, r0 = 7.8, r1 = 8.6;
  const rAt = (yy) => r0 + ((yy - (shaftTop + 3.8)) / bodyH) * (r1 - r0);
  for (const [h, mat] of [[1.6, gold], [1.1, windows], [1.4, gold], [1.1, windows], [1.4, gold], [1.1, windows], [1.4, gold], [1.1, windows], [0.6, gold]]) {
    cyl(rAt(y + h), rAt(y), h, y, mat);
    y += h;
  }
  // Skywalk: railing round the roof edge and a platform poking out over it
  ring(r1 - 0.2, y + 0.6, 0.06, white);
  const sky = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.3, 1.6), white);
  sky.position.set(r1 + 0.4, y + 0.1, 0);
  g.add(sky);
  cyl(r1 - 0.4, r1, 0.3, y, gold); // roof deck

  // upper drum with the Westfield sign, facing our office
  const upR = 4.8, upY = y + 0.3;
  cyl(upR, upR, 5, upY, gold);
  const signTex = canvasTex(512, 128, (c, w, h) => {
    c.fillStyle = '#e1251b';
    c.font = 'italic bold 104px Georgia, "Times New Roman", serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('Westfield', w / 2, h / 2 + 6, w - 16);
  }, false);
  const arc = 1.5;
  const face = Math.atan2(-x, -z); // CylinderGeometry angle that points back at us (the origin)
  const sign = new THREE.Mesh(
    new THREE.CylinderGeometry(upR + 0.15, upR + 0.15, 2.8, 24, 1, true, face - arc / 2, arc),
    lambert({ map: signTex, transparent: true, alphaTest: 0.1 }),
  );
  sign.position.y = upY + 2.4;
  g.add(sign);
  // ring of white dishes, then the cap: grey ribbed underside, gold top
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const d = new THREE.Mesh(new THREE.SphereGeometry(0.4, 6, 4), white);
    d.position.copy(at(upR + 0.3, a, upY + 5.4));
    g.add(d);
  }
  cyl(5.6, 4.8, 1, upY + 5, lambert({ color: 0x9a9890 }));
  cyl(5.6, 5.6, 2, upY + 6, gold);
  y = upY + 8;
  // roof antennas and the spire with its antenna cage
  const sticks = [];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2, r = 2.5 + (i % 3) * 1.1;
    sticks.push(rod(at(r, a, y), at(r, a, y + 1.5 + (i % 4) * 0.6), 0.06));
  }
  g.add(new THREE.Mesh(mergeGeometries(sticks), white));
  cyl(0.7, 1.1, 4, y, white, 12);
  cyl(0.35, 0.5, 14, y + 4, white, 8);
  cyl(1, 1, 3, y + 18, white, 6); // antenna cage
  cyl(0.12, 0.12, 4, y + 21, white, 4); // lightning rod
}

function ferry(scene) {
  const g = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.BoxGeometry(9, 1.4, 3), lambert({ color: 0x1f6b3a }));
  hull.position.y = 0.7;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(6.5, 1.4, 2.6), lambert({ color: 0xf1e6c8 }));
  cabin.position.y = 2.1;
  const trim = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.3, 2.7), lambert({ color: 0xf2c230 }));
  trim.position.y = 2.9;
  g.add(hull, cabin, trim);
  scene.add(g);
  return g;
}

// ---------------------------------------------------------------------------
// Land & water
// ---------------------------------------------------------------------------
// Darling Harbour + the main harbour, as one polygon (x, z).
const WATER = [
  [-160, -175], [-160, -140], [-95, -138], [-50, -135], [-15, -132], [8, -125], [18, -110],
  [70, -100], [108, -95], [122, -60], [126, -20], [130, 60], [135, 160], [300, 160],
  [300, -420], [-160, -420],
];
const SHORE = WATER.slice(1, 14); // the wharf edge, from Cockle Bay round to Dawes Point
function inPoly(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
const PYRMONT = { x0: -400, x1: 105, z0: -420, z1: -178 };
const NORTH_SHORE = { x0: 300, x1: 700, z0: -420, z1: 420 };
const inRect = (x, z, r) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;
function isLand(x, z) {
  if (inRect(x, z, PYRMONT) || inRect(x, z, NORTH_SHORE)) return true;
  return !inPoly(x, z, WATER);
}

function shapeFrom(points) {
  const s = new THREE.Shape();
  points.forEach(([x, z], i) => (i ? s.lineTo(x, -z) : s.moveTo(x, -z)));
  return s;
}

// ---------------------------------------------------------------------------
// Collapse every static mesh under `root` into one mesh per material.
function mergeStatic(root) {
  root.updateMatrixWorld(true);
  const buckets = new Map();
  root.traverse((o) => {
    if (!o.isMesh) return;
    let geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    geo.applyMatrix4(o.matrixWorld);
    for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k);
    const parts = Array.isArray(o.material)
      ? geo.groups.map((gr) => {
        const sub = new THREE.BufferGeometry();
        for (const k of ['position', 'normal', 'uv']) {
          const a = geo.attributes[k];
          sub.setAttribute(k, new THREE.BufferAttribute(a.array.slice(gr.start * a.itemSize, (gr.start + gr.count) * a.itemSize), a.itemSize));
        }
        return [o.material[gr.materialIndex], sub];
      })
      : [[o.material, geo]];
    for (const [m, g] of parts) {
      if (!buckets.has(m)) buckets.set(m, []);
      buckets.get(m).push(g);
    }
  });
  const out = new THREE.Group();
  for (const [m, geos] of buckets) out.add(new THREE.Mesh(mergeGeometries(geos), m));
  return out;
}

export function buildCity(scene, W, H, liftX = 0) {
  const world = scene;
  scene = new THREE.Group(); // static content collects here, then gets merged
  const atmosphere = cloudSky(world);

  // ground with a street grid aligned to 30-unit blocks (our tower centred on one)
  const st = streetTexture();
  st.repeat.set(3000 / 30, 3000 / 30);
  st.offset.set(0.5, 0.5);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), lambert({ map: st }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = GROUND;
  scene.add(ground);

  const water = new THREE.Mesh(
    new THREE.ShapeGeometry(shapeFrom(WATER)),
    new THREE.MeshPhongMaterial({ color: 0x2b6f95, shininess: 80, specular: 0x88aacc })
  );
  water.rotation.x = -Math.PI / 2;
  water.position.y = GROUND + 0.4;
  scene.add(water);
  // promenade along the wharves: the shoreline offset 6 units inland
  const inner = SHORE.map(([x, z], i) => {
    const [px, pz] = SHORE[Math.max(0, i - 1)], [nx, nz] = SHORE[Math.min(SHORE.length - 1, i + 1)];
    let tx = nx - px, tz = nz - pz;
    const l = Math.hypot(tx, tz);
    let ox = -tz / l, oz = tx / l;
    if (!isLand(x + ox * 3, z + oz * 3)) { ox = -ox; oz = -oz; }
    return [x + ox * 6, z + oz * 6];
  });
  const edge = new THREE.Mesh(new THREE.ShapeGeometry(shapeFrom([...SHORE, ...inner.reverse()])), lambert({ color: 0xc8bfa8 }));
  edge.rotation.x = -Math.PI / 2;
  edge.position.y = GROUND + 0.5;
  scene.add(edge);
  for (const r of [PYRMONT, NORTH_SHORE]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(r.x1 - r.x0, r.z1 - r.z0), lambert({ map: st.clone() }));
    m.material.map.repeat.set((r.x1 - r.x0) / 30, (r.z1 - r.z0) / 30);
    m.rotation.x = -Math.PI / 2;
    m.position.set((r.x0 + r.x1) / 2, GROUND + 0.7, (r.z0 + r.z1) / 2);
    scene.add(m);
  }

  // landmarks
  westpacPlace(scene, W, H, liftX);
  amexBuilding(scene);
  internationalTower(scene, { x: 32, z: -46, h: 112, w: 28, d: 19, rot: 0.4, fins: [0xd2312b, 0xf2b705, 0xd2312b] });  // Tower Three
  internationalTower(scene, { x: 56, z: -60, h: 119, w: 30, d: 20, rot: 0.15, fins: [0xf2b705, 0xd2312b, 0xf2b705] }); // Tower Two
  internationalTower(scene, { x: 82, z: -70, h: 145, w: 32, d: 21, rot: -0.15, fins: [0xd2312b, 0xe8701e, 0xf2b705] }); // Tower One
  crownSydney(scene, 104, -80);
  // Barangaroo South podiums + Wulugul Walk promenade
  const podium = lambert({ color: 0xd9d6cf });
  for (const [px, pz, pw, pd] of [[30, -32, 26, 10], [58, -44, 22, 10], [80, -52, 20, 10], [45, -76, 18, 10], [70, -86, 26, 8]]) {
    addBuilding(scene, { x: px, z: pz, w: pw, d: pd, h: rand(5, 9), mats: podium, roofKit: false });
  }
  aonTower(scene);
  harbourBridge(scene);
  sydneyTower(scene, -290, 120);

  // generic city fabric
  const palettes = [
    () => curtainWall({ glass: '#567d96', mullion: '#c4ccd2', spandrel: '#3d5566' }),
    () => curtainWall({ glass: '#3c4a56', mullion: '#7d8890', spandrel: '#2d3740' }),
    () => curtainWall({ glass: '#7c97a8', mullion: '#e0e4e6', spandrel: '#9aa8b0', spandrelH: 0.35 }),
    () => punchedWindows({ wall: '#d6b98d', glass: '#3e4f5c', cols: 2 }), // Sydney sandstone
    () => punchedWindows({ wall: '#e6e3dc', glass: '#56707f', cols: 3, winW: 0.7 }),
    () => punchedWindows({ wall: '#a65d43', glass: '#33424d', cols: 2 }), // brick warehouses
  ];
  const mats = palettes.map((mk) => {
    const t = mk();
    t.repeat.set(1 / 2, 1 / 2.5);
    const m = lambert({ map: t });
    return [m, m, roofMat, roofMat, m, m];
  });
  const reserved = [
    { x0: -15, x1: 50, z0: -14, z1: 14 },   // Westpac Place
    { x0: -28, x1: 12, z0: -66, z1: -14 }, // Amex, King Street Wharf (and the sightline to it)
    { x0: 12, x1: 130, z0: -105, z1: -22 }, // Barangaroo South
    { x0: 44, x1: 101, z0: -26, z1: 0 },    // Aon Tower / Maritime Trade Towers
    { x0: -30, x1: 30, z0: 14, z1: 40 },    // keep the Kent St facade visible
    { x0: -305, x1: -275, z0: 105, z1: 135 }, // Sydney Tower
    { x0: 85, x1: 130, z0: 30, z1: 50 },    // Harbour Bridge southern approach
  ];
  for (let i = -14; i <= 9; i++) {
    for (let j = -14; j <= 12; j++) {
      const bx = i * 30, bz = j * 30;
      const corners = [[-12, -12], [12, -12], [-12, 12], [12, 12]];
      if (!corners.every(([dx, dz]) => isLand(bx + dx, bz + dz))) continue;
      if (reserved.some((r) => bx + 12 > r.x0 && bx - 12 < r.x1 && bz + 12 > r.z0 && bz - 12 < r.z1)) continue;
      const far = inRect(bx, bz, PYRMONT) || inRect(bx, bz, NORTH_SHORE);
      // CBD core is east/north-east of us; heights fall off with distance
      const core = Math.hypot(bx - 30, bz - 90);
      let maxH = far ? 30 : 25 + 130 * Math.exp(-core / 110);
      if (bz < -15 && !far) maxH = Math.min(maxH, 40); // low-rise towards the wharves
      // immediate neighbours stay well below our floor so the view stays open
      const near = Math.hypot(bx, bz * 1.3);
      if (near < 110) maxH = Math.min(maxH, 8 + near * 0.22);
      const base = far ? GROUND + 0.7 : GROUND;
      const split = pick([1, 2, 2, 4]);
      const parts = split === 1 ? [[0, 0, 24, 24]] : split === 2
        ? (Math.random() < 0.5 ? [[-6, 0, 11, 24], [6, 0, 11, 24]] : [[0, -6, 24, 11], [0, 6, 24, 11]])
        : [[-6, -6, 11, 11], [6, -6, 11, 11], [-6, 6, 11, 11], [6, 6, 11, 11]];
      for (const [ox, oz, pw, pd] of parts) {
        const h = rand(maxH * 0.35, maxH);
        addBuilding(scene, { x: bx + ox, z: bz + oz, w: pw - rand(0, 2), d: pd - rand(0, 2), h, mats: pick(mats), base });
      }
    }
  }

  world.add(mergeStatic(scene));
  const ferries = [ferry(world), ferry(world), ferry(world)];
  return {
    update(t) {
      // Almost imperceptible high-altitude drift; the bob keeps stacked cloud
      // silhouettes from reading as a single rotating wallpaper.
      atmosphere.clouds.rotation.y = t * 0.0014;
      for (const cloud of atmosphere.sprites) {
        cloud.position.y = cloud.userData.baseY + Math.sin(t * 0.055 + cloud.userData.phase) * 3;
      }
      // ferries crossing Darling Harbour and the main harbour
      const f0 = ((t * 4) % 260) - 150;
      ferries[0].position.set(f0, GROUND + 0.4, -135);
      ferries[0].rotation.y = 0;
      const f1 = ((t * 3 + 120) % 260) - 150;
      ferries[1].position.set(-f1 - 20, GROUND + 0.4, -155);
      ferries[1].rotation.y = Math.PI;
      const f2 = ((t * 5) % 500) - 250;
      ferries[2].position.set(215, GROUND + 0.4, f2);
      ferries[2].rotation.y = Math.PI / 2;
    },
  };
}
