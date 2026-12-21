// Authentic 2007 OSRS 23-Skill Registry, Exact XP Table (1-99), Combat Level, Skilling Roll & Energy Formulas

import { MAX_SKILL_LEVEL, MAX_XP } from './types.js';

// Authentic 2007 OSRS 3-column Skills Tab row-major order (23 skills + Total Level cell)
export const SKILL_IDS = [
  'attack',
  'hitpoints',
  'mining',
  'strength',
  'agility',
  'smithing',
  'defence',
  'herblore',
  'fishing',
  'ranged',
  'thieving',
  'cooking',
  'prayer',
  'crafting',
  'firemaking',
  'magic',
  'fletching',
  'woodcutting',
  'runecrafting',
  'slayer',
  'farming',
  'construction',
  'hunter',
] as const;

export type SkillId = (typeof SKILL_IDS)[number];

export interface SkillMeta {
  id: SkillId;
  index: number;
  name: string;
  shortName: string;
  playable: boolean;
}

export const SKILL_META: Record<SkillId, SkillMeta> = {
  attack: { id: 'attack', index: 0, name: 'Attack', shortName: 'Atk', playable: true },
  hitpoints: { id: 'hitpoints', index: 1, name: 'Hitpoints', shortName: 'HP', playable: true },
  mining: { id: 'mining', index: 2, name: 'Mining', shortName: 'Min', playable: true },
  strength: { id: 'strength', index: 3, name: 'Strength', shortName: 'Str', playable: true },
  agility: { id: 'agility', index: 4, name: 'Agility', shortName: 'Agi', playable: true },
  smithing: { id: 'smithing', index: 5, name: 'Smithing', shortName: 'Smi', playable: true },
  defence: { id: 'defence', index: 6, name: 'Defence', shortName: 'Def', playable: true },
  herblore: { id: 'herblore', index: 7, name: 'Herblore', shortName: 'Hrb', playable: true },
  fishing: { id: 'fishing', index: 8, name: 'Fishing', shortName: 'Fsh', playable: true },
  ranged: { id: 'ranged', index: 9, name: 'Ranged', shortName: 'Rng', playable: true },
  thieving: { id: 'thieving', index: 10, name: 'Thieving', shortName: 'Thv', playable: true },
  cooking: { id: 'cooking', index: 11, name: 'Cooking', shortName: 'Cok', playable: true },
  prayer: { id: 'prayer', index: 12, name: 'Prayer', shortName: 'Pry', playable: true },
  crafting: { id: 'crafting', index: 13, name: 'Crafting', shortName: 'Crf', playable: true },
  firemaking: { id: 'firemaking', index: 14, name: 'Firemaking', shortName: 'FM', playable: true },
  magic: { id: 'magic', index: 15, name: 'Magic', shortName: 'Mag', playable: true },
  fletching: { id: 'fletching', index: 16, name: 'Fletching', shortName: 'Flt', playable: true },
  woodcutting: { id: 'woodcutting', index: 17, name: 'Woodcutting', shortName: 'WC', playable: true },
  runecrafting: { id: 'runecrafting', index: 18, name: 'Runecraft', shortName: 'RC', playable: true },
  slayer: { id: 'slayer', index: 19, name: 'Slayer', shortName: 'Sly', playable: true },
  farming: { id: 'farming', index: 20, name: 'Farming', shortName: 'Frm', playable: false },
  construction: { id: 'construction', index: 21, name: 'Construction', shortName: 'Con', playable: false },
  hunter: { id: 'hunter', index: 22, name: 'Hunter', shortName: 'Hnt', playable: false },
};

export const SKILL_TO_INDEX: Record<SkillId, number> = Object.fromEntries(
  SKILL_IDS.map((id, i) => [id, i])
) as Record<SkillId, number>;

export function skillIdFromIndex(index: number): SkillId {
  return SKILL_IDS[index] ?? 'attack';
}

// Canonical OSRS XP Table (1..99): XP_TABLE[1] = 0, XP_TABLE[2] = 83, XP_TABLE[10] = 1154, XP_TABLE[99] = 13034431
export const XP_TABLE: readonly number[] = (() => {
  const table = new Array<number>(MAX_SKILL_LEVEL + 1).fill(0);
  let points = 0;
  for (let lvl = 1; lvl <= MAX_SKILL_LEVEL; lvl++) {
    table[lvl] = Math.floor(points / 4);
    points += Math.floor(lvl + 300 * Math.pow(2, lvl / 7));
  }
  return table;
})();

export function xpForLevel(level: number): number {
  const clamped = Math.max(1, Math.min(MAX_SKILL_LEVEL, Math.floor(level)));
  return XP_TABLE[clamped];
}

