// Authentic 2007 OSRS Prayer Book (All 21 Complete F2P Prayers Levels 1-45)

export type PrayerId =
  | 'thick_skin'
  | 'burst_of_strength'
  | 'clarity_of_thought'
  | 'sharp_eye'
  | 'mystic_will'
  | 'rock_skin'
  | 'superhuman_strength'
  | 'improved_reflexes'
  | 'rapid_restore'
  | 'rapid_heal'
  | 'protect_item'
  | 'hawk_eye'
  | 'mystic_lore'
  | 'steel_skin'
  | 'ultimate_strength'
  | 'incredible_reflexes'
  | 'protect_from_magic'
  | 'protect_from_missiles'
  | 'protect_from_melee'
  | 'eagle_eye'
  | 'mystic_might';

export type PrayerGroup =
  | 'DEF'
  | 'STR'
  | 'ATK'
  | 'RNG'
  | 'MAG'
  | 'RESTORE'
  | 'HEAL'
  | 'PROT_ITEM'
  | 'OVERHEAD';

export interface PrayerDef {
  id: PrayerId;
  numericId: number;
  name: string;
  level: number;
  drainEffect: number; // Added per tick to drainCounter; drains 1 prayer pt every (60 + 2 * prayerBonus)
  group: PrayerGroup;
  excludesGroups: PrayerGroup[];
  atkMult?: number;
  strMult?: number;
  defMult?: number;
  rngMult?: number;
  magMult?: number;
  overheadIcon?: 1 | 2 | 3; // 1 = melee, 2 = missiles, 3 = magic
  protectStyle?: 'melee' | 'ranged' | 'magic';
  description: string;
}

