// Authentic 2007 OSRS Sprite Atlas Loader, Bank Note Parchment Composer & Crisp Fallback Rasterizer

import { getItem, METAL_TIER_COLORS } from '../../../shared/items.js';
import type { ItemDef } from '../../../shared/items.js';

export interface AtlasFrame {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface AtlasMetadata {
  image: string;
  width: number;
  height: number;
  cellWidth: number;
  cellHeight: number;
  count: number;
  frames: Record<string, AtlasFrame>;
  coinStacks?: number[];
  bankNoteTemplate?: string;
}

const COIN_THRESHOLDS = [10000, 1000, 250, 100, 25, 5, 4, 3, 2, 1] as const;

export interface FormattedStack {
  text: string;
  color: string;
}

/**
 * Canonical 2007 OSRS stack count formatting:
 * - 1..99,999 -> exact integer (#FFFF00)
 * - 100,000..9,999,999 -> floor(n/1000)K (#FFFFFF)
 * - 10,000,000+ -> floor(n/1000000)M (#00FF80)
 */
export function formatOsrsStack(qty: number, forceShowOne = false): FormattedStack | null {
  if (qty <= 0) return null;
  if (qty === 1 && !forceShowOne) return null;
  if (qty >= 10_000_000) {
    return { text: `${Math.floor(qty / 1_000_000)}M`, color: '#00FF80' };
  }
  if (qty >= 100_000) {
    return { text: `${Math.floor(qty / 1_000)}K`, color: '#FFFFFF' };
  }
  return { text: `${Math.floor(qty)}`, color: '#FFFF00' };
}

/**
 * Authentic 2007 OSRS Combat Level Threat Gradient (Green -> Yellow -> Red)
 */
export function getCombatLevelColor(targetLvl: number, playerLvl: number): string {
  const delta = targetLvl - playerLvl;
  if (delta <= -10) return '#00FF00';
  if (delta <= -4) return '#40FF00';
  if (delta <= -1) return '#C0FF00';
  if (delta === 0) return '#FFFF00';
  if (delta <= 3) return '#FFC000';
  if (delta <= 6) return '#FF7000';
  if (delta <= 9) return '#FF3000';
  return '#FF0000';
}

export function formatGp(n: number): string {
  return Math.max(0, Math.floor(n)).toLocaleString('en-US');
}

/**
 * Parses classic OSRS numeric shorthand ("10k", "2.5m", "1b", "500") into a safe positive int32.
 */
export function parseOsrsNumericInput(raw: string): number | null {
  const s = raw.trim().toLowerCase().replace(/,/g, '');
  if (!s) return null;
  const m = /^(\d+(?:\.\d+)?)\s*([kmb])?$/.exec(s);
  if (!m) return null;
  const base = Number(m[1]);
  if (!Number.isFinite(base) || base <= 0) return null;
  const mult = m[2] === 'b' ? 1_000_000_000 : m[2] === 'm' ? 1_000_000 : m[2] === 'k' ? 1_000 : 1;
  const val = Math.floor(base * mult);
  if (!Number.isSafeInteger(val) || val <= 0) return null;
  return Math.min(2_147_483_647, val);
}

export type MapFacilityKind =
  | 'bank'
  | 'ge'
  | 'altar'
  | 'furnace'
  | 'anvil'
  | 'mining'
  | 'fishing'
  | 'cooking'
  | 'spinning'
  | 'pottery'
  | 'windmill'
  | 'shop_general'
  | 'shop_sword'
  | 'shop_shield'
  | 'shop_magic'
  | 'shop_archery'
  | 'shop_gem'
  | 'shop_pub'
  | 'hairdresser'
  | 'makeover'
  | 'tanner'
  | 'agility'
  | 'dungeon'
  | 'ship'
  | 'canoe'
  | 'rc_altar'
  | 'water'
  | 'quest';

interface FacilityPalette {
  bg: string;
  fg: string;
  ring: string;
  accent?: string;
}

const FACILITY_PALETTE: Record<MapFacilityKind, FacilityPalette> = {
  bank: { bg: '#E6B81A', fg: '#1A1200', ring: '#FFF6D0' },
  ge: { bg: '#D49818', fg: '#1A1200', ring: '#FFE890' },
  altar: { bg: '#E8ECEF', fg: '#1E3C78', ring: '#FFFFFF' },
  furnace: { bg: '#C84214', fg: '#FFE060', ring: '#FFD6B0', accent: '#FFF6B0' },
  anvil: { bg: '#58606A', fg: '#FFFFFF', ring: '#DCE4EC' },
  mining: { bg: '#8B6F47', fg: '#FFFFFF', ring: '#E6D6B8', accent: '#C8A878' },
  fishing: { bg: '#2B88D8', fg: '#FFFFFF', ring: '#C8EAFF' },
  cooking: { bg: '#A44820', fg: '#FFE050', ring: '#F4D8B0', accent: '#FFF8D0' },
  spinning: { bg: '#7D5E3A', fg: '#FFF4D8', ring: '#E8D8B8' },
  pottery: { bg: '#9C5B36', fg: '#F8E6CC', ring: '#E8C8A8' },
  windmill: { bg: '#C9A84C', fg: '#2C1E0A', ring: '#FFF4D0' },
  shop_general: { bg: '#9C6C34', fg: '#FFF2B8', ring: '#EED6A8' },
  shop_sword: { bg: '#7A828C', fg: '#FFFFFF', ring: '#E0E6EC', accent: '#E6C24C' },
  shop_shield: { bg: '#5C6C84', fg: '#FFFFFF', ring: '#D8E2F0', accent: '#9CB4D4' },
  shop_magic: { bg: '#3054B8', fg: '#FFE850', ring: '#B8D4FF' },
  shop_archery: { bg: '#387A2C', fg: '#FFF4C8', ring: '#C8F0BE' },
  shop_gem: { bg: '#1E90A8', fg: '#FFFFFF', ring: '#B8F4FF', accent: '#98F4FF' },
  shop_pub: { bg: '#965A1E', fg: '#FFE880', ring: '#F0D4A0', accent: '#FFFFFF' },
  hairdresser: { bg: '#C83232', fg: '#FFFFFF', ring: '#FFD0D0' },
  makeover: { bg: '#8234A8', fg: '#FFE8FF', ring: '#E4B8FF' },
  tanner: { bg: '#7D542E', fg: '#F5E4C0', ring: '#E0C8A0' },
  agility: { bg: '#288C34', fg: '#FFF460', ring: '#C0F4C0' },
  dungeon: { bg: '#B81C1C', fg: '#FFFF00', ring: '#FFD4D4' },
  ship: { bg: '#34587A', fg: '#FFF4D0', ring: '#C8E0F4' },
  canoe: { bg: '#6E4C24', fg: '#E8F6D8', ring: '#E4D4B0', accent: '#90E070' },
  rc_altar: { bg: '#6C32B8', fg: '#E8D0FF', ring: '#DCC4FF' },
  water: { bg: '#2A7CD0', fg: '#FFFFFF', ring: '#B8E0FF' },
  quest: { bg: '#266CE0', fg: '#FFFFFF', ring: '#CBE2FF' },
};

interface CachedFacilityBadge {
  canvas: HTMLCanvasElement;
  half: number;
}

const FACILITY_BADGE_CACHE = new Map<string, CachedFacilityBadge>();

/**
 * Pure Canvas 2D vector artwork for every map facility icon (ZERO Unicode emojis, ZERO fillText!).
 * Rendered once per (kind, radius) into an offscreen badge canvas and blitted via drawImage (<0.005ms).
 */
function drawFacilityVectorGlyph(
  ctx: CanvasRenderingContext2D,
  kind: MapFacilityKind,
  cx: number,
  cy: number,
  s: number,
  st: FacilityPalette
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = st.fg;
  ctx.strokeStyle = st.fg;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const lw = Math.max(1, s * 0.28);
  ctx.lineWidth = lw;

  switch (kind) {
    case 'bank': {
      // Crisp vector '$' coin glyph (zero font rasterization)
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.92);
      ctx.lineTo(0, s * 0.92);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(s * 0.48, -s * 0.45);
      ctx.quadraticCurveTo(s * 0.35, -s * 0.72, 0, -s * 0.68);
      ctx.quadraticCurveTo(-s * 0.5, -s * 0.65, -s * 0.46, -s * 0.25);
      ctx.quadraticCurveTo(-s * 0.42, 0, 0, s * 0.04);
      ctx.quadraticCurveTo(s * 0.5, s * 0.08, s * 0.46, s * 0.42);
      ctx.quadraticCurveTo(s * 0.42, s * 0.72, 0, s * 0.68);
      ctx.quadraticCurveTo(-s * 0.38, s * 0.66, -s * 0.48, s * 0.42);
      ctx.stroke();
      break;
    }
    case 'ge': {
      // Balance scales
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.72);
      ctx.lineTo(0, s * 0.72);
      ctx.moveTo(-s * 0.42, s * 0.72);
      ctx.lineTo(s * 0.42, s * 0.72);
      ctx.moveTo(-s * 0.72, -s * 0.36);
      ctx.lineTo(s * 0.72, -s * 0.36);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-s * 0.62, s * 0.16, s * 0.26, 0, Math.PI);
      ctx.arc(s * 0.62, s * 0.16, s * 0.26, 0, Math.PI);
      ctx.fill();
      break;
    }
    case 'altar': {
      // Classic cathedral cross
      const t = Math.max(1.2, s * 0.42);
      ctx.fillRect(-t * 0.5, -s * 0.85, t, s * 1.7);
      ctx.fillRect(-s * 0.68, -s * 0.32, s * 1.36, t);
      break;
    }
    case 'furnace':
    case 'cooking': {
      // Pure vector double-layered flame
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.92);
      ctx.quadraticCurveTo(s * 0.72, -s * 0.12, s * 0.52, s * 0.52);
      ctx.quadraticCurveTo(0, s * 0.98, -s * 0.52, s * 0.52);
      ctx.quadraticCurveTo(-s * 0.72, -s * 0.12, 0, -s * 0.92);
      ctx.closePath();
      ctx.fill();
      if (st.accent) {
        ctx.fillStyle = st.accent;
        ctx.beginPath();
        ctx.moveTo(0, -s * 0.25);
        ctx.quadraticCurveTo(s * 0.28, s * 0.18, 0, s * 0.56);
        ctx.quadraticCurveTo(-s * 0.28, s * 0.18, 0, -s * 0.25);
        ctx.fill();
      }
      break;
    }
    case 'anvil': {
      // Blacksmith anvil silhouette
      ctx.beginPath();
      ctx.moveTo(-s * 0.88, -s * 0.36);
      ctx.lineTo(s * 0.72, -s * 0.36);
      ctx.lineTo(s * 0.72, -s * 0.02);
      ctx.lineTo(s * 0.36, s * 0.16);
      ctx.lineTo(s * 0.58, s * 0.64);
      ctx.lineTo(-s * 0.58, s * 0.64);
      ctx.lineTo(-s * 0.36, s * 0.16);
      ctx.lineTo(-s * 0.54, -s * 0.04);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'mining': {
      // Pickaxe handle + curved head
      ctx.strokeStyle = st.accent ?? st.fg;
      ctx.beginPath();
      ctx.moveTo(-s * 0.68, s * 0.68);
      ctx.lineTo(s * 0.38, -s * 0.38);
      ctx.stroke();
      ctx.strokeStyle = st.fg;
      ctx.lineWidth = Math.max(1.2, s * 0.34);
      ctx.beginPath();
      ctx.arc(s * 0.18, -s * 0.18, s * 0.62, -Math.PI * 0.85, Math.PI * 0.12);
      ctx.stroke();
      break;
    }
    case 'fishing': {
      // Crisp fish silhouette
      ctx.beginPath();
      ctx.ellipse(-s * 0.12, 0, s * 0.56, s * 0.36, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(s * 0.32, 0);
      ctx.lineTo(s * 0.82, -s * 0.42);
      ctx.lineTo(s * 0.82, s * 0.42);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'spinning': {
      // Spinning wheel + 4 spokes
      ctx.lineWidth = Math.max(1, s * 0.24);
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.72, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-s * 0.7, 0);
      ctx.lineTo(s * 0.7, 0);
      ctx.moveTo(0, -s * 0.7);
      ctx.lineTo(0, s * 0.7);
      ctx.stroke();
      break;
    }
    case 'pottery':
    case 'shop_general': {
      // Classic general-store / pottery pot silhouette
      ctx.fillRect(-s * 0.36, -s * 0.78, s * 0.72, s * 0.24);
      ctx.beginPath();
      ctx.ellipse(0, s * 0.14, s * 0.56, s * 0.58, 0, 0, Math.PI * 2);
      ctx.fill();
      if (kind === 'shop_general') {
        ctx.lineWidth = Math.max(1, s * 0.22);
        ctx.beginPath();
        ctx.arc(s * 0.48, s * 0.08, s * 0.26, -Math.PI * 0.5, Math.PI * 0.5);
        ctx.stroke();
      }
      break;
    }
    case 'windmill': {
      // 4 angled windmill sails
      ctx.lineWidth = Math.max(1.2, s * 0.3);
      ctx.beginPath();
      ctx.moveTo(-s * 0.68, -s * 0.68);
      ctx.lineTo(s * 0.68, s * 0.68);
      ctx.moveTo(s * 0.68, -s * 0.68);
      ctx.lineTo(-s * 0.68, s * 0.68);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.24, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'shop_sword': {
      // Crossed swords
      ctx.beginPath();
      ctx.moveTo(-s * 0.68, s * 0.68);
      ctx.lineTo(s * 0.68, -s * 0.68);
      ctx.moveTo(s * 0.68, s * 0.68);
      ctx.lineTo(-s * 0.68, -s * 0.68);
      ctx.stroke();
      ctx.fillStyle = st.accent ?? st.fg;
      ctx.fillRect(-s * 0.62, s * 0.26, s * 0.34, s * 0.22);
      ctx.fillRect(s * 0.28, s * 0.26, s * 0.34, s * 0.22);
      break;
    }
    case 'shop_shield': {
      // Heater shield
      ctx.beginPath();
      ctx.moveTo(-s * 0.62, -s * 0.72);
      ctx.lineTo(s * 0.62, -s * 0.72);
      ctx.lineTo(s * 0.56, s * 0.14);
      ctx.lineTo(0, s * 0.82);
      ctx.lineTo(-s * 0.56, s * 0.14);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'shop_magic': {
      // 4-point arcane star
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.88);
      ctx.lineTo(s * 0.26, -s * 0.26);
      ctx.lineTo(s * 0.88, 0);
      ctx.lineTo(s * 0.26, s * 0.26);
      ctx.lineTo(0, s * 0.88);
      ctx.lineTo(-s * 0.26, s * 0.26);
      ctx.lineTo(-s * 0.88, 0);
      ctx.lineTo(-s * 0.26, -s * 0.26);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'shop_archery': {
      // Bow + string + arrow
      ctx.beginPath();
      ctx.arc(-s * 0.18, 0, s * 0.72, -Math.PI * 0.42, Math.PI * 0.42);
      ctx.stroke();
      ctx.lineWidth = Math.max(0.8, s * 0.18);
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.68);
      ctx.lineTo(0, s * 0.68);
      ctx.moveTo(-s * 0.58, 0);
      ctx.lineTo(s * 0.78, 0);
      ctx.stroke();
      break;
    }
    case 'shop_gem': {
      // Cut diamond gem
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.82);
      ctx.lineTo(s * 0.68, 0);
      ctx.lineTo(0, s * 0.82);
      ctx.lineTo(-s * 0.68, 0);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'shop_pub': {
      // Frothy tavern mug
      ctx.fillRect(-s * 0.54, -s * 0.28, s * 0.82, s * 0.94);
      ctx.lineWidth = Math.max(1, s * 0.22);
      ctx.beginPath();
      ctx.arc(s * 0.34, s * 0.16, s * 0.28, -Math.PI * 0.5, Math.PI * 0.5);
      ctx.stroke();
      ctx.fillStyle = st.accent ?? '#FFFFFF';
      ctx.fillRect(-s * 0.58, -s * 0.62, s * 0.9, s * 0.36);
      break;
    }
    case 'hairdresser': {
      // Crossed scissor blades + handle loops
      ctx.beginPath();
      ctx.moveTo(-s * 0.46, s * 0.46);
      ctx.lineTo(s * 0.66, -s * 0.66);
      ctx.moveTo(s * 0.46, s * 0.46);
      ctx.lineTo(-s * 0.66, -s * 0.66);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-s * 0.52, s * 0.52, s * 0.24, 0, Math.PI * 2);
      ctx.arc(s * 0.52, s * 0.52, s * 0.24, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case 'makeover': {
      // Smiling face
      ctx.beginPath();
      ctx.arc(-s * 0.28, -s * 0.22, Math.max(0.8, s * 0.16), 0, Math.PI * 2);
      ctx.arc(s * 0.28, -s * 0.22, Math.max(0.8, s * 0.16), 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, s * 0.04, s * 0.46, 0.2, Math.PI - 0.2);
      ctx.stroke();
      break;
    }
    case 'tanner': {
      // Stretched leather hide pelt
      ctx.beginPath();
      ctx.moveTo(-s * 0.68, -s * 0.64);
      ctx.lineTo(0, -s * 0.42);
      ctx.lineTo(s * 0.68, -s * 0.64);
      ctx.lineTo(s * 0.44, 0);
      ctx.lineTo(s * 0.68, s * 0.64);
      ctx.lineTo(0, s * 0.42);
      ctx.lineTo(-s * 0.68, s * 0.64);
      ctx.lineTo(-s * 0.44, 0);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'agility': {
      // Lightning bolt
      ctx.beginPath();
      ctx.moveTo(s * 0.18, -s * 0.86);
      ctx.lineTo(-s * 0.52, s * 0.08);
      ctx.lineTo(0, s * 0.08);
      ctx.lineTo(-s * 0.18, s * 0.86);
      ctx.lineTo(s * 0.52, -s * 0.08);
      ctx.lineTo(0, -s * 0.08);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'dungeon': {
      // Bold vector '!' dungeon danger marker
      const w = Math.max(1.4, s * 0.44);
      ctx.fillRect(-w * 0.5, -s * 0.82, w, s * 1.02);
      ctx.fillRect(-w * 0.5, s * 0.42, w, w);
      break;
    }
    case 'ship': {
      // Maritime anchor
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.68);
      ctx.lineTo(0, s * 0.68);
      ctx.moveTo(-s * 0.46, -s * 0.34);
      ctx.lineTo(s * 0.46, -s * 0.34);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, s * 0.12, s * 0.58, 0.25, Math.PI - 0.25);
      ctx.stroke();
      break;
    }
    case 'canoe': {
      // Canoe hull + triangular sail
      ctx.beginPath();
      ctx.moveTo(-s * 0.12, -s * 0.78);
      ctx.lineTo(s * 0.56, s * 0.14);
      ctx.lineTo(-s * 0.12, s * 0.14);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = st.accent ?? st.fg;
      ctx.beginPath();
      ctx.moveTo(-s * 0.76, s * 0.32);
      ctx.lineTo(s * 0.76, s * 0.32);
      ctx.lineTo(s * 0.48, s * 0.72);
      ctx.lineTo(-s * 0.48, s * 0.72);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'rc_altar': {
      // Concentric mystic diamond rune
      ctx.lineWidth = Math.max(1, s * 0.24);
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.8);
      ctx.lineTo(s * 0.76, 0);
      ctx.lineTo(0, s * 0.8);
      ctx.lineTo(-s * 0.76, 0);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.24, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'water': {
      // Crisp water droplet
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.84);
      ctx.quadraticCurveTo(s * 0.68, s * 0.04, s * 0.48, s * 0.5);
      ctx.arc(0, s * 0.34, s * 0.48, 0.25, Math.PI - 0.25);
      ctx.quadraticCurveTo(-s * 0.68, s * 0.04, 0, -s * 0.84);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'quest':
    default: {
      // Classic 5-point Quest Star
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const rad = i % 2 === 0 ? s * 0.88 : s * 0.38;
        const ang = -Math.PI / 2 + (i * Math.PI) / 5;
        const px = Math.cos(ang) * rad;
        const py = Math.sin(ang) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      break;
    }
  }

  ctx.restore();
}

function getOrBuildFacilityBadge(kind: MapFacilityKind, radius: number): CachedFacilityBadge {
  // Quantize to 0.5px increments so cache stays tiny (~28 entries per radius tier)
  const qRadius = Math.max(3, Math.round(radius * 2) / 2);
  const cacheKey = `${kind}|${qRadius}`;
  const existing = FACILITY_BADGE_CACHE.get(cacheKey);
  if (existing) return existing;

  const st = FACILITY_PALETTE[kind] ?? FACILITY_PALETTE.shop_general;
  const half = Math.ceil(qRadius + 2);
  const size = half * 2;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;

  // Outer 1px black pixel rim
  ctx.fillStyle = '#000000';
  ctx.beginPath();
  ctx.arc(half, half, qRadius + 1, 0, Math.PI * 2);
  ctx.fill();

  // Bright inner OSRS ring
  ctx.fillStyle = st.ring;
  ctx.beginPath();
  ctx.arc(half, half, qRadius, 0, Math.PI * 2);
  ctx.fill();

  // Colored badge disc
  ctx.fillStyle = st.bg;
  ctx.beginPath();
  ctx.arc(half, half, Math.max(2, qRadius - 1.2), 0, Math.PI * 2);
  ctx.fill();

  // Crisp pure-vector glyph (ZERO Unicode emojis, ZERO fillText!)
  drawFacilityVectorGlyph(ctx, kind, half, half, Math.max(2.5, (qRadius - 1.4) * 0.85), st);

  const badge: CachedFacilityBadge = { canvas, half };
  FACILITY_BADGE_CACHE.set(cacheKey, badge);
  return badge;
}

/**
 * Draws a crisp circular white-rimmed facility icon on any 2D canvas (Minimap or World Map).
 * Uses a pre-rendered pure-vector offscreen badge cache (<0.005ms per blit, ZERO emoji fillText!).
 */
export function drawMapFacilityIcon(
  ctx: CanvasRenderingContext2D,
  kind: MapFacilityKind,
  x: number,
  y: number,
  radius = 7
): void {
  const badge = getOrBuildFacilityBadge(kind, radius);
  ctx.drawImage(badge.canvas, Math.round(x) - badge.half, Math.round(y) - badge.half);
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

function applyOutline1px(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const img = ctx.getImageData(0, 0, w, h);
  const src = img.data;
  const out = new Uint8ClampedArray(src);
  const isOpaque = (x: number, y: number): boolean => {
    if (x < 0 || y < 0 || x >= w || y >= h) return false;
    return src[(y * w + x) * 4 + 3] > 20;
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      if (src[idx + 3] > 20) continue;
      if (isOpaque(x - 1, y) || isOpaque(x + 1, y) || isOpaque(x, y - 1) || isOpaque(x, y + 1)) {
        out[idx] = 0;
        out[idx + 1] = 0;
        out[idx + 2] = 0;
        out[idx + 3] = 255;
      } else if (isOpaque(x - 1, y - 1)) {
        out[idx] = 0;
        out[idx + 1] = 0;
        out[idx + 2] = 0;
        out[idx + 3] = 90;
      }
    }
  }
  img.data.set(out);
  ctx.putImageData(img, 0, 0);
}

function drawFallbackBankNoteBg(ctx: CanvasRenderingContext2D): void {
  ctx.clearRect(0, 0, 36, 32);
  ctx.fillStyle = '#E0CFA6';
  ctx.beginPath();
  ctx.moveTo(6, 3);
  ctx.lineTo(32, 3);
  ctx.lineTo(29, 28);
  ctx.lineTo(3, 28);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#EFE2BE';
  ctx.fillRect(6, 4, 25, 2);

  ctx.fillStyle = '#B8A276';
  ctx.fillRect(4, 24, 25, 4);

  ctx.fillStyle = '#8A7654';
  ctx.fillRect(9, 10, 17, 1);
  ctx.fillRect(8, 15, 16, 1);
  ctx.fillRect(7, 20, 14, 1);

  applyOutline1px(ctx, 36, 32);
}

function drawFallbackItemCanvas(
  itemId: string,
  qty = 1,
  targetCanvas?: HTMLCanvasElement
): HTMLCanvasElement {
  const canvas = targetCanvas ?? document.createElement('canvas');
  canvas.width = 36;
  canvas.height = 32;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.clearRect(0, 0, 36, 32);
  ctx.imageSmoothingEnabled = false;

  const def: ItemDef | undefined = getItem(itemId);
  const baseColor =
    def?.colorHex ??
    (def?.metalTier ? METAL_TIER_COLORS[def.metalTier] : '#9A8C72');

  const id = itemId.toLowerCase();

  if (id === 'coins' || id.startsWith('coins_')) {
    const piles = qty >= 1000 ? 6 : qty >= 25 ? 4 : qty >= 4 ? 3 : qty >= 2 ? 2 : 1;
    for (let i = 0; i < piles; i++) {
      const cx = 12 + (i % 3) * 6;
      const cy = 22 - Math.floor(i / 3) * 6 - (i % 2) * 2;
      ctx.fillStyle = '#A87814';
      ctx.fillRect(cx - 4, cy, 9, 4);
      ctx.fillStyle = '#F5CE62';
      ctx.fillRect(cx - 4, cy - 3, 9, 4);
    }
  } else if (id.includes('scimitar')) {
    ctx.strokeStyle = baseColor;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(9, 25);
    ctx.quadraticCurveTo(18, 20, 27, 6);
    ctx.stroke();
    ctx.fillStyle = '#6E4A2A';
    ctx.fillRect(7, 23, 5, 5);
  } else if (id.includes('sword') || id.includes('dagger')) {
    ctx.strokeStyle = baseColor;
    ctx.lineWidth = id.includes('2h') ? 4 : id.includes('dagger') ? 2 : 3;
    ctx.beginPath();
    ctx.moveTo(9, 24);
    ctx.lineTo(27, 6);
    ctx.stroke();
    ctx.strokeStyle = '#7A542E';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(10, 19);
    ctx.lineTo(16, 25);
    ctx.stroke();
  } else if (id.includes('axe') || id.includes('pickaxe')) {
    ctx.strokeStyle = '#6E4B2A';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(8, 26);
    ctx.lineTo(25, 9);
    ctx.stroke();
    ctx.fillStyle = baseColor;
    if (id.includes('pickaxe')) {
      ctx.fillRect(17, 5, 11, 4);
      ctx.fillRect(24, 8, 4, 9);
    } else {
      ctx.fillRect(19, 6, 9, 9);
    }
  } else if (id.includes('bow')) {
    ctx.strokeStyle = '#825B32';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(16, 16, 11, -1.2, 1.2);
    ctx.stroke();
    ctx.strokeStyle = '#DCD6C4';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(20, 6);
    ctx.lineTo(20, 26);
    ctx.stroke();
  } else if (id.includes('staff')) {
    ctx.strokeStyle = '#6B4828';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(9, 27);
    ctx.lineTo(25, 7);
    ctx.stroke();
    ctx.fillStyle = baseColor;
    ctx.fillRect(22, 4, 6, 6);
  } else if (id.includes('shield')) {
    ctx.fillStyle = baseColor;
    ctx.beginPath();
    ctx.moveTo(10, 5);
    ctx.lineTo(26, 5);
    ctx.lineTo(25, 19);
    ctx.lineTo(18, 28);
    ctx.lineTo(11, 19);
    ctx.closePath();
    ctx.fill();
  } else if (id.includes('helm') || id.includes('hat') || id.includes('cowl')) {
    ctx.fillStyle = baseColor;
    ctx.fillRect(10, 7, 16, 17);
    ctx.fillStyle = '#181818';
    ctx.fillRect(12, 15, 12, 3);
  } else if (id.includes('body') || id.includes('mail') || id.includes('robe_top')) {
    ctx.fillStyle = baseColor;
    ctx.fillRect(7, 6, 22, 7);
    ctx.fillRect(11, 11, 14, 15);
  } else if (id.includes('legs') || id.includes('skirt') || id.includes('chaps')) {
    ctx.fillStyle = baseColor;
    ctx.fillRect(10, 6, 16, 7);
    ctx.fillRect(10, 12, 6, 14);
    ctx.fillRect(20, 12, 6, 14);
  } else if (id.includes('rune') && !id.includes('rune_')) {
    ctx.fillStyle = '#B8B4A8';
    ctx.beginPath();
    ctx.arc(18, 16, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = baseColor;
    ctx.fillRect(14, 12, 8, 8);
  } else if (id.includes('bar')) {
    ctx.fillStyle = baseColor;
    ctx.beginPath();
    ctx.moveTo(8, 22);
    ctx.lineTo(13, 11);
    ctx.lineTo(28, 11);
    ctx.lineTo(23, 22);
    ctx.closePath();
    ctx.fill();
  } else if (id.includes('logs')) {
    ctx.fillStyle = baseColor;
    ctx.fillRect(7, 15, 22, 8);
    ctx.fillStyle = '#BFA373';
    ctx.fillRect(25, 16, 4, 6);
  } else if (id.includes('ore') || id.includes('coal') || id.includes('clay')) {
    ctx.fillStyle = '#6A6862';
    ctx.beginPath();
    ctx.moveTo(9, 23);
    ctx.lineTo(12, 10);
    ctx.lineTo(23, 9);
    ctx.lineTo(27, 21);
    ctx.lineTo(18, 26);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = baseColor;
    ctx.fillRect(14, 13, 4, 4);
    ctx.fillRect(19, 17, 4, 4);
  } else if (id.includes('potion')) {
    ctx.fillStyle = '#C8DCE4';
    ctx.fillRect(15, 6, 6, 5);
    ctx.fillStyle = baseColor;
    ctx.fillRect(11, 11, 14, 15);
  } else if (def?.healAmount || id.startsWith('raw_') || id.includes('burnt_')) {
    ctx.fillStyle = baseColor;
    ctx.beginPath();
    ctx.ellipse(18, 16, 11, 7, -0.25, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = baseColor;
    ctx.fillRect(10, 8, 16, 16);
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(11, 9, 14, 4);
  }

  applyOutline1px(ctx, 36, 32);
  return canvas;
}

function drawFallbackUiCanvas(key: string, targetCanvas?: HTMLCanvasElement): HTMLCanvasElement {
  const canvas = targetCanvas ?? document.createElement('canvas');
  if (canvas.width !== 28 || canvas.height !== 28) {
    canvas.width = 28;
    canvas.height = 28;
  }
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.clearRect(0, 0, 28, 28);
  ctx.imageSmoothingEnabled = false;

  const drawDiamond = (color: string, inner?: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(14, 3);
    ctx.lineTo(24, 14);
    ctx.lineTo(14, 25);
    ctx.lineTo(4, 14);
    ctx.closePath();
    ctx.fill();
    if (inner) {
      ctx.fillStyle = inner;
      ctx.fillRect(11, 11, 6, 6);
    }
  };

  if (key === 'tab_combat' || key === 'orb_spec' || key === 'skill_attack') {
    ctx.strokeStyle = '#CFD8E0';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(6, 22);
    ctx.lineTo(22, 6);
    ctx.moveTo(22, 22);
    ctx.lineTo(6, 6);
    ctx.stroke();
    ctx.fillStyle = '#D9A426';
    ctx.fillRect(6, 18, 5, 5);
    ctx.fillRect(17, 18, 5, 5);
  } else if (key === 'tab_skills') {
    ctx.fillStyle = '#38B838'; ctx.fillRect(5, 14, 5, 10);
    ctx.fillStyle = '#E8C828'; ctx.fillRect(12, 9, 5, 15);
    ctx.fillStyle = '#D83428'; ctx.fillRect(19, 5, 5, 19);
  } else if (key === 'tab_quests') {
    drawDiamond('#2D6CE0', '#88C4FF');
  } else if (key === 'tab_inventory') {
    ctx.fillStyle = '#7A522C'; ctx.fillRect(6, 8, 16, 15);
    ctx.fillStyle = '#A37040'; ctx.fillRect(8, 5, 12, 5);
    ctx.fillStyle = '#D9A426'; ctx.fillRect(12, 13, 4, 4);
  } else if (key === 'tab_equipment') {
    ctx.fillStyle = '#9EA8B4';
    ctx.fillRect(10, 4, 8, 6);
    ctx.fillRect(6, 10, 16, 13);
  } else if (key === 'tab_prayer' || key === 'orb_prayer' || key === 'skill_prayer') {
    drawDiamond('#8AEFFF', '#FFFFFF');
  } else if (key === 'tab_magic' || key === 'skill_magic') {
    ctx.fillStyle = '#2452B0';
    ctx.beginPath();
    ctx.moveTo(14, 3); ctx.lineTo(24, 22); ctx.lineTo(4, 22); ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#FFE048'; ctx.fillRect(12, 12, 4, 4);
  } else if (key === 'tab_clan') {
    ctx.fillStyle = '#E8C828'; ctx.fillRect(5, 8, 9, 9);
    ctx.fillStyle = '#40B840'; ctx.fillRect(14, 11, 9, 9);
  } else if (key === 'tab_friends') {
    ctx.fillStyle = '#F0D030';
    ctx.beginPath(); ctx.arc(14, 14, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#000'; ctx.fillRect(10, 11, 2, 2); ctx.fillRect(16, 11, 2, 2);
    ctx.fillRect(10, 16, 8, 2);
  } else if (key === 'tab_account') {
    ctx.fillStyle = '#D9A426';
    ctx.fillRect(5, 12, 18, 9);
    ctx.fillRect(6, 7, 4, 6); ctx.fillRect(12, 5, 4, 8); ctx.fillRect(18, 7, 4, 6);
  } else if (key === 'tab_logout') {
    ctx.fillStyle = '#B82424'; ctx.fillRect(7, 4, 14, 20);
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(12, 12, 8, 4);
  } else if (key === 'tab_settings') {
    ctx.strokeStyle = '#B8C0C8'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(6, 22); ctx.lineTo(22, 6); ctx.stroke();
    ctx.fillStyle = '#D8E0E8'; ctx.fillRect(18, 4, 6, 6); ctx.fillRect(4, 18, 6, 6);
  } else if (key === 'tab_emotes') {
    ctx.fillStyle = '#F2E8D0';
    ctx.fillRect(12, 4, 4, 4);
    ctx.fillRect(11, 9, 6, 8);
    ctx.fillRect(7, 10, 4, 3); ctx.fillRect(17, 10, 4, 3);
    ctx.fillRect(10, 17, 3, 7); ctx.fillRect(15, 17, 3, 7);
  } else if (key === 'tab_music') {
    ctx.fillStyle = '#E8C848';
    ctx.fillRect(10, 6, 12, 3);
    ctx.fillRect(10, 6, 2, 14);
    ctx.fillRect(20, 6, 2, 12);
    ctx.fillRect(6, 18, 6, 5);
    ctx.fillRect(16, 16, 6, 5);
  } else if (key === 'orb_hp' || key === 'skill_hitpoints') {
    ctx.fillStyle = '#E02424';
    ctx.fillRect(6, 8, 7, 7); ctx.fillRect(15, 8, 7, 7);
    ctx.fillRect(8, 14, 12, 5); ctx.fillRect(11, 19, 6, 4);
  } else if (key === 'orb_run') {
    ctx.fillStyle = '#E8C838';
    ctx.fillRect(10, 6, 7, 12);
    ctx.fillRect(8, 16, 14, 5);
  } else if (key === 'orb_xp') {
    ctx.fillStyle = '#383028'; ctx.fillRect(3, 3, 22, 22);
    ctx.strokeStyle = '#66E866'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(6, 9); ctx.lineTo(13, 19); ctx.moveTo(13, 9); ctx.lineTo(6, 19);
    ctx.moveTo(16, 19); ctx.lineTo(16, 9); ctx.lineTo(21, 9); ctx.lineTo(21, 14); ctx.lineTo(16, 14);
    ctx.stroke();
  } else if (key === 'orb_worldmap') {
    ctx.fillStyle = '#2474C4';
    ctx.beginPath(); ctx.arc(14, 14, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3AA644'; ctx.fillRect(8, 9, 7, 6); ctx.fillRect(14, 15, 7, 5);
  } else if (key === 'status_multicombat') {
    ctx.strokeStyle = '#E0C068';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(5, 22); ctx.lineTo(22, 5);
    ctx.moveTo(23, 22); ctx.lineTo(6, 5);
    ctx.stroke();
    ctx.fillStyle = '#D83428';
    ctx.fillRect(5, 19, 5, 4);
    ctx.fillRect(18, 19, 5, 4);
  } else if (key === 'status_pk_skull') {
    ctx.fillStyle = '#F2EFE6';
    ctx.beginPath(); ctx.arc(14, 12, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(10, 17, 8, 6);
    ctx.fillStyle = '#14110D';
    ctx.fillRect(9, 10, 3, 3);
    ctx.fillRect(16, 10, 3, 3);
    ctx.fillRect(13, 14, 2, 2);
    ctx.fillRect(11, 20, 1, 3); ctx.fillRect(14, 20, 1, 3); ctx.fillRect(16, 20, 1, 3);
  } else if (key === 'btn_equip_stats') {
    ctx.fillStyle = '#9EA8B4'; ctx.fillRect(4, 12, 9, 10);
    ctx.fillStyle = '#E8E0C8'; ctx.fillRect(14, 6, 10, 14);
    ctx.fillStyle = '#7A5428'; ctx.fillRect(18, 6, 2, 14); ctx.fillRect(14, 12, 10, 2);
  } else if (key === 'btn_price_checker') {
    ctx.fillStyle = '#8A6030';
    ctx.beginPath(); ctx.arc(14, 16, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(10, 5, 8, 5);
    ctx.strokeStyle = '#FFE040'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(14, 10); ctx.lineTo(14, 22); ctx.stroke();
    ctx.beginPath(); ctx.arc(14, 14, 2.5, Math.PI * 0.5, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(14, 18, 2.5, -Math.PI * 0.5, Math.PI); ctx.stroke();
  } else if (key === 'btn_kept_on_death') {
    ctx.fillStyle = '#7A522C'; ctx.fillRect(5, 8, 18, 15);
    ctx.fillStyle = '#F0ECE0'; ctx.beginPath(); ctx.arc(14, 14, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#000'; ctx.fillRect(11, 13, 2, 2); ctx.fillRect(15, 13, 2, 2);
  } else if (key === 'btn_bank_placeholder') {
    ctx.strokeStyle = '#E0B030'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(14, 10, 5, Math.PI, 0); ctx.stroke();
    ctx.fillStyle = '#D99E20'; ctx.fillRect(7, 11, 14, 12);
    ctx.fillStyle = '#1A120A'; ctx.fillRect(13, 15, 2, 5);
  } else if (key === 'btn_bank_worn') {
    ctx.fillStyle = '#B8C0CC';
    ctx.fillRect(11, 4, 6, 5); ctx.fillRect(5, 10, 18, 4); ctx.fillRect(9, 10, 10, 10);
    ctx.fillRect(9, 20, 4, 5); ctx.fillRect(15, 20, 4, 5);
  } else if (key.startsWith('equip_slot_')) {
    const slot = key.slice('equip_slot_'.length);
    ctx.fillStyle = '#2B241C';
    ctx.strokeStyle = '#1A1510';
    ctx.lineWidth = 1.6;
    if (slot === 'head') {
      ctx.beginPath(); ctx.arc(14, 13, 7, Math.PI, 0); ctx.lineTo(21, 21); ctx.lineTo(7, 21); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (slot === 'cape') {
      ctx.beginPath(); ctx.moveTo(10, 5); ctx.lineTo(18, 5); ctx.lineTo(22, 23); ctx.lineTo(6, 23); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (slot === 'neck') {
      ctx.beginPath(); ctx.arc(14, 12, 6, 0.2, Math.PI - 0.2); ctx.stroke();
      ctx.beginPath(); ctx.arc(14, 20, 3, 0, Math.PI * 2); ctx.fill();
    } else if (slot === 'ammo') {
      for (let k = -1; k <= 1; k++) {
        ctx.beginPath(); ctx.moveTo(8 + k * 4, 21 + k * 2); ctx.lineTo(19 + k * 4, 8 + k * 2); ctx.stroke();
      }
    } else if (slot === 'weapon') {
      ctx.beginPath(); ctx.moveTo(7, 21); ctx.lineTo(21, 7); ctx.moveTo(9, 15); ctx.lineTo(15, 21); ctx.stroke();
    } else if (slot === 'body') {
      ctx.fillRect(6, 7, 16, 6); ctx.fillRect(9, 11, 10, 11); ctx.strokeRect(9, 11, 10, 11);
    } else if (slot === 'shield') {
      ctx.beginPath(); ctx.moveTo(7, 6); ctx.lineTo(21, 6); ctx.lineTo(20, 16); ctx.lineTo(14, 23); ctx.lineTo(8, 16); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (slot === 'legs') {
      ctx.fillRect(8, 6, 12, 5); ctx.fillRect(8, 11, 5, 12); ctx.fillRect(15, 11, 5, 12);
    } else if (slot === 'hands') {
      ctx.fillRect(5, 10, 8, 9); ctx.fillRect(15, 12, 8, 9);
    } else if (slot === 'feet') {
      ctx.fillRect(7, 8, 5, 13); ctx.fillRect(16, 8, 5, 13); ctx.fillRect(6, 18, 7, 4); ctx.fillRect(15, 18, 7, 4);
    } else if (slot === 'ring') {
      ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(14, 15, 6, 0, Math.PI * 2); ctx.stroke();
      ctx.fillRect(12, 7, 4, 4);
    }
    return canvas; // intentionally soft recessed silhouette, no dark outline needed
  } else if (key === 'prayer_eagle_eye') {
    ctx.fillStyle = '#E8C838';
    ctx.beginPath(); ctx.ellipse(14, 14, 10, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2B7A2B'; ctx.beginPath(); ctx.arc(14, 14, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#000'; ctx.fillRect(13, 13, 2, 2);
  } else if (key === 'prayer_mystic_might') {
    ctx.fillStyle = '#A832D8';
    ctx.beginPath(); ctx.moveTo(14, 4); ctx.lineTo(23, 22); ctx.lineTo(5, 22); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#FFE848'; ctx.fillRect(12, 13, 4, 4);
  } else if (key.startsWith('spell_')) {
    const s = key.slice(6);
    if (s.includes('fire_blast')) { drawDiamond('#FF3C14', '#FFE840'); }
    else if (s.includes('earth_blast')) { drawDiamond('#7A5628', '#50C838'); }
    else if (s.includes('water_blast')) { drawDiamond('#1C78E8', '#9CE4FF'); }
    else if (s.includes('wind_blast')) { drawDiamond('#D8E8F8', '#FFFFFF'); }
    else if (s.includes('telekinetic') || s.includes('telegrab')) { drawDiamond('#CC40B8', '#FFE468'); }
    else if (s.includes('tele_block')) { drawDiamond('#6E1888', '#FF4466'); }
    else if (s.includes('snare')) { drawDiamond('#289838', '#C8FF88'); }
    else if (s.includes('curse')) { drawDiamond('#7C24A8', '#FF68CC'); }
    else if (s.includes('bones_to_bananas')) { drawDiamond('#E8C830', '#FFF8C0'); }
    else if (s.includes('enchant_lvl1') || s.includes('lvl1_enchant')) { drawDiamond('#246CE8', '#A0D4FF'); }
    else if (s.includes('enchant_lvl2') || s.includes('lvl2_enchant')) { drawDiamond('#1CA844', '#A8FFB8'); }
    else if (s.includes('enchant_lvl3') || s.includes('lvl3_enchant')) { drawDiamond('#D82424', '#FFA0A0'); }
    else if (s.includes('enchant_lvl4') || s.includes('lvl4_enchant')) { drawDiamond('#DCE8F4', '#FFFFFF'); }
    else { drawDiamond('#4C84E8', '#DCEEFF'); }
  } else if (key.startsWith('prayer_')) {
    drawDiamond('#C8B468', '#FFF2B8');
  } else {
    // Skill fallback colored badge (pure vector diamond, zero font rasterization)
    let hash = 0;
    for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) | 0;
    const hue = Math.abs(hash) % 360;
    drawDiamond(`hsl(${hue}, 48%, 48%)`, `hsl(${hue}, 62%, 72%)`);
  }

  // Crisp subtle border without GPU->CPU getImageData readback stall
  ctx.strokeStyle = '#0e0c09';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, 27, 27);
  return canvas;
}

class OsrsSpriteAtlas {
  private itemsImg: HTMLImageElement | null = null;
  private itemsMeta: AtlasMetadata | null = null;
  private uiImg: HTMLImageElement | null = null;
  private uiMeta: AtlasMetadata | null = null;

  // Persistent CPU-backed scratch canvases (willReadFrequently: true eliminates GPU->CPU readback stalls on toDataURL!)
  private itemScratchCanvas: HTMLCanvasElement | null = null;
  private itemScratchCtx: CanvasRenderingContext2D | null = null;
  private noteScratchCanvas: HTMLCanvasElement | null = null;
  private noteScratchCtx: CanvasRenderingContext2D | null = null;
  private uiScratchCanvas: HTMLCanvasElement | null = null;
  private uiScratchCtx: CanvasRenderingContext2D | null = null;

  private itemUrlCache = new Map<string, string>();
  private uiUrlCache = new Map<string, string>();
  private readyListeners = new Set<() => void>();
  private loadingStarted = false;
  private loaded = false;

  load(): void {
    if (this.loadingStarted) return;
    this.loadingStarted = true;

    const loadItems = Promise.all([
      fetch('/assets/icons/items_atlas.json').then((r) => (r.ok ? r.json() : null)),
      loadImage('/assets/icons/items_atlas.png'),
    ])
      .then(([meta, img]) => {
        if (meta && img) {
          this.itemsMeta = meta as AtlasMetadata;
          this.itemsImg = img;
          this.itemUrlCache.clear();
        }
      })
      .catch(() => {
        // Fallback procedural icons stay active seamlessly
      });

    const loadUi = Promise.all([
      fetch('/assets/icons/ui_atlas.json').then((r) => (r.ok ? r.json() : null)),
      loadImage('/assets/icons/ui_atlas.png'),
    ])
      .then(([meta, img]) => {
        if (meta && img) {
          this.uiMeta = meta as AtlasMetadata;
          this.uiImg = img;
          this.uiUrlCache.clear();
        }
      })
      .catch(() => {
        // Fallback procedural icons stay active seamlessly
      });

    Promise.all([loadItems, loadUi]).finally(() => {
      this.loaded = true;
      for (const fn of this.readyListeners) {
        try {
          fn();
        } catch {
          // ignore listener error
        }
      }
    });
  }

  onReady(listener: () => void): () => void {
    this.readyListeners.add(listener);
    if (this.loaded) {
      queueMicrotask(listener);
    }
    return () => {
      this.readyListeners.delete(listener);
    };
  }

  private resolveCoinKey(qty: number): string {
    for (const threshold of COIN_THRESHOLDS) {
      if (qty >= threshold) {
        const key = `coins_${threshold}`;
        if (this.itemsMeta?.frames[key]) return key;
      }
    }
    return 'coins';
  }

  private getItemScratch(): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
    if (!this.itemScratchCanvas || !this.itemScratchCtx) {
      this.itemScratchCanvas = document.createElement('canvas');
      this.itemScratchCanvas.width = 36;
      this.itemScratchCanvas.height = 32;
      this.itemScratchCtx = this.itemScratchCanvas.getContext('2d', { willReadFrequently: true })!;
      this.itemScratchCtx.imageSmoothingEnabled = false;
    }
    return { canvas: this.itemScratchCanvas, ctx: this.itemScratchCtx };
  }

  private getNoteScratch(): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
    if (!this.noteScratchCanvas || !this.noteScratchCtx) {
      this.noteScratchCanvas = document.createElement('canvas');
      this.noteScratchCanvas.width = 36;
      this.noteScratchCanvas.height = 32;
      this.noteScratchCtx = this.noteScratchCanvas.getContext('2d', { willReadFrequently: true })!;
      this.noteScratchCtx.imageSmoothingEnabled = false;
    }
    return { canvas: this.noteScratchCanvas, ctx: this.noteScratchCtx };
  }

  private getUiScratch(w: number, h: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
    if (!this.uiScratchCanvas || !this.uiScratchCtx) {
      this.uiScratchCanvas = document.createElement('canvas');
      this.uiScratchCanvas.width = w;
      this.uiScratchCanvas.height = h;
      this.uiScratchCtx = this.uiScratchCanvas.getContext('2d', { willReadFrequently: true })!;
      this.uiScratchCtx.imageSmoothingEnabled = false;
    } else if (this.uiScratchCanvas.width !== w || this.uiScratchCanvas.height !== h) {
      this.uiScratchCanvas.width = w;
      this.uiScratchCanvas.height = h;
      this.uiScratchCtx.imageSmoothingEnabled = false;
    }
    return { canvas: this.uiScratchCanvas, ctx: this.uiScratchCtx };
  }

  private extractItemCanvas(itemId: string, qty: number): HTMLCanvasElement {
    const { canvas, ctx } = this.getItemScratch();
    const key = itemId === 'coins' ? this.resolveCoinKey(qty) : itemId;
    const frame = this.itemsMeta?.frames[key] ?? this.itemsMeta?.frames[itemId];
    if (this.itemsImg && frame) {
      ctx.clearRect(0, 0, 36, 32);
      ctx.drawImage(this.itemsImg, frame.x, frame.y, frame.w, frame.h, 0, 0, 36, 32);
      return canvas;
    }
    return drawFallbackItemCanvas(itemId, qty, canvas);
  }

  /**
   * Returns a crisp 36x32 pixel data URL for any itemId.
   * When `noted === true`, composites the item at 72% (26x23) centered onto `bank_note_bg` parchment!
   */
  getItemIconUrl(itemId: string, opts?: { qty?: number; noted?: boolean }): string {
    const qty = opts?.qty ?? 1;
    const noted = !!opts?.noted;
    const coinTier = itemId === 'coins' ? this.resolveCoinKey(qty) : itemId;
    const cacheKey = `${coinTier}|${noted ? 'N' : 'I'}|${this.itemsImg ? 'A' : 'F'}`;
    const existing = this.itemUrlCache.get(cacheKey);
    if (existing) return existing;

    const itemCanvas = this.extractItemCanvas(itemId, qty);
    let finalCanvas = itemCanvas;

    if (noted) {
      const { canvas: noteCanvas, ctx } = this.getNoteScratch();
      ctx.clearRect(0, 0, 36, 32);

      const noteKey = this.itemsMeta?.bankNoteTemplate ?? 'bank_note_bg';
      const bgFrame = this.itemsMeta?.frames[noteKey];
      if (this.itemsImg && bgFrame) {
        ctx.drawImage(this.itemsImg, bgFrame.x, bgFrame.y, bgFrame.w, bgFrame.h, 0, 0, 36, 32);
      } else {
        drawFallbackBankNoteBg(ctx);
      }

      // Composite item scaled to 72% (26x23) centered on the parchment note
      ctx.drawImage(itemCanvas, 0, 0, 36, 32, 5, 4, 26, 23);
      finalCanvas = noteCanvas;
    }

    const url = finalCanvas.toDataURL('image/png');
    this.itemUrlCache.set(cacheKey, url);
    return url;
  }

  /**
   * Returns a crisp 28x28 pixel data URL for any UI atlas sprite:
   * - skill_<skillId>, prayer_<prayerId>, spell_<spellId>, tab_<tabId>, orb_*
   */
  getUiIconUrl(key: string): string {
    const cacheKey = `${key}|${this.uiImg ? 'A' : 'F'}`;
    const existing = this.uiUrlCache.get(cacheKey);
    if (existing) return existing;

    const frame = this.uiMeta?.frames[key];
    let canvas: HTMLCanvasElement;
    if (this.uiImg && frame) {
      const scratch = this.getUiScratch(frame.w, frame.h);
      scratch.ctx.clearRect(0, 0, frame.w, frame.h);
      scratch.ctx.drawImage(this.uiImg, frame.x, frame.y, frame.w, frame.h, 0, 0, frame.w, frame.h);
      canvas = scratch.canvas;
    } else {
      const scratch = this.getUiScratch(28, 28);
      canvas = drawFallbackUiCanvas(key, scratch.canvas);
    }

    const url = canvas.toDataURL('image/png');
    this.uiUrlCache.set(cacheKey, url);
    return url;
  }
}

export const spriteAtlas = new OsrsSpriteAtlas();
