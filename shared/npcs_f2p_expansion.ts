// Authentic 100% OSRS F2P NPC Archetype Expansion (Monsters, Bosses, Wildlife, 35+ Shopkeepers & 10 Quest Casts)
// Strictly additive module (typeIndex >= 200) — zero circular TDZ (type-only import from ./npcs.js).
// Every modelId maps directly to one of the 48 rigged HDOS .glb files in public/assets/models/npcs/.
// Every drop itemId exists in the merged 712-item catalog, and every shopId exists in the 57-shop F2P registry.

import type { DropEntry, NpcArchetype, PickpocketDef } from './npcs.js';

type RawExtraNpc = Omit<
  NpcArchetype,
  | 'typeIndex'
  | 'stabDef'
  | 'slashDef'
  | 'crushDef'
  | 'magicDef'
  | 'rangedDef'
  | 'attackRange'
  | 'aggressive'
  | 'aggroRadius'
  | 'wanderRadius'
  | 'respawnTicks'
  | 'attackStyle'
  | 'attackSpeed'
  | 'maxHit'
  | 'attack'
  | 'strength'
  | 'defence'
  | 'magic'
  | 'ranged'
> & {
  attack?: number;
  strength?: number;
  defence?: number;
  magic?: number;
  ranged?: number;
  stabDef?: number;
  slashDef?: number;
  crushDef?: number;
  magicDef?: number;
  rangedDef?: number;
  maxHit?: number;
  attackSpeed?: number;
  attackStyle?: 'melee' | 'magic' | 'ranged';
  attackRange?: number;
  aggressive?: boolean;
  aggroRadius?: number;
  wanderRadius?: number;
  respawnTicks?: number;
  pickpocket?: PickpocketDef;
};

const RAW_EXTRA_NPCS: RawExtraNpc[] = [];

function addNpc(spec: RawExtraNpc): void {
  RAW_EXTRA_NPCS.push(spec);
}

function addShopkeeper(
  typeId: string,
  name: string,
  shopId: string,
  examine: string,
  modelId = 'shopkeeper',
  extraActions: string[] = []
): void {
  addNpc({
    typeId,
    name,
    examine,
    modelId,
    combatLevel: 0,
    maxHp: 10,
    size: 1,
    wanderRadius: 2,
    shopId,
    actions: ['Talk-to', 'Trade', ...extraActions, 'Examine'],
  });
}

function addFriendlyNpc(
  typeId: string,
  name: string,
  examine: string,
  modelId: string,
  opts?: {
    wanderRadius?: number;
    actions?: string[];
    scale?: number;
    isShipCharter?: boolean;
    isBanker?: boolean;
  }
): void {
  addNpc({
    typeId,
    name,
    examine,
    modelId,
    scale: opts?.scale,
    combatLevel: 0,
    maxHp: 10,
    size: 1,
    wanderRadius: opts?.wanderRadius ?? 2,
    isShipCharter: opts?.isShipCharter,
    isBanker: opts?.isBanker,
    actions: opts?.actions ?? ['Talk-to', 'Examine'],
  });
}

// ============================================================================
// 1. AMBIENT WILDLIFE & F2P CRITTERS (RIGGED WAVE-1 MODELS!)
// ============================================================================
addNpc({
  typeId: 'duck',
  name: 'Duck',
  examine: 'Quack! Swimming peacefully on the water.',
  modelId: 'duck',
  combatLevel: 1,
  maxHp: 3,
  size: 1,
  attack: 1,
  strength: 1,
  defence: 1,
  stabDef: -42,
  slashDef: -42,
  crushDef: -42,
  magicDef: -42,
  rangedDef: -42,
  maxHit: 0,
  attackSpeed: 4,
  wanderRadius: 4,
  respawnTicks: 25,
  actions: ['Attack', 'Examine'],
  guaranteedDrops: [{ itemId: 'bones', minQty: 1, maxQty: 1 }],
  rareDrops: [{ itemId: 'feather', minQty: 5, maxQty: 15, weight: 100 }],
});

addNpc({
  typeId: 'frog',
  name: 'Frog',
  examine: 'A slimy green swamp frog. Ribbit!',
  modelId: 'frog',
  combatLevel: 1,
  maxHp: 3,
  size: 1,
  attack: 1,
  strength: 1,
  defence: 1,
  stabDef: -30,
  slashDef: -30,
  crushDef: -30,
  maxHit: 0,
  attackSpeed: 4,
  wanderRadius: 4,
  respawnTicks: 25,
  actions: ['Attack', 'Examine'],
  guaranteedDrops: [{ itemId: 'bones', minQty: 1, maxQty: 1 }],
});

addNpc({
  typeId: 'seagull',
  name: 'Seagull',
  examine: 'A noisy Port Sarim dock bird hunting for chips.',
  modelId: 'seagull',
  combatLevel: 2,
  maxHp: 6,
  size: 1,
  attack: 1,
  strength: 1,
  defence: 1,
  stabDef: -42,
  slashDef: -42,
  crushDef: -42,
  maxHit: 0,
  attackSpeed: 4,
  wanderRadius: 5,
  respawnTicks: 25,
  actions: ['Attack', 'Examine'],
  guaranteedDrops: [{ itemId: 'bones', minQty: 1, maxQty: 1 }],
});

addNpc({
  typeId: 'unicorn',
  name: 'Unicorn',
  examine: 'A majestic horned woodland steed.',
  modelId: 'unicorn',
  combatLevel: 15,
  maxHp: 19,
  size: 2,
  attack: 11,
  strength: 11,
  defence: 11,
  maxHit: 2,
  attackSpeed: 4,
  wanderRadius: 5,
  respawnTicks: 35,
  actions: ['Attack', 'Examine'],
  guaranteedDrops: [
    { itemId: 'bones', minQty: 1, maxQty: 1 },
    { itemId: 'unicorn_horn', minQty: 1, maxQty: 1 },
  ],
});

addNpc({
  typeId: 'bear',
  name: 'Black bear',
  examine: 'A hulking black bear roaming south-east of Varrock.',
  modelId: 'bear',
  combatLevel: 19,
  maxHp: 25,
  size: 2,
  attack: 15,
  strength: 15,
  defence: 15,
  maxHit: 3,
  attackSpeed: 5,
  aggressive: true,
  aggroRadius: 4,
  wanderRadius: 5,
  respawnTicks: 40,
  actions: ['Attack', 'Examine'],
  guaranteedDrops: [
    { itemId: 'bones', minQty: 1, maxQty: 1 },
    { itemId: 'bear_fur', minQty: 1, maxQty: 1 },
    { itemId: 'raw_beef', minQty: 1, maxQty: 1 },
  ],
});

addNpc({
  typeId: 'grizzly_bear',
  name: 'Grizzly bear',
  examine: 'An even larger, angrier woodland bear.',
  modelId: 'bear',
  scale: 1.15,
  combatLevel: 21,
  maxHp: 27,
  size: 2,
  attack: 17,
  strength: 17,
  defence: 17,
  maxHit: 3,
  attackSpeed: 5,
  aggressive: true,
  aggroRadius: 4,
  wanderRadius: 5,
  respawnTicks: 40,
  actions: ['Attack', 'Examine'],
  guaranteedDrops: [
    { itemId: 'bones', minQty: 1, maxQty: 1 },
    { itemId: 'bear_fur', minQty: 1, maxQty: 1 },
    { itemId: 'raw_beef', minQty: 1, maxQty: 1 },
  ],
});

