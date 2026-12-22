// Authentic 2007 OSRS Extra F2P Interfaces & Parchment Skill Guides
// - Multi-category 15-skill F2P Skill Guides (with 36x32 item sprites & ZERO P2P leaks!)
// - Items Kept on Death (interactive Protect Item / PK Skull / Wildy toggles)
// - Guide Price Checker ($)
// - Gold & Silver Jewellery Mould Interface
// - Beginner Clue Scroll Parchment & Hand-Drawn Map Clue Reader
// - River Lum Canoe Shaping & Destination Map
// - Stronghold of Security Quiz & Floor 4 Fancy/Fighting Boot Picker
// - Charter Ship Animated Sailing Map Overlay
// - Classic OSRS Report Abuse Modal

import type {
  C2SMessage,
  DeathOfficeSummary,
  EquipmentMap,
  GravestoneItem,
  GravestoneSummary,
  ItemStack,
} from '../../../shared/index.js';
import { CLUE_I18N } from '../../../shared/i18n.js';
import { getItem } from '../../../shared/items.js';
import type { SkillId } from '../../../shared/skills.js';
import { getLang, t, tClue, tDialogue, tSkill } from '../i18n/index.js';
import { renderUiIcon } from '../shared/customSvgIcons.js';
import { renderHudIcon } from '../shared/hudSvgIcons.js';
import { escapeHtml } from './hudTypes.js';
import { formatGp, formatOsrsStack, spriteAtlas } from './spriteAtlas.js';

const SKILL_GUIDE_CAT_I18N: Record<string, { 'pt-BR': string; es: string }> = {
  Overview: { 'pt-BR': 'Visão Geral', es: 'Resumen' },
  Weapons: { 'pt-BR': 'Armas', es: 'Armas' },
  Special: { 'pt-BR': 'Especiais', es: 'Especiales' },
  'Weapons & Gear': { 'pt-BR': 'Armas e Equip.', es: 'Armas y Equipo' },
  Armour: { 'pt-BR': 'Armaduras', es: 'Armaduras' },
  Shields: { 'pt-BR': 'Escudos', es: 'Escudos' },
  'Bows & Arrows': { 'pt-BR': 'Arcos e Flechas', es: 'Arcos y Flechas' },
  Prayers: { 'pt-BR': 'Orações', es: 'Oraciones' },
  Combat: { 'pt-BR': 'Combate', es: 'Combate' },
  'Teleports & Utility': { 'pt-BR': 'Teleportes e Util.', es: 'Teletransp. y Util.' },
  'F2P Altars': { 'pt-BR': 'Altares F2P', es: 'Altares F2P' },
  'Health & Food': { 'pt-BR': 'Vida e Comida', es: 'Salud y Comida' },
  Ores: { 'pt-BR': 'Minérios', es: 'Minerales' },
  Pickaxes: { 'pt-BR': 'Picaretas', es: 'Picos' },
  Smelting: { 'pt-BR': 'Fundição', es: 'Fundición' },
  'Anvil Tiers': { 'pt-BR': 'Bigorna', es: 'Yunque' },
  'Fishing Spots': { 'pt-BR': 'Pesca', es: 'Pesca' },
  'Meats & Fish': { 'pt-BR': 'Carnes e Peixes', es: 'Carnes y Peces' },
  'Baking & Pies': { 'pt-BR': 'Tortas e Pães', es: 'Tartas y Pan' },
  Logs: { 'pt-BR': 'Toras', es: 'Troncos' },
  Trees: { 'pt-BR': 'Árvores', es: 'Árboles' },
  'Axes & Canoes': { 'pt-BR': 'Machados e Canoas', es: 'Hachas y Canoas' },
  'Leather & Spinning': { 'pt-BR': 'Couro e Fiação', es: 'Cuero e Hilado' },
  'Gems & Jewellery': { 'pt-BR': 'Gemas e Joias', es: 'Gemas y Joyería' },
  'Slayer Masters & Gear': { 'pt-BR': 'Mestres e Equip.', es: 'Maestros y Equipo' },
  'Slayer Monsters (Morytania Slayer Tower)': {
    'pt-BR': 'Monstros (Morytania Slayer Tower)',
    es: 'Monstruos (Morytania Slayer Tower)',
  },
  'Potions (Free Bonus Skill)': { 'pt-BR': 'Poções (Bônus)', es: 'Pociones (Bono)' },
  'Bows & Stringing (Free Bonus Skill)': { 'pt-BR': 'Arcos e Cordas (Bônus)', es: 'Arcos y Cuerdas (Bono)' },
  'Agility Courses (Free Bonus Skill)': { 'pt-BR': 'Circuitos (Bônus)', es: 'Circuitos (Bono)' },
  'Run Energy & Shortcuts': { 'pt-BR': 'Energia e Atalhos', es: 'Energía y Atajos' },
  'Pickpocketing (Free Bonus Skill)': { 'pt-BR': 'Furto (Bônus)', es: 'Robo (Bono)' },
  'Market Stalls': { 'pt-BR': 'Barracas', es: 'Puestos' },
};

export function localizeSkillGuideCategory(name: string): string {
  const lang = getLang();
  if (lang === 'en') return name;
  return SKILL_GUIDE_CAT_I18N[name]?.[lang] ?? name;
}

// ============================================================================
// 1. COMPLETE AUTHENTIC F2P SKILL GUIDES (15 F2P Skills + Multi-Category Tabs)
// ============================================================================
export interface SkillGuideEntry {
  lvl: number;
  itemId: string;
  label: string;
  sub?: string;
}

export interface SkillGuideCategory {
  name: string;
  entries: readonly SkillGuideEntry[];
}

