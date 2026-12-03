// 2-player co-op (normal mode). The host's game is the real one: it runs every
// rule and sends the guest a snapshot of the office 20 times a second. The guest
// only simulates its own body (walking, looking, the lift ride), tells the host
// where it is and what it wants to do, and redraws the office from the snapshots.
// Everything travels peer-to-peer (net.js); the lobby server never sees a game.
//
//   guest -> host   p   [x, z, yaw, target, working]   20/s
//                   act station                        Space at a station
//   host -> guest   s   the snapshot (see snapshot())  20/s
//                   ui / sfx                           text and sounds the rules produced
//                   over reason                        game over
//   either way      skip                               skipped the lift ride
import { RECIPES } from './data.js';
import { Item } from './game.js';
import { makePlayer, labelSprite, removeLabel } from './models.js';
import { sprayJet } from './world.js';
import { sfx } from './audio.js';
import * as THREE from 'three';

const SEND_EVERY = 0.05;
// text both players see; floats and the sounds below only reach whoever caused them
const SHARED_UI = new Set(['float', 'toast', 'banner', 'setStatus', 'bubble', 'peek']);
const OWN_SFX = new Set(['pickup', 'drop', 'type', 'wrong', 'hiss', 'drip', 'shred']);
const ALL_SFX = ['done', 'deliver', 'email', 'overdue', 'alarm', 'ruin'];
const r2 = (v) => Math.round(v * 100) / 100;
const r3 = (v) => Math.round(v * 1000) / 1000;
const _from = new THREE.Vector3(), _to = new THREE.Vector3();

// an item as a string and back: "folder,llm,coffee" (a folder and what's in it)
const pack = (it) => (it ? [it.type, ...it.contents].join(',') : '');
function unpack(s, scene) {
  const [type, ...contents] = s.split(',');
  const it = new Item(type, scene);
  it.contents = contents;
  it.refreshContents();
  return it;
}

export class Coop {
  constructor(game, conn) {
    this.game = game;
    this.conn = conn;
    this.host = conn.host;
    this.sendIn = 0;
    // everything a player can face, in an order both games agree on
    this.all = [...game.world.stations, ...game.world.planters, game.world.tv].filter(Boolean);

    // the teammate: a body in the world with the same fields the rules use for ours
    const mesh = makePlayer(0x8fb8ff);
    const tag = labelSprite('▼ TEAMMATE', 0.2, '#2f6fe0');
    tag.userData.always = true; // shows in the lift too, like "YOU"
    tag.position.y = 1.7;
    mesh.add(tag);
    mesh.visible = false;
    game.scene.add(mesh);
    this.peer = { mesh, tag, held: null, target: null, working: false, spraying: null, wantWork: false, walkT: 0, wobble: 0, to: null };

    game.coop = this;
    if (this.host) this.relay();
  }

  send(m) {
    this.conn.send(m);
  }

  // host: whatever the rules say or play goes to the guest as well. While the rules
  // run for the guest (game.acting), their floats and hand sounds go only to them.
  relay() {
    const { game } = this, ui = game.ui;
    this.ui = ui;
    const ref = (obj) => { // who's talking, as something the other game can look up
      const st = this.all.findIndex((s) => s.npc === obj);
      if (st >= 0) return ['st', st];
      const bot = game.hotdesk.bots.find((b) => b.mesh === obj);
      return bot ? ['bot', bot.id] : obj === game.phil.mesh ? ['phil'] : null;
    };
    game.ui = new Proxy(ui, {
      get: (_, k) => {
        const v = ui[k];
        if (typeof v !== 'function') return v;
        if (!SHARED_UI.has(k)) return v.bind(ui);
        return (...a) => {
          const args = k === 'bubble' ? [ref(a[0]), a[1], a[2]] : k === 'float' ? [{ x: a[0].x, y: a[0].y, z: a[0].z }, a[1], a[2]] : a;
          if (k !== 'bubble' || args[0]) this.send({ t: 'ui', k, a: args });
          if (!(k === 'float' && game.acting)) ui[k](...a);
        };
      },
    });
    this.sfx = {};
    for (const name of [...OWN_SFX, ...ALL_SFX]) {
      const play = this.sfx[name] = sfx[name];
      sfx[name] = () => {
        if (!OWN_SFX.has(name) || game.acting) this.send({ t: 'sfx', n: name });
        if (!OWN_SFX.has(name) || !game.acting) play();
      };
    }
  }

