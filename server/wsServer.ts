// Native Bun 1.5.0 HTTP + Binary WebSocket Server (Bun.serve) — Open OldRune (https://oldrune.cc)
// Multi-Page Routing (/, /play, /wiki), Production Auth/Email/2FA/Admin REST APIs,
// Range Video Streaming, Strict CORS Allowlist, Per-IP Rate Limiting & Zero-Copy Native Pub/Sub.

import type { Server, ServerWebSocket } from 'bun';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';
import type { C2SMessage } from '../shared/protocol.js';
import { ALL_ITEMS, ITEMS_BY_ID } from '../shared/items.js';
import { QUESTS } from '../shared/quests.js';
import {
  SKILL_IDS,
  SKILL_META,
  SkillId,
  XP_TABLE,
  combatLevel,
  levelForXp,
} from '../shared/skills.js';
import type { AuthService } from './auth.js';
import type { AdminActionRequest, GameWorld } from './GameWorld.js';
import type { AdminActionName } from './types.js';

const PLAYABLE_SKILL_IDS: readonly SkillId[] = SKILL_IDS.filter((id) => SKILL_META[id].playable);
const PLAYABLE_SKILL_SET = new Set<string>(PLAYABLE_SKILL_IDS);
const TRADEABLE_GE_ITEMS = ALL_ITEMS.filter((i) => i.tradeable && i.id !== 'coins');

interface ItemAtlasFrame {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface ItemAtlasData {
  image: string;
  width: number;
  height: number;
  frames: Record<string, ItemAtlasFrame>;
}

function loadItemsAtlas(publicDir: string, distClientDir: string): ItemAtlasData {
  const candidates = [
    tryResolveStaticFile(publicDir, '/assets/icons/items_atlas.json'),
    tryResolveStaticFile(distClientDir, '/assets/icons/items_atlas.json'),
  ];
  for (const p of candidates) {
    if (!p) continue;
    try {
      const raw = JSON.parse(readFileSync(p, 'utf8')) as Partial<ItemAtlasData>;
      if (raw && raw.frames && typeof raw.frames === 'object') {
        return {
          image: '/assets/icons/items_atlas.png',
          width: Number(raw.width) || 720,
          height: Number(raw.height) || 1408,
          frames: raw.frames,
        };
      }
    } catch {
      // ignore invalid atlas
    }
  }
  return { image: '/assets/icons/items_atlas.png', width: 720, height: 1408, frames: {} };
}

interface ComputedHighscoreEntry {
  accountId: number;
  username: string;
  isAdmin: boolean;
  online: boolean;
  totalLevel: number;
  combatLevel: number;
  totalXp: number;
  skillLevel: Record<SkillId, number>;
  skillXp: Record<SkillId, number>;
}

function buildHighscoreEntries(world: GameWorld): ComputedHighscoreEntry[] {
  const rawAccounts = world.db.getHighscoreAccounts();
  const onlineByAccountId = new Map<
    number,
    {
      isAdmin: boolean;
      skills: Record<SkillId, { xpTenths: number; level: number }>;
    }
  >();
  for (const p of world.players.values()) {
    if (p.isBot || p.ephemeral || p.accountId <= 0) continue;
    if (p.spectator) continue; // Vanished spectating admins appear 100% offline publicly!
    onlineByAccountId.set(p.accountId, {
      isAdmin: Boolean(p.isAdmin || p.rights >= 2),
      skills: p.skills,
    });
  }

  const entries: ComputedHighscoreEntry[] = [];
  for (const acc of rawAccounts) {
    const live = onlineByAccountId.get(acc.accountId);
    const skillLevel = {} as Record<SkillId, number>;
    const skillXp = {} as Record<SkillId, number>;
    let sumLevel = 0;
    let sumXp = 0;

    for (const sid of PLAYABLE_SKILL_IDS) {
      let xpTenths: number;
      if (live && live.skills[sid]) {
        xpTenths = live.skills[sid].xpTenths;
      } else {
        const stored = acc.skillsXpTenths[sid];
        xpTenths = stored !== undefined ? stored : sid === 'hitpoints' ? XP_TABLE[10] * 10 : 0;
      }
      const xp = Math.max(0, Math.floor(xpTenths / 10));
      const lvl = levelForXp(xp);
      skillXp[sid] = xp;
      skillLevel[sid] = lvl;
      sumLevel += lvl;
      sumXp += xp;
    }

    const cb = combatLevel({
      attack: skillLevel.attack,
      strength: skillLevel.strength,
      defence: skillLevel.defence,
      hitpoints: skillLevel.hitpoints,
      prayer: skillLevel.prayer,
      ranged: skillLevel.ranged,
      magic: skillLevel.magic,
    });

    entries.push({
      accountId: acc.accountId,
      username: acc.displayName || acc.username,
      isAdmin: live ? live.isAdmin : acc.isAdmin,
      online: Boolean(live),
      totalLevel: sumLevel,
      combatLevel: cb,
      totalXp: sumXp,
      skillLevel,
      skillXp,
    });
  }
  return entries;
}

function compareOverall(a: ComputedHighscoreEntry, b: ComputedHighscoreEntry): number {
  if (b.totalLevel !== a.totalLevel) return b.totalLevel - a.totalLevel;
  if (b.totalXp !== a.totalXp) return b.totalXp - a.totalXp;
  return a.accountId - b.accountId;
}

function compareSkill(skill: SkillId) {
  return (a: ComputedHighscoreEntry, b: ComputedHighscoreEntry): number => {
    if (b.skillLevel[skill] !== a.skillLevel[skill]) {
      return b.skillLevel[skill] - a.skillLevel[skill];
    }
    if (b.skillXp[skill] !== a.skillXp[skill]) {
      return b.skillXp[skill] - a.skillXp[skill];
    }
    if (b.totalLevel !== a.totalLevel) return b.totalLevel - a.totalLevel;
    return a.accountId - b.accountId;
  };
}

export interface WsClientData {
  playerId: number | null;
  initialToken?: string;
  clientIp: string;
  loadtestBypass: boolean;
  countedIp: boolean;
  authInFlight: boolean;
  hasProtocolPong: boolean;
  lastActivityMs: number;
  rateWindowStartMs: number;
  rateMsgCount: number;
  rateByteCount: number;
  rateStrikes: number;
}

const MIME_BY_EXT: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.wasm': 'application/wasm',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
};

const RFC1918_172_RE = /^(?:::ffff:)?172\.(1[6-9]|2\d|3[01])\./;

const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};

// Rate-limiting & anti-DoS thresholds
const REGISTER_MAX_PER_IP = 5;
const REGISTER_WINDOW_MS = 10 * 60_000; // 5 / 10 min per IP
const LOGIN_MAX_PER_IP = 15;
const LOGIN_WINDOW_MS = 5 * 60_000; // 15 / 5 min per IP
const FORGOT_MAX_PER_IP = 5;
const FORGOT_WINDOW_MS = 15 * 60_000; // 5 / 15 min per IP
const RESET_MAX_PER_IP = 10;
const RESET_WINDOW_MS = 15 * 60_000; // 10 / 15 min per IP
const ACCOUNT_MUTATE_MAX_PER_IP = 20;
const ACCOUNT_MUTATE_WINDOW_MS = 10 * 60_000;
const MAX_AUTH_BODY_BYTES = 4096;
const MAX_WS_PER_NON_LOOPBACK_IP = 8;
const MAX_WS_PER_LOOPBACK_IP = 16;
const WS_MAX_PAYLOAD_BYTES = 4096;
const WS_MAX_MSGS_PER_SEC = 25;
const WS_MAX_BYTES_PER_SEC = 16 * 1024;
const WS_MAX_RATE_STRIKES = 3;

