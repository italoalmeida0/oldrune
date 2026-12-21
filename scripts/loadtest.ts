// 250-Client Real WebSocket Stress & Binary S2C_TICK Verification Harness
// Usage: PORT=43594 bun run scripts/loadtest.ts

import { decodeTickBinary, isBinaryTickFrame, type C2SMessage, type S2CMessage } from '../shared/protocol.js';
import { LUMBRIDGE_SPAWN, WORLD_SIZE, type AnimId } from '../shared/types.js';

const PORT = Number(process.env.PORT || 43594);
const HOST = process.env.LOADTEST_HOST || '127.0.0.1';
const CLIENT_COUNT = Number(process.env.LOADTEST_CLIENTS || 250);
const DURATION_MS = Number(process.env.LOADTEST_MS || 20_000);
const BASE_HTTP = `http://${HOST}:${PORT}`;
const BASE_WS = `ws://${HOST}:${PORT}/ws`;

const EMOTES: AnimId[] = ['emote_wave', 'emote_dance', 'emote_cheer', 'emote_bow', 'emote_clap'];
const CHAT_LINES = [
  'Testing Gielinor 2007!',
  'cyan:wave:Selling lobsters 200ea',
  'yellow:Wc lvls?',
  'Nice!',
  'green:Meet at Grand Exchange!',
];

interface ClientStats {
  id: number;
  ws: WebSocket;
  authed: boolean;
  playerId: number;
  x: number;
  z: number;
  plane: number;
  nearbyNpcIds: number[];
  ticksReceived: number;
  bytesReceived: number;
  decodeErrors: number;
  highCoordFrames: number;
  disconnectedUnexpectedly: boolean;
}

async function verifyRealAuthRoundtrip(): Promise<void> {
  const uniqueUser = `LTAuth${Date.now().toString().slice(-5)}`;
  const pass = 'osrs2007test';

  // 1. Register real account (username + password ONLY)
  const regRes = await fetch(`${BASE_HTTP}/api/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: uniqueUser, password: pass }),
  });
  if (regRes.status !== 201) {
    throw new Error(`Expected 201 on /api/register, got ${regRes.status}: ${await regRes.text()}`);
  }
  const regData = (await regRes.json()) as { token: string; username: string; accountId: number };
  if (!regData.token || !regData.accountId) {
    throw new Error('Register response missing token or accountId');
  }

  // 2. Duplicate registration must reject with 409
  const dupRes = await fetch(`${BASE_HTTP}/api/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: uniqueUser.toLowerCase(), password: pass }),
  });
  if (dupRes.status !== 409) {
    throw new Error(`Expected 409 on duplicate register, got ${dupRes.status}`);
  }

  // 3. Wrong password must reject with 401
  const badRes = await fetch(`${BASE_HTTP}/api/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: uniqueUser, password: 'wrongpassword' }),
  });
  if (badRes.status !== 401) {
    throw new Error(`Expected 401 on wrong password, got ${badRes.status}`);
  }

  // 4. Valid login returns 200 + fresh token
  const loginRes = await fetch(`${BASE_HTTP}/api/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: uniqueUser, password: pass }),
  });
  if (loginRes.status !== 200) {
    throw new Error(`Expected 200 on /api/login, got ${loginRes.status}`);
  }
  console.log(`[loadtest] Real SQLite + Argon2id auth roundtrip verified (201/409/401/200) for ${uniqueUser}`);
}

