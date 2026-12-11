// Core game state + rules: player movement, carrying, stations, initiatives,
// chaos events and the inevitable collapse.
import * as THREE from 'three';
import { ITEMS, PROCESS, RECIPES, REQUESTERS, TOWNHALL_LAYOUT, TOWNHALL_STATIONS, TUNING } from './data.js';
import { makePlayer, makeItemMesh, makeExtinguisher, emojiSprite, emojiTexture, tickMatrix, labelSprite } from './models.js';
import { HotDesk } from './hotdesk.js';
import { Phil } from './phil.js';
import { makeFire, animateFire, makeSpray, sprayJet, smokeBurst, updateSpray } from './world.js';
import { Chores, CHORES } from './chores.js';
import { GROUND } from './city.js';
import { sfx } from './audio.js';
import { device, keyHint } from './device.js';

const PLAYER_R = 0.3;
const WALKER_R = 0.24; // someone walking around the office, for bumping into
const EYE_HEIGHT = 1.35;
// After "Check In": the lift climbs the glass shaft from RIDE_FROM while the camera
// glides from the menu shot into the player's eyes (done by INTRO_TIME), then
// the rest of the ride is first person (free to look around)...
const RIDE_FROM = -20;
const INTRO_TIME = 3.5;
const RISE = { from: 0, to: 7.5 };
// ...then we turn to face the doors, they open, the glass door slides, and we walk out
const TURN = { from: 7.5, to: 8 };
const LIFT = { open: 8, glass: 8.4, walk: 8.8, end: 10.5 };
// "Level 6" shows during the first-person ride, a big "CYBER DIVISION" as we walk out; control comes after
const TITLE = { level: INTRO_TIME + 0.7, levelFor: 3, name: LIFT.walk, end: LIFT.end + 0.8 };
// The town hall opens on the street instead, so you see who you're playing. The intro clock starts at
// -STREET.pre and these are seconds into that opening: the camera drops to the pavement (fly), the
// street doors open, you walk STREET.from metres into the car (walk), the doors shut and the car sets
// off early (rise), watched from the street all the way up until the usual glide into your eyes.
// It's a long way up from the pavement, so the intro clock runs `speed` times faster while the car climbs.
const STREET = { pre: 8, fly: 2.5, open: 1.9, walk: [2.4, 4.2], shut: 4.2, rise: 4.5, from: 3.2, speed: 1.7 };
const smooth = (k) => k * k * (3 - 2 * k);
const clamp01 = (k) => Math.min(1, Math.max(0, k));
const LOOK_SENS = 0.0025;
const OUTAGE_TIME = 10; // Outlook outage: seconds you can't move or do anything
const MEETING_GAP = 1.7; // seconds between meeting lines (the meeting chore is 5s: ~3 lines)
const MEETING_LINES = ["Let's take this offline.", 'Can everyone see my screen?', "You're on mute.", "Let's circle back on that.", 'This could have been an email.', 'Quick one, promise.', 'Any other business?', "Let's align on next steps."];
const TURN_SPEED = 2.6; // rad/s for arrow-key turning
const pick = (arr) => arr[(Math.random() * arr.length) | 0];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _m = new THREE.Matrix4(); // camera scratch
const MAX_PITCH = 10 * Math.PI / 180; // look up/down limit

const STATION_FOR = {};
for (const [proc, map] of Object.entries(PROCESS)) for (const raw of Object.keys(map)) STATION_FOR[raw] = proc;
// town hall: Space is the only key that does anything
const pressHint = () => (device.pad ? `Press ${device.padA}` : device.touch ? 'Tap the button' : 'Press SPACE');
const procName = (proc) => ({ workstation: `💻 Dev Workstation (${keyHint('work')})`, meeting: '🗣️ Meeting Room', server: '🖥️ Server Rack' })[proc];

// ---------------------------------------------------------------------------
export class Item {
  constructor(type, scene) {
    this.scene = scene;
    this.contents = [];
    this.mesh = new THREE.Group();
    this.setType(type);
  }
  get def() { return ITEMS[this.type]; }
  setType(type) {
    this.type = type;
    if (this.inner) this.mesh.remove(this.inner);
    this.inner = makeItemMesh(ITEMS[type]);
    this.mesh.add(this.inner);
    this.refreshContents();
  }
  refreshContents() {
    if (this.contentIcons) this.mesh.remove(this.contentIcons);
    this.contentIcons = null;
    if (this.type !== 'folder' || !this.contents.length) {
      if (this.inner) this.inner.userData.icon.visible = true;
      return;
    }
    this.inner.userData.icon.visible = false;
    const g = new THREE.Group();
    const n = this.contents.length;
    this.contents.forEach((t, i) => {
      const s = emojiSprite(ITEMS[t].emoji, 0.3);
      s.position.set((i - (n - 1) / 2) * 0.26, 0.32, 0);
      g.add(s);
    });
    this.mesh.add(g);
    this.contentIcons = g;
  }
  dispose() {
    this.mesh.parent?.remove(this.mesh);
  }
}

// ---------------------------------------------------------------------------
// One side of a conversation: the body stays still and the talker's head (and
// everything on it, hair included) bobs up and down; the listener holds still.
function animateChat(ud, talking, t) {
  ud.headY ??= ud.head.position.y;
  ud.body.position.y = 0;
  ud.head.rotation.set(0, 0, talking ? 0 : 0.1);
  ud.head.position.y = ud.headY + (talking ? Math.abs(Math.sin(t * 9)) * 0.03 : 0);
  ud.armR.rotation.set(0, 0, 0);
}

// Back to the normal idle: gentle bob and a slow look around, arms down.
function restPose(ud, talking, t) {
  ud.body.position.y = Math.sin(t * 2) * 0.015 + (talking ? Math.abs(Math.sin(t * 14)) * 0.04 : 0);
  ud.head.rotation.set(0, Math.sin(t * 0.7) * 0.3, 0);
  if (ud.headY != null) ud.head.position.y = ud.headY;
  ud.armR.rotation.set(talking ? -0.6 + Math.sin(t * 9) * 0.5 : 0, 0, 0);
}