export const PRAYERS: readonly PrayerDef[] = [
  {
    id: 'thick_skin',
    numericId: 1,
    name: 'Thick Skin',
    level: 1,
    drainEffect: 3,
    group: 'DEF',
    excludesGroups: ['DEF'],
    defMult: 1.05,
    description: 'Increases your Defence by 5%.',
  },
  {
    id: 'burst_of_strength',
    numericId: 2,
    name: 'Burst of Strength',
    level: 4,
    drainEffect: 3,
    group: 'STR',
    excludesGroups: ['STR', 'RNG', 'MAG'],
    strMult: 1.05,
    description: 'Increases your Strength by 5%.',
  },
  {
    id: 'clarity_of_thought',
    numericId: 3,
    name: 'Clarity of Thought',
    level: 7,
    drainEffect: 3,
    group: 'ATK',
    excludesGroups: ['ATK', 'RNG', 'MAG'],
    atkMult: 1.05,
    description: 'Increases your Attack by 5%.',
  },
  {
    id: 'sharp_eye',
    numericId: 4,
    name: 'Sharp Eye',
    level: 8,
    drainEffect: 3,
    group: 'RNG',
    excludesGroups: ['RNG', 'ATK', 'STR', 'MAG'],
    rngMult: 1.05,
    description: 'Increases your Ranged by 5%.',
  },
  {
    id: 'mystic_will',
    numericId: 5,
    name: 'Mystic Will',
    level: 9,
    drainEffect: 3,
    group: 'MAG',
    excludesGroups: ['MAG', 'ATK', 'STR', 'RNG'],
    magMult: 1.05,
    description: 'Increases your Magic by 5%.',
  },
  {
    id: 'rock_skin',
    numericId: 6,
    name: 'Rock Skin',
    level: 10,
    drainEffect: 6,
    group: 'DEF',
    excludesGroups: ['DEF'],
    defMult: 1.1,
    description: 'Increases your Defence by 10%.',
  },
  {
    id: 'superhuman_strength',
    numericId: 7,
    name: 'Superhuman Strength',
    level: 13,
    drainEffect: 6,
    group: 'STR',
    excludesGroups: ['STR', 'RNG', 'MAG'],
    strMult: 1.1,
    description: 'Increases your Strength by 10%.',
  },
  {
    id: 'improved_reflexes',
    numericId: 8,
    name: 'Improved Reflexes',
    level: 16,
    drainEffect: 6,
    group: 'ATK',
    excludesGroups: ['ATK', 'RNG', 'MAG'],
    atkMult: 1.1,
    description: 'Increases your Attack by 10%.',
  },
  {
    id: 'rapid_restore',
    numericId: 9,
    name: 'Rapid Restore',
    level: 19,
    drainEffect: 1,
    group: 'RESTORE',
    excludesGroups: ['RESTORE'],
    description: '2x restore rate for all stats except Hitpoints and Prayer.',
  },
  {
    id: 'rapid_heal',
    numericId: 10,
    name: 'Rapid Heal',
    level: 22,
    drainEffect: 2,
    group: 'HEAL',
    excludesGroups: ['HEAL'],
    description: '2x restore rate for Hitpoints.',
  },
  {
    id: 'protect_item',
    numericId: 11,
    name: 'Protect Item',
    level: 25,
    drainEffect: 2,
    group: 'PROT_ITEM',
    excludesGroups: ['PROT_ITEM'],
    description: 'Keep 1 extra item if you die.',
  },
  {
    id: 'hawk_eye',
    numericId: 12,
    name: 'Hawk Eye',
    level: 26,
    drainEffect: 6,
    group: 'RNG',
    excludesGroups: ['RNG', 'ATK', 'STR', 'MAG'],
    rngMult: 1.1,
    description: 'Increases your Ranged by 10%.',
  },
  {
    id: 'mystic_lore',
    numericId: 13,
    name: 'Mystic Lore',
    level: 27,
    drainEffect: 6,
    group: 'MAG',
    excludesGroups: ['MAG', 'ATK', 'STR', 'RNG'],
    magMult: 1.1,
    description: 'Increases your Magic by 10%.',
  },
  {
    id: 'steel_skin',
    numericId: 14,
    name: 'Steel Skin',
    level: 28,
    drainEffect: 12,
    group: 'DEF',
    excludesGroups: ['DEF'],
    defMult: 1.15,
    description: 'Increases your Defence by 15%.',
  },
  {
    id: 'ultimate_strength',
    numericId: 15,
    name: 'Ultimate Strength',
    level: 31,
    drainEffect: 12,
    group: 'STR',
    excludesGroups: ['STR', 'RNG', 'MAG'],
    strMult: 1.15,
    description: 'Increases your Strength by 15%.',
  },
  {
    id: 'incredible_reflexes',
    numericId: 16,
    name: 'Incredible Reflexes',
    level: 34,
    drainEffect: 12,
    group: 'ATK',
    excludesGroups: ['ATK', 'RNG', 'MAG'],
    atkMult: 1.15,
    description: 'Increases your Attack by 15%.',
  },
  {
    id: 'protect_from_magic',
    numericId: 17,
    name: 'Protect from Magic',
    level: 37,
    drainEffect: 12,
    group: 'OVERHEAD',
    excludesGroups: ['OVERHEAD'],
    overheadIcon: 3,
    protectStyle: 'magic',
    description: 'Protection from magical attacks (100% vs monsters, 40% vs players).',
  },
  {
    id: 'protect_from_missiles',
    numericId: 18,
    name: 'Protect from Missiles',
    level: 40,
    drainEffect: 12,
    group: 'OVERHEAD',
    excludesGroups: ['OVERHEAD'],
    overheadIcon: 2,
    protectStyle: 'ranged',
    description: 'Protection from ranged attacks (100% vs monsters, 40% vs players).',
  },
  {
    id: 'protect_from_melee',
    numericId: 19,
    name: 'Protect from Melee',
    level: 43,
    drainEffect: 12,
    group: 'OVERHEAD',
    excludesGroups: ['OVERHEAD'],
    overheadIcon: 1,
    protectStyle: 'melee',
    description: 'Protection from close attacks (100% vs monsters, 40% vs players).',
  },
  {
    id: 'eagle_eye',
    numericId: 20,
    name: 'Eagle Eye',
    level: 44,
    drainEffect: 12,
    group: 'RNG',
    excludesGroups: ['RNG', 'ATK', 'STR', 'MAG'],
    rngMult: 1.15,
    description: 'Increases your Ranged by 15%.',
  },
  {
    id: 'mystic_might',
    numericId: 21,
    name: 'Mystic Might',
    level: 45,
    drainEffect: 12,
    group: 'MAG',
    excludesGroups: ['MAG', 'ATK', 'STR', 'RNG'],
    magMult: 1.15,
    description: 'Increases your Magic attack and defence by 15%.',
  },
] as const;