export const F2P_SKILL_GUIDES: Partial<Record<SkillId, readonly SkillGuideCategory[]>> = {
  attack: [
    {
      name: 'Weapons',
      entries: [
        { lvl: 1, itemId: 'bronze_scimitar', label: 'Bronze weapons', sub: 'Dagger, Sword, Scimitar, Mace, Axe, 2h' },
        { lvl: 1, itemId: 'iron_scimitar', label: 'Iron weapons', sub: 'All melee weapon classes' },
        { lvl: 5, itemId: 'steel_scimitar', label: 'Steel weapons', sub: 'Solid early-game upgrade' },
        { lvl: 10, itemId: 'black_scimitar', label: 'Black weapons', sub: 'Dropped by monsters & Clue Scrolls' },
        { lvl: 20, itemId: 'mithril_scimitar', label: 'Mithril weapons', sub: 'Mid-tier metallic gear' },
        { lvl: 30, itemId: 'adamant_scimitar', label: 'Adamant weapons', sub: 'High F2P accuracy & strength' },
        { lvl: 40, itemId: 'rune_scimitar', label: 'Rune weapons', sub: 'Best-in-slot F2P melee weapons' },
      ],
    },
    {
      name: 'Special',
      entries: [
        { lvl: 1, itemId: 'silverlight', label: 'Silverlight', sub: 'Demon Slayer quest blade (+60% vs Demons)' },
        { lvl: 40, itemId: 'rune_2h_sword', label: 'Rune 2h Sword', sub: 'Classic F2P KO finisher' },
        { lvl: 40, itemId: 'rune_battleaxe', label: 'Rune Battleaxe', sub: 'High crush & slash max hit' },
      ],
    },
  ],
  strength: [
    {
      name: 'Weapons & Gear',
      entries: [
        { lvl: 1, itemId: 'bronze_warhammer', label: 'Bronze & Iron melee', sub: 'Each level raises max melee hit' },
        { lvl: 1, itemId: 'amulet_of_strength', label: 'Amulet of Strength', sub: '+10 Melee Strength bonus' },
        { lvl: 1, itemId: 'amulet_of_power', label: 'Amulet of Power', sub: '+6 All Attack/Defence/Strength, +1 Prayer' },
        { lvl: 1, itemId: 'strength_potion_4', label: 'Strength Potion', sub: 'Boosts Strength by 3 + 10%' },
        { lvl: 10, itemId: 'hill_giant_club', label: 'Hill Giant Club', sub: 'Rare Obor boss 2h crush weapon (40 Atk)' },
      ],
    },
  ],
  defence: [
    {
      name: 'Armour',
      entries: [
        { lvl: 1, itemId: 'bronze_platebody', label: 'Bronze, Iron & Leather armour', sub: 'Basic protective gear' },
        { lvl: 5, itemId: 'steel_platebody', label: 'Steel armour', sub: 'Full helm, platebody, platelegs, kiteshield' },
        { lvl: 10, itemId: 'hardleather_body', label: 'Black & Hard Leather armour', sub: 'Hardleather body (10 Def)' },
        { lvl: 20, itemId: 'mithril_platebody', label: 'Mithril armour', sub: 'Studded body (20 Def)' },
        { lvl: 30, itemId: 'adamant_platebody', label: 'Adamant armour', sub: 'Strong mid-high tier defence' },
        { lvl: 40, itemId: 'rune_platebody', label: 'Rune armour & Green d\'hide body', sub: 'Rune Platebody & Green D\'hide Body require Dragon Slayer I' },
      ],
    },
    {
      name: 'Shields',
      entries: [
        { lvl: 1, itemId: 'anti_dragon_shield', label: 'Anti-dragon Shield', sub: 'Protects against Elvarg\'s dragonfire breath' },
        { lvl: 40, itemId: 'rune_kiteshield', label: 'Rune Kiteshield', sub: 'Best-in-slot F2P melee shield' },
      ],
    },
  ],
  ranged: [
    {
      name: 'Bows & Arrows',
      entries: [
        { lvl: 1, itemId: 'shortbow', label: 'Shortbow, Longbow, Bronze & Iron arrows' },
        { lvl: 5, itemId: 'oak_shortbow', label: 'Oak Shortbow, Oak Longbow & Steel arrows' },
        { lvl: 20, itemId: 'willow_shortbow', label: 'Willow Shortbow, Willow Longbow & Mithril arrows' },
        { lvl: 30, itemId: 'maple_shortbow', label: 'Maple Shortbow, Maple Longbow & Adamant arrows', sub: 'Best-in-slot F2P bow & F2P arrows' },
      ],
    },
    {
      name: 'Armour',
      entries: [
        { lvl: 1, itemId: 'leather_body', label: 'Leather cowl, body, chaps & vambraces' },
        { lvl: 20, itemId: 'studded_body', label: 'Studded leather body & chaps', sub: 'Body also requires 20 Defence' },
        { lvl: 40, itemId: 'green_dhide_body', label: 'Green dragonhide armour', sub: 'Vambraces, Chaps & Body (Body: 40 Def + Dragon Slayer I)' },
      ],
    },
  ],
  prayer: [
    {
      name: 'Prayers',
      entries: [
        { lvl: 1, itemId: 'bones', label: 'Thick Skin (+5% Def)', sub: 'Also bury Bones (4.5 XP) & Big Bones (15 XP)' },
        { lvl: 4, itemId: 'bones', label: 'Burst of Strength (+5% Str)' },
        { lvl: 7, itemId: 'bones', label: 'Clarity of Thought (+5% Atk)' },
        { lvl: 10, itemId: 'bones', label: 'Rock Skin (+10% Def)' },
        { lvl: 25, itemId: 'bones', label: 'Protect Item', sub: 'Keep 1 extra valuable item on death' },
        { lvl: 26, itemId: 'big_bones', label: 'Hawk Eye (+10% Ranged) & Mystic Lore (+10% Magic)' },
        { lvl: 28, itemId: 'big_bones', label: 'Steel Skin (+15% Def)' },
        { lvl: 31, itemId: 'big_bones', label: 'Ultimate Strength (+15% Str)' },
        { lvl: 34, itemId: 'big_bones', label: 'Incredible Reflexes (+15% Atk)' },
        { lvl: 37, itemId: 'big_bones', label: 'Protect from Magic', sub: 'Blocks 100% monster Magic damage' },
        { lvl: 40, itemId: 'big_bones', label: 'Protect from Missiles', sub: 'Blocks 100% monster Ranged damage' },
        { lvl: 43, itemId: 'big_bones', label: 'Protect from Melee', sub: 'Blocks 100% monster Melee damage' },
        { lvl: 44, itemId: 'big_bones', label: 'Eagle Eye (+15% Ranged)' },
        { lvl: 45, itemId: 'big_bones', label: 'Mystic Might (+15% Magic)' },
      ],
    },
  ],
  magic: [
    {
      name: 'Combat',
      entries: [
        { lvl: 1, itemId: 'air_rune', label: 'Wind Strike (Max 2) & Confuse (Lvl 3)' },
        { lvl: 5, itemId: 'water_rune', label: 'Water Strike (Max 4)' },
        { lvl: 9, itemId: 'earth_rune', label: 'Earth Strike (Max 6) & Weaken (Lvl 11)' },
        { lvl: 13, itemId: 'fire_rune', label: 'Fire Strike (Max 8)' },
        { lvl: 17, itemId: 'chaos_rune', label: 'Wind Bolt (Max 9) & Curse (Lvl 19)' },
        { lvl: 20, itemId: 'nature_rune', label: 'Bind (5s Root) & Water Bolt (Lvl 23, Max 10)' },
        { lvl: 29, itemId: 'earth_rune', label: 'Earth Bolt (Max 11) & Fire Bolt (Lvl 35, Max 12)' },
        { lvl: 39, itemId: 'chaos_rune', label: 'Crumble Undead (Max 15 vs Undead)' },
        { lvl: 41, itemId: 'death_rune', label: 'Wind Blast (Max 13) & Water Blast (Lvl 47, Max 14)' },
        { lvl: 50, itemId: 'nature_rune', label: 'Snare (10s Root) & Earth Blast (Lvl 53, Max 15)' },
        { lvl: 59, itemId: 'death_rune', label: 'Fire Blast (Max 16 — Top F2P spell)' },
        { lvl: 85, itemId: 'law_rune', label: 'Tele Block (Blocks Wilderness teleports 5 min)' },
      ],
    },
    {
      name: 'Teleports & Utility',
      entries: [
        { lvl: 1, itemId: 'air_rune', label: 'Lumbridge Home Teleport', sub: 'Free 30-min cooldown teleport' },
        { lvl: 7, itemId: 'cosmic_rune', label: 'Lvl-1 Enchant (Sapphire jewellery)' },
        { lvl: 15, itemId: 'nature_rune', label: 'Bones to Bananas' },
        { lvl: 21, itemId: 'nature_rune', label: 'Low Level Alchemy (40% item value)' },
        { lvl: 25, itemId: 'law_rune', label: 'Varrock Teleport' },
        { lvl: 27, itemId: 'cosmic_rune', label: 'Lvl-2 Enchant (Emerald jewellery)' },
        { lvl: 31, itemId: 'law_rune', label: 'Lumbridge Teleport' },
        { lvl: 33, itemId: 'law_rune', label: 'Telekinetic Grab (Grab distant items)' },
        { lvl: 37, itemId: 'law_rune', label: 'Falador Teleport' },
        { lvl: 43, itemId: 'nature_rune', label: 'Superheat Item (Smelt ore anywhere, 100% Iron)' },
        { lvl: 49, itemId: 'cosmic_rune', label: 'Lvl-3 Enchant (Ruby — Strength Amulet)' },
        { lvl: 55, itemId: 'nature_rune', label: 'High Level Alchemy (60% item value)' },
        { lvl: 57, itemId: 'cosmic_rune', label: 'Lvl-4 Enchant (Diamond — Power Amulet)' },
      ],
    },
  ],
  runecrafting: [
    {
      name: 'F2P Altars',
      entries: [
        { lvl: 1, itemId: 'air_rune', label: 'Air Altar (South of Falador)', sub: '5 XP/ess · 2x at 11, 3x at 22, 4x at 33' },
        { lvl: 2, itemId: 'mind_rune', label: 'Mind Altar (NW of Falador / Ice Mountain)', sub: '5.5 XP/ess · 2x at 14, 3x at 28' },
        { lvl: 5, itemId: 'water_rune', label: 'Water Altar (Lumbridge Swamp)', sub: '6 XP/ess · 2x at 19, 3x at 38' },
        { lvl: 9, itemId: 'earth_rune', label: 'Earth Altar (NE of Varrock)', sub: '6.5 XP/ess · 2x at 26, 3x at 52' },
        { lvl: 14, itemId: 'fire_rune', label: 'Fire Altar (North of Al Kharid)', sub: '7 XP/ess · 2x at 35, 3x at 70' },
        { lvl: 20, itemId: 'body_rune', label: 'Body Altar (West of Barbarian Village)', sub: '7.5 XP/ess · 2x at 46, 3x at 92' },
      ],
    },
  ],
  hitpoints: [
    {
      name: 'Health & Food',
      entries: [
        { lvl: 10, itemId: 'shrimps', label: 'Shrimps / Anchovies (+3 HP) & Bread (+5 HP)' },
        { lvl: 10, itemId: 'trout', label: 'Trout (+7 HP) & Salmon (+9 HP)' },
        { lvl: 10, itemId: 'lobster', label: 'Lobster (+12 HP) & Swordfish (+14 HP)' },
        { lvl: 10, itemId: 'anchovy_pizza', label: 'Anchovy Pizza (+18 HP across 2 bites)' },
      ],
    },
  ],
  mining: [
    {
      name: 'Ores',
      entries: [
        { lvl: 1, itemId: 'rune_essence', label: 'Rune Essence (5 XP) & Clay (5 XP)' },
        { lvl: 1, itemId: 'copper_ore', label: 'Copper & Tin Ore (17.5 XP)' },
        { lvl: 10, itemId: 'blurite_ore', label: 'Blurite Ore (17.5 XP — Asgarnian Ice Dungeon)' },
        { lvl: 15, itemId: 'iron_ore', label: 'Iron Ore (35 XP)' },
        { lvl: 20, itemId: 'silver_ore', label: 'Silver Ore (40 XP)' },
        { lvl: 30, itemId: 'coal', label: 'Coal (50 XP)' },
        { lvl: 35, itemId: 'gold_ore', label: 'Gold Ore (65 XP)' },
        { lvl: 40, itemId: 'mithril_ore', label: 'Mithril Ore (80 XP)' },
        { lvl: 45, itemId: 'adamantite_ore', label: 'Adamantite Ore (95 XP)' },
        { lvl: 50, itemId: 'runite_ore', label: 'Runite Ore (125 XP — Deep Wilderness)' },
      ],
    },
    {
      name: 'Pickaxes',
      entries: [
        { lvl: 1, itemId: 'bronze_pickaxe', label: 'Bronze & Iron Pickaxe' },
        { lvl: 6, itemId: 'steel_pickaxe', label: 'Steel Pickaxe' },
        { lvl: 21, itemId: 'mithril_pickaxe', label: 'Mithril Pickaxe' },
        { lvl: 31, itemId: 'adamant_pickaxe', label: 'Adamant Pickaxe' },
        { lvl: 41, itemId: 'rune_pickaxe', label: 'Rune Pickaxe (Fastest F2P pickaxe)' },
      ],
    },
  ],
  smithing: [
    {
      name: 'Smelting',
      entries: [
        { lvl: 1, itemId: 'bronze_bar', label: 'Bronze Bar (Copper + Tin, 6.2 XP)' },
        { lvl: 10, itemId: 'blurite_bar', label: 'Blurite Bar (8 XP)' },
        { lvl: 15, itemId: 'iron_bar', label: 'Iron Bar (50% success, 12.5 XP)' },
        { lvl: 20, itemId: 'silver_bar', label: 'Silver Bar (13.7 XP)' },
        { lvl: 25, itemId: 'steel_bar', label: 'Steel Bar (Iron + 2 Coal, 17.5 XP)' },
        { lvl: 35, itemId: 'gold_bar', label: 'Gold Bar (22.5 XP)' },
        { lvl: 40, itemId: 'mithril_bar', label: 'Mithril Bar (Mithril + 4 Coal, 30 XP)' },
        { lvl: 45, itemId: 'adamantite_bar', label: 'Adamantite Bar (Adamant + 6 Coal, 37.5 XP)' },
        { lvl: 50, itemId: 'runite_bar', label: 'Runite Bar (Runite + 8 Coal, 50 XP)' },
      ],
    },
    {
      name: 'Anvil Tiers',
      entries: [
        { lvl: 1, itemId: 'bronze_platebody', label: 'Bronze Gear (Lvl 1–18, 12.5 XP/bar)' },
        { lvl: 15, itemId: 'iron_platebody', label: 'Iron Gear (Lvl 15–33, 25 XP/bar)' },
        { lvl: 25, itemId: 'steel_platebody', label: 'Steel Gear (Lvl 25–39, 37.5 XP/bar)' },
        { lvl: 35, itemId: 'mithril_platebody', label: 'Mithril Gear (Lvl 35–44, 50 XP/bar)' },
        { lvl: 42, itemId: 'adamant_platebody', label: 'Adamant Gear (Lvl 42–49, 62.5 XP/bar)' },
        { lvl: 50, itemId: 'rune_platebody', label: 'Rune Gear (Lvl 50–63, 75 XP/bar)' },
      ],
    },
  ],
  fishing: [
    {
      name: 'Fishing Spots',
      entries: [
        { lvl: 1, itemId: 'raw_shrimps', label: 'Small Net: Shrimps (10 XP)' },
        { lvl: 5, itemId: 'raw_sardine', label: 'Bait Rod: Sardine (20 XP) & Herring (Lvl 10, 30 XP)' },
        { lvl: 15, itemId: 'raw_anchovies', label: 'Small Net: Anchovies (40 XP)' },
        { lvl: 20, itemId: 'raw_trout', label: 'Fly Fishing: Trout (50 XP — River Lum)' },
        { lvl: 25, itemId: 'raw_pike', label: 'Bait Rod: Pike (60 XP)' },
        { lvl: 30, itemId: 'raw_salmon', label: 'Fly Fishing: Salmon (70 XP — River Lum)' },
        { lvl: 35, itemId: 'raw_tuna', label: 'Harpoon: Tuna (80 XP — Karamja Pier)' },
        { lvl: 40, itemId: 'raw_lobster', label: 'Lobster Pot: Lobster (90 XP — Karamja Pier)' },
        { lvl: 50, itemId: 'raw_swordfish', label: 'Harpoon: Swordfish (100 XP — Karamja Pier)' },
      ],
    },
  ],
  cooking: [
    {
      name: 'Meats & Fish',
      entries: [
        { lvl: 1, itemId: 'shrimps', label: 'Shrimps, Chicken, Beef, Sardine, Bread (30–40 XP)' },
        { lvl: 5, itemId: 'herring', label: 'Herring (50 XP)' },
        { lvl: 15, itemId: 'trout', label: 'Trout (70 XP)' },
        { lvl: 20, itemId: 'pike', label: 'Pike (80 XP)' },
        { lvl: 25, itemId: 'salmon', label: 'Salmon (90 XP)' },
        { lvl: 30, itemId: 'tuna', label: 'Tuna (100 XP)' },
        { lvl: 40, itemId: 'lobster', label: 'Lobster (120 XP)' },
        { lvl: 45, itemId: 'swordfish', label: 'Swordfish (140 XP)' },
      ],
    },
    {
      name: 'Baking & Pies',
      entries: [
        { lvl: 10, itemId: 'redberry_pie', label: 'Redberry Pie (78 XP)' },
        { lvl: 20, itemId: 'meat_pie', label: 'Meat Pie (110 XP)' },
        { lvl: 30, itemId: 'apple_pie', label: 'Apple Pie (130 XP)' },
        { lvl: 35, itemId: 'plain_pizza', label: 'Plain Pizza (143 XP) & Cake (Lvl 40, 180 XP)' },
        { lvl: 55, itemId: 'anchovy_pizza', label: 'Anchovy Pizza (Heals 18 HP total)' },
      ],
    },
  ],
  firemaking: [
    {
      name: 'Logs',
      entries: [
        { lvl: 1, itemId: 'logs', label: 'Normal Logs (40 XP)' },
        { lvl: 15, itemId: 'oak_logs', label: 'Oak Logs (60 XP)' },
        { lvl: 30, itemId: 'willow_logs', label: 'Willow Logs (90 XP)' },
        { lvl: 45, itemId: 'maple_logs', label: 'Maple Logs (135 XP)' },
        { lvl: 60, itemId: 'yew_logs', label: 'Yew Logs (202.5 XP)' },
      ],
    },
  ],
  woodcutting: [
    {
      name: 'Trees',
      entries: [
        { lvl: 1, itemId: 'logs', label: 'Regular & Dead Trees (25 XP)' },
        { lvl: 15, itemId: 'oak_logs', label: 'Oak Trees (37.5 XP)' },
        { lvl: 30, itemId: 'willow_logs', label: 'Willow Trees (67.5 XP — Draynor Village)' },
        { lvl: 45, itemId: 'maple_logs', label: 'Maple Trees (100 XP — Corsair Cove)' },
        { lvl: 60, itemId: 'yew_logs', label: 'Yew Trees (175 XP — Edgeville & Varrock)' },
      ],
    },
    {
      name: 'Axes & Canoes',
      entries: [
        { lvl: 1, itemId: 'bronze_axe', label: 'Bronze & Iron Axe' },
        { lvl: 6, itemId: 'steel_axe', label: 'Steel Axe · Mithril (21) · Adamant (31) · Rune (41)' },
        { lvl: 12, itemId: 'logs', label: 'Log Canoe (1 River Lum stop)' },
        { lvl: 27, itemId: 'oak_logs', label: 'Dugout Canoe (2 River Lum stops)' },
        { lvl: 42, itemId: 'willow_logs', label: 'Stable Dugout (3 stops)' },
        { lvl: 57, itemId: 'yew_logs', label: 'Waka Canoe (Any River Lum stop + Wilderness Pond)' },
      ],
    },
  ],
  crafting: [
    {
      name: 'Leather & Spinning',
      entries: [
        { lvl: 1, itemId: 'ball_of_wool', label: 'Spin Ball of Wool (2.5 XP) & Leather Gloves (13.8 XP)' },
        { lvl: 7, itemId: 'leather_boots', label: 'Leather Boots (16.2 XP) & Cowl (Lvl 9)' },
        { lvl: 14, itemId: 'leather_body', label: 'Leather Body (25 XP) & Chaps (Lvl 18)' },
        { lvl: 28, itemId: 'hardleather_body', label: 'Hardleather Body (35 XP)' },
      ],
    },
    {
      name: 'Gems & Jewellery',
      entries: [
        { lvl: 5, itemId: 'gold_ring', label: 'Gold Ring (5), Necklace (6), Bracelet (7), Amulet (8)' },
        { lvl: 16, itemId: 'holy_symbol', label: 'Holy Symbol (Silver, 50 XP) & Tiara (Lvl 23, 52.5 XP)' },
        { lvl: 20, itemId: 'sapphire', label: 'Sapphire Cutting & Jewellery (20–24)' },
        { lvl: 27, itemId: 'emerald', label: 'Emerald Cutting & Jewellery (27–31)' },
        { lvl: 34, itemId: 'ruby', label: 'Ruby Cutting & Jewellery (34–50)' },
        { lvl: 43, itemId: 'diamond', label: 'Diamond Cutting & Jewellery (43–70)' },
      ],
    },
  ],
  slayer: [
    {
      name: 'Slayer Masters & Gear',
      entries: [
        { lvl: 1, itemId: 'enchanted_gem', label: 'Vannaka (Edgeville Dungeon & Slayer Tower) — Click gem to check task!' },
        { lvl: 1, itemId: 'black_mask', label: 'Black Mask (+15% Damage & Accuracy on Slayer task)' },
        { lvl: 1, itemId: 'slayer_helmet', label: 'Slayer Helmet (50 Slayer Points — +15% on task)' },
        { lvl: 1, itemId: 'slayer_ring', label: 'Slayer Ring & Broad Arrows (Slayer Rewards Shop)' },
      ],
    },
    {
      name: 'Slayer Monsters (Morytania Slayer Tower)',
      entries: [
        { lvl: 1, itemId: 'coins', label: 'Hill Giants, Moss Giants, Lesser Demons, Blue Dragons, Hellhounds' },
        { lvl: 75, itemId: 'granite_maul', label: 'Gargoyles (Drops Granite Maul, Rune Boots & Dark Bow)' },
        { lvl: 85, itemId: 'abyssal_whip', label: 'Abyssal Demons (Drops Abyssal Whip, Dragon Claws & Whip Vine)' },
      ],
    },
  ],
  herblore: [
    {
      name: 'Potions (Free Bonus Skill)',
      entries: [
        { lvl: 3, itemId: 'attack_potion_4', label: 'Attack Potion — Guam Leaf + Vial of Water (25 XP)' },
        { lvl: 38, itemId: 'prayer_potion_4', label: 'Prayer Potion — Ranarr Weed + Snape Grass (87.5 XP)' },
        { lvl: 45, itemId: 'super_attack_4', label: 'Super Attack — Irit Leaf (100 XP)' },
        { lvl: 55, itemId: 'super_strength_4', label: 'Super Strength — Kwuarm (125 XP)' },
        { lvl: 66, itemId: 'super_defence_4', label: 'Super Defence — Cadantine + White Berries (150 XP)' },
        { lvl: 69, itemId: 'antifire_potion_4', label: 'Antifire Potion — Lantadyme + Dragon Scale Dust (157.5 XP)' },
      ],
    },
  ],
  fletching: [
    {
      name: 'Bows & Stringing (Free Bonus Skill)',
      entries: [
        { lvl: 1, itemId: 'bow_string', label: 'Spin Flax -> Bow String (Spinning Wheel)' },
        { lvl: 5, itemId: 'shortbow', label: 'Shortbow (5) & Longbow (10) — Knife + Logs + Bow String' },
        { lvl: 20, itemId: 'oak_shortbow', label: 'Oak Shortbow (20) & Oak Longbow (25)' },
        { lvl: 35, itemId: 'willow_shortbow', label: 'Willow Shortbow (35) & Willow Longbow (40)' },
        { lvl: 50, itemId: 'maple_shortbow', label: 'Maple Shortbow (50) & Maple Longbow (55)' },
        { lvl: 65, itemId: 'yew_shortbow', label: 'Yew Shortbow (65) & Yew Longbow (70)' },
        { lvl: 80, itemId: 'magic_shortbow', label: 'Magic Shortbow (80) & Magic Longbow (85)' },
      ],
    },
  ],
  agility: [
    {
      name: 'Agility Courses (Free Bonus Skill)',
      entries: [
        { lvl: 1, itemId: 'leather_boots', label: 'Lumbridge Agility Course — Log Balance (10 XP) & Low Wall (10 XP)' },
        { lvl: 1, itemId: 'leather_boots', label: 'Lumbridge Agility Course — Stepping Stones (15 XP) & Cargo Net (30 XP)' },
        { lvl: 10, itemId: 'leather_boots', label: 'Draynor Village Rooftop Course — 7 Obstacles (120 XP/lap)' },
        { lvl: 30, itemId: 'leather_boots', label: 'Zero Fail Rate on Draynor Rooftop Course' },
      ],
    },
    {
      name: 'Run Energy & Shortcuts',
      entries: [
        { lvl: 1, itemId: 'energy_potion_4', label: 'Higher Agility levels restore Run Energy significantly faster' },
        { lvl: 10, itemId: 'coins', label: 'Explore rooftops across Draynor Village for fast Agility XP' },
      ],
    },
  ],
  thieving: [
    {
      name: 'Pickpocketing (Free Bonus Skill)',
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
        { lvl: 5, itemId: 'cake', label: 'Bakery Stall (16 XP — Cake, Bread & Chocolate Slice)' },
        { lvl: 5, itemId: 'cup_of_tea', label: 'Tea Stall (16 XP — Varrock East, Cup of Tea)' },
        { lvl: 20, itemId: 'silk', label: 'Silk Stall (24 XP — Al Kharid Bazaar, Silk)' },
      ],
    },
  ],
};