  // new game: empty hands, back in the lift
  reset() {
    const p = this.peer;
    p.held?.dispose();
    Object.assign(p, { held: null, target: null, working: false, spraying: null, wantWork: false, to: null });
  }

  // guest: Space at a station. The host's game decides what happens.
  act(st) {
    this.send({ t: 'act', st: this.all.indexOf(st) });
  }

  // host: the guest is holding the work key at whatever they're facing
  work(dt) {
    const p = this.peer;
    if (!this.host) return;
    p.working = false;
    p.spraying = null;
    if (p.wantWork && p.target) this.game.as(p, () => this.game.work(dt));
  }

  over(reason) {
    if (!this.host) return;
    this.send(this.snapshot()); // the final score
    this.send({ t: 'over', reason });
  }

  receive(m) {
    const g = this.game, p = this.peer;
    if (m.t === 'p' && this.host) this.hear(m.me);
    else if (m.t === 's' && !this.host) this.apply(m);
    else if (m.t === 'act' && this.host && g.state === 'playing' && this.all[m.st]) {
      g.as(p, () => { g.target = this.all[m.st]; g.interact(); });
      this.sendIn = 0; // show them the result right away
    } else if (m.t === 'ui' && !this.host) {
      const a = m.a;
      if (m.k === 'bubble') {
        const [kind, id] = a[0];
        a[0] = kind === 'st' ? this.all[id]?.npc : kind === 'bot' ? g.hotdesk.bots.find((b) => b.id === id)?.mesh : g.phil.mesh;
        if (!a[0]) return;
      }
      if (SHARED_UI.has(m.k)) g.ui[m.k](...a);
    } else if (m.t === 'sfx' && !this.host) {
      if (OWN_SFX.has(m.n) || ALL_SFX.includes(m.n)) sfx[m.n]();
    } else if (m.t === 'skip') g.skipIntro(true);
    else if (m.t === 'over' && !this.host) {
      g.state = 'playing'; // even if we'd just paused
      g.endGame(m.reason);
    }
  }

  // where the teammate is and what they're up to
  hear([x, z, yaw, target, working]) {
    const p = this.peer;
    if (!p.to) p.mesh.position.set(x, 0, z); // first word from them: no gliding in from the origin
    p.to = { x, z, yaw };
    p.target = this.all[target] ?? null;
    p.wantWork = !!working;
    if (!this.host) { // the host works these out by running the rules (work())
      p.working = !!working;
      p.spraying = working && p.target?.fire ? p.target : null;
    }
  }

  // host -> guest, 20 times a second: everything in the office that can change
  snapshot() {
    const g = this.game, st = {};
    this.all.forEach((s, i) => {
      if (!s.item && !s.fire && !s.chore && !s.progress) return; // most desks are empty: leave them out
      st[i] = [pack(s.item), r3(s.progress || 0), +!!s.done, r2(s.overT || 0), +!!s.fire, r2(s.extT || 0), s.chore?.kind ?? 0, r2(s.chore?.t ?? 0)];
    });
    const phil = g.phil.mesh.position;
    return {
      t: 's',
      me: this.me(),
      held: [pack(g.held), pack(this.peer.held)],
      n: [r2(g.time), g.score, r2(g.confidence), r2(g.slowT)],
      stats: g.stats,
      orders: g.orders.map((o) => [o.id, RECIPES.indexOf(o.recipe), o.timeTotal, r2(o.timeLeft), +o.overdue, +o.urgent]),
      st,
      bots: g.hotdesk.bots.map((b) => [b.id, r2(b.mesh.position.x), r2(b.mesh.position.z), r2(b.mesh.rotation.y), b.state, g.world.stations.indexOf(b.desk), b.shirt, b.tie]),
      phil: [r2(phil.x), r2(phil.z)],
    };
  }

  me() {
    const g = this.game, p = g.player.position;
    return [r2(p.x), r2(p.z), r2(g.yaw), this.all.indexOf(g.target), +(this.host ? g.working : g.wantWork)];
  }

