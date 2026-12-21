// Open OldRune — Native Bun 1.5.0 Authoritative Server Entrypoint (https://oldrune.cc)
// Compiles cleanly with: bun compile --outfile=dist/osrs-server server/index.ts

import { createGameDatabase } from './db.js';
import { AuthService } from './auth.js';
import { GameWorld } from './GameWorld.js';
import { startOsrsServer } from './wsServer.js';
import { createGameplaySystems } from './systems/index.js';

const PORT = Number((process.env.PORT ?? '').trim()) || 43594;
const HOST = (process.env.HOST ?? '').trim() || '0.0.0.0';
const INITIAL_BOTS = Number((process.env.INITIAL_BOTS ?? '').trim()) || 0;

const db = createGameDatabase(
  (process.env.DB_PATH ?? '').trim() || (process.env.OSRS_DB_PATH ?? '').trim() || undefined
);
const systems = createGameplaySystems();
const world = new GameWorld(db, systems);

const auth = new AuthService(
  db,
  (accountId) => world.isAccountOnline(accountId),
  (accountId, reason) => {
    for (const p of world.players.values()) {
      if (!p.isBot && !p.ephemeral && p.accountId === accountId) {
        const ws = p.ws;
        if (ws && ws.readyState === 1) {
          try {
            ws.send(JSON.stringify({ t: 'auth_error', message: reason }));
          } catch {
            // ignore
          }
        }
        world.disconnectPlayer(p.id);
        try {
          ws?.close(4006, reason);
        } catch {
          // ignore
        }
        break;
      }
    }
  }
);

// Bootstrap env-seeded initial admin (ADMIN_USERNAME + ADMIN_PASSWORD + optional ADMIN_EMAIL)
// without ever overwriting an existing admin's password or email across restarts!
await auth.ensureSeededAdmin();

if (INITIAL_BOTS > 0) {
  world.setBotCount(INITIAL_BOTS);
}

world.start();
const server = startOsrsServer(world, auth, { port: PORT, hostname: HOST });

console.log(
  `[Open OldRune] Bun ${Bun.version} server listening on http://${server.hostname}:${server.port}`
);
console.log(
  `[Open OldRune] World ready: ${world.map.size}x${world.map.size}x${world.map.planes} (${world.map.buildings.length} buildings, ${world.map.walls.length} walls/doors, ${world.map.objects.length} objects, ${world.npcs.size} NPCs, ${world.getBotCount()} bots)`
);

let shuttingDown = false;
function shutdown(signal: string): void {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`\n[Open OldRune] Received ${signal}, saving active players & shutting down...`);
  world.stop();
  server.stop(true);
  db.close();
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