// ============================================================================
// 2. ITEMS KEPT ON DEATH MODAL
// ============================================================================
export interface KeptOnDeathViewData {
  skulled: boolean;
  protectItem: boolean;
  wildernessLevel: number;
  kept?: ItemStack[];
  lost?: ItemStack[];
  riskValueGp?: number;
  gravestoneFeeGp?: number;
  isSafeArea?: boolean;
  goesToGravestone?: boolean;
}

export function formatGravestoneTimer(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function estimateLocalGravestoneFee(lost: readonly ItemStack[]): number {
  let total = 0;
  for (const st of lost) {
    const unitVal = getItem(st.itemId)?.value ?? 1;
    if (unitVal >= 100_000) {
      const perItem = Math.min(100_000, Math.floor(unitVal * 0.01));
      total += perItem * Math.max(1, st.qty);
    }
  }
  return Math.min(500_000, total);
}

export function buildItemsKeptOnDeathBody(
  inventory: readonly (ItemStack | null)[],
  equipment: EquipmentMap,
  state: KeptOnDeathViewData,
  onRerender: () => void
): HTMLDivElement {
  const wrap = document.createElement('div');
  wrap.style.padding = '10px 12px';
  wrap.style.display = 'flex';
  wrap.style.flexDirection = 'column';
  wrap.style.gap = '8px';

  // Interactive What-If toggles (authentic OSRS Items Kept on Death simulator!)
  const toggleRow = document.createElement('div');
  toggleRow.style.display = 'flex';
  toggleRow.style.gap = '5px';
  toggleRow.style.flexWrap = 'wrap';

  const mkChk = (label: string, on: boolean, onToggle: () => void) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `osrs-stone-btn${on ? ' active' : ''}`;
    b.style.fontSize = '10px';
    b.style.display = 'inline-flex';
    b.style.alignItems = 'center';
    b.style.gap = '3px';
    b.innerHTML = `${on ? renderHudIcon('check', 11) : ''}<span>${escapeHtml(label)}</span>`;
    b.addEventListener('click', () => {
      onToggle();
      onRerender();
    });
    return b;
  };

  toggleRow.appendChild(
    mkChk(t('death.protectItem'), state.protectItem, () => {
      state.protectItem = !state.protectItem;
      state.kept = undefined;
      state.lost = undefined;
      state.gravestoneFeeGp = undefined;
    })
  );
  toggleRow.appendChild(
    mkChk(t('death.skulled'), state.skulled, () => {
      state.skulled = !state.skulled;
      state.kept = undefined;
      state.lost = undefined;
      state.gravestoneFeeGp = undefined;
    })
  );
  toggleRow.appendChild(
    mkChk(t('death.deepWildy'), state.wildernessLevel > 20, () => {
      state.wildernessLevel = state.wildernessLevel > 20 ? 0 : 25;
      state.isSafeArea = false;
      state.goesToGravestone = state.wildernessLevel <= 20;
      state.kept = undefined;
      state.lost = undefined;
      state.gravestoneFeeGp = undefined;
    })
  );
  wrap.appendChild(toggleRow);

  // Compute kept vs lost locally if user toggled simulation or server didn't send lists yet
  const isSafe = Boolean(state.isSafeArea) && state.wildernessLevel === 0;
  const isPvpWildy = state.wildernessLevel > 20 || (state.wildernessLevel > 0 && state.skulled);
  const goesToGrave = !isSafe && !isPvpWildy && state.goesToGravestone !== false;

  let keptList: ItemStack[] = state.kept ? [...state.kept] : [];
  let lostList: ItemStack[] = state.lost ? [...state.lost] : [];
  let riskGp = state.riskValueGp ?? 0;

  if (!state.kept || !state.lost) {
    const allUnits: { itemId: string; qty: number; noted?: boolean; unitVal: number }[] = [];
    for (const st of Object.values(equipment)) {
      if (!st) continue;
      const val = getItem(st.itemId)?.value ?? 1;
      allUnits.push({ itemId: st.itemId, qty: st.qty, unitVal: val });
    }
    for (const st of inventory) {
      if (!st) continue;
      const val = getItem(st.itemId)?.value ?? 1;
      allUnits.push({ itemId: st.itemId, qty: st.qty, noted: st.noted, unitVal: val });
    }
    allUnits.sort((a, b) => b.unitVal - a.unitVal);

    if (isSafe) {
      keptList = allUnits.map((u) => ({ itemId: u.itemId, qty: u.qty, noted: u.noted }));
      lostList = [];
      riskGp = 0;
    } else {
      let keepSlots = (state.skulled ? 0 : 3) + (state.protectItem ? 1 : 0);
      keptList = [];
      lostList = [];
      riskGp = 0;

      for (const entry of allUnits) {
        if (keepSlots > 0 && entry.qty > 0) {
          const take = Math.min(keepSlots, entry.qty);
          keptList.push({ itemId: entry.itemId, qty: take, noted: entry.noted });
          keepSlots -= take;
          const rem = entry.qty - take;
          if (rem > 0) {
            lostList.push({ itemId: entry.itemId, qty: rem, noted: entry.noted });
            riskGp += rem * entry.unitVal;
          }
        } else {
          lostList.push({ itemId: entry.itemId, qty: entry.qty, noted: entry.noted });
          riskGp += entry.qty * entry.unitVal;
        }
      }
    }
  }

  const graveFeeGp =
    state.gravestoneFeeGp !== undefined
      ? state.gravestoneFeeGp
      : goesToGrave
        ? estimateLocalGravestoneFee(lostList)
        : 0;

  // Clear Death-Type Status Banner (Safe vs Gravestone vs Wilderness PvP)
  const modeBanner = document.createElement('div');
  modeBanner.className = 'osrs-p11 osrs-shadow osrs-death-mode-banner';
  if (isSafe) {
    modeBanner.style.borderColor = '#2e7d32';
    modeBanner.style.background = 'rgba(20, 68, 28, 0.55)';
    modeBanner.style.color = '#7ef59b';
    modeBanner.textContent = t('death.keptSafeArea');
  } else if (goesToGrave) {
    modeBanner.style.borderColor = '#4aa8c2';
    modeBanner.style.background = 'rgba(20, 44, 56, 0.62)';
    modeBanner.style.color = '#9beeff';
    const feeLabel =
      graveFeeGp <= 0
        ? t('death.gravestoneFree')
        : t('death.gravestoneFee', { gp: formatGp(graveFeeGp) });
    modeBanner.innerHTML =
      `<span class="osrs-inline-icon-lbl">${renderUiIcon('gravestone', 14)}<span>${escapeHtml(t('death.sentToGravestone'))}</span></span>` +
      `<span style="color:${graveFeeGp <= 0 ? '#7ef59b' : '#ffd848'};font-weight:700">${escapeHtml(t('death.gravestoneFeeEst', { gp: graveFeeGp <= 0 ? feeLabel : formatGp(graveFeeGp) }))}</span>`;
    if (graveFeeGp <= 0) {
      modeBanner.innerHTML =
        `<span class="osrs-inline-icon-lbl">${renderUiIcon('gravestone', 14)}<span>${escapeHtml(t('death.sentToGravestone'))}</span></span>` +
        `<span style="color:#7ef59b;font-weight:700">${escapeHtml(t('death.gravestoneFree'))}</span>`;
    }
  } else {
    modeBanner.style.borderColor = '#a52a2a';
    modeBanner.style.background = 'rgba(72, 16, 16, 0.62)';
    modeBanner.style.color = '#ff8a80';
    modeBanner.textContent = t('death.pvpWildyRisk');
  }
  wrap.appendChild(modeBanner);

  const mkBox = (title: string, color: string, list: readonly ItemStack[]) => {
    const box = document.createElement('div');
    box.style.background = '#332b22';
    box.style.border = '1px solid #14110d';
    box.style.padding = '6px 8px';
    const hdr = document.createElement('div');
    hdr.className = 'osrs-p11 osrs-shadow';
    hdr.style.color = color;
    hdr.style.fontWeight = '700';
    hdr.style.marginBottom = '5px';
    hdr.textContent = `${title} (${list.length})`;
    box.appendChild(hdr);

    const grid = document.createElement('div');
    grid.style.display = 'flex';
    grid.style.flexWrap = 'wrap';
    grid.style.gap = '4px';
    grid.style.maxHeight = '90px';
    grid.className = 'osrs-scroll';

    if (list.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'osrs-p11 osrs-shadow';
      empty.style.color = '#9e9278';
      empty.textContent = t('common.none');
      grid.appendChild(empty);
    } else {
      for (const st of list) {
        const def = getItem(st.itemId);
        const cell = document.createElement('div');
        cell.className = 'osrs-bank-cell';
        cell.style.width = '40px';
        cell.style.height = '34px';
        cell.title = `${def?.name ?? st.itemId} (${formatGp((def?.value ?? 1) * st.qty)} gp)`;
        const img = document.createElement('img');
        img.className = 'osrs-item-icon osrs-crisp';
        img.src = spriteAtlas.getItemIconUrl(st.itemId, { qty: st.qty, noted: !!st.noted });
        cell.appendChild(img);
        const badge = formatOsrsStack(st.qty, false);
        if (badge) {
          const sp = document.createElement('span');
          sp.className = 'osrs-stack-qty';
          sp.style.color = badge.color;
          sp.textContent = badge.text;
          cell.appendChild(sp);
        }
        grid.appendChild(cell);
      }
    }
    box.appendChild(grid);
    return box;
  };

  wrap.appendChild(mkBox(t('death.keptHeading'), '#00FF00', keptList));
  wrap.appendChild(
    mkBox(
      goesToGrave ? t('death.sentToGravestone') : t('death.lostHeading'),
      goesToGrave ? '#78E8FF' : '#FF4040',
      lostList
    )
  );

  const footer = document.createElement('div');
  footer.className = 'osrs-b12 osrs-shadow';
  footer.style.display = 'flex';
  footer.style.justifyContent = 'space-between';
  footer.style.color = '#FFFF00';
  footer.innerHTML = `<span>${escapeHtml(t('death.riskValue', { gp: formatGp(riskGp) }))}</span><span style="color:#C9B992;font-size:10px">${escapeHtml(isSafe ? t('death.gravestoneFree') : isPvpWildy ? t('death.deepWildyShort') : t('death.standardDeath'))}</span>`;
  wrap.appendChild(footer);

  return wrap;
}