addNpc({
  typeId: 'stray_dog',
  name: 'Stray dog',
  examine: 'Thbbbbt! A scruffy stray dog wandering Varrock Square.',
  modelId: 'wolf',
  scale: 0.72,
  combatLevel: 0,
  maxHp: 10,
  size: 1,
  wanderRadius: 10,
  actions: ['Talk-to', 'Examine'],
});

addNpc({
  typeId: 'rat',
  name: 'Rat',
  examine: 'A sneaky little vermin.',
  modelId: 'giant_rat',
  scale: 0.65,
  combatLevel: 1,
  maxHp: 2,
  size: 1,
  attack: 1,
  strength: 1,
  defence: 1,
  stabDef: -21,
  slashDef: -21,
  crushDef: -21,
  maxHit: 0,
  attackSpeed: 4,
  wanderRadius: 5,
  respawnTicks: 20,
  actions: ['Attack', 'Examine'],
  guaranteedDrops: [{ itemId: 'bones', minQty: 1, maxQty: 1 }],
});

addNpc({
  typeId: 'spider',
  name: 'Spider',
  examine: 'A creepy little house spider.',
  modelId: 'giant_spider',
  scale: 0.48,
  combatLevel: 1,
  maxHp: 2,
  size: 1,
  attack: 1,
  strength: 1,
  defence: 1,
  stabDef: -21,
  slashDef: -21,
  crushDef: -21,
  maxHit: 0,
  attackSpeed: 4,
  wanderRadius: 4,
  respawnTicks: 20,
  actions: ['Attack', 'Examine'],
});

// ============================================================================
// 2. STRONGHOLD OF SECURITY MONSTERS (ALL 4 FLOORS + SKULL SCEPTRE DROPS!)
// ============================================================================
addNpc({
  typeId: 'wolf',
  name: 'Wolf',
  examine: 'A snarling timber wolf prowling the Vault of War.',
  modelId: 'wolf',
  combatLevel: 25,
  maxHp: 34,
  size: 1,
  attack: 20,
  strength: 20,
  defence: 18,
  maxHit: 3,
  attackSpeed: 4,
  aggressive: true,
  aggroRadius: 5,
  wanderRadius: 5,
  respawnTicks: 30,
  actions: ['Attack', 'Examine'],
  guaranteedDrops: [{ itemId: 'bones', minQty: 1, maxQty: 1 }],
  rareDrops: [
    { itemId: 'coins', minQty: 15, maxQty: 45, weight: 50 },
    { itemId: 'mind_talisman', minQty: 1, maxQty: 1, weight: 8 },
  ],
});

addNpc({
  typeId: 'minotaur_lvl27',
  name: 'Minotaur',
  examine: 'A massive axe-wielding Minotaur guarding the deeper Vault of War.',
  modelId: 'minotaur',
  scale: 1.15,
  combatLevel: 27,
  maxHp: 22,
  size: 1,
  attack: 22,
  strength: 22,
  defence: 22,
  maxHit: 3,
  attackSpeed: 4,
  aggressive: true,
  aggroRadius: 5,
  wanderRadius: 4,
  respawnTicks: 30,
  actions: ['Attack', 'Examine'],
  guaranteedDrops: [{ itemId: 'bones', minQty: 1, maxQty: 1 }],
  rareDrops: [
    { itemId: 'iron_arrow', minQty: 8, maxQty: 18, weight: 40 },
    { itemId: 'coins', minQty: 10, maxQty: 50, weight: 35 },
    { itemId: 'copper_ore', minQty: 1, maxQty: 1, weight: 15 },
    { itemId: 'right_skull_half', minQty: 1, maxQty: 1, weight: 6 },
    { itemId: 'mind_talisman', minQty: 1, maxQty: 1, weight: 4 },
  ],
});

addNpc({
  typeId: 'flesh_crawler',
  name: 'Flesh Crawler',
  examine: 'A fast-striking subterranean horror in the Catacomb of Famine.',
  modelId: 'flesh_crawler',
  combatLevel: 28,
  maxHp: 25,
  size: 1,
  attack: 22,
  strength: 22,
  defence: 22,
  maxHit: 1,
  attackSpeed: 3, // Iconic fast 1-damage F2P melee trainer!
  aggressive: true,
  aggroRadius: 6,
  wanderRadius: 5,
  respawnTicks: 25,
  actions: ['Attack', 'Examine'],
  rareDrops: [
    { itemId: 'coins', minQty: 15, maxQty: 60, weight: 35 },
    { itemId: 'fire_rune', minQty: 20, maxQty: 42, weight: 25 },
    { itemId: 'body_rune', minQty: 6, maxQty: 12, weight: 15 },
    { itemId: 'iron_ore', minQty: 1, maxQty: 3, weight: 12 },
    { itemId: 'nature_rune', minQty: 3, maxQty: 6, weight: 7 },
    { itemId: 'bottom_of_sceptre', minQty: 1, maxQty: 1, weight: 6 },
  ],
});

addNpc({
  typeId: 'catablepon',
  name: 'Catablepon',
  examine: 'A bull-like monster from the Pit of Pestilence that casts Weaken.',
  modelId: 'catablepon',
  combatLevel: 49,
  maxHp: 40,
  size: 2,
  attack: 40,
  strength: 40,
  defence: 40,
  magic: 35,
  maxHit: 6,
  attackSpeed: 4,
  aggressive: true,
  aggroRadius: 5,
  wanderRadius: 4,
  respawnTicks: 35,
  actions: ['Attack', 'Examine'],
  guaranteedDrops: [{ itemId: 'bones', minQty: 1, maxQty: 1 }],
  rareDrops: [
    { itemId: 'coins', minQty: 40, maxQty: 140, weight: 30 },
    { itemId: 'water_rune', minQty: 10, maxQty: 20, weight: 20 },
    { itemId: 'law_rune', minQty: 2, maxQty: 4, weight: 12 },
    { itemId: 'chaos_rune', minQty: 5, maxQty: 10, weight: 12 },
    { itemId: 'trout', minQty: 1, maxQty: 2, weight: 10 },
    { itemId: 'coal', minQty: 1, maxQty: 3, weight: 10 },
    { itemId: 'top_of_sceptre', minQty: 1, maxQty: 1, weight: 6 },
  ],
});

addNpc({
  typeId: 'ghost',
  name: 'Ghost',
  examine: 'A spooky restless spirit drifting through the Pit of Pestilence.',
  modelId: 'ghost',
  combatLevel: 19,
  maxHp: 25,
  size: 1,
  attack: 15,
  strength: 15,
  defence: 15,
  maxHit: 3,
  attackSpeed: 4,
  undead: true,
  aggressive: true,
  aggroRadius: 4,
  wanderRadius: 4,
  respawnTicks: 30,
  actions: ['Attack', 'Examine'],
  rareDrops: [
    { itemId: 'coins', minQty: 10, maxQty: 40, weight: 60 },
    { itemId: 'chaos_rune', minQty: 2, maxQty: 5, weight: 25 },
    { itemId: 'mind_talisman', minQty: 1, maxQty: 1, weight: 15 },
  ],
});

