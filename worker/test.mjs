// Lobby server self-check: node worker/test.mjs [ws://localhost:8787]
// (start it first with: npx wrangler@4 dev --config worker/wrangler.jsonc)
import assert from 'node:assert/strict';

const url = process.argv[2] ?? 'ws://localhost:8787';
const open = (query = '', origin = 'http://localhost:5173') => {
  const ws = new WebSocket(url + query, { headers: { Origin: origin } });
  const inbox = [], waiting = [];
  ws.onmessage = (e) => (waiting.length ? waiting.shift()(e.data) : inbox.push(e.data));
  ws.next = () => new Promise((ok, fail) => {
    if (inbox.length) return ok(inbox.shift());
    waiting.push(ok);
    setTimeout(() => fail(new Error('timed out waiting for a message')), 5000);
  });
  ws.failed = new Promise((ok) => { ws.onerror = () => ok(true); ws.onopen = () => ok(false); });
  return ws;
};
const json = async (ws) => JSON.parse(await ws.next());

const host = open();
const { t, code } = await json(host);
assert.equal(t, 'code');
assert.match(code, /^[A-HJ-NP-Z2-9]{5}$/);

const guest = open(`?code=${code}`);
assert.deepEqual(await json(host), { t: 'joined' });

// signalling (and a relayed game) is passed both ways, untouched
host.send('{"sdp":"offer"}');
assert.equal(await guest.next(), '{"sdp":"offer"}');
guest.send('{"sdp":"answer"}');
assert.equal(await host.next(), '{"sdp":"answer"}');
host.send('{"t":"relay"}');
assert.equal(await guest.next(), '{"t":"relay"}');
guest.send('{"g":{"t":"p","me":[1,2,3]}}');
assert.equal(await host.next(), '{"g":{"t":"p","me":[1,2,3]}}');

// keep-alive
host.send('ping');
assert.equal(await host.next(), 'pong');

// a third player is turned away, and so is a wrong code
assert.deepEqual(await json(open(`?code=${code}`)), { t: 'error', error: 'full' });
const wrong = code.slice(0, 4) + (code[4] === 'A' ? 'B' : 'A');
assert.deepEqual(await json(open(`?code=${wrong}`)), { t: 'error', error: 'notfound' });

// other websites can't use the server
assert.equal(await open('', 'https://example.com').failed, true);

// the guest leaving frees the seat for someone else
guest.close();
assert.deepEqual(await json(host), { t: 'left' });
const second = open(`?code=${code}`);
assert.deepEqual(await json(host), { t: 'joined' });

host.close();
second.close();
console.log(`lobby server OK (${url}, code ${code})`);
process.exit(0);
