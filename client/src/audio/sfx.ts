/**
 * 147 Crisp Retro 2007 Fantasy Procedural WebAudio Sound Effects ("Open OldRune").
 * Zero external audio files — every sound is synthesized live with WebAudio API
 * and integrates cleanly with the Open OldRune baroque MIDI-SoundFont voice bank.
 * Includes complete legacy alias resolution (`SFX_ALIASES` / `resolveSfxName`) so
 * zero server or client SFX emissions are ever silently dropped!
 */

import {
  clamp,
  createVoiceOutput,
  getPinkNoiseBuffer,
  getWhiteNoiseBuffer,
  noteToFreq,
  playBrassNote,
  playCelestaNote,
  playChimeNote,
  playFluteNote,
  playHarpNote,
  playHarpsichordNote,
  playLuteNote,
  playOrganNote,
  playPercussionHit,
} from './synthUtils';

export const SFX_NAMES = [
  // UI (5)
  'ui_click',
  'ui_tab',
  'ui_error',
  'chat_notify',
  'hint_arrow',
  // Movement & World (8)
  'walk_step',
  'door_open',
  'door_close',
  'gate_open',
  'stairs_climb',
  'ladder_climb',
  'fountain_fill',
  'toll_pay',
  // Combat (22)
  'sword_slash',
  'sword_stab',
  'mace_crush',
  'axe_swing',
  'bow_draw',
  'bow_shoot',
  'arrow_hit',
  'magic_cast',
  'magic_hit',
  'magic_splash',
  'hit_damage',
  'hit_block',
  'spec_attack',
  'player_death',
  'npc_death',
  'goblin_hit',
  'cow_moo',
  'chicken_cluck',
  'sheep_baa',
  'rat_squeak',
  'skeleton_rattle',
  'demon_roar',
  // Skilling (27)
  'woodcut_chop',
  'tree_fall',
  'birds_nest',
  'fire_tinder',
  'fire_light',
  'fish_cast',
  'fish_catch',
  'cook_sizzle',
  'cook_burn',
  'mine_prospect',
  'mine_clink',
  'rock_deplete',
  'smelt_furnace',
  'smith_anvil',
  'shear_sheep',
  'spin_wheel',
  'craft_leather',
  'chisel_gem',
  'runecraft_altar',
  'pickpocket_ok',
  'thieving_stun',
  'agility_hop',
  'bury_bones',
  'pray_altar',
  'prayer_on',
  'prayer_off',
  'prayer_drain',
  // Economy & Milestones (15)
  'eat_food',
  'drink_potion',
  'coin_jingle',
  'item_pickup',
  'item_drop',
  'equip_metal',
  'equip_cloth',
  'bank_open',
  'trade_accept',
  'ge_complete',
  'teleport',
  'level_up',
  'level_up_combat',
  'level_up_magic',
  'level_up_prayer',
  'level_up_99',
  'quest_complete',
  'tutorial_step',
  // F2P Elemental & Utility Magic (18)
  'magic_wind_cast',
  'magic_wind_hit',
  'magic_water_cast',
  'magic_water_hit',
  'magic_earth_cast',
  'magic_earth_hit',
  'magic_fire_cast',
  'magic_fire_hit',
  'alchemy',
  'superheat',
  'telegrab',
  'crumble_undead',
  'spell_bind',
  'spell_curse',
  'enchant_jewellery',
  'bones_to_bananas',
  'home_teleport',
  'tele_block',
  // F2P Monsters, Bosses & Living Critters (17)
  'duck_quack',
  'frog_croak',
  'seagull_cry',
  'dragon_firebreath',
  'dragon_roar',
  'spider_hiss',
  'zombie_groan',
  'ghost_wail',
  'giant_stomp',
  'dog_bark',
  'imp_giggle',
  'bear_growl',
  'wolf_howl',
  'scorpion_snap',
  'minotaur_snort',
  'ankou_shriek',
  'golem_clank',
  // F2P Skilling, Quests, World Props & Combat Polish (26)
  'milk_cow',
  'mill_grind',
  'canoe_chop',
  'canoe_paddle',
  'ship_sail',
  'lever_pull',
  'lock_unlock',
  'spade_dig',
  'boss_spawn',
  'pottery_wheel',
  'pottery_fire',
  'fletch_cut',
  'dough_knead',
  'stile_climb',
  'crate_search',
  'crop_pick',
  'potion_mix',
  'clue_casket_open',
  'loot_drop',
  'fireworks_burst',
  'unarmed_punch',
  'shield_bash',
  'agility_complete',
  'agility_fail',
  'shop_buy',
  'shop_sell',
  // F2P Emotes (6)
  'emote_clap',
  'emote_laugh',
  'emote_yawn',
  'emote_cry',
  'emote_raspberry',
  'emote_stamp',
  // Wave 4 Iconic Member Bonus Special Attacks, Bosses & Realms (13)
  'spec_dds',
  'spec_whip',
  'spec_gmaul',
  'spec_dbaxe',
  'spec_dlong',
  'spec_dscim',
  'spec_msb',
  'dfs_fire',
  'kbd_breath',
  'mole_burrow',
  'barrows_wight',
  'fairy_ring',
  'barrows_chest',
  // Wave 6 Endgame Godswords, Claws, Dark Bow, Jad, Graardor & Slayer (9)
  'spec_ags',
  'spec_bgs',
  'spec_sgs',
  'spec_dclaws',
  'spec_dbow',
  'jad_magic_warn',
  'jad_ranged_warn',
  'graardor_slam',
  'slayer_task_complete',
] as const;

export type SfxName = (typeof SFX_NAMES)[number];

export type SfxCategory = 'ui' | 'world' | 'combat' | 'skilling' | 'milestone';

/** Minimum retrigger cooldown per SFX (ms) for 250-player burst clarity & anti-clipping. */
export const SFX_COOLDOWNS_MS: Readonly<Record<SfxName, number>> = {
  // UI
  ui_click: 32,
  ui_tab: 42,
  ui_error: 110,
  chat_notify: 140,
  hint_arrow: 240,
  // Movement & World
  walk_step: 170,
  door_open: 160,
  door_close: 160,
  gate_open: 180,
  stairs_climb: 220,
  ladder_climb: 220,
  fountain_fill: 240,
  toll_pay: 220,
  // Combat
  sword_slash: 65,
  sword_stab: 60,
  mace_crush: 75,
  axe_swing: 75,
  bow_draw: 90,
  bow_shoot: 75,
  arrow_hit: 55,
  magic_cast: 90,
  magic_hit: 70,
  magic_splash: 75,
  hit_damage: 55,
  hit_block: 55,
  spec_attack: 180,
  player_death: 450,
  npc_death: 85,
  goblin_hit: 95,
  cow_moo: 340,
  chicken_cluck: 200,
  sheep_baa: 320,
  rat_squeak: 160,
  skeleton_rattle: 120,
  demon_roar: 380,
  // Skilling
  woodcut_chop: 110,
  tree_fall: 250,
  birds_nest: 280,
  fire_tinder: 140,
  fire_light: 220,
  fish_cast: 140,
  fish_catch: 140,
  cook_sizzle: 180,
  cook_burn: 180,
  mine_prospect: 150,
  mine_clink: 110,
  rock_deplete: 190,
  smelt_furnace: 200,
  smith_anvil: 120,
  shear_sheep: 160,
  spin_wheel: 200,
  craft_leather: 140,
  chisel_gem: 140,
  runecraft_altar: 320,
  pickpocket_ok: 120,
  thieving_stun: 260,
  agility_hop: 160,
  bury_bones: 140,
  pray_altar: 360,
  prayer_on: 90,
  prayer_off: 90,
  prayer_drain: 320,
  // Economy & Milestones
  eat_food: 120,
  drink_potion: 140,
  coin_jingle: 65,
  item_pickup: 55,
  item_drop: 55,
  equip_metal: 70,
  equip_cloth: 70,
  bank_open: 180,
  trade_accept: 200,
  ge_complete: 320,
  teleport: 350,
  level_up: 500,
  level_up_combat: 550,
  level_up_magic: 550,
  level_up_prayer: 550,
  level_up_99: 800,
  quest_complete: 600,
  tutorial_step: 260,
  // Elemental & Utility Magic
  magic_wind_cast: 90,
  magic_wind_hit: 70,
  magic_water_cast: 90,
  magic_water_hit: 70,
  magic_earth_cast: 95,
  magic_earth_hit: 75,
  magic_fire_cast: 95,
  magic_fire_hit: 75,
  alchemy: 220,
  superheat: 220,
  telegrab: 220,
  crumble_undead: 160,
  spell_bind: 160,
  spell_curse: 160,
  enchant_jewellery: 200,
  bones_to_bananas: 220,
  home_teleport: 420,
  tele_block: 240,
  // F2P Critters, Monsters & Bosses
  duck_quack: 300,
  frog_croak: 320,
  seagull_cry: 340,
  dragon_firebreath: 320,
  dragon_roar: 420,
  spider_hiss: 160,
  zombie_groan: 280,
  ghost_wail: 340,
  giant_stomp: 220,
  dog_bark: 240,
  imp_giggle: 220,
  bear_growl: 300,
  wolf_howl: 320,
  scorpion_snap: 140,
  minotaur_snort: 240,
  ankou_shriek: 280,
  golem_clank: 180,
  // F2P Skilling, Quests, World Props & Combat Polish
  milk_cow: 220,
  mill_grind: 340,
  canoe_chop: 150,
  canoe_paddle: 220,
  ship_sail: 450,
  lever_pull: 200,
  lock_unlock: 180,
  spade_dig: 180,
  boss_spawn: 500,
  pottery_wheel: 200,
  pottery_fire: 220,
  fletch_cut: 110,
  dough_knead: 160,
  stile_climb: 200,
  crate_search: 180,
  crop_pick: 140,
  potion_mix: 220,
  clue_casket_open: 420,
  loot_drop: 180,
  fireworks_burst: 320,
  unarmed_punch: 60,
  shield_bash: 80,
  agility_complete: 200,
  agility_fail: 260,
  shop_buy: 75,
  shop_sell: 75,
  // F2P Emotes
  emote_clap: 220,
  emote_laugh: 300,
  emote_yawn: 380,
  emote_cry: 320,
  emote_raspberry: 260,
  emote_stamp: 200,
  // Wave 4 Bonus Specs & Bosses
  spec_dds: 180,
  spec_whip: 180,
  spec_gmaul: 150,
  spec_dbaxe: 420,
  spec_dlong: 180,
  spec_dscim: 180,
  spec_msb: 180,
  dfs_fire: 280,
  kbd_breath: 340,
  mole_burrow: 380,
  barrows_wight: 260,
  fairy_ring: 380,
  barrows_chest: 460,
  // Wave 6 Endgame Specs, Bosses & Slayer
  spec_ags: 220,
  spec_bgs: 220,
  spec_sgs: 240,
  spec_dclaws: 200,
  spec_dbow: 220,
  jad_magic_warn: 280,
  jad_ranged_warn: 280,
  graardor_slam: 300,
  slayer_task_complete: 500,
};

/** Category mapping for intelligent 250-player burst budget allocation. */
export const SFX_CATEGORIES: Readonly<Record<SfxName, SfxCategory>> = {
  ui_click: 'ui',
  ui_tab: 'ui',
  ui_error: 'ui',
  chat_notify: 'ui',
  hint_arrow: 'ui',
  walk_step: 'world',
  door_open: 'world',
  door_close: 'world',
  gate_open: 'world',
  stairs_climb: 'world',
  ladder_climb: 'world',
  fountain_fill: 'world',
  toll_pay: 'world',
  sword_slash: 'combat',
  sword_stab: 'combat',
  mace_crush: 'combat',
  axe_swing: 'combat',
  bow_draw: 'combat',
  bow_shoot: 'combat',
  arrow_hit: 'combat',
  magic_cast: 'combat',
  magic_hit: 'combat',
  magic_splash: 'combat',
  hit_damage: 'combat',
  hit_block: 'combat',
  spec_attack: 'combat',
  player_death: 'milestone',
  npc_death: 'combat',
  goblin_hit: 'combat',
  cow_moo: 'world',
  chicken_cluck: 'world',
  sheep_baa: 'world',
  rat_squeak: 'combat',
  skeleton_rattle: 'combat',
  demon_roar: 'combat',
  woodcut_chop: 'skilling',
  tree_fall: 'skilling',
  birds_nest: 'milestone',
  fire_tinder: 'skilling',
  fire_light: 'skilling',
  fish_cast: 'skilling',
  fish_catch: 'skilling',
  cook_sizzle: 'skilling',
  cook_burn: 'skilling',
  mine_prospect: 'skilling',
  mine_clink: 'skilling',
  rock_deplete: 'skilling',
  smelt_furnace: 'skilling',
  smith_anvil: 'skilling',
  shear_sheep: 'skilling',
  spin_wheel: 'skilling',
  craft_leather: 'skilling',
  chisel_gem: 'skilling',
  runecraft_altar: 'milestone',
  pickpocket_ok: 'skilling',
  thieving_stun: 'skilling',
  agility_hop: 'skilling',
  bury_bones: 'skilling',
  pray_altar: 'milestone',
  prayer_on: 'skilling',
  prayer_off: 'skilling',
  prayer_drain: 'skilling',
  eat_food: 'skilling',
  drink_potion: 'skilling',
  coin_jingle: 'ui',
  item_pickup: 'world',
  item_drop: 'world',
  equip_metal: 'world',
  equip_cloth: 'world',
  bank_open: 'ui',
  trade_accept: 'milestone',
  ge_complete: 'milestone',
  teleport: 'milestone',
  level_up: 'milestone',
  level_up_combat: 'milestone',
  level_up_magic: 'milestone',
  level_up_prayer: 'milestone',
  level_up_99: 'milestone',
  quest_complete: 'milestone',
  tutorial_step: 'milestone',
  magic_wind_cast: 'combat',
  magic_wind_hit: 'combat',
  magic_water_cast: 'combat',
  magic_water_hit: 'combat',
  magic_earth_cast: 'combat',
  magic_earth_hit: 'combat',
  magic_fire_cast: 'combat',
  magic_fire_hit: 'combat',
  alchemy: 'skilling',
  superheat: 'skilling',
  telegrab: 'skilling',
  crumble_undead: 'combat',
  spell_bind: 'combat',
  spell_curse: 'combat',
  enchant_jewellery: 'skilling',
  bones_to_bananas: 'skilling',
  home_teleport: 'milestone',
  tele_block: 'combat',
  duck_quack: 'world',
  frog_croak: 'world',
  seagull_cry: 'world',
  dragon_firebreath: 'combat',
  dragon_roar: 'combat',
  spider_hiss: 'combat',
  zombie_groan: 'combat',
  ghost_wail: 'world',
  giant_stomp: 'combat',
  dog_bark: 'world',
  imp_giggle: 'world',
  bear_growl: 'combat',
  wolf_howl: 'combat',
  scorpion_snap: 'combat',
  minotaur_snort: 'combat',
  ankou_shriek: 'combat',
  golem_clank: 'combat',
  milk_cow: 'skilling',
  mill_grind: 'world',
  canoe_chop: 'skilling',
  canoe_paddle: 'world',
  ship_sail: 'world',
  lever_pull: 'world',
  lock_unlock: 'world',
  spade_dig: 'skilling',
  boss_spawn: 'milestone',
  pottery_wheel: 'skilling',
  pottery_fire: 'skilling',
  fletch_cut: 'skilling',
  dough_knead: 'skilling',
  stile_climb: 'world',
  crate_search: 'world',
  crop_pick: 'skilling',
  potion_mix: 'skilling',
  clue_casket_open: 'milestone',
  loot_drop: 'milestone',
  fireworks_burst: 'milestone',
  unarmed_punch: 'combat',
  shield_bash: 'combat',
  agility_complete: 'skilling',
  agility_fail: 'skilling',
  shop_buy: 'ui',
  shop_sell: 'ui',
  emote_clap: 'world',
  emote_laugh: 'world',
  emote_yawn: 'world',
  emote_cry: 'world',
  emote_raspberry: 'world',
  emote_stamp: 'world',
  spec_dds: 'combat',
  spec_whip: 'combat',
  spec_gmaul: 'combat',
  spec_dbaxe: 'combat',
  spec_dlong: 'combat',
  spec_dscim: 'combat',
  spec_msb: 'combat',
  dfs_fire: 'combat',
  kbd_breath: 'combat',
  mole_burrow: 'combat',
  barrows_wight: 'combat',
  fairy_ring: 'milestone',
  barrows_chest: 'milestone',
  spec_ags: 'combat',
  spec_bgs: 'combat',
  spec_sgs: 'combat',
  spec_dclaws: 'combat',
  spec_dbow: 'combat',
  jad_magic_warn: 'combat',
  jad_ranged_warn: 'combat',
  graardor_slam: 'combat',
  slayer_task_complete: 'milestone',
};

/** Organic micro-pitch variance for repeatable sounds so combat & skilling stay lively. */
const ORGANIC_VARIANCE: Readonly<Partial<Record<SfxName, number>>> = {
  walk_step: 0.08,
  sword_slash: 0.06,
  sword_stab: 0.06,
  mace_crush: 0.05,
  axe_swing: 0.05,
  bow_shoot: 0.05,
  arrow_hit: 0.06,
  hit_damage: 0.06,
  hit_block: 0.05,
  npc_death: 0.08,
  goblin_hit: 0.09,
  cow_moo: 0.06,
  chicken_cluck: 0.09,
  sheep_baa: 0.07,
  rat_squeak: 0.1,
  skeleton_rattle: 0.07,
  woodcut_chop: 0.07,
  mine_clink: 0.06,
  smith_anvil: 0.04,
  shear_sheep: 0.06,
  chisel_gem: 0.05,
  eat_food: 0.05,
  drink_potion: 0.04,
  coin_jingle: 0.04,
  magic_wind_cast: 0.05,
  magic_water_cast: 0.05,
  magic_earth_cast: 0.05,
  magic_fire_cast: 0.05,
  duck_quack: 0.09,
  frog_croak: 0.08,
  seagull_cry: 0.08,
  spider_hiss: 0.08,
  zombie_groan: 0.07,
  dog_bark: 0.09,
  imp_giggle: 0.1,
  bear_growl: 0.06,
  wolf_howl: 0.07,
  scorpion_snap: 0.08,
  golem_clank: 0.06,
  fletch_cut: 0.07,
  spade_dig: 0.06,
  crop_pick: 0.07,
  unarmed_punch: 0.07,
  shield_bash: 0.05,
  canoe_chop: 0.07,
  canoe_paddle: 0.06,
};

/**
 * Legacy & shorthand SFX alias mapping covering all 31 previously dropped server emissions
 * plus intuitive shorthand names so no valid gameplay cue is ever silently discarded.
 */
export const SFX_ALIASES: Readonly<Record<string, SfxName>> = {
  hit: 'hit_damage',
  block: 'hit_block',
  special_attack: 'spec_attack',
  eat: 'eat_food',
  drink: 'drink_potion',
  equip: 'equip_metal',
  unequip: 'equip_cloth',
  pickup: 'item_pickup',
  drop: 'item_drop',
  coins: 'coin_jingle',
  coins_jingle: 'coin_jingle',
  death: 'player_death',
  mine_hit: 'mine_clink',
  fishing_cast: 'fish_cast',
  firemake_strike: 'fire_tinder',
  fire_ignite: 'fire_light',
  furnace_smelt: 'smelt_furnace',
  anvil_hit: 'smith_anvil',
  sheep_shear: 'shear_sheep',
  water_fill: 'fountain_fill',
  runecraft_bind: 'runecraft_altar',
  agility_step: 'agility_hop',
  ghost_appear: 'ghost_wail',
  spell_cast: 'magic_cast',
  spell_hit: 'magic_hit',
  spell_splash: 'magic_splash',
  spell_wind: 'magic_wind_cast',
  spell_water: 'magic_water_cast',
  spell_earth: 'magic_earth_cast',
  spell_fire: 'magic_fire_cast',
  teleport_home: 'home_teleport',
  dig: 'spade_dig',
  lever: 'lever_pull',
  unlock: 'lock_unlock',
  canoe: 'canoe_paddle',
  sail: 'ship_sail',
  punch: 'unarmed_punch',
  dragonfire: 'dragon_firebreath',
  pottery_spin: 'pottery_wheel',
  fireworks: 'fireworks_burst',
  clue_open: 'clue_casket_open',
  casket_open: 'clue_casket_open',
  stronghold_door: 'gate_open',
  stronghold_chest: 'clue_casket_open',
  emote: 'emote_clap',
  // Wave 4 Bonus Special Attack & Boss aliases
  dds_spec: 'spec_dds',
  dragon_dagger_spec: 'spec_dds',
  puncture: 'spec_dds',
  whip_spec: 'spec_whip',
  abyssal_whip_spec: 'spec_whip',
  energy_drain: 'spec_whip',
  gmaul_spec: 'spec_gmaul',
  granite_maul_spec: 'spec_gmaul',
  quick_smash: 'spec_gmaul',
  dbaxe_spec: 'spec_dbaxe',
  dragon_battleaxe_spec: 'spec_dbaxe',
  rampage: 'spec_dbaxe',
  dlong_spec: 'spec_dlong',
  dragon_longsword_spec: 'spec_dlong',
  cleave: 'spec_dlong',
  dscim_spec: 'spec_dscim',
  dragon_scimitar_spec: 'spec_dscim',
  sever: 'spec_dscim',
  msb_spec: 'spec_msb',
  magic_shortbow_spec: 'spec_msb',
  snapshot: 'spec_msb',
  dfs_spec: 'dfs_fire',
  kbd_fire: 'kbd_breath',
  kbd_attack: 'kbd_breath',
  mole_dig: 'mole_burrow',
  mole_escape: 'mole_burrow',
  barrows_spawn: 'barrows_wight',
  barrows_open: 'barrows_chest',
  barrows_drop: 'barrows_chest',
  defender_drop: 'loot_drop',
  fairy_teleport: 'fairy_ring',
  zanaris_enter: 'fairy_ring',
  // Wave 6 Endgame aliases
  the_judgement: 'spec_ags',
  ags_spec: 'spec_ags',
  armadyl_godsword_spec: 'spec_ags',
  warstrike: 'spec_bgs',
  bgs_spec: 'spec_bgs',
  bandos_godsword_spec: 'spec_bgs',
  healing_blade: 'spec_sgs',
  sgs_spec: 'spec_sgs',
  saradomin_godsword_spec: 'spec_sgs',
  zgs_spec: 'spec_ags',
  ice_cleave: 'spec_ags',
  slice_and_dice: 'spec_dclaws',
  dclaws_spec: 'spec_dclaws',
  dragon_claws_spec: 'spec_dclaws',
  descent_of_darkness: 'spec_dbow',
  dbow_spec: 'spec_dbow',
  dark_bow_spec: 'spec_dbow',
  jad_magic: 'jad_magic_warn',
  jad_mage: 'jad_magic_warn',
  jad_mage_warn: 'jad_magic_warn',
  jad_ranged: 'jad_ranged_warn',
  jad_range: 'jad_ranged_warn',
  jad_range_warn: 'jad_ranged_warn',
  jad_stomp: 'jad_ranged_warn',
  graardor_attack: 'graardor_slam',
  graardor_range: 'graardor_slam',
  graardor_roar: 'graardor_slam',
  slayer_complete: 'slayer_task_complete',
  slayer_task: 'slayer_task_complete',
  fletch_string: 'bow_draw',
  bow_string: 'bow_draw',
};

