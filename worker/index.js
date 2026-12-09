// Lobby server for 2-player co-op (Cloudflare Worker + one Durable Object per lobby).
// It introduces two browsers to each other: each opens one WebSocket and they
// swap WebRTC connection details through it. If they connect peer-to-peer both
// sockets close (src/net.js), and the whole session costs ~2 Worker requests and
// ~3 Durable Object requests however many games are played in it. If they can't,
// the sockets stay open and the game is passed along here instead: 40 messages a
// second per lobby, billed as 1 request per 20. See README "Co-op".
import { DurableObject } from 'cloudflare:workers';

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O or 1/I/L to misread
const CODE = /^[A-HJ-NP-Z2-9]{5}$/;
// browsers only: the deployed game, or a dev server on this machine / LAN
const ORIGIN = /^(https:\/\/hish-l\.github\.io|http:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?)$/;
const MAX_MESSAGE = 16384; // a WebRTC offer is a few KB, a game snapshot about 1 KB

export default {
  async fetch(req, env) {
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('Overcommitted lobby server', { status: 426 });
    if (!ORIGIN.test(req.headers.get('Origin') ?? '')) return new Response('Forbidden', { status: 403 });
    const lobby = (code) => env.LOBBY.get(env.LOBBY.idFromName(code));
    const code = new URL(req.url).searchParams.get('code');
    if (code != null) return CODE.test(code) ? lobby(code).fetch(req) : new Response('Bad code', { status: 400 });
    // new lobby: draw codes until one is free (28 million of them, so the first one nearly always is)
    for (let i = 0; i < 4; i++) {
      const fresh = Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => ALPHABET[b % ALPHABET.length]).join('');
      const res = await lobby(fresh).fetch(new Request(`https://lobby/?host=${fresh}`, req));
      if (res.status !== 409) return res;
    }
    return new Response('No free lobby code', { status: 503 });
  },
};

export class Lobby extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    // keep-alives from a waiting host are answered without waking (or billing) the object
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  fetch(req) {
    const host = new URL(req.url).searchParams.get('host');
    const here = this.ctx.getWebSockets();
    if (host && here.length) return new Response(null, { status: 409 }); // code already in use
    const [client, server] = Object.values(new WebSocketPair());
    if (host) {
      this.ctx.acceptWebSocket(server); // hibernates while the host waits: no duration billed
      server.send(JSON.stringify({ t: 'code', code: host }));
    } else if (here.length === 1) {
      this.ctx.acceptWebSocket(server);
      here[0].send('{"t":"joined"}'); // the host now sends its WebRTC offer
    } else {
      server.accept();
      server.send(JSON.stringify({ t: 'error', error: here.length ? 'full' : 'notfound' }));
      server.close(1000);
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  // everything else is WebRTC signalling, or the game itself when the two players
  // can't connect directly: pass it to the other player untouched
  webSocketMessage(ws, msg) {
    if (typeof msg !== 'string' || msg.length > MAX_MESSAGE) return;
    for (const peer of this.ctx.getWebSockets()) if (peer !== ws) peer.send(msg);
  }

  webSocketClose(ws) {
    try { ws.close(); } catch { /* already closed */ }
    for (const peer of this.ctx.getWebSockets()) if (peer !== ws) peer.send('{"t":"left"}');
  }
}
