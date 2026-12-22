// Generates `public/wiki-data.json` straight from authoritative `shared/` registries & `buildWorldMap()`.
// Produces a 100% bidirectional OSRS Wiki knowledge graph (Items <-> NPCs <-> Quests <-> Locations <-> Dungeons <-> Shops <-> Skills <-> Spells).
// Strictly Node/Bun headless (ZERO DOM/browser imports) so it runs cleanly inside Docker/Coolify builds!

import fs from 'node:fs';
import path from 'node:path';
import {
  ALL_ITEMS,
  ITEMS_BY_ID,
  SHOPS,
  COOKING_RECIPES,
  SMELTING_RECIPES,
  SMITHING_RECIPES,
  CRAFTING_RECIPES,
  F2P_POTTERY_RECIPES,
  F2P_JEWELLERY_RECIPES,
  F2P_AMULET_STRING_MAP,
  FISHING_METHODS,
  MINING_ROCKS,
  WOODCUTTING_TREES,
  RUNECRAFT_ALTARS,
  BEGINNER_CLUE_REWARDS,
  BARROWS_REWARD_ITEMS,
  DEFENDER_LADDER,
  NPC_ARCHETYPES,
  NPC_BY_TYPE,
  NPC_SPAWNS,
  QUESTS,
  MAX_QUEST_POINTS,
  SPELLS,
  STAFF_INFINITE_RUNE,
  PRAYERS,
  SKILL_IDS,
  SKILL_META,
  AGILITY_OBSTACLES,
  WAVE6_FLETCHING_RECIPES,
  WAVE6_BOW_STRINGING_RECIPES,
  WAVE6_HERBLORE_RECIPES,
  buildWorldMap,
  getZoneAt,
} from '../shared/index.js';
import { SHOP_KEEPER_TO_SHOP_ID } from '../shared/shops_f2p_expansion.js';
import { BONUS_SHOP_KEEPER_TO_SHOP_ID } from '../shared/bonus_expansion.js';
import { WAVE6_SHOP_KEEPER_TO_SHOP_ID } from '../shared/wave6_endgame.js';
import { QUEST_HELPER_DEFS } from '../shared/questHelperData.js';
import { SKILL_CALCULATOR_METHODS } from '../shared/skillCalculatorData.js';
import type {
  WikiData,
  WikiDungeon,
  WikiItem,
  WikiItemCreatedBy,
  WikiItemGroundSpawn,
  WikiItemQuestUse,
  WikiItemSpellUse,
  WikiItemUsedInRecipe,
  WikiLocation,
  WikiLocationFacility,
  WikiLocationKind,
  WikiLocationNpcRef,
  WikiNpc,
  WikiNpcLocationLink,
  WikiNpcQuestRef,
  WikiQuest,
  WikiQuestLocationRef,
  WikiQuestNpcRef,
  WikiQuestRecommendedItem,
  WikiQuestRequiredItem,
  WikiQuestWalkthroughStep,
  WikiQuestWalkthroughSubStep,
  WikiShop,
  WikiSkill,
  WikiSkillMethod,
  WikiSkillTrainingBracket,
} from '../client/src/wiki/types.js';

const ROOT = path.resolve(import.meta.dir, '..');
const ATLAS_PATH = path.join(ROOT, 'public/assets/icons/items_atlas.json');
const OUT_PATH = path.join(ROOT, 'public/wiki-data.json');

interface AtlasJson {
  width: number;
  height: number;
  cellWidth: number;
  cellHeight: number;
  frames: Record<string, { x: number; y: number; w: number; h: number }>;
}

const EXTRA_SHOP_KEEPERS: Record<string, string> = {
  fairy_shopkeeper: 'zanaris_dragon_market',
  lidio: 'warriors_guild_food',
  jatix: 'taverley_herblore_shop',
};

function resolveShopId(npcTypeId: string, archShopId?: string): string | undefined {
  return (
    archShopId ??
    SHOP_KEEPER_TO_SHOP_ID[npcTypeId] ??
    BONUS_SHOP_KEEPER_TO_SHOP_ID[npcTypeId] ??
    EXTRA_SHOP_KEEPERS[npcTypeId] ??
    WAVE6_SHOP_KEEPER_TO_SHOP_ID[npcTypeId]
  );
}

const NPC_PORTRAIT_FALLBACKS: Record<string, string> = {
  death_reaper: 'dark_wizard',
};

function npcPortraitPath(modelId?: string): string {
  const raw = modelId || 'man';
  const primary = path.join(ROOT, `public/assets/wiki/npcs/${raw}.webp`);
  if (fs.existsSync(primary)) {
    return `/assets/wiki/npcs/${raw}.webp`;
  }
  const fb = NPC_PORTRAIT_FALLBACKS[raw] ?? 'man';
  return `/assets/wiki/npcs/${fb}.webp`;
}

// ============================================================================
// 1. CANONICAL 14 OVERWORLD REGIONS & CITIES (First-Class WikiLocation Specs)
// ============================================================================

interface LocationSpec {
  id: string;
  name: string;
  region: string;
  category: WikiLocation['category'];
  safeZone: boolean;
  centerCoords: [number, number, number];
  summary: string;
  description: string;
  subAreas: string[];
  transport: { method: string; requirement?: string; notes?: string }[];
}

const LOCATION_SPECS: readonly LocationSpec[] = [
  {
    id: 'lumbridge',
    name: 'Lumbridge',
    region: 'Misthalin',
    category: 'Town',
    safeZone: true,
    centerCoords: [0, 450, 825],
    summary:
      'Peaceful starting town on the banks of River Lum, home to Lumbridge Castle, beginner skilling spots, and multiple novice quests.',
    description:
      'Lumbridge is the iconic starting town for adventurers arriving from Tutorial Island and the default respawn destination. Anchored by Duke Horacio’s three-storey Lumbridge Castle (with a top-floor Bank, 1st-floor Spinning Wheel, and ground-floor Cook-o-matic Range), the town features a Church, General Store, Furnace, Combat Tutors, River Lum Canoe Station, and sprawling farms, cows, chickens, goblins, and Lumbridge Swamp to the south.',
    subAreas: [
      'Lumbridge Castle (Ground, 1st & 2nd Floors)',
      'Lumbridge Church & Graveyard',
      'Lumbridge Swamp',
      'Mill Lane Mill & Fred’s Sheep Farm',
      'East Lumbridge Cow & Chicken Farms',
    ],
    transport: [
      { method: 'Home Teleport (H)', notes: 'Free 16-tick ritual back to Lumbridge Castle Courtyard.' },
      { method: 'Lumbridge Teleport', requirement: '31 Magic (3 Air, 1 Earth, 1 Law rune)' },
      { method: 'River Lum Canoe Station', requirement: '12+ Woodcutting', notes: 'Sail north to Champions’ Guild, Barbarian Village, Edgeville, or Wilderness Pond.' },
      { method: 'Al Kharid Toll Gate', notes: '10 coins east across River Lum (free after Prince Ali Rescue).' },
    ],
  },
  {
    id: 'varrock',
    name: 'Varrock',
    region: 'Misthalin',
    category: 'City',
    safeZone: true,
    centerCoords: [0, 448, 591],
    summary:
      'Bustling capital of Misthalin featuring two major Banks, Varrock Palace, Anvils, specialty shops, Champions’ Guild, and classic quests.',
    description:
      'Varrock is the largest walled capital in F2P Gielinor. Its bustling central square surrounds a stone fountain and connects to Varrock West and East Banks, Aubury’s Rune Shop, Zaff’s Staves, Thessalia’s Fine Clothes, Horvik’s Armoury, Lowe’s Archery, the Varrock Anvils, Blue Moon Inn, Varrock Palace, and the nearby Champions’ Guild, Lumber Yard, Digsite, and Paterdomus Temple.',
    subAreas: [
      'Varrock Central Square & Fountain',
      'Varrock West & East Banks',
      'Varrock Palace & Courtyard',
      'Champions’ Guild (South of Varrock)',
      'Lumber Yard & Sawmill',
      'Digsite, Exam Centre & Paterdomus Temple',
      'Cooks’ Guild (NW Corner)',
    ],
    transport: [
      { method: 'Varrock Teleport', requirement: '25 Magic (3 Air, 1 Fire, 1 Law rune)', notes: 'Lands directly in Varrock Central Square.' },
      { method: 'Chronicle Teleport', notes: 'Teleports directly outside the Champions’ Guild south of Varrock.' },
      { method: 'River Lum Canoe', requirement: '12+ Woodcutting', notes: 'Disembark at the Champions’ Guild Canoe Station.' },
      { method: 'North-West Gate', notes: 'Direct road into the Grand Exchange plaza and Edgeville.' },
    ],
  },
  {
    id: 'grand_exchange',
    name: 'Grand Exchange',
    region: 'Misthalin',
    category: 'Hub',
    safeZone: true,
    centerCoords: [0, 395, 548],
    summary:
      'Central player-driven trading hub in north-west Varrock with automated buy/sell offers, instant banking, and price checking.',
    description:
      'The Grand Exchange is Gielinor’s premier economic hub, located just north-west of Varrock West Bank. Adventurers can place up to 6 concurrent Buy and Sell offers across all tradeable items with the Grand Exchange Clerks, withdraw or deposit at the inner Bankers, check live market guide prices, and access Varrock, Edgeville, and Cooks’ Guild in seconds.',
    subAreas: [
      'Grand Exchange Central Trading Plaza',
      'Grand Exchange Bank Booths',
      'North-West Edgeville Shortcut Wall',
    ],
    transport: [
      { method: 'Varrock Teleport', requirement: '25 Magic', notes: 'Walk north-west from Varrock Central Square.' },
      { method: 'Edgeville River Path', notes: 'Short walk east from Edgeville Bank.' },
    ],
  },
  {
    id: 'falador',
    name: 'Falador',
    region: 'Asgarnia',
    category: 'City',
    safeZone: true,
    centerCoords: [0, 196, 676],
    summary:
      'White-walled fortress city of Asgarnia housing the White Knights’ Castle, two Banks, Mining Guild entrance, Crafting Guild, and Falador Park.',
    description:
      'Falador gleams with white stone walls and manicured gardens, governed by the White Knights of Saradomin. It offers both West and East Banks, a Furnace, Hairdresser & Makeover salons, Falador Park (entrance to the Giant Mole Lair), immediate northern access to the Dwarven Mine, Doric’s Anvils, Goblin Village, and Black Knights’ Fortress, plus the Crafting Guild and Dark Wizards’ Tower to the south-west.',
    subAreas: [
      'Falador Central Square & White Knights’ Castle',
      'Falador West & East Banks',
      'Falador Park & Mole Hills',
      'Falador South Farms & Crafting Guild',
      'Goblin Village & Doric’s Hut (North)',
      'Black Knights’ Fortress & Dark Wizards’ Tower',
    ],
    transport: [
      { method: 'Falador Teleport', requirement: '37 Magic (3 Air, 1 Water, 1 Law rune)', notes: 'Lands directly outside White Knights’ Castle.' },
      { method: 'South Road', notes: 'Direct road south to Port Sarim, Rimmington, and Draynor Village.' },
    ],
  },
  {
    id: 'al_kharid',
    name: 'Al Kharid',
    region: 'Kharidian Desert',
    category: 'City',
    safeZone: true,
    centerCoords: [0, 526, 860],
    summary:
      'Sun-baked desert emirate east of Lumbridge famous for its bank-side Furnace, Ellis the Tanner, Scimitar & Silk shops, and the Duel Arena.',
    description:
      'Reached through the eastern gate across River Lum, Al Kharid is a desert trading stronghold ruled from the Al Kharid Palace. Its close proximity between the Al Kharid Bank, Furnace, and Ellis’s Tannery makes it a prime Crafting and Smelting hub. Surrounding desert landmarks include Zeke’s Scimitars, Louie’s Armoured Legs, the Silk Stall, Duel Arena, Mage Training Arena, Shantay Pass, and Citharede Abbey.',
    subAreas: [
      'Al Kharid Palace & Bank',
      'Al Kharid Bazaar, Furnace & Tannery',
      'Al Kharid Mining Chasm (Scorpion Pit)',
      'Duel Arena & Mage Training Arena',
      'Shantay Pass & Citharede Abbey',
    ],
    transport: [
      { method: 'Al Kharid Toll Gate', notes: '10 gp from Lumbridge (free after Prince Ali Rescue).' },
      { method: 'North Desert Road', notes: 'Walk north past the Duel Arena and Fire Altar toward Varrock East.' },
    ],
  },
  {
    id: 'draynor',
    name: 'Draynor Village',
    region: 'Misthalin',
    category: 'Town',
    safeZone: true,
    centerCoords: [0, 312, 792],
    summary:
      'Woodland lakeside village between Lumbridge and Port Sarim featuring bank-side Willow Trees, Draynor Rooftop Agility, Aggie, Ned, Draynor Manor, and Wizards’ Tower.',
    description:
      'Draynor Village sits nestled along the forested coast west of Lumbridge. Its bank stands steps away from Willow Trees and coastal Fishing spots, while the marketplace hosts Diango, Fortunato, Ned, Aggie the Witch, Morgan, and the Wise Old Man. Directly north looms the haunted Draynor Manor (Vampyre Slayer & Ernest the Chicken), while a stone causeway south leads to the iconic Wizards’ Tower.',
    subAreas: [
      'Draynor Market, Bank & Willow Pond',
      'Draynor Village Rooftop Agility Course',
      'Draynor Manor (North)',
      'Wizards’ Tower & Causeway (South)',
    ],
    transport: [
      { method: 'West Road from Lumbridge', notes: 'Direct path west from Lumbridge Castle.' },
      { method: 'East Road from Port Sarim / Falador', notes: 'Connects directly into Draynor Market.' },
    ],
  },
  {
    id: 'port_sarim',
    name: 'Port Sarim',
    region: 'Asgarnia',
    category: 'Town',
    safeZone: true,
    centerCoords: [0, 242, 820],
    summary:
      'Bustling coastal seaport offering charter ships to Karamja and Corsair Cove, the Lady Lumbridge to Crandor, Rimmington, and Mudskipper Point.',
    description:
      'Port Sarim is Asgarnia’s premier harbor, lined with wooden piers, specialty nautical shops (Gerrant’s Fishing, Betty’s Magic Emporium, Brian’s Battleaxes, Wydin’s Food Store, Grum’s Gold Exchange), the Rusty Anchor Pub, and Port Sarim Jail (Wormbrain). Nearby coastal territories include Rimmington and its rich multi-ore Mine, Melzar’s Maze, Clan Camp, Mudskipper Point, and the Asgarnian Ice Dungeon.',
    subAreas: [
      'Port Sarim Docks & Piers',
      'Port Sarim Shops & Jail',
      'Rimmington & Rimmington Mine',
      'Melzar’s Maze & Clan Camp',
      'Mudskipper Point',
    ],
    transport: [
      { method: 'Karamja Charter Ship', notes: 'Speak to Seaman Lorris on the southern pier (30 gp).' },
      { method: 'Corsair Cove Ship', notes: 'Speak to Captain Tock to sail to Corsair Cove.' },
      { method: 'The Lady Lumbridge', requirement: 'Dragon Slayer (Stage 4)', notes: 'Sails directly to Crandor Island.' },
    ],
  },
  {
    id: 'edgeville',
    name: 'Edgeville',
    region: 'Misthalin',
    category: 'Town',
    safeZone: true,
    centerCoords: [0, 319, 522],
    summary:
      'Frontier town bordering the Wilderness Ditch, prized for its bank-side Furnace, Yew Trees, Edgeville Dungeon, Oziach’s Hut, and Edgeville Monastery.',
    description:
      'Edgeville sits just south of the Wilderness Ditch on the west bank of River Lum. It serves as the primary staging point for Wilderness expeditions, Edgeville Dungeon (Hill Giants, Obor, Vannaka Slayer Master), and high-efficiency Smelting/Jewellery crafting at its Furnace steps from Edgeville Bank. Just west stand Oziach’s Rune Platebody hut and the serene Edgeville Monastery (+2 Prayer bonus altar!).',
    subAreas: [
      'Edgeville Bank, Furnace & Yew Grove',
      'Edgeville Ruins & Dungeon Trapdoor',
      'Oziach’s Armour Hut',
      'Edgeville Monastery (West)',
    ],
    transport: [
      { method: 'River Lum Canoe Station', requirement: '27+ Woodcutting', notes: 'Direct river access from Lumbridge, Champions’ Guild, and Barbarian Village.' },
      { method: 'Grand Exchange / Varrock Path', notes: 'Short walk west from the Grand Exchange.' },
      { method: 'Wilderness Ditch', notes: 'Cross north into Level 1 Wilderness.' },
    ],
  },
  {
    id: 'barbarian_village',
    name: 'Barbarian Village',
    region: 'Misthalin',
    category: 'Town',
    safeZone: true,
    centerCoords: [0, 308, 595],
    summary:
      'Historic river settlement (Gunnarsgrunn) famous for Trout & Salmon fly-fishing, the Stronghold of Security, Peksa’s Helmet Shop, and Ice Mountain.',
    description:
      'Barbarian Village (also known as Gunnarsgrunn) lies along River Lum between Varrock and Falador. Adventurers flock here for rapid Fly Fishing (Trout & Salmon) beside an eternal campfire, Tin and Coal mining, Pottery crafting, and descending into the four-floor Stronghold of Security (10,000 gp + Fancy/Fighting Boots). Just north-west rises snowy Ice Mountain, home to the Oracle, Dwarven Mine ladder, Ruins of Camdozaal, and the Frozen Crevice into God Wars Dungeon.',
    subAreas: [
      'Barbarian Village Longhall & Fishing Pier',
      'Stronghold of Security Entrance',
      'Ice Mountain Summit & Oracle Camp',
      'Dwarven Mine Surface Ladder & Camdozaal Portal',
    ],
    transport: [
      { method: 'River Lum Canoe Station', requirement: '12+ Woodcutting', notes: 'Links directly to Lumbridge, Champions’ Guild, Edgeville, and Wilderness Pond.' },
      { method: 'Skull Sceptre Teleport', notes: 'Assembled from Stronghold of Security drops.' },
    ],
  },
  {
    id: 'karamja',
    name: 'Karamja',
    region: 'Karamja',
    category: 'Island',
    safeZone: true,
    centerCoords: [0, 96, 885],
    summary:
      'Tropical island paradise featuring Lobster & Swordfish piers, Karamja Volcano, TzHaar Fight Cave, Crandor Island, and Corsair Cove.',
    description:
      'Karamja is a lush tropical archipelago south-west of Port Sarim. Musa Point offers a bustling General Store, Luthas’s Banana Plantation, Karamja Spirits bar, and Gielinor’s iconic F2P Lobster & Swordfish Fishing Pier. Inland rises the active Karamja Volcano (housing Lesser Demons, Elvarg’s Crandor tunnel, and the TzHaar Fight Cave entrance), with volcanic Crandor Island to the north and Corsair Cove (and its lucrative Ogress Dungeon) to the south.',
    subAreas: [
      'Musa Point Dock, Plantation & Fishing Pier',
      'Karamja Volcano Crater & TzHaar Entrance',
      'Crandor Island (North)',
      'Corsair Cove & Bank (South)',
    ],
    transport: [
      { method: 'Port Sarim Charter Ship', notes: '30 gp fare via Seaman Lorris / Customs Officer.' },
      { method: 'Corsair Cove Ship', notes: 'Sail directly with Captain Tock from Port Sarim.' },
      { method: 'The Lady Lumbridge', requirement: 'Dragon Slayer (Stage 4)', notes: 'Direct voyage to Crandor Island.' },
    ],
  },
  {
    id: 'wilderness',
    name: 'The Wilderness',
    region: 'Wilderness',
    category: 'Wilderness',
    safeZone: false,
    centerCoords: [0, 385, 245],
    summary:
      'Dangerous PvP wasteland north of the Wilderness Ditch containing Runite rocks, Greater Demons, Red Dragons, Chaos Temple, Lava Maze, and Mage Bank.',
    description:
      'Stretching north beyond the Wilderness Ditch (z < 420), The Wilderness is a lawless ash-covered frontier where players can engage in PvP combat scaled by Wilderness Level (Level 1 to 56). High risk brings unmatched rewards: Level 50 Runite ore veins, Big Bones at the Boneyard, Chaos Temple Prayer Altar, Lava Maze Muddy Chest, King Black Dragon Lair lever, Wilderness Obelisks, Bandit Camp General Store, and the 100% safe Mage Bank Underground Cavern.',
    subAreas: [
      'Wilderness Ditch & Dark Warriors’ Fortress',
      'Chaos Temple & Boneyard (Multi-Combat)',
      'Wilderness Volcano & Bandit Camp',
      'Lava Maze & KBD Lever (Multi-Combat)',
      'Red Dragon Isle & Demonic Ruins (Multi-Combat)',
      'Mage Arena, Rogues’ Castle & Frozen Waste Plateau',
      'Daemonheim Coast (East)',
    ],
    transport: [
      { method: 'Wilderness Ditch', notes: 'Cross north from Edgeville, Grand Exchange, or Varrock.' },
      { method: 'Waka Canoe', requirement: '57 Woodcutting', notes: 'Sails directly to the Wilderness Pond (Level 35 Wilderness).' },
      { method: 'Wilderness Obelisks', notes: 'Activate ancient teleport obelisks to jump between Wilderness levels.' },
    ],
  },
  {
    id: 'taverley',
    name: 'Taverley & Burthorpe',
    region: 'Asgarnia Highlands',
    category: 'Town',
    safeZone: true,
    centerCoords: [0, 124, 547],
    summary:
      'Druidic and martial highlands north-west of Falador hosting Druidic Ritual (Herblore), Warriors’ Guild (Defenders), and Taverley Dungeon.',
    description:
      'Nestled west of Ice Mountain and Goblin Village, Taverley is the tranquil lakeside home of the Guthixian Druids (Kaqemeex, Sanfew, and Jatix’s Herblore Shop) where adventurers begin Druidic Ritual to master Herblore. Immediately north lie Burthorpe, Death Plateau, and the elite Warriors’ Guild — where melee veterans battle Cyclopes to climb the Bronze-to-Dragon Defender ladder — while Taverley Dungeon stretches beneath the southern hills.',
    subAreas: [
      'Taverley Village & Druids’ Circle',
      'Taverley Herblore Shop & Dungeon Ladder',
      'Burthorpe & Death Plateau',
      'Warriors’ Guild (Cyclops Arena & Bank)',
    ],
    transport: [
      { method: 'North-West Road from Falador', notes: 'Walk north-west through Taverley Gate from Falador West.' },
    ],
  },
  {
    id: 'zanaris',
    name: 'Zanaris',
    region: 'Fairy Realm',
    category: 'Realm',
    safeZone: true,
    centerCoords: [0, 985, 958],
    summary:
      'Moonlit cyan fairy realm reached via Lost City, housing the Zanaris Dragon Market, Sacred Dramen Tree, Fairy Ring, and full Banking.',
    description:
      'Zanaris is the otherworldly city of the Fairies, accessible by entering the Lumbridge Swamp shed while wielding a Dramen Staff (unlocked via Lost City). Bathed in turquoise moonlight, Zanaris features a full Bank, the Fairy Ring network, the Sacred Dramen Tree (guarded by the Tree Spirit), and the exclusive Zanaris Dragon Market selling Dragon Longswords, Dragon Daggers, and rare weaponry.',
    subAreas: [
      'Zanaris Market Plaza & Dragon Market',
      'Zanaris Bank',
      'Fairy Ring Hub',
      'Sacred Dramen Tree Glade',
    ],
    transport: [
      { method: 'Lumbridge Swamp Shed Portal', requirement: 'Lost City quest + Dramen Staff equipped' },
      { method: 'Fairy Ring Network', requirement: 'Dramen Staff equipped' },
    ],
  },
  {
    id: 'tutorial_island',
    name: 'Tutorial Island',
    region: 'Tutorial Island',
    category: 'Island',
    safeZone: true,
    centerCoords: [0, 736, 980],
    summary:
      'Guided beginner island introducing every core skill, banking, quests, prayer, combat, and magic before sailing to Lumbridge.',
    description:
      'Every new adventurer begins their journey on Tutorial Island in the south-east sea. Nine classic instructors — Gielinor Guide, Survival Expert, Master Chef, Quest Guide, Mining Instructor, Combat Instructor, Account Guide, Brother Brace, and Magic Instructor — teach Woodcutting, Firemaking, Fishing, Cooking, Mining, Smithing, Melee, Ranged, Banking, Prayer, and Magic before teleporting graduates directly to Lumbridge Courtyard.',
    subAreas: [
      'Gielinor Guide House & Survival Pond',
      'Master Chef Kitchen & Quest House',
      'Tutorial Island Cavern (Mining & Combat)',
      'Bank, Chapel & Magic Instructor Tower',
    ],
    transport: [
      { method: 'Magic Instructor Teleport', notes: 'Graduates new adventurers directly to Lumbridge Castle Courtyard.' },
    ],
  },
];