addNpc({
  typeId: 'shade',
  name: 'Shade',
  examine: 'A dark phantom haunting the Sepulchre of Death.',
  modelId: 'ghost',
  scale: 1.08,
  combatLevel: 54,
  maxHp: 50,
  size: 1,
  attack: 44,
  strength: 44,
  defence: 44,
  maxHit: 6,
  attackSpeed: 4,
  undead: true,
  aggressive: true,
  aggroRadius: 5,
  wanderRadius: 4,
  respawnTicks: 35,
  actions: ['Attack', 'Examine'],
  rareDrops: [
    { itemId: 'shade_robe_top', minQty: 1, maxQty: 1, weight: 22 },
    { itemId: 'shade_robe_bottom', minQty: 1, maxQty: 1, weight: 22 },
    { itemId: 'coins', minQty: 50, maxQty: 180, weight: 40 },
    { itemId: 'death_rune', minQty: 2, maxQty: 5, weight: 16 },
  ],
});

addNpc({
  typeId: 'ankou',
  name: 'Ankou',
  examine: 'A skeletal crimson spectre guarding the deepest Sepulchre of Death.',
  modelId: 'ankou',
  combatLevel: 75,
  maxHp: 60,
  size: 1,
  attack: 62,
  strength: 65,
  defence: 60,
  maxHit: 8,
  attackSpeed: 4,
  undead: true,
  aggressive: true,
  aggroRadius: 5,
  wanderRadius: 4,
  respawnTicks: 40,
  actions: ['Attack', 'Examine'],
  guaranteedDrops: [{ itemId: 'bones', minQty: 1, maxQty: 1 }],
  rareDrops: [
    { itemId: 'coins', minQty: 80, maxQty: 300, weight: 28 },
    { itemId: 'death_rune', minQty: 8, maxQty: 14, weight: 22 },
    { itemId: 'law_rune', minQty: 2, maxQty: 4, weight: 14 },
    { itemId: 'mithril_ore', minQty: 2, maxQty: 5, weight: 12 },
    { itemId: 'adamant_arrow', minQty: 5, maxQty: 14, weight: 10 },
    { itemId: 'black_robe' in {} ? 'black_wizard_robe' : 'black_wizard_robe', minQty: 1, maxQty: 1, weight: 8 },
    { itemId: 'left_skull_half', minQty: 1, maxQty: 1, weight: 6 },
  ],
});

// ============================================================================
// 3. CORSAIR COVE OGRESSES, CAMDOZAAL GOLEMS & CLASSIC F2P DUNGEON MONSTERS
// ============================================================================
const OGRESS_RARE_DROPS: DropEntry[] = [
  { itemId: 'coins', minQty: 250, maxQty: 900, weight: 22 },
  { itemId: 'nature_rune', minQty: 6, maxQty: 14, weight: 14 },
  { itemId: 'law_rune', minQty: 5, maxQty: 12, weight: 14 },
  { itemId: 'death_rune', minQty: 6, maxQty: 12, weight: 12 },
  { itemId: 'chaos_rune', minQty: 10, maxQty: 20, weight: 10 },
  { itemId: 'mithril_arrow', minQty: 10, maxQty: 20, weight: 8 },
  { itemId: 'uncut_ruby', minQty: 1, maxQty: 1, weight: 6 },
  { itemId: 'uncut_diamond', minQty: 1, maxQty: 1, weight: 4 },
  { itemId: 'adamant_kiteshield', minQty: 1, maxQty: 1, weight: 3 },
  { itemId: 'rune_med_helm', minQty: 1, maxQty: 1, weight: 3 },
  { itemId: 'rune_full_helm', minQty: 1, maxQty: 1, weight: 2 },
  { itemId: 'rune_battleaxe', minQty: 1, maxQty: 1, weight: 2 },
];

addNpc({
  typeId: 'ogress',
  name: 'Ogress Warrior',
  examine: 'A towering F2P endgame warrior wielding a massive stone club!',
  modelId: 'ogress',
  combatLevel: 82,
  maxHp: 82,
  size: 2,
  attack: 68,
  strength: 70,
  defence: 70,
  stabDef: 20,
  slashDef: 20,
  crushDef: 15,
  magicDef: 10,
  rangedDef: 20,
  maxHit: 8,
  attackSpeed: 6,
  aggressive: false,
  wanderRadius: 4,
  respawnTicks: 45,
  actions: ['Attack', 'Examine'],
  guaranteedDrops: [{ itemId: 'big_bones', minQty: 1, maxQty: 1 }],
  rareDrops: OGRESS_RARE_DROPS,
});

addNpc({
  typeId: 'ogress_shaman',
  name: 'Ogress Shaman',
  examine: 'A magic-slinging Ogress matriarch — drops the ultra-rare Shaman mask!',
  modelId: 'ogress',
  scale: 0.96,
  combatLevel: 82,
  maxHp: 82,
  size: 2,
  attack: 60,
  strength: 60,
  defence: 70,
  magic: 72,
  magicDef: 35,
  rangedDef: 10,
  maxHit: 8,
  attackSpeed: 6,
  attackStyle: 'magic',
  attackRange: 8,
  aggressive: false,
  wanderRadius: 4,
  respawnTicks: 45,
  actions: ['Attack', 'Examine'],
  guaranteedDrops: [{ itemId: 'big_bones', minQty: 1, maxQty: 1 }],
  rareDrops: [
    ...OGRESS_RARE_DROPS,
    { itemId: 'shaman_mask', minQty: 1, maxQty: 1, weight: 1 },
  ],
});

// Ruins of Camdozaal Golems (Flawed / Mind / Body / Chaos)
addNpc({
  typeId: 'flawed_golem',
  name: 'Flawed Golem',
  examine: 'A crumbling Imcando construct animated by mind runes.',
  modelId: 'skeleton',
  scale: 1.05,
  combatLevel: 10,
  maxHp: 12,
  size: 1,
  attack: 8,
  strength: 8,
  defence: 8,
  maxHit: 2,
  attackSpeed: 4,
  wanderRadius: 4,
  respawnTicks: 25,
  actions: ['Attack', 'Examine'],
  rareDrops: [
    { itemId: 'barronite_shards', minQty: 4, maxQty: 12, weight: 55 },
    { itemId: 'mind_rune', minQty: 5, maxQty: 15, weight: 35 },
    { itemId: 'mind_core', minQty: 1, maxQty: 1, weight: 10 },
  ],
});

addNpc({
  typeId: 'mind_golem',
  name: 'Mind Golem',
  examine: 'An ancient stone golem powered by Mind magic.',
  modelId: 'skeleton',
  scale: 1.15,
  combatLevel: 25,
  maxHp: 30,
  size: 1,
  attack: 20,
  strength: 20,
  defence: 22,
  maxHit: 4,
  attackSpeed: 4,
  wanderRadius: 4,
  respawnTicks: 30,
  actions: ['Attack', 'Examine'],
  rareDrops: [
    { itemId: 'barronite_shards', minQty: 8, maxQty: 20, weight: 50 },
    { itemId: 'mind_core', minQty: 1, maxQty: 1, weight: 30 },
    { itemId: 'mind_rune', minQty: 10, maxQty: 25, weight: 18 },
    { itemId: 'barronite_guard', minQty: 1, maxQty: 1, weight: 2 },
  ],
});