const VALID_ADMIN_ACTIONS = new Set<AdminActionName>([
  'announce',
  'kick',
  'mute',
  'unmute',
  'ban',
  'unban',
  'teleto',
  'teletome',
  'give',
  'tp',
  'setlevel',
  'max',
  'heal',
  'god',
  'spawn',
  'promote',
  'demote',
  // Wave 16B — Admin Panel PRO MAX
  'open_bank',
  'clear_inv',
  'clear_bank',
  'clear_equip',
  'delete_inv_slot',
  'delete_bank_item',
  'delete_equip_slot',
  'give_bank',
  'give_kit',
  'complete_quest',
  'reset_quest',
  'reset_skills',
  'skip_tutorial',
  'clear_temp_npcs',
  'clear_ground',
  'save_all',
  'kick_all',
  // Wave 16D — Spigot / EssentialsX / ClearLagg / ChatControl / Maintenance
  'freeze',
  'unfreeze',
  'smite',
  'kill',
  'heal_all',
  'tpall',
  'clearlag',
  'xp_rate',
  'drop_party',
  'mute_chat',
  'slow_chat',
  'clear_chat',
  'staff_chat',
  'title_broadcast',
  'maintenance',
  // Wave 16E — Timed Bonus Events, Bidirectional OpenInv/Bank Editor, Jail & Temp-Ban
  'start_event',
  'stop_event',
  'extend_event',
  'set_inv_qty',
  'set_bank_qty',
  'eco_gp',
  'clone_inv',
  'jail',
  'unjail',
  'tempban',
]);

class SlidingWindowRateLimiter {
  private readonly buckets = new Map<string, number[]>();
  private lastPruneMs = 0;

  constructor(
    private readonly maxHits: number,
    private readonly windowMs: number
  ) {}

  checkAndConsume(key: string): { allowed: boolean; retryAfterSec: number } {
    const now = Date.now();
    if (this.buckets.size > 4096 && now - this.lastPruneMs > 30_000) {
      this.prune(now);
    }

    const cutoff = now - this.windowMs;
    let list = this.buckets.get(key);
    if (!list) {
      list = [now];
      this.buckets.set(key, list);
      return { allowed: true, retryAfterSec: 0 };
    }

    let keep = 0;
    for (let i = 0; i < list.length; i++) {
      if (list[i] > cutoff) {
        list[keep++] = list[i];
      }
    }
    list.length = keep;

    if (list.length >= this.maxHits) {
      const oldest = list[0];
      const retryAfterSec = Math.max(1, Math.ceil((oldest + this.windowMs - now) / 1000));
      return { allowed: false, retryAfterSec };
    }

    list.push(now);
    return { allowed: true, retryAfterSec: 0 };
  }

  private prune(now: number): void {
    this.lastPruneMs = now;
    const cutoff = now - this.windowMs;
    for (const [k, list] of this.buckets) {
      if (list.length === 0 || list[list.length - 1] <= cutoff) {
        this.buckets.delete(k);
      }
    }
    const MAX_BUCKETS = 16_384;
    if (this.buckets.size > MAX_BUCKETS) {
      const excess = this.buckets.size - MAX_BUCKETS;
      let dropped = 0;
      for (const k of this.buckets.keys()) {
        this.buckets.delete(k);
        if (++dropped >= excess) break;
      }
    }
  }
}

function isLoopbackIp(ip: string): boolean {
  if (!ip) return false;
  return (
    ip === '127.0.0.1' ||
    ip === '::1' ||
    ip === '::ffff:127.0.0.1' ||
    ip.startsWith('127.') ||
    ip.startsWith('::ffff:127.')
  );
}

function isAllowedCorsOrigin(origin: string | null): string | null {
  if (!origin) return null;
  try {
    const u = new URL(origin);
    const host = u.hostname.toLowerCase();
    const publicUrl = (process.env.PUBLIC_URL ?? '').trim();
    if (publicUrl) {
      try {
        const pu = new URL(publicUrl);
        if (pu.origin === u.origin) return u.origin;
      } catch {
        // ignore invalid PUBLIC_URL
      }
    }
    const extraOriginsRaw = (process.env.CORS_EXTRA_ORIGINS ?? '').trim();
    if (extraOriginsRaw) {
      for (const part of extraOriginsRaw.split(',')) {
        const entry = part.trim();
        if (!entry) continue;
        try {
          if (new URL(entry).origin === u.origin) return u.origin;
        } catch {
          // ignore invalid entry
        }
      }
    }
    if (
      host === 'oldrune.cc' ||
      host === 'www.oldrune.cc' ||
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '[::1]'
    ) {
      return u.origin;
    }
  } catch {
    return null;
  }
  return null;
}

function buildCorsHeaders(req: Request): Record<string, string> {
  const allowed = isAllowedCorsOrigin(req.headers.get('origin'));
  if (!allowed) return {};
  return {
    'Access-Control-Allow-Origin': allowed,
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    Vary: 'Origin',
  };
}

const REFRESH_COOKIE_NAME = 'oldrune_rt';
const REFRESH_COOKIE_MAX_AGE_SEC = 2_592_000; // 30 days

function parseCookieValue(req: Request, name: string): string | null {
  const raw = req.headers.get('cookie');
  if (!raw) return null;
  const parts = raw.split(';');
  const prefix = `${name}=`;
  for (let i = 0; i < parts.length; i++) {
    const item = parts[i].trim();
    if (item.startsWith(prefix)) {
      const val = item.slice(prefix.length).trim();
      return val.length > 0 ? val : null;
    }
  }
  return null;
}

function isSecureRequest(req: Request): boolean {
  const xfp = req.headers.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase();
  if (xfp === 'https') return true;
  try {
    return new URL(req.url).protocol === 'https:';
  } catch {
    return false;
  }
}

function buildRefreshCookieHeader(rawToken: string, secure: boolean): string {
  return `${REFRESH_COOKIE_NAME}=${rawToken}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${REFRESH_COOKIE_MAX_AGE_SEC}${secure ? '; Secure' : ''}`;
}

function buildClearRefreshCookieHeader(secure: boolean): string {
  return `${REFRESH_COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure ? '; Secure' : ''}`;
}

function getClientIp(req: Request, srv: Server<WsClientData>): string {
  let remote = '';
  try {
    remote = srv.requestIP(req)?.address ?? '';
  } catch {
    // ignore
  }

  // Trust reverse-proxy headers ONLY when the immediate peer is loopback or private Docker bridge.
  // - cf-connecting-ip is trusted ONLY when TRUST_CLOUDFLARE=1 is explicitly configured.
  // - X-Forwarded-For uses the RIGHTMOST hop (appended by our trusted reverse proxy), NEVER the client-spoofable leftmost value!
  const isTrustedProxy =
    isLoopbackIp(remote) ||
    remote.startsWith('10.') ||
    RFC1918_172_RE.test(remote) ||
    remote.startsWith('192.168.') ||
    remote.startsWith('::ffff:10.') ||
    remote.startsWith('::ffff:192.168.');

  if (isTrustedProxy) {
    if (process.env.TRUST_CLOUDFLARE === '1') {
      const cfIp = req.headers.get('cf-connecting-ip')?.trim();
      if (cfIp && cfIp.length <= 64) return cfIp;
    }

    const xff = req.headers.get('x-forwarded-for');
    if (xff) {
      const parts = xff
        .split(',')
        .map((s) => s.trim())
        .filter((s) => s.length > 0 && s.length <= 64);
      const rightmost = parts[parts.length - 1];
      if (rightmost) return rightmost;
    }
  }

  return remote || 'unknown';
}

function jsonResponse(
  req: Request,
  body: unknown,
  status = 200,
  extraHeaders?: Record<string, string>
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...SECURITY_HEADERS,
      ...buildCorsHeaders(req),
      ...extraHeaders,
    },
  });
}

async function readBoundedJsonBody(
  req: Request,
  maxBytes: number
): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; status: number; error: string }> {
  const contentLen = Number(req.headers.get('content-length') || 0);
  if (Number.isFinite(contentLen) && contentLen > maxBytes) {
    return { ok: false, status: 413, error: 'Request payload too large.' };
  }
  let text: string;
  try {
    text = await req.text();
  } catch {
    return { ok: false, status: 400, error: 'Failed to read request body.' };
  }
  if (Buffer.byteLength(text, 'utf8') > maxBytes) {
    return { ok: false, status: 413, error: 'Request payload too large.' };
  }
  if (!text.trim()) {
    return { ok: true, data: {} };
  }
  try {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, status: 400, error: 'Invalid JSON request body.' };
    }
    return { ok: true, data: parsed as Record<string, unknown> };
  } catch {
    return { ok: false, status: 400, error: 'Invalid JSON request body.' };
  }
}