// ============================================================================
// 2B. GRAVESTONE RECOVERY MODAL & DEATH'S OFFICE MODAL (Wave 18)
// ============================================================================
function renderReclaimItemGrid(
  items: readonly GravestoneItem[],
  emptyText: string,
  onTakeItem: (index: number) => void
): HTMLDivElement {
  const grid = document.createElement('div');
  grid.className = 'osrs-death-items-grid osrs-scroll';

  if (items.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'osrs-p12 osrs-shadow osrs-death-items-empty';
    empty.style.gridColumn = '1 / -1';
    empty.textContent = emptyText;
    grid.appendChild(empty);
    return grid;
  }

  items.forEach((it, idx) => {
    const def = getItem(it.itemId);
    const name = def?.name ?? it.itemId;
    const isFree = it.reclaimFeeGp <= 0;
    const feeStr = isFree
      ? t('death.gravestoneFree')
      : t('death.gravestoneFee', { gp: formatGp(it.reclaimFeeGp) });

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'osrs-death-item-cell';
    btn.dataset.reclaimIndex = String(idx);
    btn.title = `${name}${it.qty > 1 ? ` x${formatGp(it.qty)}` : ''} — ${t('death.gravestoneClickItem', { fee: feeStr })}`;

    const iconWrap = document.createElement('div');
    iconWrap.className = 'osrs-death-item-icon';
    const img = document.createElement('img');
    img.className = 'osrs-item-icon osrs-crisp';
    img.src = spriteAtlas.getItemIconUrl(it.itemId, { qty: it.qty, noted: !!it.noted });
    iconWrap.appendChild(img);

    const badge = formatOsrsStack(it.qty, Boolean(def?.stackable || it.noted));
    if (badge) {
      const sp = document.createElement('span');
      sp.className = 'osrs-stack-qty';
      sp.style.color = badge.color;
      sp.textContent = badge.text;
      iconWrap.appendChild(sp);
    }

    const feePill = document.createElement('div');
    feePill.className = `osrs-death-fee-pill${isFree ? ' free' : ''}`;
    feePill.textContent = feeStr;

    btn.append(iconWrap, feePill);
    btn.addEventListener('click', () => onTakeItem(idx));
    grid.appendChild(btn);
  });

  return grid;
}