async function getEphemeralToken(index: number): Promise<string> {
  const res = await fetch(`${BASE_HTTP}/api/loadtest-login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: `LT_${String(index).padStart(3, '0')}` }),
  });
  if (!res.ok) {
    throw new Error(`loadtest-login failed (${res.status}) for client ${index}`);
  }
  const data = (await res.json()) as { token: string };
  return data.token;
}

function sendMsg(ws: WebSocket, msg: C2SMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

async function main(): Promise<void> {
  console.log(`[loadtest] Target: ${BASE_WS} | Clients: ${CLIENT_COUNT} | Duration: ${DURATION_MS}ms`);

  // Check server health first
  const healthRes = await fetch(`${BASE_HTTP}/api/health`);
  if (!healthRes.ok) {
    throw new Error(`Server health check failed: HTTP ${healthRes.status}`);
  }

  await verifyRealAuthRoundtrip();

  let closing = false;
  const clients: ClientStats[] = [];

  // Connect all 250 real separate WebSocket clients in smooth batches of 25
  const BATCH_SIZE = 25;
  for (let start = 0; start < CLIENT_COUNT; start += BATCH_SIZE) {
    const end = Math.min(CLIENT_COUNT, start + BATCH_SIZE);
    const batchPromises: Promise<void>[] = [];

    for (let i = start; i < end; i++) {
      batchPromises.push(
        (async () => {
          const token = await getEphemeralToken(i);
          await new Promise<void>((resolveConn, rejectConn) => {
            const ws = new WebSocket(`${BASE_WS}?token=${encodeURIComponent(token)}`);
            ws.binaryType = 'arraybuffer';

            const stats: ClientStats = {
              id: i,
              ws,
              authed: false,
              playerId: 0,
              x: LUMBRIDGE_SPAWN.x,
              z: LUMBRIDGE_SPAWN.z,
              plane: 0,
              nearbyNpcIds: [],
              ticksReceived: 0,
              bytesReceived: 0,
              decodeErrors: 0,
              highCoordFrames: 0,
              disconnectedUnexpectedly: false,
            };
            clients.push(stats);

            const timeout = setTimeout(() => {
              rejectConn(new Error(`Client ${i} timed out waiting for auth_ok`));
            }, 10_000);

            ws.onmessage = (ev) => {
              if (ev.data instanceof ArrayBuffer) {
                const bytes = new Uint8Array(ev.data);
                stats.bytesReceived += bytes.byteLength;
                try {
                  if (!isBinaryTickFrame(bytes)) {
                    stats.decodeErrors++;
                    return;
                  }
                  const frame = decodeTickBinary(bytes);
                  stats.ticksReceived++;
                  const self = frame.players.find((p) => p.id === frame.selfId);
                  if (self) {
                    stats.x = self.x;
                    stats.z = self.z;
                    stats.plane = self.plane;
                    if (self.x > 512 || self.z > 512) stats.highCoordFrames++;
                  }
                  if (typeof frame.self.wildernessLevel !== 'number') {
                    stats.decodeErrors++;
                  }
                  stats.nearbyNpcIds = frame.npcs.filter((n) => !n.dead).slice(0, 5).map((n) => n.id);
                } catch {
                  stats.decodeErrors++;
                }
                return;
              }

              if (typeof ev.data === 'string') {
                try {
                  const msg = JSON.parse(ev.data) as S2CMessage;
                  if (msg.t === 'auth_ok') {
                    stats.authed = true;
                    stats.playerId = msg.state.playerId;
                    stats.x = msg.state.x;
                    stats.z = msg.state.z;
                    stats.plane = msg.state.plane;
                    clearTimeout(timeout);
                    resolveConn();
                  } else if (msg.t === 'auth_error') {
                    clearTimeout(timeout);
                    rejectConn(new Error(`Client ${i} auth_error: ${msg.message}`));
                  }
                } catch {
                  stats.decodeErrors++;
                }
              }
            };

            ws.onclose = () => {
              if (!closing) {
                stats.disconnectedUnexpectedly = true;
              }
            };

            ws.onerror = () => {
              if (!stats.authed) {
                clearTimeout(timeout);
                rejectConn(new Error(`Client ${i} WebSocket error before auth`));
              }
            };
          });
        })()
      );
    }

    await Promise.all(batchPromises);
  }

  console.log(`[loadtest] All ${clients.length}/${CLIENT_COUNT} real WebSocket clients connected & authenticated!`);

  // Drive realistic concurrent activity (walking, chatting, emotes, NPC combat/interactions) for DURATION_MS
  const started = Date.now();
  let step = 0;
  const activityTimer = setInterval(() => {
    step++;
    for (let i = 0; i < clients.length; i++) {
      // Stagger activity across clients (1/3 active each 600ms interval -> realistic MMO load)
      if ((i + step) % 3 !== 0) continue;
      const c = clients[i];
      if (c.ws.readyState !== WebSocket.OPEN) continue;

      const roll = Math.random();
      if (roll < 0.72) {
        const dx = Math.floor(Math.random() * 15) - 7;
        const dz = Math.floor(Math.random() * 15) - 7;
        const tx = Math.max(20, Math.min(WORLD_SIZE - 20, c.x + dx));
        const tz = Math.max(20, Math.min(WORLD_SIZE - 20, c.z + dz));
        sendMsg(c.ws, { t: 'walk', x: tx, z: tz });
      } else if (roll < 0.85 && c.nearbyNpcIds.length > 0) {
        const npcId = c.nearbyNpcIds[Math.floor(Math.random() * c.nearbyNpcIds.length)];
        sendMsg(c.ws, { t: 'interact_npc', npcId, action: 'Attack' });
      } else if (roll < 0.93) {
        const animId = EMOTES[Math.floor(Math.random() * EMOTES.length)];
        sendMsg(c.ws, { t: 'emote', animId });
      } else {
        const text = CHAT_LINES[Math.floor(Math.random() * CHAT_LINES.length)];
        sendMsg(c.ws, { t: 'chat_public', text });
      }
    }
  }, 600);

  await new Promise((r) => setTimeout(r, DURATION_MS));
  clearInterval(activityTimer);

  // Sample authoritative server metrics WHILE all 250 clients are still connected!
  const metricsRes = await fetch(`${BASE_HTTP}/api/metrics`);
  const metrics = (await metricsRes.json()) as {
    onlineCount: number;
    humanCount: number;
    avgTickMs: number;
    p95TickMs: number;
    maxTickMs: number;
    memoryRssMb: number;
    tick: number;
  };

  // Graceful shutdown of all 250 sockets
  closing = true;
  for (const c of clients) {
    try {
      c.ws.close(1000, 'loadtest complete');
    } catch {
      // ignore
    }
  }

  const elapsedSec = ((Date.now() - started) / 1000).toFixed(1);
  let totalFrames = 0;
  let totalBytes = 0;
  let totalDecodeErrors = 0;
  let totalHighCoordFrames = 0;
  let unexpectedDisconnects = 0;
  let minFrames = Infinity;

  for (const c of clients) {
    totalFrames += c.ticksReceived;
    totalBytes += c.bytesReceived;
    totalDecodeErrors += c.decodeErrors;
    totalHighCoordFrames += c.highCoordFrames;
    if (c.disconnectedUnexpectedly) unexpectedDisconnects++;
    if (c.ticksReceived < minFrames) minFrames = c.ticksReceived;
  }

  const avgFrameBytes = totalFrames > 0 ? Math.round(totalBytes / totalFrames) : 0;

  console.log(`\n=== GIELINOR 2007 ${WORLD_SIZE}x${WORLD_SIZE} 250-PLAYER REAL WEBSOCKET LOADTEST REPORT ===`);
  console.log(`Duration:               ${elapsedSec}s`);
  console.log(`Connected Clients:      ${clients.length} / ${CLIENT_COUNT}`);
  console.log(`Server Online Count:    ${metrics.onlineCount} (humans=${metrics.humanCount})`);
  console.log(`Unexpected Disconnects: ${unexpectedDisconnects}`);
  console.log(`Binary Frames Decoded:  ${totalFrames} (min/client=${minFrames}, avg=${avgFrameBytes} B/frame, Uint16 >512 frames=${totalHighCoordFrames})`);
  console.log(`Binary Decode Errors:   ${totalDecodeErrors}`);
  console.log(`Server Avg Tick:        ${metrics.avgTickMs.toFixed(2)} ms (p95=${metrics.p95TickMs.toFixed(2)} ms, max=${metrics.maxTickMs.toFixed(2)} ms)`);
  console.log(`Server RSS Memory:      ${metrics.memoryRssMb.toFixed(1)} MB`);

  const passed =
    clients.length === CLIENT_COUNT &&
    unexpectedDisconnects === 0 &&
    totalDecodeErrors === 0 &&
    totalHighCoordFrames > 0 &&
    totalFrames >= CLIENT_COUNT * 15 &&
    metrics.avgTickMs < 15;

  if (!passed) {
    console.error('[loadtest] FAILED verification thresholds!');
    process.exit(1);
  }

  console.log('[loadtest] PASSED ALL VERIFICATION THRESHOLDS!');
  process.exit(0);
}

main().catch((err) => {
  console.error('[loadtest] FATAL:', err);
  process.exit(1);
});
