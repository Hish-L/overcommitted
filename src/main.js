import * as THREE from 'three';
import './style.css';
import { buildWorld } from './world.js';
import { buildCity } from './city.js';
import { MAP } from './data.js';
import { Game } from './game.js';
import { UI } from './ui.js';
import { sfx } from './audio.js';
import { device, setPad } from './device.js';
import { TouchControls } from './touch.js';
import { iconifyDOM } from './icons.js';
import { connect } from './net.js';
import { Coop } from './coop.js';
import { releases } from './changelog.js';
import packageJson from '../package.json';

iconifyDOM(); // every emoji in the page becomes one of our SVG icons (icons.js)

// ---------------------------------------------------------------- scene --
// The canvas renders at 1x pixel ratio (three's default) to keep devices cool;
// all text is DOM (ui.js), so it stays sharp. Phones also get a smaller shadow map.
const mobile = matchMedia('(pointer: coarse)').matches;
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap; // soft PCF was removed; blur comes from shadow.radius
// Neutral keeps base colours true (ACES washes them out and darkens them)
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.15;
document.getElementById('app').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xb4bac4);
scene.fog = new THREE.Fog(0xb4bac4, 140, 700);

const camera = new THREE.PerspectiveCamera(36, 1, 0.5, 3000);
camera.rotation.order = 'YXZ';

const world = buildWorld(scene, { shadowSize: mobile ? 1024 : 2048 });
const city = buildCity(scene, MAP[0].length, MAP.length, world.elevator.x);
const ui = new UI(camera);
const game = new Game({ scene, world, ui, camera });
if (import.meta.env.DEV) window.game = game; // dev console handle, e.g. game.triggerChaos('plants')

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h);
  for (const cam of [camera, game.view.camera]) {
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
  }
}
window.addEventListener('resize', resize);
resize();

// --------------------------------------------------------- mouse look --
const canvas = renderer.domElement;
const locked = () => document.pointerLockElement === canvas;
const lockPointer = () => {
  if (!locked() && !device.touch) canvas.requestPointerLock?.()?.catch?.(() => {});
};
const unlockPointer = () => {
  if (locked()) document.exitPointerLock();
};
let unlockedAt = 0;
document.addEventListener('pointerlockchange', () => {
  if (locked()) return;
  unlockedAt = performance.now();
  // browser took the mouse back: pause on Esc like any FPS, but keep
  // running if it was just the window losing focus (blur fires around
  // the same time, so check once things settle)
  setTimeout(() => {
    if (game.state === 'playing' && !locked() && document.hasFocus() && !guideOpen()) setPaused(true);
  }, 100);
});
document.addEventListener('mousemove', (e) => {
  if (locked()) game.look(e.movementX, e.movementY);
});
canvas.addEventListener('click', () => {
  if (game.state === 'playing' || game.state === 'intro') lockPointer();
});

// ---------------------------------------------------------------- input --
const down = new Set();
const pressed = new Set();
const BLOCK = new Set(['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return; // typing a lobby code, not playing
  if (e.code === 'Tab' && changelogOpen()) {
    e.preventDefault();
    $('#btn-changelog-close').focus();
    return;
  }
  if (BLOCK.has(e.code)) e.preventDefault();
  if (!e.repeat) pressed.add(e.code);
  down.add(e.code);
});
window.addEventListener('keyup', (e) => down.delete(e.code));
window.addEventListener('blur', () => down.clear());

