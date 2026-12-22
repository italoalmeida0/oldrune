// Generates `public/wiki-data.json` straight from authoritative `shared/` registries & `buildWorldMap()`.
// Produces a 100% bidirectional, trilingual (EN | PT-BR | ES) OSRS Wiki knowledge graph:
// Items (854/854 accounted for!) <-> NPCs <-> Quests <-> Locations <-> Dungeons <-> Shops <-> Skills <-> Spells.
// Strictly Node/Bun headless (ZERO DOM/browser imports) so it runs cleanly inside Docker/Coolify builds!
// HARD RULE: ALL proper names (NPCs, Items, Places, Quests, Spells, Prayers) stay 100% original English.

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
  WikiClueTableEntry,
  WikiData,
  WikiDungeon,
  WikiItem,
  WikiItemClueReward,
  WikiItemCreatedBy,
  WikiItemDerivedFrom,
  WikiItemGroundSpawn,
  WikiItemNpcGrant,
  WikiItemQuestUse,
  WikiItemSpellUse,
  WikiItemUsedInRecipe,
  WikiItemWorldGathering,
  WikiLocalizedText,
  WikiLocation,
  WikiLocationFacility,
  WikiLocationKind,
  WikiLocationNpcRef,
  WikiLocationTransport,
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
  hans: 'man',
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
// 1. CANONICAL 14 OVERWORLD REGIONS & CITIES (100% Trilingual EN | PT-BR | ES)
// ============================================================================

const LOC_CATEGORY_I18N: Record<WikiLocation['category'], { pt: string; es: string }> = {
  City: { pt: 'Cidade', es: 'Ciudad' },
  Town: { pt: 'Vila', es: 'Pueblo' },
  Hub: { pt: 'Centro Comercial', es: 'Centro Comercial' },
  Island: { pt: 'Ilha', es: 'Isla' },
  Wilderness: { pt: 'Zona PvP', es: 'Zona PvP' },
  Realm: { pt: 'Reino', es: 'Reino' },
};