const LOCATION_BY_ID = new Map(LOCATION_SPECS.map((l) => [l.id, l]));

const BOSS_NPC_IDS = new Set([
  'elvarg_dragon',
  'obor',
  'bryophyta',
  'count_draynor',
  'delrith',
  'king_black_dragon',
  'giant_mole',
  'tztok_jad',
  'general_graardor',
  'dharok',
  'ahrim',
  'karil',
  'verac',
  'torag',
  'guthan',
  'tree_spirit',
  'ancient_guardian',
  'melzar_the_mad',
]);

// ============================================================================
// 2. CANONICAL 35 UNDERGROUND REALMS & POCKET DIMENSIONS
// ============================================================================

interface DungeonSpec {
  id: string;
  name: string;
  category:
    | 'F2P Dungeon'
    | 'Stronghold of Security'
    | 'Runecrafting Altar'
    | 'Boss Lair'
    | 'Bonus & Endgame';
  parentLocationId: string;
  entrance: string;
  description: string;
  rect: [number, number, number, number]; // [minX, maxX, minZ, maxZ]
  highlights: string[];
}

const DUNGEON_SPECS: readonly DungeonSpec[] = [
  {
    id: 'tutorial_cavern',
    name: 'Tutorial Island Cavern',
    category: 'F2P Dungeon',
    parentLocationId: 'tutorial_island',
    entrance: 'Ladder inside Tutorial Island Quest House',
    description:
      'Sculpted ochre mining and combat cavern where new adventurers learn Mining, Smithing, Melee, and Ranged against Giant Rats.',
    rect: [820, 896, 8, 60],
    highlights: ['Tin & Copper Rocks', 'Furnace & Bronze Anvils', 'Giant Rat Combat Pen', 'Mining & Combat Instructors'],
  },
  {
    id: 'lumbridge_cellar',
    name: 'Lumbridge Castle Cellar',
    category: 'F2P Dungeon',
    parentLocationId: 'lumbridge',
    entrance: 'Trapdoor in Lumbridge Castle Kitchen (Ground Floor)',
    description:
      'Compact recessed masonry cellar beneath Lumbridge Castle housing the Culinaromancer Chest (Bank Chest) and an eastern rock breach into the Lumbridge Swamp Caves.',
    rect: [928, 1002, 8, 60],
    highlights: ['Culinaromancer Bank Chest', 'Eastern Breach to Lumbridge Swamp Caves', 'Giant Rats & Giant Spiders'],
  },
  {
    id: 'lumbridge_swamp_caves',
    name: 'Lumbridge Swamp Caves',
    category: 'F2P Dungeon',
    parentLocationId: 'lumbridge',
    entrance: 'Dark Hole in Lumbridge Swamp OR Eastern Breach inside Lumbridge Cellar',
    description:
      'Organic charcoal-stone mountain cavern carved with murky bog-teal pools, glowing swamp mushrooms, and tapered floor-to-ceiling stalagmites.',
    rect: [2, 68, 304, 358],
    highlights: ['Two-Way Link to Lumbridge Cellar', 'Giant Frogs & Flesh Crawlers', 'Giant Spiders & Scorpions'],
  },
  {
    id: 'draynor_sewers',
    name: 'Draynor Sewers',
    category: 'F2P Dungeon',
    parentLocationId: 'draynor',
    entrance: 'Sewer Trapdoor in Draynor Village (south of Bank)',
    description:
      'Recessed L-shaped brown-stone drainage tunnel lined with cylindrical sewer pipes, a stone footbridge, and low-level undead training pockets.',
    rect: [69, 114, 304, 345],
    highlights: ['Cylindrical Stone Drain Pipes', 'Sewer Footbridge', 'Zombies, Skeletons & Giant Rats'],
  },
  {
    id: 'wizards_tower_basement',
    name: "Wizards' Tower Basement",
    category: 'F2P Dungeon',
    parentLocationId: 'draynor',
    entrance: "Ladder inside Wizards' Tower (Ground Floor)",
    description:
      'Subterranean arcane study of Archmage Sedridor featuring a direct Rune Essence Mine teleport portal and the Muddy Skull altar for The Restless Ghost.',
    rect: [820, 886, 590, 652],
    highlights: ['Archmage Sedridor (Rune Mysteries)', 'Rune Essence Mine Portal', 'Muddy Skull Altar (The Restless Ghost)'],
  },
  {
    id: 'draynor_manor_basement',
    name: 'Draynor Manor 6-Lever Basement',
    category: 'F2P Dungeon',
    parentLocationId: 'draynor',
    entrance: 'Ladder behind the secret bookcase in Draynor Manor',
    description:
      'Multi-chamber stone puzzle cellar housing Levers A–F and the locked Oil Can chamber required to complete Ernest the Chicken.',
    rect: [924, 978, 476, 570],
    highlights: ['Levers A–F Puzzle', 'Oil Can Ground Spawn', 'Ernest the Chicken Quest'],
  },
  {
    id: 'count_draynor_crypt',
    name: 'Count Draynor Crypt',
    category: 'Boss Lair',
    parentLocationId: 'draynor',
    entrance: 'Stairs down inside Draynor Manor East Wing',
    description:
      'Intimate crimson-draped gothic vault housing Count Draynor’s stone coffin atop a stepped marble plinth. Bring a Stake, Hammer, and Garlic!',
    rect: [980, 1020, 476, 570],
    highlights: ['Count Draynor Boss (Vampyre Slayer)', '8 Crimson Velvet Drapes', 'Stepped Coffin Plinth'],
  },
  {
    id: 'varrock_sewers',
    name: 'Varrock Sewers & Bryophyta Lair',
    category: 'F2P Dungeon',
    parentLocationId: 'varrock',
    entrance: 'Manhole east of Varrock Palace OR tunnel from Edgeville Dungeon',
    description:
      'Vaulted sewer canals with arched stone bridges leading west into a mossy emerald cavern inhabited by Moss Giants and the F2P boss Bryophyta.',
    rect: [924, 1020, 254, 352],
    highlights: ['Bryophyta Boss Lair (Mossy Key)', 'Moss Giants & Deadly Red Spiders', 'Connected to Edgeville Dungeon'],
  },
  {
    id: 'edgeville_dungeon',
    name: 'Edgeville Dungeon & Obor Lair',
    category: 'F2P Dungeon',
    parentLocationId: 'edgeville',
    entrance: 'Trapdoor in Edgeville Ruins OR Brass Key Shed west of Varrock',
    description:
      'Two-wing subterranean complex combining stone-walled northern passages (Vannaka Slayer Master, Chaos Druids) with a sculpted ochre Hill Giant cavern and Obor’s boss gate.',
    rect: [820, 918, 254, 352],
    highlights: ['Obor Hill Giant Boss (Giant Key)', 'Vannaka Slayer Master', 'Hill Giants & Chaos Druids', 'Brass Key Shortcut'],
  },
  {
    id: 'dwarven_mine',
    name: 'Dwarven Mine & Mining Guild',
    category: 'F2P Dungeon',
    parentLocationId: 'falador',
    entrance: 'Stairs north of Falador, Ladder on Ice Mountain, or Mining Guild Ladder (60 Mining)',
    description:
      'Warm yellow-ochre subterranean mine crisscrossed by minecart rails and limestone columns, featuring Nurmof’s Pickaxe Shop, Drogo’s Mining Emporium, and the rich Level-60 Mining Guild.',
    rect: [820, 918, 362, 466],
    highlights: ['45+ Coal, Mithril & Adamantite Veins', 'Nurmof & Drogo Shops', 'Level-60 Mining Guild', 'Minecart Railway Loop'],
  },
  {
    id: 'asgarnian_ice_dungeon',
    name: 'Asgarnian Ice Dungeon',
    category: 'F2P Dungeon',
    parentLocationId: 'port_sarim',
    entrance: 'Trapdoor at Mudskipper Point (south of Port Sarim)',
    description:
      'Curving natural cave transitioning from an ochre Pirate and Hobgoblin canyon into a frosted glacial cavern of Ice Warriors, Ice Giants, and rare Blurite Ore.',
    rect: [924, 1020, 362, 460],
    highlights: ['Blurite Ore (The Knight’s Sword)', 'Ice Giants & Ice Warriors', 'Pirates & Hobgoblins'],
  },
  {
    id: 'melzars_maze_basement',
    name: "Melzar's Maze Basement",
    category: 'F2P Dungeon',
    parentLocationId: 'port_sarim',
    entrance: "Trapdoor inside Melzar's Maze (west of Rimmington)",
    description:
      'Subterranean maze vault guarded by undead and a Lesser Demon protecting the Melzar Map Chest for Dragon Slayer I.',
    rect: [69, 114, 346, 392],
    highlights: ['Melzar Map Chest (Dragon Slayer I)', 'Lesser Demon Chamber', 'Undead Labyrinth'],
  },
  {
    id: 'corsair_cove_dungeon',
    name: 'Corsair Cove Ogress Dungeon',
    category: 'F2P Dungeon',
    parentLocationId: 'karamja',
    entrance: 'Stairs on Corsair Cove coastline (unlocks via The Corsair Curse)',
    description:
      'Deep moss-floored cliff grotto famous for its central stone bone-pit altar ring, wide wooden chasm bridge, and lucrative Ogress Warrior & Shaman drops.',
    rect: [894, 1018, 590, 672],
    highlights: ['Ogress Warriors & Shamans (Top F2P Loot)', 'Central Bone-Pit Safespot Ring', 'Wooden Chasm Bridge'],
  },
  {
    id: 'ruins_of_camdozaal',
    name: 'Ruins of Camdozaal',
    category: 'F2P Dungeon',
    parentLocationId: 'barbarian_village',
    entrance: 'Ancient Portal beneath Ice Mountain (Below Ice Mountain quest)',
    description:
      'Ancient subterranean Imcando dwarven city framed by terraced lavender-slate cliffs, hosting Barronite mining, sacred fishing waters, Chaos Golems, and Ramarno’s Forge.',
    rect: [820, 918, 682, 780],
    highlights: ['Barronite Veins & Barronite Mace', 'Sacred Fishing Cave', 'Chaos Golems & Ancient Vault', 'Prayer Altar & Bank'],
  },
  {
    id: 'karamja_volcano_crandor',
    name: 'Karamja Volcano & Elvarg’s Lair',
    category: 'Boss Lair',
    parentLocationId: 'karamja',
    entrance: 'Rope down Karamja Volcano crater OR Crandor Island dungeon entrance',
    description:
      'Volcanic ochre ridge network suspended over a molten lava sea. Pass through the secret brick wall to reach Crandor Tunnel and climb the crumbling barricade into Elvarg’s dragon arena.',
    rect: [820, 918, 476, 580],
    highlights: ['Elvarg Dragon Boss (Dragon Slayer I)', 'Lesser Demons & Deadly Red Spiders', 'Secret Wall Shortcut', 'TzHaar Magma Rift'],
  },
  {
    id: 'stronghold_f1_war',
    name: 'Stronghold of Security — F1: Vault of War',
    category: 'Stronghold of Security',
    parentLocationId: 'barbarian_village',
    entrance: 'Hole in the center of Barbarian Village',
    description:
      'First level of the Stronghold of Security: dark charcoal ribbed-stone combat trenches gated by Security Quiz Doors leading to the Gift of Peace (2,000 gp + Flap emote).',
    rect: [820, 915, 70, 152],
    highlights: ['Gift of Peace (2,000 gp + Flap Emote)', 'Minotaurs, Wolves & Goblins', 'Right Skull Half Drop'],
  },
  {
    id: 'stronghold_f2_famine',
    name: 'Stronghold of Security — F2: Catacomb of Famine',
    category: 'Stronghold of Security',
    parentLocationId: 'barbarian_village',
    entrance: 'Ladder down from Stronghold F1: Vault of War',
    description:
      'Desiccated sandy-ochre labyrinth of winding dusty corridors inhabited by Flesh Crawlers, Zombies, and Giant Rats guarding the Grain of Plenty (3,000 gp + Slap Head emote).',
    rect: [924, 1020, 70, 152],
    highlights: ['Grain of Plenty (3,000 gp + Slap Head Emote)', 'Flesh Crawlers (Top F2P AFK XP)', 'Bottom of Sceptre Drop'],
  },
  {
    id: 'stronghold_f3_pestilence',
    name: 'Stronghold of Security — F3: Pit of Pestilence',
    category: 'Stronghold of Security',
    parentLocationId: 'barbarian_village',
    entrance: 'Ladder down from Stronghold F2: Catacomb of Famine',
    description:
      'Toxic emerald-moss hills speckled with glowing spores surrounding sunken bog pits of Catablepons, Giant Spiders, and Scorpions around the Box of Health (5,000 gp + Idea emote).',
    rect: [820, 915, 162, 244],
    highlights: ['Box of Health (5,000 gp + Idea Emote)', 'Catablepons & Giant Spiders', 'Top of Sceptre Drop'],
  },
  {
    id: 'stronghold_f4_death',
    name: 'Stronghold of Security — F4: Sepulchre of Death',
    category: 'Stronghold of Security',
    parentLocationId: 'barbarian_village',
    entrance: 'Ladder down from Stronghold F3: Pit of Pestilence',
    description:
      'Crimson-rimmed obsidian ossuary patrolled by Ankous, Ghosts, and Skeletons guarding the Cradle of Life — claim your choice of Fancy Boots or Fighting Boots!',
    rect: [924, 1020, 162, 244],
    highlights: ['Cradle of Life (Fancy or Fighting Boots + Stomp Emote)', 'Ankous (Death & Blood-tier F2P Drops)', 'Left Skull Half Drop'],
  },
  {
    id: 'rune_essence_mine',
    name: 'Rune Essence Mine',
    category: 'Runecrafting Altar',
    parentLocationId: 'varrock',
    entrance: 'Teleport via Aubury (Varrock Rune Shop) or Archmage Sedridor (Wizards’ Tower Basement)',
    description:
      'Snow-white glacial X-shaped mountain basin featuring four towering spiraling Rune Essence spires connected by wooden minecart walkways and return portals.',
    rect: [924, 1020, 682, 780],
    highlights: ['4 Giant Rune Essence Spires', 'Zero Combat Hazards', 'Instant Return Portals to Varrock / Wizards’ Tower'],
  },
  {
    id: 'air_altar',
    name: 'Air Runecrafting Altar',
    category: 'Runecrafting Altar',
    parentLocationId: 'falador',
    entrance: 'Air Mysterious Ruins south of Falador (requires Air Talisman or Air Tiara)',
    description:
      'Sunlit emerald woodland island crowned by a +7m grassy mountain mesa and four monolithic Stonehenge trilithon arches.',
    rect: [820, 884, 792, 860],
    highlights: ['Level 1 Runecrafting (5 XP/ess)', '2x at Lvl 11 · 3x at 22 · 4x at 33', 'Air Tiara Infusion'],
  },
  {
    id: 'mind_altar',
    name: 'Mind Runecrafting Altar',
    category: 'Runecrafting Altar',
    parentLocationId: 'falador',
    entrance: 'Mind Mysterious Ruins NW of Falador near Ice Mountain (Mind Talisman/Tiara)',
    description:
      'Surreal sunken monochrome chessboard crater carved inside a flat slate-grey terrace encircled by ancient standing obelisks.',
    rect: [888, 952, 792, 860],
    highlights: ['Level 2 Runecrafting (5.5 XP/ess)', '2x at Lvl 14 · 3x at 28', 'Mind Tiara Infusion'],
  },
  {
    id: 'water_altar',
    name: 'Water Runecrafting Altar',
    category: 'Runecrafting Altar',
    parentLocationId: 'lumbridge',
    entrance: 'Water Mysterious Ruins in Lumbridge Swamp (Water Talisman/Tiara)',
    description:
      'Tranquil cerulean lagoon archipelago dotted with bright emerald islets and floating water-lilies around the central Water Altar.',
    rect: [956, 1020, 792, 860],
    highlights: ['Level 5 Runecrafting (6 XP/ess)', '2x at Lvl 19 · 3x at 38', 'Water Tiara Infusion'],
  },
  {
    id: 'earth_altar',
    name: 'Earth Runecrafting Altar',
    category: 'Runecrafting Altar',
    parentLocationId: 'varrock',
    entrance: 'Earth Mysterious Ruins NE of Varrock (Earth Talisman/Tiara)',
    description:
      'Deep sculpted golden-ochre quarry bowl rimmed by steep dirt cliffs and rounded cave boulders encircling a raised central earthen dome.',
    rect: [820, 884, 870, 938],
    highlights: ['Level 9 Runecrafting (6.5 XP/ess)', '2x at Lvl 26 · 3x at 52', 'Earth Tiara Infusion'],
  },
  {
    id: 'fire_altar',
    name: 'Fire Runecrafting Altar',
    category: 'Runecrafting Altar',
    parentLocationId: 'al_kharid',
    entrance: 'Fire Mysterious Ruins north of Al Kharid Duel Arena (Fire Talisman/Tiara)',
    description:
      'Jagged volcanic obsidian crags and charred trees rising from a blistering molten orange-gold lava sea.',
    rect: [888, 952, 870, 938],
    highlights: ['Level 14 Runecrafting (7 XP/ess)', 'Fastest F2P Runecrafting XP', 'Fire Tiara Infusion'],
  },
  {
    id: 'body_altar',
    name: 'Body Runecrafting Altar',
    category: 'Runecrafting Altar',
    parentLocationId: 'barbarian_village',
    entrance: 'Body Mysterious Ruins west of Barbarian Village (Body Talisman/Tiara)',
    description:
      'Otherworldly plum-rose plateau carved into a crimson-veined anatomical heart crater surrounding the central trilithon altar.',
    rect: [956, 1020, 870, 938],
    highlights: ['Level 20 Runecrafting (7.5 XP/ess)', '2x at Lvl 46 · 3x at 92', 'Body Tiara Infusion'],
  },
  {
    id: 'mage_bank_cavern',
    name: 'Mage Bank Underground Cavern',
    category: 'Bonus & Endgame',
    parentLocationId: 'wilderness',
    entrance: 'Pull the Mage Bank Cavern Lever inside the Deep Wilderness Mage Arena hut',
    description:
      '100% safe subterranean sanctuary beneath Level 56 Wilderness! Features full banking, Lundail’s Rune Shop, Kolodion, and a Sparkling Pool teleporting into the Chamber of the Three Gods (pray for Saradomin, Guthix, or Zamorak God Capes!).',
    rect: [2, 68, 359, 392],
    highlights: ['100% Safe Deep-Wildy Bank', 'Sparkling Pool -> 3 God Statues (Free God Capes!)', 'Lundail’s Rune Shop & Kolodion'],
  },
  {
    id: 'kbd_lair',
    name: 'King Black Dragon Lair',
    category: 'Boss Lair',
    parentLocationId: 'wilderness',
    entrance: 'Pull the KBD Lever deep inside the Wilderness Lava Maze (safe non-Wildy boss arena!)',
    description:
      'Scorched earthen crater rimmed by four bubbling corner lava pockets where the legendary three-headed King Black Dragon guards the Dragon Pickaxe and Draconic Visage.',
    rect: [818, 864, 940, 978],
    highlights: ['King Black Dragon (Lv 276)', 'Safe Non-PvP Boss Crater', 'Drops Dragon Pickaxe, Visage & Black D’hide'],
  },
  {
    id: 'giant_mole_lair',
    name: 'Falador Giant Mole Lair',
    category: 'Boss Lair',
    parentLocationId: 'falador',
    entrance: 'Dig on any Mole Hill in Falador Park with a Spade',
    description:
      'Organic winding subterranean dirt burrow labyrinth where the Giant Mole tunnels between chambers, dropping Mole Claws, Mole Skins, and Bird Nests.',
    rect: [868, 946, 940, 978],
    highlights: ['Giant Mole Boss (Lv 230)', 'Looping Burrow Tunnels', 'Mole Claws, Skins & Bird Nests'],
  },
  {
    id: 'zanaris',
    name: 'Zanaris — Fairy City',
    category: 'Bonus & Endgame',
    parentLocationId: 'lumbridge',
    entrance: 'Enter Lumbridge Swamp Shed wielding a Dramen Staff (Lost City quest)',
    description:
      'Moonlit cyan-turquoise fairy realm featuring the Fairy Ring network, the Sacred Dramen Tree, full Banking, and the Zanaris Dragon Market (Dragon Longsword & Dragon Dagger!).',
    rect: [950, 1020, 940, 978],
    highlights: ['Zanaris Dragon Market', 'Sacred Dramen Tree', 'Zanaris Bank & Fairy Ring'],
  },
  {
    id: 'taverley_dungeon',
    name: 'Taverley Dungeon',
    category: 'Bonus & Endgame',
    parentLocationId: 'taverley',
    entrance: 'Ladder south of Taverley Village',
    description:
      'Sprawling ochre-canyon labyrinth featuring the Cauldron of Thunder (Druidic Ritual), Chaos Druids (Herbs), curving Blue Dragon canyons, Hellhounds, and Black Demons.',
    rect: [818, 928, 980, 1018],
    highlights: ['Cauldron of Thunder (Druidic Ritual)', 'Blue Dragons & Black Demons', 'Chaos Druids & Hellhounds'],
  },
  {
    id: 'barrows_crypt',
    name: 'Barrows Crypts & Reward Chest',
    category: 'Boss Lair',
    parentLocationId: 'varrock',
    entrance: 'Crypt Entrance east of Paterdomus Temple',
    description:
      'Six distinct burgundy-brick tombs housing all six Barrows Brothers (Dharok, Ahrim, Karil, Verac, Torag, Guthan) surrounding the central Barrows Reward Chest.',
    rect: [932, 1020, 980, 1018],
    highlights: ['All 6 Barrows Brothers', 'All 24 Barrows Armour & Weapon Pieces', 'Central Barrows Reward Chest'],
  },
  {
    id: 'tzhaar_fight_cave',
    name: 'TzHaar Fight Cave',
    category: 'Boss Lair',
    parentLocationId: 'karamja',
    entrance: 'TzHaar Entrance at Karamja Volcano OR Magma Rift inside Karamja Volcano Dungeon',
    description:
      'Magma-veined obsidian crater home to the TzHaar Obsidian Shop, iconic Italy Rock safespot, and the mighty TzTok-Jad (Lv 702) who awards the legendary Fire Cape!',
    rect: [20, 92, 14, 76],
    highlights: ['TzTok-Jad (Lv 702 -> Fire Cape!)', 'Italy Rock Safespot', 'TzHaar Obsidian Equipment Shop'],
  },
  {
    id: 'god_wars_dungeon',
    name: 'God Wars Dungeon — Bandos Stronghold',
    category: 'Boss Lair',
    parentLocationId: 'barbarian_village',
    entrance: 'Frozen Crevice on north slope of Ice Mountain',
    description:
      'Stratified glacial canyon carved out of towering snow-white ice cliffs housing General Graardor (Lv 624), the Bandos Altar, and Godsword hilt & Bandos armour drops!',
    rect: [20, 92, 116, 178],
    highlights: ['General Graardor (Lv 624)', 'Bandos Chestplate, Tassets & Godsword Hilts', 'Bandos Prayer/Teleport Altar'],
  },
  {
    id: 'slayer_tower',
    name: 'Morytania Slayer Tower',
    category: 'Bonus & Endgame',
    parentLocationId: 'varrock',
    entrance: 'Slayer Tower Gate east of Paterdomus across River Salve',
    description:
      'Fortified dark-brick Morytania gothic stronghold led by Slayer Master Vannaka, housing Gargoyles (75 Slayer -> Granite Maul) and Abyssal Demons (85 Slayer -> Abyssal Whip & Dragon Claws!).',
    rect: [18, 96, 222, 284],
    highlights: ['Vannaka Slayer Master & Rewards Shop', 'Gargoyles (75 Slayer -> Granite Maul)', 'Abyssal Demons (85 Slayer -> Abyssal Whip & Dragon Claws)'],
  },
];