addNpc({
  typeId: 'body_golem',
  name: 'Body Golem',
  examine: 'A sturdy Imcando construct infused with Body runes.',
  modelId: 'hill_giant',
  scale: 0.72,
  combatLevel: 45,
  maxHp: 50,
  size: 1,
  attack: 36,
  strength: 38,
  defence: 38,
  maxHit: 6,
  attackSpeed: 4,
  wanderRadius: 4,
  respawnTicks: 35,
  actions: ['Attack', 'Examine'],
  rareDrops: [
    { itemId: 'barronite_shards', minQty: 12, maxQty: 28, weight: 48 },
    { itemId: 'body_core', minQty: 1, maxQty: 1, weight: 30 },
    { itemId: 'body_rune', minQty: 10, maxQty: 25, weight: 18 },
    { itemId: 'barronite_guard', minQty: 1, maxQty: 1, weight: 4 },
  ],
});

addNpc({
  typeId: 'chaos_golem',
  name: 'Chaos Golem',
  examine: 'A crackling Chaos-infused guardian of deep Camdozaal!',
  modelId: 'hill_giant',
  scale: 0.85,
  combatLevel: 70,
  maxHp: 75,
  size: 2,
  attack: 58,
  strength: 62,
  defence: 58,
  maxHit: 9,
  attackSpeed: 4,
  aggressive: true,
  aggroRadius: 5,
  wanderRadius: 4,
  respawnTicks: 40,
  actions: ['Attack', 'Examine'],
  rareDrops: [
    { itemId: 'barronite_shards', minQty: 20, maxQty: 45, weight: 42 },
    { itemId: 'chaos_core', minQty: 1, maxQty: 1, weight: 28 },
    { itemId: 'chaos_rune', minQty: 12, maxQty: 25, weight: 22 },
    { itemId: 'barronite_guard', minQty: 1, maxQty: 1, weight: 5 },
    { itemId: 'barronite_head', minQty: 1, maxQty: 1, weight: 3 },
  ],
});

// Classic F2P World & Dungeon Monsters (Hobgoblin, Ice Warrior, Deadly Red Spider, Zamorak Monk, Mugger, etc.)
addNpc({
  typeId: 'hobgoblin',
  name: 'Hobgoblin',
  examine: 'A hunched, smelly brute wielding a rusty iron spear.',
  modelId: 'hobgoblin',
  combatLevel: 28,
  maxHp: 29,
  size: 1,
  attack: 22,
  strength: 24,
  defence: 24,
  maxHit: 4,
  attackSpeed: 4,
  aggressive: true,
  aggroRadius: 4,
  wanderRadius: 5,
  respawnTicks: 30,
  actions: ['Attack', 'Examine'],
  guaranteedDrops: [{ itemId: 'bones', minQty: 1, maxQty: 1 }],
  rareDrops: [
    { itemId: 'limpwurt_root', minQty: 1, maxQty: 1, weight: 25 },
    { itemId: 'coins', minQty: 15, maxQty: 75, weight: 30 },
    { itemId: 'law_rune', minQty: 2, maxQty: 2, weight: 12 },
    { itemId: 'nature_rune', minQty: 4, maxQty: 4, weight: 12 },
    { itemId: 'iron_sword', minQty: 1, maxQty: 1, weight: 11 },
    { itemId: 'steel_longsword', minQty: 1, maxQty: 1, weight: 10 },
    { itemId: 'spinach_roll', minQty: 1, maxQty: 1, weight: 8 },
    { itemId: 'black_med_helm', minQty: 1, maxQty: 1, weight: 5 },
    { itemId: 'black_scimitar', minQty: 1, maxQty: 1, weight: 4 },
  ],
});

addNpc({
  typeId: 'ice_warrior',
  name: 'Ice Warrior',
  examine: 'A frost-armoured warrior guarding the Asgarnian Ice Dungeon.',
  modelId: 'ice_warrior',
  combatLevel: 57,
  maxHp: 59,
  size: 1,
  attack: 47,
  strength: 47,
  defence: 47,
  stabDef: 20,
  slashDef: 30,
  crushDef: 10,
  rangedDef: 25,
  maxHit: 6,
  attackSpeed: 4,
  aggressive: true,
  aggroRadius: 5,
  wanderRadius: 4,
  respawnTicks: 35,
  actions: ['Attack', 'Examine'],
  rareDrops: [
    { itemId: 'coins', minQty: 30, maxQty: 120, weight: 28 },
    { itemId: 'nature_rune', minQty: 4, maxQty: 6, weight: 16 },
    { itemId: 'chaos_rune', minQty: 3, maxQty: 6, weight: 16 },
    { itemId: 'law_rune', minQty: 2, maxQty: 3, weight: 12 },
    { itemId: 'mithril_mace', minQty: 1, maxQty: 1, weight: 10 },
    { itemId: 'iron_battleaxe', minQty: 1, maxQty: 1, weight: 10 },
    { itemId: 'black_mace', minQty: 1, maxQty: 1, weight: 5 },
    { itemId: 'black_warhammer', minQty: 1, maxQty: 1, weight: 5 },
    { itemId: 'black_2h_sword', minQty: 1, maxQty: 1, weight: 4 },
    { itemId: 'uncut_sapphire', minQty: 1, maxQty: 1, weight: 8 },
  ],
});

addNpc({
  typeId: 'deadly_red_spider',
  name: 'Deadly red spider',
  examine: 'A venomous crimson arachnid guarding nests of Red spiders\' eggs.',
  modelId: 'giant_spider',
  scale: 1.05,
  combatLevel: 34,
  maxHp: 35,
  size: 2,
  attack: 30,
  strength: 30,
  defence: 30,
  maxHit: 4,
  attackSpeed: 4,
  aggressive: true,
  aggroRadius: 5,
  wanderRadius: 5,
  respawnTicks: 30,
  actions: ['Attack', 'Examine'],
  rareDrops: [{ itemId: 'red_spiders_eggs', minQty: 1, maxQty: 1, weight: 100 }],
});

addNpc({
  typeId: 'monk_of_zamorak',
  name: 'Monk of Zamorak',
  examine: 'A zealous crimson-robed guardian of the Wine of Zamorak.',
  modelId: 'dark_wizard',
  combatLevel: 22,
  maxHp: 15,
  size: 1,
  attack: 16,
  strength: 16,
  defence: 16,
  magic: 20,
  maxHit: 4,
  attackSpeed: 4,
  attackStyle: 'magic',
  attackRange: 7,
  aggressive: false,
  wanderRadius: 4,
  respawnTicks: 30,
  actions: ['Attack', 'Examine'],
  guaranteedDrops: [{ itemId: 'bones', minQty: 1, maxQty: 1 }],
  rareDrops: [
    { itemId: 'zamorak_monk_top', minQty: 1, maxQty: 1, weight: 28 },
    { itemId: 'zamorak_monk_bottom', minQty: 1, maxQty: 1, weight: 28 },
    { itemId: 'chaos_rune', minQty: 3, maxQty: 8, weight: 24 },
    { itemId: 'coins', minQty: 20, maxQty: 60, weight: 20 },
  ],
});

