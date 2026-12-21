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

const FACILITY_STYLE: Record<MapFacilityKind, { bg: string; fg: string; ring: string; glyph: string }> = {
  bank: { bg: '#E6B81A', fg: '#1A1200', ring: '#FFF6D0', glyph: '$' },
  ge: { bg: '#D49818', fg: '#1A1200', ring: '#FFE890', glyph: '⚖' },
  altar: { bg: '#E8ECEF', fg: '#1E3C78', ring: '#FFFFFF', glyph: '✚' },
  furnace: { bg: '#C84214', fg: '#FFE060', ring: '#FFD6B0', glyph: '♨' },
  anvil: { bg: '#58606A', fg: '#FFFFFF', ring: '#DCE4EC', glyph: '⚒' },
  mining: { bg: '#8B6F47', fg: '#FFFFFF', ring: '#E6D6B8', glyph: '⛏' },
  fishing: { bg: '#2B88D8', fg: '#FFFFFF', ring: '#C8EAFF', glyph: '≈' },
  cooking: { bg: '#A44820', fg: '#FFF0B0', ring: '#F4D8B0', glyph: '🔥' },
  spinning: { bg: '#7D5E3A', fg: '#FFF4D8', ring: '#E8D8B8', glyph: '☸' },
  pottery: { bg: '#9C5B36', fg: '#F8E6CC', ring: '#E8C8A8', glyph: '⚱' },
  windmill: { bg: '#C9A84C', fg: '#2C1E0A', ring: '#FFF4D0', glyph: '❖' },
  shop_general: { bg: '#9C6C34', fg: '#FFF2B8', ring: '#EED6A8', glyph: '🏺' },
  shop_sword: { bg: '#7A828C', fg: '#FFFFFF', ring: '#E0E6EC', glyph: '⚔' },
  shop_shield: { bg: '#5C6C84', fg: '#FFFFFF', ring: '#D8E2F0', glyph: '🛡' },
  shop_magic: { bg: '#3054B8', fg: '#FFE850', ring: '#B8D4FF', glyph: '✦' },
  shop_archery: { bg: '#387A2C', fg: '#FFF4C8', ring: '#C8F0BE', glyph: '🏹' },
  shop_gem: { bg: '#1E90A8', fg: '#FFFFFF', ring: '#B8F4FF', glyph: '◆' },
  shop_pub: { bg: '#965A1E', fg: '#FFE880', ring: '#F0D4A0', glyph: '🍺' },
  hairdresser: { bg: '#C83232', fg: '#FFFFFF', ring: '#FFD0D0', glyph: '✂' },
  makeover: { bg: '#8234A8', fg: '#FFE8FF', ring: '#E4B8FF', glyph: '☺' },
  tanner: { bg: '#7D542E', fg: '#F5E4C0', ring: '#E0C8A0', glyph: 'T' },
  agility: { bg: '#288C34', fg: '#FFFFFF', ring: '#C0F4C0', glyph: '⚡' },
  dungeon: { bg: '#B81C1C', fg: '#FFFF00', ring: '#FFD4D4', glyph: '!' },
  ship: { bg: '#34587A', fg: '#FFF4D0', ring: '#C8E0F4', glyph: '⚓' },
  canoe: { bg: '#6E4C24', fg: '#90E070', ring: '#E4D4B0', glyph: '⛵' },
  rc_altar: { bg: '#6C32B8', fg: '#E0C0FF', ring: '#DCC4FF', glyph: '◈' },
  water: { bg: '#2A7CD0', fg: '#FFFFFF', ring: '#B8E0FF', glyph: '💧' },
  quest: { bg: '#266CE0', fg: '#FFFFFF', ring: '#CBE2FF', glyph: '★' },
};

/**
 * Draws a crisp circular white-rimmed OSRS facility icon on any 2D canvas (Minimap or World Map).
 */