const DUNGEON_BY_ID = new Map(DUNGEON_SPECS.map((d) => [d.id, d]));

function findDungeonAt(x: number, z: number): DungeonSpec | null {
  for (const d of DUNGEON_SPECS) {
    const [x1, x2, z1, z2] = d.rect;
    if (x >= x1 && x <= x2 && z >= z1 && z <= z2) return d;
  }
  return null;
}

// Canonical 14 overworld region resolver from text hint (shop name, quest startLocation, zone name)
function resolveLocationSlug(raw: string): string {
  const s = raw.toLowerCase();
  if (s.includes('tutorial')) return 'tutorial_island';
  if (s.includes('grand exchange')) return 'grand_exchange';
  if (s.includes('zanaris') || s.includes('lost city') || s.includes('fairy')) return 'zanaris';
  if (
    s.includes('wilderness') ||
    s.includes('mage bank') ||
    s.includes('bandit') ||
    s.includes('lundail') ||
    s.includes('daemonheim') ||
    s.includes('frozen waste') ||
    s.includes('rogues') ||
    s.includes('lava maze') ||
    s.includes('boneyard') ||
    s.includes('chaos temple')
  ) {
    return 'wilderness';
  }
  if (s.includes('taverley') || s.includes('burthorpe') || s.includes('warriors') || s.includes('death plateau')) {
    return 'taverley';
  }
  if (s.includes('karamja') || s.includes('musa point') || s.includes('tzhaar') || s.includes('crandor') || s.includes('corsair')) {
    return 'karamja';
  }
  if (
    s.includes('port sarim') ||
    s.includes('rimmington') ||
    s.includes('mudskipper') ||
    s.includes('clan camp') ||
    s.includes('melzar')
  ) {
    return 'port_sarim';
  }
  if (s.includes('barbarian') || s.includes('ice mountain') || s.includes('camdozaal') || s.includes('gunnarsgrunn') || s.includes('stronghold')) {
    return 'barbarian_village';
  }
  if (s.includes('edgeville') || s.includes('monastery') || s.includes('oziach')) return 'edgeville';
  if (s.includes('al kharid') || s.includes('shantay') || s.includes('duel arena') || s.includes('citharede') || s.includes('mage training')) {
    return 'al_kharid';
  }
  if (s.includes('draynor') || s.includes('wizard')) return 'draynor';
  if (
    s.includes('falador') ||
    s.includes('dwarven') ||
    s.includes('doric') ||
    s.includes('white knight') ||
    s.includes('goblin village') ||
    s.includes('black knight') ||
    s.includes('crafting guild')
  ) {
    return 'falador';
  }
  if (
    s.includes('varrock') ||
    s.includes('champions') ||
    s.includes('lumber yard') ||
    s.includes('sawmill') ||
    s.includes('blue moon') ||
    s.includes('jolly boar') ||
    s.includes('dancing donkey') ||
    s.includes('paterdomus') ||
    s.includes('digsite') ||
    s.includes('cooks') ||
    s.includes('barrows') ||
    s.includes('slayer tower')
  ) {
    return 'varrock';
  }
  return 'lumbridge';
}

// Coordinate-accurate overworld/dungeon place resolver (ZERO false Lumbridge fallbacks!)
function resolvePlaceAt(x: number, z: number): { id: string; name: string; kind: WikiLocationKind; zoneName: string } {
  const dung = findDungeonAt(x, z);
  if (dung) {
    if (dung.id === 'zanaris') {
      return { id: 'zanaris', name: 'Zanaris', kind: 'location', zoneName: 'Zanaris — Fairy City' };
    }
    return { id: dung.id, name: dung.name, kind: 'dungeon', zoneName: dung.name };
  }

  const zone = getZoneAt(x, z);
  if (zone && zone.name !== 'Gielinor') {
    const slug = resolveLocationSlug(`${zone.id} ${zone.name}`);
    const loc = LOCATION_BY_ID.get(slug)!;
    return { id: loc.id, name: loc.name, kind: 'location', zoneName: zone.name };
  }

  // Coordinate fallback for wilderness / border roads / Melzar's Maze / Doric's Hut / Crafting Guild
  if (x <= 168 && z >= 765 && z <= 825) {
    return { id: 'port_sarim', name: 'Port Sarim', kind: 'location', zoneName: "Melzar's Maze & Rimmington" };
  }
  if (x >= 115 && x <= 235 && z >= 725 && z <= 775) {
    return { id: 'falador', name: 'Falador', kind: 'location', zoneName: 'Falador South & Crafting Guild' };
  }
  if (x >= 165 && x <= 245 && z >= 595 && z <= 640) {
    return { id: 'falador', name: 'Falador', kind: 'location', zoneName: "Doric's Hut & North Falador" };
  }
  if (x >= 195 && x <= 295 && z >= 765 && z <= 890) {
    return { id: 'port_sarim', name: 'Port Sarim', kind: 'location', zoneName: 'Port Sarim' };
  }

  // Nearest overworld hub center (excluding zanaris pocket)
  let best = LOCATION_SPECS[0];
  let bestDist = Infinity;
  for (const loc of LOCATION_SPECS) {
    if (loc.id === 'zanaris') continue;
    const dx = x - loc.centerCoords[1];
    const dz = z - loc.centerCoords[2];
    const d2 = dx * dx + dz * dz;
    if (d2 < bestDist) {
      bestDist = d2;
      best = loc;
    }
  }
  return { id: best.id, name: best.name, kind: 'location', zoneName: best.name };
}

// ============================================================================
// 3. SKILL 1–99 TRAINING ROADMAPS (All 20 Playable Skills, Live Server Balance!)
// ============================================================================