export function buildGravestoneBody(
  gravestone: GravestoneSummary,
  cb: {
    onTake: (index: number, autoEquip: boolean) => void;
    onTakeAll: (autoEquip: boolean) => void;
  }
): HTMLDivElement {
  const wrap = document.createElement('div');
  wrap.className = 'osrs-death-modal-body';

  const hdr = document.createElement('div');
  hdr.className = 'osrs-death-summary-bar';
  const timerStr = formatGravestoneTimer(gravestone.remainingSeconds);
  const feeStr =
    gravestone.totalFeeGp <= 0
      ? t('death.gravestoneFree')
      : t('death.gravestoneFee', { gp: formatGp(gravestone.totalFeeGp) });
  hdr.innerHTML =
    `<div class="osrs-inline-icon-lbl">` +
    `${renderUiIcon('gravestone', 18)}` +
    `<div>` +
    `<div class="osrs-b12 osrs-shadow" style="color:#78E8FF">${escapeHtml(gravestone.regionName)}</div>` +
    `<div class="osrs-p11 osrs-shadow" style="color:#E6D8B5" data-gravestone-timer="true">${escapeHtml(t('death.gravestoneRemaining', { time: timerStr }))}</div>` +
    `</div></div>` +
    `<div class="osrs-p11 osrs-shadow" style="text-align:right;color:${gravestone.totalFeeGp <= 0 ? '#7ef59b' : '#ffd848'};font-weight:700">` +
    `${escapeHtml(gravestone.totalFeeGp <= 0 ? feeStr : t('death.gravestoneTotalFee', { gp: formatGp(gravestone.totalFeeGp) }))}` +
    `</div>`;
  wrap.appendChild(hdr);

  wrap.appendChild(
    renderReclaimItemGrid(gravestone.items, t('death.gravestoneEmpty'), (idx) =>
      cb.onTake(idx, true)
    )
  );

  const actions = document.createElement('div');
  actions.className = 'osrs-death-actions-row';

  const lootEquipBtn = document.createElement('button');
  lootEquipBtn.type = 'button';
  lootEquipBtn.className = 'osrs-stone-btn gold';
  lootEquipBtn.dataset.gravestoneAction = 'loot-equip';
  lootEquipBtn.disabled = gravestone.items.length === 0;
  lootEquipBtn.textContent = t('death.lootAllEquip');
  lootEquipBtn.addEventListener('click', () => cb.onTakeAll(true));

  const lootAllBtn = document.createElement('button');
  lootAllBtn.type = 'button';
  lootAllBtn.className = 'osrs-stone-btn';
  lootAllBtn.dataset.gravestoneAction = 'loot-all';
  lootAllBtn.disabled = gravestone.items.length === 0;
  lootAllBtn.textContent = t('death.lootAll');
  lootAllBtn.addEventListener('click', () => cb.onTakeAll(false));

  actions.append(lootEquipBtn, lootAllBtn);
  wrap.appendChild(actions);

  return wrap;
}

export function buildDeathOfficeBody(
  office: DeathOfficeSummary,
  cb: {
    onTake: (index: number, autoEquip: boolean) => void;
    onTakeAll: (autoEquip: boolean) => void;
    onSummonGravestone: () => void;
    onDepositCoffer: () => void;
  }
): HTMLDivElement {
  const wrap = document.createElement('div');
  wrap.className = 'osrs-death-modal-body';

  const hdr = document.createElement('div');
  hdr.className = 'osrs-death-summary-bar';

  const leftInfo = document.createElement('div');
  leftInfo.className = 'osrs-inline-icon-lbl';
  leftInfo.innerHTML =
    `${renderUiIcon('reaper', 18)}` +
    `<div>` +
    `<div class="osrs-b12 osrs-shadow" style="color:#FFD848">${escapeHtml(t('death.cofferBalance', { gp: formatGp(office.cofferGp) }))}</div>` +
    `<div class="osrs-p11 osrs-shadow" style="color:${office.totalFeeGp <= 0 ? '#7ef59b' : '#E6D8B5'}">${escapeHtml(
      office.totalFeeGp <= 0
        ? t('death.gravestoneFree')
        : t('death.gravestoneTotalFee', { gp: formatGp(office.totalFeeGp) })
    )}</div>` +
    `</div>`;

  const depositBtn = document.createElement('button');
  depositBtn.type = 'button';
  depositBtn.className = 'osrs-stone-btn';
  depositBtn.dataset.deathOfficeAction = 'deposit-coffer';
  depositBtn.textContent = t('death.cofferDeposit');
  depositBtn.addEventListener('click', () => cb.onDepositCoffer());

  hdr.append(leftInfo, depositBtn);
  wrap.appendChild(hdr);

  if (office.hasActiveGravestone) {
    const summonBtn = document.createElement('button');
    summonBtn.type = 'button';
    summonBtn.className = 'osrs-stone-btn osrs-death-summon-btn';
    summonBtn.dataset.deathOfficeAction = 'summon-gravestone';
    const summonLbl =
      office.gravestoneSummonFeeGp <= 0
        ? t('death.summonGravestoneFree')
        : t('death.summonGravestone', { gp: formatGp(office.gravestoneSummonFeeGp) });
    summonBtn.innerHTML = `${renderUiIcon('gravestone', 14)}<span>${escapeHtml(summonLbl)}</span>`;
    summonBtn.addEventListener('click', () => cb.onSummonGravestone());
    wrap.appendChild(summonBtn);
  }

  const hintEl = document.createElement('div');
  hintEl.className = 'osrs-p11 osrs-shadow';
  hintEl.style.color = '#C9B992';
  hintEl.style.fontSize = '10px';
  hintEl.textContent = t('death.officeHint');
  wrap.appendChild(hintEl);

  wrap.appendChild(
    renderReclaimItemGrid(office.items, t('death.officeEmpty'), (idx) => cb.onTake(idx, true))
  );

  const actions = document.createElement('div');
  actions.className = 'osrs-death-actions-row';

  const reclaimEquipBtn = document.createElement('button');
  reclaimEquipBtn.type = 'button';
  reclaimEquipBtn.className = 'osrs-stone-btn gold';
  reclaimEquipBtn.dataset.deathOfficeAction = 'reclaim-equip';
  reclaimEquipBtn.disabled = office.items.length === 0;
  reclaimEquipBtn.textContent = t('death.reclaimAllEquip');
  reclaimEquipBtn.addEventListener('click', () => cb.onTakeAll(true));

  const reclaimAllBtn = document.createElement('button');
  reclaimAllBtn.type = 'button';
  reclaimAllBtn.className = 'osrs-stone-btn';
  reclaimAllBtn.dataset.deathOfficeAction = 'reclaim-all';
  reclaimAllBtn.disabled = office.items.length === 0;
  reclaimAllBtn.textContent = t('death.reclaimAll');
  reclaimAllBtn.addEventListener('click', () => cb.onTakeAll(false));

  actions.append(reclaimEquipBtn, reclaimAllBtn);
  wrap.appendChild(actions);

  return wrap;
}