const touch = new TouchControls({
  pressed,
  onLook: (dx, dy) => game.look(dx, dy),
  onPause: () => setPaused(true),
  onSkip: () => game.skipIntro(),
});
// PS5 / Xbox controller (browser Gamepad API, "standard" layout): buttons act
// as keys, the left stick moves like the touch joystick, the right stick looks.
const PAD_KEYS = { 0: 'Space', 1: 'ShiftLeft', 2: 'KeyE', 3: 'KeyY', 8: 'Tab', 9: 'KeyP' }; // A/✕, B/○, X/□, Y/△, Back, Start
const pad = { down: new Set(), move: null };
const PAD_DEAD = 0.2, PAD_LOOK = 1100; // stick deadzone; look speed in "mouse pixels" per second
function pollPad(dt) {
  const gp = [...(navigator.getGamepads?.() ?? [])].find((g) => g?.connected && g.mapping === 'standard');
  pad.move = null;
  if (!gp) return pad.down.clear();
  let used = false;
  for (const [i, code] of Object.entries(PAD_KEYS)) {
    const on = !!gp.buttons[i]?.pressed;
    if (on && !pad.down.has(code)) pressed.add(code);
    if (on) { pad.down.add(code); used = true; } else pad.down.delete(code);
  }
  const [lx = 0, ly = 0, rx = 0, ry = 0] = gp.axes;
  if (Math.hypot(lx, ly) > PAD_DEAD) { pad.move = { x: lx, y: ly }; used = true; }
  if (Math.hypot(rx, ry) > PAD_DEAD) { game.look(rx * PAD_LOOK * dt, ry * PAD_LOOK * dt); used = true; }
  if (used && !device.pad) {
    const ps = /054c|dualsense|dualshock|playstation/i.test(gp.id);
    device.padA = ps ? '✕' : 'Ⓐ';
    device.padX = ps ? '□' : 'Ⓧ'; // the work button (X on Xbox, square on PlayStation)
    setPad(true);
  }
}
const IDLE = { down: () => false, pressed: () => false };
const input = {
  down: (c) => down.has(c) || touch.down.has(c) || pad.down.has(c),
  pressed: (c) => pressed.has(c),
  move: () => touch.move ?? pad.move,
};

// phone things: pause when the app goes to the background, and stop iOS
// pinch-zooming the page
document.addEventListener('visibilitychange', () => {
  if (document.hidden) setPaused(true);
});
document.addEventListener('gesturestart', (e) => e.preventDefault());
const portrait = matchMedia('(orientation: portrait)');
const goFullscreen = () => {
  if (!device.touch || document.fullscreenElement) return;
  document.documentElement.requestFullscreen?.({ navigationUI: 'hide' })
    .then(() => screen.orientation?.lock?.('landscape'))
    .catch(() => {});
};

// ------------------------------------------------------------- screens --
const $ = (s) => document.querySelector(s);
$('#app-version').textContent = packageJson.version;
$('#release-notes').innerHTML = releases.map(({ version, title, changes }) => `
  <article class="release">
    <h3><span>v${version}</span> ${title}</h3>
    <ul>${changes.map((change) => `<li>${change}</li>`).join('')}</ul>
  </article>`).join('');
const changelogOpen = () => !$('#changelog').classList.contains('hidden');
$('#btn-changelog').onclick = () => {
  $('#menu').inert = true;
  $('#changelog .card').scrollTop = 0;
  ui.show('#changelog');
  $('#btn-changelog-close').focus();
};
function closeChangelog() {
  ui.show('#changelog', false);
  $('#menu').inert = false;
  $('#btn-changelog').focus();
}
$('#btn-changelog-close').onclick = closeChangelog;
let mode = 'normal';
function startGame(m = mode) {
  mode = m;
  ready.me = ready.mate = false;
  renderLobby();
  document.activeElement?.blur(); // or Enter / Space in the game would press the button we just clicked
  sfx.unlock();
  goFullscreen();
  ui.clearWorldText();
  ui.show('#lobby', false);
  ui.show('#menu', false);
  ui.show('#gameover', false);
  ui.show('#pause', false);
  ui.show('#guide', false);
  ui.show('#hud', false); // shown once the intro fly-in lands
  game.start(mode);
  lockPointer();
}
// co-op: a pause stops the office for both players (remote = our teammate's doing)
function setPaused(p, remote = false) {
  const was = game.state;
  if (game.state === 'playing' && p) game.state = 'paused';
  else if (game.state === 'paused' && !p) game.state = 'playing';
  if (game.state !== was) {
    if (!remote) conn?.send({ t: 'pause', p });
    $('#pause p').textContent = remote ? 'Your teammate called this one. The backlog waits for both of you.' : 'Your calendar shows 6 meetings during this break.';
  }
  ui.show('#pause', game.state === 'paused' && !guideOpen());
  if (game.state === 'playing' && !guideOpen()) lockPointer();
  else unlockPointer();
}
const guideOpen = () => !$('#guide').classList.contains('hidden');
function toggleGuide() {
  const open = !guideOpen();
  ui.show('#guide', open);
  if (open) { // from the menu: page one. Mid-game: straight to what makes what. Rebuilt, so its key hints match a controller picked up since
    ui.guidePage = game.state === 'menu' ? 0 : 1;
    ui.buildGuide();
  }
  // co-op: reading is not a pause, the office carries on (this only re-syncs the pause card and the mouse)
  if (coop) return setPaused(game.state === 'paused');
  if (game.state === 'playing' || game.state === 'paused') {
    if (open) { game.state = 'paused'; ui.show('#pause', false); }
    else game.state = 'playing';
  }
  if (game.state === 'playing') lockPointer();
  else unlockPointer();
}