addNpc({
  typeId: 'wizard',
  name: 'Wizard',
  examine: 'A scholarly mage of the Wizards\' Tower.',
  modelId: 'dark_wizard',
  combatLevel: 9,
  maxHp: 14,
  size: 1,
  attack: 6,
  strength: 6,
  defence: 6,
  magic: 10,
  maxHit: 3,
  attackSpeed: 4,
  attackStyle: 'magic',
  attackRange: 7,
  wanderRadius: 4,
  respawnTicks: 30,
  actions: ['Attack', 'Examine'],
  guaranteedDrops: [{ itemId: 'bones', minQty: 1, maxQty: 1 }],
  rareDrops: [
    { itemId: 'wizard_hat', minQty: 1, maxQty: 1, weight: 20 },
    { itemId: 'wizard_robe_top', minQty: 1, maxQty: 1, weight: 20 },
    { itemId: 'wizard_robe_bottom', minQty: 1, maxQty: 1, weight: 20 },
    { itemId: 'air_rune', minQty: 10, maxQty: 25, weight: 30 },
    { itemId: 'mind_talisman', minQty: 1, maxQty: 1, weight: 15 },
    { itemId: 'water_talisman', minQty: 1, maxQty: 1, weight: 15 },
  ],
});

addNpc({
  typeId: 'mugger',
  name: 'Mugger',
  examine: 'A shifty cutpurse lurking in the alleyways.',
  modelId: 'highwayman',
  combatLevel: 6,
  maxHp: 8,
  size: 1,
  attack: 5,
  strength: 5,
  defence: 5,
  maxHit: 1,
  attackSpeed: 4,
  aggressive: true,
  aggroRadius: 3,
  wanderRadius: 4,
  respawnTicks: 25,
  actions: ['Attack', 'Examine'],
  guaranteedDrops: [{ itemId: 'bones', minQty: 1, maxQty: 1 }],
  rareDrops: [
    { itemId: 'coins', minQty: 5, maxQty: 25, weight: 60 },
    { itemId: 'rope', minQty: 1, maxQty: 1, weight: 25 },
    { itemId: 'cabbage', minQty: 1, maxQty: 1, weight: 15 },
  ],
});

addNpc({
  typeId: 'king_scorpion',
  name: 'King Scorpion',
  examine: 'A massive venomous desert scorpion guarding the Dwarven Mine & Crandor.',
  modelId: 'scorpion',
  scale: 1.35,
  combatLevel: 32,
  maxHp: 30,
  size: 1,
  attack: 28,
  strength: 28,
  defence: 28,
  maxHit: 4,
  attackSpeed: 4,
  aggressive: true,
  aggroRadius: 4,
  wanderRadius: 4,
  respawnTicks: 35,
  actions: ['Attack', 'Examine'],
});

addNpc({
  typeId: 'earth_warrior',
  name: 'Earth warrior',
  examine: 'A fierce elemental warrior patrolling Wilderness Edgeville Dungeon.',
  modelId: 'barbarian',
  combatLevel: 51,
  maxHp: 54,
  size: 1,
  attack: 42,
  strength: 42,
  defence: 42,
  maxHit: 6,
  attackSpeed: 4,
  aggressive: true,
  aggroRadius: 5,
  wanderRadius: 4,
  respawnTicks: 35,
  actions: ['Attack', 'Examine'],
  rareDrops: [
    { itemId: 'earth_rune', minQty: 15, maxQty: 40, weight: 40 },
    { itemId: 'nature_rune', minQty: 3, maxQty: 6, weight: 25 },
    { itemId: 'chaos_rune', minQty: 5, maxQty: 10, weight: 20 },
    { itemId: 'death_rune', minQty: 2, maxQty: 4, weight: 15 },
  ],
});

// ============================================================================
// 4. QUEST BOSSES & MINI-BOSSES (ALL 10 NEW QUESTS + MELZAR THE MAD!)
// ============================================================================
addNpc({
  typeId: 'melzar_the_mad',
  name: 'Melzar the Mad',
  examine: 'A cackling mad mage clutching the Magenta key of Melzar\'s Maze!',
  modelId: 'dark_wizard',
  combatLevel: 43,
  maxHp: 45,
  size: 1,
  attack: 32,
  strength: 32,
  defence: 32,
  magic: 38,
  maxHit: 6,
  attackSpeed: 4,
  attackStyle: 'magic',
  attackRange: 7,
  aggressive: true,
  aggroRadius: 6,
  wanderRadius: 3,
  respawnTicks: 50,
  questBossId: 'dragon_slayer',
  actions: ['Attack', 'Examine'],
  guaranteedDrops: [
    { itemId: 'bones', minQty: 1, maxQty: 1 },
    { itemId: 'magenta_key', minQty: 1, maxQty: 1 },
  ],
});

addNpc({
  typeId: 'ithoi_the_navigator',
  name: 'Ithoi the Navigator',
  examine: 'A scheming corsair mage faking illness to rob Captain Tock\'s crew!',
  modelId: 'dark_wizard',
  combatLevel: 35,
  maxHp: 35,
  size: 1,
  attack: 25,
  strength: 25,
  defence: 28,
  magic: 32,
  maxHit: 5,
  attackSpeed: 4,
  attackStyle: 'magic',
  attackRange: 7,
  wanderRadius: 2,
  respawnTicks: 40,
  questBossId: 'the_corsair_curse',
  actions: ['Talk-to', 'Attack', 'Examine'],
  guaranteedDrops: [{ itemId: 'bones', minQty: 1, maxQty: 1 }],
});

// Region alias used in karamja_crandor_corsair.ts!
addNpc({
  typeId: 'ithoi',
  name: 'Ithoi the Navigator',
  examine: 'A scheming corsair mage faking illness to rob Captain Tock\'s crew!',
  modelId: 'dark_wizard',
  combatLevel: 35,
  maxHp: 35,
  size: 1,
  attack: 25,
  strength: 25,
  defence: 28,
  magic: 32,
  maxHit: 5,
  attackSpeed: 4,
  attackStyle: 'magic',
  attackRange: 7,
  wanderRadius: 2,
  respawnTicks: 40,
  questBossId: 'the_corsair_curse',
  actions: ['Talk-to', 'Attack', 'Examine'],
  guaranteedDrops: [{ itemId: 'bones', minQty: 1, maxQty: 1 }],
});

addNpc({
  typeId: 'ancient_guardian',
  name: 'Ancient Guardian',
  examine: 'A towering Imcando stone sentinel protecting the entrance to Camdozaal!',
  modelId: 'hill_giant',
  scale: 0.9,
  combatLevel: 25,
  maxHp: 40,
  size: 2,
  attack: 22,
  strength: 24,
  defence: 22,
  maxHit: 4,
  attackSpeed: 4,
  aggressive: true,
  aggroRadius: 6,
  wanderRadius: 3,
  respawnTicks: 50,
  questBossId: 'below_ice_mountain',
  actions: ['Attack', 'Examine'],
  guaranteedDrops: [{ itemId: 'barronite_shards', minQty: 25, maxQty: 25 }],
});

