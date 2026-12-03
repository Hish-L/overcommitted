// Co-op transport. The lobby server (worker/index.js) introduces the two browsers:
// each opens one WebSocket and they swap WebRTC details through it. If they can
// reach each other, everything (ready-up, the game itself, rematches) travels
// straight between the two players over a data channel and the WebSocket closes,
// so playing costs the server nothing. If they can't (a corporate proxy, strict
// NATs, WebRTC switched off), the WebSocket stays open and the lobby server passes
// the game along instead. The host picks, so both sides always agree.
const SERVER = import.meta.env.DEV ? `ws://${location.hostname}:8787` : 'wss://overcommitted-lobby.hishamlegha.workers.dev';
// ponytail: relayed games share the Worker's daily quota: 40 messages a second per
// lobby is ~7,200 Durable Object requests an hour, so the free plan's 100,000 a day
// is about 14 lobby-hours. If that runs out, send less often over the relay
// (SEND_EVERY in coop.js) or move to Workers Paid.
const ICE = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];
const P2P_TIMEOUT = 4000; // host: how long a direct connection gets before the server relays instead
const CONNECT_TIMEOUT = 15000; // guest: the host has picked one or the other long before this

// code: the lobby to join, or null to create one.
// on: { code(code), found(yes), open(), message(msg), close(why) }
//   found: a teammate showed up and we're connecting (or, false, they left again)
//   why: 'notfound' | 'full' | 'server' | 'left' | 'quit'
export function connect(code, on) {
  const host = !code;
  let pc = null, dc = null, open = false, relay = false, dead = false, timer = 0;
  const ws = new WebSocket(SERVER + (host ? '' : `?code=${code}`));
  const signal = (m) => ws.readyState === WebSocket.OPEN && ws.send(JSON.stringify(m));
  const ping = setInterval(() => ws.readyState === WebSocket.OPEN && ws.send('ping'), 25000);

  const hangUp = () => {
    clearTimeout(timer);
    if (dc) dc.onclose = null; // we're closing it ourselves: not a teammate leaving
    pc?.close();
    pc = dc = null;
  };
  const end = (why) => {
    if (dead) return;
    dead = true;
    clearInterval(ping);
    ws.close();
    hangUp();
    on.close(why);
  };

  // connected: directly, or with the lobby server passing everything along
  const opened = (viaServer) => {
    open = true;
    relay = viaServer;
    if (relay) hangUp(); // the WebSocket (and its keep-alive) is the connection now
    else {
      clearInterval(ping);
      clearTimeout(timer);
      ws.close(); // introductions are over
    }
    on.open();
  };
  // host: direct didn't work, so tell the guest we're going through the server
  const fallBack = () => {
    if (open || pc?.connectionState === 'connected') return; // the data channel is about to open
    signal({ t: 'relay' });
    opened(true);
  };

  const wire = (channel) => {
    dc = channel;
    dc.onopen = () => opened(false);
    dc.onmessage = (e) => on.message(JSON.parse(e.data));
    dc.onclose = () => end('left');
  };

  // a fresh peer connection per attempt (the host may see a guest come and go)
  const dial = () => {
    hangUp();
    on.found(true);
    // set before the peer connection: that throws where WebRTC is switched off
    timer = setTimeout(host ? fallBack : () => end('server'), host ? P2P_TIMEOUT : CONNECT_TIMEOUT);
    pc = new RTCPeerConnection({ iceServers: ICE });
    pc.onicecandidate = (e) => e.candidate && signal({ ice: e.candidate });
    // a guest whose attempt fails just waits for the host to say 'relay'
    pc.onconnectionstatechange = () => pc?.connectionState === 'failed' && (open ? end('left') : host && fallBack());
    pc.ondatachannel = (e) => wire(e.channel);
  };

  ws.onmessage = async (e) => {
    if (e.data === 'pong') return;
    const m = JSON.parse(e.data);
    if (m.g) return relay && on.message(m.g); // the game, relayed
    try {
      if (m.t === 'code') on.code(m.code);
      else if (m.t === 'error') end(m.error);
      else if (m.t === 'relay') open || opened(true);
      else if (m.t === 'joined') {
        dial();
        wire(pc.createDataChannel('game'));
        await pc.setLocalDescription();
        signal({ sdp: pc.localDescription });
      } else if (m.t === 'left') {
        if (!host || open) return end('left');
        // the guest gave up before we were connected: back to waiting for one
        hangUp();
        on.found(false);
      } else if (m.sdp) {
        if (m.sdp.type === 'offer') dial();
        await pc.setRemoteDescription(m.sdp);
        if (m.sdp.type === 'offer') {
          await pc.setLocalDescription();
          signal({ sdp: pc.localDescription });
        }
      } else if (m.ice) await pc?.addIceCandidate(m.ice);
    } catch (err) {
      console.warn('co-op signalling', err);
    }
  };
  ws.onclose = () => (relay || !open) && end('server');
  addEventListener('pagehide', () => end('quit'), { once: true });

  return {
    host,
    send: (m) => (relay ? signal({ g: m }) : dc?.readyState === 'open' && dc.send(JSON.stringify(m))),
    close: () => end('quit'),
  };
}
