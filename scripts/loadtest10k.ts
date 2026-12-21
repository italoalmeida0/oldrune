// 10,000-Client Real WebSocket Worst-Case & Full Active Gameplay Verification Harness
// Spawns multi-process Bun workers across loopback IPs 127.0.0.1..127.0.0.4 (112,924 local ephemeral ports!)
// Supports:
//   --mode=spread         : 10,000 real WebSockets across all 13 F2P hubs (moving+chatting+fighting)
//   --mode=hotspot        : 10,000 real WebSockets ALL packed into Grand Exchange (worst-case hotspot!)
//   --mode=full_gameplay  : 10,000 real WebSockets ACTIVELY playing full OSRS gameplay simultaneously
//                           (continuous running/BFS, combat+prayers+eating, equip/unequip v5 meta,
//                           animated flash2:wave: chat, GE searches, AND 1,000 live SQLite WAL accounts!)
//
// Usage:
//   OSRS_LOADTEST=1 PORT=43596 ./dist/osrs-server
//   PORT=43596 bun run scripts/loadtest10k.ts --mode=full_gameplay

import {
  BINARY_PLAYER_META_VERSION,
  BINARY_SECTOR_TICK_VERSION,
  BINARY_SELF_TICK_VERSION,
  BINARY_TICK_VERSION,
  decodePlayerMetaBinary,
  decodeSectorTickBinary,
  decodeSelfTickBinary,
  decodeTickBinary,
  getBinaryFrameVersion,
  type C2SMessage,
} from '../shared/protocol.js';
import { GRAND_EXCHANGE_SPAWN, WORLD_SIZE, type AnimId } from '../shared/types.js';

function getCliArg(name: string): string | undefined {
  const prefix = `--${name}=`;
  for (const arg of process.argv.slice(2)) {
    if (arg.startsWith(prefix)) return arg.slice(prefix.length);
  }
  return undefined;
}

const rawMode = (getCliArg('mode') ?? process.env.MODE ?? 'spread').toLowerCase();
const MODE: 'spread' | 'hotspot' | 'full_gameplay' =
  rawMode === 'hotspot'
    ? 'hotspot'
    : rawMode === 'full_gameplay'
      ? 'full_gameplay'
      : 'spread';

const PORT = Number(getCliArg('port') ?? process.env.PORT ?? 43596);
const TOTAL_CLIENTS = Number(getCliArg('clients') ?? process.env.LOADTEST_CLIENTS ?? 10_000);
const WORKER_COUNT = Number(
  getCliArg('workers') ?? process.env.LOADTEST_WORKERS ?? (TOTAL_CLIENTS >= 2000 ? 4 : 1)
);
const DURATION_MS = Number(getCliArg('duration') ?? process.env.LOADTEST_MS ?? 18_000);
const PERSISTED_TOTAL =
  MODE === 'full_gameplay'
    ? Number(process.env.LOADTEST_PERSISTED ?? Math.min(1000, TOTAL_CLIENTS))
    : 0;
const ACTIVE_RATIO = Number(
  process.env.LOADTEST_ACTIVE_RATIO || (MODE === 'full_gameplay' ? 0.65 : 0.45)
);
const ACTION_INTERVAL_MS = Number(
  process.env.LOADTEST_ACTION_MS || (MODE === 'full_gameplay' ? 900 : 1200)
);
const LOOPBACK_HOSTS = ['127.0.0.1', '127.0.0.2', '127.0.0.3', '127.0.0.4'];

const EMOTES: AnimId[] = ['emote_wave', 'emote_dance', 'emote_cheer', 'emote_bow', 'emote_clap'];
const GE_QUERIES = ['rune', 'sword', 'lobster', 'air', 'log', 'ore', 'arrow'];
const CHAT_LINES = [
  'flash2:wave:buying gf 10k',
  'glow1:shake:selling lobbies 200ea',
  'cyan:wave2:10k players ZERO LAG!!',
  'green:scroll:Meet at Grand Exchange!',
  'purple:slide:Free armor trimming!',
  'Wc lvls?',
  'Nice!',
];

