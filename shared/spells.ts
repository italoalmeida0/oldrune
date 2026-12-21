// Authentic 2007 OSRS Standard Spellbook (All 32 Complete F2P Spells Lvl 1-85!)

import { FALADOR_SPAWN, ItemStack, LUMBRIDGE_SPAWN, Plane, ProjectileKind, ProjectileKindCode, VARROCK_SPAWN } from './types.js';

export type SpellId =
  | 'home_teleport'
  | 'wind_strike'
  | 'confuse'
  | 'water_strike'
  | 'enchant_lvl1'
  | 'earth_strike'
  | 'weaken'
  | 'fire_strike'
  | 'bones_to_bananas'
  | 'wind_bolt'
  | 'curse'
  | 'bind'
  | 'low_alchemy'
  | 'water_bolt'
  | 'varrock_teleport'
  | 'enchant_lvl2'
  | 'earth_bolt'
  | 'lumbridge_teleport'
  | 'telekinetic_grab'
  | 'fire_bolt'
  | 'falador_teleport'
  | 'crumble_undead'
  | 'wind_blast'
  | 'superheat_item'
  | 'water_blast'
  | 'enchant_lvl3'
  | 'snare'
  | 'earth_blast'
  | 'high_alchemy'
  | 'enchant_lvl4'
  | 'fire_blast'
  | 'tele_block';

export type SpellKind =
  | 'combat'
  | 'curse'
  | 'bind'
  | 'teleport'
  | 'alchemy'
  | 'superheat'
  | 'enchant'
  | 'bones_to_bananas'
  | 'telegrab'
  | 'teleblock';

export interface RuneCost {
  itemId: string;
  qty: number;
}

export interface SpellDef {
  id: SpellId;
  name: string;
  level: number;
  runes: readonly RuneCost[];
  baseXp: number;
  maxHit: number;
  castTicks: number;
  kind: SpellKind;
  autocastable: boolean;
  undeadOnly?: boolean;
  projectileKind?: ProjectileKindCode;
  colorHex: string;
  teleportDest?: { x: number; z: number; plane: Plane };
  alchemyFactor?: number;
  curseStat?: 'attack' | 'strength' | 'defence';
  bindTicks?: number;
  enchantTier?: 1 | 2 | 3 | 4;
  description: string;
}

// Elemental staves supply infinite runes of their element
export const STAFF_INFINITE_RUNE: Record<string, string> = {
  staff_of_air: 'air_rune',
  staff_of_water: 'water_rune',
  staff_of_earth: 'earth_rune',
  staff_of_fire: 'fire_rune',
};

