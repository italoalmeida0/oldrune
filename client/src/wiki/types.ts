// Strictly typed contract for `public/wiki-data.json` consumed by `/wiki` (`client/src/wiki/*`).

export interface WikiMeta {
  brand: string;
  domain: string;
  github: string;
  license: string;
  generatedAt: string;
  atlas: {
    image: string;
    width: number;
    height: number;
    cellWidth: number;
    cellHeight: number;
  };
  counts: {
    items: number;
    npcs: number;
    bosses: number;
    quests: number;
    questPoints: number;
    playableSkills: number;
    totalSkills: number;
    shops: number;
    spells: number;
    prayers: number;
    dungeons: number;
  };
}

export interface WikiItemBonuses {
  stabAtk?: number;
  slashAtk?: number;
  crushAtk?: number;
  magicAtk?: number;
  rangedAtk?: number;
  stabDef?: number;
  slashDef?: number;
  crushDef?: number;
  magicDef?: number;
  rangedDef?: number;
  meleeStr?: number;
  rangedStr?: number;
  magicDmgPct?: number;
  prayer?: number;
}

export interface WikiItem {
  id: string;
  numericId: number;
  name: string;
  examine: string;
  value: number;
  highAlch: number;
  lowAlch: number;
  weightKg: number;
  stackable: boolean;
  tradeable: boolean;
  noteable: boolean;
  equipSlot: string | null;
  twoHanded: boolean;
  attackSpeed: number | null;
  attackRange: number | null;
  weaponStyle: string | null;
  metalTier: string;
  healAmount: number | null;
  reqLevels: Record<string, number> | null;
  bonuses: WikiItemBonuses | null;
  specialAttack: {
    id: string;
    name: string;
    energyCost: number;
    accuracyMult: number;
    damageMult: number;
    hits: number;
  } | null;
  icon: [number, number];
  droppedBy: {
    npcId: string;
    name: string;
    portrait: string;
    combatLevel: number;
    chance: number;
    minQty: number;
    maxQty: number;
  }[];
  soldBy: {
    shopId: string;
    name: string;
    price: number;
    qty: number;
  }[];
}

export interface WikiNpc {
  typeId: string;
  name: string;
  modelId: string;
  portrait: string;
  examine: string;
  combatLevel: number;
  maxHp: number;
  maxHit: number;
  attackSpeed: number;
  attackStyle: string;
  aggressive: boolean;
  respawnTicks: number;
  isBoss: boolean;
  isBanker: boolean;
  isGeClerk: boolean;
  shopId: string | null;
  spawnCount: number;
  locations: string[];
  drops: {
    itemId: string;
    itemName: string;
    minQty: number;
    maxQty: number;
    chance: number;
  }[];
  pickpocket: {
    reqLevel: number;
    xp: number;
    coins: number;
    failDamage: number;
    stunTicks: number;
  } | null;
}

export interface WikiQuest {
  id: string;
  name: string;
  difficulty: 'Novice' | 'Intermediate';
  startNpcId: string;
  startNpcName: string;
  startNpcModelId: string;
  startNpcPortrait: string;
  startLocation: string;
  locationImage: string;
  completeStage: number;
  questPoints: number;
  xpRewards: Record<string, number>;
  itemRewards: { itemId: string; itemName: string; qty: number }[];
  unlockText: string | null;
  stages: Record<string, string[]>;
}

export interface WikiSkill {
  id: string;
  name: string;
  shortName: string;
  playable: boolean;
  summary: string;
  tips: string;
  categories: {
    name: string;
    entries: { lvl: number; itemId: string; label: string; sub?: string }[];
  }[];
}

export interface ShopKeeper {
  typeId: string;
  name: string;
  modelId: string;
  portrait: string;
  locations: string[];
}

export interface WikiShop {
  id: string;
  name: string;
  isGeneralStore: boolean;
  locationImage: string;
  keepers: ShopKeeper[];
  stock: {
    itemId: string;
    itemName: string;
    qty: number;
    buyPrice: number;
    sellPrice: number;
  }[];
}

export interface WikiSpell {
  id: string;
  name: string;
  level: number;
  kind: string;
  baseXp: number;
  maxHit: number;
  castTicks: number;
  autocastable: boolean;
  undeadOnly: boolean;
  colorHex: string;
  description: string;
  runes: { itemId: string; itemName: string; qty: number }[];
}

export interface WikiPrayer {
  id: string;
  name: string;
  level: number;
  drainEffect: number;
  group: string;
  excludesGroups: string[];
  atkMult: number | null;
  strMult: number | null;
  defMult: number | null;
  rngMult: number | null;
  magMult: number | null;
  protectStyle: string | null;
  description: string;
}

export interface DungeonMonster {
  typeId: string;
  name: string;
  modelId: string;
  portrait: string;
  combatLevel: number;
  isBoss: boolean;
  count: number;
}

export interface WikiDungeon {
  id: string;
  name: string;
  image: string;
  category: string;
  entrance: string;
  description: string;
  highlights: string[];
  monsters: DungeonMonster[];
  ores: string[];
  safeZone: boolean;
}

export interface WikiData {
  meta: WikiMeta;
  items: WikiItem[];
  npcs: WikiNpc[];
  quests: WikiQuest[];
  skills: WikiSkill[];
  shops: WikiShop[];
  spells: WikiSpell[];
  prayers: WikiPrayer[];
  dungeons: WikiDungeon[];
}