function buildTrainingRoadmaps(): Record<string, WikiSkillTrainingBracket[]> {
  const locName = (id: string) => LOCATION_BY_ID.get(id)?.name ?? DUNGEON_BY_ID.get(id)?.name ?? id;
  const locKind = (id: string): WikiLocationKind => (DUNGEON_BY_ID.has(id) && id !== 'zanaris' ? 'dungeon' : 'location');
  const itemName = (id: string) => ITEMS_BY_ID[id]?.name ?? id;
  const npcName = (id: string) => NPC_BY_TYPE[id]?.name ?? id;

  const mk = (
    levelRange: string,
    method: string,
    xpPerAction: number,
    notes: string,
    opts?: { itemId?: string; locId?: string; npcId?: string }
  ): WikiSkillTrainingBracket => ({
    levelRange,
    method,
    xpPerAction,
    ...(opts?.itemId ? { targetItemId: opts.itemId, targetItemName: itemName(opts.itemId) } : {}),
    ...(opts?.locId ? { locationId: opts.locId, locationName: locName(opts.locId), locationKind: locKind(opts.locId) } : {}),
    ...(opts?.npcId ? { npcId: opts.npcId, npcName: npcName(opts.npcId) } : {}),
    notes,
  });

  return {
    attack: [
      mk('1–20', 'Chickens, Goblins & Cows (Accurate)', 32, 'Complete Vampyre Slayer (4,825 Attack XP) to leap straight past early levels! Collect Cowhides for starter gp.', { itemId: 'steel_scimitar', locId: 'lumbridge', npcId: 'cow' }),
      mk('20–40', 'Al-Kharid Warriors & Minotaurs', 76, 'Upgrade to Mithril (20) and Adamant (30) Scimitars. Keep food handy or train in Stronghold F1.', { itemId: 'adamant_scimitar', locId: 'al_kharid', npcId: 'al_kharid_warrior' }),
      mk('40–60', 'Hill Giants & Flesh Crawlers', 140, 'Equip a Rune Scimitar (40 Attack) and farm Big Bones + Giant Keys in Edgeville Dungeon or AFK Flesh Crawlers in Stronghold F2.', { itemId: 'rune_scimitar', locId: 'edgeville_dungeon', npcId: 'hill_giant' }),
      mk('60–75', 'Moss Giants, Ogresses & Warriors’ Guild Cyclopes', 300, 'Unlock Dragon Scimitar / Dragon Longsword in Zanaris and grind Bronze-to-Dragon Defenders at Warriors’ Guild.', { itemId: 'dragon_scimitar', locId: 'taverley', npcId: 'cyclops' }),
      mk('75–99', 'Slayer Tasks, Gargoyles & Abyssal Demons', 600, 'Wield an Abyssal Whip (70) or Godsword (75) with Black Mask / Slayer Helmet on Vannaka tasks for peak XP and endgame drops.', { itemId: 'abyssal_whip', locId: 'slayer_tower', npcId: 'abyssal_demon' }),
    ],
    strength: [
      mk('1–20', 'Chickens & Cows (Aggressive)', 32, 'Equip an Amulet of Strength (+10 Melee Str) early for dramatically higher max hits from Level 1.', { itemId: 'amulet_of_strength', locId: 'lumbridge', npcId: 'cow' }),
      mk('20–40', 'Al-Kharid Warriors & Hobgoblins', 116, 'Sip Strength Potions from the Varrock Apothecary and upgrade Scimitars every 10 levels.', { itemId: 'strength_potion_4', locId: 'al_kharid', npcId: 'al_kharid_warrior' }),
      mk('40–60', 'Flesh Crawlers & Hill Giants', 140, 'Stronghold of Security F2 Flesh Crawlers have low defence and rapid respawns — top F2P melee XP!', { itemId: 'rune_scimitar', locId: 'stronghold_f2_famine', npcId: 'flesh_crawler' }),
      mk('60–80', 'Chaos Golems, Ogresses & Cyclopes', 328, 'Pair Rune/Dragon Scimitar with a Dragon Defender and Obsidian/Bandos gear for fast max-hit scaling.', { itemId: 'dragon_defender', locId: 'corsair_cove_dungeon', npcId: 'ogress_warrior' }),
      mk('80–99', 'Slayer Tower, Black Demons & Bossing', 628, 'Use Dharok’s or Bandos gear with Super Strength Potions on Vannaka tasks, General Graardor, and Abyssal Demons.', { itemId: 'bandos_chestplate', locId: 'slayer_tower', npcId: 'abyssal_demon' }),
    ],
    defence: [
      mk('1–20', 'Cows & Goblins (Defensive)', 32, 'Equip Bronze -> Steel -> Mithril Platebodies and Kiteshields to minimize food usage.', { itemId: 'mithril_platebody', locId: 'lumbridge', npcId: 'cow' }),
      mk('20–40', 'Flesh Crawlers & Hill Giants', 140, 'Finish Dragon Slayer I (18,650 Defence XP!) to unlock Rune Platebody and Green Dragonhide Body.', { itemId: 'rune_platebody', locId: 'edgeville_dungeon', npcId: 'hill_giant' }),
      mk('40–70', 'Moss Giants, Ogresses & Barrows Prep', 328, 'Wear full Rune armour (40) and upgrade to Dragon Defender (60) at Warriors’ Guild.', { itemId: 'dragon_defender', locId: 'varrock_sewers', npcId: 'moss_giant' }),
      mk('70–99', 'Barrows Sets, Bandos & Slayer Tasks', 600, 'Equip Barrows plate (70) or Dragonfire Shield (75) and train passively via Defensive/Controlled styles on Slayer and Bosses.', { itemId: 'dharoks_platebody', locId: 'barrows_crypt', npcId: 'dharok' }),
    ],
    hitpoints: [
      mk('10–40', 'Passive Early Combat & Quests', 10.6, 'Hitpoints gains 1.33 XP per point of Melee, Ranged, or Magic combat damage dealt automatically.', { itemId: 'trout', locId: 'lumbridge', npcId: 'cow' }),
      mk('40–70', 'Flesh Crawlers, Hill Giants & Ogresses', 109, 'Keep Lobster (+12 HP) or Swordfish (+14 HP) stocked while training primary combat stats.', { itemId: 'lobster', locId: 'corsair_cove_dungeon', npcId: 'ogress_warrior' }),
      mk('70–99', 'Slayer, Barrows & Endgame Bosses', 200, 'High-HP Slayer monsters (Gargoyles, Abyssal Demons) and bosses grant steady Hitpoints XP toward 99.', { itemId: 'shark', locId: 'slayer_tower', npcId: 'abyssal_demon' }),
    ],
    ranged: [
      mk('1–20', 'Chickens, Cows & Goblins (Shortbow)', 32, 'Use Rapid style for +1 tick faster fire rate. Upgrade from Shortbow to Oak Shortbow at Level 5 with Steel Arrows.', { itemId: 'oak_shortbow', locId: 'lumbridge', npcId: 'cow' }),
      mk('20–40', 'Minotaurs & Hill Giants (Willow/Maple Bow)', 140, 'Stronghold F1 Minotaurs drop Iron Arrows freely! Safespot Hill Giants behind stalagmites with Maple Shortbow (30).', { itemId: 'maple_shortbow', locId: 'stronghold_f1_war', npcId: 'minotaur' }),
      mk('40–61', 'Ogress Warriors & Lesser Demons (Green D’hide)', 328, 'Equip Green Dragonhide (40) and Yew/Magic Shortbow. Safespot Ogresses around the central bone-pit ring in Corsair Cove!', { itemId: 'green_dhide_body', locId: 'corsair_cove_dungeon', npcId: 'ogress_warrior' }),
      mk('61–99', 'Blue Dragons, Black Demons & Bosses (Rune Crossbow)', 420, 'Wield Rune Crossbow (61) or Karil’s Crossbow (70) with Black Dragonhide for TzTok-Jad, King Black Dragon, and Slayer.', { itemId: 'rune_crossbow', locId: 'taverley_dungeon', npcId: 'blue_dragon' }),
    ],
    prayer: [
      mk('1–25', 'The Restless Ghost + Regular Bones', 4.5, 'Complete The Restless Ghost (1,125 Prayer XP -> Level 9 instantly!), then bury Bones from Cows and Goblins.', { itemId: 'bones', locId: 'lumbridge', npcId: 'cow' }),
      mk('25–43', 'Big Bones (Hill Giants & Boneyard)', 15, 'Farm Hill Giants in Edgeville Dungeon or gather Big Bones in the Wilderness Boneyard to unlock all 3 Protection Prayers (37/40/43)!', { itemId: 'big_bones', locId: 'edgeville_dungeon', npcId: 'hill_giant' }),
      mk('43–99', 'Dragon Bones (Blue Dragons, Red Dragons & KBD)', 72, 'Hunt Blue Dragons in Taverley Dungeon or King Black Dragon for 72 XP per Dragon Bone — best Prayer XP in Gielinor!', { itemId: 'dragon_bones', locId: 'taverley_dungeon', npcId: 'blue_dragon' }),
    ],
    magic: [
      mk('1–21', 'Imp Catcher + Strike Spells', 11.5, 'Complete Imp Catcher (875 Magic XP) and Witch’s Potion (325 XP). Wield a Staff of Air or Fire for free elemental runes.', { itemId: 'staff_of_fire', locId: 'lumbridge', npcId: 'imp' }),
      mk('21–43', 'Curse, Bolt Spells & Teleports', 35, 'Cast Varrock (25), Lumbridge (31), and Falador (37) Teleports, or safespot Ogresses and Lesser Demons with Fire Bolt (35).', { itemId: 'law_rune', locId: 'varrock' }),
      mk('43–55', 'Superheat Item & Blast Spells', 53, 'Superheat Item (43) trains Magic and Smithing simultaneously with 100% Iron smelting success!', { itemId: 'nature_rune', locId: 'varrock' }),
      mk('55–99', 'High Level Alchemy & Fire Blast Bossing', 65, 'High Level Alchemy (55) yields 65 XP per cast and turns Rune/Dragonhide drops into pure gp; Fire Blast (59) shreds Barrows Brothers!', { itemId: 'fire_rune', locId: 'barrows_crypt' }),
    ],
    cooking: [
      mk('1–15', 'Cook’s Assistant + Shrimps, Herring & Meat', 30, 'Complete Cook’s Assistant (300 XP) to unlock Lumbridge’s Cook-o-matic Range (-5% burn rate!).', { itemId: 'shrimps', locId: 'lumbridge' }),
      mk('15–40', 'Trout (15) & Salmon (25)', 90, 'Fly-fish at Barbarian Village and cook directly on the permanent village campfire — super fast early XP!', { itemId: 'salmon', locId: 'barbarian_village' }),
      mk('40–74', 'Lobsters (40) & Swordfish (45)', 140, 'Cook Lobsters (stops burning at 68 on Range) and Swordfish (140 XP) at Lumbridge or Al Kharid Ranges.', { itemId: 'swordfish', locId: 'lumbridge' }),
      mk('74–99', 'Swordfish (45), Sharks (80) & Anchovy Pizzas', 210, 'Sharks yield 210 XP each and serve as top-tier PvM boss food for TzTok-Jad and God Wars Dungeon.', { itemId: 'shark', locId: 'lumbridge' }),
    ],
    woodcutting: [
      mk('1–15', 'Regular Trees', 25, 'Chop normal trees around Lumbridge Castle and Draynor with a Bronze/Steel Axe.', { itemId: 'logs', locId: 'lumbridge' }),
      mk('15–30', 'Oak Trees', 37.5, 'Chop Oak Trees east of Draynor Bank or behind Lumbridge Castle; upgrade to Mithril Axe at 21.', { itemId: 'oak_logs', locId: 'draynor' }),
      mk('30–60', 'Willow Trees (Draynor Pond)', 67.5, 'Draynor Village Willows sit steps from the Bank — fastest Woodcutting XP from 30 all the way to 99! Upgrade to Rune Axe at 41.', { itemId: 'willow_logs', locId: 'draynor' }),
      mk('60–99', 'Yew Trees (Edgeville / Varrock) or Willows', 175, 'Chop Yew Trees beside Edgeville Bank or Varrock Palace for strong profit, or stay at Willows for peak XP/hr.', { itemId: 'yew_logs', locId: 'edgeville' }),
    ],
    fletching: [
      mk('1–20', 'Shortbows (5) & Oak Shortbows (20)', 16.5, 'Pick Flax, spin Bow Strings (10 Crafting), and carve Logs with a Knife into unstrung bows.', { itemId: 'oak_shortbow', locId: 'lumbridge' }),
      mk('20–50', 'Willow (35) & Maple Shortbows (50)', 50, 'Carve Willow and Maple logs into bows and string them for steady XP and alchable value.', { itemId: 'maple_shortbow', locId: 'draynor' }),
      mk('50–80', 'Yew Shortbows (65) & Yew Longbows (70)', 75, 'Yew Longbows alch profitably with High Level Alchemy, funding both Magic and Fletching!', { itemId: 'yew_longbow', locId: 'edgeville' }),
      mk('80–99', 'Magic Shortbows (80) & Magic Longbows (85)', 91.5, 'Top-tier Fletching XP and strong High Alchemy profit per strung Magic Longbow.', { itemId: 'magic_longbow', locId: 'grand_exchange' }),
    ],
    fishing: [
      mk('1–20', 'Net Fishing Shrimps (1) & Anchovies (15)', 10, 'Start at Lumbridge Swamp or Draynor Village coast with a Small Fishing Net.', { itemId: 'raw_shrimps', locId: 'draynor' }),
      mk('20–40', 'Fly Fishing Trout (20) & Salmon (30)', 70, 'Buy a Fly Fishing Rod and Feathers from Gerrant in Port Sarim and fish along River Lum at Barbarian Village!', { itemId: 'raw_salmon', locId: 'barbarian_village' }),
      mk('40–76', 'Cage Lobsters (40) & Harpoon Swordfish (50)', 100, 'Fish on Karamja Musa Point Pier for profit/food, or stay at Barbarian Village Fly Fishing for fastest XP/hr.', { itemId: 'raw_lobster', locId: 'karamja' }),
      mk('76–99', 'Harpoon Sharks (76) or Fly Fishing', 110, 'Catch Sharks for high-value endgame food (20 HP) or keep Fly Fishing Trout/Salmon to 99.', { itemId: 'raw_shark', locId: 'karamja' }),
    ],
    firemaking: [
      mk('1–15', 'Normal Logs', 40, 'Use a Tinderbox on Normal Logs in long open lines outside Lumbridge or Varrock West Bank.', { itemId: 'logs', locId: 'lumbridge' }),
      mk('15–30', 'Oak Logs', 60, 'Burn Oak Logs east of Varrock or Draynor for 50% more XP per log.', { itemId: 'oak_logs', locId: 'draynor' }),
      mk('30–45', 'Willow Logs', 90, 'Cheap and plentiful from Draynor Willows or Grand Exchange.', { itemId: 'willow_logs', locId: 'draynor' }),
      mk('45–60', 'Maple Logs', 135, 'Great cost-to-XP ratio along the Varrock West straightaway.', { itemId: 'maple_logs', locId: 'varrock' }),
      mk('60–99', 'Yew Logs', 202.5, 'Fastest Firemaking XP/hr all the way to 99!', { itemId: 'yew_logs', locId: 'grand_exchange' }),
    ],
    crafting: [
      mk('1–20', 'Sheep Shearer, Wool & Leather Armour', 25, 'Complete Sheep Shearer (150 XP) and Goblin Diplomacy (200 XP). Tan Cowhides with Ellis in Al Kharid and stitch Leather Gloves/Bodies.', { itemId: 'leather_body', locId: 'al_kharid' }),
      mk('20–40', 'Gold Rings, Sapphire Jewellery & Tiaras', 52.5, 'Smelt Gold/Silver bars into Rings, Necklaces, Amulets, and Silver Tiaras at Al Kharid or Edgeville Furnace!', { itemId: 'sapphire_ring', locId: 'edgeville' }),
      mk('40–63', 'Ruby & Diamond Jewellery + Cutting Gems', 107.5, 'Cut Rubies (34) and Diamonds (43) and cast Diamond Amulets/Rings at Edgeville Furnace.', { itemId: 'diamond_amulet', locId: 'edgeville' }),
      mk('63–99', 'Green, Blue & Black Dragonhide Bodies', 186, 'Tan Dragonhides with Ellis and stitch Green (63), Blue (71), and Black (84) Dragonhide Bodies for blazing Crafting XP!', { itemId: 'green_dhide_body', locId: 'al_kharid' }),
    ],
    smithing: [
      mk('1–29', 'The Knight’s Sword Quest Skip!', 12725, 'Complete The Knight’s Sword right at Level 1 Smithing to jump immediately to Level 29 Smithing with 12,725 XP!', { itemId: 'blurite_sword', locId: 'falador' }),
      mk('29–40', 'Iron & Steel Platebodies', 187.5, 'Smelt Steel Bars (25 Smithing) at Edgeville/Al Kharid Furnace and forge Steel Platebodies (39) at Varrock West Anvils.', { itemId: 'steel_platebody', locId: 'varrock' }),
      mk('40–50', 'Mithril (40) & Adamantite (45) Platebodies', 312.5, 'Open OldRune’s rebalanced F2P Smithing curve unlocks Mithril Platebody at 44 and Adamant Platebody at 49!', { itemId: 'adamant_platebody', locId: 'varrock' }),
      mk('50–99', 'Runite Bars (50), Rune Gear (50–63) & Dragonfire Shield (75)', 375, 'Smelt Runite Bars at Level 50 and forge full Rune Scimitars (54) through Rune Platebodies (63, 375 XP each) for huge profit & XP!', { itemId: 'rune_platebody', locId: 'varrock' }),
    ],
    mining: [
      mk('1–15', 'Doric’s Quest + Copper & Tin', 17.5, 'Complete Doric’s Quest (1,300 Mining XP -> Level 10!). Mine Copper & Tin in Lumbridge Swamp or Rimmington Mine.', { itemId: 'copper_ore', locId: 'port_sarim' }),
      mk('15–40', 'Iron Ore & Barronite Deposits', 35, 'Power-mine Iron rocks at Varrock South-East, Al Kharid Chasm, or Rimmington Mine — fastest XP/hr! Upgrade Pickaxes at Nurmof’s shop.', { itemId: 'iron_ore', locId: 'al_kharid' }),
      mk('40–50', 'Coal, Mithril (40) & Adamantite (45)', 95, 'Mine rich Coal, Mithril (Lv 40), and Adamantite (Lv 45) clusters inside the Dwarven Mine & Level-60 Mining Guild.', { itemId: 'adamantite_ore', locId: 'dwarven_mine' }),
      mk('50–99', 'Runite Ore (Lv 50!) & Iron Power-Mining', 125, 'Runite Ore unlocks at Level 50 in Open OldRune! Mine Runite rocks in the Wilderness (or keep power-mining Iron / Mining Guild Coal+Mithril).', { itemId: 'runite_ore', locId: 'wilderness' }),
    ],
    herblore: [
      mk('1–12', 'Druidic Ritual + Attack Potions (3)', 25, 'Complete Druidic Ritual in Taverley (Kaqemeex -> Sanfew -> Cauldron of Thunder) to unlock Herblore with 250 XP!', { itemId: 'attack_potion_4', locId: 'taverley' }),
      mk('12–38', 'Strength Potions (12)', 50, 'Farm Guam and Tarromin herbs from Chaos Druids in Edgeville Dungeon or Taverley Dungeon.', { itemId: 'strength_potion_4', locId: 'taverley_dungeon', npcId: 'chaos_druid' }),
      mk('38–69', 'Prayer Potions (38) & Super Strength (55)', 125, 'Prayer Potions (Ranarr Weed + Snape Grass) are essential for TzTok-Jad, Barrows, and God Wars Dungeon.', { itemId: 'prayer_potion_4', locId: 'taverley' }),
      mk('69–99', 'Antifire Potions (69) & Saradomin Brews (81)', 180, 'Brew Antifire Potions for King Black Dragon and Saradomin Brews (180 XP) for endgame PvM survival!', { itemId: 'saradomin_brew_4', locId: 'taverley' }),
    ],
    agility: [
      mk('1–10', 'Lumbridge Agility Course', 35, 'Run the beginner Lumbridge agility circuit to unlock faster Run Energy regeneration right away.', { itemId: 'leather_boots', locId: 'lumbridge' }),
      mk('10–99', 'Draynor Village Rooftop Course', 79, 'Train across all 6 obstacles of the Draynor Rooftop Course for lap completion bonuses (zero fail rate from Level 30 onward!).', { itemId: 'leather_boots', locId: 'draynor' }),
    ],
    thieving: [
      mk('1–5', 'Pickpocket Men & Women', 8, 'Pickpocket citizens around Lumbridge Castle Courtyard and Varrock Square.', { itemId: 'coins', locId: 'lumbridge', npcId: 'man' }),
      mk('5–20', 'Varrock Tea Stall & Bakery Stall', 16, 'Zero stun damage and rapid respawns! Steal Cups of Tea in Varrock East or free food from Bakery Stalls.', { itemId: 'cup_of_tea', locId: 'varrock' }),
      mk('20–40', 'Al Kharid Silk Stall (20) & Warriors (25)', 24, 'Steal Silk from the Al Kharid Bazaar for reliable XP and coins, or pickpocket Al-Kharid Warriors at Level 25.', { itemId: 'silk', locId: 'al_kharid' }),
      mk('40–99', 'Pickpocket Guards', 46.8, 'Pickpocket Varrock and Falador Guards for 46.8 XP and 30 coins per success — bring cheap food for stun hits.', { itemId: 'coins', locId: 'varrock', npcId: 'guard' }),
    ],
    runecrafting: [
      mk('1–14', 'Rune Mysteries + Air (1), Mind (2) & Water (5) Altars', 5.5, 'Complete Rune Mysteries first, then ask Aubury or Sedridor to teleport you to the Rune Essence Mine.', { itemId: 'air_rune', locId: 'air_altar' }),
      mk('14–20', 'Fire Altar (Al Kharid Duel Arena)', 7, 'Fastest elemental Runecrafting loop — run north from Al Kharid Bank to the Fire Mysterious Ruins!', { itemId: 'fire_rune', locId: 'fire_altar' }),
      mk('20–99', 'Body Altar (20) & Elemental Tiara Infusion', 7.5, 'Craft Body Runes (7.5 XP/ess) west of Barbarian Village or infuse Silver Tiaras + Talismans for 25–37.5 XP each!', { itemId: 'body_rune', locId: 'body_altar' }),
    ],
    slayer: [
      mk('1–50', 'Early Vannaka Tasks (Edgeville Dungeon)', 35, 'Speak with Slayer Master Vannaka in Edgeville Dungeon to get your Enchanted Gem and start banking Slayer Points.', { itemId: 'enchanted_gem', locId: 'edgeville_dungeon', npcId: 'vannaka' }),
      mk('50–75', 'Unlock Black Mask & Slayer Helmet', 105, 'Spend 50 Slayer Points at Vannaka for the Slayer Helmet (+15% accuracy & damage on task!) while hunting Moss Giants, Lesser Demons, and Blue Dragons.', { itemId: 'slayer_helmet', locId: 'edgeville_dungeon', npcId: 'vannaka' }),
      mk('75–85', 'Gargoyles (Morytania Slayer Tower)', 105, 'Unlock Gargoyles at 75 Slayer for Granite Maul, Rune Boots, Dark Bow, and generous coin drops.', { itemId: 'granite_maul', locId: 'slayer_tower', npcId: 'gargoyle' }),
      mk('85–99', 'Abyssal Demons (Morytania Slayer Tower)', 150, 'Unlock Abyssal Demons at 85 Slayer to farm Abyssal Whips, Dragon Claws, and top Slayer XP to 99!', { itemId: 'abyssal_whip', locId: 'slayer_tower', npcId: 'abyssal_demon' }),
    ],
  };
}

// ============================================================================
// 4. EXISTING CATEGORIZED SKILL GUIDES (Backwards-Compatible Unlocks)
// ============================================================================

interface SkillGuideEntry {
  lvl: number;
  itemId: string;
  label: string;
  sub?: string;
}
interface SkillGuideCat {
  name: string;
  entries: SkillGuideEntry[];
}

