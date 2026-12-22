// Strictly typed bidirectional knowledge-graph contract for `public/wiki-data.json`
// consumed by `/wiki` (`client/src/wiki/*`).

export type WikiLocationKind = 'location' | 'dungeon';

export interface WikiLocalizedText {
  en: string;
  'pt-BR': string;
  es: string;
}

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
    obtainableItems: number;
    unobtainableItems: number;
    npcs: number;
    bosses: number;
    quests: number;
    questPoints: number;
    playableSkills: number;
    totalSkills: number;
    shops: number;
    spells: number;
    prayers: number;
    locations: number;
    dungeons: number;
    clueRewards: number;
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

export interface WikiItemQuestUse {
  questId: string;
  questName: string;
  role: 'required' | 'reward' | 'obtained';
  qty: number;
}

export interface WikiItemRecipeInput {
  itemId: string;
  itemName: string;
  qty: number;
}

export interface WikiItemCreatedBy {
  skillId: string;
  level: number;
  xp: number;
  method: string;
  methodPt?: string;
  methodEs?: string;
  outputQty: number;
  inputs: WikiItemRecipeInput[];
}

export interface WikiItemUsedInRecipe {
  skillId: string;
  level: number;
  xp: number;
  method: string;
  methodPt?: string;
  methodEs?: string;
  outputItemId: string;
  outputItemName: string;
  qty: number;
}

export interface WikiItemGroundSpawn {
  locationId: string;
  locationName: string;
  locationKind: WikiLocationKind;
  zoneName: string;
  plane: number;
  x: number;
  z: number;
  qty: number;
  respawnTicks: number;
}

export interface WikiItemSpellUse {
  spellId: string;
  spellName: string;
  level: number;
  role: 'rune' | 'staff';
  qty: number;
}

export interface WikiItemClueReward {
  tier: 'Beginner';
  chance: number;
  oneIn: number;
  minQty: number;
  maxQty: number;
}

export interface WikiItemNpcGrant {
  npcId: string;
  npcName: string;
  portrait: string;
  locationId: string;
  locationName: string;
  locationKind: WikiLocationKind;
  costGp?: number;
  requirement?: string;
  requirementPt?: string;
  requirementEs?: string;
  questId?: string;
  questName?: string;
}

export interface WikiItemWorldGathering {
  method: string;
  methodPt: string;
  methodEs: string;
  skillId?: string;
  reqLevel?: number;
  xp?: number;
  locationId?: string;
  locationName?: string;
  locationKind?: WikiLocationKind;
  notes?: string;
  notesPt?: string;
  notesEs?: string;
}

export interface WikiItemDerivedFrom {
  kind: 'potion_dose' | 'food_bite' | 'burnt_food' | 'unfermented' | 'container';
  parentItemId: string;
  parentItemName: string;
  note: string;
  notePt: string;
  noteEs: string;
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
  obtainable: boolean;
  unobtainableReason?: WikiLocalizedText;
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
    locationId: string;
    locationName: string;
    locationKind: WikiLocationKind;
  }[];
  usedInQuests: WikiItemQuestUse[];
  createdBy: WikiItemCreatedBy[];
  usedInRecipes: WikiItemUsedInRecipe[];
  groundSpawns: WikiItemGroundSpawn[];
  usedBySpells: WikiItemSpellUse[];
  clueRewards: WikiItemClueReward[];
  npcGrants: WikiItemNpcGrant[];
  worldGathering: WikiItemWorldGathering[];
  derivedFrom: WikiItemDerivedFrom[];
  otherSources: string[];
  otherSourcesLocalized?: WikiLocalizedText[];
}

export interface WikiNpcLocationLink {
  locationId: string;
  locationName: string;
  kind: WikiLocationKind;
  count: number;
  coords: [number, number, number][];
}