addNpc({
  typeId: 'jonny_the_beard',
  name: 'Jonny the Beard',
  examine: 'A shifty Phoenix Gang rival nursing a pint at the Blue Moon Inn.',
  modelId: 'man',
  combatLevel: 2,
  maxHp: 8,
  size: 1,
  attack: 2,
  strength: 2,
  defence: 2,
  maxHit: 1,
  attackSpeed: 4,
  wanderRadius: 3,
  respawnTicks: 25,
  actions: ['Attack', 'Examine'],
  guaranteedDrops: [{ itemId: 'bones', minQty: 1, maxQty: 1 }],
});

addNpc({
  typeId: 'gardener',
  name: 'Gardener',
  examine: 'Oi! Keep off the Falador Park flowers!',
  modelId: 'man',
  combatLevel: 4,
  maxHp: 10,
  size: 1,
  attack: 4,
  strength: 4,
  defence: 4,
  maxHit: 2,
  attackSpeed: 4,
  aggressive: true,
  aggroRadius: 5,
  wanderRadius: 2,
  respawnTicks: 30,
  questBossId: 'pirates_treasure',
  actions: ['Attack', 'Examine'],
  guaranteedDrops: [{ itemId: 'bones', minQty: 1, maxQty: 1 }],
});

// ============================================================================
// 5. ALL 35 NEW F2P SHOPKEEPERS (+ REGION ALIASES -> ZERO BROKEN SPAWNS!)
// ============================================================================
addShopkeeper('shop_sheared_ram', 'Bartender', 'sheared_ram_pub', 'Serves frosty pints at The Sheared Ram pub in Lumbridge.');
addShopkeeper('diango', 'Diango', 'diango_toys', 'Runs Draynor Market\'s Toy Store — sells the Chronicle & Teleport cards!');
addShopkeeper('shop_diango', 'Diango', 'diango_toys', 'Runs Draynor Market\'s Toy Store — sells the Chronicle & Teleport cards!');
addShopkeeper('fortunato', 'Fortunato', 'fortunato_wines', 'Sells fine Jugs of Wine at Draynor Market.');
addShopkeeper('shop_fortunato', 'Fortunato', 'fortunato_wines', 'Sells fine Jugs of Wine at Draynor Market.');
addShopkeeper('shop_olivia', 'Olivia', 'lumbridge_general', 'Tends the bustling Draynor Seed & Market stall.', 'woman');
addShopkeeper('baraek', 'Baraek', 'baraek_furs', 'Varrock Square\'s fur trader — knows secrets about the Phoenix Gang.');
addShopkeeper('shop_jolly_boar', 'Bartender', 'jolly_boar_inn', 'Pours frothy pints at the Jolly Boar Inn north-east of Varrock.');
addShopkeeper('shop_dancing_donkey', 'Bartender', 'dancing_donkey_inn', 'Keeps the ale flowing at Varrock\'s Dancing Donkey Inn.');
addShopkeeper('sawmill_operator', 'Sawmill operator', 'sawmill_shop', 'Cuts fresh planks and sells nails at the Varrock Lumber Yard.');
addShopkeeper('scavvo', 'Scavvo', 'scavvo_rune_store', 'Sells high-grade Rune gear upstairs in the Champions\' Guild (32 QP).');
addShopkeeper('valaine', 'Valaine', 'valaine_champions', 'Runs Valaine\'s Shop of Champions upstairs in the Champions\' Guild.', 'woman');
addShopkeeper('shop_falador_general', 'Shop keeper', 'falador_general', 'Runs the Falador General Store.');
addShopkeeper('wayne', 'Wayne', 'wayne_chains', 'Chainmail specialist in Falador.');
addShopkeeper('flynn', 'Flynn', 'flynn_maces', 'Sells sturdy bronze through adamant maces in Falador.');
addShopkeeper('herquin', 'Herquin', 'herquin_gems', 'Falador\'s finest gem merchant.');
addShopkeeper('shop_rising_sun', 'Emily', 'rising_sun_inn', 'Serves Asgarnian Ale, Wizard\'s Mind Bomb & Dwarven Stout!', 'woman');
addShopkeeper('nurmof', 'Nurmof', 'nurmof_pickaxes', 'Sells Bronze through Rune Pickaxes inside the Dwarven Mine!', 'dwarf');
addShopkeeper('drogo', 'Drogo dwarf', 'drogo_mining', 'Buys and sells ores in the Dwarven Mine.', 'dwarf');
addShopkeeper('peksa', 'Peksa', 'peksa_helmets', 'Barbarian Village\'s helmet smith and merchant.', 'barbarian');
addShopkeeper('shop_edgeville_general', 'Shop keeper', 'edgeville_general', 'Runs the Edgeville General Store.');
addShopkeeper('wydin', 'Wydin', 'wydin_food', 'Owner of Wydin\'s Food Store in Port Sarim.');
addShopkeeper('grum', 'Grum', 'grum_gold', 'Buys and sells gold & gem jewellery in Port Sarim.');
addShopkeeper('brian_archery', 'Brian', 'brian_archery', 'Runs Brian\'s Archery Supplies in Rimmington.');
addShopkeeper('rommik', 'Rommik', 'rommik_crafting', 'Sells moulds, chisels, needles & thread in Rimmington!');
addShopkeeper('shop_rusty_anchor', 'Bartender', 'rusty_anchor_inn', 'Serves salty sea dogs at the Rusty Anchor Inn in Port Sarim.');
addShopkeeper('shop_al_kharid_general', 'Shop keeper', 'al_kharid_general', 'Runs the Al Kharid General Store.');
addShopkeeper('dommik', 'Dommik', 'dommik_crafting', 'Sells jewellery moulds, tiara moulds & crafting tools in Al Kharid.');
addShopkeeper('shop_dommik', 'Dommik', 'dommik_crafting', 'Sells jewellery moulds, tiara moulds & crafting tools in Al Kharid.');
addShopkeeper('louie_legs', 'Louie Legs', 'louie_legs', 'Sells armoured platelegs in Al Kharid.');
addShopkeeper('shop_louie_legs', 'Louie Legs', 'louie_legs', 'Sells armoured platelegs in Al Kharid.');
addShopkeeper('ranael', 'Ranael', 'ranael_skirts', 'Sells armoured plateskirts in Al Kharid.', 'woman');
addShopkeeper('shop_ranael', 'Ranael', 'ranael_skirts', 'Sells armoured plateskirts in Al Kharid.', 'woman');
addShopkeeper('karim', 'Karim', 'karim_kebabs', 'Sells famous 1-coin Kebabs in Al Kharid!');
addShopkeeper('shop_karim', 'Karim', 'karim_kebabs', 'Sells famous 1-coin Kebabs in Al Kharid!');
addShopkeeper('ali_morrisane', 'Ali Morrisane', 'ali_morrisane', 'Al Kharid\'s shrewd desert trader.');
addShopkeeper('shop_karamja_general', 'Shop keeper', 'karamja_general', 'Runs the Musa Point General Store on Karamja.');
addShopkeeper('zambo', 'Zambo', 'karamja_wines', 'Serves genuine Karamjan Rum (30 gp) at the Dead Man\'s Chest!');
addShopkeeper('shop_corsair_general', 'Shop keeper', 'corsair_general', 'Runs the Corsair Cove General Store.');
addShopkeeper('noterazzo', 'Noterazzo', 'bandit_duty_free', 'Runs the Wilderness Bandit Camp duty-free store (high alch buy prices!).', 'highwayman');
addShopkeeper('lundail', 'Lundail', 'lundail_runes', 'Sells runes beside the Wilderness Mage Arena!', 'dark_wizard');

