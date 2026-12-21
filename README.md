<div align="center">

# Open OldRune

**Free, Open-Source 3D Classic Medieval Fantasy MMORPG**

Play instantly in your browser at **[oldrune.cc](https://oldrune.cc)** · Explore the **[Interactive Wiki](https://oldrune.cc/wiki)** · Self-host in minutes on **Coolify** or **Docker**

[![Play Now](https://img.shields.io/badge/Play%20Live-oldrune.cc-c99b3b?style=for-the-badge)](https://oldrune.cc/play)
[![Wiki](https://img.shields.io/badge/Interactive-Wiki-2d6a4f?style=for-the-badge)](https://oldrune.cc/wiki)
[![Runtime](https://img.shields.io/badge/Runtime-Bun%201.5-f9f1e1?style=for-the-badge&logo=bun&logoColor=000)](https://bun.sh)
[![3D Engine](https://img.shields.io/badge/3D%20Engine-PixiJS%20v8%20%2B%20@pixi/3d-e72264?style=for-the-badge)](https://pixijs.com)
[![License: CC BY-SA 4.0](https://img.shields.io/badge/License-CC%20BY--SA%204.0-4a6fa5?style=for-the-badge)](./LICENSE)

<br />

<img src="./docs/media/hero-lumbridge.jpg" alt="Open OldRune — Lumbridge Castle, River Lum and surrounding 3D terrain" width="100%" />

</div>

---

## Gameplay Showcase

Watch the **40-second HDOS 3D Gameplay Showcase** covering Lumbridge Castle, swimming River Lum wildlife, the full 16-tick 3-phase Home Teleport ritual, multi-floor interiors, terraced cliffs, volcanic craters, wilderness arenas, and underground dungeons:

> **[Watch `gameplay-showcase.mp4` (1280×720 H.264, 5.2 MB)](./docs/media/gameplay-showcase.mp4)**

### World Gallery

| Lumbridge & Multi-Floor Castles | Wizards' Tower & Arcane Realms |
| :---: | :---: |
| ![Varrock Palace Floor 2](./docs/media/varrock-palace.jpg)<br />*Varrock Palace upper floors, spiral staircases & royal courtyard* | ![Wizards' Tower Floor 2](./docs/media/wizards-tower.jpg)<br />*Wizards' Tower upper chamber with Lesser Demon & island bridge* |

| Tropical Volcanoes & Islands | Deep Wilderness & Mage Arena |
| :---: | :---: |
| ![Karamja Volcano Crater](./docs/media/karamja-volcano.jpg)<br />*Karamja volcanic caldera, lava ridges & Crandor sea horizon* | ![Mage Arena Volcanic Mesa](./docs/media/mage-arena.jpg)<br />*Wilderness Level 53 Mage Arena ringed by molten lava* |

| Sculpted Underground Dungeons | Dark Wilderness Fortresses |
| :---: | :---: |
| ![Dwarven Mine Sculpted Cavern](./docs/media/dwarven-mine.jpg)<br />*Dwarven Mine & Mining Guild sculpted 3D cavern & pillars* | ![Dark Warriors' Fortress](./docs/media/dark-fortresses.jpg)<br />*Dark Warriors' Fortress charcoal battlements & Wilderness cannons* |

---

## Key Features

### Expansive 3D HDOS World (`1024×1024 × 3 Planes`)
- **True 3D Terraced Relief**: Hand-sculpted river valleys, hilltops, coastal cliffs, volcanic craters, elevated mountain lakes, and variable-elevation water with floating wildlife.
- **253 Walkable Multi-Floor Buildings**: Ground, second, and third-story interiors (`Plane 0 / 1 / 2`) with roofs that fade seamlessly indoors, spiral staircases, ladders, trapdoors, and `12,418` interactive world objects.
- **36 Underground Realms & Dungeons**: Sculpted caves, mines, sewers, Stronghold of Security, Rune Essence Mine, elemental Runecrafting altars, TzHaar Fight Cave, Barrows crypts, Mage Bank, and God Wars chambers.
- **Custom Blender glTF 2.0 Pipeline**: **220** world scenery `.glb` models, **58** rigged & animated NPC models, **59** wearable equipment models, and **47** human skeletal animation clips — including the authentic 16-tick (`9.6s`) 3-phase **Home Teleport** ritual.
- **Zero Three.js**: 100% native **PixiJS v8 + `@pixi/3d`** WebGL2 renderer with Cascaded Shadow Maps, dynamic water shaders, bloom/particle VFX, and Tier-1/Tier-2/Tier-3 instanced crowd rendering.

### Authentic Classic Gameplay
- **20 Playable Skills** (full 23-skill panel): Attack, Strength, Defence, Hitpoints, Ranged, Prayer, Magic, Cooking, Woodcutting, Fishing, Firemaking, Crafting, Smithing, Mining, Herblore, Agility, Thieving, Slayer, Runecrafting, and more.
- **25 Playable Quests (`52 Quest Points`)**: Multi-stage dialogue, quest items, boss fights, and authentic rewards.
- **854 Items & 62 Shops**: Complete custom icon atlas (`854/854`), banking with search & tabs, 2-screen player-to-player **Trade**, and a live **Grand Exchange**.
- **32 Spells & 21 Prayers**: Combat spells, teleports, alchemy, overhead protection prayers, and special attacks.
- **9-Stage Tutorial Island**: Guided onboarding with 3D Makeover preview — plus an instant **Skip Tutorial** option to start straight in Lumbridge.
- **Procedural Audio Engine**: **38** authentic classic MIDI-style zone music tracks, indoor reverb attenuation, and spatial 3D SFX.

### Multi-Page Web Platform (Desktop & Mobile)
- **`/`** — Official landing website featuring live world telemetry, HDOS gallery, **Live Highscores** (`#highscores` — Overall & all 20 playable skills + Player Lookup), **Live Grand Exchange Market Browser** (`#market` — real-time bids, asks, guide prices & recent trades), and a dedicated **License & Fair-Play Terms** section (`#license`).
- **`/play`** — Full-viewport WebGL2 3D client with authentic Resizable & Fixed desktop HUD plus adaptive mobile touch controls.
- **`/wiki`** — Interactive searchable wiki generated directly from authoritative engine data (`854` items, `25` quests, `23` skills, `62` shops, monsters, spells, prayers, and world zones).

### Production Security & Administration
- **Persistent SQLite (`bun:sqlite` WAL)**: Zero external database server required — clean fresh DB created automatically on first boot.
- **Email + Password Reset**: Built-in zero-dependency native Bun SMTP client for password reset links & 6-digit codes.
- **RFC 6238 TOTP Two-Factor Authentication**: QR code enrollment for Google Authenticator / Authy / 1Password plus single-use recovery backup codes.
- **Env-Seeded Admin Account & Golden Crown**: Configure `ADMIN_USERNAME`, `ADMIN_PASSWORD`, and `ADMIN_EMAIL` once via environment variables. Admins display a **Golden Crown** badge in chat, context menus, and 3D world nameplates, with a full in-game **Admin Panel** and `::` moderation commands (`::announce`, `::players`, `::kick`, `::mute`, `::unmute`, `::ban`, `::unban`, `::tp`, `::teleto`, `::teletome`, `::give`, `::setlevel`, `::max`, `::heal`, `::god`, `::spawn`, `::promote`, `::demote`).

---

## Verified Performance Benchmarks

Measured on a single Bun 1.5 server process (`600 ms` authoritative game tick loop) with binary split-tick networking (`v3` shared zero-copy sector broadcasts + `v4` personal frames + `v5` LRU delta-meta batches):

| Scenario | Avg Tick | p99 Tick | Tick Budget Used | Server RSS | Client Frame Rate |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **50 Concurrent Players** | `1.40 ms` | `5.61 ms` | `0.23%` | `109.3 MB` | `60 FPS` |
| **10,000 Concurrent Players (Hotspot Stress)** | `42.64 ms` | `71.02 ms` | `7.11%` | `182.0 MB` | `60 FPS` |

---

## Quick Start (Local Development)

### Prerequisites
- **[Bun 1.5+](https://bun.sh)**

### Run Locally

```bash
# 1. Clone the repository
git clone https://github.com/italoalmeida0/oldrune.git
cd oldrune

# 2. Install dependencies
bun install

# 3. Copy environment template (optional — works out of the box with defaults)
cp .env.example .env

# 4. Generate static wiki index from authoritative game data
bun run build:wiki

# 5. Start both game server (:43594) and Vite dev client (:5174)
bun run dev
```

Open:
- Landing Page: `http://localhost:5174/`
- Game Client: `http://localhost:5174/play`
- Interactive Wiki: `http://localhost:5174/wiki`

### Production Build & Scripts

```bash
bun run build:wiki   # Generate public/wiki-data.json from shared/ tables
bun run build        # Build multi-page client (dist/client/) + server typecheck
bun run start        # Run production server on PORT (default 43594)
bun run typecheck    # Full client + server TypeScript verification
bun run test         # Run unit test suite (Vitest)
```

---

## Deploy on Coolify (Step-by-Step)

Open OldRune ships with a lean multi-stage `oven/bun:1` [Dockerfile](./Dockerfile) and native `/api/health` check tailored for **Coolify**.

### 1. Create a New Resource in Coolify
1. Open your Coolify dashboard and select **Projects → Add New Resource → Public Repository** (or connect your GitHub App).
2. Enter repository URL: `https://github.com/italoalmeida0/oldrune` (branch: `main`).
3. Set **Build Pack** to **`Dockerfile`**.

### 2. Configure Network & Domain
1. Under **General → Domains**, set your public URL (for example: `https://oldrune.cc`).
2. Under **General → Ports Exposes**, set **`43594`**.
3. Ensure WebSockets are enabled on the reverse proxy (Coolify's Traefik/Caddy proxy forwards `/ws` upgrades automatically).

### 3. Attach Persistent Storage (Critical!)
Under **Storages → Add Volume**:
- **Name**: `open-oldrune-data`
- **Destination Path**: **`/app/data`**

> **Important:** The repository never commits local or test SQLite databases. Mounting `/app/data` ensures a clean production SQLite database (`open-oldrune.sqlite`) is created on first boot and preserved across every redeploy.

### 4. Configure Environment Variables
Add these under **Environment Variables** in Coolify:

| Variable | Required | Default | Description |
| :--- | :---: | :--- | :--- |
| `PORT` | No | `43594` | HTTP + WebSocket listen port |
| `HOST` | No | `0.0.0.0` | Network interface bind address |
| `DB_PATH` | No | `./data/open-oldrune.sqlite` | SQLite WAL database path (resolves to `/app/data/open-oldrune.sqlite` inside Docker / Coolify) |
| `PUBLIC_URL` | Recommended | `https://oldrune.cc` | Public site origin used in password-reset links and CORS allowlist (no trailing slash) |
| `CORS_EXTRA_ORIGINS` | Optional | *(empty)* | Comma-separated extra allowed CORS / WebSocket origins (e.g. staging or preview URLs) |
| `TRUST_CLOUDFLARE` | Optional | `0` | Set `1` only behind Cloudflare Proxy / Tunnel so `CF-Connecting-IP` is trusted for rate limits |
| `ADMIN_USERNAME` | Recommended | *(empty)* | Initial admin account username seeded on first boot (`is_admin=1`) |
| `ADMIN_PASSWORD` | Recommended | *(empty)* | Initial admin password (**never overwrites** an existing account's password on restart!) |
| `ADMIN_EMAIL` | Optional | *(empty)* | Initial admin email address (**never overwrites** an existing email on restart!) |
| `SMTP_HOST` | Optional | *(empty)* | SMTP hostname for password reset & security emails (e.g. `smtp.resend.com`, `smtp.gmail.com`) |
| `SMTP_PORT` | Optional | `587` | SMTP port (`587` for STARTTLS, `465` for implicit TLS) |
| `SMTP_SECURE` | Optional | `false` | `true` for implicit TLS (`465`), `false` for STARTTLS (`587`) |
| `SMTP_REJECT_UNAUTHORIZED` | Optional | `true` | Enforce strict TLS certificate verification on SMTP connections (`false` only for self-signed relays) |
| `SMTP_USER` | Optional | *(empty)* | SMTP authentication username |
| `SMTP_PASS` | Optional | *(empty)* | SMTP authentication password / API key |
| `SMTP_FROM` | Optional | `Open OldRune <no-reply@oldrune.cc>` | Outbound `From:` email header |

> **Admin Seed Safety Rule:** On startup, if `ADMIN_USERNAME` and `ADMIN_PASSWORD` are set and no matching account exists yet, Open OldRune creates it with `is_admin = 1` and places it directly in Lumbridge. If the account already exists, its password and email are **never overwritten**, so password changes made in-game or via Forgot Password always persist safely across restarts.

### 5. Deploy & Verify
Click **Deploy**. Once Coolify reports healthy, verify:
- `GET https://your-domain/api/health` → `{ "status": "ok", ... }`
- `GET https://your-domain/` → Official Landing Website
- `GET https://your-domain/play` → 3D Game Client
- `GET https://your-domain/wiki` → Interactive Wiki

---

## Docker Compose Deployment

You can also self-host anywhere with Docker Compose:

```bash
cp .env.example .env
# Edit .env to set PUBLIC_URL, ADMIN_USERNAME, ADMIN_PASSWORD, and optional SMTP_* values
docker compose up -d --build
```

The server listens on `http://localhost:43594` with persistent SQLite data stored in the `open_oldrune_data` Docker volume.

---

## Architecture Overview

```text
├── index.html               # Landing page entrypoint (/)
├── play.html                # 3D Game client entrypoint (/play)
├── wiki.html                # Interactive Wiki entrypoint (/wiki)
├── shared/                  # Authoritative shared engine, 1024×1024 map, 854 items, 25 quests, binary protocol
│   ├── regions/             # Hand-authored 3D terrain & multi-floor region blueprints
│   ├── protocol.ts          # Binary v2/v3/v4/v5 tick & meta encoders/decoders
│   └── worldBuilder.ts      # 3D relief sculpting, water basins, building terraces & wall routing
├── server/                  # Zero-dependency Bun 1.5 authoritative 600ms tick server
│   ├── GameWorld.ts         # Combat, skilling, quests, shops, trade, GE, admin commands & AI
│   ├── db.ts                # bun:sqlite WAL persistence, schema migrations & env-seeded admin
│   ├── auth.ts              # Registration, login, TOTP 2FA, backup codes & password reset
│   ├── mail.ts              # Zero-dependency native Bun SMTP/TLS client
│   ├── totp.ts              # RFC 6238 TOTP & otpauth URI generator
│   └── wsServer.ts          # Bun.serve HTTP/REST API, WebSocket & multi-page static server
├── client/src/
│   ├── main.ts              # Game bootstrap, input routing, audio & telemetry
│   ├── net/                 # Tunnel-safe WebSocket client, REST auth & reactive GameStore
│   ├── render/              # PixiJS v8 + @pixi/3d WebGL2 renderer, instanced crowds, VFX & 3D overlays
│   ├── hud/                 # Classic desktop & mobile HUD, Auth/2FA modals, Admin Panel
│   ├── audio/               # Procedural classic MIDI-style music synthesizer & spatial SFX engine
│   ├── site/                # Official landing website (/)
│   └── wiki/                # Interactive wiki client (/wiki)
├── scripts/
│   └── build-wiki-data.ts   # Static public/wiki-data.json generator
├── public/
│   ├── assets/              # Blender-authored GLB models, item atlas & audio assets
│   └── media/               # Curated HDOS showcase screenshots & gameplay video
├── Dockerfile               # Multi-stage oven/bun:1 production build (Coolify ready)
├── docker-compose.yml       # Standalone Docker Compose stack
└── LICENSE                  # CC BY-SA 4.0 — Italo Almeida
```

---

## License

**Open OldRune** is licensed under the **[Creative Commons Attribution-ShareAlike 4.0 International License (CC BY-SA 4.0)](./LICENSE)**.

Copyright © 2026 **Italo Almeida** — [https://oldrune.cc](https://oldrune.cc)

You are free to share, host, and adapt this project for any purpose, provided you give appropriate credit to **Italo Almeida (Open OldRune)**, link to the license, indicate if changes were made, and distribute any adaptations under the same **CC BY-SA 4.0** license.