$('#btn-start').onclick = () => startGame('normal');
$('#btn-townhall').onclick = () => startGame('townhall');
$('#btn-restart').onclick = () => again(); // same mode again
$('#btn-resume').onclick = () => {
  goFullscreen();
  setPaused(false);
};
function toggleMute() {
  sfx.toggleMute();
  $('#mute').textContent = sfx.muted ? '🔇' : '🔊';
  $('#btn-mute').textContent = sfx.muted ? '🔇 Sound off' : '🔊 Sound on';
}
$('#btn-mute').onclick = toggleMute;
function quitToMenu() {
  leaveCoop();
  game.state = 'menu';
  unlockPointer();
  ui.clearWorldText();
  for (const id of ['#pause', '#guide', '#gameover', '#hud']) ui.show(id, false);
  ui.show('#menu', true);
}
$('#btn-quit').onclick = quitToMenu;
$('#btn-leave').onclick = quitToMenu;

// ------------------------------------------------------------- co-op --
// One player creates a lobby and gets a 5-character code, the other types it in.
// Once they're connected (net.js) both press Go and ride the lift up together;
// after a game over the same two buttons start the next one.
let conn = null; // the connection: being set up, or live
let coop = null; // the game session on top of it, once both players are connected
let code = null, linking = false;
const ready = { me: false, mate: false };
const WHY = {
  notfound: 'No lobby with that code. Check it with your teammate.',
  full: 'That lobby already has two players.',
  server: "Can't reach the lobby server. Check your connection and try again.",
  left: 'Your teammate left.',
};

function renderLobby() {
  const room = !!conn;
  ui.show('#lobby-pick', !room);
  ui.show('#lobby-room', room);
  $('#lobby-code').innerHTML = [...(code ?? '·····')].map((ch) => `<kbd class="cap">${ch}</kbd>`).join('');
  const seat = (id, here, text, on) => {
    $(id).classList.toggle('empty', !here);
    $(id).classList.toggle('ready', on);
    $(`${id} span`).textContent = text;
  };
  seat('#seat-me', true, ready.me ? '✔ Ready' : 'Not ready', ready.me);
  seat('#seat-mate', !!coop, coop ? (ready.mate ? '✔ Ready' : 'Not ready') : linking ? 'Connecting…' : 'Not here yet', ready.mate);
  $('#btn-lobby-back').textContent = room ? 'Leave lobby' : 'Back';
  $('#btn-go').disabled = !coop;
  $('#btn-go').textContent = ready.me ? 'Wait, not yet' : 'Go ▶';
  $('#btn-go').classList.toggle('primary', !ready.me);
  if (room) say(coop ? (ready.me ? 'Waiting for your teammate to press Go…' : ready.mate ? 'Your teammate is ready. Press Go!' : "You're connected! Press Go when you're both ready.")
    : linking ? 'Teammate found. Connecting…'
    : !code ? 'Opening a lobby…'
    : conn.host ? 'Send this code to your teammate. They pick Co-op, then type it in.' : 'Joining…');
  // game over: the same ready-up, on the restart button
  $('#btn-restart').textContent = !coop ? 'Try again next quarter ↻' : ready.me ? '✔ Ready. Waiting for your teammate…' : 'Go again ↻';
  $('#go-mate').textContent = coop && ready.mate && !ready.me ? 'Your teammate wants to go again!' : '';
  ui.show('#btn-leave', !!coop);
}
function say(text, bad = false) {
  $('#lobby-msg').textContent = text;
  $('#lobby-msg').classList.toggle('bad', bad);
}