interface WorkerSummary {
  workerId: number;
  host: string;
  targetClients: number;
  connected: number;
  authed: number;
  unexpectedDisconnects: number;
  selfFrames: number;
  sectorFrames: number;
  metaFrames: number;
  v2Frames: number;
  chatBatches: number;
  decodeErrors: number;
  selfIdMismatches: number;
  bytesReceived: number;
  maxVisiblePlayersSeen: number;
  minSelfFramesPerClient: number;
  actionsSent: number;
  walksSent: number;
  attacksSent: number;
  prayersSent: number;
  equipSwapsSent: number;
  chatsSent: number;
  geSearchesSent: number;
  metaReqsSent: number;
  tilesMovedTotal: number;
  uniqueMovingClients: number;
}

// ============================================================================
// WORKER PROCESS: DRIVES (TOTAL_CLIENTS / WORKER_COUNT) REAL WEBSOCKETS
// ============================================================================

async function runWorker(workerId: number): Promise<void> {
  const host = LOOPBACK_HOSTS[workerId % LOOPBACK_HOSTS.length];
  const baseHttp = `http://${host}:${PORT}`;
  const baseWs = `ws://${host}:${PORT}/ws`;

  const baseShare = Math.floor(TOTAL_CLIENTS / WORKER_COUNT);
  const remainder = TOTAL_CLIENTS % WORKER_COUNT;
  const targetClients = baseShare + (workerId < remainder ? 1 : 0);

  const persistedBase = Math.floor(PERSISTED_TOTAL / WORKER_COUNT);
  const persistedRem = PERSISTED_TOTAL % WORKER_COUNT;
  let persistedLeft = persistedBase + (workerId < persistedRem ? 1 : 0);

  // Fetch tokens in batches of 1000 (including real persisted SQLite accounts in full_gameplay!)
  const tokens: { token: string; username: string; accountId: number }[] = [];
  while (tokens.length < targetClients) {
    const need = Math.min(1000, targetClients - tokens.length);
    const pBatch = Math.min(need, persistedLeft);
    persistedLeft -= pBatch;
    const res = await fetch(`${baseHttp}/api/loadtest-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        count: need,
        prefix: `W${workerId}P`,
        mode: MODE,
        persistedCount: pBatch,
      }),
    });
    if (!res.ok) {
      throw new Error(`Worker ${workerId} batch token request failed: HTTP ${res.status}`);
    }
    const data = (await res.json()) as {
      tokens: { token: string; username: string; accountId: number }[];
    };
    for (const t of data.tokens) tokens.push(t);
  }

  interface ClientState {
    ws: WebSocket;
    connected: boolean;
    authed: boolean;
    playerId: number;
    x: number;
    z: number;
    moved: boolean;
    tilesMoved: number;
    equippedWeapon: boolean;
    nearbyNpcIds: number[];
    nearbyPlayerIds: number[];
    selfFrames: number;
    disconnectedUnexpectedly: boolean;
  }

  const clients: ClientState[] = new Array(targetClients);
  let shuttingDown = false;
  let connectedCount = 0;
  let authedCount = 0;
  let unexpectedDisconnects = 0;
  let selfFrames = 0;
  let sectorFrames = 0;
  let metaFrames = 0;
  let v2Frames = 0;
  let chatBatches = 0;
  let decodeErrors = 0;
  let selfIdMismatches = 0;
  let bytesReceived = 0;
  let maxVisiblePlayersSeen = 0;
  let actionsSent = 0;
  let walksSent = 0;
  let attacksSent = 0;
  let prayersSent = 0;
  let equipSwapsSent = 0;
  let chatsSent = 0;
  let geSearchesSent = 0;
  let metaReqsSent = 0;

  const WAVE_SIZE = 200;
  const connectWave = (startIdx: number, endIdx: number): Promise<void> =>
    new Promise((resolve) => {
      let pending = endIdx - startIdx;
      const doneOne = () => {
        pending--;
        if (pending <= 0) resolve();
      };

      for (let i = startIdx; i < endIdx; i++) {
        const tok = tokens[i];
        const ws = new WebSocket(`${baseWs}?token=${encodeURIComponent(tok.token)}`);
        ws.binaryType = 'arraybuffer';

        const c: ClientState = {
          ws,
          connected: false,
          authed: false,
          playerId: 0,
          x: GRAND_EXCHANGE_SPAWN.x,
          z: GRAND_EXCHANGE_SPAWN.z,
          moved: false,
          tilesMoved: 0,
          equippedWeapon: false,
          nearbyNpcIds: [],
          nearbyPlayerIds: [],
          selfFrames: 0,
          disconnectedUnexpectedly: false,
        };
        clients[i] = c;

        let settled = false;
        const settle = () => {
          if (!settled) {
            settled = true;
            doneOne();
          }
        };

        ws.addEventListener('open', () => {
          c.connected = true;
          connectedCount++;
          settle();
        });

        ws.addEventListener('message', (ev) => {
          const data = ev.data;
          if (typeof data === 'string') {
            bytesReceived += data.length;
            try {
              const msg = JSON.parse(data) as {
                t?: string;
                state?: { playerId: number; x: number; z: number };
                items?: unknown[];
              };
              if (msg.t === 'auth_ok' && msg.state) {
                if (!c.authed) {
                  c.authed = true;
                  authedCount++;
                }
                c.playerId = msg.state.playerId;
                c.x = msg.state.x;
                c.z = msg.state.z;
              } else if (msg.t === 'public_chat_batch') {
                chatBatches++;
              }
            } catch {
              decodeErrors++;
            }
            return;
          }

          let bytes: Uint8Array;
          if (data instanceof ArrayBuffer) {
            bytes = new Uint8Array(data);
          } else if (ArrayBuffer.isView(data)) {
            bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
          } else {
            return;
          }
          bytesReceived += bytes.byteLength;

          const ver = getBinaryFrameVersion(bytes);
          try {
            if (ver === BINARY_SELF_TICK_VERSION) {
              const sf = decodeSelfTickBinary(bytes);
              selfFrames++;
              c.selfFrames++;
              const dist = Math.abs(sf.x - c.x) + Math.abs(sf.z - c.z);
              if (c.authed && dist > 0 && dist <= 4) {
                c.moved = true;
                c.tilesMoved += dist;
              }
              c.x = sf.x;
              c.z = sf.z;
              if (c.playerId > 0 && sf.selfId !== c.playerId) {
                selfIdMismatches++;
              }
            } else if (ver === BINARY_SECTOR_TICK_VERSION) {
              const sec = decodeSectorTickBinary(bytes);
              sectorFrames++;
              if (sec.players.length > maxVisiblePlayersSeen) {
                maxVisiblePlayersSeen = sec.players.length;
              }
              if (sec.npcs.length > 0 && c.nearbyNpcIds.length === 0) {
                const limit = Math.min(4, sec.npcs.length);
                for (let n = 0; n < limit; n++) {
                  if (!sec.npcs[n].dead) c.nearbyNpcIds.push(sec.npcs[n].id);
                }
              }
              if (MODE === 'full_gameplay' && c.nearbyPlayerIds.length === 0 && sec.players.length > 0) {
                const limit = Math.min(8, sec.players.length);
                for (let p = 0; p < limit; p++) {
                  c.nearbyPlayerIds.push(sec.players[p].id);
                }
              }
            } else if (ver === BINARY_PLAYER_META_VERSION) {
              decodePlayerMetaBinary(bytes);
              metaFrames++;
            } else if (ver === BINARY_TICK_VERSION) {
              decodeTickBinary(bytes);
              v2Frames++;
              c.selfFrames++;
            } else {
              decodeErrors++;
            }
          } catch {
            decodeErrors++;
          }
        });

        ws.addEventListener('error', () => {
          settle();
        });

        ws.addEventListener('close', () => {
          settle();
          if (!shuttingDown) {
            c.disconnectedUnexpectedly = true;
            unexpectedDisconnects++;
          }
        });
      }
    });

  for (let start = 0; start < targetClients; start += WAVE_SIZE) {
    await connectWave(start, Math.min(targetClients, start + WAVE_SIZE));
    await Bun.sleep(30);
  }

  const authDeadline = Date.now() + 5000;
  while (authedCount < connectedCount && Date.now() < authDeadline) {
    await Bun.sleep(50);
  }

  console.log(`WORKER_READY:${workerId}:${connectedCount}:${authedCount}`);

  // Stagger worker phase offset so 4 workers don't create an artificial lockstep thundering herd
  await Bun.sleep(Math.round((workerId * ACTION_INTERVAL_MS) / WORKER_COUNT));

  // Drive continuous active gameplay across ALL 10,000 clients!
  let stepCounter = 0;
  const actionTimer = setInterval(() => {
    if (shuttingDown) return;
    stepCounter++;
    const batchStride = Math.max(1, Math.round(1 / ACTIVE_RATIO));
    const offset = stepCounter % batchStride;

    for (let i = offset; i < targetClients; i += batchStride) {
      const c = clients[i];
      if (!c || c.ws.readyState !== 1) continue;

      const roll = (i * 31 + stepCounter * 17) % 100;
      let cmd: C2SMessage;

      if (MODE === 'full_gameplay') {
        if (roll < 44) {
          // Continuous running/pathfinding across towns & fields!
          const dx = ((i + stepCounter * 5) % 21) - 10;
          const dz = ((i * 7 + stepCounter * 3) % 21) - 10;
          cmd = {
            t: 'walk',
            x: Math.max(4, Math.min(WORLD_SIZE - 5, c.x + dx)),
            z: Math.max(4, Math.min(WORLD_SIZE - 5, c.z + dz)),
          };
          walksSent++;
        } else if (roll < 60 && c.nearbyNpcIds.length > 0) {
          // Live NPC combat attacks!
          cmd = {
            t: 'interact_npc',
            npcId: c.nearbyNpcIds[(i + stepCounter) % c.nearbyNpcIds.length],
            action: 'Attack',
          };
          attacksSent++;
        } else if (roll < 70) {
          // Live prayer toggles + combat style!
          cmd =
            (i + stepCounter) % 2 === 0
              ? { t: 'toggle_prayer', prayerId: 'thick_skin' }
              : { t: 'set_combat_style', style: stepCounter % 2 === 0 ? 'aggressive' : 'accurate' };
          prayersSent++;
        } else if (roll < 80) {
          // Live equipment wield / unequip / inventory swap (triggers v5 meta updates!)
          if (!c.equippedWeapon) {
            c.equippedWeapon = true;
            cmd = { t: 'inv_use', slot: 0, action: 'Wield' };
          } else if (roll < 75) {
            c.equippedWeapon = false;
            cmd = { t: 'equip_remove', equipSlot: 'weapon' };
          } else {
            cmd = { t: 'inv_swap', fromSlot: 2, toSlot: 3 };
          }
          equipSwapsSent++;
        } else if (roll < 90) {
          // Animated colored public chat storm!
          cmd = {
            t: 'chat_public',
            text: CHAT_LINES[(i + stepCounter) % CHAT_LINES.length],
          };
          chatsSent++;
        } else if (roll < 95) {
          // Live Grand Exchange search queries!
          cmd = {
            t: 'ge_search',
            query: GE_QUERIES[(i + stepCounter) % GE_QUERIES.length],
          };
          geSearchesSent++;
        } else if (c.nearbyPlayerIds.length > 0) {
          // Live v5 meta_req resolution!
          cmd = { t: 'meta_req', ids: c.nearbyPlayerIds };
          metaReqsSent++;
        } else {
          cmd = { t: 'emote', animId: EMOTES[(i + stepCounter) % EMOTES.length] };
        }
      } else {
        if (roll < 62) {
          const span = MODE === 'hotspot' ? 6 : 12;
          const dx = ((i + stepCounter * 3) % (span * 2 + 1)) - span;
          const dz = ((i * 7 + stepCounter * 5) % (span * 2 + 1)) - span;
          cmd = {
            t: 'walk',
            x: Math.max(4, Math.min(WORLD_SIZE - 5, c.x + dx)),
            z: Math.max(4, Math.min(WORLD_SIZE - 5, c.z + dz)),
          };
          walksSent++;
        } else if (roll < 78) {
          cmd = {
            t: 'chat_public',
            text: CHAT_LINES[(i + stepCounter) % CHAT_LINES.length],
          };
          chatsSent++;
        } else if (roll < 90 && c.nearbyNpcIds.length > 0) {
          cmd = {
            t: 'interact_npc',
            npcId: c.nearbyNpcIds[(i + stepCounter) % c.nearbyNpcIds.length],
            action: 'Attack',
          };
          attacksSent++;
        } else {
          cmd = { t: 'emote', animId: EMOTES[(i + stepCounter) % EMOTES.length] };
        }
      }

      try {
        c.ws.send(JSON.stringify(cmd));
        actionsSent++;
      } catch {
        // ignore
      }
    }
  }, ACTION_INTERVAL_MS);

  await Bun.sleep(DURATION_MS);

  clearInterval(actionTimer);
  shuttingDown = true;

  let minSelfFramesPerClient = Number.MAX_SAFE_INTEGER;
  let tilesMovedTotal = 0;
  let uniqueMovingClients = 0;
  for (let i = 0; i < targetClients; i++) {
    const c = clients[i];
    if (c) {
      if (c.selfFrames < minSelfFramesPerClient) minSelfFramesPerClient = c.selfFrames;
      tilesMovedTotal += c.tilesMoved;
      if (c.moved) uniqueMovingClients++;
      try {
        c.ws.close(1000, 'loadtest complete');
      } catch {
        // ignore
      }
    }
  }
  if (minSelfFramesPerClient === Number.MAX_SAFE_INTEGER) minSelfFramesPerClient = 0;

  const summary: WorkerSummary = {
    workerId,
    host,
    targetClients,
    connected: connectedCount,
    authed: authedCount,
    unexpectedDisconnects,
    selfFrames,
    sectorFrames,
    metaFrames,
    v2Frames,
    chatBatches,
    decodeErrors,
    selfIdMismatches,
    bytesReceived,
    maxVisiblePlayersSeen,
    minSelfFramesPerClient,
    actionsSent,
    walksSent,
    attacksSent,
    prayersSent,
    equipSwapsSent,
    chatsSent,
    geSearchesSent,
    metaReqsSent,
    tilesMovedTotal,
    uniqueMovingClients,
  };
  console.log(`WORKER_SUMMARY:${JSON.stringify(summary)}`);
}

// ============================================================================
// ORCHESTRATOR PROCESS: SPAWNS WORKERS, SAMPLES SERVER METRICS & ASSERTS SLOS
// ============================================================================

async function runRealAuthRoundtrip(): Promise<void> {
  const baseHttp = `http://127.0.0.1:${PORT}`;
  const uniqueUser = `LT10k${Date.now().toString().slice(-5)}`;
  const pass = 'osrs2007test';

  const regRes = await fetch(`${baseHttp}/api/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: uniqueUser, password: pass }),
  });
  if (regRes.status !== 201) {
    throw new Error(`Expected 201 on /api/register, got ${regRes.status}`);
  }
  const dupRes = await fetch(`${baseHttp}/api/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: uniqueUser.toLowerCase(), password: pass }),
  });
  if (dupRes.status !== 409) {
    throw new Error(`Expected 409 on duplicate register, got ${dupRes.status}`);
  }
  const badRes = await fetch(`${baseHttp}/api/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: uniqueUser, password: 'wrong' }),
  });
  if (badRes.status !== 401) {
    throw new Error(`Expected 401 on wrong password, got ${badRes.status}`);
  }
  const okRes = await fetch(`${baseHttp}/api/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: uniqueUser, password: pass }),
  });
  if (okRes.status !== 200) {
    throw new Error(`Expected 200 on /api/login, got ${okRes.status}`);
  }
  console.log(
    `[loadtest10k] Real SQLite + Argon2id auth roundtrip PASS (201/409/401/200) for ${uniqueUser}`
  );
}