function buildSkillGuides(): Record<string, { summary: string; tips: string; categories: SkillGuideCat[] }> {
  const cookingEntries: SkillGuideEntry[] = COOKING_RECIPES.map((r) => ({
    lvl: r.reqLevel,
    itemId: r.cookedItemId,
    label: `${ITEMS_BY_ID[r.cookedItemId]?.name ?? r.cookedItemId} (${r.xp} XP)`,
    sub: `Raw: ${ITEMS_BY_ID[r.rawItemId]?.name ?? r.rawItemId} · Stop burn Lvl ${r.noBurnRange}`,
  })).sort((a, b) => a.lvl - b.lvl);

  const smeltingEntries: SkillGuideEntry[] = SMELTING_RECIPES.map((r) => ({
    lvl: r.reqLevel,
    itemId: r.barItemId,
    label: `${ITEMS_BY_ID[r.barItemId]?.name ?? r.barItemId} (${r.xp} XP)`,
    sub: r.inputs.map((i) => `${i.qty}x ${ITEMS_BY_ID[i.itemId]?.name ?? i.itemId}`).join(' + '),
  })).sort((a, b) => a.lvl - b.lvl);

  const smithingTiers: SkillGuideEntry[] = [
    { lvl: 1, itemId: 'bronze_platebody', label: 'Bronze Gear (Lvl 1–18, 12.5 XP/bar)', sub: `${SMITHING_RECIPES.filter((r) => r.barItemId === 'bronze_bar').length} forgeable pieces` },
    { lvl: 15, itemId: 'iron_platebody', label: 'Iron Gear (Lvl 15–33, 25 XP/bar)', sub: `${SMITHING_RECIPES.filter((r) => r.barItemId === 'iron_bar').length} forgeable pieces` },
    { lvl: 25, itemId: 'steel_platebody', label: 'Steel Gear (Lvl 25–39, 37.5 XP/bar)', sub: `${SMITHING_RECIPES.filter((r) => r.barItemId === 'steel_bar').length} forgeable pieces` },
    { lvl: 35, itemId: 'mithril_platebody', label: 'Mithril Gear (Lvl 35–44, 50 XP/bar)', sub: `${SMITHING_RECIPES.filter((r) => r.barItemId === 'mithril_bar').length} forgeable pieces` },
    { lvl: 42, itemId: 'adamant_platebody', label: 'Adamant Gear (Lvl 42–49, 62.5 XP/bar)', sub: `${SMITHING_RECIPES.filter((r) => r.barItemId === 'adamantite_bar').length} forgeable pieces` },
    { lvl: 50, itemId: 'rune_platebody', label: 'Rune Gear (Lvl 50–63, 75 XP/bar)', sub: `${SMITHING_RECIPES.filter((r) => r.barItemId === 'runite_bar').length} forgeable pieces` },
  ];

  const miningEntries: SkillGuideEntry[] = Object.values(MINING_ROCKS)
    .map((m) => ({
      lvl: m.reqLevel,
      itemId: m.oreItemId,
      label: `${m.name} (${m.xp} XP)`,
      sub: `Yields ${ITEMS_BY_ID[m.oreItemId]?.name ?? m.oreItemId}`,
    }))
    .sort((a, b) => a.lvl - b.lvl);

  const wcEntries: SkillGuideEntry[] = Object.values(WOODCUTTING_TREES)
    .map((t) => ({
      lvl: t.reqLevel,
      itemId: t.logItemId,
      label: `${t.name} (${t.xp} XP)`,
      sub: `Yields ${ITEMS_BY_ID[t.logItemId]?.name ?? t.logItemId}`,
    }))
    .sort((a, b) => a.lvl - b.lvl);

  const fishSeen = new Set<string>();
  const fishingEntries: SkillGuideEntry[] = [];
  for (const m of Object.values(FISHING_METHODS)) {
    for (const c of m.catches) {
      const k = `${m.action}_${c.itemId}`;
      if (fishSeen.has(k)) continue;
      fishSeen.add(k);
      fishingEntries.push({
        lvl: c.reqLevel,
        itemId: c.itemId,
        label: `${ITEMS_BY_ID[c.itemId]?.name ?? c.itemId} (${c.xp} XP)`,
        sub: `Method: ${m.action} · Tool: ${ITEMS_BY_ID[m.toolItemId]?.name ?? m.toolItemId}${m.baitItemId ? ` + ${ITEMS_BY_ID[m.baitItemId]?.name ?? m.baitItemId}` : ''}`,
      });
    }
  }
  fishingEntries.sort((a, b) => a.lvl - b.lvl);

  const craftingEntries: SkillGuideEntry[] = CRAFTING_RECIPES.map((c) => ({
    lvl: c.reqLevel,
    itemId: c.outputItemId,
    label: `${ITEMS_BY_ID[c.outputItemId]?.name ?? c.outputItemId} (${c.xp} XP)`,
    sub: `Input: ${ITEMS_BY_ID[c.inputItemId]?.name ?? c.inputItemId}${c.secondaryItemId ? ` + ${ITEMS_BY_ID[c.secondaryItemId]?.name ?? c.secondaryItemId}` : ''}`,
  })).sort((a, b) => a.lvl - b.lvl);

  const fletchingEntries: SkillGuideEntry[] = (WAVE6_FLETCHING_RECIPES ?? []).map((f) => ({
    lvl: f.reqLevel,
    itemId: f.outputItemId,
    label: `${ITEMS_BY_ID[f.outputItemId]?.name ?? f.outputItemId} (${f.xp} XP)`,
    sub: `${ITEMS_BY_ID[f.inputItemId]?.name ?? f.inputItemId}${f.secondaryItemId ? ` + ${ITEMS_BY_ID[f.secondaryItemId]?.name ?? f.secondaryItemId}` : ''}`,
  })).sort((a, b) => a.lvl - b.lvl);

  const herbloreEntries: SkillGuideEntry[] = (WAVE6_HERBLORE_RECIPES ?? []).map((h) => ({
    lvl: h.reqLevel,
    itemId: h.outputId,
    label: `${ITEMS_BY_ID[h.outputId]?.name ?? h.label} (${h.xp} XP)`,
    sub: `${ITEMS_BY_ID[h.herbId]?.name ?? h.herbId} + ${ITEMS_BY_ID[h.secondaryId]?.name ?? h.secondaryId}`,
  })).sort((a, b) => a.lvl - b.lvl);

  const rcEntries: SkillGuideEntry[] = Object.values(RUNECRAFT_ALTARS)
    .map((a) => ({
      lvl: a.reqLevel,
      itemId: a.runeId,
      label: `${a.name} (${a.xpPerEssence} XP/essence)`,
      sub: `Requires ${ITEMS_BY_ID[a.talismanId]?.name ?? a.talismanId}${a.tiaraId ? ` or ${ITEMS_BY_ID[a.tiaraId]?.name ?? a.tiaraId}` : ''}`,
    }))
    .sort((a, b) => a.lvl - b.lvl);

  return {
    attack: {
      summary: 'Determines melee accuracy and which tiers of melee weapons you can wield — from Bronze to Rune, Dragon, Abyssal Whip, and Godswords.',
      tips: 'Train on Cows, Al Kharid Warriors, Hill Giants, and Flesh Crawlers. Switch to Accurate style in the Combat tab for 4 Attack XP per damage dealt.',
      categories: [
        {
          name: 'Melee Weapons',
          entries: [
            { lvl: 1, itemId: 'bronze_scimitar', label: 'Bronze & Iron Weapons', sub: 'Daggers, Swords, Scimitars, Maces, Battleaxes, 2h' },
            { lvl: 5, itemId: 'steel_scimitar', label: 'Steel Weapons' },
            { lvl: 10, itemId: 'black_scimitar', label: 'Black Weapons' },
            { lvl: 20, itemId: 'mithril_scimitar', label: 'Mithril Weapons' },
            { lvl: 30, itemId: 'adamant_scimitar', label: 'Adamant Weapons' },
            { lvl: 40, itemId: 'rune_scimitar', label: 'Rune Weapons & Hill Giant Club', sub: 'Best-in-slot classic F2P melee weapons' },
            { lvl: 60, itemId: 'dragon_scimitar', label: 'Dragon Weapons (Scimitar, DDS, Longsword, Claws)', sub: 'Unlocked via Zanaris Market & Endgame Bosses' },
            { lvl: 70, itemId: 'abyssal_whip', label: 'Abyssal Whip & Barrows Weapons', sub: 'Dropped by Abyssal Demons & Barrows Brothers' },
            { lvl: 75, itemId: 'armadyl_godsword', label: 'Godswords (Armadyl, Bandos, Saradomin, Zamorak)', sub: 'Forged from God Wars Dungeon drops' },
          ],
        },
      ],
    },
    strength: {
      summary: 'Increases your maximum melee hit and unlocks brutal crush weapons like the Granite Maul and Obsidian Maul.',
      tips: 'Use Aggressive combat style for 4 Strength XP per damage. Pair with an Amulet of Strength (+10 Str) and Strength Potions!',
      categories: [
        {
          name: 'Strength Milestones & Gear',
          entries: [
            { lvl: 1, itemId: 'amulet_of_strength', label: 'Amulet of Strength (+10 Melee Str)' },
            { lvl: 1, itemId: 'strength_potion_4', label: 'Strength Potion (+3 + 10% Str)' },
            { lvl: 40, itemId: 'hill_giant_club', label: 'Hill Giant Club (Obor Boss Drop)' },
            { lvl: 50, itemId: 'granite_maul', label: 'Granite Maul (Instant 50% Spec)' },
            { lvl: 60, itemId: 'tzhaar_ket_om', label: 'Obsidian Maul & Berserker Ring' },
            { lvl: 65, itemId: 'bandos_chestplate', label: 'Bandos Chestplate & Tassets (+Str Armour)' },
          ],
        },
      ],
    },
    defence: {
      summary: 'Reduces incoming enemy hit chance and unlocks stronger armour tiers, shields, Defenders, and Barrows/Bandos plate.',
      tips: 'Train on Defensive combat style for 4 Defence XP per damage, or Controlled for balanced Attack/Strength/Defence XP.',
      categories: [
        {
          name: 'Armour & Shields',
          entries: [
            { lvl: 1, itemId: 'bronze_platebody', label: 'Bronze, Iron & Leather Armour + Anti-dragon Shield' },
            { lvl: 5, itemId: 'steel_platebody', label: 'Steel Armour' },
            { lvl: 10, itemId: 'hardleather_body', label: 'Black & Hardleather Armour' },
            { lvl: 20, itemId: 'mithril_platebody', label: 'Mithril & Studded Leather Armour' },
            { lvl: 30, itemId: 'adamant_platebody', label: 'Adamant Armour' },
            { lvl: 40, itemId: 'rune_platebody', label: 'Rune Armour & Green D’hide Body', sub: 'Rune Platebody & Green D’hide Body require Dragon Slayer I' },
            { lvl: 60, itemId: 'dragon_defender', label: 'Dragon Armour & Dragon Defender (Warriors’ Guild)' },
            { lvl: 65, itemId: 'bandos_tassets', label: 'Bandos Armour (General Graardor)' },
            { lvl: 70, itemId: 'dharoks_platebody', label: 'Barrows Armour Sets (All 6 Brothers)' },
            { lvl: 75, itemId: 'dragonfire_shield', label: 'Dragonfire Shield' },
          ],
        },
      ],
    },
    hitpoints: {
      summary: 'Your total life pool (starts at 10, max 99). Restores passively over time (2x faster with Rapid Heal) or instantly by eating food.',
      tips: 'Every point of combat damage dealt awards 1.33 Hitpoints XP automatically.',
      categories: [
        {
          name: 'Healing Foods',
          entries: [
            { lvl: 10, itemId: 'shrimps', label: 'Shrimps / Anchovies (+3 HP) & Bread (+5 HP)' },
            { lvl: 10, itemId: 'trout', label: 'Trout (+7 HP) & Salmon (+9 HP)' },
            { lvl: 10, itemId: 'lobster', label: 'Lobster (+12 HP) & Swordfish (+14 HP)' },
            { lvl: 10, itemId: 'anchovy_pizza', label: 'Anchovy Pizza (+18 HP across 2 bites)' },
            { lvl: 10, itemId: 'shark', label: 'Shark (+20 HP) & Manta Ray (+22 HP)' },
            { lvl: 10, itemId: 'saradomin_brew_4', label: 'Saradomin Brew (Overheals past max HP!)' },
          ],
        },
      ],
    },
    ranged: {
      summary: 'Deal damage from afar using Bows, Arrows, Crossbows, and Dragonhide armour. 72% of fired arrows can be recovered!',
      tips: 'Use Rapid style for +1 tick faster fire rate (4 Ranged XP/dmg) or Longrange for extra distance + Defence XP. Safespot monsters behind fences, bone pits, and rocks!',
      categories: [
        {
          name: 'Bows, Crossbows & Armour',
          entries: [
            { lvl: 1, itemId: 'shortbow', label: 'Shortbow, Longbow & Leather Armour' },
            { lvl: 5, itemId: 'oak_shortbow', label: 'Oak Bows & Steel Arrows' },
            { lvl: 20, itemId: 'willow_shortbow', label: 'Willow Bows, Mithril Arrows & Studded Leather' },
            { lvl: 30, itemId: 'maple_shortbow', label: 'Maple Bows & Adamant Arrows' },
            { lvl: 40, itemId: 'green_dhide_body', label: 'Green Dragonhide Armour & Yew Shortbow' },
            { lvl: 50, itemId: 'magic_shortbow', label: 'Magic Shortbow (Snapshot Spec) & Blue D’hide' },
            { lvl: 60, itemId: 'dark_bow', label: 'Dark Bow & Red Dragonhide Armour' },
            { lvl: 61, itemId: 'rune_crossbow', label: 'Rune Crossbow & Diamond Bolts (e)' },
            { lvl: 70, itemId: 'black_dhide_body', label: 'Black Dragonhide & Karil’s Crossbow' },
          ],
        },
      ],
    },
    prayer: {
      summary: 'Channel divine blessings to boost stats, protect items on death, and block 100% of PvM Melee, Ranged, or Magic damage!',
      tips: 'Bury Bones (4.5 XP), Big Bones (15 XP), or Dragon Bones (72 XP). Recharge Prayer points for free at any Church Altar or Edgeville Monastery (+2 bonus!).',
      categories: [
        {
          name: 'Key Prayers & Bones',
          entries: PRAYERS.map((p) => ({
            lvl: p.level,
            itemId: p.level >= 37 ? 'dragon_bones' : p.level >= 25 ? 'big_bones' : 'bones',
            label: `${p.name} (Drain ${p.drainEffect})`,
            sub: p.description,
          })),
        },
      ],
    },
    magic: {
      summary: 'Master all 32 Standard Spellbook spells: Strikes, Bolts, Blasts, Teleports, Alchemy, Superheat Item, Enchanting, Bind/Snare, and Tele Block!',
      tips: 'Wield an Elemental Staff (Air, Water, Earth, Fire) for infinite runes of that element! Press H or click Home Teleport for a free 16-tick ritual back to Lumbridge.',
      categories: [
        {
          name: 'Standard Spellbook (32 Spells)',
          entries: SPELLS.map((s) => ({
            lvl: s.level,
            itemId: s.runes[0]?.itemId ?? 'air_rune',
            label: `${s.name}${s.maxHit > 0 ? ` (Max ${s.maxHit})` : ''} · ${s.baseXp} XP`,
            sub: s.description,
          })),
        },
      ],
    },
    cooking: {
      summary: 'Cook raw fish, meats, pies, pizzas, bread, and cakes on Ranges or Campfires to produce life-saving healing food.',
      tips: 'The Lumbridge Castle Cook-o-matic Range gives a -5% burn bonus after completing Cook’s Assistant!',
      categories: [{ name: 'All Cooking Recipes', entries: cookingEntries }],
    },
    woodcutting: {
      summary: 'Chop trees across Gielinor for Firemaking, Fletching, and River Lum Canoes.',
      tips: 'Draynor Village Willows (Lvl 30) are right beside the bank; Edgeville & Varrock Yews (Lvl 60) earn great coins and XP.',
      categories: [
        { name: 'Trees', entries: wcEntries },
        {
          name: 'Axes & River Lum Canoes',
          entries: [
            { lvl: 1, itemId: 'bronze_axe', label: 'Bronze & Iron Axe' },
            { lvl: 6, itemId: 'steel_axe', label: 'Steel (6) · Mithril (21) · Adamant (31) · Rune (41) · Dragon Axe (61)' },
            { lvl: 12, itemId: 'logs', label: 'Log Canoe (1 River Lum Stop)' },
            { lvl: 27, itemId: 'oak_logs', label: 'Dugout Canoe (2 Stops)' },
            { lvl: 42, itemId: 'willow_logs', label: 'Stable Dugout (3 Stops)' },
            { lvl: 57, itemId: 'yew_logs', label: 'Waka Canoe (Any Stop + Wilderness Pond)' },
          ],
        },
      ],
    },
    fletching: {
      summary: 'Carve logs with a Knife into unstrung bows and attach Bow Strings spun from Flax to craft bows up to Magic Longbow!',
      tips: 'Pick Flax, spin it into Bow Strings on any Spinning Wheel, and use a Knife on Logs to fletch high-value bows.',
      categories: [{ name: 'Fletching Recipes', entries: fletchingEntries }],
    },
    fishing: {
      summary: 'Catch Shrimps, Trout, Salmon, Lobster, Swordfish, and Sharks across rivers and coastal piers.',
      tips: 'Fly-fish Trout & Salmon along River Lum (Barbarian Village / Lumbridge) for rapid XP, or cage Lobsters on Karamja Pier!',
      categories: [{ name: 'Fishing Catches', entries: fishingEntries }],
    },
    firemaking: {
      summary: 'Use a Tinderbox on logs to light blazing campfires anywhere on open land for Cooking and fast XP.',
      tips: 'Normal (1), Oak (15), Willow (30), Maple (45), and Yew (60) logs grant progressively larger XP bursts.',
      categories: [
        {
          name: 'Burnable Logs',
          entries: [
            { lvl: 1, itemId: 'logs', label: 'Normal Logs (40 XP)' },
            { lvl: 15, itemId: 'oak_logs', label: 'Oak Logs (60 XP)' },
            { lvl: 30, itemId: 'willow_logs', label: 'Willow Logs (90 XP)' },
            { lvl: 45, itemId: 'maple_logs', label: 'Maple Logs (135 XP)' },
            { lvl: 60, itemId: 'yew_logs', label: 'Yew Logs (202.5 XP)' },
          ],
        },
      ],
    },
    crafting: {
      summary: 'Spin wool & flax, tan & stitch leather/dragonhide armour, shape pottery, cut gems, and cast gold/silver jewellery & tiaras.',
      tips: 'Visit Ellis in Al Kharid to tan Cowhides, spin wool on Lumbridge Castle Floor 1, or smelt jewellery at Al Kharid & Edgeville furnaces!',
      categories: [{ name: 'Crafting Recipes', entries: craftingEntries.slice(0, 45) }],
    },
    smithing: {
      summary: 'Smelt raw ores into metallic bars at any Furnace, then hammer bars into full weapons and armour on an Anvil (Runite gear unlocks smoothly from Level 50 to 63!).',
      tips: 'Varrock West Bank -> Varrock Anvils is the fastest classic Smithing loop; complete The Knight’s Sword for a huge early 12,725 XP jump, and reach Level 50–63 to smelt and forge full Runite gear!',
      categories: [
        { name: 'Furnace Smelting', entries: smeltingEntries },
        { name: 'Anvil Smithing Tiers', entries: smithingTiers },
      ],
    },
    mining: {
      summary: 'Extract Rune Essence, Clay, Copper, Tin, Iron, Silver, Coal, Gold, Mithril (Lvl 40), Adamantite (Lvl 45), Blurite, Barronite, and Runite ore (Lvl 50)!',
      tips: 'Upgrade your pickaxe at Nurmof’s shop inside the Dwarven Mine; mine Mithril at Level 40, Adamantite at Level 45, and Runite ore in the deep Wilderness starting at Level 50!',
      categories: [
        { name: 'Minable Rocks', entries: miningEntries },
        {
          name: 'Pickaxes',
          entries: [
            { lvl: 1, itemId: 'bronze_pickaxe', label: 'Bronze & Iron Pickaxe' },
            { lvl: 6, itemId: 'steel_pickaxe', label: 'Steel Pickaxe' },
            { lvl: 21, itemId: 'mithril_pickaxe', label: 'Mithril Pickaxe' },
            { lvl: 31, itemId: 'adamant_pickaxe', label: 'Adamant Pickaxe' },
            { lvl: 41, itemId: 'rune_pickaxe', label: 'Rune Pickaxe' },
            { lvl: 61, itemId: 'dragon_pickaxe', label: 'Dragon Pickaxe (King Black Dragon Drop)' },
          ],
        },
      ],
    },
    herblore: {
      summary: 'Combine herbs and secondary ingredients with Vials of Water to brew combat boosts, Prayer Potions, Antifire, and Saradomin Brews.',
      tips: 'Complete Druidic Ritual in Taverley (Kaqemeex -> Sanfew -> Cauldron of Thunder) for early XP, and farm herbs from Chaos Druids!',
      categories: [{ name: 'Potion Recipes', entries: herbloreEntries }],
    },
    agility: {
      summary: 'Run obstacle courses across Lumbridge and Draynor Rooftops to accelerate passive Run Energy regeneration.',
      tips: 'Train on the Lumbridge Course from Level 1, then move to the Draynor Village Rooftop Course at Level 10 (zero fail rate at Level 30!).',
      categories: [
        {
          name: 'Obstacles & Courses',
          entries: AGILITY_OBSTACLES.map((o) => ({
            lvl: o.reqLevel,
            itemId: 'leather_boots',
            label: `${o.name} (${o.xp} XP)`,
            sub: `${o.course === 'draynor' ? 'Draynor Rooftop' : 'Lumbridge Course'} · (${o.startX}, ${o.startZ})`,
          })).sort((a, b) => a.lvl - b.lvl),
        },
      ],
    },
    thieving: {
      summary: 'Pickpocket townsfolk and guards or pilfer loot from Bakery, Tea, and Silk market stalls for quick coins and food.',
      tips: 'Watch out for stun damage when pickpocketing; steal from Varrock Tea Stall (Lvl 5) and Al Kharid Silk Stall (Lvl 20) for steady XP.',
      categories: [
        {
          name: 'Pickpocketing',
          entries: [
            { lvl: 1, itemId: 'coins', label: 'Man & Woman (8 XP — Lumbridge, Varrock, Falador)' },
            { lvl: 10, itemId: 'coins', label: 'Farmer (14.5 XP — Lumbridge & Draynor fields)' },
            { lvl: 25, itemId: 'coins', label: 'Al-Kharid Warrior (26 XP — Al Kharid Palace)' },
            { lvl: 40, itemId: 'coins', label: 'Guard (46.8 XP — Varrock, Falador & Ardougne)' },
          ],
        },
        {
          name: 'Market Stalls',
          entries: [
            { lvl: 5, itemId: 'cake', label: 'Bakery Stall (16 XP — Cakes, Bread & Chocolate)' },
            { lvl: 5, itemId: 'cup_of_tea', label: 'Tea Stall (16 XP — Varrock East)' },
            { lvl: 20, itemId: 'silk', label: 'Silk Stall (24 XP — Al Kharid Bazaar)' },
          ],
        },
      ],
    },
    runecrafting: {
      summary: 'Mine Rune Essence and bind it at all 6 elemental pocket-dimension Altars (Air, Mind, Water, Earth, Fire, Body) — plus infuse Elemental Tiaras!',
      tips: 'Complete Rune Mysteries first, then ask Aubury or Sedridor to teleport you to the Rune Essence Mine. Infuse a Silver Tiara with a Talisman at an Altar to wear it hands-free!',
      categories: [{ name: 'All 6 Elemental Altars', entries: rcEntries }],
    },
    slayer: {
      summary: 'Take combat assignments from Slayer Master Vannaka (Edgeville Dungeon & Morytania Slayer Tower) to earn Slayer Points and unlock Gargoyles & Abyssal Demons!',
      tips: 'Equip a Black Mask or Slayer Helmet for +15% accuracy and damage on task. Click your Enchanted Gem anytime to check remaining kills!',
      categories: [
        {
          name: 'Slayer Rewards & Endgame Monsters',
          entries: [
            { lvl: 1, itemId: 'enchanted_gem', label: 'Vannaka — Edgeville Dungeon & Morytania Slayer Tower' },
            { lvl: 1, itemId: 'black_mask', label: 'Black Mask (+15% Accuracy & Damage on Task)' },
            { lvl: 1, itemId: 'slayer_helmet', label: 'Slayer Helmet (50 Slayer Points)' },
            { lvl: 75, itemId: 'granite_maul', label: 'Gargoyles (Drops Granite Maul, Rune Boots & Dark Bow)' },
            { lvl: 85, itemId: 'abyssal_whip', label: 'Abyssal Demons (Drops Abyssal Whip & Dragon Claws)' },
          ],
        },
      ],
    },
  };
}

// ============================================================================
// 5. NPC COMBAT WEAKNESS & TACTICAL TIPS (Derived from Real Stats & Archetypes)
// ============================================================================

const BOSS_TACTICS: Record<string, { weakness: string; tips: string }> = {
  elvarg_dragon: {
    weakness: 'Stab (Rune Sword / Dragon Dagger) & Ranged',
    tips: 'ALWAYS equip an Anti-dragon shield from Duke Horacio to reduce deadly dragonfire! Bring high-healing food (Lobster/Swordfish) and Protect from Melee if 43+ Prayer.',
  },
  king_black_dragon: {
    weakness: 'Stab & Ranged (Rune Crossbow / Bolts)',
    tips: 'Mandatory Anti-dragon shield (or Dragonfire shield) plus Antifire Potions! Stand in melee range with Protect from Melee to mitigate elemental breaths.',
  },
  tztok_jad: {
    weakness: 'Ranged (Rune Crossbow / Magic Shortbow)',
    tips: 'Watch TzTok-Jad’s telegraphed attack stances and overhead shouts carefully: switch to Protect from Magic for fireballs and Protect from Missiles for stomps! Use Italy Rock to trap and heal safely.',
  },
  general_graardor: {
    weakness: 'Slash / Melee & Ranged (Protect from Melee)',
    tips: 'Activate Protect from Melee and wear high Ranged-defence plate armour (Barrows or Rune) against his shockwave! Bring Sharks, Prayer Potions, and Saradomin Brews.',
  },
  giant_mole: {
    weakness: 'Melee (Dharok’s / Dragon Scimitar) & Protect from Melee',
    tips: 'Dig on a Mole Hill in Falador Park with a Spade. Use Protect from Melee for zero damage; follow chat compass directions whenever the Giant Mole burrows!',
  },
  obor: {
    weakness: 'Magic (Fire Blast / Bind) & Protect from Missiles/Melee',
    tips: 'Requires a Giant Key from Hill Giants in Edgeville Dungeon. Stay at distance with Bind/Snare + Protect from Missiles, or tank up close with Protect from Melee.',
  },
  bryophyta: {
    weakness: 'Slash & Fire Magic (Protect from Magic)',
    tips: 'Requires a Mossy Key from Moss Giants in Varrock Sewers. Activate Protect from Magic and bring an Axe to clear any growthlings quickly.',
  },
  count_draynor: {
    weakness: 'Melee / Slash (Weakened by Garlic)',
    tips: 'MUST carry a Stake and a Hammer in your inventory to deliver the killing blow! Bringing Garlic from Morgan’s upstairs cupboard noticeably lowers his combat stats.',
  },
  delrith: {
    weakness: 'Silverlight (Required for final banishment)',
    tips: 'Equip Silverlight before landing the finishing blow at the Dark Wizards’ Stone Circle south of Varrock, or Delrith will reform!',
  },
  dharok: {
    weakness: 'Magic (Fire Blast / Crumble Undead)',
    tips: 'NEVER fight Dharok at low HP without Protect from Melee — his max hit skyrockets as his HP drops! Cast Fire Blast while praying Protect from Melee.',
  },
  ahrim: {
    weakness: 'Ranged (Dragonhide + Magic Shortbow / Crossbow)',
    tips: 'Use Protect from Magic and attack with Ranged while wearing Dragonhide armour.',
  },
  karil: {
    weakness: 'Melee (Slash / Dragon Scimitar) & Protect from Missiles',
    tips: 'Activate Protect from Missiles immediately — Karil’s Crossbow fires rapidly and hits hard through robes.',
  },
  verac: {
    weakness: 'Magic (Fire Blast)',
    tips: 'Verac can hit through armour and Prayer — bring extra food (Lobster/Shark) and burn him down quickly with Magic.',
  },
  torag: {
    weakness: 'Magic (Fire Blast)',
    tips: 'High Melee defence but very low Magic defence. Pray Protect from Melee and cast Fire Blast.',
  },
  guthan: {
    weakness: 'Magic (Fire Blast)',
    tips: 'Pray Protect from Melee to prevent Guthan’s spear attacks and heal procs while nuking him with Magic.',
  },
  tree_spirit: {
    weakness: 'Magic & Ranged (Safespot behind Dramen Tree)',
    tips: 'Defeat the Tree Spirit inside Entrana/Zanaris glade to claim a Dramen Branch and carve your Dramen Staff for Lost City.',
  },
  melzar_the_mad: {
    weakness: 'Ranged & Melee (Dragonhide vs Magic)',
    tips: 'Wear Dragonhide armour to shrug off his spells and defeat him in Melzar’s Maze to reach the Crandor Map piece.',
  },
  ancient_guardian: {
    weakness: 'Crush & Magic (Protect from Melee)',
    tips: 'Guard your HP with food and Protect from Melee during Below Ice Mountain.',
  },
};