function openLobby(join = null) {
  code = join;
  linking = false;
  if (game.homeLayout) { // after a town hall the desks are still in its fixed seating: co-op shares the office's own
    game.reset();
    game.seat(false);
  }
  conn = connect(join, {
    code: (c) => { code = c; renderLobby(); },
    found: (yes) => { linking = yes; renderLobby(); },
    open: () => {
      linking = false;
      if (!conn.host) return; // the guest waits for the host's office layout first
      coop = new Coop(game, conn);
      conn.send({ t: 'hello', layout: world.layout() });
      renderLobby();
    },
    message: (m) => {
      if (m.t === 'hello') {
        game.reset(); // clear the desks before they're rebuilt
        world.setLayout(m.layout);
        coop = new Coop(game, conn);
      } else if (m.t === 'ready') ready.mate = !!m.on;
      else if (m.t === 'start') return startGame('normal');
      else if (m.t === 'pause') return setPaused(!!m.p, true);
      else coop?.receive(m);
      if (m.t === 'over') { ui.show('#pause', false); ui.show('#guide', false); }
      if (m.t === 'hello' || m.t === 'ready') bothReady();
    },
    close: (why) => why !== 'quit' && leaveCoop(WHY[why]), // 'quit' is us hanging up
  });
  renderLobby();
}
function setReady(on) {
  if (game.state !== 'menu' && game.state !== 'over') return; // only between games
  ready.me = on;
  conn.send({ t: 'ready', on });
  bothReady();
}
function bothReady() {
  renderLobby();
  if (!conn.host || !ready.me || !ready.mate) return;
  conn.send({ t: 'start' });
  startGame('normal');
}
// hang up. With a reason (they left, couldn't connect) it goes back to the lobby screen to say so.
function leaveCoop(reason) {
  coop?.dispose();
  conn?.close();
  conn = coop = code = null;
  linking = ready.me = ready.mate = false;
  renderLobby();
  if (!reason) return;
  if (game.state !== 'menu') quitToMenu();
  ui.show('#lobby', true);
  say(reason, true);
}
const again = () => (coop ? setReady(!ready.me) : startGame());
const lobbyOpen = () => !$('#lobby').classList.contains('hidden');

$('#btn-coop').onclick = () => {
  sfx.unlock();
  say('');
  ui.show('#lobby', true);
  if (!device.touch) $('#join-code').focus();
};
$('#btn-host').onclick = () => openLobby();
$('#join-code').oninput = (e) => {
  e.target.value = e.target.value.toUpperCase().replace(/[^A-HJ-NP-Z2-9]/g, ''); // the letters a code can have
  if (e.target.value.length === 5) $('#join-form').requestSubmit(); // no need to press Join
};
$('#join-form').onsubmit = (e) => {
  e.preventDefault();
  const typed = $('#join-code').value;
  if (typed.length !== 5) return say('The code is 5 characters.', true);
  $('#join-code').value = '';
  $('#join-code').blur();
  openLobby(typed);
};
$('#lobby-code').onclick = () => {
  if (code) navigator.clipboard?.writeText(code).then(() => say('Code copied. Send it to your teammate.'), () => {});
};
$('#btn-go').onclick = () => setReady(!ready.me);
$('#btn-lobby-back').onclick = () => {
  if (conn) return leaveCoop(), say(''); // out of the lobby, back to create / join
  ui.show('#lobby', false);
};
renderLobby();
for (const b of document.querySelectorAll('.btn-guide')) b.onclick = toggleGuide;
$('#btn-guide-close').onclick = toggleGuide;
$('#btn-guide-back').onclick = () => ui.guideGo(ui.guidePage - 1);
$('#btn-guide-next').onclick = () => (ui.guidePage < ui.guidePages - 1 ? ui.guideGo(ui.guidePage + 1) : toggleGuide());