// ============================================================================
// 3. GUIDE PRICE CHECKER ($) MODAL
// ============================================================================
export function buildPriceCheckerBody(
  items: ItemStack[],
  guidePrices: Record<string, number>,
  inventory: readonly (ItemStack | null)[],
  onRemoveIdx: (idx: number) => void,
  onDepositAll: () => void,
  onClear: () => void
): HTMLDivElement {
  const wrap = document.createElement('div');
  wrap.style.padding = '8px 10px';
  wrap.style.display = 'flex';
  wrap.style.flexDirection = 'column';
  wrap.style.gap = '6px';

  const grid = document.createElement('div');
  grid.className = 'osrs-bank-grid osrs-scroll';
  grid.style.minHeight = '164px';
  grid.style.maxHeight = '184px';

  let totalGuide = 0;
  let totalHighAlch = 0;

  if (items.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'osrs-p11 osrs-shadow';
    empty.style.gridColumn = '1 / -1';
    empty.style.textAlign = 'center';
    empty.style.color = '#C9B992';
    empty.style.marginTop = '48px';
    empty.textContent = t('priceCheck.empty');
    grid.appendChild(empty);
  } else {
    items.forEach((st, idx) => {
      const def = getItem(st.itemId);
      const guide = st.itemId === 'coins' ? 1 : (guidePrices[st.itemId] ?? Math.max(1, def?.value ?? 1));
      const highAlch = st.itemId === 'coins' ? 1 : Math.floor((def?.value ?? 1) * 0.6);
      totalGuide += guide * st.qty;
      totalHighAlch += highAlch * st.qty;

      const cell = document.createElement('div');
      cell.className = 'osrs-bank-cell';
      cell.style.height = '48px';
      cell.style.flexDirection = 'column';
      cell.title = t('priceCheck.cellTip', {
        item: def?.name ?? st.itemId,
        ge: formatGp(guide),
        ha: formatGp(highAlch),
      });

      const img = document.createElement('img');
      img.className = 'osrs-item-icon osrs-crisp';
      img.src = spriteAtlas.getItemIconUrl(st.itemId, { qty: st.qty, noted: !!st.noted });
      cell.appendChild(img);

      const priceLbl = document.createElement('span');
      priceLbl.className = 'osrs-p11 osrs-shadow';
      priceLbl.style.fontSize = '9px';
      priceLbl.style.color = '#FFFF00';
      priceLbl.textContent = formatGp(guide * st.qty);
      cell.appendChild(priceLbl);

      cell.addEventListener('click', () => onRemoveIdx(idx));
      grid.appendChild(cell);
    });
  }
  wrap.appendChild(grid);

  const foot = document.createElement('div');
  foot.style.display = 'flex';
  foot.style.alignItems = 'center';
  foot.style.justifyContent = 'space-between';
  foot.style.gap = '6px';

  const totals = document.createElement('div');
  totals.className = 'osrs-p11 osrs-shadow';
  totals.innerHTML = `<div style="color:#FFFF00;font-weight:700">${escapeHtml(t('priceCheck.totalGe', { gp: formatGp(totalGuide) }))}</div><div style="color:#00FF80">${escapeHtml(t('priceCheck.totalHa', { gp: formatGp(totalHighAlch) }))}</div>`;

  const btns = document.createElement('div');
  btns.style.display = 'flex';
  btns.style.gap = '4px';

  const addAllBtn = document.createElement('button');
  addAllBtn.type = 'button';
  addAllBtn.className = 'osrs-stone-btn green';
  addAllBtn.textContent = t('priceCheck.depositAll');
  addAllBtn.disabled = inventory.every((it) => !it);
  addAllBtn.addEventListener('click', onDepositAll);

  const clrBtn = document.createElement('button');
  clrBtn.type = 'button';
  clrBtn.className = 'osrs-stone-btn';
  clrBtn.textContent = t('priceCheck.clear');
  clrBtn.disabled = items.length === 0;
  clrBtn.addEventListener('click', onClear);

  btns.append(addAllBtn, clrBtn);
  foot.append(totals, btns);
  wrap.appendChild(foot);
  return wrap;
}

// ============================================================================
// 4. GOLD & SILVER JEWELLERY MOULD MODAL
// ============================================================================
export interface JewelleryOpenPayload {
  goldBars: number;
  silverBars: number;
  craftingLevel: number;
  availableGems: string[];
}

interface JewelleryRecipeDef {
  recipeId: string;
  itemId: string;
  name: string;
  category: 'Rings' | 'Necklaces' | 'Amulets' | 'Silver';
  level: number;
  metal: 'gold' | 'silver';
  gemReq?: string;
}

const F2P_JEWELLERY_RECIPES: readonly JewelleryRecipeDef[] = [
  { recipeId: 'gold_ring', itemId: 'gold_ring', name: 'Gold ring', category: 'Rings', level: 5, metal: 'gold' },
  { recipeId: 'sapphire_ring', itemId: 'sapphire_ring', name: 'Sapphire ring', category: 'Rings', level: 20, metal: 'gold', gemReq: 'sapphire' },
  { recipeId: 'emerald_ring', itemId: 'emerald_ring', name: 'Emerald ring', category: 'Rings', level: 27, metal: 'gold', gemReq: 'emerald' },
  { recipeId: 'ruby_ring', itemId: 'ruby_ring', name: 'Ruby ring', category: 'Rings', level: 34, metal: 'gold', gemReq: 'ruby' },
  { recipeId: 'diamond_ring', itemId: 'diamond_ring', name: 'Diamond ring', category: 'Rings', level: 43, metal: 'gold', gemReq: 'diamond' },

  { recipeId: 'gold_necklace', itemId: 'gold_necklace', name: 'Gold necklace', category: 'Necklaces', level: 6, metal: 'gold' },
  { recipeId: 'sapphire_necklace', itemId: 'sapphire_necklace', name: 'Sapphire necklace', category: 'Necklaces', level: 22, metal: 'gold', gemReq: 'sapphire' },
  { recipeId: 'emerald_necklace', itemId: 'emerald_necklace', name: 'Emerald necklace', category: 'Necklaces', level: 29, metal: 'gold', gemReq: 'emerald' },
  { recipeId: 'ruby_necklace', itemId: 'ruby_necklace', name: 'Ruby necklace', category: 'Necklaces', level: 40, metal: 'gold', gemReq: 'ruby' },
  { recipeId: 'diamond_necklace', itemId: 'diamond_necklace', name: 'Diamond necklace', category: 'Necklaces', level: 56, metal: 'gold', gemReq: 'diamond' },

  { recipeId: 'gold_amulet_u', itemId: 'gold_amulet_u', name: 'Gold amulet (u)', category: 'Amulets', level: 8, metal: 'gold' },
  { recipeId: 'sapphire_amulet_u', itemId: 'sapphire_amulet_u', name: 'Sapphire amulet (u)', category: 'Amulets', level: 24, metal: 'gold', gemReq: 'sapphire' },
  { recipeId: 'emerald_amulet_u', itemId: 'emerald_amulet_u', name: 'Emerald amulet (u)', category: 'Amulets', level: 31, metal: 'gold', gemReq: 'emerald' },
  { recipeId: 'ruby_amulet_u', itemId: 'ruby_amulet_u', name: 'Ruby amulet (u)', category: 'Amulets', level: 50, metal: 'gold', gemReq: 'ruby' },
  { recipeId: 'diamond_amulet_u', itemId: 'diamond_amulet_u', name: 'Diamond amulet (u)', category: 'Amulets', level: 70, metal: 'gold', gemReq: 'diamond' },

  { recipeId: 'unstrung_symbol', itemId: 'unstrung_symbol', name: 'Holy Symbol (u)', category: 'Silver', level: 16, metal: 'silver' },
  { recipeId: 'tiara', itemId: 'tiara', name: 'Silver Tiara', category: 'Silver', level: 23, metal: 'silver' },
];

export function buildJewelleryBody(
  state: JewelleryOpenPayload,
  selectedQty: number,
  onSelectQty: (q: number) => void,
  onCraft: (recipeId: string, qty: number) => void
): HTMLDivElement {
  const wrap = document.createElement('div');
  wrap.style.padding = '8px 10px';
  wrap.style.display = 'flex';
  wrap.style.flexDirection = 'column';
  wrap.style.gap = '6px';

  const qtyRow = document.createElement('div');
  qtyRow.style.display = 'flex';
  qtyRow.style.justifyContent = 'space-between';
  qtyRow.style.alignItems = 'center';
  qtyRow.style.flexWrap = 'wrap';
  qtyRow.style.gap = '4px';
  qtyRow.innerHTML = `<span class="osrs-p11 osrs-shadow" style="color:#E6D8B5">${escapeHtml(t('jewellery.barsCount', { gold: state.goldBars, silver: state.silverBars }))}</span>`;
  const qBtns = document.createElement('div');
  qBtns.style.display = 'flex';
  qBtns.style.gap = '3px';
  for (const q of [1, 5, 10, 28]) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `osrs-stone-btn${selectedQty === q ? ' active' : ''}`;
    b.style.padding = '1px 6px';
    b.textContent = q === 28 ? t('makex.all') : `${q}`;
    b.addEventListener('click', () => onSelectQty(q));
    qBtns.appendChild(b);
  }
  qtyRow.appendChild(qBtns);
  wrap.appendChild(qtyRow);

  const gemsSet = new Set(state.availableGems.map((g) => g.toLowerCase()));
  const scroll = document.createElement('div');
  scroll.className = 'osrs-scroll';
  scroll.style.maxHeight = '235px';
  scroll.style.display = 'flex';
  scroll.style.flexDirection = 'column';
  scroll.style.gap = '6px';

  const catLabels: Record<'Rings' | 'Necklaces' | 'Amulets' | 'Silver', string> = {
    Rings: t('jewellery.catRings'),
    Necklaces: t('jewellery.catNecklaces'),
    Amulets: t('jewellery.catAmulets'),
    Silver: t('jewellery.catSilver'),
  };
  const craftSkillName = tSkill('crafting');
  const lvlWord = t('skillguide.level');

  for (const cat of ['Rings', 'Necklaces', 'Amulets', 'Silver'] as const) {
    const sec = document.createElement('div');
    sec.style.background = '#332b22';
    sec.style.border = '1px solid #14110d';
    sec.style.padding = '5px 7px';
    sec.innerHTML = `<div class="osrs-p11 osrs-shadow" style="color:#FF981F;font-weight:700;margin-bottom:4px">${escapeHtml(catLabels[cat])}</div>`;
    const row = document.createElement('div');
    row.style.display = 'grid';
    row.style.gridTemplateColumns = 'repeat(5, 1fr)';
    row.style.gap = '4px';

    for (const r of F2P_JEWELLERY_RECIPES.filter((x) => x.category === cat)) {
      const hasBar = r.metal === 'gold' ? state.goldBars > 0 : state.silverBars > 0;
      const hasGem = !r.gemReq || gemsSet.has(r.gemReq);
      const lvlOk = state.craftingLevel >= r.level;
      const canMake = hasBar && hasGem && lvlOk;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `osrs-smith-cell${canMake ? '' : ' locked'}`;
      btn.style.flexDirection = 'column';
      btn.style.alignItems = 'center';
      btn.style.padding = '4px';
      btn.title = r.gemReq
        ? t('jewellery.tipGem', { item: r.name, skill: craftSkillName, lvl: `${lvlWord} ${r.level}`, gem: r.gemReq })
        : t('jewellery.tip', { item: r.name, skill: craftSkillName, lvl: `${lvlWord} ${r.level}` });
      btn.innerHTML = `
        <img class="osrs-item-icon osrs-crisp" src="${spriteAtlas.getItemIconUrl(r.itemId)}" />
        <div class="osrs-p11 osrs-shadow" style="font-size:9px;color:${lvlOk ? '#FFFFFF' : '#FF4040'}">${escapeHtml(lvlWord)} ${r.level}</div>
      `;
      btn.addEventListener('click', () => onCraft(r.recipeId, selectedQty));
      row.appendChild(btn);
    }
    sec.appendChild(row);
    scroll.appendChild(sec);
  }

  wrap.appendChild(scroll);
  return wrap;
}

