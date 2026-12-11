# OVERCOMMITTED — A Cyber Division Simulator

An Overcooked-style game built with Three.js. Leadership keeps coming up with security initiatives, you're
the only engineer, and the asks never stop. Eventually the backlog wins. It always does.

## Run it

```bash
npm install
npm run dev        # open the URL it prints (http://localhost:5173)
npm run build      # static build in dist/ (host it anywhere)
```

## GitHub Pages

Play at https://hish-l.github.io/overcommitted/.

Pushes to `main` build and deploy the game through `.github/workflows/deploy.yml`.
You can also run the workflow manually from GitHub's Actions tab. Pages uses
**GitHub Actions** as its deployment source.

Vite's base path is `/overcommitted/` in `vite.config.js`. After building, run
`npm run preview` and open the printed URL with `/overcommitted/` to preview
the deployed layout. Update the base path if the repository name or hosting changes.

## Co-op (2 players)

**Co-op** on the main menu puts two engineers in the same office (normal mode only). One player picks
**Create a lobby** and gets a 5-character code; the other picks **Co-op**, types the code in, and once both
press **Go** they ride the lift up together. Tickets, score, confidence and the backlog are shared. After a
game over, **Go again** on both sides starts the next one in the same lobby.

How it works:

- `worker/` is a small Cloudflare Worker (one Durable Object per lobby). It introduces the two browsers:
  each opens one WebSocket and they swap WebRTC connection details through it.
- If the two can reach each other, everything after that (ready-up, the game, rematches) goes straight
  between the browsers over a WebRTC data channel and both sockets close. The lobby creator's game runs the
  rules and sends the other player a snapshot of the office 20 times a second (`src/coop.js`).
- A direct session costs about 2 Worker requests and 3 Durable Object requests in total, however long it
  is played. The free tier allows 100,000 of each per day.
- If they can't connect directly within 4 seconds (a corporate proxy such as Zscaler, strict NATs, WebRTC
  switched off), the lobby creator's browser falls back to the relay: the sockets stay open and the Worker
  passes the game along (`src/net.js`). That is 40 messages a second per lobby, billed as about 7,200
  Durable Object requests an hour, so the free tier covers roughly 14 lobby-hours of relayed play a day.

```bash
npx wrangler@4 dev --config worker/wrangler.jsonc     # local lobby server on :8787 (npm run dev uses it)
node worker/test.mjs                                  # check it (pass a wss:// URL to check the deployed one)
npx wrangler@4 deploy --config worker/wrangler.jsonc  # deploy; the URL goes in src/net.js
```

The Worker only accepts connections from the game's own origins (`ORIGIN` in `worker/index.js`). Update
that and `SERVER` in `src/net.js` if the game moves.

## How to play

| Key | Action |
| --- | --- |
| Mouse | Look around (click the game to capture the mouse) |
| WASD | Move / strafe |
| ← / → | Turn (if you'd rather not use the mouse) |
| Space | Grab / place / talk to people |
| E (hold) | Work at a Dev Workstation, or fight a fire with the Playbook (the extinguisher on the oak table) |
| Shift | Dash |
| Tab | Field Guide (shows how every deliverable is made) |
| P / Esc | Pause (Esc also releases the mouse) · M mute |

### On a phone or tablet

Play in landscape. Run `npm run dev -- --host` and open the Network URL on your phone. For a fullscreen
app, use "Add to Home Screen".

| Touch | Action |
| --- | --- |
| Left side: drag | Move. The joystick appears under your thumb and hides when you let go |
| Right side: drag | Look around |
| ✋ / 📥 / 📁 button | Grab / place / deliver. The icon shows what will happen |
| 🛠️ button (hold) | Work. Only shows up at a Dev Workstation or a fire you can fight, with a progress ring |
| 💨 button | Dash (the sweep shows the cooldown) |
| ⏸ | Pause, Field Guide, sound |

1. Initiative tickets show up at the top. Each one lists the deliverables it needs.
2. Get raw inputs from people (AI Vendor, Pentest Team, SOC, Sec Architect, IT Helpdesk) and the Coffee machine.
3. Process them. **Dev Workstations** (any free desk with a computer) need you to hold E. The **Meeting Room** and
   **Server Racks** run on their own.
4. Put the finished deliverables in a **Project Folder** from the tray on the wall by the boardroom. Taking a
   finished deliverable to the tray puts it straight into a new folder.
5. Hand the folder in at the **Exec Boardroom**.

The panel in the bottom-left corner says where the thing in your hands goes next, and a yellow sign bobs over
the nearest places that will take it.

**Hot-desking:** the day starts at 8:40 AM with every desk free. From 9:00 AM, colleagues step out of the
lift and permanently claim workstations until only 3–4 are left, so plan where you work. They never take a
desk with your stuff on it, one that's on fire, or one you're standing at.

**Ways to fail:** meetings that run too long turn into 🌀 Scope Creep. Infra left sitting on a rack
catches 🔥 fire. Overdue tickets stay in the backlog and drain Leadership Confidence. Open asks beyond 8
means game over.

**Chaos events:** Production Incidents, Reply-All Storms, Reorgs (two teams swap desks), Surprise Audits
and Mandatory Security Training.

## Customizing

Everything that makes it funny lives in `src/data.js`:
- `RECIPES`: the initiatives and what each one needs
- `ITEMS` / `PROCESS`: the deliverables and which station turns what into what
- `STATIONS`: the people/teams, along with their lines
- `MAP`: the office layout in ASCII (each letter is a station)
- `TUNING`: difficulty (how fast ideas show up, timers, penalties)
- `REQUESTERS`, `PERFORMANCE_REVIEWS`, `GAME_OVER_REASONS`: the jokes

## Code layout

- `src/main.js`: renderer, camera auto-framing, input, game loop
- `src/touch.js` + `src/device.js`: on-screen touch controls, touch/keyboard detection and hint wording
- `src/game.js`: game rules (player, carrying, stations, orders, chaos, scoring)
- `src/world.js`: builds the office from the map
- `src/models.js`: low-poly meshes built from primitives (no asset files)
- `src/ui.js` + `index.html` + `src/style.css`: HUD and menus
- `src/audio.js`: synth sound effects through WebAudio
- `src/net.js` + `src/coop.js` + `worker/`: 2-player co-op (connection, game sync, lobby server)