// ----------------------------------------------------------------- loop --
const clock = new THREE.Clock();
const FRAME = 1000 / 60; // cap at 60fps: 120Hz screens would do double the work
let last = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const elapsed = now - last;
  if (elapsed < FRAME - 1) return;
  last = elapsed > 2 * FRAME ? now : last + FRAME; // keep the 60Hz beat, resync after a stall
  const dt = Math.min(0.05, clock.getDelta());

  pollPad(dt);
  // controller on the menus: A/✕ = Check In (or play again), Y/△ = Town hall
  if (device.pad && (game.state === 'menu' || game.state === 'over') && !lobbyOpen() && !changelogOpen()) {
    if (pressed.has('Space')) pressed.add('Enter');
    if (pressed.has('KeyY') && game.state === 'menu') startGame('townhall');
  }
  if (pressed.has('Tab') && !changelogOpen()) toggleGuide();
  if (guideOpen()) for (const [k, d] of [['ArrowLeft', -1], ['ArrowRight', 1]]) if (pressed.has(k)) ui.guideGo(ui.guidePage + d);
  // (ignore the Esc that the browser already used to release the mouse)
  if ((pressed.has('Escape') && performance.now() - unlockedAt > 250) || pressed.has('KeyP')) {
    if (changelogOpen()) closeChangelog();
    else if (guideOpen()) toggleGuide();
    else setPaused(game.state === 'playing');
  }
  if (pressed.has('KeyM')) toggleMute();
  if (device.touch && portrait.matches) setPaused(true);
  if (pressed.has('Enter') && game.state === 'over' && document.activeElement?.tagName !== 'BUTTON') again(); // (a focused button takes Enter as a click)
  else if (pressed.has('Enter') && game.state === 'menu' && !lobbyOpen() && !guideOpen() && !changelogOpen() && document.activeElement?.tagName !== 'BUTTON') startGame('normal');
  else if (game.state === 'intro' && (pressed.has('Enter') || pressed.has('Space'))) game.skipIntro();
  // 1-4 = the menu's rows, top to bottom
  if (game.state === 'menu' && !lobbyOpen() && !guideOpen() && !changelogOpen()) {
    document.querySelectorAll('#menu .modes button').forEach((b, i) => pressed.has(`Digit${i + 1}`) && b.click());
  }

  city.update(performance.now() / 1000);
  touch.update(game, device.touch && !guideOpen() && (game.state === 'playing' || game.state === 'intro'));
  game.update(dt, guideOpen() ? IDLE : input); // hands off the keyboard while reading (matters in co-op, where the guide doesn't pause)
  coop?.update(dt);
  document.body.classList.toggle('need-click', !!coop && game.state === 'playing' && !guideOpen() && !locked() && !device.touch && !device.pad);
  if (game.state !== 'menu') ui.render(game, game.state === 'playing' ? dt : 0);
  if (game.state === 'over') unlockPointer();
  renderer.render(scene, camera);
  ui.renderLabels(game.labelsOn);
  for (const p of game.world.posters) p.visible = game.state !== 'menu';
  for (const o of game.world.townhallOnly) o.visible = game.townhall && game.state !== 'menu';
  // held item on top of everything (its own scene, depth cleared)
  if ((game.held || game.chores.can.visible) && game.state !== 'menu' && game.extView < 0.3) {
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(game.view.scene, game.view.camera);
    renderer.autoClear = true;
  }
  pressed.clear();
  const loading = $('#loading');
  if (loading) { // first frame is on screen: fade the loading cover out
    loading.style.opacity = 0;
    loading.style.pointerEvents = 'none';
    setTimeout(() => loading.remove(), 300);
    loading.id = '';
  }
}
requestAnimationFrame(frame);

// handy for debugging from the console
window.__game = game;