/** Jingle SFX that automatically duck background music to prevent polytonal key clashes. */
export const JINGLE_DUCK_DURATIONS_SEC: Readonly<Partial<Record<SfxName, number>>> = {
  level_up: 1.9,
  level_up_combat: 2.15,
  level_up_magic: 2.0,
  level_up_prayer: 2.1,
  level_up_99: 2.9,
  quest_complete: 2.55,
  player_death: 2.0,
  tutorial_step: 1.05,
  clue_casket_open: 1.6,
  boss_spawn: 1.5,
  barrows_chest: 1.8,
  fairy_ring: 1.15,
  slayer_task_complete: 2.1,
};

/**
 * Resolve either a canonical SfxName or any supported legacy alias string to its canonical SfxName.
 * Returns null if completely unrecognized.
 */
export function resolveSfxName(name: string): SfxName | null {
  const key = name.trim();
  if (Object.prototype.hasOwnProperty.call(SFX_SYNTHS, key)) {
    return key as SfxName;
  }
  const lower = key.toLowerCase();
  if (Object.prototype.hasOwnProperty.call(SFX_SYNTHS, lower)) {
    return lower as SfxName;
  }
  const alias = SFX_ALIASES[lower];
  return alias ?? null;
}

export interface SfxSynthParams {
  ctx: BaseAudioContext;
  destination: AudioNode;
  reverbSend?: AudioNode | null;
  time: number;
  volume: number;
  pan: number;
  pitchScale: number;
}

export function getOrganicPitchScale(name: SfxName): number {
  const spread = ORGANIC_VARIANCE[name];
  if (!spread) return 1.0;
  return 1 + (Math.random() * 2 - 1) * spread;
}

export function isValidSfxName(name: string): name is SfxName {
  return Object.prototype.hasOwnProperty.call(SFX_SYNTHS, name);
}

// ---------------------------------------------------------------------------
// Low-level SFX synthesis building blocks
// ---------------------------------------------------------------------------

function scheduleNoiseBurst(
  ctx: BaseAudioContext,
  dest: AudioNode,
  time: number,
  dur: number,
  options: {
    pink?: boolean;
    filterType: BiquadFilterType;
    freqStart: number;
    freqEnd?: number;
    q?: number;
    gain: number;
    attack?: number;
  },
): AudioBufferSourceNode {
  const src = ctx.createBufferSource();
  src.buffer = options.pink ? getPinkNoiseBuffer(ctx) : getWhiteNoiseBuffer(ctx);
  const maxOffset = Math.max(0, src.buffer.duration - dur - 0.05);
  const offset = maxOffset > 0 ? Math.random() * maxOffset : 0;

  const filter = ctx.createBiquadFilter();
  filter.type = options.filterType;
  filter.Q.setValueAtTime(options.q ?? 1.0, time);
  filter.frequency.setValueAtTime(Math.max(20, options.freqStart), time);
  if (options.freqEnd !== undefined) {
    filter.frequency.exponentialRampToValueAtTime(Math.max(20, options.freqEnd), time + dur);
  }

  const attack = Math.min(options.attack ?? 0.005, dur * 0.45);
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(Math.max(0.0002, options.gain), time + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

  src.connect(filter);
  filter.connect(env);
  env.connect(dest);

  src.start(time, offset);
  src.stop(time + dur + 0.02);
  return src;
}

function scheduleTone(
  ctx: BaseAudioContext,
  dest: AudioNode,
  time: number,
  dur: number,
  options: {
    type: OscillatorType;
    freqStart: number;
    freqEnd?: number;
    gain: number;
    attack?: number;
  },
): OscillatorNode {
  const osc = ctx.createOscillator();
  osc.type = options.type;
  osc.frequency.setValueAtTime(Math.max(20, options.freqStart), time);
  if (options.freqEnd !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, options.freqEnd), time + dur);
  }

  const attack = Math.min(options.attack ?? 0.004, dur * 0.45);
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(Math.max(0.0002, options.gain), time + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

  osc.connect(env);
  env.connect(dest);

  osc.start(time);
  osc.stop(time + dur + 0.02);
  return osc;
}

function scheduleFilteredTone(
  ctx: BaseAudioContext,
  dest: AudioNode,
  time: number,
  dur: number,
  options: {
    type: OscillatorType;
    freqStart: number;
    freqMid?: number;
    freqEnd?: number;
    filterType: BiquadFilterType;
    filterFreq: number;
    filterQ?: number;
    gain: number;
    attack?: number;
    vibratoHz?: number;
    vibratoDepth?: number;
  },
): OscillatorNode {
  const osc = ctx.createOscillator();
  osc.type = options.type;
  osc.frequency.setValueAtTime(Math.max(20, options.freqStart), time);
  if (options.freqMid !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, options.freqMid), time + dur * 0.45);
  }
  if (options.freqEnd !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, options.freqEnd), time + dur);
  }

  if (options.vibratoHz && options.vibratoDepth) {
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(options.vibratoHz, time);
    const lfoG = ctx.createGain();
    lfoG.gain.setValueAtTime(options.vibratoDepth, time);
    lfo.connect(lfoG);
    lfoG.connect(osc.frequency);
    lfo.start(time);
    lfo.stop(time + dur + 0.02);
  }

  const filter = ctx.createBiquadFilter();
  filter.type = options.filterType;
  filter.frequency.setValueAtTime(Math.max(40, options.filterFreq), time);
  filter.Q.setValueAtTime(options.filterQ ?? 1.5, time);

  const attack = Math.min(options.attack ?? 0.015, dur * 0.4);
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(Math.max(0.0002, options.gain), time + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

  osc.connect(filter);
  filter.connect(env);
  env.connect(dest);

  osc.start(time);
  osc.stop(time + dur + 0.02);
  return osc;
}

function autoCleanupAfter(node: AudioScheduledSourceNode, cleanup: () => void): void {
  node.onended = () => {
    cleanup();
  };
}

function scheduleSentinelCleanup(
  ctx: BaseAudioContext,
  input: AudioNode,
  endTime: number,
  cleanup: () => void,
): void {
  const sentinel = scheduleTone(ctx, input, endTime, 0.02, {
    type: 'sine',
    freqStart: 440,
    gain: 0.0001,
  });
  autoCleanupAfter(sentinel, cleanup);
}

// ===========================================================================
// All 77 Authentic 2007 OSRS Procedural Sound Effects
// ===========================================================================

type SfxSynthFn = (p: SfxSynthParams) => void;

