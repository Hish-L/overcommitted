// Co-op transport. The lobby server (worker/index.js) only introduces the two
// browsers: each opens one WebSocket, they swap WebRTC details through it, and
// from then on everything (ready-up, the game itself, rematches) travels straight
// between the two players over a data channel. The WebSocket closes once that is
// open, so playing costs the server nothing.
const SERVER = import.meta.env.DEV ? `ws://${location.hostname}:8787` : 'wss://overcommitted-lobby.hishamlegha.workers.dev';
// ponytail: STUN only, so two players who are both behind strict (symmetric) NATs
// or a UDP-blocking firewall can't reach each other. If that shows up, hand out
// Cloudflare TURN credentials from the Worker and add them here.
const ICE = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];
const CONNECT_TIMEOUT = 15000;

// code: the lobby to join, or null to create one.
// on: { code(code), found(yes), open(), message(msg), close(why) }
//   found: a teammate showed up and we're connecting (or, false, they left again)
//   why: 'notfound' | 'full' | 'server' | 'p2p' | 'left' | 'quit'
export function connect(code, on) {
  const host = !code;
  let pc = null, dc = null, open = false, dead = false, timer = 0;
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

  const wire = (channel) => {
    dc = channel;
    dc.onopen = () => {
      open = true;
      clearInterval(ping);
      clearTimeout(timer);
      ws.close(); // introductions are over
      on.open();
    };
    dc.onmessage = (e) => on.message(JSON.parse(e.data));
    dc.onclose = () => end('left');
  };

  // a fresh peer connection per attempt (the host may see a guest come and go)
  const dial = () => {
    hangUp();
    pc = new RTCPeerConnection({ iceServers: ICE });
    pc.onicecandidate = (e) => e.candidate && signal({ ice: e.candidate });
    pc.onconnectionstatechange = () => pc.connectionState === 'failed' && end(open ? 'left' : 'p2p');
    pc.ondatachannel = (e) => wire(e.channel);
    timer = setTimeout(() => end('p2p'), CONNECT_TIMEOUT);
    on.found(true);
  };

  ws.onmessage = async (e) => {
    if (e.data === 'pong') return;
    const m = JSON.parse(e.data);
    try {
      if (m.t === 'code') on.code(m.code);
      else if (m.t === 'error') end(m.error);
      else if (m.t === 'joined') {
        dial();
        wire(pc.createDataChannel('game'));
        await pc.setLocalDescription();
        signal({ sdp: pc.localDescription });
      } else if (m.t === 'left') {
        if (!host) return end('left');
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
  ws.onclose = () => !open && end('server');
  addEventListener('pagehide', () => end('quit'), { once: true });

  return {
    host,
    send: (m) => dc?.readyState === 'open' && dc.send(JSON.stringify(m)),
    close: () => end('quit'),
  };
}