// ============================================================================
// 5. BEGINNER CLUE SCROLL PARCHMENT & HAND-DRAWN MAP CLUE READER
// ============================================================================
export interface ClueScrollModalPayload {
  clueId?: string;
  title: string;
  hint: string;
  stepIndex: number;
  totalSteps: number;
  mapRegion?: string;
}

function resolveLocalizedClueHint(clue: ClueScrollModalPayload): string {
  if (clue.clueId) {
    const loc = tClue(clue.clueId);
    if (loc && loc !== clue.clueId) return loc;
  }
  const normalized = clue.hint.trim().toLowerCase();
  for (const [id, entry] of Object.entries(CLUE_I18N)) {
    if (entry.en.trim().toLowerCase() === normalized) {
      return tClue(id);
    }
  }
  return tDialogue(clue.hint);
}

export function buildClueScrollBody(clue: ClueScrollModalPayload): HTMLDivElement {
  const wrap = document.createElement('div');
  wrap.className = 'osrs-clue-parchment-body';

  const stepBadge = document.createElement('div');
  stepBadge.style.fontSize = '11px';
  stepBadge.style.color = '#6a4b22';
  stepBadge.style.fontWeight = '700';
  stepBadge.style.marginBottom = '8px';
  const stepNum = clue.stepIndex + 1;
  const totalNum = Math.max(1, clue.totalSteps);
  stepBadge.textContent = t('clue.stepOf', { step: stepNum, total: totalNum });
  wrap.appendChild(stepBadge);

  if (clue.mapRegion) {
    // Classic Hand-Drawn Ink-on-Parchment Map Clue with Red 'X' Dig Spot!
    const canvas = document.createElement('canvas');
    canvas.width = 300;
    canvas.height = 170;
    canvas.className = 'osrs-clue-map-canvas osrs-crisp';
    drawHandDrawnClueMap(canvas, clue.mapRegion);
    wrap.appendChild(canvas);
  }

  const textEl = document.createElement('div');
  textEl.className = 'osrs-clue-text';
  textEl.textContent = resolveLocalizedClueHint(clue);
  wrap.appendChild(textEl);

  return wrap;
}