export const PRAYERS_BY_ID: Record<PrayerId, PrayerDef> = Object.fromEntries(
  PRAYERS.map((p) => [p.id, p])
) as Record<PrayerId, PrayerDef>;

export function calcPrayerDrainResistance(prayerBonus: number): number {
  return 60 + 2 * Math.max(0, prayerBonus);
}

export function calcTotalPrayerDrainEffect(activePrayers: Iterable<PrayerId>): number {
  let sum = 0;
  for (const id of activePrayers) {
    const def = PRAYERS_BY_ID[id];
    if (def) sum += def.drainEffect;
  }
  return sum;
}

export function getActiveOverheadPrayerIcon(activePrayers: Iterable<PrayerId>): number {
  for (const id of activePrayers) {
    const icon = PRAYERS_BY_ID[id]?.overheadIcon;
    if (icon) return icon;
  }
  return 0;
}

export interface PrayerMultipliers {
  atk: number;
  str: number;
  def: number;
  rng: number;
  mag: number;
  rapidRestore: boolean;
  rapidHeal: boolean;
  protectItem: boolean;
  protectMelee: boolean;
  protectMissiles: boolean;
  protectMagic: boolean;
}

export function getPrayerMultipliers(activePrayers: Iterable<PrayerId>): PrayerMultipliers {
  const m: PrayerMultipliers = {
    atk: 1.0,
    str: 1.0,
    def: 1.0,
    rng: 1.0,
    mag: 1.0,
    rapidRestore: false,
    rapidHeal: false,
    protectItem: false,
    protectMelee: false,
    protectMissiles: false,
    protectMagic: false,
  };
  for (const id of activePrayers) {
    const def = PRAYERS_BY_ID[id];
    if (!def) continue;
    if (def.atkMult) m.atk = Math.max(m.atk, def.atkMult);
    if (def.strMult) m.str = Math.max(m.str, def.strMult);
    if (def.defMult) m.def = Math.max(m.def, def.defMult);
    if (def.rngMult) m.rng = Math.max(m.rng, def.rngMult);
    if (def.magMult) m.mag = Math.max(m.mag, def.magMult);
    if (id === 'rapid_restore') m.rapidRestore = true;
    if (id === 'rapid_heal') m.rapidHeal = true;
    if (id === 'protect_item') m.protectItem = true;
    if (id === 'protect_from_melee') m.protectMelee = true;
    if (id === 'protect_from_missiles') m.protectMissiles = true;
    if (id === 'protect_from_magic') m.protectMagic = true;
  }
  return m;
}

/**
 * Toggles a prayer with authentic OSRS mutual exclusion.
 * Returns the updated active prayer list.
 */
export function resolvePrayerToggle(
  current: readonly PrayerId[],
  targetId: PrayerId
): PrayerId[] {
  const set = new Set<PrayerId>(current);
  if (set.has(targetId)) {
    set.delete(targetId);
    return Array.from(set);
  }
  const target = PRAYERS_BY_ID[targetId];
  if (!target) return Array.from(set);
  const excluded = new Set(target.excludesGroups);
  for (const activeId of Array.from(set)) {
    const activeDef = PRAYERS_BY_ID[activeId];
    if (activeDef && excluded.has(activeDef.group)) {
      set.delete(activeId);
    }
  }
  set.add(targetId);
  return Array.from(set);
}