export const SPELLS: readonly SpellDef[] = [
  {
    id: 'home_teleport',
    name: 'Lumbridge Home Teleport',
    level: 1,
    runes: [],
    baseXp: 0,
    maxHit: 0,
    castTicks: 16,
    kind: 'teleport',
    autocastable: false,
    colorHex: '#66C8FF',
    teleportDest: { ...LUMBRIDGE_SPAWN },
    description: 'Channels a free teleport back to Lumbridge Courtyard.',
  },
  {
    id: 'wind_strike',
    name: 'Wind Strike',
    level: 1,
    runes: [
      { itemId: 'air_rune', qty: 1 },
      { itemId: 'mind_rune', qty: 1 },
    ],
    baseXp: 5.5,
    maxHit: 2,
    castTicks: 5,
    kind: 'combat',
    autocastable: true,
    projectileKind: ProjectileKind.WIND_STRIKE,
    colorHex: '#E8F0F8',
    description: 'A basic Air missile.',
  },
  {
    id: 'confuse',
    name: 'Confuse',
    level: 3,
    runes: [
      { itemId: 'water_rune', qty: 3 },
      { itemId: 'earth_rune', qty: 2 },
      { itemId: 'body_rune', qty: 1 },
    ],
    baseXp: 13.0,
    maxHit: 0,
    castTicks: 5,
    kind: 'curse',
    autocastable: false,
    projectileKind: ProjectileKind.CURSE,
    colorHex: '#9C52D4',
    curseStat: 'attack',
    description: "Reduces your target's Attack by 5%.",
  },
  {
    id: 'water_strike',
    name: 'Water Strike',
    level: 5,
    runes: [
      { itemId: 'water_rune', qty: 1 },
      { itemId: 'air_rune', qty: 1 },
      { itemId: 'mind_rune', qty: 1 },
    ],
    baseXp: 7.5,
    maxHit: 4,
    castTicks: 5,
    kind: 'combat',
    autocastable: true,
    projectileKind: ProjectileKind.WATER_STRIKE,
    colorHex: '#2E8BE6',
    description: 'A basic Water missile.',
  },
  {
    id: 'earth_strike',
    name: 'Earth Strike',
    level: 9,
    runes: [
      { itemId: 'earth_rune', qty: 2 },
      { itemId: 'air_rune', qty: 1 },
      { itemId: 'mind_rune', qty: 1 },
    ],
    baseXp: 9.5,
    maxHit: 6,
    castTicks: 5,
    kind: 'combat',
    autocastable: true,
    projectileKind: ProjectileKind.EARTH_STRIKE,
    colorHex: '#7A5934',
    description: 'A basic Earth missile.',
  },
  {
    id: 'weaken',
    name: 'Weaken',
    level: 11,
    runes: [
      { itemId: 'water_rune', qty: 3 },
      { itemId: 'earth_rune', qty: 2 },
      { itemId: 'body_rune', qty: 1 },
    ],
    baseXp: 21.0,
    maxHit: 0,
    castTicks: 5,
    kind: 'curse',
    autocastable: false,
    projectileKind: ProjectileKind.CURSE,
    colorHex: '#A63A7C',
    curseStat: 'strength',
    description: "Reduces your target's Strength by 5%.",
  },
  {
    id: 'fire_strike',
    name: 'Fire Strike',
    level: 13,
    runes: [
      { itemId: 'fire_rune', qty: 3 },
      { itemId: 'air_rune', qty: 2 },
      { itemId: 'mind_rune', qty: 1 },
    ],
    baseXp: 11.5,
    maxHit: 8,
    castTicks: 5,
    kind: 'combat',
    autocastable: true,
    projectileKind: ProjectileKind.FIRE_STRIKE,
    colorHex: '#F05A1E',
    description: 'A basic Fire missile.',
  },
  {
    id: 'wind_bolt',
    name: 'Wind Bolt',
    level: 17,
    runes: [
      { itemId: 'air_rune', qty: 2 },
      { itemId: 'chaos_rune', qty: 1 },
    ],
    baseXp: 13.5,
    maxHit: 9,
    castTicks: 5,
    kind: 'combat',
    autocastable: true,
    projectileKind: ProjectileKind.WIND_BOLT,
    colorHex: '#FFFFFF',
    description: 'A low-level Air missile.',
  },
  {
    id: 'bind',
    name: 'Bind',
    level: 20,
    runes: [
      { itemId: 'earth_rune', qty: 3 },
      { itemId: 'water_rune', qty: 3 },
      { itemId: 'nature_rune', qty: 2 },
    ],
    baseXp: 30.0,
    maxHit: 0,
    castTicks: 5,
    kind: 'bind',
    autocastable: false,
    projectileKind: ProjectileKind.BIND,
    colorHex: '#3AA64A',
    bindTicks: 8,
    description: 'Holds your target in place for 5 seconds (8 ticks).',
  },
  {
    id: 'low_alchemy',
    name: 'Low Level Alchemy',
    level: 21,
    runes: [
      { itemId: 'fire_rune', qty: 3 },
      { itemId: 'nature_rune', qty: 1 },
    ],
    baseXp: 31.0,
    maxHit: 0,
    castTicks: 3,
    kind: 'alchemy',
    autocastable: false,
    colorHex: '#E8B828',
    alchemyFactor: 0.4,
    description: 'Converts an item into gold coins (40% value).',
  },
  {
    id: 'water_bolt',
    name: 'Water Bolt',
    level: 23,
    runes: [
      { itemId: 'water_rune', qty: 2 },
      { itemId: 'air_rune', qty: 2 },
      { itemId: 'chaos_rune', qty: 1 },
    ],
    baseXp: 16.5,
    maxHit: 10,
    castTicks: 5,
    kind: 'combat',
    autocastable: true,
    projectileKind: ProjectileKind.WATER_BOLT,
    colorHex: '#1C78E0',
    description: 'A low-level Water missile.',
  },
  {
    id: 'varrock_teleport',
    name: 'Varrock Teleport',
    level: 25,
    runes: [
      { itemId: 'air_rune', qty: 3 },
      { itemId: 'fire_rune', qty: 1 },
      { itemId: 'law_rune', qty: 1 },
    ],
    baseXp: 35.0,
    maxHit: 0,
    castTicks: 4,
    kind: 'teleport',
    autocastable: false,
    colorHex: '#7A4DF0',
    teleportDest: { ...VARROCK_SPAWN },
    description: 'Teleports you to Varrock Central Square.',
  },
  {
    id: 'earth_bolt',
    name: 'Earth Bolt',
    level: 29,
    runes: [
      { itemId: 'earth_rune', qty: 3 },
      { itemId: 'air_rune', qty: 2 },
      { itemId: 'chaos_rune', qty: 1 },
    ],
    baseXp: 19.5,
    maxHit: 11,
    castTicks: 5,
    kind: 'combat',
    autocastable: true,
    projectileKind: ProjectileKind.EARTH_BOLT,
    colorHex: '#634726',
    description: 'A low-level Earth missile.',
  },
  {
    id: 'lumbridge_teleport',
    name: 'Lumbridge Teleport',
    level: 31,
    runes: [
      { itemId: 'air_rune', qty: 3 },
      { itemId: 'earth_rune', qty: 1 },
      { itemId: 'law_rune', qty: 1 },
    ],
    baseXp: 41.0,
    maxHit: 0,
    castTicks: 4,
    kind: 'teleport',
    autocastable: false,
    colorHex: '#6898F0',
    teleportDest: { ...LUMBRIDGE_SPAWN },
    description: 'Teleports you to Lumbridge Castle Courtyard.',
  },
  {
    id: 'fire_bolt',
    name: 'Fire Bolt',
    level: 35,
    runes: [
      { itemId: 'fire_rune', qty: 4 },
      { itemId: 'air_rune', qty: 3 },
      { itemId: 'chaos_rune', qty: 1 },
    ],
    baseXp: 22.5,
    maxHit: 12,
    castTicks: 5,
    kind: 'combat',
    autocastable: true,
    projectileKind: ProjectileKind.FIRE_BOLT,
    colorHex: '#FF4414',
    description: 'A low-level Fire missile.',
  },
  {
    id: 'falador_teleport',
    name: 'Falador Teleport',
    level: 37,
    runes: [
      { itemId: 'air_rune', qty: 3 },
      { itemId: 'water_rune', qty: 1 },
      { itemId: 'law_rune', qty: 1 },
    ],
    baseXp: 48.0,
    maxHit: 0,
    castTicks: 4,
    kind: 'teleport',
    autocastable: false,
    colorHex: '#C2D8FF',
    teleportDest: { ...FALADOR_SPAWN },
    description: 'Teleports you to Falador Square outside White Knights\' Castle.',
  },
  {
    id: 'crumble_undead',
    name: 'Crumble Undead',
    level: 39,
    runes: [
      { itemId: 'earth_rune', qty: 2 },
      { itemId: 'air_rune', qty: 2 },
      { itemId: 'chaos_rune', qty: 1 },
    ],
    baseXp: 24.5,
    maxHit: 15,
    castTicks: 5,
    kind: 'combat',
    autocastable: false,
    undeadOnly: true,
    projectileKind: ProjectileKind.CRUMBLE_UNDEAD,
    colorHex: '#E0D6A8',
    description: 'Hits skeletons, ghosts, zombies and vampyres hard.',
  },
  {
    id: 'superheat_item',
    name: 'Superheat Item',
    level: 43,
    runes: [
      { itemId: 'fire_rune', qty: 4 },
      { itemId: 'nature_rune', qty: 1 },
    ],
    baseXp: 53.0,
    maxHit: 0,
    castTicks: 3,
    kind: 'superheat',
    autocastable: false,
    colorHex: '#FF8C1A',
    description: 'Smelts ore without a furnace (100% success on Iron).',
  },
  {
    id: 'high_alchemy',
    name: 'High Level Alchemy',
    level: 55,
    runes: [
      { itemId: 'fire_rune', qty: 5 },
      { itemId: 'nature_rune', qty: 1 },
    ],
    baseXp: 65.0,
    maxHit: 0,
    castTicks: 5,
    kind: 'alchemy',
    autocastable: false,
    colorHex: '#FFD230',
    alchemyFactor: 0.6,
    description: 'Converts an item into gold coins (60% value).',
  },
  // === 13 Remaining Authentic F2P Standard Spellbook Spells (Total 32 F2P Spells!) ===
  {
    id: 'enchant_lvl1',
    name: 'Lvl-1 Enchant',
    level: 7,
    runes: [
      { itemId: 'water_rune', qty: 1 },
      { itemId: 'cosmic_rune', qty: 1 },
    ],
    baseXp: 17.5,
    maxHit: 0,
    castTicks: 3,
    kind: 'enchant',
    autocastable: false,
    enchantTier: 1,
    colorHex: '#4A8CFF',
    description: 'Enchants Sapphire jewellery (Ring of Recoil, Amulet of Magic).',
  },
  {
    id: 'bones_to_bananas',
    name: 'Bones to Bananas',
    level: 15,
    runes: [
      { itemId: 'earth_rune', qty: 2 },
      { itemId: 'water_rune', qty: 2 },
      { itemId: 'nature_rune', qty: 1 },
    ],
    baseXp: 25.0,
    maxHit: 0,
    castTicks: 3,
    kind: 'bones_to_bananas',
    autocastable: false,
    colorHex: '#F2D84B',
    description: 'Changes all regular bones in your inventory into healing bananas.',
  },
  {
    id: 'curse',
    name: 'Curse',
    level: 19,
    runes: [
      { itemId: 'water_rune', qty: 2 },
      { itemId: 'earth_rune', qty: 3 },
      { itemId: 'body_rune', qty: 1 },
    ],
    baseXp: 29.0,
    maxHit: 0,
    castTicks: 5,
    kind: 'curse',
    autocastable: false,
    projectileKind: ProjectileKind.CURSE,
    colorHex: '#7A30B8',
    curseStat: 'defence',
    description: "Reduces your target's Defence by 5%.",
  },
  {
    id: 'enchant_lvl2',
    name: 'Lvl-2 Enchant',
    level: 27,
    runes: [
      { itemId: 'air_rune', qty: 3 },
      { itemId: 'cosmic_rune', qty: 1 },
    ],
    baseXp: 37.0,
    maxHit: 0,
    castTicks: 3,
    kind: 'enchant',
    autocastable: false,
    enchantTier: 2,
    colorHex: '#3AC864',
    description: 'Enchants Emerald jewellery (Amulet of Defence).',
  },
  {
    id: 'telekinetic_grab',
    name: 'Telekinetic Grab',
    level: 33,
    runes: [
      { itemId: 'air_rune', qty: 1 },
      { itemId: 'law_rune', qty: 1 },
    ],
    baseXp: 43.0,
    maxHit: 0,
    castTicks: 4,
    kind: 'telegrab',
    autocastable: false,
    projectileKind: ProjectileKind.TELEGRAB,
    colorHex: '#C294FF',
    description: 'Picks up a ground item from a distance across fences, bars, or water.',
  },
  {
    id: 'wind_blast',
    name: 'Wind Blast',
    level: 41,
    runes: [
      { itemId: 'air_rune', qty: 3 },
      { itemId: 'death_rune', qty: 1 },
    ],
    baseXp: 25.5,
    maxHit: 13,
    castTicks: 5,
    kind: 'combat',
    autocastable: true,
    projectileKind: ProjectileKind.WIND_BLAST,
    colorHex: '#F0F6FF',
    description: 'A medium-level Air missile.',
  },
  {
    id: 'water_blast',
    name: 'Water Blast',
    level: 47,
    runes: [
      { itemId: 'water_rune', qty: 3 },
      { itemId: 'air_rune', qty: 3 },
      { itemId: 'death_rune', qty: 1 },
    ],
    baseXp: 28.5,
    maxHit: 14,
    castTicks: 5,
    kind: 'combat',
    autocastable: true,
    projectileKind: ProjectileKind.WATER_BLAST,
    colorHex: '#3CB8FF',
    description: 'A medium-level Water missile.',
  },
  {
    id: 'enchant_lvl3',
    name: 'Lvl-3 Enchant',
    level: 49,
    runes: [
      { itemId: 'fire_rune', qty: 5 },
      { itemId: 'cosmic_rune', qty: 1 },
    ],
    baseXp: 59.0,
    maxHit: 0,
    castTicks: 3,
    kind: 'enchant',
    autocastable: false,
    enchantTier: 3,
    colorHex: '#E03C3C',
    description: 'Enchants Ruby jewellery (Amulet of Strength).',
  },
  {
    id: 'snare',
    name: 'Snare',
    level: 50,
    runes: [
      { itemId: 'earth_rune', qty: 4 },
      { itemId: 'water_rune', qty: 4 },
      { itemId: 'nature_rune', qty: 3 },
    ],
    baseXp: 60.0,
    maxHit: 2,
    castTicks: 5,
    kind: 'bind',
    autocastable: false,
    projectileKind: ProjectileKind.SNARE,
    colorHex: '#28B84E',
    bindTicks: 16,
    description: 'Holds your target in place for 10 seconds (16 ticks).',
  },
  {
    id: 'earth_blast',
    name: 'Earth Blast',
    level: 53,
    runes: [
      { itemId: 'earth_rune', qty: 4 },
      { itemId: 'air_rune', qty: 3 },
      { itemId: 'death_rune', qty: 1 },
    ],
    baseXp: 31.5,
    maxHit: 15,
    castTicks: 5,
    kind: 'combat',
    autocastable: true,
    projectileKind: ProjectileKind.EARTH_BLAST,
    colorHex: '#A67A44',
    description: 'A medium-level Earth missile.',
  },
  {
    id: 'enchant_lvl4',
    name: 'Lvl-4 Enchant',
    level: 57,
    runes: [
      { itemId: 'earth_rune', qty: 10 },
      { itemId: 'cosmic_rune', qty: 1 },
    ],
    baseXp: 67.0,
    maxHit: 0,
    castTicks: 3,
    kind: 'enchant',
    autocastable: false,
    enchantTier: 4,
    colorHex: '#E8F4FF',
    description: 'Enchants Diamond jewellery (Amulet of Power, Ring of Life).',
  },
  {
    id: 'fire_blast',
    name: 'Fire Blast',
    level: 59,
    runes: [
      { itemId: 'fire_rune', qty: 5 },
      { itemId: 'air_rune', qty: 4 },
      { itemId: 'death_rune', qty: 1 },
    ],
    baseXp: 34.5,
    maxHit: 16,
    castTicks: 5,
    kind: 'combat',
    autocastable: true,
    projectileKind: ProjectileKind.FIRE_BLAST,
    colorHex: '#FF3608',
    description: 'The strongest F2P Fire combat missile.',
  },
  {
    id: 'tele_block',
    name: 'Tele Block',
    level: 85,
    runes: [
      { itemId: 'law_rune', qty: 1 },
      { itemId: 'chaos_rune', qty: 1 },
      { itemId: 'death_rune', qty: 1 },
    ],
    baseXp: 80.0,
    maxHit: 0,
    castTicks: 5,
    kind: 'teleblock',
    autocastable: false,
    projectileKind: ProjectileKind.TELE_BLOCK,
    colorHex: '#B84CFF',
    description: 'Prevents a Wilderness opponent from teleporting for 5 minutes (halved by Protect from Magic).',
  },
] as const;

export const SPELLS_BY_ID: Record<SpellId, SpellDef> = Object.fromEntries(
  SPELLS.map((s) => [s.id, s])
) as Record<SpellId, SpellDef>;

export function hasRequiredRunes(
  inventory: readonly (ItemStack | null)[],
  equippedWeaponId: string | undefined,
  spell: SpellDef
): boolean {
  const freeRune = equippedWeaponId ? STAFF_INFINITE_RUNE[equippedWeaponId] : undefined;
  for (const cost of spell.runes) {
    if (cost.itemId === freeRune) continue;
    let have = 0;
    for (const slot of inventory) {
      if (slot && !slot.noted && slot.itemId === cost.itemId) have += slot.qty;
    }
    if (have < cost.qty) return false;
  }
  return true;
}

export function getEffectiveRuneCosts(
  equippedWeaponId: string | undefined,
  spell: SpellDef
): RuneCost[] {
  const freeRune = equippedWeaponId ? STAFF_INFINITE_RUNE[equippedWeaponId] : undefined;
  return spell.runes.filter((c) => c.itemId !== freeRune);
}