function tryResolveStaticFile(baseDir: string, urlPathname: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(urlPathname);
  } catch {
    return null;
  }
  if (decoded.includes('\0') || decoded.includes('..') || decoded.includes('\\')) return null;

  const rel = decoded.replace(/^\/+/, '');
  const full = resolve(baseDir, rel);
  const basePrefix = baseDir.endsWith(sep) ? baseDir : baseDir + sep;
  if (full !== baseDir && !full.startsWith(basePrefix)) return null;

  try {
    if (existsSync(full) && statSync(full).isFile()) {
      return full;
    }
  } catch {
    return null;
  }
  return null;
}

function normalizeWeakEtag(tag: string): string {
  const trimmed = tag.trim();
  return trimmed.startsWith('W/') || trimmed.startsWith('w/') ? trimmed.slice(2).trim() : trimmed;
}

function matchesIfNoneMatch(ifNoneMatchHeader: string, currentEtag: string): boolean {
  if (ifNoneMatchHeader.trim() === '*') return true;
  const target = normalizeWeakEtag(currentEtag);
  const parts = ifNoneMatchHeader.split(',');
  for (let i = 0; i < parts.length; i++) {
    if (normalizeWeakEtag(parts[i]) === target) return true;
  }
  return false;
}

function serveFile(filePath: string, req: Request): Response {
  const ext = extname(filePath).toLowerCase();
  const contentType = MIME_BY_EXT[ext] ?? 'application/octet-stream';

  let hasVersionParam = false;
  try {
    const parsedUrl = new URL(req.url);
    const v = parsedUrl.searchParams.get('v');
    hasVersionParam = Boolean(v && v.length > 0);
  } catch {
    // ignore malformed URL
  }

  const isCacheableAsset =
    ext === '.png' ||
    ext === '.jpg' ||
    ext === '.jpeg' ||
    ext === '.webp' ||
    ext === '.woff2' ||
    ext === '.wasm' ||
    ext === '.mp4' ||
    ext === '.webm' ||
    ext === '.txt' ||
    ext === '.xml' ||
    ext === '.webmanifest';

  let cacheHeader: string;
  if (ext === '.html') {
    cacheHeader = 'no-cache';
  } else if (hasVersionParam) {
    // Content-hashed static asset (?v=<sha256>): safe for browser + Cloudflare CDN immutable caching
    cacheHeader = 'public, max-age=31536000, immutable';
  } else if (ext === '.glb' || ext === '.gltf' || ext === '.json') {
    // Unversioned 3D models & data manifests MUST revalidate via ETag so CDN/browsers never serve stale assets
    cacheHeader = 'public, max-age=0, must-revalidate';
  } else if (isCacheableAsset) {
    cacheHeader = 'public, max-age=3600';
  } else {
    cacheHeader = 'no-cache';
  }

  const file = Bun.file(filePath);
  let size = file.size;
  let etag: string | null = null;
  try {
    const st = statSync(filePath);
    size = st.size;
    etag = `W/"${st.size.toString(16)}-${Math.trunc(st.mtimeMs).toString(16)}"`;
  } catch {
    // fallback without ETag if stat fails
  }

  const rangeHeader = req.headers.get('range');
  if (!rangeHeader && etag) {
    const inm = req.headers.get('if-none-match');
    if (inm && matchesIfNoneMatch(inm, etag)) {
      return new Response(null, {
        status: 304,
        headers: {
          ETag: etag,
          'Cache-Control': cacheHeader,
          ...SECURITY_HEADERS,
        },
      });
    }
  }

  const etagHeaders: Record<string, string> = etag ? { ETag: etag } : {};

  // Support HTTP 206 Partial Content byte-range requests (including suffix ranges) for smooth HTML5 <video> seeking
  if (rangeHeader && size > 0 && (ext === '.mp4' || ext === '.webm' || ext === '.mp3' || ext === '.ogg')) {
    const m = rangeHeader.match(/^bytes=(\d*)-(\d*)$/);
    if (m && (m[1] !== '' || m[2] !== '')) {
      let start: number;
      let end: number;
      if (m[1] === '' && m[2] !== '') {
        const suffix = Number(m[2]);
        if (!Number.isInteger(suffix) || suffix <= 0) {
          return new Response('Range Not Satisfiable', {
            status: 416,
            headers: { 'Content-Range': `bytes */${size}`, ...SECURITY_HEADERS },
          });
        }
        start = Math.max(0, size - suffix);
        end = size - 1;
      } else {
        start = Number(m[1]);
        end = m[2] ? Math.min(size - 1, Number(m[2])) : size - 1;
      }
      if (Number.isInteger(start) && Number.isInteger(end) && start >= 0 && start <= end && end < size) {
        return new Response(file.slice(start, end + 1), {
          status: 206,
          headers: {
            'Content-Type': contentType,
            'Content-Range': `bytes ${start}-${end}/${size}`,
            'Content-Length': String(end - start + 1),
            'Accept-Ranges': 'bytes',
            'Cache-Control': cacheHeader,
            ...etagHeaders,
            ...SECURITY_HEADERS,
          },
        });
      }
      return new Response('Range Not Satisfiable', {
        status: 416,
        headers: { 'Content-Range': `bytes */${size}`, ...SECURITY_HEADERS },
      });
    }
  }

  return new Response(file, {
    headers: {
      'Content-Type': contentType,
      'Accept-Ranges': 'bytes',
      'Cache-Control': cacheHeader,
      ...etagHeaders,
      ...SECURITY_HEADERS,
    },
  });
}

export interface StartServerOptions {
  port?: number;
  hostname?: string;
  distClientDir?: string;
  publicDir?: string;
  heartbeatTimeoutMs?: number;
  fallbackTimeoutMs?: number;
  watchdogIntervalMs?: number;
}

const DEFAULT_WS_HEARTBEAT_TIMEOUT_MS = 30_000;
const DEFAULT_WS_FALLBACK_TIMEOUT_MS = 75_000;
const DEFAULT_WS_WATCHDOG_INTERVAL_MS = 10_000;

async function extractLogoutAuthHeader(req: Request): Promise<string | null> {
  const hdr = req.headers.get('authorization')?.trim();
  if (hdr) {
    return /^Bearer\s+/i.test(hdr) ? hdr : `Bearer ${hdr}`;
  }
  const contentLen = Number(req.headers.get('content-length') || 0);
  if (Number.isFinite(contentLen) && contentLen > MAX_AUTH_BODY_BYTES) {
    return null;
  }
  let rawText = '';
  try {
    rawText = await req.text();
  } catch {
    return null;
  }
  if (!rawText || Buffer.byteLength(rawText, 'utf8') > MAX_AUTH_BODY_BYTES) {
    return null;
  }
  const trimmed = rawText.trim();
  if (!trimmed) return null;
  // Support both JSON/sendBeacon Blob `{ "token": "..." }` and raw token plain text
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as { token?: unknown; apiToken?: unknown };
      const tok =
        typeof parsed.token === 'string'
          ? parsed.token.trim()
          : typeof parsed.apiToken === 'string'
            ? parsed.apiToken.trim()
            : '';
      if (tok.length >= 16 && tok.length <= 128) {
        return /^Bearer\s+/i.test(tok) ? tok : `Bearer ${tok}`;
      }
    } catch {
      return null;
    }
    return null;
  }
  if (trimmed.length >= 16 && trimmed.length <= 128) {
    return /^Bearer\s+/i.test(trimmed) ? trimmed : `Bearer ${trimmed}`;
  }
  return null;
}