const SFX_SYNTHS: Readonly<Record<SfxName, SfxSynthFn>> = {
  // =========================================================================
  // UI (5)
  // =========================================================================

  ui_click({ ctx, destination, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan);
    const v = clamp(volume, 0.01, 1);
    const tail = scheduleTone(ctx, input, time, 0.036, {
      type: 'triangle',
      freqStart: 980 * pitchScale,
      freqEnd: 520 * pitchScale,
      gain: v * 0.24,
      attack: 0.002,
    });
    scheduleNoiseBurst(ctx, input, time, 0.016, {
      filterType: 'bandpass',
      freqStart: 2400 * pitchScale,
      q: 2.2,
      gain: v * 0.14,
      attack: 0.001,
    });
    autoCleanupAfter(tail, cleanup);
  },

  ui_tab({ ctx, destination, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan);
    const v = clamp(volume, 0.01, 1);
    const tail = scheduleTone(ctx, input, time, 0.052, {
      type: 'triangle',
      freqStart: 620 * pitchScale,
      freqEnd: 340 * pitchScale,
      gain: v * 0.25,
      attack: 0.002,
    });
    scheduleNoiseBurst(ctx, input, time, 0.028, {
      pink: true,
      filterType: 'bandpass',
      freqStart: 1350 * pitchScale,
      q: 1.6,
      gain: v * 0.16,
      attack: 0.002,
    });
    autoCleanupAfter(tail, cleanup);
  },

  ui_error({ ctx, destination, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan);
    const v = clamp(volume, 0.01, 1);
    // Classic blunt descending retro two-tone "nope!" thud
    scheduleFilteredTone(ctx, input, time, 0.085, {
      type: 'square',
      freqStart: 230 * pitchScale,
      freqEnd: 205 * pitchScale,
      filterType: 'lowpass',
      filterFreq: 720,
      gain: v * 0.18,
      attack: 0.004,
    });
    const tail = scheduleFilteredTone(ctx, input, time + 0.09, 0.14, {
      type: 'square',
      freqStart: 165 * pitchScale,
      freqEnd: 138 * pitchScale,
      filterType: 'lowpass',
      filterFreq: 560,
      gain: v * 0.2,
      attack: 0.004,
    });
    autoCleanupAfter(tail, cleanup);
  },

  chat_notify({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.22);
    const v = clamp(volume, 0.01, 1);
    // Crisp gentle private-message / trade-request chime blip
    scheduleTone(ctx, input, time, 0.09, {
      type: 'sine',
      freqStart: 880 * pitchScale,
      gain: v * 0.16,
      attack: 0.003,
    });
    const tail = scheduleTone(ctx, input, time + 0.065, 0.14, {
      type: 'sine',
      freqStart: 1318.5 * pitchScale,
      gain: v * 0.18,
      attack: 0.003,
    });
    autoCleanupAfter(tail, cleanup);
  },

  hint_arrow({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.34);
    const v = clamp(volume, 0.01, 1);
    // Sparkling Tutorial Island yellow hint-arrow objective bell
    playChimeNote({
      ctx,
      destination: input,
      reverbSend,
      time,
      freq: noteToFreq('G5'),
      durationSec: 0.24,
      velocity: v * 0.65,
    });
    playChimeNote({
      ctx,
      destination: input,
      reverbSend,
      time: time + 0.09,
      freq: noteToFreq('D6'),
      durationSec: 0.34,
      velocity: v * 0.72,
    });
    scheduleSentinelCleanup(ctx, input, time + 0.65, cleanup);
  },

  // =========================================================================
  // MOVEMENT & WORLD (8)
  // =========================================================================

  walk_step({ ctx, destination, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan);
    const v = clamp(volume, 0.01, 1);
    const tail = scheduleTone(ctx, input, time, 0.06, {
      type: 'sine',
      freqStart: 135 * pitchScale,
      freqEnd: 62 * pitchScale,
      gain: v * 0.16,
      attack: 0.004,
    });
    scheduleNoiseBurst(ctx, input, time, 0.055, {
      pink: true,
      filterType: 'lowpass',
      freqStart: 640 * pitchScale,
      freqEnd: 280 * pitchScale,
      gain: v * 0.15,
      attack: 0.004,
    });
    autoCleanupAfter(tail, cleanup);
  },

  door_open({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.18);
    const v = clamp(volume, 0.01, 1);
    // Wooden latch click + classic OSRS creaky oak hinge swing
    scheduleNoiseBurst(ctx, input, time, 0.025, {
      filterType: 'bandpass',
      freqStart: 2100 * pitchScale,
      q: 2.5,
      gain: v * 0.22,
      attack: 0.002,
    });
    const tail = scheduleFilteredTone(ctx, input, time + 0.03, 0.22, {
      type: 'sawtooth',
      freqStart: 210 * pitchScale,
      freqMid: 340 * pitchScale,
      freqEnd: 265 * pitchScale,
      filterType: 'bandpass',
      filterFreq: 680 * pitchScale,
      filterQ: 4.2,
      gain: v * 0.16,
      attack: 0.02,
      vibratoHz: 28,
      vibratoDepth: 16,
    });
    autoCleanupAfter(tail, cleanup);
  },

  door_close({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.2);
    const v = clamp(volume, 0.01, 1);
    // Quick short swing + solid medieval oak door shut thump
    scheduleFilteredTone(ctx, input, time, 0.09, {
      type: 'sawtooth',
      freqStart: 280 * pitchScale,
      freqEnd: 170 * pitchScale,
      filterType: 'bandpass',
      filterFreq: 560,
      filterQ: 3.5,
      gain: v * 0.1,
      attack: 0.01,
    });
    const tail = scheduleTone(ctx, input, time + 0.085, 0.12, {
      type: 'triangle',
      freqStart: 155 * pitchScale,
      freqEnd: 54 * pitchScale,
      gain: v * 0.36,
      attack: 0.003,
    });
    scheduleNoiseBurst(ctx, input, time + 0.085, 0.07, {
      pink: true,
      filterType: 'lowpass',
      freqStart: 780 * pitchScale,
      freqEnd: 220 * pitchScale,
      gain: v * 0.26,
      attack: 0.002,
    });
    autoCleanupAfter(tail, cleanup);
  },

  gate_open({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.18);
    const v = clamp(volume, 0.01, 1);
    // Iron/wood fence latch clink + longer pasture gate creak
    scheduleTone(ctx, input, time, 0.055, {
      type: 'triangle',
      freqStart: 1380 * pitchScale,
      freqEnd: 920 * pitchScale,
      gain: v * 0.18,
      attack: 0.002,
    });
    const tail = scheduleFilteredTone(ctx, input, time + 0.045, 0.28, {
      type: 'sawtooth',
      freqStart: 320 * pitchScale,
      freqMid: 470 * pitchScale,
      freqEnd: 380 * pitchScale,
      filterType: 'bandpass',
      filterFreq: 920 * pitchScale,
      filterQ: 5.0,
      gain: v * 0.15,
      attack: 0.025,
      vibratoHz: 22,
      vibratoDepth: 20,
    });
    autoCleanupAfter(tail, cleanup);
  },

  stairs_climb({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.22);
    const v = clamp(volume, 0.01, 1);
    // 4 ascending medieval stone staircase footsteps
    let tail: AudioScheduledSourceNode | null = null;
    for (let i = 0; i < 4; i++) {
      const t = time + i * 0.105;
      const stepPitch = pitchScale * (0.94 + i * 0.07);
      tail = scheduleTone(ctx, input, t, 0.07, {
        type: 'triangle',
        freqStart: 150 * stepPitch,
        freqEnd: 68 * stepPitch,
        gain: v * (0.24 - i * 0.02),
        attack: 0.003,
      });
      scheduleNoiseBurst(ctx, input, t, 0.05, {
        pink: true,
        filterType: 'bandpass',
        freqStart: 880 * stepPitch,
        freqEnd: 360 * stepPitch,
        q: 1.4,
        gain: v * 0.18,
        attack: 0.002,
      });
    }
    if (tail) autoCleanupAfter(tail, cleanup);
    else cleanup();
  },

  ladder_climb({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.16);
    const v = clamp(volume, 0.01, 1);
    // Rapid hollow wooden ladder rung taps (classic 4-rung climb!)
    let tail: AudioScheduledSourceNode | null = null;
    for (let i = 0; i < 4; i++) {
      const t = time + i * 0.088;
      const rungHz = (340 + i * 38) * pitchScale;
      tail = scheduleTone(ctx, input, t, 0.055, {
        type: 'triangle',
        freqStart: rungHz,
        freqEnd: rungHz * 0.58,
        gain: v * 0.26,
        attack: 0.002,
      });
      scheduleNoiseBurst(ctx, input, t, 0.024, {
        filterType: 'bandpass',
        freqStart: 1450 * pitchScale,
        q: 2.2,
        gain: v * 0.14,
        attack: 0.001,
      });
    }
    if (tail) autoCleanupAfter(tail, cleanup);
    else cleanup();
  },

  fountain_fill({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.24);
    const v = clamp(volume, 0.01, 1);
    // Pouring water + rising hollow jug glug-glug-glug pitch!
    scheduleNoiseBurst(ctx, input, time, 0.42, {
      filterType: 'bandpass',
      freqStart: 950 * pitchScale,
      freqEnd: 2400 * pitchScale,
      q: 1.8,
      gain: v * 0.18,
      attack: 0.04,
    });
    const glugs: ReadonlyArray<readonly [number, number, number]> = [
      [0.04, 280, 440],
      [0.14, 390, 620],
      [0.25, 520, 820],
      [0.35, 680, 1080],
    ];
    let tail: OscillatorNode | null = null;
    for (const [offset, f0, f1] of glugs) {
      tail = scheduleTone(ctx, input, time + offset, 0.095, {
        type: 'sine',
        freqStart: f0 * pitchScale,
        freqEnd: f1 * pitchScale,
        gain: v * 0.18,
        attack: 0.008,
      });
    }
    if (tail) autoCleanupAfter(tail, cleanup);
    else cleanup();
  },

  toll_pay({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.24);
    const v = clamp(volume, 0.01, 1);
    // Al Kharid 10gp toll gate: two gold coins dropped + heavy gate latch open!
    for (const [offset, hz] of [
      [0.0, 3520],
      [0.055, 4480],
    ] as const) {
      scheduleTone(ctx, input, time + offset, 0.13, {
        type: 'sine',
        freqStart: hz * pitchScale,
        gain: v * 0.18,
        attack: 0.002,
      });
    }
    const tail = scheduleFilteredTone(ctx, input, time + 0.13, 0.22, {
      type: 'sawtooth',
      freqStart: 250 * pitchScale,
      freqEnd: 380 * pitchScale,
      filterType: 'bandpass',
      filterFreq: 760,
      filterQ: 4.0,
      gain: v * 0.14,
      attack: 0.02,
    });
    autoCleanupAfter(tail, cleanup);
  },

  // =========================================================================
  // COMBAT (22)
  // =========================================================================

  sword_slash({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.14);
    const v = clamp(volume, 0.01, 1);
    const tail = scheduleNoiseBurst(ctx, input, time, 0.16, {
      filterType: 'bandpass',
      freqStart: 2250 * pitchScale,
      freqEnd: 420 * pitchScale,
      q: 2.0,
      gain: v * 0.34,
      attack: 0.012,
    });
    scheduleTone(ctx, input, time, 0.11, {
      type: 'sine',
      freqStart: 1740 * pitchScale,
      freqEnd: 1180 * pitchScale,
      gain: v * 0.075,
      attack: 0.006,
    });
    autoCleanupAfter(tail, cleanup);
  },

  sword_stab({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.12);
    const v = clamp(volume, 0.01, 1);
    // Quick crisp piercing dagger/rapier lunge zip!
    const tail = scheduleNoiseBurst(ctx, input, time, 0.1, {
      filterType: 'bandpass',
      freqStart: 3600 * pitchScale,
      freqEnd: 1350 * pitchScale,
      q: 2.8,
      gain: v * 0.32,
      attack: 0.004,
    });
    scheduleTone(ctx, input, time, 0.075, {
      type: 'sine',
      freqStart: 2450 * pitchScale,
      freqEnd: 1620 * pitchScale,
      gain: v * 0.11,
      attack: 0.002,
    });
    autoCleanupAfter(tail, cleanup);
  },

  mace_crush({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.16);
    const v = clamp(volume, 0.01, 1);
    // Heavy blunt warhammer/mace swing + crushing bone-thud
    scheduleNoiseBurst(ctx, input, time, 0.14, {
      pink: true,
      filterType: 'lowpass',
      freqStart: 1100 * pitchScale,
      freqEnd: 260 * pitchScale,
      q: 1.4,
      gain: v * 0.36,
      attack: 0.016,
    });
    const tail = scheduleTone(ctx, input, time + 0.045, 0.16, {
      type: 'triangle',
      freqStart: 165 * pitchScale,
      freqEnd: 46 * pitchScale,
      gain: v * 0.44,
      attack: 0.004,
    });
    autoCleanupAfter(tail, cleanup);
  },

  axe_swing({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.16);
    const v = clamp(volume, 0.01, 1);
    // Wide heavy battleaxe cleave whoosh
    const tail = scheduleNoiseBurst(ctx, input, time, 0.22, {
      pink: true,
      filterType: 'bandpass',
      freqStart: 1550 * pitchScale,
      freqEnd: 310 * pitchScale,
      q: 1.6,
      gain: v * 0.38,
      attack: 0.018,
    });
    scheduleTone(ctx, input, time + 0.01, 0.16, {
      type: 'triangle',
      freqStart: 520 * pitchScale,
      freqEnd: 210 * pitchScale,
      gain: v * 0.12,
      attack: 0.01,
    });
    autoCleanupAfter(tail, cleanup);
  },

  bow_draw({ ctx, destination, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan);
    const v = clamp(volume, 0.01, 1);
    // Taut wooden yew bow creak + bowstring stretch tension
    const tail = scheduleFilteredTone(ctx, input, time, 0.24, {
      type: 'sawtooth',
      freqStart: 170 * pitchScale,
      freqEnd: 285 * pitchScale,
      filterType: 'bandpass',
      filterFreq: 680 * pitchScale,
      filterQ: 4.5,
      gain: v * 0.14,
      attack: 0.04,
      vibratoHz: 24,
      vibratoDepth: 10,
    });
    scheduleNoiseBurst(ctx, input, time, 0.2, {
      pink: true,
      filterType: 'bandpass',
      freqStart: 1100 * pitchScale,
      freqEnd: 1700 * pitchScale,
      q: 2.0,
      gain: v * 0.1,
      attack: 0.03,
    });
    autoCleanupAfter(tail, cleanup);
  },

  bow_shoot({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.12);
    const v = clamp(volume, 0.01, 1);
    scheduleTone(ctx, input, time, 0.12, {
      type: 'triangle',
      freqStart: 320 * pitchScale,
      freqEnd: 145 * pitchScale,
      gain: v * 0.3,
      attack: 0.003,
    });
    const tail = scheduleNoiseBurst(ctx, input, time + 0.015, 0.15, {
      filterType: 'bandpass',
      freqStart: 3600 * pitchScale,
      freqEnd: 1200 * pitchScale,
      q: 3.2,
      gain: v * 0.26,
      attack: 0.008,
    });
    autoCleanupAfter(tail, cleanup);
  },

  arrow_hit({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.12);
    const v = clamp(volume, 0.01, 1);
    // Crisp arrow fletch thwack + shaft tremble
    const tail = scheduleTone(ctx, input, time, 0.095, {
      type: 'triangle',
      freqStart: 290 * pitchScale,
      freqEnd: 95 * pitchScale,
      gain: v * 0.36,
      attack: 0.002,
    });
    scheduleNoiseBurst(ctx, input, time, 0.045, {
      filterType: 'bandpass',
      freqStart: 2300 * pitchScale,
      freqEnd: 780 * pitchScale,
      q: 2.0,
      gain: v * 0.28,
      attack: 0.001,
    });
    autoCleanupAfter(tail, cleanup);
  },

  magic_cast({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.32);
    const v = clamp(volume, 0.01, 1);
    const osc1 = scheduleTone(ctx, input, time, 0.3, {
      type: 'sine',
      freqStart: 380 * pitchScale,
      freqEnd: 1120 * pitchScale,
      gain: v * 0.22,
      attack: 0.025,
    });
    scheduleTone(ctx, input, time, 0.28, {
      type: 'triangle',
      freqStart: 570 * pitchScale,
      freqEnd: 1680 * pitchScale,
      gain: v * 0.13,
      attack: 0.03,
    });
    scheduleTone(ctx, input, time + 0.06, 0.16, {
      type: 'sine',
      freqStart: 1760 * pitchScale,
      freqEnd: 2340 * pitchScale,
      gain: v * 0.09,
      attack: 0.01,
    });
    scheduleNoiseBurst(ctx, input, time, 0.24, {
      filterType: 'bandpass',
      freqStart: 1400 * pitchScale,
      freqEnd: 4200 * pitchScale,
      q: 3.5,
      gain: v * 0.14,
      attack: 0.02,
    });
    autoCleanupAfter(osc1, cleanup);
  },

  magic_hit({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.28);
    const v = clamp(volume, 0.01, 1);
    const tail = scheduleTone(ctx, input, time, 0.26, {
      type: 'sine',
      freqStart: 320 * pitchScale,
      freqEnd: 78 * pitchScale,
      gain: v * 0.34,
      attack: 0.005,
    });
    scheduleTone(ctx, input, time, 0.22, {
      type: 'triangle',
      freqStart: 1240 * pitchScale,
      freqEnd: 480 * pitchScale,
      gain: v * 0.16,
      attack: 0.004,
    });
    scheduleNoiseBurst(ctx, input, time, 0.21, {
      filterType: 'bandpass',
      freqStart: 2800 * pitchScale,
      freqEnd: 520 * pitchScale,
      q: 1.5,
      gain: v * 0.3,
      attack: 0.004,
    });
    autoCleanupAfter(tail, cleanup);
  },

  magic_splash({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.16);
    const v = clamp(volume, 0.01, 1);
    // Iconic OSRS sad spell fizzle / muted poof!
    const tail = scheduleNoiseBurst(ctx, input, time, 0.22, {
      pink: true,
      filterType: 'lowpass',
      freqStart: 1800 * pitchScale,
      freqEnd: 240 * pitchScale,
      q: 2.0,
      gain: v * 0.3,
      attack: 0.008,
    });
    scheduleTone(ctx, input, time, 0.17, {
      type: 'sine',
      freqStart: 460 * pitchScale,
      freqEnd: 155 * pitchScale,
      gain: v * 0.14,
      attack: 0.006,
    });
    autoCleanupAfter(tail, cleanup);
  },

  hit_damage({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.1);
    const v = clamp(volume, 0.01, 1);
    const tail = scheduleTone(ctx, input, time, 0.145, {
      type: 'triangle',
      freqStart: 185 * pitchScale,
      freqEnd: 52 * pitchScale,
      gain: v * 0.44,
      attack: 0.003,
    });
    scheduleNoiseBurst(ctx, input, time, 0.11, {
      pink: true,
      filterType: 'bandpass',
      freqStart: 1050 * pitchScale,
      freqEnd: 340 * pitchScale,
      q: 1.3,
      gain: v * 0.4,
      attack: 0.002,
    });
    scheduleNoiseBurst(ctx, input, time, 0.04, {
      filterType: 'highpass',
      freqStart: 2100,
      gain: v * 0.18,
      attack: 0.001,
    });
    autoCleanupAfter(tail, cleanup);
  },

  hit_block({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.18);
    const v = clamp(volume, 0.01, 1);
    // Classic blue-0 shield deflection clank
    scheduleTone(ctx, input, time, 0.12, {
      type: 'triangle',
      freqStart: 860 * pitchScale,
      freqEnd: 790 * pitchScale,
      gain: v * 0.24,
      attack: 0.002,
    });
    const tail = scheduleTone(ctx, input, time, 0.15, {
      type: 'sine',
      freqStart: 1410 * pitchScale,
      freqEnd: 1290 * pitchScale,
      gain: v * 0.18,
      attack: 0.002,
    });
    scheduleTone(ctx, input, time, 0.09, {
      type: 'square',
      freqStart: 2240 * pitchScale,
      freqEnd: 1950 * pitchScale,
      gain: v * 0.06,
      attack: 0.001,
    });
    scheduleNoiseBurst(ctx, input, time, 0.055, {
      filterType: 'bandpass',
      freqStart: 3000 * pitchScale,
      q: 2.5,
      gain: v * 0.18,
      attack: 0.001,
    });
    autoCleanupAfter(tail, cleanup);
  },

  spec_attack({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.36);
    const v = clamp(volume, 0.01, 1);
    // Iconic OSRS Dragon-weapon Special Attack gleaming surge + thunderous double slash!
    playChimeNote({
      ctx,
      destination: input,
      reverbSend,
      time,
      freq: noteToFreq('A5') * pitchScale,
      durationSec: 0.32,
      velocity: v * 0.72,
    });
    scheduleTone(ctx, input, time, 0.24, {
      type: 'sawtooth',
      freqStart: 420 * pitchScale,
      freqEnd: 1380 * pitchScale,
      gain: v * 0.14,
      attack: 0.01,
    });
    scheduleNoiseBurst(ctx, input, time + 0.05, 0.24, {
      filterType: 'bandpass',
      freqStart: 3400 * pitchScale,
      freqEnd: 460 * pitchScale,
      q: 1.8,
      gain: v * 0.4,
      attack: 0.006,
    });
    const tail = scheduleTone(ctx, input, time + 0.07, 0.34, {
      type: 'triangle',
      freqStart: 220 * pitchScale,
      freqEnd: 44 * pitchScale,
      gain: v * 0.48,
      attack: 0.004,
    });
    autoCleanupAfter(tail, cleanup);
  },

  player_death({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.38);
    const v = clamp(volume, 0.01, 1);
    // "Oh dear, you are dead!" descending D-minor doom brass + timpani cadence
    const doomNotes: ReadonlyArray<readonly [string, number, number]> = [
      ['D4', 0.0, 0.22],
      ['C4', 0.2, 0.22],
      ['Bb3', 0.4, 0.24],
      ['A3', 0.62, 0.26],
      ['D3', 0.86, 0.55],
    ];
    for (const [note, offset, dur] of doomNotes) {
      playBrassNote({
        ctx,
        destination: input,
        reverbSend,
        time: time + offset,
        freq: noteToFreq(note),
        durationSec: dur,
        velocity: v * 0.78,
      });
    }
    playPercussionHit({
      ctx,
      destination: input,
      reverbSend,
      time: time + 0.86,
      kind: 'timpani',
      freq: noteToFreq('D2'),
      velocity: v * 0.9,
    });
    const tail = scheduleTone(ctx, input, time + 0.86, 0.65, {
      type: 'sine',
      freqStart: 73.42,
      freqEnd: 55,
      gain: v * 0.22,
      attack: 0.01,
    });
    autoCleanupAfter(tail, cleanup);
  },

  npc_death({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.15);
    const v = clamp(volume, 0.01, 1);
    const tail = scheduleTone(ctx, input, time, 0.32, {
      type: 'sawtooth',
      freqStart: 260 * pitchScale,
      freqEnd: 88 * pitchScale,
      gain: v * 0.14,
      attack: 0.015,
    });
    scheduleTone(ctx, input, time + 0.14, 0.18, {
      type: 'triangle',
      freqStart: 120 * pitchScale,
      freqEnd: 46 * pitchScale,
      gain: v * 0.28,
      attack: 0.005,
    });
    scheduleNoiseBurst(ctx, input, time + 0.12, 0.18, {
      pink: true,
      filterType: 'lowpass',
      freqStart: 700 * pitchScale,
      freqEnd: 180 * pitchScale,
      gain: v * 0.2,
      attack: 0.01,
    });
    autoCleanupAfter(tail, cleanup);
  },

  goblin_hit({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.14);
    const v = clamp(volume, 0.01, 1);
    // Raspy nasal high-pitched goblin "eeek-yarrk!" pain yelp
    const tail = scheduleFilteredTone(ctx, input, time, 0.19, {
      type: 'sawtooth',
      freqStart: 560 * pitchScale,
      freqMid: 720 * pitchScale,
      freqEnd: 310 * pitchScale,
      filterType: 'bandpass',
      filterFreq: 1480 * pitchScale,
      filterQ: 3.4,
      gain: v * 0.24,
      attack: 0.01,
      vibratoHz: 32,
      vibratoDepth: 26,
    });
    scheduleNoiseBurst(ctx, input, time, 0.08, {
      filterType: 'bandpass',
      freqStart: 2100 * pitchScale,
      q: 2.0,
      gain: v * 0.12,
      attack: 0.005,
    });
    autoCleanupAfter(tail, cleanup);
  },

  cow_moo({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.22);
    const v = clamp(volume, 0.01, 1);
    // Classic Lumbridge pasture resonant formant "Moooo~"!
    const tail = scheduleFilteredTone(ctx, input, time, 0.56, {
      type: 'sawtooth',
      freqStart: 122 * pitchScale,
      freqMid: 152 * pitchScale,
      freqEnd: 108 * pitchScale,
      filterType: 'bandpass',
      filterFreq: 420 * pitchScale,
      filterQ: 3.6,
      gain: v * 0.26,
      attack: 0.07,
      vibratoHz: 5.5,
      vibratoDepth: 4.0,
    });
    // Second nasal formant harmonic
    scheduleFilteredTone(ctx, input, time, 0.52, {
      type: 'sawtooth',
      freqStart: 122 * pitchScale,
      freqMid: 152 * pitchScale,
      freqEnd: 108 * pitchScale,
      filterType: 'bandpass',
      filterFreq: 980 * pitchScale,
      filterQ: 4.5,
      gain: v * 0.12,
      attack: 0.08,
    });
    autoCleanupAfter(tail, cleanup);
  },

  chicken_cluck({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.14);
    const v = clamp(volume, 0.01, 1);
    // Retro Lumbridge farm "bawk-bawk-bawk!"
    const clucks: ReadonlyArray<readonly [number, number, number]> = [
      [0.0, 560, 880],
      [0.095, 620, 960],
      [0.195, 510, 740],
    ];
    let tail: OscillatorNode | null = null;
    for (const [offset, f0, f1] of clucks) {
      tail = scheduleFilteredTone(ctx, input, time + offset, 0.075, {
        type: 'sawtooth',
        freqStart: f0 * pitchScale,
        freqMid: f1 * pitchScale,
        freqEnd: f0 * 0.82 * pitchScale,
        filterType: 'bandpass',
        filterFreq: 1650 * pitchScale,
        filterQ: 3.8,
        gain: v * 0.22,
        attack: 0.008,
      });
    }
    if (tail) autoCleanupAfter(tail, cleanup);
    else cleanup();
  },

  sheep_baa({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.2);
    const v = clamp(volume, 0.01, 1);
    // Classic fluttering sheep "Baaa-a-a!" with fast bleat vibrato
    const tail = scheduleFilteredTone(ctx, input, time, 0.42, {
      type: 'sawtooth',
      freqStart: 255 * pitchScale,
      freqMid: 292 * pitchScale,
      freqEnd: 230 * pitchScale,
      filterType: 'bandpass',
      filterFreq: 1120 * pitchScale,
      filterQ: 3.4,
      gain: v * 0.22,
      attack: 0.03,
      vibratoHz: 18,
      vibratoDepth: 16,
    });
    autoCleanupAfter(tail, cleanup);
  },

  rat_squeak({ ctx, destination, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan);
    const v = clamp(volume, 0.01, 1);
    // Sharp Tutorial Island / Lumbridge cellar rodent chirp
    const tail = scheduleFilteredTone(ctx, input, time, 0.12, {
      type: 'sine',
      freqStart: 2650 * pitchScale,
      freqMid: 4250 * pitchScale,
      freqEnd: 2300 * pitchScale,
      filterType: 'highpass',
      filterFreq: 1400,
      gain: v * 0.18,
      attack: 0.008,
    });
    autoCleanupAfter(tail, cleanup);
  },

  skeleton_rattle({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.22);
    const v = clamp(volume, 0.01, 1);
    // Dry hollow bone-clack cascade!
    const bones: ReadonlyArray<readonly [number, number]> = [
      [0.0, 1180],
      [0.042, 1620],
      [0.09, 940],
      [0.14, 1480],
      [0.195, 1120],
    ];
    let tail: OscillatorNode | null = null;
    for (const [offset, hz] of bones) {
      tail = scheduleTone(ctx, input, time + offset, 0.045, {
        type: 'triangle',
        freqStart: hz * pitchScale,
        freqEnd: hz * 0.62 * pitchScale,
        gain: v * 0.22,
        attack: 0.001,
      });
      scheduleNoiseBurst(ctx, input, time + offset, 0.022, {
        filterType: 'bandpass',
        freqStart: hz * 1.6 * pitchScale,
        q: 4.0,
        gain: v * 0.14,
        attack: 0.001,
      });
    }
    if (tail) autoCleanupAfter(tail, cleanup);
    else cleanup();
  },

  demon_roar({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.42);
    const v = clamp(volume, 0.01, 1);
    // Menacing Lesser/Greater Demon abyssal roar!
    const tail = scheduleFilteredTone(ctx, input, time, 0.72, {
      type: 'sawtooth',
      freqStart: 132 * pitchScale,
      freqMid: 102 * pitchScale,
      freqEnd: 56 * pitchScale,
      filterType: 'lowpass',
      filterFreq: 520 * pitchScale,
      filterQ: 2.8,
      gain: v * 0.34,
      attack: 0.045,
      vibratoHz: 26,
      vibratoDepth: 14,
    });
    scheduleTone(ctx, input, time, 0.64, {
      type: 'sine',
      freqStart: 78 * pitchScale,
      freqEnd: 40 * pitchScale,
      gain: v * 0.34,
      attack: 0.03,
    });
    scheduleNoiseBurst(ctx, input, time + 0.03, 0.58, {
      pink: true,
      filterType: 'bandpass',
      freqStart: 740 * pitchScale,
      freqEnd: 240 * pitchScale,
      q: 1.8,
      gain: v * 0.32,
      attack: 0.04,
    });
    autoCleanupAfter(tail, cleanup);
  },

  // =========================================================================
  // SKILLING (27)
  // =========================================================================

  woodcut_chop({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.14);
    const v = clamp(volume, 0.01, 1);
    const tail = scheduleTone(ctx, input, time, 0.105, {
      type: 'triangle',
      freqStart: 370 * pitchScale,
      freqEnd: 128 * pitchScale,
      gain: v * 0.38,
      attack: 0.002,
    });
    scheduleTone(ctx, input, time, 0.06, {
      type: 'sine',
      freqStart: 680 * pitchScale,
      freqEnd: 290 * pitchScale,
      gain: v * 0.18,
      attack: 0.002,
    });
    scheduleNoiseBurst(ctx, input, time, 0.055, {
      filterType: 'bandpass',
      freqStart: 1450 * pitchScale,
      freqEnd: 520 * pitchScale,
      q: 2.0,
      gain: v * 0.28,
      attack: 0.001,
    });
    autoCleanupAfter(tail, cleanup);
  },

  tree_fall({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.22);
    const v = clamp(volume, 0.01, 1);
    scheduleNoiseBurst(ctx, input, time, 0.09, {
      filterType: 'bandpass',
      freqStart: 1650 * pitchScale,
      freqEnd: 620 * pitchScale,
      q: 3.0,
      gain: v * 0.28,
      attack: 0.003,
    });
    scheduleNoiseBurst(ctx, input, time + 0.08, 0.45, {
      pink: true,
      filterType: 'bandpass',
      freqStart: 1400 * pitchScale,
      freqEnd: 480 * pitchScale,
      q: 1.0,
      gain: v * 0.3,
      attack: 0.06,
    });
    const tail = scheduleTone(ctx, input, time + 0.42, 0.26, {
      type: 'triangle',
      freqStart: 118 * pitchScale,
      freqEnd: 38 * pitchScale,
      gain: v * 0.46,
      attack: 0.005,
    });
    scheduleNoiseBurst(ctx, input, time + 0.42, 0.18, {
      pink: true,
      filterType: 'lowpass',
      freqStart: 460,
      freqEnd: 110,
      gain: v * 0.32,
      attack: 0.004,
    });
    autoCleanupAfter(tail, cleanup);
  },

  birds_nest({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.26);
    const v = clamp(volume, 0.01, 1);
    // Iconic OSRS bird's nest drop! Leaf rustle + startled joyful 3-note bird tweet!
    scheduleNoiseBurst(ctx, input, time, 0.14, {
      pink: true,
      filterType: 'bandpass',
      freqStart: 2200 * pitchScale,
      freqEnd: 900 * pitchScale,
      q: 1.4,
      gain: v * 0.22,
      attack: 0.008,
    });
    const chirps: ReadonlyArray<readonly [number, number, number]> = [
      [0.05, 2400, 3400],
      [0.14, 2850, 3950],
      [0.24, 3200, 2600],
    ];
    let tail: OscillatorNode | null = null;
    for (const [offset, f0, f1] of chirps) {
      tail = scheduleTone(ctx, input, time + offset, 0.08, {
        type: 'sine',
        freqStart: f0 * pitchScale,
        freqEnd: f1 * pitchScale,
        gain: v * 0.2,
        attack: 0.006,
      });
    }
    if (tail) autoCleanupAfter(tail, cleanup);
    else cleanup();
  },

  fire_tinder({ ctx, destination, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan);
    const v = clamp(volume, 0.01, 1);
    // Dry tinderbox flint-and-steel sparks ("tchk-tchk!")
    scheduleNoiseBurst(ctx, input, time, 0.03, {
      filterType: 'highpass',
      freqStart: 3900 * pitchScale,
      gain: v * 0.28,
      attack: 0.001,
    });
    const tail = scheduleNoiseBurst(ctx, input, time + 0.095, 0.035, {
      filterType: 'highpass',
      freqStart: 4400 * pitchScale,
      gain: v * 0.3,
      attack: 0.001,
    });
    scheduleTone(ctx, input, time + 0.095, 0.03, {
      type: 'sine',
      freqStart: 3600 * pitchScale,
      freqEnd: 2200 * pitchScale,
      gain: v * 0.1,
      attack: 0.001,
    });
    autoCleanupAfter(tail, cleanup);
  },

  fire_light({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.2);
    const v = clamp(volume, 0.01, 1);
    scheduleNoiseBurst(ctx, input, time, 0.025, {
      filterType: 'highpass',
      freqStart: 4200,
      gain: v * 0.26,
      attack: 0.001,
    });
    scheduleNoiseBurst(ctx, input, time + 0.085, 0.025, {
      filterType: 'highpass',
      freqStart: 4600,
      gain: v * 0.28,
      attack: 0.001,
    });
    const tail = scheduleNoiseBurst(ctx, input, time + 0.13, 0.38, {
      pink: true,
      filterType: 'bandpass',
      freqStart: 520 * pitchScale,
      freqEnd: 1200 * pitchScale,
      q: 1.0,
      gain: v * 0.34,
      attack: 0.04,
    });
    scheduleNoiseBurst(ctx, input, time + 0.26, 0.04, {
      filterType: 'highpass',
      freqStart: 3800,
      gain: v * 0.16,
      attack: 0.002,
    });
    autoCleanupAfter(tail, cleanup);
  },

  fish_cast({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.18);
    const v = clamp(volume, 0.01, 1);
    scheduleNoiseBurst(ctx, input, time, 0.09, {
      filterType: 'bandpass',
      freqStart: 2400 * pitchScale,
      freqEnd: 1100 * pitchScale,
      q: 2.5,
      gain: v * 0.16,
      attack: 0.01,
    });
    const tail = scheduleTone(ctx, input, time + 0.09, 0.14, {
      type: 'sine',
      freqStart: 260 * pitchScale,
      freqEnd: 680 * pitchScale,
      gain: v * 0.24,
      attack: 0.005,
    });
    scheduleNoiseBurst(ctx, input, time + 0.1, 0.12, {
      filterType: 'bandpass',
      freqStart: 1600,
      freqEnd: 700,
      q: 1.6,
      gain: v * 0.18,
      attack: 0.005,
    });
    autoCleanupAfter(tail, cleanup);
  },

  fish_catch({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.22);
    const v = clamp(volume, 0.01, 1);
    scheduleNoiseBurst(ctx, input, time, 0.14, {
      filterType: 'bandpass',
      freqStart: 1900 * pitchScale,
      freqEnd: 900 * pitchScale,
      q: 1.5,
      gain: v * 0.24,
      attack: 0.006,
    });
    scheduleNoiseBurst(ctx, input, time + 0.09, 0.12, {
      filterType: 'bandpass',
      freqStart: 2400 * pitchScale,
      freqEnd: 1100 * pitchScale,
      q: 1.8,
      gain: v * 0.2,
      attack: 0.005,
    });
    scheduleTone(ctx, input, time + 0.06, 0.14, {
      type: 'sine',
      freqStart: 587.33 * pitchScale,
      freqEnd: 880 * pitchScale,
      gain: v * 0.18,
      attack: 0.004,
    });
    const tail = scheduleTone(ctx, input, time + 0.14, 0.18, {
      type: 'sine',
      freqStart: 1174.66 * pitchScale,
      gain: v * 0.15,
      attack: 0.004,
    });
    autoCleanupAfter(tail, cleanup);
  },

  cook_sizzle({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.14);
    const v = clamp(volume, 0.01, 1);
    const tail = scheduleNoiseBurst(ctx, input, time, 0.44, {
      filterType: 'bandpass',
      freqStart: 4600 * pitchScale,
      freqEnd: 3100 * pitchScale,
      q: 0.9,
      gain: v * 0.22,
      attack: 0.035,
    });
    scheduleNoiseBurst(ctx, input, time + 0.08, 0.035, {
      filterType: 'highpass',
      freqStart: 5200,
      gain: v * 0.18,
      attack: 0.002,
    });
    scheduleNoiseBurst(ctx, input, time + 0.21, 0.04, {
      filterType: 'highpass',
      freqStart: 4800,
      gain: v * 0.16,
      attack: 0.002,
    });
    scheduleNoiseBurst(ctx, input, time + 0.31, 0.03, {
      filterType: 'highpass',
      freqStart: 5600,
      gain: v * 0.14,
      attack: 0.002,
    });
    autoCleanupAfter(tail, cleanup);
  },

  cook_burn({ ctx, destination, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan);
    const v = clamp(volume, 0.01, 1);
    // Sad smoky hiss + descending "oh no, burned the shrimp!" puff
    const tail = scheduleNoiseBurst(ctx, input, time, 0.34, {
      pink: true,
      filterType: 'lowpass',
      freqStart: 2200 * pitchScale,
      freqEnd: 320 * pitchScale,
      q: 1.6,
      gain: v * 0.28,
      attack: 0.015,
    });
    scheduleTone(ctx, input, time, 0.22, {
      type: 'triangle',
      freqStart: 280 * pitchScale,
      freqEnd: 118 * pitchScale,
      gain: v * 0.16,
      attack: 0.01,
    });
    autoCleanupAfter(tail, cleanup);
  },

  mine_prospect({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.16);
    const v = clamp(volume, 0.01, 1);
    // Two light inquisitive pick-taps inspecting ore rock
    scheduleTone(ctx, input, time, 0.065, {
      type: 'sine',
      freqStart: 1920 * pitchScale,
      freqEnd: 1780 * pitchScale,
      gain: v * 0.16,
      attack: 0.001,
    });
    const tail = scheduleTone(ctx, input, time + 0.11, 0.08, {
      type: 'sine',
      freqStart: 2180 * pitchScale,
      freqEnd: 2040 * pitchScale,
      gain: v * 0.18,
      attack: 0.001,
    });
    scheduleNoiseBurst(ctx, input, time + 0.11, 0.025, {
      filterType: 'highpass',
      freqStart: 2800,
      gain: v * 0.12,
      attack: 0.001,
    });
    autoCleanupAfter(tail, cleanup);
  },

  mine_clink({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.22);
    const v = clamp(volume, 0.01, 1);
    scheduleTone(ctx, input, time, 0.11, {
      type: 'sine',
      freqStart: 2380 * pitchScale,
      freqEnd: 2260 * pitchScale,
      gain: v * 0.22,
      attack: 0.001,
    });
    const tail = scheduleTone(ctx, input, time, 0.15, {
      type: 'sine',
      freqStart: 3840 * pitchScale,
      freqEnd: 3690 * pitchScale,
      gain: v * 0.15,
      attack: 0.001,
    });
    scheduleTone(ctx, input, time, 0.055, {
      type: 'triangle',
      freqStart: 1180 * pitchScale,
      freqEnd: 620 * pitchScale,
      gain: v * 0.16,
      attack: 0.001,
    });
    scheduleNoiseBurst(ctx, input, time, 0.045, {
      filterType: 'highpass',
      freqStart: 2600,
      gain: v * 0.2,
      attack: 0.001,
    });
    autoCleanupAfter(tail, cleanup);
  },

  rock_deplete({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.2);
    const v = clamp(volume, 0.01, 1);
    // Crumbling ore rock shatter cascade
    scheduleTone(ctx, input, time, 0.16, {
      type: 'triangle',
      freqStart: 190 * pitchScale,
      freqEnd: 65 * pitchScale,
      gain: v * 0.34,
      attack: 0.003,
    });
    scheduleNoiseBurst(ctx, input, time, 0.18, {
      pink: true,
      filterType: 'bandpass',
      freqStart: 1300 * pitchScale,
      freqEnd: 380 * pitchScale,
      q: 1.4,
      gain: v * 0.32,
      attack: 0.003,
    });
    scheduleNoiseBurst(ctx, input, time + 0.09, 0.16, {
      filterType: 'bandpass',
      freqStart: 1900 * pitchScale,
      freqEnd: 650 * pitchScale,
      q: 1.8,
      gain: v * 0.22,
      attack: 0.004,
    });
    const tail = scheduleNoiseBurst(ctx, input, time + 0.18, 0.18, {
      pink: true,
      filterType: 'lowpass',
      freqStart: 950 * pitchScale,
      freqEnd: 260 * pitchScale,
      gain: v * 0.24,
      attack: 0.005,
    });
    autoCleanupAfter(tail, cleanup);
  },

  smelt_furnace({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.22);
    const v = clamp(volume, 0.01, 1);
    const tail = scheduleNoiseBurst(ctx, input, time, 0.5, {
      pink: true,
      filterType: 'bandpass',
      freqStart: 280 * pitchScale,
      freqEnd: 780 * pitchScale,
      q: 1.2,
      gain: v * 0.36,
      attack: 0.06,
    });
    scheduleNoiseBurst(ctx, input, time + 0.08, 0.36, {
      filterType: 'highpass',
      freqStart: 3200,
      freqEnd: 1800,
      gain: v * 0.15,
      attack: 0.04,
    });
    scheduleTone(ctx, input, time, 0.38, {
      type: 'triangle',
      freqStart: 95 * pitchScale,
      freqEnd: 70 * pitchScale,
      gain: v * 0.22,
      attack: 0.04,
    });
    autoCleanupAfter(tail, cleanup);
  },

  smith_anvil({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.32);
    const v = clamp(volume, 0.01, 1);
    // Iconic resonant blacksmith hammer-on-anvil CLANG!
    scheduleNoiseBurst(ctx, input, time, 0.035, {
      filterType: 'bandpass',
      freqStart: 2900 * pitchScale,
      q: 1.8,
      gain: v * 0.32,
      attack: 0.001,
    });
    scheduleTone(ctx, input, time, 0.12, {
      type: 'triangle',
      freqStart: 380 * pitchScale,
      freqEnd: 190 * pitchScale,
      gain: v * 0.24,
      attack: 0.001,
    });
    const tail = scheduleTone(ctx, input, time, 0.42, {
      type: 'sine',
      freqStart: 1130 * pitchScale,
      freqEnd: 1122 * pitchScale,
      gain: v * 0.26,
      attack: 0.002,
    });
    scheduleTone(ctx, input, time, 0.36, {
      type: 'sine',
      freqStart: 2215 * pitchScale,
      freqEnd: 2205 * pitchScale,
      gain: v * 0.2,
      attack: 0.002,
    });
    scheduleTone(ctx, input, time, 0.24, {
      type: 'sine',
      freqStart: 3460 * pitchScale,
      gain: v * 0.12,
      attack: 0.002,
    });
    autoCleanupAfter(tail, cleanup);
  },

  shear_sheep({ ctx, destination, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan);
    const v = clamp(volume, 0.01, 1);
    // Crisp metallic double-shear "snip-snip!" + soft wool rustle
    for (const offset of [0.0, 0.11]) {
      scheduleNoiseBurst(ctx, input, time + offset, 0.045, {
        filterType: 'bandpass',
        freqStart: 4200 * pitchScale,
        freqEnd: 2400 * pitchScale,
        q: 3.2,
        gain: v * 0.24,
        attack: 0.002,
      });
      scheduleTone(ctx, input, time + offset, 0.04, {
        type: 'sine',
        freqStart: 3100 * pitchScale,
        freqEnd: 1950 * pitchScale,
        gain: v * 0.12,
        attack: 0.001,
      });
    }
    const tail = scheduleNoiseBurst(ctx, input, time + 0.13, 0.12, {
      pink: true,
      filterType: 'bandpass',
      freqStart: 1200,
      freqEnd: 650,
      q: 1.2,
      gain: v * 0.16,
      attack: 0.01,
    });
    autoCleanupAfter(tail, cleanup);
  },

  spin_wheel({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.14);
    const v = clamp(volume, 0.01, 1);
    // Lumbridge Castle 2nd-floor wooden spinning wheel rhythmic whir!
    const tail = scheduleFilteredTone(ctx, input, time, 0.42, {
      type: 'triangle',
      freqStart: 165 * pitchScale,
      freqMid: 245 * pitchScale,
      freqEnd: 195 * pitchScale,
      filterType: 'bandpass',
      filterFreq: 520 * pitchScale,
      filterQ: 2.2,
      gain: v * 0.2,
      attack: 0.05,
      vibratoHz: 11,
      vibratoDepth: 12,
    });
    scheduleNoiseBurst(ctx, input, time, 0.36, {
      pink: true,
      filterType: 'bandpass',
      freqStart: 1100 * pitchScale,
      freqEnd: 780 * pitchScale,
      q: 1.6,
      gain: v * 0.14,
      attack: 0.05,
    });
    autoCleanupAfter(tail, cleanup);
  },

  craft_leather({ ctx, destination, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan);
    const v = clamp(volume, 0.01, 1);
    // Crisp needle punch + taut waxed thread pull through leather
    scheduleNoiseBurst(ctx, input, time, 0.03, {
      filterType: 'bandpass',
      freqStart: 2200 * pitchScale,
      q: 2.4,
      gain: v * 0.22,
      attack: 0.002,
    });
    const tail = scheduleNoiseBurst(ctx, input, time + 0.055, 0.16, {
      pink: true,
      filterType: 'bandpass',
      freqStart: 1800 * pitchScale,
      freqEnd: 920 * pitchScale,
      q: 2.2,
      gain: v * 0.22,
      attack: 0.015,
    });
    autoCleanupAfter(tail, cleanup);
  },

  chisel_gem({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.3);
    const v = clamp(volume, 0.01, 1);
    // Crisp crystalline gem-cut tap + radiant sapphire/ruby facet glint!
    scheduleNoiseBurst(ctx, input, time, 0.025, {
      filterType: 'highpass',
      freqStart: 4800 * pitchScale,
      gain: v * 0.24,
      attack: 0.001,
    });
    scheduleTone(ctx, input, time, 0.16, {
      type: 'sine',
      freqStart: 3280 * pitchScale,
      gain: v * 0.18,
      attack: 0.002,
    });
    const tail = scheduleTone(ctx, input, time + 0.055, 0.24, {
      type: 'sine',
      freqStart: 4920 * pitchScale,
      gain: v * 0.15,
      attack: 0.002,
    });
    autoCleanupAfter(tail, cleanup);
  },

  runecraft_altar({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.48);
    const v = clamp(volume, 0.01, 1);
    // Mystical Air/Water/Mind Runecrafting Altar surge + crystalline harmonic flash!
    scheduleTone(ctx, input, time, 0.48, {
      type: 'sine',
      freqStart: 146.83,
      freqEnd: 293.66,
      gain: v * 0.26,
      attack: 0.05,
    });
    const shimmerNotes = ['D5', 'A5', 'D6', 'F#6'] as const;
    shimmerNotes.forEach((n, idx) => {
      playChimeNote({
        ctx,
        destination: input,
        reverbSend,
        time: time + 0.06 + idx * 0.065,
        freq: noteToFreq(n),
        durationSec: 0.45,
        velocity: v * 0.62,
        pan: idx % 2 === 0 ? -0.18 : 0.18,
      });
    });
    scheduleNoiseBurst(ctx, input, time + 0.05, 0.34, {
      filterType: 'bandpass',
      freqStart: 1200,
      freqEnd: 4600,
      q: 2.6,
      gain: v * 0.18,
      attack: 0.04,
    });
    scheduleSentinelCleanup(ctx, input, time + 0.9, cleanup);
  },

  pickpocket_ok({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.18);
    const v = clamp(volume, 0.01, 1);
    // Stealthy fabric brush + subtle quick pocket coin clink!
    scheduleNoiseBurst(ctx, input, time, 0.08, {
      pink: true,
      filterType: 'bandpass',
      freqStart: 1450 * pitchScale,
      freqEnd: 820 * pitchScale,
      q: 1.5,
      gain: v * 0.18,
      attack: 0.008,
    });
    const tail = scheduleTone(ctx, input, time + 0.055, 0.11, {
      type: 'sine',
      freqStart: 3920 * pitchScale,
      gain: v * 0.16,
      attack: 0.002,
    });
    autoCleanupAfter(tail, cleanup);
  },

  thieving_stun({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.22);
    const v = clamp(volume, 0.01, 1);
    // "Cor blimey mate, what are ye doing in me pockets?!" Slap + dizzy circling warble!
    scheduleNoiseBurst(ctx, input, time, 0.075, {
      filterType: 'bandpass',
      freqStart: 1650 * pitchScale,
      freqEnd: 480 * pitchScale,
      q: 1.4,
      gain: v * 0.36,
      attack: 0.002,
    });
    const tail = scheduleFilteredTone(ctx, input, time + 0.06, 0.44, {
      type: 'triangle',
      freqStart: 620 * pitchScale,
      freqEnd: 310 * pitchScale,
      filterType: 'lowpass',
      filterFreq: 1800,
      gain: v * 0.2,
      attack: 0.015,
      vibratoHz: 11.5,
      vibratoDepth: 68,
    });
    autoCleanupAfter(tail, cleanup);
  },

  agility_hop({ ctx, destination, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan);
    const v = clamp(volume, 0.01, 1);
    // Springy vault swoosh + nimble landing footstep
    scheduleNoiseBurst(ctx, input, time, 0.14, {
      pink: true,
      filterType: 'bandpass',
      freqStart: 680 * pitchScale,
      freqEnd: 1750 * pitchScale,
      q: 1.8,
      gain: v * 0.22,
      attack: 0.012,
    });
    scheduleTone(ctx, input, time, 0.11, {
      type: 'sine',
      freqStart: 240 * pitchScale,
      freqEnd: 460 * pitchScale,
      gain: v * 0.15,
      attack: 0.008,
    });
    const tail = scheduleTone(ctx, input, time + 0.17, 0.07, {
      type: 'triangle',
      freqStart: 145 * pitchScale,
      freqEnd: 58 * pitchScale,
      gain: v * 0.24,
      attack: 0.003,
    });
    autoCleanupAfter(tail, cleanup);
  },

  bury_bones({ ctx, destination, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan);
    const v = clamp(volume, 0.01, 1);
    scheduleNoiseBurst(ctx, input, time, 0.14, {
      pink: true,
      filterType: 'lowpass',
      freqStart: 1100 * pitchScale,
      freqEnd: 320 * pitchScale,
      gain: v * 0.28,
      attack: 0.012,
    });
    const tail = scheduleNoiseBurst(ctx, input, time + 0.11, 0.15, {
      pink: true,
      filterType: 'bandpass',
      freqStart: 620 * pitchScale,
      freqEnd: 240 * pitchScale,
      q: 1.1,
      gain: v * 0.26,
      attack: 0.01,
    });
    scheduleTone(ctx, input, time + 0.12, 0.09, {
      type: 'sine',
      freqStart: 140 * pitchScale,
      freqEnd: 72 * pitchScale,
      gain: v * 0.18,
      attack: 0.005,
    });
    autoCleanupAfter(tail, cleanup);
  },

  pray_altar({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.52);
    const v = clamp(volume, 0.01, 1);
    // Sacred Lumbridge Chapel church pipe organ chord + golden celestial chime halo!
    const chord = ['C4', 'G4', 'C5', 'E5'] as const;
    for (const n of chord) {
      playOrganNote({
        ctx,
        destination: input,
        reverbSend,
        time,
        freq: noteToFreq(n),
        durationSec: 0.72,
        velocity: v * 0.58,
      });
    }
    playChimeNote({
      ctx,
      destination: input,
      reverbSend,
      time: time + 0.12,
      freq: noteToFreq('G5'),
      durationSec: 0.55,
      velocity: v * 0.65,
      pan: -0.16,
    });
    playChimeNote({
      ctx,
      destination: input,
      reverbSend,
      time: time + 0.24,
      freq: noteToFreq('C6'),
      durationSec: 0.65,
      velocity: v * 0.72,
      pan: 0.16,
    });
    scheduleSentinelCleanup(ctx, input, time + 1.55, cleanup);
  },

  prayer_on({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.42);
    const v = clamp(volume, 0.01, 1);
    playChimeNote({
      ctx,
      destination: input,
      reverbSend,
      time,
      freq: noteToFreq('C5'),
      durationSec: 0.28,
      velocity: v * 0.85,
    });
    playChimeNote({
      ctx,
      destination: input,
      reverbSend,
      time: time + 0.085,
      freq: noteToFreq('G5'),
      durationSec: 0.36,
      velocity: v * 0.92,
    });
    const tail = scheduleTone(ctx, input, time + 0.08, 0.38, {
      type: 'sine',
      freqStart: noteToFreq('E6'),
      gain: v * 0.08,
      attack: 0.03,
    });
    autoCleanupAfter(tail, cleanup);
  },

  prayer_off({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.28);
    const v = clamp(volume, 0.01, 1);
    scheduleTone(ctx, input, time, 0.15, {
      type: 'sine',
      freqStart: noteToFreq('G5'),
      freqEnd: noteToFreq('E5'),
      gain: v * 0.16,
      attack: 0.005,
    });
    const tail = scheduleTone(ctx, input, time + 0.08, 0.2, {
      type: 'sine',
      freqStart: noteToFreq('C5'),
      freqEnd: noteToFreq('B4'),
      gain: v * 0.15,
      attack: 0.005,
    });
    autoCleanupAfter(tail, cleanup);
  },

  prayer_drain({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.38);
    const v = clamp(volume, 0.01, 1);
    // "You have run out of prayer points" somber descending organ sigh
    const notes: ReadonlyArray<readonly [string, number, number]> = [
      ['E5', 0.0, 0.18],
      ['D5', 0.15, 0.18],
      ['B4', 0.3, 0.34],
    ];
    for (const [n, offset, dur] of notes) {
      playOrganNote({
        ctx,
        destination: input,
        reverbSend,
        time: time + offset,
        freq: noteToFreq(n),
        durationSec: dur,
        velocity: v * 0.56,
      });
    }
    scheduleSentinelCleanup(ctx, input, time + 1.35, cleanup);
  },

  // =========================================================================
  // ECONOMY & MILESTONES (15)
  // =========================================================================

  eat_food({ ctx, destination, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan);
    const v = clamp(volume, 0.01, 1);
    scheduleNoiseBurst(ctx, input, time, 0.075, {
      pink: true,
      filterType: 'bandpass',
      freqStart: 1300 * pitchScale,
      freqEnd: 580 * pitchScale,
      q: 1.5,
      gain: v * 0.3,
      attack: 0.005,
    });
    const tail = scheduleNoiseBurst(ctx, input, time + 0.1, 0.09, {
      pink: true,
      filterType: 'bandpass',
      freqStart: 1450 * pitchScale,
      freqEnd: 520 * pitchScale,
      q: 1.6,
      gain: v * 0.28,
      attack: 0.005,
    });
    autoCleanupAfter(tail, cleanup);
  },

  drink_potion({ ctx, destination, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan);
    const v = clamp(volume, 0.01, 1);
    // Classic OSRS double potion "gulp-gulp!" liquid bubble sweeps
    scheduleTone(ctx, input, time, 0.11, {
      type: 'sine',
      freqStart: 250 * pitchScale,
      freqEnd: 690 * pitchScale,
      gain: v * 0.24,
      attack: 0.012,
    });
    const tail = scheduleTone(ctx, input, time + 0.125, 0.125, {
      type: 'sine',
      freqStart: 290 * pitchScale,
      freqEnd: 790 * pitchScale,
      gain: v * 0.24,
      attack: 0.012,
    });
    scheduleNoiseBurst(ctx, input, time + 0.02, 0.18, {
      filterType: 'bandpass',
      freqStart: 1400 * pitchScale,
      freqEnd: 2400 * pitchScale,
      q: 2.8,
      gain: v * 0.09,
      attack: 0.01,
    });
    autoCleanupAfter(tail, cleanup);
  },

  coin_jingle({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.24);
    const v = clamp(volume, 0.01, 1);
    const coins: ReadonlyArray<readonly [number, number, number]> = [
      [0.0, 3420, 0.12],
      [0.042, 4380, 0.14],
      [0.088, 5180, 0.18],
    ];
    let tail: OscillatorNode | null = null;
    for (const [offset, hz, dur] of coins) {
      const osc = scheduleTone(ctx, input, time + offset, dur, {
        type: 'sine',
        freqStart: hz * pitchScale,
        gain: v * 0.18,
        attack: 0.002,
      });
      scheduleTone(ctx, input, time + offset, dur * 0.7, {
        type: 'sine',
        freqStart: hz * 1.48 * pitchScale,
        gain: v * 0.09,
        attack: 0.002,
      });
      tail = osc;
    }
    if (tail) autoCleanupAfter(tail, cleanup);
    else cleanup();
  },

  item_pickup({ ctx, destination, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan);
    const v = clamp(volume, 0.01, 1);
    const tail = scheduleTone(ctx, input, time, 0.095, {
      type: 'triangle',
      freqStart: 420 * pitchScale,
      freqEnd: 820 * pitchScale,
      gain: v * 0.22,
      attack: 0.004,
    });
    autoCleanupAfter(tail, cleanup);
  },

  item_drop({ ctx, destination, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan);
    const v = clamp(volume, 0.01, 1);
    const tail = scheduleTone(ctx, input, time, 0.105, {
      type: 'triangle',
      freqStart: 460 * pitchScale,
      freqEnd: 205 * pitchScale,
      gain: v * 0.22,
      attack: 0.004,
    });
    autoCleanupAfter(tail, cleanup);
  },

  equip_metal({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.18);
    const v = clamp(volume, 0.01, 1);
    scheduleNoiseBurst(ctx, input, time, 0.045, {
      filterType: 'bandpass',
      freqStart: 2800 * pitchScale,
      q: 2.2,
      gain: v * 0.22,
      attack: 0.002,
    });
    scheduleTone(ctx, input, time, 0.11, {
      type: 'triangle',
      freqStart: 1220 * pitchScale,
      freqEnd: 1140 * pitchScale,
      gain: v * 0.17,
      attack: 0.002,
    });
    const tail = scheduleTone(ctx, input, time + 0.03, 0.13, {
      type: 'sine',
      freqStart: 2140 * pitchScale,
      freqEnd: 2020 * pitchScale,
      gain: v * 0.14,
      attack: 0.002,
    });
    autoCleanupAfter(tail, cleanup);
  },

  equip_cloth({ ctx, destination, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan);
    const v = clamp(volume, 0.01, 1);
    const tail = scheduleNoiseBurst(ctx, input, time, 0.14, {
      pink: true,
      filterType: 'bandpass',
      freqStart: 1500 * pitchScale,
      freqEnd: 680 * pitchScale,
      q: 1.1,
      gain: v * 0.24,
      attack: 0.015,
    });
    autoCleanupAfter(tail, cleanup);
  },

  bank_open({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.24);
    const v = clamp(volume, 0.01, 1);
    // Heavy iron bank-chest lock bolt + deep wooden vault creak!
    scheduleTone(ctx, input, time, 0.06, {
      type: 'triangle',
      freqStart: 1480 * pitchScale,
      freqEnd: 960 * pitchScale,
      gain: v * 0.22,
      attack: 0.002,
    });
    scheduleTone(ctx, input, time + 0.04, 0.08, {
      type: 'sine',
      freqStart: 2420 * pitchScale,
      gain: v * 0.14,
      attack: 0.002,
    });
    const tail = scheduleFilteredTone(ctx, input, time + 0.08, 0.24, {
      type: 'sawtooth',
      freqStart: 185 * pitchScale,
      freqMid: 260 * pitchScale,
      freqEnd: 215 * pitchScale,
      filterType: 'bandpass',
      filterFreq: 540 * pitchScale,
      filterQ: 3.6,
      gain: v * 0.16,
      attack: 0.02,
    });
    autoCleanupAfter(tail, cleanup);
  },

  trade_accept({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.3);
    const v = clamp(volume, 0.01, 1);
    // Crisp reassuring two-screen trade acceptance: gold coin clink + warm harp dyad!
    scheduleTone(ctx, input, time, 0.12, {
      type: 'sine',
      freqStart: 3680,
      gain: v * 0.16,
      attack: 0.002,
    });
    playHarpNote({
      ctx,
      destination: input,
      reverbSend,
      time: time + 0.04,
      freq: noteToFreq('C5'),
      durationSec: 0.34,
      velocity: v * 0.72,
      pan: -0.14,
    });
    playHarpNote({
      ctx,
      destination: input,
      reverbSend,
      time: time + 0.11,
      freq: noteToFreq('G5'),
      durationSec: 0.42,
      velocity: v * 0.78,
      pan: 0.14,
    });
    scheduleSentinelCleanup(ctx, input, time + 0.75, cleanup);
  },

  ge_complete({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.4);
    const v = clamp(volume, 0.01, 1);
    // Iconic triumphant Grand Exchange offer-complete bell ding + sparkling coin shower!
    const bellNotes: ReadonlyArray<readonly [string, number]> = [
      ['Eb5', 0.0],
      ['G5', 0.09],
      ['Bb5', 0.18],
      ['Eb6', 0.28],
    ];
    for (const [n, offset] of bellNotes) {
      playChimeNote({
        ctx,
        destination: input,
        reverbSend,
        time: time + offset,
        freq: noteToFreq(n),
        durationSec: 0.5,
        velocity: v * 0.74,
      });
    }
    const coins: ReadonlyArray<readonly [number, number]> = [
      [0.24, 3480],
      [0.29, 4320],
      [0.34, 5120],
      [0.4, 5880],
    ];
    for (const [offset, hz] of coins) {
      scheduleTone(ctx, input, time + offset, 0.15, {
        type: 'sine',
        freqStart: hz,
        gain: v * 0.15,
        attack: 0.002,
      });
    }
    scheduleSentinelCleanup(ctx, input, time + 1.1, cleanup);
  },

  teleport({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.44);
    const v = clamp(volume, 0.01, 1);
    const vortex = ctx.createOscillator();
    vortex.type = 'sine';
    vortex.frequency.setValueAtTime(220, time);
    vortex.frequency.exponentialRampToValueAtTime(1760, time + 0.62);

    const vibrato = ctx.createOscillator();
    vibrato.type = 'sine';
    vibrato.frequency.setValueAtTime(11, time);
    const vibDepth = ctx.createGain();
    vibDepth.gain.setValueAtTime(26, time);
    vibDepth.gain.linearRampToValueAtTime(95, time + 0.55);
    vibrato.connect(vibDepth);
    vibDepth.connect(vortex.frequency);

    const vortexEnv = ctx.createGain();
    vortexEnv.gain.setValueAtTime(0.0001, time);
    vortexEnv.gain.linearRampToValueAtTime(v * 0.24, time + 0.14);
    vortexEnv.gain.exponentialRampToValueAtTime(0.0001, time + 0.68);
    vortex.connect(vortexEnv);
    vortexEnv.connect(input);

    vortex.start(time);
    vibrato.start(time);
    vortex.stop(time + 0.7);
    vibrato.stop(time + 0.7);

    const sparkleNotes = ['A4', 'C#5', 'E5', 'A5', 'C#6', 'E6'];
    sparkleNotes.forEach((n, idx) => {
      playChimeNote({
        ctx,
        destination: input,
        reverbSend,
        time: time + idx * 0.085,
        freq: noteToFreq(n),
        durationSec: 0.35,
        velocity: v * (0.45 + idx * 0.06),
        pan: idx % 2 === 0 ? -0.22 : 0.22,
      });
    });

    scheduleNoiseBurst(ctx, input, time + 0.32, 0.36, {
      filterType: 'bandpass',
      freqStart: 900,
      freqEnd: 4600,
      q: 2.2,
      gain: v * 0.22,
      attack: 0.05,
    });

    autoCleanupAfter(vortex, cleanup);
  },

  level_up({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.42);
    const v = clamp(volume, 0.01, 1);

    // Classic OSRS celebratory baroque brass + chime + harpsichord skill level-up fanfare!
    const brassMelody: ReadonlyArray<readonly [string, number, number]> = [
      ['C5', 0.0, 0.16],
      ['E5', 0.13, 0.16],
      ['G5', 0.26, 0.18],
      ['C6', 0.42, 0.24],
      ['G5', 0.64, 0.14],
      ['A5', 0.77, 0.14],
      ['B5', 0.9, 0.15],
      ['C6', 1.04, 0.65],
    ];
    for (const [note, offset, dur] of brassMelody) {
      playBrassNote({
        ctx,
        destination: input,
        reverbSend,
        time: time + offset,
        freq: noteToFreq(note),
        durationSec: dur,
        velocity: v * 0.85,
        pan: -0.06,
      });
    }

    for (const harmNote of ['C4', 'G4', 'E5']) {
      playBrassNote({
        ctx,
        destination: input,
        reverbSend,
        time: time + 1.04,
        freq: noteToFreq(harmNote),
        durationSec: 0.62,
        velocity: v * 0.56,
        pan: 0.1,
      });
    }

    const chimes: ReadonlyArray<readonly [string, number]> = [
      ['C5', 0.0],
      ['E5', 0.09],
      ['G5', 0.18],
      ['C6', 0.28],
      ['E6', 0.42],
      ['G5', 1.04],
      ['C6', 1.12],
      ['E6', 1.2],
      ['G6', 1.28],
    ];
    for (const [note, offset] of chimes) {
      playChimeNote({
        ctx,
        destination: input,
        reverbSend,
        time: time + offset,
        freq: noteToFreq(note),
        durationSec: 0.45,
        velocity: v * 0.65,
        pan: 0.14,
      });
      playHarpsichordNote({
        ctx,
        destination: input,
        reverbSend,
        time: time + offset,
        freq: noteToFreq(note),
        durationSec: 0.22,
        velocity: v * 0.52,
        pan: -0.18,
      });
    }

    playPercussionHit({
      ctx,
      destination: input,
      reverbSend,
      time,
      kind: 'timpani',
      freq: noteToFreq('C2'),
      velocity: v * 0.72,
    });
    playPercussionHit({
      ctx,
      destination: input,
      reverbSend,
      time: time + 1.04,
      kind: 'timpani',
      freq: noteToFreq('C2'),
      velocity: v * 0.9,
    });

    scheduleSentinelCleanup(ctx, input, time + 1.8, cleanup);
  },

  level_up_combat({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.46);
    const v = clamp(volume, 0.01, 1);

    // Extra-heroic Warrior Combat Level-Up fanfare with snare roll, brass fifths & fireworks!
    for (let i = 0; i < 4; i++) {
      playPercussionHit({
        ctx,
        destination: input,
        reverbSend,
        time: time + i * 0.075,
        kind: 'snare',
        velocity: v * (0.48 + i * 0.12),
      });
    }

    const calls: ReadonlyArray<readonly [string, number, number]> = [
      ['D4', 0.0, 0.14],
      ['A4', 0.13, 0.15],
      ['D5', 0.28, 0.2],
      ['F#5', 0.48, 0.18],
      ['A5', 0.66, 0.22],
      ['G5', 0.88, 0.14],
      ['A5', 1.02, 0.16],
      ['D6', 1.18, 0.72],
    ];
    for (const [note, offset, dur] of calls) {
      playBrassNote({
        ctx,
        destination: input,
        reverbSend,
        time: time + offset,
        freq: noteToFreq(note),
        durationSec: dur,
        velocity: v * 0.88,
      });
    }
    for (const chordNote of ['D4', 'A4', 'F#5']) {
      playBrassNote({
        ctx,
        destination: input,
        reverbSend,
        time: time + 1.18,
        freq: noteToFreq(chordNote),
        durationSec: 0.7,
        velocity: v * 0.6,
        pan: 0.12,
      });
    }
    for (const [bellNote, offset] of [
      ['D5', 0.28],
      ['A5', 0.66],
      ['D6', 1.18],
      ['F#6', 1.28],
      ['A6', 1.38],
    ] as const) {
      playChimeNote({
        ctx,
        destination: input,
        reverbSend,
        time: time + offset,
        freq: noteToFreq(bellNote),
        durationSec: 0.5,
        velocity: v * 0.66,
        pan: -0.14,
      });
    }
    playPercussionHit({
      ctx,
      destination: input,
      reverbSend,
      time: time + 0.28,
      kind: 'timpani',
      freq: noteToFreq('D2'),
      velocity: v * 0.82,
    });
    playPercussionHit({
      ctx,
      destination: input,
      reverbSend,
      time: time + 1.18,
      kind: 'timpani',
      freq: noteToFreq('D2'),
      velocity: v * 0.96,
    });

    scheduleSentinelCleanup(ctx, input, time + 2.05, cleanup);
  },

  quest_complete({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.45);
    const v = clamp(volume, 0.01, 1);

    // Grand royal D-major quest victory fanfare!
    const brassCalls: ReadonlyArray<readonly [string, number, number]> = [
      ['D4', 0.0, 0.18],
      ['A4', 0.16, 0.18],
      ['D5', 0.32, 0.26],
      ['C#5', 0.58, 0.14],
      ['D5', 0.72, 0.14],
      ['E5', 0.86, 0.22],
      ['F#5', 1.08, 0.26],
      ['A5', 1.34, 0.22],
      ['D6', 1.56, 0.78],
    ];
    for (const [note, offset, dur] of brassCalls) {
      playBrassNote({
        ctx,
        destination: input,
        reverbSend,
        time: time + offset,
        freq: noteToFreq(note),
        durationSec: dur,
        velocity: v * 0.84,
      });
    }

    const luteFlourish: ReadonlyArray<readonly [string, number]> = [
      ['D4', 0.0], ['F#4', 0.08], ['A4', 0.16], ['D5', 0.24],
      ['G4', 0.86], ['B4', 0.94], ['D5', 1.02], ['G5', 1.1],
      ['D4', 1.56], ['A4', 1.62], ['D5', 1.68], ['F#5', 1.74], ['A5', 1.8],
    ];
    for (const [note, offset] of luteFlourish) {
      playLuteNote({
        ctx,
        destination: input,
        reverbSend,
        time: time + offset,
        freq: noteToFreq(note),
        durationSec: 0.45,
        velocity: v * 0.72,
        pan: -0.2,
      });
    }

    for (const chordNote of ['D4', 'A4', 'F#5']) {
      playBrassNote({
        ctx,
        destination: input,
        reverbSend,
        time: time + 1.56,
        freq: noteToFreq(chordNote),
        durationSec: 0.76,
        velocity: v * 0.56,
        pan: 0.1,
      });
    }
    for (const [bellNote, offset] of [
      ['D5', 0.32],
      ['F#5', 1.08],
      ['D6', 1.56],
      ['A5', 1.68],
      ['F#6', 1.8],
    ] as const) {
      playChimeNote({
        ctx,
        destination: input,
        reverbSend,
        time: time + offset,
        freq: noteToFreq(bellNote),
        durationSec: 0.55,
        velocity: v * 0.62,
        pan: 0.18,
      });
    }
    playPercussionHit({
      ctx,
      destination: input,
      reverbSend,
      time: time + 0.0,
      kind: 'timpani',
      freq: noteToFreq('D2'),
      velocity: v * 0.7,
    });
    playPercussionHit({
      ctx,
      destination: input,
      reverbSend,
      time: time + 1.36,
      kind: 'timpani',
      freq: noteToFreq('A1'),
      velocity: v * 0.72,
    });
    playPercussionHit({
      ctx,
      destination: input,
      reverbSend,
      time: time + 1.56,
      kind: 'timpani',
      freq: noteToFreq('D2'),
      velocity: v * 0.92,
    });

    scheduleSentinelCleanup(ctx, input, time + 2.45, cleanup);
  },

  tutorial_step({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.36);
    const v = clamp(volume, 0.01, 1);
    // Warm cheerful Tutorial Island stage-complete harp + wooden recorder progression!
    const harpArp: ReadonlyArray<readonly [string, number]> = [
      ['G4', 0.0],
      ['B4', 0.08],
      ['D5', 0.16],
      ['G5', 0.24],
    ];
    for (const [n, offset] of harpArp) {
      playHarpNote({
        ctx,
        destination: input,
        reverbSend,
        time: time + offset,
        freq: noteToFreq(n),
        durationSec: 0.42,
        velocity: v * 0.74,
        pan: -0.15,
      });
    }
    playFluteNote({
      ctx,
      destination: input,
      reverbSend,
      time: time + 0.16,
      freq: noteToFreq('D5'),
      durationSec: 0.16,
      velocity: v * 0.72,
      pan: 0.14,
    });
    playFluteNote({
      ctx,
      destination: input,
      reverbSend,
      time: time + 0.3,
      freq: noteToFreq('G5'),
      durationSec: 0.4,
      velocity: v * 0.82,
      pan: 0.14,
    });
    scheduleSentinelCleanup(ctx, input, time + 0.95, cleanup);
  },

  // =========================================================================
  // SKILL-SPECIFIC LEVEL-UP JINGLES (3)
  // =========================================================================

  level_up_magic({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.5);
    const v = clamp(volume, 0.01, 1);
    // Shimmering arcane celesta + harp + chime Magic level-up fanfare!
    const arp: ReadonlyArray<readonly [string, number, number]> = [
      ['E5', 0.0, 0.25],
      ['G#5', 0.1, 0.25],
      ['B5', 0.2, 0.25],
      ['E6', 0.32, 0.35],
      ['D#6', 0.56, 0.18],
      ['E6', 0.72, 0.22],
      ['G#6', 0.94, 0.72],
    ];
    for (const [note, offset, dur] of arp) {
      playCelestaNote({
        ctx,
        destination: input,
        reverbSend,
        time: time + offset,
        freq: noteToFreq(note),
        durationSec: dur,
        velocity: v * 0.88,
        pan: -0.12,
      });
      playHarpNote({
        ctx,
        destination: input,
        reverbSend,
        time: time + offset + 0.02,
        freq: noteToFreq(note) * 0.5,
        durationSec: dur + 0.2,
        velocity: v * 0.62,
        pan: 0.14,
      });
    }
    for (const [chimeNote, offset] of [
      ['E5', 0.0],
      ['B5', 0.32],
      ['E6', 0.94],
      ['B6', 1.08],
    ] as const) {
      playChimeNote({
        ctx,
        destination: input,
        reverbSend,
        time: time + offset,
        freq: noteToFreq(chimeNote),
        durationSec: 0.55,
        velocity: v * 0.62,
        pan: 0.18,
      });
    }
    scheduleSentinelCleanup(ctx, input, time + 1.95, cleanup);
  },

  level_up_prayer({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.55);
    const v = clamp(volume, 0.01, 1);
    // Sacred cathedral pipe organ + golden chimes Prayer level-up fanfare!
    const progression: ReadonlyArray<readonly [readonly string[], number, number]> = [
      [['F4', 'A4', 'C5'], 0.0, 0.32],
      [['G4', 'Bb4', 'D5'], 0.3, 0.3],
      [['A4', 'C5', 'F5'], 0.58, 0.36],
      [['C4', 'F4', 'A4', 'C5', 'F5'], 0.94, 0.85],
    ];
    for (const [chord, offset, dur] of progression) {
      for (const note of chord) {
        playOrganNote({
          ctx,
          destination: input,
          reverbSend,
          time: time + offset,
          freq: noteToFreq(note),
          durationSec: dur,
          velocity: v * 0.52,
        });
      }
    }
    for (const [note, offset] of [
      ['C5', 0.0],
      ['F5', 0.3],
      ['A5', 0.58],
      ['C6', 0.94],
      ['F6', 1.08],
    ] as const) {
      playChimeNote({
        ctx,
        destination: input,
        reverbSend,
        time: time + offset,
        freq: noteToFreq(note),
        durationSec: 0.6,
        velocity: v * 0.68,
        pan: offset > 0.6 ? 0.16 : -0.16,
      });
    }
    scheduleSentinelCleanup(ctx, input, time + 2.05, cleanup);
  },

  level_up_99({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.52);
    const v = clamp(volume, 0.01, 1);
    // Legendary Skillcape Level 99 grand brass, timpani, harp & chimes triumph!
    for (let i = 0; i < 6; i++) {
      playPercussionHit({
        ctx,
        destination: input,
        reverbSend,
        time: time + i * 0.065,
        kind: 'snare',
        velocity: v * (0.45 + i * 0.09),
      });
    }
    const melody99: ReadonlyArray<readonly [string, number, number]> = [
      ['D4', 0.0, 0.16],
      ['A4', 0.16, 0.16],
      ['D5', 0.32, 0.24],
      ['F#5', 0.56, 0.2],
      ['G5', 0.76, 0.18],
      ['A5', 0.94, 0.28],
      ['B5', 1.22, 0.2],
      ['C#6', 1.42, 0.22],
      ['D6', 1.64, 0.95],
    ];
    for (const [note, offset, dur] of melody99) {
      playBrassNote({
        ctx,
        destination: input,
        reverbSend,
        time: time + offset,
        freq: noteToFreq(note),
        durationSec: dur,
        velocity: v * 0.9,
      });
    }
    for (const chordNote of ['D4', 'A4', 'D5', 'F#5', 'A5']) {
      playBrassNote({
        ctx,
        destination: input,
        reverbSend,
        time: time + 1.64,
        freq: noteToFreq(chordNote),
        durationSec: 0.95,
        velocity: v * 0.55,
      });
    }
    for (const [note, offset] of [
      ['D5', 0.32],
      ['A5', 0.94],
      ['D6', 1.64],
      ['F#6', 1.76],
      ['A6', 1.88],
      ['D7', 2.0],
    ] as const) {
      playChimeNote({
        ctx,
        destination: input,
        reverbSend,
        time: time + offset,
        freq: noteToFreq(note),
        durationSec: 0.65,
        velocity: v * 0.72,
      });
      playCelestaNote({
        ctx,
        destination: input,
        reverbSend,
        time: time + offset + 0.03,
        freq: noteToFreq(note),
        durationSec: 0.5,
        velocity: v * 0.65,
      });
    }
    playPercussionHit({
      ctx,
      destination: input,
      reverbSend,
      time: time + 0.32,
      kind: 'timpani',
      freq: noteToFreq('D2'),
      velocity: v * 0.85,
    });
    playPercussionHit({
      ctx,
      destination: input,
      reverbSend,
      time: time + 1.64,
      kind: 'timpani',
      freq: noteToFreq('D2'),
      velocity: v * 0.98,
    });
    scheduleSentinelCleanup(ctx, input, time + 2.85, cleanup);
  },

  // =========================================================================
  // F2P ELEMENTAL & UTILITY MAGIC SPELLS (18)
  // =========================================================================

  magic_wind_cast({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.32);
    const v = clamp(volume, 0.01, 1);
    // Airy soaring Wind Strike/Bolt/Blast gust + flute-like harmonic shimmer
    scheduleNoiseBurst(ctx, input, time, 0.24, {
      pink: true,
      filterType: 'bandpass',
      freqStart: 620 * pitchScale,
      freqEnd: 2900 * pitchScale,
      q: 2.2,
      gain: v * 0.32,
      attack: 0.03,
    });
    const tail = scheduleTone(ctx, input, time, 0.26, {
      type: 'sine',
      freqStart: 540 * pitchScale,
      freqEnd: 1320 * pitchScale,
      gain: v * 0.2,
      attack: 0.025,
    });
    autoCleanupAfter(tail, cleanup);
  },

  magic_wind_hit({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.28);
    const v = clamp(volume, 0.01, 1);
    scheduleNoiseBurst(ctx, input, time, 0.16, {
      filterType: 'bandpass',
      freqStart: 2400 * pitchScale,
      freqEnd: 520 * pitchScale,
      q: 1.5,
      gain: v * 0.34,
      attack: 0.004,
    });
    const tail = scheduleTone(ctx, input, time, 0.14, {
      type: 'triangle',
      freqStart: 680 * pitchScale,
      freqEnd: 210 * pitchScale,
      gain: v * 0.24,
      attack: 0.004,
    });
    autoCleanupAfter(tail, cleanup);
  },

  magic_water_cast({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.34);
    const v = clamp(volume, 0.01, 1);
    // Liquid surging bubble-wave whoosh
    scheduleNoiseBurst(ctx, input, time, 0.26, {
      pink: true,
      filterType: 'bandpass',
      freqStart: 420 * pitchScale,
      freqEnd: 1850 * pitchScale,
      q: 2.8,
      gain: v * 0.32,
      attack: 0.035,
    });
    scheduleTone(ctx, input, time, 0.12, {
      type: 'sine',
      freqStart: 310 * pitchScale,
      freqEnd: 780 * pitchScale,
      gain: v * 0.2,
      attack: 0.01,
    });
    const tail = scheduleTone(ctx, input, time + 0.09, 0.15, {
      type: 'sine',
      freqStart: 460 * pitchScale,
      freqEnd: 1120 * pitchScale,
      gain: v * 0.18,
      attack: 0.01,
    });
    autoCleanupAfter(tail, cleanup);
  },

  magic_water_hit({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.3);
    const v = clamp(volume, 0.01, 1);
    scheduleNoiseBurst(ctx, input, time, 0.2, {
      filterType: 'bandpass',
      freqStart: 1950 * pitchScale,
      freqEnd: 380 * pitchScale,
      q: 1.4,
      gain: v * 0.36,
      attack: 0.004,
    });
    const tail = scheduleTone(ctx, input, time, 0.16, {
      type: 'sine',
      freqStart: 520 * pitchScale,
      freqEnd: 170 * pitchScale,
      gain: v * 0.24,
      attack: 0.004,
    });
    autoCleanupAfter(tail, cleanup);
  },

  magic_earth_cast({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.28);
    const v = clamp(volume, 0.01, 1);
    // Low seismic stone rumble + gravelly launch
    scheduleNoiseBurst(ctx, input, time, 0.26, {
      pink: true,
      filterType: 'lowpass',
      freqStart: 320 * pitchScale,
      freqEnd: 940 * pitchScale,
      q: 1.6,
      gain: v * 0.38,
      attack: 0.025,
    });
    const tail = scheduleTone(ctx, input, time, 0.28, {
      type: 'sawtooth',
      freqStart: 95 * pitchScale,
      freqEnd: 190 * pitchScale,
      gain: v * 0.22,
      attack: 0.02,
    });
    autoCleanupAfter(tail, cleanup);
  },

  magic_earth_hit({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.28);
    const v = clamp(volume, 0.01, 1);
    // Heavy rocky boulder shatter crunch
    scheduleNoiseBurst(ctx, input, time, 0.2, {
      pink: true,
      filterType: 'bandpass',
      freqStart: 1150 * pitchScale,
      freqEnd: 220 * pitchScale,
      q: 1.1,
      gain: v * 0.42,
      attack: 0.003,
    });
    const tail = scheduleTone(ctx, input, time, 0.18, {
      type: 'triangle',
      freqStart: 145 * pitchScale,
      freqEnd: 46 * pitchScale,
      gain: v * 0.36,
      attack: 0.003,
    });
    autoCleanupAfter(tail, cleanup);
  },

  magic_fire_cast({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.34);
    const v = clamp(volume, 0.01, 1);
    // Iconic OSRS roaring Fire Strike/Bolt/Blast flame surge!
    scheduleNoiseBurst(ctx, input, time, 0.3, {
      pink: true,
      filterType: 'bandpass',
      freqStart: 280 * pitchScale,
      freqEnd: 2400 * pitchScale,
      q: 1.3,
      gain: v * 0.42,
      attack: 0.02,
    });
    scheduleNoiseBurst(ctx, input, time + 0.04, 0.24, {
      filterType: 'highpass',
      freqStart: 1600 * pitchScale,
      freqEnd: 3800 * pitchScale,
      q: 0.9,
      gain: v * 0.18,
      attack: 0.02,
    });
    const tail = scheduleTone(ctx, input, time, 0.26, {
      type: 'sawtooth',
      freqStart: 185 * pitchScale,
      freqEnd: 440 * pitchScale,
      gain: v * 0.18,
      attack: 0.015,
    });
    autoCleanupAfter(tail, cleanup);
  },

  magic_fire_hit({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.34);
    const v = clamp(volume, 0.01, 1);
    // Fiery explosive detonation + sizzle
    scheduleNoiseBurst(ctx, input, time, 0.26, {
      pink: true,
      filterType: 'lowpass',
      freqStart: 2600 * pitchScale,
      freqEnd: 260 * pitchScale,
      q: 1.1,
      gain: v * 0.46,
      attack: 0.004,
    });
    const tail = scheduleTone(ctx, input, time, 0.22, {
      type: 'triangle',
      freqStart: 210 * pitchScale,
      freqEnd: 52 * pitchScale,
      gain: v * 0.34,
      attack: 0.004,
    });
    autoCleanupAfter(tail, cleanup);
  },

  alchemy({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.46);
    const v = clamp(volume, 0.01, 1);
    // Iconic OSRS High/Low Alchemy: ascending golden shimmer + crisp metallic gold coin burst!
    const notes: ReadonlyArray<readonly [string, number]> = [
      ['G5', 0.0],
      ['B5', 0.06],
      ['D6', 0.12],
      ['G6', 0.19],
    ];
    for (const [note, offset] of notes) {
      playCelestaNote({
        ctx,
        destination: input,
        reverbSend,
        time: time + offset,
        freq: noteToFreq(note),
        durationSec: 0.32,
        velocity: v * 0.78,
        pan: offset > 0.1 ? 0.14 : -0.14,
      });
    }
    // Bright coin transmutation ring
    scheduleTone(ctx, input, time + 0.18, 0.16, {
      type: 'sine',
      freqStart: 3180,
      freqEnd: 3320,
      gain: v * 0.16,
      attack: 0.003,
    });
    scheduleTone(ctx, input, time + 0.25, 0.18, {
      type: 'sine',
      freqStart: 4240,
      freqEnd: 4180,
      gain: v * 0.15,
      attack: 0.003,
    });
    scheduleSentinelCleanup(ctx, input, time + 0.85, cleanup);
  },

  superheat({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.38);
    const v = clamp(volume, 0.01, 1);
    // Blazing arcane flame burst + molten bar hiss
    scheduleNoiseBurst(ctx, input, time, 0.34, {
      pink: true,
      filterType: 'bandpass',
      freqStart: 480,
      freqEnd: 2800,
      q: 1.6,
      gain: v * 0.42,
      attack: 0.015,
    });
    playChimeNote({
      ctx,
      destination: input,
      reverbSend,
      time: time + 0.05,
      freq: noteToFreq('A5'),
      durationSec: 0.34,
      velocity: v * 0.58,
    });
    scheduleNoiseBurst(ctx, input, time + 0.14, 0.28, {
      filterType: 'highpass',
      freqStart: 2800,
      freqEnd: 1100,
      q: 1.0,
      gain: v * 0.24,
      attack: 0.01,
    });
    scheduleSentinelCleanup(ctx, input, time + 0.72, cleanup);
  },

  telegrab({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.44);
    const v = clamp(volume, 0.01, 1);
    // Airy upward telekinetic sweep + crisp sparkling catch
    scheduleTone(ctx, input, time, 0.34, {
      type: 'sine',
      freqStart: 380,
      freqEnd: 1640,
      gain: v * 0.22,
      attack: 0.03,
    });
    scheduleNoiseBurst(ctx, input, time, 0.32, {
      pink: true,
      filterType: 'bandpass',
      freqStart: 900,
      freqEnd: 3600,
      q: 3.4,
      gain: v * 0.2,
      attack: 0.03,
    });
    playCelestaNote({
      ctx,
      destination: input,
      reverbSend,
      time: time + 0.26,
      freq: noteToFreq('E6'),
      durationSec: 0.28,
      velocity: v * 0.72,
    });
    scheduleSentinelCleanup(ctx, input, time + 0.75, cleanup);
  },

  crumble_undead({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.42);
    const v = clamp(volume, 0.01, 1);
    // Radiant silver arcane snap + dry bone rattle shatter
    playChimeNote({
      ctx,
      destination: input,
      reverbSend,
      time,
      freq: noteToFreq('B5'),
      durationSec: 0.32,
      velocity: v * 0.68,
    });
    for (let i = 0; i < 4; i++) {
      scheduleNoiseBurst(ctx, input, time + 0.06 + i * 0.045, 0.04, {
        filterType: 'bandpass',
        freqStart: 2200 + i * 260,
        freqEnd: 1100,
        q: 3.0,
        gain: v * 0.26,
        attack: 0.002,
      });
    }
    scheduleSentinelCleanup(ctx, input, time + 0.68, cleanup);
  },

  spell_bind({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.36);
    const v = clamp(volume, 0.01, 1);
    // Creeping thorny vine constrict swoosh + snare lock thump
    scheduleNoiseBurst(ctx, input, time, 0.28, {
      pink: true,
      filterType: 'bandpass',
      freqStart: 1500,
      freqEnd: 360,
      q: 2.4,
      gain: v * 0.32,
      attack: 0.015,
    });
    const tail = scheduleTone(ctx, input, time + 0.08, 0.22, {
      type: 'sawtooth',
      freqStart: 290,
      freqEnd: 112,
      gain: v * 0.24,
      attack: 0.01,
    });
    autoCleanupAfter(tail, cleanup);
  },

  spell_curse({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.4);
    const v = clamp(volume, 0.01, 1);
    // Eerie descending minor warble debuff (Confuse / Weaken / Curse)
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(520, time);
    osc.frequency.exponentialRampToValueAtTime(165, time + 0.42);
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(16, time);
    const lfoGain = ctx.createGain();
    lfoGain.gain.setValueAtTime(28, time);
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1400, time);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(v * 0.22, time + 0.025);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.44);
    osc.connect(lp);
    lp.connect(env);
    env.connect(input);
    osc.start(time);
    lfo.start(time);
    osc.stop(time + 0.46);
    lfo.stop(time + 0.46);
    autoCleanupAfter(osc, cleanup);
  },

  enchant_jewellery({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.5);
    const v = clamp(volume, 0.01, 1);
    // Shimmering bell-harp arcane jewellery infusion chord
    const notes = ['C5', 'E5', 'G5', 'B5', 'E6'] as const;
    notes.forEach((n, idx) => {
      playCelestaNote({
        ctx,
        destination: input,
        reverbSend,
        time: time + idx * 0.055,
        freq: noteToFreq(n),
        durationSec: 0.4,
        velocity: v * 0.72,
        pan: (idx - 2) * 0.14,
      });
    });
    scheduleSentinelCleanup(ctx, input, time + 0.92, cleanup);
  },

  bones_to_bananas({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.36);
    const v = clamp(volume, 0.01, 1);
    // Playful transmutation pop + sparkle
    scheduleTone(ctx, input, time, 0.09, {
      type: 'sine',
      freqStart: 240,
      freqEnd: 720,
      gain: v * 0.26,
      attack: 0.005,
    });
    playCelestaNote({
      ctx,
      destination: input,
      reverbSend,
      time: time + 0.08,
      freq: noteToFreq('G5'),
      durationSec: 0.22,
      velocity: v * 0.7,
    });
    playCelestaNote({
      ctx,
      destination: input,
      reverbSend,
      time: time + 0.16,
      freq: noteToFreq('C6'),
      durationSec: 0.28,
      velocity: v * 0.76,
    });
    scheduleSentinelCleanup(ctx, input, time + 0.65, cleanup);
  },

  home_teleport({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.52);
    const v = clamp(volume, 0.01, 1);
    // Lumbridge Home Teleport mystical chalk-circle shimmer + glowing spellbook chord
    scheduleNoiseBurst(ctx, input, time, 0.22, {
      filterType: 'bandpass',
      freqStart: 2400,
      freqEnd: 1600,
      q: 2.2,
      gain: v * 0.16,
      attack: 0.02,
    });
    const chord = ['D5', 'A5', 'D6', 'F#6'] as const;
    chord.forEach((n, idx) => {
      playCelestaNote({
        ctx,
        destination: input,
        reverbSend,
        time: time + 0.12 + idx * 0.09,
        freq: noteToFreq(n),
        durationSec: 0.52,
        velocity: v * 0.74,
        pan: idx % 2 === 0 ? -0.18 : 0.18,
      });
    });
    scheduleSentinelCleanup(ctx, input, time + 1.1, cleanup);
  },

  tele_block({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.42);
    const v = clamp(volume, 0.01, 1);
    // Ominous purple-arcane Wilderness Tele Block slam & seal!
    scheduleTone(ctx, input, time, 0.35, {
      type: 'sawtooth',
      freqStart: 420,
      freqEnd: 78,
      gain: v * 0.3,
      attack: 0.008,
    });
    playPercussionHit({
      ctx,
      destination: input,
      reverbSend,
      time: time + 0.06,
      kind: 'timpani',
      freq: noteToFreq('C2'),
      velocity: v * 0.78,
    });
    scheduleNoiseBurst(ctx, input, time + 0.05, 0.32, {
      pink: true,
      filterType: 'bandpass',
      freqStart: 1800,
      freqEnd: 240,
      q: 2.0,
      gain: v * 0.3,
      attack: 0.01,
    });
    scheduleSentinelCleanup(ctx, input, time + 0.75, cleanup);
  },

  // =========================================================================
  // F2P MONSTERS, BOSSES & LIVING CRITTERS (17)
  // =========================================================================

  duck_quack({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.24);
    const v = clamp(volume, 0.01, 1);
    // Classic River Lum / Falador Park nasal double "Quack! Quack!" formant call
    const quacks = [0, 0.17];
    let last: OscillatorNode | null = null;
    for (let i = 0; i < quacks.length; i++) {
      const t = time + quacks[i];
      const dur = i === 0 ? 0.11 : 0.14;
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(340 * pitchScale, t);
      osc.frequency.exponentialRampToValueAtTime(245 * pitchScale, t + dur);

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1180 * pitchScale, t);
      bp.frequency.exponentialRampToValueAtTime(780 * pitchScale, t + dur);
      bp.Q.setValueAtTime(3.6, t);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(v * 0.34, t + 0.014);
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      osc.connect(bp);
      bp.connect(env);
      env.connect(input);
      osc.start(t);
      osc.stop(t + dur + 0.02);
      last = osc;
    }
    if (last) autoCleanupAfter(last, cleanup);
    else cleanup();
  },

  frog_croak({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.28);
    const v = clamp(volume, 0.01, 1);
    // Lumbridge Swamp low resonant throaty ribbit
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(105 * pitchScale, time);
    osc.frequency.exponentialRampToValueAtTime(165 * pitchScale, time + 0.09);
    osc.frequency.exponentialRampToValueAtTime(88 * pitchScale, time + 0.24);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(420 * pitchScale, time);
    bp.Q.setValueAtTime(4.2, time);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(v * 0.34, time + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.26);

    osc.connect(bp);
    bp.connect(env);
    env.connect(input);
    osc.start(time);
    osc.stop(time + 0.28);
    autoCleanupAfter(osc, cleanup);
  },

  seagull_cry({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.42);
    const v = clamp(volume, 0.01, 1);
    // Port Sarim Docks shrill descending coastal gull cry
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    const base = 1480 * pitchScale;
    osc.frequency.setValueAtTime(base * 0.9, time);
    osc.frequency.linearRampToValueAtTime(base * 1.24, time + 0.09);
    osc.frequency.exponentialRampToValueAtTime(base * 0.66, time + 0.34);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(base * 1.05, time);
    bp.Q.setValueAtTime(2.6, time);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(v * 0.26, time + 0.03);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.36);

    osc.connect(bp);
    bp.connect(env);
    env.connect(input);
    osc.start(time);
    osc.stop(time + 0.38);
    autoCleanupAfter(osc, cleanup);
  },

  dragon_firebreath({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.44);
    const v = clamp(volume, 0.01, 1);
    // Terrifying Elvarg torrential flame breath + deep guttural rush
    scheduleNoiseBurst(ctx, input, time, 0.72, {
      pink: true,
      filterType: 'bandpass',
      freqStart: 320,
      freqEnd: 2100,
      q: 0.9,
      gain: v * 0.52,
      attack: 0.04,
    });
    scheduleNoiseBurst(ctx, input, time + 0.08, 0.64, {
      filterType: 'highpass',
      freqStart: 1400,
      freqEnd: 3200,
      q: 0.8,
      gain: v * 0.24,
      attack: 0.05,
    });
    const tail = scheduleTone(ctx, input, time, 0.65, {
      type: 'sawtooth',
      freqStart: 112,
      freqEnd: 62,
      gain: v * 0.28,
      attack: 0.03,
    });
    autoCleanupAfter(tail, cleanup);
  },

  dragon_roar({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.48);
    const v = clamp(volume, 0.01, 1);
    // Deep echoing Crandor Green Dragon bellow
    const oscA = ctx.createOscillator();
    oscA.type = 'sawtooth';
    oscA.frequency.setValueAtTime(138, time);
    oscA.frequency.exponentialRampToValueAtTime(64, time + 0.75);
    const oscB = ctx.createOscillator();
    oscB.type = 'sawtooth';
    oscB.frequency.setValueAtTime(144, time);
    oscB.frequency.exponentialRampToValueAtTime(58, time + 0.75);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(860, time);
    lp.frequency.exponentialRampToValueAtTime(240, time + 0.75);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(v * 0.36, time + 0.06);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.78);
    oscA.connect(lp);
    oscB.connect(lp);
    lp.connect(env);
    env.connect(input);
    scheduleNoiseBurst(ctx, input, time, 0.68, {
      pink: true,
      filterType: 'bandpass',
      freqStart: 540,
      freqEnd: 240,
      q: 1.4,
      gain: v * 0.34,
      attack: 0.05,
    });
    oscA.start(time);
    oscB.start(time);
    oscA.stop(time + 0.8);
    oscB.stop(time + 0.8);
    autoCleanupAfter(oscA, cleanup);
  },

  spider_hiss({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.22);
    const v = clamp(volume, 0.01, 1);
    // Chittering venomous Giant/Red Spider hiss
    scheduleNoiseBurst(ctx, input, time, 0.04, {
      filterType: 'bandpass',
      freqStart: 3600 * pitchScale,
      q: 4.0,
      gain: v * 0.24,
      attack: 0.002,
    });
    const tail = scheduleNoiseBurst(ctx, input, time + 0.045, 0.22, {
      filterType: 'bandpass',
      freqStart: 4200 * pitchScale,
      freqEnd: 2600 * pitchScale,
      q: 2.2,
      gain: v * 0.3,
      attack: 0.015,
    });
    autoCleanupAfter(tail, cleanup);
  },

  zombie_groan({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.34);
    const v = clamp(volume, 0.01, 1);
    // Hollow guttural undead groan
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(118 * pitchScale, time);
    osc.frequency.exponentialRampToValueAtTime(76 * pitchScale, time + 0.45);
    const formant = ctx.createBiquadFilter();
    formant.type = 'bandpass';
    formant.frequency.setValueAtTime(360 * pitchScale, time);
    formant.Q.setValueAtTime(3.2, time);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(v * 0.34, time + 0.07);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.48);
    osc.connect(formant);
    formant.connect(env);
    env.connect(input);
    osc.start(time);
    osc.stop(time + 0.5);
    autoCleanupAfter(osc, cleanup);
  },

  ghost_wail({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.56);
    const v = clamp(volume, 0.01, 1);
    // Restless Ghost / Draynor Manor eerie spectral wail with ghostly vibrato!
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, time);
    osc.frequency.linearRampToValueAtTime(680, time + 0.22);
    osc.frequency.exponentialRampToValueAtTime(310, time + 0.88);
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(6.8, time);
    const lfoGain = ctx.createGain();
    lfoGain.gain.setValueAtTime(22, time);
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(v * 0.24, time + 0.14);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.9);
    osc.connect(env);
    env.connect(input);
    scheduleNoiseBurst(ctx, input, time, 0.72, {
      pink: true,
      filterType: 'bandpass',
      freqStart: 780,
      freqEnd: 420,
      q: 3.5,
      gain: v * 0.14,
      attack: 0.12,
    });
    osc.start(time);
    lfo.start(time);
    osc.stop(time + 0.92);
    lfo.stop(time + 0.92);
    autoCleanupAfter(osc, cleanup);
  },

  giant_stomp({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.34);
    const v = clamp(volume, 0.01, 1);
    // Hill Giant / Moss Giant / Obor / Bryophyta heavy seismic club slam!
    scheduleNoiseBurst(ctx, input, time, 0.24, {
      pink: true,
      filterType: 'lowpass',
      freqStart: 420,
      freqEnd: 95,
      q: 1.2,
      gain: v * 0.48,
      attack: 0.004,
    });
    const tail = scheduleTone(ctx, input, time, 0.3, {
      type: 'triangle',
      freqStart: 108,
      freqEnd: 34,
      gain: v * 0.46,
      attack: 0.004,
    });
    autoCleanupAfter(tail, cleanup);
  },

  dog_bark({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.24);
    const v = clamp(volume, 0.01, 1);
    // Varrock Square Stray Dog playful yip-bark!
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(420 * pitchScale, time);
    osc.frequency.linearRampToValueAtTime(580 * pitchScale, time + 0.035);
    osc.frequency.exponentialRampToValueAtTime(210 * pitchScale, time + 0.15);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(920 * pitchScale, time);
    bp.Q.setValueAtTime(2.0, time);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(v * 0.34, time + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.16);
    osc.connect(bp);
    bp.connect(env);
    env.connect(input);
    osc.start(time);
    osc.stop(time + 0.18);
    autoCleanupAfter(osc, cleanup);
  },

  imp_giggle({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.28);
    const v = clamp(volume, 0.01, 1);
    // Mischievous wandering Imp high squeaky giggle + smoke poof
    const pips = [0, 0.075, 0.15];
    let last: OscillatorNode | null = null;
    for (let i = 0; i < pips.length; i++) {
      const t = time + pips[i];
      last = scheduleTone(ctx, input, t, 0.06, {
        type: 'triangle',
        freqStart: (860 + i * 140) * pitchScale,
        freqEnd: (1160 + i * 110) * pitchScale,
        gain: v * 0.24,
        attack: 0.006,
      });
    }
    scheduleNoiseBurst(ctx, input, time + 0.2, 0.12, {
      pink: true,
      filterType: 'bandpass',
      freqStart: 1200,
      freqEnd: 420,
      q: 1.5,
      gain: v * 0.18,
      attack: 0.005,
    });
    if (last) scheduleSentinelCleanup(ctx, input, time + 0.4, cleanup);
    else cleanup();
  },

  bear_growl({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.28);
    const v = clamp(volume, 0.01, 1);
    // Deep guttural Black/Grizzly Bear snarl
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(102 * pitchScale, time);
    osc.frequency.exponentialRampToValueAtTime(62 * pitchScale, time + 0.42);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(480 * pitchScale, time);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(v * 0.38, time + 0.04);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.44);
    osc.connect(lp);
    lp.connect(env);
    env.connect(input);
    scheduleNoiseBurst(ctx, input, time, 0.36, {
      pink: true,
      filterType: 'bandpass',
      freqStart: 420 * pitchScale,
      freqEnd: 220 * pitchScale,
      q: 1.8,
      gain: v * 0.26,
      attack: 0.03,
    });
    osc.start(time);
    osc.stop(time + 0.46);
    autoCleanupAfter(osc, cleanup);
  },

  wolf_howl({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.42);
    const v = clamp(volume, 0.01, 1);
    // Sharp Wilderness / Stronghold wolf bark-howl
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(320 * pitchScale, time);
    osc.frequency.linearRampToValueAtTime(590 * pitchScale, time + 0.14);
    osc.frequency.exponentialRampToValueAtTime(340 * pitchScale, time + 0.56);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(640 * pitchScale, time);
    bp.Q.setValueAtTime(2.2, time);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(v * 0.3, time + 0.06);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.58);
    osc.connect(bp);
    bp.connect(env);
    env.connect(input);
    osc.start(time);
    osc.stop(time + 0.6);
    autoCleanupAfter(osc, cleanup);
  },

  scorpion_snap({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.18);
    const v = clamp(volume, 0.01, 1);
    // Al Kharid Mine crisp chitin pincer double-snap + venom hiss
    scheduleNoiseBurst(ctx, input, time, 0.025, {
      filterType: 'bandpass',
      freqStart: 2800 * pitchScale,
      q: 3.5,
      gain: v * 0.32,
      attack: 0.002,
    });
    const tail = scheduleNoiseBurst(ctx, input, time + 0.045, 0.08, {
      filterType: 'highpass',
      freqStart: 3200 * pitchScale,
      q: 1.5,
      gain: v * 0.24,
      attack: 0.003,
    });
    autoCleanupAfter(tail, cleanup);
  },

  minotaur_snort({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.3);
    const v = clamp(volume, 0.01, 1);
    // Stronghold Floor 1 Minotaur bull snort + heavy hoof stomp
    scheduleTone(ctx, input, time, 0.18, {
      type: 'triangle',
      freqStart: 120,
      freqEnd: 48,
      gain: v * 0.34,
      attack: 0.005,
    });
    const tail = scheduleNoiseBurst(ctx, input, time + 0.03, 0.26, {
      pink: true,
      filterType: 'bandpass',
      freqStart: 920,
      freqEnd: 340,
      q: 2.4,
      gain: v * 0.36,
      attack: 0.012,
    });
    autoCleanupAfter(tail, cleanup);
  },

  ankou_shriek({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.48);
    const v = clamp(volume, 0.01, 1);
    // Stronghold Floor 4 Ankou skeletal spectral screech
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(980, time);
    osc.frequency.exponentialRampToValueAtTime(340, time + 0.42);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1650, time);
    bp.Q.setValueAtTime(3.2, time);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(v * 0.26, time + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.44);
    osc.connect(bp);
    bp.connect(env);
    env.connect(input);
    osc.start(time);
    osc.stop(time + 0.46);
    autoCleanupAfter(osc, cleanup);
  },

  golem_clank({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.34);
    const v = clamp(volume, 0.01, 1);
    // Ruins of Camdozaal stony metallic golem impact
    scheduleTone(ctx, input, time, 0.18, {
      type: 'triangle',
      freqStart: 220 * pitchScale,
      freqEnd: 82 * pitchScale,
      gain: v * 0.34,
      attack: 0.003,
    });
    const tail = scheduleNoiseBurst(ctx, input, time, 0.16, {
      pink: true,
      filterType: 'bandpass',
      freqStart: 1350 * pitchScale,
      freqEnd: 460 * pitchScale,
      q: 2.2,
      gain: v * 0.3,
      attack: 0.003,
    });
    autoCleanupAfter(tail, cleanup);
  },

  // =========================================================================
  // F2P SKILLING, QUESTS, WORLD PROPS & COMBAT POLISH (26)
  // =========================================================================

  milk_cow({ ctx, destination, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan);
    const v = clamp(volume, 0.01, 1);
    // Rhythmic liquid squirt-squirt into tin bucket!
    const squirts = [0, 0.16];
    let last: AudioBufferSourceNode | null = null;
    for (const off of squirts) {
      last = scheduleNoiseBurst(ctx, input, time + off, 0.11, {
        filterType: 'bandpass',
        freqStart: 2100,
        freqEnd: 920,
        q: 2.8,
        gain: v * 0.28,
        attack: 0.008,
      });
      scheduleTone(ctx, input, time + off + 0.04, 0.07, {
        type: 'sine',
        freqStart: 580,
        freqEnd: 960,
        gain: v * 0.12,
        attack: 0.006,
      });
    }
    if (last) autoCleanupAfter(last, cleanup);
    else cleanup();
  },

  mill_grind({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.3);
    const v = clamp(volume, 0.01, 1);
    // Mill Lane Mill wooden hopper lever clunk + rumbling stone millwheel grind!
    scheduleTone(ctx, input, time, 0.09, {
      type: 'triangle',
      freqStart: 260,
      freqEnd: 110,
      gain: v * 0.34,
      attack: 0.004,
    });
    const tail = scheduleNoiseBurst(ctx, input, time + 0.08, 0.56, {
      pink: true,
      filterType: 'lowpass',
      freqStart: 320,
      freqEnd: 190,
      q: 1.6,
      gain: v * 0.36,
      attack: 0.05,
    });
    autoCleanupAfter(tail, cleanup);
  },

  canoe_chop({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.22);
    const v = clamp(volume, 0.01, 1);
    // Hollow echoing canoe log carving strike
    scheduleTone(ctx, input, time, 0.11, {
      type: 'triangle',
      freqStart: 280 * pitchScale,
      freqEnd: 130 * pitchScale,
      gain: v * 0.32,
      attack: 0.003,
    });
    const tail = scheduleNoiseBurst(ctx, input, time, 0.09, {
      pink: true,
      filterType: 'bandpass',
      freqStart: 1150 * pitchScale,
      freqEnd: 480 * pitchScale,
      q: 2.0,
      gain: v * 0.28,
      attack: 0.003,
    });
    autoCleanupAfter(tail, cleanup);
  },

  canoe_paddle({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.3);
    const v = clamp(volume, 0.01, 1);
    // Wooden river paddle dip & splashing glide down River Lum!
    scheduleNoiseBurst(ctx, input, time, 0.26, {
      pink: true,
      filterType: 'bandpass',
      freqStart: 620 * pitchScale,
      freqEnd: 1450 * pitchScale,
      q: 1.5,
      gain: v * 0.3,
      attack: 0.03,
    });
    const tail = scheduleNoiseBurst(ctx, input, time + 0.22, 0.24, {
      filterType: 'bandpass',
      freqStart: 1600 * pitchScale,
      freqEnd: 460 * pitchScale,
      q: 1.4,
      gain: v * 0.22,
      attack: 0.02,
    });
    autoCleanupAfter(tail, cleanup);
  },

  ship_sail({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.44);
    const v = clamp(volume, 0.01, 1);
    // Charter ship departure: wooden hull creak + billowing canvas + rolling ocean surf!
    scheduleTone(ctx, input, time, 0.24, {
      type: 'sawtooth',
      freqStart: 165,
      freqEnd: 118,
      gain: v * 0.14,
      attack: 0.04,
    });
    scheduleNoiseBurst(ctx, input, time + 0.08, 0.65, {
      pink: true,
      filterType: 'bandpass',
      freqStart: 380,
      freqEnd: 1150,
      q: 1.0,
      gain: v * 0.34,
      attack: 0.12,
    });
    const tail = scheduleNoiseBurst(ctx, input, time + 0.28, 0.52, {
      filterType: 'lowpass',
      freqStart: 950,
      freqEnd: 280,
      q: 0.9,
      gain: v * 0.28,
      attack: 0.08,
    });
    autoCleanupAfter(tail, cleanup);
  },

  lever_pull({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.32);
    const v = clamp(volume, 0.01, 1);
    // Heavy mechanical iron/stone lever clunk-clack!
    scheduleTone(ctx, input, time, 0.07, {
      type: 'triangle',
      freqStart: 320,
      freqEnd: 145,
      gain: v * 0.3,
      attack: 0.003,
    });
    scheduleNoiseBurst(ctx, input, time + 0.07, 0.08, {
      filterType: 'bandpass',
      freqStart: 1600,
      freqEnd: 640,
      q: 2.2,
      gain: v * 0.24,
      attack: 0.004,
    });
    const tail = scheduleTone(ctx, input, time + 0.14, 0.11, {
      type: 'square',
      freqStart: 220,
      freqEnd: 92,
      gain: v * 0.22,
      attack: 0.003,
    });
    autoCleanupAfter(tail, cleanup);
  },

  lock_unlock({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.26);
    const v = clamp(volume, 0.01, 1);
    // Crisp metallic brass key tumbler click-clink!
    scheduleTone(ctx, input, time, 0.045, {
      type: 'sine',
      freqStart: 2450,
      freqEnd: 1850,
      gain: v * 0.2,
      attack: 0.002,
    });
    const tail = scheduleTone(ctx, input, time + 0.075, 0.075, {
      type: 'triangle',
      freqStart: 1420,
      freqEnd: 920,
      gain: v * 0.26,
      attack: 0.002,
    });
    autoCleanupAfter(tail, cleanup);
  },

  spade_dig({ ctx, destination, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan);
    const v = clamp(volume, 0.01, 1);
    // Crunchy metallic shovel bite into turf + loose dirt toss!
    scheduleNoiseBurst(ctx, input, time, 0.11, {
      pink: true,
      filterType: 'bandpass',
      freqStart: 1450 * pitchScale,
      freqEnd: 420 * pitchScale,
      q: 1.4,
      gain: v * 0.36,
      attack: 0.005,
    });
    const tail = scheduleNoiseBurst(ctx, input, time + 0.13, 0.14, {
      pink: true,
      filterType: 'bandpass',
      freqStart: 920 * pitchScale,
      freqEnd: 340 * pitchScale,
      q: 1.2,
      gain: v * 0.28,
      attack: 0.01,
    });
    autoCleanupAfter(tail, cleanup);
  },

  boss_spawn({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.52);
    const v = clamp(volume, 0.01, 1);
    // Dramatic dark timpani boom + ominous minor brass sting (Delrith, Count Draynor, Obor, Bryophyta!)
    playPercussionHit({
      ctx,
      destination: input,
      reverbSend,
      time,
      kind: 'timpani',
      freq: noteToFreq('D2'),
      velocity: v * 0.94,
    });
    playPercussionHit({
      ctx,
      destination: input,
      reverbSend,
      time: time + 0.18,
      kind: 'war_drum',
      freq: noteToFreq('D2'),
      velocity: v * 0.88,
    });
    for (const note of ['D3', 'A3', 'Eb4', 'F4']) {
      playBrassNote({
        ctx,
        destination: input,
        reverbSend,
        time: time + 0.08,
        freq: noteToFreq(note),
        durationSec: 0.95,
        velocity: v * 0.64,
      });
    }
    scheduleSentinelCleanup(ctx, input, time + 1.45, cleanup);
  },

  pottery_wheel({ ctx, destination, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan);
    const v = clamp(volume, 0.01, 1);
    // Smooth spinning Barbarian Village wet clay whir
    const tail = scheduleNoiseBurst(ctx, input, time, 0.36, {
      pink: true,
      filterType: 'bandpass',
      freqStart: 420,
      freqEnd: 680,
      q: 2.6,
      gain: v * 0.24,
      attack: 0.04,
    });
    autoCleanupAfter(tail, cleanup);
  },

  pottery_fire({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.26);
    const v = clamp(volume, 0.01, 1);
    // Warm kiln oven whoosh + terracotta bake crackle
    scheduleNoiseBurst(ctx, input, time, 0.28, {
      pink: true,
      filterType: 'lowpass',
      freqStart: 640,
      freqEnd: 240,
      q: 1.1,
      gain: v * 0.3,
      attack: 0.03,
    });
    const tail = scheduleTone(ctx, input, time + 0.14, 0.1, {
      type: 'triangle',
      freqStart: 880,
      freqEnd: 620,
      gain: v * 0.14,
      attack: 0.004,
    });
    autoCleanupAfter(tail, cleanup);
  },

  fletch_cut({ ctx, destination, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan);
    const v = clamp(volume, 0.01, 1);
    // Crisp wood-whittling knife shave
    const tail = scheduleNoiseBurst(ctx, input, time, 0.11, {
      filterType: 'bandpass',
      freqStart: 2900 * pitchScale,
      freqEnd: 1150 * pitchScale,
      q: 2.2,
      gain: v * 0.26,
      attack: 0.004,
    });
    autoCleanupAfter(tail, cleanup);
  },

  dough_knead({ ctx, destination, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan);
    const v = clamp(volume, 0.01, 1);
    // Soft wet flour + water kneading squish (replaces wrong cook_sizzle!)
    scheduleNoiseBurst(ctx, input, time, 0.12, {
      pink: true,
      filterType: 'bandpass',
      freqStart: 680,
      freqEnd: 340,
      q: 1.6,
      gain: v * 0.24,
      attack: 0.015,
    });
    const tail = scheduleTone(ctx, input, time + 0.06, 0.1, {
      type: 'sine',
      freqStart: 220,
      freqEnd: 360,
      gain: v * 0.14,
      attack: 0.01,
    });
    autoCleanupAfter(tail, cleanup);
  },

  stile_climb({ ctx, destination, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan);
    const v = clamp(volume, 0.01, 1);
    // Nimble wooden farm stile creak + grassy land
    scheduleTone(ctx, input, time, 0.11, {
      type: 'triangle',
      freqStart: 240,
      freqEnd: 175,
      gain: v * 0.22,
      attack: 0.006,
    });
    const tail = scheduleNoiseBurst(ctx, input, time + 0.12, 0.09, {
      pink: true,
      filterType: 'lowpass',
      freqStart: 560,
      freqEnd: 220,
      q: 1.0,
      gain: v * 0.24,
      attack: 0.005,
    });
    autoCleanupAfter(tail, cleanup);
  },

  crate_search({ ctx, destination, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan);
    const v = clamp(volume, 0.01, 1);
    // Wooden crate lid creak + straw rummage
    scheduleTone(ctx, input, time, 0.08, {
      type: 'triangle',
      freqStart: 310,
      freqEnd: 220,
      gain: v * 0.22,
      attack: 0.005,
    });
    const tail = scheduleNoiseBurst(ctx, input, time + 0.06, 0.18, {
      filterType: 'bandpass',
      freqStart: 1950,
      freqEnd: 920,
      q: 1.6,
      gain: v * 0.22,
      attack: 0.015,
    });
    autoCleanupAfter(tail, cleanup);
  },

  crop_pick({ ctx, destination, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan);
    const v = clamp(volume, 0.01, 1);
    // Crisp leafy pluck for Wheat, Cabbages, Onions, Potatoes, Berries & Bananas!
    const tail = scheduleNoiseBurst(ctx, input, time, 0.1, {
      filterType: 'bandpass',
      freqStart: 2200 * pitchScale,
      freqEnd: 780 * pitchScale,
      q: 1.8,
      gain: v * 0.26,
      attack: 0.004,
    });
    autoCleanupAfter(tail, cleanup);
  },

  potion_mix({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.3);
    const v = clamp(volume, 0.01, 1);
    // Bubbling cauldron / dye vial brew (Aggie's Dyes, Apothecary, Witch's Potion!)
    const bubbles = [
      [0.0, 320, 660],
      [0.09, 410, 820],
      [0.19, 360, 740],
      [0.29, 480, 960],
    ] as const;
    let last: OscillatorNode | null = null;
    for (const [off, f0, f1] of bubbles) {
      last = scheduleTone(ctx, input, time + off, 0.08, {
        type: 'sine',
        freqStart: f0,
        freqEnd: f1,
        gain: v * 0.2,
        attack: 0.008,
      });
    }
    if (last) autoCleanupAfter(last, cleanup);
    else cleanup();
  },

  clue_casket_open({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.48);
    const v = clamp(volume, 0.01, 1);
    // Ornate Treasure Trail casket latch + sparkling golden reward fanfare!
    scheduleTone(ctx, input, time, 0.07, {
      type: 'triangle',
      freqStart: 420,
      freqEnd: 240,
      gain: v * 0.22,
      attack: 0.003,
    });
    const sparkle: ReadonlyArray<readonly [string, number]> = [
      ['G5', 0.08],
      ['B5', 0.15],
      ['D6', 0.22],
      ['G6', 0.3],
      ['B6', 0.4],
    ];
    for (const [note, offset] of sparkle) {
      playCelestaNote({
        ctx,
        destination: input,
        reverbSend,
        time: time + offset,
        freq: noteToFreq(note),
        durationSec: 0.42,
        velocity: v * 0.78,
        pan: offset > 0.25 ? 0.18 : -0.18,
      });
      playHarpNote({
        ctx,
        destination: input,
        reverbSend,
        time: time + offset + 0.02,
        freq: noteToFreq(note) * 0.5,
        durationSec: 0.48,
        velocity: v * 0.58,
      });
    }
    scheduleSentinelCleanup(ctx, input, time + 1.45, cleanup);
  },

  loot_drop({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.4);
    const v = clamp(volume, 0.01, 1);
    // Crisp rare-loot / bird's-nest golden sparkle chime
    playCelestaNote({
      ctx,
      destination: input,
      reverbSend,
      time,
      freq: noteToFreq('A5'),
      durationSec: 0.28,
      velocity: v * 0.72,
    });
    playCelestaNote({
      ctx,
      destination: input,
      reverbSend,
      time: time + 0.09,
      freq: noteToFreq('E6'),
      durationSec: 0.36,
      velocity: v * 0.8,
    });
    scheduleSentinelCleanup(ctx, input, time + 0.7, cleanup);
  },

  fireworks_burst({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.42);
    const v = clamp(volume, 0.01, 1);
    // Authentic OSRS level-up firework pop + cascading crackle sparks!
    scheduleNoiseBurst(ctx, input, time, 0.1, {
      pink: true,
      filterType: 'lowpass',
      freqStart: 1200,
      freqEnd: 180,
      q: 1.0,
      gain: v * 0.34,
      attack: 0.003,
    });
    const crackles = [0.06, 0.11, 0.17, 0.23, 0.3, 0.38];
    let last: AudioBufferSourceNode | null = null;
    for (let i = 0; i < crackles.length; i++) {
      last = scheduleNoiseBurst(ctx, input, time + crackles[i], 0.04, {
        filterType: 'highpass',
        freqStart: 3600 + i * 280,
        q: 1.5,
        gain: v * (0.2 - i * 0.02),
        attack: 0.002,
      });
    }
    if (last) autoCleanupAfter(last, cleanup);
    else cleanup();
  },

  unarmed_punch({ ctx, destination, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan);
    const v = clamp(volume, 0.01, 1);
    // Crisp bare-fist thwack (replaces steel sword_slash when unarmed!)
    scheduleTone(ctx, input, time, 0.09, {
      type: 'triangle',
      freqStart: 185 * pitchScale,
      freqEnd: 62 * pitchScale,
      gain: v * 0.34,
      attack: 0.003,
    });
    const tail = scheduleNoiseBurst(ctx, input, time, 0.075, {
      pink: true,
      filterType: 'bandpass',
      freqStart: 950 * pitchScale,
      freqEnd: 320 * pitchScale,
      q: 1.4,
      gain: v * 0.28,
      attack: 0.002,
    });
    autoCleanupAfter(tail, cleanup);
  },

  shield_bash({ ctx, destination, reverbSend, time, volume, pan, pitchScale }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.26);
    const v = clamp(volume, 0.01, 1);
    // Heavy metallic kiteshield slam
    scheduleTone(ctx, input, time, 0.14, {
      type: 'triangle',
      freqStart: 290 * pitchScale,
      freqEnd: 110 * pitchScale,
      gain: v * 0.32,
      attack: 0.003,
    });
    const tail = scheduleNoiseBurst(ctx, input, time, 0.12, {
      filterType: 'bandpass',
      freqStart: 2200 * pitchScale,
      freqEnd: 780 * pitchScale,
      q: 2.5,
      gain: v * 0.3,
      attack: 0.002,
    });
    autoCleanupAfter(tail, cleanup);
  },

  agility_complete({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.3);
    const v = clamp(volume, 0.01, 1);
    // Nimble rooftop landing thump + bright success chime
    scheduleNoiseBurst(ctx, input, time, 0.08, {
      pink: true,
      filterType: 'lowpass',
      freqStart: 420,
      freqEnd: 160,
      q: 1.0,
      gain: v * 0.26,
      attack: 0.004,
    });
    playHarpNote({
      ctx,
      destination: input,
      reverbSend,
      time: time + 0.04,
      freq: noteToFreq('D5'),
      durationSec: 0.24,
      velocity: v * 0.62,
    });
    playHarpNote({
      ctx,
      destination: input,
      reverbSend,
      time: time + 0.12,
      freq: noteToFreq('A5'),
      durationSec: 0.3,
      velocity: v * 0.68,
    });
    scheduleSentinelCleanup(ctx, input, time + 0.65, cleanup);
  },

  agility_fail({ ctx, destination, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan);
    const v = clamp(volume, 0.01, 1);
    // Slipping stumble + heavy impact thud
    scheduleTone(ctx, input, time, 0.16, {
      type: 'sawtooth',
      freqStart: 360,
      freqEnd: 115,
      gain: v * 0.22,
      attack: 0.005,
    });
    const tail = scheduleNoiseBurst(ctx, input, time + 0.12, 0.16, {
      pink: true,
      filterType: 'lowpass',
      freqStart: 480,
      freqEnd: 110,
      q: 1.0,
      gain: v * 0.38,
      attack: 0.004,
    });
    autoCleanupAfter(tail, cleanup);
  },

  shop_buy({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.24);
    const v = clamp(volume, 0.01, 1);
    // Tactile shopkeeper coin pouch clink (ascending gold chime)
    scheduleTone(ctx, input, time, 0.08, {
      type: 'sine',
      freqStart: 2740,
      freqEnd: 2780,
      gain: v * 0.18,
      attack: 0.002,
    });
    const tail = scheduleTone(ctx, input, time + 0.055, 0.11, {
      type: 'sine',
      freqStart: 3680,
      freqEnd: 3640,
      gain: v * 0.16,
      attack: 0.002,
    });
    autoCleanupAfter(tail, cleanup);
  },

  shop_sell({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.24);
    const v = clamp(volume, 0.01, 1);
    // Crisp merchant scale coin drop clink
    scheduleTone(ctx, input, time, 0.08, {
      type: 'sine',
      freqStart: 3420,
      freqEnd: 3360,
      gain: v * 0.17,
      attack: 0.002,
    });
    const tail = scheduleTone(ctx, input, time + 0.05, 0.1, {
      type: 'sine',
      freqStart: 2620,
      freqEnd: 2580,
      gain: v * 0.18,
      attack: 0.002,
    });
    autoCleanupAfter(tail, cleanup);
  },

  // =========================================================================
  // F2P EMOTE SOUNDS (6)
  // =========================================================================

  emote_clap({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.26);
    const v = clamp(volume, 0.01, 1);
    const claps = [0, 0.18, 0.36];
    let last: AudioBufferSourceNode | null = null;
    for (const off of claps) {
      last = scheduleNoiseBurst(ctx, input, time + off, 0.065, {
        filterType: 'bandpass',
        freqStart: 1650,
        freqEnd: 1100,
        q: 1.6,
        gain: v * 0.3,
        attack: 0.002,
      });
    }
    if (last) autoCleanupAfter(last, cleanup);
    else cleanup();
  },

  emote_laugh({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.22);
    const v = clamp(volume, 0.01, 1);
    // Cheerful medieval "Ha-ha-ha!" vocal bursts
    const bursts = [0, 0.13, 0.26];
    let last: OscillatorNode | null = null;
    for (let i = 0; i < bursts.length; i++) {
      last = scheduleTone(ctx, input, time + bursts[i], 0.085, {
        type: 'triangle',
        freqStart: 340 - i * 24,
        freqEnd: 240 - i * 18,
        gain: v * 0.22,
        attack: 0.008,
      });
    }
    if (last) autoCleanupAfter(last, cleanup);
    else cleanup();
  },

  emote_yawn({ ctx, destination, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan);
    const v = clamp(volume, 0.01, 1);
    const tail = scheduleTone(ctx, input, time, 0.48, {
      type: 'sine',
      freqStart: 420,
      freqEnd: 210,
      gain: v * 0.18,
      attack: 0.1,
    });
    autoCleanupAfter(tail, cleanup);
  },

  emote_cry({ ctx, destination, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan);
    const v = clamp(volume, 0.01, 1);
    scheduleTone(ctx, input, time, 0.18, {
      type: 'sine',
      freqStart: 540,
      freqEnd: 410,
      gain: v * 0.18,
      attack: 0.02,
    });
    const tail = scheduleTone(ctx, input, time + 0.22, 0.22, {
      type: 'sine',
      freqStart: 470,
      freqEnd: 340,
      gain: v * 0.17,
      attack: 0.02,
    });
    autoCleanupAfter(tail, cleanup);
  },

  emote_raspberry({ ctx, destination, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan);
    const v = clamp(volume, 0.01, 1);
    // Classic playful "Thbbbbt!" flutter
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(115, time);
    osc.frequency.exponentialRampToValueAtTime(72, time + 0.34);
    const lfo = ctx.createOscillator();
    lfo.type = 'square';
    lfo.frequency.setValueAtTime(28, time);
    const lfoGain = ctx.createGain();
    lfoGain.gain.setValueAtTime(34, time);
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(860, time);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(v * 0.24, time + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.36);
    osc.connect(lp);
    lp.connect(env);
    env.connect(input);
    osc.start(time);
    lfo.start(time);
    osc.stop(time + 0.38);
    lfo.stop(time + 0.38);
    autoCleanupAfter(osc, cleanup);
  },

  emote_stamp({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.24);
    const v = clamp(volume, 0.01, 1);
    scheduleTone(ctx, input, time, 0.14, {
      type: 'triangle',
      freqStart: 135,
      freqEnd: 46,
      gain: v * 0.38,
      attack: 0.003,
    });
    const tail = scheduleNoiseBurst(ctx, input, time, 0.12, {
      pink: true,
      filterType: 'lowpass',
      freqStart: 420,
      freqEnd: 120,
      q: 1.0,
      gain: v * 0.34,
      attack: 0.003,
    });
    autoCleanupAfter(tail, cleanup);
  },

  // =========================================================================
  // WAVE 4 ICONIC BONUS SPECIAL ATTACKS, BOSSES & REALMS (13)
  // =========================================================================

  spec_dds({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.34);
    const v = clamp(volume, 0.01, 1);
    // Iconic OSRS Dragon Dagger (p++) "Puncture": lightning double-slash + venomous hiss!
    const strikes = [0, 0.115];
    let last: AudioBufferSourceNode | null = null;
    for (let i = 0; i < strikes.length; i++) {
      const t = time + strikes[i];
      scheduleTone(ctx, input, t, 0.11, {
        type: 'sawtooth',
        freqStart: 1320 + i * 240,
        freqEnd: 340,
        gain: v * 0.24,
        attack: 0.003,
      });
      last = scheduleNoiseBurst(ctx, input, t, 0.12, {
        filterType: 'bandpass',
        freqStart: 3600 + i * 450,
        freqEnd: 920,
        q: 2.2,
        gain: v * 0.34,
        attack: 0.002,
      });
    }
    if (last) autoCleanupAfter(last, cleanup);
    else cleanup();
  },

  spec_whip({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.36);
    const v = clamp(volume, 0.01, 1);
    // Iconic Abyssal Whip "Energy Drain": razor whip-crack snap + descending arcane siphon!
    scheduleNoiseBurst(ctx, input, time, 0.08, {
      filterType: 'highpass',
      freqStart: 2800,
      freqEnd: 5600,
      q: 1.4,
      gain: v * 0.42,
      attack: 0.002,
    });
    const tail = scheduleTone(ctx, input, time + 0.05, 0.34, {
      type: 'sawtooth',
      freqStart: 980,
      freqEnd: 210,
      gain: v * 0.22,
      attack: 0.01,
    });
    autoCleanupAfter(tail, cleanup);
  },

  spec_gmaul({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.36);
    const v = clamp(volume, 0.01, 1);
    // Iconic Granite Maul "Quick Smash": devastating stone-crushing twin slam!
    scheduleTone(ctx, input, time, 0.22, {
      type: 'triangle',
      freqStart: 155,
      freqEnd: 38,
      gain: v * 0.48,
      attack: 0.003,
    });
    const tail = scheduleNoiseBurst(ctx, input, time, 0.22, {
      pink: true,
      filterType: 'lowpass',
      freqStart: 1450,
      freqEnd: 160,
      q: 1.2,
      gain: v * 0.48,
      attack: 0.003,
    });
    autoCleanupAfter(tail, cleanup);
  },

  spec_dbaxe({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.48);
    const v = clamp(volume, 0.01, 1);
    // Legendary Dragon Battleaxe "Raarrrrrgggggghh!" war-cry + crimson power surge!
    playPercussionHit({
      ctx,
      destination: input,
      reverbSend,
      time,
      kind: 'war_drum',
      freq: noteToFreq('D2'),
      velocity: v * 0.92,
    });
    for (const note of ['D3', 'A3', 'D4']) {
      playBrassNote({
        ctx,
        destination: input,
        reverbSend,
        time: time + 0.04,
        freq: noteToFreq(note),
        durationSec: 0.58,
        velocity: v * 0.68,
      });
    }
    scheduleTone(ctx, input, time + 0.05, 0.52, {
      type: 'sawtooth',
      freqStart: 165,
      freqEnd: 92,
      gain: v * 0.24,
      attack: 0.04,
    });
    scheduleSentinelCleanup(ctx, input, time + 0.95, cleanup);
  },

  spec_dlong({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.36);
    const v = clamp(volume, 0.01, 1);
    // Dragon Longsword "Cleave": deep metallic golden arc sweep!
    scheduleNoiseBurst(ctx, input, time, 0.22, {
      filterType: 'bandpass',
      freqStart: 2600,
      freqEnd: 480,
      q: 1.6,
      gain: v * 0.38,
      attack: 0.004,
    });
    const tail = scheduleTone(ctx, input, time, 0.24, {
      type: 'sawtooth',
      freqStart: 620,
      freqEnd: 165,
      gain: v * 0.26,
      attack: 0.005,
    });
    autoCleanupAfter(tail, cleanup);
  },

  spec_dscim({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.38);
    const v = clamp(volume, 0.01, 1);
    // Dragon Scimitar "Sever": razor curved scarlet energy slash + prayer-sever ring!
    scheduleNoiseBurst(ctx, input, time, 0.2, {
      filterType: 'bandpass',
      freqStart: 4200,
      freqEnd: 740,
      q: 2.0,
      gain: v * 0.38,
      attack: 0.003,
    });
    playChimeNote({
      ctx,
      destination: input,
      reverbSend,
      time: time + 0.04,
      freq: noteToFreq('D6'),
      durationSec: 0.3,
      velocity: v * 0.56,
    });
    scheduleSentinelCleanup(ctx, input, time + 0.65, cleanup);
  },

  spec_msb({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.3);
    const v = clamp(volume, 0.01, 1);
    // Iconic Magic Shortbow "Snapshot": rapid double-twang twin green arrow volley!
    const shots = [0, 0.12];
    let last: AudioBufferSourceNode | null = null;
    for (let i = 0; i < shots.length; i++) {
      const t = time + shots[i];
      scheduleTone(ctx, input, t, 0.1, {
        type: 'triangle',
        freqStart: 520 + i * 90,
        freqEnd: 240,
        gain: v * 0.26,
        attack: 0.003,
      });
      last = scheduleNoiseBurst(ctx, input, t, 0.11, {
        filterType: 'bandpass',
        freqStart: 3200 + i * 350,
        freqEnd: 1100,
        q: 1.8,
        gain: v * 0.28,
        attack: 0.003,
      });
    }
    if (last) autoCleanupAfter(last, cleanup);
    else cleanup();
  },

  dfs_fire({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.44);
    const v = clamp(volume, 0.01, 1);
    // Dragonfire Shield charged fiery dragon blast!
    scheduleNoiseBurst(ctx, input, time, 0.46, {
      pink: true,
      filterType: 'bandpass',
      freqStart: 420,
      freqEnd: 2800,
      q: 1.1,
      gain: v * 0.48,
      attack: 0.02,
    });
    const tail = scheduleTone(ctx, input, time, 0.4, {
      type: 'sawtooth',
      freqStart: 220,
      freqEnd: 85,
      gain: v * 0.28,
      attack: 0.015,
    });
    autoCleanupAfter(tail, cleanup);
  },

  kbd_breath({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.5);
    const v = clamp(volume, 0.01, 1);
    // King Black Dragon multi-elemental triple-headed roaring breath!
    scheduleNoiseBurst(ctx, input, time, 0.78, {
      pink: true,
      filterType: 'bandpass',
      freqStart: 260,
      freqEnd: 2450,
      q: 0.9,
      gain: v * 0.52,
      attack: 0.04,
    });
    scheduleTone(ctx, input, time, 0.72, {
      type: 'sawtooth',
      freqStart: 128,
      freqEnd: 54,
      gain: v * 0.34,
      attack: 0.04,
    });
    const tail = scheduleTone(ctx, input, time + 0.06, 0.64, {
      type: 'triangle',
      freqStart: 390,
      freqEnd: 140,
      gain: v * 0.18,
      attack: 0.03,
    });
    autoCleanupAfter(tail, cleanup);
  },

  mole_burrow({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.32);
    const v = clamp(volume, 0.01, 1);
    // Giant Mole frantic subterranean digging & dirt collapse!
    const digs = [0, 0.11, 0.22, 0.34];
    let last: AudioBufferSourceNode | null = null;
    for (let i = 0; i < digs.length; i++) {
      last = scheduleNoiseBurst(ctx, input, time + digs[i], 0.12, {
        pink: true,
        filterType: 'bandpass',
        freqStart: 880 - i * 110,
        freqEnd: 220,
        q: 1.4,
        gain: v * 0.36,
        attack: 0.008,
      });
    }
    scheduleTone(ctx, input, time + 0.18, 0.36, {
      type: 'triangle',
      freqStart: 95,
      freqEnd: 38,
      gain: v * 0.36,
      attack: 0.02,
    });
    if (last) scheduleSentinelCleanup(ctx, input, time + 0.64, cleanup);
    else cleanup();
  },

  barrows_wight({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.52);
    const v = clamp(volume, 0.01, 1);
    // Barrows Brother spectral armoured tomb-wight rise & hollow clang!
    scheduleNoiseBurst(ctx, input, time, 0.24, {
      filterType: 'bandpass',
      freqStart: 1850,
      freqEnd: 520,
      q: 2.6,
      gain: v * 0.3,
      attack: 0.01,
    });
    playOrganNote({
      ctx,
      destination: input,
      reverbSend,
      time: time + 0.04,
      freq: noteToFreq('D3'),
      durationSec: 0.65,
      velocity: v * 0.52,
    });
    playOrganNote({
      ctx,
      destination: input,
      reverbSend,
      time: time + 0.04,
      freq: noteToFreq('Eb3'),
      durationSec: 0.65,
      velocity: v * 0.42,
    });
    scheduleSentinelCleanup(ctx, input, time + 1.05, cleanup);
  },

  fairy_ring({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.56);
    const v = clamp(volume, 0.01, 1);
    // Iconic shimmering Zanaris Fairy Ring teleport chime swirl!
    const notes: ReadonlyArray<readonly [string, number]> = [
      ['A5', 0.0],
      ['C#6', 0.07],
      ['E6', 0.14],
      ['A6', 0.21],
      ['E6', 0.31],
      ['B6', 0.4],
    ];
    for (const [note, off] of notes) {
      playCelestaNote({
        ctx,
        destination: input,
        reverbSend,
        time: time + off,
        freq: noteToFreq(note),
        durationSec: 0.42,
        velocity: v * 0.78,
        pan: off > 0.2 ? 0.2 : -0.2,
      });
    }
    scheduleSentinelCleanup(ctx, input, time + 1.15, cleanup);
  },

  barrows_chest({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.54);
    const v = clamp(volume, 0.01, 1);
    // Heavy stone tomb lid slide + triumphant gothic Barrows loot chord!
    scheduleNoiseBurst(ctx, input, time, 0.34, {
      pink: true,
      filterType: 'lowpass',
      freqStart: 440,
      freqEnd: 130,
      q: 1.4,
      gain: v * 0.4,
      attack: 0.02,
    });
    playPercussionHit({
      ctx,
      destination: input,
      reverbSend,
      time: time + 0.28,
      kind: 'timpani',
      freq: noteToFreq('D2'),
      velocity: v * 0.88,
    });
    const chord = ['D4', 'A4', 'D5', 'F#5', 'A5'] as const;
    chord.forEach((n, idx) => {
      playBrassNote({
        ctx,
        destination: input,
        reverbSend,
        time: time + 0.3 + idx * 0.06,
        freq: noteToFreq(n),
        durationSec: 0.75,
        velocity: v * 0.64,
      });
      playChimeNote({
        ctx,
        destination: input,
        reverbSend,
        time: time + 0.36 + idx * 0.07,
        freq: noteToFreq(n) * 2,
        durationSec: 0.55,
        velocity: v * 0.52,
      });
    });
    scheduleSentinelCleanup(ctx, input, time + 1.75, cleanup);
  },

  // =========================================================================
  // WAVE 6 ENDGAME GODSWORDS, CLAWS, DARK BOW, JAD, GRAARDOR & SLAYER (9)
  // =========================================================================

  spec_ags({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.44);
    const v = clamp(volume, 0.01, 1);
    // Iconic Armadyl Godsword "The Judgement": soaring spin-whirl + colossal cleaving slam!
    scheduleNoiseBurst(ctx, input, time, 0.2, {
      filterType: 'bandpass',
      freqStart: 900,
      freqEnd: 4200,
      q: 2.2,
      gain: v * 0.34,
      attack: 0.025,
    });
    scheduleTone(ctx, input, time, 0.18, {
      type: 'sawtooth',
      freqStart: 360,
      freqEnd: 1180,
      gain: v * 0.2,
      attack: 0.02,
    });
    // Heavy downward judgment cleave at t + 0.19s
    scheduleTone(ctx, input, time + 0.19, 0.24, {
      type: 'triangle',
      freqStart: 220,
      freqEnd: 46,
      gain: v * 0.46,
      attack: 0.003,
    });
    scheduleNoiseBurst(ctx, input, time + 0.19, 0.24, {
      pink: true,
      filterType: 'lowpass',
      freqStart: 2800,
      freqEnd: 240,
      q: 1.1,
      gain: v * 0.44,
      attack: 0.003,
    });
    playChimeNote({
      ctx,
      destination: input,
      reverbSend,
      time: time + 0.18,
      freq: noteToFreq('A5'),
      durationSec: 0.36,
      velocity: v * 0.54,
    });
    scheduleSentinelCleanup(ctx, input, time + 0.78, cleanup);
  },

  spec_bgs({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.46);
    const v = clamp(volume, 0.01, 1);
    // Bandos Godsword "Warstrike": roaring deep Bandos brass war-call + earth-shattering slam!
    playBrassNote({
      ctx,
      destination: input,
      reverbSend,
      time,
      freq: noteToFreq('D3'),
      durationSec: 0.42,
      velocity: v * 0.72,
    });
    playPercussionHit({
      ctx,
      destination: input,
      reverbSend,
      time: time + 0.14,
      kind: 'war_drum',
      freq: noteToFreq('D2'),
      velocity: v * 0.94,
    });
    scheduleTone(ctx, input, time + 0.14, 0.28, {
      type: 'triangle',
      freqStart: 155,
      freqEnd: 34,
      gain: v * 0.5,
      attack: 0.004,
    });
    scheduleNoiseBurst(ctx, input, time + 0.14, 0.28, {
      pink: true,
      filterType: 'lowpass',
      freqStart: 1900,
      freqEnd: 140,
      q: 1.2,
      gain: v * 0.48,
      attack: 0.003,
    });
    scheduleSentinelCleanup(ctx, input, time + 0.82, cleanup);
  },

  spec_sgs({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.52);
    const v = clamp(volume, 0.01, 1);
    // Saradomin Godsword "Healing Blade": holy greatsword cleave + radiant divine celesta/chime heal!
    scheduleNoiseBurst(ctx, input, time, 0.18, {
      filterType: 'bandpass',
      freqStart: 3200,
      freqEnd: 680,
      q: 1.8,
      gain: v * 0.34,
      attack: 0.003,
    });
    const chord = ['E5', 'G#5', 'B5', 'E6'] as const;
    chord.forEach((n, idx) => {
      playCelestaNote({
        ctx,
        destination: input,
        reverbSend,
        time: time + 0.05 + idx * 0.055,
        freq: noteToFreq(n),
        durationSec: 0.46,
        velocity: v * 0.74,
        pan: (idx - 1.5) * 0.14,
      });
    });
    playChimeNote({
      ctx,
      destination: input,
      reverbSend,
      time: time + 0.16,
      freq: noteToFreq('B5'),
      durationSec: 0.5,
      velocity: v * 0.62,
    });
    scheduleSentinelCleanup(ctx, input, time + 0.92, cleanup);
  },

  spec_dclaws({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.36);
    const v = clamp(volume, 0.01, 1);
    // Iconic Dragon Claws "Slice and Dice": blistering 4-hit crimson claw flurry!
    const hits = [0.0, 0.068, 0.136, 0.205];
    let last: AudioBufferSourceNode | null = null;
    for (let i = 0; i < hits.length; i++) {
      const t = time + hits[i];
      scheduleTone(ctx, input, t, 0.08, {
        type: 'sawtooth',
        freqStart: 1220 + i * 240,
        freqEnd: 340 + i * 60,
        gain: v * (0.22 + i * 0.03),
        attack: 0.002,
      });
      last = scheduleNoiseBurst(ctx, input, t, 0.09, {
        filterType: 'bandpass',
        freqStart: 3400 + i * 520,
        freqEnd: 950,
        q: 2.3,
        gain: v * (0.3 + i * 0.04),
        attack: 0.002,
      });
    }
    if (last) autoCleanupAfter(last, cleanup);
    else cleanup();
  },

  spec_dbow({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.42);
    const v = clamp(volume, 0.01, 1);
    // Iconic Dark Bow "Descent of Darkness": deep twin-bowstring thrum + dual dragon-shadow arrows!
    const shots = [0.0, 0.13];
    let last: AudioBufferSourceNode | null = null;
    for (let i = 0; i < shots.length; i++) {
      const t = time + shots[i];
      scheduleTone(ctx, input, t, 0.24, {
        type: 'sawtooth',
        freqStart: 290 - i * 35,
        freqEnd: 92,
        gain: v * 0.28,
        attack: 0.005,
      });
      last = scheduleNoiseBurst(ctx, input, t, 0.26, {
        pink: true,
        filterType: 'bandpass',
        freqStart: 2200 + i * 320,
        freqEnd: 440,
        q: 1.7,
        gain: v * 0.34,
        attack: 0.004,
      });
    }
    if (last) autoCleanupAfter(last, cleanup);
    else cleanup();
  },

  jad_magic_warn({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.5);
    const v = clamp(volume, 0.01, 1);
    // Unmistakable TzTok-Jad MAGIC Prayer Cue: rising molten fire harmonic roar ("Pray Magic!")
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(175, time);
    osc.frequency.exponentialRampToValueAtTime(840, time + 0.52);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(480, time);
    bp.frequency.exponentialRampToValueAtTime(2200, time + 0.52);
    bp.Q.setValueAtTime(2.6, time);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(v * 0.34, time + 0.08);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.62);
    osc.connect(bp);
    bp.connect(env);
    env.connect(input);
    scheduleNoiseBurst(ctx, input, time, 0.58, {
      pink: true,
      filterType: 'bandpass',
      freqStart: 420,
      freqEnd: 2900,
      q: 1.6,
      gain: v * 0.42,
      attack: 0.05,
    });
    osc.start(time);
    osc.stop(time + 0.65);
    autoCleanupAfter(osc, cleanup);
  },

  jad_ranged_warn({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.42);
    const v = clamp(volume, 0.01, 1);
    // Unmistakable TzTok-Jad RANGED Prayer Cue: heavy seismic double-stomp ground slam ("Pray Missiles!")
    const stomps = [0.0, 0.17];
    let last: OscillatorNode | null = null;
    for (let i = 0; i < stomps.length; i++) {
      const t = time + stomps[i];
      last = scheduleTone(ctx, input, t, 0.22, {
        type: 'triangle',
        freqStart: 122 - i * 16,
        freqEnd: 32,
        gain: v * (0.46 + i * 0.06),
        attack: 0.003,
      });
      scheduleNoiseBurst(ctx, input, t, 0.2, {
        pink: true,
        filterType: 'lowpass',
        freqStart: 640,
        freqEnd: 95,
        q: 1.1,
        gain: v * 0.48,
        attack: 0.003,
      });
    }
    if (last) autoCleanupAfter(last, cleanup);
    else cleanup();
  },

  graardor_slam({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.48);
    const v = clamp(volume, 0.01, 1);
    // General Graardor Bandos War-Grunt + Colossal Ground Shockwave!
    scheduleTone(ctx, input, time, 0.34, {
      type: 'sawtooth',
      freqStart: 112,
      freqEnd: 54,
      gain: v * 0.32,
      attack: 0.02,
    });
    playPercussionHit({
      ctx,
      destination: input,
      reverbSend,
      time: time + 0.08,
      kind: 'war_drum',
      freq: noteToFreq('C2'),
      velocity: v * 0.95,
    });
    const tail = scheduleNoiseBurst(ctx, input, time + 0.08, 0.34, {
      pink: true,
      filterType: 'lowpass',
      freqStart: 1100,
      freqEnd: 110,
      q: 1.1,
      gain: v * 0.5,
      attack: 0.004,
    });
    autoCleanupAfter(tail, cleanup);
  },

  slayer_task_complete({ ctx, destination, reverbSend, time, volume, pan }) {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.5);
    const v = clamp(volume, 0.01, 1);
    // Triumphant Slayer Task Completed brass, chimes, celesta & timpani fanfare!
    playPercussionHit({
      ctx,
      destination: input,
      reverbSend,
      time,
      kind: 'timpani',
      freq: noteToFreq('E2'),
      velocity: v * 0.82,
    });
    const notes: ReadonlyArray<readonly [string, number, number]> = [
      ['E4', 0.0, 0.16],
      ['B4', 0.14, 0.16],
      ['E5', 0.28, 0.22],
      ['G#5', 0.5, 0.2],
      ['B5', 0.7, 0.24],
      ['E6', 0.96, 0.72],
    ];
    for (const [note, off, dur] of notes) {
      playBrassNote({
        ctx,
        destination: input,
        reverbSend,
        time: time + off,
        freq: noteToFreq(note),
        durationSec: dur,
        velocity: v * 0.86,
      });
      playCelestaNote({
        ctx,
        destination: input,
        reverbSend,
        time: time + off + 0.02,
        freq: noteToFreq(note),
        durationSec: dur + 0.18,
        velocity: v * 0.62,
      });
    }
    for (const [bellNote, off] of [
      ['E5', 0.28],
      ['B5', 0.7],
      ['E6', 0.96],
      ['G#6', 1.08],
      ['B6', 1.2],
    ] as const) {
      playChimeNote({
        ctx,
        destination: input,
        reverbSend,
        time: time + off,
        freq: noteToFreq(bellNote),
        durationSec: 0.52,
        velocity: v * 0.66,
      });
    }
    playPercussionHit({
      ctx,
      destination: input,
      reverbSend,
      time: time + 0.96,
      kind: 'timpani',
      freq: noteToFreq('E2'),
      velocity: v * 0.94,
    });
    scheduleSentinelCleanup(ctx, input, time + 2.0, cleanup);
  },
};

/** Synthesize a single OSRS procedural SFX at the given AudioContext timestamp. */
export function synthesizeSfx(name: SfxName, params: SfxSynthParams): void {
  const synth = SFX_SYNTHS[name];
  if (synth) {
    synth(params);
  }
}