export interface WikiNpcQuestRef {
  questId: string;
  questName: string;
  role: 'starter' | 'involved';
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
  shopName: string | null;
  spawnCount: number;
  locations: string[];
  locationLinks: WikiNpcLocationLink[];
  involvedQuests: WikiNpcQuestRef[];
  weakness: string | null;
  combatTips: string | null;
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

export interface WikiQuestRequiredItem {
  itemId: string;
  itemName: string;
  qty: number;
  howToGet: string;
  howToGetPt?: string;
  howToGetEs?: string;
}

export interface WikiQuestRecommendedItem {
  itemId: string;
  itemName: string;
  note: string;
}

export interface WikiQuestNpcRef {
  typeId: string;
  name: string;
  portrait: string;
  role: 'starter' | 'involved';
}

export interface WikiQuestLocationRef {
  id: string;
  name: string;
  kind: WikiLocationKind;
}

export interface WikiQuestWalkthroughSubStep {
  id: string;
  hint: string;
  hintPt?: string;
  hintEs?: string;
  actionVerb?: string;
  targetName: string;
  targetNpcId?: string;
  targetNpcName?: string;
  targetObjectName?: string;
  targetItemId?: string;
  locationId: string;
  locationName: string;
  locationKind: WikiLocationKind;
  coords: [number, number, number];
  dialogueHint?: string[];
  requiredItems: { itemId: string; itemName: string; qty: number }[];
}

export interface WikiQuestWalkthroughStep {
  stage: number;
  title: string;
  titlePt?: string;
  titleEs?: string;
  detailedTip?: string;
  detailedTipPt?: string;
  detailedTipEs?: string;
  description: string[];
  targetName?: string;
  targetNpcId?: string;
  targetNpcName?: string;
  locationId: string;
  locationName: string;
  locationKind: WikiLocationKind;
  coords: [number, number, number];
  dialogueHint?: string[];
  requiredItems: { itemId: string; itemName: string; qty: number }[];
  subSteps?: WikiQuestWalkthroughSubStep[];
}

export interface WikiQuest {
  id: string;
  name: string;
  difficulty: 'Novice' | 'Intermediate';
  length: 'Short' | 'Medium' | 'Long';
  startNpcId: string;
  startNpcName: string;
  startNpcModelId: string;
  startNpcPortrait: string;
  startLocation: string;
  startLocationId: string;
  startCoords: [number, number, number];
  locationImage: string;
  completeStage: number;
  questPoints: number;
  requiredQp: number;
  requiredSkills: Record<string, number>;
  requiredItems: WikiQuestRequiredItem[];
  recommendedItems: WikiQuestRecommendedItem[];
  involvedNpcs: WikiQuestNpcRef[];
  relatedLocations: WikiQuestLocationRef[];
  walkthroughSteps: WikiQuestWalkthroughStep[];
  xpRewards: Record<string, number>;
  itemRewards: { itemId: string; itemName: string; qty: number }[];
  unlockText: string | null;
  stages: Record<string, string[]>;
}

export interface WikiLocationFacility {
  kind: string;
  label: string;
  labelPt?: string;
  labelEs?: string;
  count: number;
  coords: [number, number, number][];
}

export interface WikiLocationNpcRef {
  typeId: string;
  name: string;
  portrait: string;
  combatLevel: number;
  isBoss: boolean;
  isBanker: boolean;
  shopId: string | null;
  shopName: string | null;
  count: number;
}

export interface WikiLocationTransport {
  method: string;
  methodPt?: string;
  methodEs?: string;
  requirement?: string;
  requirementPt?: string;
  requirementEs?: string;
  notes?: string;
  notesPt?: string;
  notesEs?: string;
}

export interface WikiLocation {
  id: string;
  name: string;
  region: string;
  category: 'City' | 'Town' | 'Hub' | 'Island' | 'Wilderness' | 'Realm';
  categoryPt: string;
  categoryEs: string;
  image: string;
  safeZone: boolean;
  centerCoords: [number, number, number];
  summary: string;
  summaryPt: string;
  summaryEs: string;
  description: string;
  descriptionPt: string;
  descriptionEs: string;
  subAreas: string[];
  subAreasPt: string[];
  subAreasEs: string[];
  transport: WikiLocationTransport[];
  facilities: WikiLocationFacility[];
  shops: { id: string; name: string; isGeneralStore: boolean; keeperName: string | null }[];
  npcs: WikiLocationNpcRef[];
  monsters: WikiLocationNpcRef[];
  quests: { id: string; name: string; difficulty: string; role: 'start' | 'visited' }[];
  groundSpawns: {
    itemId: string;
    itemName: string;
    qty: number;
    plane: number;
    x: number;
    z: number;
  }[];
  connectedDungeons: { id: string; name: string; entrance: string }[];
  skillingResources: {
    trees: string[];
    rocks: string[];
    fishing: string[];
    stalls: string[];
  };
}

export interface WikiSkillTrainingBracket {
  levelRange: string;
  method: string;
  methodPt: string;
  methodEs: string;
  xpPerAction: number;
  targetItemId?: string;
  targetItemName?: string;
  locationId?: string;
  locationName?: string;
  locationKind?: WikiLocationKind;
  npcId?: string;
  npcName?: string;
  notes: string;
  notesPt: string;
  notesEs: string;
}

export interface WikiSkillMethod {
  id: string;
  name: string;
  level: number;
  xp: number;
  category: string;
  iconItemId?: string;
  iconKind?: 'item' | 'spell' | 'npc' | 'skill';
  iconKey?: string;
  npcId?: string;
  spellId?: string;
}

export interface WikiSkill {
  id: string;
  name: string;
  shortName: string;
  playable: boolean;
  summary: string;
  summaryPt: string;
  summaryEs: string;
  tips: string;
  tipsPt: string;
  tipsEs: string;
  trainingBrackets: WikiSkillTrainingBracket[];
  methods: WikiSkillMethod[];
  questXpRewards: { questId: string; questName: string; xp: number }[];
  categories: {
    name: string;
    namePt?: string;
    nameEs?: string;
    entries: {
      lvl: number;
      itemId: string;
      label: string;
      labelPt?: string;
      labelEs?: string;
      sub?: string;
      subPt?: string;
      subEs?: string;
    }[];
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
  locationId: string;
  locationName: string;
  locationKind: WikiLocationKind;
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
  parentLocationId: string;
  parentLocationName: string;
  centerCoords: [number, number, number];
  description: string;
  highlights: string[];
  monsters: DungeonMonster[];
  ores: string[];
  facilities: WikiLocationFacility[];
  shops: { id: string; name: string }[];
  groundSpawns: {
    itemId: string;
    itemName: string;
    qty: number;
    plane: number;
    x: number;
    z: number;
  }[];
  relatedQuests: { id: string; name: string }[];
  safeZone: boolean;
}

export interface WikiClueTableEntry {
  tier: 'Beginner';
  itemId: string;
  itemName: string;
  icon: [number, number];
  value: number;
  minQty: number;
  maxQty: number;
  weight: number;
  chance: number;
  oneIn: number;
}

export interface WikiData {
  meta: WikiMeta;
  items: WikiItem[];
  npcs: WikiNpc[];
  quests: WikiQuest[];
  locations: WikiLocation[];
  skills: WikiSkill[];
  shops: WikiShop[];
  spells: WikiSpell[];
  prayers: WikiPrayer[];
  dungeons: WikiDungeon[];
  clueTable: WikiClueTableEntry[];
}