// ============================================================================
// 6. ALL 10 MISSING QUEST CASTS, TUTORS, SALONS & CLASSIC TOWN NPCS
// ============================================================================
// Shield of Arrav
addFriendlyNpc('reldo', 'Reldo', 'Head librarian of Varrock Palace — knows lore and gives Strange devices.', 'guide');
addFriendlyNpc('straven', 'Straven', 'Lieutenant of the secretive Phoenix Gang in south Varrock.', 'highwayman');
addFriendlyNpc('katrine', 'Katrine', 'Leader of the Black Arm Gang in south-west Varrock.', 'woman');
addFriendlyNpc('curator_haig_halen', 'Curator Haig Halen', 'Curator of the prestigious Varrock Museum.', 'guide');
addFriendlyNpc('king_roald', 'King Roald', 'The noble ruler of Misthalin seated in Varrock Palace.', 'duke', { wanderRadius: 1 });
addFriendlyNpc('charlie_the_tramp', 'Charlie the Tramp', 'A scruffy vagrant near Varrock South Gate — assigns Beginner Clue tasks!', 'man');

// Prince Ali Rescue
addFriendlyNpc('hassan', 'Chancellor Hassan', 'Chief advisor to Emir Shah in Al Kharid Palace.', 'duke', { wanderRadius: 1 });
addFriendlyNpc('osman', 'Osman', 'Al Kharid\'s shadowy spymaster.', 'al_kharid_warrior', { wanderRadius: 1 });
addFriendlyNpc('lady_keli', 'Lady Keli', 'Notorious bandit leader holding Prince Ali in Draynor Jail.', 'woman', { wanderRadius: 1 });
addFriendlyNpc('guard_joe', 'Joe', 'A thirsty mercenary guarding Draynor Jail.', 'guard', { wanderRadius: 1 });
addFriendlyNpc('prince_ali', 'Prince Ali', 'The captive prince of Al Kharid locked inside Draynor Jail.', 'duke', { wanderRadius: 0 });
addFriendlyNpc('ned', 'Ned', 'An old Draynor sailor who makes rope and woollen wigs.', 'man', { wanderRadius: 1 });

// Black Knights' Fortress & The Knight's Sword
addFriendlyNpc('sir_amik_varze', 'Sir Amik Varze', 'Commander of the White Knights of Falador.', 'white_knight', { wanderRadius: 1 });
addFriendlyNpc('squire', 'Squire', 'Sir Vyvin\'s nervous young squire in Falador Castle courtyard.', 'guard', { wanderRadius: 2 });
addFriendlyNpc('thurgo', 'Thurgo', 'The last Imcando Dwarf — master smith and Redberry Pie fanatic!', 'dwarf', { wanderRadius: 1 });

// Witch's Potion & Pirate's Treasure
addFriendlyNpc('hetty', 'Hetty', 'A cackling dark witch living in Rimmington.', 'woman', { wanderRadius: 1 });
addFriendlyNpc('redbeard_frank', 'Redbeard Frank', 'A weathered pirate dreaming of Karamjan Rum at Port Sarim.', 'barbarian', { wanderRadius: 2 });
addFriendlyNpc('luthas', 'Luthas', 'Owner of the Musa Point Banana Plantation on Karamja.', 'man', { wanderRadius: 2 });

// Misthalin Mystery, The Corsair Curse, X Marks the Spot, Below Ice Mountain
addFriendlyNpc('abigale', 'Abigale', 'A distressed woman by the spooky manor in Lumbridge Swamp.', 'woman', { wanderRadius: 1 });
addFriendlyNpc('captain_tock', 'Captain Tock', 'Captain of the Corsair ship sailing between Port Sarim and Corsair Cove.', 'barbarian', { wanderRadius: 1, isShipCharter: true });
addFriendlyNpc('arsen', 'Arsen the Thief', 'One of Captain Tock\'s corsairs at Corsair Cove.', 'highwayman', { wanderRadius: 2 });
addFriendlyNpc('colin', 'Cabin Boy Colin', 'Keeps watch with a telescope at Corsair Cove.', 'man', { wanderRadius: 1 });
addFriendlyNpc('gnocci', 'Gnocci the Cook', 'Ship\'s cook of the Corsair crew.', 'cook', { wanderRadius: 1 });
addFriendlyNpc('veos', 'Veos', 'Captain from Great Kourend looking for a treasure hunter.', 'guide', { wanderRadius: 1 });
addFriendlyNpc('willow', 'Willow', 'Leader of the expedition to unlock the Ruins of Camdozaal!', 'woman', { wanderRadius: 2 });
addFriendlyNpc('checkal', 'Checkal', 'Barbarian Village\'s strongest muscle-flexing specialist.', 'barbarian', { wanderRadius: 2 });
addFriendlyNpc('burntof', 'Burntof', 'A dwarven locksmith enjoying ale at Falador\'s Rising Sun Inn.', 'dwarf', { wanderRadius: 1 });
addFriendlyNpc('marley', 'Marley', 'A sharp-eyed Varrock rogue who loves steak sandwiches.', 'highwayman', { wanderRadius: 2 });

// Lumbridge Combat Tutors, Makeover Salons & Iconic Classic Town NPCs
addFriendlyNpc('harlan_melee_tutor', 'Harlan', 'Lumbridge Melee Combat Tutor — hands out free training swords & shields!', 'guard', { wanderRadius: 1 });
addFriendlyNpc('melee_tutor', 'Harlan', 'Lumbridge Melee Combat Tutor — hands out free training swords & shields!', 'guard', { wanderRadius: 1 });
addFriendlyNpc('nemarti_ranged_tutor', 'Nemarti', 'Lumbridge Ranged Combat Tutor — hands out free training bows & arrows!', 'woman', { wanderRadius: 1 });
addFriendlyNpc('ranged_tutor', 'Nemarti', 'Lumbridge Ranged Combat Tutor — hands out free training bows & arrows!', 'woman', { wanderRadius: 1 });
addFriendlyNpc('mikasi_magic_tutor', 'Mikasi', 'Lumbridge Magic Combat Tutor — hands out 30 free Air & Mind runes!', 'dark_wizard', { wanderRadius: 1 });
addFriendlyNpc('magic_tutor', 'Mikasi', 'Lumbridge Magic Combat Tutor — hands out 30 free Air & Mind runes!', 'dark_wizard', { wanderRadius: 1 });

