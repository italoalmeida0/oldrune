// Generates `public/wiki-data.json` straight from authoritative `shared/` registries & `buildWorldMap()`.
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
  FISHING_METHODS,
  MINING_ROCKS,
  WOODCUTTING_TREES,
  RUNECRAFT_ALTARS,
  NPC_ARCHETYPES,
  NPC_BY_TYPE,
  NPC_SPAWNS,
  QUESTS,
  MAX_QUEST_POINTS,
  SPELLS,
  PRAYERS,
  SKILL_IDS,
  SKILL_META,
  AGILITY_OBSTACLES,
  WAVE6_FLETCHING_RECIPES,
  WAVE6_HERBLORE_RECIPES,
  buildWorldMap,
  getZoneAt,
} from '../shared/index.js';
import { SHOP_KEEPER_TO_SHOP_ID } from '../shared/shops_f2p_expansion.js';
import { WAVE6_SHOP_KEEPER_TO_SHOP_ID } from '../shared/wave6_endgame.js';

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

const BONUS_SHOP_KEEPERS: Record<string, string> = {
  fairy_shopkeeper: 'zanaris_dragon_market',
  lidio: 'warriors_guild_food',
  jatix: 'taverley_herblore_shop',
};

function resolveShopId(npcTypeId: string, archShopId?: string): string | undefined {
  return (
    archShopId ??
    SHOP_KEEPER_TO_SHOP_ID[npcTypeId] ??
    BONUS_SHOP_KEEPERS[npcTypeId] ??
    WAVE6_SHOP_KEEPER_TO_SHOP_ID[npcTypeId]
  );
}

function npcPortraitPath(modelId?: string): string {
  return `/assets/wiki/npcs/${modelId || 'man'}.webp`;
}

// Canonical 14 overworld region captures (`public/assets/wiki/locations/<slug>.webp`)
function resolveLocationSlug(raw: string): string {
  const s = raw.toLowerCase();
  if (s.includes('tutorial')) return 'tutorial_island';
  if (s.includes('grand exchange')) return 'grand_exchange';
  if (s.includes('zanaris') || s.includes('lost city')) return 'zanaris';
  if (s.includes('wilderness') || s.includes('mage bank') || s.includes('bandit') || s.includes('lundail')) {
    return 'wilderness';
  }
  if (s.includes('taverley') || s.includes('burthorpe') || s.includes('warriors') || s.includes('death plateau')) {
    return 'taverley';
  }
  if (s.includes('karamja') || s.includes('musa point') || s.includes('tzhaar') || s.includes('crandor')) {
    return 'karamja';
  }
  if (s.includes('goblin village')) return 'falador';
  if (s.includes('port sarim') || s.includes('rimmington') || s.includes('corsair') || s.includes('mudskipper')) {
    return 'port_sarim';
  }
  if (s.includes('barbarian') || s.includes('ice mountain') || s.includes('camdozaal') || s.includes('gunnarsgrunn')) {
    return 'barbarian_village';
  }
  if (s.includes('edgeville') || s.includes('monastery') || s.includes('oziach') || s.includes('slayer')) {
    return 'edgeville';
  }
  if (s.includes('al kharid') || s.includes('shantay') || s.includes('duel arena')) return 'al_kharid';
  if (s.includes('draynor') || s.includes('wizard')) return 'draynor';
  if (s.includes('falador') || s.includes('dwarven') || s.includes('doric') || s.includes('white knight')) {
    return 'falador';
  }
  if (
    s.includes('varrock') ||
    s.includes('champions') ||
    s.includes('lumber yard') ||
    s.includes('sawmill') ||
    s.includes('blue moon') ||
    s.includes('jolly boar') ||
    s.includes('dancing donkey')
  ) {
    return 'varrock';
  }
  return 'lumbridge';
}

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