export function startOsrsServer(
  world: GameWorld,
  auth: AuthService,
  opts: StartServerOptions = {}
): Server<WsClientData> {
  const port = opts.port ?? (Number((process.env.PORT ?? '').trim()) || 43594);
  const hostname = (opts.hostname ?? (process.env.HOST ?? '').trim()) || '0.0.0.0';
  const cwd = process.cwd();
  const distClientDir = resolve(opts.distClientDir ?? resolve(cwd, 'dist/client'));
  const publicDir = resolve(opts.publicDir ?? resolve(cwd, 'public'));
  const itemsAtlas = loadItemsAtlas(publicDir, distClientDir);

  const registerLimiter = new SlidingWindowRateLimiter(REGISTER_MAX_PER_IP, REGISTER_WINDOW_MS);
  const loginLimiter = new SlidingWindowRateLimiter(LOGIN_MAX_PER_IP, LOGIN_WINDOW_MS);
  const forgotLimiter = new SlidingWindowRateLimiter(FORGOT_MAX_PER_IP, FORGOT_WINDOW_MS);
  const resetLimiter = new SlidingWindowRateLimiter(RESET_MAX_PER_IP, RESET_WINDOW_MS);
  const accountMutateLimiter = new SlidingWindowRateLimiter(
    ACCOUNT_MUTATE_MAX_PER_IP,
    ACCOUNT_MUTATE_WINDOW_MS
  );
  const activeSocketsByIp = new Map<string, number>();
  const activeSockets = new Set<ServerWebSocket<WsClientData>>();
  const heartbeatTimeoutMs = opts.heartbeatTimeoutMs ?? DEFAULT_WS_HEARTBEAT_TIMEOUT_MS;
  const fallbackTimeoutMs = opts.fallbackTimeoutMs ?? DEFAULT_WS_FALLBACK_TIMEOUT_MS;
  const watchdogIntervalMs = opts.watchdogIntervalMs ?? DEFAULT_WS_WATCHDOG_INTERVAL_MS;

  const isLoadtestEnabled = (): boolean => process.env.OSRS_LOADTEST === '1';

  const server = Bun.serve<WsClientData>({
    port,
    hostname,

    async fetch(req, srv) {
      const url = new URL(req.url);
      const pathname = url.pathname;

      if (req.method === 'OPTIONS') {
        return new Response(null, {
          status: 204,
          headers: { ...SECURITY_HEADERS, ...buildCorsHeaders(req) },
        });
      }

      const clientIp = getClientIp(req, srv);
      const loadtestBypass = isLoadtestEnabled() && isLoopbackIp(clientIp);

      // === Native WebSocket Upgrade (/ws) ===
      if (pathname === '/ws') {
        if (!loadtestBypass) {
          const maxForIp = isLoopbackIp(clientIp)
            ? MAX_WS_PER_LOOPBACK_IP
            : MAX_WS_PER_NON_LOOPBACK_IP;
          const currentForIp = activeSocketsByIp.get(clientIp) ?? 0;
          if (currentForIp >= maxForIp) {
            return jsonResponse(
              req,
              { ok: false, error: 'Too many active connections from your IP address.' },
              429,
              { 'Retry-After': '10' }
            );
          }
        }

        const rawToken = url.searchParams.get('token') ?? undefined;
        const token = rawToken && rawToken.length <= 128 ? rawToken : undefined;
        const upgraded = srv.upgrade(req, {
          data: {
            playerId: null,
            initialToken: token,
            clientIp,
            loadtestBypass,
            countedIp: false,
            authInFlight: false,
            hasProtocolPong: false,
            lastActivityMs: Date.now(),
            rateWindowStartMs: Date.now(),
            rateMsgCount: 0,
            rateByteCount: 0,
            rateStrikes: 0,
          },
        });
        if (upgraded) return undefined as unknown as Response;
        return new Response('WebSocket upgrade failed', {
          status: 400,
          headers: SECURITY_HEADERS,
        });
      }

      // === Public Health, Metrics, Status, Players & Landing Page Stats ===
      if (pathname === '/api/health' && req.method === 'GET') {
        return jsonResponse(req, world.getMetrics(), 200);
      }

      if (pathname === '/api/metrics' && req.method === 'GET') {
        return jsonResponse(req, world.getMetrics(), 200);
      }

      if ((pathname === '/api/status' || pathname === '/api/world') && req.method === 'GET') {
        const m = world.getMetrics();
        return jsonResponse(
          req,
          {
            ok: true,
            status: 'ok',
            onlineCount: m.onlineCount,
            onlinePlayers: m.humanCount,
            npcs: m.npcCount,
            tick: m.tick,
            avgTickMs: m.avgTickMs,
            uptimeSec: m.uptimeSec,
          },
          200
        );
      }

      if (pathname === '/api/players' && req.method === 'GET') {
        const visiblePlayers: Array<{ username: string; combatLevel: number; isAdmin: boolean }> = [];
        for (const p of world.players.values()) {
          if (p.isBot || p.spectator) continue;
          visiblePlayers.push({
            username: p.displayName,
            combatLevel: p.combatLevel,
            isAdmin: Boolean(p.isAdmin),
          });
        }
        visiblePlayers.sort((a, b) => a.username.localeCompare(b.username));
        return jsonResponse(
          req,
          {
            ok: true,
            onlineCount: world.getVisibleOnlineCount(),
            onlinePlayers: visiblePlayers.length,
            players: visiblePlayers,
          },
          200
        );
      }

      if (pathname === '/api/stats' && req.method === 'GET') {
        const m = world.getMetrics();
        return jsonResponse(
          req,
          {
            ok: true,
            onlinePlayers: m.humanCount,
            totalAccounts: world.db.getTotalAccountCount(),
            npcs: m.npcCount,
            quests: QUESTS.length,
            skills: 20,
            dungeons: world.map.undergroundRects.length,
            items: ALL_ITEMS.length,
            uptimeSec: m.uptimeSec,
          },
          200
        );
      }

      // === Public Live Highscores API (oldrune.cc Homepage & Player Lookup) ===
      if (pathname === '/api/highscores' && req.method === 'GET') {
        const rawSkill = (url.searchParams.get('skill') ?? 'overall').trim().toLowerCase() || 'overall';
        if (rawSkill !== 'overall' && !PLAYABLE_SKILL_SET.has(rawSkill)) {
          return jsonResponse(req, { ok: false, error: `Unknown skill "${rawSkill}".` }, 400);
        }
        const search = (url.searchParams.get('search') ?? '').trim().toLowerCase().slice(0, 32);
        const rawLimit = Number(url.searchParams.get('limit') ?? 50);
        const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(100, Math.floor(rawLimit))) : 50;

        const entries = buildHighscoreEntries(world);
        if (rawSkill === 'overall') {
          entries.sort(compareOverall);
        } else {
          entries.sort(compareSkill(rawSkill as SkillId));
        }

        const rows: Array<{
          rank: number;
          username: string;
          isAdmin: boolean;
          online: boolean;
          totalLevel: number;
          combatLevel: number;
          totalXp: number;
          skillLevel: number;
          skillXp: number;
        }> = [];

        for (let i = 0; i < entries.length; i++) {
          const e = entries[i];
          if (search && !e.username.toLowerCase().includes(search)) continue;
          const isOverall = rawSkill === 'overall';
          const sid = rawSkill as SkillId;
          rows.push({
            rank: i + 1,
            username: e.username,
            isAdmin: e.isAdmin,
            online: e.online,
            totalLevel: e.totalLevel,
            combatLevel: e.combatLevel,
            totalXp: e.totalXp,
            skillLevel: isOverall ? e.totalLevel : e.skillLevel[sid],
            skillXp: isOverall ? e.totalXp : e.skillXp[sid],
          });
          if (rows.length >= limit) break;
        }

        return jsonResponse(
          req,
          {
            ok: true,
            skill: rawSkill,
            totalAccounts: entries.length,
            rows,
          },
          200
        );
      }

      if (
        (pathname.startsWith('/api/highscores/player/') || pathname.startsWith('/api/player/')) &&
        req.method === 'GET'
      ) {
        const prefix = pathname.startsWith('/api/highscores/player/')
          ? '/api/highscores/player/'
          : '/api/player/';
        let targetUser = '';
        try {
          targetUser = decodeURIComponent(pathname.slice(prefix.length)).trim();
        } catch {
          return jsonResponse(req, { ok: false, error: 'Invalid player username.' }, 400);
        }
        if (!targetUser || targetUser.length > 32) {
          return jsonResponse(req, { ok: false, error: 'Player username is required.' }, 400);
        }

        const entries = buildHighscoreEntries(world);
        entries.sort(compareOverall);
        const lowerTarget = targetUser.toLowerCase();
        const overallIdx = entries.findIndex((e) => e.username.toLowerCase() === lowerTarget);
        if (overallIdx === -1) {
          return jsonResponse(req, { ok: false, error: `Player "${targetUser}" not found.` }, 404);
        }

        const found = entries[overallIdx];
        const skillBreakdown = PLAYABLE_SKILL_IDS.map((sid) => {
          const sorted = [...entries].sort(compareSkill(sid));
          const rankIdx = sorted.findIndex((e) => e.accountId === found.accountId);
          return {
            id: sid,
            name: SKILL_META[sid].name,
            rank: rankIdx + 1,
            level: found.skillLevel[sid],
            xp: found.skillXp[sid],
          };
        });

        return jsonResponse(
          req,
          {
            ok: true,
            player: {
              username: found.username,
              isAdmin: found.isAdmin,
              online: found.online,
              overallRank: overallIdx + 1,
              totalLevel: found.totalLevel,
              combatLevel: found.combatLevel,
              totalXp: found.totalXp,
              skills: skillBreakdown,
            },
          },
          200
        );
      }

      // === Public Live Grand Exchange Market API (oldrune.cc Market Browser) ===
      if (pathname === '/api/ge/market' && req.method === 'GET') {
        const search = (url.searchParams.get('search') ?? '').trim().toLowerCase().slice(0, 48);
        const rawLimit = Number(url.searchParams.get('limit') ?? 60);
        const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(200, Math.floor(rawLimit))) : 60;

        const snap = world.db.getGeMarketSnapshot(20);
        const offerByItem = new Map(snap.offers.map((o) => [o.itemId, o]));
        const guideByItem = new Map(snap.guides.map((g) => [g.itemId, g]));

        const matched: Array<{
          id: string;
          name: string;
          examine: string;
          guidePrice: number;
          highAlch: number;
          activeBuyOffers: number;
          activeSellOffers: number;
          bestBuyPrice: number | null;
          bestSellPrice: number | null;
          volume24h: number;
          lastTradePrice: number | null;
          icon: ItemAtlasFrame | null;
        }> = [];

        for (const item of TRADEABLE_GE_ITEMS) {
          if (
            search &&
            !item.name.toLowerCase().includes(search) &&
            !item.id.toLowerCase().includes(search) &&
            !item.examine.toLowerCase().includes(search)
          ) {
            continue;
          }
          const off = offerByItem.get(item.id);
          const guide = guideByItem.get(item.id);
          const guidePrice = guide ? guide.guidePrice : Math.max(1, item.value);
          matched.push({
            id: item.id,
            name: item.name,
            examine: item.examine,
            guidePrice,
            highAlch: item.highAlch,
            activeBuyOffers: off?.activeBuyOffers ?? 0,
            activeSellOffers: off?.activeSellOffers ?? 0,
            bestBuyPrice: off?.bestBuyPrice ?? null,
            bestSellPrice: off?.bestSellPrice ?? null,
            volume24h: guide?.volume24h ?? 0,
            lastTradePrice: snap.lastTrades.get(item.id) ?? null,
            icon: itemsAtlas.frames[item.id] ?? null,
          });
        }

        // Surface live active market listings & traded items first, then flagship items by guide price
        matched.sort((a, b) => {
          const aActive = a.activeBuyOffers + a.activeSellOffers;
          const bActive = b.activeBuyOffers + b.activeSellOffers;
          if (bActive !== aActive) return bActive - aActive;
          if (b.volume24h !== a.volume24h) return b.volume24h - a.volume24h;
          if (b.guidePrice !== a.guidePrice) return b.guidePrice - a.guidePrice;
          return a.name.localeCompare(b.name);
        });

        const recentTrades = snap.recentTrades.map((t) => {
          const def = ITEMS_BY_ID[t.itemId];
          return {
            txId: t.txId,
            itemId: t.itemId,
            itemName: def?.name ?? t.itemId,
            qty: t.qty,
            execPrice: t.execPrice,
            price: t.execPrice,
            executedAt: t.executedAt,
            timestamp: t.executedAt,
            icon: itemsAtlas.frames[t.itemId] ?? null,
          };
        });

        return jsonResponse(
          req,
          {
            ok: true,
            totalTradeable: TRADEABLE_GE_ITEMS.length,
            activeOffersCount: snap.activeOffersCount,
            atlas: {
              image: itemsAtlas.image,
              width: itemsAtlas.width,
              height: itemsAtlas.height,
            },
            items: matched.slice(0, limit),
            recentTrades,
          },
          200
        );
      }

      // === Auth Endpoints ===
      if (pathname === '/api/register' && req.method === 'POST') {
        if (world.isMaintenanceMode()) {
          return jsonResponse(
            req,
            { ok: false, error: world.getMaintenanceReason(), maintenance: true },
            503
          );
        }
        if (!loadtestBypass) {
          const lim = registerLimiter.checkAndConsume(clientIp);
          if (!lim.allowed) {
            return jsonResponse(
              req,
              { ok: false, error: `Too many registration attempts. Try again in ${lim.retryAfterSec}s.` },
              429,
              { 'Retry-After': String(lim.retryAfterSec) }
            );
          }
        }
        const parsed = await readBoundedJsonBody(req, MAX_AUTH_BODY_BYTES);
        if (!parsed.ok) return jsonResponse(req, { ok: false, error: parsed.error }, parsed.status);

        const skipTutorial = parsed.data.skipTutorial === true;
        const res = await auth.register(
          parsed.data.username,
          parsed.data.password,
          skipTutorial,
          parsed.data.email,
          { requireEmail: true }
        );
        if (!res.ok) {
          return jsonResponse(
            req,
            { ok: false, error: 'error' in res ? res.error : res.message },
            res.status
          );
        }
        const rememberMe = parsed.data.rememberMe !== false;
        const secure = isSecureRequest(req);
        const cookieHeaders: Record<string, string> = {};
        if (rememberMe && res.accountId > 0) {
          const rt = auth.issueRefreshToken(res.accountId, req.headers.get('user-agent'));
          cookieHeaders['Set-Cookie'] = buildRefreshCookieHeader(rt, secure);
        } else {
          cookieHeaders['Set-Cookie'] = buildClearRefreshCookieHeader(secure);
        }
        return jsonResponse(
          req,
          {
            ok: true,
            token: res.token,
            apiToken: res.apiToken,
            username: res.username,
            accountId: res.accountId,
            email: res.email,
            totpEnabled: res.totpEnabled,
            isAdmin: res.isAdmin,
            role: res.isAdmin ? 'admin' : 'player',
          },
          res.status,
          cookieHeaders
        );
      }

      if (pathname === '/api/login' && req.method === 'POST') {
        if (!loadtestBypass) {
          const lim = loginLimiter.checkAndConsume(clientIp);
          if (!lim.allowed) {
            return jsonResponse(
              req,
              { ok: false, error: `Too many login attempts. Try again in ${lim.retryAfterSec}s.` },
              429,
              { 'Retry-After': String(lim.retryAfterSec) }
            );
          }
        }
        const parsed = await readBoundedJsonBody(req, MAX_AUTH_BODY_BYTES);
        if (!parsed.ok) return jsonResponse(req, { ok: false, error: parsed.error }, parsed.status);

        const requestedRemember =
          typeof parsed.data.rememberMe === 'boolean' ? parsed.data.rememberMe : undefined;
        const res = await auth.login(
          parsed.data.username,
          parsed.data.password,
          parsed.data.totpCode ?? parsed.data.code,
          parsed.data.challengeToken,
          requestedRemember ?? true
        );
        if (!res.ok) {
          if ('requires2FA' in res && res.requires2FA) {
            return jsonResponse(
              req,
              {
                ok: false,
                requires2FA: true,
                challengeToken: res.challengeToken,
                username: res.username,
                message: res.message,
              },
              200
            );
          }
          return jsonResponse(
            req,
            { ok: false, error: 'error' in res ? res.error : res.message },
            res.status
          );
        }
        if (world.isMaintenanceMode() && !res.isAdmin) {
          return jsonResponse(
            req,
            { ok: false, error: world.getMaintenanceReason(), maintenance: true },
            503
          );
        }
        const shouldRemember =
          requestedRemember !== undefined ? requestedRemember : res.rememberMe !== false;
        const secure = isSecureRequest(req);
        const cookieHeaders: Record<string, string> = {};
        if (shouldRemember && res.accountId > 0) {
          const rt = auth.issueRefreshToken(res.accountId, req.headers.get('user-agent'));
          cookieHeaders['Set-Cookie'] = buildRefreshCookieHeader(rt, secure);
        } else {
          cookieHeaders['Set-Cookie'] = buildClearRefreshCookieHeader(secure);
        }
        return jsonResponse(
          req,
          {
            ok: true,
            token: res.token,
            apiToken: res.apiToken,
            username: res.username,
            accountId: res.accountId,
            email: res.email,
            totpEnabled: res.totpEnabled,
            isAdmin: res.isAdmin,
            role: res.isAdmin ? 'admin' : 'player',
            usedBackupCode: res.usedBackupCode,
            backupCodesRemaining: res.backupCodesRemaining,
          },
          res.status,
          cookieHeaders
        );
      }

      if (pathname === '/api/auth/refresh' && req.method === 'POST') {
        const secure = isSecureRequest(req);
        const rawCookie = parseCookieValue(req, REFRESH_COOKIE_NAME);
        if (!rawCookie) {
          // Cold first-visit boot with no refresh cookie: return quiet 200 so DevTools stays 100% clean (0 red 401 noise).
          return jsonResponse(req, { ok: false, unauthenticated: true }, 200);
        }
        const res = auth.rotateRefreshToken(rawCookie, req.headers.get('user-agent'));
        if (!res.ok) {
          return jsonResponse(
            req,
            {
              ok: false,
              ...(res.unauthenticated ? { unauthenticated: true } : {}),
              ...(res.reason ? { reason: res.reason } : {}),
              error: res.error,
              ...(res.reuseDetected ? { reuseDetected: true } : {}),
            },
            res.status,
            { 'Set-Cookie': buildClearRefreshCookieHeader(secure) }
          );
        }
        if (world.isMaintenanceMode() && !res.isAdmin) {
          return jsonResponse(
            req,
            { ok: false, error: world.getMaintenanceReason(), maintenance: true },
            503,
            { 'Set-Cookie': buildRefreshCookieHeader(res.newRefreshToken, secure) }
          );
        }
        return jsonResponse(
          req,
          {
            ok: true,
            token: res.token,
            apiToken: res.apiToken,
            accountId: res.accountId,
            username: res.username,
            role: res.role,
            isAdmin: res.isAdmin,
            email: res.email,
            totpEnabled: res.totpEnabled,
          },
          200,
          { 'Set-Cookie': buildRefreshCookieHeader(res.newRefreshToken, secure) }
        );
      }

      if (pathname === '/api/auth/logout' && req.method === 'POST') {
        const secure = isSecureRequest(req);
        const rawCookie = parseCookieValue(req, REFRESH_COOKIE_NAME);
        const cookieAccId = auth.revokeRefreshToken(rawCookie);
        const bearerAccId = auth.revokeBearerToken(req.headers.get('authorization'));
        const accId = bearerAccId ?? cookieAccId;
        if (accId !== null) {
          world.handlePlayerTabClose(accId);
        }
        return jsonResponse(
          req,
          { ok: true },
          200,
          { 'Set-Cookie': buildClearRefreshCookieHeader(secure) }
        );
      }

      if (pathname === '/api/auth/logout-all' && req.method === 'POST') {
        const secure = isSecureRequest(req);
        const bearerAcc = auth.authenticateBearer(req.headers.get('authorization'));
        const rawCookie = parseCookieValue(req, REFRESH_COOKIE_NAME);
        const cookieAccId = !bearerAcc ? auth.getAccountIdForActiveRefreshToken(rawCookie) : null;
        const accountId = bearerAcc?.id ?? cookieAccId;
        if (accountId === null) {
          return jsonResponse(
            req,
            { ok: false, error: 'Authentication required.' },
            401,
            { 'Set-Cookie': buildClearRefreshCookieHeader(secure) }
          );
        }
        auth.revokeAllRefreshTokens(accountId);
        auth.revokeAccountSessions(accountId);
        world.handlePlayerTabClose(accountId);
        return jsonResponse(
          req,
          { ok: true, message: 'Signed out of all devices.' },
          200,
          { 'Set-Cookie': buildClearRefreshCookieHeader(secure) }
        );
      }

      if (pathname === '/api/logout' && req.method === 'POST') {
        const authHeader = await extractLogoutAuthHeader(req);
        const account = auth.authenticateBearer(authHeader);
        if (!account) {
          // Idempotent logout: cleanly return 200 when session was already revoked/expired (0 red 401 DevTools noise).
          return jsonResponse(
            req,
            { ok: true, alreadyLoggedOut: true, found: false, disconnected: false, inCombat: false },
            200
          );
        }
        const res = world.handlePlayerTabClose(account.id);
        return jsonResponse(req, { ok: true, ...res }, 200);
      }

      if (pathname === '/api/auth/forgot-password' && req.method === 'POST') {
        if (!loadtestBypass) {
          const lim = forgotLimiter.checkAndConsume(clientIp);
          if (!lim.allowed) {
            return jsonResponse(
              req,
              { ok: false, error: `Too many reset requests. Try again in ${lim.retryAfterSec}s.` },
              429,
              { 'Retry-After': String(lim.retryAfterSec) }
            );
          }
        }
        const parsed = await readBoundedJsonBody(req, MAX_AUTH_BODY_BYTES);
        if (!parsed.ok) return jsonResponse(req, { ok: false, error: parsed.error }, parsed.status);
        const res = await auth.forgotPassword(parsed.data.email);
        return jsonResponse(req, { ok: res.ok, message: res.message }, res.status);
      }

      if (pathname === '/api/auth/reset-password' && req.method === 'POST') {
        if (!loadtestBypass) {
          const lim = resetLimiter.checkAndConsume(clientIp);
          if (!lim.allowed) {
            return jsonResponse(
              req,
              { ok: false, error: `Too many reset attempts. Try again in ${lim.retryAfterSec}s.` },
              429,
              { 'Retry-After': String(lim.retryAfterSec) }
            );
          }
        }
        const parsed = await readBoundedJsonBody(req, MAX_AUTH_BODY_BYTES);
        if (!parsed.ok) return jsonResponse(req, { ok: false, error: parsed.error }, parsed.status);
        const res = await auth.resetPassword({
          token: parsed.data.token,
          email: parsed.data.email,
          code: parsed.data.code,
          newPassword: parsed.data.newPassword,
        });
        const { status: st, ...body } = res;
        return jsonResponse(req, body, st);
      }

      // === Authenticated Account Security Endpoints (Bearer token) ===
      if (pathname.startsWith('/api/account/')) {
        const account = auth.authenticateBearer(req.headers.get('authorization'));
        if (!account) {
          return jsonResponse(req, { ok: false, error: 'Authentication required.' }, 401);
        }

        if (pathname === '/api/account/security' && req.method === 'GET') {
          const { status: st, ...body } = auth.getAccountSecurity(account);
          return jsonResponse(req, body, st);
        }

        if (req.method === 'POST') {
          if (!loadtestBypass) {
            const lim = accountMutateLimiter.checkAndConsume(clientIp);
            if (!lim.allowed) {
              return jsonResponse(
                req,
                { ok: false, error: `Too many security requests. Try again in ${lim.retryAfterSec}s.` },
                429,
                { 'Retry-After': String(lim.retryAfterSec) }
              );
            }
          }
          const parsed = await readBoundedJsonBody(req, MAX_AUTH_BODY_BYTES);
          if (!parsed.ok) return jsonResponse(req, { ok: false, error: parsed.error }, parsed.status);

          if (pathname === '/api/account/email') {
            const res = await auth.updateEmail(
              account,
              parsed.data.email,
              parsed.data.password ?? parsed.data.currentPassword
            );
            const { status: st, ...body } = res;
            return jsonResponse(req, body, st);
          }

          if (pathname === '/api/account/change-password') {
            const res = await auth.changePassword(
              account,
              parsed.data.currentPassword ?? parsed.data.password,
              parsed.data.newPassword
            );
            const { status: st, ...body } = res;
            return jsonResponse(req, body, st);
          }

          if (pathname === '/api/account/2fa/setup') {
            const { status: st, ...body } = auth.setupTotp(account);
            return jsonResponse(req, body, st);
          }

          if (pathname === '/api/account/2fa/verify') {
            const { status: st, ...body } = auth.verifyTotpSetup(
              account,
              parsed.data.code ?? parsed.data.totpCode
            );
            return jsonResponse(req, body, st);
          }

          if (pathname === '/api/account/2fa/disable') {
            const res = await auth.disableTotp(
              account,
              parsed.data.password ?? parsed.data.currentPassword,
              parsed.data.code ?? parsed.data.totpCode
            );
            const { status: st, ...body } = res;
            return jsonResponse(req, body, st);
          }
        }
      }

      // === Strict Admin REST API (is_admin === 1 on Bearer token, 403 otherwise!) ===
      if (pathname.startsWith('/api/admin/')) {
        const account = auth.authenticateBearer(req.headers.get('authorization'));
        if (!account) {
          return jsonResponse(req, { ok: false, error: 'Authentication required.' }, 401);
        }
        if (account.is_admin !== 1) {
          return jsonResponse(req, { ok: false, error: 'Administrator privileges required.' }, 403);
        }

        if (pathname === '/api/admin/overview' && req.method === 'GET') {
          return jsonResponse(req, world.getAdminOverview(), 200);
        }

        if (pathname === '/api/admin/player-storage' && req.method === 'GET') {
          const target = (url.searchParams.get('target') ?? '').trim().slice(0, 32);
          const res = world.getAdminPlayerStorage(target, account.id);
          return jsonResponse(req, res, res.ok ? 200 : 404);
        }

        if (pathname === '/api/admin/accounts' && req.method === 'GET') {
          const q = (url.searchParams.get('q') ?? '').trim().slice(0, 48);
          const rawLimit = Number(url.searchParams.get('limit') ?? 50);
          const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(200, Math.floor(rawLimit))) : 50;
          return jsonResponse(req, world.getAdminAccountsList(q, limit), 200);
        }

        if (pathname === '/api/admin/audit-log' && req.method === 'GET') {
          const q = (url.searchParams.get('q') ?? '').trim().slice(0, 64);
          const rawLimit = Number(url.searchParams.get('limit') ?? 100);
          const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(300, Math.floor(rawLimit))) : 100;
          return jsonResponse(req, world.getAdminAuditLog(q, limit), 200);
        }

        if (pathname === '/api/admin/action' && req.method === 'POST') {
          const parsed = await readBoundedJsonBody(req, MAX_AUTH_BODY_BYTES);
          if (!parsed.ok) return jsonResponse(req, { ok: false, error: parsed.error }, parsed.status);
          const rawAction = typeof parsed.data.action === 'string' ? parsed.data.action.trim().toLowerCase() : '';
          if (!VALID_ADMIN_ACTIONS.has(rawAction as AdminActionName)) {
            return jsonResponse(req, { ok: false, error: 'Invalid admin action.' }, 400);
          }
          let valueField =
            typeof parsed.data.value === 'string' ? parsed.data.value.trim().slice(0, 512) : undefined;
          if (rawAction === 'start_event' && (!valueField || !valueField.startsWith('{'))) {
            const eventObj: Record<string, unknown> = {
              kind: typeof parsed.data.kind === 'string' ? parsed.data.kind : valueField || 'xp_boost',
              multiplier:
                typeof parsed.data.multiplier === 'number'
                  ? parsed.data.multiplier
                  : typeof parsed.data.qty === 'number'
                    ? parsed.data.qty
                    : 2,
              durationMinutes:
                typeof parsed.data.durationMinutes === 'number'
                  ? parsed.data.durationMinutes
                  : typeof parsed.data.duration === 'number'
                    ? parsed.data.duration
                    : 60,
              skill: typeof parsed.data.skill === 'string' ? parsed.data.skill : 'all',
              label: typeof parsed.data.label === 'string' ? parsed.data.label : '',
            };
            valueField = JSON.stringify(eventObj);
          }
          const payload: AdminActionRequest = {
            action: rawAction as AdminActionName,
            target: typeof parsed.data.target === 'string' ? parsed.data.target.trim().slice(0, 32) : undefined,
            value: valueField,
            qty: typeof parsed.data.qty === 'number' && Number.isFinite(parsed.data.qty) ? parsed.data.qty : undefined,
            reason: typeof parsed.data.reason === 'string' ? parsed.data.reason.trim().slice(0, 160) : undefined,
          };

          const result = world.executeAdminAction(account.id, payload);

          if ((payload.action === 'ban' || payload.action === 'tempban') && result.ok && payload.target) {
            const bannedAcc = world.db.getAccountByUsername(payload.target);
            if (bannedAcc) auth.revokeAccountSessions(bannedAcc.id);
          }

          return jsonResponse(req, result, result.ok ? 200 : 400);
        }
      }

      // Ephemeral stress/loadtest login: STRICTLY gated on OSRS_LOADTEST=1 + loopback IP!
      if (pathname === '/api/loadtest-login' && req.method === 'POST') {
        if (!loadtestBypass) {
          return jsonResponse(req, { ok: false, error: 'Not found' }, 404);
        }
        const parsed = await readBoundedJsonBody(req, MAX_AUTH_BODY_BYTES);
        if (!parsed.ok) return jsonResponse(req, { ok: false, error: parsed.error }, parsed.status);
        const body = parsed.data;
        const mode: 'spread' | 'hotspot' | 'full_gameplay' =
          body.mode === 'hotspot'
            ? 'hotspot'
            : body.mode === 'full_gameplay'
              ? 'full_gameplay'
              : 'spread';
        if (typeof body.count === 'number' && body.count > 0) {
          const prefix = typeof body.prefix === 'string' ? body.prefix : 'LT';
          const persistedCount =
            typeof body.persistedCount === 'number' && body.persistedCount > 0
              ? body.persistedCount
              : 0;
          const tokens = auth.issueEphemeralBatch(body.count, prefix, mode, persistedCount);
          return jsonResponse(req, { tokens }, 200);
        }
        const raw = typeof body.username === 'string' ? body.username : 'LoadTester';
        const res = auth.issueEphemeralSession(raw, mode);
        if (!res.ok) return jsonResponse(req, { ok: false, error: 'error' in res ? res.error : res.message }, res.status);
        return jsonResponse(
          req,
          { token: res.token, username: res.username, accountId: res.accountId },
          200
        );
      }

      if (pathname.startsWith('/api/')) {
        return jsonResponse(req, { ok: false, error: 'Not found' }, 404);
      }

      // === Multi-Page Static Routing: / (Website), /play (3D Game), /wiki (Wiki) ===
      if (req.method === 'GET' || req.method === 'HEAD') {
        // Password reset links landing on /?reset_token=... redirect cleanly to /play?reset_token=...
        if (pathname === '/' && url.searchParams.has('reset_token')) {
          const target = `/play?reset_token=${encodeURIComponent(url.searchParams.get('reset_token') ?? '')}`;
          return new Response(null, {
            status: 302,
            headers: { Location: target, ...SECURITY_HEADERS },
          });
        }

        // Explicit SEO / PWA static files with canonical MIME types and Cache-Control
        if (
          pathname === '/robots.txt' ||
          pathname === '/sitemap.xml' ||
          pathname === '/site.webmanifest'
        ) {
          const seoFile =
            tryResolveStaticFile(distClientDir, pathname) ??
            tryResolveStaticFile(publicDir, pathname);
          if (seoFile) return serveFile(seoFile, req);
        }

        // /play -> play.html (fallback to public/play.html or index.html if play.html not yet built)
        if (pathname === '/play' || pathname === '/play/') {
          const playFile =
            tryResolveStaticFile(distClientDir, '/play.html') ??
            tryResolveStaticFile(publicDir, '/play.html') ??
            tryResolveStaticFile(distClientDir, '/index.html');
          if (playFile) return serveFile(playFile, req);
        }

        // /wiki or /wiki/* (SPA routes without static file extension) -> wiki.html
        if (pathname === '/wiki' || pathname === '/wiki/' || (pathname.startsWith('/wiki/') && !extname(pathname))) {
          const wikiFile =
            tryResolveStaticFile(distClientDir, '/wiki.html') ??
            tryResolveStaticFile(publicDir, '/wiki.html');
          if (wikiFile) return serveFile(wikiFile, req);
        }

        const cleanPath = pathname === '/' ? '/index.html' : pathname;

        const fromDist = tryResolveStaticFile(distClientDir, cleanPath);
        if (fromDist) return serveFile(fromDist, req);

        const fromPublic = tryResolveStaticFile(publicDir, cleanPath);
        if (fromPublic) return serveFile(fromPublic, req);

        // SPA fallback for extensionless client routes (avoid serving HTML for missing asset files)
        if (!extname(cleanPath)) {
          const spaIndex = tryResolveStaticFile(distClientDir, '/index.html');
          if (spaIndex) return serveFile(spaIndex, req);
        }
      }

      return new Response('Not Found', { status: 404, headers: SECURITY_HEADERS });
    },

    websocket: {
      maxPayloadLength: WS_MAX_PAYLOAD_BYTES,
      idleTimeout: 90,
      sendPings: true,
      perMessageDeflate: false,

      open(ws: ServerWebSocket<WsClientData>) {
        ws.data.lastActivityMs = Date.now();
        activeSockets.add(ws);
        if (!ws.data.countedIp) {
          const ip = ws.data.clientIp;
          activeSocketsByIp.set(ip, (activeSocketsByIp.get(ip) ?? 0) + 1);
          ws.data.countedIp = true;
        }

        const token = ws.data.initialToken;
        if (!token) return;

        const session = auth.consumeToken(token);
        if (!session) {
          ws.send(
            JSON.stringify({
              t: 'auth_error',
              message: 'Session token expired or invalid. Please log in again.',
            })
          );
          ws.close(4001, 'Invalid session token');
          return;
        }

        const player = world.joinPlayerFromSession(session, ws);
        if (player) {
          ws.data.playerId = player.id;
        } else {
          ws.close(4002, 'Login rejected');
        }
      },

      pong(ws: ServerWebSocket<WsClientData>) {
        ws.data.hasProtocolPong = true;
        ws.data.lastActivityMs = Date.now();
      },

      async message(ws: ServerWebSocket<WsClientData>, raw: string | Buffer) {
        const now = Date.now();
        ws.data.lastActivityMs = now;
        if (typeof raw !== 'string') return;
        if (raw.length > WS_MAX_PAYLOAD_BYTES) {
          ws.close(1009, 'Message too large');
          return;
        }

        if (now - ws.data.rateWindowStartMs >= 1000) {
          ws.data.rateWindowStartMs = now;
          ws.data.rateMsgCount = 0;
          ws.data.rateByteCount = 0;
          ws.data.rateStrikes = 0;
        }
        ws.data.rateMsgCount++;
        ws.data.rateByteCount += raw.length;
        if (
          ws.data.rateMsgCount > WS_MAX_MSGS_PER_SEC ||
          ws.data.rateByteCount > WS_MAX_BYTES_PER_SEC
        ) {
          ws.data.rateStrikes++;
          if (ws.data.rateStrikes >= WS_MAX_RATE_STRIKES) {
            ws.close(4008, 'Rate limit exceeded');
          }
          return;
        }

        let parsed: Record<string, unknown>;
        try {
          const decoded = JSON.parse(raw);
          if (!decoded || typeof decoded !== 'object' || Array.isArray(decoded)) return;
          parsed = decoded as Record<string, unknown>;
        } catch {
          return;
        }
        if (typeof parsed.t !== 'string' && typeof parsed.type === 'string') {
          parsed.t = parsed.type;
        }
        if (typeof parsed.t !== 'string' || parsed.t.length > 32) return;

        if (parsed.t === 'ping' && typeof parsed.ts === 'number' && Number.isFinite(parsed.ts)) {
          ws.send(JSON.stringify({ t: 'pong', ts: parsed.ts, serverTs: Date.now() }));
          return;
        }

        if (ws.data.playerId === null) {
          if (ws.data.authInFlight) return;
          if (
            (parsed.t === 'auth_token' || parsed.t === 'auth') &&
            typeof parsed.token === 'string' &&
            parsed.token.length <= 128
          ) {
            const session = auth.consumeToken(parsed.token);
            if (!session) {
              ws.send(
                JSON.stringify({
                  t: 'auth_error',
                  message: 'Session token expired or invalid. Please log in again.',
                })
              );
              return;
            }
            const player = world.joinPlayerFromSession(session, ws);
            if (player) ws.data.playerId = player.id;
            return;
          }

          if (parsed.t === 'auth_register') {
            if (!ws.data.loadtestBypass) {
              const lim = registerLimiter.checkAndConsume(ws.data.clientIp);
              if (!lim.allowed) {
                ws.send(
                  JSON.stringify({
                    t: 'auth_error',
                    message: `Too many registration attempts. Try again in ${lim.retryAfterSec}s.`,
                  })
                );
                return;
              }
            }
            ws.data.authInFlight = true;
            try {
              const skipTutorial = parsed.skipTutorial === true;
              const res = await auth.register(
                parsed.username,
                parsed.password,
                skipTutorial,
                parsed.email,
                { requireEmail: !ws.data.loadtestBypass }
              );
              if (ws.readyState !== 1 || ws.data.playerId !== null) return;
              if (!res.ok) {
                ws.send(
                  JSON.stringify({
                    t: 'auth_error',
                    message: 'error' in res ? res.error : res.message,
                  })
                );
                return;
              }
              const session = auth.consumeToken(res.token);
              if (session && ws.readyState === 1 && ws.data.playerId === null) {
                const player = world.joinPlayerFromSession(session, ws);
                if (player) ws.data.playerId = player.id;
              }
            } finally {
              ws.data.authInFlight = false;
            }
            return;
          }

          if (parsed.t === 'auth_login') {
            if (!ws.data.loadtestBypass) {
              const lim = loginLimiter.checkAndConsume(ws.data.clientIp);
              if (!lim.allowed) {
                ws.send(
                  JSON.stringify({
                    t: 'auth_error',
                    message: `Too many login attempts. Try again in ${lim.retryAfterSec}s.`,
                  })
                );
                return;
              }
            }
            ws.data.authInFlight = true;
            try {
              const res = await auth.login(
                parsed.username,
                parsed.password,
                parsed.totpCode ?? parsed.code,
                parsed.challengeToken
              );
              if (ws.readyState !== 1 || ws.data.playerId !== null) return;
              if (!res.ok) {
                ws.send(
                  JSON.stringify({
                    t: 'auth_error',
                    message: 'error' in res ? res.error : res.message,
                  })
                );
                return;
              }
              const session = auth.consumeToken(res.token);
              if (session && ws.readyState === 1 && ws.data.playerId === null) {
                const player = world.joinPlayerFromSession(session, ws);
                if (player) ws.data.playerId = player.id;
              }
            } finally {
              ws.data.authInFlight = false;
            }
            return;
          }

          ws.send(JSON.stringify({ t: 'auth_error', message: 'Not authenticated.' }));
          return;
        }

        if (parsed.t === 'auth_token' || parsed.t === 'auth') {
          return;
        }

        world.enqueuePlayerMessage(ws.data.playerId, parsed as unknown as C2SMessage);
      },

      close(ws: ServerWebSocket<WsClientData>) {
        activeSockets.delete(ws);
        if (ws.data.countedIp) {
          ws.data.countedIp = false;
          const ip = ws.data.clientIp;
          const prev = activeSocketsByIp.get(ip) ?? 0;
          if (prev <= 1) activeSocketsByIp.delete(ip);
          else activeSocketsByIp.set(ip, prev - 1);
        }

        if (ws.data.playerId !== null) {
          const pid = ws.data.playerId;
          ws.data.playerId = null;
          world.handleSocketClose(pid);
        }
      },
    },
  });

  world.setPublisher((topic, data) => {
    server.publish(topic, data, false);
  });
  world.setSessionRevoker((accountId) => {
    auth.revokeAccountSessions(accountId);
  });

  // Adaptive RFC 6455 Ping/Pong watchdog:
  // - Actively sends ws.ping() every 10s (replied to by browser C++ network thread even in throttled background tabs!).
  // - If protocol Pong was observed (hasProtocolPong = true): evict dead sockets after 30s.
  // - Otherwise (if an intermediate proxy strips control Pongs): evict after 75s (> Chrome's 60s background throttle).
  const watchdogTimer = setInterval(() => {
    if (activeSockets.size === 0) return;
    const now = Date.now();
    for (const ws of activeSockets) {
      const timeoutMs = ws.data.hasProtocolPong ? heartbeatTimeoutMs : fallbackTimeoutMs;
      if (now - ws.data.lastActivityMs > timeoutMs) {
        activeSockets.delete(ws);
        const pid = ws.data.playerId;
        ws.data.playerId = null;
        if (pid !== null) {
          world.handleSocketClose(pid);
        }
        try {
          ws.close(4000, 'Heartbeat timeout');
        } catch {
          // ignore
        }
        continue;
      }
      if (ws.data.playerId !== null && ws.readyState === 1) {
        try {
          ws.ping();
        } catch {
          // ignore ping write errors
        }
      }
    }
  }, watchdogIntervalMs);
  if (typeof watchdogTimer.unref === 'function') {
    watchdogTimer.unref();
  }

  return server;
}
