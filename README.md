# Tank Stars Arena

A turn-based artillery battle game for the browser. Two tanks, destructible
hills, wind, 15 weapons. Play the computer, get quick-matched with a stranger,
or send a friend a room code.

**Stack:** React 18 + Phaser 3 (Vite) on the client · Node + Express +
Socket.IO on the server · shared TypeScript game engine used by both.

---

## Quick start

Requires **Node 20+**.

```bash
npm install        # installs everything (root, backend, frontend)
npm run dev        # starts the game server + the web client together
```

Open **http://localhost:5173**. To play against yourself, open a second
browser window, create a room in one and join it from the other.

Friends on the same Wi-Fi can join too: Vite prints a `Network:` address
(for example `http://192.168.1.20:5173`) that works from their phone or laptop.

| Command | What it does |
|---|---|
| `npm run dev` | Server (port 3001) + client (port 5173) with live reload |
| `npm test` | Engine, bot and end-to-end multiplayer tests |
| `npm run typecheck` | TypeScript checks for both apps |
| `npm run build` | Production build of server and client |
| `npm start` | Runs the production build on one port (default 3001) |
| `npm run check` | typecheck + tests + build: run before deploying |

---

## How to play

Each turn you have **30 seconds** to drive, aim and fire.

| Input | Action |
|---|---|
| Drag on the battlefield | Aim: direction sets the angle, distance sets the power |
| `←` `→` / `↑` `↓` | Fine-tune angle / power (hold `Shift` for tiny steps) |
| `A` `D` or ◀ ▶ | Drive (uses fuel, which refills every turn) |
| `Q` `E` or `1`–`9`, `0` | Switch weapon |
| `Space` / `Enter` | Fire |
| `Esc` | Menu (settings, help, forfeit) |

Angle and power reset at the start of every turn, so you have to re-aim each
time. Tanks can climb any slope while they have fuel (steep walls burn fuel
twice as fast). Wind changes every turn and bends every shot. Blasting the ground under a tank
makes it fall and take fall damage. Napalm leaves fire that burns each turn,
Freeze stops the enemy from driving, and Earthmaker builds cover.

### Home screen & Vault

Your tank sits on the hill and follows your mouse. Pick a mode in the
bottom-right panel and press PLAY. The **Vault** (left) has three tabs:

- **Paint shop**: 9 paint jobs. New ones unlock as you win battles, and your
  opponent sees your paint too.
- **Arsenal**: every weapon with damage, blast size and cooldown.
- **Record**: wins, losses, win rate and progress to the next unlock.

Your record is stored in your browser (localStorage).

### Game modes

- **Solo vs Bot**: Easy / Normal / Hard. The bot aims with the real physics
  engine plus difficulty-scaled error, picks weapons situationally, and drives
  around: out of craters, off burning ground, or just to dodge.
- **Quick Match**: pairs you with the next player who presses the button.
- **Play a Friend**: create a room and share the 6-digit code or invite link
  (`/?room=123456`).

---

## Project layout

```
shared/     Game engine shared by server and client
  constants.ts   tuning numbers (gravity, damage, fuel, timers…)
  weapons.ts     the 15 weapons: stats, behaviour kind, icon, description
  physics.ts     deterministic projectile simulator (+ aim preview)
  terrain.ts     heightmap generation, craters, mounds
  types.ts       the full Socket.IO wire protocol
backend/
  src/game/      Match (rules/turns), shot resolver, bot AI
  src/rooms/     Room (timers, reconnects, rematch) + RoomManager (queue)
  src/server.ts  HTTP + Socket.IO, input validation, rate limiting
  test/          unit + end-to-end tests (vitest)
frontend/
  src/net/       socket client (intents out, state in)
  src/store/     zustand stores: session, aim, settings
  src/game/      Phaser scene, tank/terrain views, effects, generated art
  src/ui/        React menus, HUD, overlays
  src/audio/     procedural WebAudio sound effects
```

### How it works

- **The server is the only source of truth.** Clients send *intents*
  (aim, move, fire). The server simulates the whole shot, carves terrain,
  applies damage and sends back a timeline that every client animates.
  A client can't fake a hit or edit its health.
- **One physics engine.** `shared/physics.ts` runs on the server for real
  shots and in the browser for the aim preview, so the preview is exact.
- **Reconnects.** Each seat gets a secret token kept in `sessionStorage`.
  Refreshing the page or a dropped connection puts you back in your match.
  If a player stays away for 30 s, they forfeit.
- **Clock sync.** Turn timers use server time plus a measured offset, so a
  wrong clock on someone's PC doesn't break the countdown.

### Adding a weapon

Add one entry to `WEAPONS` in `shared/weapons.ts`. Pick a `kind` (standard,
split, airstrike, napalm, freeze, dirt, laser, guided, bouncer, repair) and
tune the numbers. The server, bot, HUD and how-to-play screen pick it up
automatically.

---

## Deployment

### Option A: one service (recommended)

The production server also serves the built frontend, so the whole game is a
single URL.

- **Render:** push the repo, then "New → Blueprint" and select it. `render.yaml`
  does the rest.
- **Docker:** `docker build -t tank-stars-arena . && docker run -p 3001:3001 tank-stars-arena`
- **Any Node host:** `npm ci && npm run build && npm start` (honours `PORT`).

### Option B: separate frontend (Vercel) + backend (Render)

1. Deploy the backend as above.
2. On Vercel set the root directory to `frontend` and the env var
   `VITE_SERVER_URL=https://<your-backend>`.
3. On the backend set `CLIENT_ORIGIN=https://<your-vercel-app>` to restrict
   which sites may connect.

### Environment variables

| Variable | Where | Default | Purpose |
|---|---|---|---|
| `PORT` | server (prod) | `3001` | Port to listen on (set by most hosts) |
| `SERVER_PORT` | server | `3001` | Overrides the port, also in dev |
| `CLIENT_ORIGIN` | server | any | Comma-separated allowed origins for Socket.IO |
| `STATIC_DIR` | server | `frontend/dist` | Built client to serve |
| `VITE_SERVER_URL` | client build | same origin | Backend URL when hosted separately |

Health check: `GET /health` returns `{ ok, uptime, rooms, online }`.

---

## Art & audio

Everything is generated at runtime (Canvas 2D textures, WebAudio sounds), so
there are no asset files or licences to worry about. To use real art, load a
PNG in the scene under the same texture key (for example `tank_p1`, `barrel_p1`,
`shell`) and it replaces the generated one.