export class Game {
  constructor({ scene, world, ui, camera }) {
    this.scene = scene;
    this.world = world;
    this.ui = ui;
    this.camera = camera;

    this.player = makePlayer();
    scene.add(this.player);
    // first person: the body stays in the world (shadow, collisions) but we never
    // see it, except during the intro fly-in, along with a "YOU" tag
    this.youTag = labelSprite('▼ YOU', 0.3, '#e0482f');
    this.youTag.userData.always = true; // the one label that shows before you're on the floor
    scene.add(this.youTag);
    this.showBody(false);
    // fire extinguisher in the player's hands (only seen in the pulled-back fire shot)
    this.extinguisher = makeExtinguisher();
    this.extinguisher.position.set(0.1, 0.58, 0.26);
    this.extinguisher.visible = false;
    this.player.userData.body.add(this.extinguisher);
    this.spray = makeSpray(scene);
    this.extAt = new THREE.Vector3();

    // held items live in their own little scene, drawn on top of the world so
    // they never clip into desks or walls (see main.js render)
    const vScene = new THREE.Scene();
    vScene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f99, 2.2));
    const vSun = new THREE.DirectionalLight(0xffffff, 1.6);
    vSun.position.set(1, 2, 1.5);
    vScene.add(vSun);
    this.view = { scene: vScene, camera: new THREE.PerspectiveCamera(55, 1, 0.01, 10) };
    this.chores = new Chores(scene, camera, world, vScene);

    const hl = new THREE.Mesh(
      new THREE.PlaneGeometry(0.98, 0.98),
      new THREE.MeshBasicMaterial({ color: 0xffee55, transparent: true, opacity: 0.35, depthWrite: false })
    );
    hl.rotation.x = -Math.PI / 2;
    hl.renderOrder = 5;
    scene.add(hl);
    this.highlight = hl;

    // "go here" signs over the places what you're holding can go next (see flag())
    this.flags = [0, 1, 2].map(() => {
      const f = labelSprite('', 0.15, '#ffd23f', '#2a1a00');
      f.userData.cls = 'go';
      f.visible = false;
      scene.add(f);
      return f;
    });

    this.coop = null; // 2-player co-op session (coop.js), set by main.js while one is on
    this.acting = null; // co-op host: the teammate, while the rules run on their behalf (see as())
    this.side = 0; // co-op: where we stand in the lift, left or right of centre
    this.hotdesk = new HotDesk(this);
    this.phil = new Phil(this);
    this.state = 'menu';
    this.reset();
  }

  // -------------------------------------------------------------------------
  reset() {
    for (const st of this.world.stations) {
      st.item?.dispose();
      st.item = null;
      st.progress = st.overT = st.extT = st.fireT = 0;
      st.done = false;
      this.setFire(st, false);
      if (st.initialItem) this.placeOn(st, new Item(st.initialItem, this.scene));
    }
    this.chores.reset();
    for (const f of this.flags) f.visible = false;
    this.held?.dispose();
    this.held = null;
    this.hotdesk.reset();
    this.phil.reset();
    this.coop?.reset();

    if (this.world.elevator) this.world.elevator.car.position.y = RIDE_FROM; // parked down the shaft until Check In
    const p = this.player;
    p.position.set(this.world.spawn.x, 0, this.world.spawn.z);
    p.rotation.y = Math.PI;
    this.yaw = Math.PI;
    this.pitch = -MAX_PITCH;
    this.vel = new THREE.Vector2();
    this.dashT = 0;
    this.dashCd = 0;
    this.walkT = 0;
    this.wobble = 0;
    this.working = false;
    this.spraying = null;
    this.extLinger = this.extView = 0;
    this.target = null;

    this.time = 0;
    this.orders = [];
    this.nextOrderId = 1;
    this.spawnIn = TUNING.firstOrderDelay;
    this.spawnInterval = TUNING.spawnStart;
    this.confidence = TUNING.startConfidence;
    this.score = 0;
    this.townhall = this.mode === 'townhall'; // a walk round the office: no tickets, no interruptions, no ending
    this.chaosIn = TUNING.chaosStart;
    this.slowT = 0;
    this.peekIn = 25; // town hall: Ross leans in to check on you every 25s
    this.outageT = 0;
    this.shake = 0;
    this.lastRecipe = null;
    this.gameOverReason = null;
    this.stats = { delivered: 0, requested: 0, overdue: 0, wrong: 0, fires: 0, scopeCreep: 0, coffee: 0, meetings: 0, lateDelivered: 0 };
  }

  start(mode = 'normal') {
    this.mode = mode;
    this.reset();
    this.seat(this.townhall);
    this.setStations();
    if (this.townhall) this.hotdesk.seed(TUNING.townhallDeskOccupants);
    // "Check In": the lift sets off up the glass shaft straight away and the
    // camera glides from the menu shot into the player's eyes inside it
    this.state = 'intro';
    this.introT = this.townhall ? -STREET.pre : 0; // town hall: the street comes first
    this.levelI = 0;
    const lift = this.world.elevator;
    this.side = this.coop ? (this.coop.host ? -0.32 : 0.32) : 0; // co-op: shoulder to shoulder in the car
    this.player.position.set(lift.x + this.side, this.rideFrom, lift.z + (this.townhall ? STREET.from : 0));
    this.yaw = Math.PI; // facing the lift doors
    this.pitch = 0;
    this.player.rotation.y = this.yaw;
    this.youTag.position.copy(this.player.position).y += 1.95;
    this.showBody(true);
    const v = (x, y, z) => new THREE.Vector3(x, y, z);
    // the last two points follow the climbing car and are updated every frame
    this.intro = {
      pos: new THREE.CatmullRomCurve3([this.camera.position.clone(), v(), v()]),
      // start looking wherever the camera already is (menu shot, or the game-over view)
      at: new THREE.CatmullRomCurve3([this.camera.position.clone().addScaledVector(this.camera.getWorldDirection(v()), 30), v(), v()]),
    };
  }

  // where the lift starts its climb: partway down the shaft, or at the pavement for the town hall
  get rideFrom() {
    return this.townhall ? GROUND : RIDE_FROM;
  }

  // town hall intro: the camera out on the street, a little to one side of the lift doors, level with
  // the car all the way up. Returns [position, look-at].
  streetRig() {
    const p = this.player.position, lift = this.world.elevator;
    return [new THREE.Vector3(lift.x + 1.4, p.y + 1.5, lift.z + 8.7), new THREE.Vector3(p.x, p.y + 1.1, p.z)];
  }

  // town hall seats its teams at fixed desks (TOWNHALL_LAYOUT); every other mode gets the office's own
  // random seating back. Call it on a reset office: the desks it moves are rebuilt.
  seat(townhall) {
    if (townhall) {
      this.homeLayout ??= this.world.layout();
      this.world.setLayout(TOWNHALL_LAYOUT);
    } else if (this.homeLayout) {
      this.world.setLayout(this.homeLayout);
      this.homeLayout = null;
    }
  }

  // town hall: only the TOWNHALL_STATIONS desks stay open, renamed; the other
  // dispensers close (person, sign and icon hidden). Normal mode restores them.
  setStations() {
    for (const st of this.world.stations) {
      if (st.execs) { // the boardroom chair: RJ for the town hall, the anonymous suit otherwise
        st.npc = st.execs[+this.townhall];
        st.execs.forEach((e) => (e.visible = e === st.npc));
      }
      if (st.def.kind !== 'dispenser') continue;
      const th = this.townhall && TOWNHALL_STATIONS[st.key];
      const open = !this.townhall || !!th;
      const label = th?.label ?? st.def.label;
      st.dispense = open ? { item: st.def.item, label, lines: th?.lines ?? st.def.lines } : null;
      for (const o of [st.npc, st.label]) if (o) o.visible = open;
      st.seatBump ??= st.bump;
      st.bump = open ? st.seatBump : null; // no invisible person to bump into
      if (st.label) {
        const d = st.label.userData;
        d.text = `${label} ${ITEMS[st.def.item].emoji}`;
        if (d.el) d.el.textContent = d.text;
      }
    }
  }

  showBody(v) {
    const { body, legL, legR } = this.player.userData;
    for (const part of [body, legL, legR]) part.visible = v;
    this.youTag.visible = v;
  }

  // co-op guest: the host's game runs the rules, ours only draws them (coop.js)
  get guest() {
    return !!this.coop && !this.coop.host;
  }

  // co-op host: run a rule (interact, work) as the teammate. The rules read and
  // write this.held / target / working / spraying, so theirs are swapped in.
  as(p, fn) {
    const keys = ['held', 'target', 'working', 'spraying'];
    const mine = keys.map((k) => this[k]);
    for (const k of keys) this[k] = p[k];
    this.acting = p;
    try { fn(); } finally {
      keys.forEach((k, i) => { p[k] = this[k]; this[k] = mine[i]; });
      this.acting = null;
    }
  }

  // station signs and name tags stay hidden on the menu and for the lift ride (they'd show
  // through the walls); they appear as you walk out
  get labelsOn() {
    return this.state !== 'menu' && !(this.state === 'intro' && this.introT < LIFT.walk);
  }

  // first-person part of the lift ride, when the player can look around
  riding() {
    return this.state === 'intro' && this.introT >= INTRO_TIME && this.introT < TURN.from;
  }

  // co-op: skipping the ride skips it for both (remote = our teammate did)
  skipIntro(remote = false) {
    if (this.state !== 'intro') return;
    this.introT = TITLE.end;
    this.ui.titleCard('', 0); // the level counter may still be up
    if (!remote) this.coop?.send({ t: 'skip' });
  }

  // the car rides up during the fly-in and on in first person (free look); then
  // we turn to the doors, they open (ding), the glass door slides, and we walk out
  updateIntro(dt, input) {
    const prev = this.introT;
    const riseFrom = this.townhall ? STREET.rise - STREET.pre : RISE.from;
    this.introT += dt * (this.townhall && prev >= riseFrom && prev < RISE.to ? STREET.speed : 1);
    const t = this.introT;
    const lift = this.world.elevator;
    const rise = smooth(clamp01((t - riseFrom) / (RISE.to - riseFrom)));
    const y = this.rideFrom * (1 - rise);
    lift.car.position.y = y;
    if (t < LIFT.walk) this.player.position.y = y;
    this.youTag.position.y = y + 1.95;
    if (this.riding()) {
      if (input.down('ArrowLeft')) this.yaw += TURN_SPEED * dt;
      if (input.down('ArrowRight')) this.yaw -= TURN_SPEED * dt;
    } else if (t >= TURN.from && t < LIFT.walk) {
      // arrived: turn from wherever we were looking to face the doors
      if (prev < TURN.from) this.turnFrom = { yaw: this.yaw, pitch: this.pitch };
      const k = smooth(Math.min(1, (t - TURN.from) / (TURN.to - TURN.from)));
      const f = this.turnFrom, dy = Math.atan2(Math.sin(Math.PI - f.yaw), Math.cos(Math.PI - f.yaw));
      this.yaw = f.yaw + dy * k;
      this.pitch = f.pitch + (-MAX_PITCH - f.pitch) * k;
    }
    this.player.rotation.y = this.yaw;
    if (t < 0) {
      // town hall, on the street: across the pavement and in through the street doors
      const [w0, w1] = STREET.walk, w = clamp01((t + STREET.pre - w0) / (w1 - w0));
      this.player.position.z = this.youTag.position.z = lift.z + STREET.from * (1 - w);
      this.animatePlayer(dt, w > 0 && w < 1);
    }
    // the level counter: town hall counts the real climb from the pavement, the others a quick roll in the car
    const cardAt = this.townhall ? riseFrom : TITLE.level;
    if (prev < cardAt && t >= cardAt && t < TITLE.name) this.ui.titleCard('LEVEL <span class="odo"><span style="transform: translateY(-6em)">6<br>5<br>4<br>3<br>2<br>1</span></span>', (TITLE.level + TITLE.levelFor - cardAt) * 1000 / (this.townhall ? STREET.speed : 1));
    // odometer: the digit strip rolls down 1 → 6, easing into each floor with a short pause (and a tick), then holds on 6
    if (t >= cardAt && t < TITLE.name) {
      const p = this.townhall ? 5 * rise : Math.min(5, (t - TITLE.level) * 2.5), i = Math.floor(p);
      const pos = i + smooth(Math.min(1, (p - i) * 1.6));
      const strip = document.querySelector('#title-card .odo > span');
      if (strip) strip.style.transform = `translateY(${(pos - 5) * 1.2}em)`; // strip is 6..1, so it rolls down
      if (i > this.levelI) sfx.pickup();
      this.levelI = i;
    }
    if (t < INTRO_TIME) return;
    this.showBody(false);
    if (prev < LIFT.open && t >= LIFT.open) sfx.done();
    if (t >= LIFT.glass) this.hotdesk.doorHold = Math.max(this.hotdesk.doorHold, 0.3);
    this.hotdesk.animateDoors(dt);
    if (t >= LIFT.walk) {
      const k = Math.min(1, (t - LIFT.walk) / (LIFT.end - LIFT.walk));
      const e = smooth(k), sp = this.world.spawn;
      this.player.position.set(lift.x + this.side + (sp.x - lift.x) * e, 0, lift.z + (sp.z - lift.z) * e);
      this.walkT += dt * 9;
      this.wobble = k < 1 ? 1 : 0;
    }
    if (prev < TITLE.name && t >= TITLE.name && t < TITLE.end) this.ui.titleCard('CYBER<br><span>DIVISION</span>', 2000, true);
    if (t >= TITLE.end) this.finishIntro();
  }

  finishIntro() {
    this.state = 'playing';
    this.intro = null;
    this.showBody(false);
    this.player.position.set(this.world.spawn.x + this.side, 0, this.world.spawn.z);
    this.world.elevator.car.position.y = 0;
    this.yaw = Math.PI;
    this.pitch = -MAX_PITCH;
    this.player.rotation.y = this.yaw;
    this.wobble = 0;
    this.ui.show('#hud', true);
    if (this.townhall) this.ui.toast('Town hall: nothing is due today. Have a look around.', 'info');
    else this.ui.toast(this.coop ? 'Welcome to the Cyber Division! Two engineers now. Leadership has doubled the asks.' : 'Welcome to the Cyber Division! Leadership has a few small asks...', 'info');
  }

  // Mouse look (called from main.js with pointer-lock movement deltas)
  look(dx, dy) {
    if (this.state !== 'playing' && !this.riding()) return;
    this.yaw -= dx * LOOK_SENS;
    this.pitch = clamp(this.pitch - dy * LOOK_SENS, -MAX_PITCH, MAX_PITCH);
  }

  // A point just in front of the player's eyes, for floating text
  inFront(dist = 1.2) {
    const p = this.player.position;
    return { x: p.x + Math.sin(this.yaw) * dist, y: EYE_HEIGHT - 1.1, z: p.z + Math.cos(this.yaw) * dist };
  }

  // -------------------------------------------------------------------------
  update(dt, input) {
    if (this.state === 'intro') this.updateIntro(dt, input);
    this.animateWorld(dt);
    if (this.state !== 'playing') return;
    this.time += dt;

    this.updatePlayer(dt, input);
    this.coop?.work(dt); // co-op host: the teammate's hold-to-work
    this.updateStations(dt);
    if (this.guest) { // the host's snapshots are the office; we only keep the bodies moving between them
      this.hotdesk.puppetStep(dt);
      return;
    }
    this.hotdesk.update(dt);
    this.phil.update(dt);
    if (this.townhall) { // nothing to do but look: the rules below never run
      if ((this.peekIn -= dt) <= 0) {
        this.peekIn = 25;
        this.ui.peek();
      }
      return;
    }
    this.updateOrders(dt);
    this.updateChaos(dt);
    if (this.confidence <= 0) this.endGame('confidence');
  }

  // office clock, in minutes after midnight
  clockMinutes() {
    return TUNING.dayStart + this.time * TUNING.minutesPerSecond;
  }

  clockLabel() {
    const m = Math.floor(this.clockMinutes()) % (24 * 60);
    const h = Math.floor(m / 60), mm = String(m % 60).padStart(2, '0');
    return `${((h + 11) % 12) + 1}:${mm} ${h < 12 ? 'AM' : 'PM'}`;
  }

  // -------------------------------------------------------------------------
  // PLAYER
  // -------------------------------------------------------------------------
  updatePlayer(dt, input) {
    const p = this.player;
    const ud = p.userData;
    // Outlook outage: no moving, no grabbing, no working (you can still look around in despair)
    if (this.outageT > 0) input = { down: () => false, pressed: () => false };


    // turning: mouse (see look()) or arrow keys
    if (input.down('ArrowLeft')) this.yaw += TURN_SPEED * dt;
    if (input.down('ArrowRight')) this.yaw -= TURN_SPEED * dt;
    p.rotation.y = this.yaw;

    // movement, relative to where you're looking: touch joystick (analog) or keys
    let fwd = 0, side = 0, throttle = 1;
    const stick = input.move?.();
    if (stick) {
      side = stick.x;
      fwd = -stick.y;
      throttle = Math.max(0.35, Math.min(1, Math.hypot(stick.x, stick.y)));
    } else {
      if (input.down('KeyW') || input.down('ArrowUp')) fwd += 1;
      if (input.down('KeyS') || input.down('ArrowDown')) fwd -= 1;
      if (input.down('KeyD')) side += 1;
      if (input.down('KeyA')) side -= 1;
    }
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    let mx = fx * fwd - fz * side, mz = fz * fwd + fx * side;
    const len = Math.hypot(mx, mz);
    const moving = len > 0;
    if (moving) { mx /= len; mz /= len; }

    this.dashCd -= dt;
    if ((input.pressed('ShiftLeft') || input.pressed('ShiftRight') || input.pressed('KeyK')) && this.dashCd <= 0) {
      this.dashT = TUNING.dashTime;
      this.dashCd = TUNING.dashCooldown;
      sfx.dash();
    }

    const speed = TUNING.playerSpeed * throttle * (this.slowT > 0 ? 0.5 : 1);
    let vx = mx * speed, vz = mz * speed;
    if (this.dashT > 0) {
      this.dashT -= dt;
      // dash the way you're moving (or straight ahead if standing still)
      vx = (moving ? mx : fx) * TUNING.dashSpeed;
      vz = (moving ? mz : fz) * TUNING.dashSpeed;
    }
    // a little smoothing so it feels less robotic
    this.vel.x += (vx - this.vel.x) * Math.min(1, dt * 18);
    this.vel.y += (vz - this.vel.y) * Math.min(1, dt * 18);
    p.position.x += this.vel.x * dt;
    p.position.z += this.vel.y * dt;
    this.collide(p.position);
    this.collide(p.position);

    // targeting
    this.target = this.findTarget();
    if (this.target) {
      this.highlight.visible = true;
      this.highlight.position.set(this.target.x, this.target.slot.y + 0.03, this.target.z);
      this.highlight.material.opacity = 0.25 + Math.sin(this.time * 8) * 0.1;
    } else this.highlight.visible = false;

    if (input.pressed('Space') || input.pressed('KeyJ')) this.interact();

    this.working = false;
    this.spraying = null;
    this.wantWork = false; // co-op guest: holding the work key (the host does the work)
    if (input.down('KeyE') || input.down('KeyL')) this.work(dt);

    this.animatePlayer(dt, moving || this.dashT > 0);
    this.animateHeld(dt, moving);
    const info = this.describeHeld();
    this.ui.setHeld(info);
    this.flag(info);
  }

  // bobbing "go here" signs over the nearest few places what you're holding can go next
  flag(info) {
    const p = this.player.position, d2 = (s) => (s.x - p.x) ** 2 + (s.z - p.z) ** 2;
    const at = [...(info?.at ?? [])].sort((a, b) => d2(a) - d2(b));
    this.flags.forEach((f, i) => {
      const st = at[i], u = f.userData;
      f.visible = !!st;
      if (!st) return;
      f.position.set(st.slot.x, st.slot.y + (st.item?.def.tool ? 1.35 : st.item ? 0.85 : 0.55), st.slot.z); // clear of what's sitting there
      if (u.text !== info.go) {
        u.text = info.go;
        if (u.el) u.el.textContent = u.text;
      }
    });
  }

  collide(pos) {
    // people on their feet (hot-deskers walking in or off to the bathroom, and Phil)
    // shove you aside first; the walls below then keep you out of the furniture
    const walkers = this.hotdesk.walkers().map((b) => b.mesh);
    if (this.phil.mesh.parent) walkers.push(this.phil.mesh);
    if (this.coop) walkers.push(this.coop.peer.mesh);
    for (const m of walkers) {
      const dx = pos.x - m.position.x, dz = pos.z - m.position.z;
      const min = PLAYER_R + WALKER_R, d2 = dx * dx + dz * dz;
      if (d2 >= min * min || d2 < 1e-9) continue;
      const d = Math.sqrt(d2);
      pos.x += (dx / d) * (min - d);
      pos.z += (dz / d) * (min - d);
    }
    const { tileAt, cell, toWorld } = this.world;
    const { c: c0, r: r0 } = tileAt(pos.x, pos.z);
    for (let r = r0 - 1; r <= r0 + 1; r++) {
      for (let c = c0 - 1; c <= c0 + 1; c++) {
        if (!cell(c, r)?.solid) continue;
        const { x, z } = toWorld(c, r);
        const cx = clamp(pos.x, x - 0.5, x + 0.5);
        const cz = clamp(pos.z, z - 0.5, z + 0.5);
        const dx = pos.x - cx, dz = pos.z - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 < PLAYER_R * PLAYER_R) {
          if (d2 > 1e-9) {
            const d = Math.sqrt(d2);
            const push = (PLAYER_R - d) / d;
            pos.x += dx * push;
            pos.z += dz * push;
          } else {
            pos.x = this.world.spawn.x;
            pos.z = this.world.spawn.z;
          }
        }
      }
    }
    // people sitting at desk stations
    for (const st of this.world.stations) {
      const b = st.bump;
      if (!b) continue;
      const dx = pos.x - b.x, dz = pos.z - b.z;
      const min = PLAYER_R + b.r;
      const d2 = dx * dx + dz * dz;
      if (d2 >= min * min || d2 < 1e-9) continue;
      const d = Math.sqrt(d2);
      pos.x += (dx / d) * (min - d);
      pos.z += (dz / d) * (min - d);
    }
  }

  findTarget() {
    const p = this.player.position;
    const fx = Math.sin(this.player.rotation.y), fz = Math.cos(this.player.rotation.y);
    const { tileAt, cell, toWorld } = this.world;
    const probe = tileAt(p.x + fx * 0.75, p.z + fz * 0.75);
    const direct = cell(probe.c, probe.r)?.station;
    const { c: c0, r: r0 } = tileAt(p.x, p.z);
    if (direct) return direct;
    const reach = 1.25;
    let best = null, bestScore = 0.55;
    for (let r = r0 - 1; r <= r0 + 1; r++) {
      for (let c = c0 - 1; c <= c0 + 1; c++) {
        const st = cell(c, r)?.station;
        if (!st) continue;
        const { x, z } = toWorld(c, r);
        const dx = x - p.x, dz = z - p.z;
        const d = Math.hypot(dx, dz);
        if (d > reach) continue;
        const score = (dx * fx + dz * fz) / d;
        if (score > bestScore) { bestScore = score; best = st; }
      }
    }
    return best;
  }

  // town hall: what the person at this station has to say, if there's someone there to say it
  chat(st) {
    return st?.npc?.visible ? st.dispense?.lines ?? st.def.lines : null;
  }

  // a: whose body it is (us, or the co-op teammate's avatar: same fields)
  animatePlayer(dt, moving, a = this, ud = this.player.userData) {
    if (moving) a.walkT += dt * 12;
    // waddle: ease in/out so starting and stopping don't snap
    a.wobble += ((moving ? 1 : 0) - a.wobble) * Math.min(1, dt * 10);
    const w = a.wobble, s = Math.sin(a.walkT), bounce = Math.cos(a.walkT * 2);
    const swing = s * 0.75 * w;
    ud.legL.rotation.x = swing;
    ud.legR.rotation.x = -swing;
    ud.body.position.y = Math.abs(s) * 0.08 * w;
    ud.body.rotation.x = 0.12 * w; // eager forward lean
    ud.body.scale.set(1 - bounce * 0.035 * w, 1 + bounce * 0.07 * w, 1 - bounce * 0.035 * w); // squash & stretch
    if (a.held) {
      ud.armL.rotation.x = ud.armR.rotation.x = -1.3;
    } else if (a.spraying) {
      ud.armL.rotation.x = ud.armR.rotation.x = -1.15 + Math.sin(this.time * 40) * 0.03;
    } else if (a.working) {
      ud.armL.rotation.x = -1.0 + Math.sin(this.time * 30) * 0.25;
      ud.armR.rotation.x = -1.0 - Math.sin(this.time * 30) * 0.25;
    } else {
      ud.armL.rotation.x = -swing * 0.8;
      ud.armR.rotation.x = swing * 0.8;
    }
    // side-to-side rock from the feet
    ud.body.rotation.z = s * 0.2 * w;
  }

  // held item sits bottom-right of view and bobs with your steps
  animateHeld(dt, moving) {
    const it = this.held;
    if (!it) return;
    const b = this.wobble;
    const sway = Math.sin(this.walkT) * 0.025 * b;
    const lift = Math.abs(Math.cos(this.walkT)) * 0.02 * b;
    const busy = this.working ? Math.sin(this.time * 30) * 0.01 : 0;
    it.mesh.position.set(0.28 + sway, -0.3 + lift + busy, -0.85);
    it.mesh.rotation.set(0.35, -0.5, 0);
    // the HUD already names it; just keep a folder's contents visible (smaller)
    it.inner.userData.icon.visible = false;
    it.contentIcons?.scale.setScalar(0.6);
  }

  // -------------------------------------------------------------------------
  // CARRYING
  // -------------------------------------------------------------------------
  hold(item) {
    this.held = item;
    if (this.acting) return; // the teammate's: coop.js puts it in their avatar's hands
    this.view.scene.add(item.mesh);
    item.mesh.scale.setScalar(item.def.tool ? 0.45 : 0.7); // the extinguisher is tall: keep it out of the way
    this.animateHeld(0, false);
  }
  takeHeld() {
    const it = this.held;
    this.held = null;
    it?.mesh.removeFromParent();
    return it;
  }
  placeOn(st, item) {
    st.item = item;
    this.scene.add(item.mesh);
    item.mesh.position.copy(st.slot);
    item.mesh.rotation.set(0, st.group.rotation.y, 0);
    item.mesh.scale.setScalar(1);
    item.refreshContents(); // restore the floating icons hidden while held
    st.progress = 0;
    st.overT = 0;
    st.done = false;
  }
  takeFrom(st) {
    const it = st.item;
    st.item = null;
    st.progress = 0;
    st.overT = 0;
    st.done = false;
    if (it) this.scene.remove(it.mesh);
    return it;
  }

  // Can `type` go into a folder?
  folderable(type) {
    const d = ITEMS[type];
    return !d.raw && !d.ruined && !d.container && !d.tool;
  }
  addToFolder(folder, type, where) {
    if (!this.folderable(type)) {
      const d = ITEMS[type];
      if (d.raw) this.ui.float(where, `Not ready! Take it to ${procName(STATION_FOR[type])}`, 'bad');
      else if (d.ruined) this.ui.float(where, 'That\'s scope creep. Shred it.', 'bad');
      else this.ui.float(where, 'That doesn\'t go in a folder.', 'bad');
      sfx.wrong();
      return false;
    }
    if (folder.contents.includes(type)) {
      this.ui.float(where, 'Folder already has that!', 'bad');
      sfx.wrong();
      return false;
    }
    if (folder.contents.length >= 4) {
      this.ui.float(where, 'Folder is full (4 max)', 'bad');
      sfx.wrong();
      return false;
    }
    folder.contents.push(type);
    folder.refreshContents();
    sfx.pickup();
    return true;
  }

  interact() {
    const st = this.target;
    if (this.guest && st) return this.coop.act(st); // the host's game decides what happens
    if (this.townhall) { // nothing changes hands: people just say their piece
      const lines = this.chat(st);
      if (lines) this.npcSay(st, pick(lines));
      return;
    }
    if (st?.takenBy) {
      this.ui.float(st.slot, '🪑 Taken. Hot-desking is first come, first served.', 'bad');
      sfx.wrong();
      return;
    }
    if (!st) {
      // drop on the floor isn't allowed in an office. HR would have words.
      if (this.held) this.ui.float(this.inFront(), 'Find a desk to put that on', 'info');
      return;
    }
    if (st.fire && !this.held && st.item?.type === 'playbook') {
      this.hold(this.takeFrom(st));
      sfx.pickup();
      return;
    }
    if (st.fire) {
      this.ui.float(st.slot, `It's ON FIRE! Use the 🧯 Playbook (${keyHint('work')})`, 'bad');
      sfx.wrong();
      return;
    }
    if (st.chore) {
      this.ui.float(st.slot, `${CHORES[st.chore.kind].emoji} Hold ${keyHint('work')} to ${CHORES[st.chore.kind].verb}`, 'info');
      return;
    }
    if (st.kind === 'planter' || st.kind === 'tv') return;
    const held = this.held;

    switch (st.kind) {
      case 'dispenser': {
        const type = st.dispense.item;
        if (!held) {
          this.hold(new Item(type, this.scene));
          sfx.pickup();
          this.npcSay(st, pick(st.dispense.lines));
          if (type === 'coffee') this.stats.coffee++;
        } else if (held.type === 'folder' && this.folderable(type)) {
          if (this.addToFolder(held, type, st.slot)) this.npcSay(st, pick(st.dispense.lines));
        } else if (type === 'folder' && held.type !== 'folder') {
          // the folder tray with something in hand: it goes straight into a fresh folder
          const folder = new Item('folder', this.scene);
          if (this.addToFolder(folder, held.type, st.slot)) {
            this.takeHeld().dispose();
            this.hold(folder);
          }
        } else {
          this.ui.float(st.slot, 'Hands full!', 'info');
        }
        return;
      }
      case 'trash': {
        if (!held) return;
        if (held.type === 'playbook') {
          this.ui.float(st.slot, 'You\'re going to need that...', 'bad');
          return;
        }
        if (held.type === 'folder' && held.contents.length) {
          held.contents = [];
          held.refreshContents();
          this.ui.float(st.slot, 'Folder emptied', 'info');
        } else {
          this.takeHeld().dispose();
          this.ui.float(st.slot, held.type === 'scopecreep' ? 'Scope creep shredded 🎉' : 'Shredded', 'info');
        }
        sfx.shred();
        return;
      }
      case 'deliver': {
        if (!held) {
          this.ui.float(st.slot, 'Bring a 📁 Project Folder', 'info');
          return;
        }
        if (held.type !== 'folder') {
          this.ui.float(st.slot, 'Execs only read 📁 Project Folders. Put it in one first', 'bad');
          sfx.wrong();
          return;
        }
        if (!held.contents.length) {
          this.ui.float(st.slot, 'An empty folder? Bold strategy.', 'bad');
          sfx.wrong();
          return;
        }
        this.deliver(this.takeHeld(), st);
        return;
      }
      case 'auto': {
        const proc = st.def.proc;
        if (!held && st.item) {
          this.hold(this.takeFrom(st));
          sfx.pickup();
          return;
        }
        if (held && !st.item) {
          if (!PROCESS[proc][held.type]) {
            const wants = Object.keys(PROCESS[proc]).map((k) => `${ITEMS[k].emoji} ${ITEMS[k].name}`).join(', ');
            this.ui.float(st.slot, `${st.def.label} only takes ${wants}`, 'bad');
            sfx.wrong();
            return;
          }
          this.placeOn(st, this.takeHeld());
          sfx.drop();
          if (proc === 'meeting') this.stats.meetings++;
          this.npcSay(st, pick(st.def.lines ?? ['...']));
          return;
        }
        if (held && st.item) this.combine(st);
        return;
      }
      case 'workstation':
      case 'counter': {
        if (!held && st.item) {
          this.hold(this.takeFrom(st));
          sfx.pickup();
        } else if (held && !st.item) {
          this.placeOn(st, this.takeHeld());
          sfx.drop();
        } else if (held && st.item) this.combine(st);
        return;
      }
    }
  }

  combine(st) {
    const held = this.held;
    if (held.type === 'folder' && st.item.type !== 'folder') {
      if (this.addToFolder(held, st.item.type, st.slot)) this.takeFrom(st).dispose();
    } else if (st.item.type === 'folder' && held.type !== 'folder') {
      if (this.addToFolder(st.item, held.type, st.slot)) this.takeHeld().dispose();
    } else {
      this.ui.float(st.slot, 'Hands full!', 'info');
    }
  }

  work(dt) {
    const st = this.target;
    if (!st || st.takenBy) return;
    if (this.guest) {
      // the host's game does the actual work (coop.work); we just strike the pose
      this.wantWork = true;
      this.working = this.canWork(st);
      this.spraying = this.working && st.fire ? st : null;
      return;
    }
    if (st.fire) {
      if (this.held?.type !== 'playbook') {
        if (Math.random() < dt * 2) this.ui.float(st.slot, 'Need the 🧯 Incident Response Playbook!', 'bad');
        return;
      }
      this.working = true;
      this.spraying = st;
      st.extT += dt;
      if (Math.random() < dt * 30) sfx.hiss();
      if (st.extT >= TUNING.extinguishTime) {
        const at = this.fireCentre(st);
        smokeBurst(this.spray, at.set(st.slot.x, at.y, st.slot.z));
        if (!this.acting) this.extLinger = 1.6; // hold the shot on the smoke clearing
        this.setFire(st, false);
        sfx.done();
        this.ui.float(st.slot, 'Incident resolved! Post-mortem scheduled for 3 hours.', 'good');
      }
      return;
    }
    if (st.chore) {
      const { kind } = st.chore;
      this.working = true;
      if (kind === 'shred' && Math.random() < dt * 6) sfx.shred();
      if (kind === 'water' && Math.random() < dt * 12) sfx.drip();
      // the meeting: Pat, Lorna and Shiv take turns saying nothing, one line every
      // MEETING_GAP seconds, in seat order, working through the script in order
      if (kind === 'meeting') {
        this.meetT = (this.meetT ?? MEETING_GAP) + dt;
        if (this.meetT >= MEETING_GAP) {
          this.meetT = 0;
          const seats = this.world.stations.filter((s) => s.key === 'M');
          const n = this.meetN = (this.meetN ?? -1) + 1;
          for (const s of seats) if (s.npc) this.ui.unbubble(s.npc); // one speaker at a time
          this.npcSay(seats[n % seats.length], MEETING_LINES[n % MEETING_LINES.length], 'big');
        }
      }
      if (this.chores.work(st, dt)) {
        sfx.done();
        this.ui.float(st.slot, CHORES[kind].done, 'good');
      }
      return;
    }
    if (st.kind !== 'workstation' || !st.item) return;
    const result = PROCESS.workstation[st.item.type];
    if (!result) {
      const proc = STATION_FOR[st.item.type];
      if (proc && Math.random() < dt * 2) this.ui.float(st.slot, `Not a desk job. Take it to the ${procName(proc)}`, 'bad');
      return;
    }
    this.working = true;
    st.progress += dt / st.def.work;
    if (Math.random() < dt * 14) sfx.type();
    if (st.progress >= 1) {
      st.progress = 0;
      st.item.setType(result);
      sfx.done();
      this.ui.float(st.slot, `${ITEMS[result].emoji} ${ITEMS[result].name}!`, 'good');
    }
  }

  // Would holding the work key do anything at this station right now?
  canWork(st) {
    return !!(st && !st.takenBy && (st.fire
      ? this.held?.type === 'playbook'
      : st.chore ? true : st.kind === 'workstation' && st.item && PROCESS.workstation[st.item.type]));
  }

  // What the touch buttons should offer right now (display only; mirrors the
  // rules in interact() and work())
  touchContext() {
    const st = this.target, held = this.held;
    let icon = null, label = '';
    if (this.townhall) return { icon: '💬', label: 'Talk', can: !!this.chat(st), canWork: false, workProgress: 0, dashCooldown: 0 };
    if (st && !st.takenBy) {
      const folderish = held && st.item && (held.type === 'folder' || st.item.type === 'folder');
      if (st.fire) {
        if (!held && st.item?.type === 'playbook') [icon, label] = ['✋', 'Grab'];
      } else if (st.kind === 'dispenser') {
        if (!held) [icon, label] = ['✋', 'Grab'];
        else if (held.type === 'folder' && this.folderable(st.dispense.item)) [icon, label] = ['📥', 'Add'];
        else if (st.dispense.item === 'folder' && held.type !== 'folder' && this.folderable(held.type)) [icon, label] = ['📁', 'Folder'];
      } else if (st.kind === 'trash') {
        if (held) [icon, label] = ['🗑️', 'Shred'];
      } else if (st.kind === 'deliver') {
        if (held?.type === 'folder') [icon, label] = ['📁', 'Deliver'];
      } else if (!held && st.item) [icon, label] = ['✋', 'Grab'];
      else if (held && !st.item) [icon, label] = ['📥', 'Place'];
      else if (folderish) [icon, label] = ['📥', 'Add'];
    }
    const workable = this.canWork(st);
    return {
      icon: icon ?? '✋',
      label: icon ? label : held ? 'Place' : 'Grab',
      can: !!icon,
      canWork: workable,
      workProgress: workable ? clamp(st.fire ? st.extT / TUNING.extinguishTime : st.chore ? st.chore.t / CHORES[st.chore.kind].time : st.progress, 0, 1) : 0,
      dashCooldown: clamp(this.dashCd / TUNING.dashCooldown, 0, 1),
    };
  }

  npcSay(st, text, cls) {
    if (!st.npc) return;
    st.npc.userData.talkT = 0.5;
    this.ui.bubble(st.npc, text, cls);
  }

  // What to do with what you're holding: the HUD hint (ui.setHeld), plus the stations it can go to
  // next (`at`) and what their "go here" sign says (`go`, see flag()).
  describeHeld() {
    const h = this.held, st = this.target, S = this.world.stations;
    if (this.townhall) {
      const talk = this.chat(st);
      return { emoji: talk ? '💬' : '👀', name: '', hint: talk ? `${pressHint()} to say hello` : 'Nothing is due. Have a look around.', contents: [] };
    }
    if (!h) {
      // empty-handed, facing something of ours that wants attention
      const it = st && !st.takenBy && !st.fire && !st.chore && st.item;
      const out = it && st.kind === 'workstation' && ITEMS[PROCESS.workstation[it.type]];
      if (out) return { emoji: it.def.emoji, name: it.def.name, hint: `${keyHint('work').replace(/^h/, 'H')} to turn it into ${out.emoji} ${out.name}` };
      if (it && st.done) return { emoji: it.def.emoji, name: it.def.name, hint: `Ready! Grab it before it turns into ${st.def.ruin === 'fire' ? '🔥' : ITEMS[st.def.ruin].emoji}` };
      // something's burning and the extinguisher is sitting somewhere: go and get it
      const ext = S.some((s) => s.fire) && S.find((s) => s.item?.type === 'playbook' && !s.takenBy);
      if (ext) return { emoji: '🔥', name: 'Production incident!', hint: `Grab the 🧯 Playbook, then ${keyHint('work')} at the flames`, go: '🧯 Grab this', at: [ext] };
      return null;
    }
    const d = h.def, usable = (s) => !s.takenBy && !s.fire;
    const trash = S.filter((s) => s.kind === 'trash');
    let hint, go = '', at = [];
    if (h.type === 'folder') {
      // the ticket this folder is for: the most urgent one that wants everything in it
      const has = h.contents;
      const open = this.orders.filter((o) => has.every((t) => o.recipe.needs.includes(t))).sort((a, b) => a.timeLeft - b.timeLeft);
      const o = open.find((o) => o.recipe.needs.length === has.length) ?? open[0];
      const missing = o ? o.recipe.needs.filter((t) => !has.includes(t)) : [];
      if (!o) {
        hint = has.length ? 'No open ticket wants this mix. The 🗑️ Shredder empties it' : 'Empty. Add the finished things a ticket asks for';
        if (has.length) [go, at] = ['🗑️ Empty it', trash];
      } else if (!missing.length) {
        hint = `Ready: ${o.recipe.name}. Deliver it to the 🏛️ Exec Boardroom`;
        [go, at] = ['🏛️ Deliver', S.filter((s) => s.execs)];
      } else {
        hint = `${o.recipe.name} still needs ${missing.map((t) => ITEMS[t].emoji).join(' ')}`;
        // finished ones lying around (or on tap: coffee) that it still needs
        [go, at] = ['📥 Add', S.filter((s) => usable(s) && missing.includes(s.item ? s.item.type : s.dispense?.item))];
      }
    } else if (d.raw) {
      const proc = STATION_FOR[h.type], desk = proc === 'workstation';
      hint = desk ? `Not ready. Put it on a free 💻 Dev Workstation, then ${keyHint('work')}` : `Not ready. Leave it in the ${procName(proc)}, it does the rest`;
      [go, at] = [desk ? '💻 Work here' : `${procName(proc).split(' ')[0]} Leave it here`, S.filter((s) => usable(s) && !s.item && (desk ? s.kind === 'workstation' : s.def.proc === proc))];
    } else if (d.ruined) {
      hint = 'Ruined by endless meetings. Toss it in the 🗑️ Shredder';
      [go, at] = ['🗑️ Shred it', trash];
    } else if (d.tool) {
      hint = `Face a 🔥 fire and ${keyHint('work')} to resolve the incident`;
      [go, at] = ['🧯 Put it out', S.filter((s) => s.fire)];
    } else {
      hint = 'Done! It goes in a 📁 Project Folder: the tray by the boardroom, or one on a desk';
      [go, at] = ['📁 Put it in a folder', S.filter((s) => usable(s) && (s.dispense?.item === 'folder' || (s.item?.type === 'folder' && s.item.contents.length < 4 && !s.item.contents.includes(h.type))))];
    }
    return { emoji: d.emoji, name: d.name, hint, contents: h.contents, go, at };
  }

  // -------------------------------------------------------------------------
  // STATIONS
  // -------------------------------------------------------------------------
  updateStations(dt) {
    const sim = !this.guest; // co-op guest: timers still tick (smooth bars between snapshots) but nothing happens until the host says so
    this.hudBar = null; // progress of the station you're facing, drawn in the HUD (ui.js)
    this.confidence -= TUNING.choreDrain * this.chores.list.length * dt;
    const chore = this.target?.chore;
    if (chore?.t > 0) this.hudBar = { p: chore.t / CHORES[chore.kind].time, color: CHORES[chore.kind].color };
    if (this.outageT > 0) this.hudBar = { p: 1 - this.outageT / OUTAGE_TIME, color: 0x2a7de1 };
    for (const st of this.world.stations) {
      let bar = null;

      if (st.fire) {
        st.fireT += dt;
        this.confidence -= TUNING.fireDrain * dt;
        if (st.fireT >= TUNING.fireSpreadTime && sim) {
          st.fireT = 0;
          this.spreadFire(st);
        }
        if (st.extT > 0) bar = { p: st.extT / TUNING.extinguishTime, color: 0x55aaff };
      } else if (st.kind === 'auto' && st.item) {
        const proc = st.def.proc;
        const result = PROCESS[proc][st.item.type];
        if (result && !st.done) {
          st.progress += dt / st.def.time;
          bar = { p: st.progress, color: 0x33dd66 };
          st.chatterT -= dt;
          if (st.chatterT <= 0 && st.npc && sim) {
            st.chatterT = 2.5 + Math.random() * 2;
            this.npcSay(st, pick(st.def.lines));
          }
          if (st.progress >= 1 && sim) {
            st.item.setType(result);
            st.done = true;
            st.overT = 0;
            sfx.done();
            this.ui.float(st.slot, `${ITEMS[result].emoji} ${ITEMS[result].name} ready!`, 'good');
          }
        } else if (st.done && st.def.overrun) {
          st.overT += dt;
          const p = st.overT / st.def.overrun;
          if (p > 0.35) bar = { p, color: Math.sin(this.time * 14) > 0 ? 0xff3333 : 0xffaa00, warn: true };
          if (st.overT >= st.def.overrun && sim) this.ruin(st);
        }
      } else if (st.kind === 'workstation' && st.item && st.progress > 0) {
        bar = { p: st.progress, color: 0x33dd66 };
      }

      if (bar && st === this.target) {
        this.hudBar = bar;
        bar = null; // no need to look up for it
      }
      if (bar) {
        st.barBg.visible = st.barFg.visible = true;
        st.barFg.scale.x = 0.76 * clamp(bar.p, 0, 1);
        st.barFg.material.color.setHex(bar.color);
      } else st.barBg.visible = st.barFg.visible = false;

      if (st.key === 'W') {
        const mate = this.coop?.peer;
        const busy = (this.working && this.target === st) || (mate?.working && mate.target === st);
        st.model.userData.screen.material.color.setHex(st.fire ? 0x661100 : st.takenBy ? 0x1d5fa8 : busy ? (Math.sin(this.time * 20) > 0 ? 0x22ff88 : 0x118844) : st.item ? 0x0d5a3c : 0x0a3d2a);
      }
    }
  }

  ruin(st) {
    if (st.def.ruin === 'fire') {
      st.item.dispose();
      st.item = null;
      st.done = false;
      this.setFire(st, true);
      this.ui.banner('🔥 PRODUCTION INCIDENT!', `Grab the 🧯 Playbook, then ${keyHint('work')}`, 'bad');
      sfx.alarm();
    } else {
      st.item.setType(st.def.ruin);
      st.done = false;
      st.progress = 1;
      this.stats.scopeCreep++;
      this.ui.float(st.slot, 'Meeting ran long → 🌀 SCOPE CREEP!', 'bad');
      sfx.ruin();
    }
  }

  setFire(st, on) {
    if (on === st.fire) return;
    st.fire = on;
    st.fireT = 0;
    st.extT = 0;
    if (on) {
      this.stats.fires++;
      st.fireFx = makeFire();
      st.fireFx.position.set((st.x + st.slot.x) / 2, st.key === 'S' ? 0.3 : 0, (st.z + st.slot.z) / 2);
      this.scene.add(st.fireFx);
      this.shake = 0.4;
    } else if (st.fireFx) {
      this.scene.remove(st.fireFx);
      st.fireFx = null;
    }
  }

  fireCentre(st) {
    return this.extAt.copy(st.fireFx.position).setY(st.fireFx.position.y + 1.0); // base of the flames
  }

  spreadFire(st) {
    const neighbors = [[1, 0], [-1, 0], [0, 1], [0, -1]]
      .map(([dc, dr]) => this.world.cell(st.c + dc, st.r + dr)?.station)
      .filter((s) => s && !s.fire && s.kind !== 'deliver' && s.kind !== 'planter' && s.kind !== 'tv');
    if (!neighbors.length) return;
    const n = pick(neighbors);
    this.setFire(n, true);
    if (n.item && n.item.type !== 'playbook') {
      n.item.dispose();
      n.item = null;
    }
    this.ui.toast('🔥 The incident is spreading! Nobody updated the runbook.', 'bad');
    sfx.alarm();
  }

  // -------------------------------------------------------------------------
  // ORDERS / INITIATIVES
  // -------------------------------------------------------------------------
  updateOrders(dt) {
    this.spawnIn -= dt;
    if (this.spawnIn <= 0) {
      this.spawnOrder();
      this.spawnInterval = Math.max(TUNING.spawnMin, this.spawnInterval * TUNING.spawnDecay);
      this.spawnIn = this.spawnInterval;
    }
    for (const o of this.orders) {
      o.timeLeft -= dt;
      if (!o.overdue && o.timeLeft <= 0) {
        o.overdue = true;
        this.stats.overdue++;
        this.confidence -= TUNING.expirePenalty;
        this.shake = 0.3;
        sfx.overdue();
        this.ui.toast(`⏰ "${o.recipe.name}" is OVERDUE. ${o.requester.who} is "disappointed".`, 'bad');
      }
      if (o.overdue) this.confidence -= TUNING.overdueDrain * dt;
    }
  }

  spawnOrder(opts = {}) {
    if (this.orders.length >= TUNING.maxBacklog) {
      this.endGame('backlog');
      return;
    }
    let tier = 0;
    TUNING.tierUnlock.forEach((t, i) => { if (this.time >= t) tier = i; });
    if (opts.maxTier != null) tier = Math.min(tier, opts.maxTier);
    let pool = RECIPES.filter((r) => r.tier <= tier && r !== this.lastRecipe);
    // bias toward the newest tier so the asks get bigger over time
    const top = pool.filter((r) => r.tier === tier);
    const recipe = Math.random() < 0.55 && top.length ? pick(top) : pick(pool);
    this.lastRecipe = recipe;
    const requester = opts.requester ? REQUESTERS.find((r) => r.who === opts.requester) : pick(REQUESTERS);
    const total = opts.time ?? TUNING.baseTime + TUNING.perIngredient * recipe.needs.length;
    const o = {
      id: this.nextOrderId++, recipe, requester, line: pick(requester.lines),
      timeTotal: total, timeLeft: total, overdue: false, urgent: !!opts.urgent, born: this.time,
    };
    this.orders.push(o);
    this.stats.requested++;
    sfx.email();
    this.ui.toast(`📧 ${requester.who}: "${o.line}" → ${recipe.name}`, 'info');
  }

  deliver(folder, st) {
    const key = [...folder.contents].sort().join('|');
    const matches = this.orders.filter((o) => [...o.recipe.needs].sort().join('|') === key);
    folder.dispose();
    if (!matches.length) {
      this.stats.wrong++;
      this.confidence -= TUNING.wrongPenalty;
      sfx.wrong();
      this.shake = 0.2;
      this.ui.float(st.slot, '"That\'s not what I asked for." (It was exactly what they asked for last week)', 'bad');
      return;
    }
    matches.sort((a, b) => a.timeLeft - b.timeLeft);
    const o = matches[0];
    this.orders.splice(this.orders.indexOf(o), 1);
    const base = 20 + 15 * o.recipe.needs.length;
    const bonus = o.overdue ? 0 : Math.round(30 * (o.timeLeft / o.timeTotal));
    const pts = o.overdue ? Math.round(base * 0.4) : base + bonus;
    this.score += pts;
    this.stats.delivered++;
    if (o.overdue) this.stats.lateDelivered++;
    this.confidence = Math.min(TUNING.startConfidence, this.confidence + TUNING.deliverBonus);
    sfx.deliver();
    this.ui.float(st.slot, `+$${pts}M shareholder value!`, 'good');
    this.ui.toast(`✅ Delivered "${o.recipe.name}". ${pick(['The CISO put it on a slide.', 'Leadership: "Great, now make it scale."', 'It\'s already been re-prioritized.', 'Someone asked if it uses AI.', 'Added to the quarterly OKR deck.'])}`, 'good');
    const ceo = this.world.stations.find((s) => s.kind === 'deliver' && s.npc);
    if (ceo) this.npcSay(ceo, pick(ceo.def.lines));
  }

  // -------------------------------------------------------------------------
  // CHAOS EVENTS
  // -------------------------------------------------------------------------
  updateChaos(dt) {
    if (this.slowT > 0) {
      this.slowT -= dt;
      if (this.slowT <= 0) this.ui.setStatus(null);
    }
    if (this.outageT > 0) {
      this.outageT -= dt;
      if (this.outageT <= 0) {
        sfx.done();
        this.ui.banner('📧 OUTLOOK IS BACK', 'As you were', 'good', 2200);
      }
    }
    this.chaosIn -= dt;
    if (this.chaosIn > 0) return;
    const [a, b] = TUNING.chaosEvery;
    this.chaosIn = a + Math.random() * (b - a);
    const events = ['incident', 'replyall', 'audit', 'plants', 'papers'].filter((e) => TUNING.plantsEvent || e !== 'plants');
    this.triggerChaos(pick(events));
  }

  // The solo and co-op rotation is in updateChaos. 'meeting', 'training' and 'outage' are not in it:
  // they only start from the console (game.triggerChaos('meeting')).
  triggerChaos(kind0) {
    const hold = `Hold ${keyHint('work')}`;
    switch (kind0) {
      case 'incident': {
        let options = this.world.stations.filter((s) => s.key === 'S' && !s.fire);
        if (!options.length) options = this.world.stations.filter((s) => s.key === 'W' && !s.fire && !s.takenBy);
        if (!options.length) return;
        const st = pick(options);
        if (st.item && st.item.type !== 'playbook') { st.item.dispose(); st.item = null; }
        this.setFire(st, true);
        this.ui.banner('🔥 PRODUCTION INCIDENT!', `Grab the 🧯 Playbook, then ${keyHint('work')}`, 'bad');
        sfx.alarm();
        return;
      }
      case 'plants':
      case 'papers': {
        const kind = kind0 === 'plants' ? 'water' : 'shred';
        if (!this.chores.start(kind)) return;
        if (kind === 'water') this.ui.banner('🥀 THE PLANTS ARE WILTING!', `${hold} at the planters`, 'warn');
        else this.ui.banner('📄 CONFIDENTIAL PAPERS!', `${hold} at the shredder`, 'warn');
        sfx.email();
        return;
      }
      case 'meeting':
      case 'training': {
        if (!this.chores.start(kind0)) return;
        if (kind0 === 'meeting') this.meetT = MEETING_GAP; // first line as soon as you sit down
        if (kind0 === 'meeting') this.ui.banner('🗣️ CRITICAL MEETING!', `${hold} in the Meeting Room`, 'warn');
        else this.ui.banner('🎓 eAcademy TRAINING', `${hold} at the wall TV`, 'warn');
        sfx.email();
        return;
      }
      case 'outage': {
        this.outageT = OUTAGE_TIME;
        this.ui.banner('📧 MICROSOFT 364 IS DOWN', 'Sit tight until it\'s back', 'bad', OUTAGE_TIME * 1000);
        sfx.alarm();
        return;
      }
      case 'replyall': {
        this.slowT = 10;
        this.ui.setStatus('📨 Reply-All Storm: movement slowed');
        this.ui.banner('📨 REPLY-ALL STORM!', 'You move at half speed', 'warn');
        sfx.email();
        return;
      }
      case 'audit': {
        this.ui.banner('🕵️ SURPRISE AUDIT!', 'Deliver the audit ticket ASAP', 'warn');
        this.spawnOrder({ urgent: true, time: 50, maxTier: 0, requester: 'Auditor' });
      }
    }
  }

  // Frame the fire from in front of the burning station (its face normal, so the
  // camera never ends up behind a rack or desk), swung off to one side so the jet
  // and the player both show. Each side is checked for a clear view of the fire;
  // straight out from the face is the fallback and is always the open aisle.
  startExtShot() {
    const st = this.spraying, p = this.player.position;
    const face = new THREE.Vector3(st.slot.x, 1.0, st.slot.z);
    const n = new THREE.Vector3(st.slot.x - st.x, 0, st.slot.z - st.z);
    if (n.lengthSq() < 1e-4) n.set(p.x - face.x, 0, p.z - face.z);
    n.normalize();
    const look = face.clone().lerp(new THREE.Vector3(p.x, 1.0, p.z), 0.35);
    const { tileAt, cell } = this.world, home = tileAt(st.x, st.z);
    const clear = (a) => {
      const pos = this.extCamPos(look, n, a, new THREE.Vector3());
      for (let i = 1; i <= 10; i++) { // the low part of the sight line, plus where the camera itself stands
        const k = i <= 6 ? 0.1 * i : 1;
        const { c, r } = tileAt(look.x + (pos.x - look.x) * k, look.z + (pos.z - look.z) * k);
        if ((c !== home.c || r !== home.r) && cell(c, r)?.solid) return false;
        if (k === 1) break;
      }
      return true;
    };
    const side = Math.sign((p.x - face.x) * -n.z + (p.z - face.z) * n.x) || 1; // the side you're standing on
    const a = [0.8 * side, -0.8 * side, 0.45 * side, -0.45 * side].find(clear) ?? 0;
    this.extShot = { look, n, a };
    this.extOrbit = 0;
  }

  extCamPos(look, n, a, out) {
    const c = Math.cos(a), s = Math.sin(a);
    return out.set(look.x + (n.x * c - n.z * s) * 2.6, 2.2, look.z + (n.x * s + n.z * c) * 2.6);
  }

  // -------------------------------------------------------------------------
  endGame(reason) {
    if (this.state !== 'playing') return;
    this.state = 'over';
    this.gameOverReason = reason;
    sfx.gameover();
    this.coop?.over(reason);
    this.ui.showGameOver(this);
  }

  // -------------------------------------------------------------------------
  // Ambient animation (runs even on menus)
  // -------------------------------------------------------------------------
  animateWorld(dt) {
    const t = performance.now() / 1000;
    tickMatrix(t);
    // lift doors: open from the ding until just after we've walked out
    const liftOpen = this.state === 'intro' ? this.introT >= LIFT.open : this.state === 'playing' && (this.time < 1.5 || this.hotdesk.carHold > 0);
    this.liftOpen = (this.liftOpen ?? 0) + ((liftOpen ? 1 : 0) - (this.liftOpen ?? 0)) * Math.min(1, dt * 4);
    for (const d of this.world.elevator?.doors ?? []) d.position.x = d.userData.x + this.liftOpen * d.userData.slide;
    // town hall intro, on the street: the street doors let us in (the car's back wall is off while we
    // walk through it)
    const lift = this.world.elevator, street = this.state === 'intro' && this.townhall ? this.introT + STREET.pre : -1;
    if (lift) {
      this.streetOpen = (this.streetOpen ?? 0) + ((street >= STREET.open && street < STREET.shut ? 1 : 0) - (this.streetOpen ?? 0)) * Math.min(1, dt * 6);
      for (const d of lift.streetDoors) d.position.x = d.userData.x + this.streetOpen * d.userData.slide;
      for (const m of lift.back) m.visible = street < 0 || street > STREET.shut + 0.5;
    }
    for (const st of this.world.stations) {
      if (st.npc) {
        const ud = st.npc.userData;
        ud.talkT = Math.max(0, (ud.talkT ?? 0) - dt);
        const talking = ud.talkT > 0 || (st.kind === 'auto' && st.item && !st.done);
        if (ud.chatWith) {
          // RJ and Patrizia chat for a while, then turn back to the room and
          // rest for a bit before picking the conversation up again
          const chatting = t % 16 < 11;
          const seat = ud.chatWith.parent, k = 1 - Math.exp(-dt * 3), a = chatting ? ud.chatAngle : 0;
          st.npc.rotation.y += (a - st.npc.rotation.y) * k;
          seat.rotation.y += (-a - seat.rotation.y) * k;
          if (chatting) {
            const rjTurn = ud.talkT > 0 || Math.floor(t / 2.6) % 2 === 0;
            animateChat(ud, rjTurn, t);
            animateChat(ud.chatWith.userData, !rjTurn, t + 1.3);
          } else {
            restPose(ud, ud.talkT > 0, t);
            restPose(ud.chatWith.userData, false, t + 2);
          }
        } else {
          ud.body.position.y = Math.sin(t * 2 + st.c) * 0.015 + (talking ? Math.abs(Math.sin(t * 14)) * 0.04 : 0);
          ud.head.rotation.y = Math.sin(t * 0.7 + st.r) * 0.3;
          ud.armR.rotation.x = talking ? -0.6 + Math.sin(t * 9) * 0.5 : 0;
        }
        if (st.fire) ud.body.rotation.z = Math.sin(t * 20) * 0.15;
        else ud.body.rotation.z = 0;
      }
      if (st.key === 'S') {
        st.model.userData.leds.forEach((l, i) => {
          const on = Math.sin(t * (3 + (i % 5)) + i * 1.7) > 0;
          l.material.color.setHex(st.fire ? (on ? 0xff2200 : 0x330000) : on ? 0x33ff66 : 0x114422);
        });
      }
      if (st.fireFx) {
        // the flames shrink and dim as the spray knocks them down
        animateFire(st.fireFx, t, (1 - 0.7 * Math.min(1, st.extT / TUNING.extinguishTime)));
      }
      if (st.item) st.item.inner.userData.icon.position.y = (st.item.def.tool ? 0.95 : 0.42) + Math.sin(t * 3 + st.c) * 0.03; // the extinguisher is tall
    }
    this.extinguisher.visible = !!this.spraying || this.extLinger > 0;
    if (this.spraying?.fireFx && this.state === 'playing') {
      this.extinguisher.userData.nozzle.getWorldPosition(_v);
      const st = this.spraying, at = this.fireCentre(st);
      // aim at the station's front face (the fire's centre is half inside the rack/desk)
      sprayJet(this.spray, dt, _v, _v2.set(st.slot.x, at.y, st.slot.z));
    }
    updateSpray(this.spray, dt);
    this.chores.update(dt, t, this.state === 'playing' && this.working && this.target?.chore ? this.target : null);
    // camera: gentle follow + shake
    const cam = this.camera;
    // wide lens + close near plane in first person, long lens for the menu flyover
    const fp = this.state !== 'menu';
    const ease = (k) => k * k * (3 - 2 * k);
    const u = this.state === 'intro' ? ease(clamp01(this.introT / INTRO_TIME)) : 1;
    // town hall: how far the camera has come down from the menu shot to the street
    const land = this.townhall ? ease(clamp01((this.introT + STREET.pre) / STREET.fly)) : u;
    // the intro starts on a longer lens and widens out as it lands in first person
    const fov = !fp ? 36 : this.state === 'intro' ? 36 + 36 * u : 72;
    const near = fp ? 0.05 : 0.5;
    if (cam.fov !== fov || cam.near !== near) {
      cam.fov = fov;
      cam.near = near;
      cam.updateProjectionMatrix();
    }
    // on the menu the frame is shifted so the building sits to the right of the
    // menu card; it eases back to centre as the camera glides into the lift
    const shift = this.state === 'menu' ? 0.2 : this.state === 'intro' ? 0.2 * (1 - land) : 0;
    if (shift > 0.001) {
      const w = window.innerWidth, h = window.innerHeight;
      cam.setViewOffset(w, h, -shift * w, 0, w, h);
    } else if (cam.view?.enabled) cam.clearViewOffset();
    if (this.state === 'menu' && cam.isCamera) {
      // main menu: hovering high over Kent St, looking down on the office floor
      // with the Westpac logo still in view below it, panning slowly left and right
      const a = Math.sin(t * 0.1);
      cam.position.set(a * 8, 24, 30);
      cam.lookAt(a * 2, -2.5, 0.5);
      return;
    }
    if (this.state === 'intro' && this.intro && this.introT < INTRO_TIME) {
      const p = this.player.position, eyeY = p.y + EYE_HEIGHT;
      const { points: P } = this.intro.pos, { points: A } = this.intro.at;
      if (this.townhall) {
        const [pos, at] = this.streetRig();
        if (this.introT < 0) {
          // down from the menu shot to the street, then holding on the player as the car climbs
          cam.position.lerpVectors(P[0], pos, land);
          cam.lookAt(at.lerpVectors(A[0], at, land));
          return;
        }
        P[0].copy(pos); // the usual glide into the player's eyes sets off from the street camera
        A[0].copy(at);
      }
      P[1].set(p.x, eyeY + 0.4, p.z + 4.5); // just outside the shaft, level with the car
      P[2].set(p.x, eyeY, p.z);
      A[1].set(p.x, eyeY, p.z - 1);
      A[2].set(p.x, eyeY, p.z - 1);           // = first-person view at yaw PI, pitch 0
      cam.position.copy(this.intro.pos.getPoint(u));
      cam.lookAt(this.intro.at.getPoint(u));
      // hide the body as the camera reaches the player's head
      this.showBody(Math.hypot(cam.position.x - p.x, cam.position.y - p.y - EYE_HEIGHT, cam.position.z - p.z) > 1.6);
      return;
    }
    // first person: eyes on the player's head, a little step bob
    const p = this.player.position;
    const bob = Math.abs(Math.sin(this.walkT)) * 0.05 * this.wobble;
    cam.position.set(p.x, p.y + EYE_HEIGHT + bob, p.z);
    cam.rotation.set(this.pitch, this.yaw + Math.PI, 0, 'YXZ');
    // eAcademy training / the critical meeting: glide to a square-on close-up while
    // you sit through it (tvView is shared by both; closeUp remembers which one)
    const tv = this.world.tv, meet = this.chores.meeting;
    const sitting = this.state === 'playing' && this.working;
    const watching = sitting && this.target === tv && tv?.chore?.kind === 'training' ? 'tv'
      : sitting && this.target === meet && meet?.chore?.kind === 'meeting' ? 'meeting' : null;
    if (watching) this.closeUp = watching;
    this.tvView = clamp((this.tvView ?? 0) + (watching ? dt : -dt) * 2.5, 0, 1);
    if (this.tvView > 0 && (this.closeUp === 'tv' ? tv : meet)) {
      const k = ease(this.tvView), tan = Math.tan(THREE.MathUtils.degToRad(fov / 2));
      if (this.closeUp === 'tv') {
        const d = Math.max(1.05 / tan, 1.55 / (tan * cam.aspect)); // 2.1 x 1.2 screen fits under the ticket row / above the controls
        const c = tv.model.position;
        cam.position.lerp(_v.set(c.x, c.y, c.z + d), k);
        cam.quaternion.slerp(_q.setFromEuler(_e.set(0, 0, 0)), k); // straight at the wall (-z)
      } else {
        // all three of Pat, Lorna and Shiv across the table, looking into the room (+z)
        const d = Math.max(0.95 / tan, 1.75 / (tan * cam.aspect));
        cam.position.lerp(_v.set(meet.x, 1.45, meet.z - d), k);
        cam.quaternion.slerp(_q.setFromEuler(_e.set(-0.12, Math.PI, 0, 'YXZ')), k);
      }
      return;
    }
    // putting out a fire: pull back over the shoulder so you see yourself, the jet and
    // the flames, drift slowly round while it burns down, then hold on the smoke clearing
    this.extLinger = Math.max(0, this.extLinger - dt);
    const extOn = this.state === 'playing' && (this.spraying || this.extLinger > 0);
    if (this.spraying && this.extView === 0) this.startExtShot();
    this.extView = clamp(this.extView + (extOn ? dt * 3.2 : -dt * 1.8), 0, 1);
    if (this.extBody !== this.extView > 0.35) {
      this.extBody = this.extView > 0.35;
      this.showBody(this.extBody);
      this.youTag.visible = false;
    }
    if (this.extView > 0 && this.extShot) {
      // slow drift in toward square-on (always the open side), never round the back
      this.extOrbit = Math.min(1, this.extOrbit + dt * 0.3);
      const k = ease(this.extView), s = this.extShot;
      this.extCamPos(s.look, s.n, s.a * (1 - 0.4 * this.extOrbit), _v);
      cam.position.lerp(_v, k);
      _m.lookAt(_v, s.look, cam.up);
      cam.quaternion.slerp(_q.setFromRotationMatrix(_m), k);
      return;
    }
    if (this.shake > 0) {
      this.shake -= dt;
      cam.rotation.x += (Math.random() - 0.5) * this.shake * 0.08;
      cam.rotation.y += (Math.random() - 0.5) * this.shake * 0.08;
    }
  }
}