interface LocationSpec {
  id: string;
  name: string;
  region: string;
  category: WikiLocation['category'];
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
    summaryPt:
      'Vila inicial tranquila às margens do River Lum, lar de Lumbridge Castle, locais para treinar perícias iniciais e várias missões de iniciante.',
    summaryEs:
      'Tranquilo pueblo inicial a orillas de River Lum, hogar de Lumbridge Castle, zonas para entrenar habilidades iniciales y varias misiones de principiante.',
    description:
      "Lumbridge is the iconic starting town for adventurers arriving from Tutorial Island and the default respawn destination. Anchored by Duke Horacio's three-storey Lumbridge Castle (with a top-floor Bank, 1st-floor Spinning Wheel, and ground-floor Cook-o-matic Range), the town features a Church, Death's Domain at the graveyard, General Store, Furnace, Combat Tutors, River Lum Canoe Station, and sprawling farms, cows, chickens, goblins, and Lumbridge Swamp to the south.",
    descriptionPt:
      "Lumbridge é a icônica vila inicial para aventureiros recém-chegados de Tutorial Island e o ponto padrão de renascimento. Centrada no castelo de três andares de Duke Horacio — Lumbridge Castle (com Banco no último andar, Roda de Fiar no 1º andar e fogão Cook-o-matic no térreo) — a vila conta com Igreja, Death's Domain no cemitério, Loja Geral, Fornalha, Tutores de Combate, Estação de Canoas no River Lum e amplas fazendas com vacas, galinhas, Goblins e Lumbridge Swamp ao sul.",
    descriptionEs:
      "Lumbridge es el icónico pueblo inicial para los aventureros que llegan desde Tutorial Island y el punto de reaparición predeterminado. Centrado en el castillo de tres pisos de Duke Horacio — Lumbridge Castle (con Banco en el último piso, Rueca en el primer piso y cocina Cook-o-matic en la planta baja) — el pueblo cuenta con Iglesia, Death's Domain en el cementerio, Tienda General, Horno, Tutores de Combate, Estación de Canoas en River Lum y extensas granjas con vacas, gallinas, Goblins y Lumbridge Swamp al sur.",
    subAreas: [
      'Lumbridge Castle (Ground, 1st & 2nd Floors)',
      "Lumbridge Church, Graveyard & Death's Domain",
      'Lumbridge Swamp',
      "Mill Lane Mill & Fred's Sheep Farm",
      'East Lumbridge Cow & Chicken Farms',
    ],
    subAreasPt: [
      'Lumbridge Castle (Térreo, 1º e 2º Andares)',
      "Lumbridge Church, Cemitério e Death's Domain",
      'Lumbridge Swamp',
      'Mill Lane Mill e Fazenda de Ovelhas de Fred',
      'Fazendas de Vacas e Galinhas a Leste de Lumbridge',
    ],
    subAreasEs: [
      'Lumbridge Castle (Planta Baja, 1.º y 2.º Piso)',
      "Lumbridge Church, Cementerio y Death's Domain",
      'Lumbridge Swamp',
      'Mill Lane Mill y Granja de Ovejas de Fred',
      'Granjas de Vacas y Gallinas al Este de Lumbridge',
    ],
    transport: [
      {
        method: 'Home Teleport (H)',
        methodPt: 'Home Teleport (H)',
        methodEs: 'Home Teleport (H)',
        notes: 'Free 16-tick ritual back to Lumbridge Castle Courtyard.',
        notesPt: 'Ritual gratuito de 16 ticks de volta ao pátio de Lumbridge Castle.',
        notesEs: 'Ritual gratuito de 16 ticks de vuelta al patio de Lumbridge Castle.',
      },
      {
        method: 'Lumbridge Teleport',
        methodPt: 'Lumbridge Teleport',
        methodEs: 'Lumbridge Teleport',
        requirement: '31 Magic (3 Air, 1 Earth, 1 Law rune)',
        requirementPt: '31 Magia (3 Air rune, 1 Earth rune, 1 Law rune)',
        requirementEs: '31 Magia (3 Air rune, 1 Earth rune, 1 Law rune)',
      },
      {
        method: 'River Lum Canoe Station',
        methodPt: 'Estação de Canoas de River Lum',
        methodEs: 'Estación de Canoas de River Lum',
        requirement: '12+ Woodcutting',
        requirementPt: '12+ Corte de Lenha',
        requirementEs: '12+ Tala',
        notes: "Sail north to Champions' Guild, Barbarian Village, Edgeville, or Wilderness Pond.",
        notesPt: "Navegue ao norte até Champions' Guild, Barbarian Village, Edgeville ou Wilderness Pond.",
        notesEs: "Navega al norte hacia Champions' Guild, Barbarian Village, Edgeville o Wilderness Pond.",
      },
      {
        method: 'Al Kharid Toll Gate',
        methodPt: 'Portão de Pedágio de Al Kharid',
        methodEs: 'Puerta de Peaje de Al Kharid',
        notes: '10 coins east across River Lum (free after Prince Ali Rescue).',
        notesPt: '10 moedas a leste cruzando River Lum (gratuito após Prince Ali Rescue).',
        notesEs: '10 monedas al este cruzando River Lum (gratis tras Prince Ali Rescue).',
      },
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
      "Bustling capital of Misthalin featuring two major Banks, Varrock Palace, Anvils, specialty shops, Champions' Guild, and classic quests.",
    summaryPt:
      "Movimentada capital de Misthalin com dois grandes Bancos, Varrock Palace, Bigornas, lojas especializadas, Champions' Guild e missões clássicas.",
    summaryEs:
      "Ajetreada capital de Misthalin con dos grandes Bancos, Varrock Palace, Yunques, tiendas especializadas, Champions' Guild y misiones clásicas.",
    description:
      "Varrock is the largest walled capital in F2P Gielinor. Its bustling central square surrounds a stone fountain and connects to Varrock West and East Banks, Aubury's Rune Shop, Zaff's Staves, Thessalia's Fine Clothes, Horvik's Armoury, Lowe's Archery, the Varrock Anvils, Blue Moon Inn, Varrock Palace, and the nearby Champions' Guild, Lumber Yard, Digsite, and Paterdomus Temple.",
    descriptionPt:
      "Varrock é a maior capital murada do F2P de Gielinor. Sua praça central movimentada circunda uma fonte de pedra e liga os Bancos Oeste e Leste de Varrock, Aubury's Rune Shop, Zaff's Staves, Thessalia's Fine Clothes, Horvik's Armoury, Lowe's Archery, as Bigornas de Varrock, Blue Moon Inn, Varrock Palace e as vizinhas Champions' Guild, Lumber Yard, Digsite e Paterdomus Temple.",
    descriptionEs:
      "Varrock es la mayor capital amurallada de Gielinor F2P. Su concurrida plaza central rodea una fuente de piedra y conecta los Bancos Oeste y Este de Varrock, Aubury's Rune Shop, Zaff's Staves, Thessalia's Fine Clothes, Horvik's Armoury, Lowe's Archery, los Yunques de Varrock, Blue Moon Inn, Varrock Palace y los cercanos Champions' Guild, Lumber Yard, Digsite y Paterdomus Temple.",
    subAreas: [
      'Varrock Central Square & Fountain',
      'Varrock West & East Banks',
      'Varrock Palace & Courtyard',
      "Champions' Guild (South of Varrock)",
      'Lumber Yard & Sawmill',
      'Digsite, Exam Centre & Paterdomus Temple',
      "Cooks' Guild (NW Corner)",
    ],
    subAreasPt: [
      'Varrock Central Square e Fonte',
      'Bancos Oeste e Leste de Varrock',
      'Varrock Palace e Pátio',
      "Champions' Guild (Sul de Varrock)",
      'Lumber Yard e Serraria',
      'Digsite, Exam Centre e Paterdomus Temple',
      "Cooks' Guild (Canto Noroeste)",
    ],
    subAreasEs: [
      'Varrock Central Square y Fuente',
      'Bancos Oeste y Este de Varrock',
      'Varrock Palace y Patio',
      "Champions' Guild (Sur de Varrock)",
      'Lumber Yard y Aserradero',
      'Digsite, Exam Centre y Paterdomus Temple',
      "Cooks' Guild (Esquina Noroeste)",
    ],
    transport: [
      {
        method: 'Varrock Teleport',
        methodPt: 'Varrock Teleport',
        methodEs: 'Varrock Teleport',
        requirement: '25 Magic (3 Air, 1 Fire, 1 Law rune)',
        requirementPt: '25 Magia (3 Air rune, 1 Fire rune, 1 Law rune)',
        requirementEs: '25 Magia (3 Air rune, 1 Fire rune, 1 Law rune)',
        notes: 'Lands directly in Varrock Central Square.',
        notesPt: 'Aterrissa diretamente em Varrock Central Square.',
        notesEs: 'Aterriza directamente en Varrock Central Square.',
      },
      {
        method: 'Chronicle Teleport',
        methodPt: 'Teleporte do Chronicle',
        methodEs: 'Teletransporte de Chronicle',
        notes: "Teleports directly outside the Champions' Guild south of Varrock.",
        notesPt: "Teleporta diretamente para fora da Champions' Guild, ao sul de Varrock.",
        notesEs: "Teletransporta directamente frente a Champions' Guild, al sur de Varrock.",
      },
      {
        method: 'River Lum Canoe',
        methodPt: 'Canoa do River Lum',
        methodEs: 'Canoa de River Lum',
        requirement: '12+ Woodcutting',
        requirementPt: '12+ Corte de Lenha',
        requirementEs: '12+ Tala',
        notes: "Disembark at the Champions' Guild Canoe Station.",
        notesPt: "Desembarque na Estação de Canoas da Champions' Guild.",
        notesEs: "Desembarca en la Estación de Canoas de Champions' Guild.",
      },
      {
        method: 'North-West Gate',
        methodPt: 'Portão Noroeste',
        methodEs: 'Puerta Noroeste',
        notes: 'Direct road into the Grand Exchange plaza and Edgeville.',
        notesPt: 'Estrada direta para a praça da Grand Exchange e Edgeville.',
        notesEs: 'Camino directo hacia la plaza de Grand Exchange y Edgeville.',
      },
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
    summaryPt:
      'Centro comercial central movido pelos jogadores no noroeste de Varrock com ofertas automáticas de compra/venda, banco instantâneo e consulta de preços.',
    summaryEs:
      'Centro comercial impulsado por jugadores al noroeste de Varrock con ofertas automáticas de compra/venta, banco instantáneo y consulta de precios.',
    description:
      "The Grand Exchange is Gielinor's premier economic hub, located just north-west of Varrock West Bank. Adventurers can place up to 6 concurrent Buy and Sell offers across all tradeable items with the Grand Exchange Clerks, withdraw or deposit at the inner Bankers, check live market guide prices, and access Varrock, Edgeville, and Cooks' Guild in seconds.",
    descriptionPt:
      "A Grand Exchange é o principal centro econômico de Gielinor, localizado logo a noroeste do Varrock West Bank. Aventureiros podem criar até 6 ofertas simultâneas de Compra e Venda de todos os itens negociáveis com os Grand Exchange Clerks, sacar ou depositar nos Bankers internos, consultar preços-guia ao vivo e acessar Varrock, Edgeville e Cooks' Guild em segundos.",
    descriptionEs:
      "Grand Exchange es el principal centro económico de Gielinor, ubicado justo al noroeste de Varrock West Bank. Los aventureros pueden crear hasta 6 ofertas simultáneas de Compra y Venta para cualquier objeto comerciable con los Grand Exchange Clerks, retirar o depositar con los Bankers interiores, consultar precios guía en vivo y llegar a Varrock, Edgeville y Cooks' Guild en segundos.",
    subAreas: [
      'Grand Exchange Central Trading Plaza',
      'Grand Exchange Bank Booths',
      'North-West Edgeville Shortcut Wall',
    ],
    subAreasPt: [
      'Praça Central de Negociações da Grand Exchange',
      'Guichês de Banco da Grand Exchange',
      'Muro de Atalho Noroeste para Edgeville',
    ],
    subAreasEs: [
      'Plaza Central de Comercio de Grand Exchange',
      'Ventanillas de Banco de Grand Exchange',
      'Muro de Atajo Noroeste hacia Edgeville',
    ],
    transport: [
      {
        method: 'Varrock Teleport',
        methodPt: 'Varrock Teleport',
        methodEs: 'Varrock Teleport',
        requirement: '25 Magic',
        requirementPt: '25 Magia',
        requirementEs: '25 Magia',
        notes: 'Walk north-west from Varrock Central Square.',
        notesPt: 'Caminhe para noroeste a partir de Varrock Central Square.',
        notesEs: 'Camina al noroeste desde Varrock Central Square.',
      },
      {
        method: 'Edgeville River Path',
        methodPt: 'Trilha do Rio em Edgeville',
        methodEs: 'Sendero del Río en Edgeville',
        notes: 'Short walk east from Edgeville Bank.',
        notesPt: 'Curta caminhada a leste a partir de Edgeville Bank.',
        notesEs: 'Corta caminata al este desde Edgeville Bank.',
      },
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
      "White-walled fortress city of Asgarnia housing the White Knights' Castle, two Banks, Mining Guild entrance, Crafting Guild, and Falador Park.",
    summaryPt:
      "Cidade-fortaleza de muralhas brancas em Asgarnia que abriga o White Knights' Castle, dois Bancos, acesso à Mining Guild, Crafting Guild e Falador Park.",
    summaryEs:
      "Ciudad fortaleza de murallas blancas en Asgarnia que alberga White Knights' Castle, dos Bancos, acceso a Mining Guild, Crafting Guild y Falador Park.",
    description:
      "Falador gleams with white stone walls and manicured gardens, governed by the White Knights of Saradomin. It offers both West and East Banks, a Furnace, Hairdresser & Makeover salons, Falador Park (entrance to the Giant Mole Lair), immediate northern access to the Dwarven Mine, Doric's Anvils, Goblin Village, and Black Knights' Fortress, plus the Crafting Guild and Dark Wizards' Tower to the south-west.",
    descriptionPt:
      "Falador brilha com muralhas de pedra branca e jardins bem cuidados, governada pelos White Knights de Saradomin. Oferece Bancos Oeste e Leste, uma Fornalha, salões de Cabelereiro e Makeover, Falador Park (entrada para Falador Giant Mole Lair), acesso imediato ao norte para a Dwarven Mine, Bigornas de Doric, Goblin Village e Black Knights' Fortress, além da Crafting Guild e Dark Wizards' Tower a sudoeste.",
    descriptionEs:
      "Falador resplandece con murallas de piedra blanca y cuidados jardines, gobernada por los White Knights de Saradomin. Ofrece Bancos Oeste y Este, un Horno, salones de Peluquería y Makeover, Falador Park (entrada a Falador Giant Mole Lair), acceso inmediato al norte hacia Dwarven Mine, Yunques de Doric, Goblin Village y Black Knights' Fortress, además de Crafting Guild y Dark Wizards' Tower al suroeste.",
    subAreas: [
      "Falador Central Square & White Knights' Castle",
      'Falador West & East Banks',
      'Falador Park & Mole Hills',
      'Falador South Farms & Crafting Guild',
      "Goblin Village & Doric's Hut (North)",
      "Black Knights' Fortress & Dark Wizards' Tower",
    ],
    subAreasPt: [
      "Praça Central de Falador e White Knights' Castle",
      'Bancos Oeste e Leste de Falador',
      'Falador Park e Tocas de Toupeira',
      'Fazendas ao Sul de Falador e Crafting Guild',
      'Goblin Village e Cabana de Doric (Norte)',
      "Black Knights' Fortress e Dark Wizards' Tower",
    ],
    subAreasEs: [
      "Plaza Central de Falador y White Knights' Castle",
      'Bancos Oeste y Este de Falador',
      'Falador Park y Madrigueras del Topo',
      'Granjas al Sur de Falador y Crafting Guild',
      'Goblin Village y Cabaña de Doric (Norte)',
      "Black Knights' Fortress y Dark Wizards' Tower",
    ],
    transport: [
      {
        method: 'Falador Teleport',
        methodPt: 'Falador Teleport',
        methodEs: 'Falador Teleport',
        requirement: '37 Magic (3 Air, 1 Water, 1 Law rune)',
        requirementPt: '37 Magia (3 Air rune, 1 Water rune, 1 Law rune)',
        requirementEs: '37 Magia (3 Air rune, 1 Water rune, 1 Law rune)',
        notes: "Lands directly outside White Knights' Castle.",
        notesPt: "Aterrissa diretamente em frente ao White Knights' Castle.",
        notesEs: "Aterriza directamente frente a White Knights' Castle.",
      },
      {
        method: 'South Road',
        methodPt: 'Estrada Sul',
        methodEs: 'Camino Sur',
        notes: 'Direct road south to Port Sarim, Rimmington, and Draynor Village.',
        notesPt: 'Estrada direta ao sul para Port Sarim, Rimmington e Draynor Village.',
        notesEs: 'Camino directo al sur hacia Port Sarim, Rimmington y Draynor Village.',
      },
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
    summaryPt:
      'Emirado desértico ensolarado a leste de Lumbridge famoso pela Fornalha ao lado do banco, Ellis o curtidor, lojas de cimitarras e seda, e a Duel Arena.',
    summaryEs:
      'Emirato desértico soleado al este de Lumbridge famoso por su Horno junto al banco, Ellis el curtidor, tiendas de cimitarras y seda, y la Duel Arena.',
    description:
      "Reached through the eastern gate across River Lum, Al Kharid is a desert trading stronghold ruled from the Al Kharid Palace. Its close proximity between the Al Kharid Bank, Furnace, and Ellis's Tannery makes it a prime Crafting and Smelting hub. Surrounding desert landmarks include Zeke's Scimitars, Louie's Armoured Legs, the Silk Stall, Duel Arena, Mage Training Arena, Shantay Pass, and Citharede Abbey.",
    descriptionPt:
      'Acessada pelo portão leste cruzando o River Lum, Al Kharid é um entreposto comercial no deserto governado do Al Kharid Palace. A curta distância entre o Banco de Al Kharid, a Fornalha e o Curtume de Ellis faz dela um ponto de elite para Artesanato e Metalurgia. Pontos marcantes ao redor incluem Zeke’s Scimitars, Louie’s Armoured Legs, a Barraca de Seda, Duel Arena, Mage Training Arena, Shantay Pass e Citharede Abbey.',
    descriptionEs:
      'Accesible por la puerta este cruzando River Lum, Al Kharid es un bastión comercial del desierto gobernado desde Al Kharid Palace. La cercanía entre el Banco de Al Kharid, el Horno y la Curtiduría de Ellis la convierte en un centro clave de Artesanía y Fundición. Sus alrededores incluyen Zeke’s Scimitars, Louie’s Armoured Legs, el Puesto de Seda, Duel Arena, Mage Training Arena, Shantay Pass y Citharede Abbey.',
    subAreas: [
      'Al Kharid Palace & Bank',
      'Al Kharid Bazaar, Furnace & Tannery',
      'Al Kharid Mining Chasm (Scorpion Pit)',
      'Duel Arena & Mage Training Arena',
      'Shantay Pass & Citharede Abbey',
    ],
    subAreasPt: [
      'Al Kharid Palace e Banco',
      'Bazar de Al Kharid, Fornalha e Curtume',
      'Mina de Al Kharid (Fosso dos Escorpiões)',
      'Duel Arena e Mage Training Arena',
      'Shantay Pass e Citharede Abbey',
    ],
    subAreasEs: [
      'Al Kharid Palace y Banco',
      'Bazar de Al Kharid, Horno y Curtiduría',
      'Mina de Al Kharid (Foso de Escorpiones)',
      'Duel Arena y Mage Training Arena',
      'Shantay Pass y Citharede Abbey',
    ],
    transport: [
      {
        method: 'Al Kharid Toll Gate',
        methodPt: 'Portão de Pedágio de Al Kharid',
        methodEs: 'Puerta de Peaje de Al Kharid',
        notes: '10 gp from Lumbridge (free after Prince Ali Rescue).',
        notesPt: '10 gp vindo de Lumbridge (gratuito após Prince Ali Rescue).',
        notesEs: '10 gp desde Lumbridge (gratis tras Prince Ali Rescue).',
      },
      {
        method: 'North Desert Road',
        methodPt: 'Estrada Norte do Deserto',
        methodEs: 'Camino Norte del Desierto',
        notes: 'Walk north past the Duel Arena and Fire Altar toward Varrock East.',
        notesPt: 'Caminhe ao norte passando pela Duel Arena e pelo Fire Altar em direção ao leste de Varrock.',
        notesEs: 'Camina al norte pasando por Duel Arena y Fire Altar hacia el este de Varrock.',
      },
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
      "Woodland lakeside village between Lumbridge and Port Sarim featuring bank-side Willow Trees, Draynor Rooftop Agility, Aggie, Ned, Wise Old Man, Draynor Manor, and Wizards' Tower.",
    summaryPt:
      "Vila arborizada à beira da água entre Lumbridge e Port Sarim, com Willow Trees ao lado do banco, pista de Agilidade nos Telhados, Aggie, Ned, Wise Old Man, Draynor Manor e Wizards' Tower.",
    summaryEs:
      "Aldea boscosa junto al agua entre Lumbridge y Port Sarim con Willow Trees al lado del banco, circuito de Agilidad en Tejados, Aggie, Ned, Wise Old Man, Draynor Manor y Wizards' Tower.",
    description:
      "Draynor Village sits nestled along the forested coast west of Lumbridge. Its bank stands steps away from Willow Trees and coastal Fishing spots, while the marketplace hosts Diango, Fortunato, Ned, Aggie the Witch, Morgan, and the Wise Old Man (who sells Level 99 Capes of Accomplishment). Directly north looms the haunted Draynor Manor (Vampyre Slayer & Ernest the Chicken), while a stone causeway south leads to the iconic Wizards' Tower.",
    descriptionPt:
      "Draynor Village fica aninhada na costa arborizada a oeste de Lumbridge. Seu banco fica a poucos passos de Willow Trees e pontos de Pesca costeiros, enquanto o mercado abriga Diango, Fortunato, Ned, Aggie, Morgan e Wise Old Man (que vende as Capas de Perícia Nível 99). Logo ao norte ergue-se a assombrada Draynor Manor (Vampyre Slayer e Ernest the Chicken), e a ponte de pedra ao sul leva à icônica Wizards' Tower.",
    descriptionEs:
      "Draynor Village se asienta junto a la costa boscosa al oeste de Lumbridge. Su banco está a pocos pasos de Willow Trees y puntos de Pesca costeros, mientras el mercado reúne a Diango, Fortunato, Ned, Aggie, Morgan y Wise Old Man (quien vende las Capas de Habilidad Nivel 99). Justo al norte se alza la embrujada Draynor Manor (Vampyre Slayer y Ernest the Chicken), y la calzada de piedra al sur lleva a la icónica Wizards' Tower.",
    subAreas: [
      'Draynor Market, Bank & Willow Pond',
      'Draynor Village Rooftop Agility Course',
      'Draynor Manor (North)',
      "Wizards' Tower & Causeway (South)",
    ],
    subAreasPt: [
      'Mercado de Draynor, Banco e Lago dos Salgueiros',
      'Pista de Agilidade nos Telhados de Draynor Village',
      'Draynor Manor (Norte)',
      "Wizards' Tower e Ponte de Pedra (Sul)",
    ],
    subAreasEs: [
      'Mercado de Draynor, Banco y Estanque de Sauces',
      'Circuito de Agilidad en Tejados de Draynor Village',
      'Draynor Manor (Norte)',
      "Wizards' Tower y Calzada (Sur)",
    ],
    transport: [
      {
        method: 'West Road from Lumbridge',
        methodPt: 'Estrada Oeste de Lumbridge',
        methodEs: 'Camino Oeste desde Lumbridge',
        notes: 'Direct path west from Lumbridge Castle.',
        notesPt: 'Caminho direto a oeste a partir de Lumbridge Castle.',
        notesEs: 'Sendero directo al oeste desde Lumbridge Castle.',
      },
      {
        method: 'East Road from Port Sarim / Falador',
        methodPt: 'Estrada Leste de Port Sarim / Falador',
        methodEs: 'Camino Este desde Port Sarim / Falador',
        notes: 'Connects directly into Draynor Market.',
        notesPt: 'Conecta-se diretamente ao mercado de Draynor Village.',
        notesEs: 'Conecta directamente con el mercado de Draynor Village.',
      },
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
    summaryPt:
      'Movimentado porto marítimo com navios fretados para Karamja e Corsair Cove, o Lady Lumbridge rumo a Crandor, Rimmington e Mudskipper Point.',
    summaryEs:
      'Ajetreado puerto costero con barcos hacia Karamja y Corsair Cove, el Lady Lumbridge rumbo a Crandor, Rimmington y Mudskipper Point.',
    description:
      "Port Sarim is Asgarnia's premier harbor, lined with wooden piers, specialty nautical shops (Gerrant's Fishing, Betty's Magic Emporium, Brian's Battleaxes, Wydin's Food Store, Grum's Gold Exchange), the Rusty Anchor Pub, and Port Sarim Jail (Wormbrain). Nearby coastal territories include Rimmington and its rich multi-ore Mine, Melzar's Maze, Clan Camp, Mudskipper Point, and the Asgarnian Ice Dungeon.",
    descriptionPt:
      "Port Sarim é o principal porto de Asgarnia, repleto de píeres de madeira, lojas especializadas (Gerrant's Fishing, Betty's Magic Emporium, Brian's Battleaxes, Wydin's Food Store, Grum's Gold Exchange), a taverna Rusty Anchor e a prisão Port Sarim Jail (Wormbrain). Nos arredores costeiros ficam Rimmington e sua rica mina multiminério, Melzar's Maze, Clan Camp, Mudskipper Point e a Asgarnian Ice Dungeon.",
    descriptionEs:
      "Port Sarim es el principal puerto de Asgarnia, repleto de muelles de madera, tiendas especializadas (Gerrant's Fishing, Betty's Magic Emporium, Brian's Battleaxes, Wydin's Food Store, Grum's Gold Exchange), la taberna Rusty Anchor y Port Sarim Jail (Wormbrain). En la costa cercana se encuentran Rimmington y su variada mina, Melzar's Maze, Clan Camp, Mudskipper Point y Asgarnian Ice Dungeon.",
    subAreas: [
      'Port Sarim Docks & Piers',
      'Port Sarim Shops & Jail',
      'Rimmington & Rimmington Mine',
      "Melzar's Maze & Clan Camp",
      'Mudskipper Point',
    ],
    subAreasPt: [
      'Docas e Píeres de Port Sarim',
      'Lojas e Prisão de Port Sarim',
      'Rimmington e Rimmington Mine',
      "Melzar's Maze e Clan Camp",
      'Mudskipper Point',
    ],
    subAreasEs: [
      'Muelles y Embarcaderos de Port Sarim',
      'Tiendas y Prisión de Port Sarim',
      'Rimmington y Rimmington Mine',
      "Melzar's Maze y Clan Camp",
      'Mudskipper Point',
    ],
    transport: [
      {
        method: 'Karamja Charter Ship',
        methodPt: 'Navio para Karamja',
        methodEs: 'Barco hacia Karamja',
        notes: 'Speak to Seaman Lorris on the southern pier (30 gp).',
        notesPt: 'Fale com Seaman Lorris no píer sul (30 gp).',
        notesEs: 'Habla con Seaman Lorris en el muelle sur (30 gp).',
      },
      {
        method: 'Corsair Cove Ship',
        methodPt: 'Navio para Corsair Cove',
        methodEs: 'Barco hacia Corsair Cove',
        notes: 'Speak to Captain Tock to sail to Corsair Cove.',
        notesPt: 'Fale com Captain Tock para velejar até Corsair Cove.',
        notesEs: 'Habla con Captain Tock para zarpar hacia Corsair Cove.',
      },
      {
        method: 'The Lady Lumbridge',
        methodPt: 'Navio Lady Lumbridge',
        methodEs: 'Barco Lady Lumbridge',
        requirement: 'Dragon Slayer (Stage 4)',
        requirementPt: 'Dragon Slayer (Estágio 4)',
        requirementEs: 'Dragon Slayer (Etapa 4)',
        notes: 'Sails directly to Crandor Island.',
        notesPt: 'Navega diretamente para Crandor Island.',
        notesEs: 'Navega directamente hacia Crandor Island.',
      },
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
      "Frontier town bordering the Wilderness Ditch, prized for its bank-side Furnace, Yew Trees, Edgeville Dungeon, Oziach's Hut, and Edgeville Monastery.",
    summaryPt:
      "Vila fronteiriça junto à Wilderness Ditch, valorizada pela Fornalha ao lado do banco, Yew Trees, Edgeville Dungeon, cabana de Oziach e Edgeville Monastery.",
    summaryEs:
      "Pueblo fronterizo junto a Wilderness Ditch, apreciado por su Horno junto al banco, Yew Trees, Edgeville Dungeon, cabaña de Oziach y Edgeville Monastery.",
    description:
      "Edgeville sits just south of the Wilderness Ditch on the west bank of River Lum. It serves as the primary staging point for Wilderness expeditions, Edgeville Dungeon (Hill Giants, Obor, Vannaka Slayer Master), and high-efficiency Smelting/Jewellery crafting at its Furnace steps from Edgeville Bank. Just west stand Oziach's Rune Platebody hut and the serene Edgeville Monastery (+2 Prayer bonus altar!).",
    descriptionPt:
      "Edgeville fica logo ao sul da Wilderness Ditch na margem oeste do River Lum. É o principal ponto de partida para expedições na Wilderness, Edgeville Dungeon (Hill Giants, Obor, Vannaka) e fundição/joalheria de alta eficiência na Fornalha a passos do Banco de Edgeville. Logo a oeste ficam a cabana de Rune Platebody de Oziach e o sereno Edgeville Monastery (altar com bônus de +2 Oração!).",
    descriptionEs:
      "Edgeville se ubica justo al sur de Wilderness Ditch en la orilla oeste de River Lum. Sirve como base principal para expediciones a Wilderness, Edgeville Dungeon (Hill Giants, Obor, Vannaka) y fundición/joyería eficiente en el Horno a pasos de Edgeville Bank. Justo al oeste se hallan la cabaña de Rune Platebody de Oziach y el sereno Edgeville Monastery (¡altar con bonificación de +2 Oración!).",
    subAreas: [
      'Edgeville Bank, Furnace & Yew Grove',
      'Edgeville Ruins & Dungeon Trapdoor',
      "Oziach's Armour Hut",
      'Edgeville Monastery (West)',
    ],
    subAreasPt: [
      'Banco de Edgeville, Fornalha e Bosque de Yews',
      'Ruínas de Edgeville e Alçapão da Masmorra',
      'Cabana de Armaduras de Oziach',
      'Edgeville Monastery (Oeste)',
    ],
    subAreasEs: [
      'Banco de Edgeville, Horno y Bosquecillo de Yews',
      'Ruinas de Edgeville y Trampilla de la Mazmorra',
      'Cabaña de Armaduras de Oziach',
      'Edgeville Monastery (Oeste)',
    ],
    transport: [
      {
        method: 'River Lum Canoe Station',
        methodPt: 'Estação de Canoas de River Lum',
        methodEs: 'Estación de Canoas de River Lum',
        requirement: '27+ Woodcutting',
        requirementPt: '27+ Corte de Lenha',
        requirementEs: '27+ Tala',
        notes: "Direct river access from Lumbridge, Champions' Guild, and Barbarian Village.",
        notesPt: "Acesso fluvial direto vindo de Lumbridge, Champions' Guild e Barbarian Village.",
        notesEs: "Acceso fluvial directo desde Lumbridge, Champions' Guild y Barbarian Village.",
      },
      {
        method: 'Grand Exchange / Varrock Path',
        methodPt: 'Trilha da Grand Exchange / Varrock',
        methodEs: 'Camino de Grand Exchange / Varrock',
        notes: 'Short walk west from the Grand Exchange.',
        notesPt: 'Curta caminhada a oeste saindo da Grand Exchange.',
        notesEs: 'Corta caminata al oeste desde Grand Exchange.',
      },
      {
        method: 'Wilderness Ditch',
        methodPt: 'Vala da Wilderness',
        methodEs: 'Zanja de Wilderness',
        notes: 'Cross north into Level 1 Wilderness.',
        notesPt: 'Atravesse ao norte para entrar na Wilderness Nível 1.',
        notesEs: 'Cruza al norte para entrar en Wilderness Nivel 1.',
      },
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
      "Historic river settlement (Gunnarsgrunn) famous for Trout & Salmon fly-fishing, the Stronghold of Security, Peksa's Helmet Shop, and Ice Mountain.",
    summaryPt:
      "Histórico assentamento ribeirinho (Gunnarsgrunn) famoso pela pesca com mosca de Trout e Salmon, a Stronghold of Security, a loja de elmos de Peksa e Ice Mountain.",
    summaryEs:
      "Histórico asentamiento ribereño (Gunnarsgrunn) famoso por la pesca con mosca de Trout y Salmon, Stronghold of Security, la tienda de yelmos de Peksa e Ice Mountain.",
    description:
      'Barbarian Village (also known as Gunnarsgrunn) lies along River Lum between Varrock and Falador. Adventurers flock here for rapid Fly Fishing (Trout & Salmon) beside an eternal campfire, Tin and Coal mining, Pottery crafting, and descending into the four-floor Stronghold of Security (10,000 gp + Fancy/Fighting Boots). Just north-west rises snowy Ice Mountain, home to the Oracle, Dwarven Mine ladder, Ruins of Camdozaal, and the Frozen Crevice into God Wars Dungeon.',
    descriptionPt:
      'Barbarian Village (também chamada de Gunnarsgrunn) fica às margens do River Lum entre Varrock e Falador. Aventureiros vêm até aqui para Pesca com Mosca acelerada (Trout e Salmon) ao lado de uma fogueira permanente, mineração de Tin e Coal, cerâmica e para descer os quatro andares da Stronghold of Security (10.000 gp + Fancy Boots ou Fighting Boots). Logo a noroeste ergue-se a nevada Ice Mountain, lar da Oracle, da escada da Dwarven Mine, de Ruins of Camdozaal e da fenda gelada para a God Wars Dungeon.',
    descriptionEs:
      'Barbarian Village (también llamada Gunnarsgrunn) se sitúa a orillas de River Lum entre Varrock y Falador. Los aventureros acuden aquí para la rápida Pesca con Mosca (Trout y Salmon) junto a una fogata permanente, minería de Tin y Coal, alfarería y para descender los cuatro pisos de Stronghold of Security (10.000 gp + Fancy Boots o Fighting Boots). Justo al noroeste se alza la nevada Ice Mountain, hogar de la Oracle, la escalera de Dwarven Mine, Ruins of Camdozaal y la grieta helada hacia God Wars Dungeon.',
    subAreas: [
      'Barbarian Village Longhall & Fishing Pier',
      'Stronghold of Security Entrance',
      'Ice Mountain Summit & Oracle Camp',
      'Dwarven Mine Surface Ladder & Camdozaal Portal',
    ],
    subAreasPt: [
      'Salão Principal e Píer de Pesca de Barbarian Village',
      'Entrada da Stronghold of Security',
      'Cume de Ice Mountain e Acampamento da Oracle',
      'Escada da Dwarven Mine e Portal de Camdozaal',
    ],
    subAreasEs: [
      'Salón Principal y Muelle de Pesca de Barbarian Village',
      'Entrada de Stronghold of Security',
      'Cumbre de Ice Mountain y Campamento de la Oracle',
      'Escalera de Dwarven Mine y Portal de Camdozaal',
    ],
    transport: [
      {
        method: 'River Lum Canoe Station',
        methodPt: 'Estação de Canoas de River Lum',
        methodEs: 'Estación de Canoas de River Lum',
        requirement: '12+ Woodcutting',
        requirementPt: '12+ Corte de Lenha',
        requirementEs: '12+ Tala',
        notes: "Links directly to Lumbridge, Champions' Guild, Edgeville, and Wilderness Pond.",
        notesPt: "Liga diretamente a Lumbridge, Champions' Guild, Edgeville e Wilderness Pond.",
        notesEs: "Conecta directamente con Lumbridge, Champions' Guild, Edgeville y Wilderness Pond.",
      },
      {
        method: 'Skull Sceptre Teleport',
        methodPt: 'Teleporte do Skull sceptre',
        methodEs: 'Teletransporte de Skull sceptre',
        notes: 'Assembled from Stronghold of Security drops.',
        notesPt: 'Montado a partir de peças obtidas na Stronghold of Security.',
        notesEs: 'Ensamblado a partir de piezas obtenidas en Stronghold of Security.',
      },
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
      'Tropical island paradise featuring Lobster, Swordfish & Shark piers, Karamja Volcano, TzHaar Fight Cave, Crandor Island, and Corsair Cove.',
    summaryPt:
      'Paraíso tropical com píeres de Lobster, Swordfish e Shark, Karamja Volcano, TzHaar Fight Cave, Crandor Island e Corsair Cove.',
    summaryEs:
      'Paraíso tropical con muelles de Lobster, Swordfish y Shark, Karamja Volcano, TzHaar Fight Cave, Crandor Island y Corsair Cove.',
    description:
      "Karamja is a lush tropical archipelago south-west of Port Sarim. Musa Point offers a bustling General Store, Luthas's Banana Plantation, Karamja Spirits bar, and Gielinor's iconic F2P Lobster, Swordfish & Shark Fishing Pier. Inland rises the active Karamja Volcano (housing Lesser Demons, Elvarg's Crandor tunnel, and the TzHaar Fight Cave entrance), with volcanic Crandor Island to the north and Corsair Cove (and its lucrative Ogress Dungeon) to the south.",
    descriptionPt:
      "Karamja é um exuberante arquipélago tropical a sudoeste de Port Sarim. Musa Point oferece uma Loja Geral, a Plantação de Bananas de Luthas, o bar Karamja Spirits e o icônico píer de Pesca de Lobster, Swordfish e Shark. No interior ergue-se o ativo Karamja Volcano (lar de Lesser Demons, do túnel de Crandor de Elvarg e da entrada da TzHaar Fight Cave), com a vulcânica Crandor Island ao norte e Corsair Cove (com sua lucrativa Ogress Dungeon) ao sul.",
    descriptionEs:
      "Karamja es un exuberante archipiélago tropical al suroeste de Port Sarim. Musa Point cuenta con Tienda General, la Plantación de Bananas de Luthas, el bar Karamja Spirits y el icónico muelle de Pesca de Lobster, Swordfish y Shark. Tierra adentro se alza el activo Karamja Volcano (con Lesser Demons, el túnel de Crandor de Elvarg y la entrada de TzHaar Fight Cave), con la volcánica Crandor Island al norte y Corsair Cove (y su lucrativa Ogress Dungeon) al sur.",
    subAreas: [
      'Musa Point Dock, Plantation & Fishing Pier',
      'Karamja Volcano Crater & TzHaar Entrance',
      'Crandor Island (North)',
      'Corsair Cove & Bank (South)',
    ],
    subAreasPt: [
      'Doca de Musa Point, Plantação e Píer de Pesca',
      'Cratera de Karamja Volcano e Entrada TzHaar',
      'Crandor Island (Norte)',
      'Corsair Cove e Banco (Sul)',
    ],
    subAreasEs: [
      'Muelle de Musa Point, Plantación y Embarcadero de Pesca',
      'Cráter de Karamja Volcano y Entrada TzHaar',
      'Crandor Island (Norte)',
      'Corsair Cove y Banco (Sur)',
    ],
    transport: [
      {
        method: 'Port Sarim Charter Ship',
        methodPt: 'Navio de Port Sarim',
        methodEs: 'Barco desde Port Sarim',
        notes: '30 gp fare via Seaman Lorris / Customs Officer.',
        notesPt: 'Passagem de 30 gp com Seaman Lorris / Customs Officer.',
        notesEs: 'Tarifa de 30 gp con Seaman Lorris / Customs Officer.',
      },
      {
        method: 'Corsair Cove Ship',
        methodPt: 'Navio para Corsair Cove',
        methodEs: 'Barco hacia Corsair Cove',
        notes: 'Sail directly with Captain Tock from Port Sarim.',
        notesPt: 'Navegue diretamente com Captain Tock saindo de Port Sarim.',
        notesEs: 'Navega directamente con Captain Tock desde Port Sarim.',
      },
      {
        method: 'The Lady Lumbridge',
        methodPt: 'Navio Lady Lumbridge',
        methodEs: 'Barco Lady Lumbridge',
        requirement: 'Dragon Slayer (Stage 4)',
        requirementPt: 'Dragon Slayer (Estágio 4)',
        requirementEs: 'Dragon Slayer (Etapa 4)',
        notes: 'Direct voyage to Crandor Island.',
        notesPt: 'Viagem direta para Crandor Island.',
        notesEs: 'Viaje directo hacia Crandor Island.',
      },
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
    summaryPt:
      'Terra devastada PvP perigosa ao norte da Wilderness Ditch contendo rochas de Runite, Greater Demons, Red Dragons, Chaos Temple, Lava Maze e Mage Bank.',
    summaryEs:
      'Peligroso páramo PvP al norte de Wilderness Ditch con rocas de Runite, Greater Demons, Red Dragons, Chaos Temple, Lava Maze y Mage Bank.',
    description:
      'Stretching north beyond the Wilderness Ditch (z < 420), The Wilderness is a lawless ash-covered frontier where players can engage in PvP combat scaled by Wilderness Level (Level 1 to 56). High risk brings unmatched rewards: Level 50 Runite ore veins, Big Bones at the Boneyard, Chaos Temple Prayer Altar, Lava Maze Muddy Chest, King Black Dragon Lair lever, Wilderness Obelisks, Bandit Camp General Store, and the 100% safe Mage Bank Underground Cavern.',
    descriptionPt:
      'Estendendo-se ao norte além da Wilderness Ditch (z < 420), The Wilderness é uma fronteira sem lei coberta de cinzas onde jogadores podem travar combate PvP escalado pelo Nível da Wilderness (Nível 1 a 56). Alto risco traz recompensas incomparáveis: veios de Runite ore (Nível 50), Big Bones no Boneyard, Altar de Oração do Chaos Temple, baú Muddy Chest no Lava Maze, alavanca do King Black Dragon Lair, Obeliscos da Wilderness, Bandit Camp General Store e a 100% segura Mage Bank Underground Cavern.',
    descriptionEs:
      'Extendiéndose al norte más allá de Wilderness Ditch (z < 420), The Wilderness es una frontera sin ley cubierta de cenizas donde los jugadores pueden combatir en PvP según el Nivel de Wilderness (Nivel 1 a 56). El alto riesgo trae recompensas inigualables: vetas de Runite ore (Nivel 50), Big Bones en Boneyard, Altar de Oración en Chaos Temple, cofre Muddy Chest en Lava Maze, palanca de King Black Dragon Lair, Obeliscos de Wilderness, Bandit Camp General Store y la 100% segura Mage Bank Underground Cavern.',
    subAreas: [
      "Wilderness Ditch & Dark Warriors' Fortress",
      'Chaos Temple & Boneyard (Multi-Combat)',
      'Wilderness Volcano & Bandit Camp',
      'Lava Maze & KBD Lever (Multi-Combat)',
      'Red Dragon Isle & Demonic Ruins (Multi-Combat)',
      "Mage Arena, Rogues' Castle & Frozen Waste Plateau",
      'Daemonheim Coast (East)',
    ],
    subAreasPt: [
      "Wilderness Ditch e Dark Warriors' Fortress",
      'Chaos Temple e Boneyard (Multicombate)',
      'Wilderness Volcano e Bandit Camp',
      'Lava Maze e Alavanca do KBD (Multicombate)',
      'Red Dragon Isle e Demonic Ruins (Multicombate)',
      "Mage Arena, Rogues' Castle e Frozen Waste Plateau",
      'Costa de Daemonheim (Leste)',
    ],
    subAreasEs: [
      "Wilderness Ditch y Dark Warriors' Fortress",
      'Chaos Temple y Boneyard (Multicombate)',
      'Wilderness Volcano y Bandit Camp',
      'Lava Maze y Palanca de KBD (Multicombate)',
      'Red Dragon Isle y Demonic Ruins (Multicombate)',
      "Mage Arena, Rogues' Castle y Frozen Waste Plateau",
      'Costa de Daemonheim (Este)',
    ],
    transport: [
      {
        method: 'Wilderness Ditch',
        methodPt: 'Vala da Wilderness',
        methodEs: 'Zanja de Wilderness',
        notes: 'Cross north from Edgeville, Grand Exchange, or Varrock.',
        notesPt: 'Atravesse ao norte saindo de Edgeville, Grand Exchange ou Varrock.',
        notesEs: 'Cruza al norte desde Edgeville, Grand Exchange o Varrock.',
      },
      {
        method: 'Waka Canoe',
        methodPt: 'Canoa Waka',
        methodEs: 'Canoa Waka',
        requirement: '57 Woodcutting',
        requirementPt: '57 Corte de Lenha',
        requirementEs: '57 Tala',
        notes: 'Sails directly to the Wilderness Pond (Level 35 Wilderness).',
        notesPt: 'Navega diretamente até Wilderness Pond (Nível 35 de Wilderness).',
        notesEs: 'Navega directamente hasta Wilderness Pond (Nivel 35 de Wilderness).',
      },
      {
        method: 'Wilderness Obelisks',
        methodPt: 'Obeliscos da Wilderness',
        methodEs: 'Obeliscos de Wilderness',
        notes: 'Activate ancient teleport obelisks to jump between Wilderness levels.',
        notesPt: 'Ative obeliscos antigos de teleporte para saltar entre níveis da Wilderness.',
        notesEs: 'Activa antiguos obeliscos de teletransporte para saltar entre niveles de Wilderness.',
      },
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
      "Druidic and martial highlands north-west of Falador hosting Druidic Ritual (Herblore), Warriors' Guild (Defenders), and Taverley Dungeon.",
    summaryPt:
      "Terras altas druídicas e marciais a noroeste de Falador que abrigam Druidic Ritual (Herbologia), Warriors' Guild (Defenders) e Taverley Dungeon.",
    summaryEs:
      "Tierras altas druídicas y marciales al noroeste de Falador que albergan Druidic Ritual (Herboristería), Warriors' Guild (Defenders) y Taverley Dungeon.",
    description:
      "Nestled west of Ice Mountain and Goblin Village, Taverley is the tranquil lakeside home of the Guthixian Druids (Kaqemeex, Sanfew, and Jatix's Herblore Shop) where adventurers begin Druidic Ritual to master Herblore. Immediately north lie Burthorpe, Death Plateau, and the elite Warriors' Guild — where melee veterans battle Cyclopes to climb the Bronze-to-Dragon Defender ladder — while Taverley Dungeon stretches beneath the southern hills.",
    descriptionPt:
      "Aninhada a oeste de Ice Mountain e Goblin Village, Taverley é o lar sereno à beira do lago dos druidas de Guthix (Kaqemeex, Sanfew e a loja de Herbologia de Jatix), onde aventureiros iniciam Druidic Ritual para dominar Herbologia. Logo ao norte ficam Burthorpe, Death Plateau e a elite da Warriors' Guild — onde guerreiros enfrentam Cyclopes para subir a escada de Bronze a Dragon Defender — enquanto Taverley Dungeon se estende sob as colinas ao sul.",
    descriptionEs:
      "Enclavada al oeste de Ice Mountain y Goblin Village, Taverley es el tranquilo hogar junto al lago de los druidas de Guthix (Kaqemeex, Sanfew y la tienda de Herboristería de Jatix), donde los aventureros inician Druidic Ritual para dominar Herboristería. Justo al norte yacen Burthorpe, Death Plateau y la élite de Warriors' Guild — donde veteranos combaten Cyclopes para escalar de Bronze a Dragon Defender — mientras Taverley Dungeon se extiende bajo las colinas del sur.",
    subAreas: [
      "Taverley Village & Druids' Circle",
      'Taverley Herblore Shop & Dungeon Ladder',
      'Burthorpe & Death Plateau',
      "Warriors' Guild (Cyclops Arena & Bank)",
    ],
    subAreasPt: [
      'Vila de Taverley e Círculo dos Druidas',
      'Loja de Herbologia de Taverley e Escada da Masmorra',
      'Burthorpe e Death Plateau',
      "Warriors' Guild (Arena dos Cyclopes e Banco)",
    ],
    subAreasEs: [
      'Aldea de Taverley y Círculo de los Druidas',
      'Tienda de Herboristería de Taverley y Escalera de la Mazmorra',
      'Burthorpe y Death Plateau',
      "Warriors' Guild (Arena de Cyclopes y Banco)",
    ],
    transport: [
      {
        method: 'North-West Road from Falador',
        methodPt: 'Estrada Noroeste de Falador',
        methodEs: 'Camino Noroeste desde Falador',
        notes: 'Walk north-west through Taverley Gate from Falador West.',
        notesPt: 'Caminhe para noroeste pelo portão de Taverley saindo do oeste de Falador.',
        notesEs: 'Camina al noroeste por la puerta de Taverley desde el oeste de Falador.',
      },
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
    summaryPt:
      'Reino das fadas iluminado por luar ciano acessado via Lost City, abrigando o Zanaris Dragon Market, a árvore sagrada Dramen Tree, Fairy Ring e Banco completo.',
    summaryEs:
      'Reino feérico bañado en luz lunar cian accesible tras Lost City, hogar del Zanaris Dragon Market, el sagrado Dramen Tree, Fairy Ring y Banco completo.',
    description:
      'Zanaris is the otherworldly city of the Fairies, accessible by entering the Lumbridge Swamp shed while wielding a Dramen Staff (unlocked via Lost City). Bathed in turquoise moonlight, Zanaris features a full Bank, the Fairy Ring network, the Sacred Dramen Tree (guarded by the Tree Spirit), and the exclusive Zanaris Dragon Market selling Dragon Longswords, Dragon Daggers, and rare weaponry.',
    descriptionPt:
      'Zanaris é a cidade mística das Fadas, acessível ao entrar na cabana de Lumbridge Swamp empunhando um Dramen staff (desbloqueado em Lost City). Banhada por luar turquesa, Zanaris oferece Banco completo, a rede de Fairy Ring, a sagrada Dramen Tree (guardada pelo Tree Spirit) e o exclusivo Zanaris Dragon Market, vendendo Dragon longsword, Dragon dagger e armas raras.',
    descriptionEs:
      'Zanaris es la mística ciudad de las Hadas, accesible al entrar en la cabaña de Lumbridge Swamp empuñando un Dramen staff (desbloqueado en Lost City). Bañada en luz lunar turquesa, Zanaris ofrece Banco completo, la red de Fairy Ring, el sagrado Dramen Tree (custodiado por Tree Spirit) y el exclusivo Zanaris Dragon Market, que vende Dragon longsword, Dragon dagger y armas raras.',
    subAreas: [
      'Zanaris Market Plaza & Dragon Market',
      'Zanaris Bank',
      'Fairy Ring Hub',
      'Sacred Dramen Tree Glade',
    ],
    subAreasPt: [
      'Praça do Mercado de Zanaris e Dragon Market',
      'Banco de Zanaris',
      'Portal do Fairy Ring',
      'Clareira da Dramen Tree Sagrada',
    ],
    subAreasEs: [
      'Plaza del Mercado de Zanaris y Dragon Market',
      'Banco de Zanaris',
      'Centro del Fairy Ring',
      'Claro del Dramen Tree Sagrado',
    ],
    transport: [
      {
        method: 'Lumbridge Swamp Shed Portal',
        methodPt: 'Portal da Cabana em Lumbridge Swamp',
        methodEs: 'Portal de la Cabaña en Lumbridge Swamp',
        requirement: 'Lost City quest + Dramen Staff equipped',
        requirementPt: 'Missão Lost City + Dramen staff equipado',
        requirementEs: 'Misión Lost City + Dramen staff equipado',
      },
      {
        method: 'Fairy Ring Network',
        methodPt: 'Rede de Fairy Ring',
        methodEs: 'Red de Fairy Ring',
        requirement: 'Dramen Staff equipped',
        requirementPt: 'Dramen staff equipado',
        requirementEs: 'Dramen staff equipado',
      },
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
    summaryPt:
      'Ilha guiada para iniciantes que ensina cada perícia essencial, banco, missões, oração, combate e magia antes da viagem para Lumbridge.',
    summaryEs:
      'Isla guiada para principiantes que enseña cada habilidad esencial, banca, misiones, oración, combate y magia antes de viajar a Lumbridge.',
    description:
      'Every new adventurer begins their journey on Tutorial Island in the south-east sea. Nine classic instructors — Gielinor Guide, Survival Expert, Master Chef, Quest Guide, Mining Instructor, Combat Instructor, Account Guide, Brother Brace, and Magic Instructor — teach Woodcutting, Firemaking, Fishing, Cooking, Mining, Smithing, Melee, Ranged, Banking, Prayer, and Magic before teleporting graduates directly to Lumbridge Courtyard.',
    descriptionPt:
      'Todo novo aventureiro começa sua jornada em Tutorial Island, no mar a sudeste. Nove instrutores clássicos — Gielinor Guide, Survival Expert, Master Chef, Quest Guide, Mining Instructor, Combat Instructor, Account Guide, Brother Brace e Magic Instructor — ensinam Corte de Lenha, Arte do Fogo, Pesca, Culinária, Mineração, Metalurgia, Combate Corpo a Corpo, Distância, Banco, Oração e Magia antes de teleportar os formandos diretamente ao pátio de Lumbridge.',
    descriptionEs:
      'Todo nuevo aventurero comienza su viaje en Tutorial Island, en el mar del sureste. Nueve instructores clásicos — Gielinor Guide, Survival Expert, Master Chef, Quest Guide, Mining Instructor, Combat Instructor, Account Guide, Brother Brace y Magic Instructor — enseñan Tala, Fuego, Pesca, Cocina, Minería, Herrería, Cuerpo a Cuerpo, Distancia, Banca, Oración y Magia antes de teletransportar a los graduados directamente al patio de Lumbridge.',
    subAreas: [
      'Gielinor Guide House & Survival Pond',
      'Master Chef Kitchen & Quest House',
      'Tutorial Island Cavern (Mining & Combat)',
      'Bank, Chapel & Magic Instructor Tower',
    ],
    subAreasPt: [
      'Casa do Gielinor Guide e Lago de Sobrevivência',
      'Cozinha do Master Chef e Casa das Missões',
      'Tutorial Island Cavern (Mineração e Combate)',
      'Banco, Capela e Torre do Magic Instructor',
    ],
    subAreasEs: [
      'Casa de Gielinor Guide y Estanque de Supervivencia',
      'Cocina de Master Chef y Casa de Misiones',
      'Tutorial Island Cavern (Minería y Combate)',
      'Banco, Capilla y Torre de Magic Instructor',
    ],
    transport: [
      {
        method: 'Magic Instructor Teleport',
        methodPt: 'Teleporte do Magic Instructor',
        methodEs: 'Teletransporte de Magic Instructor',
        notes: 'Graduates new adventurers directly to Lumbridge Castle Courtyard.',
        notesPt: 'Teleporta novos aventureiros formados diretamente para o pátio de Lumbridge Castle.',
        notesEs: 'Teletransporta a los nuevos aventureros graduados directamente al patio de Lumbridge Castle.',
      },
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
  rect: [number, number, number, number];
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
      "Intimate crimson-draped gothic vault housing Count Draynor's stone coffin atop a stepped marble plinth. Bring a Stake, Hammer, and Garlic!",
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
      "Two-wing subterranean complex combining stone-walled northern passages (Vannaka Slayer Master, Chaos Druids) with a sculpted ochre Hill Giant cavern and Obor's boss gate.",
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
      "Warm yellow-ochre subterranean mine crisscrossed by minecart rails and limestone columns, featuring Nurmof's Pickaxe Shop, Drogo's Mining Emporium, and the rich Level-60 Mining Guild.",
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
    highlights: ["Blurite Ore (The Knight's Sword)", 'Ice Giants & Ice Warriors', 'Pirates & Hobgoblins'],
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
      "Ancient subterranean Imcando dwarven city framed by terraced lavender-slate cliffs, hosting Barronite mining, sacred fishing waters, Chaos Golems, and Ramarno's Forge.",
    rect: [820, 918, 682, 780],
    highlights: ['Barronite Veins & Barronite Mace', 'Sacred Fishing Cave', 'Chaos Golems & Ancient Vault', 'Prayer Altar & Bank'],
  },
  {
    id: 'karamja_volcano_crandor',
    name: "Karamja Volcano & Elvarg's Lair",
    category: 'Boss Lair',
    parentLocationId: 'karamja',
    entrance: 'Rope down Karamja Volcano crater OR Crandor Island dungeon entrance',
    description:
      "Volcanic ochre ridge network suspended over a molten lava sea. Pass through the secret brick wall to reach Crandor Tunnel and climb the crumbling barricade into Elvarg's dragon arena.",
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
    entrance: "Teleport via Aubury (Varrock Rune Shop) or Archmage Sedridor (Wizards' Tower Basement)",
    description:
      'Snow-white glacial X-shaped mountain basin featuring four towering spiraling Rune Essence spires connected by wooden minecart walkways and return portals.',
    rect: [924, 1020, 682, 780],
    highlights: ['4 Giant Rune Essence Spires', 'Zero Combat Hazards', "Instant Return Portals to Varrock / Wizards' Tower"],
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
      "100% safe subterranean sanctuary beneath Level 56 Wilderness! Features full banking, Lundail's Rune Shop, Kolodion, and a Sparkling Pool teleporting into the Chamber of the Three Gods (pray for Saradomin, Guthix, or Zamorak God Capes!).",
    rect: [2, 68, 359, 392],
    highlights: ['100% Safe Deep-Wildy Bank', 'Sparkling Pool -> 3 God Statues (Free God Capes!)', "Lundail's Rune Shop & Kolodion"],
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
    highlights: ['King Black Dragon (Lv 276)', 'Safe Non-PvP Boss Crater', "Drops Dragon Pickaxe, Visage & Black D'hide"],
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
// 3. SKILL 1–99 TRAINING ROADMAPS (100% Trilingual EN | PT-BR | ES)
// ============================================================================

function buildTrainingRoadmaps(): Record<string, WikiSkillTrainingBracket[]> {
  const locName = (id: string) => LOCATION_BY_ID.get(id)?.name ?? DUNGEON_BY_ID.get(id)?.name ?? id;
  const locKind = (id: string): WikiLocationKind => (DUNGEON_BY_ID.has(id) && id !== 'zanaris' ? 'dungeon' : 'location');
  const itemName = (id: string) => ITEMS_BY_ID[id]?.name ?? id;
  const npcName = (id: string) => NPC_BY_TYPE[id]?.name ?? id;

  const mk = (
    levelRange: string,
    method: string,
    methodPt: string,
    methodEs: string,
    xpPerAction: number,
    notes: string,
    notesPt: string,
    notesEs: string,
    opts?: { itemId?: string; locId?: string; npcId?: string }
  ): WikiSkillTrainingBracket => ({
    levelRange,
    method,
    methodPt,
    methodEs,
    xpPerAction,
    ...(opts?.itemId ? { targetItemId: opts.itemId, targetItemName: itemName(opts.itemId) } : {}),
    ...(opts?.locId ? { locationId: opts.locId, locationName: locName(opts.locId), locationKind: locKind(opts.locId) } : {}),
    ...(opts?.npcId ? { npcId: opts.npcId, npcName: npcName(opts.npcId) } : {}),
    notes,
    notesPt,
    notesEs,
  });

  return {
    attack: [
      mk(
        '1–20',
        'Chickens, Goblins & Cows (Accurate)',
        'Chickens, Goblins e Cows (Preciso)',
        'Chickens, Goblins y Cows (Preciso)',
        32,
        'Complete Vampyre Slayer (4,825 Attack XP) to leap straight past early levels! Collect Cowhides for starter gp.',
        'Conclua Vampyre Slayer (4.825 XP de Ataque) para pular direto os níveis iniciais! Colete Cowhides para moedas iniciais.',
        '¡Completa Vampyre Slayer (4.825 XP de Ataque) para saltar los niveles iniciales! Recoge Cowhides para ganar monedas.',
        { itemId: 'steel_scimitar', locId: 'lumbridge', npcId: 'cow' }
      ),
      mk(
        '20–40',
        'Al-Kharid Warriors & Minotaurs',
        'Al-Kharid Warriors e Minotaurs',
        'Al-Kharid Warriors y Minotaurs',
        76,
        'Upgrade to Mithril (20) and Adamant (30) Scimitars. Keep food handy or train in Stronghold F1.',
        'Evolua para Mithril scimitar (20) e Adamant scimitar (30). Leve comida ou treine na Stronghold F1.',
        'Mejora a Mithril scimitar (20) y Adamant scimitar (30). Lleva comida o entrena en Stronghold F1.',
        { itemId: 'adamant_scimitar', locId: 'al_kharid', npcId: 'al_kharid_warrior' }
      ),
      mk(
        '40–60',
        'Hill Giants & Flesh Crawlers',
        'Hill Giants e Flesh Crawlers',
        'Hill Giants y Flesh Crawlers',
        140,
        'Equip a Rune Scimitar (40 Attack) and farm Big Bones + Giant Keys in Edgeville Dungeon or AFK Flesh Crawlers in Stronghold F2.',
        'Equipe uma Rune scimitar (40 Ataque) e colete Big bones e Giant key em Edgeville Dungeon ou treine em Flesh Crawlers na Stronghold F2.',
        'Equipa una Rune scimitar (40 Ataque) y farmea Big bones y Giant key en Edgeville Dungeon o entrena con Flesh Crawlers en Stronghold F2.',
        { itemId: 'rune_scimitar', locId: 'edgeville_dungeon', npcId: 'hill_giant' }
      ),
      mk(
        '60–75',
        "Moss Giants, Ogresses & Warriors' Guild Cyclopes",
        "Moss Giants, Ogresses e Cyclopes da Warriors' Guild",
        "Moss Giants, Ogresses y Cyclopes de Warriors' Guild",
        300,
        "Unlock Dragon Scimitar / Dragon Longsword in Zanaris and grind Bronze-to-Dragon Defenders at Warriors' Guild.",
        "Desbloqueie Dragon scimitar / Dragon longsword em Zanaris e conquiste de Bronze a Dragon defender na Warriors' Guild.",
        "Desbloquea Dragon scimitar / Dragon longsword en Zanaris y consigue de Bronze a Dragon defender en Warriors' Guild.",
        { itemId: 'dragon_scimitar', locId: 'taverley', npcId: 'cyclops' }
      ),
      mk(
        '75–99',
        'Slayer Tasks, Gargoyles & Abyssal Demons',
        'Tarefas de Extermínio, Gargoyles e Abyssal Demons',
        'Tareas de Exterminio, Gargoyles y Abyssal Demons',
        600,
        'Wield an Abyssal Whip (70) or Godsword (75) with Black Mask / Slayer Helmet on Vannaka tasks for peak XP and endgame drops.',
        'Empunhe Abyssal whip (70) ou Godsword (75) com Black mask / Slayer helmet em tarefas de Vannaka para XP máximo e drops de endgame.',
        'Empuña Abyssal whip (70) o Godsword (75) con Black mask / Slayer helmet en tareas de Vannaka para máxima XP y botín endgame.',
        { itemId: 'abyssal_whip', locId: 'slayer_tower', npcId: 'abyssal_demon' }
      ),
    ],
    strength: [
      mk(
        '1–20',
        'Chickens & Cows (Aggressive)',
        'Chickens e Cows (Agressivo)',
        'Chickens y Cows (Agresivo)',
        32,
        'Equip an Amulet of Strength (+10 Melee Str) early for dramatically higher max hits from Level 1.',
        'Equipe um Amulet of strength (+10 Força corpo a corpo) cedo para golpes máximos bem mais altos desde o Nível 1.',
        'Equipa un Amulet of strength (+10 Fuerza cuerpo a cuerpo) pronto para golpes máximos mucho mayores desde el Nivel 1.',
        { itemId: 'amulet_of_strength', locId: 'lumbridge', npcId: 'cow' }
      ),
      mk(
        '20–40',
        'Al-Kharid Warriors & Hobgoblins',
        'Al-Kharid Warriors e Hobgoblins',
        'Al-Kharid Warriors y Hobgoblins',
        116,
        'Sip Strength Potions from the Varrock Apothecary and upgrade Scimitars every 10 levels.',
        'Use Strength potion do Varrock Apothecary e atualize suas cimitarras a cada 10 níveis.',
        'Bebe Strength potion del Varrock Apothecary y mejora tus cimitarras cada 10 niveles.',
        { itemId: 'strength_potion_4', locId: 'al_kharid', npcId: 'al_kharid_warrior' }
      ),
      mk(
        '40–60',
        'Flesh Crawlers & Hill Giants',
        'Flesh Crawlers e Hill Giants',
        'Flesh Crawlers y Hill Giants',
        140,
        'Stronghold of Security F2 Flesh Crawlers have low defence and rapid respawns — top F2P melee XP!',
        'Flesh Crawlers no 2º andar da Stronghold of Security têm defesa baixa e renascimento rápido — melhor XP corpo a corpo F2P!',
        'Los Flesh Crawlers del piso 2 de Stronghold of Security tienen baja defensa y reaparición rápida — ¡la mejor XP cuerpo a cuerpo F2P!',
        { itemId: 'rune_scimitar', locId: 'stronghold_f2_famine', npcId: 'flesh_crawler' }
      ),
      mk(
        '60–80',
        'Chaos Golems, Ogresses & Cyclopes',
        'Chaos Golems, Ogresses e Cyclopes',
        'Chaos Golems, Ogresses y Cyclopes',
        328,
        'Pair Rune/Dragon Scimitar with a Dragon Defender and Obsidian/Bandos gear for fast max-hit scaling.',
        'Combine Rune/Dragon scimitar com Dragon defender e equipamento Obsidian/Bandos para escalar rapidamente o golpe máximo.',
        'Combina Rune/Dragon scimitar con Dragon defender y equipo Obsidian/Bandos para aumentar rápido tu golpe máximo.',
        { itemId: 'dragon_defender', locId: 'corsair_cove_dungeon', npcId: 'ogress' }
      ),
      mk(
        '80–99',
        'Slayer Tower, Black Demons & Bossing',
        'Slayer Tower, Black Demons e Chefes',
        'Slayer Tower, Black Demons y Jefes',
        628,
        "Use Dharok's or Bandos gear with Super Strength Potions on Vannaka tasks, General Graardor, and Abyssal Demons.",
        'Use armadura de Dharok ou Bandos com Super strength em tarefas de Vannaka, General Graardor e Abyssal Demons.',
        'Usa armadura de Dharok o Bandos con Super strength en tareas de Vannaka, General Graardor y Abyssal Demons.',
        { itemId: 'bandos_chestplate', locId: 'slayer_tower', npcId: 'abyssal_demon' }
      ),
    ],
    defence: [
      mk(
        '1–20',
        'Cows & Goblins (Defensive)',
        'Cows e Goblins (Defensivo)',
        'Cows y Goblins (Defensivo)',
        32,
        'Equip Bronze -> Steel -> Mithril Platebodies and Kiteshields to minimize food usage.',
        'Equipe peitorais e escudos de Bronze -> Steel -> Mithril para gastar o mínimo de comida.',
        'Equipa corazas y escudos de Bronze -> Steel -> Mithril para gastar el mínimo de comida.',
        { itemId: 'mithril_platebody', locId: 'lumbridge', npcId: 'cow' }
      ),
      mk(
        '20–40',
        'Flesh Crawlers & Hill Giants',
        'Flesh Crawlers e Hill Giants',
        'Flesh Crawlers y Hill Giants',
        140,
        'Finish Dragon Slayer I (18,650 Defence XP!) to unlock Rune Platebody and Green Dragonhide Body.',
        'Conclua Dragon Slayer (18.650 XP de Defesa!) para desbloquear Rune platebody e Green d’hide body.',
        '¡Completa Dragon Slayer (18.650 XP de Defensa!) para desbloquear Rune platebody y Green d’hide body.',
        { itemId: 'rune_platebody', locId: 'edgeville_dungeon', npcId: 'hill_giant' }
      ),
      mk(
        '40–70',
        'Moss Giants, Ogresses & Barrows Prep',
        'Moss Giants, Ogresses e Preparo para Barrows',
        'Moss Giants, Ogresses y Preparación de Barrows',
        328,
        "Wear full Rune armour (40) and upgrade to Dragon Defender (60) at Warriors' Guild.",
        "Use armadura Rune completa (40) e evolua para Dragon defender (60) na Warriors' Guild.",
        "Usa armadura Rune completa (40) y consigue Dragon defender (60) en Warriors' Guild.",
        { itemId: 'dragon_defender', locId: 'varrock_sewers', npcId: 'moss_giant' }
      ),
      mk(
        '70–99',
        'Barrows Sets, Bandos & Slayer Tasks',
        'Conjuntos Barrows, Bandos e Tarefas de Extermínio',
        'Conjuntos Barrows, Bandos y Tareas de Exterminio',
        600,
        'Equip Barrows plate (70) or Dragonfire Shield (75) and train passively via Defensive/Controlled styles on Slayer and Bosses.',
        'Equipe armaduras Barrows (70) ou Dragonfire shield (75) e treine passivamente com estilo Defensivo/Controlado em Extermínio e Chefes.',
        'Equipa armaduras Barrows (70) o Dragonfire shield (75) y entrena con estilo Defensivo/Controlado en Exterminio y Jefes.',
        { itemId: 'dharoks_platebody', locId: 'barrows_crypt', npcId: 'dharok' }
      ),
    ],
    hitpoints: [
      mk(
        '10–40',
        'Passive Early Combat & Quests',
        'Combate Inicial Passivo e Missões',
        'Combate Inicial Pasivo y Misiones',
        10.6,
        'Hitpoints gains 1.33 XP per point of Melee, Ranged, or Magic combat damage dealt automatically.',
        'Vida recebe 1,33 XP automaticamente por cada ponto de dano causado em combate corpo a corpo, distância ou magia.',
        'Vida obtiene 1,33 XP automáticamente por cada punto de daño infligido en combate cuerpo a cuerpo, distancia o magia.',
        { itemId: 'trout', locId: 'lumbridge', npcId: 'cow' }
      ),
      mk(
        '40–70',
        'Flesh Crawlers, Hill Giants & Ogresses',
        'Flesh Crawlers, Hill Giants e Ogresses',
        'Flesh Crawlers, Hill Giants y Ogresses',
        109,
        'Keep Lobster (+12 HP) or Swordfish (+14 HP) stocked while training primary combat stats.',
        'Mantenha Lobster (+12 HP) ou Swordfish (+14 HP) em estoque enquanto treina seus atributos principais de combate.',
        'Lleva Lobster (+12 HP) o Swordfish (+14 HP) mientras entrenas tus habilidades principales de combate.',
        { itemId: 'lobster', locId: 'corsair_cove_dungeon', npcId: 'ogress' }
      ),
      mk(
        '70–99',
        'Slayer, Barrows & Endgame Bosses',
        'Extermínio, Barrows e Chefes Finais',
        'Exterminio, Barrows y Jefes Finales',
        200,
        'High-HP Slayer monsters (Gargoyles, Abyssal Demons) and bosses grant steady Hitpoints XP toward 99.',
        'Monstros de Extermínio com muita vida (Gargoyles, Abyssal Demons) e chefes garantem XP constante de Vida até o 99.',
        'Monstruos de Exterminio con mucha vida (Gargoyles, Abyssal Demons) y jefes dan XP constante de Vida hasta el 99.',
        { itemId: 'shark', locId: 'slayer_tower', npcId: 'abyssal_demon' }
      ),
    ],
    ranged: [
      mk(
        '1–20',
        'Chickens, Cows & Goblins (Shortbow)',
        'Chickens, Cows e Goblins (Shortbow)',
        'Chickens, Cows y Goblins (Shortbow)',
        32,
        'Use Rapid style for +1 tick faster fire rate. Upgrade from Shortbow to Oak Shortbow at Level 5 with Steel Arrows.',
        'Use o estilo Rápido para disparar 1 tick mais rápido. Troque de Shortbow para Oak shortbow no Nível 5 com Steel arrow.',
        'Usa el estilo Rápido para disparar 1 tick más rápido. Cambia de Shortbow a Oak shortbow al Nivel 5 con Steel arrow.',
        { itemId: 'oak_shortbow', locId: 'lumbridge', npcId: 'cow' }
      ),
      mk(
        '20–40',
        'Minotaurs & Hill Giants (Willow/Maple Bow)',
        'Minotaurs e Hill Giants (Arcos Willow/Maple)',
        'Minotaurs y Hill Giants (Arcos Willow/Maple)',
        140,
        'Stronghold F1 Minotaurs drop Iron Arrows freely! Safespot Hill Giants behind stalagmites with Maple Shortbow (30).',
        'Minotaurs na Stronghold F1 dropam Iron arrow em abundância! Use safespot em Hill Giants atrás de estalagmites com Maple shortbow (30).',
        '¡Los Minotaurs en Stronghold F1 sueltan Iron arrow en abundancia! Usa puntos seguros en Hill Giants con Maple shortbow (30).',
        { itemId: 'maple_shortbow', locId: 'stronghold_f1_war', npcId: 'minotaur' }
      ),
      mk(
        '40–61',
        "Ogress Warriors & Lesser Demons (Green D'hide)",
        "Ogress Warriors e Lesser Demons (Green D'hide)",
        "Ogress Warriors y Lesser Demons (Green D'hide)",
        328,
        'Equip Green Dragonhide (40) and Yew/Magic Shortbow. Safespot Ogresses around the central bone-pit ring in Corsair Cove!',
        'Equipe Green d’hide (40) e Yew/Magic shortbow. Use o anel central de ossos em Corsair Cove como safespot contra Ogresses!',
        'Equipa Green d’hide (40) y Yew/Magic shortbow. ¡Usa el anillo central de huesos en Corsair Cove como punto seguro ante Ogresses!',
        { itemId: 'green_dhide_body', locId: 'corsair_cove_dungeon', npcId: 'ogress' }
      ),
      mk(
        '61–99',
        'Blue Dragons, Black Demons & Bosses (Rune Crossbow)',
        'Blue Dragons, Black Demons e Chefes (Rune crossbow)',
        'Blue Dragons, Black Demons y Jefes (Rune crossbow)',
        420,
        "Wield Rune Crossbow (61) or Karil's Crossbow (70) with Black Dragonhide for TzTok-Jad, King Black Dragon, and Slayer.",
        "Empunhe Rune crossbow (61) ou Karil's crossbow (70) com Black d’hide para TzTok-Jad, King Black Dragon e Extermínio.",
        "Empuña Rune crossbow (61) o Karil's crossbow (70) con Black d’hide para TzTok-Jad, King Black Dragon y Exterminio.",
        { itemId: 'rune_crossbow', locId: 'taverley_dungeon', npcId: 'blue_dragon' }
      ),
    ],
    prayer: [
      mk(
        '1–25',
        'The Restless Ghost + Regular Bones',
        'The Restless Ghost + Bones comuns',
        'The Restless Ghost + Bones normales',
        4.5,
        'Complete The Restless Ghost (1,125 Prayer XP -> Level 9 instantly!), then bury Bones from Cows and Goblins.',
        'Conclua The Restless Ghost (1.125 XP de Oração -> Nível 9 na hora!) e enterre Bones de Cows e Goblins.',
        '¡Completa The Restless Ghost (1.125 XP de Oración -> Nivel 9 al instante!) y entierra Bones de Cows y Goblins.',
        { itemId: 'bones', locId: 'lumbridge', npcId: 'cow' }
      ),
      mk(
        '25–43',
        'Big Bones (Hill Giants & Boneyard)',
        'Big bones (Hill Giants e Boneyard)',
        'Big bones (Hill Giants y Boneyard)',
        15,
        'Farm Hill Giants in Edgeville Dungeon or gather Big Bones in the Wilderness Boneyard to unlock all 3 Protection Prayers (37/40/43)!',
        'Cace Hill Giants em Edgeville Dungeon ou colete Big bones no Boneyard da Wilderness para liberar as 3 Orações de Proteção (37/40/43)!',
        '¡Caza Hill Giants en Edgeville Dungeon o recoge Big bones en Boneyard de Wilderness para desbloquear las 3 Oraciones de Protección (37/40/43)!',
        { itemId: 'big_bones', locId: 'edgeville_dungeon', npcId: 'hill_giant' }
      ),
      mk(
        '43–99',
        'Dragon Bones (Blue Dragons, Red Dragons & KBD)',
        'Dragon bones (Blue Dragons, Red Dragons e KBD)',
        'Dragon bones (Blue Dragons, Red Dragons y KBD)',
        72,
        'Hunt Blue Dragons in Taverley Dungeon or King Black Dragon for 72 XP per Dragon Bone — best Prayer XP in Gielinor!',
        'Cace Blue Dragons em Taverley Dungeon ou King Black Dragon para 72 XP por Dragon bones — melhor XP de Oração em Gielinor!',
        '¡Caza Blue Dragons en Taverley Dungeon o King Black Dragon para 72 XP por Dragon bones — la mejor XP de Oración en Gielinor!',
        { itemId: 'dragon_bones', locId: 'taverley_dungeon', npcId: 'blue_dragon' }
      ),
    ],
    magic: [
      mk(
        '1–21',
        'Imp Catcher + Strike Spells',
        'Imp Catcher + Magias Strike',
        'Imp Catcher + Hechizos Strike',
        11.5,
        "Complete Imp Catcher (875 Magic XP) and Witch's Potion (325 XP). Wield a Staff of Air or Fire for free elemental runes.",
        "Conclua Imp Catcher (875 XP de Magia) e Witch's Potion (325 XP). Empunhe Staff of air ou Staff of fire para runas elementais infinitas.",
        "Completa Imp Catcher (875 XP de Magia) y Witch's Potion (325 XP). Empuña Staff of air o Staff of fire para runas elementales infinitas.",
        { itemId: 'staff_of_fire', locId: 'lumbridge', npcId: 'imp' }
      ),
      mk(
        '21–43',
        'Curse, Bolt Spells & Teleports',
        'Curse, Magias Bolt e Teleportes',
        'Curse, Hechizos Bolt y Teletransportes',
        35,
        'Cast Varrock (25), Lumbridge (31), and Falador (37) Teleports, or safespot Ogresses and Lesser Demons with Fire Bolt (35).',
        'Lance Varrock Teleport (25), Lumbridge Teleport (31) e Falador Teleport (37), ou use Fire Bolt (35) em safespot contra Ogresses e Lesser Demons.',
        'Lanza Varrock Teleport (25), Lumbridge Teleport (31) y Falador Teleport (37), o usa Fire Bolt (35) en punto seguro ante Ogresses y Lesser Demons.',
        { itemId: 'law_rune', locId: 'varrock' }
      ),
      mk(
        '43–55',
        'Superheat Item & Blast Spells',
        'Superheat Item e Magias Blast',
        'Superheat Item y Hechizos Blast',
        53,
        'Superheat Item (43) trains Magic and Smithing simultaneously with 100% Iron smelting success!',
        'Superheat Item (43) treina Magia e Metalurgia ao mesmo tempo com 100% de sucesso na fundição de Iron!',
        '¡Superheat Item (43) entrena Magia y Herrería a la vez con 100% de éxito al fundir Iron!',
        { itemId: 'nature_rune', locId: 'varrock' }
      ),
      mk(
        '55–99',
        'High Level Alchemy & Fire Blast Bossing',
        'High Level Alchemy e Fire Blast em Chefes',
        'High Level Alchemy y Fire Blast en Jefes',
        65,
        'High Level Alchemy (55) yields 65 XP per cast and turns Rune/Dragonhide drops into pure gp; Fire Blast (59) shreds Barrows Brothers!',
        'High Level Alchemy (55) concede 65 XP por uso e converte itens Rune/Dragonhide em ouro; Fire Blast (59) derrete os Barrows Brothers!',
        '¡High Level Alchemy (55) otorga 65 XP por lanzamiento y convierte botín Rune/Dragonhide en oro; Fire Blast (59) arrasa a los Barrows Brothers!',
        { itemId: 'fire_rune', locId: 'barrows_crypt' }
      ),
    ],
    cooking: [
      mk(
        '1–15',
        "Cook's Assistant + Shrimps, Herring & Meat",
        "Cook's Assistant + Shrimps, Herring e Meat",
        "Cook's Assistant + Shrimps, Herring y Meat",
        30,
        "Complete Cook's Assistant (300 XP) to unlock Lumbridge's Cook-o-matic Range (-5% burn rate!).",
        "Conclua Cook's Assistant (300 XP) para desbloquear o fogão Cook-o-matic de Lumbridge (-5% chance de queimar!).",
        "¡Completa Cook's Assistant (300 XP) para desbloquear la cocina Cook-o-matic de Lumbridge (-5% prob. de quemar!).",
        { itemId: 'shrimps', locId: 'lumbridge' }
      ),
      mk(
        '15–40',
        'Trout (15) & Salmon (25)',
        'Trout (15) e Salmon (25)',
        'Trout (15) y Salmon (25)',
        90,
        'Fly-fish at Barbarian Village and cook directly on the permanent village campfire — super fast early XP!',
        'Pesque com mosca em Barbarian Village e cozinhe direto na fogueira permanente da vila — XP inicial super rápido!',
        '¡Pesca con mosca en Barbarian Village y cocina directo en la fogata permanente del pueblo — XP inicial rapidísima!',
        { itemId: 'salmon', locId: 'barbarian_village' }
      ),
      mk(
        '40–74',
        'Lobsters (40) & Swordfish (45)',
        'Lobster (40) e Swordfish (45)',
        'Lobster (40) y Swordfish (45)',
        140,
        'Cook Lobsters (stops burning at 68 on Range) and Swordfish (140 XP) at Lumbridge or Al Kharid Ranges.',
        'Cozinhe Lobster (para de queimar no 68 em fogão) e Swordfish (140 XP) nos fogões de Lumbridge ou Al Kharid.',
        'Cocina Lobster (deja de quemarse al 68 en cocina) y Swordfish (140 XP) en las cocinas de Lumbridge o Al Kharid.',
        { itemId: 'swordfish', locId: 'lumbridge' }
      ),
      mk(
        '74–99',
        'Swordfish (45), Sharks (80) & Anchovy Pizzas',
        'Swordfish (45), Shark (80) e Anchovy pizza',
        'Swordfish (45), Shark (80) y Anchovy pizza',
        210,
        'Sharks yield 210 XP each and serve as top-tier PvM boss food for TzTok-Jad and God Wars Dungeon.',
        'Shark rende 210 XP cada e é comida de elite para chefes como TzTok-Jad e God Wars Dungeon.',
        'Shark otorga 210 XP cada uno y es comida de élite para jefes como TzTok-Jad y God Wars Dungeon.',
        { itemId: 'shark', locId: 'lumbridge' }
      ),
    ],
    woodcutting: [
      mk(
        '1–15',
        'Regular Trees',
        'Árvores comuns (Tree)',
        'Árboles normales (Tree)',
        25,
        'Chop normal trees around Lumbridge Castle and Draynor with a Bronze/Steel Axe.',
        'Corte árvores comuns ao redor de Lumbridge Castle e Draynor com Bronze axe ou Steel axe.',
        'Tala árboles normales alrededor de Lumbridge Castle y Draynor con Bronze axe o Steel axe.',
        { itemId: 'logs', locId: 'lumbridge' }
      ),
      mk(
        '15–30',
        'Oak Trees',
        'Oak Trees',
        'Oak Trees',
        37.5,
        'Chop Oak Trees east of Draynor Bank or behind Lumbridge Castle; upgrade to Mithril Axe at 21.',
        'Corte Oak Trees a leste do Banco de Draynor ou atrás de Lumbridge Castle; evolua para Mithril axe no 21.',
        'Tala Oak Trees al este del Banco de Draynor o detrás de Lumbridge Castle; mejora a Mithril axe al 21.',
        { itemId: 'oak_logs', locId: 'draynor' }
      ),
      mk(
        '30–60',
        'Willow Trees (Draynor Pond)',
        'Willow Trees (Lago de Draynor)',
        'Willow Trees (Estanque de Draynor)',
        67.5,
        'Draynor Village Willows sit steps from the Bank — fastest Woodcutting XP from 30 all the way to 99! Upgrade to Rune Axe at 41.',
        'As Willow Trees de Draynor Village ficam a passos do Banco — XP mais rápido de Corte de Lenha do 30 até o 99! Use Rune axe no 41.',
        'Los Willow Trees de Draynor Village están a pasos del Banco — ¡la XP más rápida de Tala del 30 al 99! Mejora a Rune axe al 41.',
        { itemId: 'willow_logs', locId: 'draynor' }
      ),
      mk(
        '60–99',
        'Yew Trees (Edgeville / Varrock) or Willows',
        'Yew Trees (Edgeville / Varrock) ou Willows',
        'Yew Trees (Edgeville / Varrock) o Willows',
        175,
        'Chop Yew Trees beside Edgeville Bank or Varrock Palace for strong profit, or stay at Willows for peak XP/hr.',
        'Corte Yew Trees ao lado do Banco de Edgeville ou Varrock Palace para ótimo lucro, ou fique nos Willows para XP/h máximo.',
        'Tala Yew Trees junto a Edgeville Bank o Varrock Palace para buena ganancia, o sigue en Willows para máxima XP/h.',
        { itemId: 'yew_logs', locId: 'edgeville' }
      ),
    ],
    fletching: [
      mk(
        '1–20',
        'Shortbows (5) & Oak Shortbows (20)',
        'Shortbow (5) e Oak shortbow (20)',
        'Shortbow (5) y Oak shortbow (20)',
        16.5,
        'Pick Flax, spin Bow Strings (10 Crafting), and carve Logs with a Knife into unstrung bows.',
        'Colha Flax, fie Bow string (10 Artesanato) e entalhe Logs com uma Knife em arcos sem corda.',
        'Recoge Flax, hila Bow string (10 Artesanía) y talla Logs con una Knife en arcos sin cuerda.',
        { itemId: 'oak_shortbow', locId: 'lumbridge' }
      ),
      mk(
        '20–50',
        'Willow (35) & Maple Shortbows (50)',
        'Willow shortbow (35) e Maple shortbow (50)',
        'Willow shortbow (35) y Maple shortbow (50)',
        50,
        'Carve Willow and Maple logs into bows and string them for steady XP and alchable value.',
        'Entalhe Willow logs e Maple logs em arcos e encordoe-os para XP constante e valor para Alquimia.',
        'Talla Willow logs y Maple logs en arcos y ponles cuerda para XP constante y valor de Alquimia.',
        { itemId: 'maple_shortbow', locId: 'draynor' }
      ),
      mk(
        '50–80',
        'Yew Shortbows (65) & Yew Longbows (70)',
        'Yew shortbow (65) e Yew longbow (70)',
        'Yew shortbow (65) y Yew longbow (70)',
        75,
        'Yew Longbows alch profitably with High Level Alchemy, funding both Magic and Fletching!',
        'Yew longbow gera ótimo retorno com High Level Alchemy, financiando tanto Magia quanto Arco e Flecha!',
        '¡Yew longbow da excelente retorno con High Level Alchemy, financiando tanto Magia como Arquería!',
        { itemId: 'yew_longbow', locId: 'edgeville' }
      ),
      mk(
        '80–99',
        'Magic Shortbows (80) & Magic Longbows (85)',
        'Magic shortbow (80) e Magic longbow (85)',
        'Magic shortbow (80) y Magic longbow (85)',
        91.5,
        'Top-tier Fletching XP and strong High Alchemy profit per strung Magic Longbow.',
        'XP de topo em Arco e Flecha e excelente lucro de High Level Alchemy por cada Magic longbow pronto.',
        'XP de élite en Arquería y gran ganancia con High Level Alchemy por cada Magic longbow terminado.',
        { itemId: 'magic_longbow', locId: 'grand_exchange' }
      ),
    ],
    fishing: [
      mk(
        '1–20',
        'Net Fishing Shrimps (1) & Anchovies (15)',
        'Pesca com Rede: Raw shrimps (1) e Raw anchovies (15)',
        'Pesca con Red: Raw shrimps (1) y Raw anchovies (15)',
        10,
        'Start at Lumbridge Swamp or Draynor Village coast with a Small Fishing Net.',
        'Comece em Lumbridge Swamp ou na costa de Draynor Village com uma Small fishing net.',
        'Comienza en Lumbridge Swamp o en la costa de Draynor Village con una Small fishing net.',
        { itemId: 'raw_shrimps', locId: 'draynor' }
      ),
      mk(
        '20–40',
        'Fly Fishing Trout (20) & Salmon (30)',
        'Pesca com Mosca: Raw trout (20) e Raw salmon (30)',
        'Pesca con Mosca: Raw trout (20) y Raw salmon (30)',
        70,
        'Buy a Fly Fishing Rod and Feathers from Gerrant in Port Sarim and fish along River Lum at Barbarian Village!',
        'Compre Fly fishing rod e Feather com Gerrant em Port Sarim e pesque no River Lum em Barbarian Village!',
        '¡Compra Fly fishing rod y Feather a Gerrant en Port Sarim y pesca en River Lum en Barbarian Village!',
        { itemId: 'raw_salmon', locId: 'barbarian_village' }
      ),
      mk(
        '40–76',
        'Cage Lobsters (40) & Harpoon Swordfish (50)',
        'Armadilha de Raw lobster (40) e Arpão de Raw swordfish (50)',
        'Jaula de Raw lobster (40) y Arpón de Raw swordfish (50)',
        100,
        'Fish on Karamja Musa Point Pier for profit/food, or stay at Barbarian Village Fly Fishing for fastest XP/hr.',
        'Pesque no píer de Musa Point em Karamja por lucro e comida, ou fique na Pesca com Mosca em Barbarian Village para máxima XP/h.',
        'Pesca en el muelle de Musa Point en Karamja por ganancia y comida, o sigue en Barbarian Village para máxima XP/h.',
        { itemId: 'raw_lobster', locId: 'karamja' }
      ),
      mk(
        '76–99',
        'Harpoon Sharks (76) or Fly Fishing',
        'Arpão de Raw shark (76) ou Pesca com Mosca',
        'Arpón de Raw shark (76) o Pesca con Mosca',
        110,
        'Catch Raw Sharks on Karamja Pier for endgame food (20 HP) or keep Fly Fishing Trout/Salmon to 99.',
        'Pesque Raw shark no píer de Karamja para comida de endgame (20 HP) ou continue pescando Trout/Salmon até o 99.',
        'Pesca Raw shark en el muelle de Karamja para comida endgame (20 HP) o sigue pescando Trout/Salmon hasta el 99.',
        { itemId: 'raw_shark', locId: 'karamja' }
      ),
    ],
    firemaking: [
      mk(
        '1–15',
        'Normal Logs',
        'Logs comuns',
        'Logs normales',
        40,
        'Use a Tinderbox on Normal Logs in long open lines outside Lumbridge or Varrock West Bank.',
        'Use uma Tinderbox em Logs em longas linhas abertas fora de Lumbridge ou do Varrock West Bank.',
        'Usa una Tinderbox en Logs formando líneas abiertas afuera de Lumbridge o Varrock West Bank.',
        { itemId: 'logs', locId: 'lumbridge' }
      ),
      mk(
        '15–30',
        'Oak Logs',
        'Oak logs',
        'Oak logs',
        60,
        'Burn Oak Logs east of Varrock or Draynor for 50% more XP per log.',
        'Queime Oak logs a leste de Varrock ou Draynor para 50% mais XP por tora.',
        'Quema Oak logs al este de Varrock o Draynor para 50% más de XP por tronco.',
        { itemId: 'oak_logs', locId: 'draynor' }
      ),
      mk(
        '30–45',
        'Willow Logs',
        'Willow logs',
        'Willow logs',
        90,
        'Cheap and plentiful from Draynor Willows or Grand Exchange.',
        'Baratas e abundantes nas Willow Trees de Draynor ou na Grand Exchange.',
        'Baratas y abundantes en los Willow Trees de Draynor o en Grand Exchange.',
        { itemId: 'willow_logs', locId: 'draynor' }
      ),
      mk(
        '45–60',
        'Maple Logs',
        'Maple logs',
        'Maple logs',
        135,
        'Great cost-to-XP ratio along the Varrock West straightaway.',
        'Excelente custo-benefício de XP ao longo da reta oeste de Varrock.',
        'Excelente relación costo-XP a lo largo de la recta oeste de Varrock.',
        { itemId: 'maple_logs', locId: 'varrock' }
      ),
      mk(
        '60–99',
        'Yew Logs',
        'Yew logs',
        'Yew logs',
        202.5,
        'Fastest Firemaking XP/hr all the way to 99!',
        'XP/h mais rápida de Arte do Fogo direto até o Nível 99!',
        '¡La XP/h más rápida de Fuego directo hasta el Nivel 99!',
        { itemId: 'yew_logs', locId: 'grand_exchange' }
      ),
    ],
    crafting: [
      mk(
        '1–20',
        'Sheep Shearer, Wool & Leather Armour',
        'Sheep Shearer, Lã e Armadura de Couro',
        'Sheep Shearer, Lana y Armadura de Cuero',
        25,
        'Complete Sheep Shearer (150 XP) and Goblin Diplomacy (200 XP). Tan Cowhides with Ellis in Al Kharid and stitch Leather Gloves/Bodies.',
        'Conclua Sheep Shearer (150 XP) e Goblin Diplomacy (200 XP). Curta Cowhides com Ellis em Al Kharid e costure peças de couro.',
        'Completa Sheep Shearer (150 XP) y Goblin Diplomacy (200 XP). Curte Cowhides con Ellis en Al Kharid y cose piezas de cuero.',
        { itemId: 'leather_body', locId: 'al_kharid' }
      ),
      mk(
        '20–40',
        'Gold Rings, Sapphire Jewellery & Tiaras',
        'Gold ring, Joias de Sapphire e Tiaras',
        'Gold ring, Joyería de Sapphire y Tiaras',
        52.5,
        'Smelt Gold/Silver bars into Rings, Necklaces, Amulets, and Silver Tiaras at Al Kharid or Edgeville Furnace!',
        'Funda Gold bar e Silver bar em anéis, colares, amuletos e Silver tiara na Fornalha de Al Kharid ou Edgeville!',
        '¡Funde Gold bar y Silver bar en anillos, collares, amuletos y Silver tiara en el Horno de Al Kharid o Edgeville!',
        { itemId: 'sapphire_ring', locId: 'edgeville' }
      ),
      mk(
        '40–63',
        'Ruby & Diamond Jewellery + Cutting Gems',
        'Joias de Ruby e Diamond + Lapidação de Gemas',
        'Joyería de Ruby y Diamond + Tallado de Gemas',
        107.5,
        'Cut Rubies (34) and Diamonds (43) and cast Diamond Amulets/Rings at Edgeville Furnace.',
        'Lapide Ruby (34) e Diamond (43) e funda amuletos e anéis de Diamond na Fornalha de Edgeville.',
        'Talla Ruby (34) y Diamond (43) y moldea amuletos y anillos de Diamond en el Horno de Edgeville.',
        { itemId: 'diamond_amulet', locId: 'edgeville' }
      ),
      mk(
        '63–99',
        'Green, Blue & Black Dragonhide Bodies',
        "Green, Blue e Black D'hide Bodies",
        "Green, Blue y Black D'hide Bodies",
        186,
        'Tan Dragonhides with Ellis and stitch Green (63), Blue (71), and Black (84) Dragonhide Bodies for blazing Crafting XP!',
        'Curta Dragonhides com Ellis e costure Green (63), Blue (71) e Black (84) Dragonhide Bodies para XP altíssima de Artesanato!',
        '¡Curte Dragonhides con Ellis y cose Green (63), Blue (71) y Black (84) Dragonhide Bodies para XP rapidísima de Artesanía!',
        { itemId: 'green_dhide_body', locId: 'al_kharid' }
      ),
    ],
    smithing: [
      mk(
        '1–29',
        "The Knight's Sword Quest Skip!",
        "Salto com a missão The Knight's Sword!",
        "¡Salto con la misión The Knight's Sword!",
        12725,
        "Complete The Knight's Sword right at Level 1 Smithing to jump immediately to Level 29 Smithing with 12,725 XP!",
        "Conclua The Knight's Sword logo no Nível 1 de Metalurgia para saltar imediatamente ao Nível 29 com 12.725 XP!",
        "¡Completa The Knight's Sword en el Nivel 1 de Herrería para saltar de inmediato al Nivel 29 con 12.725 XP!",
        { itemId: 'blurite_sword', locId: 'falador' }
      ),
      mk(
        '29–40',
        'Iron & Steel Platebodies',
        'Iron platebody e Steel platebody',
        'Iron platebody y Steel platebody',
        187.5,
        'Smelt Steel Bars (25 Smithing) at Edgeville/Al Kharid Furnace and forge Steel Platebodies (39) at Varrock West Anvils.',
        'Funda Steel bar (25 Metalurgia) na Fornalha de Edgeville/Al Kharid e forje Steel platebody (39) nas Bigornas de Varrock Oeste.',
        'Funde Steel bar (25 Herrería) en el Horno de Edgeville/Al Kharid y forja Steel platebody (39) en los Yunques de Varrock Oeste.',
        { itemId: 'steel_platebody', locId: 'varrock' }
      ),
      mk(
        '40–50',
        'Mithril (40) & Adamantite (45) Platebodies',
        'Mithril (40) e Adamant platebody (45)',
        'Mithril (40) y Adamant platebody (45)',
        312.5,
        "Open OldRune's rebalanced F2P Smithing curve unlocks Mithril Platebody at 44 and Adamant Platebody at 49!",
        'A curva rebalanceada de Metalurgia do Open OldRune libera Mithril platebody no 44 e Adamant platebody no 49!',
        '¡La curva rebalanceada de Herrería en Open OldRune desbloquea Mithril platebody al 44 y Adamant platebody al 49!',
        { itemId: 'adamant_platebody', locId: 'varrock' }
      ),
      mk(
        '50–99',
        'Runite Bars (50), Rune Gear (50–63) & Dragonfire Shield (75)',
        'Runite bar (50), Equipamentos Rune (50–63) e Dragonfire shield (75)',
        'Runite bar (50), Equipo Rune (50–63) y Dragonfire shield (75)',
        375,
        'Smelt Runite Bars at Level 50 and forge full Rune Scimitars (54) through Rune Platebodies (63, 375 XP each) for huge profit & XP!',
        'Funda Runite bar no Nível 50 e forje de Rune scimitar (54) até Rune platebody (63, 375 XP cada) para enorme lucro e XP!',
        '¡Funde Runite bar al Nivel 50 y forja desde Rune scimitar (54) hasta Rune platebody (63, 375 XP cada una) para gran ganancia y XP!',
        { itemId: 'rune_platebody', locId: 'varrock' }
      ),
    ],
    mining: [
      mk(
        '1–15',
        "Doric's Quest + Copper & Tin",
        "Doric's Quest + Copper e Tin",
        "Doric's Quest + Copper y Tin",
        17.5,
        "Complete Doric's Quest (1,300 Mining XP -> Level 10!). Mine Copper & Tin in Lumbridge Swamp or Rimmington Mine.",
        "Conclua Doric's Quest (1.300 XP de Mineração -> Nível 10!). Minere Copper e Tin em Lumbridge Swamp ou Rimmington Mine.",
        "¡Completa Doric's Quest (1.300 XP de Minería -> Nivel 10!). Mina Copper y Tin en Lumbridge Swamp o Rimmington Mine.",
        { itemId: 'copper_ore', locId: 'port_sarim' }
      ),
      mk(
        '15–40',
        'Iron Ore & Barronite Deposits',
        'Iron ore e Barronite deposit',
        'Iron ore y Barronite deposit',
        35,
        "Power-mine Iron rocks at Varrock South-East, Al Kharid Chasm, or Rimmington Mine — fastest XP/hr! Upgrade Pickaxes at Nurmof's shop.",
        'Faça power-mining em rochas de Iron no sudeste de Varrock, mina de Al Kharid ou Rimmington Mine — melhor XP/h! Atualize picaretas na loja de Nurmof.',
        'Haz power-mining en rocas de Iron al sureste de Varrock, mina de Al Kharid o Rimmington Mine — ¡máxima XP/h! Mejora picos en la tienda de Nurmof.',
        { itemId: 'iron_ore', locId: 'al_kharid' }
      ),
      mk(
        '40–50',
        'Coal, Mithril (40) & Adamantite (45)',
        'Coal, Mithril (40) e Adamantite (45)',
        'Coal, Mithril (40) y Adamantite (45)',
        95,
        'Mine rich Coal, Mithril (Lv 40), and Adamantite (Lv 45) clusters inside the Dwarven Mine & Level-60 Mining Guild.',
        'Minere veios abundantes de Coal, Mithril (Nv 40) e Adamantite (Nv 45) na Dwarven Mine e na Mining Guild (Nv 60).',
        'Mina abundantes vetas de Coal, Mithril (Nv 40) y Adamantite (Nv 45) en Dwarven Mine y Mining Guild (Nv 60).',
        { itemId: 'adamantite_ore', locId: 'dwarven_mine' }
      ),
      mk(
        '50–99',
        'Runite Ore (Lv 50!) & Iron Power-Mining',
        'Runite ore (Nv 50!) e Power-Mining de Iron',
        'Runite ore (¡Nv 50!) y Power-Mining de Iron',
        125,
        'Runite Ore unlocks at Level 50 in Open OldRune! Mine Runite rocks in the Wilderness (or keep power-mining Iron / Mining Guild Coal+Mithril).',
        'Runite ore libera no Nível 50 no Open OldRune! Minere rochas de Runite na Wilderness (ou continue em Iron / Coal+Mithril na Mining Guild).',
        '¡Runite ore se desbloquea al Nivel 50 en Open OldRune! Mina rocas de Runite en Wilderness (o continúa con Iron / Coal+Mithril en Mining Guild).',
        { itemId: 'runite_ore', locId: 'wilderness' }
      ),
    ],
    herblore: [
      mk(
        '1–12',
        'Druidic Ritual + Attack Potions (3)',
        'Druidic Ritual + Attack potion (3)',
        'Druidic Ritual + Attack potion (3)',
        25,
        'Complete Druidic Ritual in Taverley (Kaqemeex -> Sanfew -> Cauldron of Thunder) to unlock Herblore with 250 XP!',
        'Conclua Druidic Ritual em Taverley (Kaqemeex -> Sanfew -> Cauldron of Thunder) para liberar Herbologia com 250 XP!',
        '¡Completa Druidic Ritual en Taverley (Kaqemeex -> Sanfew -> Cauldron of Thunder) para desbloquear Herboristería con 250 XP!',
        { itemId: 'attack_potion_4', locId: 'taverley' }
      ),
      mk(
        '12–38',
        'Strength (12), Energy (26) & Defence (30) Potions',
        'Strength (12), Energy (26) e Defence potion (30)',
        'Strength (12), Energy (26) y Defence potion (30)',
        67.5,
        'Farm Guam, Ranarr, and Irit herbs from Chaos Druids in Edgeville Dungeon or Taverley Dungeon.',
        'Colete ervas Guam, Ranarr e Irit de Chaos Druids em Edgeville Dungeon ou Taverley Dungeon.',
        'Consigue hierbas Guam, Ranarr e Irit de Chaos Druids en Edgeville Dungeon o Taverley Dungeon.',
        { itemId: 'strength_potion_4', locId: 'taverley_dungeon', npcId: 'chaos_druid' }
      ),
      mk(
        '38–69',
        'Prayer (38), Super Energy (52) & Super Strength (55)',
        'Prayer (38), Super energy (52) e Super strength (55)',
        'Prayer (38), Super energy (52) y Super strength (55)',
        125,
        'Prayer Potions (Ranarr Weed + Snape Grass) are essential for TzTok-Jad, Barrows, and God Wars Dungeon.',
        'Prayer potion (Ranarr weed + Snape grass) é essencial para TzTok-Jad, Barrows e God Wars Dungeon.',
        'Prayer potion (Ranarr weed + Snape grass) es esencial para TzTok-Jad, Barrows y God Wars Dungeon.',
        { itemId: 'prayer_potion_4', locId: 'taverley' }
      ),
      mk(
        '69–99',
        'Antifire Potions (69) & Saradomin Brews (81)',
        'Antifire potion (69) e Saradomin brew (81)',
        'Antifire potion (69) y Saradomin brew (81)',
        180,
        'Brew Antifire Potions for King Black Dragon and Saradomin Brews (180 XP) for endgame PvM survival!',
        'Prepare Antifire potion para King Black Dragon e Saradomin brew (180 XP) para sobrevivência no PvM final!',
        '¡Prepara Antifire potion para King Black Dragon y Saradomin brew (180 XP) para sobrevivir en el PvM final!',
        { itemId: 'saradomin_brew_4', locId: 'taverley' }
      ),
    ],
    agility: [
      mk(
        '1–10',
        'Lumbridge Agility Course',
        'Pista de Agilidade de Lumbridge',
        'Circuito de Agilidad de Lumbridge',
        35,
        'Run the beginner Lumbridge agility circuit to unlock faster Run Energy regeneration right away.',
        'Corra no circuito inicial de Agilidade em Lumbridge para acelerar imediatamente a regeneração de Energia de Corrida.',
        'Corre el circuito inicial de Agilidad en Lumbridge para acelerar al instante la regeneración de Energía de Carrera.',
        { itemId: 'leather_boots', locId: 'lumbridge' }
      ),
      mk(
        '10–99',
        'Draynor Village Rooftop Course',
        'Pista nos Telhados de Draynor Village',
        'Circuito de Tejados de Draynor Village',
        79,
        'Train across all 6 obstacles of the Draynor Rooftop Course for Marks of Grace and lap bonuses (zero fail rate from Level 30 onward!).',
        'Treine nos 6 obstáculos dos telhados de Draynor para ganhar Mark of grace e bônus de volta (zero falhas a partir do Nível 30!).',
        '¡Entrena en los 6 obstáculos de los tejados de Draynor para ganar Mark of grace y bonos de vuelta (cero fallos desde el Nivel 30!).',
        { itemId: 'mark_of_grace', locId: 'draynor' }
      ),
    ],
    thieving: [
      mk(
        '1–5',
        'Pickpocket Men & Women',
        'Furtar Men e Women',
        'Robar a Men y Women',
        8,
        'Pickpocket citizens around Lumbridge Castle Courtyard and Varrock Square.',
        'Furte cidadãos ao redor do pátio de Lumbridge Castle e Varrock Square.',
        'Roba a ciudadanos alrededor del patio de Lumbridge Castle y Varrock Square.',
        { itemId: 'coins', locId: 'lumbridge', npcId: 'man' }
      ),
      mk(
        '5–20',
        'Varrock Tea Stall & Bakery Stall',
        'Barraca de Chá de Varrock e Padaria',
        'Puesto de Té de Varrock y Panadería',
        16,
        'Zero stun damage and rapid respawns! Steal Cups of Tea in Varrock East or free food from Bakery Stalls.',
        'Zero dano de atordoamento e reposição rápida! Furte Cup of tea no leste de Varrock ou comida grátis nas barracas de padaria.',
        '¡Cero daño de aturdimiento y reaparición rápida! Roba Cup of tea al este de Varrock o comida gratis en puestos de panadería.',
        { itemId: 'cup_of_tea', locId: 'varrock' }
      ),
      mk(
        '20–40',
        'Al Kharid Silk Stall (20) & Warriors (25)',
        'Barraca de Seda de Al Kharid (20) e Warriors (25)',
        'Puesto de Seda de Al Kharid (20) y Warriors (25)',
        24,
        'Steal Silk from the Al Kharid Bazaar for reliable XP and coins, or pickpocket Al-Kharid Warriors at Level 25.',
        'Furte Silk no bazar de Al Kharid para XP constante e moedas, ou furte Al-Kharid Warriors no Nível 25.',
        'Roba Silk en el bazar de Al Kharid para XP constante y monedas, o roba a Al-Kharid Warriors en el Nivel 25.',
        { itemId: 'silk', locId: 'al_kharid' }
      ),
      mk(
        '40–99',
        'Pickpocket Guards',
        'Furtar Guards',
        'Robar a Guards',
        46.8,
        'Pickpocket Varrock and Falador Guards for 46.8 XP and 30 coins per success — bring cheap food for stun hits.',
        'Furte Guards em Varrock e Falador para 46,8 XP e 30 moedas por acerto — leve comida barata para os golpes de atordoamento.',
        'Roba a Guards en Varrock y Falador para 46,8 XP y 30 monedas por éxito — lleva comida barata para el daño de aturdimiento.',
        { itemId: 'coins', locId: 'varrock', npcId: 'guard' }
      ),
    ],
    runecrafting: [
      mk(
        '1–14',
        'Rune Mysteries + Air (1), Mind (2) & Water (5) Altars',
        'Rune Mysteries + Altares Air (1), Mind (2) e Water (5)',
        'Rune Mysteries + Altares Air (1), Mind (2) y Water (5)',
        5.5,
        'Complete Rune Mysteries first, then ask Aubury or Sedridor to teleport you to the Rune Essence Mine.',
        'Conclua Rune Mysteries primeiro e peça a Aubury ou Archmage Sedridor para teleportar você à Rune Essence Mine.',
        'Completa Rune Mysteries primero y pide a Aubury o Archmage Sedridor que te teletransporte a Rune Essence Mine.',
        { itemId: 'air_rune', locId: 'air_altar' }
      ),
      mk(
        '14–20',
        'Fire Altar (Al Kharid Duel Arena)',
        'Fire Altar (Al Kharid Duel Arena)',
        'Fire Altar (Al Kharid Duel Arena)',
        7,
        'Fastest elemental Runecrafting loop — run north from Al Kharid Bank to the Fire Mysterious Ruins!',
        'Rota mais rápida de Criação de Runas elemental — corra ao norte do Banco de Al Kharid até as Fire Mysterious Ruins!',
        '¡La ruta más rápida de Creación de Runas elemental — corre al norte desde Al Kharid Bank hasta las Fire Mysterious Ruins!',
        { itemId: 'fire_rune', locId: 'fire_altar' }
      ),
      mk(
        '20–99',
        'Body Altar (20) & Elemental Tiara Infusion',
        'Body Altar (20) e Infusão de Tiaras Elementais',
        'Body Altar (20) e Infusión de Tiaras Elementales',
        7.5,
        'Craft Body Runes (7.5 XP/ess) west of Barbarian Village or infuse Silver Tiaras + Talismans for 25–37.5 XP each!',
        'Crie Body rune (7,5 XP/essência) a oeste de Barbarian Village ou infunda Silver tiara + Talismãs por 25–37,5 XP cada!',
        '¡Crea Body rune (7,5 XP/esencia) al oeste de Barbarian Village o infunde Silver tiara + Talismanes por 25–37,5 XP cada una!',
        { itemId: 'body_rune', locId: 'body_altar' }
      ),
    ],
    slayer: [
      mk(
        '1–50',
        'Early Vannaka Tasks (Edgeville Dungeon)',
        'Tarefas iniciais de Vannaka (Edgeville Dungeon)',
        'Tareas iniciales de Vannaka (Edgeville Dungeon)',
        35,
        'Speak with Slayer Master Vannaka in Edgeville Dungeon to get your Enchanted Gem and start banking Slayer Points.',
        'Fale com o mestre de Extermínio Vannaka em Edgeville Dungeon para obter sua Enchanted gem e começar a acumular Pontos de Extermínio.',
        'Habla con el maestro de Exterminio Vannaka en Edgeville Dungeon para obtener tu Enchanted gem y acumular Puntos de Exterminio.',
        { itemId: 'enchanted_gem', locId: 'edgeville_dungeon', npcId: 'vannaka' }
      ),
      mk(
        '50–75',
        'Unlock Black Mask & Slayer Helmet',
        'Desbloquear Black mask e Slayer helmet',
        'Desbloquear Black mask y Slayer helmet',
        105,
        'Spend 50 Slayer Points at Vannaka for the Slayer Helmet (+15% accuracy & damage on task!) while hunting Moss Giants, Lesser Demons, and Blue Dragons.',
        'Gaste 50 Pontos de Extermínio em Vannaka pelo Slayer helmet (+15% precisão e dano em tarefa!) caçando Moss Giants, Lesser Demons e Blue Dragons.',
        'Gasta 50 Puntos de Exterminio con Vannaka por el Slayer helmet (+15% precisión y daño en tarea) cazando Moss Giants, Lesser Demons y Blue Dragons.',
        { itemId: 'slayer_helmet', locId: 'edgeville_dungeon', npcId: 'vannaka' }
      ),
      mk(
        '75–85',
        'Gargoyles (Morytania Slayer Tower)',
        'Gargoyles (Morytania Slayer Tower)',
        'Gargoyles (Morytania Slayer Tower)',
        105,
        'Unlock Gargoyles at 75 Slayer for Granite Maul, Rune Boots, Dark Bow, and generous coin drops.',
        'Libere Gargoyles no Nível 75 de Extermínio para Granite maul, Rune boots, Dark bow e ótimos drops de moedas.',
        'Desbloquea Gargoyles en el Nivel 75 de Exterminio para Granite maul, Rune boots, Dark bow y generosas monedas.',
        { itemId: 'granite_maul', locId: 'slayer_tower', npcId: 'gargoyle' }
      ),
      mk(
        '85–99',
        'Abyssal Demons (Morytania Slayer Tower)',
        'Abyssal Demons (Morytania Slayer Tower)',
        'Abyssal Demons (Morytania Slayer Tower)',
        150,
        'Unlock Abyssal Demons at 85 Slayer to farm Abyssal Whips, Dragon Claws, and top Slayer XP to 99!',
        'Libere Abyssal Demons no Nível 85 de Extermínio para obter Abyssal whip, Dragon claws e a melhor XP de Extermínio até o 99!',
        '¡Desbloquea Abyssal Demons al Nivel 85 de Exterminio para conseguir Abyssal whip, Dragon claws y la mejor XP de Exterminio hasta el 99!',
        { itemId: 'abyssal_whip', locId: 'slayer_tower', npcId: 'abyssal_demon' }
      ),
    ],
  };
}

// ============================================================================
// 4. TRILINGUAL CATEGORIZED SKILL GUIDES (ALL 20 Playable + 3 Planned Skills)
// ============================================================================

interface SkillGuideEntry {
  lvl: number;
  itemId: string;
  label: string;
  labelPt?: string;
  labelEs?: string;
  sub?: string;
  subPt?: string;
  subEs?: string;
}
interface SkillGuideCat {
  name: string;
  namePt: string;
  nameEs: string;
  entries: SkillGuideEntry[];
}
interface SkillGuideSpec {
  summary: string;
  summaryPt: string;
  summaryEs: string;
  tips: string;
  tipsPt: string;
  tipsEs: string;
  categories: SkillGuideCat[];
}

function buildSkillGuides(): Record<string, SkillGuideSpec> {
  const cookingEntries: SkillGuideEntry[] = COOKING_RECIPES.map((r) => {
    const cooked = ITEMS_BY_ID[r.cookedItemId]?.name ?? r.cookedItemId;
    const raw = ITEMS_BY_ID[r.rawItemId]?.name ?? r.rawItemId;
    return {
      lvl: r.reqLevel,
      itemId: r.cookedItemId,
      label: `${cooked} (${r.xp} XP)`,
      sub: `Raw: ${raw} · Stop burn Lvl ${r.noBurnRange}`,
      subPt: `Cru: ${raw} · Para de queimar no Nv ${r.noBurnRange}`,
      subEs: `Crudo: ${raw} · Deja de quemarse al Nv ${r.noBurnRange}`,
    };
  }).sort((a, b) => a.lvl - b.lvl);

  const smeltingEntries: SkillGuideEntry[] = SMELTING_RECIPES.map((r) => ({
    lvl: r.reqLevel,
    itemId: r.barItemId,
    label: `${ITEMS_BY_ID[r.barItemId]?.name ?? r.barItemId} (${r.xp} XP)`,
    sub: r.inputs.map((i) => `${i.qty}x ${ITEMS_BY_ID[i.itemId]?.name ?? i.itemId}`).join(' + '),
  })).sort((a, b) => a.lvl - b.lvl);

  const smithingTiers: SkillGuideEntry[] = [
    {
      lvl: 1,
      itemId: 'bronze_platebody',
      label: 'Bronze Gear (Lvl 1–18, 12.5 XP/bar)',
      labelPt: 'Equipamento Bronze (Nv 1–18, 12,5 XP/barra)',
      labelEs: 'Equipo Bronze (Nv 1–18, 12,5 XP/barra)',
      sub: `${SMITHING_RECIPES.filter((r) => r.barItemId === 'bronze_bar').length} forgeable pieces`,
      subPt: `${SMITHING_RECIPES.filter((r) => r.barItemId === 'bronze_bar').length} peças forjáveis`,
      subEs: `${SMITHING_RECIPES.filter((r) => r.barItemId === 'bronze_bar').length} piezas forjables`,
    },
    {
      lvl: 15,
      itemId: 'iron_platebody',
      label: 'Iron Gear (Lvl 15–33, 25 XP/bar)',
      labelPt: 'Equipamento Iron (Nv 15–33, 25 XP/barra)',
      labelEs: 'Equipo Iron (Nv 15–33, 25 XP/barra)',
      sub: `${SMITHING_RECIPES.filter((r) => r.barItemId === 'iron_bar').length} forgeable pieces`,
      subPt: `${SMITHING_RECIPES.filter((r) => r.barItemId === 'iron_bar').length} peças forjáveis`,
      subEs: `${SMITHING_RECIPES.filter((r) => r.barItemId === 'iron_bar').length} piezas forjables`,
    },
    {
      lvl: 25,
      itemId: 'steel_platebody',
      label: 'Steel Gear (Lvl 25–39, 37.5 XP/bar)',
      labelPt: 'Equipamento Steel (Nv 25–39, 37,5 XP/barra)',
      labelEs: 'Equipo Steel (Nv 25–39, 37,5 XP/barra)',
      sub: `${SMITHING_RECIPES.filter((r) => r.barItemId === 'steel_bar').length} forgeable pieces`,
      subPt: `${SMITHING_RECIPES.filter((r) => r.barItemId === 'steel_bar').length} peças forjáveis`,
      subEs: `${SMITHING_RECIPES.filter((r) => r.barItemId === 'steel_bar').length} piezas forjables`,
    },
    {
      lvl: 35,
      itemId: 'mithril_platebody',
      label: 'Mithril Gear (Lvl 35–44, 50 XP/bar)',
      labelPt: 'Equipamento Mithril (Nv 35–44, 50 XP/barra)',
      labelEs: 'Equipo Mithril (Nv 35–44, 50 XP/barra)',
      sub: `${SMITHING_RECIPES.filter((r) => r.barItemId === 'mithril_bar').length} forgeable pieces`,
      subPt: `${SMITHING_RECIPES.filter((r) => r.barItemId === 'mithril_bar').length} peças forjáveis`,
      subEs: `${SMITHING_RECIPES.filter((r) => r.barItemId === 'mithril_bar').length} piezas forjables`,
    },
    {
      lvl: 42,
      itemId: 'adamant_platebody',
      label: 'Adamant Gear (Lvl 42–49, 62.5 XP/bar)',
      labelPt: 'Equipamento Adamant (Nv 42–49, 62,5 XP/barra)',
      labelEs: 'Equipo Adamant (Nv 42–49, 62,5 XP/barra)',
      sub: `${SMITHING_RECIPES.filter((r) => r.barItemId === 'adamantite_bar').length} forgeable pieces`,
      subPt: `${SMITHING_RECIPES.filter((r) => r.barItemId === 'adamantite_bar').length} peças forjáveis`,
      subEs: `${SMITHING_RECIPES.filter((r) => r.barItemId === 'adamantite_bar').length} piezas forjables`,
    },
    {
      lvl: 50,
      itemId: 'rune_platebody',
      label: 'Rune Gear (Lvl 50–63, 75 XP/bar)',
      labelPt: 'Equipamento Rune (Nv 50–63, 75 XP/barra)',
      labelEs: 'Equipo Rune (Nv 50–63, 75 XP/barra)',
      sub: `${SMITHING_RECIPES.filter((r) => r.barItemId === 'runite_bar').length} forgeable pieces`,
      subPt: `${SMITHING_RECIPES.filter((r) => r.barItemId === 'runite_bar').length} peças forjáveis`,
      subEs: `${SMITHING_RECIPES.filter((r) => r.barItemId === 'runite_bar').length} piezas forjables`,
    },
  ];

  const miningEntries: SkillGuideEntry[] = Object.values(MINING_ROCKS)
    .map((m) => {
      const ore = ITEMS_BY_ID[m.oreItemId]?.name ?? m.oreItemId;
      return {
        lvl: m.reqLevel,
        itemId: m.oreItemId,
        label: `${m.name} (${m.xp} XP)`,
        sub: `Yields ${ore}`,
        subPt: `Fornece ${ore}`,
        subEs: `Otorga ${ore}`,
      };
    })
    .sort((a, b) => a.lvl - b.lvl);

  const wcEntries: SkillGuideEntry[] = Object.values(WOODCUTTING_TREES)
    .map((t) => {
      const log = ITEMS_BY_ID[t.logItemId]?.name ?? t.logItemId;
      return {
        lvl: t.reqLevel,
        itemId: t.logItemId,
        label: `${t.name} (${t.xp} XP)`,
        sub: `Yields ${log}`,
        subPt: `Fornece ${log}`,
        subEs: `Otorga ${log}`,
      };
    })
    .sort((a, b) => a.lvl - b.lvl);

  const fishSeen = new Set<string>();
  const fishingEntries: SkillGuideEntry[] = [];
  for (const m of Object.values(FISHING_METHODS)) {
    for (const c of m.catches) {
      const k = `${m.action}_${c.itemId}`;
      if (fishSeen.has(k)) continue;
      fishSeen.add(k);
      const tool = ITEMS_BY_ID[m.toolItemId]?.name ?? m.toolItemId;
      const bait = m.baitItemId ? ` + ${ITEMS_BY_ID[m.baitItemId]?.name ?? m.baitItemId}` : '';
      fishingEntries.push({
        lvl: c.reqLevel,
        itemId: c.itemId,
        label: `${ITEMS_BY_ID[c.itemId]?.name ?? c.itemId} (${c.xp} XP)`,
        sub: `Method: ${m.action} · Tool: ${tool}${bait}`,
        subPt: `Método: ${m.action} · Ferramenta: ${tool}${bait}`,
        subEs: `Método: ${m.action} · Herramienta: ${tool}${bait}`,
      });
    }
  }
  fishingEntries.sort((a, b) => a.lvl - b.lvl);

  const craftingEntries: SkillGuideEntry[] = CRAFTING_RECIPES.map((c) => {
    const inp = `${ITEMS_BY_ID[c.inputItemId]?.name ?? c.inputItemId}${c.secondaryItemId ? ` + ${ITEMS_BY_ID[c.secondaryItemId]?.name ?? c.secondaryItemId}` : ''}`;
    return {
      lvl: c.reqLevel,
      itemId: c.outputItemId,
      label: `${ITEMS_BY_ID[c.outputItemId]?.name ?? c.outputItemId} (${c.xp} XP)`,
      sub: `Input: ${inp}`,
      subPt: `Material: ${inp}`,
      subEs: `Material: ${inp}`,
    };
  }).sort((a, b) => a.lvl - b.lvl);

  const fletchingEntries: SkillGuideEntry[] = (WAVE6_FLETCHING_RECIPES ?? []).map((f) => ({
    lvl: f.reqLevel,
    itemId: f.outputItemId,
    label: `${ITEMS_BY_ID[f.outputItemId]?.name ?? f.outputItemId} (${f.xp} XP)`,
    sub: `${ITEMS_BY_ID[f.inputItemId]?.name ?? f.inputItemId}${f.secondaryItemId ? ` + ${ITEMS_BY_ID[f.secondaryItemId]?.name ?? f.secondaryItemId}` : ''}`,
  })).sort((a, b) => a.lvl - b.lvl);

  const extraHerbloreGuide = [
    { outputId: 'strength_potion_4', herbId: 'guam_leaf', secondaryId: 'limpwurt_root', reqLevel: 12, xp: 50, label: 'Strength potion(4)' },
    { outputId: 'energy_potion_4', herbId: 'guam_leaf', secondaryId: 'chocolate_dust', reqLevel: 26, xp: 67.5, label: 'Energy potion(4)' },
    { outputId: 'defence_potion_4', herbId: 'ranarr_weed', secondaryId: 'white_berries', reqLevel: 30, xp: 75, label: 'Defence potion(4)' },
    { outputId: 'super_energy_4', herbId: 'irit_leaf', secondaryId: 'chocolate_dust', reqLevel: 52, xp: 117.5, label: 'Super energy(4)' },
    { outputId: 'antifire_potion_4', herbId: 'lantadyme', secondaryId: 'dragon_scale_dust', reqLevel: 69, xp: 157.5, label: 'Antifire potion(4)' },
    { outputId: 'saradomin_brew_4', herbId: 'cadantine', secondaryId: 'birds_nest', reqLevel: 81, xp: 180, label: 'Saradomin brew(4)' },
  ];
  const seenHerbloreGuide = new Set<string>();
  const herbloreEntries: SkillGuideEntry[] = [...(WAVE6_HERBLORE_RECIPES ?? []), ...extraHerbloreGuide]
    .filter((h) => {
      if (seenHerbloreGuide.has(h.outputId)) return false;
      seenHerbloreGuide.add(h.outputId);
      return true;
    })
    .map((h) => ({
      lvl: h.reqLevel,
      itemId: h.outputId,
      label: `${ITEMS_BY_ID[h.outputId]?.name ?? h.label} (${h.xp} XP)`,
      sub: `${ITEMS_BY_ID[h.herbId]?.name ?? h.herbId} + ${ITEMS_BY_ID[h.secondaryId]?.name ?? h.secondaryId}`,
    }))
    .sort((a, b) => a.lvl - b.lvl);

  const rcEntries: SkillGuideEntry[] = Object.values(RUNECRAFT_ALTARS)
    .map((a) => {
      const tal = ITEMS_BY_ID[a.talismanId]?.name ?? a.talismanId;
      const tiara = a.tiaraId ? ITEMS_BY_ID[a.tiaraId]?.name ?? a.tiaraId : '';
      return {
        lvl: a.reqLevel,
        itemId: a.runeId,
        label: `${a.name} (${a.xpPerEssence} XP/essence)`,
        labelPt: `${a.name} (${a.xpPerEssence} XP/essência)`,
        labelEs: `${a.name} (${a.xpPerEssence} XP/esencia)`,
        sub: `Requires ${tal}${tiara ? ` or ${tiara}` : ''}`,
        subPt: `Requer ${tal}${tiara ? ` ou ${tiara}` : ''}`,
        subEs: `Requiere ${tal}${tiara ? ` o ${tiara}` : ''}`,
      };
    })
    .sort((a, b) => a.lvl - b.lvl);

  return {
    attack: {
      summary: 'Determines melee accuracy and which tiers of melee weapons you can wield — from Bronze to Rune, Dragon, Abyssal Whip, and Godswords.',
      summaryPt: 'Determina sua precisão corpo a corpo e quais categorias de armas pode empunhar — de Bronze até Rune, Dragon, Abyssal whip e Godswords.',
      summaryEs: 'Determina tu precisión cuerpo a cuerpo y qué niveles de armas puedes empuñar — desde Bronze hasta Rune, Dragon, Abyssal whip y Godswords.',
      tips: 'Train on Cows, Al Kharid Warriors, Hill Giants, and Flesh Crawlers. Switch to Accurate style in the Combat tab for 4 Attack XP per damage dealt.',
      tipsPt: 'Treine em Cows, Al-Kharid Warriors, Hill Giants e Flesh Crawlers. Use o estilo Preciso na aba Combate para 4 XP de Ataque por dano causado.',
      tipsEs: 'Entrena con Cows, Al-Kharid Warriors, Hill Giants y Flesh Crawlers. Cambia al estilo Preciso en la pestaña Combate para 4 XP de Ataque por daño.',
      categories: [
        {
          name: 'Melee Weapons',
          namePt: 'Armas Corpo a Corpo',
          nameEs: 'Armas Cuerpo a Cuerpo',
          entries: [
            { lvl: 1, itemId: 'bronze_scimitar', label: 'Bronze & Iron Weapons', labelPt: 'Armas Bronze e Iron', labelEs: 'Armas Bronze e Iron', sub: 'Daggers, Swords, Scimitars, Maces, Battleaxes, 2h', subPt: 'Adagas, Espadas, Cimitarras, Maças, Machados, 2M', subEs: 'Dagas, Espadas, Cimitarras, Mazas, Hachas, 2M' },
            { lvl: 5, itemId: 'steel_scimitar', label: 'Steel Weapons', labelPt: 'Armas Steel', labelEs: 'Armas Steel' },
            { lvl: 10, itemId: 'black_scimitar', label: 'Black Weapons', labelPt: 'Armas Black', labelEs: 'Armas Black' },
            { lvl: 20, itemId: 'mithril_scimitar', label: 'Mithril Weapons', labelPt: 'Armas Mithril', labelEs: 'Armas Mithril' },
            { lvl: 30, itemId: 'adamant_scimitar', label: 'Adamant Weapons', labelPt: 'Armas Adamant', labelEs: 'Armas Adamant' },
            { lvl: 40, itemId: 'rune_scimitar', label: 'Rune Weapons & Hill Giant Club', labelPt: 'Armas Rune e Hill giant club', labelEs: 'Armas Rune y Hill giant club', sub: 'Best-in-slot classic F2P melee weapons', subPt: 'Melhores armas corpo a corpo clássicas F2P', subEs: 'Mejores armas cuerpo a cuerpo clásicas F2P' },
            { lvl: 60, itemId: 'dragon_scimitar', label: 'Dragon Weapons (Scimitar, DDS, Longsword, Claws)', labelPt: 'Armas Dragon (Scimitar, DDS, Longsword, Claws)', labelEs: 'Armas Dragon (Scimitar, DDS, Longsword, Claws)', sub: 'Unlocked via Zanaris Market & Endgame Bosses', subPt: 'Liberadas no Zanaris Dragon Market e Chefes Finais', subEs: 'Desbloqueadas en Zanaris Dragon Market y Jefes Finales' },
            { lvl: 70, itemId: 'abyssal_whip', label: 'Abyssal Whip & Barrows Weapons', labelPt: 'Abyssal whip e Armas Barrows', labelEs: 'Abyssal whip y Armas Barrows', sub: 'Dropped by Abyssal Demons & Barrows Brothers', subPt: 'Dropadas por Abyssal Demons e Barrows Brothers', subEs: 'Soltadas por Abyssal Demons y Barrows Brothers' },
            { lvl: 75, itemId: 'armadyl_godsword', label: 'Godswords (Armadyl, Bandos, Saradomin, Zamorak)', labelPt: 'Godswords (Armadyl, Bandos, Saradomin, Zamorak)', labelEs: 'Godswords (Armadyl, Bandos, Saradomin, Zamorak)', sub: 'Forged from God Wars Dungeon drops', subPt: 'Forjadas com drops da God Wars Dungeon', subEs: 'Forjadas con botín de God Wars Dungeon' },
          ],
        },
      ],
    },
    strength: {
      summary: 'Increases your maximum melee hit and unlocks brutal crush weapons like the Granite Maul and Obsidian Maul.',
      summaryPt: 'Aumenta seu dano máximo corpo a corpo e desbloqueia armas pesadas de esmagamento como Granite maul e Tzhaar-ket-om.',
      summaryEs: 'Aumenta tu golpe máximo cuerpo a cuerpo y desbloquea armas pesadas de aplastamiento como Granite maul y Tzhaar-ket-om.',
      tips: 'Use Aggressive combat style for 4 Strength XP per damage. Pair with an Amulet of Strength (+10 Str) and Strength Potions!',
      tipsPt: 'Use o estilo Agressivo para 4 XP de Força por dano. Combine com Amulet of strength (+10 Força) e Strength potion!',
      tipsEs: 'Usa el estilo Agresivo para 4 XP de Fuerza por daño. ¡Combínalo con Amulet of strength (+10 Fuerza) y Strength potion!',
      categories: [
        {
          name: 'Strength Milestones & Gear',
          namePt: 'Marcos e Equipamentos de Força',
          nameEs: 'Hitos y Equipo de Fuerza',
          entries: [
            { lvl: 1, itemId: 'amulet_of_strength', label: 'Amulet of Strength (+10 Melee Str)', labelPt: 'Amulet of strength (+10 Força)', labelEs: 'Amulet of strength (+10 Fuerza)' },
            { lvl: 1, itemId: 'strength_potion_4', label: 'Strength Potion (+3 + 10% Str)', labelPt: 'Strength potion (+3 + 10% Força)', labelEs: 'Strength potion (+3 + 10% Fuerza)' },
            { lvl: 40, itemId: 'hill_giant_club', label: 'Hill Giant Club (Obor Boss Drop)', labelPt: 'Hill giant club (Drop do chefe Obor)', labelEs: 'Hill giant club (Botín del jefe Obor)' },
            { lvl: 50, itemId: 'granite_maul', label: 'Granite Maul (Instant 50% Spec)', labelPt: 'Granite maul (Especial instantâneo 50%)', labelEs: 'Granite maul (Especial instantáneo 50%)' },
            { lvl: 60, itemId: 'tzhaar_ket_om', label: 'Obsidian Maul & Berserker Ring', labelPt: 'Tzhaar-ket-om e Berserker ring', labelEs: 'Tzhaar-ket-om y Berserker ring' },
            { lvl: 65, itemId: 'bandos_chestplate', label: 'Bandos Chestplate & Tassets (+Str Armour)', labelPt: 'Bandos chestplate e Bandos tassets (Armadura +Força)', labelEs: 'Bandos chestplate y Bandos tassets (Armadura +Fuerza)' },
          ],
        },
      ],
    },
    defence: {
      summary: 'Reduces incoming enemy hit chance and unlocks stronger armour tiers, shields, Defenders, and Barrows/Bandos plate.',
      summaryPt: 'Reduz a chance de acerto inimigo e libera armaduras mais fortes, escudos, Defenders e conjuntos Barrows/Bandos.',
      summaryEs: 'Reduce la probabilidad de golpe enemigo y desbloquea armaduras más fuertes, escudos, Defenders y conjuntos Barrows/Bandos.',
      tips: 'Train on Defensive combat style for 4 Defence XP per damage, or Controlled for balanced Attack/Strength/Defence XP.',
      tipsPt: 'Treine no estilo Defensivo para 4 XP de Defesa por dano, ou Controlado para distribuir XP entre Ataque, Força e Defesa.',
      tipsEs: 'Entrena en estilo Defensivo para 4 XP de Defensa por daño, o Controlado para repartir XP entre Ataque, Fuerza y Defensa.',
      categories: [
        {
          name: 'Armour & Shields',
          namePt: 'Armaduras e Escudos',
          nameEs: 'Armaduras y Escudos',
          entries: [
            { lvl: 1, itemId: 'bronze_platebody', label: 'Bronze, Iron & Leather Armour + Anti-dragon Shield', labelPt: 'Armaduras Bronze, Iron e Couro + Anti-dragon shield', labelEs: 'Armaduras Bronze, Iron y Cuero + Anti-dragon shield' },
            { lvl: 5, itemId: 'steel_platebody', label: 'Steel Armour', labelPt: 'Armadura Steel', labelEs: 'Armadura Steel' },
            { lvl: 10, itemId: 'hardleather_body', label: 'Black & Hardleather Armour', labelPt: 'Armadura Black e Hardleather', labelEs: 'Armadura Black y Hardleather' },
            { lvl: 20, itemId: 'mithril_platebody', label: 'Mithril & Studded Leather Armour', labelPt: 'Armadura Mithril e Studded Leather', labelEs: 'Armadura Mithril y Studded Leather' },
            { lvl: 30, itemId: 'adamant_platebody', label: 'Adamant Armour', labelPt: 'Armadura Adamant', labelEs: 'Armadura Adamant' },
            { lvl: 40, itemId: 'rune_platebody', label: "Rune Armour & Green D'hide Body", labelPt: "Armadura Rune e Green d'hide body", labelEs: "Armadura Rune y Green d'hide body", sub: "Rune Platebody & Green D'hide Body require Dragon Slayer I", subPt: "Rune platebody e Green d'hide body requerem Dragon Slayer", subEs: "Rune platebody y Green d'hide body requieren Dragon Slayer" },
            { lvl: 60, itemId: 'dragon_defender', label: "Dragon Armour & Dragon Defender (Warriors' Guild)", labelPt: "Armadura Dragon e Dragon defender (Warriors' Guild)", labelEs: "Armadura Dragon y Dragon defender (Warriors' Guild)" },
            { lvl: 65, itemId: 'bandos_tassets', label: 'Bandos Armour (General Graardor)', labelPt: 'Armadura Bandos (General Graardor)', labelEs: 'Armadura Bandos (General Graardor)' },
            { lvl: 70, itemId: 'dharoks_platebody', label: 'Barrows Armour Sets (All 6 Brothers)', labelPt: 'Conjuntos Barrows (Todos os 6 Irmãos)', labelEs: 'Conjuntos Barrows (Los 6 Hermanos)' },
            { lvl: 75, itemId: 'dragonfire_shield', label: 'Dragonfire Shield', labelPt: 'Dragonfire shield', labelEs: 'Dragonfire shield' },
          ],
        },
      ],
    },
    hitpoints: {
      summary: 'Your total life pool (starts at 10, max 99). Restores passively over time (2x faster with Rapid Heal) or instantly by eating food.',
      summaryPt: 'Sua reserva total de vida (começa em 10, máx. 99). Regenera passivamente (2x mais rápido com Rapid Heal) ou instantaneamente ao comer.',
      summaryEs: 'Tu reserva total de vida (empieza en 10, máx. 99). Se regenera pasivamente (2x más rápido con Rapid Heal) o al instante comiendo.',
      tips: 'Every point of combat damage dealt awards 1.33 Hitpoints XP automatically.',
      tipsPt: 'Cada ponto de dano de combate causado concede 1,33 XP de Vida automaticamente.',
      tipsEs: 'Cada punto de daño de combate infligido otorga 1,33 XP de Vida automáticamente.',
      categories: [
        {
          name: 'Healing Foods',
          namePt: 'Alimentos de Cura',
          nameEs: 'Alimentos Curativos',
          entries: [
            { lvl: 10, itemId: 'shrimps', label: 'Shrimps / Anchovies (+3 HP) & Bread (+5 HP)', labelPt: 'Shrimps / Anchovies (+3 HP) e Bread (+5 HP)', labelEs: 'Shrimps / Anchovies (+3 HP) y Bread (+5 HP)' },
            { lvl: 10, itemId: 'trout', label: 'Trout (+7 HP) & Salmon (+9 HP)', labelPt: 'Trout (+7 HP) e Salmon (+9 HP)', labelEs: 'Trout (+7 HP) y Salmon (+9 HP)' },
            { lvl: 10, itemId: 'lobster', label: 'Lobster (+12 HP) & Swordfish (+14 HP)', labelPt: 'Lobster (+12 HP) e Swordfish (+14 HP)', labelEs: 'Lobster (+12 HP) y Swordfish (+14 HP)' },
            { lvl: 10, itemId: 'anchovy_pizza', label: 'Anchovy Pizza (+18 HP across 2 bites)', labelPt: 'Anchovy pizza (+18 HP em 2 mordidas)', labelEs: 'Anchovy pizza (+18 HP en 2 bocados)' },
            { lvl: 10, itemId: 'shark', label: 'Shark (+20 HP) & Manta Ray (+22 HP)', labelPt: 'Shark (+20 HP) e Manta ray (+22 HP)', labelEs: 'Shark (+20 HP) y Manta ray (+22 HP)' },
            { lvl: 10, itemId: 'saradomin_brew_4', label: 'Saradomin Brew (Overheals past max HP!)', labelPt: 'Saradomin brew (Cura acima da vida máxima!)', labelEs: 'Saradomin brew (¡Cura por encima de tu vida máxima!)' },
          ],
        },
      ],
    },
    ranged: {
      summary: 'Deal damage from afar using Bows, Arrows, Crossbows, and Dragonhide armour. 72% of fired arrows can be recovered!',
      summaryPt: 'Cause dano à distância usando Arcos, Flechas, Bestas e armaduras Dragonhide. 72% das flechas disparadas podem ser recuperadas!',
      summaryEs: 'Inflige daño a distancia usando Arcos, Flechas, Ballestas y armaduras Dragonhide. ¡El 72% de las flechas disparadas se puede recuperar!',
      tips: 'Use Rapid style for +1 tick faster fire rate (4 Ranged XP/dmg) or Longrange for extra distance + Defence XP. Safespot monsters behind fences, bone pits, and rocks!',
      tipsPt: 'Use estilo Rápido para atirar 1 tick mais rápido (4 XP de Distância/dano) ou Longo Alcance para alcance extra + XP de Defesa. Use safespots atrás de cercas e rochas!',
      tipsEs: 'Usa estilo Rápido para disparar 1 tick más rápido (4 XP de Distancia/daño) o Largo Alcance para distancia extra + XP de Defensa. ¡Aprovecha puntos seguros tras cercas y rocas!',
      categories: [
        {
          name: 'Bows, Crossbows & Armour',
          namePt: 'Arcos, Bestas e Armaduras',
          nameEs: 'Arcos, Ballestas y Armaduras',
          entries: [
            { lvl: 1, itemId: 'shortbow', label: 'Shortbow, Longbow & Leather Armour', labelPt: 'Shortbow, Longbow e Armadura de Couro', labelEs: 'Shortbow, Longbow y Armadura de Cuero' },
            { lvl: 5, itemId: 'oak_shortbow', label: 'Oak Bows & Steel Arrows', labelPt: 'Arcos Oak e Steel arrow', labelEs: 'Arcos Oak y Steel arrow' },
            { lvl: 20, itemId: 'willow_shortbow', label: 'Willow Bows, Mithril Arrows & Studded Leather', labelPt: 'Arcos Willow, Mithril arrow e Studded Leather', labelEs: 'Arcos Willow, Mithril arrow y Studded Leather' },
            { lvl: 30, itemId: 'maple_shortbow', label: 'Maple Bows & Adamant Arrows', labelPt: 'Arcos Maple e Adamant arrow', labelEs: 'Arcos Maple y Adamant arrow' },
            { lvl: 40, itemId: 'green_dhide_body', label: 'Green Dragonhide Armour & Yew Shortbow', labelPt: "Armadura Green d'hide e Yew shortbow", labelEs: "Armadura Green d'hide y Yew shortbow" },
            { lvl: 50, itemId: 'magic_shortbow', label: "Magic Shortbow (Snapshot Spec) & Blue D'hide", labelPt: "Magic shortbow (Especial Snapshot) e Blue d'hide", labelEs: "Magic shortbow (Especial Snapshot) y Blue d'hide" },
            { lvl: 60, itemId: 'dark_bow', label: 'Dark Bow & Red Dragonhide Armour', labelPt: "Dark bow e Armadura Red d'hide", labelEs: "Dark bow y Armadura Red d'hide" },
            { lvl: 61, itemId: 'rune_crossbow', label: 'Rune Crossbow & Diamond Bolts (e)', labelPt: 'Rune crossbow e Diamond bolts (e)', labelEs: 'Rune crossbow y Diamond bolts (e)' },
            { lvl: 70, itemId: 'black_dhide_body', label: "Black Dragonhide & Karil's Crossbow", labelPt: "Black d'hide e Karil's crossbow", labelEs: "Black d'hide y Karil's crossbow" },
          ],
        },
      ],
    },
    prayer: {
      summary: 'Channel divine blessings to boost stats, protect items on death, and block 100% of PvM Melee, Ranged, or Magic damage!',
      summaryPt: 'Canalice bênçãos divinas para melhorar atributos, proteger itens ao morrer e bloquear 100% do dano PvM corpo a corpo, distância ou magia!',
      summaryEs: 'Canaliza bendiciones divinas para potenciar estadísticas, proteger objetos al morir y bloquear 100% del daño PvM cuerpo a cuerpo, distancia o magia.',
      tips: 'Bury Bones (4.5 XP), Big Bones (15 XP), or Dragon Bones (72 XP). Recharge Prayer points for free at any Church Altar or Edgeville Monastery (+2 bonus!).',
      tipsPt: 'Enterre Bones (4,5 XP), Big bones (15 XP) ou Dragon bones (72 XP). Recarregue pontos de Oração grátis em qualquer Altar ou Edgeville Monastery (+2 bônus!).',
      tipsEs: 'Entierra Bones (4,5 XP), Big bones (15 XP) o Dragon bones (72 XP). Recarga puntos de Oración gratis en cualquier Altar o Edgeville Monastery (+2 bono).',
      categories: [
        {
          name: 'Key Prayers & Bones',
          namePt: 'Orações Principais e Ossos',
          nameEs: 'Oraciones Principales y Huesos',
          entries: PRAYERS.map((p) => ({
            lvl: p.level,
            itemId: p.level >= 37 ? 'dragon_bones' : p.level >= 25 ? 'big_bones' : 'bones',
            label: `${p.name} (Drain ${p.drainEffect})`,
            labelPt: `${p.name} (Dreno ${p.drainEffect})`,
            labelEs: `${p.name} (Consumo ${p.drainEffect})`,
            sub: p.description,
          })),
        },
      ],
    },
    magic: {
      summary: 'Master all 32 Standard Spellbook spells: Strikes, Bolts, Blasts, Teleports, Alchemy, Superheat Item, Enchanting, Bind/Snare, and Tele Block!',
      summaryPt: 'Domine todas as 32 magias do Livro Padrão: Strikes, Bolts, Blasts, Teleportes, Alquimia, Superheat Item, Encantamentos, Bind/Snare e Tele Block!',
      summaryEs: 'Domina los 32 hechizos del Libro Estándar: Strikes, Bolts, Blasts, Teletransportes, Alquimia, Superheat Item, Encantamientos, Bind/Snare y Tele Block.',
      tips: 'Wield an Elemental Staff (Air, Water, Earth, Fire) for infinite runes of that element! Press H or click Home Teleport for a free 16-tick ritual back to Lumbridge.',
      tipsPt: 'Empunhe um Cajado Elemental (Air, Water, Earth, Fire) para runas infinitas desse elemento! Pressione H ou clique em Home Teleport para voltar grátis a Lumbridge.',
      tipsEs: '¡Empuña un Bastón Elemental (Air, Water, Earth, Fire) para runas infinitas de ese elemento! Pulsa H o haz clic en Home Teleport para volver gratis a Lumbridge.',
      categories: [
        {
          name: 'Standard Spellbook (32 Spells)',
          namePt: 'Livro de Magias Padrão (32 Magias)',
          nameEs: 'Libro de Hechizos Estándar (32 Hechizos)',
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
      summary: 'Cook raw fish, meats, pies, pizzas, bread, curry, wine, and cakes on Ranges or Campfires to produce life-saving healing food.',
      summaryPt: 'Cozinhe peixes crus, carnes, tortas, pizzas, pães, curry, vinho e bolos em Fogões ou Fogueiras para produzir comida curativa essencial.',
      summaryEs: 'Cocina pescados crudos, carnes, tartas, pizzas, pan, curry, vino y pasteles en Cocinas o Fogatas para obtener comida curativa esencial.',
      tips: "The Lumbridge Castle Cook-o-matic Range gives a -5% burn bonus after completing Cook's Assistant!",
      tipsPt: "O fogão Cook-o-matic de Lumbridge Castle concede -5% de chance de queimar após concluir Cook's Assistant!",
      tipsEs: "¡La cocina Cook-o-matic de Lumbridge Castle otorga -5% de probabilidad de quemar tras completar Cook's Assistant!",
      categories: [{ name: 'All Cooking Recipes', namePt: 'Todas as Receitas de Culinária', nameEs: 'Todas las Recetas de Cocina', entries: cookingEntries }],
    },
    woodcutting: {
      summary: 'Chop trees across Gielinor for Firemaking, Fletching, and River Lum Canoes.',
      summaryPt: 'Corte árvores por toda Gielinor para Arte do Fogo, Arco e Flecha e Canoas do River Lum.',
      summaryEs: 'Tala árboles por toda Gielinor para Fuego, Arquería y Canoas de River Lum.',
      tips: 'Draynor Village Willows (Lvl 30) are right beside the bank; Edgeville & Varrock Yews (Lvl 60) earn great coins and XP.',
      tipsPt: 'As Willow Trees de Draynor Village (Nv 30) ficam ao lado do banco; Yew Trees em Edgeville e Varrock (Nv 60) rendem ótimo ouro e XP.',
      tipsEs: 'Los Willow Trees de Draynor Village (Nv 30) están junto al banco; los Yew Trees en Edgeville y Varrock (Nv 60) dan gran ganancia y XP.',
      categories: [
        { name: 'Trees', namePt: 'Árvores', nameEs: 'Árboles', entries: wcEntries },
        {
          name: 'Axes & River Lum Canoes',
          namePt: 'Machados e Canoas do River Lum',
          nameEs: 'Hachas y Canoas de River Lum',
          entries: [
            { lvl: 1, itemId: 'bronze_axe', label: 'Bronze & Iron Axe', labelPt: 'Bronze axe e Iron axe', labelEs: 'Bronze axe e Iron axe' },
            { lvl: 6, itemId: 'steel_axe', label: 'Steel (6) · Mithril (21) · Adamant (31) · Rune (41) · Dragon Axe (61)' },
            { lvl: 12, itemId: 'logs', label: 'Log Canoe (1 River Lum Stop)', labelPt: 'Canoa Log (1 parada no River Lum)', labelEs: 'Canoa Log (1 parada en River Lum)' },
            { lvl: 27, itemId: 'oak_logs', label: 'Dugout Canoe (2 Stops)', labelPt: 'Canoa Dugout (2 paradas)', labelEs: 'Canoa Dugout (2 paradas)' },
            { lvl: 42, itemId: 'willow_logs', label: 'Stable Dugout (3 Stops)', labelPt: 'Canoa Stable Dugout (3 paradas)', labelEs: 'Canoa Stable Dugout (3 paradas)' },
            { lvl: 57, itemId: 'yew_logs', label: 'Waka Canoe (Any Stop + Wilderness Pond)', labelPt: 'Canoa Waka (Qualquer parada + Wilderness Pond)', labelEs: 'Canoa Waka (Cualquier parada + Wilderness Pond)' },
          ],
        },
      ],
    },
    fletching: {
      summary: 'Carve logs with a Knife into unstrung bows, attach Bow Strings spun from Flax, and assemble arrows from Bronze to Rune!',
      summaryPt: 'Entalhe toras com uma Knife em arcos sem corda, coloque Bow string fiada de Flax e monte flechas de Bronze até Rune!',
      summaryEs: 'Talla troncos con una Knife en arcos sin cuerda, añade Bow string hilado de Flax y ensambla flechas desde Bronze hasta Rune.',
      tips: 'Pick Flax, spin it into Bow Strings on any Spinning Wheel, and use a Knife on Logs to fletch high-value bows.',
      tipsPt: 'Colha Flax, fie em Bow string em qualquer Roda de Fiar e use uma Knife nas toras para entalhar arcos valiosos.',
      tipsEs: 'Recoge Flax, hílalo en Bow string en cualquier Rueca y usa una Knife en los troncos para tallar arcos valiosos.',
      categories: [{ name: 'Fletching Recipes', namePt: 'Receitas de Arco e Flecha', nameEs: 'Recetas de Arquería', entries: fletchingEntries }],
    },
    fishing: {
      summary: 'Catch Shrimps, Trout, Salmon, Lobster, Swordfish, and Sharks across rivers and coastal piers.',
      summaryPt: 'Pesque Shrimps, Trout, Salmon, Lobster, Swordfish e Sharks pelos rios e píeres costeiros.',
      summaryEs: 'Pesca Shrimps, Trout, Salmon, Lobster, Swordfish y Sharks en ríos y muelles costeros.',
      tips: 'Fly-fish Trout & Salmon along River Lum (Barbarian Village / Lumbridge) for rapid XP, or cage Lobsters & harpoon Sharks on Karamja Pier!',
      tipsPt: 'Pesque Trout e Salmon com mosca no River Lum (Barbarian Village / Lumbridge) para XP rápida, ou pesque Lobster e Shark no píer de Karamja!',
      tipsEs: '¡Pesca Trout y Salmon con mosca en River Lum (Barbarian Village / Lumbridge) para XP rápida, o captura Lobster y Shark en el muelle de Karamja!',
      categories: [{ name: 'Fishing Catches', namePt: 'Capturas de Pesca', nameEs: 'Capturas de Pesca', entries: fishingEntries }],
    },
    firemaking: {
      summary: 'Use a Tinderbox on logs to light blazing campfires anywhere on open land for Cooking and fast XP.',
      summaryPt: 'Use uma Tinderbox em toras para acender fogueiras em áreas abertas para Culinária e XP rápida.',
      summaryEs: 'Usa una Tinderbox en troncos para encender fogatas en terreno abierto para Cocina y XP rápida.',
      tips: 'Normal (1), Oak (15), Willow (30), Maple (45), and Yew (60) logs grant progressively larger XP bursts.',
      tipsPt: 'Logs comuns (1), Oak (15), Willow (30), Maple (45) e Yew (60) concedem saltos progressivos de XP.',
      tipsEs: 'Los troncos normales (1), Oak (15), Willow (30), Maple (45) y Yew (60) otorgan cada vez mayor XP.',
      categories: [
        {
          name: 'Burnable Logs',
          namePt: 'Toras Queimáveis',
          nameEs: 'Troncos Quemables',
          entries: [
            { lvl: 1, itemId: 'logs', label: 'Normal Logs (40 XP)', labelPt: 'Logs comuns (40 XP)', labelEs: 'Logs normales (40 XP)' },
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
      summaryPt: 'Fie lã e Flax, curta e costure armaduras de couro/dragonhide, molde cerâmica, lapide gemas e funda joias de ouro/prata e tiaras.',
      summaryEs: 'Hila lana y Flax, curte y cose armaduras de cuero/dragonhide, moldea alfarería, talla gemas y funde joyería de oro/plata y tiaras.',
      tips: 'Visit Ellis in Al Kharid to tan Cowhides, spin wool on Lumbridge Castle Floor 1, or smelt jewellery at Al Kharid & Edgeville furnaces!',
      tipsPt: 'Visite Ellis em Al Kharid para curtir Cowhides, fie lã no 1º andar de Lumbridge Castle ou funda joias nas fornalhas de Al Kharid e Edgeville!',
      tipsEs: '¡Visita a Ellis en Al Kharid para curtir Cowhides, hila lana en el 1.er piso de Lumbridge Castle o moldea joyería en los hornos de Al Kharid y Edgeville!',
      categories: [{ name: 'Crafting Recipes', namePt: 'Receitas de Artesanato', nameEs: 'Recetas de Artesanía', entries: craftingEntries.slice(0, 45) }],
    },
    smithing: {
      summary: 'Smelt raw ores into metallic bars at any Furnace, then hammer bars into full weapons and armour on an Anvil (Runite gear unlocks smoothly from Level 50 to 63!).',
      summaryPt: 'Funda minérios em barras metálicas em qualquer Fornalha e forje armas e armaduras completas na Bigorna (equipamentos Runite liberam do Nível 50 ao 63!).',
      summaryEs: 'Funde minerales en barras metálicas en cualquier Horno y forja armas y armaduras completas en un Yunque (¡el equipo Runite se desbloquea del Nivel 50 al 63!).',
      tips: "Varrock West Bank -> Varrock Anvils is the fastest classic Smithing loop; complete The Knight's Sword for a huge early 12,725 XP jump, and reach Level 50–63 to smelt and forge full Runite gear!",
      tipsPt: "Varrock West Bank -> Bigornas de Varrock é a rota clássica mais rápida; conclua The Knight's Sword para um salto inicial de 12.725 XP e alcance o Nível 50–63 para forjar todo o conjunto Runite!",
      tipsEs: "¡Varrock West Bank -> Yunques de Varrock es la ruta clásica más rápida; completa The Knight's Sword para un salto inicial de 12.725 XP y alcanza el Nivel 50–63 para forjar todo el equipo Runite!",
      categories: [
        { name: 'Furnace Smelting', namePt: 'Fundição na Fornalha', nameEs: 'Fundición en Horno', entries: smeltingEntries },
        { name: 'Anvil Smithing Tiers', namePt: 'Categorias de Forja na Bigorna', nameEs: 'Niveles de Forja en Yunque', entries: smithingTiers },
      ],
    },
    mining: {
      summary: 'Extract Rune Essence, Clay, Copper, Tin, Iron, Silver, Coal, Gold, Mithril (Lvl 40), Adamantite (Lvl 45), Blurite, Barronite, and Runite ore (Lvl 50)!',
      summaryPt: 'Extraia Rune essence, Clay, Copper, Tin, Iron, Silver, Coal, Gold, Mithril (Nv 40), Adamantite (Nv 45), Blurite, Barronite e Runite ore (Nv 50)!',
      summaryEs: '¡Extrae Rune essence, Clay, Copper, Tin, Iron, Silver, Coal, Gold, Mithril (Nv 40), Adamantite (Nv 45), Blurite, Barronite y Runite ore (Nv 50)!',
      tips: "Upgrade your pickaxe at Nurmof's shop inside the Dwarven Mine; mine Mithril at Level 40, Adamantite at Level 45, and Runite ore in the deep Wilderness starting at Level 50!",
      tipsPt: 'Atualize sua picareta na loja de Nurmof na Dwarven Mine; minere Mithril no Nível 40, Adamantite no 45 e Runite ore na Wilderness a partir do Nível 50!',
      tipsEs: '¡Mejora tu pico en la tienda de Nurmof en Dwarven Mine; mina Mithril al Nivel 40, Adamantite al 45 y Runite ore en Wilderness desde el Nivel 50!',
      categories: [
        { name: 'Minable Rocks', namePt: 'Rochas Mineráveis', nameEs: 'Rocas Minables', entries: miningEntries },
        {
          name: 'Pickaxes',
          namePt: 'Picaretas',
          nameEs: 'Picos',
          entries: [
            { lvl: 1, itemId: 'bronze_pickaxe', label: 'Bronze & Iron Pickaxe', labelPt: 'Bronze pickaxe e Iron pickaxe', labelEs: 'Bronze pickaxe e Iron pickaxe' },
            { lvl: 6, itemId: 'steel_pickaxe', label: 'Steel Pickaxe' },
            { lvl: 21, itemId: 'mithril_pickaxe', label: 'Mithril Pickaxe' },
            { lvl: 31, itemId: 'adamant_pickaxe', label: 'Adamant Pickaxe' },
            { lvl: 41, itemId: 'rune_pickaxe', label: 'Rune Pickaxe' },
            { lvl: 61, itemId: 'dragon_pickaxe', label: 'Dragon Pickaxe (King Black Dragon Drop)', labelPt: 'Dragon pickaxe (Drop do King Black Dragon)', labelEs: 'Dragon pickaxe (Botín de King Black Dragon)' },
          ],
        },
      ],
    },
    herblore: {
      summary: 'Combine herbs and secondary ingredients with Vials of Water to brew combat boosts, Energy, Defence, Prayer Potions, Antifire, and Saradomin Brews.',
      summaryPt: 'Combine ervas e ingredientes secundários com Vial of water para preparar poções de combate, Energia, Defesa, Oração, Antifire e Saradomin brew.',
      summaryEs: 'Combina hierbas e ingredientes secundarios con Vial of water para elaborar pociones de combate, Energía, Defensa, Oración, Antifire y Saradomin brew.',
      tips: 'Complete Druidic Ritual in Taverley (Kaqemeex -> Sanfew -> Cauldron of Thunder) for early XP, and farm herbs from Chaos Druids!',
      tipsPt: 'Conclua Druidic Ritual em Taverley (Kaqemeex -> Sanfew -> Cauldron of Thunder) para XP inicial e consiga ervas com Chaos Druids!',
      tipsEs: '¡Completa Druidic Ritual en Taverley (Kaqemeex -> Sanfew -> Cauldron of Thunder) para XP inicial y consigue hierbas con Chaos Druids!',
      categories: [{ name: 'Potion Recipes', namePt: 'Receitas de Poções', nameEs: 'Recetas de Pociones', entries: herbloreEntries }],
    },
    agility: {
      summary: 'Run obstacle courses across Lumbridge and Draynor Rooftops to collect Marks of Grace and accelerate passive Run Energy regeneration.',
      summaryPt: 'Percorra pistas de obstáculos em Lumbridge e nos Telhados de Draynor para coletar Mark of grace e acelerar a regeneração de Energia de Corrida.',
      summaryEs: 'Recorre circuitos de obstáculos en Lumbridge y los Tejados de Draynor para reunir Mark of grace y acelerar la regeneración de Energía de Carrera.',
      tips: 'Train on the Lumbridge Course from Level 1, then move to the Draynor Village Rooftop Course at Level 10 (zero fail rate at Level 30!).',
      tipsPt: 'Treine na pista de Lumbridge desde o Nível 1 e passe para os Telhados de Draynor Village no Nível 10 (zero falhas no Nível 30!).',
      tipsEs: 'Entrena en el circuito de Lumbridge desde el Nivel 1 y pasa a los Tejados de Draynor Village al Nivel 10 (¡cero fallos desde el Nivel 30!).',
      categories: [
        {
          name: 'Obstacles & Courses',
          namePt: 'Obstáculos e Pistas',
          nameEs: 'Obstáculos y Circuitos',
          entries: AGILITY_OBSTACLES.map((o) => ({
            lvl: o.reqLevel,
            itemId: 'leather_boots',
            label: `${o.name} (${o.xp} XP)`,
            sub: `${o.course === 'draynor' ? 'Draynor Rooftop' : 'Lumbridge Course'} · (${o.startX}, ${o.startZ})`,
            subPt: `${o.course === 'draynor' ? 'Telhados de Draynor' : 'Pista de Lumbridge'} · (${o.startX}, ${o.startZ})`,
            subEs: `${o.course === 'draynor' ? 'Tejados de Draynor' : 'Circuito de Lumbridge'} · (${o.startX}, ${o.startZ})`,
          })).sort((a, b) => a.lvl - b.lvl),
        },
      ],
    },
    thieving: {
      summary: 'Pickpocket townsfolk and guards or pilfer loot from Bakery, Tea, and Silk market stalls for quick coins and food.',
      summaryPt: 'Furte moradores e guardas ou saqueie barracas de Padaria, Chá e Seda nos mercados para ganhar moedas e comida rapidamente.',
      summaryEs: 'Roba a habitantes y guardias o saquea puestos de Panadería, Té y Seda en los mercados para conseguir monedas y comida rápido.',
      tips: 'Watch out for stun damage when pickpocketing; steal from Varrock Tea Stall (Lvl 5) and Al Kharid Silk Stall (Lvl 20) for steady XP.',
      tipsPt: 'Cuidado com o dano de atordoamento ao furtar bolsos; roube a Barraca de Chá de Varrock (Nv 5) e a Barraca de Seda de Al Kharid (Nv 20) para XP segura.',
      tipsEs: 'Cuida el daño por aturdimiento al robar bolsillos; roba en el Puesto de Té de Varrock (Nv 5) y el Puesto de Seda de Al Kharid (Nv 20) para XP segura.',
      categories: [
        {
          name: 'Pickpocketing',
          namePt: 'Furto de Bolsos',
          nameEs: 'Robo de Bolsillos',
          entries: [
            { lvl: 1, itemId: 'coins', label: 'Man & Woman (8 XP — Lumbridge, Varrock, Falador)', labelPt: 'Man e Woman (8 XP — Lumbridge, Varrock, Falador)', labelEs: 'Man y Woman (8 XP — Lumbridge, Varrock, Falador)' },
            { lvl: 10, itemId: 'coins', label: 'Farmer (14.5 XP — Lumbridge & Draynor fields)', labelPt: 'Farmer (14,5 XP — Campos de Lumbridge e Draynor)', labelEs: 'Farmer (14,5 XP — Campos de Lumbridge y Draynor)' },
            { lvl: 25, itemId: 'coins', label: 'Al-Kharid Warrior (26 XP — Al Kharid Palace)', labelPt: 'Al-Kharid Warrior (26 XP — Al Kharid Palace)', labelEs: 'Al-Kharid Warrior (26 XP — Al Kharid Palace)' },
            { lvl: 40, itemId: 'coins', label: 'Guard (46.8 XP — Varrock, Falador & Ardougne)', labelPt: 'Guard (46,8 XP — Varrock e Falador)', labelEs: 'Guard (46,8 XP — Varrock y Falador)' },
          ],
        },
        {
          name: 'Market Stalls',
          namePt: 'Barracas de Mercado',
          nameEs: 'Puestos de Mercado',
          entries: [
            { lvl: 5, itemId: 'cake', label: 'Bakery Stall (16 XP — Cakes, Bread & Chocolate)', labelPt: 'Barraca de Padaria (16 XP — Cake, Bread e Chocolate)', labelEs: 'Puesto de Panadería (16 XP — Cake, Bread y Chocolate)' },
            { lvl: 5, itemId: 'cup_of_tea', label: 'Tea Stall (16 XP — Varrock East)', labelPt: 'Barraca de Chá (16 XP — Varrock Leste)', labelEs: 'Puesto de Té (16 XP — Varrock Este)' },
            { lvl: 20, itemId: 'silk', label: 'Silk Stall (24 XP — Al Kharid Bazaar)', labelPt: 'Barraca de Seda (24 XP — Bazar de Al Kharid)', labelEs: 'Puesto de Seda (24 XP — Bazar de Al Kharid)' },
          ],
        },
      ],
    },
    runecrafting: {
      summary: 'Mine Rune Essence and bind it at all 6 elemental pocket-dimension Altars (Air, Mind, Water, Earth, Fire, Body) — plus infuse Elemental Tiaras!',
      summaryPt: 'Minere Rune essence e vincule-a nos 6 Altares elementais (Air, Mind, Water, Earth, Fire, Body) — e infunda Tiaras Elementais!',
      summaryEs: 'Mina Rune essence y vincúlala en los 6 Altares elementales (Air, Mind, Water, Earth, Fire, Body) — ¡e infunde Tiaras Elementales!',
      tips: 'Complete Rune Mysteries first, then ask Aubury or Sedridor to teleport you to the Rune Essence Mine. Infuse a Silver Tiara with a Talisman at an Altar to wear it hands-free!',
      tipsPt: 'Conclua Rune Mysteries primeiro e peça a Aubury ou Archmage Sedridor para teleportar você à Rune Essence Mine. Infunda uma Silver tiara com um Talismã para equipá-la sem ocupar as mãos!',
      tipsEs: 'Completa Rune Mysteries primero y pide a Aubury o Archmage Sedridor teletransporte a Rune Essence Mine. ¡Infunde una Silver tiara con un Talismán para llevarla equipada!',
      categories: [{ name: 'All 6 Elemental Altars', namePt: 'Todos os 6 Altares Elementais', nameEs: 'Los 6 Altares Elementales', entries: rcEntries }],
    },
    slayer: {
      summary: 'Take combat assignments from Slayer Master Vannaka (Edgeville Dungeon & Morytania Slayer Tower) to earn Slayer Points and unlock Gargoyles & Abyssal Demons!',
      summaryPt: 'Aceite tarefas de combate do mestre Vannaka (Edgeville Dungeon e Morytania Slayer Tower) para ganhar Pontos de Extermínio e liberar Gargoyles e Abyssal Demons!',
      summaryEs: 'Acepta tareas de combate del maestro Vannaka (Edgeville Dungeon y Morytania Slayer Tower) para ganar Puntos de Exterminio y desbloquear Gargoyles y Abyssal Demons.',
      tips: 'Equip a Black Mask or Slayer Helmet for +15% accuracy and damage on task. Click your Enchanted Gem anytime to check remaining kills!',
      tipsPt: 'Equipe Black mask ou Slayer helmet para +15% de precisão e dano durante a tarefa. Clique na sua Enchanted gem para ver quantos abates faltam!',
      tipsEs: 'Equipa Black mask o Slayer helmet para +15% de precisión y daño en tarea. ¡Haz clic en tu Enchanted gem para ver cuántos enemigos faltan!',
      categories: [
        {
          name: 'Slayer Rewards & Endgame Monsters',
          namePt: 'Recompensas de Extermínio e Monstros Finais',
          nameEs: 'Recompensas de Exterminio y Monstruos Finales',
          entries: [
            { lvl: 1, itemId: 'enchanted_gem', label: 'Vannaka — Edgeville Dungeon & Morytania Slayer Tower', labelPt: 'Vannaka — Edgeville Dungeon e Morytania Slayer Tower', labelEs: 'Vannaka — Edgeville Dungeon y Morytania Slayer Tower' },
            { lvl: 1, itemId: 'black_mask', label: 'Black Mask (+15% Accuracy & Damage on Task)', labelPt: 'Black mask (+15% Precisão e Dano na Tarefa)', labelEs: 'Black mask (+15% Precisión y Daño en Tarea)' },
            { lvl: 1, itemId: 'slayer_helmet', label: 'Slayer Helmet (50 Slayer Points)', labelPt: 'Slayer helmet (50 Pontos de Extermínio)', labelEs: 'Slayer helmet (50 Puntos de Exterminio)' },
            { lvl: 75, itemId: 'granite_maul', label: 'Gargoyles (Drops Granite Maul, Rune Boots & Dark Bow)', labelPt: 'Gargoyles (Dropam Granite maul, Rune boots e Dark bow)', labelEs: 'Gargoyles (Sueltan Granite maul, Rune boots y Dark bow)' },
            { lvl: 85, itemId: 'abyssal_whip', label: 'Abyssal Demons (Drops Abyssal Whip & Dragon Claws)', labelPt: 'Abyssal Demons (Dropam Abyssal whip e Dragon claws)', labelEs: 'Abyssal Demons (Sueltan Abyssal whip y Dragon claws)' },
          ],
        },
      ],
    },
    farming: {
      summary: 'Planned for a future expansion of Open OldRune — grow allotments, herbs, fruit trees, and hops across Gielinor.',
      summaryPt: 'Planejada para uma expansão futura do Open OldRune — cultive hortas, ervas, árvores frutíferas e plantações por Gielinor.',
      summaryEs: 'Planificada para una expansión futura de Open OldRune — cultiva parcelas, hierbas, árboles frutales y cosechas por Gielinor.',
      tips: 'Stay tuned for future Farming patches and Farming Cape availability on oldrune.cc!',
      tipsPt: 'Acompanhe as próximas atualizações de Agricultura e liberação da Farming cape em oldrune.cc!',
      tipsEs: '¡Mantente atento a futuras actualizaciones de Agricultura y disponibilidad de Farming cape en oldrune.cc!',
      categories: [],
    },
    construction: {
      summary: 'Planned for a future expansion of Open OldRune — build and customize your own Player-Owned House with gilded altars and portals.',
      summaryPt: 'Planejada para uma expansão futura do Open OldRune — construa e personalize sua própria casa com altares dourados e portais.',
      summaryEs: 'Planificada para una expansión futura de Open OldRune — construye y personaliza tu propia casa con altares dorados y portales.',
      tips: 'Stay tuned for future Player-Owned Houses and Construct. cape availability on oldrune.cc!',
      tipsPt: 'Acompanhe as novidades sobre Construção e liberação da Construct. cape em oldrune.cc!',
      tipsEs: '¡Mantente atento a las novedades de Construcción y disponibilidad de Construct. cape en oldrune.cc!',
      categories: [],
    },
    hunter: {
      summary: 'Planned for a future expansion of Open OldRune — track creatures, lay box traps, and catch implings across the wilderness and forests.',
      summaryPt: 'Planejada para uma expansão futura do Open OldRune — rastreie criaturas, arme armadilhas e capture implings pelas florestas.',
      summaryEs: 'Planificada para una expansión futura de Open OldRune — rastrea criaturas, coloca trampas y captura implings por los bosques.',
      tips: 'Stay tuned for future Hunter creatures and Hunter cape availability on oldrune.cc!',
      tipsPt: 'Acompanhe as novidades sobre Caça e liberação da Hunter cape em oldrune.cc!',
      tipsEs: '¡Mantente atento a las novedades de Caza y disponibilidad de Hunter cape en oldrune.cc!',
      categories: [],
    },
  };
}

// ============================================================================
// 5. NPC COMBAT WEAKNESS, TACTICS, FACILITY LABELS & RECIPE LOCALIZATION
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
    tips: "Watch TzTok-Jad's telegraphed attack stances and overhead shouts carefully: switch to Protect from Magic for fireballs and Protect from Missiles for stomps! Use Italy Rock to trap and heal safely.",
  },
  general_graardor: {
    weakness: 'Slash / Melee & Ranged (Protect from Melee)',
    tips: 'Activate Protect from Melee and wear high Ranged-defence plate armour (Barrows or Rune) against his shockwave! Bring Sharks, Prayer Potions, and Saradomin Brews.',
  },
  giant_mole: {
    weakness: "Melee (Dharok's / Dragon Scimitar) & Protect from Melee",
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
    tips: "MUST carry a Stake and a Hammer in your inventory to deliver the killing blow! Bringing Garlic from Morgan's upstairs cupboard noticeably lowers his combat stats.",
  },
  delrith: {
    weakness: 'Silverlight (Required for final banishment)',
    tips: "Equip Silverlight before landing the finishing blow at the Dark Wizards' Stone Circle south of Varrock, or Delrith will reform!",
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
    tips: "Activate Protect from Missiles immediately — Karil's Crossbow fires rapidly and hits hard through robes.",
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
    tips: "Pray Protect from Melee to prevent Guthan's spear attacks and heal procs while nuking him with Magic.",
  },
  tree_spirit: {
    weakness: 'Magic & Ranged (Safespot behind Dramen Tree)',
    tips: 'Defeat the Tree Spirit inside Entrana/Zanaris glade to claim a Dramen Branch and carve your Dramen Staff for Lost City.',
  },
  melzar_the_mad: {
    weakness: 'Ranged & Melee (Dragonhide vs Magic)',
    tips: "Wear Dragonhide armour to shrug off his spells and defeat him in Melzar's Maze to reach the Crandor Map piece.",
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
  hans: [{ id: 'lumbridge', kind: 'location' }],
};

const QUEST_RECOMMENDED: Record<string, { itemId: string; note: string }[]> = {
  cooks_assistant: [
    { itemId: 'bucket', note: 'For milking a Dairy Cow (spawns in Lumbridge Castle cellar/kitchen).' },
    { itemId: 'pot', note: 'For collecting milled Flour at Mill Lane Mill (spawns on the kitchen table).' },
  ],
  sheep_shearer: [{ itemId: 'shears', note: "Free ground spawn inside Fred the Farmer's house." }],
  goblin_diplomacy: [{ itemId: 'coins', note: 'Bring ~20 coins to buy dyes from Aggie in Draynor Village.' }],
  restless_ghost: [{ itemId: 'shrimps', note: "Bring a few food items in case the Skeleton Warlock hits you in Wizards' Tower Basement." }],
  vampyre_slayer: [
    { itemId: 'garlic', note: "Grab from Morgan's upstairs cupboard — weakens Count Draynor." },
    { itemId: 'rune_scimitar', note: 'Bring your best melee weapon and Lobsters/Trout for Count Draynor.' },
    { itemId: 'lobster', note: 'Healing food for the Count Draynor boss fight.' },
  ],
  demon_slayer: [
    { itemId: 'bucket_of_water', note: "Pour down Varrock Palace drain to wash Sir Prysin's Key loose." },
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
    { itemId: 'iron_chainbody', note: "Disguise required to enter Black Knights' Fortress." },
    { itemId: 'bronze_med_helm', note: "Disguise required to enter Black Knights' Fortress." },
    { itemId: 'cabbage', note: 'Must be a regular Cabbage (NOT from Draynor Manor!) to sabotage the cauldron.' },
  ],
  lost_city: [
    { itemId: 'bronze_axe', note: 'Required to chop the Dramen Tree after defeating the Tree Spirit.' },
    { itemId: 'lobster', note: 'Food and Magic/Ranged gear to defeat the Tree Spirit.' },
  ],
  warriors_guild_defenders: [
    { itemId: 'rune_scimitar', note: "Strong melee gear for fighting Cyclopes inside Warriors' Guild." },
    { itemId: 'lobster', note: 'Food for sustained Cyclops farming (Lidio also sells food inside!).' },
  ],
};

function classifyFacility(obj: { category: string; name: string }): { kind: string; label: string; labelPt: string; labelEs: string } | null {
  switch (obj.category) {
    case 'bank_booth':
      return { kind: 'bank', label: 'Bank', labelPt: 'Banco', labelEs: 'Banco' };
    case 'bank_chest':
      return { kind: 'bank', label: 'Bank Chest', labelPt: 'Baú de Banco', labelEs: 'Cofre de Banco' };
    case 'ge_booth':
    case 'ge_pillar':
      return { kind: 'ge', label: 'Grand Exchange', labelPt: 'Grand Exchange', labelEs: 'Grand Exchange' };
    case 'furnace':
      return { kind: 'furnace', label: 'Furnace', labelPt: 'Fornalha', labelEs: 'Horno' };
    case 'anvil':
      return { kind: 'anvil', label: 'Anvil', labelPt: 'Bigorna', labelEs: 'Yunque' };
    case 'range':
      return { kind: 'range', label: 'Cooking Range', labelPt: 'Fogão', labelEs: 'Cocina' };
    case 'altar':
    case 'godsword_altar':
      return { kind: 'altar', label: 'Prayer Altar', labelPt: 'Altar de Oração', labelEs: 'Altar de Oración' };
    case 'spinning_wheel':
      return { kind: 'spinning_wheel', label: 'Spinning Wheel', labelPt: 'Roda de Fiar', labelEs: 'Rueca' };
    case 'canoe_station':
      return { kind: 'canoe', label: 'River Lum Canoe Station', labelPt: 'Estação de Canoas (River Lum)', labelEs: 'Estación de Canoas (River Lum)' };
    case 'ship_charter':
      return { kind: 'charter', label: 'Charter Ship / Dock', labelPt: 'Navio / Doca', labelEs: 'Barco / Muelle' };
    case 'agility':
      return { kind: 'agility', label: 'Agility Course', labelPt: 'Pista de Agilidade', labelEs: 'Circuito de Agilidad' };
    case 'hopper':
    case 'flour_bin':
      return { kind: 'mill', label: 'Windmill (Grain Mill)', labelPt: 'Moinho de Vento', labelEs: 'Molino de Viento' };
    case 'fairy_ring':
      return { kind: 'fairy_ring', label: 'Fairy Ring', labelPt: 'Fairy Ring', labelEs: 'Fairy Ring' };
    case 'runecraft_altar':
      return { kind: 'runecraft_altar', label: 'Runecrafting Altar', labelPt: 'Altar de Runas', labelEs: 'Altar de Runas' };
    case 'market_stall':
      return { kind: 'stall', label: 'Thieving Market Stall', labelPt: 'Barraca de Furto', labelEs: 'Puesto de Robo' };
    case 'barrows_chest':
      return { kind: 'reward_chest', label: 'Barrows Reward Chest', labelPt: 'Baú de Recompensa Barrows', labelEs: 'Cofre de Recompensa Barrows' };
    case 'stronghold_chest':
      return { kind: 'reward_chest', label: 'Stronghold Reward Chest', labelPt: 'Baú da Stronghold', labelEs: 'Cofre de Stronghold' };
    default:
      return null;
  }
}

function localizeMethodLabel(method: string): { pt: string; es: string } {
  const exact: Record<string, { pt: string; es: string }> = {
    'Cook on Range / Fire': { pt: 'Cozinhar em Fogão / Fogueira', es: 'Cocinar en Cocina / Fogata' },
    'Smelt at Furnace': { pt: 'Fundir na Fornalha', es: 'Fundir en Horno' },
    'Smith on Anvil (Hammer)': { pt: 'Forjar na Bigorna (Hammer)', es: 'Forjar en Yunque (Hammer)' },
    'Spinning Wheel': { pt: 'Roda de Fiar', es: 'Rueca' },
    'Tan with Ellis (Al Kharid)': { pt: 'Curtir com Ellis (Al Kharid)', es: 'Curtir con Ellis (Al Kharid)' },
    'Stitch Leather (Needle & Thread)': { pt: 'Costurar Couro (Needle e Thread)', es: 'Coser Cuero (Needle y Thread)' },
    'Cut Gem (Chisel)': { pt: 'Lapidar Gema (Chisel)', es: 'Tallar Gema (Chisel)' },
    'Carve Bow (Knife)': { pt: 'Entalhar Arco (Knife)', es: 'Tallar Arco (Knife)' },
    'Pottery Wheel': { pt: 'Roda de Oleiro', es: 'Torno de Alfarero' },
    'Fire in Pottery Oven': { pt: 'Assar no Forno de Cerâmica', es: 'Hornear en Horno de Alfarería' },
    'String Amulet with Ball of Wool': { pt: 'Encordoar Amuleto com Ball of wool', es: 'Ensartar Amuleto con Ball of wool' },
    'String Bow with Bow String': { pt: 'Encordoar Arco com Bow string', es: 'Encordar Arco con Bow string' },
    'Brew Potion (Herblore)': { pt: 'Preparar Poção (Herbologia)', es: 'Elaborar Poción (Herboristería)' },
    'Fletching (Attach Feathers)': { pt: 'Arco e Flecha (Fixar Penas)', es: 'Arquería (Fijar Plumas)' },
    'Fletching (Attach Arrowtips)': { pt: 'Arco e Flecha (Fixar Pontas)', es: 'Arquería (Fijar Puntas)' },
    'Cooking Prep (Mix Ingredients)': { pt: 'Preparo Culinário (Misturar Ingredientes)', es: 'Preparación de Cocina (Mezclar Ingredientes)' },
    'Ferment Wine (Cooking)': { pt: 'Fermentar Vinho (Culinária)', es: 'Fermentar Vino (Cocina)' },
    'Mix Clay & Water': { pt: 'Misturar Clay e Água', es: 'Mezclar Clay y Agua' },
    'Mix Dyes': { pt: 'Misturar Tintas', es: 'Mezclar Tintes' },
    'Dye Equipment': { pt: 'Tingir Equipamento', es: 'Teñir Equipo' },
    'Dye Wig': { pt: 'Tingir Peruca', es: 'Teñir Peluca' },
    'Studded Leather Crafting': { pt: 'Reforçar Couro com Steel studs', es: 'Reforzar Cuero con Steel studs' },
    'Smith Dragonfire Shield (Hammer / Anvil)': { pt: 'Forjar Dragonfire shield (Hammer / Bigorna)', es: 'Forjar Dragonfire shield (Hammer / Yunque)' },
    'Forge Godsword (Hilt + Blade)': { pt: 'Forjar Godsword (Empunhadura + Lâmina)', es: 'Forjar Godsword (Empuñadura + Hoja)' },
    'Combine Abyssal Whip & Whip Vine': { pt: 'Combinar Abyssal whip e Whip vine', es: 'Combinar Abyssal whip y Whip vine' },
    'Assemble Skull Sceptre': { pt: 'Montar Skull sceptre', es: 'Ensamblar Skull sceptre' },
    'Forge Barronite Mace': { pt: 'Forjar Barronite mace', es: 'Forjar Barronite mace' },
    'Assemble Crandor Map': { pt: 'Montar Crandor map', es: 'Ensamblar Crandor map' },
    'Carve Dramen Staff (Knife)': { pt: 'Entalhar Dramen staff (Knife)', es: 'Tallar Dramen staff (Knife)' },
    'Poison Fish Food': { pt: 'Envenenar Fish food', es: 'Envenenar Fish food' },
    'Grind Chocolate Bar (Knife)': { pt: 'Moer Chocolate bar (Knife)', es: 'Moler Chocolate bar (Knife)' },
  };
  if (exact[method]) return exact[method];
  if (method.startsWith('Cast at Furnace (')) {
    const inner = method.slice('Cast at Furnace ('.length, -1);
    return { pt: `Fundir na Fornalha (${inner})`, es: `Moldear en Horno (${inner})` };
  }
  if (method.startsWith('Chop ')) {
    const t = method.slice(5);
    return { pt: `Cortar ${t}`, es: `Talar ${t}` };
  }
  if (method.startsWith('Mine ')) {
    const m = method.slice(5);
    return { pt: `Minerar ${m}`, es: `Minar ${m}` };
  }
  if (method.startsWith('Bind at ')) {
    const a = method.slice(8);
    return { pt: `Vincular em ${a}`, es: `Vincular en ${a}` };
  }
  if (method.startsWith('Infuse Tiara at ')) {
    const a = method.slice(16);
    return { pt: `Infundir Tiara em ${a}`, es: `Infundir Tiara en ${a}` };
  }
  if (method.startsWith('Magic Enchanting (')) {
    const sp = method.slice('Magic Enchanting ('.length, -1);
    return { pt: `Encantamento Mágico (${sp})`, es: `Encantamiento Mágico (${sp})` };
  }
  if (method.startsWith('Net (') || method.startsWith('Bait (') || method.startsWith('Lure (') || method.startsWith('Cage (') || method.startsWith('Harpoon (')) {
    return { pt: `Pescar — ${method}`, es: `Pescar — ${method}` };
  }
  return { pt: method, es: method };
}

// ============================================================================
// 6. SERVER-SIDE ITEM SOURCES: CLUES, ENCHANTING, WORLD GATHERING, NPC GRANTS,
//    QUEST-OBTAINED ITEMS, PARTIAL DOSES/BITES/BURNT & UNOBTAINABLE REASONS
// ============================================================================

const PLAYABLE_SKILLCAPE_MAP: readonly { itemId: string; skillId: string; skillEn: string; skillPt: string; skillEs: string }[] = [
  { itemId: 'attack_cape', skillId: 'attack', skillEn: 'Attack', skillPt: 'Ataque', skillEs: 'Ataque' },
  { itemId: 'strength_cape', skillId: 'strength', skillEn: 'Strength', skillPt: 'Força', skillEs: 'Fuerza' },
  { itemId: 'defence_cape', skillId: 'defence', skillEn: 'Defence', skillPt: 'Defesa', skillEs: 'Defensa' },
  { itemId: 'hitpoints_cape', skillId: 'hitpoints', skillEn: 'Hitpoints', skillPt: 'Vida', skillEs: 'Vida' },
  { itemId: 'ranged_cape', skillId: 'ranged', skillEn: 'Ranged', skillPt: 'Distância', skillEs: 'Distancia' },
  { itemId: 'prayer_cape', skillId: 'prayer', skillEn: 'Prayer', skillPt: 'Oração', skillEs: 'Oración' },
  { itemId: 'magic_cape', skillId: 'magic', skillEn: 'Magic', skillPt: 'Magia', skillEs: 'Magia' },
  { itemId: 'cooking_cape', skillId: 'cooking', skillEn: 'Cooking', skillPt: 'Culinária', skillEs: 'Cocina' },
  { itemId: 'woodcutting_cape', skillId: 'woodcutting', skillEn: 'Woodcutting', skillPt: 'Corte de Lenha', skillEs: 'Tala' },
  { itemId: 'fletching_cape', skillId: 'fletching', skillEn: 'Fletching', skillPt: 'Arco e Flecha', skillEs: 'Arquería' },
  { itemId: 'fishing_cape', skillId: 'fishing', skillEn: 'Fishing', skillPt: 'Pesca', skillEs: 'Pesca' },
  { itemId: 'firemaking_cape', skillId: 'firemaking', skillEn: 'Firemaking', skillPt: 'Arte do Fogo', skillEs: 'Fuego' },
  { itemId: 'crafting_cape', skillId: 'crafting', skillEn: 'Crafting', skillPt: 'Artesanato', skillEs: 'Artesanía' },
  { itemId: 'smithing_cape', skillId: 'smithing', skillEn: 'Smithing', skillPt: 'Metalurgia', skillEs: 'Herrería' },
  { itemId: 'mining_cape', skillId: 'mining', skillEn: 'Mining', skillPt: 'Mineração', skillEs: 'Minería' },
  { itemId: 'herblore_cape', skillId: 'herblore', skillEn: 'Herblore', skillPt: 'Herbologia', skillEs: 'Herboristería' },
  { itemId: 'agility_cape', skillId: 'agility', skillEn: 'Agility', skillPt: 'Agilidade', skillEs: 'Agilidad' },
  { itemId: 'thieving_cape', skillId: 'thieving', skillEn: 'Thieving', skillPt: 'Furto', skillEs: 'Robo' },
  { itemId: 'slayer_cape', skillId: 'slayer', skillEn: 'Slayer', skillPt: 'Extermínio', skillEs: 'Exterminio' },
  { itemId: 'runecraft_cape', skillId: 'runecrafting', skillEn: 'Runecrafting', skillPt: 'Criação de Runas', skillEs: 'Creación de Runas' },
];

const UNOBTAINABLE_REASONS: Record<string, WikiLocalizedText> = {
  farming_cape: {
    en: 'Currently unobtainable — Farming is planned for a future expansion of Open OldRune.',
    'pt-BR': 'Indisponível no momento — Agricultura está planejada para uma expansão futura do Open OldRune.',
    es: 'No disponible actualmente — Agricultura está planificada para una expansión futura de Open OldRune.',
  },
  hunter_cape: {
    en: 'Currently unobtainable — Hunter is planned for a future expansion of Open OldRune.',
    'pt-BR': 'Indisponível no momento — Caça está planejada para uma expansão futura do Open OldRune.',
    es: 'No disponible actualmente — Caza está planificada para una expansión futura de Open OldRune.',
  },
  construction_cape: {
    en: 'Currently unobtainable — Construction is planned for a future expansion of Open OldRune.',
    'pt-BR': 'Indisponível no momento — Construção está planejada para uma expansão futura do Open OldRune.',
    es: 'No disponible actualmente — Construcción está planificada para una expansión futura de Open OldRune.',
  },
  maze_key: {
    en: "Unused legacy key — Melzar's Maze is openly accessible during Dragon Slayer without requiring Maze key.",
    'pt-BR': "Chave legada não utilizada — Melzar's Maze é acessível diretamente durante Dragon Slayer sem exigir Maze key.",
    es: "Llave heredada sin uso — Melzar's Maze es accesible directamente durante Dragon Slayer sin requerir Maze key.",
  },
  red_key: {
    en: "Unused legacy Melzar's Maze colour key — Melzar's Crandor Map fragment drops directly from Melzar's Maze undead during Dragon Slayer.",
    'pt-BR': "Chave colorida legada de Melzar's Maze não utilizada — o fragmento do Crandor map dropa diretamente dos mortos-vivos de Melzar's Maze em Dragon Slayer.",
    es: "Llave de color heredada de Melzar's Maze sin uso — el fragmento del Crandor map cae directamente de los no-muertos de Melzar's Maze en Dragon Slayer.",
  },
  orange_key: {
    en: "Unused legacy Melzar's Maze colour key — Melzar's Crandor Map fragment drops directly from Melzar's Maze undead during Dragon Slayer.",
    'pt-BR': "Chave colorida legada de Melzar's Maze não utilizada — o fragmento do Crandor map dropa diretamente dos mortos-vivos de Melzar's Maze em Dragon Slayer.",
    es: "Llave de color heredada de Melzar's Maze sin uso — el fragmento del Crandor map cae directamente de los no-muertos de Melzar's Maze en Dragon Slayer.",
  },
  yellow_key: {
    en: "Unused legacy Melzar's Maze colour key — Melzar's Crandor Map fragment drops directly from Melzar's Maze undead during Dragon Slayer.",
    'pt-BR': "Chave colorida legada de Melzar's Maze não utilizada — o fragmento do Crandor map dropa diretamente dos mortos-vivos de Melzar's Maze em Dragon Slayer.",
    es: "Llave de color heredada de Melzar's Maze sin uso — el fragmento del Crandor map cae directamente de los no-muertos de Melzar's Maze en Dragon Slayer.",
  },
  blue_key: {
    en: "Unused legacy Melzar's Maze colour key — Melzar's Crandor Map fragment drops directly from Melzar's Maze undead during Dragon Slayer.",
    'pt-BR': "Chave colorida legada de Melzar's Maze não utilizada — o fragmento do Crandor map dropa diretamente dos mortos-vivos de Melzar's Maze em Dragon Slayer.",
    es: "Llave de color heredada de Melzar's Maze sin uso — el fragmento del Crandor map cae directamente de los no-muertos de Melzar's Maze en Dragon Slayer.",
  },
  green_key: {
    en: "Unused legacy Melzar's Maze colour key — Melzar's Crandor Map fragment drops directly from Melzar's Maze undead during Dragon Slayer.",
    'pt-BR': "Chave colorida legada de Melzar's Maze não utilizada — o fragmento do Crandor map dropa diretamente dos mortos-vivos de Melzar's Maze em Dragon Slayer.",
    es: "Llave de color heredada de Melzar's Maze sin uso — el fragmento del Crandor map cae directamente de los no-muertos de Melzar's Maze en Dragon Slayer.",
  },
  elvargs_head: {
    en: 'Unused quest trophy — slaying Elvarg flags your Dragon Slayer completion automatically so you can report straight back to Oziach.',
    'pt-BR': 'Troféu de missão não utilizado — derrotar Elvarg registra automaticamente o progresso de Dragon Slayer para você reportar direto a Oziach.',
    es: 'Trofeo de misión sin uso — derrotar a Elvarg registra automáticamente tu progreso en Dragon Slayer para informar directo a Oziach.',
  },
  arrav_cert_left: {
    en: 'Unused quest certificate half — Curator Haig Halen grants the complete Certificate directly during solo-friendly Shield of Arrav.',
    'pt-BR': 'Metade de certificado não utilizada — Curator Haig Halen entrega o Certificate completo diretamente em Shield of Arrav.',
    es: 'Mitad de certificado sin uso — Curator Haig Halen entrega el Certificate completo directamente en Shield of Arrav.',
  },
  arrav_cert_right: {
    en: 'Unused quest certificate half — Curator Haig Halen grants the complete Certificate directly during solo-friendly Shield of Arrav.',
    'pt-BR': 'Metade de certificado não utilizada — Curator Haig Halen entrega o Certificate completo diretamente em Shield of Arrav.',
    es: 'Mitad de certificado sin uso — Curator Haig Halen entrega el Certificate completo directamente en Shield of Arrav.',
  },
  ruby_key: {
    en: 'Unused Misthalin Mystery key variant — the streamlined quest uses Manor key, Emerald key, and Hand mirror.',
    'pt-BR': 'Variante de chave não utilizada de Misthalin Mystery — a missão utiliza Manor key, Emerald key e Hand mirror.',
    es: 'Variante de llave sin uso de Misthalin Mystery — la misión utiliza Manor key, Emerald key y Hand mirror.',
  },
  sapphire_key: {
    en: 'Unused Misthalin Mystery key variant — the streamlined quest uses Manor key, Emerald key, and Hand mirror.',
    'pt-BR': 'Variante de chave não utilizada de Misthalin Mystery — a missão utiliza Manor key, Emerald key e Hand mirror.',
    es: 'Variante de llave sin uso de Misthalin Mystery — la misión utiliza Manor key, Emerald key y Hand mirror.',
  },
  barrel_key: {
    en: 'Unused Misthalin Mystery key variant — the streamlined quest uses Manor key, Emerald key, and Hand mirror.',
    'pt-BR': 'Variante de chave não utilizada de Misthalin Mystery — a missão utiliza Manor key, Emerald key e Hand mirror.',
    es: 'Variante de llave sin uso de Misthalin Mystery — la misión utiliza Manor key, Emerald key y Hand mirror.',
  },
  killers_knife: {
    en: 'Unused Misthalin Mystery prop — not required to confront the culprit in our streamlined quest.',
    'pt-BR': 'Item de cena não utilizado de Misthalin Mystery — não é necessário para concluir a missão.',
    es: 'Objeto de escena sin uso de Misthalin Mystery — no es necesario para completar la misión.',
  },
  ogre_artefact: {
    en: 'Unused Corsair Curse prop — The Corsair Curse progresses directly through crew investigations and Captain Tock.',
    'pt-BR': 'Item não utilizado de The Corsair Curse — a missão avança diretamente pelas investigações da tripulação e Captain Tock.',
    es: 'Objeto sin uso de The Corsair Curse — la misión avanza directamente mediante las investigaciones de la tripulación y Captain Tock.',
  },
  clockwork_doll: {
    en: 'Unused Corsair Curse prop — The Corsair Curse progresses directly through crew investigations and Captain Tock.',
    'pt-BR': 'Item não utilizado de The Corsair Curse — a missão avança diretamente pelas investigações da tripulação e Captain Tock.',
    es: 'Objeto sin uso de The Corsair Curse — la misión avanza directamente mediante las investigaciones de la tripulación y Captain Tock.',
  },
  corsair_telescope: {
    en: 'Unused Corsair Curse prop — The Corsair Curse progresses directly through crew investigations and Captain Tock.',
    'pt-BR': 'Item não utilizado de The Corsair Curse — a missão avança diretamente pelas investigações da tripulação e Captain Tock.',
    es: 'Objeto sin uso de The Corsair Curse — la misión avanza directamente mediante las investigaciones de la tripulación y Captain Tock.',
  },
  skull_sceptre_i: {
    en: 'Imbued variant not yet unlockable — assemble and recharge the standard Skull sceptre from Stronghold of Security drops instead.',
    'pt-BR': 'Variante imbuída ainda indisponível — monte e recarregue o Skull sceptre padrão com drops da Stronghold of Security.',
    es: 'Variante imbuida aún no disponible — ensambla y recarga el Skull sceptre estándar con botín de Stronghold of Security.',
  },
  dusty_key: {
    en: 'Currently unobtainable — the Wilderness Lava Maze Muddy Chest accepts a Brass key directly, and Taverley Dungeon gates are open.',
    'pt-BR': 'Indisponível no momento — o Muddy Chest no Lava Maze aceita Brass key diretamente, e os portões de Taverley Dungeon estão abertos.',
    es: 'No disponible actualmente — el Muddy Chest en Lava Maze acepta Brass key directamente y las puertas de Taverley Dungeon están abiertas.',
  },
  barronite_handle: {
    en: 'Currently unobtainable — Camdozaal Barronite fishing relic planned for a future Ruins of Camdozaal expansion.',
    'pt-BR': 'Indisponível no momento — relíquia de pesca de Barronite em Camdozaal planejada para uma atualização futura de Ruins of Camdozaal.',
    es: 'No disponible actualmente — reliquia de pesca de Barronite en Camdozaal planificada para una futura actualización de Ruins of Camdozaal.',
  },
  barronite_mace: {
    en: 'Requires Barronite head, Barronite guard, and Barronite handle (handle pending future Camdozaal Fishing relic drop).',
    'pt-BR': 'Requer Barronite head, Barronite guard e Barronite handle (cabo pendente em futura atualização de pesca em Camdozaal).',
    es: 'Requiere Barronite head, Barronite guard y Barronite handle (mango pendiente en una futura actualización de pesca en Camdozaal).',
  },
};

const DEFAULT_UNOBTAINABLE: WikiLocalizedText = {
  en: 'Currently unobtainable — reserved in the item catalog for a future Open OldRune update.',
  'pt-BR': 'Indisponível no momento — reservado no catálogo de itens para uma atualização futura do Open OldRune.',
  es: 'No disponible actualmente — reservado en el catálogo de objetos para una futura actualización de Open OldRune.',
};

// ============================================================================
// 7. MAIN KNOWLEDGE-GRAPH BUILDER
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
  // B. NPC Drops & Reverse Index (itemId -> droppedBy) + Quest Monster Drops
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
  const addItemDrop = (
    itemId: string,
    npcId: string,
    chance: number,
    minQty = 1,
    maxQty = 1
  ) => {
    const arch = NPC_BY_TYPE[npcId];
    if (!arch || !ITEMS_BY_ID[itemId]) return;
    if (!itemDroppedBy.has(itemId)) itemDroppedBy.set(itemId, []);
    const list = itemDroppedBy.get(itemId)!;
    if (list.some((x) => x.npcId === arch.typeId)) return;
    list.push({
      npcId: arch.typeId,
      name: arch.name,
      portrait: npcPortraitPath(arch.modelId),
      combatLevel: arch.combatLevel,
      chance: Number(chance.toFixed(5)),
      minQty,
      maxQty,
    });
  };

  for (const a of NPC_ARCHETYPES) {
    for (const d of getNpcDrops(a)) {
      addItemDrop(d.itemId, a.typeId, d.chance, d.minQty, d.maxQty);
    }
  }

  // Authentic quest-conditional monster drops wired directly in server/systems/quests*.ts
  addItemDrop('rats_tail', 'rat', 1.0);
  addItemDrop('rats_tail', 'giant_rat', 1.0);
  addItemDrop('intel_report', 'jonny_the_beard', 1.0);
  addItemDrop('rubber_tube', 'skeleton', 1.0);
  addItemDrop('oil_can', 'zombie', 1.0);
  addItemDrop('crandor_map_lozar', 'wormbrain', 1.0);
  addItemDrop('crandor_map_melzar', 'melzar_the_mad', 1.0);
  addItemDrop('crandor_map_melzar', 'zombie', 1.0);
  addItemDrop('crandor_map_melzar', 'skeleton', 1.0);

  // Bonus Runecrafting Talisman drops wired in server/systems/clues.ts (`TALISMAN_DROP_SOURCES`)
  const bonusTalismanDrops: readonly [string, string, number][] = [
    ['water_talisman', 'dark_wizard_lvl7', 1 / 12],
    ['mind_talisman', 'dark_wizard_lvl7', 1 / 18],
    ['water_talisman', 'dark_wizard_lvl20', 1 / 10],
    ['water_talisman', 'giant_frog', 1 / 12],
    ['water_talisman', 'ice_giant', 1 / 10],
    ['earth_talisman', 'goblin', 1 / 16],
    ['mind_talisman', 'goblin', 1 / 20],
    ['earth_talisman', 'goblin_lvl5', 1 / 14],
    ['mind_talisman', 'goblin_lvl5', 1 / 18],
    ['earth_talisman', 'dwarf', 1 / 12],
    ['earth_talisman', 'man', 1 / 18],
    ['earth_talisman', 'woman', 1 / 18],
    ['fire_talisman', 'imp', 1 / 14],
    ['mind_talisman', 'imp', 1 / 16],
    ['fire_talisman', 'scorpion', 1 / 14],
    ['fire_talisman', 'lesser_demon', 1 / 10],
    ['fire_talisman', 'greater_demon', 1 / 8],
    ['fire_talisman', 'red_dragon', 1 / 8],
    ['body_talisman', 'guard', 1 / 14],
    ['body_talisman', 'barbarian', 1 / 14],
    ['body_talisman', 'hill_giant', 1 / 12],
    ['body_talisman', 'moss_giant', 1 / 12],
    ['body_talisman', 'chaos_druid', 1 / 10],
    ['mind_talisman', 'minotaur', 1 / 16],
    ['air_talisman', 'highwayman', 1 / 16],
    ['air_talisman', 'skeleton', 1 / 18],
  ];
  for (const [itemId, npcId, chance] of bonusTalismanDrops) {
    addItemDrop(itemId, npcId, chance);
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
    if (!ITEMS_BY_ID[outputItemId]) return;
    for (const i of inputs) if (!ITEMS_BY_ID[i.itemId]) return;
    const sig = `${skillId}|${outputItemId}|${method}|${inputs.map((i) => `${i.itemId}:${i.qty}`).join(',')}`;
    if (recipeDedup.has(sig)) return;
    recipeDedup.add(sig);

    const locMethod = localizeMethodLabel(method);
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
      methodPt: locMethod.pt,
      methodEs: locMethod.es,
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
        methodPt: locMethod.pt,
        methodEs: locMethod.es,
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
  // 4. Crafting & Fletching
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
  // 5. Pottery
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
  // 6. Jewellery Casting + Holy Symbol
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
  addRecipe('crafting', 16, 50, 'Cast at Furnace (Holy mould)', 'holy_symbol', 1, [
    { itemId: 'silver_bar', qty: 1 },
  ]);
  // 7. Amulet Stringing
  for (const [unstrungId, strungId] of Object.entries(F2P_AMULET_STRING_MAP)) {
    addRecipe('crafting', 1, 4, 'String Amulet with Ball of Wool', strungId, 1, [
      { itemId: unstrungId, qty: 1 },
      { itemId: 'ball_of_wool', qty: 1 },
    ]);
  }
  // 8. Bow Stringing + Arrow Fletching (server/systems/skilling.ts)
  for (const b of WAVE6_BOW_STRINGING_RECIPES) {
    addRecipe('fletching', b.reqLevel, b.xp, 'String Bow with Bow String', b.outputId, 1, [
      { itemId: b.unstrungId, qty: 1 },
      { itemId: 'bow_string', qty: 1 },
    ]);
  }
  addRecipe('fletching', 1, 1, 'Fletching (Attach Feathers)', 'headless_arrow', 1, [
    { itemId: 'arrow_shaft', qty: 1 },
    { itemId: 'feather', qty: 1 },
  ]);
  const arrowTiers: readonly [string, string, number, number][] = [
    ['bronze_arrowtips', 'bronze_arrow', 1, 1.3],
    ['iron_arrowtips', 'iron_arrow', 15, 2.5],
    ['steel_arrowtips', 'steel_arrow', 30, 5.0],
    ['mithril_arrowtips', 'mithril_arrow', 45, 7.5],
    ['adamant_arrowtips', 'adamant_arrow', 60, 10.0],
    ['rune_arrowtips', 'rune_arrow', 75, 12.5],
  ];
  for (const [tipId, outId, lvl, xp] of arrowTiers) {
    addRecipe('fletching', lvl, xp, 'Fletching (Attach Arrowtips)', outId, 1, [
      { itemId: 'headless_arrow', qty: 1 },
      { itemId: tipId, qty: 1 },
    ]);
  }
  // 9. Herblore (Registry + Wave 19 Potions)
  for (const h of WAVE6_HERBLORE_RECIPES) {
    addRecipe('herblore', h.reqLevel, h.xp, 'Brew Potion (Herblore)', h.outputId, 1, [
      { itemId: h.herbId, qty: 1 },
      { itemId: h.secondaryId, qty: 1 },
      { itemId: 'vial_of_water', qty: 1 },
    ]);
  }
  // Wave 19 authentic F2P/Bonus Herblore potions (100% synced with HERBLORE_POTION_RECIPES in server/systems/bonus_expansion.ts!)
  const extraHerblore: readonly [string, number, number, string, string][] = [
    ['strength_potion_4', 12, 50, 'guam_leaf', 'limpwurt_root'],
    ['energy_potion_4', 26, 67.5, 'guam_leaf', 'chocolate_dust'],
    ['defence_potion_4', 30, 75, 'ranarr_weed', 'white_berries'],
    ['super_energy_4', 52, 117.5, 'irit_leaf', 'chocolate_dust'],
    ['antifire_potion_4', 69, 157.5, 'lantadyme', 'dragon_scale_dust'],
    ['saradomin_brew_4', 81, 180, 'cadantine', 'birds_nest'],
  ];
  for (const [outId, lvl, xp, herbId, secId] of extraHerblore) {
    addRecipe('herblore', lvl, xp, 'Brew Potion (Herblore)', outId, 1, [
      { itemId: herbId, qty: 1 },
      { itemId: secId, qty: 1 },
      { itemId: 'vial_of_water', qty: 1 },
    ]);
  }
  // 10. Woodcutting, Mining, Fishing (+ Wave 19 Lv 76 Shark Fishing!), Runecrafting
  for (const t of Object.values(WOODCUTTING_TREES)) {
    addRecipe('woodcutting', t.reqLevel, t.xp, `Chop ${t.name}`, t.logItemId, 1, []);
  }
  for (const m of Object.values(MINING_ROCKS)) {
    addRecipe('mining', m.reqLevel, m.xp, `Mine ${m.name}`, m.oreItemId, 1, []);
  }
  for (const fm of Object.values(FISHING_METHODS)) {
    for (const c of fm.catches) {
      const toolText = `${fm.action} (${itemName(fm.toolItemId)}${fm.baitItemId ? ` + ${itemName(fm.baitItemId)}` : ''})`;
      addRecipe('fishing', c.reqLevel, c.xp, toolText, c.itemId, 1, []);
    }
  }
  addRecipe('fishing', 76, 110, 'Harpoon (Harpoon)', 'raw_shark', 1, []);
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

  // 11. Magic Enchanting (100% synced with `ENCHANT_MAP` in server/systems/magic.ts)
  const enchantRecipes: readonly [string, number, number, string, string, string, number][] = [
    ['amulet_of_magic', 7, 17.5, 'Lvl-1 Enchant', 'sapphire_amulet', 'water_rune', 1],
    ['ring_of_recoil', 7, 17.5, 'Lvl-1 Enchant', 'sapphire_ring', 'water_rune', 1],
    ['amulet_of_defence', 27, 37, 'Lvl-2 Enchant', 'emerald_amulet', 'air_rune', 3],
    ['ring_of_dueling', 27, 37, 'Lvl-2 Enchant', 'emerald_ring', 'air_rune', 3],
    ['amulet_of_strength', 49, 59, 'Lvl-3 Enchant', 'ruby_amulet', 'fire_rune', 5],
    ['ring_of_forging', 49, 59, 'Lvl-3 Enchant', 'ruby_ring', 'fire_rune', 5],
    ['amulet_of_power', 57, 67, 'Lvl-4 Enchant', 'diamond_amulet', 'earth_rune', 10],
    ['ring_of_life', 57, 67, 'Lvl-4 Enchant', 'diamond_ring', 'earth_rune', 10],
  ];
  for (const [outId, lvl, xp, spellName, inId, elemRune, elemQty] of enchantRecipes) {
    addRecipe('magic', lvl, xp, `Magic Enchanting (${spellName})`, outId, 1, [
      { itemId: inId, qty: 1 },
      { itemId: elemRune, qty: elemQty },
      { itemId: 'cosmic_rune', qty: 1 },
    ]);
  }

  // 12. Cooking Prep, Multi-Step Foods, Wine & Curry (skilling.ts & quests_f2p_expansion.ts)
  addRecipe('cooking', 1, 0, 'Cooking Prep (Mix Ingredients)', 'bread_dough', 1, [
    { itemId: 'pot_of_flour', qty: 1 },
    { itemId: 'bucket_of_water', qty: 1 },
  ]);
  addRecipe('cooking', 1, 0, 'Cooking Prep (Mix Ingredients)', 'pastry_dough', 1, [
    { itemId: 'pot_of_flour', qty: 1 },
    { itemId: 'jug_of_water', qty: 1 },
  ]);
  addRecipe('cooking', 1, 0, 'Cooking Prep (Mix Ingredients)', 'pizza_base', 1, [
    { itemId: 'pot_of_flour', qty: 1 },
    { itemId: 'jug_of_water', qty: 1 },
  ]);
  addRecipe('cooking', 1, 0, 'Cooking Prep (Mix Ingredients)', 'pie_shell', 1, [
    { itemId: 'pastry_dough', qty: 1 },
    { itemId: 'pie_dish', qty: 1 },
  ]);
  addRecipe('cooking', 10, 0, 'Cooking Prep (Mix Ingredients)', 'uncooked_berry_pie', 1, [
    { itemId: 'pie_shell', qty: 1 },
    { itemId: 'redberries', qty: 1 },
  ]);
  addRecipe('cooking', 20, 0, 'Cooking Prep (Mix Ingredients)', 'uncooked_meat_pie', 1, [
    { itemId: 'pie_shell', qty: 1 },
    { itemId: 'cooked_meat', qty: 1 },
  ]);
  addRecipe('cooking', 30, 0, 'Cooking Prep (Mix Ingredients)', 'uncooked_apple_pie', 1, [
    { itemId: 'pie_shell', qty: 1 },
    { itemId: 'cooking_apple', qty: 1 },
  ]);
  addRecipe('cooking', 35, 0, 'Cooking Prep (Mix Ingredients)', 'incomplete_pizza', 1, [
    { itemId: 'pizza_base', qty: 1 },
    { itemId: 'tomato', qty: 1 },
  ]);
  addRecipe('cooking', 35, 0, 'Cooking Prep (Mix Ingredients)', 'uncooked_pizza', 1, [
    { itemId: 'incomplete_pizza', qty: 1 },
    { itemId: 'cheese', qty: 1 },
  ]);
  addRecipe('cooking', 45, 26, 'Cooking Prep (Mix Ingredients)', 'meat_pizza', 1, [
    { itemId: 'plain_pizza', qty: 1 },
    { itemId: 'cooked_meat', qty: 1 },
  ]);
  addRecipe('cooking', 55, 39, 'Cooking Prep (Mix Ingredients)', 'anchovy_pizza', 1, [
    { itemId: 'plain_pizza', qty: 1 },
    { itemId: 'anchovies', qty: 1 },
  ]);
  addRecipe('cooking', 40, 0, 'Cooking Prep (Mix Ingredients)', 'uncooked_cake', 1, [
    { itemId: 'cake_tin', qty: 1 },
    { itemId: 'egg', qty: 1 },
    { itemId: 'bucket_of_milk', qty: 1 },
    { itemId: 'pot_of_flour', qty: 1 },
  ]);
  addRecipe('cooking', 50, 30, 'Cooking Prep (Mix Ingredients)', 'chocolate_cake', 1, [
    { itemId: 'cake', qty: 1 },
    { itemId: 'chocolate_bar', qty: 1 },
  ]);
  addRecipe('cooking', 50, 30, 'Cooking Prep (Mix Ingredients)', 'chocolate_cake', 1, [
    { itemId: 'cake', qty: 1 },
    { itemId: 'chocolate_dust', qty: 1 },
  ]);
  addRecipe('cooking', 25, 0, 'Cooking Prep (Mix Ingredients)', 'uncooked_stew', 1, [
    { itemId: 'bowl_of_water', qty: 1 },
    { itemId: 'potato', qty: 1 },
    { itemId: 'cooked_meat', qty: 1 },
  ]);
  addRecipe('cooking', 35, 200, 'Ferment Wine (Cooking)', 'unfermented_wine', 1, [
    { itemId: 'grapes', qty: 1 },
    { itemId: 'jug_of_water', qty: 1 },
  ]);
  addRecipe('cooking', 35, 200, 'Ferment Wine (Cooking)', 'jug_of_wine', 1, [
    { itemId: 'grapes', qty: 1 },
    { itemId: 'jug_of_water', qty: 1 },
  ]);
  addRecipe('cooking', 60, 280, 'Cooking Prep (Mix Ingredients)', 'curry', 1, [
    { itemId: 'stew', qty: 1 },
    { itemId: 'onion', qty: 1 },
  ]);
  addRecipe('cooking', 60, 280, 'Cooking Prep (Mix Ingredients)', 'curry', 1, [
    { itemId: 'uncooked_stew', qty: 1 },
    { itemId: 'garlic', qty: 1 },
  ]);
  addRecipe('cooking', 1, 0, 'Grind Chocolate Bar (Knife)', 'chocolate_dust', 1, [
    { itemId: 'chocolate_bar', qty: 1 },
  ]);

  // 13. Crafting, Dyeing, Studded Leather & Endgame Forging Assemblies
  addRecipe('crafting', 1, 0, 'Mix Clay & Water', 'soft_clay', 1, [
    { itemId: 'clay', qty: 1 },
    { itemId: 'bucket_of_water', qty: 1 },
  ]);
  addRecipe('crafting', 1, 0, 'Mix Dyes', 'orange_dye', 1, [
    { itemId: 'red_dye', qty: 1 },
    { itemId: 'yellow_dye', qty: 1 },
  ]);
  addRecipe('crafting', 1, 0, 'Mix Dyes', 'green_dye', 1, [
    { itemId: 'blue_dye', qty: 1 },
    { itemId: 'yellow_dye', qty: 1 },
  ]);
  addRecipe('crafting', 1, 0, 'Mix Dyes', 'purple_dye', 1, [
    { itemId: 'red_dye', qty: 1 },
    { itemId: 'blue_dye', qty: 1 },
  ]);
  addRecipe('crafting', 1, 0, 'Dye Equipment', 'orange_goblin_mail', 1, [
    { itemId: 'orange_dye', qty: 1 },
    { itemId: 'goblin_mail', qty: 1 },
  ]);
  addRecipe('crafting', 1, 0, 'Dye Equipment', 'blue_goblin_mail', 1, [
    { itemId: 'blue_dye', qty: 1 },
    { itemId: 'goblin_mail', qty: 1 },
  ]);
  addRecipe('crafting', 1, 0, 'Dye Wig', 'blonde_wig', 1, [
    { itemId: 'yellow_dye', qty: 1 },
    { itemId: 'wig', qty: 1 },
  ]);
  for (const [dyeId, capeId] of [
    ['green_dye', 'green_cape'],
    ['yellow_dye', 'yellow_cape'],
    ['orange_dye', 'orange_cape'],
    ['purple_dye', 'purple_cape'],
  ] as const) {
    addRecipe('crafting', 1, 0, 'Dye Equipment', capeId, 1, [
      { itemId: dyeId, qty: 1 },
      { itemId: 'black_cape', qty: 1 },
    ]);
  }
  addRecipe('crafting', 41, 40, 'Studded Leather Crafting', 'studded_body', 1, [
    { itemId: 'leather_body', qty: 1 },
    { itemId: 'steel_studs', qty: 1 },
  ]);
  addRecipe('crafting', 44, 42, 'Studded Leather Crafting', 'studded_chaps', 1, [
    { itemId: 'leather_chaps', qty: 1 },
    { itemId: 'steel_studs', qty: 1 },
  ]);
  addRecipe('crafting', 31, 120, 'Carve Dramen Staff (Knife)', 'dramen_staff', 1, [
    { itemId: 'dramen_branch', qty: 1 },
  ]);
  addRecipe('smithing', 75, 2000, 'Smith Dragonfire Shield (Hammer / Anvil)', 'dragonfire_shield', 1, [
    { itemId: 'draconic_visage', qty: 1 },
    { itemId: 'anti_dragon_shield', qty: 1 },
  ]);
  for (const [hiltId, gsId] of [
    ['armadyl_hilt', 'armadyl_godsword'],
    ['bandos_hilt', 'bandos_godsword'],
    ['saradomin_hilt', 'saradomin_godsword'],
    ['zamorak_hilt', 'zamorak_godsword'],
  ] as const) {
    addRecipe('smithing', 80, 1500, 'Forge Godsword (Hilt + Blade)', gsId, 1, [
      { itemId: hiltId, qty: 1 },
      { itemId: 'godsword_blade', qty: 1 },
    ]);
  }
  addRecipe('crafting', 1, 0, 'Combine Abyssal Whip & Whip Vine', 'abyssal_tentacle', 1, [
    { itemId: 'abyssal_whip', qty: 1 },
    { itemId: 'whip_vine', qty: 1 },
  ]);
  addRecipe('crafting', 1, 0, 'Assemble Skull Sceptre', 'strange_skull', 1, [
    { itemId: 'right_skull_half', qty: 1 },
    { itemId: 'left_skull_half', qty: 1 },
  ]);
  addRecipe('crafting', 1, 0, 'Assemble Skull Sceptre', 'runed_sceptre', 1, [
    { itemId: 'top_of_sceptre', qty: 1 },
    { itemId: 'bottom_of_sceptre', qty: 1 },
  ]);
  addRecipe('crafting', 1, 0, 'Assemble Skull Sceptre', 'skull_sceptre', 1, [
    { itemId: 'strange_skull', qty: 1 },
    { itemId: 'runed_sceptre', qty: 1 },
  ]);
  addRecipe('smithing', 1, 0, 'Forge Barronite Mace', 'barronite_mace', 1, [
    { itemId: 'barronite_head', qty: 1 },
    { itemId: 'barronite_handle', qty: 1 },
    { itemId: 'barronite_guard', qty: 1 },
  ]);
  addRecipe('crafting', 1, 0, 'Assemble Crandor Map', 'crandor_map', 1, [
    { itemId: 'crandor_map_melzar', qty: 1 },
    { itemId: 'crandor_map_thalzar', qty: 1 },
    { itemId: 'crandor_map_lozar', qty: 1 },
  ]);
  addRecipe('crafting', 1, 0, 'Poison Fish Food', 'poisoned_fish_food', 1, [
    { itemId: 'fish_food', qty: 1 },
    { itemId: 'poison', qty: 1 },
  ]);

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
  // G. Structured Clue Rewards, NPC Grants, World Gathering & Derived Consumption
  // --------------------------------------------------------------------------
  const itemClueRewards = new Map<string, WikiItemClueReward[]>();
  const itemNpcGrants = new Map<string, WikiItemNpcGrant[]>();
  const itemWorldGathering = new Map<string, WikiItemWorldGathering[]>();
  const itemDerivedFrom = new Map<string, WikiItemDerivedFrom[]>();
  const itemOtherSources = new Map<string, Map<string, WikiLocalizedText>>();

  const addOtherSource = (id: string, en: string, pt: string, es: string) => {
    if (!ITEMS_BY_ID[id]) return;
    if (!itemOtherSources.has(id)) itemOtherSources.set(id, new Map());
    itemOtherSources.get(id)!.set(en, { en, 'pt-BR': pt, es });
  };

  // G1. Beginner Clue Casket Rewards (with exact % and 1/N!) + Full Clue Table for Treasure Trails Guide
  const clueTableOut: WikiClueTableEntry[] = [];
  const totalClueWeight = BEGINNER_CLUE_REWARDS.reduce((s, r) => s + Math.max(0, r.weight), 0);
  if (totalClueWeight > 0) {
    for (const c of BEGINNER_CLUE_REWARDS) {
      const itDef = ITEMS_BY_ID[c.itemId];
      if (!itDef) continue;
      const chance = Number((c.weight / totalClueWeight).toFixed(5));
      const oneIn = Math.max(1, Math.round(totalClueWeight / Math.max(1, c.weight)));
      const f = atlas.frames[c.itemId] ?? atlas.frames['coins'];
      clueTableOut.push({
        tier: 'Beginner',
        itemId: c.itemId,
        itemName: itDef.name,
        icon: f ? [f.x, f.y] : [0, 0],
        value: itDef.value,
        minQty: c.minQty,
        maxQty: c.maxQty,
        weight: c.weight,
        chance,
        oneIn,
      });
      if (!itemClueRewards.has(c.itemId)) itemClueRewards.set(c.itemId, []);
      itemClueRewards.get(c.itemId)!.push({
        tier: 'Beginner',
        chance,
        oneIn,
        minQty: c.minQty,
        maxQty: c.maxQty,
      });
      addOtherSource(
        c.itemId,
        `Beginner Clue Scroll Reward Casket (1/${oneIn})`,
        `Recompensa de Clue scroll (beginner) — Reward casket (1/${oneIn})`,
        `Recompensa de Clue scroll (beginner) — Reward casket (1/${oneIn})`
      );
    }
  }
  clueTableOut.sort((a, b) => b.value - a.value || a.oneIn - b.oneIn || a.itemName.localeCompare(b.itemName));

  // G2. Barrows Chest, Defenders, Stronghold, Fire Cape
  for (const bId of BARROWS_REWARD_ITEMS) {
    addOtherSource(
      bId,
      'Barrows Reward Chest (Barrows Crypts)',
      'Baú de Recompensa de Barrows (Barrows Crypts)',
      'Cofre de Recompensa de Barrows (Barrows Crypts)'
    );
  }
  for (const dId of DEFENDER_LADDER) {
    addOtherSource(
      dId,
      "Warriors' Guild Cyclops (Progressive Defender Ladder)",
      "Cyclops da Warriors' Guild (Progressão de Defenders)",
      "Cyclops de Warriors' Guild (Progresión de Defenders)"
    );
  }
  addOtherSource(
    'fancy_boots',
    'Stronghold of Security F4: Cradle of Life',
    'Stronghold of Security 4º Andar: Cradle of Life',
    'Stronghold of Security Piso 4: Cradle of Life'
  );
  addOtherSource(
    'fighting_boots',
    'Stronghold of Security F4: Cradle of Life',
    'Stronghold of Security 4º Andar: Cradle of Life',
    'Stronghold of Security Piso 4: Cradle of Life'
  );
  addOtherSource(
    'fire_cape',
    'Defeat TzTok-Jad inside TzHaar Fight Cave',
    'Derrote TzTok-Jad dentro de TzHaar Fight Cave',
    'Derrota a TzTok-Jad dentro de TzHaar Fight Cave'
  );

  // G3. NPC Grants (20 Playable Lv99 Skillcapes, Explorer's ring 1, Combat Tutors, Quest-Obtained Items!)
  const questNameById = new Map<string, string>(QUESTS.map((q) => [q.id, q.name]));
  const addNpcGrant = (
    itemId: string,
    npcId: string,
    locId: string,
    opts?: {
      locKind?: WikiLocationKind;
      costGp?: number;
      requirement?: string;
      requirementPt?: string;
      requirementEs?: string;
      questId?: string;
    }
  ) => {
    const arch = NPC_BY_TYPE[npcId];
    if (!arch || !ITEMS_BY_ID[itemId]) return;
    const locKind: WikiLocationKind = opts?.locKind ?? (DUNGEON_BY_ID.has(locId) && locId !== 'zanaris' ? 'dungeon' : 'location');
    const locName = locKind === 'dungeon' ? (DUNGEON_BY_ID.get(locId)?.name ?? locId) : (LOCATION_BY_ID.get(locId)?.name ?? locId);
    if (!itemNpcGrants.has(itemId)) itemNpcGrants.set(itemId, []);
    itemNpcGrants.get(itemId)!.push({
      npcId: arch.typeId,
      npcName: arch.name,
      portrait: npcPortraitPath(arch.modelId),
      locationId: locId,
      locationName: locName,
      locationKind: locKind,
      ...(opts?.costGp !== undefined ? { costGp: opts.costGp } : {}),
      ...(opts?.requirement ? { requirement: opts.requirement, requirementPt: opts.requirementPt, requirementEs: opts.requirementEs } : {}),
      ...(opts?.questId ? { questId: opts.questId, questName: questNameById.get(opts.questId) ?? opts.questId } : {}),
    });
  };

  // 20 Playable Lv 99 Capes of Accomplishment (Wise Old Man, Draynor Village, 99,000 gp)
  for (const sc of PLAYABLE_SKILLCAPE_MAP) {
    addNpcGrant(sc.itemId, 'wise_old_man', 'draynor', {
      costGp: 99_000,
      requirement: `Level 99 ${sc.skillEn}`,
      requirementPt: `Nível 99 em ${sc.skillPt}`,
      requirementEs: `Nivel 99 en ${sc.skillEs}`,
    });
  }

  // Explorer's ring 1 (Hans, Lumbridge Castle Courtyard)
  addNpcGrant('explorers_ring_1', 'hans', 'lumbridge', {
    costGp: 0,
    requirement: "Complete Cook's Assistant, Sheep Shearer, The Restless Ghost & Rune Mysteries",
    requirementPt: "Conclua Cook's Assistant, Sheep Shearer, The Restless Ghost e Rune Mysteries",
    requirementEs: "Completa Cook's Assistant, Sheep Shearer, The Restless Ghost y Rune Mysteries",
  });

  // Lumbridge Combat Tutors
  addNpcGrant('training_sword', 'harlan_melee_tutor', 'lumbridge', {
    costGp: 0,
    requirement: 'Free starter melee weapon from Harlan',
    requirementPt: 'Arma corpo a corpo gratuita de Harlan',
    requirementEs: 'Arma cuerpo a cuerpo gratuita de Harlan',
  });
  addNpcGrant('training_shield', 'harlan_melee_tutor', 'lumbridge', {
    costGp: 0,
    requirement: 'Free starter shield from Harlan',
    requirementPt: 'Escudo inicial gratuito de Harlan',
    requirementEs: 'Escudo inicial gratuito de Harlan',
  });
  addNpcGrant('training_bow', 'nemarti_ranged_tutor', 'lumbridge', {
    costGp: 0,
    requirement: 'Free starter bow from Nemarti',
    requirementPt: 'Arco inicial gratuito de Nemarti',
    requirementEs: 'Arco inicial gratuito de Nemarti',
  });
  addNpcGrant('training_arrows', 'nemarti_ranged_tutor', 'lumbridge', {
    costGp: 0,
    requirement: 'Free starter arrows from Nemarti',
    requirementPt: 'Flechas iniciais gratuitas de Nemarti',
    requirementEs: 'Flechas iniciales gratuitas de Nemarti',
  });

  // Utility & Quest-Given NPC Grants
  addNpcGrant('strange_device', 'reldo', 'varrock', {
    costGp: 0,
    requirement: 'Ask Reldo for a Hot & Cold Clue Scroll device',
    requirementPt: 'Peça a Reldo o dispositivo Quente e Frio para Clue Scrolls',
    requirementEs: 'Pide a Reldo el dispositivo Frío y Caliente para Clue Scrolls',
  });
  addNpcGrant('woad_leaf', 'wyson_the_gardener', 'falador', {
    costGp: 20,
    requirement: 'Offer Wyson 20 coins in Falador Park for 2 Woad leaves',
    requirementPt: 'Ofereça 20 moedas a Wyson em Falador Park por 2 Woad leaves',
    requirementEs: 'Ofrece 20 monedas a Wyson en Falador Park por 2 Woad leaves',
  });
  addNpcGrant('anti_dragon_shield', 'duke_horacio', 'lumbridge', {
    costGp: 0,
    questId: 'dragon_slayer',
    requirement: 'Free from Duke Horacio on Lumbridge Castle 1st Floor (Dragon Slayer Stage 2+)',
    requirementPt: 'Gratuito com Duke Horacio no 1º andar de Lumbridge Castle (Dragon Slayer Estágio 2+)',
    requirementEs: 'Gratis con Duke Horacio en el 1.er piso de Lumbridge Castle (Dragon Slayer Etapa 2+)',
  });
  addNpcGrant('amulet_of_ghostspeak', 'father_urhney', 'lumbridge', {
    costGp: 0,
    questId: 'restless_ghost',
    requirement: 'Speak to Father Urhney in Lumbridge Swamp',
    requirementPt: 'Fale com Father Urhney em Lumbridge Swamp',
    requirementEs: 'Habla con Father Urhney en Lumbridge Swamp',
  });
  addNpcGrant('research_package', 'archmage_sedridor', 'wizards_tower_basement', {
    costGp: 0,
    questId: 'rune_mysteries',
    requirement: "Deliver Duke Horacio's Air Talisman to Archmage Sedridor",
    requirementPt: 'Entregue o Air talisman de Duke Horacio para Archmage Sedridor',
    requirementEs: 'Entrega el Air talisman de Duke Horacio a Archmage Sedridor',
  });
  addNpcGrant('research_notes', 'shop_aubury', 'varrock', {
    costGp: 0,
    questId: 'rune_mysteries',
    requirement: 'Deliver Research package to Aubury at Varrock Rune Shop',
    requirementPt: 'Entregue o Research package para Aubury na Rune Shop de Varrock',
    requirementEs: 'Entrega el Research package a Aubury en Varrock Rune Shop',
  });
  addNpcGrant('stake', 'dr_harlow', 'varrock', {
    costGp: 0,
    questId: 'vampyre_slayer',
    requirement: 'Give Dr. Harlow a Beer at the Blue Moon Inn',
    requirementPt: 'Dê uma Beer a Dr. Harlow na Blue Moon Inn',
    requirementEs: 'Dale una Beer a Dr. Harlow en Blue Moon Inn',
  });
  addNpcGrant('juliets_message', 'juliet', 'varrock', {
    costGp: 0,
    questId: 'romeo_and_juliet',
    requirement: 'Speak to Juliet upstairs west of Varrock Square',
    requirementPt: 'Fale com Juliet no andar de cima a oeste de Varrock Square',
    requirementEs: 'Habla con Juliet arriba al oeste de Varrock Square',
  });
  addNpcGrant('cadava_potion', 'shop_apothecary', 'varrock', {
    costGp: 0,
    questId: 'romeo_and_juliet',
    requirement: 'Bring Cadava berries (or 5 coins) to the Varrock Apothecary',
    requirementPt: 'Leve Cadava berries (ou 5 moedas) ao Varrock Apothecary',
    requirementEs: 'Lleva Cadava berries (o 5 monedas) a Varrock Apothecary',
  });
  addNpcGrant('silverlight_key_rovin', 'captain_rovin', 'varrock', {
    costGp: 0,
    questId: 'demon_slayer',
    requirement: 'Speak to Captain Rovin upstairs in Varrock Palace',
    requirementPt: 'Fale com Captain Rovin no andar de cima de Varrock Palace',
    requirementEs: 'Habla con Captain Rovin arriba en Varrock Palace',
  });
  addNpcGrant('silverlight_key_traiborn', 'wizard_traiborn', 'draynor', {
    costGp: 0,
    questId: 'demon_slayer',
    requirement: "Deliver 25 unnoted Bones to Wizard Traiborn in Wizards' Tower",
    requirementPt: "Entregue 25 Bones (não em nota) a Wizard Traiborn na Wizards' Tower",
    requirementEs: "Entrega 25 Bones (sin nota) a Wizard Traiborn en Wizards' Tower",
  });
  addNpcGrant('crandor_map_thalzar', 'oracle', 'barbarian_village', {
    costGp: 0,
    questId: 'dragon_slayer',
    requirement: 'Speak to the Oracle atop Ice Mountain',
    requirementPt: 'Fale com a Oracle no topo de Ice Mountain',
    requirementEs: 'Habla con la Oracle en la cima de Ice Mountain',
  });
  addNpcGrant('crandor_map_lozar', 'wormbrain', 'port_sarim', {
    costGp: 10_000,
    questId: 'dragon_slayer',
    requirement: 'Buy from Wormbrain in Port Sarim Jail (10,000 gp) or defeat him',
    requirementPt: 'Compre de Wormbrain em Port Sarim Jail (10.000 gp) ou derrote-o',
    requirementEs: 'Compra a Wormbrain en Port Sarim Jail (10.000 gp) o derrótalo',
  });
  addNpcGrant('shield_of_arrav_book', 'reldo', 'varrock', {
    costGp: 0,
    questId: 'shield_of_arrav',
    requirement: 'Start Shield of Arrav with Reldo in Varrock Palace Library',
    requirementPt: 'Inicie Shield of Arrav com Reldo na biblioteca de Varrock Palace',
    requirementEs: 'Comienza Shield of Arrav con Reldo en la biblioteca de Varrock Palace',
  });
  addNpcGrant('weapon_store_key', 'straven', 'varrock', {
    costGp: 0,
    questId: 'shield_of_arrav',
    requirement: 'Bring Intel report to Straven in the Phoenix Gang hideout',
    requirementPt: 'Entregue o Intel report a Straven no esconderijo da Phoenix Gang',
    requirementEs: 'Entrega el Intel report a Straven en el escondite de Phoenix Gang',
  });
  addNpcGrant('arrav_shield_left', 'straven', 'varrock', {
    costGp: 0,
    questId: 'shield_of_arrav',
    requirement: 'Join the Phoenix Gang via Straven in south-east Varrock',
    requirementPt: 'Entre na Phoenix Gang falando com Straven no sudeste de Varrock',
    requirementEs: 'Únete a Phoenix Gang hablando con Straven al sureste de Varrock',
  });
  addNpcGrant('arrav_shield_right', 'katrine', 'varrock', {
    costGp: 0,
    questId: 'shield_of_arrav',
    requirement: 'Deliver 2 Phoenix crossbows to Katrine in south-west Varrock',
    requirementPt: 'Entregue 2 Phoenix crossbows a Katrine no sudoeste de Varrock',
    requirementEs: 'Entrega 2 Phoenix crossbows a Katrine al suroeste de Varrock',
  });
  addNpcGrant('arrav_certificate', 'curator_haig_halen', 'varrock', {
    costGp: 0,
    questId: 'shield_of_arrav',
    requirement: 'Bring both Shield of Arrav halves to Curator Haig Halen at Varrock Museum',
    requirementPt: 'Leve ambas as metades do escudo a Curator Haig Halen no Varrock Museum',
    requirementEs: 'Lleva ambas mitades del escudo a Curator Haig Halen en Varrock Museum',
  });
  addNpcGrant('skin_paste', 'shop_aggie', 'draynor', {
    costGp: 0,
    questId: 'prince_ali_rescue',
    requirement: 'Bring Ashes, Pot of flour, Bucket of water & Redberries to Aggie',
    requirementPt: 'Leve Ashes, Pot of flour, Bucket of water e Redberries para Aggie',
    requirementEs: 'Lleva Ashes, Pot of flour, Bucket of water y Redberries a Aggie',
  });
  addNpcGrant('wig', 'captain_ned', 'draynor', {
    costGp: 0,
    questId: 'prince_ali_rescue',
    requirement: 'Bring 3 Balls of wool to Captain Ned in Draynor Village',
    requirementPt: 'Leve 3 Ball of wool para Captain Ned em Draynor Village',
    requirementEs: 'Lleva 3 Ball of wool a Captain Ned en Draynor Village',
  });
  addNpcGrant('soft_clay_imprint', 'lady_keli', 'draynor', {
    costGp: 0,
    questId: 'prince_ali_rescue',
    requirement: 'Ask Lady Keli to inspect her prison key while carrying Soft clay',
    requirementPt: 'Peça a Lady Keli para ver a chave da prisão carregando Soft clay',
    requirementEs: 'Pide a Lady Keli ver la llave de la prisión llevando Soft clay',
  });
  addNpcGrant('bronze_key', 'osman', 'al_kharid', {
    costGp: 0,
    questId: 'prince_ali_rescue',
    requirement: 'Deliver Key print and a Bronze bar to Osman in Al Kharid',
    requirementPt: 'Entregue Key print e uma Bronze bar para Osman em Al Kharid',
    requirementEs: 'Entrega Key print y una Bronze bar a Osman en Al Kharid',
  });
  addNpcGrant('blurite_sword', 'thurgo', 'port_sarim', {
    costGp: 0,
    questId: 'the_knights_sword',
    requirement: 'Bring 1 Blurite ore & 2 Iron bars to Thurgo at Mudskipper Point',
    requirementPt: 'Leve 1 Blurite ore e 2 Iron bar para Thurgo em Mudskipper Point',
    requirementEs: 'Lleva 1 Blurite ore y 2 Iron bar a Thurgo en Mudskipper Point',
  });
  addNpcGrant('chest_key', 'redbeard_frank', 'port_sarim', {
    costGp: 0,
    questId: 'pirates_treasure',
    requirement: 'Deliver Karamjan rum to Redbeard Frank at Port Sarim Docks',
    requirementPt: 'Entregue Karamjan rum a Redbeard Frank nas docas de Port Sarim',
    requirementEs: 'Entrega Karamjan rum a Redbeard Frank en los muelles de Port Sarim',
  });
  addNpcGrant('manor_key', 'abigale', 'lumbridge', {
    costGp: 0,
    questId: 'misthalin_mystery',
    requirement: 'Start Misthalin Mystery with Abigale south of Lumbridge Swamp',
    requirementPt: 'Inicie Misthalin Mystery com Abigale ao sul de Lumbridge Swamp',
    requirementEs: 'Inicia Misthalin Mystery con Abigale al sur de Lumbridge Swamp',
  });
  addNpcGrant('emerald_key', 'abigale', 'lumbridge', {
    costGp: 0,
    questId: 'misthalin_mystery',
    requirement: 'Progress through the Misthalin Mystery investigation with Abigale',
    requirementPt: 'Avance na investigação de Misthalin Mystery com Abigale',
    requirementEs: 'Avanza en la investigación de Misthalin Mystery con Abigale',
  });
  addNpcGrant('hand_mirror', 'abigale', 'lumbridge', {
    costGp: 0,
    questId: 'misthalin_mystery',
    requirement: 'Obtained from Abigale during Misthalin Mystery',
    requirementPt: 'Obtido de Abigale durante Misthalin Mystery',
    requirementEs: 'Obtenido de Abigale durante Misthalin Mystery',
  });
  addNpcGrant('treasure_scroll', 'veos', 'lumbridge', {
    costGp: 0,
    questId: 'x_marks_the_spot',
    requirement: 'Start X Marks the Spot by speaking to Veos in Lumbridge',
    requirementPt: 'Inicie X Marks the Spot falando com Veos em Lumbridge',
    requirementEs: 'Inicia X Marks the Spot hablando con Veos en Lumbridge',
  });
  addNpcGrant('antique_lamp_300', 'veos', 'port_sarim', {
    costGp: 0,
    questId: 'x_marks_the_spot',
    requirement: 'Deliver Ancient casket to Veos at Port Sarim (300 XP in any F2P skill)',
    requirementPt: 'Entregue Ancient casket a Veos em Port Sarim (300 XP em qualquer perícia)',
    requirementEs: 'Entrega Ancient casket a Veos en Port Sarim (300 XP en cualquier habilidad)',
  });

  // G4. World Gathering, Thieving Stalls, Mage Arena Statues & Quest World Objects
  const addGathering = (itemId: string, entry: WikiItemWorldGathering) => {
    if (!ITEMS_BY_ID[itemId]) return;
    if (!itemWorldGathering.has(itemId)) itemWorldGathering.set(itemId, []);
    itemWorldGathering.get(itemId)!.push(entry);
  };

  addGathering('bucket_of_milk', {
    method: 'Milk a Dairy Cow with an empty Bucket',
    methodPt: 'Ordenhe uma Dairy Cow com um Bucket vazio',
    methodEs: 'Ordeña una Dairy Cow con un Bucket vacío',
    locationId: 'lumbridge',
    locationName: 'Lumbridge',
    locationKind: 'location',
    notes: 'Found in the cow pasture east of Lumbridge across River Lum.',
    notesPt: 'Encontrada no pasto de vacas a leste de Lumbridge, cruzando River Lum.',
    notesEs: 'Se encuentra en el pastizal de vacas al este de Lumbridge, cruzando River Lum.',
  });
  addGathering('wheat', {
    method: 'Pick Wheat in wheat fields',
    methodPt: 'Colha Wheat nos campos de trigo',
    methodEs: 'Recoge Wheat en los campos de trigo',
    locationId: 'lumbridge',
    locationName: 'Lumbridge',
    locationKind: 'location',
    notes: 'Grind at Mill Lane Mill to make Pot of flour.',
    notesPt: 'Moa em Mill Lane Mill para produzir Pot of flour.',
    notesEs: 'Muélelo en Mill Lane Mill para hacer Pot of flour.',
  });
  addGathering('pot_of_flour', {
    method: 'Mill Grain at Mill Lane Mill & collect with a Pot',
    methodPt: 'Moa Grain em Mill Lane Mill e colete com um Pot',
    methodEs: 'Muele Grain en Mill Lane Mill y recógelo con un Pot',
    locationId: 'lumbridge',
    locationName: 'Lumbridge',
    locationKind: 'location',
  });
  addGathering('wool', {
    method: 'Shear Sheep using Shears',
    methodPt: 'Tosquie Sheep usando Shears',
    methodEs: 'Esquila Sheep usando Shears',
    locationId: 'lumbridge',
    locationName: 'Lumbridge',
    locationKind: 'location',
    notes: "Spin Wool into Ball of wool on Lumbridge Castle's 1st-floor Spinning Wheel.",
    notesPt: 'Fie Wool em Ball of wool na Roda de Fiar do 1º andar de Lumbridge Castle.',
    notesEs: 'Hila Wool en Ball of wool en la Rueca del 1.er piso de Lumbridge Castle.',
  });
  addGathering('onion', {
    method: 'Pick Onions from garden patches',
    methodPt: 'Colha Onion em hortas pelo mundo',
    methodEs: 'Recoge Onion en huertos del mundo',
    locationId: 'lumbridge',
    locationName: 'Lumbridge',
    locationKind: 'location',
    notes: 'Grows behind Fred the Farmer’s house (Lumbridge) and in Rimmington.',
    notesPt: 'Cresce atrás da casa de Fred the Farmer (Lumbridge) e em Rimmington.',
    notesEs: 'Crece detrás de la casa de Fred the Farmer (Lumbridge) y en Rimmington.',
  });
  addGathering('draynor_cabbage', {
    method: 'Pick Cabbage from Draynor Manor grounds',
    methodPt: 'Colha Cabbage nos jardins de Draynor Manor',
    methodEs: 'Recoge Cabbage en los jardines de Draynor Manor',
    locationId: 'draynor',
    locationName: 'Draynor Village',
    locationKind: 'location',
  });
  for (const [waterId, emptyName] of [
    ['bowl_of_water', 'Bowl'],
    ['bucket_of_water', 'Bucket'],
    ['jug_of_water', 'Jug'],
    ['vial_of_water', 'Vial'],
  ] as const) {
    addGathering(waterId, {
      method: `Use an empty ${emptyName} on any Fountain, Sink, or Well`,
      methodPt: `Use um ${emptyName} vazio em qualquer Fonte, Pia ou Poço`,
      methodEs: `Usa un ${emptyName} vacío en cualquier Fuente, Fregadero o Pozo`,
      locationId: 'lumbridge',
      locationName: 'Lumbridge',
      locationKind: 'location',
    });
  }
  addGathering('birds_nest', {
    method: 'Bonus drop while Woodcutting any tree',
    methodPt: 'Drop bônus ao cortar qualquer árvore (Corte de Lenha)',
    methodEs: 'Botín adicional al talar cualquier árbol (Tala)',
    skillId: 'woodcutting',
    reqLevel: 1,
    locationId: 'draynor',
    locationName: 'Draynor Village',
    locationKind: 'location',
  });
  addGathering('mark_of_grace', {
    method: 'Bonus drop on Agility Rooftop laps',
    methodPt: 'Drop bônus ao completar voltas em pistas de Agilidade',
    methodEs: 'Botín adicional al completar vueltas de Agilidad',
    skillId: 'agility',
    reqLevel: 10,
    locationId: 'draynor',
    locationName: 'Draynor Village',
    locationKind: 'location',
  });
  addGathering('cup_of_tea', {
    method: 'Steal from the Varrock East Tea Stall',
    methodPt: 'Furtar na Barraca de Chá de Varrock Leste',
    methodEs: 'Robar en el Puesto de Té de Varrock Este',
    skillId: 'thieving',
    reqLevel: 5,
    xp: 16,
    locationId: 'varrock',
    locationName: 'Varrock',
    locationKind: 'location',
  });
  addGathering('chocolate_slice', {
    method: 'Steal from a Bakery Stall (or eat Chocolate cake)',
    methodPt: 'Furtar na Barraca de Padaria (ou comer Chocolate cake)',
    methodEs: 'Robar en el Puesto de Panadería (o comer Chocolate cake)',
    skillId: 'thieving',
    reqLevel: 5,
    xp: 16,
    locationId: 'varrock',
    locationName: 'Varrock',
    locationKind: 'location',
  });
  addGathering('silk', {
    method: 'Steal from the Al Kharid Silk Stall',
    methodPt: 'Furtar na Barraca de Seda de Al Kharid',
    methodEs: 'Robar en el Puesto de Seda de Al Kharid',
    skillId: 'thieving',
    reqLevel: 20,
    xp: 24,
    locationId: 'al_kharid',
    locationName: 'Al Kharid',
    locationKind: 'location',
  });
  for (const [capeId, godName] of [
    ['god_cape_saradomin', 'Saradomin'],
    ['god_cape_guthix', 'Guthix'],
    ['god_cape_zamorak', 'Zamorak'],
  ] as const) {
    addGathering(capeId, {
      method: `Pray at the ${godName} Statue in the Chamber of the Three Gods`,
      methodPt: `Reze na estátua de ${godName} na Chamber of the Three Gods`,
      methodEs: `Reza ante la estatua de ${godName} en Chamber of the Three Gods`,
      skillId: 'magic',
      reqLevel: 60,
      locationId: 'mage_bank_cavern',
      locationName: 'Mage Bank Underground Cavern',
      locationKind: 'dungeon',
      notes: 'Step into the Sparkling Pool inside Mage Bank Underground Cavern (100% safe zone).',
      notesPt: 'Entre na piscina azul brilhante dentro da Mage Bank Underground Cavern (zona 100% segura).',
      notesEs: 'Sumérgete en el estanque brillante dentro de Mage Bank Underground Cavern (zona 100% segura).',
    });
  }
  addGathering('reward_casket_beginner', {
    method: 'Complete a Clue scroll (beginner) by digging with a Spade',
    methodPt: 'Conclua uma Clue scroll (beginner) cavando com uma Spade',
    methodEs: 'Completa un Clue scroll (beginner) cavando con una Spade',
    notes: 'Open to roll 1–3 rewards from the 70-item Beginner Clue table (incl. Trimmed & God armour!).',
    notesPt: 'Abra para sortear 1–3 prêmios da tabela de 70 itens Beginner Clue (incl. armaduras (t), (g) e deuses!).',
    notesEs: 'Ábrelo para obtener 1–3 premios de la tabla de 70 objetos Beginner Clue (¡incl. armaduras (t), (g) y dioses!).',
  });
  for (const [enchId, rawName] of [
    ['raw_bear_meat_enchanted', 'Raw bear meat'],
    ['raw_beef_enchanted', 'Raw beef'],
    ['raw_chicken_enchanted', 'Raw chicken'],
    ['raw_rat_meat_enchanted', 'Raw rat meat'],
  ] as const) {
    addGathering(enchId, {
      method: `Dip ${rawName} into the Cauldron of Thunder (Druidic Ritual)`,
      methodPt: `Mergulhe ${rawName} no Cauldron of Thunder (Druidic Ritual)`,
      methodEs: `Sumerge ${rawName} en el Cauldron of Thunder (Druidic Ritual)`,
      locationId: 'taverley_dungeon',
      locationName: 'Taverley Dungeon',
      locationKind: 'dungeon',
    });
  }
  addGathering('muddy_skull', {
    method: "Search the Altar in Wizards' Tower Basement (The Restless Ghost)",
    methodPt: "Vasculhe o altar no Wizards' Tower Basement (The Restless Ghost)",
    methodEs: "Registra el altar en Wizards' Tower Basement (The Restless Ghost)",
    locationId: 'wizards_tower_basement',
    locationName: "Wizards' Tower Basement",
    locationKind: 'dungeon',
  });
  addGathering('fish_food', {
    method: "Take from Professor Oddenstein's lab bench in Draynor Manor (Ernest the Chicken)",
    methodPt: 'Pegue na bancada do laboratório de Professor Oddenstein em Draynor Manor (Ernest the Chicken)',
    methodEs: 'Toma de la mesa de laboratorio de Professor Oddenstein en Draynor Manor (Ernest the Chicken)',
    locationId: 'draynor',
    locationName: 'Draynor Village',
    locationKind: 'location',
  });
  addGathering('pressure_gauge', {
    method: 'Use Poisoned fish food on the Draynor Manor Fountain (Ernest the Chicken)',
    methodPt: 'Use Poisoned fish food na Draynor Manor Fountain (Ernest the Chicken)',
    methodEs: 'Usa Poisoned fish food en Draynor Manor Fountain (Ernest the Chicken)',
    locationId: 'draynor',
    locationName: 'Draynor Village',
    locationKind: 'location',
  });
  addGathering('sword_portrait', {
    method: "Search Sir Vyvin's upstairs cupboard in White Knights' Castle (The Knight's Sword)",
    methodPt: "Vasculhe o armário no andar de cima de White Knights' Castle (The Knight's Sword)",
    methodEs: "Registra el armario del piso superior en White Knights' Castle (The Knight's Sword)",
    locationId: 'falador',
    locationName: 'Falador',
    locationKind: 'location',
  });
  addGathering('phoenix_crossbow', {
    method: 'Search the Phoenix Weapon Store crate with Weapon store key (Shield of Arrav)',
    methodPt: 'Vasculhe o caixote do depósito da Phoenix Gang com a Weapon store key (Shield of Arrav)',
    methodEs: 'Registra la caja del almacén de Phoenix Gang con Weapon store key (Shield of Arrav)',
    locationId: 'varrock',
    locationName: 'Varrock',
    locationKind: 'location',
  });
  addGathering('pirate_message', {
    method: "Unlock the upstairs chest in Varrock's Blue Moon Inn with Chest key (Pirate's Treasure)",
    methodPt: "Destranque o baú no andar de cima da Blue Moon Inn com Chest key (Pirate's Treasure)",
    methodEs: "Abre el cofre del piso superior de Blue Moon Inn con Chest key (Pirate's Treasure)",
    locationId: 'varrock',
    locationName: 'Varrock',
    locationKind: 'location',
  });
  addGathering('mysterious_orb', {
    method: 'Dig with a Spade south of Draynor Jail during X Marks the Spot',
    methodPt: 'Cave com uma Spade ao sul da prisão de Draynor durante X Marks the Spot',
    methodEs: 'Cava con una Spade al sur de la prisión de Draynor durante X Marks the Spot',
    locationId: 'draynor',
    locationName: 'Draynor Village',
    locationKind: 'location',
  });
  addGathering('ancient_casket', {
    method: 'Dig with a Spade inside the Draynor Pig Pen during X Marks the Spot',
    methodPt: 'Cave com uma Spade no cercado de porcos de Draynor durante X Marks the Spot',
    methodEs: 'Cava con una Spade en el corral de cerdos de Draynor durante X Marks the Spot',
    locationId: 'draynor',
    locationName: 'Draynor Village',
    locationKind: 'location',
  });

  // G5. Derived From Consumption: Partial-Dose Potions, Multi-Bite Foods, Burnt Foods & Empty Containers
  const addDerived = (itemId: string, entry: WikiItemDerivedFrom) => {
    if (!ITEMS_BY_ID[itemId] || !ITEMS_BY_ID[entry.parentItemId]) return;
    if (!itemDerivedFrom.has(itemId)) itemDerivedFrom.set(itemId, []);
    itemDerivedFrom.get(itemId)!.push(entry);
  };

  const potionPrefixes = [
    'attack_potion',
    'strength_potion',
    'defence_potion',
    'super_attack',
    'super_strength',
    'super_defence',
    'prayer_potion',
    'energy_potion',
    'super_energy',
    'antifire_potion',
    'saradomin_brew',
    'super_restore',
  ];
  for (const base of potionPrefixes) {
    for (const [dose, parentDose] of [
      [3, 4],
      [2, 3],
      [1, 2],
    ] as const) {
      const childId = `${base}_${dose}`;
      const parentId = `${base}_${parentDose}`;
      if (ITEMS_BY_ID[childId] && ITEMS_BY_ID[parentId]) {
        const pName = itemName(parentId);
        addDerived(childId, {
          kind: 'potion_dose',
          parentItemId: parentId,
          parentItemName: pName,
          note: `Drink 1 dose from ${pName}.`,
          notePt: `Beba 1 dose de ${pName}.`,
          noteEs: `Bebe 1 dosis de ${pName}.`,
        });
      }
    }
  }

  const multiBiteFoods: readonly [string, string][] = [
    ['cake_2_3', 'cake'],
    ['slice_of_cake', 'cake_2_3'],
    ['chocolate_cake_2_3', 'chocolate_cake'],
    ['chocolate_slice', 'chocolate_cake_2_3'],
    ['half_meat_pie', 'meat_pie'],
    ['half_apple_pie', 'apple_pie'],
    ['half_redberry_pie', 'redberry_pie'],
    ['half_plain_pizza', 'plain_pizza'],
    ['half_meat_pizza', 'meat_pizza'],
    ['half_anchovy_pizza', 'anchovy_pizza'],
  ];
  for (const [childId, parentId] of multiBiteFoods) {
    const pName = itemName(parentId);
    addDerived(childId, {
      kind: 'food_bite',
      parentItemId: parentId,
      parentItemName: pName,
      note: `Eat 1 bite from ${pName}.`,
      notePt: `Coma 1 pedaço de ${pName}.`,
      noteEs: `Come 1 porción de ${pName}.`,
    });
  }

  const burntFoods: readonly [string, string][] = [
    ['burnt_shrimps', 'raw_shrimps'],
    ['burnt_anchovies', 'raw_anchovies'],
    ['burnt_fish', 'raw_trout'],
    ['burnt_lobster', 'raw_lobster'],
    ['burnt_bread', 'bread_dough'],
    ['burnt_meat', 'raw_beef'],
  ];
  for (const [burntId, rawId] of burntFoods) {
    const rName = itemName(rawId);
    addDerived(burntId, {
      kind: 'burnt_food',
      parentItemId: rawId,
      parentItemName: rName,
      note: `Accidentally burn ${rName} while Cooking on a Range or Fire.`,
      notePt: `Queime ${rName} acidentalmente ao cozinhar em um Fogão ou Fogueira.`,
      noteEs: `Quema ${rName} por accidente al cocinar en una Cocina o Fogata.`,
    });
  }

  addDerived('jug_of_bad_wine', {
    kind: 'unfermented',
    parentItemId: 'grapes',
    parentItemName: itemName('grapes'),
    note: 'Failed fermentation when combining Grapes with Jug of water below Level 68 Cooking.',
    notePt: 'Fermentação falha ao combinar Grapes com Jug of water abaixo do Nível 68 de Culinária.',
    noteEs: 'Fermentación fallida al combinar Grapes con Jug of water por debajo del Nivel 68 de Cocina.',
  });
  addDerived('beer_glass', {
    kind: 'container',
    parentItemId: 'beer',
    parentItemName: itemName('beer'),
    note: 'Empty glass left behind after drinking Beer.',
    notePt: 'Copo vazio obtido após beber Beer.',
    noteEs: 'Vaso vacío obtenido al beber Beer.',
  });
  addDerived('empty_cup', {
    kind: 'container',
    parentItemId: 'cup_of_tea',
    parentItemName: itemName('cup_of_tea'),
    note: 'Empty cup left behind after drinking a Cup of tea.',
    notePt: 'Xícara vazia obtida após beber Cup of tea.',
    noteEs: 'Taza vacía obtenida al beber Cup of tea.',
  });

  // --------------------------------------------------------------------------
  // H. Quest Bidirectional Index (Items <-> Quests <-> NPCs <-> Locations)
  // --------------------------------------------------------------------------
  const itemUsedInQuests = new Map<string, WikiItemQuestUse[]>();
  const addItemQuestUse = (itemId: string, questId: string, role: WikiItemQuestUse['role'], qty: number) => {
    if (!ITEMS_BY_ID[itemId]) return;
    const qName = questNameById.get(questId);
    if (!qName) return;
    if (!itemUsedInQuests.has(itemId)) itemUsedInQuests.set(itemId, []);
    const list = itemUsedInQuests.get(itemId)!;
    if (list.some((x) => x.questId === questId && x.role === role)) return;
    list.push({ questId, questName: qName, role, qty });
  };

  // Register quest-obtained items from npcGrants + worldGathering/quest-drops
  for (const [itId, grants] of itemNpcGrants) {
    for (const g of grants) {
      if (g.questId) addItemQuestUse(itId, g.questId, 'obtained', 1);
    }
  }
  const extraQuestObtained: readonly [string, string][] = [
    ['orange_goblin_mail', 'goblin_diplomacy'],
    ['blue_goblin_mail', 'goblin_diplomacy'],
    ['muddy_skull', 'restless_ghost'],
    ['crandor_map_melzar', 'dragon_slayer'],
    ['crandor_map', 'dragon_slayer'],
    ['fish_food', 'ernest_the_chicken'],
    ['poisoned_fish_food', 'ernest_the_chicken'],
    ['rubber_tube', 'ernest_the_chicken'],
    ['pressure_gauge', 'ernest_the_chicken'],
    ['intel_report', 'shield_of_arrav'],
    ['phoenix_crossbow', 'shield_of_arrav'],
    ['draynor_cabbage', 'black_knights_fortress'],
    ['sword_portrait', 'the_knights_sword'],
    ['pirate_message', 'pirates_treasure'],
    ['rats_tail', 'witchs_potion'],
    ['mysterious_orb', 'x_marks_the_spot'],
    ['ancient_casket', 'x_marks_the_spot'],
    ['raw_bear_meat_enchanted', 'druidic_ritual'],
    ['raw_beef_enchanted', 'druidic_ritual'],
    ['raw_chicken_enchanted', 'druidic_ritual'],
    ['raw_rat_meat_enchanted', 'druidic_ritual'],
  ];
  for (const [itId, qId] of extraQuestObtained) {
    addItemQuestUse(itId, qId, 'obtained', 1);
  }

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
    const grants = itemNpcGrants.get(itemId);
    if (grants && grants.length > 0 && parts.length < 2) {
      parts.push(`From ${grants[0].npcName} in ${grants[0].locationName}`);
    }
    const gath = itemWorldGathering.get(itemId);
    if (gath && gath.length > 0 && parts.length < 2) {
      parts.push(gath[0].method);
    }
    const dropped = itemDroppedBy.get(itemId);
    if (dropped && dropped.length > 0 && parts.length < 2) {
      const best = [...dropped].sort((a, b) => b.chance - a.chance)[0];
      parts.push(`Dropped by ${best.name} (Lv ${best.combatLevel})`);
    }
    const other = itemOtherSources.get(itemId);
    if (other && other.size > 0 && parts.length === 0) {
      parts.push([...other.keys()][0]);
    }
    if (parts.length === 0) {
      return 'Obtained during the quest or traded on the Grand Exchange.';
    }
    return parts.slice(0, 2).join(' · ');
  }

  const npcSearchPairs = NPC_ARCHETYPES.filter(
    (a) =>
      a.name.length >= 5 &&
      ![
        'Guard',
        'Man',
        'Woman',
        'Farmer',
        'Goblin',
        'Chicken',
        'Sheep',
        'Spider',
        'Rat',
        'Ghost',
        'Monk',
        'Pirate',
        'Dwarf',
        'Wizard',
        'Knight',
        'Banker',
      ].includes(a.name)
  ).map((a) => ({ typeId: a.typeId, name: a.name, lower: a.name.toLowerCase() }));

  const questsOut: WikiQuest[] = QUESTS.map((q) => {
    const helper = QUEST_HELPER_DEFS[q.id];
    const startArch = NPC_BY_TYPE[q.startNpcId];
    const startModelId = startArch?.modelId ?? 'guide';
    const startCoords: [number, number, number] = helper
      ? [helper.startPlane, helper.startX, helper.startZ]
      : [0, 450, 825];
    const startPlace = helper
      ? resolvePlaceAt(helper.startX, helper.startZ)
      : {
          id: resolveLocationSlug(q.startLocation),
          name: LOCATION_BY_ID.get(resolveLocationSlug(q.startLocation))?.name ?? 'Lumbridge',
          kind: 'location' as WikiLocationKind,
          zoneName: q.startLocation,
        };
    const startLocationId =
      startPlace.kind === 'dungeon'
        ? DUNGEON_BY_ID.get(startPlace.id)?.parentLocationId ?? resolveLocationSlug(q.startLocation)
        : startPlace.id;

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
      addItemQuestUse(ri.itemId, q.id, 'required', ri.qty);
    }

    const itemRewards = (q.rewards.items ?? []).map((it) => {
      addItemQuestUse(it.itemId, q.id, 'reward', it.qty);
      return {
        itemId: it.itemId,
        itemName: itemName(it.itemId),
        qty: it.qty,
      };
    });

    const involvedNpcMap = new Map<string, WikiQuestNpcRef>();
    const addInvolvedNpc = (typeId: string, role: 'starter' | 'involved') => {
      const arch = NPC_BY_TYPE[typeId];
      if (!arch) return;
      const canonId = arch.typeId;
      const existing = involvedNpcMap.get(canonId);
      if (!existing || role === 'starter') {
        involvedNpcMap.set(canonId, {
          typeId: canonId,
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
      const stNpc = st.targetNpcId ? NPC_BY_TYPE[st.targetNpcId] : undefined;
      if (stNpc) {
        addInvolvedNpc(stNpc.typeId, stNpc.typeId === q.startNpcId ? 'starter' : 'involved');
      }
      const subSteps: WikiQuestWalkthroughSubStep[] = (st.subSteps ?? []).map((sub) => {
        const subPlace = resolvePlaceAt(sub.x, sub.z);
        addRelatedPlace(subPlace.id, subPlace.name, subPlace.kind, false);
        const subNpc = sub.targetNpcId ? NPC_BY_TYPE[sub.targetNpcId] : undefined;
        if (subNpc) {
          addInvolvedNpc(subNpc.typeId, subNpc.typeId === q.startNpcId ? 'starter' : 'involved');
        }
        return {
          id: sub.id,
          hint: sub.hint,
          ...(sub.hintPt ? { hintPt: sub.hintPt } : {}),
          ...(sub.hintEs ? { hintEs: sub.hintEs } : {}),
          ...(sub.actionVerb ? { actionVerb: sub.actionVerb } : {}),
          targetName: sub.targetName,
          ...(subNpc
            ? {
                targetNpcId: subNpc.typeId,
                targetNpcName: subNpc.name,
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
        ...(stNpc ? { targetNpcId: stNpc.typeId, targetNpcName: stNpc.name } : {}),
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

    const allJournalText = Object.values(q.stageJournal).flat().join(' ').toLowerCase();
    for (const cand of npcSearchPairs) {
      if (allJournalText.includes(cand.lower)) {
        addInvolvedNpc(cand.typeId, cand.typeId === q.startNpcId ? 'starter' : 'involved');
      }
    }

    for (const ref of involvedNpcMap.values()) {
      if (!npcInvolvedQuests.has(ref.typeId)) npcInvolvedQuests.set(ref.typeId, []);
      npcInvolvedQuests.get(ref.typeId)!.push({
        questId: q.id,
        questName: q.name,
        role: ref.role,
      });
    }

    const stepCount = walkthroughSteps.length || q.completeStage;
    const length: WikiQuest['length'] =
      helper?.length ??
      (q.id === 'dragon_slayer' || q.id === 'prince_ali_rescue' || stepCount >= 5
        ? 'Long'
        : stepCount <= 2 && requiredItems.length <= 3
          ? 'Short'
          : 'Medium');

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

    return {
      id: q.id,
      name: q.name,
      difficulty: q.difficulty,
      length,
      startNpcId: startArch?.typeId ?? q.startNpcId,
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
      recommendedItems: [...recMap.values()],
      involvedNpcs: [...involvedNpcMap.values()].sort((a, b) =>
        a.role === 'starter' ? -1 : b.role === 'starter' ? 1 : a.name.localeCompare(b.name)
      ),
      relatedLocations: [...relatedLocMap.values()],
      walkthroughSteps,
      xpRewards: q.rewards.xp ?? {},
      itemRewards,
      unlockText: q.rewards.unlockText ?? null,
      stages: q.stageJournal,
    };
  });

  // --------------------------------------------------------------------------
  // I. Items (854/854 Accounted For — 100% Real Sources OR Explicit Unobtainable!)
  // --------------------------------------------------------------------------
  const itemsOut: WikiItem[] = ALL_ITEMS.map((it) => {
    const f = atlas.frames[it.id] ?? atlas.frames['coins'];
    const droppedBy = (itemDroppedBy.get(it.id) ?? []).sort((a, b) => b.chance - a.chance);
    const soldBy = itemSoldBy.get(it.id) ?? [];
    const usedInQuests = itemUsedInQuests.get(it.id) ?? [];
    const createdBy = (itemCreatedBy.get(it.id) ?? []).sort((a, b) => a.level - b.level);
    const usedInRecipes = (itemUsedInRecipes.get(it.id) ?? []).sort((a, b) => a.level - b.level);
    const groundSpawns = itemGroundSpawns.get(it.id) ?? [];
    const usedBySpells = (itemUsedBySpells.get(it.id) ?? []).sort((a, b) => a.level - b.level);
    const clueRewards = itemClueRewards.get(it.id) ?? [];
    const npcGrants = itemNpcGrants.get(it.id) ?? [];
    const worldGathering = itemWorldGathering.get(it.id) ?? [];
    const derivedFrom = itemDerivedFrom.get(it.id) ?? [];
    const otherSourcesLoc = [...(itemOtherSources.get(it.id)?.values() ?? [])];
    const otherSources = otherSourcesLoc.map((o) => o.en);

    const hasQuestAcquisition = usedInQuests.some((q) => q.role === 'reward' || q.role === 'obtained');
    const hasRealSource =
      droppedBy.length > 0 ||
      soldBy.length > 0 ||
      createdBy.length > 0 ||
      groundSpawns.length > 0 ||
      clueRewards.length > 0 ||
      npcGrants.length > 0 ||
      worldGathering.length > 0 ||
      derivedFrom.length > 0 ||
      otherSources.length > 0 ||
      hasQuestAcquisition;

    const obtainable = hasRealSource;
    const unobtainableReason = obtainable ? undefined : (UNOBTAINABLE_REASONS[it.id] ?? DEFAULT_UNOBTAINABLE);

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
      obtainable,
      ...(unobtainableReason ? { unobtainableReason } : {}),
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
      droppedBy,
      soldBy,
      usedInQuests,
      createdBy,
      usedInRecipes,
      groundSpawns,
      usedBySpells,
      clueRewards,
      npcGrants,
      worldGathering,
      derivedFrom,
      otherSources,
      ...(otherSourcesLoc.length > 0 ? { otherSourcesLocalized: otherSourcesLoc } : {}),
    };
  });

  // Strict Wave 19 Invariant: 100.0% of items MUST be accounted for (obtainable with real source XOR unobtainable with trilingual reason)
  const unexplainedItems = itemsOut.filter((it) => {
    const hasQuestAcq = it.usedInQuests.some((q) => q.role === 'reward' || q.role === 'obtained');
    const hasSrc =
      it.droppedBy.length > 0 ||
      it.soldBy.length > 0 ||
      it.createdBy.length > 0 ||
      it.groundSpawns.length > 0 ||
      it.clueRewards.length > 0 ||
      it.npcGrants.length > 0 ||
      it.worldGathering.length > 0 ||
      it.derivedFrom.length > 0 ||
      it.otherSources.length > 0 ||
      hasQuestAcq;
    if (it.obtainable !== hasSrc) return true;
    if (!it.obtainable) {
      const r = it.unobtainableReason;
      if (!r || !r.en || !r['pt-BR'] || !r.es) return true;
    }
    return false;
  });
  if (unexplainedItems.length > 0) {
    throw new Error(
      `[build-wiki-data] Invariant violation: ${unexplainedItems.length} unexplained items: ${unexplainedItems.map((i) => i.id).join(', ')}`
    );
  }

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
        entry = { kind: fac.kind, label: fac.label, labelPt: fac.labelPt, labelEs: fac.labelEs, count: 0, coords: [] };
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
    const canonId = NPC_BY_TYPE[s.typeId]?.typeId ?? s.typeId;
    const dung = findDungeonAt(s.x, s.z);
    if (dung) {
      const db = dungBuckets.get(dung.id)!;
      db.npcCounts.set(canonId, (db.npcCounts.get(canonId) ?? 0) + 1);
      if (dung.id === 'zanaris') {
        const zb = locBuckets.get('zanaris')!;
        zb.npcCounts.set(canonId, (zb.npcCounts.get(canonId) ?? 0) + 1);
      }
    } else {
      const place = resolvePlaceAt(s.x, s.z);
      const lb = locBuckets.get(place.id);
      if (lb) lb.npcCounts.set(canonId, (lb.npcCounts.get(canonId) ?? 0) + 1);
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
  // L. Build All 14 Trilingual First-Class Locations (`WikiLocation[]`)
  // --------------------------------------------------------------------------
  const locationsOut: WikiLocation[] = LOCATION_SPECS.map((spec) => {
    const b = locBuckets.get(spec.id)!;
    const allRefs: WikiLocationNpcRef[] = [...b.npcCounts.entries()].map(([typeId, count]) => {
      const a = NPC_BY_TYPE[typeId];
      const sid = a ? resolveShopId(a.typeId, a.shopId) ?? null : null;
      return {
        typeId: a?.typeId ?? typeId,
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

    const catI18n = LOC_CATEGORY_I18N[spec.category];

    return {
      id: spec.id,
      name: spec.name,
      region: spec.region,
      category: spec.category,
      categoryPt: catI18n.pt,
      categoryEs: catI18n.es,
      image: `/assets/wiki/locations/${spec.id}.webp`,
      safeZone: spec.safeZone,
      centerCoords: spec.centerCoords,
      summary: spec.summary,
      summaryPt: spec.summaryPt,
      summaryEs: spec.summaryEs,
      description: spec.description,
      descriptionPt: spec.descriptionPt,
      descriptionEs: spec.descriptionEs,
      subAreas: spec.subAreas,
      subAreasPt: spec.subAreasPt,
      subAreasEs: spec.subAreasEs,
      transport: spec.transport,
      facilities: [...b.facilities.values()].sort((a, b2) => b2.count - a.count),
      shops: locShops,
      npcs,
      monsters,
      quests: (locationQuests.get(spec.id) ?? []).sort((a, b2) =>
        a.role === 'start' ? -1 : b2.role === 'start' ? 1 : a.name.localeCompare(b2.name)
      ),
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
          typeId: a?.typeId ?? typeId,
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
  // N. Skills (100% Trilingual Roadmaps + Linked SKILL_CALCULATOR_METHODS + Quest XP!)
  // --------------------------------------------------------------------------
  const guidesBySkill = buildSkillGuides();
  const roadmapsBySkill = buildTrainingRoadmaps();

  const skillsOut: WikiSkill[] = SKILL_IDS.map((sid) => {
    const m = SKILL_META[sid];
    const g = guidesBySkill[sid];
    const calcMethods = SKILL_CALCULATOR_METHODS[sid] ?? [];
    const methods: WikiSkillMethod[] = calcMethods.map((cm) => {
      const resolvedNpc = cm.iconKind === 'npc' && cm.iconKey ? NPC_BY_TYPE[cm.iconKey] : undefined;
      return {
        id: cm.id,
        name: cm.name,
        level: cm.level,
        xp: cm.xp,
        category: cm.category ?? 'General',
        ...(cm.iconItemId ? { iconItemId: cm.iconItemId } : {}),
        ...(cm.iconKind ? { iconKind: cm.iconKind } : {}),
        ...(cm.iconKey ? { iconKey: cm.iconKey } : {}),
        ...(resolvedNpc ? { npcId: resolvedNpc.typeId } : {}),
        ...(cm.iconKind === 'spell' && cm.iconKey ? { spellId: cm.iconKey } : {}),
      };
    });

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
      summaryPt: g?.summaryPt ?? 'Planejada para uma expansão futura do Open OldRune.',
      summaryEs: g?.summaryEs ?? 'Planificada para una expansión futura de Open OldRune.',
      tips: g?.tips ?? 'Stay tuned for updates on oldrune.cc!',
      tipsPt: g?.tipsPt ?? 'Acompanhe as novidades em oldrune.cc!',
      tipsEs: g?.tipsEs ?? '¡Mantente atento a las novedades en oldrune.cc!',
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
  const obtainableItems = itemsOut.filter((i) => i.obtainable).length;
  const unobtainableItems = itemsOut.length - obtainableItems;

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
        obtainableItems,
        unobtainableItems,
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
        clueRewards: clueTableOut.length,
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
    clueTable: clueTableOut,
  };

  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, JSON.stringify(payload));
  const kb = (fs.statSync(OUT_PATH).size / 1024).toFixed(1);
  console.log(`[build-wiki-data] Wrote ${OUT_PATH} (${kb} KB)`, payload.meta.counts);
}

main();