function deriveCombatMeta(a: (typeof NPC_ARCHETYPES)[number]): { weakness: string | null; combatTips: string | null } {
  if (a.combatLevel <= 0) return { weakness: null, combatTips: null };
  const boss = BOSS_TACTICS[a.typeId];
  if (boss) return { weakness: boss.weakness, combatTips: boss.tips };

  const id = a.typeId.toLowerCase();
  const name = a.name.toLowerCase();

  if (id.includes('dragon') || name.includes('dragon')) {
    return {
      weakness: 'Stab & Ranged (Anti-dragon shield required)',
      combatTips: 'Equip an Anti-dragon shield (from Duke Horacio) to block dragonfire damage! Drops valuable Dragon Bones and Dragonhide.',
    };
  }
  if (id.includes('demon') || name.includes('demon')) {
    return {
      weakness: 'Silverlight, Ranged & Magic',
      combatTips: `Silverlight deals bonus damage against demons. ${a.maxHit >= 8 ? 'Use Protect from Melee or safespot with Ranged/Magic.' : 'Bring food and decent armour.'}`,
    };
  }
  if (
    id.includes('skeleton') ||
    id.includes('zombie') ||
    id.includes('ghost') ||
    id.includes('ankou') ||
    id.includes('vampyre')
  ) {
    return {
      weakness: 'Crush & Crumble Undead (39 Magic)',
      combatTips: 'Undead monster — Crumble Undead deals heavy bonus Magic damage. Weak to Crush weapons as well.',
    };
  }
  if (a.attackStyle === 'magic') {
    return {
      weakness: 'Ranged (Dragonhide armour)',
      combatTips: `Casts Magic attacks (Max hit ${a.maxHit}). Wear Dragonhide or Leather armour for high Magic defence${a.maxHit >= 6 ? ', or activate Protect from Magic (37 Prayer).' : '.'}`,
    };
  }
  if (a.attackStyle === 'ranged') {
    return {
      weakness: 'Melee (Plate armour)',
      combatTips: `Attacks from range (Max hit ${a.maxHit}). Wear metallic plate armour${a.maxHit >= 7 ? ' or use Protect from Missiles (40 Prayer).' : ' and close the distance quickly.'}`,
    };
  }
  if (a.combatLevel <= 10) {
    return {
      weakness: 'Any combat style (Beginner friendly)',
      combatTips: `Low-level training target (Max hit ${a.maxHit}, ${a.maxHp} HP). Ideal for Levels 1–20 Melee, Ranged, or Magic.`,
    };
  }
  if (a.combatLevel <= 45) {
    return {
      weakness: 'Slash, Magic & Ranged safespots',
      combatTips: `${a.aggressive ? 'Aggressive — stay alert! ' : ''}Deals up to ${a.maxHit} Melee damage (${a.maxHp} HP). Great mid-level training with Trout/Lobster or Ranged safespotting.`,
    };
  }
  return {
    weakness: 'Slash / Magic & Protect from Melee',
    combatTips: `${a.aggressive ? 'Aggressive high-level monster. ' : ''}Hits up to ${a.maxHit} Melee (${a.maxHp} HP). Bring Lobsters/Swordfish and consider Protect from Melee (43 Prayer) or a Ranged safespot.`,
  };
}

// Canonical locations for boss-summoned / alias NPCs without static NPC_SPAWNS rows
const FALLBACK_NPC_LOCATIONS: Record<string, { id: string; kind: WikiLocationKind }[]> = {
  count_draynor: [{ id: 'count_draynor_crypt', kind: 'dungeon' }],
  grizzly_bear: [{ id: 'varrock', kind: 'location' }],
  spider: [{ id: 'lumbridge', kind: 'location' }],
  minotaur_lvl27: [{ id: 'stronghold_f1_war', kind: 'dungeon' }],
  shade: [{ id: 'stronghold_f4_death', kind: 'dungeon' }],
  ogress_warrior: [{ id: 'corsair_cove_dungeon', kind: 'dungeon' }],
  ogress_shaman: [{ id: 'corsair_cove_dungeon', kind: 'dungeon' }],
  flawed_golem: [{ id: 'ruins_of_camdozaal', kind: 'dungeon' }],
  mind_golem: [{ id: 'ruins_of_camdozaal', kind: 'dungeon' }],
  body_golem: [{ id: 'ruins_of_camdozaal', kind: 'dungeon' }],
  ancient_guardian: [{ id: 'ruins_of_camdozaal', kind: 'dungeon' }],
  deadly_red_spider: [
    { id: 'karamja_volcano_crandor', kind: 'dungeon' },
    { id: 'varrock_sewers', kind: 'dungeon' },
  ],
  monk_of_zamorak: [{ id: 'wilderness', kind: 'location' }],
  wizard: [{ id: 'draynor', kind: 'location' }],
  mugger: [{ id: 'varrock', kind: 'location' }],
  king_scorpion: [{ id: 'dwarven_mine', kind: 'dungeon' }],
  earth_warrior: [{ id: 'edgeville_dungeon', kind: 'dungeon' }],
  ithoi_the_navigator: [{ id: 'karamja', kind: 'location' }],
  diango: [{ id: 'draynor', kind: 'location' }],
  fortunato: [{ id: 'draynor', kind: 'location' }],
  ned: [{ id: 'draynor', kind: 'location' }],
  dommik: [{ id: 'al_kharid', kind: 'location' }],
  louie_legs: [{ id: 'al_kharid', kind: 'location' }],
  ranael: [{ id: 'al_kharid', kind: 'location' }],
  karim: [{ id: 'al_kharid', kind: 'location' }],
  charlie_the_tramp: [{ id: 'varrock', kind: 'location' }],
  harlan_melee_tutor: [{ id: 'lumbridge', kind: 'location' }],
  nemarti_ranged_tutor: [{ id: 'lumbridge', kind: 'location' }],
  mikasi_magic_tutor: [{ id: 'lumbridge', kind: 'location' }],
};

// ============================================================================
// 6. QUEST RECOMMENDED ITEMS & LENGTH HELPERS
// ============================================================================

const QUEST_RECOMMENDED: Record<string, { itemId: string; note: string }[]> = {
  cooks_assistant: [
    { itemId: 'bucket', note: 'For milking a Dairy Cow (spawns in Lumbridge Castle cellar/kitchen).' },
    { itemId: 'pot', note: 'For collecting milled Flour at Mill Lane Mill (spawns on the kitchen table).' },
  ],
  sheep_shearer: [{ itemId: 'shears', note: 'Free ground spawn inside Fred the Farmer’s house.' }],
  goblin_diplomacy: [{ itemId: 'coins', note: 'Bring ~20 coins to buy dyes from Aggie in Draynor Village.' }],
  restless_ghost: [{ itemId: 'shrimps', note: 'Bring a few food items in case the Skeleton Warlock hits you in Wizards’ Tower Basement.' }],
  vampyre_slayer: [
    { itemId: 'garlic', note: 'Grab from Morgan’s upstairs cupboard — weakens Count Draynor.' },
    { itemId: 'rune_scimitar', note: 'Bring your best melee weapon and Lobsters/Trout for Count Draynor.' },
    { itemId: 'lobster', note: 'Healing food for the Count Draynor boss fight.' },
  ],
  demon_slayer: [
    { itemId: 'bucket_of_water', note: 'Pour down Varrock Palace drain to wash Sir Prysin’s Key loose.' },
    { itemId: 'trout', note: 'Food for fighting Delrith and Dark Wizards at the Stone Circle.' },
  ],
  dragon_slayer: [
    { itemId: 'anti_dragon_shield', note: 'ESSENTIAL! Claim free from Duke Horacio in Lumbridge Castle before fighting Elvarg.' },
    { itemId: 'lobster', note: 'Full inventory of Lobsters or Swordfish for Elvarg (Lv 83).' },
    { itemId: 'strength_potion_4', note: 'Combat boost potion speeds up the Elvarg boss fight.' },
    { itemId: 'rune_scimitar', note: 'Bring your strongest 1-handed weapon so you can wear the Anti-dragon shield!' },
  ],
  the_knights_sword: [
    { itemId: 'iron_pickaxe', note: 'Required to mine Blurite Ore in Asgarnian Ice Dungeon (10 Mining).' },
    { itemId: 'trout', note: 'Food to run past Ice Warriors and Ice Giants in Asgarnian Ice Dungeon.' },
  ],
  dorics_quest: [{ itemId: 'iron_pickaxe', note: 'To mine Clay, Copper Ore, and Iron Ore at Rimmington Mine.' }],
  black_knights_fortress: [
    { itemId: 'iron_chainbody', note: 'Disguise required to enter Black Knights’ Fortress.' },
    { itemId: 'bronze_med_helm', note: 'Disguise required to enter Black Knights’ Fortress.' },
    { itemId: 'cabbage', note: 'Must be a regular Cabbage (NOT from Draynor Manor!) to sabotage the cauldron.' },
  ],
  lost_city: [
    { itemId: 'bronze_axe', note: 'Required to chop the Dramen Tree after defeating the Tree Spirit.' },
    { itemId: 'lobster', note: 'Food and Magic/Ranged gear to defeat the Tree Spirit.' },
  ],
  warriors_guild_defenders: [
    { itemId: 'rune_scimitar', note: 'Strong melee gear for fighting Cyclopes inside Warriors’ Guild.' },
    { itemId: 'lobster', note: 'Food for sustained Cyclops farming (Lidio also sells food inside!).' },
  ],
};

// ============================================================================
// 7. FACILITY CLASSIFICATION HELPER (For Locations & Dungeons)
// ============================================================================

function classifyFacility(obj: { category: string; name: string }): { kind: string; label: string } | null {
  switch (obj.category) {
    case 'bank_booth':
    case 'bank_chest':
      return { kind: 'bank', label: obj.category === 'bank_chest' ? 'Bank Chest' : 'Bank' };
    case 'ge_booth':
    case 'ge_pillar':
      return { kind: 'ge', label: 'Grand Exchange' };
    case 'furnace':
      return { kind: 'furnace', label: 'Furnace' };
    case 'anvil':
      return { kind: 'anvil', label: 'Anvil' };
    case 'range':
      return { kind: 'range', label: 'Cooking Range' };
    case 'altar':
    case 'godsword_altar':
      return { kind: 'altar', label: 'Prayer Altar' };
    case 'spinning_wheel':
      return { kind: 'spinning_wheel', label: 'Spinning Wheel' };
    case 'canoe_station':
      return { kind: 'canoe', label: 'River Lum Canoe Station' };
    case 'ship_charter':
      return { kind: 'charter', label: 'Charter Ship / Dock' };
    case 'agility':
      return { kind: 'agility', label: 'Agility Course' };
    case 'hopper':
    case 'flour_bin':
      return { kind: 'mill', label: 'Windmill (Grain Mill)' };
    case 'fairy_ring':
      return { kind: 'fairy_ring', label: 'Fairy Ring' };
    case 'runecraft_altar':
      return { kind: 'runecraft_altar', label: 'Runecrafting Altar' };
    case 'market_stall':
      return { kind: 'stall', label: 'Thieving Market Stall' };
    case 'barrows_chest':
      return { kind: 'reward_chest', label: 'Barrows Reward Chest' };
    case 'stronghold_chest':
      return { kind: 'reward_chest', label: 'Stronghold Reward Chest' };
    default:
      return null;
  }
}

// ============================================================================
// 8. MAIN KNOWLEDGE-GRAPH BUILDER
// ============================================================================

