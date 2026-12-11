// DOM-based HUD: initiative tickets, meters, toasts, speech bubbles, menus.
import * as THREE from 'three';
import { ITEMS, PROCESS, TUNING, PERFORMANCE_REVIEWS, GAME_OVER_REASONS, STATIONS } from './data.js';
import { device, keyHint, onDeviceChange } from './device.js';
import { labels } from './models.js';

// The key/button names inside a hint ("Hold SPACE", "hold E", Ⓐ) drawn as raised keycaps
const keyCaps = (text) => text.replace(/\b(SPACE|Space)\b|(?<=\b[Hh]old )E\b|[ⒶⓍ✕□]|🛠️|✋/g, (k) => `<kbd class="cap">${k.toUpperCase()}</kbd>`);

const $ = (sel) => document.querySelector(sel);
const CONTROLS_FULL_FOR = 20; // seconds of play before the controls bar shrinks
const fmt = (s) => {
  const neg = s < 0;
  s = Math.abs(Math.ceil(s));
  return `${neg ? '+' : ''}${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export class UI {
  constructor(camera) {
    this.camera = camera;
    this.orderEls = new Map();
    this.bubbles = [];
    this.floats = [];
    this.tmp = new THREE.Vector3();
    this.lastHeldKey = '';
    this.buildGuide();
    onDeviceChange(() => this.buildGuide());
  }

  // ------------------------------------------------------------------ HUD --
  render(game, dt) {
    // tickets
    const heldContents = game.held?.type === 'folder' ? game.held.contents : [];
    const live = new Set();
    const row = [...game.orders].reverse(); // left to right, newest first
    for (const o of row) live.add(o.id);
    for (const [id, el] of this.orderEls) {
      if (!live.has(id)) {
        el.remove();
        this.orderEls.delete(id);
      }
    }
    for (const [i, o] of row.entries()) {
      let el = this.orderEls.get(o.id);
      if (!el) {
        el = document.createElement('div');
        el.className = 'ticket enter';
        el.innerHTML = `
          <div class="t-head"><span>${o.urgent ? '🚨' : ''}</span><span class="t-time"></span></div>
          <div class="t-name">${o.recipe.name}</div>
          <div class="t-needs" style="--n:${o.recipe.needs.length + 1}"><span class="t-folder" title="All of it, in one Project Folder">📁</span>${o.recipe.needs.map((n) => `<span class="chip" data-n="${n}" title="${ITEMS[n].name}">${ITEMS[n].emoji}</span>`).join('')}</div>
          <div class="t-bar"><div></div></div>`;
        $('#orders').appendChild(el);
        this.orderEls.set(o.id, el);
        requestAnimationFrame(() => el.classList.remove('enter'));
      }
      el.style.order = i;
      const p = Math.max(0, o.timeLeft / o.timeTotal);
      const bar = el.querySelector('.t-bar div');
      bar.style.width = `${p * 100}%`;
      bar.style.background = p > 0.5 ? '#5af168' : p > 0.25 ? '#ffcc4d' : '#ff6e6e';
      el.querySelector('.t-time').textContent = o.overdue ? `OVERDUE ${fmt(o.timeLeft)}` : fmt(o.timeLeft);
      el.classList.toggle('overdue', o.overdue);
      el.classList.toggle('urgent', o.urgent && !o.overdue);
      el.classList.toggle('panic', !o.overdue && p < 0.2);
      for (const chip of el.querySelectorAll('.chip')) chip.classList.toggle('have', heldContents.includes(chip.dataset.n));
      // the folder in your hands is exactly this ticket: hand it in
      el.classList.toggle('ready', heldContents.length === o.recipe.needs.length && o.recipe.needs.every((n) => heldContents.includes(n)));
    }

    // meters
    const conf = Math.max(0, game.confidence);
    $('#conf-fill').style.width = `${conf}%`;
    $('#conf-fill').style.background = conf > 60 ? '#5af168' : conf > 30 ? '#ffcc4d' : '#ff6e6e';
    $('#conf-val').textContent = Math.round(conf);
    $('#score').textContent = `$${game.score}M`;
    const bl = game.orders.length;
    $('#backlog').textContent = `${bl} / ${TUNING.maxBacklog}`;
    $('#backlog-box').classList.toggle('danger', bl >= TUNING.maxBacklog - 2);
    const bar = game.state === 'playing' && game.hudBar;
    $('#work-bar').classList.toggle('hidden', !bar);
    if (bar) {
      $('#work-bar div').style.width = `${Math.min(1, Math.max(0, bar.p)) * 100}%`;
      $('#work-bar div').style.background = `#${bar.color.toString(16).padStart(6, '0')}`;
    }
    document.body.classList.toggle('townhall', game.mode === 'townhall');
    document.body.classList.toggle('tv-view', game.tvView > 0.5); // watching the eAcademy TV (or the meeting) up close
    document.body.classList.toggle('meet-view', game.closeUp === 'meeting');
    document.body.classList.toggle('ext-view', game.extView > 0.5); // pulled back to watch a fire being put out
    // full controls for the first stretch, then just the essentials
    $('#controls').classList.toggle('mini', game.time > CONTROLS_FULL_FOR);

    this.updateBubbles(dt);
  }

  setHeld(info) {
    const key = (info ? info.emoji + info.hint : '') + device.touch + device.pad;
    if (key === this.lastHeldKey) return;
    this.lastHeldKey = key;
    const el = $('#held');
    el.classList.toggle('fire', info?.emoji === '🔥');
    el.classList.remove('pop'); // a new hint pops, so it catches the eye
    void el.offsetWidth;
    el.classList.add('pop');
    if (!info) {
      el.innerHTML = `<span class="h-empty">Hands free. Grab what a ticket needs from a person or desk${device.touch ? '' : ` ${keyCaps(keyHint('grab'))}`}</span>`;
      return;
    }
    el.innerHTML = `<span class="h-emoji">${info.emoji}</span><div><div class="h-name">${info.name}</div><div class="h-hint">${keyCaps(info.hint)}</div></div>`;
  }

  setStatus(text) {
    const el = $('#status');
    el.textContent = text ?? '';
    el.style.display = text ? 'block' : 'none';
  }

  toast(text, kind = 'info') {
    const el = document.createElement('div');
    el.className = `toast ${kind}`;
    el.textContent = text;
    $('#toasts').prepend(el);
    while ($('#toasts').children.length > 3) $('#toasts').lastChild.remove();
    setTimeout(() => el.classList.add('fade'), 4200);
    setTimeout(() => el.remove(), 4800);
  }

  // Ross leans in from a random screen edge for a couple of seconds, just checking in
  peek(ms = 2000) {
    const el = $('#peek');
    const at = `${5 + Math.random() * 55}%`; // somewhere along that edge
    // [position, hidden/shown transform axis and sign, image turn so his head points in]
    const sides = [
      [{ left: 0, top: at }, 'X', -1, 90],
      [{ right: 0, top: at }, 'X', 1, -90],
      [{ top: 0, left: at }, 'Y', -1, 180],
      [{ bottom: 0, left: at }, 'Y', 1, 0],
    ];
    const [pos, axis, sign, rot] = sides[(Math.random() * sides.length) | 0];
    el.classList.remove('show');
    el.style.cssText = 'transition: none; left: auto; top: auto';
    Object.assign(el.style, pos);
    el.style.setProperty('--hide', `translate${axis}(${sign * 100}%)`);
    el.style.setProperty('--show', `translate${axis}(${sign * 60}%)`);
    el.style.setProperty('--rot', `${rot}deg`);
    void el.offsetWidth; // jump off-screen on the new edge before sliding in
    el.style.transition = '';
    el.classList.add('show');
    clearTimeout(this.peekT);
    this.peekT = setTimeout(() => el.classList.remove('show'), ms);
  }

  banner(title, text, kind = 'bad', ms = 3800) {
    const el = $('#banner');
    el.className = `show ${kind}`;
    el.innerHTML = `<div class="b-title">${title}</div><div class="b-text">${keyCaps(text)}</div>`;
    clearTimeout(this.bannerT);
    this.bannerT = setTimeout(() => (el.className = ''), ms);
  }

  // html: our own strings only; a <span> is the red half of the logo's two tones
  titleCard(html, ms = 2000, big = false) {
    const el = $('#title-card');
    el.innerHTML = html;
    el.classList.toggle('big', big);
    el.classList.add('show');
    clearTimeout(this.titleT);
    this.titleT = setTimeout(() => el.classList.remove('show'), ms);
  }

  // -------------------------------------------- world-anchored text (DOM) --
  unbubble(obj) {
    const old = this.bubbles.find((b) => b.obj === obj && b.kind === 'bubble');
    if (old) { old.el.remove(); this.bubbles.splice(this.bubbles.indexOf(old), 1); }
  }

  bubble(obj, text, cls = '') {
    this.unbubble(obj);
    const el = document.createElement('div');
    el.className = `bubble ${cls}`;
    el.textContent = text;
    $('#world-ui').appendChild(el);
    this.bubbles.push({ kind: 'bubble', obj, el, t: 2.6, y: 1.55 * (obj.scale?.x ?? 1) });
  }

  float(pos, text, kind = 'info') {
    const el = document.createElement('div');
    el.className = `float ${kind}`;
    el.textContent = text;
    $('#world-ui').appendChild(el);
    this.bubbles.push({ kind: 'float', pos: new THREE.Vector3(pos.x, (pos.y ?? 0) + 0.9, pos.z), el, t: 1.8, rise: 0 });
  }

  updateBubbles(dt) {
    const w = window.innerWidth, h = window.innerHeight;
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i];
      b.t -= dt;
      if (b.t <= 0) {
        b.el.remove();
        this.bubbles.splice(i, 1);
        continue;
      }
      if (b.kind === 'bubble') {
        b.obj.getWorldPosition(this.tmp);
        this.tmp.y += b.y;
      } else {
        b.rise += dt * 0.6;
        this.tmp.copy(b.pos);
        this.tmp.y += b.rise;
      }
      this.tmp.project(this.camera);
      // behind the camera: hide instead of drawing it mirrored
      b.el.style.display = this.tmp.z > 1 ? 'none' : '';
      b.el.style.transform = `translate(-50%, -100%) translate(${(this.tmp.x * 0.5 + 0.5) * w}px, ${(-this.tmp.y * 0.5 + 0.5) * h}px)`;
      b.el.style.opacity = Math.min(1, b.t * 2);
    }
  }

  // station signs and name tags (models.js labelSprite), sized like a sprite
  // of the same world height. Call after the scene renders so they don't lag.
  renderLabels(show = true) {
    const h = window.innerHeight, w = window.innerWidth, cam = this.camera;
    for (const o of labels) {
      const d = o.userData;
      if (!d.el) {
        d.el = document.createElement('div');
        d.el.className = `label ${d.cls ?? ''}`;
        d.el.textContent = d.text;
        d.el.style.background = d.bg;
        d.el.style.color = d.fg;
        $('#world-ui').prepend(d.el); // under bubbles and floats
      }
      let vis = show || !!d.always;
      for (let p = o; p && vis; p = p.parent) vis = p.visible;
      const depth = -o.getWorldPosition(this.tmp).applyMatrix4(cam.matrixWorldInverse).z;
      vis &&= depth > cam.near;
      d.el.style.display = vis ? '' : 'none';
      if (!vis) continue;
      const px = (d.height * cam.projectionMatrix.elements[5] * h) / (2 * depth); // on-screen height
      this.tmp.applyMatrix4(cam.projectionMatrix);
      d.el.style.fontSize = `${px * 0.625}px`;
      d.el.style.transform = `translate(-50%, -50%) translate(${(this.tmp.x * 0.5 + 0.5) * w}px, ${(-this.tmp.y * 0.5 + 0.5) * h}px)`;
    }
  }

  clearWorldText() {
    for (const b of this.bubbles) b.el.remove();
    this.bubbles = [];
    for (const el of this.orderEls.values()) el.remove();
    this.orderEls.clear();
    $('#toasts').innerHTML = '';
    $('#banner').className = '';
    $('#title-card').classList.remove('show');
    this.setStatus(null);
    this.lastHeldKey = null;
  }

  // ------------------------------------------------------------- screens --
  show(id, on = true) {
    $(id).classList.toggle('hidden', !on);
  }

  showGameOver(game) {
    const reason = GAME_OVER_REASONS[game.gameOverReason];
    const s = game.stats;
    const review = [...PERFORMANCE_REVIEWS].reverse().find((r) => s.delivered >= r.min);
    const pct = s.requested ? Math.round((s.delivered / s.requested) * 100) : 0;
    $('#go-title').textContent = reason.title;
    $('#go-reason').textContent = reason.text;
    $('#go-review-title').textContent = review.title;
    $('#go-review-text').textContent = review.text;
    $('#go-stats').innerHTML = [
      ['Initiatives requested', s.requested],
      ['Initiatives delivered', `${s.delivered} (${pct}%)`],
      ['Delivered late', s.lateDelivered],
      ['Went overdue', s.overdue],
      ['Rejected by execs', s.wrong],
      ['Production incidents', s.fires],
      ['Meetings attended', s.meetings],
      ['Scope creep generated', s.scopeCreep],
      ['Coffees consumed', s.coffee],
      ['Shareholder value', `$${game.score}M`],
      ['Survived', `${Math.floor(game.time / 60)}m ${Math.floor(game.time % 60)}s`],
    ].map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('');
    const best = Math.max(game.score, Number(localStorage.getItem('overcommitted-best') || 0));
    localStorage.setItem('overcommitted-best', best);
    $('#go-best').textContent = `Best shareholder value: $${best}M`;
    this.show('#gameover', true);
  }

  // The Field Guide: four short pages, zero to hero, one idea each. The names, keys and
  // numbers come from data.js and device.js, so it follows the rules and the device in use.
  buildGuide() {
    const cap = (action) => keyCaps(keyHint(action));
    const key = (k) => `<kbd class="cap">${k}</kbd>`;
    const item = (k) => `${ITEMS[k].emoji} ${ITEMS[k].name}`;
    const from = {};
    for (const d of Object.values(STATIONS)) if (d.kind === 'dispenser') from[d.item] = d.label;
    const tiles = (list, arrow = '') => `<div class="g-tiles">${list.map(([emoji, title, text]) => `<div><i>${emoji}</i><b>${title}</b><small>${text}</small></div>`).join(arrow)}</div>`;
    const controls = device.pad ? 'Left stick moves · right stick looks'
      : device.touch ? 'Left thumb moves · right thumb looks'
      : `${key('WASD')} move · ${key('MOUSE')} look`;
    const dash = device.pad ? key(device.padA === '✕' ? '○' : 'Ⓑ') : device.touch ? key('💨') : key('SHIFT');
    // one row per raw item, in the order you do it: who has it → grab it → take it to a station → do this → you get
    const st = (cls, text) => `<em class="g-st ${cls}">${text}</em>`;
    const where = { workstation: st('workstation', `💻 ${STATIONS.W.label}`), meeting: st('meeting', `🗣️ ${STATIONS.M.label}`), server: st('server', `🖥️ ${STATIONS.S.label}`) };
    const todo = { workstation: cap('work'), meeting: 'wait', server: 'wait' };
    const makes = Object.entries(PROCESS).flatMap(([proc, map]) => Object.entries(map).map(([raw, out]) =>
      `<div>${st('person', from[raw])}<span>${item(raw)}</span><i>→</i>${where[proc]}<u>${todo[proc]}</u><i>→</i><b>${item(out)}</b></div>`)).join('');

    const pages = [
      ['The job', tiles([
        ['🎫', 'Ticket', 'Its icons are what it needs.'],
        ['🛠️', 'Make', 'Get raw bits from people. Finish them at a station.'],
        ['📁', 'Folder', 'It all goes in one folder, from the tray by the boardroom.'],
        ['🏛️', 'Deliver', 'Hand it in. It must match the ticket exactly.'],
      ], '<span>→</span>') + `<p>${controls} · ${cap('grab')} grab or place · ${cap('work')} work</p>
        <p>Lost? The panel at the bottom says where to go next, and a yellow sign marks the spot.</p>`],

      ['Make it', `<div class="g-make"><div class="g-head"><b>Visit</b><b>Grab</b><i></i><b>Take it to</b><b>Then</b><i></i><b>You get</b></div>${makes}</div>
        <p>💻 Any free desk with a computer. 🗣️ 🖥️ Collect it before it turns to ${ITEMS.scopecreep.emoji} or 🔥.<br>${item('coffee')} needs no work: grab it from the machine.</p>`],

      ['Stay employed', `<p>Overdue tickets and fires drain leadership confidence. At zero, or past ${TUNING.maxBacklog} open tickets, it is over.</p>
        <ul class="g-rows g-fix">
          <li><b>🔥 Fire</b><span>Grab the 🧯 Playbook from the oak table by the windows, then ${cap('work')} at the flames.</span></li>
          <li><b>${item('scopecreep')}</b><span>Bin it in the ${STATIONS.R.label} and start again.</span></li>
          <li><b>🥀 Plants, papers</b><span>Walk up and ${cap('work')}.</span></li>
          <li><b>🕵️ Audit</b><span>An urgent ticket. Do it first.</span></li>
        </ul>`],

      ['Pro moves', tiles([
        ['⏱️', 'Slow stuff first', 'Start meetings and servers, then work a desk.'],
        ['📁', 'Folder shortcuts', 'Take a finished thing to the tray and it comes back in a folder. Or park a folder on a desk and fill it.'],
        ['💨', 'Dash', `${dash} for a burst of speed.`],
        ['🪑', 'Guard your desk', 'Colleagues never take one with your stuff on it.'],
      ])],
    ];
    this.guidePages = pages.length;
    $('.guide-content').innerHTML = `<div class="g-tabs">${pages.map(([name], n) => `<button data-go="${n}"><i>${n + 1}</i>${name}</button>`).join('')}</div>
      <div class="g-pages">${pages.map(([, body]) => `<section>${body}</section>`).join('')}</div>`;
    for (const b of document.querySelectorAll('.g-tabs button')) b.onclick = () => this.guideGo(+b.dataset.go);
    this.guideGo(this.guidePage ?? 0);
  }

  // turn to a page of the Field Guide
  guideGo(n) {
    n = this.guidePage = Math.max(0, Math.min(this.guidePages - 1, n));
    document.querySelectorAll('.g-tabs button').forEach((b, i) => b.classList.toggle('on', i === n));
    document.querySelectorAll('.g-pages section').forEach((p, i) => p.classList.toggle('on', i === n));
    $('#btn-guide-back').disabled = n === 0;
    $('#btn-guide-next').textContent = n === this.guidePages - 1 ? 'Got it ✔' : 'Next ▶';
  }
}