// Canonical 35 Underground Realms & Pocket Dimensions (exact Wave 10B layout!)
interface DungeonSpec {
  id: string;
  name: string;
  category:
    | 'F2P Dungeon'
    | 'Stronghold of Security'
    | 'Runecrafting Altar'
    | 'Boss Lair'
    | 'Bonus & Endgame';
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
    entrance: 'Slayer Tower Gate east of Paterdomus across River Salve',
    description:
      'Fortified dark-brick Morytania gothic stronghold led by Slayer Master Vannaka, housing Gargoyles (75 Slayer -> Granite Maul) and Abyssal Demons (85 Slayer -> Abyssal Whip & Dragon Claws!).',
    rect: [18, 96, 222, 284],
    highlights: ['Vannaka Slayer Master & Rewards Shop', 'Gargoyles (75 Slayer -> Granite Maul)', 'Abyssal Demons (85 Slayer -> Abyssal Whip & Dragon Claws)'],
  },
];

// Clean, 100%-English Skill Guide Definitions (matching live gameplay across all 20 playable skills!)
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

function main(): void {
  const atlas = JSON.parse(fs.readFileSync(ATLAS_PATH, 'utf8')) as AtlasJson;
  const map = buildWorldMap();

  // Map NPC spawns by typeId -> locations & count
  const npcSpawnCount = new Map<string, number>();
  const npcZones = new Map<string, Set<string>>();
  for (const s of NPC_SPAWNS) {
    npcSpawnCount.set(s.typeId, (npcSpawnCount.get(s.typeId) ?? 0) + 1);
    const zName = getZoneAt(s.x, s.z)?.name ?? 'Gielinor';
    if (!npcZones.has(s.typeId)) npcZones.set(s.typeId, new Set());
    npcZones.get(s.typeId)!.add(zName);
  }

  // Helper: combine guaranteedDrops (100%) + weighted rareDrops into exact probabilities
  function getNpcDrops(a: (typeof NPC_ARCHETYPES)[number]) {
    const out: { itemId: string; itemName: string; minQty: number; maxQty: number; chance: number }[] = [];
    for (const g of a.guaranteedDrops ?? []) {
      out.push({
        itemId: g.itemId,
        itemName: ITEMS_BY_ID[g.itemId]?.name ?? g.itemId,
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
          itemName: ITEMS_BY_ID[r.itemId]?.name ?? r.itemId,
          minQty: r.minQty,
          maxQty: r.maxQty,
          chance: Number((r.weight / totalWeight).toFixed(5)),
        });
      }
    }
    return out;
  }

  // Reverse index: itemId -> droppedBy NPCs
  const itemDroppedBy = new Map<
    string,
    { npcId: string; name: string; portrait: string; combatLevel: number; chance: number; minQty: number; maxQty: number }[]
  >();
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

  // Map shop keepers by shopId & reverse index itemId -> soldBy shops
  const shopKeepers = new Map<
    string,
    { typeId: string; name: string; modelId: string; portrait: string; locations: string[] }[]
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
    if (!shopKeepers.has(sid)) shopKeepers.set(sid, []);
    shopKeepers.get(sid)!.push({
      typeId: s.typeId,
      name: a.name,
      modelId: a.modelId,
      portrait: npcPortraitPath(a.modelId),
      locations: [...(npcZones.get(s.typeId) ?? [])].slice(0, 4),
    });
  }

  const itemSoldBy = new Map<string, { shopId: string; name: string; price: number; qty: number }[]>();
  const shopsOut = Object.values(SHOPS).map((sh) => {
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
      });
      return {
        itemId: st.itemId,
        itemName: def?.name ?? st.itemId,
        qty: st.qty,
        buyPrice,
        sellPrice,
      };
    });
    const keepers = shopKeepers.get(sh.id) ?? [];
    const primaryLocHint = keepers[0]?.locations[0] ?? '';
    const locSlug = resolveLocationSlug(`${sh.name} ${primaryLocHint}`);
    return {
      id: sh.id,
      name: sh.name,
      isGeneralStore: Boolean(sh.isGeneralStore),
      locationImage: `/assets/wiki/locations/${locSlug}.webp`,
      keepers,
      stock,
    };
  });

  // Items
  const itemsOut = ALL_ITEMS.map((it) => {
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
    };
  });

  // NPCs & Bosses
  const npcsOut = NPC_ARCHETYPES.map((a) => {
    const resolvedShop = resolveShopId(a.typeId, a.shopId) ?? null;
    const isBoss = BOSS_NPC_IDS.has(a.typeId) || a.combatLevel >= 120;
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
      spawnCount: npcSpawnCount.get(a.typeId) ?? 0,
      locations: [...(npcZones.get(a.typeId) ?? [])].slice(0, 6),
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

  // Quests
  const questsOut = QUESTS.map((q) => {
    const startArch = NPC_BY_TYPE[q.startNpcId];
    const startModelId = startArch?.modelId ?? 'guide';
    const locSlug = resolveLocationSlug(q.startLocation);
    return {
      id: q.id,
      name: q.name,
      difficulty: q.difficulty,
      startNpcId: q.startNpcId,
      startNpcName: startArch?.name ?? q.startNpcId,
      startNpcModelId: startModelId,
      startNpcPortrait: npcPortraitPath(startModelId),
      startLocation: q.startLocation,
      locationImage: `/assets/wiki/locations/${locSlug}.webp`,
      completeStage: q.completeStage,
      questPoints: q.rewards.questPoints,
      xpRewards: q.rewards.xp ?? {},
      itemRewards: (q.rewards.items ?? []).map((it) => ({
        itemId: it.itemId,
        itemName: ITEMS_BY_ID[it.itemId]?.name ?? it.itemId,
        qty: it.qty,
      })),
      unlockText: q.rewards.unlockText ?? null,
      stages: q.stageJournal,
    };
  });

  // Skills
  const guidesBySkill = buildSkillGuides();
  const skillsOut = SKILL_IDS.map((sid) => {
    const m = SKILL_META[sid];
    const g = guidesBySkill[sid];
    return {
      id: sid,
      name: m.name,
      shortName: m.shortName,
      playable: m.playable,
      summary: g?.summary ?? 'Planned for a future expansion of Open OldRune.',
      tips: g?.tips ?? 'Stay tuned for updates on oldrune.cc!',
      categories: g?.categories ?? [],
    };
  });

  // Spells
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
      itemName: ITEMS_BY_ID[r.itemId]?.name ?? r.itemId,
      qty: r.qty,
    })),
  }));

  // Prayers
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

  // Dungeons (35 real realms with live NPC + Ore aggregation from Wave 10B buildWorldMap()!)
  const dungeonsOut = DUNGEON_SPECS.map((d) => {
    const [x1, x2, z1, z2] = d.rect;
    const npcCounts = new Map<string, number>();
    for (const s of NPC_SPAWNS) {
      if (s.x >= x1 && s.x <= x2 && s.z >= z1 && s.z <= z2) {
        npcCounts.set(s.typeId, (npcCounts.get(s.typeId) ?? 0) + 1);
      }
    }
    const monsters = [...npcCounts.entries()]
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
      .sort((a, b) => b.combatLevel - a.combatLevel || b.count - a.count);

    const oreSet = new Set<string>();
    for (const o of map.objects) {
      if (o.category === 'rock' && o.x >= x1 && o.x <= x2 && o.z >= z1 && o.z <= z2) {
        oreSet.add(o.name);
      }
    }

    return {
      id: d.id,
      name: d.name,
      image: `/assets/wiki/dungeons/${d.id}.webp`,
      category: d.category,
      entrance: d.entrance,
      description: d.description,
      highlights: d.highlights,
      monsters,
      ores: [...oreSet].sort(),
      safeZone: true,
    };
  });

  const payload = {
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
        dungeons: dungeonsOut.length,
      },
    },
    items: itemsOut,
    npcs: npcsOut,
    quests: questsOut,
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