export function levelForXp(xp: number): number {
  const clamped = Math.max(0, Math.min(MAX_XP, xp));
  for (let lvl = MAX_SKILL_LEVEL; lvl >= 1; lvl--) {
    if (clamped >= XP_TABLE[lvl]) return lvl;
  }
  return 1;
}

export function xpToNextLevel(xp: number): number {
  const cur = levelForXp(xp);
  if (cur >= MAX_SKILL_LEVEL) return 0;
  return Math.max(0, XP_TABLE[cur + 1] - Math.floor(xp));
}

export interface SkillState {
  xpTenths: number; // Stored in tenths (10 = 1.0 XP) for exact fractional OSRS XP (1.33, 4.5, 6.25, 12.5)
  level: number; // Base level from XP (1..99)
  boostedLevel: number; // Current active level (modified by potions, prayers, drains, HP damage)
}

export type PlayerSkills = Record<SkillId, SkillState>;

export function createInitialSkills(): PlayerSkills {
  const skills = {} as PlayerSkills;
  for (const id of SKILL_IDS) {
    if (id === 'hitpoints') {
      skills[id] = { xpTenths: XP_TABLE[10] * 10, level: 10, boostedLevel: 10 };
    } else {
      skills[id] = { xpTenths: 0, level: 1, boostedLevel: 1 };
    }
  }
  return skills;
}

export interface CombatStatInputs {
  attack: number;
  strength: number;
  defence: number;
  hitpoints: number;
  prayer: number;
  ranged: number;
  magic: number;
}

/**
 * Exact authentic OSRS Combat Level formula:
 * Starts at level 3 (HP=10, all others=1); caps at 126 (all 99).
 */
export function combatLevel(stats: CombatStatInputs | PlayerSkills): number {
  const getLvl = (k: keyof CombatStatInputs): number => {
    const val = (stats as Record<string, number | SkillState>)[k];
    return typeof val === 'number' ? val : val.level;
  };
  const base =
    0.25 * (getLvl('defence') + getLvl('hitpoints') + Math.floor(getLvl('prayer') / 2));
  const melee = 0.325 * (getLvl('attack') + getLvl('strength'));
  const ranged = 0.325 * Math.floor(1.5 * getLvl('ranged'));
  const magic = 0.325 * Math.floor(1.5 * getLvl('magic'));
  return Math.floor(base + Math.max(melee, ranged, magic));
}

export function totalLevel(skills: PlayerSkills): number {
  let sum = 0;
  for (const id of SKILL_IDS) sum += skills[id].level;
  return sum;
}

export function totalXp(skills: PlayerSkills): number {
  let sum = 0;
  for (const id of SKILL_IDS) sum += Math.floor(skills[id].xpTenths / 10);
  return sum;
}

/**
 * Exact OSRS linear 256-slot skilling success probability roll:
 * P(success) = (1 + floor((low * (99 - level) + high * (level - 1)) / 98 + 0.5)) / 256
 */
export function osrsSkillingThreshold(level: number, low: number, high: number): number {
  const clamped = Math.max(1, Math.min(99, Math.floor(level)));
  return Math.floor((low * (99 - clamped) + high * (clamped - 1)) / 98 + 0.5);
}

export function osrsSkillingRoll(
  level: number,
  low: number,
  high: number,
  rng: () => number = Math.random
): boolean {
  const threshold = osrsSkillingThreshold(level, low, high);
  const roll = Math.floor(rng() * 256);
  return roll <= threshold;
}

export const rollSkillingSuccess = osrsSkillingRoll;

// === Authentic OSRS Combat Math Helpers ===

export function calcHitChance(attackRoll: number, defenceRoll: number): number {
  if (attackRoll <= 0) return 0;
  if (attackRoll > defenceRoll) {
    return 1 - (defenceRoll + 2) / (2 * (attackRoll + 1));
  }
  return attackRoll / (2 * (defenceRoll + 1));
}

export function calcMeleeOrRangedMaxHit(effectiveStr: number, strengthBonus: number): number {
  return Math.floor((effectiveStr * (strengthBonus + 64) + 320) / 640);
}

// === Authentic OSRS Run Energy Drain & Restore Formulas (0..10000 scale) ===

export function calcRunDrainPerTick(totalWeightKg: number, agilityLevel: number): number {
  const effWeight = Math.min(64, Math.max(0, totalWeightKg));
  const clampedAgi = Math.max(1, Math.min(99, agilityLevel));
  return Math.floor((60 + (67 * effWeight) / 64) * (1 - clampedAgi / 300));
}

export function calcRunRestorePerTick(agilityLevel: number): number {
  const clampedAgi = Math.max(1, Math.min(99, agilityLevel));
  return Math.floor(clampedAgi / 10) + 15;
}

export function calcRunecraftMultiplier(rcLevel: number): number {
  return 1 + Math.floor(Math.max(1, rcLevel) / 11);
}