async function runOrchestrator(): Promise<void> {
  console.log(
    `[loadtest10k] Target: 127.0.0.1..${LOOPBACK_HOSTS[(WORKER_COUNT - 1) % LOOPBACK_HOSTS.length]}:${PORT} | Clients: ${TOTAL_CLIENTS.toLocaleString('en-US')} (${WORKER_COUNT} workers, persisted=${PERSISTED_TOTAL}) | Mode: ${MODE.toUpperCase()} | Duration: ${DURATION_MS}ms`
  );

  await runRealAuthRoundtrip();

  const tStart = performance.now();
  const procs = [];
  for (let w = 0; w < WORKER_COUNT; w++) {
    procs.push(
      Bun.spawn([process.execPath, import.meta.path], {
        env: {
          ...process.env,
          LOADTEST_WORKER_ID: String(w),
          PORT: String(PORT),
          LOADTEST_CLIENTS: String(TOTAL_CLIENTS),
          LOADTEST_WORKERS: String(WORKER_COUNT),
          LOADTEST_PERSISTED: String(PERSISTED_TOTAL),
          MODE,
          LOADTEST_MS: String(DURATION_MS),
        },
        stdout: 'pipe',
        stderr: 'inherit',
      })
    );
  }

  interface ServerMetrics {
    onlineCount: number;
    humanCount: number;
    avgTickMs: number;
    p95TickMs: number;
    p99TickMs?: number;
    maxTickMs: number;
    sqliteFlushCount?: number;
    sqliteSavedPlayersCount?: number;
    memoryRssMb: number;
    heapUsedMb: number;
  }

  let peakOnline = 0;
  const metricsBox: { latest: ServerMetrics | null } = { latest: null };

  let polling = true;
  const pollPromise = (async () => {
    while (polling) {
      await Bun.sleep(1000);
      if (!polling) break;
      try {
        const res = await fetch(`http://127.0.0.1:${PORT}/api/metrics`);
        const m = (await res.json()) as ServerMetrics;
        if (m) {
          metricsBox.latest = m;
          if (m.onlineCount > peakOnline) peakOnline = m.onlineCount;
          if (m.onlineCount >= Math.floor(TOTAL_CLIENTS * 0.95)) {
            console.log(
              `[loadtest10k] LIVE sample: online=${m.onlineCount.toLocaleString('en-US')} | avgTick=${m.avgTickMs.toFixed(2)}ms | p95=${m.p95TickMs.toFixed(2)}ms | p99=${(m.p99TickMs ?? m.p95TickMs).toFixed(2)}ms | max=${m.maxTickMs.toFixed(2)}ms | sqlSaved=${m.sqliteSavedPlayersCount ?? 0} | RSS=${m.memoryRssMb}MB`
            );
          }
        }
      } catch {
        // ignore transient poll error
      }
    }
  })();

  const summaries: WorkerSummary[] = [];
  await Promise.all(
    procs.map(async (proc, w) => {
      const stdoutText = await new Response(proc.stdout).text();
      const exitCode = await proc.exited;
      if (exitCode !== 0) {
        throw new Error(`Worker ${w} exited with code ${exitCode}:\n${stdoutText}`);
      }
      for (const line of stdoutText.split('\n')) {
        if (line.startsWith('WORKER_READY:')) {
          console.log(`[loadtest10k] ${line}`);
        } else if (line.startsWith('WORKER_SUMMARY:')) {
          summaries.push(JSON.parse(line.slice('WORKER_SUMMARY:'.length)) as WorkerSummary);
        }
      }
    })
  );

  polling = false;
  await pollPromise;

  const totalConnected = summaries.reduce((s, x) => s + x.connected, 0);
  const totalAuthed = summaries.reduce((s, x) => s + x.authed, 0);
  const totalDisconnects = summaries.reduce((s, x) => s + x.unexpectedDisconnects, 0);
  const totalSelfFrames = summaries.reduce((s, x) => s + x.selfFrames, 0);
  const totalSectorFrames = summaries.reduce((s, x) => s + x.sectorFrames, 0);
  const totalMetaFrames = summaries.reduce((s, x) => s + x.metaFrames, 0);
  const totalChatBatches = summaries.reduce((s, x) => s + x.chatBatches, 0);
  const totalDecodeErrors = summaries.reduce((s, x) => s + x.decodeErrors, 0);
  const totalSelfIdMismatches = summaries.reduce((s, x) => s + x.selfIdMismatches, 0);
  const totalBytes = summaries.reduce((s, x) => s + x.bytesReceived, 0);
  const totalActions = summaries.reduce((s, x) => s + x.actionsSent, 0);
  const totalWalks = summaries.reduce((s, x) => s + x.walksSent, 0);
  const totalAttacks = summaries.reduce((s, x) => s + x.attacksSent, 0);
  const totalPrayers = summaries.reduce((s, x) => s + x.prayersSent, 0);
  const totalEquipSwaps = summaries.reduce((s, x) => s + x.equipSwapsSent, 0);
  const totalChats = summaries.reduce((s, x) => s + x.chatsSent, 0);
  const totalGeSearches = summaries.reduce((s, x) => s + x.geSearchesSent, 0);
  const totalMetaReqs = summaries.reduce((s, x) => s + x.metaReqsSent, 0);
  const totalTilesMoved = summaries.reduce((s, x) => s + x.tilesMovedTotal, 0);
  const totalMovingClients = summaries.reduce((s, x) => s + x.uniqueMovingClients, 0);
  const maxVisPlayers = summaries.reduce((m, x) => Math.max(m, x.maxVisiblePlayersSeen), 0);
  const minSelfFrames = summaries.reduce(
    (m, x) => Math.min(m, x.minSelfFramesPerClient),
    Number.MAX_SAFE_INTEGER
  );

  const latestMetrics = metricsBox.latest;
  const avgTick = latestMetrics?.avgTickMs ?? 0;
  const p95Tick = latestMetrics?.p95TickMs ?? 0;
  const p99Tick = latestMetrics?.p99TickMs ?? p95Tick;
  const maxTick = latestMetrics?.maxTickMs ?? 0;
  const rssMb = latestMetrics?.memoryRssMb ?? 0;
  const sqlFlushes = latestMetrics?.sqliteFlushCount ?? 0;
  const sqlSaved = latestMetrics?.sqliteSavedPlayersCount ?? 0;
  const elapsedSec = ((performance.now() - tStart) / 1000).toFixed(1);

  console.log(`\n=== GIELINOR 2007 10,000-PLAYER REAL WEBSOCKET LOADTEST (${MODE.toUpperCase()}) ===`);
  console.log(`Wall Time:                ${elapsedSec}s (steady duration ${(DURATION_MS / 1000).toFixed(1)}s)`);
  console.log(`Connected / Authed:       ${totalConnected.toLocaleString('en-US')} / ${totalAuthed.toLocaleString('en-US')} (target ${TOTAL_CLIENTS.toLocaleString('en-US')})`);
  console.log(`Peak Server Online:       ${peakOnline.toLocaleString('en-US')} (persisted SQLite cohort=${PERSISTED_TOTAL})`);
  console.log(`Unexpected Disconnects:   ${totalDisconnects}`);
  console.log(`Active Moving Players:    ${totalMovingClients.toLocaleString('en-US')} / ${TOTAL_CLIENTS.toLocaleString('en-US')} (${totalTilesMoved.toLocaleString('en-US')} total tiles walked/run!)`);
  console.log(
    `Active Gameplay Actions:  ${totalActions.toLocaleString('en-US')} (walks=${totalWalks.toLocaleString('en-US')}, attacks=${totalAttacks.toLocaleString('en-US')}, prayers=${totalPrayers.toLocaleString('en-US')}, equip/inv=${totalEquipSwaps.toLocaleString('en-US')}, chats=${totalChats.toLocaleString('en-US')}, geSearch=${totalGeSearches.toLocaleString('en-US')}, metaReq=${totalMetaReqs.toLocaleString('en-US')})`
  );
  console.log(`Live SQLite WAL Flushes:  ${sqlFlushes.toLocaleString('en-US')} txns (${sqlSaved.toLocaleString('en-US')} dirty player saves)`);
  console.log(`v4 S2C_SELF_TICK Decoded: ${totalSelfFrames.toLocaleString('en-US')} (min/client=${minSelfFrames})`);
  console.log(`v3 S2C_SECTOR_TICK Dec.:  ${totalSectorFrames.toLocaleString('en-US')} (max visible players/sector=${maxVisPlayers})`);
  console.log(`v5 S2C_PLAYER_META Dec.:  ${totalMetaFrames.toLocaleString('en-US')}`);
  console.log(`Public Chat Batches:      ${totalChatBatches.toLocaleString('en-US')}`);
  console.log(`Binary Decode Errors:     ${totalDecodeErrors} | SelfId Mismatches: ${totalSelfIdMismatches}`);
  console.log(`Total Bandwidth Recv:     ${(totalBytes / 1048576).toFixed(1)} MB (${(totalBytes / Math.max(1, totalSelfFrames + totalSectorFrames)).toFixed(0)} B avg/frame)`);
  console.log(`Server Avg Tick:          ${avgTick.toFixed(2)} ms (p95=${p95Tick.toFixed(2)} ms, p99=${p99Tick.toFixed(2)} ms, max=${maxTick.toFixed(2)} ms)`);
  console.log(`Server RSS Memory:        ${rssMb.toFixed(1)} MB`);

  if (totalConnected < TOTAL_CLIENTS) {
    throw new Error(`Only ${totalConnected}/${TOTAL_CLIENTS} connected`);
  }
  if (totalDisconnects > 0) {
    throw new Error(`Unexpected disconnects: ${totalDisconnects}`);
  }
  if (totalDecodeErrors > 0 || totalSelfIdMismatches > 0) {
    throw new Error(
      `Decode/aliasing errors: decodeErrors=${totalDecodeErrors}, selfIdMismatches=${totalSelfIdMismatches}`
    );
  }
  if (maxVisPlayers > 96) {
    throw new Error(`Sector player cap violated: saw ${maxVisPlayers} > 96`);
  }
  if (minSelfFrames < 10) {
    throw new Error(`Some client received too few S2C_SELF_TICK frames (min=${minSelfFrames})`);
  }
  if (avgTick >= 50) {
    throw new Error(`Server avgTickMs ${avgTick.toFixed(2)}ms exceeded 50ms SLO!`);
  }
  if (p99Tick >= 100) {
    throw new Error(`Server p99TickMs ${p99Tick.toFixed(2)}ms exceeded 100ms SLO!`);
  }

  console.log(`[loadtest10k] PASSED ALL 10,000-PLAYER ${MODE.toUpperCase()} SLO THRESHOLDS!`);
}

const workerEnv = process.env.LOADTEST_WORKER_ID;
if (workerEnv !== undefined) {
  runWorker(Number(workerEnv)).catch((err) => {
    console.error(`[loadtest10k worker ${workerEnv}] FAILED:`, err);
    process.exit(1);
  });
} else {
  runOrchestrator().catch((err) => {
    console.error('[loadtest10k] FAILED:', err);
    process.exit(1);
  });
}