  // guest: make our office match the host's
  apply(s) {
    const g = this.game, p = this.peer;
    this.hear(s.me);
    this.carry(p, s.held[0]);
    if (pack(g.held) !== s.held[1]) {
      g.takeHeld()?.dispose();
      if (s.held[1]) g.hold(unpack(s.held[1], g.scene));
    }
    [g.time, g.score, g.confidence, g.slowT] = s.n;
    g.stats = s.stats;
    g.orders = s.orders.map(([id, recipe, timeTotal, timeLeft, overdue, urgent]) => ({ id, recipe: RECIPES[recipe], timeTotal, timeLeft, overdue: !!overdue, urgent: !!urgent }));
    this.all.forEach((st, i) => {
      const [item = '', progress = 0, done = 0, overT = 0, fire = 0, extT = 0, chore = 0, choreT = 0] = s.st[i] ?? [];
      if (pack(st.item) !== item) {
        st.item?.dispose();
        st.item = null;
        if (item) g.placeOn(st, unpack(item, g.scene));
      }
      if (!!st.fire !== !!fire) g.setFire(st, !!fire);
      Object.assign(st, { progress, done: !!done, overT, extT });
      if (chore && !st.chore) g.chores.begin(st, chore);
      else if (!chore && st.chore) g.chores.complete(st);
      if (st.chore) st.chore.t = choreT;
    });
    g.hotdesk.puppets(s.bots);
    // Phil strolls after the host's Phil (or jumps there if he's nowhere near)
    const phil = g.phil, [px, pz] = s.phil;
    if (Math.hypot(px - phil.mesh.position.x, pz - phil.mesh.position.z) > 3) phil.mesh.position.set(px, 0, pz);
    phil.waypoints = [{ x: px, z: pz }];
  }

  // put what the teammate holds in their avatar's hands (packed: what the host says they hold)
  carry(p, packed) {
    if (packed !== undefined && pack(p.held) !== packed) {
      p.held?.dispose();
      p.held = packed ? unpack(packed, this.game.scene) : null;
    }
    const it = p.held, body = p.mesh.userData.body;
    if (!it || it.mesh.parent === body) return;
    body.add(it.mesh);
    it.mesh.position.set(0, 0.6, 0.42);
    it.mesh.rotation.set(0, 0, 0);
    it.mesh.scale.setScalar(0.7);
  }

  // every frame, whatever the game is doing: move their body, say where ours is
  update(dt) {
    const g = this.game, p = this.peer, m = p.mesh;
    m.visible = g.state !== 'menu' && !!p.to;
    if (p.to) {
      const k = 1 - Math.exp(-dt * 16), dx = p.to.x - m.position.x, dz = p.to.z - m.position.z;
      m.position.x += dx * k;
      m.position.z += dz * k;
      // in the lift they ride at our height (their own ride is a few frames off ours)
      m.position.y = g.state === 'intro' ? g.player.position.y : 0;
      const turn = p.to.yaw - m.rotation.y;
      m.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * k;
      g.animatePlayer(dt, Math.hypot(dx, dz) > 0.04, p, m.userData);
      this.carry(p);
      if (p.spraying?.fireFx && g.state === 'playing') { // their extinguisher jet
        const st = p.spraying;
        _from.set(m.position.x + Math.sin(m.rotation.y) * 0.45, 0.95, m.position.z + Math.cos(m.rotation.y) * 0.45);
        sprayJet(g.spray, dt, _from, _to.set(st.slot.x, g.fireCentre(st).y, st.slot.z));
      }
    }
    if (g.state === 'menu' || (this.sendIn -= dt) > 0) return;
    this.sendIn = SEND_EVERY;
    this.send(this.host ? this.snapshot() : { t: 'p', me: this.me() });
  }

  // the session is over: take the teammate out of the world and unhook the relay
  dispose() {
    const g = this.game, p = this.peer;
    p.held?.dispose();
    removeLabel(p.tag);
    g.scene.remove(p.mesh);
    if (this.ui) g.ui = this.ui;
    Object.assign(sfx, this.sfx);
    g.coop = null;
    this.conn.close();
  }
}