function main(): void {
  const atlas = JSON.parse(fs.readFileSync(ATLAS_PATH, 'utf8')) as AtlasJson;
  const map = buildWorldMap();

  const itemName = (id: string) => ITEMS_BY_ID[id]?.name ?? id;

  // --------------------------------------------------------------------------
  // A. NPC Spawn Map -> Exact Locations & Dungeons + Coords
  // --------------------------------------------------------------------------
  const npcSpawnCount = new Map<string, number>();
  const npcZones = new Map<string, Set<string>>();
  // npcTypeId -> Map<`${kind}:${id}`, { locationId, locationName, kind, count, coords }>
  const npcPlaceMap = new Map<string, Map<string, WikiNpcLocationLink>>();

  for (const s of NPC_SPAWNS) {
    npcSpawnCount.set(s.typeId, (npcSpawnCount.get(s.typeId) ?? 0) + 1);
    const place = resolvePlaceAt(s.x, s.z);
    if (!npcZones.has(s.typeId)) npcZones.set(s.typeId, new Set());
    npcZones.get(s.typeId)!.add(place.zoneName);

    if (!npcPlaceMap.has(s.typeId)) npcPlaceMap.set(s.typeId, new Map());
    const pMap = npcPlaceMap.get(s.typeId)!;
    const key = `${place.kind}:${place.id}`;
    let entry = pMap.get(key);
    if (!entry) {
      entry = {
        locationId: place.id,
        locationName: place.name,
        kind: place.kind,
        count: 0,
        coords: [],
      };
      pMap.set(key, entry);
    }
    entry.count++;
    if (entry.coords.length < 6) {
      entry.coords.push([s.plane, s.x, s.z]);
    }
  }

  // --------------------------------------------------------------------------
  // B. NPC Drops & Reverse Index (itemId -> droppedBy)
  // --------------------------------------------------------------------------
  function getNpcDrops(a: (typeof NPC_ARCHETYPES)[number]) {
    const out: { itemId: string; itemName: string; minQty: number; maxQty: number; chance: number }[] = [];
    for (const g of a.guaranteedDrops ?? []) {
      out.push({
        itemId: g.itemId,
        itemName: itemName(g.itemId),
        minQty: g.minQty,
        maxQty: g.maxQty,
        chance: 1.0,
      });
    }
    const rares = a.rareDrops ?? [];
    const totalWeight = rares.reduce((sum, r) => sum + Math.max(0, r.weight), 0);
    if (totalWeight > 0) {
      for (const r of rares) {
        out.push({
          itemId: r.itemId,
          itemName: itemName(r.itemId),
          minQty: r.minQty,
          maxQty: r.maxQty,
          chance: Number((r.weight / totalWeight).toFixed(5)),
        });
      }
    }
    return out;
  }

  const itemDroppedBy = new Map<string, WikiItem['droppedBy']>();
  for (const a of NPC_ARCHETYPES) {
    const portrait = npcPortraitPath(a.modelId);
    for (const d of getNpcDrops(a)) {
      if (!itemDroppedBy.has(d.itemId)) itemDroppedBy.set(d.itemId, []);
      itemDroppedBy.get(d.itemId)!.push({
        npcId: a.typeId,
        name: a.name,
        portrait,
        combatLevel: a.combatLevel,
        chance: d.chance,
        minQty: d.minQty,
        maxQty: d.maxQty,
      });
    }
  }

  // --------------------------------------------------------------------------
  // C. Shops, Shopkeepers & Reverse Index (itemId -> soldBy with Location Link)
  // --------------------------------------------------------------------------
  const shopKeepers = new Map<
    string,
    { typeId: string; name: string; modelId: string; portrait: string; locations: string[]; place?: { id: string; name: string; kind: WikiLocationKind } }[]
  >();
  const seenShopKeeper = new Set<string>();
  for (const s of NPC_SPAWNS) {
    const a = NPC_BY_TYPE[s.typeId];
    if (!a) continue;
    const sid = resolveShopId(s.typeId, a.shopId);
    if (!sid || !SHOPS[sid]) continue;
    const key = `${sid}:${s.typeId}`;
    if (seenShopKeeper.has(key)) continue;
    seenShopKeeper.add(key);
    const place = resolvePlaceAt(s.x, s.z);
    if (!shopKeepers.has(sid)) shopKeepers.set(sid, []);
    shopKeepers.get(sid)!.push({
      typeId: s.typeId,
      name: a.name,
      modelId: a.modelId,
      portrait: npcPortraitPath(a.modelId),
      locations: [...(npcZones.get(s.typeId) ?? [])].slice(0, 4),
      place: { id: place.id, name: place.name, kind: place.kind },
    });
  }

  const itemSoldBy = new Map<string, WikiItem['soldBy']>();
  const shopsOut: WikiShop[] = Object.values(SHOPS).map((sh) => {
    const rawKeepers = shopKeepers.get(sh.id) ?? [];
    const primaryPlace = rawKeepers[0]?.place;
    let locationId: string;
    let locationName: string;
    let locationKind: WikiLocationKind;
    let imageSlug: string;

    if (primaryPlace) {
      locationId = primaryPlace.id;
      locationName = primaryPlace.name;
      locationKind = primaryPlace.kind;
      imageSlug =
        primaryPlace.kind === 'dungeon'
          ? DUNGEON_BY_ID.get(primaryPlace.id)?.parentLocationId ?? resolveLocationSlug(sh.name)
          : primaryPlace.id;
    } else {
      const slug = resolveLocationSlug(sh.name);
      locationId = slug;
      locationName = LOCATION_BY_ID.get(slug)?.name ?? 'Lumbridge';
      locationKind = 'location';
      imageSlug = slug;
    }

    const stock = sh.stock.map((st) => {
      const def = ITEMS_BY_ID[st.itemId];
      const baseVal = st.priceOverride ?? def?.value ?? 1;
      const buyPrice = Math.max(1, Math.round(baseVal * (sh.isGeneralStore ? 1.3 : 1.0)));
      const sellPrice = Math.max(
        1,
        Math.floor(Math.min(def?.value ?? baseVal, baseVal) * (sh.isGeneralStore ? 0.4 : 0.6))
      );
      if (!itemSoldBy.has(st.itemId)) itemSoldBy.set(st.itemId, []);
      itemSoldBy.get(st.itemId)!.push({
        shopId: sh.id,
        name: sh.name,
        price: buyPrice,
        qty: st.qty,
        locationId,
        locationName,
        locationKind,
      });
      return {
        itemId: st.itemId,
        itemName: def?.name ?? st.itemId,
        qty: st.qty,
        buyPrice,
        sellPrice,
      };
    });

    return {
      id: sh.id,
      name: sh.name,
      isGeneralStore: Boolean(sh.isGeneralStore),
      locationId,
      locationName,
      locationKind,
      locationImage: `/assets/wiki/locations/${imageSlug}.webp`,
      keepers: rawKeepers.map(({ typeId, name, modelId, portrait, locations }) => ({
        typeId,
        name,
        modelId,
        portrait,
        locations,
      })),
      stock,
    };
  });

  // --------------------------------------------------------------------------
  // D. Recipes & Gathering Bidirectional Index (createdBy & usedInRecipes)
  // --------------------------------------------------------------------------
  const itemCreatedBy = new Map<string, WikiItemCreatedBy[]>();
  const itemUsedInRecipes = new Map<string, WikiItemUsedInRecipe[]>();
  const recipeDedup = new Set<string>();

  function addRecipe(
    skillId: string,
    level: number,
    xp: number,
    method: string,
    outputItemId: string,
    outputQty: number,
    inputs: readonly { itemId: string; qty: number }[]
  ): void {
    const sig = `${skillId}|${outputItemId}|${method}|${inputs.map((i) => `${i.itemId}:${i.qty}`).join(',')}`;
    if (recipeDedup.has(sig)) return;
    recipeDedup.add(sig);

    const formattedInputs = inputs.map((i) => ({
      itemId: i.itemId,
      itemName: itemName(i.itemId),
      qty: i.qty,
    }));

    if (!itemCreatedBy.has(outputItemId)) itemCreatedBy.set(outputItemId, []);
    itemCreatedBy.get(outputItemId)!.push({
      skillId,
      level,
      xp,
      method,
      outputQty,
      inputs: formattedInputs,
    });

    for (const inp of inputs) {
      if (!itemUsedInRecipes.has(inp.itemId)) itemUsedInRecipes.set(inp.itemId, []);
      itemUsedInRecipes.get(inp.itemId)!.push({
        skillId,
        level,
        xp,
        method,
        outputItemId,
        outputItemName: itemName(outputItemId),
        qty: inp.qty,
      });
    }
  }

  // 1. Cooking
  for (const r of COOKING_RECIPES) {
    addRecipe('cooking', r.reqLevel, r.xp, 'Cook on Range / Fire', r.cookedItemId, 1, [
      { itemId: r.rawItemId, qty: 1 },
    ]);
  }
  // 2. Smelting
  for (const r of SMELTING_RECIPES) {
    addRecipe('smithing', r.reqLevel, r.xp, 'Smelt at Furnace', r.barItemId, 1, r.inputs);
  }
  // 3. Smithing (Anvil)
  for (const r of SMITHING_RECIPES) {
    addRecipe('smithing', r.reqLevel, r.xp, 'Smith on Anvil (Hammer)', r.outputItemId, r.outputQty, [
      { itemId: r.barItemId, qty: r.barsRequired },
    ]);
  }
  // 4. Crafting & Fletching (CRAFTING_RECIPES + WAVE6_FLETCHING_RECIPES)
  const allCraftRecipes = [...CRAFTING_RECIPES, ...(WAVE6_FLETCHING_RECIPES ?? [])];
  for (const c of allCraftRecipes) {
    const skillId = c.skill ?? (c.kind === 'fletch' ? 'fletching' : 'crafting');
    const methodLabel =
      c.kind === 'spin'
        ? 'Spinning Wheel'
        : c.kind === 'tan'
          ? 'Tan with Ellis (Al Kharid)'
          : c.kind === 'leather'
            ? 'Stitch Leather (Needle & Thread)'
            : c.kind === 'gem'
              ? 'Cut Gem (Chisel)'
              : 'Carve Bow (Knife)';
    const inputs: { itemId: string; qty: number }[] = [{ itemId: c.inputItemId, qty: 1 }];
    if (c.secondaryItemId) inputs.push({ itemId: c.secondaryItemId, qty: 1 });
    addRecipe(skillId, c.reqLevel, c.xp, methodLabel, c.outputItemId, c.outputQty, inputs);
  }
  // 5. Pottery (Wheel + Oven)
  for (const p of F2P_POTTERY_RECIPES) {
    addRecipe(
      'crafting',
      p.reqLevel,
      p.xp,
      p.stage === 'wheel' ? 'Pottery Wheel' : 'Fire in Pottery Oven',
      p.outputItemId,
      1,
      [{ itemId: p.inputItemId, qty: 1 }]
    );
  }
  // 6. Jewellery Casting
  for (const j of F2P_JEWELLERY_RECIPES) {
    const inputs: { itemId: string; qty: number }[] = [{ itemId: j.barItemId, qty: 1 }];
    if (j.gemItemId) inputs.push({ itemId: j.gemItemId, qty: 1 });
    addRecipe(
      'crafting',
      j.reqLevel,
      j.xp,
      `Cast at Furnace (${itemName(j.mouldItemId)})`,
      j.outputItemId,
      1,
      inputs
    );
  }
  // 7. Amulet Stringing
  for (const [unstrungId, strungId] of Object.entries(F2P_AMULET_STRING_MAP)) {
    addRecipe('crafting', 1, 4, 'String Amulet with Ball of Wool', strungId, 1, [
      { itemId: unstrungId, qty: 1 },
      { itemId: 'ball_of_wool', qty: 1 },
    ]);
  }
  // 8. Bow Stringing
  for (const b of WAVE6_BOW_STRINGING_RECIPES) {
    addRecipe('fletching', b.reqLevel, b.xp, 'String Bow with Bow String', b.outputId, 1, [
      { itemId: b.unstrungId, qty: 1 },
      { itemId: 'bow_string', qty: 1 },
    ]);
  }
  // 9. Herblore
  for (const h of WAVE6_HERBLORE_RECIPES) {
    addRecipe('herblore', h.reqLevel, h.xp, 'Brew Potion (Herblore)', h.outputId, 1, [
      { itemId: h.herbId, qty: 1 },
      { itemId: h.secondaryId, qty: 1 },
      { itemId: 'vial_of_water', qty: 1 },
    ]);
  }
  // 10. Woodcutting
  for (const t of Object.values(WOODCUTTING_TREES)) {
    addRecipe('woodcutting', t.reqLevel, t.xp, `Chop ${t.name}`, t.logItemId, 1, []);
  }
  // 11. Mining
  for (const m of Object.values(MINING_ROCKS)) {
    addRecipe('mining', m.reqLevel, m.xp, `Mine ${m.name}`, m.oreItemId, 1, []);
  }
  // 12. Fishing
  for (const fm of Object.values(FISHING_METHODS)) {
    for (const c of fm.catches) {
      const toolText = `${fm.action} (${itemName(fm.toolItemId)}${fm.baitItemId ? ` + ${itemName(fm.baitItemId)}` : ''})`;
      addRecipe('fishing', c.reqLevel, c.xp, toolText, c.itemId, 1, []);
    }
  }
  // 13. Runecrafting (Runes + Tiaras)
  for (const rc of Object.values(RUNECRAFT_ALTARS)) {
    addRecipe('runecrafting', rc.reqLevel, rc.xpPerEssence, `Bind at ${rc.name}`, rc.runeId, 1, [
      { itemId: 'rune_essence', qty: 1 },
    ]);
    if (rc.tiaraId) {
      addRecipe('runecrafting', rc.reqLevel, rc.tiaraXp ?? 25, `Infuse Tiara at ${rc.name}`, rc.tiaraId, 1, [
        { itemId: 'silver_tiara', qty: 1 },
        { itemId: rc.talismanId, qty: 1 },
      ]);
    }
  }

  // --------------------------------------------------------------------------
  // E. Ground Item Spawns (from buildWorldMap().groundSpawns)
  // --------------------------------------------------------------------------
  const itemGroundSpawns = new Map<string, WikiItemGroundSpawn[]>();
  for (const gs of map.groundSpawns) {
    const place = resolvePlaceAt(gs.x, gs.z);
    if (!itemGroundSpawns.has(gs.itemId)) itemGroundSpawns.set(gs.itemId, []);
    itemGroundSpawns.get(gs.itemId)!.push({
      locationId: place.id,
      locationName: place.name,
      locationKind: place.kind,
      zoneName: place.zoneName,
      plane: gs.plane,
      x: gs.x,
      z: gs.z,
      qty: gs.qty,
      respawnTicks: gs.respawnTicks,
    });
  }

  // --------------------------------------------------------------------------
  // F. Spells Reverse Index (itemId -> usedBySpells for runes & elemental staves)
  // --------------------------------------------------------------------------
  const itemUsedBySpells = new Map<string, WikiItemSpellUse[]>();
  const runeToStaves = new Map<string, string[]>();
  for (const [staffId, runeId] of Object.entries(STAFF_INFINITE_RUNE)) {
    if (!runeToStaves.has(runeId)) runeToStaves.set(runeId, []);
    runeToStaves.get(runeId)!.push(staffId);
  }
  for (const sp of SPELLS) {
    for (const r of sp.runes) {
      if (!itemUsedBySpells.has(r.itemId)) itemUsedBySpells.set(r.itemId, []);
      itemUsedBySpells.get(r.itemId)!.push({
        spellId: sp.id,
        spellName: sp.name,
        level: sp.level,
        role: 'rune',
        qty: r.qty,
      });
      for (const staffId of runeToStaves.get(r.itemId) ?? []) {
        if (!itemUsedBySpells.has(staffId)) itemUsedBySpells.set(staffId, []);
        itemUsedBySpells.get(staffId)!.push({
          spellId: sp.id,
          spellName: sp.name,
          level: sp.level,
          role: 'staff',
          qty: 1,
        });
      }
    }
  }

  // --------------------------------------------------------------------------
  // G. Other Special Item Sources (Clues, Barrows Chest, Defenders, Stronghold)
  // --------------------------------------------------------------------------
  const itemOtherSources = new Map<string, Set<string>>();
  const addOtherSource = (id: string, note: string) => {
    if (!itemOtherSources.has(id)) itemOtherSources.set(id, new Set());
    itemOtherSources.get(id)!.add(note);
  };
  for (const c of BEGINNER_CLUE_REWARDS) {
    addOtherSource(c.itemId, 'Beginner Clue Scroll Reward Casket');
  }
  for (const bId of BARROWS_REWARD_ITEMS) {
    addOtherSource(bId, 'Barrows Reward Chest (Barrows Crypts)');
  }
  for (const dId of DEFENDER_LADDER) {
    addOtherSource(dId, "Warriors' Guild Cyclops (Progressive Defender Ladder)");
  }
  addOtherSource('fancy_boots', 'Stronghold of Security F4: Cradle of Life');
  addOtherSource('fighting_boots', 'Stronghold of Security F4: Cradle of Life');
  addOtherSource('saradomin_cape', 'Chamber of the Three Gods (Mage Bank Cavern)');
  addOtherSource('guthix_cape', 'Chamber of the Three Gods (Mage Bank Cavern)');
  addOtherSource('zamorak_cape', 'Chamber of the Three Gods (Mage Bank Cavern)');
  addOtherSource('fire_cape', 'Defeat TzTok-Jad inside TzHaar Fight Cave');
  addOtherSource('anti_dragon_shield', 'Free from Duke Horacio on Lumbridge Castle 1st Floor (Dragon Slayer)');
  addOtherSource('amulet_of_ghostspeak', 'Free from Father Urhney in Lumbridge Swamp (The Restless Ghost)');

  // --------------------------------------------------------------------------
  // H. Quest Bidirectional Index (Items <-> Quests <-> NPCs <-> Locations)
  // --------------------------------------------------------------------------
  const itemUsedInQuests = new Map<string, WikiItemQuestUse[]>();
  const npcInvolvedQuests = new Map<string, WikiNpcQuestRef[]>();
  const locationQuests = new Map<string, { id: string; name: string; difficulty: string; role: 'start' | 'visited' }[]>();
  const dungeonQuests = new Map<string, { id: string; name: string }[]>();

  function buildHowToGet(itemId: string): string {
    const parts: string[] = [];
    const gs = itemGroundSpawns.get(itemId);
    if (gs && gs.length > 0) {
      parts.push(`Ground spawn in ${gs[0].locationName} (${gs[0].x}, ${gs[0].z})`);
    }
    const sold = itemSoldBy.get(itemId);
    if (sold && sold.length > 0) {
      parts.push(`Buy at ${sold[0].name} (${sold[0].locationName}, ${sold[0].price} gp)`);
    }
    const created = itemCreatedBy.get(itemId);
    if (created && created.length > 0) {
      const c = created[0];
      parts.push(`${c.method} (Lvl ${c.level} ${SKILL_META[c.skillId as keyof typeof SKILL_META]?.name ?? c.skillId})`);
    }
    const dropped = itemDroppedBy.get(itemId);
    if (dropped && dropped.length > 0 && parts.length < 2) {
      const best = [...dropped].sort((a, b) => b.chance - a.chance)[0];
      parts.push(`Dropped by ${best.name} (Lv ${best.combatLevel})`);
    }
    const other = itemOtherSources.get(itemId);
    if (other && other.size > 0 && parts.length === 0) {
      parts.push([...other][0]);
    }
    if (parts.length === 0) {
      return 'Obtained during the quest or traded on the Grand Exchange.';
    }
    return parts.slice(0, 2).join(' · ');
  }

  // Helper to detect additional NPCs mentioned in a quest's stageJournal
  const npcSearchPairs = NPC_ARCHETYPES.filter((a) => a.name.length >= 5 && !['Guard', 'Man', 'Woman', 'Farmer', 'Goblin', 'Chicken', 'Sheep', 'Spider', 'Rat', 'Ghost', 'Monk', 'Pirate', 'Dwarf', 'Wizard', 'Knight', 'Banker'].includes(a.name))
    .map((a) => ({ typeId: a.typeId, name: a.name, lower: a.name.toLowerCase() }));

  const questsOut: WikiQuest[] = QUESTS.map((q) => {
    const helper = QUEST_HELPER_DEFS[q.id];
    const startArch = NPC_BY_TYPE[q.startNpcId];
    const startModelId = startArch?.modelId ?? 'guide';
    const startCoords: [number, number, number] = helper
      ? [helper.startPlane, helper.startX, helper.startZ]
      : [0, 450, 825];
    const startPlace = helper
      ? resolvePlaceAt(helper.startX, helper.startZ)
      : { id: resolveLocationSlug(q.startLocation), name: LOCATION_BY_ID.get(resolveLocationSlug(q.startLocation))?.name ?? 'Lumbridge', kind: 'location' as WikiLocationKind, zoneName: q.startLocation };
    const startLocationId =
      startPlace.kind === 'dungeon'
        ? DUNGEON_BY_ID.get(startPlace.id)?.parentLocationId ?? resolveLocationSlug(q.startLocation)
        : startPlace.id;

    // 1. Required Items (from QUEST_HELPER_DEFS + authoritative itemSources) + Reward Items -> reverse-index into itemUsedInQuests
    const itemSourceById = new Map((helper?.itemSources ?? []).map((src) => [src.itemId, src]));
    const seenReqItems = new Set<string>();
    const requiredItems: WikiQuestRequiredItem[] = [];
    for (const ri of helper?.allRequiredItems ?? []) {
      if (seenReqItems.has(ri.itemId)) continue;
      seenReqItems.add(ri.itemId);
      const resolvedName = ITEMS_BY_ID[ri.itemId]?.name ?? ri.name;
      const src = itemSourceById.get(ri.itemId);
      requiredItems.push({
        itemId: ri.itemId,
        itemName: resolvedName,
        qty: ri.qty,
        howToGet: src?.howToGet ?? buildHowToGet(ri.itemId),
        ...(src?.howToGetPt ? { howToGetPt: src.howToGetPt } : {}),
        ...(src?.howToGetEs ? { howToGetEs: src.howToGetEs } : {}),
      });
      if (!itemUsedInQuests.has(ri.itemId)) itemUsedInQuests.set(ri.itemId, []);
      itemUsedInQuests.get(ri.itemId)!.push({
        questId: q.id,
        questName: q.name,
        role: 'required',
        qty: ri.qty,
      });
    }

    const itemRewards = (q.rewards.items ?? []).map((it) => {
      if (!itemUsedInQuests.has(it.itemId)) itemUsedInQuests.set(it.itemId, []);
      itemUsedInQuests.get(it.itemId)!.push({
        questId: q.id,
        questName: q.name,
        role: 'reward',
        qty: it.qty,
      });
      return {
        itemId: it.itemId,
        itemName: itemName(it.itemId),
        qty: it.qty,
      };
    });

    // 2. Walkthrough Steps + Involved NPCs + Related Locations
    const involvedNpcMap = new Map<string, WikiQuestNpcRef>();
    const addInvolvedNpc = (typeId: string, role: 'starter' | 'involved') => {
      const arch = NPC_BY_TYPE[typeId];
      if (!arch) return;
      const existing = involvedNpcMap.get(typeId);
      if (!existing || role === 'starter') {
        involvedNpcMap.set(typeId, {
          typeId,
          name: arch.name,
          portrait: npcPortraitPath(arch.modelId),
          role: existing?.role === 'starter' ? 'starter' : role,
        });
      }
    };
    addInvolvedNpc(q.startNpcId, 'starter');

    const relatedLocMap = new Map<string, WikiQuestLocationRef>();
    const addRelatedPlace = (id: string, name: string, kind: WikiLocationKind, isStart = false) => {
      const k = `${kind}:${id}`;
      if (!relatedLocMap.has(k)) {
        relatedLocMap.set(k, { id, name, kind });
      }
      if (kind === 'location') {
        if (!locationQuests.has(id)) locationQuests.set(id, []);
        const list = locationQuests.get(id)!;
        const found = list.find((x) => x.id === q.id);
        if (!found) {
          list.push({ id: q.id, name: q.name, difficulty: q.difficulty, role: isStart ? 'start' : 'visited' });
        } else if (isStart) {
          found.role = 'start';
        }
      } else {
        if (!dungeonQuests.has(id)) dungeonQuests.set(id, []);
        const dList = dungeonQuests.get(id)!;
        if (!dList.some((x) => x.id === q.id)) dList.push({ id: q.id, name: q.name });
        const parentId = DUNGEON_BY_ID.get(id)?.parentLocationId;
        if (parentId) {
          const pLoc = LOCATION_BY_ID.get(parentId);
          if (pLoc) addRelatedPlace(pLoc.id, pLoc.name, 'location', false);
        }
      }
    };
    addRelatedPlace(startLocationId, LOCATION_BY_ID.get(startLocationId)?.name ?? startLocationId, 'location', true);
    if (startPlace.kind === 'dungeon') {
      addRelatedPlace(startPlace.id, startPlace.name, 'dungeon', false);
    }

    // Also link any NPCs & locations referenced inside authoritative Quest Helper itemSources
    for (const src of helper?.itemSources ?? []) {
      if (src.targetNpcId) {
        addInvolvedNpc(src.targetNpcId, src.targetNpcId === q.startNpcId ? 'starter' : 'involved');
      }
      if (typeof src.x === 'number' && typeof src.z === 'number') {
        const srcPlace = resolvePlaceAt(src.x, src.z);
        addRelatedPlace(srcPlace.id, srcPlace.name, srcPlace.kind, false);
      }
    }

    const walkthroughSteps: WikiQuestWalkthroughStep[] = (helper?.steps ?? []).map((st) => {
      const stPlace = resolvePlaceAt(st.x, st.z);
      addRelatedPlace(stPlace.id, stPlace.name, stPlace.kind, false);
      if (st.targetNpcId) {
        addInvolvedNpc(st.targetNpcId, st.targetNpcId === q.startNpcId ? 'starter' : 'involved');
      }
      const subSteps: WikiQuestWalkthroughSubStep[] = (st.subSteps ?? []).map((sub) => {
        const subPlace = resolvePlaceAt(sub.x, sub.z);
        addRelatedPlace(subPlace.id, subPlace.name, subPlace.kind, false);
        if (sub.targetNpcId) {
          addInvolvedNpc(sub.targetNpcId, sub.targetNpcId === q.startNpcId ? 'starter' : 'involved');
        }
        return {
          id: sub.id,
          hint: sub.hint,
          ...(sub.hintPt ? { hintPt: sub.hintPt } : {}),
          ...(sub.hintEs ? { hintEs: sub.hintEs } : {}),
          ...(sub.actionVerb ? { actionVerb: sub.actionVerb } : {}),
          targetName: sub.targetName,
          ...(sub.targetNpcId
            ? {
                targetNpcId: sub.targetNpcId,
                targetNpcName: NPC_BY_TYPE[sub.targetNpcId]?.name ?? sub.targetName,
              }
            : {}),
          ...(sub.targetObjectName ? { targetObjectName: sub.targetObjectName } : {}),
          ...(sub.targetItemId ? { targetItemId: sub.targetItemId } : {}),
          locationId: subPlace.id,
          locationName: subPlace.name,
          locationKind: subPlace.kind,
          coords: [sub.plane, sub.x, sub.z],
          ...(sub.dialogueHint && sub.dialogueHint.length > 0 ? { dialogueHint: [...sub.dialogueHint] } : {}),
          requiredItems: (sub.requiredItems ?? []).map((ri) => ({
            itemId: ri.itemId,
            itemName: ITEMS_BY_ID[ri.itemId]?.name ?? ri.name,
            qty: ri.qty,
          })),
        };
      });

      const journalDesc = q.stageJournal[st.stage] ?? [];
      return {
        stage: st.stage,
        title: st.title,
        ...(st.titlePt ? { titlePt: st.titlePt } : {}),
        ...(st.titleEs ? { titleEs: st.titleEs } : {}),
        ...(st.detailedTip ? { detailedTip: st.detailedTip } : {}),
        ...(st.detailedTipPt ? { detailedTipPt: st.detailedTipPt } : {}),
        ...(st.detailedTipEs ? { detailedTipEs: st.detailedTipEs } : {}),
        description: journalDesc,
        ...(st.targetName ? { targetName: st.targetName } : {}),
        ...(st.targetNpcId ? { targetNpcId: st.targetNpcId, targetNpcName: NPC_BY_TYPE[st.targetNpcId]?.name ?? st.targetName } : {}),
        locationId: stPlace.id,
        locationName: stPlace.name,
        locationKind: stPlace.kind,
        coords: [st.plane, st.x, st.z],
        ...(st.dialogueHint && st.dialogueHint.length > 0 ? { dialogueHint: [...st.dialogueHint] } : {}),
        requiredItems: (st.requiredItems ?? []).map((ri) => ({
          itemId: ri.itemId,
          itemName: ITEMS_BY_ID[ri.itemId]?.name ?? ri.name,
          qty: ri.qty,
        })),
        ...(subSteps.length > 0 ? { subSteps } : {}),
      };
    });

    // Scan stageJournal text for additional named quest NPCs (e.g. Dr. Harlow, Elvarg, Delrith, Count Draynor, Aggie, etc.)
    const allJournalText = Object.values(q.stageJournal).flat().join(' ').toLowerCase();
    for (const cand of npcSearchPairs) {
      if (allJournalText.includes(cand.lower)) {
        addInvolvedNpc(cand.typeId, cand.typeId === q.startNpcId ? 'starter' : 'involved');
      }
    }

    // Reverse-index involved NPCs -> npcInvolvedQuests
    for (const ref of involvedNpcMap.values()) {
      if (!npcInvolvedQuests.has(ref.typeId)) npcInvolvedQuests.set(ref.typeId, []);
      npcInvolvedQuests.get(ref.typeId)!.push({
        questId: q.id,
        questName: q.name,
        role: ref.role,
      });
    }

    // Authoritative quest length from Quest Helper PRO MAX (fallback heuristic if missing)
    const stepCount = walkthroughSteps.length || q.completeStage;
    const length: WikiQuest['length'] =
      helper?.length ??
      (q.id === 'dragon_slayer' || q.id === 'prince_ali_rescue' || stepCount >= 5
        ? 'Long'
        : stepCount <= 2 && requiredItems.length <= 3
          ? 'Short'
          : 'Medium');

    // Merge handcrafted QUEST_RECOMMENDED notes + helper.recommendedItems cleanly
    const recMap = new Map<string, WikiQuestRecommendedItem>();
    for (const r of QUEST_RECOMMENDED[q.id] ?? []) {
      recMap.set(r.itemId, {
        itemId: r.itemId,
        itemName: itemName(r.itemId),
        note: r.note,
      });
    }
    for (const hr of helper?.recommendedItems ?? []) {
      if (!recMap.has(hr.itemId)) {
        const src = itemSourceById.get(hr.itemId);
        recMap.set(hr.itemId, {
          itemId: hr.itemId,
          itemName: ITEMS_BY_ID[hr.itemId]?.name ?? hr.name,
          note: src?.howToGet ?? buildHowToGet(hr.itemId),
        });
      }
    }
    const recommendedItems: WikiQuestRecommendedItem[] = [...recMap.values()];

    return {
      id: q.id,
      name: q.name,
      difficulty: q.difficulty,
      length,
      startNpcId: q.startNpcId,
      startNpcName: startArch?.name ?? q.startNpcId,
      startNpcModelId: startModelId,
      startNpcPortrait: npcPortraitPath(startModelId),
      startLocation: q.startLocation,
      startLocationId,
      startCoords,
      locationImage: `/assets/wiki/locations/${startLocationId}.webp`,
      completeStage: q.completeStage,
      questPoints: q.rewards.questPoints,
      requiredQp: helper?.requiredQp ?? 0,
      requiredSkills: (helper?.requiredSkills as Record<string, number>) ?? {},
      requiredItems,
      recommendedItems,
      involvedNpcs: [...involvedNpcMap.values()].sort((a, b) => (a.role === 'starter' ? -1 : b.role === 'starter' ? 1 : a.name.localeCompare(b.name))),
      relatedLocations: [...relatedLocMap.values()],
      walkthroughSteps,
      xpRewards: q.rewards.xp ?? {},
      itemRewards,
      unlockText: q.rewards.unlockText ?? null,
      stages: q.stageJournal,
    };
  });

  // --------------------------------------------------------------------------
  // I. Items (Fully Cross-Linked WikiItem[])
  // --------------------------------------------------------------------------
  const itemsOut: WikiItem[] = ALL_ITEMS.map((it) => {
    const f = atlas.frames[it.id] ?? atlas.frames['coins'];
    return {
      id: it.id,
      numericId: it.numericId,
      name: it.name,
      examine: it.examine,
      value: it.value,
      highAlch: it.highAlch,
      lowAlch: it.lowAlch,
      weightKg: it.weightKg,
      stackable: it.stackable,
      tradeable: it.tradeable,
      noteable: it.noteable,
      equipSlot: it.equipSlot ?? null,
      twoHanded: Boolean(it.twoHanded),
      attackSpeed: it.attackSpeed ?? null,
      attackRange: it.attackRange ?? null,
      weaponStyle: it.weaponStyle ?? null,
      metalTier: it.metalTier ?? 'none',
      healAmount: it.healAmount ?? null,
      reqLevels: it.reqLevels ?? null,
      bonuses: it.bonuses ?? null,
      specialAttack: it.specialAttack
        ? {
            id: it.specialAttack.id,
            name: it.specialAttack.name,
            energyCost: it.specialAttack.energyCost,
            accuracyMult: it.specialAttack.accuracyMult,
            damageMult: it.specialAttack.damageMult,
            hits: it.specialAttack.hits,
          }
        : null,
      icon: f ? [f.x, f.y] : [0, 0],
      droppedBy: (itemDroppedBy.get(it.id) ?? []).sort((a, b) => b.chance - a.chance),
      soldBy: itemSoldBy.get(it.id) ?? [],
      usedInQuests: itemUsedInQuests.get(it.id) ?? [],
      createdBy: (itemCreatedBy.get(it.id) ?? []).sort((a, b) => a.level - b.level),
      usedInRecipes: (itemUsedInRecipes.get(it.id) ?? []).sort((a, b) => a.level - b.level),
      groundSpawns: itemGroundSpawns.get(it.id) ?? [],
      usedBySpells: (itemUsedBySpells.get(it.id) ?? []).sort((a, b) => a.level - b.level),
      otherSources: [...(itemOtherSources.get(it.id) ?? [])],
    };
  });

  // --------------------------------------------------------------------------
  // J. NPCs & Bosses (Fully Cross-Linked WikiNpc[])
  // --------------------------------------------------------------------------
  const npcsOut: WikiNpc[] = NPC_ARCHETYPES.map((a) => {
    const resolvedShop = resolveShopId(a.typeId, a.shopId) ?? null;
    const shopName = resolvedShop && SHOPS[resolvedShop] ? SHOPS[resolvedShop].name : null;
    const isBoss = BOSS_NPC_IDS.has(a.typeId) || a.combatLevel >= 120;
    let locLinks = [...(npcPlaceMap.get(a.typeId)?.values() ?? [])].sort((x, y) => y.count - x.count);
    let locNames = [...(npcZones.get(a.typeId) ?? [])].slice(0, 6);
    if (locLinks.length === 0 && FALLBACK_NPC_LOCATIONS[a.typeId]) {
      locLinks = FALLBACK_NPC_LOCATIONS[a.typeId].map((fb) => {
        const name =
          fb.kind === 'dungeon'
            ? DUNGEON_BY_ID.get(fb.id)?.name ?? fb.id
            : LOCATION_BY_ID.get(fb.id)?.name ?? fb.id;
        return {
          locationId: fb.id,
          locationName: name,
          kind: fb.kind,
          count: 1,
          coords: [],
        };
      });
      locNames = locLinks.map((l) => l.locationName);
    }
    const { weakness, combatTips } = deriveCombatMeta(a);

    return {
      typeId: a.typeId,
      name: a.name,
      modelId: a.modelId,
      portrait: npcPortraitPath(a.modelId),
      examine: a.examine,
      combatLevel: a.combatLevel,
      maxHp: a.maxHp,
      maxHit: a.maxHit,
      attackSpeed: a.attackSpeed,
      attackStyle: a.attackStyle,
      aggressive: Boolean(a.aggressive),
      respawnTicks: a.respawnTicks,
      isBoss,
      isBanker: Boolean(a.isBanker),
      isGeClerk: Boolean(a.isGeClerk),
      shopId: resolvedShop,
      shopName,
      spawnCount: npcSpawnCount.get(a.typeId) ?? 0,
      locations: locNames,
      locationLinks: locLinks,
      involvedQuests: npcInvolvedQuests.get(a.typeId) ?? [],
      weakness,
      combatTips,
      drops: getNpcDrops(a),
      pickpocket: a.pickpocket
        ? {
            reqLevel: a.pickpocket.reqLevel,
            xp: a.pickpocket.xp,
            coins: a.pickpocket.coins,
            failDamage: a.pickpocket.failDamage,
            stunTicks: a.pickpocket.stunTicks,
          }
        : null,
    };
  });

  // --------------------------------------------------------------------------
  // K. Aggregate Facilities, Resources & Ground Spawns Per Location & Dungeon
  // --------------------------------------------------------------------------
  interface PlaceBucket {
    facilities: Map<string, WikiLocationFacility>;
    trees: Set<string>;
    rocks: Set<string>;
    fishing: Set<string>;
    stalls: Set<string>;
    npcCounts: Map<string, number>;
    groundSpawns: { itemId: string; itemName: string; qty: number; plane: number; x: number; z: number }[];
  }
  const makeBucket = (): PlaceBucket => ({
    facilities: new Map(),
    trees: new Set(),
    rocks: new Set(),
    fishing: new Set(),
    stalls: new Set(),
    npcCounts: new Map(),
    groundSpawns: [],
  });

  const locBuckets = new Map<string, PlaceBucket>(LOCATION_SPECS.map((l) => [l.id, makeBucket()]));
  const dungBuckets = new Map<string, PlaceBucket>(DUNGEON_SPECS.map((d) => [d.id, makeBucket()]));

  const addObjToBucket = (b: PlaceBucket, o: (typeof map.objects)[number]) => {
    const fac = classifyFacility(o);
    if (fac) {
      let entry = b.facilities.get(fac.kind);
      if (!entry) {
        entry = { kind: fac.kind, label: fac.label, count: 0, coords: [] };
        b.facilities.set(fac.kind, entry);
      }
      entry.count++;
      if (entry.coords.length < 4) entry.coords.push([o.plane, o.x, o.z]);
    }
    if (o.category === 'tree') b.trees.add(o.name);
    if (o.category === 'rock') b.rocks.add(o.name);
    if (o.category === 'fishing_spot') b.fishing.add(o.name);
    if (o.category === 'market_stall') b.stalls.add(o.name);
  };

  for (const o of map.objects) {
    const dung = findDungeonAt(o.x, o.z);
    if (dung) {
      addObjToBucket(dungBuckets.get(dung.id)!, o);
      if (dung.id === 'zanaris') addObjToBucket(locBuckets.get('zanaris')!, o);
    } else {
      const place = resolvePlaceAt(o.x, o.z);
      const b = locBuckets.get(place.id);
      if (b) addObjToBucket(b, o);
    }
  }

  for (const s of NPC_SPAWNS) {
    const dung = findDungeonAt(s.x, s.z);
    if (dung) {
      const db = dungBuckets.get(dung.id)!;
      db.npcCounts.set(s.typeId, (db.npcCounts.get(s.typeId) ?? 0) + 1);
      if (dung.id === 'zanaris') {
        const zb = locBuckets.get('zanaris')!;
        zb.npcCounts.set(s.typeId, (zb.npcCounts.get(s.typeId) ?? 0) + 1);
      }
    } else {
      const place = resolvePlaceAt(s.x, s.z);
      const lb = locBuckets.get(place.id);
      if (lb) lb.npcCounts.set(s.typeId, (lb.npcCounts.get(s.typeId) ?? 0) + 1);
    }
  }

  for (const gs of map.groundSpawns) {
    const row = {
      itemId: gs.itemId,
      itemName: itemName(gs.itemId),
      qty: gs.qty,
      plane: gs.plane,
      x: gs.x,
      z: gs.z,
    };
    const dung = findDungeonAt(gs.x, gs.z);
    if (dung) {
      dungBuckets.get(dung.id)!.groundSpawns.push(row);
      if (dung.id === 'zanaris') locBuckets.get('zanaris')!.groundSpawns.push(row);
    } else {
      const place = resolvePlaceAt(gs.x, gs.z);
      locBuckets.get(place.id)?.groundSpawns.push(row);
    }
  }

  // --------------------------------------------------------------------------
  // L. Build All 14 First-Class Locations (`WikiLocation[]`)
  // --------------------------------------------------------------------------
  const locationsOut: WikiLocation[] = LOCATION_SPECS.map((spec) => {
    const b = locBuckets.get(spec.id)!;
    const allRefs: WikiLocationNpcRef[] = [...b.npcCounts.entries()].map(([typeId, count]) => {
      const a = NPC_BY_TYPE[typeId];
      const sid = a ? resolveShopId(a.typeId, a.shopId) ?? null : null;
      return {
        typeId,
        name: a?.name ?? typeId,
        portrait: npcPortraitPath(a?.modelId),
        combatLevel: a?.combatLevel ?? 0,
        isBoss: BOSS_NPC_IDS.has(typeId) || (a?.combatLevel ?? 0) >= 120,
        isBanker: Boolean(a?.isBanker),
        shopId: sid,
        shopName: sid && SHOPS[sid] ? SHOPS[sid].name : null,
        count,
      };
    });

    const npcs = allRefs
      .filter((r) => r.combatLevel === 0)
      .sort((a, b2) => a.name.localeCompare(b2.name));
    const monsters = allRefs
      .filter((r) => r.combatLevel > 0)
      .sort((a, b2) => Number(b2.isBoss) - Number(a.isBoss) || b2.combatLevel - a.combatLevel || b2.count - a.count);

    const locShops = shopsOut
      .filter((sh) => sh.locationKind === 'location' && sh.locationId === spec.id)
      .map((sh) => ({
        id: sh.id,
        name: sh.name,
        isGeneralStore: sh.isGeneralStore,
        keeperName: sh.keepers[0]?.name ?? null,
      }));

    const connectedDungeons = DUNGEON_SPECS.filter(
      (d) => d.parentLocationId === spec.id && d.id !== spec.id
    ).map((d) => ({
      id: d.id,
      name: d.name,
      entrance: d.entrance,
    }));

    return {
      id: spec.id,
      name: spec.name,
      region: spec.region,
      category: spec.category,
      image: `/assets/wiki/locations/${spec.id}.webp`,
      safeZone: spec.safeZone,
      centerCoords: spec.centerCoords,
      summary: spec.summary,
      description: spec.description,
      subAreas: spec.subAreas,
      transport: spec.transport,
      facilities: [...b.facilities.values()].sort((a, b2) => b2.count - a.count),
      shops: locShops,
      npcs,
      monsters,
      quests: (locationQuests.get(spec.id) ?? []).sort((a, b2) => (a.role === 'start' ? -1 : b2.role === 'start' ? 1 : a.name.localeCompare(b2.name))),
      groundSpawns: b.groundSpawns,
      connectedDungeons,
      skillingResources: {
        trees: [...b.trees].sort(),
        rocks: [...b.rocks].sort(),
        fishing: [...b.fishing].sort(),
        stalls: [...b.stalls].sort(),
      },
    };
  });

  // --------------------------------------------------------------------------
  // M. Build All 35 Dungeons (`WikiDungeon[]`)
  // --------------------------------------------------------------------------
  const dungeonsOut: WikiDungeon[] = DUNGEON_SPECS.map((d) => {
    const b = dungBuckets.get(d.id)!;
    const [x1, x2, z1, z2] = d.rect;
    const monsters = [...b.npcCounts.entries()]
      .map(([typeId, count]) => {
        const a = NPC_BY_TYPE[typeId];
        const modelId = a?.modelId ?? 'man';
        return {
          typeId,
          name: a?.name ?? typeId,
          modelId,
          portrait: npcPortraitPath(modelId),
          combatLevel: a?.combatLevel ?? 0,
          isBoss: BOSS_NPC_IDS.has(typeId) || (a?.combatLevel ?? 0) >= 120,
          count,
        };
      })
      .sort((a, b2) => Number(b2.isBoss) - Number(a.isBoss) || b2.combatLevel - a.combatLevel || b2.count - a.count);

    const dShops = shopsOut
      .filter((sh) => (sh.locationKind === 'dungeon' && sh.locationId === d.id) || (d.id === 'zanaris' && sh.locationId === 'zanaris'))
      .map((sh) => ({ id: sh.id, name: sh.name }));

    return {
      id: d.id,
      name: d.name,
      image: `/assets/wiki/dungeons/${d.id}.webp`,
      category: d.category,
      entrance: d.entrance,
      parentLocationId: d.parentLocationId,
      parentLocationName: LOCATION_BY_ID.get(d.parentLocationId)?.name ?? d.parentLocationId,
      centerCoords: [0, Math.round((x1 + x2) / 2), Math.round((z1 + z2) / 2)],
      description: d.description,
      highlights: d.highlights,
      monsters,
      ores: [...b.rocks].sort(),
      facilities: [...b.facilities.values()].sort((a, b2) => b2.count - a.count),
      shops: dShops,
      groundSpawns: b.groundSpawns,
      relatedQuests: dungeonQuests.get(d.id) ?? [],
      safeZone: true,
    };
  });

  // --------------------------------------------------------------------------
  // N. Skills (1–99 Roadmaps + Linked SKILL_CALCULATOR_METHODS + Quest XP!)
  // --------------------------------------------------------------------------
  const guidesBySkill = buildSkillGuides();
  const roadmapsBySkill = buildTrainingRoadmaps();

  const skillsOut: WikiSkill[] = SKILL_IDS.map((sid) => {
    const m = SKILL_META[sid];
    const g = guidesBySkill[sid];
    const calcMethods = SKILL_CALCULATOR_METHODS[sid] ?? [];
    const methods: WikiSkillMethod[] = calcMethods.map((cm) => ({
      id: cm.id,
      name: cm.name,
      level: cm.level,
      xp: cm.xp,
      category: cm.category ?? 'General',
      ...(cm.iconItemId ? { iconItemId: cm.iconItemId } : {}),
      ...(cm.iconKind ? { iconKind: cm.iconKind } : {}),
      ...(cm.iconKey ? { iconKey: cm.iconKey } : {}),
      ...(cm.iconKind === 'npc' && cm.iconKey && NPC_BY_TYPE[cm.iconKey] ? { npcId: cm.iconKey } : {}),
      ...(cm.iconKind === 'spell' && cm.iconKey ? { spellId: cm.iconKey } : {}),
    }));

    const questXpRewards = QUESTS.filter((q) => (q.rewards.xp?.[sid] ?? 0) > 0)
      .map((q) => ({
        questId: q.id,
        questName: q.name,
        xp: q.rewards.xp![sid]!,
      }))
      .sort((a, b) => b.xp - a.xp);

    return {
      id: sid,
      name: m.name,
      shortName: m.shortName,
      playable: m.playable,
      summary: g?.summary ?? 'Planned for a future expansion of Open OldRune.',
      tips: g?.tips ?? 'Stay tuned for updates on oldrune.cc!',
      trainingBrackets: roadmapsBySkill[sid] ?? [],
      methods,
      questXpRewards,
      categories: g?.categories ?? [],
    };
  });

  // --------------------------------------------------------------------------
  // O. Spells & Prayers
  // --------------------------------------------------------------------------
  const spellsOut = SPELLS.map((s) => ({
    id: s.id,
    name: s.name,
    level: s.level,
    kind: s.kind,
    baseXp: s.baseXp,
    maxHit: s.maxHit,
    castTicks: s.castTicks,
    autocastable: s.autocastable,
    undeadOnly: Boolean(s.undeadOnly),
    colorHex: s.colorHex,
    description: s.description,
    runes: s.runes.map((r) => ({
      itemId: r.itemId,
      itemName: itemName(r.itemId),
      qty: r.qty,
    })),
  }));

  const prayersOut = PRAYERS.map((p) => ({
    id: p.id,
    name: p.name,
    level: p.level,
    drainEffect: p.drainEffect,
    group: p.group,
    excludesGroups: p.excludesGroups,
    atkMult: p.atkMult ?? null,
    strMult: p.strMult ?? null,
    defMult: p.defMult ?? null,
    rngMult: p.rngMult ?? null,
    magMult: p.magMult ?? null,
    protectStyle: p.protectStyle ?? null,
    description: p.description,
  }));

  // --------------------------------------------------------------------------
  // P. Assemble & Write `public/wiki-data.json`
  // --------------------------------------------------------------------------
  const payload: WikiData = {
    meta: {
      brand: 'Open OldRune',
      domain: 'https://oldrune.cc',
      github: 'https://github.com/italoalmeida0/oldrune',
      license: 'CC BY-SA 4.0 — Italo Almeida',
      generatedAt: new Date().toISOString(),
      atlas: {
        image: '/assets/icons/items_atlas.png',
        width: atlas.width,
        height: atlas.height,
        cellWidth: atlas.cellWidth,
        cellHeight: atlas.cellHeight,
      },
      counts: {
        items: itemsOut.length,
        npcs: npcsOut.length,
        bosses: npcsOut.filter((n) => n.isBoss).length,
        quests: questsOut.length,
        questPoints: MAX_QUEST_POINTS,
        playableSkills: skillsOut.filter((s) => s.playable).length,
        totalSkills: skillsOut.length,
        shops: shopsOut.length,
        spells: spellsOut.length,
        prayers: prayersOut.length,
        locations: locationsOut.length,
        dungeons: dungeonsOut.length,
      },
    },
    items: itemsOut,
    npcs: npcsOut,
    quests: questsOut,
    locations: locationsOut,
    skills: skillsOut,
    shops: shopsOut,
    spells: spellsOut,
    prayers: prayersOut,
    dungeons: dungeonsOut,
  };

  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, JSON.stringify(payload));
  const kb = (fs.statSync(OUT_PATH).size / 1024).toFixed(1);
  console.log(`[build-wiki-data] Wrote ${OUT_PATH} (${kb} KB)`, payload.meta.counts);
}

main();