export function drawMapFacilityIcon(
  ctx: CanvasRenderingContext2D,
  kind: MapFacilityKind,
  x: number,
  y: number,
  radius = 7
): void {
  const st = FACILITY_STYLE[kind] ?? FACILITY_STYLE.shop_general;
  const rx = Math.round(x);
  const ry = Math.round(y);

  // Outer 1px black pixel rim
  ctx.fillStyle = '#000000';
  ctx.beginPath();
  ctx.arc(rx, ry, radius + 1, 0, Math.PI * 2);
  ctx.fill();

  // Bright inner OSRS ring
  ctx.fillStyle = st.ring;
  ctx.beginPath();
  ctx.arc(rx, ry, radius, 0, Math.PI * 2);
  ctx.fill();

  // Colored badge disc
  ctx.fillStyle = st.bg;
  ctx.beginPath();
  ctx.arc(rx, ry, Math.max(2, radius - 1.2), 0, Math.PI * 2);
  ctx.fill();

  // Crisp glyph
  ctx.fillStyle = st.fg;
  ctx.font = `bold ${Math.max(8, Math.round(radius * 1.35))}px monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(st.glyph, rx, ry + 0.5);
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

function drawFallbackItemCanvas(itemId: string, qty = 1): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 36;
  canvas.height = 32;
  const ctx = canvas.getContext('2d')!;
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

function drawFallbackUiCanvas(key: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 28;
  canvas.height = 28;
  const ctx = canvas.getContext('2d')!;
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
    ctx.fillStyle = '#66E866'; ctx.font = 'bold 11px monospace'; ctx.fillText('XP', 6, 18);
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
    ctx.fillStyle = '#FFE040'; ctx.font = 'bold 12px monospace'; ctx.fillText('$', 10, 20);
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
    // Skill fallback colored badge with 2-letter code
    let hash = 0;
    for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) | 0;
    const hue = Math.abs(hash) % 360;
    ctx.fillStyle = `hsl(${hue}, 48%, 48%)`;
    ctx.fillRect(4, 4, 20, 20);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 10px monospace';
    const label = key.replace(/^(skill_|prayer_|spell_|tab_)/, '').slice(0, 2).toUpperCase();
    ctx.fillText(label, 7, 18);
  }

  applyOutline1px(ctx, 28, 28);
  return canvas;
}

class OsrsSpriteAtlas {
  private itemsImg: HTMLImageElement | null = null;
  private itemsMeta: AtlasMetadata | null = null;
  private uiImg: HTMLImageElement | null = null;
  private uiMeta: AtlasMetadata | null = null;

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

  private extractItemCanvas(itemId: string, qty: number): HTMLCanvasElement {
    const key = itemId === 'coins' ? this.resolveCoinKey(qty) : itemId;
    const frame = this.itemsMeta?.frames[key] ?? this.itemsMeta?.frames[itemId];
    if (this.itemsImg && frame) {
      const c = document.createElement('canvas');
      c.width = 36;
      c.height = 32;
      const ctx = c.getContext('2d')!;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(this.itemsImg, frame.x, frame.y, frame.w, frame.h, 0, 0, 36, 32);
      return c;
    }
    return drawFallbackItemCanvas(itemId, qty);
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
      const noteCanvas = document.createElement('canvas');
      noteCanvas.width = 36;
      noteCanvas.height = 32;
      const ctx = noteCanvas.getContext('2d')!;
      ctx.imageSmoothingEnabled = false;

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
      canvas = document.createElement('canvas');
      canvas.width = frame.w;
      canvas.height = frame.h;
      const ctx = canvas.getContext('2d')!;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(this.uiImg, frame.x, frame.y, frame.w, frame.h, 0, 0, frame.w, frame.h);
    } else {
      canvas = drawFallbackUiCanvas(key);
    }

    const url = canvas.toDataURL('image/png');
    this.uiUrlCache.set(cacheKey, url);
    return url;
  }
}

export const spriteAtlas = new OsrsSpriteAtlas();