function drawHandDrawnClueMap(canvas: HTMLCanvasElement, region: string): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const W = canvas.width;
  const H = canvas.height;
  ctx.fillStyle = '#D5BF90';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = '#5A4324';
  ctx.lineWidth = 2;
  ctx.strokeRect(4, 4, W - 8, H - 8);

  const key = region.toLowerCase();
  ctx.strokeStyle = '#2B1E10';
  ctx.fillStyle = '#2B1E10';
  ctx.lineWidth = 2;

  // Sketch river / roads / landmark walls by mapRegion
  if (key.includes('champion')) {
    // River Lum + Champions' Guild walls
    ctx.strokeStyle = '#3B6488';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(230, 8);
    ctx.bezierCurveTo(215, 65, 245, 115, 222, 162);
    ctx.stroke();
    ctx.strokeStyle = '#2B1E10';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(92, 46, 86, 62);
    ctx.font = 'bold 11px serif';
    ctx.fillText("Champions' Guild", 90, 38);
  } else if (key.includes('wizard')) {
    // Wizards' Tower causeway + circular tower
    ctx.fillStyle = '#5E84A8';
    ctx.fillRect(8, 92, W - 16, 70);
    ctx.fillStyle = '#B8A074';
    ctx.fillRect(138, 12, 24, 96);
    ctx.strokeStyle = '#2B1E10';
    ctx.beginPath();
    ctx.arc(150, 118, 30, 0, Math.PI * 2);
    ctx.fillStyle = '#C8B080';
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#2B1E10';
    ctx.font = 'bold 11px serif';
    ctx.fillText("Wizards' Tower", 110, 26);
  } else if (key.includes('falador')) {
    // Falador Standing Stones
    ctx.strokeStyle = '#2B1E10';
    ctx.strokeRect(18, 22, 92, 120);
    ctx.font = 'bold 11px serif';
    ctx.fillText('Falador Wall', 28, 16);
    for (const [sx, sy] of [[186, 60], [216, 72], [202, 108], [174, 96]]) {
      ctx.fillStyle = '#6E6960';
      ctx.fillRect(sx, sy, 12, 14);
      ctx.strokeRect(sx, sy, 12, 14);
    }
  } else {
    // Varrock East Mine / Generic Dirt Road + Rocks
    ctx.strokeStyle = '#8C744A';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(14, 140);
    ctx.lineTo(150, 88);
    ctx.lineTo(286, 42);
    ctx.stroke();
    ctx.fillStyle = '#6A655C';
    for (const [rx, ry] of [[116, 46], [140, 52], [186, 116], [214, 108]]) {
      ctx.beginPath();
      ctx.arc(rx, ry, 8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#2B1E10';
    ctx.font = 'bold 11px serif';
    ctx.fillText(region, 16, 24);
  }

  // Classic Red Ink 'X' Marks the Spot!
  const xx = key.includes('champion') ? 66 : key.includes('wizard') ? 196 : 196;
  const xy = key.includes('champion') ? 96 : key.includes('wizard') ? 118 : 84;
  ctx.strokeStyle = '#B81010';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(xx - 10, xy - 10);
  ctx.lineTo(xx + 10, xy + 10);
  ctx.moveTo(xx + 10, xy - 10);
  ctx.lineTo(xx - 10, xy + 10);
  ctx.stroke();

  // North ink compass
  ctx.fillStyle = '#2B1E10';
  ctx.font = 'bold 11px serif';
  ctx.fillText('N ↑', W - 32, 22);
}

// ============================================================================
// 6. RIVER LUM CANOE SHAPING & DESTINATION MAP MODAL
// ============================================================================
export interface CanoeOpenPayload {
  stationId: string;
  woodcuttingLevel: number;
}

const CANOE_TIERS: readonly {
  tier: 'log' | 'dugout' | 'stable' | 'waka';
  name: string;
  level: number;
  maxStops: number;
  descKey: string;
}[] = [
  { tier: 'log', name: 'Log Canoe', level: 12, maxStops: 1, descKey: 'canoe.descLog' },
  { tier: 'dugout', name: 'Dugout Canoe', level: 27, maxStops: 2, descKey: 'canoe.descDugout' },
  { tier: 'stable', name: 'Stable Dugout', level: 42, maxStops: 3, descKey: 'canoe.descStable' },
  { tier: 'waka', name: 'Waka Canoe', level: 57, maxStops: 9, descKey: 'canoe.descWaka' },
];

const CANOE_STATIONS: readonly { id: string; name: string; idx: number; wildy?: boolean }[] = [
  { id: 'lumbridge', name: 'Lumbridge', idx: 0 },
  { id: 'champions_guild', name: "Champions' Guild", idx: 1 },
  { id: 'barbarian_village', name: 'Barbarian Village', idx: 2 },
  { id: 'edgeville', name: 'Edgeville', idx: 3 },
  { id: 'wilderness_pond', name: 'Wilderness Pond (Lv 35)', idx: 4, wildy: true },
];

export function buildCanoeBody(
  state: CanoeOpenPayload,
  selectedTier: 'log' | 'dugout' | 'stable' | 'waka',
  onSelectTier: (tier: 'log' | 'dugout' | 'stable' | 'waka') => void,
  onTravel: (stationId: string, tier: 'log' | 'dugout' | 'stable' | 'waka', destId: string) => void
): HTMLDivElement {
  const wrap = document.createElement('div');
  wrap.style.padding = '10px 12px';
  wrap.style.display = 'flex';
  wrap.style.flexDirection = 'column';
  wrap.style.gap = '10px';

  // Step 1: Shape Canoe Tier
  const tierGrid = document.createElement('div');
  tierGrid.style.display = 'grid';
  tierGrid.style.gridTemplateColumns = 'repeat(4, 1fr)';
  tierGrid.style.gap = '6px';
  const lvlWord = t('skillguide.level');

  for (const ct of CANOE_TIERS) {
    const ok = state.woodcuttingLevel >= ct.level;
    const active = selectedTier === ct.tier;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `osrs-stone-btn${active ? ' active' : ''}`;
    btn.style.display = 'flex';
    btn.style.flexDirection = 'column';
    btn.style.alignItems = 'center';
    btn.style.padding = '6px 4px';
    btn.style.opacity = ok ? '1' : '0.45';
    btn.disabled = !ok;
    btn.title = t(ct.descKey);
    btn.innerHTML = `
      <span style="color:#FFFF00;font-weight:700;font-size:11px">${escapeHtml(ct.name)}</span>
      <span style="color:${ok ? '#00FF00' : '#FF4040'};font-size:10px">${escapeHtml(lvlWord)} ${ct.level}</span>
    `;
    btn.addEventListener('click', () => onSelectTier(ct.tier));
    tierGrid.appendChild(btn);
  }
  wrap.appendChild(tierGrid);

  // Step 2: River Lum Destination Map
  const curStation = CANOE_STATIONS.find((s) => s.id === state.stationId) ?? CANOE_STATIONS[0];
  const tierDef = CANOE_TIERS.find((ct) => ct.tier === selectedTier) ?? CANOE_TIERS[0];

  const mapBox = document.createElement('div');
  mapBox.style.background = '#2b4a68';
  mapBox.style.border = '2px solid #181410';
  mapBox.style.padding = '8px 10px';
  mapBox.style.display = 'flex';
  mapBox.style.flexDirection = 'column';
  mapBox.style.gap = '5px';

  const hdr = document.createElement('div');
  hdr.className = 'osrs-p11 osrs-shadow';
  hdr.style.color = '#FFE082';
  hdr.style.textAlign = 'center';
  hdr.textContent = t('canoe.destHeader', { from: curStation.name, tier: tierDef.name });
  mapBox.appendChild(hdr);

  for (const dest of [...CANOE_STATIONS].reverse()) {
    const isHere = dest.id === curStation.id;
    const dist = Math.abs(dest.idx - curStation.idx);
    const reachable =
      !isHere &&
      state.woodcuttingLevel >= tierDef.level &&
      (dest.wildy ? tierDef.tier === 'waka' : dist <= tierDef.maxStops);

    const row = document.createElement('button');
    row.type = 'button';
    row.className = `osrs-stone-btn${reachable ? ' green' : ''}`;
    row.style.display = 'flex';
    row.style.justifyContent = 'space-between';
    row.style.alignItems = 'center';
    row.style.padding = '5px 10px';
    row.disabled = !reachable;
    row.innerHTML = `
      <span style="color:${dest.wildy ? '#FF6666' : '#FFFFFF'}">${escapeHtml(dest.name)}</span>
      <span style="display:inline-flex;align-items:center;gap:3px;color:${isHere ? '#FFFF00' : reachable ? '#00FF00' : '#999999'}">${
        isHere
          ? escapeHtml(t('worldmap.youAreHere'))
          : reachable
            ? `${escapeHtml(t('canoe.paddleHere'))}${renderHudIcon('chevronRight', 11)}`
            : dest.wildy
              ? escapeHtml(t('canoe.needsWaka'))
              : escapeHtml(t('canoe.outOfRange'))
      }</span>
    `;
    row.addEventListener('click', () => onTravel(curStation.id, tierDef.tier, dest.id));
    mapBox.appendChild(row);
  }
  wrap.appendChild(mapBox);
  return wrap;
}

// ============================================================================
// 7. STRONGHOLD OF SECURITY QUIZ & BOOT PICKER
// ============================================================================
export interface StrongholdQuizPayload {
  doorId: number;
  floor: 1 | 2 | 3 | 4;
  question: string;
  options: string[];
}

export function buildStrongholdQuizBody(
  quiz: StrongholdQuizPayload,
  onAnswer: (doorId: number, optionIndex: number) => void
): HTMLDivElement {
  const wrap = document.createElement('div');
  wrap.style.padding = '12px 16px';
  wrap.style.display = 'flex';
  wrap.style.flexDirection = 'column';
  wrap.style.gap = '8px';

  const qEl = document.createElement('div');
  qEl.style.fontWeight = '700';
  qEl.style.fontSize = '13px';
  qEl.style.color = '#1e140a';
  qEl.style.textAlign = 'center';
  qEl.textContent = tDialogue(quiz.question);
  wrap.appendChild(qEl);

  quiz.options.forEach((opt, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'osrs-stone-btn';
    btn.style.padding = '6px 10px';
    btn.style.textAlign = 'left';
    btn.textContent = `${idx + 1}. ${tDialogue(opt)}`;
    btn.addEventListener('click', () => onAnswer(quiz.doorId, idx));
    wrap.appendChild(btn);
  });

  return wrap;
}

export function buildStrongholdBootsBody(onChoose: (bootId: 'fancy_boots' | 'fighting_boots') => void): HTMLDivElement {
  const wrap = document.createElement('div');
  wrap.style.padding = '12px';
  wrap.style.display = 'grid';
  wrap.style.gridTemplateColumns = '1fr 1fr';
  wrap.style.gap = '10px';

  const choices: { id: 'fancy_boots' | 'fighting_boots'; name: string; desc: string }[] = [
    { id: 'fancy_boots', name: 'Fancy Boots', desc: t('stronghold.fancyDesc') },
    { id: 'fighting_boots', name: 'Fighting Boots', desc: t('stronghold.fightingDesc') },
  ];

  for (const c of choices) {
    const card = document.createElement('div');
    card.style.background = '#383026';
    card.style.border = '1px solid #14110d';
    card.style.padding = '10px';
    card.style.display = 'flex';
    card.style.flexDirection = 'column';
    card.style.alignItems = 'center';
    card.style.gap = '6px';
    card.style.textAlign = 'center';
    card.innerHTML = `
      <img class="osrs-item-icon osrs-crisp" src="${spriteAtlas.getItemIconUrl(c.id)}" />
      <div class="osrs-b12 osrs-shadow" style="color:#FFFF00">${escapeHtml(c.name)}</div>
      <div class="osrs-p11 osrs-shadow" style="color:#E6D8B5">${escapeHtml(c.desc)}</div>
    `;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'osrs-stone-btn green';
    btn.textContent = t('stronghold.claimBoot', { item: c.name });
    btn.addEventListener('click', () => onChoose(c.id));
    card.appendChild(btn);
    wrap.appendChild(card);
  }

  return wrap;
}

// ============================================================================
// 8. CLASSIC REPORT ABUSE MODAL
// ============================================================================
const REPORT_RULE_KEYS: readonly string[] = [
  'report.rule1',
  'report.rule2',
  'report.rule3',
  'report.rule4',
  'report.rule5',
  'report.rule6',
  'report.rule7',
  'report.rule8',
  'report.rule9',
  'report.rule10',
  'report.rule11',
  'report.rule12',
];

export function buildReportAbuseBody(
  onSubmit: (targetUser: string, rule: string, addIgnore: boolean) => void
): HTMLDivElement {
  const wrap = document.createElement('div');
  wrap.style.padding = '10px 12px';
  wrap.style.display = 'flex';
  wrap.style.flexDirection = 'column';
  wrap.style.gap = '7px';

  const topRow = document.createElement('div');
  topRow.style.display = 'flex';
  topRow.style.alignItems = 'center';
  topRow.style.flexWrap = 'wrap';
  topRow.style.gap = '8px';

  const lbl = document.createElement('span');
  lbl.className = 'osrs-p11 osrs-shadow';
  lbl.style.color = '#FF981F';
  lbl.textContent = t('report.enterName');

  const nameInput = document.createElement('input');
  nameInput.className = 'osrs-input';
  nameInput.style.flex = '1';
  nameInput.style.minWidth = '110px';
  nameInput.maxLength = 16;
  nameInput.placeholder = t('report.namePh');

  const ignoreWrap = document.createElement('label');
  ignoreWrap.className = 'osrs-p11 osrs-shadow';
  ignoreWrap.style.display = 'flex';
  ignoreWrap.style.alignItems = 'center';
  ignoreWrap.style.gap = '4px';
  ignoreWrap.style.color = '#E6D8B5';
  const ignoreChk = document.createElement('input');
  ignoreChk.type = 'checkbox';
  ignoreWrap.append(ignoreChk, document.createTextNode(t('report.addIgnore')));

  topRow.append(lbl, nameInput, ignoreWrap);
  wrap.appendChild(topRow);

  const rulesGrid = document.createElement('div');
  rulesGrid.className = 'osrs-report-grid osrs-scroll';
  rulesGrid.style.display = 'grid';
  rulesGrid.style.gridTemplateColumns =
    typeof window !== 'undefined' && window.innerWidth <= 430 ? '1fr' : 'repeat(2, minmax(0, 1fr))';
  rulesGrid.style.gap = '4px';
  rulesGrid.style.maxHeight = '230px';

  for (const ruleKey of REPORT_RULE_KEYS) {
    const ruleText = t(ruleKey);
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'osrs-stone-btn';
    b.style.textAlign = 'left';
    b.style.fontSize = '10px';
    b.style.padding = '4px 7px';
    b.style.whiteSpace = 'normal';
    b.style.lineHeight = '1.25';
    b.style.height = 'auto';
    b.style.minHeight = '28px';
    b.style.minWidth = '0';
    b.style.overflowWrap = 'anywhere';
    b.textContent = ruleText;
    b.addEventListener('click', () => {
      onSubmit(nameInput.value.trim() || t('report.unknownPlayer'), ruleText, ignoreChk.checked);
    });
    rulesGrid.appendChild(b);
  }
  wrap.appendChild(rulesGrid);
  return wrap;
}

// ============================================================================
// 9. ANIMATED CHARTER SHIP SAILING MAP OVERLAY
// ============================================================================
export function buildSailingOverlay(
  fromName: string,
  toName: string,
  durationMs: number,
  onDone: () => void
): HTMLDivElement {
  const wrap = document.createElement('div');
  wrap.className = 'osrs-sailing-overlay';

  const card = document.createElement('div');
  card.className = 'osrs-parchment-surface osrs-no-shadow osrs-sailing-card';
  card.innerHTML = `<div class="osrs-q8" style="color:#4a2c0c;font-size:16px;text-align:center;margin-bottom:6px">${escapeHtml(t('sailing.voyage', { from: fromName, to: toName }))}</div>`;

  const canvas = document.createElement('canvas');
  canvas.width = 360;
  canvas.height = 170;
  canvas.className = 'osrs-crisp';
  canvas.style.border = '2px solid #5c4324';
  card.appendChild(canvas);

  const startMs = performance.now();
  const draw = (now: number) => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const t = Math.min(1, (now - startMs) / Math.max(800, durationMs));
    ctx.fillStyle = '#3B6F9C';
    ctx.fillRect(0, 0, 360, 170);

    // Parchment land edges
    ctx.fillStyle = '#B8A26A';
    ctx.beginPath();
    ctx.ellipse(42, 48, 52, 42, 0, 0, Math.PI * 2);
    ctx.ellipse(314, 126, 62, 46, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#2B1A08';
    ctx.font = 'bold 11px serif';
    ctx.fillText(fromName, 14, 48);
    ctx.fillText(toName, 266, 132);

    // Animated red dotted voyage track
    const steps = Math.floor(t * 14);
    ctx.fillStyle = '#CC1A1A';
    for (let i = 0; i <= steps; i++) {
      const f = i / 14;
      const sx = 64 + (278 - 64) * f;
      const sy = 56 + (116 - 56) * f + Math.sin(f * Math.PI) * 18;
      ctx.beginPath();
      ctx.arc(sx, sy, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Little ship hull + white sail at current progress
    const bx = 64 + (278 - 64) * t;
    const by = 56 + (116 - 56) * t + Math.sin(t * Math.PI) * 18;
    ctx.fillStyle = '#6B421E';
    ctx.fillRect(bx - 8, by - 2, 16, 6);
    ctx.fillStyle = '#F5F0E4';
    ctx.beginPath();
    ctx.moveTo(bx, by - 14);
    ctx.lineTo(bx + 8, by - 3);
    ctx.lineTo(bx, by - 3);
    ctx.closePath();
    ctx.fill();

    if (t < 1 && wrap.isConnected) {
      requestAnimationFrame(draw);
    } else if (wrap.isConnected) {
      onDone();
    }
  };
  requestAnimationFrame(draw);

  wrap.appendChild(card);
  return wrap;
}

export type ExtraSendFn = (msg: C2SMessage) => void;