addFriendlyNpc('gypsy_aris', 'Gypsy Aris', 'Fortune teller in Varrock Square who foretells the rise of Delrith!', 'woman', { wanderRadius: 0 });
addFriendlyNpc('wyson_the_gardener', 'Wyson the gardener', 'Tends Falador Park and sells Woad leaves for 20 coins.', 'man', { wanderRadius: 3 });
addFriendlyNpc('millie_miller', 'Millie Miller', 'Head miller at Mill Lane Mill north-west of Lumbridge.', 'woman', { wanderRadius: 2 });
addFriendlyNpc('brother_jered', 'Brother Jered', 'Upstairs at Edgeville Monastery — blesses Silver Symbols into Holy Symbols!', 'monk', { wanderRadius: 2 });
addFriendlyNpc('abbot_langley', 'Abbot Langley', 'Head of the Edgeville Monastery (31 Prayer to enter the 1st-floor guild).', 'monk', { wanderRadius: 2 });
addFriendlyNpc('barfy_bill', 'Barfy Bill', 'Master canoe-maker beside the River Lum in Lumbridge!', 'man', { wanderRadius: 1 });
addFriendlyNpc('hairdresser', 'Hairdresser', 'Falador\'s stylish barber — haircuts & beards for 2,000 gp!', 'man', { wanderRadius: 1 });
addFriendlyNpc('makeover_mage', 'Makeover Mage', 'Arcane stylist south-west of Falador — gender & skin makeovers!', 'dark_wizard', { wanderRadius: 1 });
addFriendlyNpc('count_check', 'Count Check', 'Polite vampyre in Lumbridge Graveyard who teleports you to the Stronghold of Security.', 'count_draynor', { wanderRadius: 1 });
addFriendlyNpc('gertrude', 'Gertrude', 'Cat lover living west of Varrock near the Cooks\' Guild.', 'woman', { wanderRadius: 2 });
addFriendlyNpc('head_chef', 'Head chef', 'Master of the Cooks\' Guild west of Varrock (32 Cooking + Chef\'s hat).', 'cook', { wanderRadius: 2 });
addFriendlyNpc('martin_master_gardener', 'Martin the Master Gardener', 'Expert farmer standing beside Draynor Market.', 'man', { wanderRadius: 2 });

// ============================================================================
// MATERIALIZE IMMUTABLE NpcArchetype[] (typeIndex >= 200) & EXISTING PATCHES
// ============================================================================
export const F2P_EXTRA_NPC_START_INDEX = 200;

export const F2P_EXTRA_NPC_TYPES: readonly NpcArchetype[] = RAW_EXTRA_NPCS.map((raw, idx) => ({
  typeId: raw.typeId,
  typeIndex: F2P_EXTRA_NPC_START_INDEX + idx,
  name: raw.name,
  examine: raw.examine,
  modelId: raw.modelId,
  scale: raw.scale,
  combatLevel: raw.combatLevel,
  maxHp: raw.maxHp,
  size: raw.size,
  attack: raw.attack ?? 1,
  strength: raw.strength ?? 1,
  defence: raw.defence ?? 1,
  magic: raw.magic ?? 1,
  ranged: raw.ranged ?? 1,
  stabDef: raw.stabDef ?? 0,
  slashDef: raw.slashDef ?? 0,
  crushDef: raw.crushDef ?? 0,
  magicDef: raw.magicDef ?? 0,
  rangedDef: raw.rangedDef ?? 0,
  maxHit: raw.maxHit ?? 1,
  attackSpeed: raw.attackSpeed ?? 4,
  attackStyle: raw.attackStyle ?? 'melee',
  attackRange: raw.attackRange ?? 1,
  aggressive: raw.aggressive ?? false,
  aggroRadius: raw.aggroRadius ?? 0,
  wanderRadius: raw.wanderRadius ?? 3,
  respawnTicks: raw.respawnTicks ?? 30,
  undead: raw.undead,
  alwaysAggressive: raw.alwaysAggressive,
  actions: raw.actions,
  guaranteedDrops: raw.guaranteedDrops,
  rareDrops: raw.rareDrops,
  pickpocket: raw.pickpocket,
  shopId: raw.shopId,
  dialogueId: raw.dialogueId,
  isBanker: raw.isBanker,
  isGeClerk: raw.isGeClerk,
  isTanner: raw.isTanner,
  isDairyCow: raw.isDairyCow,
  isShearableSheep: raw.isShearableSheep,
  isShipCharter: raw.isShipCharter,
  questBossId: raw.questBossId,
}));

export const F2P_EXTRA_NPC_BY_TYPE: Record<string, NpcArchetype> = Object.fromEntries(
  F2P_EXTRA_NPC_TYPES.map((a) => [a.typeId, a])
);

// Authentic fixes for existing shared/npcs.ts archetypes (real rigged models + real OSRS stats & drops!)
export const F2P_EXISTING_NPC_PATCHES: Record<
  string,
  {
    modelId?: string;
    combatLevel?: number;
    maxHp?: number;
    extraRareDrops?: DropEntry[];
  }
> = {
  // Wire our brand-new Wave-1 rigged GLBs (replacing highwayman/goblin placeholders!)
  black_knight: { modelId: 'black_knight' },
  minotaur: {
    modelId: 'minotaur',
    extraRareDrops: [
      { itemId: 'right_skull_half', minQty: 1, maxQty: 1, weight: 6 },
      { itemId: 'mind_talisman', minQty: 1, maxQty: 1, weight: 4 },
    ],
  },
  // Fix Restless Ghost Skeleton Warlock level (Lvl 13, 17 HP)
  skeleton_warlock: { combatLevel: 13, maxHp: 17 },
  // Add Mind Talisman & Giant/Mossy Key visibility in drop tables
  hill_giant: {
    extraRareDrops: [
      { itemId: 'giant_key', minQty: 1, maxQty: 1, weight: 2 },
      { itemId: 'mind_talisman', minQty: 1, maxQty: 1, weight: 3 },
    ],
  },
  moss_giant: {
    extraRareDrops: [{ itemId: 'mossy_key', minQty: 1, maxQty: 1, weight: 2 }],
  },
  imp: {
    extraRareDrops: [{ itemId: 'mind_talisman', minQty: 1, maxQty: 1, weight: 5 }],
  },
};

/**
 * Clean 1-call merger for shared/npcs.ts:
 * Registers all missing F2P monsters, wildlife, bosses, shopkeepers, and quest NPCs
 * into NPC_BY_TYPE (and optionally NPC_ARCHETYPES) and patches existing placeholder models/stats.
 */
export function registerF2pNpcExpansion(
  npcByType: Record<string, NpcArchetype>,
  npcArchetypes?: NpcArchetype[]
): number {
  let added = 0;
  for (const arch of F2P_EXTRA_NPC_TYPES) {
    if (!npcByType[arch.typeId]) {
      npcByType[arch.typeId] = arch;
      if (npcArchetypes) npcArchetypes.push(arch);
      added++;
    }
  }
  // Legacy alias for deduplicated Ogress Warrior (avoids duplicate Wiki drop rows & frees 1 Uint8 wire slot for Hans!)
  if (npcByType.ogress && !npcByType.ogress_warrior) {
    npcByType.ogress_warrior = npcByType.ogress;
  }
  for (const [typeId, patch] of Object.entries(F2P_EXISTING_NPC_PATCHES)) {
    const target = npcByType[typeId];
    if (!target) continue;
    if (patch.modelId) target.modelId = patch.modelId;
    if (patch.combatLevel !== undefined) target.combatLevel = patch.combatLevel;
    if (patch.maxHp !== undefined) target.maxHp = patch.maxHp;
    if (patch.extraRareDrops && patch.extraRareDrops.length > 0) {
      const existingIds = new Set((target.rareDrops ?? []).map((d) => d.itemId));
      const toAppend = patch.extraRareDrops.filter((d) => !existingIds.has(d.itemId));
      if (toAppend.length > 0) {
        target.rareDrops = [...(target.rareDrops ?? []), ...toAppend];
      }
    }
  }
  return added;
}
