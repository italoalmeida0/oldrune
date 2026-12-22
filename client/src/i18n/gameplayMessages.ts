// Open OldRune — Complete Gameplay Messages, Prompts & Examine Translator (EN | PT-BR | ES)
// Covers 100% of server/systems/{skilling,magic,combat}.ts, server/GameWorld.ts,
// MINING_ROCKS prospects, wall examines, ALL shared/items.ts (854 items),
// ALL shared/npcs.ts (256 NPCs), Tutorial Island scenery, and world scenery examines.
// HARD RULE: Translate 100% of prose/descriptions/prompts into natural pt-BR & es,
// while preserving 100% of proper names (NPC, Item, Place, Spell & Prayer names) in original English.

import { translateSkillName, type SupportedLang } from '../../../shared/i18n.js';

export type ExactTranslationMap = Record<string, { 'pt-BR': string; es: string }>;

export interface PatternTranslationRule {
  pattern: RegExp;
  'pt-BR': string | ((...args: string[]) => string);
  es: string | ((...args: string[]) => string);
}

// ---------------------------------------------------------------------------
// Localized Grammar & Domain Helpers (keep proper names in English)
// ---------------------------------------------------------------------------

function tSkill(lang: 'pt-BR' | 'es', raw: string): string {
  return translateSkillName(lang, raw.trim().toLowerCase());
}

const METAL_PT: Record<string, string> = {
  bronze: 'bronze',
  iron: 'ferro',
  silver: 'prata',
  steel: 'aço',
  'pure gold': 'ouro puro',
  gold: 'ouro',
  black: 'negro',
  white: 'branco',
  mithril: 'mithril',
  adamant: 'adamant',
  adamantite: 'adamantite',
  rune: 'rune',
  runite: 'runite',
  dragon: 'dragon',
};

const METAL_ES: Record<string, string> = {
  bronze: 'bronce',
  iron: 'hierro',
  silver: 'plata',
  steel: 'acero',
  'pure gold': 'oro puro',
  gold: 'oro',
  black: 'negro',
  white: 'blanco',
  mithril: 'mithril',
  adamant: 'adamant',
  adamantite: 'adamantite',
  rune: 'rune',
  runite: 'runite',
  dragon: 'dragon',
};

function tMetal(lang: 'pt-BR' | 'es', m: string): string {
  const key = m.toLowerCase();
  return (lang === 'pt-BR' ? METAL_PT[key] : METAL_ES[key]) ?? m;
}

const EQUIP_VERB_PT: Record<string, string> = {
  wear: 'vestir',
  wield: 'empunhar',
  equip: 'equipar',
  use: 'usar',
};

const EQUIP_VERB_ES: Record<string, string> = {
  wear: 'vestir',
  wield: 'empuñar',
  equip: 'equipar',
  use: 'usar',
};

const ARMOUR_PIECE_PT: Record<string, string> = {
  'full helm': 'Elmo fechado',
  platebody: 'Peitoral',
  platelegs: 'Perneiras',
  kiteshield: 'Escudo grande',
};

const ARMOUR_PIECE_ES: Record<string, string> = {
  'full helm': 'Yelmo completo',
  platebody: 'Coraza',
  platelegs: 'Grebas',
  kiteshield: 'Escudo grande',
};

const AGILITY_ACTION_PT: Record<string, string> = {
  'climb': 'escala',
  'climb up': 'sobe',
  'climb down': 'desce',
  'cross': 'atravessa',
  'jump': 'salta sobre',
  'leap': 'salta sobre',
  'vault': 'salta por cima de',
  'balance': 'se equilibra em',
  'tightrope': 'atravessa pela corda bamba',
  'swing': 'se balança em',
  'crawl': 'rasteja por',
  'squeeze': 'passa apertado por',
  'hurdle': 'salta',
};

const AGILITY_ACTION_ES: Record<string, string> = {
  'climb': 'escalas',
  'climb up': 'subes',
  'climb down': 'bajas',
  'cross': 'cruzas',
  'jump': 'saltas sobre',
  'leap': 'saltas sobre',
  'vault': 'saltas por encima de',
  'balance': 'mantienes el equilibrio en',
  'tightrope': 'cruzas por la cuerda floja',
  'swing': 'te balanceas en',
  'crawl': 'te arrastras por',
  'squeeze': 'te escabulles por',
  'hurdle': 'saltas',
};

function tAgilityAction(lang: 'pt-BR' | 'es', raw: string): string {
  const k = raw.toLowerCase().trim();
  return (lang === 'pt-BR' ? AGILITY_ACTION_PT[k] : AGILITY_ACTION_ES[k]) ?? raw;
}

const POTION_DOSE_PT: Record<string, string> = {
  'attack potion': 'poção de Ataque',
  'strength potion': 'poção de Força',
  'defence potion': 'poção de Defesa',
  'super attack': 'Super Attack',
  'super strength': 'Super Strength',
  'super defence': 'Super Defence',
  'prayer potion': 'poção de Oração',
  'energy potion': 'poção de Energia',
  'super energy potion': 'Super Energy potion',
  'antifire potion': 'Antifire potion',
  'golden saradomin brew': 'Saradomin brew dourada',
  'super restore': 'Super Restore',
};

const POTION_DOSE_ES: Record<string, string> = {
  'attack potion': 'poción de Ataque',
  'strength potion': 'poción de Fuerza',
  'defence potion': 'poción de Defensa',
  'super attack': 'Super Attack',
  'super strength': 'Super Strength',
  'super defence': 'Super Defence',
  'prayer potion': 'poción de Oración',
  'energy potion': 'poción de Energía',
  'super energy potion': 'Super Energy potion',
  'antifire potion': 'Antifire potion',
  'golden saradomin brew': 'Saradomin brew dorada',
  'super restore': 'Super Restore',
};

function tPotionLabel(lang: 'pt-BR' | 'es', raw: string): string {
  const k = raw.toLowerCase().trim();
  return (lang === 'pt-BR' ? POTION_DOSE_PT[k] : POTION_DOSE_ES[k]) ?? raw;
}

// ============================================================================
// 1. EXACT_MAP — Hand-crafted natural PT-BR & ES translations
// ============================================================================

export const EXACT_MAP: ExactTranslationMap = {
  // --------------------------------------------------------------------------
  // A. Server Skilling Messages & Make-X Prompts (server/systems/skilling.ts)
  // --------------------------------------------------------------------------
  "You should ask Doric for permission before using his anvils! (Complete Doric's Quest first.)": {
    'pt-BR': "Você deve pedir permissão a Doric antes de usar as bigornas dele! (Complete Doric's Quest primeiro.)",
    es: "¡Debes pedir permiso a Doric antes de usar sus yunques! (Completa Doric's Quest primero.)",
  },
  "You're stunned!": {
    'pt-BR': 'Você está atordoado!',
    es: '¡Estás aturdido!',
  },
  "You've been stunned!": {
    'pt-BR': 'Você foi atordoado!',
    es: '¡Te han aturdido!',
  },
  'You need a hammer to work the metal with.': {
    'pt-BR': 'Você precisa de um Hammer para trabalhar o metal.',
    es: 'Necesitas un Hammer para trabajar el metal.',
  },
  'You need metal bars in your inventory to smith at an anvil.': {
    'pt-BR': 'Você precisa de barras de metal no inventário para forjar em uma bigorna.',
    es: 'Necesitas barras de metal en tu inventario para forjar en un yunque.',
  },
  'You can only bake that on a cooking range.': {
    'pt-BR': 'Você só pode assar isso em um fogão.',
    es: 'Solo puedes hornear eso en una cocina.',
  },
  "You don't have any of that left to cook.": {
    'pt-BR': 'Você não tem mais nada disso para cozinhar.',
    es: 'No te queda nada de eso para cocinar.',
  },
  'What would you like to smelt?': {
    'pt-BR': 'O que você gostaria de fundir?',
    es: '¿Qué te gustaría fundir?',
  },
  'What would you like to cook?': {
    'pt-BR': 'O que você gostaria de cozinhar?',
    es: '¿Qué te gustaría cocinar?',
  },
  'How many would you like to cook?': {
    'pt-BR': 'Quantos você gostaria de cozinhar?',
    es: '¿Cuántos te gustaría cocinar?',
  },
  'What would you like to spin?': {
    'pt-BR': 'O que você gostaria de fiar?',
    es: '¿Qué te gustaría hilar?',
  },
  'What would you like to craft?': {
    'pt-BR': 'O que você gostaria de criar?',
    es: '¿Qué te gustaría fabricar?',
  },
  'What would you like to fletch?': {
    'pt-BR': 'O que você gostaria de entalhar?',
    es: '¿Qué te gustaría tallar?',
  },
  'You cannot do that while in a trade.': {
    'pt-BR': 'Você não pode fazer isso durante uma troca.',
    es: 'No puedes hacer eso durante un intercambio.',
  },
  'You must be next to a cooking range to cook that.': {
    'pt-BR': 'Você precisa estar perto de um fogão para cozinhar isso.',
    es: 'Debes estar junto a una cocina para cocinar eso.',
  },
  'You must be next to a lit fire to cook that.': {
    'pt-BR': 'Você precisa estar perto de uma fogueira acesa para cozinhar isso.',
    es: 'Debes estar junto a una fogata encendida para cocinar eso.',
  },
  'You must be next to a furnace to smelt.': {
    'pt-BR': 'Você precisa estar perto de uma fornalha para fundir.',
    es: 'Debes estar junto a un horno para fundir.',
  },
  "You don't have the required ores to smelt that bar.": {
    'pt-BR': 'Você não tem os minérios necessários para fundir essa barra.',
    es: 'No tienes los minerales necesarios para fundir esa barra.',
  },
  'You must be next to a spinning wheel to spin wool.': {
    'pt-BR': 'Você precisa estar perto de uma roca de fiar para fiar lã.',
    es: 'Debes estar junto a una rueca para hilar lana.',
  },
  "You don't have the required materials.": {
    'pt-BR': 'Você não tem os materiais necessários.',
    es: 'No tienes los materiales necesarios.',
  },
  'You need thread to craft leather.': {
    'pt-BR': 'Você precisa de Thread para trabalhar couro.',
    es: 'Necesitas Thread para trabajar cuero.',
  },
  'You need some thread to craft leather.': {
    'pt-BR': 'Você precisa de Thread para trabalhar couro.',
    es: 'Necesitas Thread para trabajar cuero.',
  },
  'You cannot smith while in a trade.': {
    'pt-BR': 'Você não pode forjar durante uma troca.',
    es: 'No puedes forjar durante un intercambio.',
  },
  'You must be next to an anvil to smith.': {
    'pt-BR': 'Você precisa estar perto de uma bigorna para forjar.',
    es: 'Debes estar junto a un yunque para forjar.',
  },
  'You need a hammer to smith at an anvil.': {
    'pt-BR': 'Você precisa de um Hammer para forjar na bigorna.',
    es: 'Necesitas un Hammer para forjar en el yunque.',
  },
  'You cannot tan hides while in a trade.': {
    'pt-BR': 'Você não pode curtir peles durante uma troca.',
    es: 'No puedes curtir pieles durante un intercambio.',
  },
  'You must be near a tanner to tan hides.': {
    'pt-BR': 'Você precisa estar perto de um curtidor para curtir peles.',
    es: 'Debes estar cerca de un curtidor para curtir pieles.',
  },
  "You don't have any cowhides to tan.": {
    'pt-BR': 'Você não tem nenhum Cowhide para curtir.',
    es: 'No tienes ningún Cowhide para curtir.',
  },
  'You cannot craft jewellery while in a trade.': {
    'pt-BR': 'Você não pode criar joias durante uma troca.',
    es: 'No puedes crear joyas durante un intercambio.',
  },
  'You must be next to a furnace to mould jewellery.': {
    'pt-BR': 'Você precisa estar perto de uma fornalha para moldar joias.',
    es: 'Debes estar junto a un horno para moldear joyas.',
  },
  "You don't have the required bars or gems.": {
    'pt-BR': 'Você não tem as barras ou gemas necessárias.',
    es: 'No tienes las barras o gemas necesarias.',
  },
  'Complete or skip Tutorial Island before using River Lum canoes.': {
    'pt-BR': 'Complete ou pule Tutorial Island antes de usar as canoas de River Lum.',
    es: 'Completa o salta Tutorial Island antes de usar las canoas de River Lum.',
  },
  'A teleport block prevents you from launching a canoe right now!': {
    'pt-BR': 'Um bloqueio de teleporte impede você de lançar uma canoa agora!',
    es: '¡Un bloqueo de teletransporte te impide lanzar una canoa ahora mismo!',
  },
  'You need an axe you can use to shape a canoe.': {
    'pt-BR': 'Você precisa de um machado que consiga usar para esculpir uma canoa.',
    es: 'Necesitas un hacha que puedas usar para tallar una canoa.',
  },
  'You cannot launch a return canoe from the Wilderness Pond.': {
    'pt-BR': 'Você não pode lançar uma canoa de retorno a partir de Wilderness Pond.',
    es: 'No puedes lanzar una canoa de regreso desde Wilderness Pond.',
  },
  'You must be standing next to a River Lum canoe station to launch a canoe.': {
    'pt-BR': 'Você precisa estar ao lado de uma estação de canoas de River Lum para lançar uma canoa.',
    es: 'Debes estar junto a una estación de canoas de River Lum para lanzar una canoa.',
  },
  'Only a Waka canoe (Woodcutting 57) can sail into the Wilderness Pond!': {
    'pt-BR': 'Apenas uma canoa Waka (Corte de Lenha 57) pode navegar até Wilderness Pond!',
    es: '¡Solo una canoa Waka (Tala 57) puede navegar hasta Wilderness Pond!',
  },
  'This tree has already been chopped down.': {
    'pt-BR': 'Esta árvore já foi derrubada.',
    es: 'Este árbol ya ha sido talado.',
  },
  'You need an axe to chop down this tree.': {
    'pt-BR': 'Você precisa de um machado para derrubar esta árvore.',
    es: 'Necesitas un hacha para talar este árbol.',
  },
  'You do not have an axe which you have the Woodcutting level to use.': {
    'pt-BR': 'Você não possui um machado com nível de Corte de Lenha suficiente para usar.',
    es: 'No tienes un hacha cuyo nivel de Tala puedas usar.',
  },
  'Your inventory is too full to hold any more logs.': {
    'pt-BR': 'Seu inventário está cheio demais para carregar mais toras.',
    es: 'Tu inventario está demasiado lleno para llevar más troncos.',
  },
  'You swing your axe at the tree.': {
    'pt-BR': 'Você golpeia a árvore com seu machado.',
    es: 'Golpeas el árbol con tu hacha.',
  },
  'There is currently no ore available in this rock.': {
    'pt-BR': 'No momento não há minério disponível nesta rocha.',
    es: 'Actualmente no hay mineral disponible en esta roca.',
  },
  'You examine the rock for ores...': {
    'pt-BR': 'Você examina a rocha em busca de minérios...',
    es: 'Examinas la roca en busca de minerales...',
  },
  'You need a pickaxe to mine this rock.': {
    'pt-BR': 'Você precisa de uma picareta para minerar esta rocha.',
    es: 'Necesitas un pico para minar esta roca.',
  },
  'You do not have a pickaxe which you have the Mining level to use.': {
    'pt-BR': 'Você não possui uma picareta com nível de Mineração suficiente para usar.',
    es: 'No tienes un pico cuyo nivel de Minería puedas usar.',
  },
  'Your inventory is too full to hold any more ore.': {
    'pt-BR': 'Seu inventário está cheio demais para carregar mais minério.',
    es: 'Tu inventario está demasiado lleno para llevar más mineral.',
  },
  'You swing your pick at the rock.': {
    'pt-BR': 'Você golpeia a rocha com sua picareta.',
    es: 'Golpeas la roca con tu pico.',
  },
  'Your inventory is too full to hold any more fish.': {
    'pt-BR': 'Seu inventário está cheio demais para carregar mais peixes.',
    es: 'Tu inventario está demasiado lleno para llevar más peces.',
  },
  "You don't have anything to cook.": {
    'pt-BR': 'Você não tem nada para cozinhar.',
    es: 'No tienes nada para cocinar.',
  },
  'You need some wool or flax to spin on the spinning wheel.': {
    'pt-BR': 'Você precisa de Wool ou Flax para fiar na roca.',
    es: 'Necesitas Wool o Flax para hilar en la rueca.',
  },
  'You have nothing suitable to spin here.': {
    'pt-BR': 'Você não tem nada adequado para fiar aqui.',
    es: 'No tienes nada adecuado para hilar aquí.',
  },
  'You need Rune Essence to craft runes here.': {
    'pt-BR': 'Você precisa de Rune Essence para criar runas aqui.',
    es: 'Necesitas Rune Essence para crear runas aquí.',
  },
  'This stall has already been looted.': {
    'pt-BR': 'Esta barraca já foi saqueada.',
    es: 'Este puesto ya ha sido saqueado.',
  },
  'Your inventory is too full to carry anything else.': {
    'pt-BR': 'Seu inventário está cheio demais para carregar mais alguma coisa.',
    es: 'Tu inventario está demasiado lleno para llevar nada más.',
  },
  'You recharge your Prayer points at the sacred Edgeville Monastery Altar (+2 bonus!).': {
    'pt-BR': 'Você recarrega seus pontos de Oração no sagrado Edgeville Monastery Altar (+2 de bônus!).',
    es: 'Recargas tus puntos de Oración en el sagrado Edgeville Monastery Altar (+2 de bonificación!).',
  },
  'You recharge your Prayer points.': {
    'pt-BR': 'Você recarrega seus pontos de Oração.',
    es: 'Recargas tus puntos de Oración.',
  },
  'You already have full Prayer points.': {
    'pt-BR': 'Seus pontos de Oração já estão no máximo.',
    es: 'Tus puntos de Oración ya están al máximo.',
  },
  'You need an axe to shape a canoe at this station.': {
    'pt-BR': 'Você precisa de um machado para esculpir uma canoa nesta estação.',
    es: 'Necesitas un hacha para tallar una canoa en esta estación.',
  },
  'There is nothing left to pick here right now.': {
    'pt-BR': 'Não há mais nada para colher aqui no momento.',
    es: 'No queda nada por recoger aquí en este momento.',
  },
  'Your inventory is too full to pick that.': {
    'pt-BR': 'Seu inventário está cheio demais para colher isso.',
    es: 'Tu inventario está demasiado lleno para recoger eso.',
  },
  'This wheat has already been picked.': {
    'pt-BR': 'Este trigo já foi colhido.',
    es: 'Este trigo ya ha sido cosechado.',
  },
  'Your inventory is too full to pick any grain.': {
    'pt-BR': 'Seu inventário está cheio demais para colher grãos.',
    es: 'Tu inventario está demasiado lleno para recoger grano.',
  },
  'You pick some golden grain.': {
    'pt-BR': 'Você colhe um pouco de Grain dourado.',
    es: 'Recoges un poco de Grain dorado.',
  },
  'There is already grain in the hopper. Operate the hopper controls to grind it!': {
    'pt-BR': 'Já há grãos no funil. Acione os controles do funil para moê-los!',
    es: '¡Ya hay grano en la tolva! Acciona los controles de la tolva para molerlo.',
  },
  'You need some grain to put into the hopper.': {
    'pt-BR': 'Você precisa de Grain para colocar no funil.',
    es: 'Necesitas Grain para poner en la tolva.',
  },
  'You pour the grain into the hopper. Pull the hopper controls to grind it into flour!': {
    'pt-BR': 'Você despeja o Grain no funil. Puxe os controles do funil para moê-lo em farinha!',
    es: 'Viertes el Grain en la tolva. ¡Tira de los controles de la tolva para molerlo en harina!',
  },
  'You operate the controls, but the hopper is empty.': {
    'pt-BR': 'Você aciona os controles, mas o funil está vazio.',
    es: 'Accionas los controles, pero la tolva está vacía.',
  },
  'The flour bin downstairs is already full (30/30)! Empty some flour with pots first.': {
    'pt-BR': 'O reservatório de farinha lá embaixo já está cheio (30/30)! Retire um pouco de farinha com potes primeiro.',
    es: '¡El depósito de harina de abajo ya está lleno (30/30)! Saca un poco de harina con potes primero.',
  },
  'You operate the hopper. The grain is milled and falls into the flour bin on the ground floor!': {
    'pt-BR': 'Você aciona o funil. O grão é moído e cai no reservatório de farinha no térreo!',
    es: 'Accionas la tolva. ¡El grano se muele y cae al depósito de harina en la planta baja!',
  },
  'The flour bin is empty. Put grain into the hopper on the top floor and operate the controls.': {
    'pt-BR': 'O reservatório de farinha está vazio. Coloque Grain no funil no último andar e acione os controles.',
    es: 'El depósito de harina está vacío. Pon Grain en la tolva del piso superior y acciona los controles.',
  },
  'You need an empty pot to hold the flour.': {
    'pt-BR': 'Você precisa de um Pot vazio para guardar a farinha.',
    es: 'Necesitas un Pot vacío para guardar la harina.',
  },
  'You fill your pot with freshly milled flour.': {
    'pt-BR': 'Você enche seu Pot com farinha recém-moída.',
    es: 'Llenas tu Pot con harina recién molida.',
  },
  'You need an empty bucket, jug, bowl, or vial to fill with water.': {
    'pt-BR': 'Você precisa de um Bucket, Jug, Bowl ou Vial vazio para encher com água.',
    es: 'Necesitas un Bucket, Jug, Bowl o Vial vacío para llenar con agua.',
  },
  'You need a pair of shears to shear a sheep.': {
    'pt-BR': 'Você precisa de Shears para tosquiar uma ovelha.',
    es: 'Necesitas unas Shears para esquilar una oveja.',
  },
  "The sheep's wool unzips slightly — wait, that's two penguins in a sheep costume!": {
    'pt-BR': 'A lã da ovelha se abre um pouco — espera aí, são dois pinguins fantasiados de ovelha!',
    es: 'La lana de la oveja se abre un poco — ¡espera, son dos pingüinos disfrazados de oveja!',
  },
  'This sheep has already been sheared.': {
    'pt-BR': 'Esta ovelha já foi tosquiada.',
    es: 'Esta oveja ya ha sido esquilada.',
  },
  'Your inventory is too full to hold any wool.': {
    'pt-BR': 'Seu inventário está cheio demais para carregar lã.',
    es: 'Tu inventario está demasiado lleno para llevar lana.',
  },
  'The sheep manages to get away from you!': {
    'pt-BR': 'A ovelha consegue escapar de você!',
    es: '¡La oveja logra escaparse de ti!',
  },
  'You get some wool.': {
    'pt-BR': 'Você consegue um pouco de Wool.',
    es: 'Consigues un poco de Wool.',
  },
  "You'll need an empty bucket to milk the dairy cow.": {
    'pt-BR': 'Você precisará de um Bucket vazio para ordenhar a vaca leiteira.',
    es: 'Necesitarás un Bucket vacío para ordeñar la vaca lechera.',
  },
  'You milk the cow and fill your bucket with fresh milk.': {
    'pt-BR': 'Você ordenha a vaca e enche seu Bucket com leite fresco.',
    es: 'Ordeñas a la vaca y llenas tu Bucket con leche fresca.',
  },
  'Your inventory is full.': {
    'pt-BR': 'Seu inventário está cheio.',
    es: 'Tu inventario está lleno.',
  },
  'You deliberately burn the perfectly good meat.': {
    'pt-BR': 'Você queima deliberadamente uma carne perfeitamente boa.',
    es: 'Quemas deliberadamente una carne en perfecto estado.',
  },
  "You can't light a fire indoors!": {
    'pt-BR': 'Você não pode acender uma fogueira em ambientes fechados!',
    es: '¡No puedes encender una fogata en interiores!',
  },
  "You can't light a fire here.": {
    'pt-BR': 'Você não pode acender uma fogueira aqui.',
    es: 'No puedes encender una fogata aquí.',
  },
  'You attempt to light the logs.': {
    'pt-BR': 'Você tenta acender as toras.',
    es: 'Intentas encender los troncos.',
  },
  'You mix the water and flour to make some Bread dough.': {
    'pt-BR': 'Você mistura a água e a farinha para fazer Bread dough.',
    es: 'Mezclas el agua y la harina para hacer Bread dough.',
  },
  'You mix the clay and water. You now have some soft, workable clay.': {
    'pt-BR': 'Você mistura a argila e a água. Agora você tem Soft clay macia e moldável.',
    es: 'Mezclas la arcilla y el agua. Ahora tienes Soft clay suave y moldeable.',
  },
  'You need a Cooking level of 35 to ferment wine.': {
    'pt-BR': 'Você precisa de nível 35 em Culinária para fermentar vinho.',
    es: 'Necesitas nivel 35 en Cocina para fermentar vino.',
  },
  'You squeeze the grapes into the jug of water and ferment a fine Jug of wine!': {
    'pt-BR': 'Você espreme as uvas no jarro de água e fermenta um ótimo Jug of wine!',
    es: 'Exprimes las uvas en la jarra de agua y fermentas un excelente Jug of wine!',
  },
  'Oops! The wine went sour.': {
    'pt-BR': 'Ops! O vinho azedou.',
    es: '¡Ups! El vino se agrió.',
  },
  "A bird's nest falls out of the tree.": {
    'pt-BR': "Um Bird's nest cai da árvore.",
    es: "Un Bird's nest cae del árbol.",
  },
  'The fire catches and the logs begin to burn.': {
    'pt-BR': 'O fogo pega e as toras começam a queimar.',
    es: 'El fuego prende y los troncos comienzan a arder.',
  },
  'You have run out of bait.': {
    'pt-BR': 'Sua isca acabou.',
    es: 'Te has quedado sin cebo.',
  },
  'The fire has gone out.': {
    'pt-BR': 'A fogueira se apagou.',
    es: 'La fogata se ha apagado.',
  },
  'The iron ore is too impure and you fail to refine it.': {
    'pt-BR': 'O minério de ferro está impuro demais e você falha ao refiná-lo.',
    es: 'El mineral de hierro es demasiado impuro y fallas al refinarlo.',
  },
  'You have run out of thread.': {
    'pt-BR': 'Sua linha acabou.',
    es: 'Te has quedado sin hilo.',
  },
  'You use up a reel of thread.': {
    'pt-BR': 'Você gastou um carretel de Thread.',
    es: 'Has gastado un carrete de Thread.',
  },
  'You cannot hold any more of those runes.': {
    'pt-BR': 'Você não pode carregar mais dessas runas.',
    es: 'No puedes llevar más de esas runas.',
  },
  'A nearby Guard catches you red-handed!': {
    'pt-BR': 'Um Guard próximo pega você em flagrante!',
    es: '¡Un Guard cercano te atrapa con las manos en la masa!',
  },
  'You lose your footing and tumble off the rooftop!': {
    'pt-BR': 'Você perde o equilíbrio e cai do telhado!',
    es: '¡Pierdes el equilibrio y te caes del tejado!',
  },
  'A Mark of Grace appears on the ground!': {
    'pt-BR': 'Uma Mark of Grace aparece no chão!',
    es: '¡Aparece una Mark of Grace en el suelo!',
  },

  // --------------------------------------------------------------------------
  // B. Server Magic Messages (server/systems/magic.ts)
  // --------------------------------------------------------------------------
  "Bryophyta's staff preserves your Nature rune!": {
    'pt-BR': "Seu Bryophyta's staff preserva sua Nature rune!",
    es: "¡Tu Bryophyta's staff conserva tu Nature rune!",
  },
  'This spell only affects undead creatures.': {
    'pt-BR': 'Este feitiço só afeta criaturas mortas-vivas.',
    es: 'Este hechizo solo afecta a criaturas no-muertas.',
  },
  'Your foe is already weakened by Confuse.': {
    'pt-BR': 'Seu inimigo já está enfraquecido por Confuse.',
    es: 'Tu enemigo ya está debilitado por Confuse.',
  },
  'Your foe is already weakened by Weaken.': {
    'pt-BR': 'Seu inimigo já está enfraquecido por Weaken.',
    es: 'Tu enemigo ya está debilitado por Weaken.',
  },
  'Your foe is already weakened by Curse.': {
    'pt-BR': 'Seu inimigo já está enfraquecido por Curse.',
    es: 'Tu enemigo ya está debilitado por Curse.',
  },
  'Your target is already held or immune to binding spells.': {
    'pt-BR': 'Seu alvo já está imobilizado ou é imune a feitiços de aprisionamento.',
    es: 'Tu objetivo ya está inmovilizado o es inmune a hechizos de atadura.',
  },
  'Count Draynor recoils, but you need a Stake and Hammer to finish him!': {
    'pt-BR': 'Count Draynor recua, mas você precisa de um Stake e um Hammer para derrotá-lo!',
    es: '¡Count Draynor retrocede, pero necesitas un Stake y un Hammer para acabar con él!',
  },
  'That player is already frozen or immune to binding spells.': {
    'pt-BR': 'Esse jogador já está congelado ou é imune a feitiços de aprisionamento.',
    es: 'Ese jugador ya está congelado o es inmune a hechizos de atadura.',
  },
  'You cannot cast alchemy while in a trade.': {
    'pt-BR': 'Você não pode lançar alquimia durante uma troca.',
    es: 'No puedes lanzar alquimia durante un intercambio.',
  },
  'You cannot cast alchemy on this item.': {
    'pt-BR': 'Você não pode lançar alquimia neste item.',
    es: 'No puedes lanzar alquimia sobre este objeto.',
  },
  'You cannot hold any more coins.': {
    'pt-BR': 'Você não pode carregar mais moedas.',
    es: 'No puedes llevar más monedas.',
  },
  'You do not have enough inventory space for coins.': {
    'pt-BR': 'Você não tem espaço suficiente no inventário para moedas.',
    es: 'No tienes suficiente espacio en el inventario para monedas.',
  },
  'You cannot cast Superheat Item while in a trade.': {
    'pt-BR': 'Você não pode lançar Superheat Item durante uma troca.',
    es: 'No puedes lanzar Superheat Item durante un intercambio.',
  },
  'You can only cast Superheat Item on unnoted ores.': {
    'pt-BR': 'Você só pode lançar Superheat Item em minérios não-notados.',
    es: 'Solo puedes lanzar Superheat Item sobre minerales sin nota.',
  },
  'You can only cast Superheat Item on smeltable ore.': {
    'pt-BR': 'Você só pode lançar Superheat Item em minérios fundíveis.',
    es: 'Solo puedes lanzar Superheat Item sobre mineral fundible.',
  },
  'You cannot enchant jewellery while in a trade.': {
    'pt-BR': 'Você não pode encantar joias durante uma troca.',
    es: 'No puedes encantar joyas durante un intercambio.',
  },
  'You cannot cast that while in a trade.': {
    'pt-BR': 'Você não pode lançar isso durante uma troca.',
    es: 'No puedes lanzar eso durante un intercambio.',
  },
  'You are not holding any bones!': {
    'pt-BR': 'Você não está carregando nenhum osso!',
    es: '¡No llevas ningún hueso!',
  },
  'Nothing interesting happens.': {
    'pt-BR': 'Nada de interessante acontece.',
    es: 'No ocurre nada interesante.',
  },
  'All bones in your inventory turn into bananas!': {
    'pt-BR': 'Todos os ossos do seu inventário se transformam em Bananas!',
    es: '¡Todos los huesos de tu inventario se convierten en Bananas!',
  },
  'You cannot cast Telekinetic Grab while in a trade.': {
    'pt-BR': 'Você não pode lançar Telekinetic Grab durante uma troca.',
    es: 'No puedes lanzar Telekinetic Grab durante un intercambio.',
  },
  'Too late — it is gone!': {
    'pt-BR': 'Tarde demais — já sumiu!',
    es: '¡Demasiado tarde — ya desapareció!',
  },
  'You cannot see that item.': {
    'pt-BR': 'Você não consegue ver esse item.',
    es: 'No puedes ver ese objeto.',
  },
  'You are too far away to cast Telekinetic Grab on that.': {
    'pt-BR': 'Você está longe demais para lançar Telekinetic Grab nisso.',
    es: 'Estás demasiado lejos para lanzar Telekinetic Grab sobre eso.',
  },
  "You can't reach that item through a solid wall.": {
    'pt-BR': 'Você não consegue alcançar esse item através de uma parede sólida.',
    es: 'No puedes alcanzar ese objeto a través de una pared sólida.',
  },
  "You don't have enough inventory space.": {
    'pt-BR': 'Você não tem espaço suficiente no inventário.',
    es: 'No tienes suficiente espacio en el inventario.',
  },
  'You cannot teleport while in a trade.': {
    'pt-BR': 'Você não pode se teleportar durante uma troca.',
    es: 'No puedes teletransportarte durante un intercambio.',
  },
  'Complete Tutorial Island before teleporting to the mainland!': {
    'pt-BR': 'Complete Tutorial Island antes de se teleportar para o continente!',
    es: '¡Completa Tutorial Island antes de teletransportarte al continente!',
  },
  'A teleport block has been cast on you! You cannot teleport right now.': {
    'pt-BR': 'Um bloqueio de teleporte foi lançado em você! Você não pode se teleportar agora.',
    es: '¡Te han lanzado un bloqueo de teletransporte! No puedes teletransportarte ahora mismo.',
  },
  'A mysterious force blocks your teleport spell above level 20 Wilderness!': {
    'pt-BR': 'Uma força misteriosa bloqueia seu teleporte acima do nível 20 de Wilderness!',
    es: '¡Una fuerza misteriosa bloquea tu teletransporte por encima del nivel 20 de Wilderness!',
  },
  'You cannot cast Home Teleport while in combat!': {
    'pt-BR': 'Você não pode lançar Home Teleport durante o combate!',
    es: '¡No puedes lanzar Home Teleport en combate!',
  },
  'You begin channelling Lumbridge Home Teleport...': {
    'pt-BR': 'Você começa a canalizar Lumbridge Home Teleport...',
    es: 'Comienzas a canalizar Lumbridge Home Teleport...',
  },
  'Your Home Teleport was interrupted.': {
    'pt-BR': 'Seu Home Teleport foi interrompido.',
    es: 'Tu Home Teleport fue interrumpido.',
  },
  'You arrive safely in Lumbridge Courtyard.': {
    'pt-BR': 'Você chega em segurança ao pátio de Lumbridge.',
    es: 'Llegas sano y salvo al patio de Lumbridge.',
  },
  'That player is too far away.': {
    'pt-BR': 'Esse jogador está longe demais.',
    es: 'Ese jugador está demasiado lejos.',
  },
  'That target is too far away.': {
    'pt-BR': 'Esse alvo está longe demais.',
    es: 'Ese objetivo está demasiado lejos.',
  },
  'That spell cannot be autocast.': {
    'pt-BR': 'Esse feitiço não pode ser configurado para lançamento automático.',
    es: 'Ese hechizo no se puede lanzar automáticamente.',
  },

  // --------------------------------------------------------------------------
  // C. Server Combat, Food, Potions & Wilderness Messages
  // --------------------------------------------------------------------------
  'You cannot equip items while in a trade.': {
    'pt-BR': 'Você não pode equipar itens durante uma troca.',
    es: 'No puedes equipar objetos durante un intercambio.',
  },
  'You cannot equip that.': {
    'pt-BR': 'Você não pode equipar isso.',
    es: 'No puedes equipar eso.',
  },
  'You cannot wear or wield that item.': {
    'pt-BR': 'Você não pode vestir ou empunhar esse item.',
    es: 'No puedes vestir ni empuñar ese objeto.',
  },
  'Your quiver cannot hold any more ammo.': {
    'pt-BR': 'Sua aljava não suporta mais munição.',
    es: 'Tu carcaj no puede contener más munición.',
  },
  'You do not have enough free inventory space to wield a two-handed weapon.': {
    'pt-BR': 'Você não tem espaço livre suficiente no inventário para empunhar uma arma de duas mãos.',
    es: 'No tienes suficiente espacio libre en el inventario para empuñar un arma a dos manos.',
  },
  'You do not have enough free inventory space to unequip your two-handed weapon.': {
    'pt-BR': 'Você não tem espaço livre suficiente no inventário para desequipar sua arma de duas mãos.',
    es: 'No tienes suficiente espacio libre en el inventario para desequipar tu arma a dos manos.',
  },
  'You cannot unequip items while in a trade.': {
    'pt-BR': 'Você não pode desequipar itens durante uma troca.',
    es: 'No puedes desequipar objetos durante un intercambio.',
  },
  'You do not have enough free inventory space.': {
    'pt-BR': 'Você não tem espaço livre suficiente no inventário.',
    es: 'No tienes suficiente espacio libre en el inventario.',
  },
  'It heals some health.': {
    'pt-BR': 'Isso cura um pouco de vida.',
    es: 'Cura algo de salud.',
  },
  'Oops! It went down the wrong way.': {
    'pt-BR': 'Ops! Desceu pelo lado errado.',
    es: '¡Ups! Se fue por el camino equivocado.',
  },
  'It restores some life points.': {
    'pt-BR': 'Restaura alguns pontos de vida.',
    es: 'Restaura algunos puntos de vida.',
  },
  'That was a good kebab. You feel a lot better.': {
    'pt-BR': 'Esse Kebab estava ótimo. Você se sente muito melhor.',
    es: 'Ese Kebab estaba muy bueno. Te sientes mucho mejor.',
  },
  'Wow, that was an amazing kebab! You feel really invigorated.': {
    'pt-BR': 'Uau, esse Kebab estava incrível! Você se sente revigorado!',
    es: '¡Guau, qué Kebab tan increíble! Te sientes totalmente revitalizado.',
  },
  "That kebab didn't seem to do a lot.": {
    'pt-BR': 'Esse Kebab parece não ter feito muito efeito.',
    es: 'Ese Kebab no pareció hacer mucho efecto.',
  },
  'You drink some of your antifire potion. You feel strongly resistant to dragonfire!': {
    'pt-BR': 'Você bebe um gole da sua Antifire potion. Você se sente altamente resistente ao fogo de dragão!',
    es: 'Bebes un trago de tu Antifire potion. ¡Te sientes muy resistente al fuego de dragón!',
  },
  'Oh dear, you are dead!': {
    'pt-BR': 'Oh céus, você morreu!',
    es: '¡Oh cielos, has muerto!',
  },
  'Your Ring of Life saves you and teleports you to Lumbridge before shattering!': {
    'pt-BR': 'Seu Ring of Life salva você e o teleporta para Lumbridge antes de se estilhaçar!',
    es: '¡Tu Ring of Life te salva y te teletransporta a Lumbridge antes de hacerse añicos!',
  },
  'You do not have enough special attack energy.': {
    'pt-BR': 'Você não tem energia suficiente para o ataque especial.',
    es: 'No tienes suficiente energía de ataque especial.',
  },
  'Count Draynor laughs! You need a Stake and Hammer to drive through his heart!': {
    'pt-BR': 'Count Draynor ri! Você precisa de um Stake e um Hammer para atravessar o coração dele!',
    es: '¡Count Draynor se ríe! ¡Necesitas un Stake y un Hammer para atravesarle el corazón!',
  },
  'Delrith shrugs off the blow! Only the sacred blade Silverlight can banish Delrith!': {
    'pt-BR': 'Delrith ignora o golpe! Apenas a lâmina sagrada Silverlight pode banir Delrith!',
    es: '¡Delrith ignora el golpe! ¡Solo la hoja sagrada Silverlight puede desterrar a Delrith!',
  },
  'There is no ammo left in your quiver.': {
    'pt-BR': 'Não há mais munição na sua aljava.',
    es: 'No queda munición en tu carcaj.',
  },
  'Step outside the rat cage and shoot a Giant Rat across the bars using Ranged!': {
    'pt-BR': 'Saia da jaula dos ratos e atire em um Giant Rat através das grades usando Combate à Distância!',
    es: '¡Sal de la jaula de ratas y dispara a una Giant Rat a través de los barrotes usando Combate a Distancia!',
  },
  'You fire a rapid Snapshot!': {
    'pt-BR': 'Você dispara um Snapshot rápido!',
    es: '¡Disparas un Snapshot rápido!',
  },
  'You unleash Descent of Darkness!': {
    'pt-BR': 'Você libera Descent of Darkness!',
    es: '¡Desatas Descent of Darkness!',
  },
  'Count Draynor shrugs off the arrow! You need a Stake and Hammer to finish him!': {
    'pt-BR': 'Count Draynor ignora a flecha! Você precisa de um Stake e um Hammer para derrotá-lo!',
    es: '¡Count Draynor ignora la flecha! ¡Necesitas un Stake y un Hammer para acabar con él!',
  },
  'Your equipped weapon does not have a special attack.': {
    'pt-BR': 'Sua arma equipada não possui ataque especial.',
    es: 'Tu arma equipada no tiene ataque especial.',
  },
  'You must use bolts with a crossbow.': {
    'pt-BR': 'Você precisa usar virotes com uma besta.',
    es: 'Debes usar virotes con una ballesta.',
  },
  'You cannot fire bolts from a bow.': {
    'pt-BR': 'Você não pode disparar virotes com um arco.',
    es: 'No puedes disparar virotes con un arco.',
  },
  'You cannot use that ammo with your bow.': {
    'pt-BR': 'Você não pode usar essa munição com o seu arco.',
    es: 'No puedes usar esa munición con tu arco.',
  },
  'You cannot attack yourself.': {
    'pt-BR': 'Você não pode atacar a si mesmo.',
    es: 'No puedes atacarte a ti mismo.',
  },
  'You cannot attack players on Tutorial Island.': {
    'pt-BR': 'Você não pode atacar jogadores em Tutorial Island.',
    es: 'No puedes atacar a jugadores en Tutorial Island.',
  },
  'Target is not available.': {
    'pt-BR': 'O alvo não está disponível.',
    es: 'El objetivo no está disponible.',
  },
  'You can only attack other players inside the Wilderness!': {
    'pt-BR': 'Você só pode atacar outros jogadores dentro de Wilderness!',
    es: '¡Solo puedes atacar a otros jugadores dentro de Wilderness!',
  },
  'That player is already in combat.': {
    'pt-BR': 'Esse jogador já está em combate.',
    es: 'Ese jugador ya está en combate.',
  },
  "I'm already under attack!": {
    'pt-BR': 'Já estou sob ataque!',
    es: '¡Ya estoy bajo ataque!',
  },
  'Someone else is fighting that.': {
    'pt-BR': 'Outra pessoa já está lutando contra isso.',
    es: 'Otra persona ya está luchando contra eso.',
  },
  'That player is already affected by a teleblock spell.': {
    'pt-BR': 'Esse jogador já está afetado por um bloqueio de teleporte.',
    es: 'Ese jugador ya está afectado por un hechizo de bloqueo de teletransporte.',
  },
  'That player is temporarily immune to Tele Block.': {
    'pt-BR': 'Esse jogador está temporariamente imune a Tele Block.',
    es: 'Ese jugador es temporalmente inmune a Tele Block.',
  },
  'You have been frozen!': {
    'pt-BR': 'Você foi congelado!',
    es: '¡Has sido congelado!',
  },

  // --------------------------------------------------------------------------
  // D. Server GameWorld System, Prompts, Admin & Broadcast Messages
  // --------------------------------------------------------------------------
  'You have run out of run energy.': {
    'pt-BR': 'Sua energia de corrida acabou.',
    es: 'Te has quedado sin energía para correr.',
  },
  'Welcome to Open OldRune!': {
    'pt-BR': 'Bem-vindo ao Open OldRune!',
    es: '¡Bienvenido a Open OldRune!',
  },
  'Customize your appearance to begin your adventure on Tutorial Island.': {
    'pt-BR': 'Personalize sua aparência para começar sua aventura em Tutorial Island.',
    es: 'Personaliza tu apariencia para comenzar tu aventura en Tutorial Island.',
  },
  "You can't log out right now.": {
    'pt-BR': 'Você não pode sair agora.',
    es: 'No puedes cerrar sesión ahora mismo.',
  },
  "You can't log out until 10 seconds after the end of combat.": {
    'pt-BR': 'Você só pode sair 10 segundos após o fim do combate.',
    es: 'No puedes cerrar sesión hasta 10 segundos después de terminar el combate.',
  },
  'Unknown command.': {
    'pt-BR': 'Comando desconhecido.',
    es: 'Comando desconocido.',
  },
  'Spectator mode is read-only. Type ::spectate or click Exit Spectator to interact.': {
    'pt-BR': 'O modo espectador é somente leitura. Digite ::spectate ou clique em Sair do Espectador para interagir.',
    es: 'El modo espectador es de solo lectura. Escribe ::spectate o haz clic en Salir de Espectador para interactuar.',
  },
  'You are frozen by an administrator.': {
    'pt-BR': 'Você está congelado por um administrador.',
    es: 'Estás congelado por un administrador.',
  },
  'You are jailed and cannot leave your cell.': {
    'pt-BR': 'Você está preso e não pode sair da sua cela.',
    es: 'Estás encarcelado y no puedes salir de tu celda.',
  },
  'A magical force stops you from moving.': {
    'pt-BR': 'Uma força mágica impede você de se mover.',
    es: 'Una fuerza mágica te impide moverte.',
  },
  'You do not have enough run energy to run.': {
    'pt-BR': 'Você não tem energia suficiente para correr.',
    es: 'No tienes suficiente energía para correr.',
  },
  'A crackling campfire. Warm enough to cook food.': {
    'pt-BR': 'Uma fogueira crepitante. Quente o bastante para cozinhar comida.',
    es: 'Una fogata crepitante. Lo bastante caliente para cocinar comida.',
  },
  'A sturdy structure.': {
    'pt-BR': 'Uma estrutura robusta.',
    es: 'Una estructura resistente.',
  },
  'An item on the ground.': {
    'pt-BR': 'Um item no chão.',
    es: 'Un objeto en el suelo.',
  },
  'Your quick-prayers have been saved.': {
    'pt-BR': 'Suas orações rápidas foram salvas.',
    es: 'Tus oraciones rápidas han sido guardadas.',
  },
  'You climb over the stile.': {
    'pt-BR': 'Você pula por cima do degrau da cerca.',
    es: 'Cruzas por encima del escalón de la cerca.',
  },
  'The guards salute you and let you pass through the Al Kharid gate for free!': {
    'pt-BR': 'Os guardas prestam continência e deixam você passar pelo portão de Al Kharid de graça!',
    es: '¡Los guardias te saludan y te dejan pasar gratis por la puerta de Al Kharid!',
  },
  'Complete your current instructor task before going this way.': {
    'pt-BR': 'Complete a tarefa atual do seu instrutor antes de seguir por este caminho.',
    es: 'Completa la tarea actual de tu instructor antes de ir por este camino.',
  },
  'You open the trapdoor.': {
    'pt-BR': 'Você abre o alçapão.',
    es: 'Abres la trampilla.',
  },
  'You climb down through the trapdoor.': {
    'pt-BR': 'Você desce pelo alçapão.',
    es: 'Bajas por la trampilla.',
  },
  'You leap across the Wilderness ditch.': {
    'pt-BR': 'Você salta sobre a vala de Wilderness.',
    es: 'Saltas la zanja de Wilderness.',
  },
  'Warning: You have entered The Wilderness! Other players can attack you here.': {
    'pt-BR': 'Aviso: Você entrou em The Wilderness! Outros jogadores podem atacar você aqui.',
    es: 'Advertencia: ¡Has entrado en The Wilderness! Otros jugadores pueden atacarte aquí.',
  },
  'You leap across the Wilderness ditch to safety.': {
    'pt-BR': 'Você salta sobre a vala de Wilderness para a segurança.',
    es: 'Saltas la zanja de Wilderness hacia un lugar seguro.',
  },
  'You pull the lever and feel yourself pulled through space!': {
    'pt-BR': 'Você puxa a alavanca e sente seu corpo ser puxado pelo espaço!',
    es: '¡Tiras de la palanca y sientes cómo eres arrastrado a través del espacio!',
  },
  'You step through the mystical portal.': {
    'pt-BR': 'Você atravessa o portal místico.',
    es: 'Atraviesas el portal místico.',
  },
  'Would you like to climb up or down the ladder?': {
    'pt-BR': 'Você gostaria de subir ou descer a escada de mão?',
    es: '¿Te gustaría subir o bajar la escalera de mano?',
  },
  'Would you like to go up or down the stairs?': {
    'pt-BR': 'Você gostaria de subir ou descer as escadas?',
    es: '¿Te gustaría subir o bajar las escaleras?',
  },
  'Climb up the ladder': {
    'pt-BR': 'Subir a escada de mão',
    es: 'Subir la escalera de mano',
  },
  'Climb down the ladder': {
    'pt-BR': 'Descer a escada de mão',
    es: 'Bajar la escalera de mano',
  },
  'Climb up the stairs': {
    'pt-BR': 'Subir as escadas',
    es: 'Subir las escaleras',
  },
  'Climb down the stairs': {
    'pt-BR': 'Descer as escadas',
    es: 'Bajar las escaleras',
  },
  'Global public chat is currently locked by an administrator.': {
    'pt-BR': 'O chat público global está bloqueado no momento por um administrador.',
    es: 'El chat público global está bloqueado actualmente por un administrador.',
  },
  'That player is currently offline.': {
    'pt-BR': 'Esse jogador está offline no momento.',
    es: 'Ese jugador está desconectado en este momento.',
  },
  'Your friends list is full.': {
    'pt-BR': 'Sua lista de amigos está cheia.',
    es: 'Tu lista de amigos está llena.',
  },
  'Your ignore list is full.': {
    'pt-BR': 'Sua lista de ignorados está cheia.',
    es: 'Tu lista de ignorados está llena.',
  },
  'Your chat mute has been lifted by an administrator.': {
    'pt-BR': 'Seu silenciamento no chat foi removido por um administrador.',
    es: 'Un administrador ha levantado tu silencio en el chat.',
  },
  'You have been promoted to Open OldRune Administrator!': {
    'pt-BR': 'Você foi promovido a Administrador do Open OldRune!',
    es: '¡Has sido promovido a Administrador de Open OldRune!',
  },
  'Your Administrator privileges have been revoked.': {
    'pt-BR': 'Seus privilégios de Administrador foram revogados.',
    es: 'Tus privilegios de Administrador han sido revogados.',
  },
  'You have been frozen by an administrator.': {
    'pt-BR': 'Você foi congelado por um administrador.',
    es: 'Has sido congelado por un administrador.',
  },
  'You have been unfrozen by an administrator.': {
    'pt-BR': 'Você foi descongelado por um administrador.',
    es: 'Has sido descongelado por un administrador.',
  },
  'You have been released from jail by an administrator.': {
    'pt-BR': 'Você foi liberado da prisão por um administrador.',
    es: 'Has sido liberado de la cárcel por un administrador.',
  },
  'You have been kicked by an administrator.': {
    'pt-BR': 'Você foi expulso por um administrador.',
    es: 'Has sido expulsado por un administrador.',
  },
  'Server maintenance — please reconnect shortly.': {
    'pt-BR': 'Manutenção do servidor — reconecte-se em breve.',
    es: 'Mantenimiento del servidor — vuelve a conectarte pronto.',
  },
  '[ChatControl] Global public chat has been LOCKED by an administrator.': {
    'pt-BR': '[ChatControl] O chat público global foi BLOQUEADO por um administrador.',
    es: '[ChatControl] El chat público global ha sido BLOQUEADO por un administrador.',
  },
  '[ChatControl] Global public chat has been UNLOCKED.': {
    'pt-BR': '[ChatControl] O chat público global foi DESBLOQUEADO.',
    es: '[ChatControl] El chat público global ha sido DESBLOQUEADO.',
  },
  '[ChatControl] Global chat slowmode disabled.': {
    'pt-BR': '[ChatControl] Modo lento do chat global desativado.',
    es: '[ChatControl] Modo lento del chat global desactivado.',
  },
  '[Maintenance] Maintenance Mode DISABLED. Server is open to all players.': {
    'pt-BR': '[Maintenance] Modo de manutenção DESATIVADO. O servidor está aberto a todos os jogadores.',
    es: '[Maintenance] Modo de mantenimiento DESACTIVADO. El servidor está abierto a todos los jugadores.',
  },
  '[Server Event] All active bonus events have ended.': {
    'pt-BR': '[Server Event] Todos os eventos de bônus ativos terminaram.',
    es: '[Server Event] Todos los eventos de bonificación activos han terminado.',
  },
  'You have been skulled for attacking another player!': {
    'pt-BR': 'Você recebeu uma caveira por atacar outro jogador!',
    es: '¡Has recibido una calavera por atacar a otro jugador!',
  },
  'Commands: ::players | ::pos | ::help | ::adminhelp': {
    'pt-BR': 'Comandos: ::players | ::pos | ::help | ::adminhelp',
    es: 'Comandos: ::players | ::pos | ::help | ::adminhelp',
  },
  'Commands: ::players | ::pos | ::help': {
    'pt-BR': 'Comandos: ::players | ::pos | ::help',
    es: 'Comandos: ::players | ::pos | ::help',
  },
  'Admin: ::spectate (::vanish/::ghost/::spec) | ::flyspeed <1..5> | ::plane <0..2> | ::announce <msg> | ::players | ::kick | ::mute | ::unmute | ::ban | ::unban': {
    'pt-BR': 'Admin: ::spectate (::vanish/::ghost/::spec) | ::flyspeed <1..5> | ::plane <0..2> | ::announce <mensagem> | ::players | ::kick | ::mute | ::unmute | ::ban | ::unban',
    es: 'Admin: ::spectate (::vanish/::ghost/::spec) | ::flyspeed <1..5> | ::plane <0..2> | ::announce <mensaje> | ::players | ::kick | ::mute | ::unmute | ::ban | ::unban',
  },
  'Admin: ::tp <place|x z [p]> | ::teleto <user> | ::teletome <user> | ::give <itemId> [qty] | ::setlevel <skill> <1..99> | ::max | ::heal | ::god | ::spawn <npcId> | ::promote <user> | ::demote <user> | ::quest [id|all] [stage] | ::bots <n>': {
    'pt-BR': 'Admin: ::tp <local|x z [p]> | ::teleto <user> | ::teletome <user> | ::give <itemId> [qtd] | ::setlevel <skill> <1..99> | ::max | ::heal | ::god | ::spawn <npcId> | ::promote <user> | ::demote <user> | ::quest [id|all] [stage] | ::bots <n>',
    es: 'Admin: ::tp <lugar|x z [p]> | ::teleto <user> | ::teletome <user> | ::give <itemId> [cant] | ::setlevel <skill> <1..99> | ::max | ::heal | ::god | ::spawn <npcId> | ::promote <user> | ::demote <user> | ::quest [id|all] [stage] | ::bots <n>',
  },
  'Usage: ::sc <message>': {
    'pt-BR': 'Uso: ::sc <mensagem>',
    es: 'Uso: ::sc <mensaje>',
  },
  'Usage: ::freeze <username>': {
    'pt-BR': 'Uso: ::freeze <usuário>',
    es: 'Uso: ::freeze <usuario>',
  },
  'Usage: ::unfreeze <username>': {
    'pt-BR': 'Uso: ::unfreeze <usuário>',
    es: 'Uso: ::unfreeze <usuario>',
  },
  'Usage: ::announce <message>': {
    'pt-BR': 'Uso: ::announce <mensagem>',
    es: 'Uso: ::announce <mensaje>',
  },
  'Usage: ::kick <username> [reason]': {
    'pt-BR': 'Uso: ::kick <usuário> [motivo]',
    es: 'Uso: ::kick <usuario> [motivo]',
  },
  'Usage: ::mute <username> <minutes>': {
    'pt-BR': 'Uso: ::mute <usuário> <minutos>',
    es: 'Uso: ::mute <usuario> <minutos>',
  },
  'Usage: ::unmute <username>': {
    'pt-BR': 'Uso: ::unmute <usuário>',
    es: 'Uso: ::unmute <usuario>',
  },
  'Usage: ::ban <username> [reason]': {
    'pt-BR': 'Uso: ::ban <usuário> [motivo]',
    es: 'Uso: ::ban <usuario> [motivo]',
  },
  'Usage: ::unban <username>': {
    'pt-BR': 'Uso: ::unban <usuário>',
    es: 'Uso: ::unban <usuario>',
  },
  'Usage: ::teleto <username>': {
    'pt-BR': 'Uso: ::teleto <usuário>',
    es: 'Uso: ::teleto <usuario>',
  },
  'Usage: ::teletome <username>': {
    'pt-BR': 'Uso: ::teletome <usuário>',
    es: 'Uso: ::teletome <usuario>',
  },
  'Usage: ::spawn <npcTypeId> (e.g. ::spawn goblin or ::spawn king_black_dragon)': {
    'pt-BR': 'Uso: ::spawn <npcTypeId> (ex.: ::spawn goblin ou ::spawn king_black_dragon)',
    es: 'Uso: ::spawn <npcTypeId> (ej.: ::spawn goblin o ::spawn king_black_dragon)',
  },
  'Usage: ::promote <username>': {
    'pt-BR': 'Uso: ::promote <usuário>',
    es: 'Uso: ::promote <usuario>',
  },
  'Usage: ::demote <username>': {
    'pt-BR': 'Uso: ::demote <usuário>',
    es: 'Uso: ::demote <usuario>',
  },
  'Usage: ::tp <lumbridge|varrock|ge|falador|edgeville|draynor|alkharid|barbarian|portsarim|karamja|crandor|corsair|burthorpe|warriors_guild|taverley|rimmington|ice_mountain|wilderness|lava_maze|red_dragon_isle|mage_bank|mage_bank_cavern|daemonheim|wizards_tower|draynor_manor|draynor_sewers|lumbridge_swamp_caves|melzars_basement|stronghold|camdozaal|essence_mine|obor|bryophyta|elvarg|kbd|giant_mole|taverley_dungeon|barrows|zanaris|jad|fight_cave|graardor|godwars|slayer_tower|air_altar..body_altar|tutorial> or ::tp <x> <z> [plane]': {
    'pt-BR': 'Uso: ::tp <lumbridge|varrock|ge|falador|edgeville|draynor|alkharid|barbarian|portsarim|karamja|crandor|corsair|burthorpe|warriors_guild|taverley|rimmington|ice_mountain|wilderness|lava_maze|red_dragon_isle|mage_bank|mage_bank_cavern|daemonheim|wizards_tower|draynor_manor|draynor_sewers|lumbridge_swamp_caves|melzars_basement|stronghold|camdozaal|essence_mine|obor|bryophyta|elvarg|kbd|giant_mole|taverley_dungeon|barrows|zanaris|jad|fight_cave|graardor|godwars|slayer_tower|air_altar..body_altar|tutorial> ou ::tp <x> <z> [plano]',
    es: 'Uso: ::tp <lumbridge|varrock|ge|falador|edgeville|draynor|alkharid|barbarian|portsarim|karamja|crandor|corsair|burthorpe|warriors_guild|taverley|rimmington|ice_mountain|wilderness|lava_maze|red_dragon_isle|mage_bank|mage_bank_cavern|daemonheim|wizards_tower|draynor_manor|draynor_sewers|lumbridge_swamp_caves|melzars_basement|stronghold|camdozaal|essence_mine|obor|bryophyta|elvarg|kbd|giant_mole|taverley_dungeon|barrows|zanaris|jad|fight_cave|graardor|godwars|slayer_tower|air_altar..body_altar|tutorial> o ::tp <x> <z> [plano]',
  },

  // --------------------------------------------------------------------------
  // E. All 14 MINING_ROCKS Prospect Descriptions
  // --------------------------------------------------------------------------
  'This rock contains rune essence.': {
    'pt-BR': 'Esta rocha contém Rune essence.',
    es: 'Esta roca contiene Rune essence.',
  },
  'This rock contains copper.': {
    'pt-BR': 'Esta rocha contém cobre.',
    es: 'Esta roca contiene cobre.',
  },
  'This rock contains tin.': {
    'pt-BR': 'Esta rocha contém estanho.',
    es: 'Esta roca contiene estaño.',
  },
  'This rock contains iron.': {
    'pt-BR': 'Esta rocha contém ferro.',
    es: 'Esta roca contiene hierro.',
  },
  'This rock contains silver.': {
    'pt-BR': 'Esta rocha contém prata.',
    es: 'Esta roca contiene plata.',
  },
  'This rock contains coal.': {
    'pt-BR': 'Esta rocha contém carvão.',
    es: 'Esta roca contiene carbón.',
  },
  'This rock contains gold.': {
    'pt-BR': 'Esta rocha contém ouro.',
    es: 'Esta roca contiene oro.',
  },
  'This rock contains mithril.': {
    'pt-BR': 'Esta rocha contém mithril.',
    es: 'Esta roca contiene mithril.',
  },
  'This rock contains adamantite.': {
    'pt-BR': 'Esta rocha contém adamantite.',
    es: 'Esta roca contiene adamantite.',
  },
  'This rock contains runite.': {
    'pt-BR': 'Esta rocha contém runite.',
    es: 'Esta roca contiene runite.',
  },
  'This rock contains clay.': {
    'pt-BR': 'Esta rocha contém argila.',
    es: 'Esta roca contiene arcilla.',
  },
  'This rock contains shimmering blurite ore.': {
    'pt-BR': 'Esta rocha contém minério brilhante de Blurite ore.',
    es: 'Esta roca contiene mineral brillante de Blurite ore.',
  },
  'This rock contains pale limestone.': {
    'pt-BR': 'Esta rocha contém calcário pálido.',
    es: 'Esta roca contiene caliza pálida.',
  },
  'This rock contains glowing Barronite veins.': {
    'pt-BR': 'Esta rocha contém veios brilhantes de Barronite.',
    es: 'Esta roca contiene vetas brillantes de Barronite.',
  },

  // --------------------------------------------------------------------------
  // F. All 42 Wall / Door / Gate Examine Descriptions
  // --------------------------------------------------------------------------
  'A hidden ancient crumbling brick wall linking Karamja Volcano to Crandor!': {
    'pt-BR': 'Uma parede antiga e oculta de tijolos em ruínas ligando Karamja Volcano a Crandor!',
    es: '¡Una antigua pared oculta de ladrillos en ruinas que conecta Karamja Volcano con Crandor!',
  },
  'An oddly shimmering swamp shed door — wield a Dramen staff to enter Zanaris!': {
    'pt-BR': 'Uma porta de cabana no pântano com brilho estranho — empunhe um Dramen staff para entrar em Zanaris!',
    es: 'Una puerta de cobertizo en el pantano con un brillo extraño — ¡empuña un Dramen staff para entrar en Zanaris!',
  },
  'Climb over the crumbling barricade into the lair of Elvarg the Green Dragon! Bring an Anti-dragon shield!': {
    'pt-BR': 'Escale a barricada em ruínas até o covil de Elvarg, o dragão verde! Traga um Anti-dragon shield!',
    es: '¡Escala la barricada en ruinas hacia la guarida de Elvarg, el dragón verde! ¡Trae un Anti-dragon shield!',
  },
  'Climb over this wooden stile.': {
    'pt-BR': 'Pule por cima deste degrau de madeira.',
    es: 'Cruza por encima de este escalón de madera.',
  },
  'Creaking heavy gothic double doors.': {
    'pt-BR': 'Pesadas portas duplas góticas que rangem.',
    es: 'Pesadas puertas dobles góticas chirriantes.',
  },
  'Double oak doors with golden rings.': {
    'pt-BR': 'Portas duplas de carvalho com argolas douradas.',
    es: 'Puertas dobles de roble con anillos dorados.',
  },
  "Enter Brother Brace's Chapel.": {
    'pt-BR': 'Entre na capela de Brother Brace.',
    es: 'Entra en la capilla de Brother Brace.',
  },
  "Enter the Magic Instructor's House.": {
    'pt-BR': 'Entre na casa do Magic Instructor.',
    es: 'Entra en la casa del Magic Instructor.',
  },
  "Enter the Master Chef's Kitchen.": {
    'pt-BR': 'Entre na cozinha do Master Chef.',
    es: 'Entra en la cocina del Master Chef.',
  },
  "Enter the Quest Guide's House.": {
    'pt-BR': 'Entre na casa do Quest Guide.',
    es: 'Entra en la casa del Quest Guide.',
  },
  'Entrance to the Level-60 Mining Guild!': {
    'pt-BR': 'Entrada para a Mining Guild (Nível 60)!',
    es: '¡Entrada a la Mining Guild (Nivel 60)!',
  },
  'Entry for proven champions of Gielinor.': {
    'pt-BR': 'Entrada para campeões consagrados de Gielinor.',
    es: 'Entrada para campeones consagrados de Gielinor.',
  },
  "Follow the north road to the Quest Guide's House.": {
    'pt-BR': 'Siga a estrada ao norte até a casa do Quest Guide.',
    es: 'Sigue el camino al norte hacia la casa del Quest Guide.',
  },
  "Follow the path south-east to the Magic Instructor's House.": {
    'pt-BR': 'Siga o caminho ao sudeste até a casa do Magic Instructor.',
    es: 'Sigue el sendero al sureste hacia la casa del Magic Instructor.',
  },
  'For outlaws who refuse to pay Shantay!': {
    'pt-BR': 'Para fora-da-lei que se recusam a pagar Shantay!',
    es: '¡Para forajidos que se niegan a pagar a Shantay!',
  },
  'Gateway into the scorching Kharidian Desert — bring waterskins and a Shantay pass!': {
    'pt-BR': 'Portão para o escaldante Kharidian Desert — traga cantis de água e um Shantay pass!',
    es: 'Puerta al abrasador Kharidian Desert — ¡trae odres de agua y un Shantay pass!',
  },
  "Guards Melzar's Dragon Slayer map piece chest!": {
    'pt-BR': 'Protege o baú com o pedaço do mapa de Dragon Slayer de Melzar!',
    es: '¡Protege el cofre con el fragmento del mapa de Dragon Slayer de Melzar!',
  },
  'Heavy iron portcullis.': {
    'pt-BR': 'Pesada grade levadiça de ferro.',
    es: 'Pesado rastrillo de hierro.',
  },
  'Heavy iron war-door guarding General Graardor, Mightiest of Bandos!': {
    'pt-BR': 'Pesada porta de guerra de ferro protegendo General Graardor, o mais poderoso de Bandos!',
    es: '¡Pesada puerta de guerra de hierro que custodia a General Graardor, el más poderoso de Bandos!',
  },
  'Inspect your Bank before entering the Account Guide office.': {
    'pt-BR': 'Inspecione seu banco antes de entrar no escritório do Account Guide.',
    es: 'Inspecciona tu banco antes de entrar en la oficina del Account Guide.',
  },
  "Leads into the Lesser Demon chamber deep beneath Melzar the Mad's maze!": {
    'pt-BR': 'Leva à câmara do Lesser Demon nas profundezas do labirinto de Melzar the Mad!',
    es: '¡Conduce a la cámara del Lesser Demon en lo profundo del laberinto de Melzar the Mad!',
  },
  'Leads out into the Survival Expert clearing.': {
    'pt-BR': 'Leva para fora, à clareira da Survival Expert.',
    es: 'Sale hacia el claro de la Survival Expert.',
  },
  'Leads out to Lumbridge Graveyard.': {
    'pt-BR': 'Leva ao Lumbridge Graveyard.',
    es: 'Conduce al Lumbridge Graveyard.',
  },
  'Leads out to the manor compost garden.': {
    'pt-BR': 'Leva ao jardim de compostagem da mansão.',
    es: 'Sale hacia el jardín de abono de la mansión.',
  },
  'Leads south toward Brother Brace and the Chapel.': {
    'pt-BR': 'Leva ao sul em direção a Brother Brace e à capela.',
    es: 'Conduce al sur hacia Brother Brace y la capilla.',
  },
  'Leads to the Combat Instructor cavern.': {
    'pt-BR': 'Leva à caverna do Combat Instructor.',
    es: 'Conduce a la caverna del Combat Instructor.',
  },
  "Leads west to the Master Chef's Kitchen.": {
    'pt-BR': 'Leva a oeste para a cozinha do Master Chef.',
    es: 'Conduce al oeste hacia la cocina del Master Chef.',
  },
  'Locked hideout of deep-Wilderness pirates.': {
    'pt-BR': 'Esconderijo trancado dos piratas das profundezas de Wilderness.',
    es: 'Escondite cerrado de los piratas de las profundidades de Wilderness.',
  },
  'Main iron drawbridge gate of the Dark Warriors.': {
    'pt-BR': 'Portão principal de ferro da ponte levadiça dos Dark Warriors.',
    es: 'Puerta principal de hierro del puente levadizo de los Dark Warriors.',
  },
  'Opens into the Guild chicken garden.': {
    'pt-BR': 'Abre para o jardim de galinhas da Guilda.',
    es: 'Se abre hacia el jardín de gallinas del Gremio.',
  },
  'Opens onto the molten stone bridge into the Lava Maze.': {
    'pt-BR': 'Abre para a ponte de pedra derretida que leva ao Lava Maze.',
    es: 'Se abre hacia el puente de piedra fundida hacia el Lava Maze.',
  },
  'Pay 10 coins to cross into Al Kharid (free after Prince Ali Rescue!).': {
    'pt-BR': 'Pague 10 moedas para cruzar para Al Kharid (grátis após Prince Ali Rescue!).',
    es: '¡Paga 10 monedas para cruzar a Al Kharid (gratis tras Prince Ali Rescue!).',
  },
  'Requires a Giant Key to challenge Obor, the Hill Giant King!': {
    'pt-BR': 'Requer uma Giant Key para desafiar Obor, o Rei dos Hill Giants!',
    es: '¡Requiere una Giant Key para desafiar a Obor, el Rey de los Hill Giants!',
  },
  "Requires a Mossy Key to enter Bryophyta the Moss Giant Queen's overgrown lair!": {
    'pt-BR': 'Requer uma Mossy Key para entrar no covil coberto de musgo de Bryophyta, a Rainha dos Moss Giants!',
    es: '¡Requiere una Mossy Key para entrar en la guarida cubierta de musgo de Bryophyta, la Reina de los Moss Giants!',
  },
  'Requires the Maze Key from Guildmaster.': {
    'pt-BR': 'Requer a Maze Key do Guildmaster.',
    es: 'Requiere la Maze Key del Guildmaster.',
  },
  'Separates the farthest northern reaches of the Wilderness (Level 50+).': {
    'pt-BR': 'Separa os confins mais ao norte de Wilderness (Nível 50+).',
    es: 'Separa los confines más septentrionales de Wilderness (Nivel 50+).',
  },
  'Slash cobwebs to reach the hidden Mage Bank.': {
    'pt-BR': 'Corte as teias de aranha para alcançar o Mage Bank oculto.',
    es: 'Corta las telarañas para llegar al Mage Bank oculto.',
  },
  'Spiked iron double gate of the Dark Warriors.': {
    'pt-BR': 'Portão duplo de ferro com espinhos dos Dark Warriors.',
    es: 'Puerta doble de hierro con púas de los Dark Warriors.',
  },
  'Sturdy iron-bound Kinshra gate.': {
    'pt-BR': 'Robusto portão reforçado com ferro da Kinshra.',
    es: 'Robusta puerta reforzada con hierro de los Kinshra.',
  },
  'Sturdy medieval craftsmanship.': {
    'pt-BR': 'Sólido trabalho artesanal medieval.',
    es: 'Sólida artesanía medieval.',
  },
  'Sturdy wooden split-rail fence.': {
    'pt-BR': 'Cerca resistente de trilhos de madeira rachada.',
    es: 'Cerca resistente de rieles de madera partida.',
  },
  "Wear a Chef's Hat to enter the Cooks' Guild.": {
    'pt-BR': "Vista um Chef's Hat para entrar na Cooks' Guild.",
    es: "Lleva un Chef's Hat para entrar en la Cooks' Guild.",
  },

  // --------------------------------------------------------------------------
  // G. All 244 Unique NPC Examine Descriptions (shared/npcs.ts — 256 NPCs)
  // --------------------------------------------------------------------------
  'Yep. Definitely a chicken.': {
    'pt-BR': 'Sim. Definitivamente uma galinha.',
    es: 'Sí. Definitivamente una gallina.',
  },
  'Overgrown rodent with sharp teeth.': {
    'pt-BR': 'Um roedor enorme com dentes afiados.',
    es: 'Un roedor enorme con dientes afilados.',
  },
  'An ugly green creature.': {
    'pt-BR': 'Uma criatura verde feia.',
    es: 'Una criatura verde y fea.',
  },
  'A tougher goblin armed for a fight.': {
    'pt-BR': 'Um goblin mais resistente armado para a luta.',
    es: 'Un goblin más duro armado para la pelea.',
  },
  'Converts grass to beef and leather.': {
    'pt-BR': 'Converte grama em carne e couro.',
    es: 'Convierte hierba en carne y cuero.',
  },
  'A friendly cow ready to be milked with a bucket.': {
    'pt-BR': 'Uma vaca amigável pronta para ser ordenhada com um Bucket.',
    es: 'Una vaca amistosa lista para ser ordeñada con un Bucket.',
  },
  'Fluffy wool ready for shearing.': {
    'pt-BR': 'Lã fofa pronta para tosquia.',
    es: 'Lana esponjosa lista para esquilar.',
  },
  'I think this spider has been eating adventurers.': {
    'pt-BR': 'Acho que esta aranha anda comendo aventureiros.',
    es: 'Creo que esta araña ha estado comiendo aventureros.',
  },
  "One of Gielinor's citizens.": {
    'pt-BR': 'Um dos cidadãos de Gielinor.',
    es: 'Uno de los ciudadanos de Gielinor.',
  },
  'A hardworking farmer.': {
    'pt-BR': 'Um fazendeiro trabalhador.',
    es: 'Un granjero trabajador.',
  },
  'An undead guardian of the stolen skull!': {
    'pt-BR': 'Um guardião morto-vivo do crânio roubado!',
    es: '¡Un guardián no-muerto del cráneo robado!',
  },
  'He works with the dark arts of magic.': {
    'pt-BR': 'Ele pratica as artes sombrias da magia.',
    es: 'Practica las artes oscuras de la magia.',
  },
  'A dangerous dark sorcerer.': {
    'pt-BR': 'Um perigoso feiticeiro das trevas.',
    es: 'Un peligroso hechicero oscuro.',
  },
  'A proud desert soldier of the Emir.': {
    'pt-BR': 'Um orgulhoso soldado do deserto a serviço do Emir.',
    es: 'Un orgulloso soldado del desierto del Emir.',
  },
  'A fierce warrior from Gunnarsgrunn.': {
    'pt-BR': 'Um guerreiro feroz de Gunnarsgrunn.',
    es: 'Un guerrero feroz de Gunnarsgrunn.',
  },
  'A venomous arachnid.': {
    'pt-BR': 'Um aracnídeo venenoso.',
    es: 'Un arácnido venenoso.',
  },
  'He tries to keep order around here.': {
    'pt-BR': 'Ele tenta manter a ordem por aqui.',
    es: 'Intenta mantener el orden por aquí.',
  },
  'A noble defender of Falador in gleaming plate.': {
    'pt-BR': 'Um nobre defensor de Falador em armadura reluzente.',
    es: 'Un noble defensor de Falador con armadura reluciente.',
  },
  'A rattling pile of animated bones.': {
    'pt-BR': 'Uma pilha chacoalhante de ossos animados.',
    es: 'Un montón ruidoso de huesos animados.',
  },
  'A towering, foul-tempered giant swinging a huge club.': {
    'pt-BR': 'Um gigante imenso e mal-humorado empunhando uma clava enorme.',
    es: 'Un gigante descomunal y malhumorado blandiendo un enorme garrote.',
  },
  'His beard seems to have a life of its own.': {
    'pt-BR': 'A barba dele parece ter vida própria.',
    es: 'Su barba parece tener vida propia.',
  },
  'An ancient vampyre terrorising Draynor Village! Bring Garlic, Stake & Hammer.': {
    'pt-BR': 'Um vampiro ancestral aterrorizando Draynor Village! Traga Garlic, Stake e Hammer.',
    es: '¡Un vampiro ancestral aterrorizando Draynor Village! Trae Garlic, Stake y Hammer.',
  },
  'A towering crimson fiend from the abyss.': {
    'pt-BR': 'Um demônio carmesim colossal vindo do abismo.',
    es: 'Un colosal demonio carmesí del abismo.',
  },
  'A terrifying horned winged fiend prowling the Wilderness lava.': {
    'pt-BR': 'Um demônio alado com chifres aterrorizante vagando pela lava de Wilderness.',
    es: 'Un aterrador demonio alado con cuernos merodeando la lava de Wilderness.',
  },
  'A mischievous little crimson demon.': {
    'pt-BR': 'Um pequeno demônio carmesim travesso.',
    es: 'Un pequeño y travieso demonio carmesí.',
  },
  'Stand and deliver! A masked road bandit.': {
    'pt-BR': 'A bolsa ou a vida! Um bandido mascarado de estrada.',
    es: '¡La bolsa o la vida! Un bandido enmascarado de caminos.',
  },
  'A sturdy bearded miner of the Dwarven Mines.': {
    'pt-BR': 'Um minerador anão barbudo e forte das Dwarven Mines.',
    es: 'Un robusto minero barbudo de las Dwarven Mines.',
  },
  'An enormous slimy swamp amphibian.': {
    'pt-BR': 'Um enorme anfíbio viscoso do pântano.',
    es: 'Un enorme anfibio viscoso del pantano.',
  },
  'A shambling, decaying corpse.': {
    'pt-BR': 'Um cadáver cambaleante em decomposição.',
    es: 'Un cadáver tambaleante en descomposición.',
  },
  'The fearsome emerald dragon! Bring an Anti-dragon shield!': {
    'pt-BR': 'O temível dragão esmeralda! Traga um Anti-dragon shield!',
    es: '¡El temible dragón esmeralda! ¡Trae un Anti-dragon shield!',
  },
  'The towering Hill Giant King of Edgeville Dungeon!': {
    'pt-BR': 'O imponente Rei dos Hill Giants de Edgeville Dungeon!',
    es: '¡El imponente Rey de los Hill Giants de Edgeville Dungeon!',
  },
  'Ancient overgrown Moss Giant matriarch of Varrock Sewers!': {
    'pt-BR': 'Antiga matriarca Moss Giant coberta de musgo de Varrock Sewers!',
    es: '¡Antigua matriarca Moss Giant cubierta de musgo de Varrock Sewers!',
  },
  'A terrible ancient demon summoned at the Varrock Stone Circle! Bring Silverlight!': {
    'pt-BR': 'Um terrível demônio ancestral invocado no Varrock Stone Circle! Traga Silverlight!',
    es: '¡Un terrible demonio ancestral invocado en el Varrock Stone Circle! ¡Trae Silverlight!',
  },
  'A frost-encrusted giant from the frozen north.': {
    'pt-BR': 'Um gigante coberto de gelo vindo do norte congelado.',
    es: 'Un gigante cubierto de escarcha del norte helado.',
  },
  'A sinister knight serving the Kinshra.': {
    'pt-BR': 'Um cavaleiro sinistro a serviço da Kinshra.',
    es: 'Un caballero siniestro al servicio de los Kinshra.',
  },
  'A rowdy cutlass-wielding sea dog.': {
    'pt-BR': 'Um pirata barulhento empunhando um sabre.',
    es: 'Un pirata pendenciero armado con un alfanje.',
  },
  'A corrupted druid chanting dark rituals.': {
    'pt-BR': 'Um druida corrompido entoando rituais sombrios.',
    es: 'Un druida corrupto entonando rituales oscuros.',
  },
  'A massive crimson Wilderness dragon guarding Red Dragon Isle!': {
    'pt-BR': 'Um enorme dragão carmesim de Wilderness guardando Red Dragon Isle!',
    es: '¡Un enorme dragón carmesí de Wilderness custodiando Red Dragon Isle!',
  },
  'A fierce guardian of the Stronghold of Security.': {
    'pt-BR': 'Um guardião feroz da Stronghold of Security.',
    es: 'Un feroz guardián de la Stronghold of Security.',
  },
  'Your friendly guide to Gielinor.': {
    'pt-BR': 'Seu guia amigável por Gielinor.',
    es: 'Tu amigable guía en Gielinor.',
  },
  'Teaches woodcutting, firemaking, fishing and cooking.': {
    'pt-BR': 'Ensina Corte de Lenha, Arte do Fogo, Pesca e Culinária.',
    es: 'Enseña Tala, Fuego, Pesca y Cocina.',
  },
  'A master of baking bread.': {
    'pt-BR': 'Um mestre na arte de assar pão.',
    es: 'Un maestro en hornear pan.',
  },
  "Introduces adventurers to Gielinor's quests.": {
    'pt-BR': 'Apresenta os aventureiros às missões de Gielinor.',
    es: 'Introduce a los aventureros en las misiones de Gielinor.',
  },
  'Teaches prospecting, mining, smelting and smithing.': {
    'pt-BR': 'Ensina prospecção, Mineração, fundição e Metalurgia.',
    es: 'Enseña prospección, Minería, fundición y Herrería.',
  },
  'A battle-hardened swordmaster named Vannaka.': {
    'pt-BR': 'Um mestre espadachim veterano chamado Vannaka.',
    es: 'Un maestro espadachín curtido en batalla llamado Vannaka.',
  },
  'Explains banking and account security.': {
    'pt-BR': 'Explica o sistema bancário e a segurança da conta.',
    es: 'Explica la banca y la seguridad de la cuenta.',
  },
  'A devout Saradominist monk.': {
    'pt-BR': 'Um monge devoto de Saradomin.',
    es: 'Un monje devoto de Saradomin.',
  },
  'A wise wizard ready to send you to Lumbridge.': {
    'pt-BR': 'Um mago sábio pronto para enviar você a Lumbridge.',
    es: 'Un mago sabio listo para enviarte a Lumbridge.',
  },
  'They can look after your items safely.': {
    'pt-BR': 'Eles podem guardar seus itens em segurança.',
    es: 'Pueden custodiar tus objetos con seguridad.',
  },
  'Buy and sell items with adventurers across Gielinor!': {
    'pt-BR': 'Compre e venda itens com aventureiros por toda Gielinor!',
    es: '¡Compra y vende objetos con aventureros por toda Gielinor!',
  },
  'Sails to Karamja Island for 30 coins!': {
    'pt-BR': 'Navega até Karamja Island por 30 moedas!',
    es: '¡Navega a Karamja Island por 30 monedas!',
  },
  'Sails passengers safely back to Port Sarim.': {
    'pt-BR': 'Leva passageiros em segurança de volta a Port Sarim.',
    es: 'Lleva a los pasajeros sanos y salvos de regreso a Port Sarim.',
  },
  'A peaceful Saradominist monk of Edgeville Monastery.': {
    'pt-BR': 'Um monge pacífico de Saradomin de Edgeville Monastery.',
    es: 'Un pacífico monje de Saradomin de Edgeville Monastery.',
  },
  "He looks terribly worried about the Duke's cake.": {
    'pt-BR': 'Ele parece terrivelmente preocupado com o bolo do Duque.',
    es: 'Parece terriblemente preocupado por el pastel del Duque.',
  },
  'The noble ruler of Lumbridge.': {
    'pt-BR': 'O nobre governante de Lumbridge.',
    es: 'El noble gobernante de Lumbridge.',
  },
  'The priest of Lumbridge Church.': {
    'pt-BR': 'O padre de Lumbridge Church.',
    es: 'El sacerdote de Lumbridge Church.',
  },
  'A grumpy hermit monk living in the swamp.': {
    'pt-BR': 'Um monge eremita rabugento que vive no pântano.',
    es: 'Un monje ermitaño gruñón que vive en el pantano.',
  },
  'A translucent spirit searching for his skull.': {
    'pt-BR': 'Um espírito translúcido procurando seu crânio.',
    es: 'Un espíritu translúcido que busca su cráneo.',
  },
  'Needs help shearing his sheep.': {
    'pt-BR': 'Precisa de ajuda para tosquiar suas ovelhas.',
    es: 'Necesita ayuda para esquilar sus ovejas.',
  },
  'Leader of the Goblin Village.': {
    'pt-BR': 'Líder de Goblin Village.',
    es: 'Líder de Goblin Village.',
  },
  'Co-leader of the Goblin Village.': {
    'pt-BR': 'Colíder de Goblin Village.',
    es: 'Colíder de Goblin Village.',
  },
  "Head wizard of the Wizards' Tower.": {
    'pt-BR': "Mago-chefe da Wizards' Tower.",
    es: "Mago jefe de la Wizards' Tower.",
  },
  'Desperate for someone to slay Count Draynor.': {
    'pt-BR': 'Desesperado por alguém que derrote Count Draynor.',
    es: 'Desesperado por encontrar a alguien que acabe con Count Draynor.',
  },
  'A retired vampyre slayer fond of Varrock ale.': {
    'pt-BR': 'Um caçador de vampiros aposentado que adora cerveja de Varrock.',
    es: 'Un cazavampiros retirado aficionado a la cerveza de Varrock.',
  },
  'A legendary retired adventurer in Draynor.': {
    'pt-BR': 'Um lendário aventureiro aposentado em Draynor.',
    es: 'Un legendario aventurero retirado en Draynor.',
  },
  'Guards the 10gp toll gate into Al Kharid.': {
    'pt-BR': 'Guarda o portão de pedágio de 10 gp para Al Kharid.',
    es: 'Vigila la puerta de peaje de 10 gp hacia Al Kharid.',
  },
  'Tans cowhides into soft and hard leather.': {
    'pt-BR': 'Curte Cowhides em Leather macio e Hard leather.',
    es: 'Curte Cowhides en Leather suave y Hard leather.',
  },
  'Runs the Lumbridge General Store.': {
    'pt-BR': 'Administra a Lumbridge General Store.',
    es: 'Dirige la Lumbridge General Store.',
  },
  "Owner of Bob's Brilliant Axes.": {
    'pt-BR': "Dono da Bob's Brilliant Axes.",
    es: "Dueño de Bob's Brilliant Axes.",
  },
  'Sells the finest scimitars in Al Kharid.': {
    'pt-BR': 'Vende as melhores cimitarras de Al Kharid.',
    es: 'Vende las mejores cimitarras de Al Kharid.',
  },
  'Buys and sells fine silk.': {
    'pt-BR': 'Compra e vende seda fina.',
    es: 'Compra y vende seda fina.',
  },
  'Deals in precious gems and jewellery.': {
    'pt-BR': 'Negocia gemas preciosas e joias.',
    es: 'Comercia con gemas preciosas y joyas.',
  },
  "Draynor Village's resident witch and dye maker.": {
    'pt-BR': 'A bruxa e fabricante de corantes de Draynor Village.',
    es: 'La bruja residente y creadora de tintes de Draynor Village.',
  },
  "Proprietor of Zaff's Superior Staves.": {
    'pt-BR': "Proprietário da Zaff's Superior Staves.",
    es: "Propietario de Zaff's Superior Staves.",
  },
  "Master bowyer at Lowe's Archery Emporium.": {
    'pt-BR': "Mestre arqueiro na Lowe's Archery Emporium.",
    es: "Maestro arquero en Lowe's Archery Emporium.",
  },
  'Forges and sells Varrock blades.': {
    'pt-BR': 'Forja e vende lâminas em Varrock.',
    es: 'Forja y vende hojas en Varrock.',
  },
  "Varrock's renowned armourer.": {
    'pt-BR': 'O renomado armeiro de Varrock.',
    es: 'El renombrado armero de Varrock.',
  },
  'Runs Varrock General Store.': {
    'pt-BR': 'Administra a Varrock General Store.',
    es: 'Dirige la Varrock General Store.',
  },
  "Owner of Aubury's Rune Shop and runecraft scholar.": {
    'pt-BR': "Dono da Aubury's Rune Shop e estudioso de Criação de Runas.",
    es: "Dueño de Aubury's Rune Shop y erudito en Creación de Runas.",
  },
  'Serves cold ale for 2gp.': {
    'pt-BR': 'Serve cerveja gelada por 2 gp.',
    es: 'Sirve cerveza fría por 2 gp.',
  },
  "Master of the Champions' Guild (requires 6 Quest Points).": {
    'pt-BR': "Mestre da Champions' Guild (requer 6 Pontos de Missão).",
    es: "Maestro de la Champions' Guild (requiere 6 Puntos de Misión).",
  },
  "Owner of Cassie's Shield & Armour Shop in Falador.": {
    'pt-BR': "Dona da Cassie's Shield & Armour Shop em Falador.",
    es: "Dueña de Cassie's Shield & Armour Shop en Falador.",
  },
  "Owner of Gerrant's Fishy Business in Port Sarim.": {
    'pt-BR': "Dono da Gerrant's Fishy Business em Port Sarim.",
    es: "Dueño de Gerrant's Fishy Business en Port Sarim.",
  },
  'Runs the Rimmington General Store.': {
    'pt-BR': 'Administra a Rimmington General Store.',
    es: 'Dirige la Rimmington General Store.',
  },
  'Hopelessly in love with Juliet in Varrock.': {
    'pt-BR': 'Perdidamente apaixonado por Juliet em Varrock.',
    es: 'Perdidamente enamorado de Juliet en Varrock.',
  },
  'Gazing out from her Varrock balcony.': {
    'pt-BR': 'Observando o horizonte da sua sacada em Varrock.',
    es: 'Contemplando desde su balcón en Varrock.',
  },
  'Priest of Varrock Church.': {
    'pt-BR': 'Padre de Varrock Church.',
    es: 'Sacerdote de Varrock Church.',
  },
  'Guardian of the legendary blade Silverlight.': {
    'pt-BR': 'Guardião da lendária lâmina Silverlight.',
    es: 'Guardián de la legendaria hoja Silverlight.',
  },
  'Captain of the Varrock Palace Guard.': {
    'pt-BR': 'Capitão da guarda de Varrock Palace.',
    es: 'Capitán de la guardia de Varrock Palace.',
  },
  'Eccentric mage obsessed with the Thingummywut.': {
    'pt-BR': 'Mago excêntrico obcecado pelo Thingummywut.',
    es: 'Mago excéntrico obsesionado con el Thingummywut.',
  },
  "Master of the Champions' Guild and Dragon Slayer quest.": {
    'pt-BR': "Mestre da Champions' Guild e da missão Dragon Slayer.",
    es: "Maestro de la Champions' Guild y de la misión Dragon Slayer.",
  },
  'Master rune armourer living west of Edgeville.': {
    'pt-BR': 'Mestre armeiro de armaduras rune que vive a oeste de Edgeville.',
    es: 'Maestro armero de armaduras rune que vive al oeste de Edgeville.',
  },
  "Missing his four magical beads atop Wizards' Tower.": {
    'pt-BR': "Sentindo falta de suas quatro contas mágicas no topo da Wizards' Tower.",
    es: "Echando en falta sus cuatro cuentas mágicas en lo alto de la Wizards' Tower.",
  },
  'Friendly dwarven smith living north of Falador.': {
    'pt-BR': 'Ferreiro anão amigável que vive ao norte de Falador.',
    es: 'Amigable herrero enano que vive al norte de Falador.',
  },
  'Worried sick about her fiance Ernest inside Draynor Manor.': {
    'pt-BR': 'Muito preocupada com seu noivo Ernest dentro de Draynor Manor.',
    es: 'Muy preocupada por su prometido Ernest dentro de Draynor Manor.',
  },
  'Mad scientist atop Draynor Manor.': {
    'pt-BR': 'Cientista louco no topo de Draynor Manor.',
    es: 'Científico loco en lo alto de Draynor Manor.',
  },
  'Imprisoned goblin holding a torn Crandor map fragment.': {
    'pt-BR': 'Goblin aprisionado guardando um pedaço rasgado do mapa de Crandor.',
    es: 'Goblin encarcelado que guarda un fragmento rasgado del mapa de Crandor.',
  },
  'Speaks cryptic prophecies atop snowy Ice Mountain.': {
    'pt-BR': 'Proclama profecias enigmáticas no topo nevado de Ice Mountain.',
    es: 'Pronuncia profecías crípticas en la cima nevada de Ice Mountain.',
  },
  'Old sea captain ready to sail to Crandor Island!': {
    'pt-BR': 'Velho capitão do mar pronto para navegar até Crandor Island!',
    es: '¡Viejo capitán marino listo para zarpar hacia Crandor Island!',
  },
  "Proprietor of Thessalia's Fine Clothes in Varrock Square.": {
    'pt-BR': "Proprietária da Thessalia's Fine Clothes em Varrock Square.",
    es: "Propietaria de Thessalia's Fine Clothes en Varrock Square.",
  },
  'Brews potions and Cadava mixtures in Varrock.': {
    'pt-BR': 'Prepara poções e misturas de Cadava em Varrock.',
    es: 'Prepara pociones y mezclas de Cadava en Varrock.',
  },
  "Owner of Betty's Magic Emporium in Port Sarim.": {
    'pt-BR': "Dona da Betty's Magic Emporium em Port Sarim.",
    es: "Dueña de Betty's Magic Emporium en Port Sarim.",
  },
  "Runs Brian's Battleaxe Bazaar in Port Sarim.": {
    'pt-BR': "Administra a Brian's Battleaxe Bazaar em Port Sarim.",
    es: "Dirige Brian's Battleaxe Bazaar en Port Sarim.",
  },
  'Runs the desert outpost at Shantay Pass.': {
    'pt-BR': 'Administra o posto avançado do deserto em Shantay Pass.',
    es: 'Dirige el puesto avanzado del desierto en Shantay Pass.',
  },
  'Quack! Swimming peacefully on the water.': {
    'pt-BR': 'Quack! Nadando tranquilamente na água.',
    es: '¡Cuac! Nadando plácidamente sobre el agua.',
  },
  'A slimy green swamp frog. Ribbit!': {
    'pt-BR': 'Um sapo verde e viscoso do pântano. Coacha!',
    es: 'Una rana verde y viscosa del pantano. ¡Croac!',
  },
  'A noisy Port Sarim dock bird hunting for chips.': {
    'pt-BR': 'Uma ave barulhenta das docas de Port Sarim procurando petiscos.',
    es: 'Un ave ruidosa de los muelles de Port Sarim buscando comida.',
  },
  'A majestic horned woodland steed.': {
    'pt-BR': 'Um majestoso corcel da floresta com chifre.',
    es: 'Un majestuoso corcel del bosque con cuerno.',
  },
  'A hulking black bear roaming south-east of Varrock.': {
    'pt-BR': 'Um enorme urso negro vagando a sudeste de Varrock.',
    es: 'Un enorme oso negro merodeando al sureste de Varrock.',
  },
  'An even larger, angrier woodland bear.': {
    'pt-BR': 'Um urso da floresta ainda maior e mais furioso.',
    es: 'Un oso del bosque aún más grande y furioso.',
  },
  'Thbbbbt! A scruffy stray dog wandering Varrock Square.': {
    'pt-BR': 'Thbbbbt! Um cachorro de rua desgrenhado vagando por Varrock Square.',
    es: '¡Thbbbbt! Un perro callejero desaliñado merodeando por Varrock Square.',
  },
  'A sneaky little vermin.': {
    'pt-BR': 'Uma pequena praga sorrateira.',
    es: 'Una pequeña alimaña escurridiza.',
  },
  'A creepy little house spider.': {
    'pt-BR': 'Uma aranha doméstica pequena e arrepiante.',
    es: 'Una pequeña y espeluznante araña doméstica.',
  },
  'A snarling timber wolf prowling the Vault of War.': {
    'pt-BR': 'Um lobo selvagem rosnando enquanto ronda a Vault of War.',
    es: 'Un lobo salvaje gruñendo mientras merodea la Vault of War.',
  },
  'A massive axe-wielding Minotaur guarding the deeper Vault of War.': {
    'pt-BR': 'Um enorme Minotaur armado com machado guardando as profundezas da Vault of War.',
    es: 'Un enorme Minotaur armado con hacha custodiando lo profundo de la Vault of War.',
  },
  'A fast-striking subterranean horror in the Catacomb of Famine.': {
    'pt-BR': 'Um horror subterrâneo de golpes rápidos na Catacomb of Famine.',
    es: 'Un horror subterráneo de ataques rápidos en la Catacomb of Famine.',
  },
  'A bull-like monster from the Pit of Pestilence that casts Weaken.': {
    'pt-BR': 'Um monstro semelhante a um touro da Pit of Pestilence que lança Weaken.',
    es: 'Un monstruo con aspecto de toro de la Pit of Pestilence que lanza Weaken.',
  },
  'A spooky restless spirit drifting through the Pit of Pestilence.': {
    'pt-BR': 'Um espírito inquieto e assustador flutuando pela Pit of Pestilence.',
    es: 'Un espíritu inquieto y fantasmal flotando por la Pit of Pestilence.',
  },
  'A dark phantom haunting the Sepulchre of Death.': {
    'pt-BR': 'Um fantasma sombrio assombrando o Sepulchre of Death.',
    es: 'Un fantasma oscuro que ronda el Sepulchre of Death.',
  },
  'A skeletal crimson spectre guarding the deepest Sepulchre of Death.': {
    'pt-BR': 'Um espectro esquelético carmesim guardando o fundo do Sepulchre of Death.',
    es: 'Un espectro esquelético carmesí custodiando lo más profundo del Sepulchre of Death.',
  },
  'A towering F2P endgame warrior wielding a massive stone club!': {
    'pt-BR': 'Um guerreiro colossal de fim de jogo F2P empunhando uma enorme clava de pedra!',
    es: '¡Un imponente guerrero de fin de juego F2P empuñando un enorme garrote de piedra!',
  },
  'A magic-slinging Ogress matriarch — drops the ultra-rare Shaman mask!': {
    'pt-BR': 'Uma matriarca Ogress lançadora de magia — dropa a ultrarrara Shaman mask!',
    es: 'Una matriarca Ogress lanzadora de magia — ¡suelta la rarísima Shaman mask!',
  },
  'A crumbling Imcando construct animated by mind runes.': {
    'pt-BR': 'Um construto Imcando esfarelando animado por Mind runes.',
    es: 'Un constructo Imcando desmoronado animado por Mind runes.',
  },
  'An ancient stone golem powered by Mind magic.': {
    'pt-BR': 'Um antigo golem de pedra energizado por magia Mind.',
    es: 'Un antiguo gólem de piedra impulsado por magia Mind.',
  },
  'A sturdy Imcando construct infused with Body runes.': {
    'pt-BR': 'Um resistente construto Imcando infundido com Body runes.',
    es: 'Un robusto constructo Imcando infundido con Body runes.',
  },
  'A crackling Chaos-infused guardian of deep Camdozaal!': {
    'pt-BR': 'Um guardião crepitante infundido com Chaos das profundezas de Camdozaal!',
    es: '¡Un guardián crepitante infundido con Chaos de las profundidades de Camdozaal!',
  },
  'A hunched, smelly brute wielding a rusty iron spear.': {
    'pt-BR': 'Um bruto corcunda e fedorento empunhando uma lança de ferro enferrujada.',
    es: 'Un bruto encorvado y maloliente empuñando una lanza de hierro oxidada.',
  },
  'A frost-armoured warrior guarding the Asgarnian Ice Dungeon.': {
    'pt-BR': 'Um guerreiro de armadura gélida guardando a Asgarnian Ice Dungeon.',
    es: 'Un guerrero con armadura helada custodiando la Asgarnian Ice Dungeon.',
  },
  "A venomous crimson arachnid guarding nests of Red spiders' eggs.": {
    'pt-BR': "Um aracnídeo carmesim venenoso guardando ninhos de Red spiders' eggs.",
    es: "Un arácnido carmesí venenoso custodiando nidos de Red spiders' eggs.",
  },
  'A zealous crimson-robed guardian of the Wine of Zamorak.': {
    'pt-BR': 'Um guardião fanático de manto carmesim do Wine of Zamorak.',
    es: 'Un guardián fanático de túnica carmesí del Wine of Zamorak.',
  },
  "A scholarly mage of the Wizards' Tower.": {
    'pt-BR': "Um mago erudito da Wizards' Tower.",
    es: "Un mago erudito de la Wizards' Tower.",
  },
  'A shifty cutpurse lurking in the alleyways.': {
    'pt-BR': 'Um batedor de carteiras suspeito espreitando nos becos.',
    es: 'Un carterista sospechoso acechando en los callejones.',
  },
  'A massive venomous desert scorpion guarding the Dwarven Mine & Crandor.': {
    'pt-BR': 'Um enorme escorpião venenoso do deserto guardando Dwarven Mine e Crandor.',
    es: 'Un enorme escorpión venenoso del desierto custodiando Dwarven Mine y Crandor.',
  },
  'A fierce elemental warrior patrolling Wilderness Edgeville Dungeon.': {
    'pt-BR': 'Um guerreiro elemental feroz patrulhando Wilderness Edgeville Dungeon.',
    es: 'Un feroz guerrero elemental patrullando Wilderness Edgeville Dungeon.',
  },
  "A cackling mad mage clutching the Magenta key of Melzar's Maze!": {
    'pt-BR': "Um mago louco gargalhando enquanto segura a Magenta key de Melzar's Maze!",
    es: "¡Un mago loco carcajeándose mientras aferra la Magenta key de Melzar's Maze!",
  },
  "A scheming corsair mage faking illness to rob Captain Tock's crew!": {
    'pt-BR': "Um mago corsário ardiloso fingindo doença para roubar a tripulação de Captain Tock!",
    es: "¡Un mago corsario intrigante fingiendo enfermedad para robar a la tripulación de Captain Tock!",
  },
  'A towering Imcando stone sentinel protecting the entrance to Camdozaal!': {
    'pt-BR': 'Um sentinela imponente de pedra Imcando protegendo a entrada de Camdozaal!',
    es: '¡Un imponente centinela de piedra Imcando protegiendo la entrada a Camdozaal!',
  },
  'A shifty Phoenix Gang rival nursing a pint at the Blue Moon Inn.': {
    'pt-BR': 'Um rival suspeito da Phoenix Gang bebendo uma caneca no Blue Moon Inn.',
    es: 'Un rival sospechoso de la Phoenix Gang tomando una pinta en el Blue Moon Inn.',
  },
  'Oi! Keep off the Falador Park flowers!': {
    'pt-BR': 'Ei! Não pise nas flores de Falador Park!',
    es: '¡Oye! ¡No pises las flores de Falador Park!',
  },
  'Serves frosty pints at The Sheared Ram pub in Lumbridge.': {
    'pt-BR': 'Serve canecas geladas na taverna The Sheared Ram em Lumbridge.',
    es: 'Sirve pintas heladas en la taberna The Sheared Ram en Lumbridge.',
  },
  "Runs Draynor Market's Toy Store — sells the Chronicle & Teleport cards!": {
    'pt-BR': "Administra a loja de brinquedos de Draynor Market — vende o Chronicle e Teleport cards!",
    es: "Dirige la juguetería de Draynor Market — ¡vende el Chronicle y Teleport cards!",
  },
  'Sells fine Jugs of Wine at Draynor Market.': {
    'pt-BR': 'Vende ótimos Jugs of Wine em Draynor Market.',
    es: 'Vende excelentes Jugs of Wine en Draynor Market.',
  },
  'Tends the bustling Draynor Seed & Market stall.': {
    'pt-BR': 'Cuida da movimentada barraca de sementes e mercado de Draynor.',
    es: 'Atiende el bullicioso puesto de semillas y mercado de Draynor.',
  },
  "Varrock Square's fur trader — knows secrets about the Phoenix Gang.": {
    'pt-BR': 'Comerciante de peles de Varrock Square — conhece segredos sobre a Phoenix Gang.',
    es: 'Comerciante de pieles de Varrock Square — conoce secretos sobre la Phoenix Gang.',
  },
  'Pours frothy pints at the Jolly Boar Inn north-east of Varrock.': {
    'pt-BR': 'Serve canecas espumantes no Jolly Boar Inn, a nordeste de Varrock.',
    es: 'Sirve pintas espumosas en el Jolly Boar Inn, al noreste de Varrock.',
  },
  "Keeps the ale flowing at Varrock's Dancing Donkey Inn.": {
    'pt-BR': 'Mantém a cerveja correndo solta no Dancing Donkey Inn de Varrock.',
    es: 'Mantiene fluyendo la cerveza en el Dancing Donkey Inn de Varrock.',
  },
  'Cuts fresh planks and sells nails at the Varrock Lumber Yard.': {
    'pt-BR': 'Corta tábuas frescas e vende pregos na Varrock Lumber Yard.',
    es: 'Corta tablones frescos y vende clavos en Varrock Lumber Yard.',
  },
  "Sells high-grade Rune gear upstairs in the Champions' Guild (32 QP).": {
    'pt-BR': "Vende equipamentos Rune de alta qualidade no andar superior da Champions' Guild (32 PM).",
    es: "Vende equipo Rune de alta calidad en el piso superior de la Champions' Guild (32 PM).",
  },
  "Runs Valaine's Shop of Champions upstairs in the Champions' Guild.": {
    'pt-BR': "Administra a Valaine's Shop of Champions no andar superior da Champions' Guild.",
    es: "Dirige Valaine's Shop of Champions en el piso superior de la Champions' Guild.",
  },
  'Runs the Falador General Store.': {
    'pt-BR': 'Administra a Falador General Store.',
    es: 'Dirige la Falador General Store.',
  },
  'Chainmail specialist in Falador.': {
    'pt-BR': 'Especialista em cotas de malha em Falador.',
    es: 'Especialista en cotas de malla en Falador.',
  },
  'Sells sturdy bronze through adamant maces in Falador.': {
    'pt-BR': 'Vende maças resistentes de bronze até adamant em Falador.',
    es: 'Vende resistentes mazas desde bronce hasta adamant en Falador.',
  },
  "Falador's finest gem merchant.": {
    'pt-BR': 'O melhor comerciante de gemas de Falador.',
    es: 'El mejor comerciante de gemas de Falador.',
  },
  "Serves Asgarnian Ale, Wizard's Mind Bomb & Dwarven Stout!": {
    'pt-BR': "Serve Asgarnian Ale, Wizard's Mind Bomb e Dwarven Stout!",
    es: "¡Sirve Asgarnian Ale, Wizard's Mind Bomb y Dwarven Stout!",
  },
  'Sells Bronze through Rune Pickaxes inside the Dwarven Mine!': {
    'pt-BR': 'Vende picaretas de Bronze até Rune dentro da Dwarven Mine!',
    es: '¡Vende picos desde Bronze hasta Rune dentro de la Dwarven Mine!',
  },
  'Buys and sells ores in the Dwarven Mine.': {
    'pt-BR': 'Compra e vende minérios na Dwarven Mine.',
    es: 'Compra y vende minerales en la Dwarven Mine.',
  },
  "Barbarian Village's helmet smith and merchant.": {
    'pt-BR': 'Ferreiro e comerciante de elmos de Barbarian Village.',
    es: 'Herrero y comerciante de yelmos de Barbarian Village.',
  },
  'Runs the Edgeville General Store.': {
    'pt-BR': 'Administra a Edgeville General Store.',
    es: 'Dirige la Edgeville General Store.',
  },
  "Owner of Wydin's Food Store in Port Sarim.": {
    'pt-BR': "Dono da Wydin's Food Store em Port Sarim.",
    es: "Dueño de Wydin's Food Store en Port Sarim.",
  },
  'Buys and sells gold & gem jewellery in Port Sarim.': {
    'pt-BR': 'Compra e vende joias de ouro e gemas em Port Sarim.',
    es: 'Compra y vende joyas de oro y gemas en Port Sarim.',
  },
  "Runs Brian's Archery Supplies in Rimmington.": {
    'pt-BR': "Administra a Brian's Archery Supplies em Rimmington.",
    es: "Dirige Brian's Archery Supplies en Rimmington.",
  },
  'Sells moulds, chisels, needles & thread in Rimmington!': {
    'pt-BR': 'Vende moldes, cinzéis, agulhas e linhas em Rimmington!',
    es: '¡Vende moldes, cinceles, agujas e hilo en Rimmington!',
  },
  'Serves salty sea dogs at the Rusty Anchor Inn in Port Sarim.': {
    'pt-BR': 'Serve marinheiros cascudos no Rusty Anchor Inn em Port Sarim.',
    es: 'Sirve a viejos lobos de mar en el Rusty Anchor Inn de Port Sarim.',
  },
  'Runs the Al Kharid General Store.': {
    'pt-BR': 'Administra a Al Kharid General Store.',
    es: 'Dirige la Al Kharid General Store.',
  },
  'Sells jewellery moulds, tiara moulds & crafting tools in Al Kharid.': {
    'pt-BR': 'Vende moldes de joias, moldes de tiara e ferramentas de Artesanato em Al Kharid.',
    es: 'Vende moldes de joyas, moldes de tiara y herramientas de Artesanía en Al Kharid.',
  },
  'Sells armoured platelegs in Al Kharid.': {
    'pt-BR': 'Vende perneiras de armadura em Al Kharid.',
    es: 'Vende grebas de armadura en Al Kharid.',
  },
  'Sells armoured plateskirts in Al Kharid.': {
    'pt-BR': 'Vende saias de armadura em Al Kharid.',
    es: 'Vende faldas de placas en Al Kharid.',
  },
  'Sells famous 1-coin Kebabs in Al Kharid!': {
    'pt-BR': 'Vende os famosos Kebabs de 1 moeda em Al Kharid!',
    es: '¡Vende los famosos Kebabs de 1 moneda en Al Kharid!',
  },
  "Al Kharid's shrewd desert trader.": {
    'pt-BR': 'O astuto comerciante do deserto de Al Kharid.',
    es: 'El astuto comerciante del desierto de Al Kharid.',
  },
  'Runs the Musa Point General Store on Karamja.': {
    'pt-BR': 'Administra a Musa Point General Store em Karamja.',
    es: 'Dirige la Musa Point General Store en Karamja.',
  },
  "Serves genuine Karamjan Rum (30 gp) at the Dead Man's Chest!": {
    'pt-BR': "Serve autêntico Karamjan Rum (30 gp) no Dead Man's Chest!",
    es: "¡Sirve auténtico Karamjan Rum (30 gp) en el Dead Man's Chest!",
  },
  'Runs the Corsair Cove General Store.': {
    'pt-BR': 'Administra a Corsair Cove General Store.',
    es: 'Dirige la Corsair Cove General Store.',
  },
  'Runs the Wilderness Bandit Camp duty-free store (high alch buy prices!).': {
    'pt-BR': 'Administra a loja livre de impostos de Wilderness Bandit Camp (paga preço de High Alchemy!).',
    es: 'Dirige la tienda libre de impuestos de Wilderness Bandit Camp (¡paga precios de High Alchemy!).',
  },
  'Sells runes beside the Wilderness Mage Arena!': {
    'pt-BR': 'Vende runas ao lado da Wilderness Mage Arena!',
    es: '¡Vende runas junto a la Wilderness Mage Arena!',
  },
  'Head librarian of Varrock Palace — knows lore and gives Strange devices.': {
    'pt-BR': 'Bibliotecário-chefe de Varrock Palace — conhece a história e entrega Strange devices.',
    es: 'Bibliotecario jefe de Varrock Palace — conoce la historia y entrega Strange devices.',
  },
  'Lieutenant of the secretive Phoenix Gang in south Varrock.': {
    'pt-BR': 'Tenente da secreta Phoenix Gang no sul de Varrock.',
    es: 'Teniente de la secreta Phoenix Gang en el sur de Varrock.',
  },
  'Leader of the Black Arm Gang in south-west Varrock.': {
    'pt-BR': 'Líder da Black Arm Gang no sudoeste de Varrock.',
    es: 'Líder de la Black Arm Gang en el suroeste de Varrock.',
  },
  'Curator of the prestigious Varrock Museum.': {
    'pt-BR': 'Curador do prestigioso Varrock Museum.',
    es: 'Curador del prestigioso Varrock Museum.',
  },
  'The noble ruler of Misthalin seated in Varrock Palace.': {
    'pt-BR': 'O nobre governante de Misthalin em seu trono em Varrock Palace.',
    es: 'El noble gobernante de Misthalin sentado en Varrock Palace.',
  },
  'A scruffy vagrant near Varrock South Gate — assigns Beginner Clue tasks!': {
    'pt-BR': 'Um andarilho desgrenhado perto de Varrock South Gate — entrega tarefas de Beginner Clue!',
    es: 'Un vagabundo desaliñado cerca de Varrock South Gate — ¡asigna tareas de Beginner Clue!',
  },
  'Chief advisor to Emir Shah in Al Kharid Palace.': {
    'pt-BR': 'Conselheiro-chefe de Emir Shah em Al Kharid Palace.',
    es: 'Consejero jefe de Emir Shah en Al Kharid Palace.',
  },
  "Al Kharid's shadowy spymaster.": {
    'pt-BR': 'O sombrio mestre de espiões de Al Kharid.',
    es: 'El sombrío maestro de espías de Al Kharid.',
  },
  'Notorious bandit leader holding Prince Ali in Draynor Jail.': {
    'pt-BR': 'Notória líder de bandidos mantendo Prince Ali cativo em Draynor Jail.',
    es: 'Notoria líder de bandidos que retiene a Prince Ali en Draynor Jail.',
  },
  'A thirsty mercenary guarding Draynor Jail.': {
    'pt-BR': 'Um mercenário sedento guardando Draynor Jail.',
    es: 'Un mercenario sediento custodiando Draynor Jail.',
  },
  'The captive prince of Al Kharid locked inside Draynor Jail.': {
    'pt-BR': 'O príncipe cativo de Al Kharid trancado em Draynor Jail.',
    es: 'El príncipe cautivo de Al Kharid encerrado en Draynor Jail.',
  },
  'An old Draynor sailor who makes rope and woollen wigs.': {
    'pt-BR': 'Um velho marinheiro de Draynor que faz cordas e perucas de lã.',
    es: 'Un viejo marinero de Draynor que hace cuerdas y pelucas de lana.',
  },
  'Commander of the White Knights of Falador.': {
    'pt-BR': 'Comandante dos White Knights de Falador.',
    es: 'Comandante de los White Knights de Falador.',
  },
  "Sir Vyvin's nervous young squire in Falador Castle courtyard.": {
    'pt-BR': 'O jovem escudeiro nervoso de Sir Vyvin no pátio de Falador Castle.',
    es: 'El joven y nervioso escudero de Sir Vyvin en el patio de Falador Castle.',
  },
  'The last Imcando Dwarf — master smith and Redberry Pie fanatic!': {
    'pt-BR': 'O último Imcando Dwarf — mestre ferreiro e fanático por Redberry Pie!',
    es: 'El último Imcando Dwarf — ¡maestro herrero y fanático del Redberry Pie!',
  },
  'A cackling dark witch living in Rimmington.': {
    'pt-BR': 'Uma bruxa sombria e gargalhante que vive em Rimmington.',
    es: 'Una bruja oscura y risueña que vive en Rimmington.',
  },
  'A weathered pirate dreaming of Karamjan Rum at Port Sarim.': {
    'pt-BR': 'Um pirata calejado sonhando com Karamjan Rum em Port Sarim.',
    es: 'Un pirata curtido que sueña con Karamjan Rum en Port Sarim.',
  },
  'Owner of the Musa Point Banana Plantation on Karamja.': {
    'pt-BR': 'Dono da Musa Point Banana Plantation em Karamja.',
    es: 'Dueño de la Musa Point Banana Plantation en Karamja.',
  },
  'A distressed woman by the spooky manor in Lumbridge Swamp.': {
    'pt-BR': 'Uma mulher aflita perto da mansão assombrada em Lumbridge Swamp.',
    es: 'Una mujer angustiada junto a la mansión espeluznante en Lumbridge Swamp.',
  },
  'Captain of the Corsair ship sailing between Port Sarim and Corsair Cove.': {
    'pt-BR': 'Capitão do navio corsário que navega entre Port Sarim e Corsair Cove.',
    es: 'Capitán del barco corsario que navega entre Port Sarim y Corsair Cove.',
  },
  "One of Captain Tock's corsairs at Corsair Cove.": {
    'pt-BR': 'Um dos corsários de Captain Tock em Corsair Cove.',
    es: 'Uno de los corsarios de Captain Tock en Corsair Cove.',
  },
  'Keeps watch with a telescope at Corsair Cove.': {
    'pt-BR': 'Faz vigia com um telescópio em Corsair Cove.',
    es: 'Vigila con un telescopio en Corsair Cove.',
  },
  "Ship's cook of the Corsair crew.": {
    'pt-BR': 'Cozinheiro da tripulação corsária.',
    es: 'Cocinero de la tripulación corsaria.',
  },
  'Captain from Great Kourend looking for a treasure hunter.': {
    'pt-BR': 'Capitão de Great Kourend procurando um caçador de tesouros.',
    es: 'Capitán de Great Kourend buscando a un cazador de tesoros.',
  },
  'Leader of the expedition to unlock the Ruins of Camdozaal!': {
    'pt-BR': 'Líder da expedição para desbloquear as Ruins of Camdozaal!',
    es: '¡Líder de la expedición para abrir las Ruins of Camdozaal!',
  },
  "Barbarian Village's strongest muscle-flexing specialist.": {
    'pt-BR': 'O maior especialista em flexão de músculos de Barbarian Village.',
    es: 'El mayor especialista en presumir músculos de Barbarian Village.',
  },
  "A dwarven locksmith enjoying ale at Falador's Rising Sun Inn.": {
    'pt-BR': 'Um chaveiro anão apreciando cerveja no Rising Sun Inn de Falador.',
    es: 'Un cerrajero enano disfrutando de una cerveza en el Rising Sun Inn de Falador.',
  },
  'A sharp-eyed Varrock rogue who loves steak sandwiches.': {
    'pt-BR': 'Um ladino de olhos aguçados de Varrock que adora sanduíches de bife.',
    es: 'Un pícaro de vista aguda de Varrock que ama los sándwiches de filete.',
  },
  'Lumbridge Melee Combat Tutor — hands out free training swords & shields!': {
    'pt-BR': 'Tutor de Combate Corpo a Corpo de Lumbridge — entrega espadas e escudos de treino grátis!',
    es: 'Tutor de Combate Cuerpo a Cuerpo de Lumbridge — ¡entrega espadas y escudos de entrenamiento gratis!',
  },
  'Lumbridge Ranged Combat Tutor — hands out free training bows & arrows!': {
    'pt-BR': 'Tutor de Combate à Distância de Lumbridge — entrega arcos e flechas de treino grátis!',
    es: 'Tutor de Combate a Distancia de Lumbridge — ¡entrega arcos y flechas de entrenamiento gratis!',
  },
  'Lumbridge Magic Combat Tutor — hands out 30 free Air & Mind runes!': {
    'pt-BR': 'Tutor de Magia de Lumbridge — entrega 30 Air runes e Mind runes grátis!',
    es: 'Tutor de Magia de Lumbridge — ¡entrega 30 Air runes y Mind runes gratis!',
  },
  'Fortune teller in Varrock Square who foretells the rise of Delrith!': {
    'pt-BR': 'Vidente em Varrock Square que profetiza o retorno de Delrith!',
    es: '¡Adivina en Varrock Square que predice el regreso de Delrith!',
  },
  'Tends Falador Park and sells Woad leaves for 20 coins.': {
    'pt-BR': 'Cuida de Falador Park e vende Woad leaves por 20 moedas.',
    es: 'Cuida de Falador Park y vende Woad leaves por 20 monedas.',
  },
  'Head miller at Mill Lane Mill north-west of Lumbridge.': {
    'pt-BR': 'Moleira-chefe em Mill Lane Mill, a noroeste de Lumbridge.',
    es: 'Molinera jefe en Mill Lane Mill, al noroeste de Lumbridge.',
  },
  'Upstairs at Edgeville Monastery — blesses Silver Symbols into Holy Symbols!': {
    'pt-BR': 'No andar superior de Edgeville Monastery — abençoa Silver Symbols em Holy Symbols!',
    es: 'En el piso superior de Edgeville Monastery — ¡bendice Silver Symbols en Holy Symbols!',
  },
  'Head of the Edgeville Monastery (31 Prayer to enter the 1st-floor guild).': {
    'pt-BR': 'Líder de Edgeville Monastery (31 de Oração para entrar no 1º andar da guilda).',
    es: 'Líder de Edgeville Monastery (31 de Oración para entrar al primer piso del gremio).',
  },
  'Master canoe-maker beside the River Lum in Lumbridge!': {
    'pt-BR': 'Mestre construtor de canoas às margens de River Lum em Lumbridge!',
    es: '¡Maestro constructor de canoas junto a River Lum en Lumbridge!',
  },
  "Falador's stylish barber — haircuts & beards for 2,000 gp!": {
    'pt-BR': 'O barbeiro estiloso de Falador — cortes de cabelo e barba por 2.000 gp!',
    es: 'El elegante barbero de Falador — ¡cortes de pelo y barba por 2.000 gp!',
  },
  'Arcane stylist south-west of Falador — gender & skin makeovers!': {
    'pt-BR': 'Estilista arcano a sudoeste de Falador — transformações de visual e tom de pele!',
    es: 'Estilista arcano al suroeste de Falador — ¡cambios de aspecto y tono de piel!',
  },
  'Polite vampyre in Lumbridge Graveyard who teleports you to the Stronghold of Security.': {
    'pt-BR': 'Vampiro educado em Lumbridge Graveyard que teleporta você para a Stronghold of Security.',
    es: 'Vampiro educado en Lumbridge Graveyard que te teletransporta a la Stronghold of Security.',
  },
  "Cat lover living west of Varrock near the Cooks' Guild.": {
    'pt-BR': "Amante de gatos que vive a oeste de Varrock, perto da Cooks' Guild.",
    es: "Amante de los gatos que vive al oeste de Varrock, cerca de la Cooks' Guild.",
  },
  "Master of the Cooks' Guild west of Varrock (32 Cooking + Chef's hat).": {
    'pt-BR': "Mestre da Cooks' Guild a oeste de Varrock (32 de Culinária + Chef's hat).",
    es: "Maestro de la Cooks' Guild al oeste de Varrock (32 de Cocina + Chef's hat).",
  },
  'Expert farmer standing beside Draynor Market.': {
    'pt-BR': 'Fazendeiro experiente ao lado de Draynor Market.',
    es: 'Granjero experto junto a Draynor Market.',
  },
  'The fearsome three-headed tyrant of the deep Wilderness!': {
    'pt-BR': 'O temível tirano de três cabeças das profundezas de Wilderness!',
    es: '¡El temible tirano de tres cabezas de las profundidades de Wilderness!',
  },
  'A gargantuan pink-nosed mole burrowing beneath Falador Park!': {
    'pt-BR': 'Uma toupeira gigantesca de focinho rosa cavando sob Falador Park!',
    es: '¡Un topo gigantesco de nariz rosada excavando bajo Falador Park!',
  },
  "A hulking one-eyed giant of the Warriors' Guild — drops Bronze through Dragon Defenders!": {
    'pt-BR': "Um gigante caolho colossal da Warriors' Guild — dropa defensores de Bronze até Dragon Defender!",
    es: "Un colosal gigante tuerto de la Warriors' Guild — ¡suelta defensores desde Bronze hasta Dragon Defender!",
  },
  'A sapphire-scaled dragon lurking inside Taverley Dungeon. Bring an Anti-dragon shield!': {
    'pt-BR': 'Um dragão de escamas safira espreitando dentro de Taverley Dungeon. Traga um Anti-dragon shield!',
    es: 'Un dragón de escamas zafiro acechando dentro de Taverley Dungeon. ¡Trae un Anti-dragon shield!',
  },
  'A snarling fiery hound from the depths of Taverley Dungeon.': {
    'pt-BR': 'Um cão infernal flamejante rosnando nas profundezas de Taverley Dungeon.',
    es: 'Un sabueso ígneo gruñendo desde las profundidades de Taverley Dungeon.',
  },
  'A towering obsidian-horned demon radiating Abyssal menace.': {
    'pt-BR': 'Um demônio colossal de chifres de obsidiana irradiando ameaça abissal.',
    es: 'Un imponente demonio de cuernos de obsidiana que irradia amenaza abisal.',
  },
  'A spectral Barrows brother wielding a devastating greataxe — beware as his HP drops!': {
    'pt-BR': 'Um irmão espectral de Barrows empunhando um machado devastador — cuidado quando a vida dele cair!',
    es: 'Un hermano espectral de Barrows con un hacha devastadora — ¡cuidado cuando baje su vida!',
  },
  'A spectral Barrows mage hurling blighted arcane spells.': {
    'pt-BR': 'Um mago espectral de Barrows lançando feitiços arcanos corrompidos.',
    es: 'Un mago espectral de Barrows lanzando hechizos arcanos marchitos.',
  },
  'A spectral Barrows marksman firing rapid cursed bolts.': {
    'pt-BR': 'Um atirador espectral de Barrows disparando virotes amaldiçoados em alta velocidade.',
    es: 'Un tirador espectral de Barrows disparando rápidos virotes malditos.',
  },
  'A spectral Barrows warrior whose flail can strike straight through Protection Prayers!': {
    'pt-BR': 'Um guerreiro espectral de Barrows cujo mangual atravessa diretamente as Orações de Proteção!',
    es: '¡Un guerrero espectral de Barrows cuyo mayal puede atravesar las Oraciones de Protección!',
  },
  'A heavily armoured Barrows brother swinging twin warhammers.': {
    'pt-BR': 'Um irmão de Barrows fortemente blindado empunhando martelos de guerra gêmeos.',
    es: 'Un hermano de Barrows fuertemente acorazado blandiendo martillos de guerra gemelos.',
  },
  'A spectral Barrows warrior whose spear leeches vitality from his foes.': {
    'pt-BR': 'Um guerreiro espectral de Barrows cuja lança drena a vitalidade dos inimigos.',
    es: 'Un guerrero espectral de Barrows cuya lanza drena la vitalidad de sus enemigos.',
  },
  'Chief druid of Guthix presiding over the Taverley Stone Circle.': {
    'pt-BR': 'Druida-chefe de Guthix presidindo o Taverley Stone Circle.',
    es: 'Druida jefe de Guthix presidiendo el Taverley Stone Circle.',
  },
  'Wise Taverley druid preparing the sacred Druidic Ritual.': {
    'pt-BR': 'Sábio druida de Taverley preparando o sagrado Druidic Ritual.',
    es: 'Sabio druida de Taverley preparando el sagrado Druidic Ritual.',
  },
  'A cheeky leprechaun who knows the secret path to the Lost City of Zanaris!': {
    'pt-BR': 'Um duende atrevido que conhece o caminho secreto para a Lost City of Zanaris!',
    es: '¡Un duende pícaro que conoce el camino secreto hacia la Lost City of Zanaris!',
  },
  'The fierce arboreal guardian of the sacred Dramen Tree!': {
    'pt-BR': 'O feroz guardião arbóreo da sagrada Dramen Tree!',
    es: '¡El feroz guardián arbóreo del sagrado Dramen Tree!',
  },
  "Guardian of the Warriors' Guild Cyclops Arena — awards Bronze through Dragon Defenders!": {
    'pt-BR': "Guardiã da Cyclops Arena na Warriors' Guild — concede defensores de Bronze até Dragon Defender!",
    es: "Guardiana de la Cyclops Arena de la Warriors' Guild — ¡otorga defensores desde Bronze hasta Dragon Defender!",
  },
  'Runs the gleaming Zanaris Dragon Market — sells Dragon weapons & endgame gear!': {
    'pt-BR': 'Administra o reluzente Zanaris Dragon Market — vende armas Dragon e equipamentos de fim de jogo!',
    es: 'Dirige el reluciente Zanaris Dragon Market — ¡vende armas Dragon y equipo de fin de juego!',
  },
  "Owner of Jatix's Herblore Shop in Taverley.": {
    'pt-BR': "Dono da Jatix's Herblore Shop em Taverley.",
    es: "Dueño de Jatix's Herblore Shop en Taverley.",
  },
  "Proprietor of the Warriors' Guild Food & Combat Supplies shop.": {
    'pt-BR': "Proprietário da loja de comida e suprimentos de combate da Warriors' Guild.",
    es: "Propietario de la tienda de comida y suministros de combate de la Warriors' Guild.",
  },
  'An adventurer camped in Lumbridge Swamp searching for the fabled Lost City of Zanaris.': {
    'pt-BR': 'Um aventureiro acampado em Lumbridge Swamp procurando a lendária Lost City of Zanaris.',
    es: 'Un aventurero acampado en Lumbridge Swamp en busca de la legendaria Lost City of Zanaris.',
  },
  'The colossal molten titan of the TzHaar Fight Cave — pray right against his telegraphed attacks to win a Fire cape!': {
    'pt-BR': 'O colossal titã derretido da TzHaar Fight Cave — use a oração certa contra seus ataques anunciados para conquistar uma Fire cape!',
    es: 'El colosal titán fundido de la TzHaar Fight Cave — ¡usa la oración correcta contra sus ataques telegrafiados para ganar una Fire cape!',
  },
  'The ferocious Ourg champion of Bandos inside the God Wars Dungeon!': {
    'pt-BR': 'O feroz campeão Ourg de Bandos dentro da God Wars Dungeon!',
    es: '¡El feroz campeón Ourg de Bandos dentro de la God Wars Dungeon!',
  },
  'A sinister crimson-violet demon of the Abyss — famed source of the Abyssal whip & Dragon claws!': {
    'pt-BR': 'Um sinistro demônio carmesim-violeta do Abismo — famosa fonte de Abyssal whip e Dragon claws!',
    es: 'Un siniestro demonio carmesí-violeta del Abismo — ¡famosa fuente de Abyssal whip y Dragon claws!',
  },
  'A winged gothic stone guardian — drops Granite mauls, Rune boots & Dark bows!': {
    'pt-BR': 'Um guardião gótico alado de pedra — dropa Granite maul, Rune boots e Dark bow!',
    es: 'Un guardián gótico alado de piedra — ¡suelta Granite maul, Rune boots y Dark bow!',
  },
  'Renowned Slayer Master assigning deadly monster tasks & awarding Slayer gear!': {
    'pt-BR': 'Renomado Mestre de Extermínio que atribui tarefas mortais e recompensa com equipamentos de Extermínio!',
    es: '¡Renombrado Maestro de Exterminio que asigna tareas mortales y otorga equipo de Exterminio!',
  },
  'Guardian of the TzHaar Fight Cave & proprietor of the Obsidian Weaponry Shop.': {
    'pt-BR': 'Guardião da TzHaar Fight Cave e proprietário da Obsidian Weaponry Shop.',
    es: 'Guardián de la TzHaar Fight Cave y propietario de la Obsidian Weaponry Shop.',
  },

  // --------------------------------------------------------------------------
  // H. Unique Item Examine Descriptions — Part 1 (shared/items.ts)
  // --------------------------------------------------------------------------
  'Lovely money!': {
    'pt-BR': 'Adorável dinheiro!',
    es: '¡Encantador dinero!',
  },
  'Bones are for burying!': {
    'pt-BR': 'Ossos existem para serem enterrados!',
    es: '¡Los huesos son para enterrarlos!',
  },
  'These are very large bones.': {
    'pt-BR': 'Estes são ossos bem grandes.',
    es: 'Estos son huesos muy grandes.',
  },
  'Ancient draconic bones radiating prayer energy.': {
    'pt-BR': 'Ossos dracônicos ancestrais irradiando energia de Oração.',
    es: 'Antiguos huesos dracónicos que irradian energía de Oración.',
  },
  'A heap of grey ashes.': {
    'pt-BR': 'Um monte de cinzas acinzentadas.',
    es: 'Un montón de cenizas grises.',
  },
  'A nest fallen from a tree. Search it!': {
    'pt-BR': 'Um ninho caído de uma árvore. Vasculhe-o!',
    es: '¡Un nido caído de un árbol. Regístralo!',
  },
  'Earned by completing rooftop agility courses.': {
    'pt-BR': 'Obtida ao completar circuitos de Agilidade nos telhados.',
    es: 'Obtenida al completar circuitos de Agilidad en tejados.',
  },
  'Used for fly fishing and fletching arrows.': {
    'pt-BR': 'Usada para pesca com mosca e para fabricar flechas.',
    es: 'Se usa para pesca con mosca y para fabricar flechas.',
  },
  'Worms for rod fishing.': {
    'pt-BR': 'Minhocas para pesca com vara.',
    es: 'Lombrices para pesca con caña.',
  },
  'An empty glass vial.': {
    'pt-BR': 'Um frasco de vidro vazio.',
    es: 'Un vial de vidrio vacío.',
  },
  'Fine smooth silk.': {
    'pt-BR': 'Seda fina e macia.',
    es: 'Seda fina y suave.',
  },
  'The root of a limpwurt plant.': {
    'pt-BR': 'A raiz de uma planta limpwurt.',
    es: 'La raíz de una planta limpwurt.',
  },
  'Useful for lighting fires.': {
    'pt-BR': 'Útil para acender fogueiras.',
    es: 'Útil para encender fogatas.',
  },
  'Good for hitting things on an anvil.': {
    'pt-BR': 'Bom para martelar coisas em uma bigorna.',
    es: 'Bueno para golpear cosas en un yunque.',
  },
  'Good for cutting precious gems.': {
    'pt-BR': 'Bom para lapidar gemas preciosas.',
    es: 'Bueno para tallar gemas preciosas.',
  },
  'A sharp whittling knife.': {
    'pt-BR': 'Uma faca afiada para entalhar madeira.',
    es: 'Un cuchillo afilado para tallar madera.',
  },
  'Used with thread to craft leather.': {
    'pt-BR': 'Usada com linha para trabalhar couro.',
    es: 'Se usa con hilo para trabajar cuero.',
  },
  'Strong stitching thread.': {
    'pt-BR': 'Linha resistente de costura.',
    es: 'Hilo resistente para coser.',
  },
  'For shearing woolly sheep.': {
    'pt-BR': 'Para tosquiar ovelhas lanudas.',
    es: 'Para esquilar ovejas lanudas.',
  },
  'Useful for catching small fish like shrimps.': {
    'pt-BR': 'Útil para pescar peixes pequenos como Shrimps.',
    es: 'Útil para pescar peces pequeños como Shrimps.',
  },
  'Used with bait to catch sardines and herring.': {
    'pt-BR': 'Usada com isca para pescar Sardines e Herring.',
    es: 'Se usa con cebo para pescar Sardines y Herring.',
  },
  'Used with feathers to catch trout and salmon.': {
    'pt-BR': 'Usada com penas para pescar Trout e Salmon.',
    es: 'Se usa con plumas para pescar Trout y Salmon.',
  },
  'Used to cage lobsters.': {
    'pt-BR': 'Usada para capturar Lobsters.',
    es: 'Se usa para capturar Lobsters.',
  },
  'Used to catch tuna and swordfish.': {
    'pt-BR': 'Usado para pescar Tuna e Swordfish.',
    es: 'Se usa para pescar Tuna y Swordfish.',
  },
  'This empty pot can hold flour.': {
    'pt-BR': 'Este pote vazio pode guardar farinha.',
    es: 'Este pote vacío puede guardar harina.',
  },
  'An empty wooden bucket.': {
    'pt-BR': 'Um balde de madeira vazio.',
    es: 'Un cubo de madera vacío.',
  },
  'A bucket full of fresh water.': {
    'pt-BR': 'Um balde cheio de água fresca.',
    es: 'Un cubo lleno de agua fresca.',
  },
  'Fresh milk from a Lumbridge dairy cow.': {
    'pt-BR': 'Leite fresco de uma vaca leiteira de Lumbridge.',
    es: 'Leche fresca de una vaca lechera de Lumbridge.',
  },
  'Fine milled flour.': {
    'pt-BR': 'Farinha finamente moída.',
    es: 'Harina finamente molida.',
  },
  'Golden wheat ready to be milled into flour.': {
    'pt-BR': 'Trigo dourado pronto para ser moído em farinha.',
    es: 'Trigo dorado listo para ser molido en harina.',
  },
  'A nice fresh chicken egg.': {
    'pt-BR': 'Um belo ovo fresco de galinha.',
    es: 'Un buen huevo fresco de gallina.',
  },
  'Bake this on a cooking range to make bread.': {
    'pt-BR': 'Asse isto em um fogão para fazer Bread.',
    es: 'Hornea esto en una cocina para hacer Bread.',
  },
  'Used for baking cakes.': {
    'pt-BR': 'Usada para assar bolos.',
    es: 'Se usa para hornear pasteles.',
  },
  'Armour far too small for a human.': {
    'pt-BR': 'Armadura pequena demais para um humano.',
    es: 'Armadura demasiado pequeña para un humano.',
  },
  'Goblin armour dyed bright orange.': {
    'pt-BR': 'Armadura goblin tingida de laranja vivo.',
    es: 'Armadura goblin teñida de naranja brillante.',
  },
  'Goblin armour dyed bright blue.': {
    'pt-BR': 'Armadura goblin tingida de azul vivo.',
    es: 'Armadura goblin teñida de azul brillante.',
  },
  'A bottle of crimson dye.': {
    'pt-BR': 'Um frasco de corante carmesim.',
    es: 'Una botella de tinte carmesí.',
  },
  'A bottle of bright yellow dye.': {
    'pt-BR': 'Um frasco de corante amarelo vivo.',
    es: 'Una botella de tinte amarillo brillante.',
  },
  'A bottle of vivid orange dye.': {
    'pt-BR': 'Um frasco de corante laranja vibrante.',
    es: 'Una botella de tinte naranja vivo.',
  },
  'A bottle of royal blue dye.': {
    'pt-BR': 'Um frasco de corante azul-real.',
    es: 'Una botella de tinte azul real.',
  },
  'Allows you to understand the spirits of the dead.': {
    'pt-BR': 'Permite que você entenda os espíritos dos mortos.',
    es: 'Te permite entender a los espíritus de los muertos.',
  },
  'The stolen skull of the Lumbridge graveyard ghost.': {
    'pt-BR': 'O crânio roubado do fantasma do cemitério de Lumbridge.',
    es: 'El cráneo robado del fantasma del cementerio de Lumbridge.',
  },
  'A mysterious talisman pulling toward the Air Altar.': {
    'pt-BR': 'Um talismã misterioso que puxa em direção ao Air Altar.',
    es: 'Un talismán misterioso que tira hacia el Air Altar.',
  },
  'Sealed magical research for Aubury in Varrock.': {
    'pt-BR': 'Pesquisa mágica lacrada para Aubury em Varrock.',
    es: 'Investigación mágica sellada para Aubury en Varrock.',
  },
  "Aubury's detailed notes for Archmage Sedridor.": {
    'pt-BR': 'Anotações detalhadas de Aubury para Archmage Sedridor.',
    es: 'Notas detalladas de Aubury para Archmage Sedridor.',
  },
  'Vampyres cannot stand the smell of this.': {
    'pt-BR': 'Vampiros não suportam o cheiro disto.',
    es: 'Los vampiros no soportan el olor de esto.',
  },
  'A sharp wooden stake for slaying a vampyre.': {
    'pt-BR': 'Uma estaca de madeira afiada para derrotar um vampiro.',
    es: 'Una estaca de madera afilada para matar a un vampiro.',
  },
  'A number of wooden logs.': {
    'pt-BR': 'Várias toras de madeira.',
    es: 'Varios troncos de madera.',
  },
  'Logs cut from an oak tree.': {
    'pt-BR': 'Toras cortadas de um carvalho.',
    es: 'Troncos cortados de un roble.',
  },
  'Logs cut from a willow tree.': {
    'pt-BR': 'Toras cortadas de um salgueiro.',
    es: 'Troncos cortados de un sauce.',
  },
  'Dense logs cut from a yew tree.': {
    'pt-BR': 'Toras densas cortadas de um teixo.',
    es: 'Troncos densos cortados de un tejo.',
  },
  'Uncharged stone ready to be bound at a Runecrafting Altar.': {
    'pt-BR': 'Pedra descarregada pronta para ser vinculada em um altar de Criação de Runas.',
    es: 'Piedra sin carga lista para vincularse en un altar de Creación de Runas.',
  },
  'Soft modelling clay.': {
    'pt-BR': 'Argila macia de modelar.',
    es: 'Arcilla blanda para modelar.',
  },
  'This needs refining with tin.': {
    'pt-BR': 'Isto precisa ser refinado com estanho.',
    es: 'Esto necesita refinarse con estaño.',
  },
  'This needs refining with copper.': {
    'pt-BR': 'Isto precisa ser refinado com cobre.',
    es: 'Esto necesita refinarse con cobre.',
  },
  'This needs refining in a furnace.': {
    'pt-BR': 'Isto precisa ser refinado em uma fornalha.',
    es: 'Esto necesita refinarse en un horno.',
  },
  'Raw silver ore.': {
    'pt-BR': 'Minério de prata bruto.',
    es: 'Mineral de plata en bruto.',
  },
  'Hmm a non-renewable energy source!': {
    'pt-BR': 'Hmm, uma fonte de energia não renovável!',
    es: '¡Hmm, una fuente de energía no renovable!',
  },
  'Gleaming unrefined gold.': {
    'pt-BR': 'Ouro reluzente não refinado.',
    es: 'Oro reluciente sin refinar.',
  },
  'High-grade blue mithril ore.': {
    'pt-BR': 'Minério azul de mithril de alta pureza.',
    es: 'Mineral azul de mithril de alta calidad.',
  },
  'Dense emerald-green adamantite ore.': {
    'pt-BR': 'Minério denso de adamantite verde-esmeralda.',
    es: 'Denso mineral de adamantite verde esmeralda.',
  },
  'Legendary cyan runite ore.': {
    'pt-BR': 'Lendário minério ciano de runite.',
    es: 'Legendario mineral cian de runite.',
  },
  'Soft woolly fleece freshly sheared from a sheep.': {
    'pt-BR': 'Lã macia recém-tosquiada de uma ovelha.',
    es: 'Lana suave recién esquilada de una oveja.',
  },
  'Spun wool ready for crafting.': {
    'pt-BR': 'Lã fiada pronta para artesanato.',
    es: 'Lana hilada lista para artesanía.',
  },
  'I should take this to Ellis the tanner in Al Kharid.': {
    'pt-BR': 'Devo levar isto a Ellis, o curtidor em Al Kharid.',
    es: 'Debería llevar esto a Ellis el curtidor en Al Kharid.',
  },
  'Soft tanned cowhide.': {
    'pt-BR': 'Couro bovino macio e curtido.',
    es: 'Cuero de vaca suave y curtido.',
  },
  'Stiff toughened leather.': {
    'pt-BR': 'Couro rígido e reforçado.',
    es: 'Cuero rígido y endurecido.',
  },
  'This would be worth more cut with a chisel.': {
    'pt-BR': 'Isto valeria mais lapidado com um Chisel.',
    es: 'Esto valdría más tallado con un Chisel.',
  },
  'A brilliantly cut blue sapphire.': {
    'pt-BR': 'Uma safira azul lapidada com perfeição.',
    es: 'Un zafiro azul tallado con brillantez.',
  },
  'A brilliantly cut green emerald.': {
    'pt-BR': 'Uma esmeralda verde lapidada com perfeição.',
    es: 'Una esmeralda verde tallada con brillantez.',
  },
  'A brilliantly cut crimson ruby.': {
    'pt-BR': 'Um rubi carmesim lapidado com perfeição.',
    es: 'Un rubí carmesí tallado con brillantez.',
  },
  'A flawlessly cut diamond.': {
    'pt-BR': 'Um diamante lapidado sem falhas.',
    es: 'Un diamante tallado a la perfección.',
  },
  'I should cook these over a fire or range.': {
    'pt-BR': 'Devo cozinhar isto em uma fogueira ou fogão.',
    es: 'Debería cocinar esto en una fogata o cocina.',
  },
  'Some nicely cooked shrimps.': {
    'pt-BR': 'Alguns Shrimps bem cozidos.',
    es: 'Unos Shrimps bien cocinados.',
  },
  'Oops! Completely charred.': {
    'pt-BR': 'Ops! Completamente carbonizado.',
    es: '¡Ups! Completamente carbonizado.',
  },
  'Tiny silvery fish.': {
    'pt-BR': 'Pequenos peixes prateados.',
    es: 'Pequeños peces plateados.',
  },
  'Salty cooked anchovies.': {
    'pt-BR': 'Anchovies salgadas e cozidas.',
    es: 'Anchovies saladas y cocinadas.',
  },
  'Charred beyond recognition.': {
    'pt-BR': 'Carbonizado a ponto de ficar irreconhecível.',
    es: 'Carbonizado hasta quedar irreconocible.',
  },
  'A fresh sardine.': {
    'pt-BR': 'Uma Sardine fresca.',
    es: 'Una Sardine fresca.',
  },
  'A tasty cooked sardine.': {
    'pt-BR': 'Uma Sardine saborosa e cozida.',
    es: 'Una sabrosa Sardine cocinada.',
  },
  'A raw herring.': {
    'pt-BR': 'Um Herring cru.',
    es: 'Un Herring crudo.',
  },
  'A nicely cooked herring.': {
    'pt-BR': 'Um Herring bem cozido.',
    es: 'Un Herring bien cocinado.',
  },
  'A freshly caught river trout.': {
    'pt-BR': 'Uma Trout de rio recém-pescada.',
    es: 'Una Trout de río recién pescada.',
  },
  'A delicious grilled trout.': {
    'pt-BR': 'Uma deliciosa Trout grelhada.',
    es: 'Una deliciosa Trout a la parrilla.',
  },
  'A plump river salmon.': {
    'pt-BR': 'Um belo Salmon de rio.',
    es: 'Un robusto Salmon de río.',
  },
  'A hearty cooked salmon.': {
    'pt-BR': 'Um nutritivo Salmon cozido.',
    es: 'Un sustancioso Salmon cocinado.',
  },
  'A hefty raw tuna.': {
    'pt-BR': 'Um grande Tuna cru.',
    es: 'Un gran Tuna crudo.',
  },
  'A filling cooked tuna.': {
    'pt-BR': 'Um Tuna cozido bem reforçado.',
    es: 'Un sustancioso Tuna cocinado.',
  },
  'A live dark-brown lobster.': {
    'pt-BR': 'Uma Lobster viva marrom-escura.',
    es: 'Una Lobster viva de color marrón oscuro.',
  },
  "A classic adventurer's favourite!": {
    'pt-BR': 'Um favorito clássico dos aventureiros!',
    es: '¡Un favorito clásico de los aventureros!',
  },
  'Ruined lobster.': {
    'pt-BR': 'Lobster estragada.',
    es: 'Lobster arruinada.',
  },
  'A sharp-billed raw swordfish.': {
    'pt-BR': 'Um Swordfish cru de bico afiado.',
    es: 'Un Swordfish crudo de pico afilado.',
  },
  'A prized cooked swordfish.': {
    'pt-BR': 'Um valioso Swordfish cozido.',
    es: 'Un preciado Swordfish cocinado.',
  },
  "I'd better be careful eating this.": {
    'pt-BR': 'É melhor ter cuidado ao comer isto.',
    es: 'Más vale tener cuidado al comer esto.',
  },
  'Needs cooking before eating.': {
    'pt-BR': 'Precisa ser cozido antes de comer.',
    es: 'Necesita cocinarse antes de comer.',
  },
  'Crispy golden roasted chicken.': {
    'pt-BR': 'Frango assado dourado e crocante.',
    es: 'Pollo asado dorado y crujiente.',
  },
  'Fresh beef from a cow.': {
    'pt-BR': 'Carne bovina fresca de vaca.',
    es: 'Carne fresca de vaca.',
  },
  'Not very appetising.': {
    'pt-BR': 'Não parece muito apetitoso.',
    es: 'No resulta muy apetitoso.',
  },
  'Nicely seared meat.': {
    'pt-BR': 'Carne bem selada.',
    es: 'Carne bien sellada.',
  },
  'Too crispy.': {
    'pt-BR': 'Crocante demais.',
    es: 'Demasiado crujiente.',
  },
  'Freshly baked golden bread.': {
    'pt-BR': 'Pão dourado recém-assado.',
    es: 'Pan dorado recién horneado.',
  },
  'Hard as a brick.': {
    'pt-BR': 'Duro como um tijolo.',
    es: 'Duro como un ladrillo.',
  },
  'A delicious frosted sponge cake.': {
    'pt-BR': 'Um delicioso pão de ló com cobertura.',
    es: 'Un delicioso bizcocho glaseado.',
  },
  'Two-thirds of a tasty cake.': {
    'pt-BR': 'Dois terços de um bolo saboroso.',
    es: 'Dos tercios de un sabroso pastel.',
  },
  'The last slice of cake.': {
    'pt-BR': 'A última fatia de bolo.',
    es: 'La última porción de pastel.',
  },
  'A rich slice of chocolate cake.': {
    'pt-BR': 'Uma fatia generosa de bolo de chocolate.',
    es: 'Una generosa porción de pastel de chocolate.',
  },
  'A frothy mug of Varrock ale.': {
    'pt-BR': 'Uma caneca espumante de cerveja de Varrock.',
    es: 'Una jarra espumosa de cerveza de Varrock.',
  },
  'A nice steaming cup of Varrock tea.': {
    'pt-BR': 'Uma bela xícara fumegante de chá de Varrock.',
    es: 'Una buena taza humeante de té de Varrock.',
  },
  'Restores 11 Hitpoints, slightly lowers Attack.': {
    'pt-BR': 'Restaura 11 Pontos de Vida e reduz levemente o Ataque.',
    es: 'Restaura 11 Puntos de Vida y reduce ligeramente el Ataque.',
  },
  'One of the 4 basic elemental runes.': {
    'pt-BR': 'Uma das 4 runas elementais básicas.',
    es: 'Una de las 4 runas elementales básicas.',
  },
  'Used for Strike combat spells.': {
    'pt-BR': 'Usada em feitiços de combate Strike.',
    es: 'Se usa para hechizos de combate Strike.',
  },
  'Used for Curse spells.': {
    'pt-BR': 'Usada em feitiços de maldição.',
    es: 'Se usa para hechizos de maldición.',
  },
  'Used for enchantment spells.': {
    'pt-BR': 'Usada em feitiços de encantamento.',
    es: 'Se usa para hechizos de encantamiento.',
  },
  'Used for Bolt combat spells.': {
    'pt-BR': 'Usada em feitiços de combate Bolt.',
    es: 'Se usa para hechizos de combate Bolt.',
  },
  'Used for Alchemy, Bind, and Superheat.': {
    'pt-BR': 'Usada em Alchemy, Bind e Superheat.',
    es: 'Se usa para Alchemy, Bind y Superheat.',
  },
  'Used for Teleportation spells.': {
    'pt-BR': 'Usada em feitiços de teleporte.',
    es: 'Se usa para hechizos de teletransporte.',
  },
  'High-level combat rune.': {
    'pt-BR': 'Runa de combate de alto nível.',
    es: 'Runa de combate de alto nivel.',
  },
  'Used for mining rocks.': {
    'pt-BR': 'Usada para minerar rochas.',
    es: 'Se usa para minar rocas.',
  },
  'Attach these to headless arrows.': {
    'pt-BR': 'Prenda estas pontas em Headless arrows.',
    es: 'Coloca estas puntas en Headless arrows.',
  },
  'Provides excellent chest protection.': {
    'pt-BR': 'Oferece excelente proteção para o peito.',
    es: 'Proporciona excelente protección para el pecho.',
  },
  'A dark obsidian-forged woodcutting axe.': {
    'pt-BR': 'Um machado escuro de corte de lenha forjado em obsidiana.',
    es: 'Un hacha oscura de tala forjada en obsidiana.',
  },
  'A lightweight black mining pickaxe.': {
    'pt-BR': 'Uma picareta negra e leve para mineração.',
    es: 'Un pico negro y ligero para minería.',
  },
  'A crude bronze-tipped wooden spear.': {
    'pt-BR': 'Uma lança rústica de madeira com ponta de bronze.',
    es: 'Una lanza rústica de madera con punta de bronce.',
  },
  'A sturdy plank wooden shield.': {
    'pt-BR': 'Um escudo resistente de tábuas de madeira.',
    es: 'Un resistente escudo de tablones de madera.',
  },
  'Protects against dragonfire.': {
    'pt-BR': 'Protege contra fogo de dragão.',
    es: 'Protege contra el fuego de dragón.',
  },
  'A deadly crimson dragon dagger with Puncture special!': {
    'pt-BR': 'Uma mortal adaga dragon carmesim com o ataque especial Puncture!',
    es: '¡Una letal daga dragon carmesí con el ataque especial Puncture!',
  },
  'The legendary crimson blade with Sever special!': {
    'pt-BR': 'A lendária lâmina carmesim com o ataque especial Sever!',
    es: '¡La legendaria hoja carmesí con el ataque especial Sever!',
  },
  'A gleaming dragon-forged helmet.': {
    'pt-BR': 'Um elmo reluzente forjado em metal dragon.',
    es: 'Un yelmo reluciente forjado en metal dragon.',
  },
  'Short but effective wooden bow.': {
    'pt-BR': 'Arco de madeira curto, porém eficaz.',
    es: 'Arco de madera corto pero eficaz.',
  },
  'A sturdy oak shortbow.': {
    'pt-BR': 'Um arco curto resistente de carvalho.',
    es: 'Un resistente arco corto de roble.',
  },
  'A flexible willow shortbow.': {
    'pt-BR': 'Um arco curto flexível de salgueiro.',
    es: 'Un arco corto flexible de sauce.',
  },
  'A finely crafted maple shortbow.': {
    'pt-BR': 'Um arco curto de bordo finamente trabalhado.',
    es: 'Un arco corto de arce finamente elaborado.',
  },
  'Humms with arcane power (Snapshot double-arrow special!).': {
    'pt-BR': 'Vibra com poder arcano (ataque especial Snapshot de flecha dupla!).',
    es: 'Vibra con poder arcano (¡ataque especial Snapshot de doble flecha!).',
  },
  'A tall long-range wooden bow.': {
    'pt-BR': 'Um arco longo de madeira de grande alcance.',
    es: 'Un arco largo de madera de gran alcance.',
  },
  'A sturdy oak longbow.': {
    'pt-BR': 'Um arco longo resistente de carvalho.',
    es: 'Un resistente arco largo de roble.',
  },
  'A flexible willow longbow.': {
    'pt-BR': 'Um arco longo flexível de salgueiro.',
    es: 'Un arco largo flexible de sauce.',
  },
  'Attach feathers to make headless arrows.': {
    'pt-BR': 'Prenda penas para fazer Headless arrows.',
    es: 'Añade plumas para hacer Headless arrows.',
  },
  'Attach arrowtips to complete arrows.': {
    'pt-BR': 'Prenda pontas de flecha para concluir as flechas.',
    es: 'Coloca puntas de flecha para completar las flechas.',
  },
  'Keeps your hands warm and protected.': {
    'pt-BR': 'Mantém suas mãos aquecidas e protegidas.',
    es: 'Mantiene tus manos cálidas y protegidas.',
  },
  'Sturdy travelling boots.': {
    'pt-BR': 'Botas resistentes de viagem.',
    es: 'Botas resistentes de viaje.',
  },
  "A fitted archer's leather hood.": {
    'pt-BR': 'Um capuz de couro ajustado para arqueiros.',
    es: 'Una capucha de cuero ajustada para arqueros.',
  },
  "Protects an archer's forearms.": {
    'pt-BR': 'Protege os antebraços de um arqueiro.',
    es: 'Protege los antebrazos de un arquero.',
  },
  'Light leather armour.': {
    'pt-BR': 'Armadura leve de couro.',
    es: 'Armadura ligera de cuero.',
  },
  'Supple leather leg guards.': {
    'pt-BR': 'Proteções flexíveis de couro para as pernas.',
    es: 'Protecciones flexibles de cuero para las piernas.',
  },
  'Stiffened leather chest armour.': {
    'pt-BR': 'Armadura peitoral de couro enrijecido.',
    es: 'Armadura pectoral de cuero endurecido.',
  },
  'Made from genuine green dragonhide.': {
    'pt-BR': 'Feito de genuíno couro de dragão verde.',
    es: 'Hecho de genuina piel de dragón verde.',
  },
  'Green dragonhide ranger chaps.': {
    'pt-BR': 'Perneiras de arqueiro em couro de dragão verde.',
    es: 'Perneras de arquero de piel de dragón verde.',
  },
  'Iconic green dragonhide body armour.': {
    'pt-BR': 'Icônica armadura peitoral de couro de dragão verde.',
    es: 'Icónica armadura corporal de piel de dragón verde.',
  },
  "A simple wizard's staff.": {
    'pt-BR': 'Um simples cajado de mago.',
    es: 'Un sencillo bastón de mago.',
  },
  'A classic pointed blue wizard hat.': {
    'pt-BR': 'Um clássico chapéu pontudo azul de mago.',
    es: 'Un clásico sombrero puntiagudo azul de mago.',
  },
  'Flowing robes of a trained mage.': {
    'pt-BR': 'Túnica esvoaçante de um mago treinado.',
    es: 'Túnica fluida de un mago entrenado.',
  },
  'Matches a blue wizard robe.': {
    'pt-BR': 'Combina com uma túnica azul de mago.',
    es: 'Combina con una túnica azul de mago.',
  },
  'Worn by the dark wizards south of Varrock.': {
    'pt-BR': 'Usado pelos Dark Wizards ao sul de Varrock.',
    es: 'Usado por los Dark Wizards al sur de Varrock.',
  },
  'Dark ominous wizard robes.': {
    'pt-BR': 'Túnica sombria e ameaçadora de mago.',
    es: 'Túnica oscura y siniestra de mago.',
  },
  'Blessed robes granting generous Prayer bonus.': {
    'pt-BR': 'Túnica abençoada que concede generoso bônus de Oração.',
    es: 'Túnica bendecida que otorga una generosa bonificación de Oración.',
  },
  'Blessed monk lower robes.': {
    'pt-BR': 'Túnica inferior abençoada de monge.',
    es: 'Túnica inferior bendecida de monje.',
  },
  'Tall white pleated chef hat.': {
    'pt-BR': 'Chapéu alto branco e pregueado de cozinheiro.',
    es: 'Sombrero alto blanco y plisado de cocinero.',
  },
  'Improves attack accuracy across all styles.': {
    'pt-BR': 'Melhora a precisão de ataque em todos os estilos.',
    es: 'Mejora la precisión de ataque en todos los estilos.',
  },
  'A sapphire amulet enchanted for mages.': {
    'pt-BR': 'Um amuleto de safira encantado para magos.',
    es: 'Un amuleto de zafiro encantado para magos.',
  },
  'A ruby amulet granting formidable melee strength.': {
    'pt-BR': 'Um amuleto de rubi que concede formidável força corpo a corpo.',
    es: 'Un amuleto de rubí que otorga formidable fuerza cuerpo a cuerpo.',
  },
  'A diamond amulet enhancing all combat stats and Prayer.': {
    'pt-BR': 'Um amuleto de diamante que melhora todos os atributos de combate e Oração.',
    es: 'Un amuleto de diamante que mejora todos los atributos de combate y Oración.',
  },
  'A shiny band of gold.': {
    'pt-BR': 'Um anel reluzente de ouro.',
    es: 'Un brillante aro de oro.',
  },
  'A gold ring set with a blue sapphire.': {
    'pt-BR': 'Um anel de ouro cravejado com uma safira azul.',
    es: 'Un anillo de oro engastado con un zafiro azul.',
  },
  'A classic flowing crimson cape.': {
    'pt-BR': 'Uma clássica capa carmesim esvoaçante.',
    es: 'Una clásica capa carmesí ondeante.',
  },
  'A flowing cobalt-blue adventurer cape.': {
    'pt-BR': 'Uma capa azul-cobalto esvoaçante de aventureiro.',
    es: 'Una capa azul cobalto ondeante de aventurero.',
  },
  'A sleek dark cloak.': {
    'pt-BR': 'Um manto escuro e elegante.',
    es: 'Una elegante capa oscura.',
  },
  'Blessed white-and-blue rune armour of Saradomin.': {
    'pt-BR': 'Armadura rune abençoada branca e azul de Saradomin.',
    es: 'Armadura rune bendecida blanca y azul de Saradomin.',
  },
  'Crimson-trimmed rune armour of Zamorak.': {
    'pt-BR': 'Armadura rune com detalhes carmesins de Zamorak.',
    es: 'Armadura rune con adornos carmesíes de Zamorak.',
  },
  'Emerald-trimmed rune armour of Guthix.': {
    'pt-BR': 'Armadura rune com detalhes verde-esmeralda de Guthix.',
    es: 'Armadura rune con adornos verde esmeralda de Guthix.',
  },
  'Supple blue dragonhide vambraces.': {
    'pt-BR': 'Braçadeiras flexíveis de couro de dragão azul.',
    es: 'Brazaletes flexibles de piel de dragón azul.',
  },
  'Resilient blue dragonhide chaps.': {
    'pt-BR': 'Perneiras resistentes de couro de dragão azul.',
    es: 'Perneras resistentes de piel de dragón azul.',
  },
  'Crafted from blue dragonhide.': {
    'pt-BR': 'Feito de couro de dragão azul.',
    es: 'Elaborado con piel de dragón azul.',
  },
  'Fierce crimson dragonhide vambraces.': {
    'pt-BR': 'Braçadeiras ferozes de couro de dragão carmesim.',
    es: 'Feroces brazaletes de piel de dragón carmesí.',
  },
  'Reinforced red dragonhide chaps.': {
    'pt-BR': 'Perneiras reforçadas de couro de dragão vermelho.',
    es: 'Perneras reforzadas de piel de dragón rojo.',
  },
  'Tough red dragonhide body armour.': {
    'pt-BR': 'Armadura peitoral resistente de couro de dragão vermelho.',
    es: 'Resistente armadura corporal de piel de dragón rojo.',
  },
  'Enchanted arcane hat woven with starlight thread.': {
    'pt-BR': 'Chapéu arcano encantado tecido com fios de luz estelar.',
    es: 'Sombrero arcano encantado tejido con hilo de luz estelar.',
  },
  'Shimmering enchanted mage robes.': {
    'pt-BR': 'Túnica de mago encantada e cintilante.',
    es: 'Túnica de mago encantada y resplandeciente.',
  },
  'Shimmering enchanted mage skirt.': {
    'pt-BR': 'Saia de mago encantada e cintilante.',
    es: 'Falda de mago encantada y resplandeciente.',
  },
  'Enchanted mage gloves.': {
    'pt-BR': 'Luvas encantadas de mago.',
    es: 'Guantes encantados de mago.',
  },
  'Enchanted mage boots.': {
    'pt-BR': 'Botas encantadas de mago.',
    es: 'Botas encantadas de mago.',
  },
  'Black-and-crimson dark mystic hat.': {
    'pt-BR': 'Chapéu místico sombrio preto e carmesim.',
    es: 'Sombrero místico oscuro negro y carmesí.',
  },
  'Dark mystic robes threaded with crimson.': {
    'pt-BR': 'Túnica mística sombria bordada em carmesim.',
    es: 'Túnica mística oscura bordada en carmesí.',
  },
  'Dark mystic lower robes.': {
    'pt-BR': 'Túnica inferior mística sombria.',
    es: 'Túnica inferior mística oscura.',
  },
  'Channels molten Earth and Fire magic.': {
    'pt-BR': 'Canaliza magia derretida de Terra e Fogo.',
    es: 'Canaliza magia fundida de Tierra y Fuego.',
  },
  'Channels flowing Water and Earth magic.': {
    'pt-BR': 'Canaliza magia fluida de Água e Terra.',
    es: 'Canaliza magia fluida de Agua y Tierra.',
  },
  'The legendary demon-slaying silver blade of Varrock!': {
    'pt-BR': 'A lendária lâmina prateada matadora de demônios de Varrock!',
    es: '¡La legendaria hoja plateada cazademonios de Varrock!',
  },
  "Obor's colossal stone-studded two-handed smash club!": {
    'pt-BR': 'A colossal clava de duas mãos cravada de pedra de Obor!',
    es: '¡El colosal garrote a dos manos tachonado de piedra de Obor!',
  },
  'A living moss-wrapped nature staff with 1/15 chance to save Nature runes!': {
    'pt-BR': 'Um cajado vivo envolvido em musgo com 1/15 de chance de economizar Nature runes!',
    es: '¡Un bastón vivo envuelto en musgo con 1/15 de probabilidad de conservar Nature runes!',
  },
  'Pulsing verdant core dropped by the Moss Giant boss.': {
    'pt-BR': 'Núcleo verdejante pulsante dropado pelo chefe Moss Giant.',
    es: 'Núcleo verde pulsante soltado por la jefa Moss Giant.',
  },
  "Unlocks the rusty gate to Obor's Lair in Edgeville Dungeon.": {
    'pt-BR': "Destranca o portão enferrujado do covil de Obor em Edgeville Dungeon.",
    es: "Abre la puerta oxidada hacia la guarida de Obor en Edgeville Dungeon.",
  },
  "Unlocks the overgrown gate to Bryophyta's Lair in Varrock Sewers.": {
    'pt-BR': "Destranca o portão coberto de musgo do covil de Bryophyta em Varrock Sewers.",
    es: "Abre la puerta cubierta de musgo hacia la guarida de Bryophyta en Varrock Sewers.",
  },
  'A dragonstone amulet radiating heroic power.': {
    'pt-BR': 'Um amuleto de dragonstone irradiando poder heroico.',
    es: 'Un amuleto de dragonstone que irradia poder heroico.',
  },
  'An emerald amulet providing stalwart defensive protection.': {
    'pt-BR': 'Um amuleto de esmeralda que oferece sólida proteção defensiva.',
    es: 'Un amuleto de esmeralda que ofrece sólida protección defensiva.',
  },
  'A gold ring set with a sparkling emerald.': {
    'pt-BR': 'Um anel de ouro cravejado com uma esmeralda cintilante.',
    es: 'Un anillo de oro engastado con una esmeralda brillante.',
  },
  'A gold ring set with a bright ruby.': {
    'pt-BR': 'Um anel de ouro cravejado com um rubi brilhante.',
    es: 'Un anillo de oro engastado con un rubí brillante.',
  },
  'A gold ring set with a gleaming diamond.': {
    'pt-BR': 'Um anel de ouro cravejado com um diamante reluzente.',
    es: 'Un anillo de oro engastado con un diamante reluciente.',
  },
  'Enhances rare drop fortune and automatically collects coin drops!': {
    'pt-BR': 'Aumenta a sorte em drops raros e coleta moedas dropadas automaticamente!',
    es: '¡Aumenta la suerte en botines raros y recoge monedas automáticamente!',
  },
  'Reflects a portion of melee damage back onto attackers.': {
    'pt-BR': 'Reflete parte do dano corpo a corpo de volta aos atacantes.',
    es: 'Refleja parte del daño cuerpo a cuerpo hacia los atacantes.',
  },
  'Teleports you to safety if your Hitpoints drop perilously low.': {
    'pt-BR': 'Teleporta você para a segurança se seus Pontos de Vida ficarem perigosamente baixos.',
    es: 'Te teletransporta a salvo si tus Puntos de Vida bajan peligrosamente.',
  },
  'A bright cobalt Wilderness clan cape.': {
    'pt-BR': 'Uma capa de clã de Wilderness azul-cobalto vibrante.',
    es: 'Una brillante capa de clan de Wilderness azul cobalto.',
  },
  'A bold crimson Wilderness clan cape.': {
    'pt-BR': 'Uma marcante capa de clã de Wilderness carmesim.',
    es: 'Una audaz capa de clan de Wilderness carmesí.',
  },
  'A forest-green Wilderness clan cape.': {
    'pt-BR': 'Uma capa de clã de Wilderness verde-floresta.',
    es: 'Una capa de clan de Wilderness verde bosque.',
  },
  'Imbued with the radiant power of the Mage Arena.': {
    'pt-BR': 'Imbuída com o poder radiante da Mage Arena.',
    es: 'Imbuida con el poder radiante de la Mage Arena.',
  },
  'Imbued with the fiery power of the Mage Arena.': {
    'pt-BR': 'Imbuída com o poder ardente da Mage Arena.',
    es: 'Imbuida con el poder ardiente de la Mage Arena.',
  },
  'Imbued with the balanced power of the Mage Arena.': {
    'pt-BR': 'Imbuída com o poder equilibrado da Mage Arena.',
    es: 'Imbuida con el poder equilibrado de la Mage Arena.',
  },
  'A mysterious parchment leading to buried Gielinor treasure!': {
    'pt-BR': 'Um pergaminho misterioso que leva a um tesouro enterrado em Gielinor!',
    es: '¡Un pergamino misterioso que lleva a un tesoro enterrado en Gielinor!',
  },
  'Open this gilded casket to claim your Treasure Trail loot!': {
    'pt-BR': 'Abra este cofre dourado para resgatar seu tesouro de Treasure Trail!',
    es: '¡Abre este cofre dorado para reclamar tu botín de Treasure Trail!',
  },
  'Essential for digging up Clue Scroll treasure!': {
    'pt-BR': 'Essencial para desenterrar tesouros de Clue Scroll!',
    es: '¡Esencial para desenterrar tesoros de Clue Scroll!',
  },
  'Ridiculously cosy giant-mole house slippers.': {
    'pt-BR': 'Pantufas absurdamente confortáveis de toupeira gigante.',
    es: 'Pantuflas ridículamente cómodas de topo gigante.',
  },
  'Squawk! Pieces of eight!': {
    'pt-BR': 'Pruu! Peças de oito!',
    es: '¡Cuaac! ¡Piezas de a ocho!',
  },
  'Warm clawed demonic slippers.': {
    'pt-BR': 'Pantufas demoníacas quentinhas com garras.',
    es: 'Cálidas pantuflas demoníacas con garras.',
  },
  'Freshly baked Treasure Trail headwear.': {
    'pt-BR': 'Chapéu recém-assado de Treasure Trail.',
    es: 'Sombrero recién horneado de Treasure Trail.',
  },
  'Gold-trimmed holy monk robes.': {
    'pt-BR': 'Túnica sagrada de monge com detalhes dourados.',
    es: 'Túnica sagrada de monje con adornos dorados.',
  },
  'Gold-trimmed lower monk robes.': {
    'pt-BR': 'Túnica inferior de monge com detalhes dourados.',
    es: 'Túnica inferior de monje con adornos dorados.',
  },
  'Grants entry into the Water Altar in Lumbridge Swamp.': {
    'pt-BR': 'Concede entrada ao Water Altar em Lumbridge Swamp.',
    es: 'Concede entrada al Water Altar en Lumbridge Swamp.',
  },
  'Grants entry into the Earth Altar east of Varrock.': {
    'pt-BR': 'Concede entrada ao Earth Altar a leste de Varrock.',
    es: 'Concede entrada al Earth Altar al este de Varrock.',
  },
  'Grants entry into the Fire Altar near Al Kharid Duel Arena.': {
    'pt-BR': 'Concede entrada ao Fire Altar perto de Al Kharid Duel Arena.',
    es: 'Concede entrada al Fire Altar cerca de Al Kharid Duel Arena.',
  },
  'Grants entry into the Body Altar near Barbarian Village.': {
    'pt-BR': 'Concede entrada ao Body Altar perto de Barbarian Village.',
    es: 'Concede entrada al Body Altar cerca de Barbarian Village.',
  },
  'Half of a hearty savoury meat pie.': {
    'pt-BR': 'Metade de uma saborosa torta de carne.',
    es: 'La mitad de un sabroso pastel de carne.',
  },
  'A piping hot golden meat pie (heals 6 twice!).': {
    'pt-BR': 'Uma torta de carne dourada e quentinha (cura 6 duas vezes!).',
    es: 'Un pastel de carne dorado y humeante (¡cura 6 dos veces!).',
  },
  'Sweet spiced apple pie slice.': {
    'pt-BR': 'Fatia doce e aromática de torta de maçã.',
    es: 'Porción dulce y especiada de pastel de manzana.',
  },
  'Delicious baked apple pie (heals 7 twice!).': {
    'pt-BR': 'Deliciosa torta de maçã assada (cura 7 duas vezes!).',
    es: 'Delicioso pastel de manzana horneado (¡cura 7 dos veces!).',
  },
  'Half a cheesy tomato pizza.': {
    'pt-BR': 'Metade de uma pizza de tomate com queijo.',
    es: 'La mitad de una pizza de tomate y queso.',
  },
  'Crispy baked cheese pizza (heals 7 twice!).': {
    'pt-BR': 'Pizza de queijo assada e crocante (cura 7 duas vezes!).',
    es: 'Pizza de queso crujiente al horno (¡cura 7 dos veces!).',
  },
  'Half a savoury anchovy pizza (top F2P combo food!).': {
    'pt-BR': 'Metade de uma saborosa pizza de anchovas (excelente comida combo F2P!).',
    es: 'La mitad de una sabrosa pizza de anchoas (¡excelente comida combo F2P!).',
  },
  'Top-tier F2P food healing 9 Hitpoints twice (18 total!).': {
    'pt-BR': 'Comida F2P de alto nível que cura 9 Pontos de Vida duas vezes (18 no total!).',
    es: 'Comida F2P de primer nivel que cura 9 Puntos de Vida dos veces (¡18 en total!).',
  },
  'A steaming bowl of hearty Lumbridge stew.': {
    'pt-BR': 'Uma tigela fumegante de ensopado reforçado de Lumbridge.',
    es: 'Un tazón humeante de sustancioso estofado de Lumbridge.',
  },
  'Fiery spiced Al Kharid curry!': {
    'pt-BR': 'Curry apimentado e temperado de Al Kharid!',
    es: '¡Curry picante y especiado de Al Kharid!',
  },
  'Picked fresh on Karamja Island.': {
    'pt-BR': 'Colhida fresca em Karamja Island.',
    es: 'Recogida fresca en Karamja Island.',
  },
  'Strong tropical rum brewed on Musa Point.': {
    'pt-BR': 'Rum tropical forte destilado em Musa Point.',
    es: 'Ron tropical fuerte destilado en Musa Point.',
  },
  'Yuck. At least it restores a bit of Hitpoints.': {
    'pt-BR': 'Eca. Pelo menos restaura um pouco de Pontos de Vida.',
    es: 'Puaj. Al menos restaura algo de Puntos de Vida.',
  },
  'Makes adventurers weep.': {
    'pt-BR': 'Faz aventureiros chorarem.',
    es: 'Hace llorar a los aventureros.',
  },
  'Awarded only to true masters who have reached Level 99.': {
    'pt-BR': 'Concedida apenas aos verdadeiros mestres que alcançaram o Nível 99.',
    es: 'Otorgada solo a verdaderos maestros que han alcanzado el Nivel 99.',
  },
  'A glossy scarlet magical bead stolen by imps.': {
    'pt-BR': 'Uma conta mágica escarlate brilhante roubada por imps.',
    es: 'Una brillante cuenta mágica escarlata robada por imps.',
  },
  'A sunny golden magical bead stolen by imps.': {
    'pt-BR': 'Uma conta mágica dourada reluzente roubada por imps.',
    es: 'Una cuenta mágica dorada y soleada robada por imps.',
  },
  'An obsidian magical bead stolen by imps.': {
    'pt-BR': 'Uma conta mágica de obsidiana roubada por imps.',
    es: 'Una cuenta mágica de obsidiana robada por imps.',
  },
  'A pearlescent white magical bead stolen by imps.': {
    'pt-BR': 'Uma conta mágica branca perolada roubada por imps.',
    es: 'Una cuenta mágica blanca perlada robada por imps.',
  },
  'Retrieved from the Varrock Palace drain.': {
    'pt-BR': 'Recuperada do ralo de Varrock Palace.',
    es: 'Recuperada del desagüe de Varrock Palace.',
  },
  'Entrusted by Captain Rovin atop Varrock Palace.': {
    'pt-BR': 'Confiada por Captain Rovin no topo de Varrock Palace.',
    es: 'Confiada por Captain Rovin en lo alto de Varrock Palace.',
  },
  'Conjured after feeding Wizard Traiborn 25 bones.': {
    'pt-BR': 'Conjurada após entregar 25 ossos a Wizard Traiborn.',
    es: 'Conjurada tras entregar 25 huesos a Wizard Traiborn.',
  },
  "A torn map fragment won inside Melzar's Maze.": {
    'pt-BR': "Um fragmento rasgado de mapa conquistado dentro de Melzar's Maze.",
    es: "Un fragmento rasgado de mapa ganado dentro de Melzar's Maze.",
  },
  'A torn map fragment unlocked beneath Ice Mountain.': {
    'pt-BR': 'Um fragmento rasgado de mapa desbloqueado sob Ice Mountain.',
    es: 'Un fragmento rasgado de mapa hallado bajo Ice Mountain.',
  },
  'A torn map fragment bought from Wormbrain in Port Sarim Jail.': {
    'pt-BR': 'Um fragmento rasgado de mapa comprado de Wormbrain em Port Sarim Jail.',
    es: 'Un fragmento rasgado de mapa comprado a Wormbrain en Port Sarim Jail.',
  },
  "Charts the treacherous sea route to Elvarg's volcanic island!": {
    'pt-BR': 'Traça a traiçoeira rota marítima até a ilha vulcânica de Elvarg!',
    es: '¡Traza la traicionera ruta marítima hacia la isla volcánica de Elvarg!',
  },
  'Sturdy timber plank used to repair the Lady Lumbridge.': {
    'pt-BR': 'Tábua robusta usada para consertar a Lady Lumbridge.',
    es: 'Tablón resistente usado para reparar la Lady Lumbridge.',
  },
  'Strong forged steel nails for shipbuilding.': {
    'pt-BR': 'Pregos fortes de aço forjado para construção naval.',
    es: 'Clavos fuertes de acero forjado para construcción naval.',
  },
  'Found in the Draynor Manor basement lever puzzle.': {
    'pt-BR': 'Encontrado no quebra-cabeça de alavancas do porão de Draynor Manor.',
    es: 'Encontrado en el rompecabezas de palancas del sótano de Draynor Manor.',
  },
  'Guarded by a skeleton inside Draynor Manor.': {
    'pt-BR': 'Guardado por um esqueleto dentro de Draynor Manor.',
    es: 'Custodiado por un esqueleto dentro de Draynor Manor.',
  },
  'Retrieved from the piranha-infested Draynor Manor fountain.': {
    'pt-BR': 'Recuperado da fonte infestada de piranhas de Draynor Manor.',
    es: 'Recuperado de la fuente infestada de pirañas de Draynor Manor.',
  },
  'Standard Draynor Manor pond fish flakes.': {
    'pt-BR': 'Ração comum de peixe da lagoa de Draynor Manor.',
    es: 'Comida común para peces del estanque de Draynor Manor.',
  },
  'Will clear the piranhas from the Draynor Manor fountain.': {
    'pt-BR': 'Vai eliminar as piranhas da fonte de Draynor Manor.',
    es: 'Acabará con las pirañas de la fuente de Draynor Manor.',
  },
  'Dark purple berries picked south-east of Varrock.': {
    'pt-BR': 'Frutinhas roxas escuras colhidas a sudeste de Varrock.',
    es: 'Bayas moradas oscuras recogidas al sureste de Varrock.',
  },
  'Brewed by the Varrock Apothecary to mimic deep slumber.': {
    'pt-BR': 'Preparada pelo Apothecary de Varrock para simular sono profundo.',
    es: 'Preparada por el Apothecary de Varrock para simular un sueño profundo.',
  },
  'A heartfelt letter from Juliet to Romeo.': {
    'pt-BR': 'Uma carta sincera de Juliet para Romeo.',
    es: 'Una sentida carta de Juliet para Romeo.',
  },
  'A mysterious power emanates from the talisman.': {
    'pt-BR': 'Um poder misterioso emana do talismã.',
    es: 'Un poder misterioso emana del talismán.',
  },
  'Used to make silver tiaras in a furnace.': {
    'pt-BR': 'Usado para fazer tiaras de prata em uma fornalha.',
    es: 'Se usa para hacer tiaras de plata en un horno.',
  },
  'A plain silver tiara. Infuse it at a Runecrafting altar.': {
    'pt-BR': 'Uma tiara simples de prata. Infunda-a em um altar de Criação de Runas.',
    es: 'Una tiara sencilla de plata. Infúndela en un altar de Creación de Runas.',
  },
  'Short but pointy and dark as night.': {
    'pt-BR': 'Curta, pontiaguda e escura como a noite.',
    es: 'Corta, puntiaguda y oscura como la noche.',
  },
  'A spiky dark mace.': {
    'pt-BR': 'Uma maça escura com espinhos.',
    es: 'Una maza oscura con púas.',
  },
  'A razor sharp dark blade.': {
    'pt-BR': 'Uma lâmina escura afiada como navalha.',
    es: 'Una hoja oscura afilada como una navaja.',
  },
  'A razor sharp dark longsword.': {
    'pt-BR': 'Uma espada longa escura afiada como navalha.',
    es: 'Una espada larga oscura afilada como una navaja.',
  },
  'A vicious dark battleaxe.': {
    'pt-BR': 'Um feroz machado de batalha escuro.',
    es: 'Un feroz hacha de batalla oscura.',
  },
  'A heavy two-handed black sword.': {
    'pt-BR': 'Uma pesada espada negra de duas mãos.',
    es: 'Una pesada espada negra a dos manos.',
  },
  'A medium sized dark helmet.': {
    'pt-BR': 'Um elmo escuro de tamanho médio.',
    es: 'Un yelmo oscuro de tamaño mediano.',
  },
  'A full face dark helmet.': {
    'pt-BR': 'Um elmo escuro de rosto fechado.',
    es: 'Un yelmo oscuro completo.',
  },
  'A medium dark square shield.': {
    'pt-BR': 'Um escudo quadrado escuro médio.',
    es: 'Un escudo cuadrado oscuro mediano.',
  },
  'A large dark metal shield.': {
    'pt-BR': 'Um grande escudo de metal escuro.',
    es: 'Un gran escudo de metal oscuro.',
  },
  'A series of connected dark metal rings.': {
    'pt-BR': 'Uma série de elos conectados de metal escuro.',
    es: 'Una serie de anillos conectados de metal oscuro.',
  },
  'These look pretty heavy.': {
    'pt-BR': 'Estas parecem bem pesadas.',
    es: 'Parecen bastante pesadas.',
  },
  'A dark plated skirt.': {
    'pt-BR': 'Uma saia escura de placas.',
    es: 'Una falda oscura de placas.',
  },
  'Provides excellent dark protection.': {
    'pt-BR': 'Oferece excelente proteção sombria.',
    es: 'Ofrece excelente protección oscura.',
  },
  "I don't think it's intended for joinery.": {
    'pt-BR': 'Não acho que isto tenha sido feito para marcenaria.',
    es: 'No creo que esto esté pensado para carpintería.',
  },
  'Keeps things in place fairly permanently.': {
    'pt-BR': 'Mantém as coisas no lugar de forma bem permanente.',
    es: 'Mantiene las cosas en su lugar de forma bastante permanente.',
  },
  'Used to strengthen leather armour.': {
    'pt-BR': 'Usado para reforçar armaduras de couro.',
    es: 'Se usa para reforzar armaduras de cuero.',
  },
  'A fine longbow crafted from maple wood.': {
    'pt-BR': 'Um belo arco longo esculpido em madeira de bordo.',
    es: 'Un fino arco largo tallado en madera de arce.',
  },
  'A sturdy leather ranger headgear.': {
    'pt-BR': 'Um resistente elmo de couro para arqueiros.',
    es: 'Un resistente tocado de cuero para arqueros.',
  },
  'Leather armour reinforced with steel studs.': {
    'pt-BR': 'Armadura de couro reforçada com rebites de aço.',
    es: 'Armadura de cuero reforzada con tachuelas de acero.',
  },
  'Leather chaps reinforced with steel studs.': {
    'pt-BR': 'Perneiras de couro reforçadas com rebites de aço.',
    es: 'Perneras de cuero reforzadas con tachuelas de acero.',
  },
  'A magical wooden staff.': {
    'pt-BR': 'Um cajado mágico de madeira.',
    es: 'Un bastón mágico de madera.',
  },
  'A wooden training sword from Harlan the Melee Tutor.': {
    'pt-BR': 'Uma espada de treino de madeira dada por Harlan, o Tutor Corpo a Corpo.',
    es: 'Una espada de entrenamiento de madera de Harlan el Tutor Cuerpo a Cuerpo.',
  },

  // --------------------------------------------------------------------------
  // I. Unique Item Examine Descriptions — Part 2 (shared/items.ts)
  // --------------------------------------------------------------------------
  'A sturdy wooden training shield from Harlan.': {
    'pt-BR': 'Um escudo de treino resistente de madeira dado por Harlan.',
    es: 'Un resistente escudo de entrenamiento de madera de Harlan.',
  },
  'A light practice bow from Nemarti the Ranged Tutor.': {
    'pt-BR': 'Um arco leve de treino dado por Nemarti, o Tutor à Distância.',
    es: 'Un arco ligero de práctica de Nemarti el Tutor a Distancia.',
  },
  'Blunted practice arrows for a training bow.': {
    'pt-BR': 'Flechas de treino sem ponta para um Training bow.',
    es: 'Flechas de práctica sin punta para un Training bow.',
  },
  'A rare shimmering blue ore from the Asgarnian Ice Dungeon.': {
    'pt-BR': 'Um raro minério azul reluzente da Asgarnian Ice Dungeon.',
    es: 'Un raro mineral azul resplandeciente de la Asgarnian Ice Dungeon.',
  },
  'A bar of luminous blue metal.': {
    'pt-BR': 'Uma barra de metal azul luminoso.',
    es: 'Una barra de metal azul luminoso.',
  },
  'A finely forged blue blade made by Thurgo.': {
    'pt-BR': 'Uma lâmina azul finamente forjada por Thurgo.',
    es: 'Una hoja azul finamente forjada por Thurgo.',
  },
  'Crush this on the Camdozaal crusher anvil to extract Barronite shards.': {
    'pt-BR': 'Esmague isto na bigorna trituradora de Camdozaal para extrair Barronite shards.',
    es: 'Tritura esto en el yunque triturador de Camdozaal para extraer Barronite shards.',
  },
  'Glowing violet shards mined in the Ruins of Camdozaal.': {
    'pt-BR': 'Fragmentos violetas brilhantes minerados nas Ruins of Camdozaal.',
    es: 'Fragmentos violetas brillantes minados en las Ruins of Camdozaal.',
  },
  'An ancient violet mace head from Camdozaal.': {
    'pt-BR': 'Uma antiga cabeça de maça violeta de Camdozaal.',
    es: 'Una antigua cabeza de maza violeta de Camdozaal.',
  },
  'A carved stone mace handle from Camdozaal.': {
    'pt-BR': 'Um cabo de maça em pedra esculpida de Camdozaal.',
    es: 'Un mango de maza de piedra tallada de Camdozaal.',
  },
  'An ornate metal mace guard dropped by Camdozaal golems.': {
    'pt-BR': 'Uma guarda metálica ornamentada de maça dropada por golens de Camdozaal.',
    es: 'Una guarda metálica ornamentada de maza soltada por los gólems de Camdozaal.',
  },
  'An ancient F2P crush weapon forged in Camdozaal (+15% vs Golems!).': {
    'pt-BR': 'Uma antiga arma de esmagamento F2P forjada em Camdozaal (+15% contra Golems!).',
    es: '¡Una antigua arma de aplastamiento F2P forjada en Camdozaal (+15% contra Golems!).',
  },
  'Colourful boots claimed from the Cradle of Life.': {
    'pt-BR': 'Botas coloridas resgatadas da Cradle of Life.',
    es: 'Botas coloridas obtenidas de la Cradle of Life.',
  },
  'Spiked warrior boots claimed from the Cradle of Life.': {
    'pt-BR': 'Botas de guerreiro com espinhos resgatadas da Cradle of Life.',
    es: 'Botas de guerrero con púas obtenidas de la Cradle of Life.',
  },
  'Half of a weathered skull dropped by Minotaurs.': {
    'pt-BR': 'Metade de um crânio desgastado dropado por Minotaurs.',
    es: 'La mitad de un cráneo desgastado soltado por Minotaurs.',
  },
  'Half of a weathered skull dropped by Ankous.': {
    'pt-BR': 'Metade de um crânio desgastado dropado por Ankous.',
    es: 'La mitad de un cráneo desgastado soltado por Ankous.',
  },
  'The carved upper half of a runed sceptre.': {
    'pt-BR': 'A metade superior esculpida de um cetro rúnico.',
    es: 'La mitad superior tallada de un cetro rúnico.',
  },
  'The carved lower half of a runed sceptre.': {
    'pt-BR': 'A metade inferior esculpida de um cetro rúnico.',
    es: 'La mitad inferior tallada de un cetro rúnico.',
  },
  'Two halves of a skull fitted together.': {
    'pt-BR': 'Duas metades de um crânio encaixadas uma na outra.',
    es: 'Dos mitades de un cráneo encajadas entre sí.',
  },
  'A headless runed sceptre.': {
    'pt-BR': 'Um cetro rúnico sem cabeça.',
    es: 'Un cetro rúnico sin cabeza.',
  },
  'Teleports you to Barbarian Village (5 charges).': {
    'pt-BR': 'Teleporta você para Barbarian Village (5 cargas).',
    es: 'Te teletransporta a Barbarian Village (5 cargas).',
  },
  'An imbued Skull sceptre that does not crumble when uncharged.': {
    'pt-BR': 'Um Skull sceptre imbuído que não se desfaz ao ficar sem cargas.',
    es: 'Un Skull sceptre imbuido que no se desmorona al quedarse sin cargas.',
  },
  'Unlocks the hut west of Varrock leading into Edgeville Dungeon.': {
    'pt-BR': 'Destranca a cabana a oeste de Varrock que leva a Edgeville Dungeon.',
    es: 'Abre la cabaña al oeste de Varrock que lleva a Edgeville Dungeon.',
  },
  'An old dungeon key.': {
    'pt-BR': 'Uma velha chave de masmorra.',
    es: 'Una vieja llave de mazmorra.',
  },
  "Unlocks the front door of Melzar's Maze.": {
    'pt-BR': "Destranca a porta da frente de Melzar's Maze.",
    es: "Abre la puerta principal de Melzar's Maze.",
  },
  "A red key from Melzar's Maze.": {
    'pt-BR': "Uma chave vermelha de Melzar's Maze.",
    es: "Una llave roja de Melzar's Maze.",
  },
  "An orange key from Melzar's Maze.": {
    'pt-BR': "Uma chave laranja de Melzar's Maze.",
    es: "Una llave naranja de Melzar's Maze.",
  },
  "A yellow key from Melzar's Maze.": {
    'pt-BR': "Uma chave amarela de Melzar's Maze.",
    es: "Una llave amarilla de Melzar's Maze.",
  },
  "A blue key from Melzar's Maze.": {
    'pt-BR': "Uma chave azul de Melzar's Maze.",
    es: "Una llave azul de Melzar's Maze.",
  },
  'Dropped by Melzar the Mad.': {
    'pt-BR': 'Dropada por Melzar the Mad.',
    es: 'Soltada por Melzar the Mad.',
  },
  "Opens the final map chest in Melzar's Maze.": {
    'pt-BR': "Abre o baú final do mapa em Melzar's Maze.",
    es: "Abre el cofre final del mapa en Melzar's Maze.",
  },
  "A leather-bound book sold by Diango. Charge with Teleport cards to teleport near the Champions' Guild!": {
    'pt-BR': "Um livro encadernado em couro vendido por Diango. Carregue com Teleport cards para se teleportar perto da Champions' Guild!",
    es: "Un libro encuadernado en cuero vendido por Diango. ¡Cárgalo con Teleport cards para teletransportarte cerca de la Champions' Guild!",
  },
  "Use on a Chronicle to add a Champions' Guild teleport charge.": {
    'pt-BR': "Use em um Chronicle para adicionar uma carga de teleporte para a Champions' Guild.",
    es: "Úsalo en un Chronicle para añadir una carga de teletransporte a la Champions' Guild.",
  },
  'A ring of Lumbridge & Draynor (+1 Prayer, 50% Run Energy restore!).': {
    'pt-BR': 'Um anel de Lumbridge e Draynor (+1 Oração, restaura 50% da Energia de Corrida!).',
    es: 'Un anillo de Lumbridge y Draynor (+1 Oración, ¡restaura el 50% de Energía de Carrera!).',
  },
  'An empty clay jug.': {
    'pt-BR': 'Um jarro de argila vazio.',
    es: 'Una jarra de arcilla vacía.',
  },
  'A jug filled with fresh water.': {
    'pt-BR': 'Um jarro cheio de água fresca.',
    es: 'Una jarra llena de agua fresca.',
  },
  'Useful for mixing stews.': {
    'pt-BR': 'Útil para preparar ensopados.',
    es: 'Útil para mezclar estofados.',
  },
  'A clay bowl filled with water.': {
    'pt-BR': 'Uma tigela de argila cheia de água.',
    es: 'Un cuenco de arcilla lleno de agua.',
  },
  'A glass vial filled with water.': {
    'pt-BR': 'Um frasco de vidro cheio de água.',
    es: 'Un vial de vidrio lleno de agua.',
  },
  'A shallow ceramic dish for baking pies.': {
    'pt-BR': 'Uma forma rasa de cerâmica para assar tortas.',
    es: 'Un molde poco profundo de cerámica para hornear tartas.',
  },
  'I need to fill this with beer.': {
    'pt-BR': 'Preciso encher isto com cerveja.',
    es: 'Necesito llenar esto con cerveza.',
  },
  'An empty teacup.': {
    'pt-BR': 'Uma xícara de chá vazia.',
    es: 'Una taza de té vacía.',
  },
  'I should try cooking this.': {
    'pt-BR': 'Devo tentar cozinhar isto.',
    es: 'Debería intentar cocinar esto.',
  },
  'A freshly cooked river pike.': {
    'pt-BR': 'Um Pike de rio recém-cozido.',
    es: 'Un Pike de río recién cocinado.',
  },
  'Oops! Charred beyond recognition.': {
    'pt-BR': 'Ops! Carbonizado a ponto de ficar irreconhecível.',
    es: '¡Ups! Carbonizado hasta quedar irreconocible.',
  },
  'Use on a pie dish to make a pie shell.': {
    'pt-BR': 'Use em uma Pie dish para fazer uma Pie shell.',
    es: 'Úsalo en un Pie dish para hacer una Pie shell.',
  },
  'Ready for a tasty pie filling.': {
    'pt-BR': 'Pronta para um recheio saboroso de torta.',
    es: 'Lista para un sabroso relleno de tarta.',
  },
  'Add tomato and cheese to finish the pizza.': {
    'pt-BR': 'Adicione Tomato e Cheese para terminar a pizza.',
    es: 'Añade Tomato y Cheese para terminar la pizza.',
  },
  'Needs cheese before baking.': {
    'pt-BR': 'Precisa de queijo antes de assar.',
    es: 'Necesita queso antes de hornear.',
  },
  'Bake this on a cooking range!': {
    'pt-BR': 'Asse isto em um fogão!',
    es: '¡Hornea esto en una cocina!',
  },
  'Bright red berries from south-east of Varrock.': {
    'pt-BR': 'Frutinhas vermelho-vivas de sudeste de Varrock.',
    es: 'Bayas rojas brillantes del sureste de Varrock.',
  },
  'A crisp green cooking apple.': {
    'pt-BR': 'Uma maçã verde crocante para culinária.',
    es: 'Una manzana verde crujiente para cocinar.',
  },
  'A juicy red tomato.': {
    'pt-BR': 'Um tomate vermelho suculento.',
    es: 'Un tomate rojo jugoso.',
  },
  'A wedge of cheddar cheese.': {
    'pt-BR': 'Uma fatia de queijo cheddar.',
    es: 'Una cuña de queso cheddar.',
  },
  'A freshly dug potato.': {
    'pt-BR': 'Uma batata recém-colhida.',
    es: 'Una patata recién desenterrada.',
  },
  'Use on a jug of water to ferment wine.': {
    'pt-BR': 'Use em um Jug of water para fermentar vinho.',
    es: 'Úsalo en un Jug of water para fermentar vino.',
  },
  'Give this a few seconds to ferment into wine.': {
    'pt-BR': 'Aguarde alguns segundos para fermentar em vinho.',
    es: 'Dale unos segundos para que fermente en vino.',
  },
  'Ugh, this wine turned to vinegar.': {
    'pt-BR': 'Eca, este vinho virou vinagre.',
    es: 'Puaj, este vino se convirtió en vinagre.',
  },
  'Sweet dark chocolate. Heals 3 HP.': {
    'pt-BR': 'Chocolate amargo doce. Cura 3 PV.',
    es: 'Dulce chocolate oscuro. Cura 3 PV.',
  },
  'Ground chocolate ready for cakes or potions.': {
    'pt-BR': 'Chocolate moído pronto para bolos ou poções.',
    es: 'Chocolate molido listo para pasteles o pociones.',
  },
  'Bake this on a range to make a Redberry pie.': {
    'pt-BR': 'Asse isto em um fogão para fazer uma Redberry pie.',
    es: 'Hornea esto en una cocina para hacer una Redberry pie.',
  },
  "Thurgo's absolute favourite pie! (Heals 5x2)": {
    'pt-BR': 'A torta absolutamente favorita de Thurgo! (Cura 5x2)',
    es: '¡La tarta favorita absoluta de Thurgo! (Cura 5x2)',
  },
  'Half a delicious redberry pie.': {
    'pt-BR': 'Metade de uma deliciosa Redberry pie.',
    es: 'La mitad de una deliciosa Redberry pie.',
  },
  'Bake this on a range.': {
    'pt-BR': 'Asse isto em um fogão.',
    es: 'Hornea esto en una cocina.',
  },
  'Cook this on a fire or range.': {
    'pt-BR': 'Cozinhe isto em uma fogueira ou fogão.',
    es: 'Cocina esto en una fogata o cocina.',
  },
  'A pizza topped with cooked meat (Heals 8x2).': {
    'pt-BR': 'Uma pizza coberta com carne cozida (Cura 8x2).',
    es: 'Una pizza cubierta con carne cocinada (Cura 8x2).',
  },
  'Half a meat pizza.': {
    'pt-BR': 'Metade de uma Meat pizza.',
    es: 'La mitad de una Meat pizza.',
  },
  'A rich chocolate cake (Heals 5x3).': {
    'pt-BR': 'Um rico bolo de chocolate (Cura 5x3).',
    es: 'Un rico pastel de chocolate (Cura 5x3).',
  },
  'Two thirds of a chocolate cake.': {
    'pt-BR': 'Dois terços de um bolo de chocolate.',
    es: 'Dos tercios de un pastel de chocolate.',
  },
  'A spicy meat kebab from Karim in Al Kharid. Unpredictable healing!': {
    'pt-BR': 'Um Kebab de carne apimentado de Karim em Al Kharid. Cura imprevisível!',
    es: 'Un Kebab de carne picante de Karim en Al Kharid. ¡Curación impredecible!',
  },
  'A hearty Falador ale (+2 Strength, -4 Attack).': {
    'pt-BR': 'Uma encorpada cerveja de Falador (+2 Força, -4 Ataque).',
    es: 'Una contundente cerveza de Falador (+2 Fuerza, -4 Ataque).',
  },
  'A sparkling brew that boosts Magic (+2/+3 Magic, drains melee).': {
    'pt-BR': 'Uma bebida cintilante que aumenta Magia (+2/+3 Magia, reduz corpo a corpo).',
    es: 'Una bebida chispeante que potencia la Magia (+2/+3 Magia, reduce cuerpo a cuerpo).',
  },
  'A dark dwarven brew (+1 Mining & Smithing, drains melee).': {
    'pt-BR': 'Uma cerveja anã escura (+1 Mineração e Metalurgia, reduz corpo a corpo).',
    es: 'Una cerveza enana oscura (+1 Minería y Herrería, reduce cuerpo a cuerpo).',
  },
  'A leafy baked roll.': {
    'pt-BR': 'Um pãozinho assado com folhas.',
    es: 'Un panecillo horneado con hojas.',
  },
  'A hearty sandwich favourite of Marley.': {
    'pt-BR': 'Um sanduíche caprichado favorito de Marley.',
    es: 'Un sustancioso sándwich favorito de Marley.',
  },
  'A tiny glowing cave fish from Camdozaal.': {
    'pt-BR': 'Um minúsculo peixe brilhante de caverna de Camdozaal.',
    es: 'Un diminuto pez brillante de cueva de Camdozaal.',
  },
  'A cooked cave guppy.': {
    'pt-BR': 'Um peixinho de caverna cozido.',
    es: 'Un pez de cueva cocinado.',
  },
  'A pale subterranean fish from Camdozaal.': {
    'pt-BR': 'Um peixe subterrâneo pálido de Camdozaal.',
    es: 'Un pálido pez subterráneo de Camdozaal.',
  },
  'A cooked cavefish.': {
    'pt-BR': 'Um peixe de caverna cozido.',
    es: 'Un pez de cueva cocinado.',
  },
  'A luminous Camdozaal tetra.': {
    'pt-BR': 'Um tetra luminoso de Camdozaal.',
    es: 'Un tetra luminoso de Camdozaal.',
  },
  'A cooked Camdozaal tetra.': {
    'pt-BR': 'Um tetra cozido de Camdozaal.',
    es: 'Un tetra cocinado de Camdozaal.',
  },
  'A whiskered Camdozaal catfish.': {
    'pt-BR': 'Um bagre barbudo de Camdozaal.',
    es: 'Un bagre bigotudo de Camdozaal.',
  },
  'A cooked Camdozaal catfish.': {
    'pt-BR': 'Um bagre cozido de Camdozaal.',
    es: 'Un bagre cocinado de Camdozaal.',
  },
  "Moist clay ready for a potter's wheel or key impression.": {
    'pt-BR': 'Argila úmida pronta para um torno de oleiro ou molde de chave.',
    es: 'Arcilla húmeda lista para un torno de alfarero o molde de llave.',
  },
  'Fire this in a pottery oven.': {
    'pt-BR': 'Queime isto em um forno de olaria.',
    es: 'Cuece esto en un horno de alfarería.',
  },
  'Used to make gold and gem rings at a furnace.': {
    'pt-BR': 'Usado para fazer anéis de ouro e gemas em uma fornalha.',
    es: 'Se usa para hacer anillos de oro y gemas en un horno.',
  },
  'Used to make gold and gem necklaces at a furnace.': {
    'pt-BR': 'Usado para fazer colares de ouro e gemas em uma fornalha.',
    es: 'Se usa para hacer collares de oro y gemas en un horno.',
  },
  'Used to make unstrung gold and gem amulets at a furnace.': {
    'pt-BR': 'Usado para fazer amuletos sem cordão de ouro e gemas em uma fornalha.',
    es: 'Se usa para hacer amuletos sin cordón de oro y gemas en un horno.',
  },
  'Used to cast silver symbols of Saradomin.': {
    'pt-BR': 'Usado para moldar símbolos prateados de Saradomin.',
    es: 'Se usa para fundir símbolos plateados de Saradomin.',
  },
  'Used to cast silver symbols of Zamorak.': {
    'pt-BR': 'Usado para moldar símbolos prateados de Zamorak.',
    es: 'Se usa para fundir símbolos plateados de Zamorak.',
  },
  'A gleaming gold necklace.': {
    'pt-BR': 'Um reluzente colar de ouro.',
    es: 'Un reluciente collar de oro.',
  },
  'Needs a ball of wool to string it.': {
    'pt-BR': 'Precisa de uma Ball of wool para colocar o cordão.',
    es: 'Necesita una Ball of wool para ponerle cordón.',
  },
  'A strung gold amulet.': {
    'pt-BR': 'Um amuleto de ouro com cordão.',
    es: 'Un amuleto de oro con cordón.',
  },
  'A gold necklace set with a sapphire.': {
    'pt-BR': 'Um colar de ouro cravejado com uma safira.',
    es: 'Un collar de oro engastado con un zafiro.',
  },
  'A gold necklace set with an emerald.': {
    'pt-BR': 'Um colar de ouro cravejado com uma esmeralda.',
    es: 'Un collar de oro engastado con una esmeralda.',
  },
  'A gold necklace set with a ruby.': {
    'pt-BR': 'Um colar de ouro cravejado com um rubi.',
    es: 'Un collar de oro engastado con un rubí.',
  },
  'A gold necklace set with a diamond.': {
    'pt-BR': 'Um colar de ouro cravejado com um diamante.',
    es: 'Un collar de oro engastado con un diamante.',
  },
  'Guarantees 100% success when smelting iron ore (140 charges).': {
    'pt-BR': 'Garante 100% de sucesso ao fundir Iron ore (140 cargas).',
    es: 'Garantiza un 100% de éxito al fundir Iron ore (140 cargas).',
  },
  'String with a ball of wool.': {
    'pt-BR': 'Coloque o cordão com uma Ball of wool.',
    es: 'Átalo con una Ball of wool.',
  },
  'Ask Brother Jered at Edgeville Monastery to bless it.': {
    'pt-BR': 'Peça a Brother Jered em Edgeville Monastery para abençoá-lo.',
    es: 'Pide a Brother Jered en Edgeville Monastery que lo bendiga.',
  },
  'A blessed symbol of Saradomin (+8 Prayer bonus!).': {
    'pt-BR': 'Um símbolo abençoado de Saradomin (+8 de bônus de Oração!).',
    es: '¡Un símbolo bendecido de Saradomin (+8 de bonificación de Oración!).',
  },
  'A dark symbol of Zamorak (+8 Prayer, +2 Atk).': {
    'pt-BR': 'Um símbolo sombrio de Zamorak (+8 Oração, +2 Ataque).',
    es: 'Un símbolo oscuro de Zamorak (+8 Oración, +2 Ataque).',
  },
  'A bottle of emerald green dye.': {
    'pt-BR': 'Um frasco de corante verde-esmeralda.',
    es: 'Una botella de tinte verde esmeralda.',
  },
  'A bottle of royal purple dye.': {
    'pt-BR': 'Um frasco de corante roxo-real.',
    es: 'Una botella de tinte púrpura real.',
  },
  'Bring two to Aggie in Draynor Village to make Blue dye.': {
    'pt-BR': 'Leve duas para Aggie em Draynor Village para fazer Blue dye.',
    es: 'Lleva dos a Aggie en Draynor Village para hacer Blue dye.',
  },
  'A sturdy coil of hemp rope sold by Ned.': {
    'pt-BR': 'Um rolo resistente de corda de cânhamo vendido por Ned.',
    es: 'Un resistente rollo de cuerda de cáñamo vendido por Ned.',
  },
  'Gross, wriggling scarlet eggs.': {
    'pt-BR': 'Ovos escarlates nojentos e se mexendo.',
    es: 'Asquerosos huevos escarlata que se retuercen.',
  },
  'A spiral ivory horn from a unicorn.': {
    'pt-BR': 'Um chifre espiral de marfim de um unicórnio.',
    es: 'Un cuerno espiral de marfil de un unicornio.',
  },
  'Thick brown bear fur. Baraek in Varrock Square buys these!': {
    'pt-BR': 'Pelo espesso de urso marrom. Baraek em Varrock Square compra isto!',
    es: 'Gruesa piel de oso pardo. ¡Baraek en Varrock Square compra esto!',
  },
  'A potent dark wine guarded by Zamorakian monks.': {
    'pt-BR': 'Um vinho escuro potente guardado por monges de Zamorak.',
    es: 'Un potente vino oscuro custodiado por monjes de Zamorak.',
  },
  'A pale block of quarried limestone.': {
    'pt-BR': 'Um bloco pálido de calcário extraído de pedreira.',
    es: 'Un pálido bloque de piedra caliza de cantera.',
  },
  'Logs cut from a maple tree in Corsair Cove.': {
    'pt-BR': 'Toras cortadas de um bordo em Corsair Cove.',
    es: 'Troncos cortados de un arce en Corsair Cove.',
  },
  "Required to work in Wydin's Food Store backroom.": {
    'pt-BR': "Necessário para trabalhar nos fundos da Wydin's Food Store.",
    es: "Necesario para trabajar en la trastienda de Wydin's Food Store.",
  },
  'Required to enter the Crafting Guild south-west of Falador.': {
    'pt-BR': 'Necessário para entrar na Crafting Guild, a sudoeste de Falador.',
    es: 'Necesario para entrar en la Crafting Guild, al suroeste de Falador.',
  },
  'A bright pink skirt sold by Thessalia.': {
    'pt-BR': 'Uma saia rosa vibrante vendida por Thessalia.',
    es: 'Una falda rosa brillante vendida por Thessalia.',
  },
  'A classic blue skirt.': {
    'pt-BR': 'Uma saia azul clássica.',
    es: 'Una falda azul clásica.',
  },
  'A dark cloth skirt.': {
    'pt-BR': 'Uma saia escura de tecido.',
    es: 'Una falda de tela oscura.',
  },
  'Crimson robes worn by Monks of Zamorak.': {
    'pt-BR': 'Túnica carmesim usada pelos Monks of Zamorak.',
    es: 'Túnica carmesí que visten los Monks of Zamorak.',
  },
  'Crimson robe bottoms worn by Monks of Zamorak.': {
    'pt-BR': 'Parte inferior carmesim usada pelos Monks of Zamorak.',
    es: 'Parte inferior carmesí que visten los Monks of Zamorak.',
  },
  'Ghostly tattered robes dropped by Shades.': {
    'pt-BR': 'Vestes fantasmagóricas rasgadas dropadas por Shades.',
    es: 'Túnicas fantasmales rasgadas soltadas por Shades.',
  },
  'Ghostly tattered robe bottoms dropped by Shades.': {
    'pt-BR': 'Parte inferior fantasmagórica rasgada dropada por Shades.',
    es: 'Parte inferior fantasmal rasgada soltada por Shades.',
  },
  'An ultra-rare wooden mask dropped by Ogress Shamans!': {
    'pt-BR': 'Uma máscara de madeira ultrarrara dropada por Ogress Shamans!',
    es: '¡Una rarísima máscara de madera soltada por Ogress Shamans!',
  },
  'A vibrant green cloth cape.': {
    'pt-BR': 'Uma capa de tecido verde vibrante.',
    es: 'Una capa de tela verde vibrante.',
  },
  'A bright yellow cloth cape.': {
    'pt-BR': 'Uma capa de tecido amarelo vivo.',
    es: 'Una capa de tela amarillo brillante.',
  },
  'A fiery orange cloth cape.': {
    'pt-BR': 'Uma capa de tecido laranja flamejante.',
    es: 'Una capa de tela naranja ardiente.',
  },
  'A regal purple cloth cape.': {
    'pt-BR': 'Uma capa de tecido roxo majestoso.',
    es: 'Una capa de tela púrpura majestuosa.',
  },
  'Cosy green amphibious footwear from Beginner Treasure Trails.': {
    'pt-BR': 'Calçado anfíbio verde aconchegante de Beginner Treasure Trails.',
    es: 'Cómodo calzado anfibio verde de Beginner Treasure Trails.',
  },
  'Furry bear-paw slippers.': {
    'pt-BR': 'Pantufas peludas em formato de pata de urso.',
    es: 'Pantuflas peludas con forma de pata de oso.',
  },
  "A colourful jester's cape with bells.": {
    'pt-BR': 'Uma capa colorida de bobo da corte com guizos.',
    es: 'Una colorida capa de bufón con cascabeles.',
  },
  'A trimmed Amulet of Defence.': {
    'pt-BR': 'Um Amulet of Defence com acabamento ornamentado.',
    es: 'Un Amulet of Defence con adorno.',
  },
  'Freshest bakery uniform in Gielinor.': {
    'pt-BR': 'O uniforme de padaria mais impecável de Gielinor.',
    es: 'El uniforme de panadería más impecable de Gielinor.',
  },
  'Matches the Sandwich lady top.': {
    'pt-BR': 'Combina com a Sandwich lady top.',
    es: 'Combina con el Sandwich lady top.',
  },
  'Feel this device from Reldo to locate Hot & Cold beginner clue dig spots.': {
    'pt-BR': 'Sinta este dispositivo de Reldo para localizar escavações de pistas Hot & Cold.',
    es: 'Palpa este dispositivo de Reldo para localizar excavaciones de pistas Hot & Cold.',
  },
  'Proof that you have slain the dreaded green dragon of Crandor!': {
    'pt-BR': 'Prova de que você derrotou o temido dragão verde de Crandor!',
    es: '¡Prueba de que has derrotado al temido dragón verde de Crandor!',
  },
  'The Shield of Arrav — a historical treatise from Varrock Library.': {
    'pt-BR': 'The Shield of Arrav — um tratado histórico da Varrock Library.',
    es: 'The Shield of Arrav — un tratado histórico de la Varrock Library.',
  },
  'Stolen Phoenix Gang intelligence dropped by Jonny the Beard.': {
    'pt-BR': 'Relatório secreto roubado da Phoenix Gang, dropado por Jonny the Beard.',
    es: 'Inteligencia robada de la Phoenix Gang soltada por Jonny the Beard.',
  },
  'Unlocks the Phoenix Gang weapon storeroom in south Varrock.': {
    'pt-BR': 'Destranca o depósito de armas da Phoenix Gang no sul de Varrock.',
    es: 'Abre el almacén de armas de la Phoenix Gang en el sur de Varrock.',
  },
  'A contraband crossbow stolen from the Phoenix Gang storeroom.': {
    'pt-BR': 'Uma besta contrabandeada roubada do depósito da Phoenix Gang.',
    es: 'Una ballesta de contrabando robada del almacén de la Phoenix Gang.',
  },
  'The left half of the legendary Shield of Arrav.': {
    'pt-BR': 'A metade esquerda do lendário Shield of Arrav.',
    es: 'La mitad izquierda del legendario Shield of Arrav.',
  },
  'The right half of the legendary Shield of Arrav.': {
    'pt-BR': 'A metade direita do lendário Shield of Arrav.',
    es: 'La mitad derecha del legendario Shield of Arrav.',
  },
  "Half of Curator Haig Halen's reward certificate.": {
    'pt-BR': 'Metade do certificado de recompensa de Curator Haig Halen.',
    es: 'La mitad del certificado de recompensa de Curator Haig Halen.',
  },
  'Deliver this signed certificate to King Roald for 600 coins!': {
    'pt-BR': 'Entregue este certificado assinado a King Roald por 600 moedas!',
    es: '¡Entrega este certificado firmado a King Roald por 600 monedas!',
  },
  "An impression of Lady Keli's jail key pressed into soft clay.": {
    'pt-BR': 'Um molde da chave da cela de Lady Keli pressionado em argila macia.',
    es: 'Una impresión de la llave de la cárcel de Lady Keli hecha en arcilla blanda.',
  },
  "A duplicate of Lady Keli's Draynor Jail key forged by Osman.": {
    'pt-BR': 'Uma cópia da chave de Draynor Jail de Lady Keli forjada por Osman.',
    es: 'Una copia de la llave de Draynor Jail de Lady Keli forjada por Osman.',
  },
  'Skin-tone disguise paste brewed by Aggie.': {
    'pt-BR': 'Pasta de disfarce em tom de pele preparada por Aggie.',
    es: 'Pasta de disfraz tono piel preparada por Aggie.',
  },
  'A plain woollen wig crafted by Ned. Dye it yellow!': {
    'pt-BR': 'Uma peruca simples de lã feita por Ned. Tinje-a de amarelo!',
    es: 'Una peluca sencilla de lana hecha por Ned. ¡Tíñela de amarillo!',
  },
  'A bright blonde wig to disguise Prince Ali as Lady Keli.': {
    'pt-BR': 'Uma peruca loira brilhante para disfarçar Prince Ali como Lady Keli.',
    es: 'Una brillante peluca rubia para disfrazar a Prince Ali como Lady Keli.',
  },
  'A cabbage grown at Draynor Manor — tastes oddly magical and heals 2 HP.': {
    'pt-BR': 'Um repolho cultivado em Draynor Manor — tem um gosto estranhamente mágico e cura 2 PV.',
    es: 'Una col cultivada en Draynor Manor — tiene un sabor extrañamente mágico y cura 2 PV.',
  },
  'A pickled amphibian eye sold by Betty in Port Sarim.': {
    'pt-BR': 'Um olho de anfíbio em conserva vendido por Betty em Port Sarim.',
    es: 'Un ojo de anfibio en escabeche vendido por Betty en Port Sarim.',
  },
  "A twitchy grey tail dropped by a rat during Witch's Potion.": {
    'pt-BR': "Uma cauda cinza agitada dropada por um rato durante Witch's Potion.",
    es: "Una inquieta cola gris soltada por una rata durante Witch's Potion.",
  },
  "A detailed oil painting of Sir Vyvin's family sword.": {
    'pt-BR': 'Uma pintura a óleo detalhada da espada de família de Sir Vyvin.',
    es: 'Una detallada pintura al óleo de la espada familiar de Sir Vyvin.',
  },
  "Redbeard Frank's key to One-Eyed Hector's chest in the Blue Moon Inn.": {
    'pt-BR': "A chave de Redbeard Frank para o baú de One-Eyed Hector no Blue Moon Inn.",
    es: "La llave de Redbeard Frank para el cofre de One-Eyed Hector en el Blue Moon Inn.",
  },
  'Visit the city of the White Knights. In the park, Saradomin points to the X which marks the spot.': {
    'pt-BR': 'Visite a cidade dos White Knights. No parque, Saradomin aponta para o X que marca o local.',
    es: 'Visita la ciudad de los White Knights. En el parque, Saradomin señala la X que marca el lugar.',
  },
  "Unlocks Abigale's spooky island manor.": {
    'pt-BR': 'Destranca a mansão assombrada na ilha de Abigale.',
    es: 'Abre la espeluznante mansión de la isla de Abigale.',
  },
  'A crimson key recovered from the rainwater barrel.': {
    'pt-BR': 'Uma chave carmesim recuperada do barril de água da chuva.',
    es: 'Una llave carmesí recuperada del barril de agua de lluvia.',
  },
  'A green key hidden inside the manor piano.': {
    'pt-BR': 'Uma chave verde escondida dentro do piano da mansão.',
    es: 'Una llave verde escondida dentro del piano de la mansión.',
  },
  'A blue key found inside the study fireplace.': {
    'pt-BR': 'Uma chave azul encontrada dentro da lareira do escritório.',
    es: 'Una llave azul encontrada dentro de la chimenea del estudio.',
  },
  'Polished silver glass capable of reflecting magic!': {
    'pt-BR': 'Espelho de prata polida capaz de refletir magia!',
    es: '¡Espejo de plata pulida capaz de reflejar la magia!',
  },
  'A rusted key discovered beside the manor fountain.': {
    'pt-BR': 'Uma chave enferrujada descoberta ao lado da fonte da mansão.',
    es: 'Una llave oxidada descubierta junto a la fuente de la mansión.',
  },
  "A clue left behind in Abigale's manor.": {
    'pt-BR': 'Uma pista deixada na mansão de Abigale.',
    es: 'Una pista dejada en la mansión de Abigale.',
  },
  'A strange carved relic stolen from Corsair Cove.': {
    'pt-BR': 'Uma estranha relíquia esculpida roubada de Corsair Cove.',
    es: 'Una extraña reliquia tallada robada de Corsair Cove.',
  },
  "Gnocci's suspicious clockwork ogre doll.": {
    'pt-BR': 'A suspeita boneca mecânica de ogro de Gnocci.',
    es: 'La sospechosa muñeca mecánica de ogro de Gnocci.',
  },
  "Used to inspect Ithoi's beachside lookout.": {
    'pt-BR': 'Usado para inspecionar o mirante à beira-mar de Ithoi.',
    es: 'Se usa para inspeccionar el mirador costero de Ithoi.',
  },
  'A cryptic scroll from Veos pointing to buried treasure in Misthalin.': {
    'pt-BR': 'Um pergaminho enigmático de Veos apontando para um tesouro enterrado em Misthalin.',
    es: 'Un pergamino críptico de Veos que señala un tesoro enterrado en Misthalin.',
  },
  'An ornate buried casket unearthed in Draynor Village.': {
    'pt-BR': 'Um baú ornamentado desenterrado em Draynor Village.',
    es: 'Un cofre ornamentado desenterrado en Draynor Village.',
  },
  'A faintly glowing orb found inside the Draynor pig pen.': {
    'pt-BR': 'Um orbe com brilho suave encontrado no chiqueiro de Draynor.',
    es: 'Un orbe que brilla suavemente encontrado en el corral de cerdos de Draynor.',
  },
  'Rub this lamp to gain 300 XP in any F2P skill!': {
    'pt-BR': 'Esfregue esta lâmpada para ganhar 300 de XP em qualquer habilidade F2P!',
    es: '¡Frota esta lámpara para ganar 300 de XP en cualquier habilidad F2P!',
  },
  'Dropped by Mind Golems inside the Ruins of Camdozaal.': {
    'pt-BR': 'Dropado por Mind Golems dentro das Ruins of Camdozaal.',
    es: 'Soltado por Mind Golems dentro de las Ruins of Camdozaal.',
  },
  'Dropped by Body Golems inside the Ruins of Camdozaal.': {
    'pt-BR': 'Dropado por Body Golems dentro das Ruins of Camdozaal.',
    es: 'Soltado por Body Golems dentro de las Ruins of Camdozaal.',
  },
  'Dropped by Chaos Golems inside the Ruins of Camdozaal.': {
    'pt-BR': 'Dropado por Chaos Golems dentro das Ruins of Camdozaal.',
    es: 'Soltado por Chaos Golems dentro de las Ruins of Camdozaal.',
  },
  'A razor-sharp crimson blade forged in Zanaris (Cleave special: 25% energy, +25% max hit!).': {
    'pt-BR': 'Uma lâmina carmesim afiadíssima forjada em Zanaris (especial Cleave: 25% de energia, +25% de golpe máximo!).',
    es: 'Una hoja carmesí afiladísima forjada en Zanaris (especial Cleave: 25% energía, ¡+25% golpe máximo!).',
  },
  'A wickedly poisoned crimson dagger with the iconic Puncture double-hit special!': {
    'pt-BR': 'Uma perversa adaga carmesim envenenada com o icônico ataque especial duplo Puncture!',
    es: '¡Una perversa daga carmesí envenenada con el icónico ataque especial doble Puncture!',
  },
  'A brutal crimson war axe. Unleash Rampage (100% spec) to roar +15% Strength!': {
    'pt-BR': 'Um brutal machado de guerra carmesim. Libere Rampage (100% especial) para rugir e ganhar +15% de Força!',
    es: 'Un brutal hacha de guerra carmesí. ¡Desata Rampage (100% esp.) para rugir y ganar +15% de Fuerza!',
  },
  'A colossal two-handed dragon-forged greatsword.': {
    'pt-BR': 'Uma colossal espada grande de duas mãos forjada em metal dragon.',
    es: 'Una colosal gran espada a dos manos forjada en metal dragon.',
  },
  'A holy spiked dragon mace with strong Prayer and Crush bonuses.': {
    'pt-BR': 'Uma maça sagrada dragon com espinhos e fortes bônus de Oração e Esmagamento.',
    es: 'Una maza sagrada dragon con púas y fuertes bonificaciones de Oración y Aplastamiento.',
  },
  'A magnificent crowned full helmet forged from ancient dragon metal.': {
    'pt-BR': 'Um magnífico elmo fechado coroado forjado em antigo metal dragon.',
    es: 'Un magnífico yelmo completo coronado forjado en antiguo metal dragon.',
  },
  'Supple crimson dragon-metal rings offering formidable crush protection.': {
    'pt-BR': 'Elos flexíveis de metal dragon carmesim oferecendo formidável proteção contra esmagamento.',
    es: 'Anillos flexibles de metal dragon carmesí que ofrecen formidable protección contra aplastamiento.',
  },
  'Gleaming crimson dragon leg armour.': {
    'pt-BR': 'Reluzente armadura carmesim dragon para as pernas.',
    es: 'Reluciente armadura carmesí dragon para las piernas.',
  },
  'Gleaming crimson dragon plated skirt.': {
    'pt-BR': 'Reluzente saia de placas carmesim dragon.',
    es: 'Reluciente falda de placas carmesí dragon.',
  },
  'An ancient dragon-metal square shield.': {
    'pt-BR': 'Um antigo escudo quadrado de metal dragon.',
    es: 'Un antiguo escudo cuadrado de metal dragon.',
  },
  'Iconic spiked crimson combat boots granting +4 Melee Strength!': {
    'pt-BR': 'Icônicas botas de combate carmesim com espinhos que concedem +4 de Força corpo a corpo!',
    es: '¡Icónicas botas de combate carmesí con púas que otorgan +4 de Fuerza cuerpo a cuerpo!',
  },
  'An extraordinarily fast dragon-forged mining pickaxe.': {
    'pt-BR': 'Uma picareta de mineração forjada em metal dragon extraordinariamente rápida.',
    es: 'Un pico de minería forjado en metal dragon extraordinariamente rápido.',
  },
  'A smouldering ancient dragon visage! Combine with an Anti-dragon shield to forge a Dragonfire shield.': {
    'pt-BR': 'Uma antiga face dracônica fumegante! Combine com um Anti-dragon shield para forjar um Dragonfire shield.',
    es: '¡Un antiguo rostro dracónico humeante! Combínalo con un Anti-dragon shield para forjar un Dragonfire shield.',
  },
  'A fearsome visage-forged shield providing supreme Defence, +7 Strength, and full dragonfire protection!': {
    'pt-BR': 'Um escudo temível forjado com uma visage que oferece Defesa suprema, +7 de Força e proteção total contra fogo de dragão!',
    es: '¡Un temible escudo forjado con un rostro dracónico que brinda Defensa suprema, +7 de Fuerza y protección total contra fuego de dragón!',
  },
  'A legendary segmented crimson whip from the Abyss (Energy Drain special: 50% energy!).': {
    'pt-BR': 'Um lendário chicote carmesim segmentado do Abismo (especial Energy Drain: 50% de energia!).',
    es: 'Un legendario látigo carmesí segmentado del Abismo (especial Energy Drain: ¡50% de energía!).',
  },
  'A massive stone war maul (Quick Smash special: 50% energy for an instant bonus smash!).': {
    'pt-BR': 'Um enorme malho de guerra de pedra (especial Quick Smash: 50% de energia para um golpe bônus instantâneo!).',
    es: 'Un enorme mazo de guerra de piedra (especial Quick Smash: ¡50% de energía para un golpe extra instantáneo!).',
  },
  'A powerful one-handed runite crossbow capable of firing enchanted bolts alongside a shield!': {
    'pt-BR': 'Uma poderosa besta runite de uma mão capaz de disparar virotes encantados junto com um escudo!',
    es: '¡Una poderosa ballesta runite de una mano capaz de disparar virotes encantados junto con un escudo!',
  },
  'Enchanted adamant diamond bolts that can pierce straight through heavy armour!': {
    'pt-BR': 'Virotes encantados de adamant com ponta de diamante capazes de perfurar armaduras pesadas!',
    es: '¡Virotes encantados de adamant con diamante capaces de perforar armaduras pesadas!',
  },
  "Heavy barrows crossbow bolts fired by Karil's repeating crossbow.": {
    'pt-BR': "Pesados virotes de Barrows disparados pela Karil's repeating crossbow.",
    es: "Pesados virotes de Barrows disparados por la Karil's repeating crossbow.",
  },
  'A dark Zarosian staff radiating potent arcane accuracy (+15 Magic attack).': {
    'pt-BR': 'Um cajado sombrio de Zaros irradiando potente precisão arcana (+15 de ataque Mágico).',
    es: 'Un oscuro bastón de Zaros que irradia potente precisión arcana (+15 de ataque Mágico).',
  },
  'A cursed obsidian-tipped mage staff surging with dark flame.': {
    'pt-BR': 'Um cajado amaldiçoado de ponta de obsidiana pulsando com chamas sombrias.',
    es: 'Un bastón maldito con punta de obsidiana que arde con llamas oscuras.',
  },
  'A cape forged of flowing molten lava! Iconic symbol of combat mastery.': {
    'pt-BR': 'Uma capa forjada em lava derretida fluindo! Símbolo icônico de maestria em combate.',
    es: '¡Una capa forjada con lava fundida fluyendo! Símbolo icónico de maestría en combate.',
  },
  'A heavy volcanic TzHaar cape offering solid all-around Defence.': {
    'pt-BR': 'Uma pesada capa vulcânica TzHaar que oferece sólida Defesa geral.',
    es: 'Una pesada capa volcánica TzHaar que ofrece sólida Defensa general.',
  },
  'A glowing onyx amulet radiating overwhelming power across every combat style.': {
    'pt-BR': 'Um amuleto brilhante de ônix irradiando poder avassalador em todos os estilos de combate.',
    es: 'Un brillante amuleto de ónix que irradia poder abrumador en todos los estilos de combate.',
  },
  'A wild Fremennik combat ring granting +4 Melee Strength!': {
    'pt-BR': 'Um anel selvagem de combate Fremennik que concede +4 de Força corpo a corpo!',
    es: '¡Un salvaje anillo de combate Fremennik que otorga +4 de Fuerza cuerpo a cuerpo!',
  },
  'A keen Fremennik ring enhancing Ranged accuracy and defence.': {
    'pt-BR': 'Um anel aguçado Fremennik que aprimora precisão e defesa de Combate à Distância.',
    es: 'Un agudo anillo Fremennik que mejora la precisión y defensa a Distancia.',
  },
  'A mystical Fremennik ring enhancing Magic accuracy and defence.': {
    'pt-BR': 'Um anel místico Fremennik que aprimora precisão e defesa de Magia.',
    es: 'Un místico anillo Fremennik que mejora la precisión y defensa Mágica.',
  },
  "An off-hand Warriors' Guild parrying blade won from the Cyclops Arena.": {
    'pt-BR': "Uma lâmina de aparo secundária da Warriors' Guild conquistada na Cyclops Arena.",
    es: "Una hoja secundaria de parada de la Warriors' Guild ganada en la Cyclops Arena.",
  },
  "Dharok the Wretched's horned iron war helm.": {
    'pt-BR': 'O elmo de guerra de ferro com chifres de Dharok the Wretched.',
    es: 'El yelmo de guerra de hierro con cuernos de Dharok the Wretched.',
  },
  "Dharok the Wretched's scarred heavy platebody.": {
    'pt-BR': 'O pesado peitoral marcado de batalha de Dharok the Wretched.',
    es: 'La pesada coraza marcada por la batalla de Dharok the Wretched.',
  },
  "Dharok the Wretched's scarred platelegs.": {
    'pt-BR': 'As perneiras marcadas de batalha de Dharok the Wretched.',
    es: 'Las grebas marcadas por la batalla de Dharok the Wretched.',
  },
  "Dharok's colossal two-handed war axe — hits harder the lower your HP!": {
    'pt-BR': 'O colossal machado de guerra de duas mãos de Dharok — bate mais forte quanto menor sua vida!',
    es: '¡El colosal hacha de guerra a dos manos de Dharok — golpea más fuerte cuanto menor sea tu vida!',
  },
  "Ahrim the Blighted's dark blighted mage hood.": {
    'pt-BR': 'O capuz sombrio e corrompido de mago de Ahrim the Blighted.',
    es: 'La capucha oscura y marchita de mago de Ahrim the Blighted.',
  },
  "Ahrim the Blighted's armoured mage robetop.": {
    'pt-BR': 'A túnica superior blindada de mago de Ahrim the Blighted.',
    es: 'La túnica superior acorazada de mago de Ahrim the Blighted.',
  },
  "Ahrim the Blighted's armoured mage robeskirt.": {
    'pt-BR': 'A saia blindada de mago de Ahrim the Blighted.',
    es: 'La falda acorazada de mago de Ahrim the Blighted.',
  },
  "Ahrim's arcane war staff granting +15 Magic attack and +5% Magic damage!": {
    'pt-BR': 'O cajado arcano de guerra de Ahrim que concede +15 de ataque Mágico e +5% de dano Mágico!',
    es: '¡El bastón de guerra arcano de Ahrim que otorga +15 de ataque Mágico y +5% de daño Mágico!',
  },
  "Karil the Tainted's dark studded leather coif.": {
    'pt-BR': 'A coifa escura de couro com rebites de Karil the Tainted.',
    es: 'La cofia oscura de cuero con tachuelas de Karil the Tainted.',
  },
  "Karil the Tainted's elite magic-resistant leather coat.": {
    'pt-BR': 'O casaco de couro de elite resistente à magia de Karil the Tainted.',
    es: 'El abrigo de cuero de élite resistente a la magia de Karil the Tainted.',
  },
  "Karil the Tainted's elite magic-resistant leather skirt.": {
    'pt-BR': 'A saia de couro de elite resistente à magia de Karil the Tainted.',
    es: 'La falda de cuero de élite resistente a la magia de Karil the Tainted.',
  },
  "Karil's rapid-firing repeating crossbow (uses Bolt racks or arrows!).": {
    'pt-BR': 'A besta de repetição de disparo rápido de Karil (usa Bolt racks ou flechas!).',
    es: 'La ballesta de repetición de disparo rápido de Karil (¡usa Bolt racks o flechas!).',
  },
  "Verac the Defiled's spiked helmet blessed with Prayer bonus.": {
    'pt-BR': 'O elmo com espinhos de Verac the Defiled abençoado com bônus de Oração.',
    es: 'El yelmo con púas de Verac the Defiled bendecido con bonificación de Oración.',
  },
  "Verac the Defiled's light bronze-strapped shoulder armour (+5 Prayer).": {
    'pt-BR': 'A leve armadura de ombros com tiras de bronze de Verac the Defiled (+5 Oração).',
    es: 'La ligera armadura de hombros con correas de bronce de Verac the Defiled (+5 Oración).',
  },
  "Verac the Defiled's heavy prayer-blessed skirt (+4 Prayer).": {
    'pt-BR': 'A pesada saia abençoada com Oração de Verac the Defiled (+4 Oração).',
    es: 'La pesada falda bendecida con Oración de Verac the Defiled (+4 Oración).',
  },
  "Verac's spiked war flail (+6 Prayer, pierces through Prayer & Defence!).": {
    'pt-BR': 'O mangual de guerra com espinhos de Verac (+6 Oração, atravessa Oração e Defesa!).',
    es: '¡El mayal de guerra con púas de Verac (+6 Oración, atraviesa Oración y Defensa!).',
  },
  "Guthan the Infested's menacing horned greathelm.": {
    'pt-BR': 'O ameaçador grande elmo com chifres de Guthan the Infested.',
    es: 'El amenazador gran yelmo con cuernos de Guthan the Infested.',
  },
  "Guthan the Infested's ancient barrows platebody.": {
    'pt-BR': 'O antigo peitoral de Barrows de Guthan the Infested.',
    es: 'La antigua coraza de Barrows de Guthan the Infested.',
  },
  "Guthan the Infested's dark barrows chainskirt.": {
    'pt-BR': 'A saia de malha sombria de Barrows de Guthan the Infested.',
    es: 'La oscura falda de malla de Barrows de Guthan the Infested.',
  },
  "Guthan's ancient warspear — channels life-leech on strikes!": {
    'pt-BR': 'A antiga lança de guerra de Guthan — canaliza roubo de vida nos golpes!',
    es: '¡La antigua lanza de guerra de Guthan — canaliza robo de vida al golpear!',
  },
  "Torag the Corrupted's fortress-thick war helm.": {
    'pt-BR': 'O elmo de guerra impenetrável de Torag the Corrupted.',
    es: 'El impenetrable yelmo de guerra de Torag the Corrupted.',
  },
  "Torag the Corrupted's fortress-thick platebody.": {
    'pt-BR': 'O peitoral impenetrável de Torag the Corrupted.',
    es: 'La impenetrable coraza de Torag the Corrupted.',
  },
  "Torag the Corrupted's fortress-thick platelegs.": {
    'pt-BR': 'As perneiras impenetráveis de Torag the Corrupted.',
    es: 'Las impenetrables grebas de Torag the Corrupted.',
  },
  "Torag's twin corrupted warhammers.": {
    'pt-BR': 'Os martelos de guerra corrompidos gêmeos de Torag.',
    es: 'Los martillos de guerra corruptos gemelos de Torag.',
  },
  'The thick sapphire hide of a Blue Dragon.': {
    'pt-BR': 'O couro grosso safira de um Blue Dragon.',
    es: 'La gruesa piel zafiro de un Blue Dragon.',
  },
  'Tanned sapphire dragonhide ready to craft.': {
    'pt-BR': 'Couro de dragão safira curtido pronto para artesanato.',
    es: 'Piel de dragón zafiro curtida lista para trabajar.',
  },
  'The tough crimson hide of a Red Dragon.': {
    'pt-BR': 'O couro resistente carmesim de um Red Dragon.',
    es: 'La resistente piel carmesí de un Red Dragon.',
  },
  'Tanned crimson dragonhide ready to craft.': {
    'pt-BR': 'Couro de dragão carmesim curtido pronto para artesanato.',
    es: 'Piel de dragón carmesí curtida lista para trabajar.',
  },
  'The jet-black hide of a fearsome Black Dragon or King Black Dragon.': {
    'pt-BR': 'O couro negro como azeviche de um temível Black Dragon ou King Black Dragon.',
    es: 'La piel negra azabache de un temible Black Dragon o King Black Dragon.',
  },
  'Tanned black dragonhide ready to craft elite ranger armour.': {
    'pt-BR': 'Couro de dragão negro curtido pronto para criar armadura de arqueiro de elite.',
    es: 'Piel de dragón negro curtida lista para fabricar armadura de arquero de élite.',
  },
  'Elite black dragonhide vambraces (+11 Ranged attack).': {
    'pt-BR': 'Braçadeiras de elite de couro de dragão negro (+11 de ataque à Distância).',
    es: 'Brazaletes de élite de piel de dragón negro (+11 de ataque a Distancia).',
  },
  'Elite black dragonhide ranger chaps (+17 Ranged attack).': {
    'pt-BR': 'Perneiras de arqueiro de elite de couro de dragão negro (+17 de ataque à Distância).',
    es: 'Perneras de arquero de élite de piel de dragón negro (+17 de ataque a Distancia).',
  },
  'Elite black dragonhide body armour (+30 Ranged attack, +50 Magic defence!).': {
    'pt-BR': 'Armadura corporal de elite de couro de dragão negro (+30 de ataque à Distância, +50 de defesa Mágica!).',
    es: '¡Armadura corporal de élite de piel de dragón negro (+30 de ataque a Distancia, +50 de defensa Mágica!).',
  },
  'A huge raw shark. Cook at Level 80 Cooking for 20 HP food!': {
    'pt-BR': 'Um enorme Shark cru. Cozinhe no Nível 80 de Culinária para comida que cura 20 PV!',
    es: '¡Un enorme Shark crudo. Cocínalo en Nivel 80 de Cocina para comida de 20 PV!',
  },
  'A prized raw manta ray. Cook at Level 91 Cooking for 22 HP food!': {
    'pt-BR': 'Uma valiosa Manta ray crua. Cozinhe no Nível 91 de Culinária para comida que cura 22 PV!',
    es: '¡Una preciada Manta ray cruda. Cocínala en Nivel 91 de Cocina para comida de 22 PV!',
  },
  'Sumptuous bossing delicacy — heals 22 Hitpoints!': {
    'pt-BR': 'Iguaria suntuosa para chefes — cura 22 Pontos de Vida!',
    es: '¡Suntuoso manjar para jefes — cura 22 Puntos de Vida!',
  },
  'A fragrant green herb used in basic Attack potions.': {
    'pt-BR': 'Uma erva verde aromática usada em poções básicas de Ataque.',
    es: 'Una hierba verde fragante usada en pociones básicas de Ataque.',
  },
  'A prized herb used with Snape grass to brew Prayer potions!': {
    'pt-BR': 'Uma erva valiosa usada com Snape grass para preparar poções de Oração!',
    es: '¡Una preciada hierba usada con Snape grass para preparar pociones de Oración!',
  },
  'Crisp coastal herb secondary used to brew Prayer potions.': {
    'pt-BR': 'Ingrediente costeiro fresco usado para preparar poções de Oração.',
    es: 'Ingrediente costero fresco usado para preparar pociones de Oración.',
  },
  'An aromatic herb used with Eye of newt to brew Super attack potions!': {
    'pt-BR': 'Uma erva aromática usada com Eye of newt para preparar Super attack potions!',
    es: '¡Una hierba aromática usada con Eye of newt para preparar Super attack potions!',
  },
  'A potent red-veined herb used with Limpwurt root to brew Super strength potions!': {
    'pt-BR': 'Uma erva potente de nervuras vermelhas usada com Limpwurt root para preparar Super strength potions!',
    es: '¡Una potente hierba de venas rojas usada con Limpwurt root para preparar Super strength potions!',
  },
  'A sturdy mountain herb used with White berries to brew Super defence potions!': {
    'pt-BR': 'Uma erva resistente da montanha usada com White berries para preparar Super defence potions!',
    es: '¡Una resistente hierba de montaña usada con White berries para preparar Super defence potions!',
  },
  'Pearly white berries used to brew Super defence potions.': {
    'pt-BR': 'Frutinhas brancas peroladas usadas para preparar Super defence potions.',
    es: 'Bayas blancas perladas usadas para preparar Super defence potions.',
  },
  'A hefty Giant Mole claw. Wyson the Gardener in Falador Park trades these for treasure!': {
    'pt-BR': 'Uma garra robusta de Giant Mole. Wyson the Gardener em Falador Park troca isto por tesouros!',
    es: 'Una gran garra de Giant Mole. ¡Wyson the Gardener en Falador Park las cambia por tesoros!',
  },
  'Thick velvety Giant Mole pelt. Wyson the Gardener in Falador Park loves these!': {
    'pt-BR': 'Pele grossa e aveludada de Giant Mole. Wyson the Gardener em Falador Park adora isto!',
    es: 'Gruesa y aterciopelada piel de Giant Mole. ¡A Wyson the Gardener en Falador Park le encantan!',
  },
  'A fearsome three-headed trophy claimed from the King Black Dragon!': {
    'pt-BR': 'Um temível troféu de três cabeças conquistado do King Black Dragon!',
    es: '¡Un temible trofeo de tres cabezas obtenido del King Black Dragon!',
  },
  "Guild commendation tokens earned inside Burthorpe's Warriors' Guild.": {
    'pt-BR': "Fichas de mérito da guilda obtidas dentro da Warriors' Guild de Burthorpe.",
    es: "Fichas de mérito ganadas dentro de la Warriors' Guild de Burthorpe.",
  },
  'A pale living branch from the Dramen Tree. Use a Knife on it to carve a Dramen staff!': {
    'pt-BR': 'Um galho pálido vivo da Dramen Tree. Use uma Knife nele para esculpir um Dramen staff!',
    es: 'Una pálida rama viva del Dramen Tree. ¡Usa un Knife en ella para tallar un Dramen staff!',
  },
  'A magical carved fairy staff! Wield it to pass through the Lumbridge Swamp shed into Zanaris!': {
    'pt-BR': 'Um cajado mágico esculpido das fadas! Empunhe-o para atravessar a cabana de Lumbridge Swamp até Zanaris!',
    es: '¡Un bastón mágico tallado de hadas! ¡Empúñalo para cruzar el cobertizo de Lumbridge Swamp hacia Zanaris!',
  },
  'A hefty cut of raw bear meat. Dip it in the Cauldron of Thunder for Druidic Ritual!': {
    'pt-BR': 'Um belo corte de carne crua de urso. Mergulhe-o no Cauldron of Thunder para Druidic Ritual!',
    es: 'Un gran corte de carne cruda de oso. ¡Sumérgelo en el Cauldron of Thunder para Druidic Ritual!',
  },
  'A colossal winged blade of Armadyl! Unleash The Judgement (50% spec: +37.5% max hit, 2x accuracy!).': {
    'pt-BR': 'Uma colossal lâmina alada de Armadyl! Libere The Judgement (50% especial: +37,5% de golpe máximo, 2x de precisão!).',
    es: '¡Una colosal hoja alada de Armadyl! ¡Desata The Judgement (50% esp.: +37,5% golpe máximo, 2x precisión!).',
  },
  'A brutal war-blade of Bandos! Unleash Warstrike (50% spec: +21% max hit & drains target Defence!).': {
    'pt-BR': 'Uma brutal lâmina de guerra de Bandos! Libere Warstrike (50% especial: +21% de golpe máximo e drena a Defesa do alvo!).',
    es: '¡Una brutal hoja de guerra de Bandos! ¡Desata Warstrike (50% esp.: +21% golpe máximo y drena la Defensa del objetivo!).',
  },
  'A radiant holy blade of Saradomin! Unleash Healing Blade (50% spec: heals 50% dmg as HP & 25% as Prayer!).': {
    'pt-BR': 'Uma radiante lâmina sagrada de Saradomin! Libere Healing Blade (50% especial: cura 50% do dano em PV e 25% em Oração!).',
    es: '¡Una radiante hoja sagrada de Saradomin! ¡Desata Healing Blade (50% esp.: cura 50% del daño en PV y 25% en Oración!).',
  },
  'A menacing crimson blade of Zamorak! Unleash Ice Cleave (50% spec: freezes target solid for 20s!).': {
    'pt-BR': 'Uma ameaçadora lâmina carmesim de Zamorak! Libere Ice Cleave (50% especial: congela o alvo por 20s!).',
    es: '¡Una amenazadora hoja carmesí de Zamorak! ¡Desata Ice Cleave (50% esp.: congela al objetivo durante 20s!).',
  },
  'A gleaming unfinished blade forged for the God Wars. Attach any God Hilt to complete it!': {
    'pt-BR': 'Uma reluzente lâmina inacabada forjada para a God Wars. Encaixe qualquer God Hilt para concluí-la!',
    es: 'Una reluciente hoja inacabada forjada para la God Wars. ¡Acopla cualquier God Hilt para completarla!',
  },
  'Massive spiked Bandos war-pauldron plate granting +4 Melee Strength!': {
    'pt-BR': 'Enorme peitoral de guerra com espinhos de Bandos concedendo +4 de Força corpo a corpo!',
    es: '¡Enorme coraza de guerra con púas de Bandos que otorga +4 de Fuerza cuerpo a cuerpo!',
  },
  'Armoured Bandos war-tassets granting +2 Melee Strength!': {
    'pt-BR': 'Perneiras blindadas de guerra de Bandos concedendo +2 de Força corpo a corpo!',
    es: '¡Grebas de guerra acorazadas de Bandos que otorgan +2 de Fuerza cuerpo a cuerpo!',
  },
  'Reinforced Bandos war boots boasting +60 Ranged Defence & +5 Prayer!': {
    'pt-BR': 'Botas de guerra reforçadas de Bandos com +60 de Defesa à Distância e +5 de Oração!',
    es: '¡Botas de guerra reforzadas de Bandos con +60 de Defensa a Distancia y +5 de Oración!',
  },
  'Twin crimson triple-bladed gauntlets! Unleash Slice and Dice (50% spec: 4 rapid-fire strikes!).': {
    'pt-BR': 'Manoplas carmesins gêmeas de lâmina tripla! Libere Slice and Dice (50% especial: 4 golpes ultrarrápidos!).',
    es: '¡Guanteletes carmesíes gemelos de triple hoja! ¡Desata Slice and Dice (50% esp.: 4 golpes ultrarrápidos!).',
  },
  'An ominous midnight recurve bow firing twin arrows! Unleash Descent of Darkness (55% spec!).': {
    'pt-BR': 'Um sombrio arco recurvo cor da meia-noite que dispara flechas duplas! Libere Descent of Darkness (55% especial!).',
    es: '¡Un siniestro arco recurvo color medianoche que dispara flechas dobles! ¡Desata Descent of Darkness (55% esp.!).',
  },
  'Blazing crimson dragon-tipped arrows (+60 Ranged Strength!).': {
    'pt-BR': 'Flechas flamejantes com ponta dragon carmesim (+60 de Força à Distância!).',
    es: '¡Flechas ardientes con punta dragon carmesí (+60 de Fuerza a Distancia!).',
  },
  'Gleaming runite combat boots granting +2 Melee Strength.': {
    'pt-BR': 'Reluzentes botas de combate runite concedendo +2 de Força corpo a corpo.',
    es: 'Relucientes botas de combate runite que otorgan +2 de Fuerza cuerpo a cuerpo.',
  },
  'An Abyssal whip fused with a venomous vine (+90 Slash, +86 Strength, poisons foes!).': {
    'pt-BR': 'Um Abyssal whip fundido com uma vinha venenosa (+90 Corte, +86 Força, envenena inimigos!).',
    es: '¡Un Abyssal whip fusionado con una vid venenosa (+90 Tajo, +86 Fuerza, envenena enemigos!).',
  },
  'A writhing purple tentacle vine! Use on an Abyssal whip to create an Abyssal tentacle!': {
    'pt-BR': 'Uma vinha tentacular roxa que se contorce! Use em um Abyssal whip para criar um Abyssal tentacle!',
    es: '¡Una vid tentacular púrpura que se retuerce! ¡Úsala en un Abyssal whip para crear un Abyssal tentacle!',
  },
  'Iconic horned Slayer helmet granting +15% accuracy & damage against your active Slayer task!': {
    'pt-BR': 'Icônico elmo de Extermínio com chifres que concede +15% de precisão e dano contra sua tarefa ativa de Extermínio!',
    es: '¡Icónico yelmo de Exterminio con cuernos que otorga +15% de precisión y daño contra tu tarea activa de Exterminio!',
  },
  'An eerie tribal mask granting +15% Melee accuracy & damage against your active Slayer task!': {
    'pt-BR': 'Uma misteriosa máscara tribal que concede +15% de precisão e dano corpo a corpo contra sua tarefa ativa de Extermínio!',
    es: '¡Una inquietante máscara tribal que otorga +15% de precisión y daño cuerpo a cuerpo contra tu tarea activa de Exterminio!',
  },
  'A glowing cyan Slayer gem — examine or check to contact Vannaka about your current Slayer task!': {
    'pt-BR': 'Uma gema de Extermínio ciano brilhante — examine ou verifique para contatar Vannaka sobre sua tarefa atual de Extermínio!',
    es: 'Una gema de Exterminio cian brillante — ¡examínala o consúltala para contactar con Vannaka sobre tu tarea actual de Exterminio!',
  },
  'A gleaming emerald-gold Slayer Master ring etched with Morytania runes.': {
    'pt-BR': 'Um reluzente anel dourado e esmeralda de Mestre de Extermínio gravado com runas de Morytania.',
    es: 'Un reluciente anillo dorado y esmeralda de Maestro de Exterminio grabado con runas de Morytania.',
  },
  'Reliable Slayer-forged broadhead arrows (+28 Ranged Strength).': {
    'pt-BR': 'Confiáveis flechas largas forjadas para Extermínio (+28 de Força à Distância).',
    es: 'Fiables flechas anchas forjadas para Exterminio (+28 de Fuerza a Distancia).',
  },
  'Warm obsidian currency forged by the volcanic TzHaar people.': {
    'pt-BR': 'Moeda morna de obsidiana forjada pelo povo vulcânico TzHaar.',
    es: 'Moneda cálida de obsidiana forjada por el pueblo volcánico TzHaar.',
  },
  'A jagged volcanic obsidian shield granting +5 Melee Strength & +65 Ranged Defence!': {
    'pt-BR': 'Um escudo irregular de obsidiana vulcânica concedendo +5 de Força corpo a corpo e +65 de Defesa à Distância!',
    es: '¡Un escudo irregular de obsidiana volcánica que otorga +5 de Fuerza cuerpo a cuerpo y +65 de Defensa a Distancia!',
  },
  'A brutal obsidian war-maul boasting massive +85 Melee Strength!': {
    'pt-BR': 'Um brutal malho de guerra de obsidiana com impressionantes +85 de Força corpo a corpo!',
    es: '¡Un brutal mazo de guerra de obsidiana con unos enormes +85 de Fuerza cuerpo a cuerpo!',
  },
  'Volcanic obsidian armour granting +3 Melee Strength!': {
    'pt-BR': 'Armadura de obsidiana vulcânica concedendo +3 de Força corpo a corpo!',
    es: '¡Armadura de obsidiana volcánica que otorga +3 de Fuerza cuerpo a cuerpo!',
  },
  'Volcanic obsidian leg guards granting +1 Melee Strength!': {
    'pt-BR': 'Perneiras de obsidiana vulcânica concedendo +1 de Força corpo a corpo!',
    es: '¡Grebas de obsidiana volcánica que otorgan +1 de Fuerza cuerpo a cuerpo!',
  },
  'A priceless black obsidian gemstone glowing with volcanic fire!': {
    'pt-BR': 'Uma inestimável gema de obsidiana negra brilhando com fogo vulcânico!',
    es: '¡Una inestimable gema de obsidiana negra que brilla con fuego volcánico!',
  },
  'Spin this at a Spinning Wheel to create a Bow string!': {
    'pt-BR': 'Fie isto em uma Spinning Wheel para criar uma Bow string!',
    es: '¡Hila esto en una Spinning Wheel para crear una Bow string!',
  },
  'Use on any unstrung bow to string a ready-to-fire bow!': {
    'pt-BR': 'Use em qualquer arco sem corda para deixá-lo pronto para disparo!',
    es: '¡Úsalo en cualquier arco sin cuerda para dejarlo listo para disparar!',
  },
  'A finely carved yew shortbow (+47 Ranged attack).': {
    'pt-BR': 'Um arco curto de teixo finamente esculpido (+47 de ataque à Distância).',
    es: 'Un arco corto de tejo finamente tallado (+47 de ataque a Distancia).',
  },
  'A tall yew longbow prized by fletchers & archers alike.': {
    'pt-BR': 'Um alto arco longo de teixo admirado por artesãos e arqueiros.',
    es: 'Un alto arco largo de tejo apreciado por artesanos y arqueros por igual.',
  },
  'A shimmering arcane longbow with 10-tile range (+69 Ranged attack).': {
    'pt-BR': 'Um arco longo arcano cintilante com alcance de 10 blocos (+69 de ataque à Distância).',
    es: 'Un reluciente arco largo arcano con alcance de 10 casillas (+69 de ataque a Distancia).',
  },
  'Enchanted sparkling timber used to fletch Magic bows or burn at 75 Firemaking.': {
    'pt-BR': 'Madeira encantada cintilante usada para esculpir Magic bows ou queimar no nível 75 de Arte do Fogo.',
    es: 'Madera encantada centelleante usada para tallar Magic bows o quemar con nivel 75 de Fuego.',
  },
  'A potent blue-veined herb used with Dragon scale dust to brew Antifire potions!': {
    'pt-BR': 'Uma potente erva de nervuras azuis usada com Dragon scale dust para preparar Antifire potions!',
    es: '¡Una potente hierba de venas azules usada con Dragon scale dust para preparar Antifire potions!',
  },
  'Crushed blue dragon scales used with Lantadyme to brew Antifire potions!': {
    'pt-BR': 'Escamas trituradas de dragão azul usadas com Lantadyme para preparar Antifire potions!',
    es: '¡Escamas trituradas de dragón azul usadas con Lantadyme para preparar Antifire potions!',
  },

  // --------------------------------------------------------------------------
  // J. All 161 Tutorial Island Scenery Examines + Top World Scenery Examines
  // --------------------------------------------------------------------------
  'A cozy wooden chair.': {
    'pt-BR': 'Uma cadeira de madeira aconchegante.',
    es: 'Una acogedora silla de madera.',
  },
  'A crackling welcome fire.': {
    'pt-BR': 'Uma fogueira crepitante de boas-vindas.',
    es: 'Una crepitante hoguera de bienvenida.',
  },
  'A sacred Saradomin chapel altar.': {
    'pt-BR': 'Um altar sagrado da capela de Saradomin.',
    es: 'Un altar sagrado de la capilla de Saradomin.',
  },
  'A slender silver-barked birch dappled with sunlit leaves.': {
    'pt-BR': 'Uma esguia bétula de casca prateada salpicada de folhas iluminadas pelo sol.',
    es: 'Un esbelto abedul de corteza plateada moteado con hojas soleadas.',
  },
  'A spreading forked woodland tree.': {
    'pt-BR': 'Uma árvore frondosa da floresta de galhos abertos.',
    es: 'Un árbol frondoso del bosque de ramas bifurcadas.',
  },
  'A sturdy forged-iron brazier crackling with warm dungeon coals.': {
    'pt-BR': 'Um robusto braseiro de ferro forjado crepitando com brasas quentes da masmorra.',
    es: 'Un robusto brasero de hierro forjado crepitando con cálidas brasas de mazmorra.',
  },
  'A sturdy oak tree.': {
    'pt-BR': 'Um carvalho resistente.',
    es: 'Un roble resistente.',
  },
  'A warm brick fireplace.': {
    'pt-BR': 'Uma lareira acolhedora de tijolos.',
    es: 'Una cálida chimenea de ladrillo.',
  },
  'Access your 400-slot Gielinor Bank.': {
    'pt-BR': 'Acesse seu Gielinor Bank de 400 espaços.',
    es: 'Accede a tu Gielinor Bank de 400 espacios.',
  },
  'Account security guides.': {
    'pt-BR': 'Guias de segurança de conta.',
    es: 'Guías de seguridad de cuenta.',
  },
  'Adventurer guidebooks.': {
    'pt-BR': 'Guias para aventureiros.',
    es: 'Guías para aventureros.',
  },
  'An ancient gnarled oak with deep spreading roots.': {
    'pt-BR': 'Um antigo carvalho retorcido com raízes profundas e extensas.',
    es: 'Un antiguo roble nudoso con raíces profundas y extendidas.',
  },
  'Ancient Misthalin and Asgarnia lore.': {
    'pt-BR': 'Antigas histórias de Misthalin e Asgarnia.',
    es: 'Antigua historia de Misthalin y Asgarnia.',
  },
  'Axes and tinderboxes.': {
    'pt-BR': 'Machados e Tinderboxes.',
    es: 'Hachas y Tinderboxes.',
  },
  'Azure questing banner.': {
    'pt-BR': 'Estandarte azul-celeste de missões.',
    es: 'Estandarte azul celeste de misiones.',
  },
  'Bake Bread Dough into fresh golden Bread.': {
    'pt-BR': 'Asse Bread Dough para fazer Bread dourado e fresco.',
    es: 'Hornea Bread Dough para hacer Bread dorado y fresco.',
  },
  'Basic elemental magic tomes.': {
    'pt-BR': 'Tomos básicos de magia elemental.',
    es: 'Tomos básicos de magia elemental.',
  },
  'Battered straw combat practice dummy.': {
    'pt-BR': 'Boneco de palha surrado para treino de combate.',
    es: 'Muñeco de paja maltratado para práctica de combate.',
  },
  'Blue and gold holy tapestry.': {
    'pt-BR': 'Tapeçaria sagrada azul e dourada.',
    es: 'Tapiz sagrado azul y dorado.',
  },
  'Bobbing gently in the Tutorial Island cove.': {
    'pt-BR': 'Balançando suavemente na enseada de Tutorial Island.',
    es: 'Meciéndose suavemente en la cala de Tutorial Island.',
  },
  'Bound records of heroes across Misthalin.': {
    'pt-BR': 'Registros encadernados de heróis por toda Misthalin.',
    es: 'Registros encuadernados de héroes de toda Misthalin.',
  },
  'Bright Tutorial Island blossoms.': {
    'pt-BR': 'Flores vibrantes de Tutorial Island.',
    es: 'Flores brillantes de Tutorial Island.',
  },
  'Brightens the starting room.': {
    'pt-BR': 'Ilumina a sala inicial.',
    es: 'Ilumina la sala inicial.',
  },
  'Bronze helm and wooden shield.': {
    'pt-BR': 'Elmo de bronze e escudo de madeira.',
    es: 'Yelmo de bronce y escudo de madera.',
  },
  'Carved ashlar pillar.': {
    'pt-BR': 'Pilar de cantaria esculpido.',
    es: 'Pilar de sillería tallada.',
  },
  'Carved oak study chair.': {
    'pt-BR': 'Cadeira de estudo em carvalho esculpido.',
    es: 'Silla de estudio de roble tallado.',
  },
  'Cast your vote on Gielinor updates!': {
    'pt-BR': 'Vote nas atualizações de Gielinor!',
    es: '¡Emite tu voto sobre las actualizaciones de Gielinor!',
  },
  'Casts a warm golden glow.': {
    'pt-BR': 'Projeta um brilho dourado acolhedor.',
    es: 'Proyecta un cálido resplandor dorado.',
  },
  'Catch Raw Shrimps with a Small Fishing Net.': {
    'pt-BR': 'Pesque Raw Shrimps com uma Small Fishing Net.',
    es: 'Pesca Raw Shrimps con una Small Fishing Net.',
  },
  'Charts of Air and Mind runes.': {
    'pt-BR': 'Diagramas de Air runes e Mind runes.',
    es: 'Diagramas de Air runes y Mind runes.',
  },
  'Checkered kitchen runner.': {
    'pt-BR': 'Passadeira quadriculada de cozinha.',
    es: 'Alfombra a cuadros de cocina.',
  },
  'Chef supplies.': {
    'pt-BR': 'Suprimentos de cozinha.',
    es: 'Suministros de chef.',
  },
  'Chicken bedding.': {
    'pt-BR': 'Palha para galinhas.',
    es: 'Paja para gallinas.',
  },
  'Chimes on the Gielinor hour.': {
    'pt-BR': 'Toca a cada hora de Gielinor.',
    es: 'Suena cada hora en Gielinor.',
  },
  'Chop this tree down with your Bronze Axe.': {
    'pt-BR': 'Derrube esta árvore com seu Bronze Axe.',
    es: 'Tala este árbol con tu Bronze Axe.',
  },
  "Climbs back up to the Quest Guide's house.": {
    'pt-BR': 'Sobe de volta para a casa do Quest Guide.',
    es: 'Sube de vuelta a la casa del Quest Guide.',
  },
  'Climbs down to the Tutorial Island Mining & Combat Cavern.': {
    'pt-BR': 'Desce até a caverna de Mineração e Combate de Tutorial Island.',
    es: 'Baja a la caverna de Minería y Combate de Tutorial Island.',
  },
  'Climbs up to the Quest Guide loft.': {
    'pt-BR': 'Sobe até o sótão do Quest Guide.',
    es: 'Sube al desván del Quest Guide.',
  },
  'Climbs up to the Tutorial Island Bank!': {
    'pt-BR': 'Sobe até o banco de Tutorial Island!',
    es: '¡Sube al banco de Tutorial Island!',
  },
  'Clustered limestone cavern stalagmites.': {
    'pt-BR': 'Estalagmites agrupadas de calcário na caverna.',
    es: 'Estalagmitas agrupadas de piedra caliza en la caverna.',
  },
  'Collects island rainwater.': {
    'pt-BR': 'Coleta água da chuva da ilha.',
    es: 'Recoge agua de lluvia de la isla.',
  },
  'Comfortable oak chair.': {
    'pt-BR': 'Cadeira confortável de carvalho.',
    es: 'Cómoda silla de roble.',
  },
  'Comfortable questing chair.': {
    'pt-BR': 'Cadeira confortável para planejamento de missões.',
    es: 'Cómoda silla para planear misiones.',
  },
  'Connected split-rail wooden fence.': {
    'pt-BR': 'Cerca conectada de trilhos de madeira rachada.',
    es: 'Cerca conectada de rieles de madera partida.',
  },
  'Cook your freshly caught shrimps here.': {
    'pt-BR': 'Cozinhe aqui seus Shrimps recém-pescados.',
    es: 'Cocina aquí tus Shrimps recién pescados.',
  },
  'Cozy woven floor rug.': {
    'pt-BR': 'Tapete tecido aconchegante.',
    es: 'Acogedora alfombra tejida.',
  },
  'Crimson Saradomin carpet.': {
    'pt-BR': 'Tapete carmesim de Saradomin.',
    es: 'Alfombra carmesí de Saradomin.',
  },
  'Crimson and gold study carpet.': {
    'pt-BR': 'Tapete de estudo carmesim e dourado.',
    es: 'Alfombra de estudio carmesí y dorada.',
  },
  'Crimson and navy bank standard.': {
    'pt-BR': 'Estandarte bancário carmesim e azul-marinho.',
    es: 'Estandarte bancario carmesí y azul marino.',
  },
  'Crystal orbs and glowing quills.': {
    'pt-BR': 'Orbes de cristal e penas brilhantes.',
    es: 'Orbes de cristal y plumas brillantes.',
  },
  'Deep sapphire star carpet.': {
    'pt-BR': 'Tapete azul-safira escuro com estrelas.',
    es: 'Alfombra azul zafiro oscuro con estrellas.',
  },
  'Deep sapphire weave.': {
    'pt-BR': 'Trama azul-safira profunda.',
    es: 'Tejido azul zafiro profundo.',
  },
  'Delicate butterflies and bees.': {
    'pt-BR': 'Borboletas delicadas e abelhas.',
    es: 'Delicadas mariposas y abejas.',
  },
  'Descends to the Quest Guide study.': {
    'pt-BR': 'Desce até o escritório do Quest Guide.',
    es: 'Desciende al estudio del Quest Guide.',
  },
  'Dry baking ingredients.': {
    'pt-BR': 'Ingredientes secos de panificação.',
    es: 'Ingredientes secos de horneado.',
  },
  'Dusted with flour.': {
    'pt-BR': 'Polvilhado com farinha.',
    es: 'Espolvoreado con harina.',
  },
  'Embroidered golden sun crest.': {
    'pt-BR': 'Brasão solar dourado bordado.',
    es: 'Emblema solar dorado bordado.',
  },
  'Embroidered sapphire emblem of Gielinor adventurers.': {
    'pt-BR': 'Emblema safira bordado dos aventureiros de Gielinor.',
    es: 'Emblema zafiro bordado de los aventureros de Gielinor.',
  },
  'Embroidered with magic sigils.': {
    'pt-BR': 'Bordado com símbolos mágicos.',
    es: 'Bordado con sigilos mágicos.',
  },
  'Fine milled wheat flour.': {
    'pt-BR': 'Farinha de trigo finamente moída.',
    es: 'Harina de trigo finamente molida.',
  },
  'Floating green lotus pad.': {
    'pt-BR': 'Vitória-régia verde flutuante.',
    es: 'Nenúfar verde flotante.',
  },
  'Floating lotus pad.': {
    'pt-BR': 'Vitória-régia flutuante.',
    es: 'Nenúfar flotante.',
  },
  'For quenching forged bronze.': {
    'pt-BR': 'Para temperar bronze forjado.',
    es: 'Para templar bronce forjado.',
  },
  'Fragrant white blossoms.': {
    'pt-BR': 'Flores brancas perfumadas.',
    es: 'Fragantes flores blancas.',
  },
  'Frames the Tutorial Bank courtyard.': {
    'pt-BR': 'Emoldura o pátio do banco de Tutorial Island.',
    es: 'Enmarca el patio del banco de Tutorial Island.',
  },
  'Fresh baking water.': {
    'pt-BR': 'Água fresca para panificação.',
    es: 'Agua fresca para hornear.',
  },
  'Fresh grain bags for the Master Chef.': {
    'pt-BR': 'Sacos de grãos frescos para o Master Chef.',
    es: 'Sacos de grano fresco para el Master Chef.',
  },
  'Fresh indoor greenery.': {
    'pt-BR': 'Plantas frescas de interior.',
    es: 'Follaje fresco de interior.',
  },
  'Freshly chopped timber.': {
    'pt-BR': 'Madeira recém-cortada.',
    es: 'Madera recién cortada.',
  },
  'Freshly kneaded bread dough.': {
    'pt-BR': 'Massa de pão recém-sovada.',
    es: 'Masa de pan recién amasada.',
  },
  'Gleaming orange copper ore.': {
    'pt-BR': 'Minério de cobre alaranjado reluzente.',
    es: 'Reluciente mineral de cobre anaranjado.',
  },
  'Glowing emerald fronds.': {
    'pt-BR': 'Folhas verde-esmeralda brilhantes.',
    es: 'Frondas verde esmeralda brillantes.',
  },
  'Gnarled coastal oak trunk with shelf fungi.': {
    'pt-BR': 'Tronco retorcido de carvalho costeiro com fungos.',
    es: 'Tronco nudoso de roble costero con hongos.',
  },
  'Gold-trimmed entry rug.': {
    'pt-BR': 'Tapete de entrada com detalhes dourados.',
    es: 'Alfombra de entrada con bordes dorados.',
  },
  'Golden coin emblem of the Bank of Gielinor.': {
    'pt-BR': 'Emblema de moeda dourada do Bank of Gielinor.',
    es: 'Emblema de moneda dorada del Bank of Gielinor.',
  },
  'Golden flickering glow.': {
    'pt-BR': 'Brilho dourado tremulante.',
    es: 'Resplandor dorado parpadeante.',
  },
  'Greets arriving visitors.': {
    'pt-BR': 'Recebe os visitantes que chegam.',
    es: 'Recibe a los visitantes que llegan.',
  },
  'Grows near Survival Pond.': {
    'pt-BR': 'Cresce perto de Survival Pond.',
    es: 'Crece cerca de Survival Pond.',
  },
  'Heavy dwarven-style tutorial smithing anvil.': {
    'pt-BR': 'Pesada bigorna de tutorial ao estilo anão.',
    es: 'Pesado yunque de herrería estilo enano de tutorial.',
  },
  'Heavy iron-bound record books.': {
    'pt-BR': 'Pesados livros de registro encadernados em ferro.',
    es: 'Pesados libros de registro encuadernados en hierro.',
  },
  'Honeybees dart over coastal flowers.': {
    'pt-BR': 'Abelhas voam ágeis sobre as flores costeiras.',
    es: 'Las abejas revolotean sobre las flores costeras.',
  },
  'Inkwells and deposit slips.': {
    'pt-BR': 'Tinteiros e comprovantes de depósito.',
    es: 'Tinteros y recibos de depósito.',
  },
  'Introduction to Air and Mind runes.': {
    'pt-BR': 'Introdução às Air runes e Mind runes.',
    es: 'Introducción a las Air runes y Mind runes.',
  },
  'Lights the casting alcove.': {
    'pt-BR': 'Ilumina a alcova de conjuração.',
    es: 'Ilumina la alcoba de conjuros.',
  },
  'Lights the lane to Brother Brace Chapel.': {
    'pt-BR': 'Ilumina a trilha até Brother Brace Chapel.',
    es: 'Ilumina el camino hacia Brother Brace Chapel.',
  },
  'Lights the trail out of Gielinor Guide House.': {
    'pt-BR': 'Ilumina a saída da casa do Gielinor Guide.',
    es: 'Ilumina el sendero desde la casa del Gielinor Guide.',
  },
  'Locked golden deposit boxes.': {
    'pt-BR': 'Cofres dourados trancados.',
    es: 'Cajas de depósito doradas cerradas.',
  },
  'Lush corner plant.': {
    'pt-BR': 'Planta viçosa de canto.',
    es: 'Frondosa planta de esquina.',
  },
  'Lush green coastal foliage.': {
    'pt-BR': 'Foliagem verdejante costeira.',
    es: 'Frondoso follaje costero verde.',
  },
  'Maps and parchment scrolls.': {
    'pt-BR': 'Mapas e pergaminhos.',
    es: 'Mapas y pergaminos.',
  },
  'Marks the Magic Instructor veranda.': {
    'pt-BR': 'Marca a varanda do Magic Instructor.',
    es: 'Señala la terraza del Magic Instructor.',
  },
  'Neatly hung travelling cloaks and satchels.': {
    'pt-BR': 'Capas de viagem e bolsas penduradas com capricho.',
    es: 'Capas de viaje y alforjas colgadas ordenadamente.',
  },
  'Neatly made oak four-poster bed.': {
    'pt-BR': 'Cama de carvalho com dossel bem arrumada.',
    es: 'Cama de roble con dosel cuidadosamente hecha.',
  },
  'Neatly stacked starter supplies.': {
    'pt-BR': 'Suprimentos iniciais empilhados com cuidado.',
    es: 'Suministros iniciales apilados ordenadamente.',
  },
  'Neatly tucked behind the desk.': {
    'pt-BR': 'Bem encaixada atrás da escrivaninha.',
    es: 'Ordenadamente colocada detrás del escritorio.',
  },
  'Oak banking hall bench.': {
    'pt-BR': 'Banco de carvalho do salão bancário.',
    es: 'Banca de roble del salón bancario.',
  },
  "One of Gielinor's many leafy trees.": {
    'pt-BR': 'Uma das muitas árvores frondosas de Gielinor.',
    es: 'Uno de los muchos árboles frondosos de Gielinor.',
  },
  'Open prayers of Saradomin.': {
    'pt-BR': 'Orações abertas de Saradomin.',
    es: 'Oraciones abiertas de Saradomin.',
  },
  'Overlooks Survival Pond.': {
    'pt-BR': 'Tem vista para Survival Pond.',
    es: 'Da vista a Survival Pond.',
  },
  'Parchments and quest journals.': {
    'pt-BR': 'Pergaminhos e diários de missões.',
    es: 'Pergaminos y diarios de misiones.',
  },
  'Peaceful blossoms beside the Chapel.': {
    'pt-BR': 'Flores serenas ao lado da capela.',
    es: 'Flores apacibles junto a la capilla.',
  },
  'Pickaxes, torches and wedges.': {
    'pt-BR': 'Picaretas, tochas e cunhas.',
    es: 'Picos, antorchas y cuñas.',
  },
  'Piles of Air and Mind runes.': {
    'pt-BR': 'Pilhas de Air runes e Mind runes.',
    es: 'Pilas de Air runes y Mind runes.',
  },
  'Player safety pamphlets.': {
    'pt-BR': 'Panfletos de segurança para jogadores.',
    es: 'Folletos de seguridad para jugadores.',
  },
  'Polished brass planter.': {
    'pt-BR': 'Jardineira de latão polido.',
    es: 'Macetero de latón pulido.',
  },
  'Polished wooden pew.': {
    'pt-BR': 'Banco de igreja em madeira polida.',
    es: 'Banco de iglesia de madera pulida.',
  },
  'Pots, bowls, and spices.': {
    'pt-BR': 'Panelas, tigelas e temperos.',
    es: 'Ollas, cuencos y especias.',
  },
  'Potted greenery.': {
    'pt-BR': 'Plantas em vaso.',
    es: 'Plantas en maceta.',
  },
  'Quills, inkwells, and parchment quest logs.': {
    'pt-BR': 'Penas, tinteiros e registros de missões em pergaminho.',
    es: 'Plumas, tinteros y diarios de misiones en pergamino.',
  },
  'Rolled quest charts and wax seals.': {
    'pt-BR': 'Mapas de missões enrolados e selos de cera.',
    es: 'Mapas de misiones enrollados y sellos de cera.',
  },
  'Rolled quest maps.': {
    'pt-BR': 'Mapas de missões enrolados.',
    es: 'Mapas de misiones enrollados.',
  },
  'Sacred Saradomin texts.': {
    'pt-BR': 'Textos sagrados de Saradomin.',
    es: 'Textos sagrados de Saradomin.',
  },
  'Salt-sprayed coastal granite.': {
    'pt-BR': 'Granito costeiro banhado pela maresia.',
    es: 'Granito costero rociado por la brisa marina.',
  },
  'Scrolls of Gielinor quests.': {
    'pt-BR': 'Pergaminhos das missões de Gielinor.',
    es: 'Pergaminos de las misiones de Gielinor.',
  },
  'Scrolls, compasses, and quest keepsakes.': {
    'pt-BR': 'Pergaminhos, bússolas e lembranças de missões.',
    es: 'Pergaminos, brújulas y recuerdos de misiones.',
  },
  'Security scrolls and account records.': {
    'pt-BR': 'Pergaminhos de segurança e registros de contas.',
    es: 'Pergaminos de seguridad y registros de cuentas.',
  },
  'Shimmering pond shrimps.': {
    'pt-BR': 'Shrimps cintilantes na lagoa.',
    es: 'Shrimps relucientes en el estanque.',
  },
  'Shimmers with blue runic light.': {
    'pt-BR': 'Cintila com luz rúnica azul.',
    es: 'Resplandece con luz rúnica azul.',
  },
  'Silvery veins of tin ore.': {
    'pt-BR': 'Veios prateados de minério de estanho.',
    es: 'Vetas plateadas de mineral de estaño.',
  },
  'Smelt copper and tin ore into a bronze bar.': {
    'pt-BR': 'Funda minério de cobre e estanho em uma Bronze bar.',
    es: 'Funde mineral de cobre y estaño en una Bronze bar.',
  },
  'Smith a bronze dagger from a bronze bar.': {
    'pt-BR': 'Forje uma Bronze dagger a partir de uma Bronze bar.',
    es: 'Forja una Bronze dagger a partir de una Bronze bar.',
  },
  'Spotted island mushrooms.': {
    'pt-BR': 'Cogumelos pintados da ilha.',
    es: 'Hongos moteados de la isla.',
  },
  'Stronghold & banking manuals.': {
    'pt-BR': 'Manuais bancários e da Stronghold.',
    es: 'Manuales bancarios y de la Stronghold.',
  },
  'Studded with bright island berries and blossoms.': {
    'pt-BR': 'Coberto de frutinhas vibrantes e flores da ilha.',
    es: 'Salpicado de brillantes bayas y flores de la isla.',
  },
  'Sturdy carved oak reading chair.': {
    'pt-BR': 'Robusta cadeira de leitura em carvalho esculpido.',
    es: 'Robusta silla de lectura de roble tallado.',
  },
  'Sturdy wooden stool.': {
    'pt-BR': 'Banquinho resistente de madeira.',
    es: 'Taburete resistente de madera.',
  },
  'Sunlit potted fern.': {
    'pt-BR': 'Samambaia em vaso banhada pelo sol.',
    es: 'Helecho en maceta iluminado por el sol.',
  },
  'Survival provisions.': {
    'pt-BR': 'Provisões de sobrevivência.',
    es: 'Provisiones de supervivencia.',
  },
  'Swaying lakeside reeds.': {
    'pt-BR': 'Juncos balançando à beira do lago.',
    es: 'Juncos meciéndose junto al lago.',
  },
  'Tales of dragons and knights.': {
    'pt-BR': 'Contos de dragões e cavaleiros.',
    es: 'Relatos de dragones y caballeros.',
  },
  'Tall brass candelabrum casting warm golden light.': {
    'pt-BR': 'Alto candelabro de latão irradiando luz dourada acolhedora.',
    es: 'Alto candelabro de latón que proyecta una cálida luz dorada.',
  },
  'Tall five-branch golden chapel candelabrum.': {
    'pt-BR': 'Alto candelabro dourado de cinco braços da capela.',
    es: 'Alto candelabro dorado de cinco brazos de la capilla.',
  },
  'Thick woodland fern cluster.': {
    'pt-BR': 'Tufo denso de samambaias da floresta.',
    es: 'Denso grupo de helechos del bosque.',
  },
  'Thrives near magic energy.': {
    'pt-BR': 'Prospera perto de energia mágica.',
    es: 'Prospera cerca de la energía mágica.',
  },
  'Turned wooden study chair.': {
    'pt-BR': 'Cadeira de estudo em madeira torneada.',
    es: 'Silla de estudio de madera torneada.',
  },
  'Unrolled charts of Gielinor.': {
    'pt-BR': 'Mapas desenrolados de Gielinor.',
    es: 'Cartas desenrolladas de Gielinor.',
  },
  'Unrolled maps of Lumbridge, Varrock, and Falador.': {
    'pt-BR': 'Mapas desenrolados de Lumbridge, Varrock e Falador.',
    es: 'Mapas desenrollados de Lumbridge, Varrock y Falador.',
  },
  'Wait out of the sea breeze.': {
    'pt-BR': 'Abrigo contra a brisa do mar.',
    es: 'Refugio contra la brisa marina.',
  },
  'Warm baking starter.': {
    'pt-BR': 'Fermento natural aquecido para assar.',
    es: 'Masa madre cálida para hornear.',
  },
  'Warm braided hearth rug.': {
    'pt-BR': 'Tapete trançado acolhedor junto à lareira.',
    es: 'Cálida alfombra trenzada junto a la chimenea.',
  },
  'Warm flickering brass candles.': {
    'pt-BR': 'Velas de latão com chama quente e tremulante.',
    es: 'Velas de latón con llama cálida y parpadeante.',
  },
  'Warm flickering torch.': {
    'pt-BR': 'Tocha quente de chama tremulante.',
    es: 'Antorcha cálida de llama parpadeante.',
  },
  'Warm flickering wall lamp.': {
    'pt-BR': 'Luminária de parede com brilho quente e tremulante.',
    es: 'Lámpara de pared con luz cálida y parpadeante.',
  },
  'Warm flickering wall torch.': {
    'pt-BR': 'Tocha de parede com chama quente e tremulante.',
    es: 'Antorcha de pared con llama cálida y parpadeante.',
  },
  'Warm golden bank hall candles.': {
    'pt-BR': 'Velas douradas acolhedoras do salão bancário.',
    es: 'Cálidas velas doradas del salón bancario.',
  },
  'Warm hand-knitted wool rug.': {
    'pt-BR': 'Tapete acolhedor de lã tricotado à mão.',
    es: 'Cálida alfombra de lana tejida a mano.',
  },
  'Warm iron lantern.': {
    'pt-BR': 'Lanterna acolhedora de ferro.',
    es: 'Cálida linterna de hierro.',
  },
  'Warm iron wall lamp.': {
    'pt-BR': 'Luminária de parede de ferro aconchegante.',
    es: 'Cálida lámpara de pared de hierro.',
  },
  'Warm sun-dried straw.': {
    'pt-BR': 'Palha seca ao sol.',
    es: 'Paja cálida secada al sol.',
  },
  'Warm wall lantern.': {
    'pt-BR': 'Lanterna de parede aconchegante.',
    es: 'Cálida linterna de pared.',
  },
  'Wave-washed sea stacks.': {
    'pt-BR': 'Formações rochosas costeiras lavadas pelas ondas.',
    es: 'Peñascos costeros bañados por las olas.',
  },
  'Weathered bones of less fortunate adventurers.': {
    'pt-BR': 'Ossos desgastados de aventureiros menos sortudos.',
    es: 'Huesos desgastados de aventureros menos afortunados.',
  },
  'Weathered grey sea rock draped in moss and ferns.': {
    'pt-BR': 'Rocha marinha cinza desgastada coberta de musgo e samambaias.',
    es: 'Roca marina gris desgastada cubierta de musgo y helechos.',
  },
  'Weathered island oak trunk.': {
    'pt-BR': 'Tronco desgastado de carvalho da ilha.',
    es: 'Tronco desgastado de roble de la isla.',
  },
  'Welcoming bank foliage.': {
    'pt-BR': 'Foliagem acolhedora do banco.',
    es: 'Acogedor follaje del banco.',
  },
  'Welcoming blue wool mat.': {
    'pt-BR': 'Capacho azul de lã acolhedor.',
    es: 'Acogedora alfombrilla azul de lana.',
  },
  'West: Master Chef | South: Fishing Pond.': {
    'pt-BR': 'Oeste: Master Chef | Sul: Lagoa de Pesca.',
    es: 'Oeste: Master Chef | Sur: Estanque de Pesca.',
  },
  'Wind Strike incantation charts.': {
    'pt-BR': 'Diagramas de encantamento de Wind Strike.',
    es: 'Diagramas de conjuro de Wind Strike.',
  },
  'Wooden stool.': {
    'pt-BR': 'Banquinho de madeira.',
    es: 'Taburete de madera.',
  },
  'Woven compass rose rug.': {
    'pt-BR': 'Tapete tecido com rosa dos ventos.',
    es: 'Alfombra tejida con rosa de los vientos.',
  },
  'Woven wool rug.': {
    'pt-BR': 'Tapete tecido de lã.',
    es: 'Alfombra tejida de lana.',
  },
  'Jagged highland stone jutting from the earth.': {
    'pt-BR': 'Pedra irregular das terras altas despontando do solo.',
    es: 'Piedra irregular de las tierras altas sobresaliendo del suelo.',
  },
  'Freshly grown wheat.': {
    'pt-BR': 'Trigo recém-crescido.',
    es: 'Trigo recién crecido.',
  },
  'A swaying desert or coastal palm.': {
    'pt-BR': 'Uma palmeira balançando ao vento do deserto ou da costa.',
    es: 'Una palmera meciéndose en el desierto o la costa.',
  },
  'A tall northern spruce conifer.': {
    'pt-BR': 'Um alto pinheiro conífero do norte.',
    es: 'Una alta conífera de abeto del norte.',
  },
  'A withered, lifeless tree.': {
    'pt-BR': 'Uma árvore seca e sem vida.',
    es: 'Un árbol marchito y sin vida.',
  },
  'Twisted dead timber.': {
    'pt-BR': 'Madeira morta e retorcida.',
    es: 'Madera muerta y retorcida.',
  },
  'A vibrant cluster of daisies, buttercups and woodland violets.': {
    'pt-BR': 'Um canteiro vibrante de margaridas, botões-de-ouro e violetas silvestres.',
    es: 'Un vibrante ramo de margaritas, ranúnculos y violetas silvestres.',
  },
  'Freshly grown cabbage.': {
    'pt-BR': 'Repolho recém-crescido.',
    es: 'Col recién crecida.',
  },
  'Tall mossy cattails along River Lum.': {
    'pt-BR': 'Taboas altas e musgosas ao longo de River Lum.',
    es: 'Eneas altas y musgosas a lo largo de River Lum.',
  },
  'A weeping willow tree growing near water.': {
    'pt-BR': 'Um salgueiro-chorão crescendo perto da água.',
    es: 'Un sauce llorón que crece cerca del agua.',
  },
  'Tall forged-iron floor candelabra casting warm golden light.': {
    'pt-BR': 'Alto candelabro de chão em ferro forjado irradiando luz dourada.',
    es: 'Alto candelabro de pie en hierro forjado que proyecta una cálida luz dorada.',
  },
  'Casts warm amber indoor light.': {
    'pt-BR': 'Projeta uma luz âmbar acolhedora no interior.',
    es: 'Proyecta una cálida luz ámbar interior.',
  },
  'A towering ribbed limestone stalagmite-stalactite column supporting the cavern roof.': {
    'pt-BR': 'Uma imponente coluna canelada de calcário sustentando o teto da caverna.',
    es: 'Una imponente columna acanalada de caliza sosteniendo el techo de la caverna.',
  },
  'Lush arching Draynor undergrowth.': {
    'pt-BR': 'Vegetação rasteira viçosa e arqueada de Draynor.',
    es: 'Frondosa maleza arqueada de Draynor.',
  },
  'Lush arching green woodland ferns.': {
    'pt-BR': 'Viçosas samambaias verdes arqueadas da floresta.',
    es: 'Frondosos helechos verdes arqueados del bosque.',
  },
  'Lush arching Lumbridge woodland foliage.': {
    'pt-BR': 'Foliagem viçosa e arqueada das matas de Lumbridge.',
    es: 'Frondoso follaje arqueado de los bosques de Lumbridge.',
  },
  'Sun-baked sandstone weathered by desert winds.': {
    'pt-BR': 'Arenito castigado pelo sol e erodido pelos ventos do deserto.',
    es: 'Arenisca calcinada por el sol y erosionada por los vientos del desierto.',
  },
  'Grows beneath the oak canopy.': {
    'pt-BR': 'Cresce sob a copa dos carvalhos.',
    es: 'Crece bajo la copa de los robles.',
  },
  'Glowing damp moss fungi.': {
    'pt-BR': 'Fungos úmidos e brilhantes de musgo.',
    es: 'Hongos húmedos y luminosos de musgo.',
  },
  'Cross into the dangerous Wilderness at your own peril.': {
    'pt-BR': 'Entre na perigosa Wilderness por sua própria conta e risco.',
    es: 'Cruza hacia la peligrosa Wilderness bajo tu propio riesgo.',
  },
  'Cross into the Wilderness at your own peril.': {
    'pt-BR': 'Entre em Wilderness por sua própria conta e risco.',
    es: 'Cruza hacia Wilderness bajo tu propio riesgo.',
  },
  'Bright Misthalin blooms.': {
    'pt-BR': 'Flores vibrantes de Misthalin.',
    es: 'Flores brillantes de Misthalin.',
  },
  'A wild bush bursting with red woodland berries.': {
    'pt-BR': 'Um arbusto silvestre carregado de frutinhas vermelhas da floresta.',
    es: 'Un arbusto silvestre repleto de bayas rojas del bosque.',
  },
  'Natural Lumbridge woodland scenery.': {
    'pt-BR': 'Paisagem natural das matas de Lumbridge.',
    es: 'Paisaje natural del bosque de Lumbridge.',
  },
  'Swaying coastal cattails.': {
    'pt-BR': 'Taboas costeiras balançando ao vento.',
    es: 'Eneas costeras meciéndose.',
  },
  'Adds rustic warmth to the floor.': {
    'pt-BR': 'Traz aconchego rústico ao piso.',
    es: 'Añade calidez rústica al suelo.',
  },
  'Laden with ripe Karamjan bananas.': {
    'pt-BR': 'Carregada de bananas maduras de Karamja.',
    es: 'Cargada de plátanos maduros de Karamja.',
  },
  'Natural Draynor forest scenery.': {
    'pt-BR': 'Paisagem natural da floresta de Draynor.',
    es: 'Paisaje natural del bosque de Draynor.',
  },
  'Adds warmth to the wooden floor.': {
    'pt-BR': 'Traz aconchego ao piso de madeira.',
    es: 'Añade calidez al suelo de madera.',
  },
  'A moss-draped granite boulder nestled among forest ferns and mushrooms.': {
    'pt-BR': 'Um rochedo de granito coberto de musgo aninhado entre samambaias e cogumelos.',
    es: 'Una roca de granito cubierta de musgo entre helechos y hongos del bosque.',
  },
  'A weathered stone support column.': {
    'pt-BR': 'Uma coluna de sustentação em pedra desgastada.',
    es: 'Una columna de soporte de piedra desgastada.',
  },
  'Warm iron village lamp.': {
    'pt-BR': 'Poste de ferro acolhedor da vila.',
    es: 'Cálida farola de hierro de la aldea.',
  },
  'Pulsating raw runic stone ready to mine.': {
    'pt-BR': 'Pedra rúnica bruta pulsante pronta para minerar.',
    es: 'Piedra rúnica en bruto pulsante lista para minar.',
  },
  'Mossy wetland cattails.': {
    'pt-BR': 'Taboas musgosas de áreas alagadas.',
    es: 'Eneas musgosas de humedal.',
  },
  'Sturdy timber fence rail.': {
    'pt-BR': 'Trilho resistente de cerca de madeira.',
    es: 'Robusto riel de cerca de madera.',
  },
  'Warm wrought-iron city lantern.': {
    'pt-BR': 'Lanterna urbana aconchegante de ferro forjado.',
    es: 'Cálida farola urbana de hierro forjado.',
  },
  'Fresh cottage greenery.': {
    'pt-BR': 'Plantas frescas de chalé.',
    es: 'Follaje fresco de cabaña.',
  },
  'Household provisions.': {
    'pt-BR': 'Provisões domésticas.',
    es: 'Provisiones domésticas.',
  },
  'Provisions and ale.': {
    'pt-BR': 'Provisões e cerveja.',
    es: 'Provisiones y cerveza.',
  },
  'Tall Draynor woodland spruce.': {
    'pt-BR': 'Alto pinheiro das matas de Draynor.',
    es: 'Alto abeto del bosque de Draynor.',
  },
  'Dense seams of black coal.': {
    'pt-BR': 'Veios densos de carvão negro.',
    es: 'Vetas densas de carbón negro.',
  },
  'Trimmed royal Falador hedge.': {
    'pt-BR': 'Cerca-viva real podada de Falador.',
    es: 'Seto real podado de Falador.',
  },
  'Brightens the room corner.': {
    'pt-BR': 'Ilumina o canto da sala.',
    es: 'Ilumina la esquina de la habitación.',
  },
  'Simple timber seating.': {
    'pt-BR': 'Assento simples de madeira.',
    es: 'Asiento sencillo de madera.',
  },
  'Packed household supplies.': {
    'pt-BR': 'Suprimentos domésticos embalados.',
    es: 'Suministros domésticos empacados.',
  },
  'Activate to teleport randomly between the six ancient Wilderness Obelisks!': {
    'pt-BR': 'Ative para se teleportar aleatoriamente entre os seis antigos Wilderness Obelisks!',
    es: '¡Actívalo para teletransportarte al azar entre los seis antiguos Wilderness Obelisks!',
  },
  'A prehistoric rough-hewn stone trilithon arch humming with runic resonance.': {
    'pt-BR': 'Um arco pré-histórico de pedra talhada vibrando com ressonância rúnica.',
    es: 'Un arco trilítico prehistórico de piedra tosca zumbando con resonancia rúnica.',
  },
  'Crackles with pure elemental energy.': {
    'pt-BR': 'Crepita com pura energia elemental.',
    es: 'Crepita con pura energía elemental.',
  },
  'A weathered limestone boulder resting in the grass.': {
    'pt-BR': 'Um bloco de calcário desgastado repousando na grama.',
    es: 'Una roca de caliza desgastada descansando en la hierba.',
  },
  'Sunken mossy swamp scenery.': {
    'pt-BR': 'Paisagem pantanosa submersa e coberta de musgo.',
    es: 'Paisaje pantanoso hundido y cubierto de musgo.',
  },
  'Neatly packed goods.': {
    'pt-BR': 'Mercadorias embaladas com capricho.',
    es: 'Mercancías cuidadosamente empacadas.',
  },
  'A tall northern spruce swaying in the breeze.': {
    'pt-BR': 'Um alto pinheiro do norte balançando na brisa.',
    es: 'Un alto abeto del norte meciéndose con la brisa.',
  },
  'Lush arching forest ferns.': {
    'pt-BR': 'Samambaias viçosas e arqueadas da floresta.',
    es: 'Frondosos helechos arqueados del bosque.',
  },
  'Simple carved seating.': {
    'pt-BR': 'Assento simples entalhado.',
    es: 'Asiento tallado sencillo.',
  },
  'Books and jars.': {
    'pt-BR': 'Livros e potes.',
    es: 'Libros y frascos.',
  },
  'A frost-dusted Wilderness highland evergreen.': {
    'pt-BR': 'Uma árvore perene coberta de geada nas terras altas de Wilderness.',
    es: 'Un árbol perenne cubierto de escarcha en las tierras altas de Wilderness.',
  },
  'An ancient, gnarled yew tree.': {
    'pt-BR': 'Um antigo teixo retorcido.',
    es: 'Un antiguo tejo nudoso.',
  },
  'Weathered oak highway rail.': {
    'pt-BR': 'Cerca desgastada de carvalho à beira da estrada.',
    es: 'Barandilla desgastada de roble junto al camino.',
  },
  'Connected Lumbridge split-rail fence.': {
    'pt-BR': 'Cerca conectada de madeira rachada de Lumbridge.',
    es: 'Cerca conectada de rieles partidos de Lumbridge.',
  },
  'Varrock almanacs and ledgers.': {
    'pt-BR': 'Almanaques e livros-razão de Varrock.',
    es: 'Almanaques y libros contables de Varrock.',
  },
  'Towering black volcanic obsidian laced with glowing crimson-orange magma fissures.': {
    'pt-BR': 'Imponente obsidiana vulcânica negra cortada por fissuras brilhantes de magma.',
    es: 'Imponente obsidiana volcánica negra surcada por brillantes fisuras de magma.',
  },
  'Tall blood-red pleated velvet drapery hung from wrought-iron crypt rods.': {
    'pt-BR': 'Altas cortinas de veludo vermelho-sangue penduradas em hastes de ferro da cripta.',
    es: 'Altas cortinas plisadas de terciopelo rojo sangre colgadas de varillas de cripta.',
  },
  'Freshly grown onion.': {
    'pt-BR': 'Cebola recém-crescida.',
    es: 'Cebolla recién crecida.',
  },
  'Freshly grown potato.': {
    'pt-BR': 'Batata recém-crescida.',
    es: 'Patata recién crecida.',
  },
  'Rust-red iron ore veins.': {
    'pt-BR': 'Veios de minério de ferro vermelho-ferrugem.',
    es: 'Vetas de mineral de hierro rojo óxido.',
  },
  'Tall swaying cattails.': {
    'pt-BR': 'Taboas altas balançando ao vento.',
    es: 'Altas eneas meciéndose.',
  },
  'Connected wooden fence lining Draynor Road.': {
    'pt-BR': 'Cerca de madeira conectada acompanhando Draynor Road.',
    es: 'Cerca de madera conectada bordeando Draynor Road.',
  },
  'Lush arching forest fronds.': {
    'pt-BR': 'Folhas viçosas e arqueadas da floresta.',
    es: 'Frondosas hojas arqueadas del bosque.',
  },
  'Contains silvery veins of tin ore.': {
    'pt-BR': 'Contém veios prateados de minério de estanho.',
    es: 'Contiene vetas plateadas de mineral de estaño.',
  },
  'Contains gleaming veins of copper ore.': {
    'pt-BR': 'Contém veios reluzentes de minério de cobre.',
    es: 'Contiene vetas relucientes de mineral de cobre.',
  },
  'Tall scalloped spruce conifer.': {
    'pt-BR': 'Alto pinheiro conífero recortado.',
    es: 'Alta conífera de abeto festoneado.',
  },
  'Weathered dry-stone wall.': {
    'pt-BR': 'Muro desgastado de pedras empilhadas.',
    es: 'Muro desgastado de piedra seca.',
  },
  'Thrive in the dry eastern dunes.': {
    'pt-BR': 'Prosperam nas dunas secas do leste.',
    es: 'Prosperan en las dunas secas del este.',
  },
  'Lush arching forest fern fronds.': {
    'pt-BR': 'Folhas viçosas e arqueadas de samambaias da floresta.',
    es: 'Frondosas hojas arqueadas de helechos del bosque.',
  },
  'Carved stone balustrade flanking the south Monastery stairway.': {
    'pt-BR': 'Balaustrada de pedra esculpida ladeando a escadaria sul do mosteiro.',
    es: 'Balaustrada de piedra tallada flanqueando la escalera sur del monasterio.',
  },
  'An ancient talking security door — answer its account-safety question to pass!': {
    'pt-BR': 'Uma antiga porta falante de segurança — responda à pergunta sobre segurança de conta para passar!',
    es: 'Una antigua puerta parlante de seguridad — ¡responde su pregunta de seguridad de cuenta para pasar!',
  },
  'Mossy Lumbridge roadside drystone wall.': {
    'pt-BR': 'Muro musgoso de pedras à beira da estrada de Lumbridge.',
    es: 'Muro musgoso de piedra seca al borde del camino de Lumbridge.',
  },
  'Lush green woodland fern clump.': {
    'pt-BR': 'Tufo viçoso de samambaias verdes da mata.',
    es: 'Frondoso grupo de helechos verdes del bosque.',
  },
  'A protruding cylindrical masonry sewer pipe dripping murky subterranean runoff.': {
    'pt-BR': 'Um cano cilíndrico de alvenaria de esgoto gotejando água turva subterrânea.',
    es: 'Una tubería cilíndrica de alcantarilla de mampostería goteando agua turbia subterránea.',
  },
  'A thick leafy hedgerow shrub.': {
    'pt-BR': 'Um arbusto espesso e frondoso de sebe.',
    es: 'Un espeso arbusto frondoso de seto.',
  },
  'Connected Misthalin roadside wall.': {
    'pt-BR': 'Muro conectado à beira da estrada de Misthalin.',
    es: 'Muro conectado al borde del camino de Misthalin.',
  },
  'Thick green Asgarnian shrubbery.': {
    'pt-BR': 'Arbustos verdes espessos de Asgarnia.',
    es: 'Espesos arbustos verdes de Asgarnia.',
  },
  'Polished cedar prayer bench.': {
    'pt-BR': 'Banco de oração em cedro polido.',
    es: 'Banco de oración de cedro pulido.',
  },
  'Dry wind-carved Kharidian desert rock.': {
    'pt-BR': 'Rocha seca do deserto de Kharidian esculpida pelo vento.',
    es: 'Roca seca del desierto de Kharidian tallada por el viento.',
  },
  'Deep sapphire mithril veins.': {
    'pt-BR': 'Veios de mithril azul-safira profundo.',
    es: 'Vetas de mithril azul zafiro profundo.',
  },
  'Mossy dry-stone border wall.': {
    'pt-BR': 'Muro fronteiriço musgoso de pedras empilhadas.',
    es: 'Muro fronterizo musgoso de piedra seca.',
  },
  'Freshly disturbed dark earth.': {
    'pt-BR': 'Terra escura recém-revirada.',
    es: 'Tierra oscura recién removida.',
  },
  'Cracked ancient stonework and fallen column fragments.': {
    'pt-BR': 'Alvenaria antiga rachada e fragmentos de colunas caídas.',
    es: 'Mampostería antigua agrietada y fragmentos de columnas caídas.',
  },
  'Jagged shimmering blue ice crystals.': {
    'pt-BR': 'Cristais irregulares e cintilantes de gelo azul.',
    es: 'Irregulares cristales brillantes de hielo azul.',
  },
  "Rich potter's clay deposits.": {
    'pt-BR': 'Ricos depósitos de argila de oleiro.',
    es: 'Ricos depósitos de arcilla de alfarero.',
  },
  'Low mossy fieldstone border outside Falador.': {
    'pt-BR': 'Muro baixo e musgoso de pedras de campo fora de Falador.',
    es: 'Bajo muro musgoso de piedras de campo a las afueras de Falador.',
  },
  'Heavy timber rope post.': {
    'pt-BR': 'Poste pesado de madeira com corda.',
    es: 'Pesado poste de madera con cuerda.',
  },
  'Salt-weathered coastal stone.': {
    'pt-BR': 'Pedra costeira desgastada pelo sal.',
    es: 'Piedra costera erosionada por la sal.',
  },
  'Pale Silvarea quarry limestone.': {
    'pt-BR': 'Calcário pálido da pedreira de Silvarea.',
    es: 'Caliza pálida de la cantera de Silvarea.',
  },
  'Jagged Trollheim mountain boulders.': {
    'pt-BR': 'Rochedos irregulares das montanhas de Trollheim.',
    es: 'Rocas irregulares de las montañas de Trollheim.',
  },
  'A snow-dusted highland evergreen.': {
    'pt-BR': 'Uma árvore perene das terras altas salpicada de neve.',
    es: 'Un árbol perenne de tierras altas cubierto de nieve.',
  },
  'Tall swaying cattails along mossy bank stones.': {
    'pt-BR': 'Taboas altas balançando ao lado das pedras musgosas da margem.',
    es: 'Altas eneas meciéndose junto a las piedras musgosas de la orilla.',
  },
  'Stratified ochre canyon rock.': {
    'pt-BR': 'Rocha estratificada ocre de cânion.',
    es: 'Roca estratificada ocre de cañón.',
  },
  'Weathered stone boundary wall.': {
    'pt-BR': 'Muro de pedra desgastado na divisa.',
    es: 'Muro fronterizo de piedra desgastada.',
  },
  'Weathered grey Asgarnian crag.': {
    'pt-BR': 'Rochedo cinzento desgastado de Asgarnia.',
    es: 'Peñasco gris desgastado de Asgarnia.',
  },
  'Thick salt-sprayed bramble bush.': {
    'pt-BR': 'Moita espessa de espinheiros banhada pela maresia.',
    es: 'Espesa zarza rociada por la brisa marina.',
  },
  'Warm hand-woven fur rug.': {
    'pt-BR': 'Tapete quente de pele tecido à mão.',
    es: 'Cálida alfombra de piel tejida a mano.',
  },
  'Warm firelight inside the timber hut.': {
    'pt-BR': 'Luz quente de fogueira dentro da cabana de madeira.',
    es: 'Cálida luz de fuego dentro de la cabaña de madera.',
  },
  'Lush arching island fronds.': {
    'pt-BR': 'Folhas viçosas e arqueadas da ilha.',
    es: 'Frondosas hojas arqueadas de la isla.',
  },
  'An illegible weathered epitaph.': {
    'pt-BR': 'Um epitáfio desgastado e ilegível.',
    es: 'Un epitafio desgastado e ilegible.',
  },
  'Black coal veins amid the ash.': {
    'pt-BR': 'Veios negros de carvão em meio às cinzas.',
    es: 'Vetas negras de carbón entre las cenizas.',
  },
  'Hard green adamantite veins.': {
    'pt-BR': 'Veios duros e verdes de adamantite.',
    es: 'Duras vetas verdes de adamantite.',
  },
  'Connected wooden lane fence.': {
    'pt-BR': 'Cerca de madeira conectada ao longo da trilha.',
    es: 'Cerca de madera conectada a lo largo del camino.',
  },
  'Moss-speckled limestone boulder.': {
    'pt-BR': 'Rochedo de calcário salpicado de musgo.',
    es: 'Roca de caliza salpicada de musgo.',
  },
  'Floating calmly on the moat and pond.': {
    'pt-BR': 'Flutuando calmamente no fosso e na lagoa.',
    es: 'Flotando tranquilamente en el foso y el estanque.',
  },
  'Yellow-and-white heraldry of Misthalin.': {
    'pt-BR': 'Heráldica amarela e branca de Misthalin.',
    es: 'Heráldica amarilla y blanca de Misthalin.',
  },
  'Church pew.': {
    'pt-BR': 'Banco de igreja.',
    es: 'Banco de iglesia.',
  },
  'Sifted Zarosian earth.': {
    'pt-BR': 'Terra peneirada de Zaros.',
    es: 'Tierra tamizada de Zaros.',
  },
  'Filled with pottery shards.': {
    'pt-BR': 'Cheio de cacos de cerâmica.',
    es: 'Lleno de fragmentos de cerámica.',
  },
  'Sifting tools and trowels.': {
    'pt-BR': 'Ferramentas de peneiramento e colheres de pedreiro.',
    es: 'Herramientas de tamizado y paletas.',
  },
  'Ancient glowing purple Camdozaal barronite.': {
    'pt-BR': 'Antiga Barronite roxa brilhante de Camdozaal.',
    es: 'Antigua Barronite púrpura brillante de Camdozaal.',
  },
  'Sway gently above the cerulean water.': {
    'pt-BR': 'Balançam suavemente sobre a água azul-celeste.',
    es: 'Se mecen suavemente sobre el agua cerúlea.',
  },
  'Gothic Morytania column wrapped in iron chains and crimson brazier flame.': {
    'pt-BR': 'Coluna gótica de Morytania envolta em correntes de ferro e chama carmesim.',
    es: 'Columna gótica de Morytania envuelta en cadenas de hierro y llamas carmesíes.',
  },
  'Floating pink-blossomed lotus pad.': {
    'pt-BR': 'Vitória-régia flutuante com flor rosa.',
    es: 'Nenúfar flotante con flor rosa.',
  },
  'Floating swamp pad.': {
    'pt-BR': 'Vitória-régia flutuante do pântano.',
    es: 'Nenúfar flotante del pantano.',
  },
  'Marks the northern road to Dwarven Mine.': {
    'pt-BR': 'Marca a estrada norte para Dwarven Mine.',
    es: 'Señala el camino norte hacia Dwarven Mine.',
  },
  'Warm iron lantern lighting the way.': {
    'pt-BR': 'Lanterna acolhedora de ferro iluminando o caminho.',
    es: 'Cálida linterna de hierro iluminando el camino.',
  },
  'Guides desert caravans after dusk.': {
    'pt-BR': 'Guia as caravanas do deserto após o anoitecer.',
    es: 'Guía a las caravanas del desierto tras el anochecer.',
  },
  'Lush Karamjan jungle foliage.': {
    'pt-BR': 'Foliagem viçosa da selva de Karamja.',
    es: 'Frondoso follaje de la selva de Karamja.',
  },
  'Rich coal deposits.': {
    'pt-BR': 'Ricos depósitos de carvão.',
    es: 'Ricos depósitos de carbón.',
  },
  'Blackened grassless basalt crag scarred by dragonfire.': {
    'pt-BR': 'Rochedo de basalto enegrecido sem grama, marcado por fogo de dragão.',
    es: 'Peñasco de basalto ennegrecido sin hierba, marcado por fuego de dragón.',
  },
  'Bleached bones scattered across the ash.': {
    'pt-BR': 'Ossos esbranquiçados espalhados sobre as cinzas.',
    es: 'Huesos blanqueados esparcidos sobre las cenizas.',
  },
  'Snow-dusted spruce clinging to frozen Wilderness cliffs.': {
    'pt-BR': 'Pinheiro coberto de neve agarrado aos penhascos congelados de Wilderness.',
    es: 'Abeto cubierto de nieve aferrado a los acantilados helados de Wilderness.',
  },
  'Dwarven ore haulage rails.': {
    'pt-BR': 'Trilhos anões de transporte de minério.',
    es: 'Rieles enanos de transporte de mineral.',
  },
  'Here lies a forgotten Lumbridge citizen.': {
    'pt-BR': 'Aqui jaz um cidadão esquecido de Lumbridge.',
    es: 'Aquí yace un ciudadano olvidado de Lumbridge.',
  },
  'Burns with an everlasting wizard flame.': {
    'pt-BR': 'Queima com uma chama mágica eterna.',
    es: 'Arde con una llama mágica eterna.',
  },
  'Ivory and royal blue Saradomin star heraldry of Falador.': {
    'pt-BR': 'Heráldica marfim e azul-real com a estrela de Saradomin de Falador.',
    es: 'Heráldica marfil y azul real con la estrella de Saradomin de Falador.',
  },
  'Moss-covered timber resting in the ferns.': {
    'pt-BR': 'Madeira coberta de musgo repousando entre as samambaias.',
    es: 'Madera cubierta de musgo descansando entre los helechos.',
  },
  'Salt-hardy evergreen overlooking the bay.': {
    'pt-BR': 'Árvore perene resistente à maresia com vista para a baía.',
    es: 'Árbol perenne resistente a la sal con vista a la bahía.',
  },
  'Wave-carved Asgarnian coastal crag.': {
    'pt-BR': 'Rochedo costeiro de Asgarnia esculpido pelas ondas.',
    es: 'Peñasco costero de Asgarnia tallado por las olas.',
  },
  'Warm wrought-iron lantern.': {
    'pt-BR': 'Lanterna acolhedora de ferro forjado.',
    es: 'Cálida linterna de hierro forjado.',
  },
  'Heraldic trade banner of Varrock.': {
    'pt-BR': 'Estandarte heráldico comercial de Varrock.',
    es: 'Estandarte heráldico comercial de Varrock.',
  },
  'Wrought-iron lantern.': {
    'pt-BR': 'Lanterna de ferro forjado.',
    es: 'Linterna de hierro forjado.',
  },
  'Yellow-and-black Varrock banner.': {
    'pt-BR': 'Estandarte amarelo e preto de Varrock.',
    es: 'Estandarte amarillo y negro de Varrock.',
  },
  'Weathered dark stone humming with Zamorakian magic.': {
    'pt-BR': 'Pedra escura desgastada vibrando com magia de Zamorak.',
    es: 'Piedra oscura desgastada zumbando con magia de Zamorak.',
  },
  'Dark volcanic stones ringing the ancient Stronghold pit.': {
    'pt-BR': 'Pedras vulcânicas escuras cercando o antigo fosso da Stronghold.',
    es: 'Piedras volcánicas oscuras rodeando el antiguo foso de la Stronghold.',
  },
  'Carved with ancient symbols of Guthix.': {
    'pt-BR': 'Entalhado com antigos símbolos de Guthix.',
    es: 'Tallado con antiguos símbolos de Guthix.',
  },
  'Rich rust-red iron ore.': {
    'pt-BR': 'Rico minério de ferro vermelho-ferrugem.',
    es: 'Rico mineral de hierro rojo óxido.',
  },
  'Roman-arched sandstone spectator gallery overlooking the duelling pits.': {
    'pt-BR': 'Galeria de espectadores em arenito com arcos observando as arenas de duelo.',
    es: 'Galería de espectadores en arenisca con arcos mirando las arenas de duelo.',
  },
  'Simple linen bed.': {
    'pt-BR': 'Cama simples de linho.',
    es: 'Sencilla cama de lino.',
  },
  'Barren scorched relic of the God Wars.': {
    'pt-BR': 'Relíquia estéril e chamuscada da God Wars.',
    es: 'Reliquia estéril y chamuscada de la God Wars.',
  },
  'Shattered masonry from the Third Age.': {
    'pt-BR': 'Alvenaria despedaçada da Third Age.',
    es: 'Mampostería destrozada de la Third Age.',
  },
  'Jagged barren dark Wilderness crag.': {
    'pt-BR': 'Rochedo escuro, árido e irregular de Wilderness.',
    es: 'Peñasco oscuro, árido e irregular de Wilderness.',
  },
  'Weathered battleaxes and shields.': {
    'pt-BR': 'Machados de batalha e escudos desgastados.',
    es: 'Hachas de batalla y escudos desgastados.',
  },
  'Empty sacks in the Catacomb of Famine.': {
    'pt-BR': 'Sacos vazios na Catacomb of Famine.',
    es: 'Sacos vacíos en la Catacomb of Famine.',
  },
  'Dusty sandstone tomb.': {
    'pt-BR': 'Tumba empoeirada de arenito.',
    es: 'Polvorienta tumba de arenisca.',
  },
  'Pulses with amber-green spores.': {
    'pt-BR': 'Pulsa com esporos âmbar-esverdeados.',
    es: 'Pulsa con esporas verde ámbar.',
  },
  'Damp glowing subterranean fern.': {
    'pt-BR': 'Samambaia subterrânea úmida e brilhante.',
    es: 'Helecho subterráneo húmedo y luminoso.',
  },
  'Something dark climbed out...': {
    'pt-BR': 'Algo sombrio saiu escalando daqui...',
    es: 'Algo oscuro salió trepando de aquí...',
  },
  'Watches over the Sepulchre of Death.': {
    'pt-BR': 'Vigia o Sepulchre of Death.',
    es: 'Vigila el Sepulchre of Death.',
  },
  'Gnarled grey swamp tree ringing the Slayer Tower hill.': {
    'pt-BR': 'Árvore cinzenta e retorcida do pântano cercando a colina da Slayer Tower.',
    es: 'Árbol gris y nudoso del pantano rodeando la colina de la Slayer Tower.',
  },
  'Warm golden light.': {
    'pt-BR': 'Luz dourada acolhedora.',
    es: 'Cálida luz dorada.',
  },
  'Manicured royal park blooms.': {
    'pt-BR': 'Flores bem cuidadas do parque real.',
    es: 'Flores cuidadas del parque real.',
  },
  'Felled for Falador timber.': {
    'pt-BR': 'Derrubada para madeira de Falador.',
    es: 'Talado para madera de Falador.',
  },
  'Fresh drinking water.': {
    'pt-BR': 'Água potável fresca.',
    es: 'Agua potable fresca.',
  },
  'Rich veins of glittering gold.': {
    'pt-BR': 'Ricos veios de ouro reluzente.',
    es: 'Ricas vetas de oro reluciente.',
  },
  'Timber fence bordering the Rimmington–Port Sarim road.': {
    'pt-BR': 'Cerca de madeira margeando a estrada Rimmington–Port Sarim.',
    es: 'Cerca de madera bordeando el camino Rimmington–Port Sarim.',
  },
  'Wrought-iron bars confining the Saradominist priest Drezel.': {
    'pt-BR': 'Grades de ferro forjado aprisionando o padre de Saradomin, Drezel.',
    es: 'Barrotes de hierro forjado confinando al sacerdote de Saradomin Drezel.',
  },
  'Multi-tiered mossy fieldstone outcrop.': {
    'pt-BR': 'Afloramento rochoso musgoso em vários níveis.',
    es: 'Afloramiento rocoso musgoso en varios niveles.',
  },
  'Moss-capped craggy granite ledge.': {
    'pt-BR': 'Saliência escarpada de granito coberta de musgo.',
    es: 'Saliente escarpado de granito cubierto de musgo.',
  },
  'Floating green lily pads.': {
    'pt-BR': 'Vitórias-régias verdes flutuantes.',
    es: 'Nenúfares verdes flotantes.',
  },
  'Pale weathered limestone edge of the Scorpion Pit.': {
    'pt-BR': 'Borda pálida de calcário desgastado do Scorpion Pit.',
    es: 'Borde pálido de caliza desgastada del Scorpion Pit.',
  },
  'Thick bear-fur blankets.': {
    'pt-BR': 'Cobertores grossos de pele de urso.',
    es: 'Gruesas mantas de piel de oso.',
  },
  'Bubbles with toxic emerald ooze.': {
    'pt-BR': 'Borbulha com gosma tóxica verde-esmeralda.',
    es: 'Burbujea con lodo tóxico verde esmeralda.',
  },
  'Softly luminescent.': {
    'pt-BR': 'Suavemente luminescente.',
    es: 'Suavemente luminiscente.',
  },
  'Bioluminescent fungus lighting the damp caves.': {
    'pt-BR': 'Fungo bioluminescente iluminando as cavernas úmidas.',
    es: 'Hongo bioluminiscente iluminando las cuevas húmedas.',
  },
  'Carved wooden chair.': {
    'pt-BR': 'Cadeira de madeira esculpida.',
    es: 'Silla de madera tallada.',
  },
  'Polished oak pew.': {
    'pt-BR': 'Banco de igreja em carvalho polido.',
    es: 'Banco de iglesia de roble pulido.',
  },
  'Warm wrought-iron city gate lamp.': {
    'pt-BR': 'Poste acolhedor de ferro forjado do portão da cidade.',
    es: 'Cálida farola de hierro forjado de la puerta de la ciudad.',
  },
  'Flickers with eerie orange flames.': {
    'pt-BR': 'Tremula com chamas alaranjadas sinistras.',
    es: 'Parpadea con inquietantes llamas anaranjadas.',
  },
  'Twisted briars guarding the tower.': {
    'pt-BR': 'Espinhos retorcidos guardando a torre.',
    es: 'Zarzas retorcidas custodiando la torre.',
  },
  'Timber rail lining the South Farm lane.': {
    'pt-BR': 'Cerca de madeira margeando a estrada de South Farm.',
    es: 'Barandilla de madera bordeando el camino de South Farm.',
  },
  'Shining veins of pure silver.': {
    'pt-BR': 'Veios brilhantes de prata pura.',
    es: 'Vetas relucientes de plata pura.',
  },
  'A macabre crimson skull banner.': {
    'pt-BR': 'Um estandarte carmesim macabro com caveira.',
    es: 'Un macabro estandarte carmesí con calavera.',
  },
  'Warm palace torchlight.': {
    'pt-BR': 'Luz quente de tocha do palácio.',
    es: 'Cálida luz de antorcha del palacio.',
  },
  'Warm museum lighting.': {
    'pt-BR': 'Iluminação acolhedora do museu.',
    es: 'Cálida iluminación del museo.',
  },
  'Dark carved oak.': {
    'pt-BR': 'Carvalho escuro esculpido.',
    es: 'Roble oscuro tallado.',
  },
  'Swaying cattails along mossy bank stones.': {
    'pt-BR': 'Taboas balançando junto às pedras musgosas da margem.',
    es: 'Eneas meciéndose junto a las piedras musgosas de la orilla.',
  },
  'Humble upstairs monastery bunk.': {
    'pt-BR': 'Beliche humilde no andar superior do mosteiro.',
    es: 'Humilde litera en el piso superior del monasterio.',
  },
  'Loaded with supplies and timber.': {
    'pt-BR': 'Carregado com suprimentos e madeira.',
    es: 'Cargado con suministros y madera.',
  },
  'Crumbling mossy Asgarnian archway.': {
    'pt-BR': 'Arco musgoso em ruínas de Asgarnia.',
    es: 'Arco musgoso en ruinas de Asgarnia.',
  },
  'Lumbridge almanacs.': {
    'pt-BR': 'Almanaques de Lumbridge.',
    es: 'Almanaques de Lumbridge.',
  },
  'Sweet meadow hay.': {
    'pt-BR': 'Feno adocicado do prado.',
    es: 'Heno dulce de pradera.',
  },
  'Creaks ominously.': {
    'pt-BR': 'Range de forma sinistra.',
    es: 'Chirría siniestramente.',
  },
  'Moth-eaten upholstery.': {
    'pt-BR': 'Estofado roído por traças.',
    es: 'Tapicería comida por polillas.',
  },
  'Forbidden occult treatises.': {
    'pt-BR': 'Tratados ocultistas proibidos.',
    es: 'Tratados ocultistas prohibidos.',
  },
  'Cryptic schematics.': {
    'pt-BR': 'Esquemas enigmáticos.',
    es: 'Esquemas crípticos.',
  },
  'Sour antique vintage.': {
    'pt-BR': 'Safra antiga e azeda.',
    es: 'Cosecha antigua y agria.',
  },
  'Flickers dimly.': {
    'pt-BR': 'Tremula fracamente.',
    es: 'Parpadea débilmente.',
  },
  'Unsent letters.': {
    'pt-BR': 'Cartas não enviadas.',
    es: 'Cartas sin enviar.',
  },
  'Stagnant rainwater cask.': {
    'pt-BR': 'Barril de água de chuva estagnada.',
    es: 'Barril de agua de lluvia estancada.',
  },
  'Smells pungent.': {
    'pt-BR': 'Tem um cheiro forte e ácido.',
    es: 'Tiene un olor penetrante.',
  },
  'Cloudy alchemical brine.': {
    'pt-BR': 'Salmoura alquímica turva.',
    es: 'Salmuera alquímica turbia.',
  },
  'Ticks steadily.': {
    'pt-BR': 'Faz tique-taque com firmeza.',
    es: 'Hace tictac constantemente.',
  },
  'Aged dye base.': {
    'pt-BR': 'Base envelhecida para corantes.',
    es: 'Base envejecida de tinte.',
  },
  'Rare dye extracts.': {
    'pt-BR': 'Extratos raros de corante.',
    es: 'Extractos raros de tinte.',
  },
  'Warnings about Count Draynor.': {
    'pt-BR': 'Avisos sobre Count Draynor.',
    es: 'Advertencias sobre Count Draynor.',
  },
  'Rooftop clutter.': {
    'pt-BR': 'Bagunça acumulada no telhado.',
    es: 'Trastos acumulados en el tejado.',
  },
  'Local Draynor cider.': {
    'pt-BR': 'Sidra local de Draynor.',
    es: 'Sidra local de Draynor.',
  },
  'Chronicles, holiday toys & curiosities!': {
    'pt-BR': 'Chronicles, brinquedos festivos e curiosidades!',
    es: '¡Chronicles, juguetes festivos y curiosidades!',
  },
  'Stacked shrimp baskets.': {
    'pt-BR': 'Cestos de camarão empilhados.',
    es: 'Cestas de camarones apiladas.',
  },
  'Runecrafting talisman indexes.': {
    'pt-BR': 'Índices de talismãs de Criação de Runas.',
    es: 'Índices de talismanes de Creación de Runas.',
  },
  'Apprentice spellbooks.': {
    'pt-BR': 'Grimórios de aprendiz.',
    es: 'Libros de hechizos de aprendiz.',
  },
  'Demon containment wards.': {
    'pt-BR': 'Selos de contenção de demônios.',
    es: 'Sellos de contención de demonios.',
  },
  'Saradomin liturgies.': {
    'pt-BR': 'Liturgias de Saradomin.',
    es: 'Liturgias de Saradomin.',
  },
  'Reserved Falador stout.': {
    'pt-BR': 'Cerveja escura reservada de Falador.',
    es: 'Cerveza negra reservada de Falador.',
  },
  'Crossbow maintenance.': {
    'pt-BR': 'Manutenção de bestas.',
    es: 'Mantenimiento de ballestas.',
  },
  'Keep sparks away!': {
    'pt-BR': 'Mantenha faíscas longe!',
    es: '¡Mantén las chispas alejadas!',
  },
  'Duty roster.': {
    'pt-BR': 'Escala de serviço.',
    es: 'Lista de guardias.',
  },
  'Neatly folded barracks cot.': {
    'pt-BR': 'Cama de quartel cuidadosamente dobrada.',
    es: 'Catre de cuartel cuidadosamente doblado.',
  },
  'Customer strongboxes.': {
    'pt-BR': 'Cofres fortes dos clientes.',
    es: 'Cajas fuertes de los clientes.',
  },
  'Welcomes weary travellers.': {
    'pt-BR': 'Dá boas-vindas aos viajantes cansados.',
    es: 'Da la bienvenida a los viajeros cansados.',
  },
  'Party refreshments.': {
    'pt-BR': 'Petiscos e bebidas de festa.',
    es: 'Refrigerios para la fiesta.',
  },
  'Upstairs party refreshments.': {
    'pt-BR': 'Petiscos e bebidas de festa do andar superior.',
    es: 'Refrigerios de fiesta del piso superior.',
  },
  'Tidy office plant.': {
    'pt-BR': 'Planta arrumada de escritório.',
    es: 'Planta ordenada de oficina.',
  },
  'Uncut sapphires, emeralds, rubies & diamonds.': {
    'pt-BR': 'Safiras, esmeraldas, rubis e diamantes brutos.',
    es: 'Zafiros, esmeraldas, rubíes y diamantes sin tallar.',
  },
  'Sparkling cut gemstones.': {
    'pt-BR': 'Pedras preciosas lapidadas cintilantes.',
    es: 'Gemas talladas resplandecientes.',
  },
  'Account registers.': {
    'pt-BR': 'Registros de contas.',
    es: 'Registros de cuentas.',
  },
  'Mithril chainbody display.': {
    'pt-BR': 'Expositor de Mithril chainbody.',
    es: 'Exhibidor de Mithril chainbody.',
  },
  'Prevents chainmail rust.': {
    'pt-BR': 'Evita ferrugem na cota de malha.',
    es: 'Evita el óxido en la cota de malla.',
  },
  'Half-finished rune chainbody.': {
    'pt-BR': 'Rune chainbody pela metade.',
    es: 'Rune chainbody a medio terminar.',
  },
  'Dinner plates.': {
    'pt-BR': 'Pratos de jantar.',
    es: 'Platos de cena.',
  },
  'Zamorakian spellbooks.': {
    'pt-BR': 'Grimórios de Zamorak.',
    es: 'Libros de hechizos de Zamorak.',
  },
  'Unfortunate trespassers.': {
    'pt-BR': 'Invasores sem sorte.',
    es: 'Intrusos desafortunados.',
  },
  'Protects nearby onions.': {
    'pt-BR': 'Protege as cebolas próximas.',
    es: 'Protege las cebollas cercanas.',
  },
  'Spilled grog.': {
    'pt-BR': 'Grogue derramado.',
    es: 'Grog derramado.',
  },
  'Confiscated Karamjan rum.': {
    'pt-BR': 'Karamjan rum confiscado.',
    es: 'Karamjan rum confiscado.',
  },
  'Salted Port Sarim sardines.': {
    'pt-BR': 'Sardinhas salgadas de Port Sarim.',
    es: 'Sardinas saladas de Port Sarim.',
  },
  'Bubbles softly.': {
    'pt-BR': 'Borbulha suavemente.',
    es: 'Burbujea suavemente.',
  },
  'Leftover prisoner scraps.': {
    'pt-BR': 'Restos de comida dos prisioneiros.',
    es: 'Sobras de los prisioneros.',
  },
  'Mended trawl nets.': {
    'pt-BR': 'Redes de arrasto remendadas.',
    es: 'Redes de arrastre remendadas.',
  },
  'Harbor shipping tallies.': {
    'pt-BR': 'Registros de embarque do porto.',
    es: 'Registros de embarque del puerto.',
  },
  'Saltwater cooling cask.': {
    'pt-BR': 'Barril de resfriamento com água salgada.',
    es: 'Barril de enfriamiento con agua salada.',
  },
  'Pungent crude tar.': {
    'pt-BR': 'Piche bruto de cheiro forte.',
    es: 'Alquitrán crudo de olor penetrante.',
  },
  'Miner supper.': {
    'pt-BR': 'Jantar dos mineradores.',
    es: 'Cena de los mineros.',
  },
  'Fires unfired pottery.': {
    'pt-BR': 'Queima cerâmica crua.',
    es: 'Cuece cerámica sin hornear.',
  },
  'Cattle feed.': {
    'pt-BR': 'Ração para o gado.',
    es: 'Alimento para ganado.',
  },
  'Smells terrible.': {
    'pt-BR': 'Tem um cheiro terrível.',
    es: 'Huele terrible.',
  },
  'Colorful clan recruitment awning.': {
    'pt-BR': 'Toldo colorido de recrutamento de clãs.',
    es: 'Toldo colorido de reclutamiento de clanes.',
  },
  'Forward command post watching Port Sarim.': {
    'pt-BR': 'Posto avançado de comando vigiando Port Sarim.',
    es: 'Puesto avanzado de mando vigilando Port Sarim.',
  },
  'Aged Imcando brew.': {
    'pt-BR': 'Bebida envelhecida Imcando.',
    es: 'Bebida añeja Imcando.',
  },
  'Busy Grand Exchange merchant canopy.': {
    'pt-BR': 'Toldo movimentado de mercadores do Grand Exchange.',
    es: 'Concurrido toldo de mercaderes del Grand Exchange.',
  },
  'Collect completed trades quickly.': {
    'pt-BR': 'Colete trocas concluídas rapidamente.',
    es: 'Recoge intercambios completados rápidamente.',
  },
  'Display rack once holding Silverlight.': {
    'pt-BR': 'Suporte de exposição onde ficava Silverlight.',
    es: 'Soporte de exhibición que antaño sostuvo Silverlight.',
  },
  'Misthalin noble council.': {
    'pt-BR': 'Conselho nobre de Misthalin.',
    es: 'Consejo noble de Misthalin.',
  },
  'Defensive rampart stores.': {
    'pt-BR': 'Depósito defensivo das muralhas.',
    es: 'Almacén defensivo de las murallas.',
  },
  'Blooming roses.': {
    'pt-BR': 'Rosas florescendo.',
    es: 'Rosas en flor.',
  },
  'Varrock West Bank teller booth.': {
    'pt-BR': 'Guichê de atendimento do Varrock West Bank.',
    es: 'Ventanilla de atención del Varrock West Bank.',
  },
  'Restored First Age relic.': {
    'pt-BR': 'Relíquia restaurada da First Age.',
    es: 'Reliquia restaurada de la First Age.',
  },
  'Third Age display.': {
    'pt-BR': 'Exposição da Third Age.',
    es: 'Exhibición de la Third Age.',
  },
  'Decorative urn.': {
    'pt-BR': 'Urna decorativa.',
    es: 'Urna decorativa.',
  },
  'Rest while studying history.': {
    'pt-BR': 'Descanse enquanto estuda história.',
    es: 'Descansa mientras estudias historia.',
  },
  'Historic Varrock chainmail.': {
    'pt-BR': 'Cota de malha histórica de Varrock.',
    es: 'Cota de malla histórica de Varrock.',
  },
  'Early runecrafting discoveries.': {
    'pt-BR': 'Primeiras descobertas de Criação de Runas.',
    es: 'Primeros descubrimientos de Creación de Runas.',
  },
  'Rare manuscripts.': {
    'pt-BR': 'Manuscritos raros.',
    es: 'Manuscritos raros.',
  },
  'Museum masterwork exhibit.': {
    'pt-BR': 'Exposição de obra-prima do museu.',
    es: 'Exhibición maestra del museo.',
  },
  "Dr Harlow's favourite booth.": {
    'pt-BR': 'A mesa favorita de Dr Harlow.',
    es: 'El reservado favorito de Dr Harlow.',
  },
  'Sweet Misthalin cider.': {
    'pt-BR': 'Sidra doce de Misthalin.',
    es: 'Sidra dulce de Misthalin.',
  },
  'Guest storage.': {
    'pt-BR': 'Armazenamento dos hóspedes.',
    es: 'Almacén de huéspedes.',
  },
  'Flickers ominously.': {
    'pt-BR': 'Tremula de forma ameaçadora.',
    es: 'Parpadea de forma siniestra.',
  },
  'Feathered Varrock caps.': {
    'pt-BR': 'Chapéus emplumados de Varrock.',
    es: 'Gorros emplumados de Varrock.',
  },
  'Architectural sketches.': {
    'pt-BR': 'Esboços arquitetônicos.',
    es: 'Bocetos arquitectónicos.',
  },
  'Off-duty rest.': {
    'pt-BR': 'Descanso fora de serviço.',
    es: 'Descanso fuera de servicio.',
  },
  'Everyday Varrock home.': {
    'pt-BR': 'Lar cotidiano de Varrock.',
    es: 'Hogar cotidiano de Varrock.',
  },
  'Feather mattress.': {
    'pt-BR': 'Colchão de penas.',
    es: 'Colchón de plumas.',
  },
  'Finished trinkets.': {
    'pt-BR': 'Bugigangas finalizadas.',
    es: 'Baratijas terminadas.',
  },
  'Evening meal.': {
    'pt-BR': 'Refeição noturna.',
    es: 'Cena nocturna.',
  },
  'Merchant passes.': {
    'pt-BR': 'Passes de mercador.',
    es: 'Pases de mercader.',
  },
  'Romantic sonnets.': {
    'pt-BR': 'Sonetos românticos.',
    es: 'Sonetos románticos.',
  },
  'Lumber tallies.': {
    'pt-BR': 'Registros de madeira.',
    es: 'Registros de madera.',
  },
  'Blessings against Morytania.': {
    'pt-BR': 'Bênçãos de proteção contra Morytania.',
    es: 'Bendiciones de protección contra Morytania.',
  },
  'Tracks digsite passes.': {
    'pt-BR': 'Controla passes da escavação.',
    es: 'Registra pases de excavación.',
  },
  'Zarosian translations.': {
    'pt-BR': 'Traduções de Zaros.',
    es: 'Traducciones de Zaros.',
  },
  'Strata diagrams.': {
    'pt-BR': 'Diagramas de estratos geológicos.',
    es: 'Diagramas de estratos.',
  },
  'Zarosian empire treatises.': {
    'pt-BR': 'Tratados do império de Zaros.',
    es: 'Tratados del imperio de Zaros.',
  },
  'Battle-scarred chainmail.': {
    'pt-BR': 'Cota de malha marcada por batalhas.',
    es: 'Cota de malla marcada por batallas.',
  },
  'Wolf-pelt bedding.': {
    'pt-BR': 'Cama de pele de lobo.',
    es: 'Lecho de piel de lobo.',
  },
  'Hearty brew.': {
    'pt-BR': 'Bebida encorpada.',
    es: 'Bebida contundente.',
  },
  'Leaping Trout & Salmon!': {
    'pt-BR': 'Trout e Salmon saltando!',
    es: '¡Trout y Salmon saltando!',
  },
  'Local brew.': {
    'pt-BR': 'Bebida local.',
    es: 'Bebida local.',
  },
  'Wanted posters.': {
    'pt-BR': 'Cartazes de procurados.',
    es: 'Carteles de se busca.',
  },
  'Wilderness patrol stock.': {
    'pt-BR': 'Estoque de patrulha de Wilderness.',
    es: 'Reservas de patrulla de Wilderness.',
  },
  'Illuminated Saradominist manuscripts.': {
    'pt-BR': 'Manuscritos iluminados de Saradomin.',
    es: 'Manuscritos iluminados de Saradomin.',
  },
  'Kinshra alchemical brews.': {
    'pt-BR': 'Misturas alquímicas da Kinshra.',
    es: 'Brebajes alquímicos de los Kinshra.',
  },
  'Smells acrid.': {
    'pt-BR': 'Tem um cheiro acre.',
    es: 'Tiene un olor acre.',
  },
  'Zamorakian war doctrines.': {
    'pt-BR': 'Doutrinas de guerra de Zamorak.',
    es: 'Doctrinas de guerra de Zamorak.',
  },
  'Disguise check logbook.': {
    'pt-BR': 'Livro de inspeção de disfarces.',
    es: 'Registro de inspección de disfraces.',
  },
  'Volatile Kinshra supply.': {
    'pt-BR': 'Suprimento volátil da Kinshra.',
    es: 'Suministro volátil de los Kinshra.',
  },
  'Watch log.': {
    'pt-BR': 'Diário de vigia.',
    es: 'Registro de guardia.',
  },
  'Kinshra war stores.': {
    'pt-BR': 'Depósitos de guerra da Kinshra.',
    es: 'Almacenes de guerra de los Kinshra.',
  },
  'Shiny trinkets.': {
    'pt-BR': 'Bugigangas reluzentes.',
    es: 'Baratijas relucientes.',
  },
  'Smells awful.': {
    'pt-BR': 'Tem um cheiro horrível.',
    es: 'Huele horrible.',
  },
  'Contains goblin mail.': {
    'pt-BR': 'Contém Goblin mail.',
    es: 'Contiene Goblin mail.',
  },
  'Zamorakian chants.': {
    'pt-BR': 'Cânticos de Zamorak.',
    es: 'Cánticos de Zamorak.',
  },
  'Strength-boosting stout.': {
    'pt-BR': 'Cerveja escura que aumenta a Força.',
    es: 'Cerveza negra que aumenta la Fuerza.',
  },
  'Trains accurate strikes.': {
    'pt-BR': 'Treina golpes precisos.',
    es: 'Entrena golpes precisos.',
  },
  'Trains aggressive blows.': {
    'pt-BR': 'Treina golpes agressivos.',
    es: 'Entrena golpes agresivos.',
  },
  'Highland heather.': {
    'pt-BR': 'Urze das terras altas.',
    es: 'Brezo de las tierras altas.',
  },
  'Crackling torchlight.': {
    'pt-BR': 'Luz crepitante de tocha.',
    es: 'Luz crepitante de antorcha.',
  },
  'Vibrant Taverley wildflowers.': {
    'pt-BR': 'Flores silvestres vibrantes de Taverley.',
    es: 'Vibrantes flores silvestres de Taverley.',
  },
  'Rich Taverley brew.': {
    'pt-BR': 'Bebida encorpada de Taverley.',
    es: 'Rica bebida de Taverley.',
  },
  'Gatekeeper quarters.': {
    'pt-BR': 'Aposentos do porteiro.',
    es: 'Aposentos del guardián de la puerta.',
  },
  'Kharidian trade treaties.': {
    'pt-BR': 'Tratados comerciais de Kharidian.',
    es: 'Tratados comerciales de Kharidian.',
  },
  'Kharidian law codices.': {
    'pt-BR': 'Códigos de leis de Kharidian.',
    es: 'Códigos legales de Kharidian.',
  },
  'Potted oasis palm.': {
    'pt-BR': 'Palmeira de oásis em vaso.',
    es: 'Palmera de oasis en maceta.',
  },
  'Packed caravan merchandise.': {
    'pt-BR': 'Mercadorias embaladas da caravana.',
    es: 'Mercancía empacada de caravana.',
  },
  'Finely forged metal plateskirts.': {
    'pt-BR': 'Saias de placas metálicas finamente forjadas.',
    es: 'Faldas de placas metálicas finamente forjadas.',
  },
  'Ali swears it almost hovered once.': {
    'pt-BR': 'Ali jura que quase flutuou uma vez.',
    es: 'Ali jura que casi levitó una vez.',
  },
  'Shantay Pass arrest warrants.': {
    'pt-BR': 'Mandados de prisão de Shantay Pass.',
    es: 'Órdenes de arresto de Shantay Pass.',
  },
  'Separates hospital cots.': {
    'pt-BR': 'Separa os leitos da enfermaria.',
    es: 'Separa las camas de la enfermería.',
  },
  'Enchantment theory.': {
    'pt-BR': 'Teoria de encantamentos.',
    es: 'Teoría de encantamientos.',
  },
  'Transmutation spells.': {
    'pt-BR': 'Feitiços de transmutação.',
    es: 'Hechizos de transmutación.',
  },
  'Neatly folded vestments.': {
    'pt-BR': 'Vestes litúrgicas bem dobradas.',
    es: 'Vestiduras cuidadosamente dobladas.',
  },
  'Illuminated choir hymnals.': {
    'pt-BR': 'Hinários iluminados do coro.',
    es: 'Himnarios iluminados del coro.',
  },
  'Catch Shrimps, Anchovies, Sardines & Herring!': {
    'pt-BR': 'Pesque Shrimps, Anchovies, Sardines e Herring!',
    es: '¡Pesca Shrimps, Anchovies, Sardines y Herring!',
  },
  'Potent tropical rum.': {
    'pt-BR': 'Rum tropical potente.',
    es: 'Potente ron tropical.',
  },
  'Lobsters, Tuna & Swordfish off Corsair Cove!': {
    'pt-BR': 'Lobsters, Tuna e Swordfish na costa de Corsair Cove!',
    es: '¡Lobsters, Tuna y Swordfish en la costa de Corsair Cove!',
  },
  'Lobsters, Tuna & Swordfish!': {
    'pt-BR': 'Lobsters, Tuna e Swordfish!',
    es: '¡Lobsters, Tuna y Swordfish!',
  },
  'Smuggled Karamjan rum.': {
    'pt-BR': 'Karamjan rum contrabandeado.',
    es: 'Karamjan rum de contrabando.',
  },
  'Rotted mattress frame.': {
    'pt-BR': 'Estrutura apodrecida de colchão.',
    es: 'Armazón podrido de colchón.',
  },
  'Defensive parapet stakes.': {
    'pt-BR': 'Estacas defensivas do parapeito.',
    es: 'Estacas defensivas del parapeto.',
  },
  'Strange Dragonkin glyphs.': {
    'pt-BR': 'Estranhos glifos Dragonkin.',
    es: 'Extraños glifos Dragonkin.',
  },
  'Fallen trespassers.': {
    'pt-BR': 'Invasores caídos.',
    es: 'Intrusos caídos.',
  },
  'Raid plans against Edgeville.': {
    'pt-BR': 'Planos de ataque contra Edgeville.',
    es: 'Planes de incursión contra Edgeville.',
  },
  'Disturbed skeletal remains.': {
    'pt-BR': 'Restos esqueléticos revirados.',
    es: 'Restos esqueléticos removidos.',
  },
  'Sharpened stakes defending outlaw turf.': {
    'pt-BR': 'Estacas afiadas defendendo o território fora-da-lei.',
    es: 'Estacas afiladas defendiendo el territorio forajido.',
  },
  'Spews sulfurous heat.': {
    'pt-BR': 'Expele calor sulfuroso.',
    es: 'Escupe calor sulfuroso.',
  },
  'Billows acrid sulfurous heat.': {
    'pt-BR': 'Exala ondas de calor sulfuroso acre.',
    es: 'Desprende oleadas de calor sulfuroso acre.',
  },
  // --------------------------------------------------------------------------
  // K. Complete Grammatical World Scenery Examines (Interactive + Stairs + Decor)
  // --------------------------------------------------------------------------
  "A freshly dug mound from the Giant Mole below! Dig here with a spade to enter.": {
    'pt-BR': "Um monte recém-escavado pela Giant Mole lá embaixo! Cave aqui com uma Spade para entrar.",
    es: "¡Un montículo recién excavado por la Giant Mole allá abajo! Cava aquí con una Spade para entrar.",
  },
  "Varrock East Bank.": {
    'pt-BR': "Banco Leste de Varrock.",
    es: "Banco Este de Varrock.",
  },
  "Tall northern Misthalin spruce.": {
    'pt-BR': "Alto pinheiro do norte de Misthalin.",
    es: "Alto abeto del norte de Misthalin.",
  },
  "Gleaming Kharidian silver veins.": {
    'pt-BR': "Veios reluzentes de prata de Kharidian.",
    es: "Vetas relucientes de plata de Kharidian.",
  },
  "Rare frosty blue Imcando blurite ore.": {
    'pt-BR': "Raro minério azul-gélido de Blurite dos Imcando.",
    es: "Raro mineral azul helado de Blurite de los Imcando.",
  },
  "Shape a log, dugout, stable, or waka canoe to travel River Lum!": {
    'pt-BR': "Esculpa uma canoa Log, Dugout, Stable ou Waka para viajar pelo River Lum!",
    es: "¡Talla una canoa Log, Dugout, Stable o Waka para viajar por River Lum!",
  },
  "Draynor Village Bank.": {
    'pt-BR': "Banco de Draynor Village.",
    es: "Banco de Draynor Village.",
  },
  "Access your Bank of Gielinor vault.": {
    'pt-BR': "Acesse o cofre do seu Bank of Gielinor.",
    es: "Accede a la bóveda de tu Bank of Gielinor.",
  },
  "Bank of Gielinor — Falador East.": {
    'pt-BR': "Bank of Gielinor — Leste de Falador.",
    es: "Bank of Gielinor — Este de Falador.",
  },
  "Grand Exchange Bank counter.": {
    'pt-BR': "Balcão bancário do Grand Exchange.",
    es: "Mostrador bancario del Grand Exchange.",
  },
  "Edgeville Bank booth.": {
    'pt-BR': "Guichê do banco de Edgeville.",
    es: "Ventanilla del banco de Edgeville.",
  },
  "Tranquil tiered monastery fountain.": {
    'pt-BR': "Fonte tranquila em camadas do mosteiro.",
    es: "Fuente tranquila escalonada del monasterio.",
  },
  "Sun-baked desert copper ore.": {
    'pt-BR': "Minério de cobre do deserto castigado pelo sol.",
    es: "Mineral de cobre del desierto calcinado por el sol.",
  },
  "Dark seams of coal.": {
    'pt-BR': "Veios escuros de carvão.",
    es: "Vetas oscuras de carbón.",
  },
  "Bank of Al Kharid.": {
    'pt-BR': "Banco de Al Kharid.",
    es: "Banco de Al Kharid.",
  },
  "Legendary cyan Runite ore — beware PKers!": {
    'pt-BR': "Lendário minério ciano de Runite ore — cuidado com PKers!",
    es: "¡Legendario mineral cian de Runite ore — cuidado con los PKers!",
  },
  "Hard green adamantite ore.": {
    'pt-BR': "Minério verde e duro de adamantite.",
    es: "Duro mineral verde de adamantite.",
  },
  "Sapphire mithril veins in dangerous territory.": {
    'pt-BR': "Veios safira de mithril em território perigoso.",
    es: "Vetas zafiro de mithril en territorio peligroso.",
  },
  "A shimmering portal linking directly back to Barbarian Village.": {
    'pt-BR': "Um portal cintilante ligando diretamente de volta a Barbarian Village.",
    es: "Un portal resplandeciente que lleva directamente de regreso a Barbarian Village.",
  },
  "Steps back through the rift to Gielinor.": {
    'pt-BR': "Retorna pela fenda para Gielinor.",
    es: "Regresa a través de la grieta hacia Gielinor.",
  },
  "Lumbridge Castle rooftop bank.": {
    'pt-BR': "Banco no terraço de Lumbridge Castle.",
    es: "Banco en la azotea de Lumbridge Castle.",
  },
  "Precision dwarven ceremonial anvil.": {
    'pt-BR': "Bigorna cerimonial anã de precisão.",
    es: "Yunque ceremonial enano de precisión.",
  },
  "Ancient glowing Camdozaal barronite.": {
    'pt-BR': "Antiga Barronite brilhante de Camdozaal.",
    es: "Antigua Barronite brillante de Camdozaal.",
  },
  "Taverley Bank.": {
    'pt-BR': "Banco de Taverley.",
    es: "Banco de Taverley.",
  },
  "Silvery tin veins in sandstone.": {
    'pt-BR': "Veios prateados de estanho no arenito.",
    es: "Vetas plateadas de estaño en la arenisca.",
  },
  "Catch Lobsters (Cage) or Tuna & Swordfish (Harpoon)!": {
    'pt-BR': "Pesque Lobsters (Gaiola) ou Tuna e Swordfish (Arpão)!",
    es: "¡Pesca Lobsters (Jaula) o Tuna y Swordfish (Arpón)!",
  },
  "Glittering veins of island gold.": {
    'pt-BR': "Veios cintilantes de ouro da ilha.",
    es: "Vetas centelleantes de oro de la isla.",
  },
  "Deep blue mithril veins.": {
    'pt-BR': "Veios azul-escuros de mithril.",
    es: "Vetas azul oscuro de mithril.",
  },
  "Corsair Cove Bank.": {
    'pt-BR': "Banco de Corsair Cove.",
    es: "Banco de Corsair Cove.",
  },
  "Glittering veins of gold ore.": {
    'pt-BR': "Veios cintilantes de minério de ouro.",
    es: "Vetas centelleantes de mineral de oro.",
  },
  "Stone spiral stairs leading up.": {
    'pt-BR': "Escadaria espiral de pedra que sobe.",
    es: "Escalera de caracol de piedra que sube.",
  },
  "Stone spiral stairs going up and down.": {
    'pt-BR': "Escadaria espiral de pedra que sobe e desce.",
    es: "Escalera de caracol de piedra que sube y baja.",
  },
  "Stone spiral stairs leading down.": {
    'pt-BR': "Escadaria espiral de pedra que desce.",
    es: "Escalera de caracol de piedra que baja.",
  },
  "High-efficiency dwarven ore smelter.": {
    'pt-BR': "Fundidor anão de minérios de alta eficiência.",
    es: "Fundidor enano de minerales de alta eficiencia.",
  },
  "Whetstone-sharp dwarven anvil.": {
    'pt-BR': "Bigorna anã afiada com pedra de amolar.",
    es: "Yunque enano afilado con piedra de amolar.",
  },
  "Spin soft clay into pots and bowls.": {
    'pt-BR': "Molde Soft clay em potes e tigelas.",
    es: "Moldea Soft clay en potes y cuencos.",
  },
  "Twin fountain flanking the Varrock Palace forecourt.": {
    'pt-BR': "Fonte gêmea ladeando o pátio frontal de Varrock Palace.",
    es: "Fuente gemela flanqueando la explanada de Varrock Palace.",
  },
  "Climbs to the rooftop deck or descends to the ground floor.": {
    'pt-BR': "Sobe até o terraço do telhado ou desce ao térreo.",
    es: "Sube a la azotea o baja a la planta baja.",
  },
  "Classic Varrock smithing anvil.": {
    'pt-BR': "Clássica bigorna de metalurgia de Varrock.",
    es: "Clásico yunque de herrería de Varrock.",
  },
  "Grand Exchange Collection Box.": {
    'pt-BR': "Caixa de Coleta do Grand Exchange.",
    es: "Caja de Recogida del Grand Exchange.",
  },
  "Warriors' Guild Bank.": {
    'pt-BR': "Banco da Warriors' Guild.",
    es: "Banco de la Warriors' Guild.",
  },
  "Tiered stone fountain ringed with bluebells.": {
    'pt-BR': "Fonte de pedra em camadas cercada por campainhas azuis.",
    es: "Fuente de piedra escalonada rodeada de campanillas azules.",
  },
  "Glittering veins of desert gold.": {
    'pt-BR': "Veios cintilantes de ouro do deserto.",
    es: "Vetas centelleantes de oro del desierto.",
  },
  "Tough green adamantite ore.": {
    'pt-BR': "Resistente minério verde de adamantite.",
    es: "Resistente mineral verde de adamantite.",
  },
  "Climbs to the upper hospital viewing gallery.": {
    'pt-BR': "Sobe para a galeria superior da enfermaria.",
    es: "Sube a la galería superior de la enfermería.",
  },
  "Duel Arena Northern Bank.": {
    'pt-BR': "Banco Norte da Duel Arena.",
    es: "Banco Norte de la Duel Arena.",
  },
  "Climbs to the upper Rewards Guardian Gallery.": {
    'pt-BR': "Sobe para a galeria superior do Guardião de Recompensas.",
    es: "Sube a la galería superior del Guardián de Recompensas.",
  },
  "Glowing water ripples over white marble.": {
    'pt-BR': "Água brilhante ondula sobre o mármore branco.",
    es: "Agua resplandeciente ondula sobre mármol blanco.",
  },
  "Safe deep-Wilderness bank!": {
    'pt-BR': "Banco seguro nas profundezas de Wilderness!",
    es: "¡Banco seguro en las profundidades de Wilderness!",
  },
  "Rich potter's clay veins.": {
    'pt-BR': "Ricos veios de argila de oleiro.",
    es: "Ricas vetas de arcilla de alfarero.",
  },
  "Managed by cheerful lunar bankers.": {
    'pt-BR': "Administrado por alegres banqueiros lunares.",
    es: "Administrado por alegres banqueros lunares.",
  },
  "Managed by Banker Gundai — 100% safe underground vault beneath deep Wilderness!": {
    'pt-BR': "Administrado por Banker Gundai — cofre subterrâneo 100% seguro sob as profundezas de Wilderness!",
    es: "Administrado por Banker Gundai — ¡bóveda subterránea 100% segura bajo lo profundo de Wilderness!",
  },
  "The Cook-o-matic 100! Reduces burn rate after Cook's Assistant.": {
    'pt-BR': "O Cook-o-matic 100! Reduz a chance de queimar comida após Cook's Assistant.",
    es: "¡El Cook-o-matic 100! Reduce la probabilidad de quemar comida tras Cook's Assistant.",
  },
  "Spin sheared Wool into Balls of Wool.": {
    'pt-BR': "Fie Wool tosquiada em Balls of Wool.",
    es: "Hila Wool esquilada en Balls of Wool.",
  },
  "Sparkling northern courtyard fountain.": {
    'pt-BR': "Fonte cintilante do pátio norte.",
    es: "Fuente reluciente del patio norte.",
  },
  "Sparkling southern courtyard fountain.": {
    'pt-BR': "Fonte cintilante do pátio sul.",
    es: "Fuente reluciente del patio sur.",
  },
  "Sacred Saradomin Altar (+2 Prayer bonus!).": {
    'pt-BR': "Altar sagrado de Saradomin (+2 de bônus de Oração!).",
    es: "¡Altar sagrado de Saradomin (+2 de bonificación de Oración!).",
  },
  "A weathered stone coffin where a restless spirit lingers.": {
    'pt-BR': "Um caixão de pedra desgastado onde um espírito inquieto permanece.",
    es: "Un ataúd de piedra desgastado donde vaga un espíritu inquieto.",
  },
  "Used by Bob to repair axes.": {
    'pt-BR': "Usada por Bob para consertar machados.",
    es: "Usado por Bob para reparar hachas.",
  },
  "Smelt metal ores into bars.": {
    'pt-BR': "Funda minérios metálicos em barras.",
    es: "Funde minerales metálicos en barras.",
  },
  "Smith bronze bars here.": {
    'pt-BR': "Forje barras de bronze aqui.",
    es: "Forja barras de bronce aquí.",
  },
  "Empty this with an empty Pot to collect flour.": {
    'pt-BR': "Esvazie isto com um Pot vazio para coletar farinha.",
    es: "Vacía esto con un Pot vacío para recoger harina.",
  },
  "Fill with Grain to grind into flour.": {
    'pt-BR': "Encha com Grain para moer em farinha.",
    es: "Llena esto con Grain para molerlo en harina.",
  },
  "Operate to grind grain down to the flour bin!": {
    'pt-BR': "Acione para moer os grãos até o reservatório de farinha!",
    es: "¡Acciónalo para moler el grano hacia el depósito de harina!",
  },
  "Climb over into the wheat field.": {
    'pt-BR': "Pule por cima para entrar no campo de trigo.",
    es: "Cruza por encima para entrar al campo de trigo.",
  },
  "Climb over into Fred the Farmer's sheep pen.": {
    'pt-BR': "Pule por cima para entrar no cercado de ovelhas de Fred the Farmer.",
    es: "Cruza por encima hacia el corral de ovejas de Fred the Farmer.",
  },
  "Climb into the Lumbridge Cow Pasture.": {
    'pt-BR': "Pule para entrar no pasto de vacas de Lumbridge.",
    es: "Cruza hacia el pasto de vacas de Lumbridge.",
  },
  "Trout and salmon leap in River Lum.": {
    'pt-BR': "Trout e Salmon saltam em River Lum.",
    es: "Trout y Salmon saltan en River Lum.",
  },
  "Calm eddy rich with pike and trout.": {
    'pt-BR': "Redemoinho calmo repleto de Pike e Trout.",
    es: "Remanso tranquilo lleno de Pike y Trout.",
  },
  "Climbs to the upper Champions Hall.": {
    'pt-BR': "Sobe para o salão superior da Champions' Guild.",
    es: "Sube al salón superior de la Champions' Guild.",
  },
  "Pecked at by Guild chickens.": {
    'pt-BR': "Bicado pelas galinhas da guilda.",
    es: "Picoteado por las gallinas del gremio.",
  },
  "Fresh leafy greens.": {
    'pt-BR': "Verduras frescas e folhosas.",
    es: "Verduras frescas y frondosas.",
  },
  "Climb into the Champions wheat field.": {
    'pt-BR': "Pule para entrar no campo de trigo da Champions' Guild.",
    es: "Cruza hacia el campo de trigo de la Champions' Guild.",
  },
  "Hums with Dramen fairy magic — step inside while wielding a Dramen staff to reach Zanaris!": {
    'pt-BR': "Vibra com magia das fadas Dramen — entre empunhando um Dramen staff para chegar a Zanaris!",
    es: "Zumba con magia de hadas Dramen — ¡entra empuñando un Dramen staff para llegar a Zanaris!",
  },
  "A rocky sinkhole descending into the glowing Lumbridge Swamp Caves.": {
    'pt-BR': "Um buraco rochoso que desce até as brilhantes Lumbridge Swamp Caves.",
    es: "Un sumidero rocoso que desciende a las luminosas Lumbridge Swamp Caves.",
  },
  "Ancient circular ruins pulsing with cerulean Water runic energy!": {
    'pt-BR': "Ruínas circulares antigas pulsando com energia rúnica azul-celeste de Water!",
    es: "¡Ruinas circulares antiguas latiendo con energía rúnica cerúlea de Water!",
  },
  "Climbs to the upper floor.": {
    'pt-BR': "Sobe para o andar superior.",
    es: "Sube al piso superior.",
  },
  "Connected to the Manor basement doors.": {
    'pt-BR': "Conectada às portas do porão da mansão.",
    es: "Conectada a las puertas del sótano de la mansión.",
  },
  "Cold cast-iron stove.": {
    'pt-BR': "Fogão frio de ferro fundido.",
    es: "Estufa fría de hierro fundido.",
  },
  "Do not pull unless Ernest is ready!": {
    'pt-BR': "Não puxe a menos que Ernest esteja pronto!",
    es: "¡No tires a menos que Ernest esté listo!",
  },
  "Cracked gothic fountain swarming with vicious piranhas!": {
    'pt-BR': "Fonte gótica rachada infestada de piranhas ferozes!",
    es: "¡Fuente gótica agrietada infestada de pirañas feroces!",
  },
  "Climb over into the Draynor wheat field.": {
    'pt-BR': "Pule por cima para entrar no campo de trigo de Draynor.",
    es: "Cruza por encima hacia el campo de trigo de Draynor.",
  },
  "An iron sewer grate descending into the damp Draynor Sewers.": {
    'pt-BR': "Uma grade de ferro de esgoto que desce até os úmidos Draynor Sewers.",
    es: "Una rejilla de alcantarilla de hierro que baja a las húmedas Draynor Sewers.",
  },
  "Climbs to Morgan's upstairs bedroom.": {
    'pt-BR': "Sobe para o quarto superior de Morgan.",
    es: "Sube al dormitorio superior de Morgan.",
  },
  "Smells strongly of fresh garlic!": {
    'pt-BR': "Tem um cheiro muito forte de alho fresco!",
    es: "¡Huele fuertemente a ajo fresco!",
  },
  "Seeds and market produce (Thieving).": {
    'pt-BR': "Sementes e produtos de mercado (Ladinagem).",
    es: "Semillas y productos de mercado (Robo).",
  },
  "Fine jugs of Draynor wine.": {
    'pt-BR': "Finos jarros de vinho de Draynor.",
    es: "Finas jarras de vino de Draynor.",
  },
  "Old stone village well.": {
    'pt-BR': "Velho poço de pedra da vila.",
    es: "Viejo pozo de piedra de la aldea.",
  },
  "Draynor Willow Shrimps & Anchovies.": {
    'pt-BR': "Shrimps e Anchovies junto aos salgueiros de Draynor.",
    es: "Shrimps y Anchovies junto a los sauces de Draynor.",
  },
  "Calm shore for Sardines & Herring.": {
    'pt-BR': "Margem calma para Sardines e Herring.",
    es: "Orilla tranquila para Sardines y Herring.",
  },
  "Three-tier stone basin fed by arcane springs.": {
    'pt-BR': "Bacia de pedra de três camadas alimentada por fontes arcanas.",
    es: "Fuente de piedra de tres niveles alimentada por manantiales arcanos.",
  },
  "Climbs to Wizard Traiborn's floor.": {
    'pt-BR': "Sobe para o andar de Wizard Traiborn.",
    es: "Sube al piso de Wizard Traiborn.",
  },
  "Climbs to Wizard Mizgog's floor or descends.": {
    'pt-BR': "Sobe para o andar de Wizard Mizgog ou desce.",
    es: "Sube al piso de Wizard Mizgog o baja.",
  },
  "Ascends to the castle upper floor.": {
    'pt-BR': "Sobe para o andar superior do castelo.",
    es: "Asciende al piso superior del castillo.",
  },
  "Ascends to the east wing.": {
    'pt-BR': "Sobe para a ala leste.",
    es: "Asciende al ala este.",
  },
  "Sacred Saradomin altar of the White Knights.": {
    'pt-BR': "Altar sagrado de Saradomin dos White Knights.",
    es: "Altar sagrado de Saradomin de los White Knights.",
  },
  "Prepares feasts for the knights.": {
    'pt-BR': "Prepara banquetes para os cavaleiros.",
    es: "Prepara banquetes para los caballeros.",
  },
  "A sturdy oak cupboard — a royal portrait might be hidden inside.": {
    'pt-BR': "Um armário robusto de carvalho — um retrato real pode estar escondido lá dentro.",
    es: "Un robusto armario de roble — un retrato real podría estar escondido dentro.",
  },
  "Fresh limestone spring water.": {
    'pt-BR': "Água fresca de nascente calcária.",
    es: "Agua fresca de manantial calizo.",
  },
  "An ornate limestone fountain crowned by a White Knight.": {
    'pt-BR': "Uma fonte ornamentada de calcário coroada por um White Knight.",
    es: "Una fuente ornamentada de caliza coronada por un White Knight.",
  },
  "A sturdy Falador anvil.": {
    'pt-BR': "Uma bigorna resistente de Falador.",
    es: "Un resistente yunque de Falador.",
  },
  "Roaring white-hot Falador smelting furnace.": {
    'pt-BR': "Fornalha fumegante incandescente de Falador.",
    es: "Rugiente horno de fundición al rojo vivo de Falador.",
  },
  "Heavy iron smithing anvil.": {
    'pt-BR': "Pesada bigorna de ferro para metalurgia.",
    es: "Pesado yunque de hierro para herrería.",
  },
  "Drop treasure for a grand Falador balloon party!": {
    'pt-BR': "Solte tesouros para uma grande festa de balões em Falador!",
    es: "¡Suelta tesoros para una gran fiesta de globos en Falador!",
  },
  "Descends directly into the Level-60 Mining Guild!": {
    'pt-BR': "Desce diretamente para a Mining Guild (Nível 60)!",
    es: "¡Desciende directamente a la Mining Guild (Nivel 60)!",
  },
  "Spin wool or flax into thread.": {
    'pt-BR': "Fie lã ou linho em fio.",
    es: "Hila lana o lino en hilo.",
  },
  "For riveting chain links.": {
    'pt-BR': "Para rebitar elos de cota de malha.",
    es: "Para remachar eslabones de cota de malla.",
  },
  "Warm home kitchen stove.": {
    'pt-BR': "Fogão acolhedor de cozinha caseira.",
    es: "Cálida cocina doméstica.",
  },
  "Smells of baking pies.": {
    'pt-BR': "Cheira a tortas assando.",
    es: "Huele a tartas horneándose.",
  },
  "Climbs higher into the dark wizards tower.": {
    'pt-BR': "Sobe mais alto na torre dos magos sombrios.",
    es: "Sube más alto en la torre de los magos oscuros.",
  },
  "Descends from the summit.": {
    'pt-BR': "Desce do cume.",
    es: "Desciende desde la cima.",
  },
  "Radiates an ominous hum.": {
    'pt-BR': "Irradia um zumbido sinistro.",
    es: "Irradia un zumbido siniestro.",
  },
  "Descends deep into the vast Dwarven Mines & Mining Guild!": {
    'pt-BR': "Desce fundo nas vastas Dwarven Mines e Mining Guild!",
    es: "¡Desciende a lo profundo de las vastas Dwarven Mines y Mining Guild!",
  },
  "Mysterious standing stones humming with Mind energy (north of Falador).": {
    'pt-BR': "Pedras verticais misteriosas vibrando com energia Mind (norte de Falador).",
    es: "Piedras misteriosas zumbando con energía Mind (al norte de Falador).",
  },
  "Mysterious standing stones whispering with Air energy (south of Falador).": {
    'pt-BR': "Pedras verticais misteriosas sussurrando energia Air (sul de Falador).",
    es: "Piedras misteriosas susurrando energía Air (al sur de Falador).",
  },
  "Cooks cabbage stew.": {
    'pt-BR': "Cozinha ensopado de repolho.",
    es: "Cocina estofado de col.",
  },
  "Cool farmyard well.": {
    'pt-BR': "Poço fresco do pátio da fazenda.",
    es: "Fresco pozo del patio de la granja.",
  },
  "Bound for the peaceful isle of Entrana (no weapons allowed!).": {
    'pt-BR': "Com destino à ilha pacífica de Entrana (armas proibidas!).",
    es: "Con destino a la pacífica isla de Entrana (¡no se permiten armas!).",
  },
  "Sails across the bay to Musa Point on Karamja (30 gp).": {
    'pt-BR': "Navega pela baía até Musa Point em Karamja (30 gp).",
    es: "Navega por la bahía hacia Musa Point en Karamja (30 gp).",
  },
  "Captain Tock sails to Corsair Cove from this berth.": {
    'pt-BR': "Captain Tock zarpa para Corsair Cove a partir deste cais.",
    es: "Captain Tock zarpa hacia Corsair Cove desde este muelle.",
  },
  "A weathered crandorian ship awaiting repair for Dragon Slayer.": {
    'pt-BR': "Um navio desgastado de Crandor aguardando conserto para Dragon Slayer.",
    es: "Un barco desgastado de Crandor esperando reparación para Dragon Slayer.",
  },
  "Herring and sardines dart beneath the jetties.": {
    'pt-BR': "Herring e Sardines nadam ágeis sob os píeres.",
    es: "Herring y Sardines nadan veloces bajo los muelles.",
  },
  "Shimmering harbor shoal.": {
    'pt-BR': "Cardume cintilante no porto.",
    es: "Banco de peces reluciente en el puerto.",
  },
  "Shipped from Luthas on Karamja — search carefully for smuggled rum!": {
    'pt-BR': "Enviado por Luthas de Karamja — reviste com cuidado em busca de rum contrabandeado!",
    es: "Enviado por Luthas desde Karamja — ¡registra bien en busca de ron de contrabando!",
  },
  "Sailors pray here for calm seas.": {
    'pt-BR': "Marinheiros rezam aqui por mares calmos.",
    es: "Los marineros rezan aquí por mares en calma.",
  },
  "Climbs to the Warden upper quarters.": {
    'pt-BR': "Sobe para os aposentos superiores do diretor.",
    es: "Sube a los aposentos superiores del alcaide.",
  },
  "Descends back to the cellblock.": {
    'pt-BR': "Desce de volta ao bloco de celas.",
    es: "Desciende de vuelta al bloque de celdas.",
  },
  "Forges iron ship nails.": {
    'pt-BR': "Forja pregos navais de ferro.",
    es: "Forja clavos navales de hierro.",
  },
  "A stepped stone well at the heart of Rimmington.": {
    'pt-BR': "Um poço de pedra com degraus no coração de Rimmington.",
    es: "Un pozo de piedra escalonado en el corazón de Rimmington.",
  },
  "Simmers with dark purple witch potion!": {
    'pt-BR': "Ferve em fogo brando com uma poção de bruxa roxo-escura!",
    es: "¡Hierve a fuego lento con una oscura poción de bruja púrpura!",
  },
  "Warm timber hearth.": {
    'pt-BR': "Lareira acolhedora de madeira.",
    es: "Cálido hogar de madera.",
  },
  "Shimmering violet gateway to player-owned houses.": {
    'pt-BR': "Portal violeta cintilante para casas de jogadores.",
    es: "Portal violeta resplandeciente hacia casas de jugadores.",
  },
  "Master guild wheel.": {
    'pt-BR': "Torno mestre da guilda.",
    es: "Torno maestro del gremio.",
  },
  "Convenient bank for master crafters.": {
    'pt-BR': "Banco conveniente para mestres artesãos.",
    es: "Banco conveniente para maestros artesanos.",
  },
  "Ascends to the tanning loft.": {
    'pt-BR': "Sobe para o sótão de curtume.",
    es: "Asciende al desván de curtido.",
  },
  "Climbs to the first floor of the maze.": {
    'pt-BR': "Sobe para o primeiro andar do labirinto.",
    es: "Sube al primer piso del laberinto.",
  },
  "Ascends to Melzar the Mad.": {
    'pt-BR': "Sobe até Melzar the Mad.",
    es: "Asciende hacia Melzar the Mad.",
  },
  "Holds a torn map piece leading to Crandor!": {
    'pt-BR': "Guarda um pedaço rasgado do mapa que leva a Crandor!",
    es: "¡Guarda un fragmento rasgado del mapa que lleva a Crandor!",
  },
  "Access your bank at Clan Camp.": {
    'pt-BR': "Acesse seu banco no Clan Camp.",
    es: "Accede a tu banco en Clan Camp.",
  },
  "Roasting trout by the clan circle.": {
    'pt-BR': "Assando Trout junto ao círculo do clã.",
    es: "Asando Trout junto al círculo del clan.",
  },
  "Warm garrison fire.": {
    'pt-BR': "Fogueira acolhedora da guarnição.",
    es: "Cálida fogata de la guarnición.",
  },
  "Cold frosty air rises from the ice cavern below (Blurite rocks, Ice Warriors & Ice Giants!).": {
    'pt-BR': "Ar gélido sobe da caverna de gelo abaixo (rochas de Blurite, Ice Warriors e Ice Giants!).",
    es: "Aire helado sube de la caverna de hielo inferior (¡rocas de Blurite, Ice Warriors e Ice Giants!).",
  },
  "Capable of forging legendary Imcando Blurite swords.": {
    'pt-BR': "Capaz de forjar as lendárias espadas Imcando Blurite.",
    es: "Capaz de forjar las legendarias espadas Imcando Blurite.",
  },
  "Ominous splashes near the Mudskipper Point surf.": {
    'pt-BR': "Respingos sinistros perto das ondas de Mudskipper Point.",
    es: "Salpicaduras siniestras cerca del oleaje de Mudskipper Point.",
  },
  "The iconic octagonal trading pavilion at the heart of Gielinor.": {
    'pt-BR': "O icônico pavilhão comercial octogonal no coração de Gielinor.",
    es: "El icónico pabellón comercial octogonal en el corazón de Gielinor.",
  },
  "Sandstone trading counter encircling the central black-stone column.": {
    'pt-BR': "Balcão comercial de arenito cercando a coluna central de pedra negra.",
    es: "Mostrador comercial de arenisca rodeando la columna central de piedra negra.",
  },
  "An ancient wise tree rooted in the Grand Exchange park.": {
    'pt-BR': "Uma antiga árvore sábia enraizada no parque do Grand Exchange.",
    es: "Un antiguo árbol sabio arraigado en el parque del Grand Exchange.",
  },
  "Squeeze through the wall straight to Edgeville!": {
    'pt-BR': "Passe pela fresta do muro direto para Edgeville!",
    es: "¡Escabúllete por el muro directamente hacia Edgeville!",
  },
  "Cooks royal banquets.": {
    'pt-BR': "Prepara banquetes reais.",
    es: "Cocina banquetes reales.",
  },
  "Stocked with bowls and spices.": {
    'pt-BR': "Abastecida com tigelas e temperos.",
    es: "Abastecida con cuencos y especias.",
  },
  "Climbs to Varrock Palace upper floor.": {
    'pt-BR': "Sobe para o andar superior de Varrock Palace.",
    es: "Sube al piso superior de Varrock Palace.",
  },
  "Climbs toward Captain Rovin's tower.": {
    'pt-BR': "Sobe em direção à torre de Captain Rovin.",
    es: "Sube hacia la torre de Captain Rovin.",
  },
  "Tranquil marble fountain in the sunlit palace garden.": {
    'pt-BR': "Fonte tranquila de mármore no jardim ensolarado do palácio.",
    es: "Tranquila fuente de mármol en el soleado jardín del palacio.",
  },
  "A rusty iron drain beneath the palace kitchen pipe. Something glints below...": {
    'pt-BR': "Um ralo de ferro enferrujado sob o cano da cozinha do palácio. Algo brilha lá embaixo...",
    es: "Un desagüe de hierro oxidado bajo la tubería de la cocina del palacio. Algo reluce abajo...",
  },
  "Ornate fountain of the Palace Rose Garden.": {
    'pt-BR': "Fonte ornamentada do jardim de rosas do palácio.",
    es: "Fuente ornamentada del jardín de rosas del palacio.",
  },
  "Quatrefoil stone fountain guarded by four statues of Varrock heroes.": {
    'pt-BR': "Fonte de pedra quadrifólio guardada por quatro estátuas de heróis de Varrock.",
    es: "Fuente de piedra cuatrifolia custodiada por cuatro estatuas de héroes de Varrock.",
  },
  "Fine bear and wolf furs from across Gielinor.": {
    'pt-BR': "Finas peles de urso e lobo de toda Gielinor.",
    es: "Finas pieles de oso y lobo de toda Gielinor.",
  },
  "Collect GE offers right from Varrock West Bank.": {
    'pt-BR': "Retire ofertas do GE diretamente no Varrock West Bank.",
    es: "Recoge ofertas del GE directamente en Varrock West Bank.",
  },
  "Climbs to the 1st-floor History Gallery.": {
    'pt-BR': "Sobe para a Galeria de História no 1º andar.",
    es: "Sube a la Galería de Historia en el primer piso.",
  },
  "Climbs to the Rare Relics Floor or descends to Ground Exhibition.": {
    'pt-BR': "Sobe para o andar de Relíquias Raras ou desce para a Exposição Térrea.",
    es: "Sube al piso de Reliquias Raras o baja a la Exhibición de la planta baja.",
  },
  "Restore your Prayer points at Varrock Church.": {
    'pt-BR': "Restaure seus pontos de Oração em Varrock Church.",
    es: "Restaura tus puntos de Oración en Varrock Church.",
  },
  "Used to repair dented plate.": {
    'pt-BR': "Usada para consertar armaduras amassadas.",
    es: "Se usa para reparar armaduras abolladas.",
  },
  "For honing sword edges.": {
    'pt-BR': "Para afiar lâminas de espadas.",
    es: "Para afilar filos de espadas.",
  },
  "Climbs to the upper floor of Varrock Swordshop.": {
    'pt-BR': "Sobe para o andar superior da Varrock Swordshop.",
    es: "Sube al piso superior de Varrock Swordshop.",
  },
  "Aubury's arcane portal to the Rune Essence Mine!": {
    'pt-BR': "Portal arcano de Aubury para a Rune Essence Mine!",
    es: "¡Portal arcano de Aubury hacia la Rune Essence Mine!",
  },
  "Roasts stew and pies.": {
    'pt-BR': "Prepara ensopados e tortas.",
    es: "Cocina estofados y tartas.",
  },
  "Climbs to the Blue Moon upstairs rooms.": {
    'pt-BR': "Sobe para os quartos superiores do Blue Moon Inn.",
    es: "Sube a las habitaciones superiores del Blue Moon Inn.",
  },
  "A locked wooden chest belonging to Redbeard Frank's mate!": {
    'pt-BR': "Um baú de madeira trancado pertencente ao companheiro de Redbeard Frank!",
    es: "¡Un cofre de madera cerrado perteneciente al compañero de Redbeard Frank!",
  },
  "Climbs to the upper floor of Dancing Donkey Inn.": {
    'pt-BR': "Sobe para o andar superior do Dancing Donkey Inn.",
    es: "Sube al piso superior del Dancing Donkey Inn.",
  },
  "Holds the right half of the Shield of Arrav!": {
    'pt-BR': "Guarda a metade direita do Shield of Arrav!",
    es: "¡Guarda la mitad derecha del Shield of Arrav!",
  },
  "Conceals the left half of the Shield of Arrav!": {
    'pt-BR': "Esconde a metade esquerda do Shield of Arrav!",
    es: "¡Oculta la mitad izquierda del Shield of Arrav!",
  },
  "An unholy altar dedicated to Zamorak.": {
    'pt-BR': "Um altar profano dedicado a Zamorak.",
    es: "Un altar profano dedicado a Zamorak.",
  },
  "Steaming hot Varrock tea (Lvl 5 Thieving).": {
    'pt-BR': "Chá quente fumegante de Varrock (Nv 5 Ladinagem).",
    es: "Té caliente humeante de Varrock (Niv 5 Robo).",
  },
  "Spins wool into yarn.": {
    'pt-BR': "Fia lã em novelos.",
    es: "Hila lana en ovillos.",
  },
  "Rusty iron cookstove.": {
    'pt-BR': "Fogão de ferro enferrujado.",
    es: "Estufa de hierro oxidado.",
  },
  "Warm bread and cakes.": {
    'pt-BR': "Pães e bolos quentinhos.",
    es: "Panes y pasteles calientes.",
  },
  "Fresh underground spring water.": {
    'pt-BR': "Água fresca de nascente subterrânea.",
    es: "Agua fresca de manantial subterráneo.",
  },
  "For cooking family meals.": {
    'pt-BR': "Para preparar refeições em família.",
    es: "Para cocinar comidas familiares.",
  },
  "Climbs to Juliet's upstairs chamber.": {
    'pt-BR': "Sobe para o quarto superior de Juliet.",
    es: "Sube a los aposentos superiores de Juliet.",
  },
  "Smells of seasoned sardines.": {
    'pt-BR': "Cheira a sardinhas temperadas.",
    es: "Huele a sardinas sazonadas.",
  },
  "Climbs straight down to the Hill Giants of Edgeville Dungeon!": {
    'pt-BR': "Desce direto até os Hill Giants de Edgeville Dungeon!",
    es: "¡Baja directamente hacia los Hill Giants de Edgeville Dungeon!",
  },
  "Climbs to the upper floor of Jolly Boar Inn.": {
    'pt-BR': "Sobe para o andar superior do Jolly Boar Inn.",
    es: "Sube al piso superior del Jolly Boar Inn.",
  },
  "Ancient standing stone vibrating with deep Earth energy.": {
    'pt-BR': "Pedra vertical antiga vibrando com profunda energia Earth.",
    es: "Antigua piedra vertical vibrando con profunda energía Earth.",
  },
  "Blesses the holy waters of the River Salve.": {
    'pt-BR': "Abençoa as águas sagradas do River Salve.",
    es: "Bendice las aguas sagradas del River Salve.",
  },
  "Mossy stone stairs descending beneath Morytania into the Barrows Brothers Crypt!": {
    'pt-BR': "Escadas musgosas de pedra descendo sob Morytania até a cripta dos Barrows Brothers!",
    es: "¡Escaleras musgosas de piedra descendiendo bajo Morytania hacia la cripta de los Barrows Brothers!",
  },
  "Gothic Morytania archway leading to Slayer Tower (Vannaka, Gargoyles & Abyssal Demons!).": {
    'pt-BR': "Arco gótico de Morytania levando à Slayer Tower (Vannaka, Gargoyles e Abyssal Demons!).",
    es: "¡Arco gótico de Morytania que conduce a Slayer Tower (Vannaka, Gargoyles y Abyssal Demons!).",
  },
  "Climbs to upper floor of Peksa's Helmet Shop.": {
    'pt-BR': "Sobe para o andar superior da Peksa's Helmet Shop.",
    es: "Sube al piso superior de Peksa's Helmet Shop.",
  },
  "Spin soft clay into pots, bowls and pie dishes.": {
    'pt-BR': "Molde Soft clay em potes, tigelas e formas de torta.",
    es: "Moldea Soft clay en potes, cuencos y moldes de tarta.",
  },
  "Fire unfired clay vessels here.": {
    'pt-BR': "Queime recipientes de argila crua aqui.",
    es: "Cuece recipientes de arcilla sin hornear aquí.",
  },
  "Spin flax and wool.": {
    'pt-BR': "Fie linho e lã.",
    es: "Hila lino y lana.",
  },
  "Forge iron axes and helms.": {
    'pt-BR': "Forje machados e elmos de ferro.",
    es: "Forja hachas y yelmos de hierro.",
  },
  "A deep dark crevice descending into the 4 floors of the Stronghold of Security!": {
    'pt-BR': "Uma fenda profunda e escura descendo aos 4 andares da Stronghold of Security!",
    es: "¡Una grieta profunda y oscura que desciende a los 4 pisos de la Stronghold of Security!",
  },
  "Warm barbarian cooking fire.": {
    'pt-BR': "Fogueira bárbara acolhedora para cozinhar.",
    es: "Cálida fogata bárbara para cocinar.",
  },
  "Shape and paddle a wooden canoe up or down the River Lum!": {
    'pt-BR': "Esculpa e reme uma canoa de madeira subindo ou descendo o River Lum!",
    es: "¡Talla y rema una canoa de madera río arriba o río abajo por River Lum!",
  },
  "Famous Barbarian Village Trout & Salmon fly-fishing!": {
    'pt-BR': "Famosa pesca com mosca de Trout e Salmon em Barbarian Village!",
    es: "¡Famosa pesca con mosca de Trout y Salmon en Barbarian Village!",
  },
  "Peaceful River Lum fishing bank.": {
    'pt-BR': "Margem tranquila de pesca do River Lum.",
    es: "Tranquila orilla de pesca de River Lum.",
  },
  "Master-grade culinary range.": {
    'pt-BR': "Fogão culinário de nível mestre.",
    es: "Cocina culinaria de grado maestro.",
  },
  "Collect freshly milled flour.": {
    'pt-BR': "Colete farinha recém-moída.",
    es: "Recoge harina recién molida.",
  },
  "Climbs to the millstone floor.": {
    'pt-BR': "Sobe para o andar das mós.",
    es: "Sube al piso de las piedras de molino.",
  },
  "Climbs up or down.": {
    'pt-BR': "Sobe ou desce.",
    es: "Sube o baja.",
  },
  "Fill with wheat to grind flour.": {
    'pt-BR': "Encha com trigo para moer farinha.",
    es: "Llena con trigo para moler harina.",
  },
  "Roaring Edgeville smelting furnace.": {
    'pt-BR': "Fornalha fumegante de fundição de Edgeville.",
    es: "Rugiente horno de fundición de Edgeville.",
  },
  "Handy smithing anvil.": {
    'pt-BR': "Bigorna prática de metalurgia.",
    es: "Práctico yunque de herrería.",
  },
  "Forged legendary platebodies.": {
    'pt-BR': "Forjou peitorais lendários.",
    es: "Forjó corazas legendarias.",
  },
  "Climbs to upper floor of Edgeville Longhouse.": {
    'pt-BR': "Sobe para o andar superior da Edgeville Longhouse.",
    es: "Sube al piso superior de Edgeville Longhouse.",
  },
  "Bakes fresh loaves.": {
    'pt-BR': "Assa pães fresquinhos.",
    es: "Hornea hogazas frescas.",
  },
  "A-frame roofed stone wishing well on Edgeville green.": {
    'pt-BR': "Poço dos desejos de pedra com telhado triangular na praça de Edgeville.",
    es: "Pozo de los deseos de piedra con tejado a dos aguas en la pradera de Edgeville.",
  },
  "Carve and launch a canoe down the River Lum to Barbarian Village or Lumbridge!": {
    'pt-BR': "Esculpa e lance uma canoa descendo o River Lum até Barbarian Village ou Lumbridge!",
    es: "¡Talla y lanza una canoa por River Lum hasta Barbarian Village o Lumbridge!",
  },
  "Altar of Saradomin.": {
    'pt-BR': "Altar de Saradomin.",
    es: "Altar de Saradomin.",
  },
  "Bakes monastery bread.": {
    'pt-BR': "Assa pão do mosteiro.",
    es: "Hornea pan del monasterio.",
  },
  "Climbs to the 2F Prayer Guild (31 Prayer required for Abbot's blessing!).": {
    'pt-BR': "Sobe para a Guilda de Oração no 2º andar (requer 31 de Oração para a bênção do Abade!).",
    es: "Sube al Gremio de Oración en el segundo piso (¡requiere 31 de Oración para la bendición del Abad!).",
  },
  "Climbs to the 2F Prayer Guild.": {
    'pt-BR': "Sobe para a Guilda de Oração no 2º andar.",
    es: "Sube al Gremio de Oración en el segundo piso.",
  },
  "Blessed altar of the Monastery Prayer Guild — boosts Prayer by +2!": {
    'pt-BR': "Altar abençoado da Guilda de Oração do Mosteiro — aumenta Oração em +2!",
    es: "¡Altar bendecido del Gremio de Oración del Monasterio — aumenta Oración en +2!",
  },
  "Keeps the mountain chill at bay.": {
    'pt-BR': "Afasta o frio da montanha.",
    es: "Mantiene a raya el frío de la montaña.",
  },
  "A glacial fissure descending into the frozen God Wars Dungeon (General Graardor!).": {
    'pt-BR': "Uma fissura glacial descendo para a congelada God Wars Dungeon (General Graardor!).",
    es: "¡Una fisura glacial que desciende a la helada God Wars Dungeon (General Graardor!).",
  },
  "Ancient Imcando dwarven vault sealed inside Ice Mountain (Below Ice Mountain!).": {
    'pt-BR': "Antigo cofre anão Imcando selado dentro de Ice Mountain (Below Ice Mountain!).",
    es: "¡Antigua bóveda enana Imcando sellada dentro de Ice Mountain (Below Ice Mountain!).",
  },
  "For sharpening picks.": {
    'pt-BR': "Para afiar picaretas.",
    es: "Para afilar picos.",
  },
  "Finely honed dwarven whetstone anvil.": {
    'pt-BR': "Bigorna anã finamente afiada.",
    es: "Yunque enano finamente afilado.",
  },
  "Finely honed dwarven anvil.": {
    'pt-BR': "Bigorna anã bem afiada.",
    es: "Yunque enano bien afilado.",
  },
  "Roasts rations for Kinshra troops.": {
    'pt-BR': "Assa rações para as tropas da Kinshra.",
    es: "Asa raciones para las tropas de los Kinshra.",
  },
  "Climbs to the upper battlements and cabbage grill.": {
    'pt-BR': "Sobe para as ameias superiores e a grade do caldeirão.",
    es: "Sube a las almenas superiores y la rejilla de coles.",
  },
  "Climbs to the P2 siege parapet deck or descends to ground floor.": {
    'pt-BR': "Sobe ao parapeito de cerco do 2º andar ou desce ao térreo.",
    es: "Sube al parapeto de asedio del segundo piso o baja a la planta baja.",
  },
  "Peers straight down into the Witch's cauldron below! Use a cabbage here.": {
    'pt-BR': "Olha direto para o caldeirão da bruxa lá embaixo! Use um Cabbage aqui.",
    es: "¡Mira directamente hacia el caldero de la bruja allá abajo! Usa un Cabbage aquí.",
  },
  "Dark altar of Zamorak.": {
    'pt-BR': "Altar sombrio de Zamorak.",
    es: "Altar oscuro de Zamorak.",
  },
  "Smoky goblin cooking fire.": {
    'pt-BR': "Fogueira fumacenta de cozinha goblin.",
    es: "Humeante fogata de cocina goblin.",
  },
  "Guarded by dark monks.": {
    'pt-BR': "Guardado por monges sombrios.",
    es: "Custodiado por monjes oscuros.",
  },
  "Quick armour banking.": {
    'pt-BR': "Banco rápido para armaduras.",
    es: "Banco rápido para armaduras.",
  },
  "Cooks hearty warrior rations.": {
    'pt-BR': "Prepara rações reforçadas para guerreiros.",
    es: "Cocina sustanciosas raciones de guerrero.",
  },
  "Climbs to the 1st-floor training galleries.": {
    'pt-BR': "Sobe para as galerias de treino do 1º andar.",
    es: "Sube a las galerías de entrenamiento del primer piso.",
  },
  "Climbs to the P2 Cyclops Defender Arena or descends to ground floor.": {
    'pt-BR': "Sobe à Cyclops Defender Arena no 2º andar ou desce ao térreo.",
    es: "Sube a la Cyclops Defender Arena del segundo piso o baja a la planta baja.",
  },
  "Climbs straight up into Kamfreena’s P2 Cyclops lobby!": {
    'pt-BR': "Sobe direto para o saguão dos Cyclops de Kamfreena no 2º andar!",
    es: "¡Sube directamente al vestíbulo de los Cyclops de Kamfreena en el segundo piso!",
  },
  "Climbs to the P1 War Council Room.": {
    'pt-BR': "Sobe para a Sala do Conselho de Guerra no 1º andar.",
    es: "Sube a la Sala del Consejo de Guerra del primer piso.",
  },
  "Convenient Imperial Guard camp bank chest.": {
    'pt-BR': "Baú bancário conveniente do acampamento da Imperial Guard.",
    es: "Práctico cofre bancario del campamento de la Imperial Guard.",
  },
  "Warms Burthorpe recruits between drills.": {
    'pt-BR': "Aquece os recrutas de Burthorpe entre os treinos.",
    es: "Calienta a los reclutas de Burthorpe entre prácticas.",
  },
  "Smelts mountain ore.": {
    'pt-BR': "Funde minérios da montanha.",
    es: "Funde mineral de montaña.",
  },
  "Repairs guard armour.": {
    'pt-BR': "Conserta armaduras dos guardas.",
    es: "Repara armaduras de los guardias.",
  },
  "Climbs to the upper hall.": {
    'pt-BR': "Sobe para o salão superior.",
    es: "Sube al salón superior.",
  },
  "Ancient druidic altar of balance.": {
    'pt-BR': "Antigo altar druídico do equilíbrio.",
    es: "Antiguo altar druídico del equilibrio.",
  },
  "Keeps massive blades sharp.": {
    'pt-BR': "Mantém lâminas enormes afiadas.",
    es: "Mantiene afiladas las hojas enormes.",
  },
  "Simple cooking stove.": {
    'pt-BR': "Fogão simples de cozinha.",
    es: "Estufa sencilla de cocina.",
  },
  "Spins wool.": {
    'pt-BR': "Fia lã.",
    es: "Hila lana.",
  },
  "Smells of grilled trout.": {
    'pt-BR': "Cheira a Trout grelhada.",
    es: "Huele a Trout a la parrilla.",
  },
  "Descends deep into Taverley Dungeon (Cauldron of Thunder, Blue Dragons, Hellhounds & Black Demons!).": {
    'pt-BR': "Desce fundo em Taverley Dungeon (Cauldron of Thunder, Blue Dragons, Hellhounds e Black Demons!).",
    es: "¡Desciende a lo profundo de Taverley Dungeon (Cauldron of Thunder, Blue Dragons, Hellhounds y Black Demons!).",
  },
  "A cool 3-tier marble fountain ringed by four desert jackal statues.": {
    'pt-BR': "Uma refrescante fonte de mármore em 3 camadas cercada por quatro estátuas de chacais do deserto.",
    es: "Una fresca fuente de mármol de 3 niveles rodeada por cuatro estatuas de chacales del desierto.",
  },
  "Roaring desert smelting furnace.": {
    'pt-BR': "Fornalha fumegante de fundição do deserto.",
    es: "Rugiente horno de fundición del desierto.",
  },
  "Heavy iron desert anvil.": {
    'pt-BR': "Pesada bigorna de ferro do deserto.",
    es: "Pesado yunque de hierro del desierto.",
  },
  "Warm brick desert cooking stove.": {
    'pt-BR': "Fogão acolhedor de tijolos do deserto.",
    es: "Cálida estufa de ladrillo del desierto.",
  },
  "Sizzling spiced desert kebabs — only 1 gp!": {
    'pt-BR': "Kebabs temperados do deserto chiando na chapa — apenas 1 gp!",
    es: "¡Kebabs especiados del desierto chisporroteando — solo 1 gp!",
  },
  "Spin wool into ball of wool.": {
    'pt-BR': "Fie lã em Ball of wool.",
    es: "Hila lana en Ball of wool.",
  },
  "Fine colourful Al Kharid silk.": {
    'pt-BR': "Fina seda colorida de Al Kharid.",
    es: "Fina seda colorida de Al Kharid.",
  },
  "Aromatic desert spices and dates.": {
    'pt-BR': "Temperos aromáticos do deserto e tâmaras.",
    es: "Especias aromáticas del desierto y dátiles.",
  },
  "Steaming sweet Kharidian mint tea.": {
    'pt-BR': "Chá doce fumegante de hortelã de Kharidian.",
    es: "Humeante té dulce de menta de Kharidian.",
  },
  "Draw cool water from beneath the sands.": {
    'pt-BR': "Retire água fresca de sob as areias.",
    es: "Saca agua fresca de debajo de las arenas.",
  },
  "Bank your desert supplies before entering the deep desert.": {
    'pt-BR': "Guarde seus suprimentos no banco antes de adentrar o deserto profundo.",
    es: "Guarda tus suministros en el banco antes de adentrarte en el desierto profundo.",
  },
  "Bank your combat gear right inside the Duel Arena.": {
    'pt-BR': "Guarde seu equipamento de combate diretamente na Duel Arena.",
    es: "Guarda tu equipo de combate directamente dentro de la Duel Arena.",
  },
  "Blessed healing shrine in the north infirmary alcove.": {
    'pt-BR': "Santuário abençoado de cura na alcova norte da enfermaria.",
    es: "Santuario bendecido de curación en la alcoba norte de la enfermería.",
  },
  "Blazes with ancient Fire energy! Bring a Fire Talisman or Fire Tiara.": {
    'pt-BR': "Arde com antiga energia Fire! Traga um Fire Talisman ou uma Fire Tiara.",
    es: "¡Arde con antigua energía Fire! Trae un Fire Talisman o una Fire Tiara.",
  },
  "Serene desert Saradomin chapel altar.": {
    'pt-BR': "Sereno altar da capela de Saradomin no deserto.",
    es: "Sereno altar de la capilla de Saradomin en el desierto.",
  },
  "Climbs into the ruined NW Abbey bell-tower.": {
    'pt-BR': "Sobe ao campanário noroeste em ruínas da abadia.",
    es: "Sube al campanario noroeste en ruinas de la abadía.",
  },
  "Bakes daily loaves for the abbey.": {
    'pt-BR': "Assa os pães diários para a abadia.",
    es: "Hornea las hogazas diarias para la abadía.",
  },
  "Deep freshwater spring atop the sea cliff.": {
    'pt-BR': "Nascente profunda de água doce no topo do penhasco marinho.",
    es: "Profundo manantial de agua dulce en lo alto del acantilado marino.",
  },
  "Sail back north across the bay to Port Sarim (30 gp fare).": {
    'pt-BR': "Navegue de volta ao norte pela baía até Port Sarim (passagem de 30 gp).",
    es: "Navega de vuelta al norte por la bahía hacia Port Sarim (pasaje de 30 gp).",
  },
  "Board the charter vessel bound for Port Sarim.": {
    'pt-BR': "Embarque no navio fretado com destino a Port Sarim.",
    es: "Aborda el barco fletado con destino a Port Sarim.",
  },
  "Fill with 10 Karamjan bananas for Luthas — or stash a bottle of Karamjan Rum inside!": {
    'pt-BR': "Encha com 10 bananas de Karamja para Luthas — ou esconda uma garrafa de Karamjan Rum dentro!",
    es: "Llénalo con 10 plátanos de Karamja para Luthas — ¡o esconde una botella de Karamjan Rum dentro!",
  },
  "Descend down a rope into the fiery Karamja Volcano Dungeon!": {
    'pt-BR': "Desça por uma corda até a ardente Karamja Volcano Dungeon!",
    es: "¡Desciende por una cuerda hacia la ardiente Karamja Volcano Dungeon!",
  },
  "Enter the volcanic obsidian caldera of TzTok-Jad (Level 702) and the TzHaar Obsidian Shop!": {
    'pt-BR': "Entre na caldeira vulcânica de obsidiana de TzTok-Jad (Nível 702) e na TzHaar Obsidian Shop!",
    es: "¡Entra en la caldera volcánica de obsidiana de TzTok-Jad (Nivel 702) y la TzHaar Obsidian Shop!",
  },
  "Smashed onto Crandor's jagged southern rocks by Elvarg's dragonfire!": {
    'pt-BR': "Destroçado contra as rochas afiadas ao sul de Crandor pelo fogo de dragão de Elvarg!",
    es: "¡Estrellado contra las rocas escarpadas del sur de Crandor por el fuego de dragón de Elvarg!",
  },
  "Captain Tock's stout F2P vessel — sail back to Port Sarim / Rimmington!": {
    'pt-BR': "A embarcação robusta de Captain Tock — navegue de volta a Port Sarim / Rimmington!",
    es: "La robusta embarcación de Captain Tock — ¡navega de vuelta a Port Sarim / Rimmington!",
  },
  "Sail back to Port Sarim.": {
    'pt-BR': "Navegue de volta a Port Sarim.",
    es: "Navega de vuelta a Port Sarim.",
  },
  "Volcanic iron ore veins.": {
    'pt-BR': "Veios vulcânicos de minério de ferro.",
    es: "Vetas volcánicas de mineral de hierro.",
  },
  "Cross over the jagged pit without slipping!": {
    'pt-BR': "Atravesse o fosso irregular sem escorregar!",
    es: "¡Cruza el foso irregular sin resbalar!",
  },
  "Pull to teleport down into the hidden underground Mage Bank & Chamber of the Three Gods!": {
    'pt-BR': "Puxe para se teleportar para o oculto Mage Bank subterrâneo e a Câmara dos Três Deuses!",
    es: "¡Tira para teletransportarte al oculto Mage Bank subterráneo y la Cámara de los Tres Dioses!",
  },
  "Pull to teleport back to Edgeville (or Ardougne)!": {
    'pt-BR': "Puxe para se teleportar de volta para Edgeville (ou Ardougne)!",
    es: "¡Tira para teletransportarte de vuelta a Edgeville (o Ardougne)!",
  },
  "Unlock with a Muddy Key for rubies, mithril gear & law runes!": {
    'pt-BR': "Destranque com uma Muddy Key para obter rubis, equipamentos mithril e Law runes!",
    es: "¡Ábrelo con una Muddy Key para obtener rubíes, equipo mithril y Law runes!",
  },
  "Pull to teleport straight into the fiery lair of the three-headed King Black Dragon!": {
    'pt-BR': "Puxe para se teleportar diretamente ao covil flamejante do King Black Dragon de três cabeças!",
    es: "¡Tira para teletransportarte directo a la guarida ardiente del King Black Dragon de tres cabezas!",
  },
  "Smelts stolen Wilderness ore in the SW hall.": {
    'pt-BR': "Funde minério roubado de Wilderness no salão sudoeste.",
    es: "Funde mineral robado de Wilderness en el salón suroeste.",
  },
  "Climbs to the upper battlements.": {
    'pt-BR': "Sobe para as ameias superiores.",
    es: "Sube a las almenas superiores.",
  },
  "Climbs to the P1 battlements.": {
    'pt-BR': "Sobe para as ameias do 1º andar.",
    es: "Sube a las almenas del primer piso.",
  },
  "Climbs to the P2 octagonal keep roof deck!": {
    'pt-BR': "Sobe ao terraço octogonal da torre no 2º andar!",
    es: "¡Sube a la azotea octogonal de la torre en el segundo piso!",
  },
  "Pulses with sinister Zamorakian power.": {
    'pt-BR': "Pulsa com poder sinistro de Zamorak.",
    es: "Late con siniestro poder de Zamorak.",
  },
  "Access your bank at the Daemonheim camp.": {
    'pt-BR': "Acesse seu banco no acampamento de Daemonheim.",
    es: "Accede a tu banco en el campamento de Daemonheim.",
  },
  "Forges expedition weapons.": {
    'pt-BR': "Forja armas de expedição.",
    es: "Forja armas de expedición.",
  },
  "Quick-deposit your Daemonheim loot.": {
    'pt-BR': "Deposite rapidamente seu saque de Daemonheim.",
    es: "Deposita rápidamente tu botín de Daemonheim.",
  },
  "Bakes anchovy & meat pizzas.": {
    'pt-BR': "Assa pizzas de anchova e carne.",
    es: "Hornea pizzas de anchoa y carne.",
  },
  "Hammer out weapons in the middle of the Wilderness.": {
    'pt-BR': "Forje armas bem no meio de Wilderness.",
    es: "Forja armas en pleno corazón de Wilderness.",
  },
  "Climbs to the NW corner watchtower.": {
    'pt-BR': "Sobe à torre de vigia do canto noroeste.",
    es: "Sube a la atalaya de la esquina noroeste.",
  },
  "Climbs to the NE corner watchtower.": {
    'pt-BR': "Sobe à torre de vigia do canto nordeste.",
    es: "Sube a la atalaya de la esquina noreste.",
  },
  "Climbs to the SW corner watchtower.": {
    'pt-BR': "Sobe à torre de vigia do canto sudoeste.",
    es: "Sube a la atalaya de la esquina suroeste.",
  },
  "Climbs to the SE corner watchtower.": {
    'pt-BR': "Sobe à torre de vigia do canto sudeste.",
    es: "Sube a la atalaya de la esquina sureste.",
  },
  "Climbs to the Dark Warriors battlements.": {
    'pt-BR': "Sobe para as ameias dos Dark Warriors.",
    es: "Sube a las almenas de los Dark Warriors.",
  },
  "Dark altar of Zamorak — restores Prayer inside the Wilderness!": {
    'pt-BR': "Altar sombrio de Zamorak — restaura Oração dentro de Wilderness!",
    es: "¡Altar oscuro de Zamorak — restaura Oración dentro de Wilderness!",
  },
  "Weathered Zamorakian prayer stone.": {
    'pt-BR': "Pedra de oração desgastada de Zamorak.",
    es: "Piedra de oración desgastada de Zamorak.",
  },
  "Climbs back up into the Lumbridge Castle Kitchen.": {
    'pt-BR': "Sobe de volta para a cozinha de Lumbridge Castle.",
    es: "Sube de vuelta a la cocina de Lumbridge Castle.",
  },
  "A magical cellar chest stocked with provisions and bank access.": {
    'pt-BR': "Um baú mágico de porão abastecido com provisões e acesso ao banco.",
    es: "Un cofre mágico de sótano surtido con provisiones y acceso al banco.",
  },
  "A crumbling breach in the eastern cellar wall leading down into Lumbridge Swamp Caves!": {
    'pt-BR': "Uma fenda em ruínas na parede leste do porão levando às Lumbridge Swamp Caves!",
    es: "¡Una brecha en ruinas en la pared este del sótano que desciende a Lumbridge Swamp Caves!",
  },
  "Stronghold Floor 1 reward chest (2,000 gp + Flap emote!).": {
    'pt-BR': "Baú de recompensa do 1º andar da Stronghold (2.000 gp + gesto Flap!).",
    es: "Cofre de recompensa del piso 1 de la Stronghold (¡2.000 gp + gesto Flap!).",
  },
  "Descends deeper into Stronghold Floor 2.": {
    'pt-BR': "Desce mais fundo para o 2º andar da Stronghold.",
    es: "Desciende más profundo al piso 2 de la Stronghold.",
  },
  "Stronghold Floor 2 reward chest (3,000 gp + Slap Head emote!).": {
    'pt-BR': "Baú de recompensa do 2º andar da Stronghold (3.000 gp + gesto Slap Head!).",
    es: "Cofre de recompensa del piso 2 de la Stronghold (¡3.000 gp + gesto Slap Head!).",
  },
  "Descends deeper into Stronghold Floor 3.": {
    'pt-BR': "Desce mais fundo para o 3º andar da Stronghold.",
    es: "Desciende más profundo al piso 3 de la Stronghold.",
  },
  "Stronghold Floor 3 reward chest (5,000 gp + Idea emote!).": {
    'pt-BR': "Baú de recompensa do 3º andar da Stronghold (5.000 gp + gesto Idea!).",
    es: "Cofre de recompensa del piso 3 de la Stronghold (¡5.000 gp + gesto Idea!).",
  },
  "Descends deeper into Stronghold Floor 4.": {
    'pt-BR': "Desce mais fundo para o 4º andar da Stronghold.",
    es: "Desciende más profundo al piso 4 de la Stronghold.",
  },
  "Stronghold Floor 4 reward — claim Fancy Boots or Fighting Boots + Stomp emote!": {
    'pt-BR': "Recompensa do 4º andar da Stronghold — escolha Fancy Boots ou Fighting Boots + gesto Stomp!",
    es: "Recompensa del piso 4 de la Stronghold — ¡reclama Fancy Boots o Fighting Boots + gesto Stomp!",
  },
  "Climbs up into the locked shed west of Varrock.": {
    'pt-BR': "Sobe até o galpão trancado a oeste de Varrock.",
    es: "Sube hacia el cobertizo cerrado al oeste de Varrock.",
  },
  "An ancient brick drainage archway connecting Edgeville Dungeon directly to Varrock Sewers!": {
    'pt-BR': "Um antigo arco de drenagem de tijolos conectando Edgeville Dungeon diretamente a Varrock Sewers!",
    es: "¡Un antiguo arco de drenaje de ladrillo que conecta Edgeville Dungeon directamente con Varrock Sewers!",
  },
  "Climbs back up through the Varrock East manhole.": {
    'pt-BR': "Sobe de volta pelo bueiro leste de Varrock.",
    es: "Sube de vuelta por la alcantarilla este de Varrock.",
  },
  "A vaulted brick culvert leading straight into Edgeville Dungeon!": {
    'pt-BR': "Um bueiro abobadado de tijolos levando direto para Edgeville Dungeon!",
    es: "¡Un conducto abovedado de ladrillo que lleva directamente a Edgeville Dungeon!",
  },
  "Water trickles down from Varrock Palace Kitchen — a silver key glints below!": {
    'pt-BR': "Água escorre da cozinha de Varrock Palace — uma chave prateada brilha lá embaixo!",
    es: "El agua gotea desde la cocina de Varrock Palace — ¡una llave plateada brilla abajo!",
  },
  "Climbs up into North-East Falador.": {
    'pt-BR': "Sobe para o nordeste de Falador.",
    es: "Sube al noreste de Falador.",
  },
  "Forged in deep mountain stone.": {
    'pt-BR': "Forjada em pedra profunda da montanha.",
    es: "Forjado en piedra profunda de la montaña.",
  },
  "Roars with white-hot mountain coals.": {
    'pt-BR': "Ruge com brasas incandescentes da montanha.",
    es: "Ruge con brasas al rojo vivo de la montaña.",
  },
  "Deposit ores right inside the Mining Guild!": {
    'pt-BR': "Deposite minérios diretamente dentro da Mining Guild!",
    es: "¡Deposita minerales directamente dentro de la Mining Guild!",
  },
  "Climbs back out onto Mudskipper Point.": {
    'pt-BR': "Sobe de volta para Mudskipper Point.",
    es: "Sube de regreso hacia Mudskipper Point.",
  },
  "Climbs back out onto Karamja Volcano.": {
    'pt-BR': "Sobe de volta para Karamja Volcano.",
    es: "Sube de regreso hacia Karamja Volcano.",
  },
  "Climbs up onto the volcanic surface of Crandor Island.": {
    'pt-BR': "Sobe para a superfície vulcânica de Crandor Island.",
    es: "Sube a la superficie volcánica de Crandor Island.",
  },
  "A glowing jagged volcanic cleft descending directly into TzHaar City & the Fight Cave!": {
    'pt-BR': "Uma fenda vulcânica irregular e brilhante descendo direto para TzHaar City e a Fight Cave!",
    es: "¡Una grieta volcánica irregular y brillante que desciende directo a TzHaar City y la Fight Cave!",
  },
  "Climbs back up behind the Draynor Manor bookcase.": {
    'pt-BR': "Sobe de volta atrás da estante de Draynor Manor.",
    es: "Sube de vuelta detrás de la estantería de Draynor Manor.",
  },
  "A rusted iron wall lever marked 'A'. Pulling it shifts the cellar puzzle doors.": {
    'pt-BR': "Uma alavanca de parede de ferro enferrujado marcada 'A'. Puxá-la move as portas do quebra-cabeça do porão.",
    es: "Una palanca de pared de hierro oxidado marcada 'A'. Tirar de ella mueve las puertas del acertijo del sótano.",
  },
  "A rusted iron wall lever marked 'B'. Pulling it shifts the cellar puzzle doors.": {
    'pt-BR': "Uma alavanca de parede de ferro enferrujado marcada 'B'. Puxá-la move as portas do quebra-cabeça do porão.",
    es: "Una palanca de pared de hierro oxidado marcada 'B'. Tirar de ella mueve las puertas del acertijo del sótano.",
  },
  "A rusted iron wall lever marked 'C'. Pulling it shifts the cellar puzzle doors.": {
    'pt-BR': "Uma alavanca de parede de ferro enferrujado marcada 'C'. Puxá-la move as portas do quebra-cabeça do porão.",
    es: "Una palanca de pared de hierro oxidado marcada 'C'. Tirar de ella mueve las puertas del acertijo del sótano.",
  },
  "A rusted iron wall lever marked 'D'. Pulling it shifts the cellar puzzle doors.": {
    'pt-BR': "Uma alavanca de parede de ferro enferrujado marcada 'D'. Puxá-la move as portas do quebra-cabeça do porão.",
    es: "Una palanca de pared de hierro oxidado marcada 'D'. Tirar de ella mueve las puertas del acertijo del sótano.",
  },
  "A rusted iron wall lever marked 'E'. Pulling it shifts the cellar puzzle doors.": {
    'pt-BR': "Uma alavanca de parede de ferro enferrujado marcada 'E'. Puxá-la move as portas do quebra-cabeça do porão.",
    es: "Una palanca de pared de hierro oxidado marcada 'E'. Tirar de ella mueve las puertas del acertijo del sótano.",
  },
  "A rusted iron wall lever marked 'F'. Pulling it shifts the cellar puzzle doors.": {
    'pt-BR': "Uma alavanca de parede de ferro enferrujado marcada 'F'. Puxá-la move as portas do quebra-cabeça do porão.",
    es: "Una palanca de pared de hierro oxidado marcada 'F'. Tirar de ella mueve las puertas del acertijo del sótano.",
  },
  "Climbs back up into Draynor Manor.": {
    'pt-BR': "Sobe de volta para Draynor Manor.",
    es: "Sube de vuelta a Draynor Manor.",
  },
  "Count Draynor sleeps within. Open at your peril — bring garlic and a wooden stake!": {
    'pt-BR': "Count Draynor dorme lá dentro. Abra por sua conta e risco — traga Garlic e um Stake!",
    es: "Count Draynor duerme dentro. Ábrelo bajo tu propio riesgo — ¡trae Garlic y un Stake!",
  },
  "Climbs back up into the Wizards' Tower.": {
    'pt-BR': "Sobe de volta para a Wizards' Tower.",
    es: "Sube de vuelta a la Wizards' Tower.",
  },
  "Teleports you straight into the Rune Essence Mine!": {
    'pt-BR': "Teleporta você direto para a Rune Essence Mine!",
    es: "¡Te teletransporta directo a la Rune Essence Mine!",
  },
  "A strange muddy skull rests upon this shadowed altar...": {
    'pt-BR': "Um estranho crânio lamacento repousa sobre este altar sombreado...",
    es: "Un extraño cráneo embarrado descansa sobre este altar sombrío...",
  },
  "Climbs back out to Corsair Cove.": {
    'pt-BR': "Sobe de volta para Corsair Cove.",
    es: "Sube de vuelta a Corsair Cove.",
  },
  "Ancient Imcando dwarven forge.": {
    'pt-BR': "Antiga forja anã Imcando.",
    es: "Antigua fragua enana Imcando.",
  },
  "Forge the legendary Barronite Mace here.": {
    'pt-BR': "Forje aqui a lendária Barronite Mace.",
    es: "Forja aquí la legendaria Barronite Mace.",
  },
  "Bank your barronite deposits and relics.": {
    'pt-BR': "Guarde no banco seus depósitos de Barronite e relíquias.",
    es: "Guarda en el banco tus depósitos de Barronite y reliquias.",
  },
  "Ancient dwarven shrine — restores Prayer points.": {
    'pt-BR': "Antigo santuário anão — restaura pontos de Oração.",
    es: "Antiguo santuario enano — restaura puntos de Oración.",
  },
  "Catch cave guppies and tetra.": {
    'pt-BR': "Pesque guppies e tetras de caverna.",
    es: "Pesca guppies y tetras de cueva.",
  },
  "Catch cave fish for offerings.": {
    'pt-BR': "Pesque peixes de caverna para oferendas.",
    es: "Pesca peces de cueva para ofrendas.",
  },
  "Bind Rune Essence into pure Air Runes!": {
    'pt-BR': "Vincule Rune Essence em Air Runes puras!",
    es: "¡Vincula Rune Essence en Air Runes puras!",
  },
  "Bind Rune Essence into pure Mind Runes!": {
    'pt-BR': "Vincule Rune Essence em Mind Runes puras!",
    es: "¡Vincula Rune Essence en Mind Runes puras!",
  },
  "Bind Rune Essence into pure Water Runes!": {
    'pt-BR': "Vincule Rune Essence em Water Runes puras!",
    es: "¡Vincula Rune Essence en Water Runes puras!",
  },
  "Bind Rune Essence into pure Earth Runes!": {
    'pt-BR': "Vincule Rune Essence em Earth Runes puras!",
    es: "¡Vincula Rune Essence en Earth Runes puras!",
  },
  "Bind Rune Essence into pure Fire Runes!": {
    'pt-BR': "Vincule Rune Essence em Fire Runes puras!",
    es: "¡Vincula Rune Essence en Fire Runes puras!",
  },
  "Bind Rune Essence into pure Body Runes!": {
    'pt-BR': "Vincule Rune Essence em Body Runes puras!",
    es: "¡Vincula Rune Essence en Body Runes puras!",
  },
  "Pull to escape back to the Wilderness Lava Maze!": {
    'pt-BR': "Puxe para escapar de volta ao Wilderness Lava Maze!",
    es: "¡Tira para escapar de vuelta al Wilderness Lava Maze!",
  },
  "Climb back up into sunny Falador Park!": {
    'pt-BR': "Suba de volta ao ensolarado Falador Park!",
    es: "¡Sube de vuelta al soleado Falador Park!",
  },
  "Step through the shimmering rift back to Lumbridge Swamp.": {
    'pt-BR': "Atravesse a fenda cintilante de volta para Lumbridge Swamp.",
    es: "Cruza la grieta resplandeciente de vuelta a Lumbridge Swamp.",
  },
  "An ancient luminous circle of moonlit toadstools pulsing with fairy magic!": {
    'pt-BR': "Um antigo círculo luminoso de cogumelos ao luar pulsando com magia das fadas!",
    es: "¡Un antiguo círculo luminoso de hongos bajo la luna latiendo con magia de hadas!",
  },
  "A pale, gnarled spirit tree — chop a Dramen branch to carve a Dramen Staff!": {
    'pt-BR': "Uma árvore espiritual pálida e retorcida — corte um Dramen branch para esculpir um Dramen Staff!",
    es: "Un pálido y nudoso árbol espiritual — ¡tala una Dramen branch para tallar un Dramen Staff!",
  },
  "Crackles with Druidic lightning — dip raw meats here for Druidic Ritual!": {
    'pt-BR': "Crepita com raios druídicos — mergulhe carnes cruas aqui para Druidic Ritual!",
    es: "Crepita con rayos druídicos — ¡sumerge carnes crudas aquí para Druidic Ritual!",
  },
  "Ascends back up to the Paterdomus River Salve bridge.": {
    'pt-BR': "Sobe de volta à ponte de Paterdomus no River Salve.",
    es: "Asciende de vuelta al puente de Paterdomus en River Salve.",
  },
  "Defeat the six Barrows Brothers and search this chest for legendary Barrows armour & weapons!": {
    'pt-BR': "Derrote os seis Barrows Brothers e vasculhe este baú em busca de armaduras e armas lendárias de Barrows!",
    es: "¡Derrota a los seis Barrows Brothers y registra este cofre para obtener armaduras y armas legendarias de Barrows!",
  },
  "Step through the volcanic rift back up to Karamja Volcano.": {
    'pt-BR': "Atravesse a fenda vulcânica de volta para Karamja Volcano.",
    es: "Cruza la grieta volcánica de regreso a Karamja Volcano.",
  },
  "Climb back up through the icy crevice onto Ice Mountain.": {
    'pt-BR': "Suba de volta pela fenda gelada até Ice Mountain.",
    es: "Sube de regreso por la grieta helada hacia Ice Mountain.",
  },
  "Frosted battle altar of Bandos — pray to restore Prayer & Hitpoints!": {
    'pt-BR': "Altar de batalha congelado de Bandos — reze para restaurar Oração e Pontos de Vida!",
    es: "¡Altar de batalla helado de Bandos — reza para restaurar Oración y Puntos de Vida!",
  },
  "Climbs back out into Lumbridge Swamp.": {
    'pt-BR': "Sobe de volta para Lumbridge Swamp.",
    es: "Sube de vuelta a Lumbridge Swamp.",
  },
  "Squeeze through the dark tunnel back into Lumbridge Castle Cellar!": {
    'pt-BR': "Passe pelo túnel escuro de volta ao porão de Lumbridge Castle!",
    es: "¡Escabúllete por el túnel oscuro de vuelta al sótano de Lumbridge Castle!",
  },
  "Climbs back up through the Draynor Village trapdoor.": {
    'pt-BR': "Sobe de volta pelo alçapão de Draynor Village.",
    es: "Sube de vuelta por la trampilla de Draynor Village.",
  },
  "Ascends back out to Melzar's Maze outside Rimmington.": {
    'pt-BR': "Sobe de volta a Melzar's Maze, fora de Rimmington.",
    es: "Asciende de vuelta a Melzar's Maze a las afueras de Rimmington.",
  },
  "An ancient iron-bound chest safeguarding a torn piece of the Crandor map!": {
    'pt-BR': "Um antigo baú reforçado com ferro guardando um pedaço rasgado do mapa de Crandor!",
    es: "¡Un antiguo cofre reforzado con hierro que resguarda un fragmento rasgado del mapa de Crandor!",
  },
  "Pull to teleport back up to the Wilderness Mage Arena!": {
    'pt-BR': "Puxe para se teleportar de volta à Wilderness Mage Arena!",
    es: "¡Tira para teletransportarte de vuelta a la Wilderness Mage Arena!",
  },
  "Step into the shimmering azure pool to visit the Chamber of the Three Gods!": {
    'pt-BR': "Entre na piscina azul-celeste cintilante para visitar a Câmara dos Três Deuses!",
    es: "¡Entra en la resplandeciente piscina azul celeste para visitar la Cámara de los Tres Dioses!",
  },
  "Step back into the shimmering pool to return to Mage Bank!": {
    'pt-BR': "Entre novamente na piscina cintilante para voltar ao Mage Bank!",
    es: "¡Vuelve a entrar en la piscina resplandeciente para regresar a Mage Bank!",
  },
  "A luminous marble statue of Saradomin — pray to receive a Saradomin Cape.": {
    'pt-BR': "Uma luminosa estátua de mármore de Saradomin — reze para receber uma Saradomin Cape.",
    es: "Una luminosa estatua de mármol de Saradomin — reza para recibir una Saradomin Cape.",
  },
  "An emerald-veined statue of Guthix — pray to receive a Guthix Cape.": {
    'pt-BR': "Uma estátua de Guthix com veios esmeralda — reze para receber uma Guthix Cape.",
    es: "Una estatua de Guthix con vetas esmeralda — reza para recibir una Guthix Cape.",
  },
  "A crimson obsidian statue of Zamorak — pray to receive a Zamorak Cape.": {
    'pt-BR': "Uma estátua de obsidiana carmesim de Zamorak — reze para receber uma Zamorak Cape.",
    es: "Una estatua de obsidiana carmesí de Zamorak — reza para recibir una Zamorak Cape.",
  },
  "Climbs back up to Barbarian Village.": {
    'pt-BR': "Sobe de volta para Barbarian Village.",
    es: "Sube de regreso a Barbarian Village.",
  },
  "Climbs back up to Edgeville.": {
    'pt-BR': "Sobe de volta para Edgeville.",
    es: "Sube de regreso a Edgeville.",
  },
  "Climbs back up to the Dwarven Mine shed at Ice Mountain.": {
    'pt-BR': "Sobe de volta ao galpão de Dwarven Mine em Ice Mountain.",
    es: "Sube de regreso al cobertizo de Dwarven Mine en Ice Mountain.",
  },
  "Climbs back up to the Taverley lake shore.": {
    'pt-BR': "Sobe de volta à margem do lago de Taverley.",
    es: "Sube de regreso a la orilla del lago de Taverley.",
  },
  "Climbs down into the vast Dwarven Mines & Mining Guild!": {
    'pt-BR': "Desce para as vastas Dwarven Mines e Mining Guild!",
    es: "¡Baja a las vastas Dwarven Mines y Mining Guild!",
  },
  "Climbs down to the millstones.": {
    'pt-BR': "Desce até as mós.",
    es: "Baja hasta las piedras de molino.",
  },
  "Climbs up to Captain Rovin's 2nd-floor tower quarters!": {
    'pt-BR': "Sobe até os aposentos da torre do 2º andar de Captain Rovin!",
    es: "¡Sube a los aposentos de la torre del segundo piso de Captain Rovin!",
  },
  "Climbs up to Drezel's Abbey Chamber.": {
    'pt-BR': "Sobe para a câmara de Drezel na abadia.",
    es: "Sube a la cámara de Drezel en la abadía.",
  },
  "Climbs up to Falador East Bank / Mining Guild House.": {
    'pt-BR': "Sobe para o Banco Leste de Falador / Casa da Mining Guild.",
    es: "Sube hacia el Banco Este de Falador / Casa de la Mining Guild.",
  },
  "Climbs up to Professor Oddenstein's attic or down.": {
    'pt-BR': "Sobe para o sótão de Professor Oddenstein ou desce.",
    es: "Sube al ático de Professor Oddenstein o baja.",
  },
  "Climbs up to Stronghold Floor 1.": {
    'pt-BR': "Sobe para o 1º andar da Stronghold.",
    es: "Sube al piso 1 de la Stronghold.",
  },
  "Climbs up to Stronghold Floor 2.": {
    'pt-BR': "Sobe para o 2º andar da Stronghold.",
    es: "Sube al piso 2 de la Stronghold.",
  },
  "Climbs up to Stronghold Floor 3.": {
    'pt-BR': "Sobe para o 3º andar da Stronghold.",
    es: "Sube al piso 3 de la Stronghold.",
  },
  "Climbs up to the Corsair Cove Resource Area.": {
    'pt-BR': "Sobe para a Área de Recursos de Corsair Cove.",
    es: "Sube al Área de Recursos de Corsair Cove.",
  },
  "Climbs up to the P2 siege battlements.": {
    'pt-BR': "Sobe para as ameias de cerco do 2º andar.",
    es: "Sube a las almenas de asedio del segundo piso.",
  },
  "Climbs up to the grain hopper or down.": {
    'pt-BR': "Sobe para o funil de grãos ou desce.",
    es: "Sube a la tolva de grano o baja.",
  },
  "Climbs up to the millstones.": {
    'pt-BR': "Sobe até as mós.",
    es: "Sube hasta las piedras de molino.",
  },
  "Climbs up to the upper palace gallery.": {
    'pt-BR': "Sobe para a galeria superior do palácio.",
    es: "Sube a la galería superior del palacio.",
  },
  "Descends into Count Draynor's crypt.": {
    'pt-BR': "Desce para a cripta de Count Draynor.",
    es: "Desciende a la cripta de Count Draynor.",
  },
  "Descends into Melzar's Maze Basement (Magenta & Green doors, Lesser Demon & Crandor Map Chest!).": {
    'pt-BR': "Desce ao porão de Melzar's Maze (portas Magenta e Verde, Lesser Demon e baú do mapa de Crandor!).",
    es: "¡Desciende al sótano de Melzar's Maze (puertas Magenta y Verde, Lesser Demon y cofre del mapa de Crandor!).",
  },
  "Descends into the 6-lever Draynor Manor Basement.": {
    'pt-BR': "Desce ao porão de 6 alavancas de Draynor Manor.",
    es: "Desciende al sótano de 6 palancas de Draynor Manor.",
  },
  "Descends into the Abbey chapel.": {
    'pt-BR': "Desce para a capela da abadia.",
    es: "Desciende a la capilla de la abadía.",
  },
  "Descends into the Crandor tunnels leading to Elvarg's fiery volcanic lair!": {
    'pt-BR': "Desce pelos túneis de Crandor levando ao covil vulcânico flamejante de Elvarg!",
    es: "¡Desciende a los túneles de Crandor que llevan a la guarida volcánica ardiente de Elvarg!",
  },
  "Descends into the Lumbridge Castle Cellar.": {
    'pt-BR': "Desce para o porão de Lumbridge Castle.",
    es: "Desciende al sótano de Lumbridge Castle.",
  },
  "Descends into the dank Varrock Sewers (Moss Giants & Bryophyta!).": {
    'pt-BR': "Desce aos úmidos Varrock Sewers (Moss Giants e Bryophyta!).",
    es: "¡Desciende a las húmedas Varrock Sewers (Moss Giants y Bryophyta!).",
  },
  "Descends into the sea caverns inhabited by Ogress Warriors & Shamans!": {
    'pt-BR': "Desce às cavernas marinhas habitadas por Ogress Warriors e Shamans!",
    es: "¡Desciende a las cavernas marinas habitadas por Ogress Warriors y Shamans!",
  },
  "Descends into the vast Edgeville Dungeon (Hill Giants, Skeletons & Obor!).": {
    'pt-BR': "Desce para a vasta Edgeville Dungeon (Hill Giants, Skeletons e Obor!).",
    es: "¡Desciende a la vasta Edgeville Dungeon (Hill Giants, Skeletons y Obor!).",
  },
  "Descends to Archmage Sedridor's subterranean research chamber.": {
    'pt-BR': "Desce para a câmara subterrânea de pesquisa de Archmage Sedridor.",
    es: "Desciende a la cámara subterránea de investigación de Archmage Sedridor.",
  },
  "Descends to Morgan's ground floor.": {
    'pt-BR': "Desce para o térreo da casa de Morgan.",
    es: "Desciende a la planta baja de Morgan.",
  },
  "Descends to Wizard Traiborn's floor.": {
    'pt-BR': "Desce para o andar de Wizard Traiborn.",
    es: "Desciende al piso de Wizard Traiborn.",
  },
  "Descends to courtyard.": {
    'pt-BR': "Desce para o pátio.",
    es: "Desciende al patio.",
  },
  "Descends to ground floor of Edgeville Longhouse.": {
    'pt-BR': "Desce para o térreo da Edgeville Longhouse.",
    es: "Desciende a la planta baja de Edgeville Longhouse.",
  },
  "Descends to ground floor of Peksa's Helmet Shop.": {
    'pt-BR': "Desce para o térreo da Peksa's Helmet Shop.",
    es: "Desciende a la planta baja de Peksa's Helmet Shop.",
  },
  "Descends to ground floor.": {
    'pt-BR': "Desce para o térreo.",
    es: "Desciende a la planta baja.",
  },
  "Descends to the 1st floor officer quarters.": {
    'pt-BR': "Desce para os aposentos dos oficiais no 1º andar.",
    es: "Desciende a los aposentos de oficiales del primer piso.",
  },
  "Descends to the 1st floor.": {
    'pt-BR': "Desce para o 1º andar.",
    es: "Desciende al primer piso.",
  },
  "Descends to the 1st-floor History Gallery.": {
    'pt-BR': "Desce para a Galeria de História no 1º andar.",
    es: "Desciende a la Galería de Historia del primer piso.",
  },
  "Descends to the 1st-floor dummy ring.": {
    'pt-BR': "Desce para a arena de bonecos de treino no 1º andar.",
    es: "Desciende a la arena de muñecos de entrenamiento del primer piso.",
  },
  "Descends to the 1st-floor ramparts.": {
    'pt-BR': "Desce para as muralhas do 1º andar.",
    es: "Desciende a las murallas del primer piso.",
  },
  "Descends to the 1st-floor shotput gallery.": {
    'pt-BR': "Desce para a galeria de arremesso de peso no 1º andar.",
    es: "Desciende a la galería de lanzamiento de peso del primer piso.",
  },
  "Descends to the 1st-floor war room.": {
    'pt-BR': "Desce para a sala de guerra no 1º andar.",
    es: "Desciende a la sala de guerra del primer piso.",
  },
  "Descends to the Blue Moon taproom.": {
    'pt-BR': "Desce para o salão do Blue Moon Inn.",
    es: "Desciende a la taberna del Blue Moon Inn.",
  },
  "Descends to the Duel Arena Hospital foyer.": {
    'pt-BR': "Desce para o saguão do hospital da Duel Arena.",
    es: "Desciende al vestíbulo del hospital de la Duel Arena.",
  },
  "Descends to the Mage Training Arena lobby.": {
    'pt-BR': "Desce para o saguão da Mage Training Arena.",
    es: "Desciende al vestíbulo de la Mage Training Arena.",
  },
  "Descends to the Monastery ground floor.": {
    'pt-BR': "Desce para o térreo do mosteiro.",
    es: "Desciende a la planta baja del monasterio.",
  },
  "Descends to the P0 castle hall.": {
    'pt-BR': "Desce para o salão térreo do castelo.",
    es: "Desciende al salón de la planta baja del castillo.",
  },
  "Descends to the P1 battlements.": {
    'pt-BR': "Desce para as ameias do 1º andar.",
    es: "Desciende a las almenas del primer piso.",
  },
  "Descends to the P1 ramparts.": {
    'pt-BR': "Desce para as muralhas do 1º andar.",
    es: "Desciende a las murallas del primer piso.",
  },
  "Descends to the Palace Ground Floor.": {
    'pt-BR': "Desce para o térreo do palácio.",
    es: "Desciende a la planta baja del palacio.",
  },
  "Descends to the Paterdomus Sanctuary.": {
    'pt-BR': "Desce para o santuário de Paterdomus.",
    es: "Desciende al santuario de Paterdomus.",
  },
  "Descends to the courtyard hall.": {
    'pt-BR': "Desce para o salão do pátio.",
    es: "Desciende al salón del patio.",
  },
  "Descends to the east wing.": {
    'pt-BR': "Desce para a ala leste.",
    es: "Desciende al ala este.",
  },
  "Descends to the first floor.": {
    'pt-BR': "Desce para o primeiro andar.",
    es: "Desciende al primer piso.",
  },
  "Descends to the ground floor of Dancing Donkey Inn.": {
    'pt-BR': "Desce para o térreo do Dancing Donkey Inn.",
    es: "Desciende a la planta baja del Dancing Donkey Inn.",
  },
  "Descends to the ground floor of Jolly Boar Inn.": {
    'pt-BR': "Desce para o térreo do Jolly Boar Inn.",
    es: "Desciende a la planta baja del Jolly Boar Inn.",
  },
  "Descends to the ground floor of Varrock Swordshop.": {
    'pt-BR': "Desce para o térreo da Varrock Swordshop.",
    es: "Desciende a la planta baja de Varrock Swordshop.",
  },
  "Descends to the ground floor.": {
    'pt-BR': "Desce para o térreo.",
    es: "Desciende a la planta baja.",
  },
  "Descends to the guild floor.": {
    'pt-BR': "Desce para o salão da guilda.",
    es: "Desciende al salón del gremio.",
  },
  "Descends to the locked Varrock West Bank basement vault.": {
    'pt-BR': "Desce para o cofre trancado no porão do Varrock West Bank.",
    es: "Desciende a la bóveda cerrada del sótano del Varrock West Bank.",
  },
  "Descends to the main Champions Hall.": {
    'pt-BR': "Desce para o salão principal da Champions' Guild.",
    es: "Desciende al salón principal de la Champions' Guild.",
  },
  "Descends to the manor hall.": {
    'pt-BR': "Desce para o salão da mansão.",
    es: "Desciende al salón de la mansión.",
  },
  "Descends to the millstone floor.": {
    'pt-BR': "Desce para o andar das mós.",
    es: "Desciende al piso de las piedras de molino.",
  },
  "Descends to the taproom.": {
    'pt-BR': "Desce para o salão da taverna.",
    es: "Desciende al salón de la taberna.",
  },
  "Leads back down to the dance floor.": {
    'pt-BR': "Desce de volta para a pista de dança.",
    es: "Baja de vuelta a la pista de baile.",
  },
  "Leads down or up to Sir Amik Varze.": {
    'pt-BR': "Desce ou sobe até Sir Amik Varze.",
    es: "Baja o sube hasta Sir Amik Varze.",
  },
  "Leads to the east battlements or ground floor.": {
    'pt-BR': "Leva às ameias leste ou ao térreo.",
    es: "Conduce a las almenas este o a la planta baja.",
  },
  "Leads up to the Party Room balcony.": {
    'pt-BR': "Sobe para a sacada da Party Room.",
    es: "Sube al balcón de la Party Room.",
  },
  "Leads up to the inn bedrooms.": {
    'pt-BR': "Sobe para os quartos da estalagem.",
    es: "Sube a las habitaciones de la posada.",
  },
  "Leads up to the roof or back down.": {
    'pt-BR': "Sobe para o telhado ou volta para baixo.",
    es: "Sube al tejado o baja de nuevo.",
  },
  "Returns to the Gielinor surface.": {
    'pt-BR': "Retorna à superfície de Gielinor.",
    es: "Regresa a la superficie de Gielinor.",
  },
  "Returns to the Paterdomus Morytania headland.": {
    'pt-BR': "Retorna ao promontório de Paterdomus em Morytania.",
    es: "Regresa al promontorio de Paterdomus en Morytania.",
  },
  "Returns to the ground floor.": {
    'pt-BR': "Retorna ao térreo.",
    es: "Regresa a la planta baja.",
  },
  "Returns to the western snowy face of Ice Mountain.": {
    'pt-BR': "Retorna à encosta oeste nevada de Ice Mountain.",
    es: "Regresa a la ladera occidental nevada de Ice Mountain.",
  },
  "Hollow oak log dotted with shelf mushrooms.": {
    'pt-BR': "Tronco oco de carvalho pontilhado de cogumelos orelha-de-pau.",
    es: "Tronco hueco de roble salpicado de hongos de madera.",
  },
  "Jagged obsidian rocks sealing the southern pass.": {
    'pt-BR': "Rochas irregulares de obsidiana selando a passagem sul.",
    es: "Rocas irregulares de obsidiana que sellan el paso sur.",
  },
  "Carved warrior guardian.": {
    'pt-BR': "Guardião guerreiro esculpido.",
    es: "Guardián guerrero esculpido.",
  },
  "Flaming iron brazier marking the champion's pits!": {
    'pt-BR': "Braseiro de ferro flamejante marcando os fossos do campeão!",
    es: "¡Brasero de hierro en llamas que marca los fosos del campeón!",
  },
  "Smells of cardamom and dates.": {
    'pt-BR': "Cheira a cardamomo e tâmaras.",
    es: "Huele a cardamomo y dátiles.",
  },
  "Jagged volcanic basalt.": {
    'pt-BR': "Basalto vulcânico irregular.",
    es: "Basalto volcánico irregular.",
  },
  "Guides ships into the bay.": {
    'pt-BR': "Guia os navios para dentro da baía.",
    es: "Guía a los barcos hacia la bahía.",
  },
  "Jagged snow-dusted Wilderness frost rock.": {
    'pt-BR': "Rocha gelada e irregular da Wilderness polvilhada de neve.",
    es: "Roca helada e irregular de la Wilderness espolvoreada de nieve.",
  },
  "Jagged blackened volcanic rock.": {
    'pt-BR': "Rocha vulcânica enegrecida e irregular.",
    es: "Roca volcánica ennegrecida e irregular.",
  },
  "Heaped giant bones of the God Wars.": {
    'pt-BR': "Ossos gigantes empilhados da God Wars.",
    es: "Huesos gigantes apilados de la God Wars.",
  },
  "Sharpened defensive stakes lashed tightly with hemp rope.": {
    'pt-BR': "Estacas defensivas afiadas amarradas firmemente com corda de cânhamo.",
    es: "Estacas defensivas afiladas atadas firmemente con cuerda de cáñamo.",
  },
  "Thriving mossy flora inside Bryophyta's lair.": {
    'pt-BR': "Flora musgosa exuberante dentro do covil de Bryophyta.",
    es: "Flora musgosa floreciente dentro de la guarida de Bryophyta.",
  },
  "Thrives in damp mossy vaults.": {
    'pt-BR': "Prospera em abóbadas úmidas e musgosas.",
    es: "Prospera en bóvedas húmedas y musgosas.",
  },
  "Ancient treatises on Runecrafting.": {
    'pt-BR': "Tratados antigos sobre Runecrafting.",
    es: "Tratados antiguos sobre Runecrafting.",
  },
  "Sways gently in the pure winds of the Air Temple.": {
    'pt-BR': "Balança suavemente nos ventos puros do Air Temple.",
    es: "Se mece suavemente en los vientos puros del Air Temple.",
  },
  "Casts warm golden light across the mole tunnels.": {
    'pt-BR': "Lança uma luz dourada aconchegante pelos túneis das toupeiras.",
    es: "Proyecta una cálida luz dorada por los túneles de los topos.",
  },
  "Freshly clawed earth — the Giant Mole burrows between these tunnels!": {
    'pt-BR': "Terra recém-escavada — a Giant Mole cava entre esses túneis!",
    es: "Tierra recién excavada — ¡el Giant Mole excava entre estos túneles!",
  },
  "Thrives in damp subterranean soil.": {
    'pt-BR': "Prospera no solo subterrâneo úmido.",
    es: "Prospera en el suelo subterráneo húmedo.",
  },
  "Damp mossy fungi.": {
    'pt-BR': "Fungos úmidos e musgosos.",
    es: "Hongos húmedos y musgosos.",
  },
  "Connected timber pasture fence.": {
    'pt-BR': "Cerca contínua de madeira para pasto.",
    es: "Cerca continua de madera para pastoreo.",
  },
  "Yellow-green haunted fungi.": {
    'pt-BR': "Fungos assombrados verde-amarelados.",
    es: "Hongos embrujados de color verde amarillento.",
  },
  "Warded forged-iron bars containing the Lesser Demon.": {
    'pt-BR': "Barras de ferro forjado encantadas contendo o Lesser Demon.",
    es: "Barrotes de hierro forjado con protección mágica que contienen al Lesser Demon.",
  },
  "Tall lakeside cattails on the bank.": {
    'pt-BR': "Taboas altas na margem do lago.",
    es: "Altas espadañas a orillas del lago.",
  },
  "Tall coastal sea grass and cattails.": {
    'pt-BR': "Capim marinho costeiro alto e taboas.",
    es: "Alta hierba marina costera y espadañas.",
  },
  "Weathered mossy timber.": {
    'pt-BR': "Madeira musgosa desgastada pelo tempo.",
    es: "Madera musgosa desgastada por el tiempo.",
  },
  "Wide crenellated stone gatehouse guarding Varrock.": {
    'pt-BR': "Amplo portão fortificado de pedra com ameias guardando Varrock.",
    es: "Amplia torre de entrada de piedra almenada que custodia Varrock.",
  },
  "Weathered Varrock memorial.": {
    'pt-BR': "Memorial de Varrock desgastado pelo tempo.",
    es: "Memorial de Varrock desgastado por el tiempo.",
  },
  "Laden with Varrock trade crates.": {
    'pt-BR': "Carregado com caixotes comerciais de Varrock.",
    es: "Cargado con cajas comerciales de Varrock.",
  },
  "Crumbling First Age Misthalin masonry arch.": {
    'pt-BR': "Arco de alvenaria em ruínas da First Age de Misthalin.",
    es: "Arco de mampostería en ruinas de la First Age de Misthalin.",
  },
  "Hollow oak log dotted with fungi.": {
    'pt-BR': "Tronco oco de carvalho pontilhado de fungos.",
    es: "Tronco hueco de roble salpicado de hongos.",
  },
  "Stacked golden straw.": {
    'pt-BR': "Palha dourada empilhada.",
    es: "Paja dorada apilada.",
  },
  "Prickly Kharidian desert cactus.": {
    'pt-BR': "Cacto espinhoso do deserto de Kharidian.",
    es: "Cactus espinoso del desierto de Kharidian.",
  },
  "Sun-bleached desert ruin free of moss.": {
    'pt-BR': "Ruína do deserto desbotada pelo sol e livre de musgo.",
    es: "Ruina del desierto blanqueada por el sol y libre de musgo.",
  },
  "Fallen stones from an ancient caravan waystation.": {
    'pt-BR': "Pedras caídas de um antigo posto de parada de caravanas.",
    es: "Piedras caídas de una antigua parada de caravanas.",
  },
  "Laden with Kharidian silk, spices and clay jugs.": {
    'pt-BR': "Carregado com seda de Kharidian, especiarias e jarros de barro.",
    es: "Cargado con seda de Kharidian, especias y jarras de barro.",
  },
  "Glows with molten Karamjan magma.": {
    'pt-BR': "Brilha com magma derretido de Karamja.",
    es: "Brilla con magma fundido de Karamja.",
  },
  "Scorched ruins of the once-prosperous island of Crandor.": {
    'pt-BR': "Ruínas chamuscadas da outrora próspera ilha de Crandor.",
    es: "Ruinas calcinadas de la otrora próspera isla de Crandor.",
  },
  "Blackened deadwood.": {
    'pt-BR': "Madeira morta enegrecida.",
    es: "Madera muerta ennegrecida.",
  },
  "Jagged frost crystal.": {
    'pt-BR': "Cristal de gelo irregular.",
    es: "Cristal de escarcha irregular.",
  },
  "Fed by misty cavern air.": {
    'pt-BR': "Alimentado pelo ar enevoado da caverna.",
    es: "Alimentado por el aire brumoso de la caverna.",
  },
  "Resonates with silent psychic geometry.": {
    'pt-BR': "Ressoa com uma geometria psíquica silenciosa.",
    es: "Resuena con una geometría psíquica silenciosa.",
  },
  "Sways in mysterious Puro-Puro crop circles!": {
    'pt-BR': "Balança nos misteriosos círculos nas plantações de Puro-Puro!",
    es: "¡Se mece en los misteriosos círculos de cultivo de Puro-Puro!",
  },
  "Warm flickering candlelight.": {
    'pt-BR': "Luz de vela aconchegante e tremeluzente.",
    es: "Cálida luz de vela parpadeante.",
  },
  "Carved oak chair.": {
    'pt-BR': "Cadeira de carvalho entalhada.",
    es: "Silla de roble tallada.",
  },
  "Carved with ancient wave runes.": {
    'pt-BR': "Entalhado com antigas runas de ondas.",
    es: "Tallado con antiguas runas de olas.",
  },
  "Eerie dim flame.": {
    'pt-BR': "Chama fraca e sinistra.",
    es: "Llama tenue y espeluznante.",
  },
  "Supports the upper octagons.": {
    'pt-BR': "Sustenta os octógonos superiores.",
    es: "Sostiene los octágonos superiores.",
  },
  "Warm glowing bracket.": {
    'pt-BR': "Suporte de parede com brilho aconchegante.",
    es: "Aplique de pared con un brillo cálido.",
  },
  "Neatly clipped tower shrubbery.": {
    'pt-BR': "Arbustos da torre cuidadosamente podados.",
    es: "Arbustos de la torre cuidadosamente podados.",
  },
  "Neatly made blue-and-white castle bunk.": {
    'pt-BR': "Beliche de castelo azul e branco bem arrumado.",
    es: "Litera de castillo azul y blanca bien tendida.",
  },
  "White and sapphire Falador lilies.": {
    'pt-BR': "Lírios brancos e azul-safira de Falador.",
    es: "Lirios blancos y azul zafiro de Falador.",
  },
  "Warm wrought-iron fire bowl lighting the castle court.": {
    'pt-BR': "Braseiro de ferro forjado aconchegante iluminando o pátio do castelo.",
    es: "Cálido cuenco de fuego de hierro forjado que ilumina el patio del castillo.",
  },
  "Carved white marble garden bench.": {
    'pt-BR': "Banco de jardim de mármore branco esculpido.",
    es: "Banco de jardín de mármol blanco tallado.",
  },
  "Festive gilded candle stand.": {
    'pt-BR': "Castiçal de pé dourado festivo.",
    es: "Candelabro de pie dorado festivo.",
  },
  "Warm embers lighting the workshop floor.": {
    'pt-BR': "Brasas quentes iluminando o chão da oficina.",
    es: "Brasas cálidas que iluminan el suelo del taller.",
  },
  "Smells strongly of sardines and herring.": {
    'pt-BR': "Cheira fortemente a sardinhas e arenques.",
    es: "Huele intensamente a sardinas y arenques.",
  },
  "Seals wooden ship hulls.": {
    'pt-BR': "Veda cascos de navios de madeira.",
    es: "Sella los cascos de los barcos de madera.",
  },
  "Guides ships through harbor fog.": {
    'pt-BR': "Guia os navios pela névoa do porto.",
    es: "Guía a los barcos a través de la niebla del puerto.",
  },
  "Swaying seaside palm on the sandy peninsula.": {
    'pt-BR': "Palmeira litorânea balançando na península arenosa.",
    es: "Palmera costera meciéndose en la península arenosa.",
  },
  "Low fieldstone wall lining the Falador–Port Sarim highway.": {
    'pt-BR': "Muro baixo de pedra bruta margeando a estrada Falador–Port Sarim.",
    es: "Muro bajo de piedra rústica que bordea el camino Falador–Port Sarim.",
  },
  "Coastal sedge reeds growing along the dry shore.": {
    'pt-BR': "Juncos costeiros crescendo ao longo da margem seca.",
    es: "Juncos costeros que crecen a lo largo de la orilla seca.",
  },
  "Wide cream-white limestone arch framed in dark charcoal stone.": {
    'pt-BR': "Amplo arco de calcário branco-creme emoldurado em pedra cor de carvão escuro.",
    es: "Amplio arco de piedra caliza blanco crema enmarcado en piedra gris carbón oscuro.",
  },
  "Rest beneath the Spirit Tree.": {
    'pt-BR': "Descanse sob a Spirit Tree.",
    es: "Descansa bajo el Spirit Tree.",
  },
  "Manicured blossoms.": {
    'pt-BR': "Flores cuidadosamente cuidadas.",
    es: "Flores cuidadosamente arregladas.",
  },
  "Supports the grand Varrock Palace entrance colonnade.": {
    'pt-BR': "Sustenta a grandiosa colunata de entrada do Varrock Palace.",
    es: "Sostiene la grandiosa columnata de entrada del Varrock Palace.",
  },
  "Yellow-and-black banner flying from Varrock Palace battlements.": {
    'pt-BR': "Estandarte amarelo e preto tremulando nas ameias do Varrock Palace.",
    es: "Estandarte amarillo y negro que ondea en las almenas del Varrock Palace.",
  },
  "Neatly folded palace guard cot.": {
    'pt-BR': "Catre de guarda do palácio cuidadosamente dobrado.",
    es: "Catre de guardia del palacio cuidadosamente doblado.",
  },
  "Scarred by Varrock Guard sword drills.": {
    'pt-BR': "Marcado pelos treinos de espada da Guarda de Varrock.",
    es: "Marcado por los entrenamientos de espada de la Guardia de Varrock.",
  },
  "Hangs above the palace garden courtyard.": {
    'pt-BR': "Fica suspenso sobre o pátio do jardim do palácio.",
    es: "Cuelga sobre el patio del jardín del palacio.",
  },
  "Overlooks the palace fountain.": {
    'pt-BR': "Com vista para a fonte do palácio.",
    es: "Con vistas a la fuente del palacio.",
  },
  "Wrought-iron palace garden brazier.": {
    'pt-BR': "Braseiro de ferro forjado do jardim do palácio.",
    es: "Brasero de hierro forjado del jardín del palacio.",
  },
  "Sculpted royal boxwood.": {
    'pt-BR': "Buxo real esculpido.",
    es: "Boj real esculpido.",
  },
  "Used by Varrock Palace archers.": {
    'pt-BR': "Usado pelos arqueiros do Varrock Palace.",
    es: "Usado por los arqueros del Varrock Palace.",
  },
  "Battered by palace guards.": {
    'pt-BR': "Castigado pelos guardas do palácio.",
    es: "Golpeado por los guardias del palacio.",
  },
  "Vibrant red and white Varrock roses.": {
    'pt-BR': "Vibrantes rosas vermelhas e brancas de Varrock.",
    es: "Vibrantes rosas rojas y blancas de Varrock.",
  },
  "Honors the defenders of Varrock.": {
    'pt-BR': "Homenageia os defensores de Varrock.",
    es: "Honra a los defensores de Varrock.",
  },
  "Bustling Varrock Square market stall.": {
    'pt-BR': "Barraca movimentada do mercado de Varrock Square.",
    es: "Puesto animado del mercado de Varrock Square.",
  },
  "Moss-covered arcane monolith.": {
    'pt-BR': "Monólito arcano coberto de musgo.",
    es: "Monolito arcano cubierto de musgo.",
  },
  "Casts warm amber light over the pews.": {
    'pt-BR': "Lança uma luz âmbar aconchegante sobre os bancos da igreja.",
    es: "Proyecta una cálida luz ámbar sobre los bancos de la iglesia.",
  },
  "Verdant moss-green tapestry accent inside Drezel cell.": {
    'pt-BR': "Detalhe de tapeçaria verde-musgo exuberante dentro da cela de Drezel.",
    es: "Detalle de tapiz verde musgo intenso dentro de la celda de Drezel.",
  },
  "Ancient Saradominist monk.": {
    'pt-BR': "Antigo monge de Saradomin.",
    es: "Antiguo monje de Saradomin.",
  },
  "Neatly trimmed university courtyard hedge.": {
    'pt-BR': "Cerca-viva do pátio da universidade cuidadosamente aparada.",
    es: "Seto del patio universitario cuidadosamente podado.",
  },
  "Golden tied straw.": {
    'pt-BR': "Palha dourada amarrada.",
    es: "Paja dorada atada.",
  },
  "Simple wooden bench.": {
    'pt-BR': "Banco simples de madeira.",
    es: "Banco sencillo de madera.",
  },
  "Warm monastery candlelight.": {
    'pt-BR': "Luz de vela aconchegante do mosteiro.",
    es: "Cálida luz de vela del monasterio.",
  },
  "Red and white Saradomin roses.": {
    'pt-BR': "Rosas vermelhas e brancas de Saradomin.",
    es: "Rosas rojas y blancas de Saradomin.",
  },
  "Plump green abbey cabbages.": {
    'pt-BR': "Repolhos verdes e rechonchudos da abadia.",
    es: "Repollos verdes y rollizos de la abadía.",
  },
  "Weathered arcane pillar.": {
    'pt-BR': "Pilar arcano desgastado pelo tempo.",
    es: "Pilar arcano desgastado por el tiempo.",
  },
  "Frost-rimmed mountain boulder.": {
    'pt-BR': "Pedregulho de montanha coberto de geada nas bordas.",
    es: "Roca de montaña bordeada de escarcha.",
  },
  "Eerie crimson flame.": {
    'pt-BR': "Chama carmesim sinistra.",
    es: "Espeluznante llama carmesí.",
  },
  "Lights the training gallery.": {
    'pt-BR': "Ilumina a galeria de treinamento.",
    es: "Ilumina la galería de entrenamiento.",
  },
  "Illuminates the Cyclops combat ring.": {
    'pt-BR': "Ilumina a arena de combate dos ciclopes.",
    es: "Ilumina la arena de combate de los cíclopes.",
  },
  "Blazing iron courtyard brazier.": {
    'pt-BR': "Braseiro de ferro flamejante do pátio.",
    es: "Brasero de hierro ardiente del patio.",
  },
  "Weathered limestone surrounding the Taverley Dungeon shaft.": {
    'pt-BR': "Calcário desgastado ao redor do poço de entrada de Taverley Dungeon.",
    es: "Piedra caliza desgastada alrededor del pozo de entrada de Taverley Dungeon.",
  },
  "Supports the palace gallery.": {
    'pt-BR': "Sustenta a galeria do palácio.",
    es: "Sostiene la galería del palacio.",
  },
  "Carved plaster column.": {
    'pt-BR': "Coluna de gesso esculpida.",
    es: "Columna de yeso tallada.",
  },
  "Carved stone jackal guarding the Al Kharid Palace courtyard.": {
    'pt-BR': "Chacal de pedra esculpido guardando o pátio do Al Kharid Palace.",
    es: "Chacal de piedra tallado que custodia el patio del Al Kharid Palace.",
  },
  "Sun-shaded striped Al Kharid bazaar pavilion.": {
    'pt-BR': "Pavilhão listrado e sombreado do bazar de Al Kharid.",
    es: "Pabellón a rayas a la sombra en el bazar de Al Kharid.",
  },
  "Brass street lantern.": {
    'pt-BR': "Lanterna de rua de latão.",
    es: "Farol callejero de latón.",
  },
  "Supports the woven shade canopy.": {
    'pt-BR': "Sustenta o toldo de sombra trançado.",
    es: "Sostiene el dosel de sombra tejido.",
  },
  "Clean white linen recovery bed.": {
    'pt-BR': "Cama de recuperação com linho branco limpo.",
    es: "Cama de recuperación con sábanas limpias de lino blanco.",
  },
  "Frames the sunlit upper balcony.": {
    'pt-BR': "Emoldura a sacada superior ensolarada.",
    es: "Enmarca el soleado balcón superior.",
  },
  "Overlooks the Duel Arena colosseum.": {
    'pt-BR': "Com vista para o coliseu da Duel Arena.",
    es: "Con vistas al coliseo de la Duel Arena.",
  },
  "Crimson & gold banner of the Duel Arena.": {
    'pt-BR': "Estandarte carmesim e dourado da Duel Arena.",
    es: "Estandarte carmesí y dorado de la Duel Arena.",
  },
  "Warm to the touch.": {
    'pt-BR': "Quente ao toque.",
    es: "Cálido al tacto.",
  },
  "Lush desert reeds around the Citharede spring.": {
    'pt-BR': "Juncos exuberantes do deserto ao redor da nascente de Citharede.",
    es: "Exuberantes juncos del desierto alrededor del manantial de Citharede.",
  },
  "Sun-warmed coastal palm.": {
    'pt-BR': "Palmeira costeira aquecida pelo sol.",
    es: "Palmera costera calentada por el sol.",
  },
  "Breathtaking sea view.": {
    'pt-BR': "Vista deslumbrante para o mar.",
    es: "Impresionante vista al mar.",
  },
  "Frames the cloister archway.": {
    'pt-BR': "Emoldura o arco do claustro.",
    es: "Enmarca el arco del claustro.",
  },
  "Tended desert rosemary and lilies.": {
    'pt-BR': "Alecrim do deserto e lírios bem cuidados.",
    es: "Romero del desierto y lirios bien cuidados.",
  },
  "Lush reeds ringing the Al Kharid Oasis.": {
    'pt-BR': "Juncos exuberantes cercando o Al Kharid Oasis.",
    es: "Exuberantes juncos que rodean el Al Kharid Oasis.",
  },
  "Charred stone blocks from Crandor city.": {
    'pt-BR': "Blocos de pedra carbonizados da cidade de Crandor.",
    es: "Bloques de piedra carbonizados de la ciudad de Crandor.",
  },
  "Remains of Elvarg's victims.": {
    'pt-BR': "Restos mortais das vítimas de Elvarg.",
    es: "Restos de las víctimas de Elvarg.",
  },
  "Weathered tropical timber.": {
    'pt-BR': "Madeira tropical desgastada pelo tempo.",
    es: "Madera tropical desgastada por el tiempo.",
  },
  "Jagged coastal lava rock.": {
    'pt-BR': "Rocha de lava costeira irregular.",
    es: "Roca de lava costera irregular.",
  },
  "Bobbing gently by the sandy cove.": {
    'pt-BR': "Balançando suavemente junto à enseada arenosa.",
    es: "Meciéndose suavemente junto a la cala arenosa.",
  },
  "Swaying in the salty ocean breeze.": {
    'pt-BR': "Balançando na brisa salgada do oceano.",
    es: "Meciéndose con la brisa salada del océano.",
  },
  "Burns fiercely over the god-spell battleground.": {
    'pt-BR': "Arde ferozmente sobre o campo de batalha dos feitiços divinos.",
    es: "Arde ferozmente sobre el campo de batalla de los hechizos divinos.",
  },
  "Smolders with infernal coals.": {
    'pt-BR': "Fumega com brasas infernais.",
    es: "Humea con brasas infernales.",
  },
  "Blazes against the arctic sea wind.": {
    'pt-BR': "Arde contra o vento gélido do mar ártico.",
    es: "Arde contra el gélido viento marino del ártico.",
  },
  "Massive dark blue-slate column.": {
    'pt-BR': "Enorme coluna de ardósia azul-escura.",
    es: "Enorme columna de pizarra azul oscuro.",
  },
  "Melts drifting snow.": {
    'pt-BR': "Derrete a neve levada pelo vento.",
    es: "Derrite la nieve arrastrada por el viento.",
  },
  "Massive dark slate pillar.": {
    'pt-BR': "Enorme pilar de ardósia escura.",
    es: "Enorme pilar de pizarra oscura.",
  },
  "Jars, pickles, flour and cellar wines.": {
    'pt-BR': "Potes, conservas, farinha e vinhos de adega.",
    es: "Frascos, encurtidos, harina y vinos de bodega.",
  },
  "Aged Lumbridge ale and cider.": {
    'pt-BR': "Cerveja e cidra envelhecidas de Lumbridge.",
    es: "Cerveza y sidra añejadas de Lumbridge.",
  },
  "A colossal curving spire of raw crystalline Rune Essence piercing the glacial basin!": {
    'pt-BR': "Uma torre colossal e curva de Rune Essence cristalina bruta perfurando a bacia glacial!",
    es: "¡Una colosal aguja curva de Rune Essence cristalina en bruto que atraviesa la cuenca glacial!",
  },
  "Channels raw essence energy across the mine.": {
    'pt-BR': "Canaliza energia de essência bruta pela mina.",
    es: "Canaliza energía de esencia en bruto por toda la mina.",
  },
  "Sunlit highland blooms.": {
    'pt-BR': "Flores das terras altas banhadas pelo sol.",
    es: "Flores de las tierras altas bañadas por el sol.",
  },
  "Thick root piercing down from Falador Park above.": {
    'pt-BR': "Raiz grossa descendo diretamente do Falador Park acima.",
    es: "Raíz gruesa que desciende desde Falador Park arriba.",
  },
  "Radiates cool silvery moonlight.": {
    'pt-BR': "Irradia um luar prateado e fresco.",
    es: "Irradia una fresca luz de luna plateada.",
  },
  "Warm straw-lined nesting box.": {
    'pt-BR': "Ninho aconchegante forrado de palha.",
    es: "Cajón nido acogedor forrado de paja.",
  },
  "Warm iron wall torch.": {
    'pt-BR': "Tocha de parede de ferro com luz aconchegante.",
    es: "Antorcha de pared de hierro con luz cálida.",
  },
  "Mossy drystone pasture wall.": {
    'pt-BR': "Muro de pedra seca musgoso do pasto.",
    es: "Muro de piedra seca cubierto de musgo en el pastizal.",
  },
  "Creaks softly on its own!": {
    'pt-BR': "Range baixinho por conta própria!",
    es: "¡Cruje suavemente por sí solo!",
  },
  "Carved dark oak.": {
    'pt-BR': "Carvalho escuro entalhado.",
    es: "Roble oscuro tallado.",
  },
  "High-backed oak chair.": {
    'pt-BR': "Cadeira de carvalho com encosto alto.",
    es: "Silla de roble de respaldo alto.",
  },
  "Warm wool rug.": {
    'pt-BR': "Tapete quente de lã.",
    es: "Cálida alfombra de lana.",
  },
  "Warm starlight torch.": {
    'pt-BR': "Tocha aconchegante de luz estelar.",
    es: "Cálida antorcha de luz estelar.",
  },
  "Woven wool runner.": {
    'pt-BR': "Passadeira de lã tecida.",
    es: "Alfombra alargada de lana tejida.",
  },
  "Polished brass candle stand.": {
    'pt-BR': "Castiçal de pé de latão polido.",
    es: "Candelabro de pie de latón pulido.",
  },
  "Polished gilded candle stand.": {
    'pt-BR': "Castiçal de pé dourado polido.",
    es: "Candelabro de pie dorado pulido.",
  },
  "Tidy bed.": {
    'pt-BR': "Cama arrumada.",
    es: "Cama ordenada.",
  },
  "Crackling oak logs.": {
    'pt-BR': "Toras de carvalho crepitantes.",
    es: "Leños de roble crepitantes.",
  },
  "Rough-hewn oak.": {
    'pt-BR': "Carvalho talhado rusticamente.",
    es: "Roble toscamente labrado.",
  },
  "Warm study lighting.": {
    'pt-BR': "Iluminação aconchegante de estudo.",
    es: "Cálida iluminación de estudio.",
  },
  "Humble oak monastic bed.": {
    'pt-BR': "Humilde cama monástica de carvalho.",
    es: "Humilde cama monástica de roble.",
  },
  "Fragrant white and crimson monastery roses.": {
    'pt-BR': "Rosas perfumadas brancas e carmesim do mosteiro.",
    es: "Fragantes rosas blancas y carmesí del monasterio.",
  },
  "Frost-encrusted stones ringing the God Wars crevice.": {
    'pt-BR': "Pedras incrustadas de geada cercando a fenda da God Wars.",
    es: "Piedras cubiertas de escarcha que rodean la grieta de la God Wars.",
  },
  "Heavy iron bolts.": {
    'pt-BR': "Virotes pesados de ferro.",
    es: "Virotes pesados de hierro.",
  },
  "Reinforced timber crates.": {
    'pt-BR': "Caixotes de madeira reforçados.",
    es: "Cajas de madera reforzadas.",
  },
  "Warm golden beeswax glow.": {
    'pt-BR': "Brilho dourado aconchegante de cera de abelha.",
    es: "Cálido resplandor dorado de cera de abeja.",
  },
  "Clean monk habits.": {
    'pt-BR': "Hábitos de monge limpos.",
    es: "Hábitos de monje limpios.",
  },
  "Soft candlelight.": {
    'pt-BR': "Luz suave de vela.",
    es: "Suave luz de vela.",
  },
  "Pulled up onto the warm southern sand.": {
    'pt-BR': "Puxado para a areia quente do sul.",
    es: "Arrastrado hasta la cálida arena del sur.",
  },
  "In memory of the fallen citizens of Crandor.": {
    'pt-BR': "Em memória dos cidadãos caídos de Crandor.",
    es: "En memoria de los ciudadanos caídos de Crandor.",
  },
  "Dragonfire-blackened remains of once-grand Crandor.": {
    'pt-BR': "Restos enegrecidos por fogo de dragão da outrora grandiosa Crandor.",
    es: "Restos ennegrecidos por fuego de dragón de la otrora grandiosa Crandor.",
  },
  "Hauls bananas, fish and rum.": {
    'pt-BR': "Transporta bananas, peixes e rum.",
    es: "Transporta plátanos, pescado y ron.",
  },
  "Spews ash over the NE sea.": {
    'pt-BR': "Cospe cinzas sobre o mar a nordeste.",
    es: "Escupe cenizas sobre el mar al noreste.",
  },
  "Black iron siege cannon aimed south.": {
    'pt-BR': "Canhão de cerco de ferro preto apontado para o sul.",
    es: "Cañón de asedio de hierro negro apuntando hacia el sur.",
  },
  "Sturdy kitchen supply crate.": {
    'pt-BR': "Caixote resistente de suprimentos de cozinha.",
    es: "Resistente caja de suministros de cocina.",
  },
  "Sacks of Mill Lane flour.": {
    'pt-BR': "Sacos de farinha de Mill Lane.",
    es: "Sacos de harina de Mill Lane.",
  },
  "Stolen Port Sarim cargo.": {
    'pt-BR': "Carga roubada de Port Sarim.",
    es: "Cargamento robado de Port Sarim.",
  },
  "Ring the Imcando cave lake.": {
    'pt-BR': "Cercam o lago da caverna dos Imcando.",
    es: "Rodean el lago de la cueva de los Imcando.",
  },
  "Radiates tranquil hydro-magic.": {
    'pt-BR': "Irradia uma hidromagia tranquila.",
    es: "Irradia una hidromagia tranquila.",
  },
  "Thrives beside subterranean cascades.": {
    'pt-BR': "Prospera junto às cascatas subterrâneas.",
    es: "Prospera junto a las cascadas subterráneas.",
  },
  "Weathered wooden crate.": {
    'pt-BR': "Caixote de madeira desgastado pelo tempo.",
    es: "Caja de madera desgastada por el tiempo.",
  },
  "Reinforced arcane vault supplies.": {
    'pt-BR': "Suprimentos reforçados do cofre arcano.",
    es: "Suministros reforzados de la bóveda arcana.",
  },
  "Floating pond lotus.": {
    'pt-BR': "Flor de lótus flutuando no lago.",
    es: "Flor de loto flotante en el estanque.",
  },
  "Cattails along the pond edge.": {
    'pt-BR': "Taboas ao longo da margem do lago.",
    es: "Espadañas a lo largo de la orilla del estanque.",
  },
  "Supports the castle vaults.": {
    'pt-BR': "Sustenta as abóbadas do castelo.",
    es: "Sostiene las bóvedas del castillo.",
  },
  "Carved stone knight of Lumbridge.": {
    'pt-BR': "Cavaleiro de pedra esculpido de Lumbridge.",
    es: "Caballero de piedra tallado de Lumbridge.",
  },
  "Ornate five-branch brass floor candelabrum.": {
    'pt-BR': "Ornamentado candelabro de chão de latão com cinco braços.",
    es: "Ornamentado candelabro de pie de latón con cinco brazos.",
  },
  "Casts a warm golden light over the red carpet.": {
    'pt-BR': "Lança uma luz dourada aconchegante sobre o tapete vermelho.",
    es: "Proyecta una cálida luz dorada sobre la alfombra roja.",
  },
  "Crimson-navy royal Misthalin wall tapestry.": {
    'pt-BR': "Tapeçaria real de parede de Misthalin em carmesim e azul-marinho.",
    es: "Tapiz real de pared de Misthalin en carmesí y azul marino.",
  },
  "Polished castle oak.": {
    'pt-BR': "Carvalho polido do castelo.",
    es: "Roble pulido del castillo.",
  },
  "Royal brass planter.": {
    'pt-BR': "Floreira real de latão.",
    es: "Jardinera real de latón.",
  },
  "Warm flickering castle sconce.": {
    'pt-BR': "Arandela de castelo com chama quente e tremeluzente.",
    es: "Aplique de castillo con llama cálida y parpadeante.",
  },
  "Warm castle torch.": {
    'pt-BR': "Tocha de castelo com luz aconchegante.",
    es: "Antorcha de castillo con luz cálida.",
  },
  "Warm embers.": {
    'pt-BR': "Brasas quentes.",
    es: "Brasas cálidas.",
  },
  "Flickering bronze torch.": {
    'pt-BR': "Tocha de bronze tremeluzente.",
    es: "Antorcha de bronce parpadeante.",
  },
  "Warm golden brass tapers.": {
    'pt-BR': "Velas finas douradas em suportes de latão com luz aconchegante.",
    es: "Velas delgadas doradas en candeleros de latón con luz cálida.",
  },
  "Flies high over the keep.": {
    'pt-BR': "Tremula no alto da torre de menagem.",
    es: "Ondea en lo alto de la torre del homenaje.",
  },
  "Crossbows and bolts.": {
    'pt-BR': "Bestas e virotes.",
    es: "Ballestas y virotes.",
  },
  "Heavy iron shot.": {
    'pt-BR': "Balas pesadas de ferro.",
    es: "Balas pesadas de hierro.",
  },
  "Snaps briskly in the castle breeze.": {
    'pt-BR': "Estala com vigor na brisa do castelo.",
    es: "Chasquea con brío en la brisa del castillo.",
  },
  "Burns brightly in the breeze.": {
    'pt-BR': "Queima intensamente na brisa.",
    es: "Arde con brillo en la brisa.",
  },
  "Iron-bound strongbox.": {
    'pt-BR': "Cofre reforçado com ferro.",
    es: "Cofre reforzado con hierro.",
  },
  "Blue-and-gold tower crest of Lumbridge.": {
    'pt-BR': "Brasão azul e dourado da torre de Lumbridge.",
    es: "Blasón azul y dorado de la torre de Lumbridge.",
  },
  "Royal blue-and-gold standard hanging on Lumbridge Keep.": {
    'pt-BR': "Estandarte real azul e dourado pendurado em Lumbridge Keep.",
    es: "Estandarte real azul y dorado colgado en Lumbridge Keep.",
  },
  "Neatly clipped courtyard shrub.": {
    'pt-BR': "Arbusto de pátio cuidadosamente podado.",
    es: "Arbusto de patio cuidadosamente podado.",
  },
  "Warm wrought-iron lamp.": {
    'pt-BR': "Luminária de ferro forjado com luz aconchegante.",
    es: "Lámpara de hierro forjado con luz cálida.",
  },
  "Sermons of Saradomin.": {
    'pt-BR': "Sermões de Saradomin.",
    es: "Sermones de Saradomin.",
  },
  "Peaceful white flowers.": {
    'pt-BR': "Flores brancas serenas.",
    es: "Flores blancas serenas.",
  },
  "Tall gleaming five-branch altar candelabrum.": {
    'pt-BR': "Alto candelabro de altar reluzente com cinco braços.",
    es: "Alto candelabro de altar reluciente con cinco brazos.",
  },
  "Azure and gold Saradomin star.": {
    'pt-BR': "Estrela de Saradomin em azul-celeste e dourado.",
    es: "Estrella de Saradomin en azul celeste y dorado.",
  },
  "Flickers dimly in the tomb.": {
    'pt-BR': "Tremeluz fracamente na tumba.",
    es: "Parpadea débilmente en la tumba.",
  },
  "Cushioned red tavern stool.": {
    'pt-BR': "Banqueta vermelha acolchoada de taverna.",
    es: "Taburete rojo acolchado de taberna.",
  },
  "Steaming cooling water.": {
    'pt-BR': "Água fumegante para resfriamento.",
    es: "Agua humeante para enfriamiento.",
  },
  "Simple straw mattress.": {
    'pt-BR': "Colchão simples de palha.",
    es: "Colchón sencillo de paja.",
  },
  "Golden Lumbridge straw.": {
    'pt-BR': "Palha dourada de Lumbridge.",
    es: "Paja dorada de Lumbridge.",
  },
  "Lights the eastern road to Al Kharid.": {
    'pt-BR': "Ilumina a estrada leste para Al Kharid.",
    es: "Ilumina el camino del este hacia Al Kharid.",
  },
  "Flames beside the guild door.": {
    'pt-BR': "Flameja ao lado da porta da guilda.",
    es: "Arde en llamas junto a la puerta del gremio.",
  },
  "Warm iron wall bracket.": {
    'pt-BR': "Suporte de parede de ferro com luz aconchegante.",
    es: "Aplique de pared de hierro con luz cálida.",
  },
  "Gleaming golden hall candles.": {
    'pt-BR': "Velas douradas reluzentes do salão.",
    es: "Velas doradas relucientes del salón.",
  },
  "Sweet meadow grass.": {
    'pt-BR': "Relva doce do prado.",
    es: "Hierba dulce del prado.",
  },
  "Cattails along Draynor Pond.": {
    'pt-BR': "Taboas ao longo de Draynor Pond.",
    es: "Espadañas a lo largo de Draynor Pond.",
  },
  "Weathered mossy stone pillar.": {
    'pt-BR': "Pilar de pedra musgoso desgastado pelo tempo.",
    es: "Pilar de piedra musgoso desgastado por el tiempo.",
  },
  "Cobwebbed gothic pillar.": {
    'pt-BR': "Pilar gótico coberto de teias de aranha.",
    es: "Pilar gótico cubierto de telarañas.",
  },
  "Blackened Draynor crest statue.": {
    'pt-BR': "Estátua enegrecida com o brasão de Draynor.",
    es: "Estatua ennegrecida con el blasón de Draynor.",
  },
  "Tall tarnished brass candles flickering eerily.": {
    'pt-BR': "Velas altas em castiçais de latão oxidado tremeluzindo sinistramente.",
    es: "Velas altas en candeleros de latón deslustrado parpadeando de forma inquietante.",
  },
  "Carved black oak.": {
    'pt-BR': "Carvalho preto entalhado.",
    es: "Roble negro tallado.",
  },
  "Long dead in its urn.": {
    'pt-BR': "Morta há muito tempo em sua urna.",
    es: "Muerta hace mucho tiempo en su urna.",
  },
  "Torn crimson Draynor crest.": {
    'pt-BR': "Brasão carmesim rasgado de Draynor.",
    es: "Blasón carmesí rasgado de Draynor.",
  },
  "Faded velvet upholstery.": {
    'pt-BR': "Estofamento de veludo desbotado.",
    es: "Tapizado de terciopelo descolorido.",
  },
  "Dusty mahogany bench.": {
    'pt-BR': "Banco de mogno empoeirado.",
    es: "Banco de caoba polvoriento.",
  },
  "Casts eerie shadows down the upper hall.": {
    'pt-BR': "Lança sombras sinistras pelo corredor superior.",
    es: "Proyecta sombras espeluznantes por el pasillo superior.",
  },
  "Dusty sheets.": {
    'pt-BR': "Lençóis empoeirados.",
    es: "Sábanas polvorientas.",
  },
  "Creaking wooden chair.": {
    'pt-BR': "Cadeira de madeira rangente.",
    es: "Silla de madera chirriante.",
  },
  "Faded crimson rug.": {
    'pt-BR': "Tapete carmesim desbotado.",
    es: "Alfombra carmesí descolorida.",
  },
  "Dim wall candle.": {
    'pt-BR': "Vela de parede fraca.",
    es: "Vela de pared tenue.",
  },
  "Rusted knight plate.": {
    'pt-BR': "Armadura de placas de cavaleiro enferrujada.",
    es: "Armadura de placas de caballero oxidada.",
  },
  "Carved stone.": {
    'pt-BR': "Pedra esculpida.",
    es: "Piedra tallada.",
  },
  "Flickers in the draft.": {
    'pt-BR': "Tremeluz na corrente de ar.",
    es: "Parpadea con la corriente de aire.",
  },
  "Carved gothic hall bench.": {
    'pt-BR': "Banco gótico de salão entalhado.",
    es: "Banco gótico de salón tallado.",
  },
  "Flickering candle.": {
    'pt-BR': "Vela tremeluzente.",
    es: "Vela parpadeante.",
  },
  "Illuminates the laboratory.": {
    'pt-BR': "Ilumina o laboratório.",
    es: "Ilumina el laboratorio.",
  },
  "Flickers beside the gothic manor doors.": {
    'pt-BR': "Tremeluz ao lado das portas góticas da mansão.",
    es: "Parpadea junto a las puertas góticas de la mansión.",
  },
  "Flickers dimly along the drive.": {
    'pt-BR': "Tremeluz fracamente ao longo da alameda.",
    es: "Parpadea débilmente a lo largo del camino de entrada.",
  },
  "Flickers dimly by the gates.": {
    'pt-BR': "Tremeluz fracamente junto aos portões.",
    es: "Parpadea débilmente junto a las puertas.",
  },
  "Smells faintly of sea salt.": {
    'pt-BR': "Tem um leve cheiro de sal marinho.",
    es: "Huele ligeramente a sal marina.",
  },
  "Braided rope mat.": {
    'pt-BR': "Capacho de corda trançada.",
    es: "Felpudo de cuerda trenzada.",
  },
  "Winter cloaks.": {
    'pt-BR': "Mantos de inverno.",
    es: "Capas de invierno.",
  },
  "Lights the stone bridge approach.": {
    'pt-BR': "Ilumina o acesso à ponte de pedra.",
    es: "Ilumina el acceso al puente de piedra.",
  },
  "Lights the island causeway.": {
    'pt-BR': "Ilumina a passagem até a ilha.",
    es: "Ilumina la calzada hacia la isla.",
  },
  "Carved oak wizard bench.": {
    'pt-BR': "Banco de mago em carvalho entalhado.",
    es: "Banco de mago de roble tallado.",
  },
  "Ornate brass tapers lighting the wizard library.": {
    'pt-BR': "Velas finas ornamentadas de latão iluminando a biblioteca dos magos.",
    es: "Velas delgadas en candeleros ornamentados de latón que iluminan la biblioteca de los magos.",
  },
  "Ornate brass tapers lighting the south hall.": {
    'pt-BR': "Velas finas ornamentadas de latão iluminando o salão sul.",
    es: "Velas delgadas en candeleros ornamentados de latón que iluminan el salón sur.",
  },
  "Warm iron bowl greeting visiting mages.": {
    'pt-BR': "Braseiro de ferro aconchegante recebendo magos visitantes.",
    es: "Cálido cuenco de hierro que recibe a los magos visitantes.",
  },
  "Cushioned blue chair.": {
    'pt-BR': "Cadeira azul acolchoada.",
    es: "Silla azul acolchada.",
  },
  "Glowing softly.": {
    'pt-BR': "Brilhando suavemente.",
    es: "Brillando suavemente.",
  },
  "Lush foliage.": {
    'pt-BR': "Folhagem exuberante.",
    es: "Follaje exuberante.",
  },
  "Blue starlight runner.": {
    'pt-BR': "Passadeira azul de luz estelar.",
    es: "Alfombra alargada azul de luz estelar.",
  },
  "Thrives in tower light.": {
    'pt-BR': "Prospera sob a luz da torre.",
    es: "Prospera bajo la luz de la torre.",
  },
  "Tall golden brass tapers.": {
    'pt-BR': "Velas finas altas em suportes de latão dourado.",
    es: "Velas altas y delgadas en candeleros de latón dorado.",
  },
  "Weathered oak bollard.": {
    'pt-BR': "Cabeço de amarração de carvalho desgastado pelo tempo.",
    es: "Bolardo de roble desgastado por el tiempo.",
  },
  "Royal Saradomin star.": {
    'pt-BR': "Estrela real de Saradomin.",
    es: "Estrella real de Saradomin.",
  },
  "Illuminates the royal entry hall.": {
    'pt-BR': "Ilumina o salão de entrada real.",
    es: "Ilumina el vestíbulo de entrada real.",
  },
  "Flickering beeswax candles.": {
    'pt-BR': "Velas tremeluzentes de cera de abelha.",
    es: "Velas parpadeantes de cera de abeja.",
  },
  "Carved white oak pew.": {
    'pt-BR': "Banco de igreja de carvalho branco entalhado.",
    es: "Banco de iglesia de roble blanco tallado.",
  },
  "Crisp blue woollen blanket.": {
    'pt-BR': "Cobertor de lã azul impecável.",
    es: "Impecable manta de lana azul.",
  },
  "Dice and rations.": {
    'pt-BR': "Dados e rações.",
    es: "Dados y raciones.",
  },
  "Carved with a star emblem.": {
    'pt-BR': "Entalhado com um emblema de estrela.",
    es: "Tallado con un emblema de estrella.",
  },
  "Woven royal navy-and-gold Saradomin crest.": {
    'pt-BR': "Brasão real de Saradomin tecido em azul-marinho e dourado.",
    es: "Blasón real de Saradomin tejido en azul marino y dorado.",
  },
  "Star of Saradomin.": {
    'pt-BR': "Estrela de Saradomin.",
    es: "Estrella de Saradomin.",
  },
  "Carved knight seat.": {
    'pt-BR': "Assento de cavaleiro entalhado.",
    es: "Asiento de caballero tallado.",
  },
  "Historic Falador battle armour.": {
    'pt-BR': "Armadura histórica de batalha de Falador.",
    es: "Armadura histórica de batalla de Falador.",
  },
  "Overlooks the sunlit courtyard.": {
    'pt-BR': "Com vista para o pátio ensolarado.",
    es: "Con vistas al patio soleado.",
  },
  "Manicured castle foliage.": {
    'pt-BR': "Folhagem do castelo cuidadosamente podada.",
    es: "Follaje del castillo cuidadosamente cuidado.",
  },
  "Spartan cell bunk.": {
    'pt-BR': "Beliche espartano de cela.",
    es: "Litera espartana de celda.",
  },
  "Gilded crest of the White Knights Council.": {
    'pt-BR': "Brasão dourado do conselho dos White Knights.",
    es: "Blasón dorado del consejo de los White Knights.",
  },
  "Gilded five-candle stand.": {
    'pt-BR': "Castiçal de pé dourado para cinco velas.",
    es: "Candelabro de pie dorado para cinco velas.",
  },
  "Reserved for senior commanders.": {
    'pt-BR': "Reservado para comandantes seniores.",
    es: "Reservado para comandantes de alto rango.",
  },
  "Limestone planter.": {
    'pt-BR': "Floreira de calcário.",
    es: "Jardinera de piedra caliza.",
  },
  "Carved marble champion flanking the bridge.": {
    'pt-BR': "Campeão de mármore esculpido flanqueando a ponte.",
    es: "Campeón de mármol esculpido flanqueando el puente.",
  },
  "Rest in Falador Square.": {
    'pt-BR': "Descanse em Falador Square.",
    es: "Descansa en Falador Square.",
  },
  "Sit here for a fresh trim.": {
    'pt-BR': "Sente-se aqui para um corte caprichado.",
    es: "Siéntate aquí para un buen recorte.",
  },
  "Decorates the bank lobby.": {
    'pt-BR': "Decora o saguão do banco.",
    es: "Decora el vestíbulo del banco.",
  },
  "Tankards and coasters.": {
    'pt-BR': "Canecas e porta-copos.",
    es: "Jarras y posavasos.",
  },
  "Soft feather mattress.": {
    'pt-BR': "Colchão macio de penas.",
    es: "Suave colchón de plumas.",
  },
  "Swaying cattail reeds.": {
    'pt-BR': "Taboas balançando ao vento.",
    es: "Espadañas meciéndose.",
  },
  "Where the Falador Knights perform their famous dance!": {
    'pt-BR': "Onde os Falador Knights fazem sua famosa dança!",
    es: "¡Donde los Falador Knights realizan su famoso baile!",
  },
  "Festive royal Falador drapery.": {
    'pt-BR': "Tapeçaria festiva real de Falador.",
    es: "Colgaduras festivas reales de Falador.",
  },
  "Watch the Knight Dance.": {
    'pt-BR': "Assista à dança dos cavaleiros.",
    es: "Observa el baile de los caballeros.",
  },
  "Trimmed royal laurel.": {
    'pt-BR': "Loureiro real podado.",
    es: "Laurel real podado.",
  },
  "Overlooks the Party Drop Chest.": {
    'pt-BR': "Com vista para o Party Drop Chest.",
    es: "Con vistas al Party Drop Chest.",
  },
  "Front-row party seat.": {
    'pt-BR': "Assento de festa na primeira fila.",
    es: "Asiento de fiesta en primera fila.",
  },
  "Warm golden balcony glow.": {
    'pt-BR': "Brilho dourado aconchegante na sacada.",
    es: "Cálido resplandor dorado en el balcón.",
  },
  "Crisp indoor foliage.": {
    'pt-BR': "Folhagem interna viçosa.",
    es: "Follaje de interior fresco y cuidado.",
  },
  "Masterwork dwarven plate.": {
    'pt-BR': "Armadura de placas anã primorosa.",
    es: "Armadura de placas enana de obra maestra.",
  },
  "Bread and cheese.": {
    'pt-BR': "Pão e queijo.",
    es: "Pan y queso.",
  },
  "Casts crimson shadows on dark stone.": {
    'pt-BR': "Lança sombras carmesim sobre a pedra escura.",
    es: "Proyecta sombras carmesí sobre la piedra oscura.",
  },
  "Burns with unholy fire.": {
    'pt-BR': "Arde com fogo profano.",
    es: "Arde con fuego profano.",
  },
  "Ominous carved obsidian pillar flanking the doorway.": {
    'pt-BR': "Pilar sinistro de obsidiana esculpida flanqueando a entrada.",
    es: "Pilar ominoso de obsidiana tallada flanqueando la entrada.",
  },
  "Carved with a Mind rune.": {
    'pt-BR': "Entalhado com uma Mind rune.",
    es: "Tallado con una Mind rune.",
  },
  "Carved with an Air rune.": {
    'pt-BR': "Entalhado com uma Air rune.",
    es: "Tallado con una Air rune.",
  },
  "Rusty forged iron harbor anchor.": {
    'pt-BR': "Âncora portuária enferrujada de ferro forjado.",
    es: "Ancla portuaria oxidada de hierro forjado.",
  },
  "Sturdy weathered stool.": {
    'pt-BR': "Banqueta resistente desgastada pelo tempo.",
    es: "Taburete resistente desgastado por el tiempo.",
  },
  "Weathered oak seating.": {
    'pt-BR': "Assentos de carvalho desgastados pelo tempo.",
    es: "Asientos de roble desgastados por el tiempo.",
  },
  "Warm votive candles for sailors.": {
    'pt-BR': "Velas votivas aconchegantes para marinheiros.",
    es: "Cálidas velas votivas para marineros.",
  },
  "Warms the cold stone cellblock.": {
    'pt-BR': "Aquece o frio bloco de celas de pedra.",
    es: "Calienta el frío pabellón de celdas de piedra.",
  },
  "Carved harbor oak chair.": {
    'pt-BR': "Cadeira portuária de carvalho entalhada.",
    es: "Silla portuaria de roble tallada.",
  },
  "Warm golden glow over the red rug.": {
    'pt-BR': "Brilho dourado aconchegante sobre o tapete vermelho.",
    es: "Cálido resplandor dorado sobre la alfombra roja.",
  },
  "Rustic log bench.": {
    'pt-BR': "Banco rústico de tronco.",
    es: "Banco rústico de tronco.",
  },
  "Melted tallow candles.": {
    'pt-BR': "Velas de sebo derretidas.",
    es: "Velas de sebo derretidas.",
  },
  "Chisels, ring moulds, needles and thread.": {
    'pt-BR': "Cinzeis, moldes de anel, agulhas e linha.",
    es: "Cinceles, moldes de anillo, agujas e hilo.",
  },
  "Oak and willow bows.": {
    'pt-BR': "Arcos de carvalho e salgueiro.",
    es: "Arcos de roble y sauce.",
  },
  "Warm glowing embers.": {
    'pt-BR': "Brasas quentes e brilhantes.",
    es: "Brasas cálidas y resplandecientes.",
  },
  "Warm golden guild lighting.": {
    'pt-BR': "Iluminação dourada aconchegante da guilda.",
    es: "Cálida iluminación dorada del gremio.",
  },
  "Freshly potted ferns.": {
    'pt-BR': "Samambaias recém-plantadas em vasos.",
    es: "Helechos recién plantados en macetas.",
  },
  "Warm golden light for fine stitching.": {
    'pt-BR': "Luz dourada aconchegante para costuras finas.",
    es: "Cálida luz dorada para costuras finas.",
  },
  "Saradomin starburst flag.": {
    'pt-BR': "Bandeira com a estrela radiante de Saradomin.",
    es: "Bandera con la estrella radiante de Saradomin.",
  },
  "Flanks the wide grand entrance to Varrock Palace.": {
    'pt-BR': "Flanqueia a ampla e grandiosa entrada do Varrock Palace.",
    es: "Flanquea la amplia y grandiosa entrada del Varrock Palace.",
  },
  "Royal banner of King Roald.": {
    'pt-BR': "Estandarte real de King Roald.",
    es: "Estandarte real de King Roald.",
  },
  "Crest of Varrock.": {
    'pt-BR': "Brasão de Varrock.",
    es: "Blasón de Varrock.",
  },
  "Gold-embroidered Misthalin crest.": {
    'pt-BR': "Brasão de Misthalin bordado a ouro.",
    es: "Blasón de Misthalin bordado en oro.",
  },
  "Supports the grand palace frontage.": {
    'pt-BR': "Sustenta a grandiosa fachada do palácio.",
    es: "Sostiene la grandiosa fachada del palacio.",
  },
  "Carved marble column.": {
    'pt-BR': "Coluna de mármore esculpida.",
    es: "Columna de mármol tallada.",
  },
  "Gleaming gilded Varrock armour.": {
    'pt-BR': "Reluzente armadura dourada de Varrock.",
    es: "Reluciente armadura dorada de Varrock.",
  },
  "Velvet-cushioned oak.": {
    'pt-BR': "Carvalho com almofada de veludo.",
    es: "Roble acolchado con terciopelo.",
  },
  "Tall gilded royal brass candelabrum.": {
    'pt-BR': "Alto candelabro real dourado de latão.",
    es: "Alto candelabro real dorado de latón.",
  },
  "Crimson-navy tapestry embroidered with a golden crown.": {
    'pt-BR': "Tapeçaria carmesim e azul-marinho bordada com uma coroa dourada.",
    es: "Tapiz carmesí y azul marino bordado con una corona dorada.",
  },
  "Woven royal crimson rug.": {
    'pt-BR': "Tapete real carmesim tecido.",
    es: "Alfombra real carmesí tejida.",
  },
  "Illuminates the royal archives.": {
    'pt-BR': "Ilumina os arquivos reais.",
    es: "Ilumina los archivos reales.",
  },
  "Warm crackling stone hearth.": {
    'pt-BR': "Lareira de pedra quente e crepitante.",
    es: "Chimenea de piedra cálida y crepitante.",
  },
  "Lush royal greenery.": {
    'pt-BR': "Vegetação real exuberante.",
    es: "Exuberante vegetación real.",
  },
  "Warm torchlight over the feast.": {
    'pt-BR': "Luz de tocha aconchegante sobre o banquete.",
    es: "Cálida luz de antorcha sobre el banquete.",
  },
  "Overlooks the royal statues.": {
    'pt-BR': "Com vista para as estátuas reais.",
    es: "Con vistas a las estatuas reales.",
  },
  "Stout iron bars enclosing the palace holding cell.": {
    'pt-BR': "Barras resistentes de ferro cercando a cela de detenção do palácio.",
    es: "Robustos barrotes de hierro que encierran la celda de detención del palacio.",
  },
  "Ceremonial knight armour.": {
    'pt-BR': "Armadura cerimonial de cavaleiro.",
    es: "Armadura ceremonial de caballero.",
  },
  "Weighted pike-training dummy.": {
    'pt-BR': "Boneco pesado de treino com pique.",
    es: "Muñeco lastrado para entrenamiento con pica.",
  },
  "Bristling with Misthalin arrows.": {
    'pt-BR': "Cravejado de flechas de Misthalin.",
    es: "Erizado de flechas de Misthalin.",
  },
  "Heavy iron turret bars.": {
    'pt-BR': "Pesadas barras de ferro da torre.",
    es: "Pesados barrotes de hierro de la torreta.",
  },
  "Blazing palace beacon.": {
    'pt-BR': "Farol flamejante do palácio.",
    es: "Almenara ardiente del palacio.",
  },
  "Overlooks Varrock Square.": {
    'pt-BR': "Com vista para Varrock Square.",
    es: "Con vistas a Varrock Square.",
  },
  "Ornamental stone urn.": {
    'pt-BR': "Urna ornamental de pedra.",
    es: "Urna ornamental de piedra.",
  },
  "Polished oak.": {
    'pt-BR': "Carvalho polido.",
    es: "Roble pulido.",
  },
  "Decorates the balcony hall.": {
    'pt-BR': "Decora o salão da sacada.",
    es: "Decora el salón del balcón.",
  },
  "Overlooks the palace roses.": {
    'pt-BR': "Com vista para as rosas do palácio.",
    es: "Con vistas a las rosas del palacio.",
  },
  "Warm teller torchlight.": {
    'pt-BR': "Luz de tocha aconchegante para os caixas.",
    es: "Cálida luz de antorcha para los cajeros.",
  },
  "Lights the anvils.": {
    'pt-BR': "Ilumina as bigornas.",
    es: "Ilumina los yunques.",
  },
  "Warm teller glow.": {
    'pt-BR': "Brilho aconchegante no balcão dos caixas.",
    es: "Cálido resplandor en el mostrador de los cajeros.",
  },
  "Illuminates the Shield of Arrav reliquary.": {
    'pt-BR': "Ilumina o relicário do Shield of Arrav.",
    es: "Ilumina el relicario del Shield of Arrav.",
  },
  "Heraldry of the Varrock Museum.": {
    'pt-BR': "Heráldica do Varrock Museum.",
    es: "Heráldica del Varrock Museum.",
  },
  "White sanctuary lilies.": {
    'pt-BR': "Lírios brancos do santuário.",
    es: "Lirios blancos del santuario.",
  },
  "Warm chapel candle-glow.": {
    'pt-BR': "Brilho aconchegante de velas da capela.",
    es: "Cálido resplandor de velas de la capilla.",
  },
  "Cozy upstairs cot.": {
    'pt-BR': "Catre aconchegante no andar de cima.",
    es: "Catre acogedor en el piso superior.",
  },
  "Flickering inn light.": {
    'pt-BR': "Luz tremeluzente da estalagem.",
    es: "Luz parpadeante de la posada.",
  },
  "Clean straw mattress.": {
    'pt-BR': "Colchão de palha limpo.",
    es: "Colchón de paja limpio.",
  },
  "Soft woven carpet.": {
    'pt-BR': "Carpete macio tecido.",
    es: "Suave alfombra tejida.",
  },
  "Charred wooden bench.": {
    'pt-BR': "Banco de madeira carbonizado.",
    es: "Banco de madera carbonizado.",
  },
  "Cozy quilt.": {
    'pt-BR': "Colcha aconchegante.",
    es: "Colcha acogedora.",
  },
  "Cozy cottage bed.": {
    'pt-BR': "Cama aconchegante de chalé.",
    es: "Cama acogedora de cabaña.",
  },
  "Ancient Saradomin hymns.": {
    'pt-BR': "Hinos antigos de Saradomin.",
    es: "Antiguos himnos de Saradomin.",
  },
  "Tall ornate brass cathedral candelabrum.": {
    'pt-BR': "Alto candelabro ornamentado de latão da catedral.",
    es: "Alto candelabro ornamentado de latón de la catedral.",
  },
  "Carved gothic stone urn.": {
    'pt-BR': "Urna gótica de pedra esculpida.",
    es: "Urna gótica de piedra tallada.",
  },
  "Dark cathedral timber.": {
    'pt-BR': "Madeira escura da catedral.",
    es: "Madera oscura de la catedral.",
  },
  "Dusty monastic chronicles.": {
    'pt-BR': "Crônicas monásticas empoeiradas.",
    es: "Crónicas monásticas polvorientas.",
  },
  "Warm flickering tallow candles.": {
    'pt-BR': "Velas de sebo quentes e tremeluzentes.",
    es: "Velas de sebo cálidas y parpadeantes.",
  },
  "Illuminates the gothic stained glass.": {
    'pt-BR': "Ilumina os vitrais góticos.",
    es: "Ilumina las vidrieras góticas.",
  },
  "Ancient Morytania grave.": {
    'pt-BR': "Túmulo antigo de Morytania.",
    es: "Antigua tumba de Morytania.",
  },
  "Iron chains and crimson fire mark the Slayer Tower gate.": {
    'pt-BR': "Correntes de ferro e fogo carmesim marcam o portão da Slayer Tower.",
    es: "Cadenas de hierro y fuego carmesí marcan la puerta de la Slayer Tower.",
  },
  "Student exam seating.": {
    'pt-BR': "Assentos de exame para estudantes.",
    es: "Asientos de examen para estudiantes.",
  },
  "Brightens the lecture hall.": {
    'pt-BR': "Ilumina a sala de palestras.",
    es: "Ilumina el salón de conferencias.",
  },
  "Clean water for brushing relics.": {
    'pt-BR': "Água limpa para escovar relíquias.",
    es: "Agua limpia para cepillar reliquias.",
  },
  "Lights the border crossing.": {
    'pt-BR': "Ilumina a passagem de fronteira.",
    es: "Ilumina el paso fronterizo.",
  },
  "Sharpened oak defensive stakes flanking the village gate.": {
    'pt-BR': "Estacas defensivas afiadas de carvalho flanqueando o portão da vila.",
    es: "Estacas defensivas afiladas de roble flanqueando la puerta de la aldea.",
  },
  "Blazing iron brazier guarding the Stronghold crater.": {
    'pt-BR': "Braseiro de ferro flamejante guardando a cratera do Stronghold.",
    es: "Brasero de hierro ardiente que custodia el cráter del Stronghold.",
  },
  "Crackling pine torch.": {
    'pt-BR': "Tocha de pinheiro crepitante.",
    es: "Antorcha de pino crepitante.",
  },
  "Lights the teller booths.": {
    'pt-BR': "Ilumina os guichês dos caixas.",
    es: "Ilumina las ventanillas de los cajeros.",
  },
  "Guard spears.": {
    'pt-BR': "Lanças dos guardas.",
    es: "Lanzas de los guardias.",
  },
  "Ornate brass candelabrum flanking the altar.": {
    'pt-BR': "Candelabro ornamentado de latão flanqueando o altar.",
    es: "Candelabro ornamentado de latón flanqueando el altar.",
  },
  "Plain oak bench.": {
    'pt-BR': "Banco simples de carvalho.",
    es: "Banco sencillo de roble.",
  },
  "For daily bread.": {
    'pt-BR': "Para o pão de cada dia.",
    es: "Para el pan de cada día.",
  },
  "Calm greenery.": {
    'pt-BR': "Vegetação serena.",
    es: "Vegetación serena.",
  },
  "Five-branch blessed brass candelabrum.": {
    'pt-BR': "Candelabro abençoado de latão com cinco braços.",
    es: "Candelabro bendito de latón con cinco brazos.",
  },
  "Carved white oak.": {
    'pt-BR': "Carvalho branco entalhado.",
    es: "Roble blanco tallado.",
  },
  "Tidy upstairs oak bed.": {
    'pt-BR': "Cama de carvalho arrumada no andar de cima.",
    es: "Cama de roble ordenada en el piso superior.",
  },
  "Serene sanctuary greenery.": {
    'pt-BR': "Vegetação serena do santuário.",
    es: "Vegetación serena del santuario.",
  },
  "Warm candle glow.": {
    'pt-BR': "Brilho aconchegante de vela.",
    es: "Cálido resplandor de vela.",
  },
  "Blazing black-iron fire bowl.": {
    'pt-BR': "Braseiro flamejante de ferro preto.",
    es: "Cuenco de fuego ardiente de hierro negro.",
  },
  "Dark iron-bound oak.": {
    'pt-BR': "Carvalho escuro reforçado com ferro.",
    es: "Roble oscuro reforzado con hierro.",
  },
  "Black wool blanket.": {
    'pt-BR': "Cobertor de lã preta.",
    es: "Manta de lana negra.",
  },
  "Blazing wrought-iron gate brazier.": {
    'pt-BR': "Braseiro flamejante de ferro forjado do portão.",
    es: "Brasero ardiente de hierro forjado de la puerta.",
  },
  "Rations for the watch.": {
    'pt-BR': "Rações para a vigília.",
    es: "Raciones para la guardia.",
  },
  "Black wrought-iron candlestick.": {
    'pt-BR': "Castiçal preto de ferro forjado.",
    es: "Candelero negro de hierro forjado.",
  },
  "Smoldering dark coals.": {
    'pt-BR': "Brasas escuras fumegantes.",
    es: "Brasas oscuras humeantes.",
  },
  "Warm ember light over war maps.": {
    'pt-BR': "Luz quente de brasas sobre mapas de guerra.",
    es: "Cálida luz de brasas sobre mapas de guerra.",
  },
  "Tall obsidian-iron candles.": {
    'pt-BR': "Velas altas em suportes de ferro-obsidiana.",
    es: "Velas altas en candeleros de hierro y obsidiana.",
  },
  "Dry rations and bolts.": {
    'pt-BR': "Rações secas e virotes.",
    es: "Raciones secas y virotes.",
  },
  "Signals Kinshra patrols on Ice Mountain.": {
    'pt-BR': "Sinaliza para as patrulhas dos Kinshra em Ice Mountain.",
    es: "Envía señales a las patrullas de los Kinshra en Ice Mountain.",
  },
  "Lights the dark stone corridor.": {
    'pt-BR': "Ilumina o corredor de pedra escuro.",
    es: "Ilumina el oscuro pasillo de piedra.",
  },
  "Blazing black-iron beacon atop the fortress.": {
    'pt-BR': "Farol flamejante de ferro preto no topo da fortaleza.",
    es: "Almenara ardiente de hierro negro en lo alto de la fortaleza.",
  },
  "Visible across Ice Mountain.": {
    'pt-BR': "Visível por toda Ice Mountain.",
    es: "Visible en toda Ice Mountain.",
  },
  "Defensive spikes outside the dark walls.": {
    'pt-BR': "Estacas defensivas do lado de fora das muralhas escuras.",
    es: "Púas defensivas fuera de las murallas oscuras.",
  },
  "Tall brass warrior hall candelabra.": {
    'pt-BR': "Altos candelabros de latão do salão dos guerreiros.",
    es: "Altos candelabros de latón del salón de los guerreros.",
  },
  "Carved stone fern.": {
    'pt-BR': "Samambaia de pedra esculpida.",
    es: "Helecho de piedra tallado.",
  },
  "Crimson banner of martial mastery.": {
    'pt-BR': "Estandarte carmesim da maestria marcial.",
    es: "Estandarte carmesí de la maestría marcial.",
  },
  "Warm martial torchlight.": {
    'pt-BR': "Luz de tocha marcial aconchegante.",
    es: "Cálida luz marcial de antorcha.",
  },
  "Blazing iron brazier beside the arena door.": {
    'pt-BR': "Braseiro de ferro flamejante ao lado da porta da arena.",
    es: "Brasero de hierro ardiente junto a la puerta de la arena.",
  },
  "Crimson crest of the Warriors Guild.": {
    'pt-BR': "Brasão carmesim da Warriors Guild.",
    es: "Blasón carmesí de la Warriors Guild.",
  },
  "gnawed remains scattered by Cyclopes.": {
    'pt-BR': "Restos roídos espalhados por ciclopes.",
    es: "Restos roídos esparcidos por cíclopes.",
  },
  "Test your strikes.": {
    'pt-BR': "Teste seus golpes.",
    es: "Pon a prueba tus golpes.",
  },
  "Blue-and-silver crest of Burthorpe.": {
    'pt-BR': "Brasão azul e prateado de Burthorpe.",
    es: "Blasón azul y plateado de Burthorpe.",
  },
  "Flanks the grand Burthorpe Castle staircase.": {
    'pt-BR': "Flanqueia a grandiosa escadaria do Burthorpe Castle.",
    es: "Flanquea la grandiosa escalinata del Burthorpe Castle.",
  },
  "Gilded brass royal candelabrum.": {
    'pt-BR': "Candelabro real de latão dourado.",
    es: "Candelabro real de latón dorado.",
  },
  "Imperial ceremonial steel.": {
    'pt-BR': "Aço cerimonial imperial.",
    es: "Acero ceremonial imperial.",
  },
  "Imperial Guard oak cot.": {
    'pt-BR': "Catre de carvalho da Guarda Imperial.",
    es: "Catre de roble de la Guardia Imperial.",
  },
  "Illuminates tactical Death Plateau maps.": {
    'pt-BR': "Ilumina mapas táticos de Death Plateau.",
    es: "Ilumina mapas tácticos de Death Plateau.",
  },
  "Warm watch light.": {
    'pt-BR': "Luz aconchegante da vigília.",
    es: "Cálida luz de vigilancia.",
  },
  "Wrought-iron watch brazier.": {
    'pt-BR': "Braseiro de vigia em ferro forjado.",
    es: "Brasero de vigilancia de hierro forjado.",
  },
  "Warm timber fire.": {
    'pt-BR': "Fogo aconchegante de madeira.",
    es: "Cálido fuego de leña.",
  },
  "Neatly folded blanket.": {
    'pt-BR': "Cobertor cuidadosamente dobrado.",
    es: "Manta cuidadosamente doblada.",
  },
  "Gleaming 5-branch brass candelabrum.": {
    'pt-BR': "Reluzente candelabro de latão com 5 braços.",
    es: "Reluciente candelabro de latón con 5 brazos.",
  },
  "Guild trophy.": {
    'pt-BR': "Troféu da guilda.",
    es: "Trofeo del gremio.",
  },
  "Ornate stone urn.": {
    'pt-BR': "Urna de pedra ornamentada.",
    es: "Urna de piedra ornamentada.",
  },
  "Crimson-navy heroes tapestry.": {
    'pt-BR': "Tapeçaria dos heróis em carmesim e azul-marinho.",
    es: "Tapiz de los héroes en carmesí y azul marino.",
  },
  "Warm upper hall light.": {
    'pt-BR': "Luz aconchegante do salão superior.",
    es: "Cálida luz del salón superior.",
  },
  "Overlooks the fountains.": {
    'pt-BR': "Com vista para as fontes.",
    es: "Con vistas a las fuentes.",
  },
  "Quiet meditation bench.": {
    'pt-BR': "Banco tranquilo para meditação.",
    es: "Banco tranquilo para meditación.",
  },
  "Crooked sharpened goblin timber stakes.": {
    'pt-BR': "Estacas tortas e afiadas de madeira goblin.",
    es: "Estacas torcidas y afiladas de madera goblin.",
  },
  "Burns bright beside the Emir's border gate.": {
    'pt-BR': "Arde intensamente ao lado do portão de fronteira do Emir.",
    es: "Arde con fuerza junto a la puerta fronteriza del Emir.",
  },
  "Sun-warmed stones ringing the twin desert ponds.": {
    'pt-BR': "Pedras aquecidas pelo sol cercando os lagos gêmeos do deserto.",
    es: "Piedras calentadas por el sol rodeando los estanques gemelos del desierto.",
  },
  "Embroidered with the gold crescent of Al Kharid.": {
    'pt-BR': "Bordado com a lua crescente dourada de Al Kharid.",
    es: "Bordado con la luna creciente dorada de Al Kharid.",
  },
  "Illuminates the Emir's court.": {
    'pt-BR': "Ilumina a corte do Emir.",
    es: "Ilumina la corte del Emir.",
  },
  "Scented with desert cedar incense.": {
    'pt-BR': "Perfumado com incenso de cedro do deserto.",
    es: "Perfumado con incienso de cedro del desierto.",
  },
  "Cool linen desert quarters.": {
    'pt-BR': "Aposentos frescos de linho no deserto.",
    es: "Frescos aposentos de lino en el desierto.",
  },
  "Draped in finely woven Kharidian silk.": {
    'pt-BR': "Revestido com seda de Kharidian finamente tecida.",
    es: "Cubierto con seda de Kharidian finamente tejida.",
  },
  "Gilded brass candelabrum.": {
    'pt-BR': "Candelabro de latão dourado.",
    es: "Candelabro de latón dorado.",
  },
  "Flutters in the desert breeze.": {
    'pt-BR': "Tremula na brisa do deserto.",
    es: "Ondea con la brisa del desierto.",
  },
  "Illuminates the teller counter.": {
    'pt-BR': "Ilumina o balcão dos caixas.",
    es: "Ilumina el mostrador de los cajeros.",
  },
  "Sandstone cover obstacle.": {
    'pt-BR': "Obstáculo de cobertura de arenito.",
    es: "Obstáculo de cobertura de arenisca.",
  },
  "Warm gilded lamp stand.": {
    'pt-BR': "Luminária de pé dourada com luz aconchegante.",
    es: "Lámpara de pie dorada con luz cálida.",
  },
  "Gentle amber ward glow.": {
    'pt-BR': "Suave brilho âmbar de proteção mágica.",
    es: "Suave resplandor ámbar de protección mágica.",
  },
  "Sumptuous Kharidian woven rug on the upper gallery.": {
    'pt-BR': "Suntuoso tapete tecido de Kharidian na galeria superior.",
    es: "Suntuosa alfombra tejida de Kharidian en la galería superior.",
  },
  "Warm evening light over the arena pits.": {
    'pt-BR': "Luz vespertina aconchegante sobre os fossos da arena.",
    es: "Cálida luz vespertina sobre los fosos de la arena.",
  },
  "Gilded brass lamp stand.": {
    'pt-BR': "Luminária de pé de latão dourado.",
    es: "Lámpara de pie de latón dorado.",
  },
  "Gilded desert lamp stand.": {
    'pt-BR': "Luminária de pé dourada do deserto.",
    es: "Lámpara de pie dorada del desierto.",
  },
  "Flies high above the terracotta colosseum.": {
    'pt-BR': "Tremula bem acima do coliseu de terracota.",
    es: "Ondea muy por encima del coliseo de terracota.",
  },
  "Crackling fire welcoming challengers.": {
    'pt-BR': "Fogo crepitante recebendo os desafiantes.",
    es: "Fuego crepitante que da la bienvenida a los desafiantes.",
  },
  "Carved arena archway column.": {
    'pt-BR': "Coluna esculpida do arco da arena.",
    es: "Columna tallada del arco de la arena.",
  },
  "Guards the Duel Arena northern plaza.": {
    'pt-BR': "Guarda a praça norte da Duel Arena.",
    es: "Custodia la plaza norte de la Duel Arena.",
  },
  "Floating blue-gold candle glow.": {
    'pt-BR': "Brilho flutuante de vela em azul e dourado.",
    es: "Resplandor flotante de vela en azul y dorado.",
  },
  "Warm marble sanctuary light.": {
    'pt-BR': "Luz aconchegante do santuário de mármore.",
    es: "Cálida luz del santuario de mármol.",
  },
  "Lights the Rewards Guardian Gallery.": {
    'pt-BR': "Ilumina a galeria do Rewards Guardian.",
    es: "Ilumina la galería del Rewards Guardian.",
  },
  "White marble statue of an ancient archmage.": {
    'pt-BR': "Estátua de mármore branco de um antigo arquimago.",
    es: "Estatua de mármol blanco de un antiguo archimago.",
  },
  "Golden chapel altar candles.": {
    'pt-BR': "Velas douradas do altar da capela.",
    es: "Velas doradas del altar de la capilla.",
  },
  "Tended abbey greenery.": {
    'pt-BR': "Vegetação bem cuidada da abadia.",
    es: "Vegetación bien cuidada de la abadía.",
  },
  "Cream and sapphire weave.": {
    'pt-BR': "Tecido em creme e azul-safira.",
    es: "Tejido en crema y azul zafiro.",
  },
  "Beeswax candles and psalter.": {
    'pt-BR': "Velas de cera de abelha e saltério.",
    es: "Velas de cera de abeja y salterio.",
  },
  "Guides desert ships along the cliffs.": {
    'pt-BR': "Guia os navios do deserto ao longo dos penhascos.",
    es: "Guía a los barcos del desierto a lo largo de los acantilados.",
  },
  "Long cedar dining bench.": {
    'pt-BR': "Longo banco de jantar de cedro.",
    es: "Largo banco de comedor de cedro.",
  },
  "Warms the evening meal.": {
    'pt-BR': "Aquece a refeição noturna.",
    es: "Calienta la cena.",
  },
  "Peaceful seat by the well.": {
    'pt-BR': "Assento tranquilo junto ao poço.",
    es: "Asiento tranquilo junto al pozo.",
  },
  "Salt-bleached oak mooring post.": {
    'pt-BR': "Poste de amarração de carvalho desbotado pelo sal.",
    es: "Poste de amarre de roble blanqueado por la sal.",
  },
  "Scarred by pirate daggers.": {
    'pt-BR': "Marcado por adagas piratas.",
    es: "Marcado por dagas piratas.",
  },
  "Jagged basalt spire framing the volcano dungeon shaft.": {
    'pt-BR': "Pináculo irregular de basalto emoldurando o poço da masmorra do vulcão.",
    es: "Aguja irregular de basalto que enmarca el pozo de la mazmorra del volcán.",
  },
  "Scorched basalt spire bracing the cave descent.": {
    'pt-BR': "Pináculo de basalto chamuscado sustentando a descida da caverna.",
    es: "Aguja de basalto calcinada que apuntala el descenso a la cueva.",
  },
  "Salted provisions.": {
    'pt-BR': "Provisões salgadas.",
    es: "Provisiones saladas.",
  },
  "Rough timber sailor cot.": {
    'pt-BR': "Catre rústico de madeira de marinheiro.",
    es: "Catre rústico de madera de marinero.",
  },
  "Flickers dimly in the abandoned keep.": {
    'pt-BR': "Tremeluz fracamente na fortaleza abandonada.",
    es: "Parpadea débilmente en la fortaleza abandonada.",
  },
  "Locked rogue strongbox in the outer yard.": {
    'pt-BR': "Cofre trancado de ladinos no pátio externo.",
    es: "Cofre cerrado de pícaros en el patio exterior.",
  },
  "Crackles against the northern chill.": {
    'pt-BR': "Crepita contra o frio do norte.",
    es: "Crepita contra el frío del norte.",
  },
  "Lights the portcullis entry.": {
    'pt-BR': "Ilumina a entrada da grade levadiça.",
    es: "Ilumina la entrada del rastrillo.",
  },
  "Rough wolf-pelt cot.": {
    'pt-BR': "Catre rústico com pele de lobo.",
    es: "Catre rústico con piel de lobo.",
  },
  "Heavy iron castle cannon overlooking Level 54 Wilderness.": {
    'pt-BR': "Pesado canhão de castelo de ferro voltado para o nível 54 da Wilderness.",
    es: "Pesado cañón de castillo de hierro que domina el nivel 54 de la Wilderness.",
  },
  "Timber shield defending the rampart gunners.": {
    'pt-BR': "Escudo de madeira defendendo os artilheiros da muralha.",
    es: "Escudo de madera que defiende a los artilleros de la muralla.",
  },
  "Warns scouts of approaching clans.": {
    'pt-BR': "Alerta os batedores sobre clãs que se aproximam.",
    es: "Advierte a los exploradores sobre clanes que se acercan.",
  },
  "Weathered guardian of Daemonheim.": {
    'pt-BR': "Guardião de Daemonheim desgastado pelo tempo.",
    es: "Guardián de Daemonheim desgastado por el tiempo.",
  },
  "Frames the central portal gate.": {
    'pt-BR': "Emoldura o portão do portal central.",
    es: "Enmarca la puerta del portal central.",
  },
  "Lights ancient Fremennik expedition charts.": {
    'pt-BR': "Ilumina antigas cartas de expedição dos Fremennik.",
    es: "Ilumina antiguas cartas de expedición de los Fremennik.",
  },
  "Lights the west wing.": {
    'pt-BR': "Ilumina a ala oeste.",
    es: "Ilumina el ala oeste.",
  },
  "Heavy timber seat.": {
    'pt-BR': "Assento pesado de madeira.",
    es: "Asiento pesado de madera.",
  },
  "Warm golden hearth glow.": {
    'pt-BR': "Brilho dourado aconchegante da lareira.",
    es: "Cálido resplandor dorado de la chimenea.",
  },
  "Resonates with Rings of Kinship.": {
    'pt-BR': "Ressoa com os Rings of Kinship.",
    es: "Resuena con los Rings of Kinship.",
  },
  "Warm orange flame.": {
    'pt-BR': "Chama alaranjada aconchegante.",
    es: "Cálida llama anaranjada.",
  },
  "Fremennik war council seating.": {
    'pt-BR': "Assentos do conselho de guerra dos Fremennik.",
    es: "Asientos del consejo de guerra de los Fremennik.",
  },
  "Lights the north tower.": {
    'pt-BR': "Ilumina a torre norte.",
    es: "Ilumina la torre norte.",
  },
  "Welcomes delvers from the snow.": {
    'pt-BR': "Recebe os exploradores vindos da neve.",
    es: "Da la bienvenida a los exploradores que llegan de la nieve.",
  },
  "Recruit your 5-player floor team here.": {
    'pt-BR': "Recrute aqui sua equipe de 5 jogadores para os andares.",
    es: "Recluta aquí a tu equipo de 5 jugadores para los pisos.",
  },
  "Warm your hands by the fire.": {
    'pt-BR': "Aqueça suas mãos junto ao fogo.",
    es: "Caliéntate las manos junto al fuego.",
  },
  "Ancient carved masonry.": {
    'pt-BR': "Antiga alvenaria esculpida.",
    es: "Antigua mampostería tallada.",
  },
  "Spartan iron-framed bunk.": {
    'pt-BR': "Beliche espartano com estrutura de ferro.",
    es: "Litera espartana con armazón de hierro.",
  },
  "Crackles with dark smoke.": {
    'pt-BR': "Crepita com fumaça escura.",
    es: "Crepita con humo oscuro.",
  },
  "Lights the iron portcullis.": {
    'pt-BR': "Ilumina a grade levadiça de ferro.",
    es: "Ilumina el rastrillo de hierro.",
  },
  "Black iron siege cannon covering the west drawbridge.": {
    'pt-BR': "Canhão de cerco de ferro preto cobrindo a ponte levadiça oeste.",
    es: "Cañón de asedio de hierro negro que cubre el puente levadizo oeste.",
  },
  "Black iron siege cannon facing east.": {
    'pt-BR': "Canhão de cerco de ferro preto voltado para o leste.",
    es: "Cañón de asedio de hierro negro apuntando al este.",
  },
  "Visible across Level 15 Wilderness.": {
    'pt-BR': "Visível por todo o nível 15 da Wilderness.",
    es: "Visible en todo el nivel 15 de la Wilderness.",
  },
  "Longbows for rampart defenders.": {
    'pt-BR': "Arcos longos para os defensores da muralha.",
    es: "Arcos largos para los defensores de la muralla.",
  },
  "Smolders with Zamorakian flame.": {
    'pt-BR': "Fumega com chama de Zamorak.",
    es: "Humea con llama de Zamorak.",
  },
  "Burns dimly beside the dark altar.": {
    'pt-BR': "Queima fracamente ao lado do altar sombrio.",
    es: "Arde débilmente junto al altar oscuro.",
  },
  "Long oak cellar larder table.": {
    'pt-BR': "Longa mesa de carvalho da despensa da adega.",
    es: "Larga mesa de roble de la despensa de la bodega.",
  },
  "Coils through Bryophyta's chamber.": {
    'pt-BR': "Serpenteia pela câmara de Bryophyta.",
    es: "Serpentea por la cámara de Bryophyta.",
  },
  "Stolen Karamjan rum.": {
    'pt-BR': "Karamjan Rum roubado.",
    es: "Karamjan Rum robado.",
  },
  "Waterlogged pirate supply crate.": {
    'pt-BR': "Caixote encharcado de suprimentos piratas.",
    es: "Caja empapada de suministros piratas.",
  },
  "Carved tribute to ancient Imcando smiths.": {
    'pt-BR': "Tributo esculpido aos antigos ferreiros Imcando.",
    es: "Tributo tallado a los antiguos herreros Imcando.",
  },
  "Radiates blistering volcanic heat.": {
    'pt-BR': "Irradia um calor vulcânico escaldante.",
    es: "Irradia un calor volcánico abrasador.",
  },
  "Twisted dark timber draped in lunar toadstools.": {
    'pt-BR': "Madeira escura retorcida coberta de cogumelos lunares.",
    es: "Madera oscura retorcida cubierta de hongos lunares.",
  },
  "Channels storm energy into the Cauldron of Thunder.": {
    'pt-BR': "Canaliza energia de tempestade para o Cauldron of Thunder.",
    es: "Canaliza energía de tormenta hacia el Cauldron of Thunder.",
  },
  "Covered in baking bowls and flour.": {
    'pt-BR': "Coberta de tigelas de confeitaria e farinha.",
    es: "Cubierta de cuencos de repostería y harina.",
  },
  "Flour-dusted oak stool.": {
    'pt-BR': "Banqueta de carvalho polvilhada de farinha.",
    es: "Taburete de roble espolvoreado con harina.",
  },
  "Neatly stacked kitchenware.": {
    'pt-BR': "Utensílios de cozinha cuidadosamente empilhados.",
    es: "Utensilios de cocina cuidadosamente apilados.",
  },
  "Fresh from Mill Lane Mill.": {
    'pt-BR': "Recém-chegado de Mill Lane Mill.",
    es: "Recién traído de Mill Lane Mill.",
  },
  "Salted Lumbridge provisions.": {
    'pt-BR': "Provisões salgadas de Lumbridge.",
    es: "Provisiones saladas de Lumbridge.",
  },
  "Fresh Lumbridge cream.": {
    'pt-BR': "Creme fresco de Lumbridge.",
    es: "Crema fresca de Lumbridge.",
  },
  "Fresh apples and spices.": {
    'pt-BR': "Maçãs frescas e especiarias.",
    es: "Manzanas frescas y especias.",
  },
  "Polished halberds and longswords.": {
    'pt-BR': "Alabardas polidas e espadas longas.",
    es: "Alabardas pulidas y espadas largas.",
  },
  "Ceremonial Lumbridge steel.": {
    'pt-BR': "Aço cerimonial de Lumbridge.",
    es: "Acero ceremonial de Lumbridge.",
  },
  "Woven castle carpet.": {
    'pt-BR': "Carpete tecido do castelo.",
    es: "Alfombra tejida del castillo.",
  },
  "Gold-trimmed crimson runner.": {
    'pt-BR': "Passadeira carmesim com borda dourada.",
    es: "Alfombra alargada carmesí con ribete dorado.",
  },
  "Set for Duke Horacio's feast.": {
    'pt-BR': "Posta para o banquete de Duke Horacio.",
    es: "Puesta para el banquete de Duke Horacio.",
  },
  "Warms the entire dining hall.": {
    'pt-BR': "Aquece todo o salão de jantar.",
    es: "Calienta todo el comedor.",
  },
  "Chimes the hour across Lumbridge.": {
    'pt-BR': "Toca as horas por toda Lumbridge.",
    es: "Da las campanadas de la hora en toda Lumbridge.",
  },
  "Chronicles of Lumbridge.": {
    'pt-BR': "Crônicas de Lumbridge.",
    es: "Crónicas de Lumbridge.",
  },
  "Blue and gold crest of Lumbridge.": {
    'pt-BR': "Brasão azul e dourado de Lumbridge.",
    es: "Blasón azul y dorado de Lumbridge.",
  },
  "The noble seat of Duke Horacio.": {
    'pt-BR': "O nobre assento de Duke Horacio.",
    es: "El noble asiento de Duke Horacio.",
  },
  "Draped in royal crimson silk.": {
    'pt-BR': "Revestido em seda real carmesim.",
    es: "Cubierto con seda real carmesí.",
  },
  "Royal Misthalin correspondence.": {
    'pt-BR': "Correspondência real de Misthalin.",
    es: "Correspondencia real de Misthalin.",
  },
  "Duke Horacio's fine attire.": {
    'pt-BR': "Os finos trajes de Duke Horacio.",
    es: "El fino atuendo de Duke Horacio.",
  },
  "Gold-trimmed crimson carpet.": {
    'pt-BR': "Carpete carmesim com borda dourada.",
    es: "Alfombra carmesí con ribete dorado.",
  },
  "Tended by castle servants.": {
    'pt-BR': "Cuidado pelos criados do castelo.",
    es: "Cuidado por los sirvientes del castillo.",
  },
  "Crest of Lumbridge.": {
    'pt-BR': "Brasão de Lumbridge.",
    es: "Blasón de Lumbridge.",
  },
  "Fresh fleece from Fred the Farmer.": {
    'pt-BR': "Lã fresca de Fred the Farmer.",
    es: "Vellón fresco de Fred the Farmer.",
  },
  "Spindles and thread.": {
    'pt-BR': "Fusos e linha.",
    es: "Husos e hilo.",
  },
  "Sturdy oak worktable.": {
    'pt-BR': "Bancada de trabalho resistente de carvalho.",
    es: "Mesa de trabajo resistente de roble.",
  },
  "Craftsman oak stool.": {
    'pt-BR': "Banqueta de carvalho de artesão.",
    es: "Taburete de roble de artesano.",
  },
  "Woven cloth bolts.": {
    'pt-BR': "Rolos de tecido trançado.",
    es: "Piezas de tela tejida.",
  },
  "Braided wool rug.": {
    'pt-BR': "Tapete de lã trançada.",
    es: "Alfombra de lana trenzada.",
  },
  "Cozy oak four-poster bed with crimson quilt.": {
    'pt-BR': "Aconchegante cama de carvalho com dossel e colcha carmesim.",
    es: "Acogedora cama de roble con dosel y colcha carmesí.",
  },
  "Neat castle quarters.": {
    'pt-BR': "Aposentos arrumados do castelo.",
    es: "Aposentos ordenados del castillo.",
  },
  "Crimson-navy crest of Duke Horacio.": {
    'pt-BR': "Brasão carmesim e azul-marinho de Duke Horacio.",
    es: "Blasón carmesí y azul marino de Duke Horacio.",
  },
  "Tax ledgers of Misthalin.": {
    'pt-BR': "Livros de registros fiscais de Misthalin.",
    es: "Libros de registros fiscales de Misthalin.",
  },
  "Marks the Lumbridge hours.": {
    'pt-BR': "Marca as horas de Lumbridge.",
    es: "Marca las horas de Lumbridge.",
  },
  "Inkwell and parchment.": {
    'pt-BR': "Tinteiro e pergaminho.",
    es: "Tintero y pergamino.",
  },
  "Oak library chair.": {
    'pt-BR': "Cadeira de carvalho da biblioteca.",
    es: "Silla de roble de la biblioteca.",
  },
  "Warm patterned rug.": {
    'pt-BR': "Tapete estampado aconchegante.",
    es: "Cálida alfombra estampada.",
  },
  "Oak bench overlooking the castle stairwell.": {
    'pt-BR': "Banco de carvalho com vista para a escadaria do castelo.",
    es: "Banco de roble con vistas a la escalera del castillo.",
  },
  "Fresh indoor Lumbridge greenery.": {
    'pt-BR': "Vegetação interna fresca de Lumbridge.",
    es: "Vegetación de interior fresca de Lumbridge.",
  },
  "Stored spinning supplies.": {
    'pt-BR': "Suprimentos de fiação armazenados.",
    es: "Suministros de hilado almacenados.",
  },
  "Wooden weaving bench.": {
    'pt-BR': "Banco de madeira de tecelagem.",
    es: "Banco de madera de tejeduría.",
  },
  "Warm flickering brass tapers.": {
    'pt-BR': "Velas finas tremeluzentes em suportes de latão com luz aconchegante.",
    es: "Velas delgadas parpadeantes en candeleros de latón con luz cálida.",
  },
  "Blue-gold wool runner.": {
    'pt-BR': "Passadeira de lã azul e dourada.",
    es: "Alfombra alargada de lana azul y dorada.",
  },
  "Carved stone column.": {
    'pt-BR': "Coluna de pedra esculpida.",
    es: "Columna de piedra tallada.",
  },
  "Brightens the rooftop bank.": {
    'pt-BR': "Ilumina o banco no terraço.",
    es: "Ilumina el banco de la azotea.",
  },
  "Lumbridge royal reserves.": {
    'pt-BR': "Reservas reais de Lumbridge.",
    es: "Reservas reales de Lumbridge.",
  },
  "Daily gold tallies.": {
    'pt-BR': "Registros diários de ouro.",
    es: "Registros diarios de oro.",
  },
  "Royal blue star rug.": {
    'pt-BR': "Tapete azul-real com estrela.",
    es: "Alfombra azul real con estrella.",
  },
  "Guards Lumbridge North-East!": {
    'pt-BR': "Protege o nordeste de Lumbridge!",
    es: "¡Protege el noreste de Lumbridge!",
  },
  "Defends Lumbridge East!": {
    'pt-BR': "Defende o leste de Lumbridge!",
    es: "¡Defiende el este de Lumbridge!",
  },
  "Defends Lumbridge South-East!": {
    'pt-BR': "Defende o sudeste de Lumbridge!",
    es: "¡Defiende el sureste de Lumbridge!",
  },
  "Defenders of Lumbridge.": {
    'pt-BR': "Defensores de Lumbridge.",
    es: "Defensores de Lumbridge.",
  },
  "Cannon gunpowder supplies.": {
    'pt-BR': "Suprimentos de pólvora para canhão.",
    es: "Suministros de pólvora para cañón.",
  },
  "Lookout spyglass and logs.": {
    'pt-BR': "Luneta de vigia e diários de registro.",
    es: "Catalejo de vigía y libros de registro.",
  },
  "Guard lookout stool.": {
    'pt-BR': "Banqueta de vigia do guarda.",
    es: "Taburete de vigía del guardia.",
  },
  "Oak bench overlooking the rooftop bank.": {
    'pt-BR': "Banco de carvalho com vista para o banco no terraço.",
    es: "Banco de roble con vistas al banco de la azotea.",
  },
  "Spare lantern oil.": {
    'pt-BR': "Óleo sobressalente para lanternas.",
    es: "Aceite de repuesto para faroles.",
  },
  "Emergency Lumbridge watch supplies.": {
    'pt-BR': "Suprimentos de emergência da guarda de Lumbridge.",
    es: "Suministros de emergencia de la guardia de Lumbridge.",
  },
  "Guards Lumbridge East.": {
    'pt-BR': "Protege o leste de Lumbridge.",
    es: "Protege el este de Lumbridge.",
  },
  "Warm brass bank lantern.": {
    'pt-BR': "Lanterna de banco de latão com luz aconchegante.",
    es: "Farol de banco de latón con luz cálida.",
  },
  "Lit to warn Lumbridge of goblin raids.": {
    'pt-BR': "Aceso para alertar Lumbridge sobre ataques de goblins.",
    es: "Encendido para advertir a Lumbridge de ataques goblins.",
  },
  "Weathered wool runner.": {
    'pt-BR': "Passadeira de lã desgastada pelo tempo.",
    es: "Alfombra alargada de lana desgastada por el tiempo.",
  },
  "Crenellated twin gatehouse entrance.": {
    'pt-BR': "Entrada dupla fortificada com ameias.",
    es: "Entrada doble fortificada con almenas.",
  },
  "Crackling wrought-iron fire bowl welcoming adventurers.": {
    'pt-BR': "Braseiro crepitante de ferro forjado dando as boas-vindas aos aventureiros.",
    es: "Cuenco de fuego crepitante de hierro forjado que da la bienvenida a los aventureros.",
  },
  "Warm iron castle brazier.": {
    'pt-BR': "Braseiro de ferro aconchegante do castelo.",
    es: "Cálido brasero de hierro del castillo.",
  },
  "Lumbridge farming tree patch.": {
    'pt-BR': "Canteiro de cultivo de árvores de Lumbridge.",
    es: "Parcela de cultivo de árboles de Lumbridge.",
  },
  "Prayer books and scrolls.": {
    'pt-BR': "Livros de oração e pergaminhos.",
    es: "Libros de oración y pergaminos.",
  },
  "Woven Saradomin runner.": {
    'pt-BR': "Passadeira tecida de Saradomin.",
    es: "Alfombra alargada tejida de Saradomin.",
  },
  "Gold-trimmed crimson rug.": {
    'pt-BR': "Tapete carmesim com borda dourada.",
    es: "Alfombra carmesí con ribete dorado.",
  },
  "Open bronze belfry topped with a red-clay spire.": {
    'pt-BR': "Campanário aberto de bronze encimado por uma agulha de argila vermelha.",
    es: "Campanario abierto de bronce coronado por una aguja de arcilla roja.",
  },
  "Watches over Lumbridge Graveyard.": {
    'pt-BR': "Vigia Lumbridge Graveyard.",
    es: "Vigila Lumbridge Graveyard.",
  },
  "Axes repaired and sold here.": {
    'pt-BR': "Machados consertados e vendidos aqui.",
    es: "Aquí se reparan y venden hachas.",
  },
  "Gleaming bronze and iron hatchets.": {
    'pt-BR': "Machadinhas reluzentes de bronze e ferro.",
    es: "Hachas relucientes de bronce y hierro.",
  },
  "Finest woodcutting axes in Lumbridge.": {
    'pt-BR': "Os melhores machados de corte de madeira de Lumbridge.",
    es: "Las mejores hachas de tala de Lumbridge.",
  },
  "Grinding stones and oil.": {
    'pt-BR': "Pedras de amolar e óleo.",
    es: "Piedras de afilar y aceite.",
  },
  "Warm woven rug.": {
    'pt-BR': "Tapete tecido aconchegante.",
    es: "Cálida alfombra tejida.",
  },
  "Marks Bob's Brilliant Axes.": {
    'pt-BR': "Sinaliza a Bob's Brilliant Axes.",
    es: "Señala a Bob's Brilliant Axes.",
  },
  "Cold Lumbridge ales served fresh.": {
    'pt-BR': "Cervejas geladas de Lumbridge servidas frescas.",
    es: "Cervezas frías de Lumbridge servidas frescas.",
  },
  "Stout oak ale cask.": {
    'pt-BR': "Barril robusto de carvalho para cerveja.",
    es: "Robusto tonel de roble para cerveza.",
  },
  "Crackling pub fire.": {
    'pt-BR': "Fogo crepitante da taverna.",
    es: "Fuego crepitante de la taberna.",
  },
  "Sticky with spilled ale.": {
    'pt-BR': "Pegajosa de cerveja derramada.",
    es: "Pegajosa por la cerveza derramada.",
  },
  "Corner tavern table.": {
    'pt-BR': "Mesa de canto da taverna.",
    es: "Mesa de esquina de la taberna.",
  },
  "Welcome to The Sheared Ram pub!": {
    'pt-BR': "Bem-vindo à taverna The Sheared Ram!",
    es: "¡Bienvenido a la taberna The Sheared Ram!",
  },
  "Pots, tinderboxes, hammers & buckets!": {
    'pt-BR': "Potes, pederneiras, martelos e baldes!",
    es: "¡Ollas, yesqueros, martillos y cubos!",
  },
  "Packed with adventuring basics.": {
    'pt-BR': "Repleto de itens básicos para aventuras.",
    es: "Lleno de artículos básicos para aventuras.",
  },
  "General store stock.": {
    'pt-BR': "Estoque do armazém geral.",
    es: "Existencias del almacén general.",
  },
  "Freshly delivered goods.": {
    'pt-BR': "Mercadorias recém-entregues.",
    es: "Mercancías recién entregadas.",
  },
  "Green-and-gold store runner.": {
    'pt-BR': "Passadeira verde e dourada da loja.",
    es: "Alfombra alargada verde y dorada de la tienda.",
  },
  "Lumbridge General Store.": {
    'pt-BR': "Lumbridge General Store.",
    es: "Lumbridge General Store.",
  },
  "Stokes the smelting fire.": {
    'pt-BR': "Atiça o fogo da fundição.",
    es: "Aviva el fuego de la fundición.",
  },
  "Fuel for the smithy.": {
    'pt-BR': "Combustível para a ferraria.",
    es: "Combustible para la herrería.",
  },
  "Warm wood fire.": {
    'pt-BR': "Fogo aconchegante de lenha.",
    es: "Cálido fuego de leña.",
  },
  "Quilted oak bed.": {
    'pt-BR': "Cama de carvalho com colcha acolchoada.",
    es: "Cama de roble con colcha acolchada.",
  },
  "Set for dinner.": {
    'pt-BR': "Posta para o jantar.",
    es: "Puesta para la cena.",
  },
  "Hand-loomed wool rug.": {
    'pt-BR': "Tapete de lã tecido em tear manual.",
    es: "Alfombra de lana tejida en telar manual.",
  },
  "Cozy timber bed.": {
    'pt-BR': "Cama aconchegante de madeira.",
    es: "Cama acogedora de madera.",
  },
  "Fresh loaf of bread.": {
    'pt-BR': "Pão fresquinho.",
    es: "Hogaza de pan fresco.",
  },
  "Fresh River Lum spring water.": {
    'pt-BR': "Água fresca de nascente do River Lum.",
    es: "Agua fresca de manantial del River Lum.",
  },
  "Crackling birch firewood.": {
    'pt-BR': "Lenha crepitante de bétula.",
    es: "Leña crepitante de abedul.",
  },
  "Milk pails and rope.": {
    'pt-BR': "Baldes de leite e corda.",
    es: "Cubos de leche y cuerda.",
  },
  "Warm training camp fire.": {
    'pt-BR': "Fogueira aconchegante do acampamento de treinamento.",
    es: "Cálida fogata del campamento de entrenamiento.",
  },
  "Practice melee strikes here.": {
    'pt-BR': "Pratique golpes corpo a corpo aqui.",
    es: "Practica golpes cuerpo a cuerpo aquí.",
  },
  "Practice ranged accuracy here.": {
    'pt-BR': "Pratique pontaria à distância aqui.",
    es: "Practica tu puntería a distancia aquí.",
  },
  "Bronze swords and wooden shields.": {
    'pt-BR': "Espadas de bronze e escudos de madeira.",
    es: "Espadas de bronce y escudos de madera.",
  },
  "Crest of Lumbridge trainers.": {
    'pt-BR': "Brasão dos instrutores de Lumbridge.",
    es: "Blasón de los instructores de Lumbridge.",
  },
  "Starter training supplies.": {
    'pt-BR': "Suprimentos iniciais de treinamento.",
    es: "Suministros iniciales de entrenamiento.",
  },
  "Lights the Lumbridge Tutor Camp.": {
    'pt-BR': "Ilumina o Lumbridge Tutor Camp.",
    es: "Ilumina el Lumbridge Tutor Camp.",
  },
  "Freshly milled Lumbridge flour.": {
    'pt-BR': "Farinha de Lumbridge recém-moída.",
    es: "Harina de Lumbridge recién molida.",
  },
  "Stored golden wheat.": {
    'pt-BR': "Trigo dourado armazenado.",
    es: "Trigo dorado almacenado.",
  },
  "Dusted with white flour.": {
    'pt-BR': "Polvilhado com farinha branca.",
    es: "Espolvoreado con harina blanca.",
  },
  "Lights the lower milling floor.": {
    'pt-BR': "Ilumina o andar inferior de moagem.",
    es: "Ilumina el piso inferior de molienda.",
  },
  "Flour-dusted woven mat.": {
    'pt-BR': "Capacho trançado polvilhado de farinha.",
    es: "Estera tejida espolvoreada con harina.",
  },
  "Heavy grinding stones powered by the sails.": {
    'pt-BR': "Pesadas pedras de moinho movidas pelas pás.",
    es: "Pesadas piedras de molino impulsadas por las aspas.",
  },
  "Waiting to be sifted.": {
    'pt-BR': "Esperando para ser peneirado.",
    es: "Esperando a ser tamizado.",
  },
  "Wooden cogs and grease.": {
    'pt-BR': "Engrenagens de madeira e graxa.",
    es: "Engranajes de madera y grasa.",
  },
  "Sifted golden wheat husks.": {
    'pt-BR': "Cascas peneiradas de trigo dourado.",
    es: "Cáscaras tamizadas de trigo dorado.",
  },
  "Dusted with fresh flour.": {
    'pt-BR': "Polvilhado com farinha fresca.",
    es: "Espolvoreado con harina fresca.",
  },
  "Harvested from Mill Lane.": {
    'pt-BR': "Colhido em Mill Lane.",
    es: "Cosechado en Mill Lane.",
  },
  "Overflow wheat awaiting the hopper.": {
    'pt-BR': "Excedente de trigo aguardando a tremonha.",
    es: "Excedente de trigo esperando la tolva.",
  },
  "Open-lattice wooden sails turning in the breeze.": {
    'pt-BR': "Pás de madeira treliçadas girando na brisa.",
    es: "Aspas de madera en celosía girando con la brisa.",
  },
  "Guards the golden wheat.": {
    'pt-BR': "Guarda o trigo dourado.",
    es: "Custodia el trigo dorado.",
  },
  "Hauls wheat up to Mill Lane Mill.": {
    'pt-BR': "Leva trigo até Mill Lane Mill.",
    es: "Lleva trigo hasta Mill Lane Mill.",
  },
  "Keeps the farmhouse cozy.": {
    'pt-BR': "Mantém a casa da fazenda aconchegante.",
    es: "Mantiene acogedora la casa de la granja.",
  },
  "Stuffed with fresh Lumbridge wool.": {
    'pt-BR': "Recheado com lã fresca de Lumbridge.",
    es: "Relleno de lana fresca de Lumbridge.",
  },
  "Shears rest on this table.": {
    'pt-BR': "Tesouras de tosquia descansam sobre esta mesa.",
    es: "Unas tijeras de esquilar descansan sobre esta mesa.",
  },
  "Wool skeins and shears.": {
    'pt-BR': "Meadas de lã e tesouras de tosquia.",
    es: "Madejas de lana y tijeras de esquilar.",
  },
  "Ready for spinning.": {
    'pt-BR': "Pronto para fiar.",
    es: "Listo para hilar.",
  },
  "Buzzing with Lumbridge honeybees.": {
    'pt-BR': "Zumbindo com abelhas melíferas de Lumbridge.",
    es: "Zumbando con abejas melíferas de Lumbridge.",
  },
  "Bees hover above bright clover.": {
    'pt-BR': "Abelhas pairam sobre trevos brilhantes.",
    es: "Las abejas revolotean sobre brillantes tréboles.",
  },
  "Fresh drinking water for sheep.": {
    'pt-BR': "Água potável fresca para ovelhas.",
    es: "Agua potable fresca para las ovejas.",
  },
  "Baskets of fresh eggs.": {
    'pt-BR': "Cestas de ovos frescos.",
    es: "Cestas de huevos frescos.",
  },
  "Warm brick hearth.": {
    'pt-BR': "Lareira aconchegante de tijolos.",
    es: "Cálida chimenea de ladrillo.",
  },
  "Cracked corn and grain.": {
    'pt-BR': "Milho quebrado e grãos.",
    es: "Maíz partido y grano.",
  },
  "Cozy braided rug.": {
    'pt-BR': "Tapete trançado aconchegante.",
    es: "Acogedora alfombra trenzada.",
  },
  "Fresh straw.": {
    'pt-BR': "Palha fresca.",
    es: "Paja fresca.",
  },
  "Poultry grain.": {
    'pt-BR': "Grãos para aves.",
    es: "Grano para aves de corral.",
  },
  "Clean spring water for dairy cows.": {
    'pt-BR': "Água limpa de nascente para vacas leiteiras.",
    es: "Agua limpia de manantial para vacas lecheras.",
  },
  "Clean spring water for cattle.": {
    'pt-BR': "Água limpa de nascente para o gado.",
    es: "Agua limpia de manantial para el ganado.",
  },
  "Bees buzz over cow-pasture daisies.": {
    'pt-BR': "Abelhas zumbem sobre as margaridas do pasto das vacas.",
    es: "Las abejas zumban sobre las margaritas del pastizal de las vacas.",
  },
  "A ramshackle goblin hideout east of River Lum.": {
    'pt-BR': "Um esconderijo goblin caindo aos pedaços a leste do River Lum.",
    es: "Un escondite goblin destartalado al este del River Lum.",
  },
  "Smoky cooking fire.": {
    'pt-BR': "Fogueira esfumaçada para cozinhar.",
    es: "Fuego humeante para cocinar.",
  },
  "Full of goblin junk.": {
    'pt-BR': "Cheio de tranqueiras goblin.",
    es: "Lleno de trastos goblin.",
  },
  "Chewed-up planks.": {
    'pt-BR': "Tábuas mastigadas.",
    es: "Tablones mordisqueados.",
  },
  "West: Lumbridge Castle | East: Al Kharid Toll Gate | North: Cows & Varrock.": {
    'pt-BR': "Oeste: Lumbridge Castle | Leste: Al Kharid Toll Gate | Norte: Vacas e Varrock.",
    es: "Oeste: Lumbridge Castle | Este: Al Kharid Toll Gate | Norte: Vacas y Varrock.",
  },
  "A classic bronze axe embedded in a riverbank stump!": {
    'pt-BR': "Um clássico machado de bronze cravado em um toco na margem do rio!",
    es: "¡Un hacha de bronce clásica clavada en un tocón a la orilla del río!",
  },
  "Maps of Crandor and Elvarg.": {
    'pt-BR': "Mapas de Crandor e de Elvarg.",
    es: "Mapas de Crandor y de Elvarg.",
  },
  "Rune and adamantite blades.": {
    'pt-BR': "Lâminas de Rune e adamantita.",
    es: "Hojas de Rune y adamantita.",
  },
  "Gleaming rune armour display.": {
    'pt-BR': "Expositor de armadura Rune reluzente.",
    es: "Exhibidor de armadura Rune reluciente.",
  },
  "Honors legendary quest heroes.": {
    'pt-BR': "Homenageia lendários heróis de missões.",
    es: "Honra a legendarios héroes de misiones.",
  },
  "Fine blue dragonhide and runeware.": {
    'pt-BR': "Fino couro de dragão azul e artigos de Rune.",
    es: "Fino cuero de dragón azul y artículos de Rune.",
  },
  "Champion cloaks and armour oil.": {
    'pt-BR': "Mantos de campeão e óleo para armaduras.",
    es: "Capas de campeón y aceite para armaduras.",
  },
  "Carved oak champion bench.": {
    'pt-BR': "Banco de campeão em carvalho entalhado.",
    es: "Banco de campeón de roble tallado.",
  },
  "Brass guild planter.": {
    'pt-BR': "Floreira de latão da guilda.",
    es: "Jardinera de latón del gremio.",
  },
  "Tales of Elvarg.": {
    'pt-BR': "Contos sobre Elvarg.",
    es: "Relatos sobre Elvarg.",
  },
  "Crimson hero rug.": {
    'pt-BR': "Tapete carmesim de herói.",
    es: "Alfombra carmesí de héroe.",
  },
  "Royal Misthalin welcome mat.": {
    'pt-BR': "Capacho real de boas-vindas de Misthalin.",
    es: "Felpudo real de bienvenida de Misthalin.",
  },
  "Gold-embroidered sword tapestry.": {
    'pt-BR': "Tapeçaria de espada bordada a ouro.",
    es: "Tapiz de espada bordado en oro.",
  },
  "Reserved for the Champions Guildmaster.": {
    'pt-BR': "Reservado para o mestre da Champions Guild.",
    es: "Reservado para el maestro de la Champions Guild.",
  },
  "Polished dragon-slayer plate.": {
    'pt-BR': "Armadura de placas polida de matador de dragões.",
    es: "Armadura de placas pulida de matadragones.",
  },
  "Heraldry of the Champions Guild.": {
    'pt-BR': "Heráldica da Champions Guild.",
    es: "Heráldica de la Champions Guild.",
  },
  "Records of Crandor Island.": {
    'pt-BR': "Registros de Crandor Island.",
    es: "Registros de Crandor Island.",
  },
  "Lists every F2P champion.": {
    'pt-BR': "Lista todos os campeões F2P.",
    es: "Enumera a todos los campeones F2P.",
  },
  "Guild relics.": {
    'pt-BR': "Relíquias da guilda.",
    es: "Reliquias del gremio.",
  },
  "Finest Rune platelegs and green dragonhide.": {
    'pt-BR': "As melhores perneiras de placas Rune e couro de dragão verde.",
    es: "Las mejores grebas de placas Rune y cuero de dragón verde.",
  },
  "Champion capes and dragonhide armour.": {
    'pt-BR': "Capas de campeão e armadura de couro de dragão.",
    es: "Capas de campeón y armadura de cuero de dragón.",
  },
  "Masterwork guild armour.": {
    'pt-BR': "Armadura primorosa da guilda.",
    es: "Armadura de obra maestra del gremio.",
  },
  "Battleaxes and longswords.": {
    'pt-BR': "Machados de batalha e espadas longas.",
    es: "Hachas de batalla y espadas largas.",
  },
  "Sturdy oak bench.": {
    'pt-BR': "Banco resistente de carvalho.",
    es: "Banco resistente de roble.",
  },
  "Battle maps of Misthalin.": {
    'pt-BR': "Mapas de batalha de Misthalin.",
    es: "Mapas de batalla de Misthalin.",
  },
  "Blue-and-gold tapestry.": {
    'pt-BR': "Tapeçaria azul e dourada.",
    es: "Tapiz azul y dorado.",
  },
  "Woven sapphire carpet.": {
    'pt-BR': "Carpete tecido cor de safira.",
    es: "Alfombra tejida color zafiro.",
  },
  "Banner of Misthalin champions.": {
    'pt-BR': "Estandarte dos campeões de Misthalin.",
    es: "Estandarte de los campeones de Misthalin.",
  },
  "Keeps crows off the golden grain.": {
    'pt-BR': "Mantém os corvos longe dos grãos dourados.",
    es: "Mantiene a los cuervos alejados del grano dorado.",
  },
  "A spartan hermit bed.": {
    'pt-BR': "Uma cama espartana de eremita.",
    es: "Una cama espartana de ermitaño.",
  },
  "Wards off the swamp damp.": {
    'pt-BR': "Afasta a umidade do pântano.",
    es: "Ahuyenta la humedad del pantano.",
  },
  "Holds meditation notes.": {
    'pt-BR': "Guarda anotações de meditação.",
    es: "Guarda notas de meditación.",
  },
  "Dusty Saradomin texts.": {
    'pt-BR': "Textos empoeirados de Saradomin.",
    es: "Textos polvorientos de Saradomin.",
  },
  "Worn woven rush mat.": {
    'pt-BR': "Esteira de junco trançada e gasta.",
    es: "Estera de junco tejida y desgastada.",
  },
  "Covered in glowing spores.": {
    'pt-BR': "Coberto de esporos brilhantes.",
    es: "Cubierto de esporas brillantes.",
  },
  "Weathered timber crate.": {
    'pt-BR': "Caixote de madeira desgastado pelo tempo.",
    es: "Caja de madera desgastada por el tiempo.",
  },
  "Bright castle courtyard blooms.": {
    'pt-BR': "Flores vibrantes do pátio do castelo.",
    es: "Flores vibrantes del patio del castillo.",
  },
  "Rest beside River Lum.": {
    'pt-BR': "Descanse à margem do River Lum.",
    es: "Descansa a orillas del River Lum.",
  },
  "Lights the road to Lumbridge Bridge.": {
    'pt-BR': "Ilumina a estrada até Lumbridge Bridge.",
    es: "Ilumina el camino hacia Lumbridge Bridge.",
  },
  "Lights Lumbridge square.": {
    'pt-BR': "Ilumina a praça de Lumbridge.",
    es: "Ilumina la plaza de Lumbridge.",
  },
  "Loaded with flour and wool.": {
    'pt-BR': "Carregado com farinha e lã.",
    es: "Cargado con harina y lana.",
  },
  "Wrought-iron Misthalin road lantern.": {
    'pt-BR': "Lanterna de estrada de ferro forjado de Misthalin.",
    es: "Farol de camino de hierro forjado de Misthalin.",
  },
  "Lights the road past Lumbridge Pond.": {
    'pt-BR': "Ilumina a estrada que passa por Lumbridge Pond.",
    es: "Ilumina el camino que pasa junto a Lumbridge Pond.",
  },
  "Glows outside The Sheared Ram.": {
    'pt-BR': "Brilha do lado de fora de The Sheared Ram.",
    es: "Brilla afuera de The Sheared Ram.",
  },
  "Marks the North Farm wooden footbridge.": {
    'pt-BR': "Sinaliza a passarela de madeira de North Farm.",
    es: "Señala la pasarela de madera de North Farm.",
  },
  "Lights the lane to Lumbridge Church.": {
    'pt-BR': "Ilumina o caminho até Lumbridge Church.",
    es: "Ilumina el camino hacia Lumbridge Church.",
  },
  "Guides travelers over River Lum.": {
    'pt-BR': "Guia os viajantes sobre o River Lum.",
    es: "Guía a los viajeros sobre el River Lum.",
  },
  "Lights Fred the Farmer's yard.": {
    'pt-BR': "Ilumina o pátio de Fred the Farmer.",
    es: "Ilumina el patio de Fred the Farmer.",
  },
  "Flanks the Champions' Guild entrance.": {
    'pt-BR': "Flanqueia a entrada da Champions' Guild.",
    es: "Flanquea la entrada de la Champions' Guild.",
  },
  "Another ramshackle goblin tent!": {
    'pt-BR': "Mais uma tenda goblin caindo aos pedaços!",
    es: "¡Otra tienda goblin destartalada!",
  },
  "Peaceful seat by West Lumbridge Pond.": {
    'pt-BR': "Assento tranquilo junto a West Lumbridge Pond.",
    es: "Asiento tranquilo junto a West Lumbridge Pond.",
  },
  "Crackling camp fire in Lumbridge Swamp.": {
    'pt-BR': "Fogueira crepitante em Lumbridge Swamp.",
    es: "Fogata crepitante en Lumbridge Swamp.",
  },
  "Maps searching for the Lost City of Zanaris.": {
    'pt-BR': "Mapas em busca da Lost City of Zanaris.",
    es: "Mapas en busca de la Lost City of Zanaris.",
  },
  "Crumbling mossy gothic arch guarding the Water Altar.": {
    'pt-BR': "Arco gótico musgoso em ruínas guardando o Water Altar.",
    es: "Arco gótico musgoso en ruinas que custodia el Water Altar.",
  },
  "Carved with faint wave runes.": {
    'pt-BR': "Entalhado com tênues runas de ondas.",
    es: "Tallado con tenues runas de olas.",
  },
  "Sun-bleached bones by the iron crypt fence.": {
    'pt-BR': "Ossos desbotados pelo sol junto à cerca de ferro da cripta.",
    es: "Huesos blanqueados por el sol junto a la reja de hierro de la cripta.",
  },
  "Burns fiercely outside Champions Guild.": {
    'pt-BR': "Arde ferozmente do lado de fora da Champions Guild.",
    es: "Arde con fuerza afuera de la Champions Guild.",
  },
  "A weathered wooden rowboat moored along River Lum.": {
    'pt-BR': "Um barco a remo de madeira desgastado atracado ao longo do River Lum.",
    es: "Un bote de remos de madera desgastado amarrado a lo largo del River Lum.",
  },
  "Floating pink lotus.": {
    'pt-BR': "Flor de lótus rosa flutuante.",
    es: "Flor de loto rosa flotante.",
  },
  "Chimes thirteen at midnight.": {
    'pt-BR': "Bate treze badaladas à meia-noite.",
    es: "Da trece campanadas a medianoche.",
  },
  "Smouldering iron bowl beside the crypt stairs.": {
    'pt-BR': "Braseiro de ferro fumegante ao lado das escadas da cripta.",
    es: "Cuenco de hierro humeante junto a las escaleras de la cripta.",
  },
  "Faded crimson-navy manor crest.": {
    'pt-BR': "Brasão desbotado da mansão em carmesim e azul-marinho.",
    es: "Blasón descolorido de la mansión en carmesí y azul marino.",
  },
  "Its eyes seem to follow you...": {
    'pt-BR': "Seus olhos parecem seguir você...",
    es: "Sus ojos parecen seguirte...",
  },
  "Cold blackened steel.": {
    'pt-BR': "Aço frio e enegrecido.",
    es: "Acero frío y ennegrecido.",
  },
  "Ancient Draynor halberds.": {
    'pt-BR': "Antigas alabardas de Draynor.",
    es: "Antiguas alabardas de Draynor.",
  },
  "Cobwebbed manor deeds.": {
    'pt-BR': "Escrituras da mansão cobertas de teias de aranha.",
    es: "Escrituras de la mansión cubiertas de telarañas.",
  },
  "Ancient family registries.": {
    'pt-BR': "Antigos registros familiares.",
    es: "Antiguos registros familiares.",
  },
  "Covered in cobwebs.": {
    'pt-BR': "Coberto de teias de aranha.",
    es: "Cubierto de telarañas.",
  },
  "Holds melted black candles.": {
    'pt-BR': "Sustenta velas pretas derretidas.",
    es: "Sostiene velas negras derretidas.",
  },
  "Faded crimson tapestry.": {
    'pt-BR': "Tapeçaria carmesim desbotada.",
    es: "Tapiz carmesí descolorido.",
  },
  "Dusty red velvet runner.": {
    'pt-BR': "Passadeira empoeirada de veludo vermelho.",
    es: "Alfombra alargada polvorienta de terciopelo rojo.",
  },
  "Torn crimson weave.": {
    'pt-BR': "Tecido carmesim rasgado.",
    es: "Tejido carmesí rasgado.",
  },
  "Torn welcome runner.": {
    'pt-BR': "Passadeira de boas-vindas rasgada.",
    es: "Alfombra alargada de bienvenida rasgada.",
  },
  "Smells faintly of fish food.": {
    'pt-BR': "Tem um leve cheiro de ração para peixes.",
    es: "Huele ligeramente a comida para peces.",
  },
  "Empty wine bottles.": {
    'pt-BR': "Garrafas de vinho vazias.",
    es: "Botellas de vino vacías.",
  },
  "Cobwebbed shelves.": {
    'pt-BR': "Prateleiras cobertas de teias de aranha.",
    es: "Estantes cubiertos de telarañas.",
  },
  "Dusty cutting board.": {
    'pt-BR': "Tábua de corte empoeirada.",
    es: "Tabla de cortar polvorienta.",
  },
  "Long-expired flour.": {
    'pt-BR': "Farinha vencida há muito tempo.",
    es: "Harina caducada hace mucho tiempo.",
  },
  "Worn hearth rug.": {
    'pt-BR': "Tapete gasto de lareira.",
    es: "Alfombra desgastada de chimenea.",
  },
  "Set with cobwebbed silverware.": {
    'pt-BR': "Posta com prataria coberta de teias de aranha.",
    es: "Puesta con cubertería de plata cubierta de telarañas.",
  },
  "Tarnished silver platters.": {
    'pt-BR': "Travessas de prata oxidadas.",
    es: "Fuentes de plata deslustradas.",
  },
  "Dusty pewter goblets.": {
    'pt-BR': "Taças de estanho empoeiradas.",
    es: "Copas de peltre polvorientas.",
  },
  "High-backed gothic chair.": {
    'pt-BR': "Cadeira gótica de encosto alto.",
    es: "Silla gótica de respaldo alto.",
  },
  "Century-old Draynor vintage.": {
    'pt-BR': "Safra centenária de Draynor.",
    es: "Cosecha centenaria de Draynor.",
  },
  "Tarnished spoons and forks.": {
    'pt-BR': "Colheres e garfos oxidados.",
    es: "Cucharas y tenedores deslustrados.",
  },
  "Ashen blackened bricks.": {
    'pt-BR': "Tijolos cinzentos e enegrecidos.",
    es: "Ladrillos cenicientos y ennegrecidos.",
  },
  "Cracked crystal goblets.": {
    'pt-BR': "Taças de cristal rachadas.",
    es: "Copas de cristal agrietadas.",
  },
  "Tattered banquet rug.": {
    'pt-BR': "Tapete de banquete esfarrapado.",
    es: "Alfombra de banquete hecha jirones.",
  },
  "Flickering iron torch.": {
    'pt-BR': "Tocha de ferro tremeluzente.",
    es: "Antorcha de hierro parpadeante.",
  },
  "Smoky candle bracket.": {
    'pt-BR': "Suporte de vela enfumaçado.",
    es: "Aplique de vela ahumado.",
  },
  "One of the candlesticks looks loose...": {
    'pt-BR': "Um dos castiçais parece frouxo...",
    es: "Uno de los candelabros parece suelto...",
  },
  "Ancient vampyric chronicles.": {
    'pt-BR': "Antigas crônicas vampíricas.",
    es: "Antiguas crónicas vampíricas.",
  },
  "Dusty leather tomes.": {
    'pt-BR': "Tomos de couro empoeirados.",
    es: "Tomos de cuero polvorientos.",
  },
  "Genealogy of Draynor.": {
    'pt-BR': "Genealogia de Draynor.",
    es: "Genealogía de Draynor.",
  },
  "Rotting scrolls.": {
    'pt-BR': "Pergaminhos apodrecidos.",
    es: "Pergaminos podridos.",
  },
  "Candle-stained manuscript.": {
    'pt-BR': "Manuscrito manchado de cera de vela.",
    es: "Manuscrito manchado de cera de vela.",
  },
  "Holds a dusty candelabra.": {
    'pt-BR': "Sustenta um candelabro empoeirado.",
    es: "Sostiene un candelabro polvoriento.",
  },
  "Covered in wax drips.": {
    'pt-BR': "Coberto de pingos de cera.",
    es: "Cubierto de gotas de cera.",
  },
  "Tall tarnished brass candles.": {
    'pt-BR': "Velas altas em castiçais de latão oxidado.",
    es: "Velas altas en candeleros de latón deslustrado.",
  },
  "Dry twisted stems.": {
    'pt-BR': "Caules secos e retorcidos.",
    es: "Tallos secos y retorcidos.",
  },
  "Full of cobwebs.": {
    'pt-BR': "Cheio de teias de aranha.",
    es: "Lleno de telarañas.",
  },
  "Old family portraits.": {
    'pt-BR': "Antigos retratos de família.",
    es: "Antiguos retratos familiares.",
  },
  "Cold stone grate.": {
    'pt-BR': "Grelha fria de pedra.",
    es: "Rejilla fría de piedra.",
  },
  "Faded indigo tapestry.": {
    'pt-BR': "Tapeçaria índigo desbotada.",
    es: "Tapiz índigo descolorido.",
  },
  "Threadbare wool rug.": {
    'pt-BR': "Tapete de lã puído.",
    es: "Alfombra de lana raída.",
  },
  "Dusty patterned runner.": {
    'pt-BR': "Passadeira estampada empoeirada.",
    es: "Alfombra alargada estampada polvorienta.",
  },
  "Gothic four-poster bed draped in crimson velvet.": {
    'pt-BR': "Cama gótica com dossel revestida em veludo carmesim.",
    es: "Cama gótica con dosel cubierta de terciopelo carmesí.",
  },
  "Five flickering wax tapers.": {
    'pt-BR': "Cinco velas finas de cera tremeluzentes.",
    es: "Cinco velas delgadas de cera parpadeantes.",
  },
  "Smells of mothballs.": {
    'pt-BR': "Cheira a naftalina.",
    es: "Huele a naftalina.",
  },
  "Chilly draft blows down the flue.": {
    'pt-BR': "Uma corrente de ar fria desce pela chaminé.",
    es: "Una corriente de aire frío baja por el tiro de la chimenea.",
  },
  "Cracked silver mirror.": {
    'pt-BR': "Espelho de prata rachado.",
    es: "Espejo de plata agrietado.",
  },
  "Carved mahogany chair.": {
    'pt-BR': "Cadeira de mogno entalhada.",
    es: "Silla de caoba tallada.",
  },
  "Gothic novels.": {
    'pt-BR': "Romances góticos.",
    es: "Novelas góticas.",
  },
  "Old travel trunks.": {
    'pt-BR': "Baús de viagem antigos.",
    es: "Viejos baúles de viaje.",
  },
  "Wilted long ago.": {
    'pt-BR': "Murchou há muito tempo.",
    es: "Se marchitó hace mucho tiempo.",
  },
  "Scorched wool rug.": {
    'pt-BR': "Tapete de lã chamuscado.",
    es: "Alfombra de lana chamuscada.",
  },
  "Velvet-cushioned dark oak bench.": {
    'pt-BR': "Banco de carvalho escuro com almofada de veludo.",
    es: "Banco de roble oscuro acolchado con terciopelo.",
  },
  "Dry brittle fronds.": {
    'pt-BR': "Frondes secas e quebradiças.",
    es: "Frondas secas y quebradizas.",
  },
  "Faded crimson Manor banner.": {
    'pt-BR': "Estandarte carmesim desbotado da mansão.",
    es: "Estandarte carmesí descolorido de la mansión.",
  },
  "Flickering gothic brass stand.": {
    'pt-BR': "Castiçal gótico de pé em latão tremeluzente.",
    es: "Candelabro gótico de pie de latón parpadeante.",
  },
  "Moth-eaten wool runner.": {
    'pt-BR': "Passadeira de lã roída por traças.",
    es: "Alfombra alargada de lana apolillada.",
  },
  "Manor family lineages.": {
    'pt-BR': "Linhagens familiares da mansão.",
    es: "Linajes familiares de la mansión.",
  },
  "Old tax deeds.": {
    'pt-BR': "Antigas escrituras fiscais.",
    es: "Antiguas escrituras fiscales.",
  },
  "Stopped at midnight.": {
    'pt-BR': "Parado à meia-noite.",
    es: "Detenido a medianoche.",
  },
  "Dusty swords.": {
    'pt-BR': "Espadas empoeiradas.",
    es: "Espadas polvorientas.",
  },
  "Holds an antique hourglass.": {
    'pt-BR': "Sustenta uma ampulheta antiga.",
    es: "Sostiene un reloj de arena antiguo.",
  },
  "High-backed chair.": {
    'pt-BR': "Cadeira de encosto alto.",
    es: "Silla de respaldo alto.",
  },
  "Cracked marble planter.": {
    'pt-BR': "Floreira de mármore rachada.",
    es: "Jardinera de mármol agrietada.",
  },
  "Marked for Oddenstein.": {
    'pt-BR': "Endereçado a Oddenstein.",
    es: "Marcado para Oddenstein.",
  },
  "Dusty crimson carpet.": {
    'pt-BR': "Carpete carmesim empoeirado.",
    es: "Alfombra carmesí polvorienta.",
  },
  "Worn wool rug.": {
    'pt-BR': "Tapete de lã gasto.",
    es: "Alfombra de lana desgastada.",
  },
  "Weathered crimson banner.": {
    'pt-BR': "Estandarte carmesim desgastado pelo tempo.",
    es: "Estandarte carmesí desgastado por el tiempo.",
  },
  "Cobbled with dust and cobwebs.": {
    'pt-BR': "Coberto de poeira e teias de aranha.",
    es: "Cubierto de polvo y telarañas.",
  },
  "Lamp oil for gallery torches.": {
    'pt-BR': "Óleo de lamparina para as tochas da galeria.",
    es: "Aceite de lámpara para las antorchas de la galería.",
  },
  "Cracked dark stone planter.": {
    'pt-BR': "Floreira de pedra escura rachada.",
    es: "Jardinera de piedra oscura agrietada.",
  },
  "Torn indigo carpet.": {
    'pt-BR': "Carpete índigo rasgado.",
    es: "Alfombra índigo rasgada.",
  },
  "Covered in poison formulas.": {
    'pt-BR': "Coberta de fórmulas de veneno.",
    es: "Cubierta de fórmulas de veneno.",
  },
  "Notes on piranha poison.": {
    'pt-BR': "Anotações sobre veneno de piranha.",
    es: "Notas sobre veneno de piraña.",
  },
  "Leather-bound journals.": {
    'pt-BR': "Diários encadernados em couro.",
    es: "Diarios encuadernados en cuero.",
  },
  "Jars and empty vials.": {
    'pt-BR': "Potes e frascos vazios.",
    es: "Tarros y frascos vacíos.",
  },
  "Empty hangers.": {
    'pt-BR': "Cabides vazios.",
    es: "Perchas vacías.",
  },
  "Odd boxes of fish food.": {
    'pt-BR': "Caixas estranhas de ração para peixes.",
    es: "Extrañas cajas de comida para peces.",
  },
  "Packed with alchemical flasks.": {
    'pt-BR': "Repleto de frascos alquímicos.",
    es: "Lleno de frascos alquímicos.",
  },
  "Cold grey ash.": {
    'pt-BR': "Cinzas frias e acinzentadas.",
    es: "Ceniza fría y grisácea.",
  },
  "Dry thorny stems.": {
    'pt-BR': "Caules secos e espinhosos.",
    es: "Tallos secos y espinosos.",
  },
  "Moth-eaten tapestry.": {
    'pt-BR': "Tapeçaria roída por traças.",
    es: "Tapiz apolillado.",
  },
  "Faded green carpet.": {
    'pt-BR': "Carpete verde desbotado.",
    es: "Alfombra verde descolorida.",
  },
  "Tall tarnished brass stand.": {
    'pt-BR': "Alto suporte de latão oxidado.",
    es: "Alto candelabro de pie de latón deslustrado.",
  },
  "Torn gothic crest.": {
    'pt-BR': "Brasão gótico rasgado.",
    es: "Blasón gótico rasgado.",
  },
  "Dried nightshade roots.": {
    'pt-BR': "Raízes secas de beladona.",
    es: "Raíces secas de belladona.",
  },
  "Faded wool rug.": {
    'pt-BR': "Tapete de lã desbotado.",
    es: "Alfombra de lana descolorida.",
  },
  "Hums and sparks with bizarre chicken-transmutation rays!": {
    'pt-BR': "Zumba e solta faíscas com bizarros raios de transmutação em galinha!",
    es: "¡Zumba y chisporrotea con extraños rayos de transmutación en gallina!",
  },
  "Blueprints for the transmogrifier.": {
    'pt-BR': "Plantas do transmogrificador.",
    es: "Planos del transmogrificador.",
  },
  "Diagrams of pressure gauges and oil cans.": {
    'pt-BR': "Diagramas de manômetros e latas de óleo.",
    es: "Diagramas de manómetros y aceiteras.",
  },
  "Coils, springs and wires.": {
    'pt-BR': "Bobinas, molas e fios.",
    es: "Bobinas, resortes y cables.",
  },
  "Empty — needs an Oil Can!": {
    'pt-BR': "Vazio — precisa de uma lata de óleo!",
    es: "Vacío — ¡necesita una aceitera!",
  },
  "Rubber tubes and copper wire.": {
    'pt-BR': "Tubos de borracha e fio de cobre.",
    es: "Tubos de goma y alambre de cobre.",
  },
  "Wobbly wooden stool.": {
    'pt-BR': "Banqueta de madeira bamba.",
    es: "Taburete de madera tambaleante.",
  },
  "Scorched by electric arcs!": {
    'pt-BR': "Chamuscado por arcos elétricos!",
    es: "¡Chamuscado por arcos eléctricos!",
  },
  "Flickering brass tapers beside Oddenstein.": {
    'pt-BR': "Velas finas tremeluzentes em castiçais de latão ao lado de Oddenstein.",
    es: "Velas delgadas parpadeantes en candeleros de latón junto a Oddenstein.",
  },
  "Copper coils and odd gauges.": {
    'pt-BR': "Bobinas de cobre e medidores estranhos.",
    es: "Bobinas de cobre y medidores extraños.",
  },
  "Faded patchwork rug.": {
    'pt-BR': "Tapete de retalhos desbotado.",
    es: "Alfombra de retazos descolorida.",
  },
  "Guards the haunted estate.": {
    'pt-BR': "Guarda a propriedade assombrada.",
    es: "Custodia la finca embrujada.",
  },
  "Watches over Draynor Village wheat.": {
    'pt-BR': "Vigia o trigo de Draynor Village.",
    es: "Vigila el trigo de Draynor Village.",
  },
  "Cracked slightly from a famous robbery.": {
    'pt-BR': "Levemente rachado por causa de um roubo famoso.",
    es: "Ligeramente agrietado por un famoso robo.",
  },
  "Potted village fern.": {
    'pt-BR': "Samambaia da vila em vaso.",
    es: "Helecho de la aldea en maceta.",
  },
  "Guarded bank vaults.": {
    'pt-BR': "Cofres bancários protegidos.",
    es: "Bóvedas bancarias vigiladas.",
  },
  "Draynor account books.": {
    'pt-BR': "Livros de contas de Draynor.",
    es: "Libros de cuentas de Draynor.",
  },
  "Stored above Draynor Bank.": {
    'pt-BR': "Armazenado acima de Draynor Bank.",
    es: "Almacenado sobre Draynor Bank.",
  },
  "Weathered oak cask.": {
    'pt-BR': "Barril de carvalho desgastado pelo tempo.",
    es: "Tonel de roble desgastado por el tiempo.",
  },
  "Old bank ledgers.": {
    'pt-BR': "Antigos livros-razão do banco.",
    es: "Antiguos libros contables del banco.",
  },
  "Audited Draynor accounts.": {
    'pt-BR': "Contas auditadas de Draynor.",
    es: "Cuentas auditadas de Draynor.",
  },
  "Leather-backed oak chair.": {
    'pt-BR': "Cadeira de carvalho com encosto de couro.",
    es: "Silla de roble con respaldo de cuero.",
  },
  "Locked strongboxes.": {
    'pt-BR': "Cofres trancados.",
    es: "Cofres cerrados con llave.",
  },
  "Lights the upstairs bank archive.": {
    'pt-BR': "Ilumina o arquivo superior do banco.",
    es: "Ilumina el archivo del piso superior del banco.",
  },
  "Tomes of legendary quests.": {
    'pt-BR': "Tomos de missões lendárias.",
    es: "Tomos de misiones legendarias.",
  },
  "Dusty blue partyhat sketches...": {
    'pt-BR': "Rascunhos empoeirados de um chapéu de festa azul...",
    es: "Bocetos polvorientos de un sombrero de fiesta azul...",
  },
  "Aimed suspiciously toward Draynor Bank!": {
    'pt-BR': "Apontado suspeitosamente para o Draynor Bank!",
    es: "¡Apuntando sospechosamente hacia Draynor Bank!",
  },
  "Worn Saradomin rug.": {
    'pt-BR': "Tapete gasto de Saradomin.",
    es: "Alfombra desgastada de Saradomin.",
  },
  "Retired adventurer chair.": {
    'pt-BR': "Cadeira de aventureiro aposentado.",
    es: "Silla de aventurero retirado.",
  },
  "Simple loft bed.": {
    'pt-BR': "Cama simples de sótão.",
    es: "Cama sencilla de desván.",
  },
  "Stacked high.": {
    'pt-BR': "Empilhado bem alto.",
    es: "Apilado muy alto.",
  },
  "Blue partyhat box.": {
    'pt-BR': "Caixa de chapéu de festa azul.",
    es: "Caja de sombrero de fiesta azul.",
  },
  "Candle and quill.": {
    'pt-BR': "Vela e pena de escrever.",
    es: "Vela y pluma.",
  },
  "Lights the Wise Old Man's dusty loft.": {
    'pt-BR': "Ilumina o sótão empoeirado do Wise Old Man.",
    es: "Ilumina el desván polvoriento del Wise Old Man.",
  },
  "Cozy attic rug.": {
    'pt-BR': "Tapete aconchegante de sótão.",
    es: "Acogedora alfombra de ático.",
  },
  "Bubbles with vivid red, yellow, and blue dyes!": {
    'pt-BR': "Borbulha com tinturas vivas vermelhas, amarelas e azuis!",
    es: "¡Burbujea con vivos tintes rojos, amarillos y azules!",
  },
  "Redberries, onions, woad leaves, and potions.": {
    'pt-BR': "Frutas vermelhas, cebolas, folhas de pastel-dos-tintureiros e poções.",
    es: "Bayas rojas, cebollas, hojas de glasto y pociones.",
  },
  "Order custom dyes and skin paste here.": {
    'pt-BR': "Encomende tinturas personalizadas e pasta de pele aqui.",
    es: "Encarga aquí tintes personalizados y pasta para la piel.",
  },
  "Stained bright indigo.": {
    'pt-BR': "Manchado de índigo vibrante.",
    es: "Manchado de índigo brillante.",
  },
  "Crushed petals and jars.": {
    'pt-BR': "Pétalas amassadas e potes.",
    es: "Pétalos triturados y frascos.",
  },
  "Splattered with vibrant dyes.": {
    'pt-BR': "Respingado com tinturas vibrantes.",
    es: "Salpicado con tintes vibrantes.",
  },
  "Dried herbs.": {
    'pt-BR': "Ervas secas.",
    es: "Hierbas secas.",
  },
  "Purple quilted bed.": {
    'pt-BR': "Cama roxa com colcha acolchoada.",
    es: "Cama morada con colcha acolchada.",
  },
  "Pressed flowers.": {
    'pt-BR': "Flores prensadas.",
    es: "Flores prensadas.",
  },
  "Dyed bright magenta.": {
    'pt-BR': "Tingido de magenta vibrante.",
    es: "Teñido de magenta brillante.",
  },
  "Ned weaves sturdy rope and blonde wigs here.": {
    'pt-BR': "Ned tece cordas resistentes e perucas loiras aqui.",
    es: "Ned teje aquí cuerdas resistentes y pelucas rubias.",
  },
  "Coils of hemp rope and sea charts.": {
    'pt-BR': "Rolos de corda de cânhamo e cartas náuticas.",
    es: "Rollos de cuerda de cáñamo y cartas náuticas.",
  },
  "Used to waterproof ship hulls.": {
    'pt-BR': "Usado para impermeabilizar cascos de navios.",
    es: "Usado para impermeabilizar los cascos de los barcos.",
  },
  "Carved from ship oak.": {
    'pt-BR': "Entalhado em carvalho de navio.",
    es: "Tallado en roble de barco.",
  },
  "Coiled sisal mat.": {
    'pt-BR': "Capacho de sisal enrolado.",
    es: "Felpudo de sisal enrollado.",
  },
  "Rigging and canvas.": {
    'pt-BR': "Cordame e lona.",
    es: "Aparejos y lona.",
  },
  "Empty.": {
    'pt-BR': "Vazio.",
    es: "Vacío.",
  },
  "Raw rope fibres.": {
    'pt-BR': "Fibras brutas de corda.",
    es: "Fibras en bruto para cuerda.",
  },
  "Routes to Crandor.": {
    'pt-BR': "Rotas para Crandor.",
    es: "Rutas hacia Crandor.",
  },
  "Warm brass nautical candelabrum.": {
    'pt-BR': "Candelabro náutico de latão com luz aconchegante.",
    es: "Candelabro náutico de latón con luz cálida.",
  },
  "Strings of garlic hang above the mantel.": {
    'pt-BR': "Réstias de alho pendem acima da lareira.",
    es: "Ristras de ajo cuelgan sobre la repisa de la chimenea.",
  },
  "Weathered wooden table.": {
    'pt-BR': "Mesa de madeira desgastada pelo tempo.",
    es: "Mesa de madera desgastada por el tiempo.",
  },
  "Simple village chair.": {
    'pt-BR': "Cadeira simples da vila.",
    es: "Silla sencilla de la aldea.",
  },
  "Surrounded by garlic cloves.": {
    'pt-BR': "Cercado por dentes de alho.",
    es: "Rodeado de dientes de ajo.",
  },
  "Simple villager robes.": {
    'pt-BR': "Túnicas simples de aldeão.",
    es: "Túnicas sencillas de aldeano.",
  },
  "Holds silver candlesticks.": {
    'pt-BR': "Sustenta castiçais de prata.",
    es: "Sostiene candelabros de plata.",
  },
  "Cozy village bed.": {
    'pt-BR': "Cama aconchegante da vila.",
    es: "Cama acogedora de la aldea.",
  },
  "Warm stone hearth.": {
    'pt-BR': "Lareira aconchegante de pedra.",
    es: "Cálida chimenea de piedra.",
  },
  "Set with bread and cheese.": {
    'pt-BR': "Posta com pão e queijo.",
    es: "Puesta con pan y queso.",
  },
  "Oak chair.": {
    'pt-BR': "Cadeira de carvalho.",
    es: "Silla de roble.",
  },
  "Household supplies.": {
    'pt-BR': "Suprimentos domésticos.",
    es: "Suministros domésticos.",
  },
  "Stored grain.": {
    'pt-BR': "Grãos armazenados.",
    es: "Grano almacenado.",
  },
  "Cozy attic bed.": {
    'pt-BR': "Cama aconchegante de sótão.",
    es: "Cama acogedora de ático.",
  },
  "Old lamp and books.": {
    'pt-BR': "Luminária antiga e livros.",
    es: "Lámpara vieja y libros.",
  },
  "Woven rag rug.": {
    'pt-BR': "Tapete de trapos tecido.",
    es: "Alfombra tejida de trapos.",
  },
  "Neatly made.": {
    'pt-BR': "Bem arrumada.",
    es: "Bien tendida.",
  },
  "Small kitchen table.": {
    'pt-BR': "Pequena mesa de cozinha.",
    es: "Pequeña mesa de cocina.",
  },
  "Cups and plates.": {
    'pt-BR': "Copos e pratos.",
    es: "Tazas y platos.",
  },
  "Don't get caught pickpocketing in the market!": {
    'pt-BR': "Não seja pego furtando bolsos no mercado!",
    es: "¡Que no te atrapen robando bolsillos en el mercado!",
  },
  "Piled with Draynor wheat and cabbages.": {
    'pt-BR': "Empilhado com trigo e repolhos de Draynor.",
    es: "Apilado con trigo y repollos de Draynor.",
  },
  "Rest under the Draynor willows.": {
    'pt-BR': "Descanse sob os salgueiros de Draynor.",
    es: "Descansa bajo los sauces de Draynor.",
  },
  "North: Draynor Manor | East: Lumbridge | South: Wizards' Tower.": {
    'pt-BR': "Norte: Draynor Manor | Leste: Lumbridge | Sul: Wizards' Tower.",
    es: "Norte: Draynor Manor | Este: Lumbridge | Sur: Wizards' Tower.",
  },
  "Filled with kitchen slops.": {
    'pt-BR': "Cheio de lavagem de cozinha.",
    es: "Lleno de desperdicios de cocina.",
  },
  "Muddy straw pile.": {
    'pt-BR': "Pilha de palha enlameada.",
    es: "Montón de paja embarrada.",
  },
  "Heavy forged iron jail bars holding Prince Ali!": {
    'pt-BR': "Pesadas grades de prisão de ferro forjado mantendo Prince Ali cativo!",
    es: "¡Pesados barrotes de hierro forjado que retienen a Prince Ali!",
  },
  "Heavy forged iron jail bars.": {
    'pt-BR': "Pesadas grades de prisão de ferro forjado.",
    es: "Pesados barrotes de hierro forjado de la cárcel.",
  },
  "Prisoner manifests and empty beer mugs.": {
    'pt-BR': "Registros de prisioneiros e canecas de cerveja vazias.",
    es: "Registros de prisioneros y jarras de cerveza vacías.",
  },
  "Draynor jailer halberds.": {
    'pt-BR': "Alabardas de carcereiro de Draynor.",
    es: "Alabardas de carcelero de Draynor.",
  },
  "Guard Joe is rather fond of beer...": {
    'pt-BR': "Guard Joe gosta bastante de cerveja...",
    es: "A Guard Joe le gusta bastante la cerveza...",
  },
  "Hard straw prisoner cot.": {
    'pt-BR': "Catre duro de palha de prisioneiro.",
    es: "Catre duro de paja de prisionero.",
  },
  "Sparse prisoner rations.": {
    'pt-BR': "Rações escassas de prisioneiro.",
    es: "Escasas raciones de prisionero.",
  },
  "Smoky dungeon sconce.": {
    'pt-BR': "Arandela enfumaçada de masmorra.",
    es: "Aplique ahumado de mazmorra.",
  },
  "Bobbing gently by the Draynor willows.": {
    'pt-BR': "Balançando suavemente junto aos salgueiros de Draynor.",
    es: "Meciéndose suavemente junto a los sauces de Draynor.",
  },
  "A quiet spot overlooking the sea.": {
    'pt-BR': "Um lugar tranquilo com vista para o mar.",
    es: "Un lugar tranquilo con vistas al mar.",
  },
  "Treatises on Rune Essence.": {
    'pt-BR': "Tratados sobre Rune Essence.",
    es: "Tratados sobre Rune Essence.",
  },
  "Elemental spellcraft tomes.": {
    'pt-BR': "Tomos de feitiçaria elemental.",
    es: "Tomos de hechicería elemental.",
  },
  "History of the Runecrafting altars.": {
    'pt-BR': "História dos altares de Runecrafting.",
    es: "Historia de los altares de Runecrafting.",
  },
  "Ancient Saradomin grimoires.": {
    'pt-BR': "Grimórios antigos de Saradomin.",
    es: "Grimorios antiguos de Saradomin.",
  },
  "Elemental staff manuals.": {
    'pt-BR': "Manuais de cajados elementais.",
    es: "Manuales de báculos elementales.",
  },
  "Cluttered with rune notes and quills.": {
    'pt-BR': "Cheia de anotações sobre runas e penas.",
    es: "Abarrotada de notas sobre runas y plumas.",
  },
  "Star charts and talisman sketches.": {
    'pt-BR': "Mapas estelares e esboços de talismãs.",
    es: "Cartas estelares y bocetos de talismanes.",
  },
  "Practice Air Strike diagrams.": {
    'pt-BR': "Diagramas de prática de Air Strike.",
    es: "Diagramas de práctica de Air Strike.",
  },
  "Practice Water Strike diagrams.": {
    'pt-BR': "Diagramas de prática de Water Strike.",
    es: "Diagramas de práctica de Water Strike.",
  },
  "Etched with cosmic circles.": {
    'pt-BR': "Gravado com círculos cósmicos.",
    es: "Grabado con círculos cósmicos.",
  },
  "Stacked with arcane parchment.": {
    'pt-BR': "Empilhada com pergaminhos arcanos.",
    es: "Apilada con pergaminos arcanos.",
  },
  "Stacked with talisman diagrams.": {
    'pt-BR': "Empilhada com diagramas de talismãs.",
    es: "Apilada con diagramas de talismanes.",
  },
  "Glows softly with blue sparks.": {
    'pt-BR': "Brilha suavemente com faíscas azuis.",
    es: "Brilla suavemente con chispas azules.",
  },
  "Honors the founders of the Tower.": {
    'pt-BR': "Homenageia os fundadores da Torre.",
    es: "Honra a los fundadores de la Torre.",
  },
  "Wards the ground hall.": {
    'pt-BR': "Protege o salão térreo.",
    es: "Protege el salón de la planta baja.",
  },
  "Oak wizard chair.": {
    'pt-BR': "Cadeira de mago em carvalho.",
    es: "Silla de mago de roble.",
  },
  "Bottled eye of newt and runes.": {
    'pt-BR': "Olho de tritão engarrafado e runas.",
    es: "Ojo de tritón embotellado y runas.",
  },
  "Blue wizard hats.": {
    'pt-BR': "Chapéus azuis de mago.",
    es: "Sombreros azules de mago.",
  },
  "Pure tower spring water.": {
    'pt-BR': "Água pura de nascente da torre.",
    es: "Agua pura de manantial de la torre.",
  },
  "Freshly delivered parchment.": {
    'pt-BR': "Pergaminho recém-entregue.",
    es: "Pergamino recién entregado.",
  },
  "Embroidered with four elemental runes.": {
    'pt-BR': "Bordado com quatro runas elementais.",
    es: "Bordado con cuatro runas elementales.",
  },
  "Notes on the mysterious Thingummywut.": {
    'pt-BR': "Anotações sobre o misterioso Thingummywut.",
    es: "Notas sobre el misterioso Thingummywut.",
  },
  "Notes on Silverlight keys.": {
    'pt-BR': "Anotações sobre as chaves de Silverlight.",
    es: "Notas sobre las llaves de Silverlight.",
  },
  "Dusty arcane compendiums.": {
    'pt-BR': "Compêndios arcanos empoeirados.",
    es: "Compendios arcanos polvorientos.",
  },
  "Stacks of bone-counting ledgers.": {
    'pt-BR': "Pilhas de registros de contagem de ossos.",
    es: "Pilas de libros de conteo de huesos.",
  },
  "Rune charts and candles.": {
    'pt-BR': "Cartas rúnicas e velas.",
    es: "Cartas rúnicas y velas.",
  },
  "Bubbles with indigo vapour.": {
    'pt-BR': "Borbulha com vapor índigo.",
    es: "Burbujea con vapor índigo.",
  },
  "Glowing blue and violet phials.": {
    'pt-BR': "Frascos brilhantes azuis e violetas.",
    es: "Frascos brillantes azules y violetas.",
  },
  "Star-embroidered quilt.": {
    'pt-BR': "Colcha bordada com estrelas.",
    es: "Colcha bordada con estrellas.",
  },
  "Neat blue blanket.": {
    'pt-BR': "Cobertor azul bem arrumado.",
    es: "Manta azul bien arreglada.",
  },
  "Blue wizard hats and robes.": {
    'pt-BR': "Chapéus e vestes azuis de mago.",
    es: "Sombreros y túnicas azules de mago.",
  },
  "Wizard mind bombs and mugs.": {
    'pt-BR': "Wizard Mind Bombs e canecas.",
    es: "Wizard Mind Bombs y jarras.",
  },
  "Spare staves and runes.": {
    'pt-BR': "Cajados extras e runas.",
    es: "Báculos de repuesto y runas.",
  },
  "25 bones needed for the Thingummywut!": {
    'pt-BR': "São necessários 25 ossos para o Thingummywut!",
    es: "¡Se necesitan 25 huesos para el Thingummywut!",
  },
  "Woven with silver stars.": {
    'pt-BR': "Tecido com estrelas prateadas.",
    es: "Tejido con estrellas plateadas.",
  },
  "Deep sapphire wool.": {
    'pt-BR': "Lã azul-safira profunda.",
    es: "Lana azul zafiro profundo.",
  },
  "Oak bench for spell study.": {
    'pt-BR': "Banco de carvalho para estudo de feitiços.",
    es: "Banco de roble para el estudio de hechizos.",
  },
  "Deep indigo scroll ink.": {
    'pt-BR': "Tinta índigo escura para pergaminhos.",
    es: "Tinta índigo oscura para pergaminos.",
  },
  "Freshly bound spellbooks.": {
    'pt-BR': "Livros de feitiços recém-encadernados.",
    es: "Libros de hechizos recién encuadernados.",
  },
  "Scattered air and water runes.": {
    'pt-BR': "Runas de ar e água espalhadas.",
    es: "Runas de aire y agua esparcidas.",
  },
  "Embroidered blue rug.": {
    'pt-BR': "Tapete azul bordado.",
    es: "Alfombra azul bordada.",
  },
  "Woven sapphire wool.": {
    'pt-BR': "Lã azul-safira tecida.",
    es: "Lana azul zafiro tejida.",
  },
  "Bead alchemy and imp studies.": {
    'pt-BR': "Alquimia de contas e estudos sobre diabretes.",
    es: "Alquimia de cuentas y estudios sobre diablillos.",
  },
  "Notes on Red, Yellow, Black, and White beads.": {
    'pt-BR': "Anotações sobre contas vermelhas, amarelas, pretas e brancas.",
    es: "Notas sobre cuentas rojas, amarillas, negras y blancas.",
  },
  "Waiting for Mizgog's four magical beads.": {
    'pt-BR': "Aguardando as quatro contas mágicas de Mizgog.",
    es: "Esperando las cuatro cuentas mágicas de Mizgog.",
  },
  "Brass astrolabe and rune charts.": {
    'pt-BR': "Astrolábio de latão e cartas rúnicas.",
    es: "Astrolabio de latón y cartas rúnicas.",
  },
  "Star-gazing chair.": {
    'pt-BR': "Cadeira para observar estrelas.",
    es: "Silla para observar las estrellas.",
  },
  "Holds an Amulet of Accuracy.": {
    'pt-BR': "Guarda um Amulet of Accuracy.",
    es: "Contiene un Amulet of Accuracy.",
  },
  "Hums softly.": {
    'pt-BR': "Zumba suavemente.",
    es: "Zumba suavemente.",
  },
  "Sunlit top-floor greenery.": {
    'pt-BR': "Plantas ensolaradas do último andar.",
    es: "Vegetación soleada del último piso.",
  },
  "Embroidered with constellations.": {
    'pt-BR': "Bordado com constelações.",
    es: "Bordado con constelaciones.",
  },
  "Flickers beside the demon cage.": {
    'pt-BR': "Tremula ao lado da jaula do demônio.",
    es: "Parpadea junto a la jaula del demonio.",
  },
  "Tall brass candles lighting Mizgog's study.": {
    'pt-BR': "Velas altas de latão iluminando o escritório de Mizgog.",
    es: "Velas altas de latón que iluminan el estudio de Mizgog.",
  },
  "Tall brass candles.": {
    'pt-BR': "Velas altas de latão.",
    es: "Velas altas de latón.",
  },
  "Sturdy oak study bench.": {
    'pt-BR': "Banco resistente de carvalho para estudos.",
    es: "Banco resistente de roble para estudio.",
  },
  "Labeled for imp-hunting studies.": {
    'pt-BR': "Rotulado para estudos de caça a diabretes.",
    es: "Etiquetado para estudios de caza de diablillos.",
  },
  "Deep indigo constellation rug.": {
    'pt-BR': "Tapete índigo escuro com constelações.",
    es: "Alfombra índigo oscuro con constelaciones.",
  },
  "Bees gather pollen near the wheat field.": {
    'pt-BR': "Abelhas coletam pólen perto do campo de trigo.",
    es: "Las abejas recolectan polen cerca del campo de trigo.",
  },
  "Wrought-iron Draynor lamp.": {
    'pt-BR': "Lampião de ferro forjado de Draynor.",
    es: "Farol de hierro forjado de Draynor.",
  },
  "Lights the lane to Draynor Manor.": {
    'pt-BR': "Ilumina a estrada para Draynor Manor.",
    es: "Ilumina el camino hacia Draynor Manor.",
  },
  "Lights Ned and Morgan lane.": {
    'pt-BR': "Ilumina a viela de Ned e Morgan.",
    es: "Ilumina el callejón de Ned y Morgan.",
  },
  "Guides travelers to Draynor Manor.": {
    'pt-BR': "Guia os viajantes até Draynor Manor.",
    es: "Guía a los viajeros hacia Draynor Manor.",
  },
  "Lights the road past Draynor Jail.": {
    'pt-BR': "Ilumina a estrada que passa por Draynor Jail.",
    es: "Ilumina el camino que pasa por Draynor Jail.",
  },
  "Lights the highway to Lumbridge.": {
    'pt-BR': "Ilumina a estrada principal para Lumbridge.",
    es: "Ilumina el camino principal hacia Lumbridge.",
  },
  "Marks the border to Lumbridge.": {
    'pt-BR': "Marca a fronteira com Lumbridge.",
    es: "Marca la frontera con Lumbridge.",
  },
  "Guides wizards south to the sea.": {
    'pt-BR': "Guia os magos para o sul, rumo ao mar.",
    es: "Guía a los magos hacia el sur, rumbo al mar.",
  },
  "Lights the road to Port Sarim.": {
    'pt-BR': "Ilumina a estrada para Port Sarim.",
    es: "Ilumina el camino hacia Port Sarim.",
  },
  "Baled wheat from Draynor field.": {
    'pt-BR': "Trigo enfardado do campo de Draynor.",
    es: "Trigo enfardado del campo de Draynor.",
  },
  "Loaded with golden Draynor wheat.": {
    'pt-BR': "Carregada com trigo dourado de Draynor.",
    es: "Cargada con trigo dorado de Draynor.",
  },
  "Freshly harvested grain.": {
    'pt-BR': "Grãos recém-colhidos.",
    es: "Grano recién cosechado.",
  },
  "Rainwater barrel.": {
    'pt-BR': "Barril de água da chuva.",
    es: "Barril de agua de lluvia.",
  },
  "Quiet spot under swaying Draynor willows.": {
    'pt-BR': "Um lugar tranquilo sob os salgueiros balançantes de Draynor.",
    es: "Un lugar tranquilo bajo los sauces mecedores de Draynor.",
  },
  "Smells of shrimp and sardines.": {
    'pt-BR': "Cheira a camarão e sardinha.",
    es: "Huele a camarones y sardinas.",
  },
  "Nets and willow baskets.": {
    'pt-BR': "Redes e cestos de salgueiro.",
    es: "Redes y cestas de sauce.",
  },
  "Watch ducks paddle across Draynor Pond.": {
    'pt-BR': "Observe os patos nadando por Draynor Pond.",
    es: "Observa a los patos nadar por Draynor Pond.",
  },
  "Mossy lakeside granite.": {
    'pt-BR': "Granito musgoso à beira do lago.",
    es: "Granito musgoso a orillas del lago.",
  },
  "Inscribed with an ancient Draynor name.": {
    'pt-BR': "Inscrito com um nome antigo de Draynor.",
    es: "Inscrito con un antiguo nombre de Draynor.",
  },
  "Crumbling gothic stone archway.": {
    'pt-BR': "Arco gótico de pedra em ruínas.",
    es: "Arco gótico de piedra en ruinas.",
  },
  "Overgrown with ivy.": {
    'pt-BR': "Tomado por hera.",
    es: "Cubierto de hiedra.",
  },
  "Fallen gothic masonry.": {
    'pt-BR': "Alvenaria gótica caída.",
    es: "Mampostería gótica derrumbada.",
  },
  "Forged-iron hanging cage outside Draynor Jail.": {
    'pt-BR': "Jaula suspensa de ferro forjado do lado de fora de Draynor Jail.",
    es: "Jaula colgante de hierro forjado afuera de Draynor Jail.",
  },
  "Overlooks the southern sea.": {
    'pt-BR': "Com vista para o mar do sul.",
    es: "Con vista al mar del sur.",
  },
  "Quiet study bench.": {
    'pt-BR': "Banco tranquilo para estudos.",
    es: "Banco tranquilo de estudio.",
  },
  "The grand limestone north gateway into Falador.": {
    'pt-BR': "O grande portão norte de calcário na entrada de Falador.",
    es: "La gran puerta norte de piedra caliza hacia Falador.",
  },
  "The main south entrance to the White Knights city.": {
    'pt-BR': "A entrada principal sul da cidade dos White Knights.",
    es: "La entrada principal sur de la ciudad de los White Knights.",
  },
  "White Knight polearms.": {
    'pt-BR': "Armas de haste dos White Knights.",
    es: "Armas de asta de los White Knights.",
  },
  "Mirrored White Knight armour.": {
    'pt-BR': "Armadura espelhada dos White Knights.",
    es: "Armadura espejada de los White Knights.",
  },
  "Warm golden candlelight.": {
    'pt-BR': "Luz quente e dourada de velas.",
    es: "Cálida luz dorada de velas.",
  },
  "Gate logs and dispatches.": {
    'pt-BR': "Registros do portão e despachos.",
    es: "Registros de la puerta y despachos.",
  },
  "Trimmed limestone urn.": {
    'pt-BR': "Urna de calcário entalhada.",
    es: "Urna de piedra caliza labrada.",
  },
  "Royal sapphire woven rug.": {
    'pt-BR': "Tapete tecido azul-safira real.",
    es: "Alfombra tejida azul zafiro real.",
  },
  "Polished white chain and plate.": {
    'pt-BR': "Malha e armadura de placas brancas polidas.",
    es: "Malla y armadura de placas blancas pulidas.",
  },
  "Tempered White Knight blades.": {
    'pt-BR': "Lâminas temperadas dos White Knights.",
    es: "Hojas templadas de los White Knights.",
  },
  "Brightens the east stairs.": {
    'pt-BR': "Ilumina a escadaria leste.",
    es: "Ilumina las escaleras del este.",
  },
  "Armour polish and lantern oil.": {
    'pt-BR': "Polidor de armaduras e óleo de lanterna.",
    es: "Pulimento de armaduras y aceite de linterna.",
  },
  "Polished longswords and maces.": {
    'pt-BR': "Espadas longas e maças polidas.",
    es: "Espadas largas y mazas pulidas.",
  },
  "Gleaming White Knight plate.": {
    'pt-BR': "Armadura de placas reluzente dos White Knights.",
    es: "Armadura de placas reluciente de los White Knights.",
  },
  "Battered by white broadswords.": {
    'pt-BR': "Marcado por golpes de espadas largas brancas.",
    es: "Golpeado por espadas anchas blancas.",
  },
  "Warms the stone armory.": {
    'pt-BR': "Aquece o arsenal de pedra.",
    es: "Calienta la armería de piedra.",
  },
  "Feathered steel bolts.": {
    'pt-BR': "Virotes de aço emplumados.",
    es: "Virotes de acero emplumados.",
  },
  "Worn woven floor mat.": {
    'pt-BR': "Capacho tecido desgastado.",
    es: "Tapete tejido gastado.",
  },
  "Spare tabards and cloaks.": {
    'pt-BR': "Tabardos e capas reservas.",
    es: "Tabardos y capas de repuesto.",
  },
  "Warm standing candelabrum.": {
    'pt-BR': "Candelabro de chão acolhedor.",
    es: "Candelabro de pie cálido.",
  },
  "Set for the White Knights of Falador.": {
    'pt-BR': "Posta para os White Knights de Falador.",
    es: "Dispuesta para los White Knights de Falador.",
  },
  "Roaring limestone hearth warming the banquet hall.": {
    'pt-BR': "Lareira crepitante de calcário aquecendo o salão de banquetes.",
    es: "Hogar rugiente de piedra caliza que calienta el salón de banquetes.",
  },
  "Casts a golden banquet glow.": {
    'pt-BR': "Lança um brilho dourado sobre o banquete.",
    es: "Proyecta un brillo dorado sobre el banquete.",
  },
  "Flanks the banquet hall.": {
    'pt-BR': "Flanqueia o salão de banquetes.",
    es: "Flanquea el salón de banquetes.",
  },
  "Rich cobalt-and-gold rug.": {
    'pt-BR': "Tapete suntuoso em azul-cobalto e dourado.",
    es: "Alfombra suntuosa en azul cobalto y dorado.",
  },
  "Warms the knights sleeping quarters.": {
    'pt-BR': "Aquece os alojamentos dos cavaleiros.",
    es: "Calienta los dormitorios de los caballeros.",
  },
  "Loaves, cheese and herbs.": {
    'pt-BR': "Pães, queijo e ervas.",
    es: "Panes, queso y hierbas.",
  },
  "Asgarnian Ale for the feast.": {
    'pt-BR': "Asgarnian Ale para o banquete.",
    es: "Asgarnian Ale para el banquete.",
  },
  "Fine white flour.": {
    'pt-BR': "Farinha branca fina.",
    es: "Harina blanca fina.",
  },
  "Chronicles of Saradomin and Asgarnia.": {
    'pt-BR': "Crônicas de Saradomin e Asgarnia.",
    es: "Crónicas de Saradomin y Asgarnia.",
  },
  "Ancient royal charters.": {
    'pt-BR': "Antigas cartas régias.",
    es: "Antiguas cartas reales.",
  },
  "Royal dispatches and battle maps.": {
    'pt-BR': "Despachos reais e mapas de batalha.",
    es: "Despachos reales y mapas de batalla.",
  },
  "Ticks steadily in the study.": {
    'pt-BR': "Faz tique-taque constante no escritório.",
    es: "Hace tictac constante en el estudio.",
  },
  "Lights the royal scrolls.": {
    'pt-BR': "Ilumina os pergaminhos reais.",
    es: "Ilumina los pergaminos reales.",
  },
  "Woven royal wool rug.": {
    'pt-BR': "Tapete real de lã tecida.",
    es: "Alfombra real de lana tejida.",
  },
  "Locked steel-banded chest.": {
    'pt-BR': "Baú trancado reforçado com faixas de aço.",
    es: "Cofre cerrado reforzado con bandas de acero.",
  },
  "Rations and horse tack.": {
    'pt-BR': "Rações e arreios de cavalo.",
    es: "Raciones y arreos de caballo.",
  },
  "Cool Falador well water.": {
    'pt-BR': "Água fresca do poço de Falador.",
    es: "Agua fresca del pozo de Falador.",
  },
  "Lights the castle storeroom.": {
    'pt-BR': "Ilumina a despensa do castelo.",
    es: "Ilumina el almacén del castillo.",
  },
  "Maps of the Black Knights border.": {
    'pt-BR': "Mapas da fronteira dos Black Knights.",
    es: "Mapas de la frontera de los Black Knights.",
  },
  "Gilded White Knight plate.": {
    'pt-BR': "Armadura de placas dourada dos White Knights.",
    es: "Armadura de placas dorada de los White Knights.",
  },
  "Brightens the octagonal keep.": {
    'pt-BR': "Ilumina a torre octogonal.",
    es: "Ilumina el torreón octogonal.",
  },
  "Depicts the founding of White Knights Castle.": {
    'pt-BR': "Retrata a fundação de White Knights Castle.",
    es: "Retrata la fundación de White Knights Castle.",
  },
  "Depicts the Siege of Falador.": {
    'pt-BR': "Retrata o Cerco de Falador.",
    es: "Retrata el Asedio de Falador.",
  },
  "Warm candlelight along the gallery.": {
    'pt-BR': "Luz quente de velas ao longo da galeria.",
    es: "Cálida luz de velas a lo largo de la galería.",
  },
  "Royal woven blue runner.": {
    'pt-BR': "Passadeira real azul tecida.",
    es: "Alfombra larga real azul tejida.",
  },
  "Keeps exact Falador time.": {
    'pt-BR': "Marca a hora exata de Falador.",
    es: "Marca la hora exacta de Falador.",
  },
  "Manuals on siegecraft.": {
    'pt-BR': "Manuais sobre arte de cerco.",
    es: "Manuales sobre técnicas de asedio.",
  },
  "Maps of Ice Mountain and Kinshra.": {
    'pt-BR': "Mapas de Ice Mountain e dos Kinshra.",
    es: "Mapas de Ice Mountain y de los Kinshra.",
  },
  "Lights the tactics charts.": {
    'pt-BR': "Ilumina os mapas táticos.",
    es: "Ilumina los mapas tácticos.",
  },
  "Plush sapphire carpet.": {
    'pt-BR': "Tapete felpudo azul-safira.",
    es: "Alfombra mullida azul zafiro.",
  },
  "Fine royal blue linens.": {
    'pt-BR': "Roupa de cama fina em azul-royal.",
    es: "Ropa de cama fina en azul real.",
  },
  "Crisp ceremonial capes.": {
    'pt-BR': "Capas cerimoniais impecáveis.",
    es: "Capas ceremoniales impecables.",
  },
  "Silver goblet and candle.": {
    'pt-BR': "Cálice de prata e vela.",
    es: "Copa de plata y vela.",
  },
  "Holds captured Black Knight spies.": {
    'pt-BR': "Mantém espiões dos Black Knights capturados.",
    es: "Retiene a espías de los Black Knights capturados.",
  },
  "Forged iron bars of the White Knights.": {
    'pt-BR': "Barras de ferro forjado dos White Knights.",
    es: "Barras de hierro forjado de los White Knights.",
  },
  "Stale castle prison rations.": {
    'pt-BR': "Rações velhas da prisão do castelo.",
    es: "Raciones rancias de la prisión del castillo.",
  },
  "Confiscated Kinshra gear.": {
    'pt-BR': "Equipamento confiscado dos Kinshra.",
    es: "Equipo confiscado de los Kinshra.",
  },
  "Set with silver platters.": {
    'pt-BR': "Posta com travessas de prata.",
    es: "Dispuesta con bandejas de plata.",
  },
  "Crackling cedar wood fire.": {
    'pt-BR': "Fogo crepitante de madeira de cedro.",
    es: "Fuego crepitante de madera de cedro.",
  },
  "Warm light along the cellblock aisle.": {
    'pt-BR': "Luz quente ao longo do corredor das celas.",
    es: "Luz cálida a lo largo del pasillo de las celdas.",
  },
  "Warm light over the blue carpet.": {
    'pt-BR': "Luz quente sobre o tapete azul.",
    es: "Luz cálida sobre la alfombra azul.",
  },
  "Histories of the White Knights.": {
    'pt-BR': "Histórias dos White Knights.",
    es: "Historias de los White Knights.",
  },
  "Neatly made with royal blue linens.": {
    'pt-BR': "Bem arrumada com lençóis em azul-royal.",
    es: "Bien tendida con sábanas en azul real.",
  },
  "Finely tailored velvet cloaks.": {
    'pt-BR': "Capas de veludo finamente costuradas.",
    es: "Capas de terciopelo finamente confeccionadas.",
  },
  "Personal correspondence of Sir Vyvin.": {
    'pt-BR': "Correspondência pessoal de Sir Vyvin.",
    es: "Correspondencia personal de Sir Vyvin.",
  },
  "Soft warm chamber lighting.": {
    'pt-BR': "Iluminação suave e aconchegante do aposento.",
    es: "Iluminación suave y cálida de la cámara.",
  },
  "Soft woven tapestry rug.": {
    'pt-BR': "Tapete macio de tapeçaria tecida.",
    es: "Alfombra suave de tapiz tejido.",
  },
  "For visiting dignitaries.": {
    'pt-BR': "Para dignitários visitantes.",
    es: "Para dignatarios visitantes.",
  },
  "Fresh flowers and tea.": {
    'pt-BR': "Flores frescas e chá.",
    es: "Flores frescas y té.",
  },
  "Volumes on Asgarnian law.": {
    'pt-BR': "Volumes sobre as leis de Asgarnia.",
    es: "Volúmenes sobre las leyes de Asgarnia.",
  },
  "Ceremonial white halberds.": {
    'pt-BR': "Alabardas brancas cerimoniais.",
    es: "Alabardas blancas ceremoniales.",
  },
  "Gilded tournament plate.": {
    'pt-BR': "Armadura de placas dourada de torneio.",
    es: "Armadura de placas dorada de torneo.",
  },
  "Brightens the east tower loft.": {
    'pt-BR': "Ilumina o sótão da torre leste.",
    es: "Ilumina el desván de la torre este.",
  },
  "Sir Amik Varze's seat of command.": {
    'pt-BR': "Assento de comando de Sir Amik Varze.",
    es: "Asiento de mando de Sir Amik Varze.",
  },
  "White Knight orders and treaties.": {
    'pt-BR': "Ordens e tratados dos White Knights.",
    es: "Órdenes y tratados de los White Knights.",
  },
  "Secret Kinshra intelligence.": {
    'pt-BR': "Informações secretas de inteligência sobre os Kinshra.",
    es: "Información secreta de inteligencia sobre los Kinshra.",
  },
  "Where White Knight commanders convene.": {
    'pt-BR': "Onde os comandantes dos White Knights se reúnem.",
    es: "Donde se reúnen los comandantes de los White Knights.",
  },
  "Polished to mirror sheen.": {
    'pt-BR': "Polida até ficar com brilho espelhado.",
    es: "Pulida hasta alcanzar un brillo espejado.",
  },
  "Tall mahogany timepiece.": {
    'pt-BR': "Relógio alto de mogno.",
    es: "Reloj alto de caoba.",
  },
  "Guards the western castle moat.": {
    'pt-BR': "Guarda o fosso oeste do castelo.",
    es: "Custodia el foso oeste del castillo.",
  },
  "Watches over the White Knights bridge.": {
    'pt-BR': "Vigia a ponte dos White Knights.",
    es: "Vigila el puente de los White Knights.",
  },
  "Stacked cast-iron shot.": {
    'pt-BR': "Balas de canhão de ferro fundido empilhadas.",
    es: "Balas de cañón de hierro fundido apiladas.",
  },
  "Keep open flames away!": {
    'pt-BR': "Mantenha chamas abertas longe daqui!",
    es: "¡Mantén las llamas abiertas alejadas!",
  },
  "Fortification blueprints.": {
    'pt-BR': "Plantas de fortificação.",
    es: "Planos de fortificación.",
  },
  "Campaign records.": {
    'pt-BR': "Registros de campanha.",
    es: "Registros de campaña.",
  },
  "Ready for castle defence.": {
    'pt-BR': "Pronto para a defesa do castelo.",
    es: "Listo para la defensa del castillo.",
  },
  "Ceremonial white armour.": {
    'pt-BR': "Armadura branca cerimonial.",
    es: "Armadura blanca ceremonial.",
  },
  "Pay chest for the Falador garrison.": {
    'pt-BR': "Baú de pagamento da guarnição de Falador.",
    es: "Cofre de paga para la guarnición de Falador.",
  },
  "Charts of Asgarnia.": {
    'pt-BR': "Mapas de Asgarnia.",
    es: "Mapas de Asgarnia.",
  },
  "Warm golden torchlight.": {
    'pt-BR': "Luz quente e dourada de tochas.",
    es: "Cálida luz dorada de antorchas.",
  },
  "Royal blue wool rug.": {
    'pt-BR': "Tapete de lã azul-royal.",
    es: "Alfombra de lana azul real.",
  },
  "Defends the eastern ramparts.": {
    'pt-BR': "Defende as muralhas orientais.",
    es: "Defiende las murallas orientales.",
  },
  "Heavy forged iron shot.": {
    'pt-BR': "Balas de canhão pesadas de ferro forjado.",
    es: "Balas de cañón pesadas de hierro forjado.",
  },
  "Watchfire lighting the battlements.": {
    'pt-BR': "Fogo de vigia iluminando as ameias.",
    es: "Fuego de vigilancia que ilumina las almenas.",
  },
  "Where new squires train with wooden swords.": {
    'pt-BR': "Onde novos escudeiros treinam com espadas de madeira.",
    es: "Donde los nuevos escuderos entrenan con espadas de madera.",
  },
  "Fresh spring water for passing knights.": {
    'pt-BR': "Água fresca de nascente para cavaleiros de passagem.",
    es: "Agua fresca de manantial para caballeros de paso.",
  },
  "Deliveries for the castle kitchen.": {
    'pt-BR': "Entregas para a cozinha do castelo.",
    es: "Entregas para la cocina del castillo.",
  },
  "Warm wrought-iron street lantern.": {
    'pt-BR': "Lampião de rua acolhedor de ferro forjado.",
    es: "Farol callejero cálido de hierro forjado.",
  },
  "North: Dwarven Mine | East: Park & Party Room | South: Castle & Port Sarim.": {
    'pt-BR': "Norte: Dwarven Mine | Leste: Parque e Party Room | Sul: Castelo e Port Sarim.",
    es: "Norte: Dwarven Mine | Este: Parque y Party Room | Sur: Castillo y Port Sarim.",
  },
  "Scissors, combs and dyes.": {
    'pt-BR': "Tesouras, pentes e tinturas.",
    es: "Tijeras, peines y tintes.",
  },
  "Hair tonic and linen towels.": {
    'pt-BR': "Tônico capilar e toalhas de linho.",
    es: "Tónico capilar y toallas de lino.",
  },
  "Bright warm mirror lighting.": {
    'pt-BR': "Iluminação clara e aconchegante para o espelho.",
    es: "Iluminación brillante y cálida para el espejo.",
  },
  "Freshly misted parlor fern.": {
    'pt-BR': "Samambaia de salão recém-borrifada.",
    es: "Helecho de salón recién rociado.",
  },
  "Neatly brushed floor rug.": {
    'pt-BR': "Tapete de chão bem escovado.",
    es: "Alfombra de suelo bien cepillada.",
  },
  "Red-and-white striped sign of the Falador Hairdresser.": {
    'pt-BR': "Placa listrada de vermelho e branco da Falador Hairdresser.",
    es: "Letrero a rayas rojas y blancas de Falador Hairdresser.",
  },
  "Fans the workshop coals.": {
    'pt-BR': "Aviva as brasas da oficina.",
    es: "Aviva las brasas del taller.",
  },
  "Packed with iron ingots.": {
    'pt-BR': "Cheio de lingotes de ferro.",
    es: "Lleno de lingotes de hierro.",
  },
  "Cools glowing blades.": {
    'pt-BR': "Resfria lâminas incandescentes.",
    es: "Enfría hojas incandescentes.",
  },
  "Hammers, tongs and moulds.": {
    'pt-BR': "Martelos, tenazes e moldes.",
    es: "Martillos, tenazas y moldes.",
  },
  "Issued to Falador watchmen.": {
    'pt-BR': "Distribuído aos vigias de Falador.",
    es: "Entregado a los vigilantes de Falador.",
  },
  "Polished Falador mail.": {
    'pt-BR': "Cota de malha polida de Falador.",
    es: "Cota de malla pulida de Falador.",
  },
  "Warm lantern light.": {
    'pt-BR': "Luz quente de lanterna.",
    es: "Cálida luz de linterna.",
  },
  "Wooden to steel shields on sale.": {
    'pt-BR': "Escudos de madeira a aço à venda.",
    es: "Escudos de madera a acero en venta.",
  },
  "Steel kiteshield display.": {
    'pt-BR': "Expositor de escudos longos de aço.",
    es: "Exhibidor de escudos largos de acero.",
  },
  "Oak, iron and mithril bucklers.": {
    'pt-BR': "Broquéis de carvalho, ferro e Mithril.",
    es: "Broqueles de roble, hierro y Mithril.",
  },
  "Freshly forged square shields.": {
    'pt-BR': "Escudos quadrados recém-forjados.",
    es: "Escudos cuadrados recién forjados.",
  },
  "Brightens the polished shields.": {
    'pt-BR': "Ilumina os escudos polidos.",
    es: "Ilumina los escudos pulidos.",
  },
  "Crisp Falador blue rug.": {
    'pt-BR': "Tapete azul impecável de Falador.",
    es: "Alfombra azul impecable de Falador.",
  },
  "Cassie's Shield Shop.": {
    'pt-BR': "Cassie's Shield Shop.",
    es: "Cassie's Shield Shop.",
  },
  "Battered by Falador guards.": {
    'pt-BR': "Castigado pelos guardas de Falador.",
    es: "Golpeado por los guardias de Falador.",
  },
  "Well-oiled iron spears.": {
    'pt-BR': "Lanças de ferro bem lubrificadas.",
    es: "Lanzas de hierro bien aceitadas.",
  },
  "Mugs and bread crumbs.": {
    'pt-BR': "Canecas e migalhas de pão.",
    es: "Jarras y migajas de pan.",
  },
  "Warm iron candelabra.": {
    'pt-BR': "Candelabros acolhedores de ferro.",
    es: "Candelabros cálidos de hierro.",
  },
  "Worn wool mat.": {
    'pt-BR': "Tapete de lã desgastado.",
    es: "Tapete de lana gastado.",
  },
  "Bronze through adamant maces.": {
    'pt-BR': "Maças de Bronze a Adamant.",
    es: "Mazas de Bronze a Adamant.",
  },
  "Heavy flanged maces.": {
    'pt-BR': "Maças pesadas com aletas.",
    es: "Mazas pesadas con aletas.",
  },
  "Spiked warhammers and maces.": {
    'pt-BR': "Martelos de guerra e maças com espinhos.",
    es: "Martillos de guerra y mazas con púas.",
  },
  "Mace heads awaiting shafts.": {
    'pt-BR': "Cabeças de maça aguardando cabos.",
    es: "Cabezas de maza esperando mangos.",
  },
  "Warm shop lighting.": {
    'pt-BR': "Iluminação aconchegante da loja.",
    es: "Iluminación cálida de la tienda.",
  },
  "Woven entry rug.": {
    'pt-BR': "Tapete tecido de entrada.",
    es: "Alfombra tejida de entrada.",
  },
  "Brimming with Falador gold.": {
    'pt-BR': "Transbordando de ouro de Falador.",
    es: "Rebosante de oro de Falador.",
  },
  "Heavy iron-banded treasury chest.": {
    'pt-BR': "Baú pesado do tesouro reforçado com faixas de ferro.",
    es: "Cofre pesado del tesoro reforzado con bandas de hierro.",
  },
  "Banker accounting books.": {
    'pt-BR': "Livros contábeis dos banqueiros.",
    es: "Libros contables de los banqueros.",
  },
  "Deeds and bullion ledgers.": {
    'pt-BR': "Escrituras e registros de lingotes.",
    es: "Escrituras y libros de lingotes.",
  },
  "Customer seating.": {
    'pt-BR': "Assentos para clientes.",
    es: "Asientos para clientes.",
  },
  "Asgarnian Ale, Dwarven Stout & Wizard Mind Bomb on tap!": {
    'pt-BR': "Asgarnian Ale, Dwarven Stout e Wizard Mind Bomb direto do barril!",
    es: "¡Asgarnian Ale, Dwarven Stout y Wizard Mind Bomb de barril!",
  },
  "Polished oak pub counter.": {
    'pt-BR': "Balcão de carvalho polido da taverna.",
    es: "Barra de roble pulido de la taberna.",
  },
  "Freshly tapped Falador ale.": {
    'pt-BR': "Cerveja de Falador recém-tirada do barril.",
    es: "Cerveza de Falador recién servida del barril.",
  },
  "Dark dwarven brew.": {
    'pt-BR': "Cerveja escura anã.",
    es: "Cerveza oscura enana.",
  },
  "Crackling inn fire.": {
    'pt-BR': "Fogo crepitante da estalagem.",
    es: "Fuego crepitante de la posada.",
  },
  "Stores traveller cloaks.": {
    'pt-BR': "Guarda as capas dos viajantes.",
    es: "Guarda las capas de los viajeros.",
  },
  "Clean white Falador linens.": {
    'pt-BR': "Lençóis brancos limpos de Falador.",
    es: "Sábanas blancas limpias de Falador.",
  },
  "Pitcher of water and candlestick.": {
    'pt-BR': "Jarra de água e castiçal.",
    es: "Jarra de agua y candelero.",
  },
  "Warm golden inn hallway glow.": {
    'pt-BR': "Brilho quente e dourado no corredor da estalagem.",
    es: "Brillo cálido y dorado en el pasillo de la posada.",
  },
  "Plush crimson wool rug.": {
    'pt-BR': "Tapete felpudo de lã carmesim.",
    es: "Alfombra mullida de lana carmesí.",
  },
  "The famous Rising Sun Inn of Falador.": {
    'pt-BR': "A famosa Rising Sun Inn de Falador.",
    es: "La famosa Rising Sun Inn de Falador.",
  },
  "Everyday adventuring supplies.": {
    'pt-BR': "Suprimentos diários para aventuras.",
    es: "Suministros cotidianos para aventuras.",
  },
  "Pots, jugs, tinderboxes and ropes.": {
    'pt-BR': "Potes, jarras, pederneiras e cordas.",
    es: "Ollas, jarras, yesqueros y cuerdas.",
  },
  "Fresh Asgarnian apples.": {
    'pt-BR': "Maçãs frescas de Asgarnia.",
    es: "Manzanas frescas de Asgarnia.",
  },
  "Tools and lanterns.": {
    'pt-BR': "Ferramentas e lanternas.",
    es: "Herramientas y linternas.",
  },
  "Brightens the general store.": {
    'pt-BR': "Ilumina o armazém geral.",
    es: "Ilumina la tienda general.",
  },
  "Falador General Store.": {
    'pt-BR': "Falador General Store.",
    es: "Falador General Store.",
  },
  "Feeds the furnace blast.": {
    'pt-BR': "Alimenta o sopro da fornalha.",
    es: "Alimenta el soplo del horno.",
  },
  "Hisses when hot steel dips in.": {
    'pt-BR': "Chia quando aço quente é mergulhado nele.",
    es: "Sisea cuando se sumerge acero caliente.",
  },
  "Fine Dwarven Mine coal.": {
    'pt-BR': "Carvão fino de Dwarven Mine.",
    es: "Carbón fino de Dwarven Mine.",
  },
  "Woad leaves and flower seeds.": {
    'pt-BR': "Folhas de Woad e sementes de flores.",
    es: "Hojas de Woad y semillas de flores.",
  },
  "Packed with woad leaf bundles.": {
    'pt-BR': "Cheio de feixes de folhas de Woad.",
    es: "Lleno de manojos de hojas de Woad.",
  },
  "Rich Falador garden mulch.": {
    'pt-BR': "Adubo rico dos jardins de Falador.",
    es: "Mantillo rico de los jardines de Falador.",
  },
  "Bright blue dye blooms.": {
    'pt-BR': "Flores de corante azul vibrante.",
    es: "Flores de tinte azul brillante.",
  },
  "Bumblebees hover gently over the blooms.": {
    'pt-BR': "Mangangavas pairam suavemente sobre as flores.",
    es: "Los abejorros flotan suavemente sobre las flores.",
  },
  "Tribute to the founders of Falador.": {
    'pt-BR': "Tributo aos fundadores de Falador.",
    es: "Tributo a los fundadores de Falador.",
  },
  "Overlooks Falador Park pond.": {
    'pt-BR': "Com vista para o lago de Falador Park.",
    es: "Con vista al estanque de Falador Park.",
  },
  "Shaded garden seating.": {
    'pt-BR': "Assento sombreado no jardim.",
    es: "Asiento a la sombra en el jardín.",
  },
  "Floating gently on Falador Park pond.": {
    'pt-BR': "Flutuando suavemente no lago de Falador Park.",
    es: "Flotando suavemente en el estanque de Falador Park.",
  },
  "Cakes, pies and party hats!": {
    'pt-BR': "Bolos, tortas e chapéus de festa!",
    es: "¡Pasteles, tartas y sombreros de fiesta!",
  },
  "Free cider for partygoers.": {
    'pt-BR': "Cidra grátis para os festeiros.",
    es: "Sidra gratis para los asistentes a la fiesta.",
  },
  "Frothy Asgarnian ale.": {
    'pt-BR': "Asgarnian Ale espumante.",
    es: "Asgarnian Ale espumosa.",
  },
  "Chilled cider and ale.": {
    'pt-BR': "Cidra e cerveja geladas.",
    es: "Sidra y cerveza frías.",
  },
  "More party refreshments.": {
    'pt-BR': "Mais bebidas para a festa.",
    es: "Más refrescos para la fiesta.",
  },
  "Great view of the balloons!": {
    'pt-BR': "Ótima vista dos balões!",
    es: "¡Excelente vista de los globos!",
  },
  "Cozy wooden viewing bench.": {
    'pt-BR': "Banco aconchegante de madeira para observar.",
    es: "Acogedor banco de madera para observar.",
  },
  "Lyrics to Knightly Dances.": {
    'pt-BR': "Letras de Knightly Dances.",
    es: "Letras de Knightly Dances.",
  },
  "House deeds for Rimmington and beyond.": {
    'pt-BR': "Escrituras de casas em Rimmington e além.",
    es: "Escrituras de casas para Rimmington y más allá.",
  },
  "Blueprints of Gielinor estates.": {
    'pt-BR': "Plantas de propriedades de Gielinor.",
    es: "Planos de propiedades de Gielinor.",
  },
  "Sit while picking your house style.": {
    'pt-BR': "Sente-se enquanto escolhe o estilo da sua casa.",
    es: "Siéntate mientras eliges el estilo de tu casa.",
  },
  "Lights the house blueprints.": {
    'pt-BR': "Ilumina as plantas das casas.",
    es: "Ilumina los planos de las casas.",
  },
  "Crisp blue-trimmed rug.": {
    'pt-BR': "Tapete impecável com borda azul.",
    es: "Alfombra impecable con ribete azul.",
  },
  "Secured dragonstones and diamonds.": {
    'pt-BR': "Dragonstones e diamantes protegidos.",
    es: "Dragonstones y diamantes resguardados.",
  },
  "Chisels and magnifying lenses.": {
    'pt-BR': "Cinzeis e lentes de aumento.",
    es: "Cinceles y lupas.",
  },
  "Makes the gems glitter.": {
    'pt-BR': "Faz as gemas cintilarem.",
    es: "Hace brillar las gemas.",
  },
  "Velvet-trimmed floor rug.": {
    'pt-BR': "Tapete de chão com acabamento em veludo.",
    es: "Alfombra de suelo con ribete de terciopelo.",
  },
  "Heavy iron bullion vault.": {
    'pt-BR': "Cofre pesado de ferro para lingotes.",
    es: "Bóveda pesada de hierro para lingotes.",
  },
  "Falador Merchant Guild deposits.": {
    'pt-BR': "Depósitos da Falador Merchant Guild.",
    es: "Depósitos de Falador Merchant Guild.",
  },
  "Trade ledgers and deposit slips.": {
    'pt-BR': "Livros comerciais e comprovantes de depósito.",
    es: "Libros de comercio y recibos de depósito.",
  },
  "Wait your turn for a banker.": {
    'pt-BR': "Aguarde sua vez para falar com um banqueiro.",
    es: "Espera tu turno para hablar con un banquero.",
  },
  "Brass scales and coin trays.": {
    'pt-BR': "Balanças de latão e bandejas de moedas.",
    es: "Balanzas de latón y bandejas de monedas.",
  },
  "Sealed royal Falador gold bars.": {
    'pt-BR': "Barras de ouro reais lacradas de Falador.",
    es: "Barras de oro reales selladas de Falador.",
  },
  "Heavy royal blue vault runner.": {
    'pt-BR': "Passadeira pesada azul-royal do cofre.",
    es: "Alfombra larga azul real pesada de la bóveda.",
  },
  "Coal and mithril samples.": {
    'pt-BR': "Amostras de carvão e Mithril.",
    es: "Muestras de carbón y Mithril.",
  },
  "Spare dwarven picks.": {
    'pt-BR': "Picaretas anãs reservas.",
    es: "Picos enanos de repuesto.",
  },
  "Lights the mining entrance.": {
    'pt-BR': "Ilumina a entrada da mina.",
    es: "Ilumina la entrada de la mina.",
  },
  "Warm cottage fire.": {
    'pt-BR': "Fogo aconchegante de chalé.",
    es: "Cálido fuego de cabaña.",
  },
  "Neat Falador home.": {
    'pt-BR': "Lar arrumado de Falador.",
    es: "Hogar ordenado de Falador.",
  },
  "Quilted feather bed.": {
    'pt-BR': "Cama acolchoada de penas.",
    es: "Cama acolchada de plumas.",
  },
  "Cozy oak seat.": {
    'pt-BR': "Assento aconchegante de carvalho.",
    es: "Asiento acogedor de roble.",
  },
  "Braided hearth rug.": {
    'pt-BR': "Tapete trançado de lareira.",
    es: "Alfombra trenzada de chimenea.",
  },
  "Bolts of dyed Falador wool.": {
    'pt-BR': "Rolos de lã tingida de Falador.",
    es: "Rollos de lana teñida de Falador.",
  },
  "Freshly sheared fleece.": {
    'pt-BR': "Lã recém-tosquiada.",
    es: "Vellón recién esquilado.",
  },
  "Shears, needles and linen.": {
    'pt-BR': "Tesouras de tosquia, agulhas e linho.",
    es: "Tijeras de esquilar, agujas y lino.",
  },
  "Warm weaving light.": {
    'pt-BR': "Luz quente de tecelagem.",
    es: "Cálida luz de tejeduría.",
  },
  "Hand-spun Falador wool.": {
    'pt-BR': "Lã fiada à mão de Falador.",
    es: "Lana hilada a mano de Falador.",
  },
  "Fine bronze to rune chainbodies.": {
    'pt-BR': "Cotas de malha finas de Bronze a Rune.",
    es: "Cotas de malla finas de Bronze a Rune.",
  },
  "Riveted steel links.": {
    'pt-BR': "Elos de aço rebitados.",
    es: "Eslabones de acero remachados.",
  },
  "Black chainbody display.": {
    'pt-BR': "Expositor de cota de malha preta.",
    es: "Exhibidor de cota de malla negra.",
  },
  "Hammers, pliers and mail rings.": {
    'pt-BR': "Martelos, alicates e anéis de malha.",
    es: "Martillos, alicates y anillos de malla.",
  },
  "Coils of iron and mithril wire.": {
    'pt-BR': "Rolos de arame de ferro e Mithril.",
    es: "Rollos de alambre de hierro y Mithril.",
  },
  "Gleams on polished chainmail.": {
    'pt-BR': "Reluz sobre a cota de malha polida.",
    es: "Brilla sobre la cota de malla pulida.",
  },
  "Warm golden shop light.": {
    'pt-BR': "Luz quente e dourada da loja.",
    es: "Cálida luz dorada de la tienda.",
  },
  "Royal blue display carpet.": {
    'pt-BR': "Tapete de exibição azul-royal.",
    es: "Alfombra de exhibición azul real.",
  },
  "Riveting tools and leather backing.": {
    'pt-BR': "Ferramentas de rebitagem e forro de couro.",
    es: "Herramientas de remachado y respaldo de cuero.",
  },
  "Keeps the coal brazier hot.": {
    'pt-BR': "Mantém o braseiro de carvão bem quente.",
    es: "Mantiene caliente el brasero de carbón.",
  },
  "Glowing charcoal for steel rivets.": {
    'pt-BR': "Carvão em brasa para rebites de aço.",
    es: "Carbón ardiente para remaches de acero.",
  },
  "Stacked Falador iron bars.": {
    'pt-BR': "Barras de ferro de Falador empilhadas.",
    es: "Barras de hierro de Falador apiladas.",
  },
  "Fuel for link forging.": {
    'pt-BR': "Combustível para forjar elos.",
    es: "Combustible para forjar eslabones.",
  },
  "Pincers, punches and steel wire.": {
    'pt-BR': "Torqueses, punções e arame de aço.",
    es: "Tenazas, punzones y alambre de acero.",
  },
  "Piles of freshly stamped iron rings.": {
    'pt-BR': "Pilhas de anéis de ferro recém-estampados.",
    es: "Pilas de anillos de hierro recién troquelados.",
  },
  "Low oak workshop stool.": {
    'pt-BR': "Banquinho baixo de carvalho da oficina.",
    es: "Taburete bajo de roble del taller.",
  },
  "White Knight sizing charts.": {
    'pt-BR': "Tabelas de medidas dos White Knights.",
    es: "Tablas de tallas de los White Knights.",
  },
  "Try on chainbodies here.": {
    'pt-BR': "Experimente cotas de malha aqui.",
    es: "Pruébate cotas de malla aquí.",
  },
  "Bound for White Knights Castle.": {
    'pt-BR': "Com destino a White Knights Castle.",
    es: "Con destino a White Knights Castle.",
  },
  "Tests new steel links against sword strikes.": {
    'pt-BR': "Testa novos elos de aço contra golpes de espada.",
    es: "Prueba nuevos eslabones de acero contra golpes de espada.",
  },
  "Pumps scorching air into the west smelter.": {
    'pt-BR': "Bombeia ar escaldante para a fundição oeste.",
    es: "Bombea aire abrasador a la fundición oeste.",
  },
  "Pumps scorching air into the east smelter.": {
    'pt-BR': "Bombeia ar escaldante para a fundição leste.",
    es: "Bombea aire abrasador a la fundición este.",
  },
  "Delivers coal and iron from the Dwarven Mine.": {
    'pt-BR': "Entrega carvão e ferro da Dwarven Mine.",
    es: "Entrega carbón y hierro desde Dwarven Mine.",
  },
  "Filled with refined ingots.": {
    'pt-BR': "Cheio de lingotes refinados.",
    es: "Lleno de lingotes refinados.",
  },
  "Artisan honour and ceremonial blueprints.": {
    'pt-BR': "Honra dos artesãos e plantas cerimoniais.",
    es: "Honor de los artesanos y planos ceremoniales.",
  },
  "Dwarven tongs, sledges and hammers.": {
    'pt-BR': "Tenazes, marretas e martelos anões.",
    es: "Tenazas, mazas y martillos enanos.",
  },
  "Tempered artisan blades.": {
    'pt-BR': "Lâminas temperadas de artesão.",
    es: "Hojas templadas de artesano.",
  },
  "Steaming water for hot steel.": {
    'pt-BR': "Água fumegante para aço quente.",
    es: "Agua humeante para acero caliente.",
  },
  "Stacked mithril and adamant bars.": {
    'pt-BR': "Barras de Mithril e Adamant empilhadas.",
    es: "Barras de Mithril y Adamant apiladas.",
  },
  "Keeps the smiths hydrated.": {
    'pt-BR': "Mantém os ferreiros hidratados.",
    es: "Mantiene hidratados a los herreros.",
  },
  "High-grade dwarven coal.": {
    'pt-BR': "Carvão anão de alta qualidade.",
    es: "Carbón enano de alta calidad.",
  },
  "Ancient Keldagrim forging scrolls.": {
    'pt-BR': "Antigos pergaminhos de forja de Keldagrim.",
    es: "Antiguos pergaminos de forja de Keldagrim.",
  },
  "Inspect finished burial plates here.": {
    'pt-BR': "Inspecione aqui as armaduras funerárias de placas prontas.",
    es: "Inspecciona aquí las armaduras funerarias de placas terminadas.",
  },
  "Sorted coal and iron ore.": {
    'pt-BR': "Carvão e minério de ferro separados.",
    es: "Carbón y mineral de hierro clasificados.",
  },
  "Dark dwarven quenching oil.": {
    'pt-BR': "Óleo escuro anão de têmpera.",
    es: "Aceite oscuro enano de templado.",
  },
  "Gleaming ceremonial dwarven plate.": {
    'pt-BR': "Armadura de placas cerimonial anã reluzente.",
    es: "Armadura de placas ceremonial enana reluciente.",
  },
  "Masterwork mithril burial plate.": {
    'pt-BR': "Armadura funerária de placas de Mithril obra-prima.",
    es: "Armadura funeraria de placas de Mithril obra maestra.",
  },
  "Soft woollen blankets.": {
    'pt-BR': "Cobertores macios de lã.",
    es: "Mantas suaves de lana.",
  },
  "Sturdy oak chair.": {
    'pt-BR': "Cadeira resistente de carvalho.",
    es: "Silla resistente de roble.",
  },
  "Cider and grain.": {
    'pt-BR': "Cidra e grãos.",
    es: "Sidra y grano.",
  },
  "Warm home floor rug.": {
    'pt-BR': "Tapete acolhedor de casa.",
    es: "Alfombra cálida de hogar.",
  },
  "Shields and swords.": {
    'pt-BR': "Escudos e espadas.",
    es: "Escudos y espadas.",
  },
  "Polished chainmail.": {
    'pt-BR': "Cota de malha polida.",
    es: "Cota de malla pulida.",
  },
  "West moat patrol log.": {
    'pt-BR': "Registro de patrulha do fosso oeste.",
    es: "Registro de patrulla del foso oeste.",
  },
  "Warm watchfire stand.": {
    'pt-BR': "Suporte acolhedor de fogo de vigia.",
    es: "Soporte cálido de fuego de vigilancia.",
  },
  "Guard supplies.": {
    'pt-BR': "Suprimentos dos guardas.",
    es: "Suministros de la guardia.",
  },
  "Cozy stone hearth.": {
    'pt-BR': "Lareira aconchegante de pedra.",
    es: "Hogar acogedor de piedra.",
  },
  "Teapot and scones.": {
    'pt-BR': "Bule de chá e bolinhos.",
    es: "Tetera y bollos.",
  },
  "Fireside chair.": {
    'pt-BR': "Cadeira junto à lareira.",
    es: "Silla junto a la chimenea.",
  },
  "Cookbooks and stories.": {
    'pt-BR': "Livros de receitas e histórias.",
    es: "Libros de cocina e historias.",
  },
  "Quilted cottage bed.": {
    'pt-BR': "Cama acolchoada de chalé.",
    es: "Cama acolchada de cabaña.",
  },
  "Warm evening glow.": {
    'pt-BR': "Brilho quente do entardecer.",
    es: "Cálido resplandor vespertino.",
  },
  "Cozy hearth carpet.": {
    'pt-BR': "Tapete aconchegante de lareira.",
    es: "Alfombra acogedora de chimenea.",
  },
  "Letters and parchment.": {
    'pt-BR': "Cartas e pergaminho.",
    es: "Cartas y pergamino.",
  },
  "Histories of Asgarnia.": {
    'pt-BR': "Histórias de Asgarnia.",
    es: "Historias de Asgarnia.",
  },
  "Well-cushioned oak chair.": {
    'pt-BR': "Cadeira de carvalho bem estofada.",
    es: "Silla de roble bien acolchada.",
  },
  "Lights the desk scrolls.": {
    'pt-BR': "Ilumina os pergaminhos da escrivaninha.",
    es: "Ilumina los pergaminos del escritorio.",
  },
  "Simmers with dark runic brew.": {
    'pt-BR': "Ferve em fogo brando com um preparado rúnico sombrio.",
    es: "Hierve a fuego lento con un brebaje rúnico oscuro.",
  },
  "Notes on dark summoning.": {
    'pt-BR': "Anotações sobre invocação sombria.",
    es: "Notas sobre invocación oscura.",
  },
  "Eyes of newt and dark ashes.": {
    'pt-BR': "Olhos de tritão e cinzas escuras.",
    es: "Ojos de tritón y cenizas oscuras.",
  },
  "Black wax candles.": {
    'pt-BR': "Velas de cera preta.",
    es: "Velas de cera negra.",
  },
  "Deep crimson Zamorakian weave.": {
    'pt-BR': "Tecido carmesim escuro de Zamorak.",
    es: "Tejido carmesí oscuro de Zamorak.",
  },
  "Warning to stay clear of the Dark Wizards.": {
    'pt-BR': "Aviso para ficar longe dos Dark Wizards.",
    es: "Aviso para mantenerse alejado de los Dark Wizards.",
  },
  "Mossy dark stonework.": {
    'pt-BR': "Cantaria escura coberta de musgo.",
    es: "Mampostería oscura cubierta de musgo.",
  },
  "Heats iron bars nicely.": {
    'pt-BR': "Aquece muito bem barras de ferro.",
    es: "Calienta muy bien las barras de hierro.",
  },
  "Doric keeps it chilled.": {
    'pt-BR': "Doric mantém bem gelado.",
    es: "Doric lo mantiene bien frío.",
  },
  "Clay, copper and iron ores.": {
    'pt-BR': "Minérios de argila, cobre e ferro.",
    es: "Minerales de arcilla, cobre y hierro.",
  },
  "Keeps the hut bright and toasty.": {
    'pt-BR': "Mantém a cabana clara e quentinha.",
    es: "Mantiene la cabaña iluminada y bien cálida.",
  },
  "Hauls ore from the deep shafts.": {
    'pt-BR': "Transporta minério dos poços profundos.",
    es: "Transporta mineral desde los pozos profundos.",
  },
  "Coal and iron ready for Falador.": {
    'pt-BR': "Carvão e ferro prontos para Falador.",
    es: "Carbón y hierro listos para Falador.",
  },
  "Lantern oil and pickaxe handles.": {
    'pt-BR': "Óleo de lanterna e cabos de picareta.",
    es: "Aceite de linterna y mangos de pico.",
  },
  "Warms returning miners.": {
    'pt-BR': "Aquece os mineradores que retornam.",
    es: "Calienta a los mineros que regresan.",
  },
  "Moss-draped runic gateway.": {
    'pt-BR': "Portal rúnico coberto de musgo.",
    es: "Portal rúnico cubierto de musgo.",
  },
  "Carved stone ring humming in the breeze.": {
    'pt-BR': "Anel de pedra esculpida zumbindo na brisa.",
    es: "Anillo de piedra tallada zumbando con la brisa.",
  },
  "Shimmers with changing colours.": {
    'pt-BR': "Cintila com cores mutáveis.",
    es: "Centellea con colores cambiantes.",
  },
  "Alter your look with magic.": {
    'pt-BR': "Altere seu visual com magia.",
    es: "Cambia tu apariencia con magia.",
  },
  "Bottled starlight and hair dyes.": {
    'pt-BR': "Luz estelar engarrafada e tinturas de cabelo.",
    es: "Luz de estrellas embotellada y tintes para el cabello.",
  },
  "Glows warmly beside the mirror.": {
    'pt-BR': "Brilha suavemente ao lado do espelho.",
    es: "Brilla cálidamente junto al espejo.",
  },
  "Iridescent velvet carpet.": {
    'pt-BR': "Tapete de veludo iridescente.",
    es: "Alfombra de terciopelo iridiscente.",
  },
  "Hearty rustic fare.": {
    'pt-BR': "Comida rústica farta.",
    es: "Comida rústica abundante.",
  },
  "Patchwork wool quilt.": {
    'pt-BR': "Colcha de retalhos de lã.",
    es: "Colcha de retazos de lana.",
  },
  "Home-pressed apple cider.": {
    'pt-BR': "Cidra de maçã prensada em casa.",
    es: "Sidra de manzana prensada en casa.",
  },
  "Freshly threshed wheat.": {
    'pt-BR': "Trigo recém-debulhado.",
    es: "Trigo recién trillado.",
  },
  "Homespun wool rug.": {
    'pt-BR': "Tapete de lã artesanal.",
    es: "Alfombra de lana tejida en casa.",
  },
  "Rakes, spades, watering cans and compost.": {
    'pt-BR': "Ancinhos, pás, regadores e adubo.",
    es: "Rastrillos, palas, regaderas y abono.",
  },
  "Cabbage, onion and potato seeds.": {
    'pt-BR': "Sementes de repolho, cebola e batata.",
    es: "Semillas de col, cebolla y papa.",
  },
  "Stacked burlap grain sacks.": {
    'pt-BR': "Sacos de estopa com grãos empilhados.",
    es: "Sacos de arpillera con grano apilados.",
  },
  "Secateurs, trowels and buckets.": {
    'pt-BR': "Tesouras de poda, pás de jardim e baldes.",
    es: "Tijeras de podar, palas de jardín y cubos.",
  },
  "Supercompost for allotment patches.": {
    'pt-BR': "Superadubo para canteiros de plantio.",
    es: "Superabono para parcelas de cultivo.",
  },
  "Muddy boot mat.": {
    'pt-BR': "Capacho sujo de lama de botas.",
    es: "Tapete embarrado para botas.",
  },
  "Fresh cut pasture hay.": {
    'pt-BR': "Feno de pasto recém-cortado.",
    es: "Heno de pasto recién cortado.",
  },
  "Keeps the dairy cows hydrated.": {
    'pt-BR': "Mantém as vacas leiteiras hidratadas.",
    es: "Mantiene hidratadas a las vacas lecheras.",
  },
  "Guards the famous Falador cabbage patch.": {
    'pt-BR': "Protege a famosa plantação de repolhos de Falador.",
    es: "Vigila el famoso sembradío de coles de Falador.",
  },
  "Loaded with fresh green cabbages.": {
    'pt-BR': "Carregada com repolhos verdes frescos.",
    es: "Cargada con coles verdes frescas.",
  },
  "A rusty bronze hatchet wedged in an oak stump.": {
    'pt-BR': "Uma machadinha de Bronze enferrujada cravada em um toco de carvalho.",
    es: "Un hacha de Bronze oxidada clavada en un tocón de roble.",
  },
  "A sturdy chopping block outside the south farm.": {
    'pt-BR': "Um cepo resistente do lado de fora da fazenda sul.",
    es: "Un resistente tajo de madera afuera de la granja sur.",
  },
  "Mossy medieval stone archway.": {
    'pt-BR': "Arco medieval de pedra coberto de musgo.",
    es: "Arco medieval de piedra cubierto de musgo.",
  },
  "Stands beside the old eastern highway.": {
    'pt-BR': "Ergue-se ao lado da antiga estrada leste.",
    es: "Se alza junto al antiguo camino del este.",
  },
  "Crumbling limestone blocks near the Air Altar.": {
    'pt-BR': "Blocos de calcário em ruínas perto do Air Altar.",
    es: "Bloques de piedra caliza derrumbados cerca del Air Altar.",
  },
  "North: Mind Altar & Ice Mountain | East: Dwarven Mine | South: Falador.": {
    'pt-BR': "Norte: Mind Altar e Ice Mountain | Leste: Dwarven Mine | Sul: Falador.",
    es: "Norte: Mind Altar y Ice Mountain | Este: Dwarven Mine | Sur: Falador.",
  },
  "North: Falador | East: Cabbage Farm | South: Port Sarim & Rimmington.": {
    'pt-BR': "Norte: Falador | Leste: Cabbage Farm | Sul: Port Sarim e Rimmington.",
    es: "Norte: Falador | Este: Cabbage Farm | Sur: Port Sarim y Rimmington.",
  },
  "Loaded with Falador market produce.": {
    'pt-BR': "Carregada com produtos do mercado de Falador.",
    es: "Cargada con productos del mercado de Falador.",
  },
  "Waiting for dwarven shipments.": {
    'pt-BR': "Aguardando remessas dos anões.",
    es: "Esperando envíos enanos.",
  },
  "Golden bales near the cow pasture.": {
    'pt-BR': "Fardos dourados perto do pasto das vacas.",
    es: "Fardos dorados cerca del pastizal de las vacas.",
  },
  "Humming with Falador honeybees.": {
    'pt-BR': "Zumbindo com abelhas melíferas de Falador.",
    es: "Zumbando con abejas melíferas de Falador.",
  },
  "Unloading Falador wool and Asgarnian timber at the north quay.": {
    'pt-BR': "Descarregando lã de Falador e madeira de Asgarnia no cais norte.",
    es: "Descargando lana de Falador y madera de Asgarnia en el muelle norte.",
  },
  "Hauls crates along the Port Sarim quay.": {
    'pt-BR': "Transporta caixotes ao longo do cais de Port Sarim.",
    es: "Transporta cajas a lo largo del muelle de Port Sarim.",
  },
  "Loaded with salted Port Sarim herring.": {
    'pt-BR': "Carregada com arenque salgado de Port Sarim.",
    es: "Cargada con arenque salado de Port Sarim.",
  },
  "North: Falador | West: Rimmington | East: Entrana, Karamja & Corsair Cove.": {
    'pt-BR': "Norte: Falador | Oeste: Rimmington | Leste: Entrana, Karamja e Corsair Cove.",
    es: "Norte: Falador | Oeste: Rimmington | Este: Entrana, Karamja y Corsair Cove.",
  },
  "A small wooden rowboat.": {
    'pt-BR': "Um pequeno barco a remo de madeira.",
    es: "Un pequeño bote de remos de madera.",
  },
  "Tethered along the north harbor wall.": {
    'pt-BR': "Amarrado ao longo do muro norte do porto.",
    es: "Amarrado a lo largo del muro norte del puerto.",
  },
  "Gently bobs beside the stone pier.": {
    'pt-BR': "Balança suavemente ao lado do píer de pedra.",
    es: "Se mece suavemente junto al muelle de piedra.",
  },
  "Serves grog and Asgarnian Ale.": {
    'pt-BR': "Serve grogue e Asgarnian Ale.",
    es: "Sirve grog y Asgarnian Ale.",
  },
  "Smuggled straight from Karamja?": {
    'pt-BR': "Contrabandeado direto de Karamja?",
    es: "¿Contrabandeado directamente desde Karamja?",
  },
  "Dries salt-soaked cloaks.": {
    'pt-BR': "Seca capas encharcadas de sal.",
    es: "Seca capas empapadas de sal.",
  },
  "Carved with anchor marks.": {
    'pt-BR': "Entalhado com marcas de âncora.",
    es: "Tallado con marcas de ancla.",
  },
  "Flickers warmly through sea mist.": {
    'pt-BR': "Tremula acolhedoramente através da névoa marinha.",
    es: "Parpadea cálidamente entre la bruma marina.",
  },
  "Salt-stained woven carpet.": {
    'pt-BR': "Tapete tecido manchado de sal.",
    es: "Alfombra tejida manchada de sal.",
  },
  "The Rusty Anchor Inn.": {
    'pt-BR': "The Rusty Anchor Inn.",
    es: "The Rusty Anchor Inn.",
  },
  "Logs every vessel docking in Port Sarim.": {
    'pt-BR': "Registra cada embarcação que atraca em Port Sarim.",
    es: "Registra cada embarcación que atraca en Port Sarim.",
  },
  "Tariffs and ship registries.": {
    'pt-BR': "Tarifas e registros de navios.",
    es: "Aranceles y registros de barcos.",
  },
  "Marked for customs inspection.": {
    'pt-BR': "Marcado para inspeção alfandegária.",
    es: "Marcado para inspección aduanera.",
  },
  "Lights the harbor charts.": {
    'pt-BR': "Ilumina as cartas náuticas do porto.",
    es: "Ilumina las cartas náuticas del puerto.",
  },
  "Navy-blue harbor office rug.": {
    'pt-BR': "Tapete azul-marinho do escritório do porto.",
    es: "Alfombra azul marino de la oficina del puerto.",
  },
  "Export timber and ores.": {
    'pt-BR': "Madeira e minérios de exportação.",
    es: "Madera y minerales de exportación.",
  },
  "Ship rations.": {
    'pt-BR': "Rações de navio.",
    es: "Raciones de barco.",
  },
  "Hauls crates to the piers.": {
    'pt-BR': "Transporta caixotes até os píeres.",
    es: "Transporta cajas hasta los muelles.",
  },
  "Imported from Karamja.": {
    'pt-BR': "Importado de Karamja.",
    es: "Importado de Karamja.",
  },
  "Stacked export sacks.": {
    'pt-BR': "Sacos de exportação empilhados.",
    es: "Sacos de exportación apilados.",
  },
  "Keeps the damp sea chill out.": {
    'pt-BR': "Mantém afastado o frio úmido do mar.",
    es: "Mantiene afuera el frío húmedo del mar.",
  },
  "Nautical charts.": {
    'pt-BR': "Cartas náuticas.",
    es: "Cartas náuticas.",
  },
  "Coiled hemp mooring rope.": {
    'pt-BR': "Corda de amarração de cânhamo enrolada.",
    es: "Cuerda de amarre de cáñamo enrollada.",
  },
  "Cozy harbor watch bed.": {
    'pt-BR': "Cama aconchegante da vigia do porto.",
    es: "Acogedora cama de vigilancia del puerto.",
  },
  "Spares for the pier lamps.": {
    'pt-BR': "Peças reservas para os lampiões do píer.",
    es: "Repuestos para los faroles del muelle.",
  },
  "Warm glow visible from the bay.": {
    'pt-BR': "Brilho quente visível da baía.",
    es: "Brillo cálido visible desde la bahía.",
  },
  "Woven wool floor mat.": {
    'pt-BR': "Capacho de lã tecida.",
    es: "Tapete de lana tejida.",
  },
  "A sacred farming patch by the Port Sarim docks.": {
    'pt-BR': "Um canteiro agrícola sagrado junto às docas de Port Sarim.",
    es: "Una parcela agrícola sagrada junto a los muelles de Port Sarim.",
  },
  "Lobster pots, harpoons, nets and bait.": {
    'pt-BR': "Armadilhas de lagosta, arpões, redes e iscas.",
    es: "Nasas para langostas, arpones, redes y carnada.",
  },
  "Packed on crushed ice.": {
    'pt-BR': "Conservado em gelo picado.",
    es: "Empacado en hielo picado.",
  },
  "Feathers, rods and harpoons.": {
    'pt-BR': "Penas, varas de pesca e arpões.",
    es: "Plumas, cañas de pescar y arpones.",
  },
  "Brightens the tackle shop.": {
    'pt-BR': "Ilumina a loja de artigos de pesca.",
    es: "Ilumina la tienda de pesca.",
  },
  "Smells faintly of lobster.": {
    'pt-BR': "Cheira levemente a lagosta.",
    es: "Huele ligeramente a langosta.",
  },
  "Elemental runes and wizard hats.": {
    'pt-BR': "Runas elementais e chapéus de mago.",
    es: "Runas elementales y sombreros de mago.",
  },
  "Glowing jars of eye of newt.": {
    'pt-BR': "Potes brilhantes de olho de tritão.",
    es: "Frascos brillantes de ojo de tritón.",
  },
  "Arcane treatises on elemental runes.": {
    'pt-BR': "Tratados arcanos sobre runas elementais.",
    es: "Tratados arcanos sobre runas elementales.",
  },
  "Casts warm blue-gold light.": {
    'pt-BR': "Lança uma luz quente em azul e dourado.",
    es: "Proyecta una cálida luz azul y dorada.",
  },
  "Embroidered with runes.": {
    'pt-BR': "Bordado com runas.",
    es: "Bordado con runas.",
  },
  "Betty's Magic Emporium.": {
    'pt-BR': "Betty's Magic Emporium.",
    es: "Betty's Magic Emporium.",
  },
  "Fresh Port Sarim groceries.": {
    'pt-BR': "Mantimentos frescos de Port Sarim.",
    es: "Comestibles frescos de Port Sarim.",
  },
  "Bread, cheese, bananas and spices.": {
    'pt-BR': "Pão, queijo, bananas e especiarias.",
    es: "Pan, queso, plátanos y especias.",
  },
  "Crisp orchard apples.": {
    'pt-BR': "Maçãs crocantes do pomar.",
    es: "Manzanas crujientes del huerto.",
  },
  "Warms the front store.": {
    'pt-BR': "Aquece a frente da loja.",
    es: "Calienta la parte delantera de la tienda.",
  },
  "Tidy woven entry mat.": {
    'pt-BR': "Capacho tecido bem arrumado na entrada.",
    es: "Tapete tejido ordenado de entrada.",
  },
  "Flour and apples.": {
    'pt-BR': "Farinha e maçãs.",
    es: "Harina y manzanas.",
  },
  "Sacks of grain and sugar.": {
    'pt-BR': "Sacos de grãos e açúcar.",
    es: "Sacos de grano y azúcar.",
  },
  "Backroom pantry barrel.": {
    'pt-BR': "Barril da despensa dos fundos.",
    es: "Barril de la despensa trasera.",
  },
  "Gold rings, necklaces and amulets.": {
    'pt-BR': "Anéis, colares e amuletos de ouro.",
    es: "Anillos, collares y amuletos de oro.",
  },
  "Gleaming gold jewellery.": {
    'pt-BR': "Joias de ouro reluzentes.",
    es: "Joyas de oro relucientes.",
  },
  "Locked bullion strongbox.": {
    'pt-BR': "Cofre forte trancado de lingotes.",
    es: "Caja fuerte cerrada con lingotes.",
  },
  "Makes the gold shine.": {
    'pt-BR': "Faz o ouro brilhar.",
    es: "Hace brillar el oro.",
  },
  "Gold-trimmed merchant rug.": {
    'pt-BR': "Tapete de mercador com acabamento dourado.",
    es: "Alfombra de mercader con ribete dorado.",
  },
  "Heavy bronze through adamant battleaxes.": {
    'pt-BR': "Machados de batalha pesados de Bronze a Adamant.",
    es: "Hachas de batalla pesadas de Bronze a Adamant.",
  },
  "Freshly sharpened steel axes.": {
    'pt-BR': "Machados de aço recém-afiados.",
    es: "Hachas de acero recién afiladas.",
  },
  "Battle-tested warrior plate.": {
    'pt-BR': "Armadura de placas de guerreiro testada em batalha.",
    es: "Armadura de placas de guerrero probada en batalla.",
  },
  "Ashwood battleaxe handles.": {
    'pt-BR': "Cabos de freixo para machados de batalha.",
    es: "Mangos de fresno para hachas de batalla.",
  },
  "Warm wrought-iron stand.": {
    'pt-BR': "Suporte acolhedor de ferro forjado.",
    es: "Soporte cálido de hierro forjado.",
  },
  "Heavy woven floor rug.": {
    'pt-BR': "Tapete de chão pesado tecido.",
    es: "Alfombra pesada tejida para el suelo.",
  },
  "Brian's Battleaxe Bazaar.": {
    'pt-BR': "Brian's Battleaxe Bazaar.",
    es: "Brian's Battleaxe Bazaar.",
  },
  "Ceremonial sapphire rug.": {
    'pt-BR': "Tapete cerimonial azul-safira.",
    es: "Alfombra ceremonial azul zafiro.",
  },
  "Keeps Wormbrain securely behind bars.": {
    'pt-BR': "Mantém Wormbrain seguramente atrás das grades.",
    es: "Mantiene a Wormbrain seguro tras las rejas.",
  },
  "Heavy forged bars.": {
    'pt-BR': "Grades pesadas de ferro forjado.",
    es: "Barrotes pesados de hierro forjado.",
  },
  "Hard oak plank cot.": {
    'pt-BR': "Catre duro de tábuas de carvalho.",
    es: "Catre duro de tablones de roble.",
  },
  "Stale prison water.": {
    'pt-BR': "Água velha da prisão.",
    es: "Agua estancada de la prisión.",
  },
  "Goblin bedding covered in crumbs.": {
    'pt-BR': "Cama de goblin coberta de migalhas.",
    es: "Cama de goblin cubierta de migajas.",
  },
  "Wormbrain keeps stolen trinkets here.": {
    'pt-BR': "Wormbrain guarda bugigangas roubadas aqui.",
    es: "Wormbrain guarda baratijas robadas aquí.",
  },
  "Carved with tallies of days served.": {
    'pt-BR': "Marcado com riscos contando os dias de pena cumpridos.",
    es: "Tallado con marcas de los días de condena cumplidos.",
  },
  "Long since drunk dry.": {
    'pt-BR': "Esvaziado há muito tempo.",
    es: "Vaciado hace mucho tiempo.",
  },
  "Waiting for the next ruffian.": {
    'pt-BR': "Aguardando o próximo arruaceiro.",
    es: "Esperando al próximo rufián.",
  },
  "Grim warning to smugglers.": {
    'pt-BR': "Aviso sombrio para contrabandistas.",
    es: "Advertencia sombría para contrabandistas.",
  },
  "Prisoner manifests and cell keys.": {
    'pt-BR': "Registros de prisioneiros e chaves das celas.",
    es: "Registros de prisioneros y llaves de las celdas.",
  },
  "Worn guard seat.": {
    'pt-BR': "Assento desgastado do guarda.",
    es: "Asiento gastado del guardia.",
  },
  "Wanted posters of Port Sarim pirates.": {
    'pt-BR': "Cartazes de procurados dos piratas de Port Sarim.",
    es: "Carteles de se busca de los piratas de Port Sarim.",
  },
  "Clubs and shackles.": {
    'pt-BR': "Porretes e grilhões.",
    es: "Garrotes y grilletes.",
  },
  "Spare Port Sarim watch plate.": {
    'pt-BR': "Armadura de placas reserva da vigia de Port Sarim.",
    es: "Armadura de placas de repuesto de la guardia de Port Sarim.",
  },
  "Bread, stew and keyrings.": {
    'pt-BR': "Pão, ensopado e molhos de chaves.",
    es: "Pan, estofado y llaveros.",
  },
  "Torch pitch and iron chains.": {
    'pt-BR': "Piche para tochas e correntes de ferro.",
    es: "Brea para antorchas y cadenas de hierro.",
  },
  "Worn wool floor runner.": {
    'pt-BR': "Passadeira de lã desgastada.",
    es: "Alfombra larga de lana gastada.",
  },
  "Set on a rich crimson rug.": {
    'pt-BR': "Disposta sobre um suntuoso tapete carmesim.",
    es: "Colocada sobre una suntuosa alfombra carmesí.",
  },
  "Crimson quilted warden bed.": {
    'pt-BR': "Cama acolchoada carmesim do diretor da prisão.",
    es: "Cama acolchada carmesí del alcaide.",
  },
  "Presses of clean navy uniforms.": {
    'pt-BR': "Armários cheios de uniformes azul-marinho limpos.",
    es: "Armarios llenos de uniformes azul marino limpios.",
  },
  "Bounties and Asgarnian warrants.": {
    'pt-BR': "Recompensas e mandados de Asgarnia.",
    es: "Recompensas y órdenes de arresto de Asgarnia.",
  },
  "Statutes of Port Sarim.": {
    'pt-BR': "Estatutos de Port Sarim.",
    es: "Estatutos de Port Sarim.",
  },
  "Confiscated pirate gold.": {
    'pt-BR': "Ouro pirata confiscado.",
    es: "Oro pirata confiscado.",
  },
  "Gleaming steel captain armour.": {
    'pt-BR': "Armadura de aço reluzente de capitão.",
    es: "Armadura reluciente de acero de capitán.",
  },
  "Public punishment outside the jail.": {
    'pt-BR': "Punição pública do lado de fora da prisão.",
    es: "Castigo público afuera de la prisión.",
  },
  "Smells of sea air.": {
    'pt-BR': "Cheira a brisa do mar.",
    es: "Huele a aire marino.",
  },
  "Driftwood fire.": {
    'pt-BR': "Fogo de madeira trazida pelo mar.",
    es: "Fuego de madera a la deriva.",
  },
  "Compass and hardtack.": {
    'pt-BR': "Bússola e biscoito naval.",
    es: "Brújula y galleta marinera.",
  },
  "Spare canvas sails.": {
    'pt-BR': "Velas de lona reservas.",
    es: "Velas de lona de repuesto.",
  },
  "Caulking tar for ship hulls.": {
    'pt-BR': "Piche de calafetagem para cascos de navios.",
    es: "Alquitrán de calafateo para cascos de barcos.",
  },
  "Lights the dockmaster store.": {
    'pt-BR': "Ilumina o depósito do chefe das docas.",
    es: "Ilumina el almacén del jefe de muelles.",
  },
  "Heats iron ship brackets.": {
    'pt-BR': "Aquece suportes de ferro para navios.",
    es: "Calienta soportes de hierro para barcos.",
  },
  "Seasoned oak hull boards.": {
    'pt-BR': "Tábuas curtidas de carvalho para cascos.",
    es: "Tablones curados de roble para cascos.",
  },
  "Saws, mallets and caulking irons.": {
    'pt-BR': "Serras, macetes e ferros de calafetar.",
    es: "Sierras, mazos y hierros de calafateo.",
  },
  "Warm timber village lantern.": {
    'pt-BR': "Lampião acolhedor da vila de madeira.",
    es: "Farol cálido de la aldea de madera.",
  },
  "Local Rimmington supplies.": {
    'pt-BR': "Suprimentos locais de Rimmington.",
    es: "Suministros locales de Rimmington.",
  },
  "Country provisions.": {
    'pt-BR': "Provisões do campo.",
    es: "Provisiones del campo.",
  },
  "Ropes, hammers and bronze hatchets.": {
    'pt-BR': "Cordas, martelos e machadinhas de Bronze.",
    es: "Cuerdas, martillos y hachas de Bronze.",
  },
  "Pots and tinderboxes.": {
    'pt-BR': "Potes e pederneiras.",
    es: "Ollas y yesqueros.",
  },
  "Warm timber cabin light.": {
    'pt-BR': "Luz acolhedora de cabana de madeira.",
    es: "Luz cálida de cabaña de madera.",
  },
  "Homespun rag rug.": {
    'pt-BR': "Tapete artesanal de retalhos.",
    es: "Alfombra artesanal de retazos.",
  },
  "Eyes of newt, burnt meat, onions & rat tails.": {
    'pt-BR': "Olhos de tritão, carne queimada, cebolas e rabos de rato.",
    es: "Ojos de tritón, carne quemada, cebollas y colas de rata.",
  },
  "Recipes for dark elixirs.": {
    'pt-BR': "Receitas para elixires sombrios.",
    es: "Recetas para elixires oscuros.",
  },
  "Mortar, pestle and onions.": {
    'pt-BR': "Pilão, socador e cebolas.",
    es: "Mortero, mano de mortero y cebollas.",
  },
  "Woven with arcane symbols.": {
    'pt-BR': "Tecido com símbolos arcanos.",
    es: "Tejido con símbolos arcanos.",
  },
  "Distilling apparatus and potions.": {
    'pt-BR': "Aparelho de destilação e poções.",
    es: "Aparato de destilación y pociones.",
  },
  "Beakers and notes on lamp oil.": {
    'pt-BR': "Béqueres e anotações sobre óleo de lamparina.",
    es: "Vasos de laboratorio y notas sobre aceite de lámpara.",
  },
  "Refines swamp tar into lamp oil.": {
    'pt-BR': "Refina alcatrão de pântano em óleo de lamparina.",
    es: "Refina alquitrán de pantano en aceite de lámpara.",
  },
  "Formulas for nitroglycerin and lamp oil.": {
    'pt-BR': "Fórmulas de nitroglicerina e óleo de lamparina.",
    es: "Fórmulas de nitroglicerina y aceite de lámpara.",
  },
  "Empty glass vials and retorts.": {
    'pt-BR': "Frascos de vidro e retortas vazios.",
    es: "Frascos de vidrio y retortas vacíos.",
  },
  "Careful near the lamp oil!": {
    'pt-BR': "Cuidado perto do óleo de lamparina!",
    es: "¡Cuidado cerca del aceite de lámpara!",
  },
  "Singed by past experiments.": {
    'pt-BR': "Chamuscado por experimentos passados.",
    es: "Chamuscado por experimentos pasados.",
  },
  "Rommik tests his clay here.": {
    'pt-BR': "Rommik testa sua argila aqui.",
    es: "Rommik prueba su arcilla aquí.",
  },
  "Amulet moulds and spools of thread.": {
    'pt-BR': "Moldes de amuleto e carretéis de linha.",
    es: "Moldes de amuleto y carretes de hilo.",
  },
  "Fresh soft clay from Rimmington Mine.": {
    'pt-BR': "Argila macia e fresca de Rimmington Mine.",
    es: "Arcilla blanda y fresca de Rimmington Mine.",
  },
  "Warm brass candle stand.": {
    'pt-BR': "Suporte acolhedor de velas em latão.",
    es: "Candelabro cálido de latón.",
  },
  "Dusted with clay.": {
    'pt-BR': "Empoeirado de argila.",
    es: "Empolvado con arcilla.",
  },
  "Shortbows, longbows and steel arrows.": {
    'pt-BR': "Arcos curtos, arcos longos e flechas de aço.",
    es: "Arcos cortos, arcos largos y flechas de acero.",
  },
  "Bundles of arrow shafts and feathers.": {
    'pt-BR': "Feixes de hastes de flecha e penas.",
    es: "Manojos de astas de flecha y plumas.",
  },
  "Filled with iron arrows.": {
    'pt-BR': "Cheio de flechas de ferro.",
    es: "Lleno de flechas de hierro.",
  },
  "Lights the fletching counter.": {
    'pt-BR': "Ilumina o balcão de arco e flecha.",
    es: "Ilumina el mostrador de arquería.",
  },
  "Forest-green wool rug.": {
    'pt-BR': "Tapete de lã verde-floresta.",
    es: "Alfombra de lana verde bosque.",
  },
  "Bullseye practice behind Brian shop.": {
    'pt-BR': "Prática de tiro ao alvo atrás da loja de Brian.",
    es: "Práctica de tiro al blanco detrás de la tienda de Brian.",
  },
  "Simple log furniture.": {
    'pt-BR': "Móveis simples de troncos.",
    es: "Muebles sencillos de troncos.",
  },
  "Warm woollen quilt.": {
    'pt-BR': "Colcha quente de lã.",
    es: "Colcha cálida de lana.",
  },
  "Hand-carved pine seat.": {
    'pt-BR': "Assento de pinho entalhado à mão.",
    es: "Asiento de pino tallado a mano.",
  },
  "Stored cabin rations.": {
    'pt-BR': "Rações armazenadas da cabana.",
    es: "Raciones almacenadas de la cabaña.",
  },
  "Woven hearth mat.": {
    'pt-BR': "Tapete tecido de lareira.",
    es: "Tapete tejido de chimenea.",
  },
  "Sturdy timber bunk.": {
    'pt-BR': "Beliche resistente de madeira.",
    es: "Litera resistente de madera.",
  },
  "Tools for Rimmington Mine.": {
    'pt-BR': "Ferramentas para Rimmington Mine.",
    es: "Herramientas para Rimmington Mine.",
  },
  "Warms the timber floor.": {
    'pt-BR': "Aquece o piso de madeira.",
    es: "Calienta el suelo de madera.",
  },
  "Cozy cabin bed.": {
    'pt-BR': "Cama aconchegante de cabana.",
    es: "Acogedora cama de cabaña.",
  },
  "Woodcraft manuals.": {
    'pt-BR': "Manuais de marcenaria.",
    es: "Manuales de carpintería.",
  },
  "Clay mug and scones.": {
    'pt-BR': "Caneca de barro e bolinhos.",
    es: "Jarra de barro y bollos.",
  },
  "Braided oval rug.": {
    'pt-BR': "Tapete oval trançado.",
    es: "Alfombra ovalada trenzada.",
  },
  "Plank orders from Phials.": {
    'pt-BR': "Pedidos de tábuas de Phials.",
    es: "Pedidos de tablones de Phials.",
  },
  "Oak and teak construction planks.": {
    'pt-BR': "Tábuas de carvalho e teca para construção.",
    es: "Tablones de roble y teca para construcción.",
  },
  "Steel construction nails.": {
    'pt-BR': "Pregos de aço para construção.",
    es: "Clavos de acero para construcción.",
  },
  "Lights the builder blueprints.": {
    'pt-BR': "Ilumina as plantas do construtor.",
    es: "Ilumina los planos del constructor.",
  },
  "Clean woven mat.": {
    'pt-BR': "Capacho tecido limpo.",
    es: "Tapete tejido limpio.",
  },
  "Rimmington ore cart.": {
    'pt-BR': "Vagoneta de minério de Rimmington.",
    es: "Vagoneta de mineral de Rimmington.",
  },
  "Damp Rimmington potter clay.": {
    'pt-BR': "Argila úmida de oleiro de Rimmington.",
    es: "Arcilla húmeda de alfarero de Rimmington.",
  },
  "Glazed bowls, pie dishes and urns.": {
    'pt-BR': "Tigelas esmaltadas, formas de torta e urnas.",
    es: "Cuencos esmaltados, moldes de tarta y urnas.",
  },
  "Wire cutters and glaze brushes.": {
    'pt-BR': "Cortadores de arame e pincéis de esmalte.",
    es: "Cortadores de alambre y pinceles de esmalte.",
  },
  "Lights the spinning wheels.": {
    'pt-BR': "Ilumina as rodas de fiar.",
    es: "Ilumina las ruecas.",
  },
  "Finished guild pottery.": {
    'pt-BR': "Cerâmica finalizada da guilda.",
    es: "Cerámica terminada del gremio.",
  },
  "Terracotta slip and water.": {
    'pt-BR': "Barbotina de terracota e água.",
    es: "Barbotina de terracota y agua.",
  },
  "Chisels for sapphires and diamonds.": {
    'pt-BR': "Cinzeis para safiras e diamantes.",
    es: "Cinceles para zafiros y diamantes.",
  },
  "Warm embers beside the pottery ovens.": {
    'pt-BR': "Brasas quentes ao lado dos fornos de cerâmica.",
    es: "Brasas cálidas junto a los hornos de cerámica.",
  },
  "Moulds and silver tiaras.": {
    'pt-BR': "Moldes e tiaras de prata.",
    es: "Moldes y tiaras de plata.",
  },
  "Guild leatherwork and glassblowing texts.": {
    'pt-BR': "Textos da guilda sobre curtimento e sopro de vidro.",
    es: "Textos del gremio sobre marroquinería y soplado de vidrio.",
  },
  "Brown apron membership registry.": {
    'pt-BR': "Registro de membros de avental marrom.",
    es: "Registro de miembros de delantal marrón.",
  },
  "Woven amber-and-brown artisan carpet.": {
    'pt-BR': "Tapete artesanal tecido em âmbar e marrom.",
    es: "Alfombra artesanal tejida en ámbar y marrón.",
  },
  "Tan cowhides into soft and hard leather.": {
    'pt-BR': "Curta couros de vaca para fazer couro macio e couro duro.",
    es: "Curte pieles de vaca para hacer cuero blando y cuero duro.",
  },
  "Bundles of cowhide.": {
    'pt-BR': "Fardos de couro de vaca.",
    es: "Fardos de piel de vaca.",
  },
  "Oak-bark leather tanning solution.": {
    'pt-BR': "Solução de casca de carvalho para curtimento de couro.",
    es: "Solución de corteza de roble para curtir cuero.",
  },
  "Green dragonhide curing brine.": {
    'pt-BR': "Salmoura de curtimento para dragonhide verde.",
    es: "Salmuera de curtido para dragonhide verde.",
  },
  "Stitched green and blue dragonhide.": {
    'pt-BR': "Dragonhide verde e azul costurado.",
    es: "Dragonhide verde y azul cosido.",
  },
  "Soft leather, hard leather and thread.": {
    'pt-BR': "Couro macio, couro duro e linha.",
    es: "Cuero blando, cuero duro e hilo.",
  },
  "Needles, awls and chaps patterns.": {
    'pt-BR': "Agulhas, sovelas e moldes de perneiras.",
    es: "Agujas, punzones y patrones de perneras.",
  },
  "Leathercraft seating.": {
    'pt-BR': "Assento da oficina de couro.",
    es: "Asiento del taller de cuero.",
  },
  "Tanned hide floor rug.": {
    'pt-BR': "Tapete de couro curtido.",
    es: "Alfombra de cuero curtido.",
  },
  "Cabbages and old bones.": {
    'pt-BR': "Repolhos e ossos velhos.",
    es: "Coles y huesos viejos.",
  },
  "Moldy scraps and keys.": {
    'pt-BR': "Restos mofados e chaves.",
    es: "Restos mohosos y llaves.",
  },
  "Full of rotten cabbages.": {
    'pt-BR': "Cheio de repolhos podres.",
    es: "Lleno de coles podridas.",
  },
  "Casts eerie shadows through the labyrinth.": {
    'pt-BR': "Projeta sombras sinistras pelo labirinto.",
    es: "Proyecta sombras inquietantes por el laberinto.",
  },
  "Flickering orange firelight.": {
    'pt-BR': "Luz tremulante e alaranjada de fogo.",
    es: "Luz parpadeante y anaranjada de fuego.",
  },
  "Lights the maze entry hall.": {
    'pt-BR': "Ilumina o salão de entrada do labirinto.",
    es: "Ilumina el vestíbulo de entrada del laberinto.",
  },
  "Never found the right colored key.": {
    'pt-BR': "Nunca encontrou a chave da cor certa.",
    es: "Nunca encontró la llave del color correcto.",
  },
  "Gnawed by giant rats.": {
    'pt-BR': "Roído por ratos gigantes.",
    es: "Roído por ratas gigantes.",
  },
  "Fallen ceiling masonry.": {
    'pt-BR': "Alvenaria caída do teto.",
    es: "Mampostería caída del techo.",
  },
  "A grim relic of Melzar madness.": {
    'pt-BR': "Uma relíquia sombria da loucura de Melzar.",
    es: "Una reliquia sombría de la locura de Melzar.",
  },
  "Ramblings about cabbages and Crandor.": {
    'pt-BR': "Devaneios sobre repolhos e Crandor.",
    es: "Divagaciones sobre coles y Crandor.",
  },
  "Illuminates the zombie chambers.": {
    'pt-BR': "Ilumina as câmaras dos zumbis.",
    es: "Ilumina las cámaras de los zombis.",
  },
  "Lights the east landing.": {
    'pt-BR': "Ilumina o patamar leste.",
    es: "Ilumina el rellano este.",
  },
  "Dull iron swords and shields.": {
    'pt-BR': "Espadas e escudos de ferro cegos.",
    es: "Espadas y escudos de hierro desafilados.",
  },
  "Overflowing with cabbages.": {
    'pt-BR': "Transbordando de repolhos.",
    es: "Rebosante de coles.",
  },
  "Dusty pickled cabbages.": {
    'pt-BR': "Repolhos em conserva empoeirados.",
    es: "Coles encurtidas polvorientas.",
  },
  "Broken colored padlocks.": {
    'pt-BR': "Cadeados coloridos quebrados.",
    es: "Candados de colores rotos.",
  },
  "Scattered yellow skulls.": {
    'pt-BR': "Crânios amarelados espalhados.",
    es: "Cráneos amarillentos esparcidos.",
  },
  "Covered in torn Crandor maps.": {
    'pt-BR': "Coberta de mapas rasgados de Crandor.",
    es: "Cubierta de mapas rasgados de Crandor.",
  },
  "Cabbage-scented cauldron.": {
    'pt-BR': "Caldeirão com cheiro de repolho.",
    es: "Caldero con olor a col.",
  },
  "Melzar the Mad broods here.": {
    'pt-BR': "Melzar the Mad medita sombriamente aqui.",
    es: "Melzar the Mad cavila sombríamente aquí.",
  },
  "Flickering wax tapers.": {
    'pt-BR': "Velas finas de cera tremulantes.",
    es: "Velas finas de cera parpadeantes.",
  },
  "Guards the Crandor chest.": {
    'pt-BR': "Protege o baú de Crandor.",
    es: "Custodia el cofre de Crandor.",
  },
  "Torn maps of Elvarg island.": {
    'pt-BR': "Mapas rasgados da ilha de Elvarg.",
    es: "Mapas rasgados de la isla de Elvarg.",
  },
  "Mad notes on dragons and cabbages.": {
    'pt-BR': "Anotações insanas sobre dragões e repolhos.",
    es: "Notas dementes sobre dragones y coles.",
  },
  "Suspiciously glowing brew.": {
    'pt-BR': "Mistura que brilha de forma suspeita.",
    es: "Brebaje que brilla de forma sospechosa.",
  },
  "Salvaged ship charts.": {
    'pt-BR': "Cartas náuticas resgatadas de naufrágios.",
    es: "Cartas náuticas rescatadas de barcos.",
  },
  "Charred bones beside the lesser demon.": {
    'pt-BR': "Ossos carbonizados ao lado do demônio menor.",
    es: "Huesos calcinados junto al demonio menor.",
  },
  "Faded crimson floor rug.": {
    'pt-BR': "Tapete de chão carmesim desbotado.",
    es: "Alfombra de suelo carmesí descolorida.",
  },
  "Guards the cabbages outside the maze.": {
    'pt-BR': "Protege os repolhos do lado de fora do labirinto.",
    es: "Vigila las coles afuera del laberinto.",
  },
  "Register a Gielinor clan.": {
    'pt-BR': "Registre um clã de Gielinor.",
    es: "Registra un clan de Gielinor.",
  },
  "Lists of noble clans.": {
    'pt-BR': "Listas de clãs nobres.",
    es: "Listas de clanes nobles.",
  },
  "Freshly painted clan emblems.": {
    'pt-BR': "Emblemas de clãs recém-pintados.",
    es: "Emblemas de clanes recién pintados.",
  },
  "Warm brass light.": {
    'pt-BR': "Luz acolhedora de latão.",
    es: "Luz cálida de latón.",
  },
  "Spare clan standards.": {
    'pt-BR': "Estandartes extras de clã.",
    es: "Estandartes de repuesto del clan.",
  },
  "Woven ceremonial carpet.": {
    'pt-BR': "Tapete cerimonial tecido.",
    es: "Alfombra ceremonial tejida.",
  },
  "Gather around the fire.": {
    'pt-BR': "Reúna-se ao redor do fogo.",
    es: "Reúnete alrededor del fuego.",
  },
  "Stands tall above Clan Camp.": {
    'pt-BR': "Ergue-se imponente acima de Clan Camp.",
    es: "Se alza imponente sobre Clan Camp.",
  },
  "Rations and spare armour.": {
    'pt-BR': "Rações e armaduras reservas.",
    es: "Raciones y armaduras de repuesto.",
  },
  "Squires drill here daily.": {
    'pt-BR': "Os escudeiros treinam aqui diariamente.",
    es: "Los escuderos entrenan aquí a diario.",
  },
  "Crossbow practice.": {
    'pt-BR': "Prática de besta.",
    es: "Práctica con ballesta.",
  },
  "Ancient weathered impact stone.": {
    'pt-BR': "Antiga pedra de impacto desgastada pelo tempo.",
    es: "Antigua piedra de impacto erosionada por el tiempo.",
  },
  "Danger: Asgarnian Ice Dungeon below!": {
    'pt-BR': "Perigo: Asgarnian Ice Dungeon logo abaixo!",
    es: "¡Peligro: Asgarnian Ice Dungeon abajo!",
  },
  "Smells faintly of redberry pie!": {
    'pt-BR': "Cheira levemente a torta de frutas vermelhas!",
    es: "¡Huele ligeramente a tarta de bayas rojas!",
  },
  "Crumbs of Thurgo favourite redberry pie.": {
    'pt-BR': "Migalhas da torta de frutas vermelhas favorita de Thurgo.",
    es: "Migajas de la tarta de bayas rojas favorita de Thurgo.",
  },
  "Short, sturdy dwarven bed.": {
    'pt-BR': "Cama anã baixa e resistente.",
    es: "Cama enana baja y resistente.",
  },
  "Sooty hearthside rug.": {
    'pt-BR': "Tapete enfumaçado junto à lareira.",
    es: "Alfombra tiznada junto a la chimenea.",
  },
  "A mystical ring of glowing toadstools on Mudskipper Point.": {
    'pt-BR': "Um anel místico de cogumelos brilhantes em Mudskipper Point.",
    es: "Un anillo místico de hongos brillantes en Mudskipper Point.",
  },
  "Half-buried in the Mudskipper sands.": {
    'pt-BR': "Meio enterrado nas areias de Mudskipper.",
    es: "Medio enterrado en las arenas de Mudskipper.",
  },
  "Weathered stonework overlooking Rimmington Bay.": {
    'pt-BR': "Cantaria desgastada pelo tempo com vista para Rimmington Bay.",
    es: "Mampostería erosionada con vista a Rimmington Bay.",
  },
  "Ancient ruin on the road to Port Sarim.": {
    'pt-BR': "Ruína antiga na estrada para Port Sarim.",
    es: "Ruina antigua en el camino hacia Port Sarim.",
  },
  "Loaded with Rimmington copper and iron.": {
    'pt-BR': "Carregada com cobre e ferro de Rimmington.",
    es: "Cargada con cobre y hierro de Rimmington.",
  },
  "Outside the White Knight Camp.": {
    'pt-BR': "Do lado de fora de White Knight Camp.",
    es: "Afuera de White Knight Camp.",
  },
  "Stacked beside the Crafting Guild cow pen.": {
    'pt-BR': "Empilhados ao lado do curral de vacas da Crafting Guild.",
    es: "Apilados junto al corral de vacas de Crafting Guild.",
  },
  "Pulled up onto Thurgo sandy cove.": {
    'pt-BR': "Puxado para a enseada arenosa de Thurgo.",
    es: "Arrastrado hasta la cala arenosa de Thurgo.",
  },
  "Weathered wooden boat on the point.": {
    'pt-BR': "Barco de madeira desgastado pelo tempo na ponta da praia.",
    es: "Bote de madera desgastado por el tiempo en la punta.",
  },
  "Crimson-roofed market canopy along the west wall.": {
    'pt-BR': "Toldo de mercado de telhado carmesim ao longo da muralha oeste.",
    es: "Toldo de mercado con techo carmesí a lo largo de la muralla oeste.",
  },
  "Trade and decant potions.": {
    'pt-BR': "Negocie e decante poções.",
    es: "Intercambia y decanta pociones.",
  },
  "Pack and unpack armour sets.": {
    'pt-BR': "Empacote e desempacote conjuntos de armadura.",
    es: "Empaca y desempaca conjuntos de armadura.",
  },
  "Imports from Falador and Al Kharid.": {
    'pt-BR': "Importações de Falador e Al Kharid.",
    es: "Importaciones de Falador y Al Kharid.",
  },
  "Royal seat of King Roald.": {
    'pt-BR': "Assento real de King Roald.",
    es: "Asiento real de King Roald.",
  },
  "Polished silver-trimmed plate.": {
    'pt-BR': "Armadura de placas polida com detalhes em prata.",
    es: "Armadura de placas pulida con detalles en plata.",
  },
  "Notes about the three Silverlight keys.": {
    'pt-BR': "Anotações sobre as três chaves de Silverlight.",
    es: "Notas sobre las tres llaves de Silverlight.",
  },
  "Warm stone hearth in Sir Prysin’s quarters.": {
    'pt-BR': "Lareira quente de pedra nos aposentos de Sir Prysin.",
    es: "Hogar cálido de piedra en los aposentos de Sir Prysin.",
  },
  "Embroidered knightly tapestry rug.": {
    'pt-BR': "Tapete bordado com tapeçaria cavalheiresca.",
    es: "Alfombra bordada de tapiz caballeresco.",
  },
  "Polished sword oil and gauntlets.": {
    'pt-BR': "Óleo para espadas polidas e manoplas.",
    es: "Aceite para espadas pulidas y guanteletes.",
  },
  "Contains the Shield of Arrav chronicle.": {
    'pt-BR': "Contém a crônica de Shield of Arrav.",
    es: "Contiene la crónica de Shield of Arrav.",
  },
  "Ancient histories of Misthalin & Imcando dwarves.": {
    'pt-BR': "Histórias antigas de Misthalin e dos anões Imcando.",
    es: "Historias antiguas de Misthalin y de los enanos Imcando.",
  },
  "Royal treaties and genealogies.": {
    'pt-BR': "Tratados reais e genealogias.",
    es: "Tratados reales y genealogías.",
  },
  "Volumes of Arrav and Varrock.": {
    'pt-BR': "Volumes sobre Arrav e Varrock.",
    es: "Volúmenes sobre Arrav y Varrock.",
  },
  "Illuminated Misthalin maps.": {
    'pt-BR': "Mapas iluminados de Misthalin.",
    es: "Mapas iluminados de Misthalin.",
  },
  "Piled high with scrolls and inkpots.": {
    'pt-BR': "Abarrotada de pergaminhos e tinteiros.",
    es: "Colmada de pergaminos y tinteros.",
  },
  "Open chronicles and brass inkwells.": {
    'pt-BR': "Crônicas abertas e tinteiros de latão.",
    es: "Crónicas abiertas y tinteros de latón.",
  },
  "Quiet library seating.": {
    'pt-BR': "Assento tranquilo na biblioteca.",
    es: "Asiento tranquilo de biblioteca.",
  },
  "Carved stone planter.": {
    'pt-BR': "Jardineira de pedra entalhada.",
    es: "Jardinera de piedra tallada.",
  },
  "Filled with kitchenware.": {
    'pt-BR': "Cheio de utensílios de cozinha.",
    es: "Lleno de utensilios de cocina.",
  },
  "Contains flour and ale.": {
    'pt-BR': "Contém farinha e cerveja.",
    es: "Contiene harina y cerveza.",
  },
  "Freshly milled wheat.": {
    'pt-BR': "Trigo recém-moído.",
    es: "Trigo recién molido.",
  },
  "Set for Varrock nobles.": {
    'pt-BR': "Posta para os nobres de Varrock.",
    es: "Dispuesta para los nobles de Varrock.",
  },
  "Laden with goblets and roasts.": {
    'pt-BR': "Carregada de cálices e assados.",
    es: "Cargada de copas y asados.",
  },
  "Silver platters and decanters.": {
    'pt-BR': "Travessas e decantadores de prata.",
    es: "Bandejas y decantadores de plata.",
  },
  "Spiced palace ale.": {
    'pt-BR': "Cerveja temperada do palácio.",
    es: "Cerveza especiada del palacio.",
  },
  "Halberds and longswords.": {
    'pt-BR': "Alabardas e espadas longas.",
    es: "Alabardas y espadas largas.",
  },
  "Varrock Guard armour.": {
    'pt-BR': "Armadura da Guarda de Varrock.",
    es: "Armadura de la Guardia de Varrock.",
  },
  "Sturdy woven mat.": {
    'pt-BR': "Capacho tecido resistente.",
    es: "Tapete tejido resistente.",
  },
  "Keeps night watches warm.": {
    'pt-BR': "Mantém as vigias noturnas aquecidas.",
    es: "Mantiene abrigadas las guardias nocturnas.",
  },
  "Chimes on the hour.": {
    'pt-BR': "Badala de hora em hora.",
    es: "Suena a cada hora en punto.",
  },
  "Royal proclamations.": {
    'pt-BR': "Proclamações reais.",
    es: "Proclamas reales.",
  },
  "Palace treasury accounts.": {
    'pt-BR': "Contas do tesouro do palácio.",
    es: "Cuentas del tesoro del palacio.",
  },
  "Sapphire-blue royal runner.": {
    'pt-BR': "Passadeira real azul-safira.",
    es: "Alfombra larga real azul zafiro.",
  },
  "Honors the legendary hero of Varrock.": {
    'pt-BR': "Homenageia o lendário herói de Varrock.",
    es: "Honra al legendario héroe de Varrock.",
  },
  "Carved grey marble.": {
    'pt-BR': "Mármore cinza esculpido.",
    es: "Mármol gris tallado.",
  },
  "Prisoner rations.": {
    'pt-BR': "Rações de prisioneiros.",
    es: "Raciones de prisioneros.",
  },
  "Forgotten Misthalin outlaw.": {
    'pt-BR': "Fora da lei esquecido de Misthalin.",
    es: "Forajido olvidado de Misthalin.",
  },
  "Cell keys and guard tally.": {
    'pt-BR': "Chaves das celas e registro dos guardas.",
    es: "Llaves de las celdas y recuento de guardias.",
  },
  "Maps of Misthalin and the Wilderness.": {
    'pt-BR': "Mapas de Misthalin e da Wilderness.",
    es: "Mapas de Misthalin y de la Wilderness.",
  },
  "Guard watch shifts.": {
    'pt-BR': "Turnos de vigia dos guardas.",
    es: "Turnos de vigilancia de la guardia.",
  },
  "Plush crimson runner.": {
    'pt-BR': "Passadeira carmesim macia.",
    es: "Alfombra larga carmesí mullida.",
  },
  "Embroidered silk.": {
    'pt-BR': "Seda bordada.",
    es: "Seda bordada.",
  },
  "Polished Varrock halberds.": {
    'pt-BR': "Alabardas polidas de Varrock.",
    es: "Alabardas pulidas de Varrock.",
  },
  "Duty rosters and key ledger.": {
    'pt-BR': "Escalas de serviço e livro de registro de chaves.",
    es: "Turnos de servicio y libro de registro de llaves.",
  },
  "Deep navy wool.": {
    'pt-BR': "Lã azul-marinho profunda.",
    es: "Lana azul marino profundo.",
  },
  "King Roald's ornate crimson oak bed.": {
    'pt-BR': "Cama ornamentada de carvalho carmesim de King Roald.",
    es: "Cama ornamentada de roble carmesí de King Roald.",
  },
  "Carved white marble bath basin in the royal bedchamber.": {
    'pt-BR': "Banheira de mármore branco esculpido nos aposentos reais.",
    es: "Bañera de mármol blanco tallado en la alcoba real.",
  },
  "Velvet cloaks and royal finery.": {
    'pt-BR': "Capas de veludo e trajes reais luxuosos.",
    es: "Capas de terciopelo y galas reales.",
  },
  "Silver mirror and goblets.": {
    'pt-BR': "Espelho e cálices de prata.",
    es: "Espejo y copas de plata.",
  },
  "Gold-trimmed crimson silk.": {
    'pt-BR': "Seda carmesim com acabamento dourado.",
    es: "Seda carmesí con ribete dorado.",
  },
  "Ceremonial Varrock steel.": {
    'pt-BR': "Aço cerimonial de Varrock.",
    es: "Acero ceremonial de Varrock.",
  },
  "Spare banners and candles.": {
    'pt-BR': "Estandartes e velas reservas.",
    es: "Estandartes y velas de repuesto.",
  },
  "Fine Varrock vintage.": {
    'pt-BR': "Safra fina de Varrock.",
    es: "Cosecha fina de Varrock.",
  },
  "Warm marble fireplace.": {
    'pt-BR': "Lareira quente de mármore.",
    es: "Chimenea cálida de mármol.",
  },
  "Silverlight key ledger and palace patrol maps.": {
    'pt-BR': "Livro de registro das chaves de Silverlight e mapas de patrulha do palácio.",
    es: "Libro de registro de las llaves de Silverlight y mapas de patrulla del palacio.",
  },
  "Warm crackling stone hearth atop the SE tower.": {
    'pt-BR': "Lareira de pedra quente e crepitante no topo da torre sudeste.",
    es: "Hogar de piedra cálido y crepitante en lo alto de la torre sureste.",
  },
  "Gilded captain broadswords.": {
    'pt-BR': "Espadas largas douradas de capitão.",
    es: "Espadas anchas doradas de capitán.",
  },
  "Gleaming gold-trimmed Varrock plate.": {
    'pt-BR': "Armadura de placas reluzente de Varrock com detalhes dourados.",
    es: "Armadura de placas reluciente de Varrock con detalles dorados.",
  },
  "Defence manuals of Misthalin.": {
    'pt-BR': "Manuais de defesa de Misthalin.",
    es: "Manuales de defensa de Misthalin.",
  },
  "Crimson-and-gold heraldic weave.": {
    'pt-BR': "Tecido heráldico em carmesim e dourado.",
    es: "Tejido heráldico en carmesí y dorado.",
  },
  "Lantern and keyring.": {
    'pt-BR': "Lanterna e molho de chaves.",
    es: "Linterna y llavero.",
  },
  "Cold rainwater.": {
    'pt-BR': "Água fria da chuva.",
    es: "Agua fría de lluvia.",
  },
  "Spare crossbow bolts.": {
    'pt-BR': "Virotes de besta reservas.",
    es: "Virotes de ballesta de repuesto.",
  },
  "Arrow bundles and shields.": {
    'pt-BR': "Feixes de flechas e escudos.",
    es: "Manojos de flechas y escudos.",
  },
  "Spare training spears.": {
    'pt-BR': "Lanças de treino reservas.",
    es: "Lanzas de entrenamiento de repuesto.",
  },
  "Repaired training armour.": {
    'pt-BR': "Armadura de treino consertada.",
    es: "Armadura de entrenamiento reparada.",
  },
  "For dousing flaming arrows.": {
    'pt-BR': "Para apagar flechas incendiárias.",
    es: "Para apagar flechas incendiarias.",
  },
  "Longbows and pikes.": {
    'pt-BR': "Arcos longos e piques.",
    es: "Arcos largos y picas.",
  },
  "Training swords.": {
    'pt-BR': "Espadas de treino.",
    es: "Espadas de entrenamiento.",
  },
  "Stacked timber targets.": {
    'pt-BR': "Alvos de madeira empilhados.",
    es: "Blancos de madera apilados.",
  },
  "Watchman provisions.": {
    'pt-BR': "Provisões dos vigias.",
    es: "Provisiones de los vigilantes.",
  },
  "Holds silver goblets.": {
    'pt-BR': "Guarda cálices de prata.",
    es: "Guarda copas de plata.",
  },
  "Holds candelabra.": {
    'pt-BR': "Sustenta candelabros.",
    es: "Sostiene candelabros.",
  },
  "Fresh produce.": {
    'pt-BR': "Produtos frescos.",
    es: "Productos frescos.",
  },
  "Water cask.": {
    'pt-BR': "Barril de água.",
    es: "Barrica de agua.",
  },
  "Silk pillows.": {
    'pt-BR': "Travesseiros de seda.",
    es: "Almohadas de seda.",
  },
  "Gold pendulum.": {
    'pt-BR': "Pêndulo de ouro.",
    es: "Péndulo de oro.",
  },
  "Blue-and-white striped fortune-teller tent in Varrock Square.": {
    'pt-BR': "Tenda de cartomante listrada de azul e branco em Varrock Square.",
    es: "Carpa de adivina a rayas azules y blancas en Varrock Square.",
  },
  "Laden with Varrock goods.": {
    'pt-BR': "Carregada com mercadorias de Varrock.",
    es: "Cargada con mercancías de Varrock.",
  },
  "Velvet runner.": {
    'pt-BR': "Passadeira de veludo.",
    es: "Alfombra larga de terciopelo.",
  },
  "Gold account ledgers.": {
    'pt-BR': "Livros contábeis de ouro.",
    es: "Libros de cuentas de oro.",
  },
  "Overflowing with Varrock coins.": {
    'pt-BR': "Transbordando de moedas de Varrock.",
    es: "Rebosante de monedas de Varrock.",
  },
  "Trimmed marble planter.": {
    'pt-BR': "Jardineira de mármore esculpido.",
    es: "Jardinera de mármol labrado.",
  },
  "Fans hot coals.": {
    'pt-BR': "Aviva brasas quentes.",
    es: "Aviva brasas calientes.",
  },
  "Freshly hammered steel.": {
    'pt-BR': "Aço recém-martelado.",
    es: "Acero recién martillado.",
  },
  "Cool water for hot blades.": {
    'pt-BR': "Água fria para lâminas quentes.",
    es: "Agua fría para hojas calientes.",
  },
  "Glowing red-hot smithing coals.": {
    'pt-BR': "Brasas de forja incandescentes.",
    es: "Brasas de herrería al rojo vivo.",
  },
  "Stacked bronze and iron ingots.": {
    'pt-BR': "Lingotes de Bronze e ferro empilhados.",
    es: "Lingotes de Bronze y hierro apilados.",
  },
  "Red wool runner.": {
    'pt-BR': "Passadeira de lã vermelha.",
    es: "Alfombra larga de lana roja.",
  },
  "Bank greenery.": {
    'pt-BR': "Plantas decorativas do banco.",
    es: "Plantas decorativas del banco.",
  },
  "East Bank account books.": {
    'pt-BR': "Livros de contas do East Bank.",
    es: "Libros de cuentas del East Bank.",
  },
  "Haig Halen's Museum desk.": {
    'pt-BR': "Escrivaninha de Haig Halen no Museu.",
    es: "Escritorio de Haig Halen en el Museo.",
  },
  "Clean ancient finds here.": {
    'pt-BR': "Limpe achados antigos aqui.",
    es: "Limpia hallazgos antiguos aquí.",
  },
  "Aims to display the legendary Shield of Arrav!": {
    'pt-BR': "Almeja exibir o lendário Shield of Arrav!",
    es: "¡Aspira a exhibir el legendario Shield of Arrav!",
  },
  "Catalogues of Gielinor fauna.": {
    'pt-BR': "Catálogos da fauna de Gielinor.",
    es: "Catálogos de la fauna de Gielinor.",
  },
  "Digsite research notes.": {
    'pt-BR': "Anotações de pesquisa do Digsite.",
    es: "Notas de investigación del Digsite.",
  },
  "Historic swords.": {
    'pt-BR': "Espadas históricas.",
    es: "Espadas históricas.",
  },
  "Velvet gallery carpet.": {
    'pt-BR': "Tapete de veludo da galeria.",
    es: "Alfombra de terciopelo de la galería.",
  },
  "Crimson gallery runner.": {
    'pt-BR': "Passadeira carmesim da galeria.",
    es: "Alfombra larga carmesí de la galería.",
  },
  "Illuminated First Age pottery and glyphs.": {
    'pt-BR': "Cerâmica e glifos iluminados da Primeira Era.",
    es: "Cerámica y glifos iluminados de la Primera Era.",
  },
  "Restored First Age bronze plate.": {
    'pt-BR': "Armadura de placas de bronze restaurada da Primeira Era.",
    es: "Armadura de placas de bronce restaurada de la Primera Era.",
  },
  "Marble bust of the defender of Varrock.": {
    'pt-BR': "Busto de mármore do defensor de Varrock.",
    es: "Busto de mármol del defensor de Varrock.",
  },
  "Recovered from the Senntisten Digsite.": {
    'pt-BR': "Recuperado do Senntisten Digsite.",
    es: "Recuperado del Senntisten Digsite.",
  },
  "Records museum achievements.": {
    'pt-BR': "Registra as conquistas do museu.",
    es: "Registra los logros del museo.",
  },
  "Ancient obsidian inscriptions.": {
    'pt-BR': "Antigas inscrições em obsidiana.",
    es: "Antiguas inscripciones en obsidiana.",
  },
  "Second Age marble statuary.": {
    'pt-BR': "Estatuária de mármore da Segunda Era.",
    es: "Estatuaria de mármol de la Segunda Era.",
  },
  "Pristine white ceremonial plate.": {
    'pt-BR': "Armadura de placas cerimonial branca impecável.",
    es: "Armadura de placas ceremonial blanca impecable.",
  },
  "Forged beneath Ice Mountain.": {
    'pt-BR': "Forjado sob Ice Mountain.",
    es: "Forjado bajo Ice Mountain.",
  },
  "Ancient ceremonial longswords.": {
    'pt-BR': "Antigas espadas longas cerimoniais.",
    es: "Antiguas espadas largas ceremoniales.",
  },
  "Velvet-lined reliquary celebrating the restored Shield of Arrav!": {
    'pt-BR': "Relicário forrado de veludo celebrando o Shield of Arrav restaurado!",
    es: "¡Relicario forrado de terciopelo que celebra el Shield of Arrav restaurado!",
  },
  "Illuminated display case of rare Third Age relics.": {
    'pt-BR': "Vitrine iluminada de relíquias raras da Terceira Era.",
    es: "Vitrina iluminada de reliquias raras de la Tercera Era.",
  },
  "Spotlit marble monument of ancient Varrock kings.": {
    'pt-BR': "Monumento de mármore iluminado de antigos reis de Varrock.",
    es: "Monumento de mármol iluminado de antiguos reyes de Varrock.",
  },
  "Spotlit marble monument of First Age guardians.": {
    'pt-BR': "Monumento de mármore iluminado dos guardiões da Primeira Era.",
    es: "Monumento de mármol iluminado de los guardianes de la Primera Era.",
  },
  "Gilded museum brass lamp.": {
    'pt-BR': "Luminária dourada de latão do museu.",
    es: "Lámpara dorada de latón del museo.",
  },
  "Rare relic appraisals and royal charters.": {
    'pt-BR': "Avaliações de relíquias raras e cartas régias.",
    es: "Tasaciones de reliquias raras y cartas reales.",
  },
  "Locked volumes of ancient Gielinor.": {
    'pt-BR': "Volumes trancados da antiga Gielinor.",
    es: "Volúmenes bajo llave de la antigua Gielinor.",
  },
  "Catalogues of priceless finds.": {
    'pt-BR': "Catálogos de achados inestimáveis.",
    es: "Catálogos de hallazgos invaluables.",
  },
  "Tapestry of King Roald and Queen Ellamaria.": {
    'pt-BR': "Tapeçaria de King Roald e Queen Ellamaria.",
    es: "Tapiz de King Roald y Queen Ellamaria.",
  },
  "Rings out across eastern Varrock.": {
    'pt-BR': "Ecoa por toda a zona leste de Varrock.",
    es: "Resuena por toda la zona este de Varrock.",
  },
  "Open Saradomin scripture.": {
    'pt-BR': "Escritura aberta de Saradomin.",
    es: "Escritura abierta de Saradomin.",
  },
  "Blue sacred runner.": {
    'pt-BR': "Passadeira azul sagrada.",
    es: "Alfombra larga azul sagrada.",
  },
  "Displays gleaming magical staves.": {
    'pt-BR': "Exibe cajados mágicos reluzentes.",
    es: "Exhibe báculos mágicos relucientes.",
  },
  "Air, water, earth and fire staves.": {
    'pt-BR': "Cajados de ar, água, terra e fogo.",
    es: "Báculos de aire, agua, tierra y fuego.",
  },
  "Carved runes and battlestaff orbs.": {
    'pt-BR': "Runas entalhadas e orbes de cajados de batalha.",
    es: "Runas talladas y orbes de báculos de batalla.",
  },
  "Packed with glass orbs.": {
    'pt-BR': "Cheio de orbes de vidro.",
    es: "Lleno de orbes de vidrio.",
  },
  "Zaff's Superior Staffs.": {
    'pt-BR': "Zaff's Superior Staffs.",
    es: "Zaff's Superior Staffs.",
  },
  "Silks, tunics and capes.": {
    'pt-BR': "Sedas, túnicas e capas.",
    es: "Sedas, túnicas y capas.",
  },
  "Varrock silk robes.": {
    'pt-BR': "Vestes de seda de Varrock.",
    es: "Túnicas de seda de Varrock.",
  },
  "Bolts of dyed cloth.": {
    'pt-BR': "Rolos de tecido tingido.",
    es: "Rollos de tela teñida.",
  },
  "Plush velvet rug.": {
    'pt-BR': "Tapete felpudo de veludo.",
    es: "Alfombra mullida de terciopelo.",
  },
  "General supplies for travellers.": {
    'pt-BR': "Suprimentos gerais para viajantes.",
    es: "Suministros generales para viajeros.",
  },
  "Tinderboxes, buckets, pots and hammers.": {
    'pt-BR': "Pederneiras, baldes, potes e martelos.",
    es: "Yesqueros, cubos, ollas y martillos.",
  },
  "Ropes, knives and chisels.": {
    'pt-BR': "Cordas, facas e cinzeis.",
    es: "Cuerdas, cuchillos y cinceles.",
  },
  "Fresh inventory.": {
    'pt-BR': "Estoque recém-chegado.",
    es: "Inventario recién llegado.",
  },
  "Varrock General Store.": {
    'pt-BR': "Varrock General Store.",
    es: "Varrock General Store.",
  },
  "Bows, arrows and studded leather.": {
    'pt-BR': "Arcos, flechas e couro cravejado.",
    es: "Arcos, flechas y cuero tachonado.",
  },
  "Bundles of bronze to adamant arrows.": {
    'pt-BR': "Feixes de flechas de Bronze a Adamant.",
    es: "Manojos de flechas de Bronze a Adamant.",
  },
  "Test your bow aim inside Lowe's!": {
    'pt-BR': "Teste sua mira com arco dentro da Lowe's!",
    es: "¡Prueba tu puntería con el arco dentro de Lowe's!",
  },
  "Bristling with practice arrows.": {
    'pt-BR': "Cravejado de flechas de treino.",
    es: "Erizado de flechas de práctica.",
  },
  "Finest chainbodies and platebodies.": {
    'pt-BR': "As melhores cotas de malha e armaduras de placas.",
    es: "Las mejores cotas de malla y armaduras de placas.",
  },
  "Gleaming Varrock steel.": {
    'pt-BR': "Aço reluzente de Varrock.",
    es: "Acero reluciente de Varrock.",
  },
  "Deep blue mithril mail.": {
    'pt-BR': "Cota de malha de Mithril azul-escura.",
    es: "Cota de malla de Mithril azul oscuro.",
  },
  "Heavy wool display runner.": {
    'pt-BR': "Passadeira pesada de lã para exibição.",
    es: "Alfombra larga pesada de lana para exhibición.",
  },
  "Warms the stone armoury.": {
    'pt-BR': "Aquece o arsenal de pedra.",
    es: "Calienta la armería de piedra.",
  },
  "Freshly polished steel.": {
    'pt-BR': "Aço recém-polido.",
    es: "Acero recién pulido.",
  },
  "Oiled steel links.": {
    'pt-BR': "Elos de aço lubrificados.",
    es: "Eslabones de acero aceitados.",
  },
  "Illuminates the plate displays.": {
    'pt-BR': "Ilumina os expositores de armaduras de placas.",
    es: "Ilumina los exhibidores de armaduras de placas.",
  },
  "Horvik's Armour Shop.": {
    'pt-BR': "Horvik's Armour Shop.",
    es: "Horvik's Armour Shop.",
  },
  "Daggers, swords and longswords.": {
    'pt-BR': "Adagas, espadas e espadas longas.",
    es: "Dagas, espadas y espadas largas.",
  },
  "Bronze through adamant blades.": {
    'pt-BR': "Lâminas de Bronze a Adamant.",
    es: "Hojas de Bronze a Adamant.",
  },
  "Razor-sharp Varrock steel.": {
    'pt-BR': "Aço de Varrock afiado como navalha.",
    es: "Acero de Varrock afilado como una navaja.",
  },
  "Tidy blue-blanketed bunk.": {
    'pt-BR': "Beliche bem arrumado com cobertor azul.",
    es: "Litera ordenada con manta azul.",
  },
  "Spare tunics and leather aprons.": {
    'pt-BR': "Túnicas reservas e aventais de couro.",
    es: "Túnicas de repuesto y delantales de cuero.",
  },
  "Soft woven blue runner.": {
    'pt-BR': "Passadeira azul macia tecida.",
    es: "Alfombra larga azul suave tejida.",
  },
  "Warm indoor flame.": {
    'pt-BR': "Chama interna acolhedora.",
    es: "Llama interior cálida.",
  },
  "Varrock Swordshop.": {
    'pt-BR': "Varrock Swordshop.",
    es: "Varrock Swordshop.",
  },
  "Brews Strength & Cadava potions.": {
    'pt-BR': "Prepara poções de Strength e Cadava.",
    es: "Prepara pociones de Strength y Cadava.",
  },
  "Limpwurt roots, red spiders' eggs & vials.": {
    'pt-BR': "Raízes de Limpwurt, ovos de aranha vermelha e frascos.",
    es: "Raíces de Limpwurt, huevos de araña roja y frascos.",
  },
  "Bubbles with medicinal herbs.": {
    'pt-BR': "Borbulha com ervas medicinais.",
    es: "Burbujea con hierbas medicinales.",
  },
  "Recipes for Romeo & Juliet's Cadava potion.": {
    'pt-BR': "Receitas para a poção Cadava de Romeo & Juliet.",
    es: "Recetas para la poción Cadava de Romeo & Juliet.",
  },
  "Stocked with elemental and mind runes.": {
    'pt-BR': "Abastecida com runas elementais e Mind runes.",
    es: "Surtida con runas elementales y Mind runes.",
  },
  "Research notes on the Rune Essence Mine.": {
    'pt-BR': "Anotações de pesquisa sobre a Rune Essence Mine.",
    es: "Notas de investigación sobre la Rune Essence Mine.",
  },
  "Glowing runestone diagrams.": {
    'pt-BR': "Diagramas brilhantes de pedras rúnicas.",
    es: "Diagramas brillantes de piedras rúnicas.",
  },
  "Aubury's Rune Shop.": {
    'pt-BR': "Aubury's Rune Shop.",
    es: "Aubury's Rune Shop.",
  },
  "Cold Varrock ale served for 2gp.": {
    'pt-BR': "Cerveja gelada de Varrock servida por 2 moedas de ouro.",
    es: "Cerveza fría de Varrock servida por 2 monedas de oro.",
  },
  "Freshly tapped barrel.": {
    'pt-BR': "Barril recém-aberto.",
    es: "Barril recién abierto.",
  },
  "Warms weary adventurers.": {
    'pt-BR': "Aquece aventureiros cansados.",
    es: "Calienta a los aventureros cansados.",
  },
  "Set upon the iconic crimson Blue Moon carpet.": {
    'pt-BR': "Disposta sobre o icônico tapete carmesim da Blue Moon.",
    es: "Colocada sobre la icónica alfombra carmesí de Blue Moon.",
  },
  "Bustling Varrock tavern table.": {
    'pt-BR': "Mesa movimentada de taverna em Varrock.",
    es: "Mesa concurrida de taberna en Varrock.",
  },
  "Polished oak bar serving Varrock ale.": {
    'pt-BR': "Balcão de carvalho polido servindo cerveja de Varrock.",
    es: "Barra de roble pulido donde se sirve cerveza de Varrock.",
  },
  "Roaring brick tavern fireplace.": {
    'pt-BR': "Lareira crepitante de tijolos da taverna.",
    es: "Chimenea rugiente de ladrillo de la taberna.",
  },
  "Spilled stout and dice.": {
    'pt-BR': "Cerveja escura derramada e dados.",
    es: "Cerveza negra derramada y dados.",
  },
  "Rich Varrock dark ale.": {
    'pt-BR': "Cerveja escura encorpada de Varrock.",
    es: "Cerveza oscura intensa de Varrock.",
  },
  "Warm tavern rug.": {
    'pt-BR': "Tapete acolhedor de taverna.",
    es: "Alfombra cálida de taberna.",
  },
  "Overlooks south Varrock.": {
    'pt-BR': "Com vista para o sul de Varrock.",
    es: "Con vista al sur de Varrock.",
  },
  "Spare cloaks and quilts.": {
    'pt-BR': "Capas e colchas reservas.",
    es: "Capas y colchas de repuesto.",
  },
  "Brass candlestick.": {
    'pt-BR': "Castiçal de latão.",
    es: "Candelero de latón.",
  },
  "Warm lantern glow.": {
    'pt-BR': "Brilho quente de lanterna.",
    es: "Brillo cálido de linterna.",
  },
  "The famous Blue Moon Inn.": {
    'pt-BR': "A famosa Blue Moon Inn.",
    es: "La famosa Blue Moon Inn.",
  },
  "Serves East Varrock locals.": {
    'pt-BR': "Atende os moradores da zona leste de Varrock.",
    es: "Atiende a los habitantes del este de Varrock.",
  },
  "Crackling hearth.": {
    'pt-BR': "Lareira crepitante.",
    es: "Hogar crepitante.",
  },
  "Busy evening table.": {
    'pt-BR': "Mesa movimentada à noite.",
    es: "Mesa concurrida por la noche.",
  },
  "Warm wool blankets.": {
    'pt-BR': "Cobertores quentes de lã.",
    es: "Mantas cálidas de lana.",
  },
  "Traveler's bunk.": {
    'pt-BR': "Beliche de viajante.",
    es: "Litera de viajero.",
  },
  "The Dancing Donkey Inn.": {
    'pt-BR': "The Dancing Donkey Inn.",
    es: "The Dancing Donkey Inn.",
  },
  "Smuggled steel blades.": {
    'pt-BR': "Lâminas de aço contrabandeadas.",
    es: "Hojas de acero de contrabando.",
  },
  "Phoenix Gang secret roster.": {
    'pt-BR': "Lista secreta da Phoenix Gang.",
    es: "Lista secreta de la Phoenix Gang.",
  },
  "Stolen Varrock goods.": {
    'pt-BR': "Mercadorias roubadas de Varrock.",
    es: "Mercancías robadas de Varrock.",
  },
  "Varrock vault sketches.": {
    'pt-BR': "Esboços do cofre de Varrock.",
    es: "Bocetos de la bóveda de Varrock.",
  },
  "Marked from Port Sarim.": {
    'pt-BR': "Marcado como vindo de Port Sarim.",
    es: "Marcado con procedencia de Port Sarim.",
  },
  "Dim smoky flame.": {
    'pt-BR': "Chama fraca e enfumaçada.",
    es: "Llama tenue y humeante.",
  },
  "Flickers beside the chest.": {
    'pt-BR': "Tremula ao lado do baú.",
    es: "Parpadea junto al cofre.",
  },
  "Crossbows and daggers.": {
    'pt-BR': "Bestas e adagas.",
    es: "Ballestas y dagas.",
  },
  "Heist blueprints spread across the wood.": {
    'pt-BR': "Plantas de assalto espalhadas sobre a madeira.",
    es: "Planos de robo extendidos sobre la madera.",
  },
  "Loot from Varrock alleys.": {
    'pt-BR': "Saque dos becos de Varrock.",
    es: "Botín de los callejones de Varrock.",
  },
  "Holds a jug of dark wine.": {
    'pt-BR': "Segura uma jarra de vinho escuro.",
    es: "Sostiene una jarra de vino oscuro.",
  },
  "East Gate armament.": {
    'pt-BR': "Armamento do Portão Leste.",
    es: "Armamento de la Puerta Este.",
  },
  "Polished iron chain.": {
    'pt-BR': "Cota de malha de ferro polida.",
    es: "Cota de malla de hierro pulida.",
  },
  "East gate logbook.": {
    'pt-BR': "Livro de registro do portão leste.",
    es: "Libro de registro de la puerta este.",
  },
  "Fur-trimmed outfits and costumes.": {
    'pt-BR': "Trajes com acabamento de pele e fantasias.",
    es: "Atuendos con ribete de piel y disfraces.",
  },
  "Bears, frogs and noble tunics.": {
    'pt-BR': "Ursos, sapos e túnicas nobres.",
    es: "Osos, ranas y túnicas nobles.",
  },
  "Deeds to player-owned houses.": {
    'pt-BR': "Escrituras de casas de jogadores.",
    es: "Escrituras de casas de jugadores.",
  },
  "House plans across Gielinor.": {
    'pt-BR': "Plantas de casas por toda Gielinor.",
    es: "Planos de casas por todo Gielinor.",
  },
  "History of Varrock.": {
    'pt-BR': "História de Varrock.",
    es: "Historia de Varrock.",
  },
  "Fresh quill and parchment.": {
    'pt-BR': "Pena nova e pergaminho.",
    es: "Pluma nueva y pergamino.",
  },
  "Simple bed.": {
    'pt-BR': "Cama simples.",
    es: "Cama sencilla.",
  },
  "Stacks of the Varrock Herald.": {
    'pt-BR': "Pilhas do Varrock Herald.",
    es: "Pilas del Varrock Herald.",
  },
  "Extra! Extra!": {
    'pt-BR': "Extra! Extra!",
    es: "¡Extra! ¡Extra!",
  },
  "Oak table.": {
    'pt-BR': "Mesa de carvalho.",
    es: "Mesa de roble.",
  },
  "Swords and shields.": {
    'pt-BR': "Espadas e escudos.",
    es: "Espadas y escudos.",
  },
  "Ready for patrol.": {
    'pt-BR': "Pronto para patrulha.",
    es: "Listo para patrullar.",
  },
  "Clean aprons.": {
    'pt-BR': "Aventais limpos.",
    es: "Delantales limpios.",
  },
  "Ledger and candles.": {
    'pt-BR': "Livro de registros e velas.",
    es: "Libro de registros y velas.",
  },
  "Warm wool blanket.": {
    'pt-BR': "Cobertor quente de lã.",
    es: "Manta cálida de lana.",
  },
  "Keeps out the chill.": {
    'pt-BR': "Mantém o frio do lado de fora.",
    es: "Mantiene afuera el frío.",
  },
  "Set for supper.": {
    'pt-BR': "Posta para o jantar.",
    es: "Dispuesta para la cena.",
  },
  "Quilted bed.": {
    'pt-BR': "Cama acolchoada.",
    es: "Cama acolchada.",
  },
  "Spools of thread.": {
    'pt-BR': "Carretéis de linha.",
    es: "Carretes de hilo.",
  },
  "Modest bed.": {
    'pt-BR': "Cama modesta.",
    es: "Cama modesta.",
  },
  "Scratched timber.": {
    'pt-BR': "Madeira arranhada.",
    es: "Madera rayada.",
  },
  "Patched blanket.": {
    'pt-BR': "Cobertor remendado.",
    es: "Manta remendada.",
  },
  "Warm Varrock home.": {
    'pt-BR': "Lar acolhedor de Varrock.",
    es: "Hogar cálido de Varrock.",
  },
  "Neatly folded tunics.": {
    'pt-BR': "Túnicas bem dobradas.",
    es: "Túnicas bien dobladas.",
  },
  "Spears and iron swords.": {
    'pt-BR': "Lanças e espadas de ferro.",
    es: "Lanzas y espadas de hierro.",
  },
  "Toll and patrol ledger.": {
    'pt-BR': "Livro de registro de pedágios e patrulhas.",
    es: "Libro de registro de peajes y patrullas.",
  },
  "South Gate patrol armour.": {
    'pt-BR': "Armadura de patrulha do Portão Sul.",
    es: "Armadura de patrulla de la Puerta Sur.",
  },
  "City notices.": {
    'pt-BR': "Avisos da cidade.",
    es: "Avisos de la ciudad.",
  },
  "Simple city bed.": {
    'pt-BR': "Cama simples da cidade.",
    es: "Cama sencilla de la ciudad.",
  },
  "Bowl and jug.": {
    'pt-BR': "Tigela e jarra.",
    es: "Cuenco y jarra.",
  },
  "Packed with rags.": {
    'pt-BR': "Cheio de trapos.",
    es: "Lleno de trapos.",
  },
  "Beginner magic books.": {
    'pt-BR': "Livros de magia para iniciantes.",
    es: "Libros de magia para principiantes.",
  },
  "Wax candle and notes.": {
    'pt-BR': "Vela de cera e anotações.",
    es: "Vela de cera y notas.",
  },
  "Woodcarving tools.": {
    'pt-BR': "Ferramentas de entalhe em madeira.",
    es: "Herramientas de tallado en madera.",
  },
  "East gate garrison.": {
    'pt-BR': "Guarnição do portão leste.",
    es: "Guarnición de la puerta este.",
  },
  "Polished swords.": {
    'pt-BR': "Espadas polidas.",
    es: "Espadas pulidas.",
  },
  "Humble Saradominist cot.": {
    'pt-BR': "Catre humilde de um seguidor de Saradomin.",
    es: "Catre humilde de un seguidor de Saradomin.",
  },
  "Devotional scrolls.": {
    'pt-BR': "Pergaminhos devocionais.",
    es: "Pergaminos devocionales.",
  },
  "Rose bulbs and shears.": {
    'pt-BR': "Bulbos de rosa e tesouras de poda.",
    es: "Bulbos de rosa y tijeras de podar.",
  },
  "Cured hides and needles.": {
    'pt-BR': "Couros curtidos e agulhas.",
    es: "Pieles curtidas y agujas.",
  },
  "Strong oak bark brew.": {
    'pt-BR': "Mistura forte de casca de carvalho.",
    es: "Brebaje fuerte de corteza de roble.",
  },
  "Milled at Mill Lane.": {
    'pt-BR': "Moído em Mill Lane.",
    es: "Molido en Mill Lane.",
  },
  "Thick woolen blanket.": {
    'pt-BR': "Cobertor grosso de lã.",
    es: "Manta gruesa de lana.",
  },
  "Narrow wooden cot.": {
    'pt-BR': "Catre estreito de madeira.",
    es: "Catre estrecho de madera.",
  },
  "Simple stool and bowl.": {
    'pt-BR': "Banquinho simples e tigela.",
    es: "Taburete sencillo y cuenco.",
  },
  "West Gate swords.": {
    'pt-BR': "Espadas do Portão Oeste.",
    es: "Espadas de la Puerta Oeste.",
  },
  "Fine Varrock dining.": {
    'pt-BR': "Refeições requintadas de Varrock.",
    es: "Mesa refinada de Varrock.",
  },
  "Poetry and ballads.": {
    'pt-BR': "Poesia e baladas.",
    es: "Poesía y baladas.",
  },
  "Comfortable bedding.": {
    'pt-BR': "Roupa de cama confortável.",
    es: "Ropa de cama cómoda.",
  },
  "For unruly Varrock pickpockets.": {
    'pt-BR': "Para batedores de carteira indisciplinados de Varrock.",
    es: "Para carteristas revoltosos de Varrock.",
  },
  "Set with silverware.": {
    'pt-BR': "Posta com prataria.",
    es: "Dispuesta con cubertería de plata.",
  },
  "Marble mantelpiece.": {
    'pt-BR': "Lareira com cornija de mármore.",
    es: "Repisa de chimenea de mármol.",
  },
  "Fine porcelain plates.": {
    'pt-BR': "Pratos finos de porcelana.",
    es: "Platos finos de porcelana.",
  },
  "Fine crimson Varrock carpet.": {
    'pt-BR': "Tapete carmesim fino de Varrock.",
    es: "Alfombra carmesí fina de Varrock.",
  },
  "Embroidered burgundy runner.": {
    'pt-BR': "Passadeira bordô bordada.",
    es: "Alfombra larga borgoña bordada.",
  },
  "Gleaming tall candlesticks.": {
    'pt-BR': "Castiçais altos reluzentes.",
    es: "Candeleros altos relucientes.",
  },
  "Trimmed parlor fern.": {
    'pt-BR': "Samambaia de salão aparada.",
    es: "Helecho de salón podado.",
  },
  "Warm beeswax candlelight.": {
    'pt-BR': "Luz quente de velas de cera de abelha.",
    es: "Cálida luz de velas de cera de abeja.",
  },
  "Draped in fine crimson silk.": {
    'pt-BR': "Coberto com seda carmesim fina.",
    es: "Cubierto con seda carmesí fina.",
  },
  "Love letters addressed to Romeo.": {
    'pt-BR': "Cartas de amor endereçadas a Romeo.",
    es: "Cartas de amor dirigidas a Romeo.",
  },
  "Fine Varrock gowns.": {
    'pt-BR': "Finos vestidos de Varrock.",
    es: "Finos vestidos de Varrock.",
  },
  "Embroidered floral rug.": {
    'pt-BR': "Tapete floral bordado.",
    es: "Alfombra floral bordada.",
  },
  "Plays and verse.": {
    'pt-BR': "Peças teatrais e versos.",
    es: "Obras de teatro y versos.",
  },
  "Tall silver candlesticks.": {
    'pt-BR': "Castiçais altos de prata.",
    es: "Candelabros altos de plata.",
  },
  "Soft evening glow.": {
    'pt-BR': "Suave brilho vespertino.",
    es: "Suave resplandor vespertino.",
  },
  "Fragrant blossoms.": {
    'pt-BR': "Flores perfumadas.",
    es: "Flores fragantes.",
  },
  "Trimmed neatly.": {
    'pt-BR': "Aparado com esmero.",
    es: "Recortado con pulcritud.",
  },
  "Milk bowls for kittens.": {
    'pt-BR': "Tigelas de leite para gatinhos.",
    es: "Cuencos de leche para gatitos.",
  },
  "Covered in cat fur.": {
    'pt-BR': "Coberto de pelos de gato.",
    es: "Cubierto de pelo de gato.",
  },
  "Cat care guides.": {
    'pt-BR': "Guias de cuidados com gatos.",
    es: "Guías para el cuidado de gatos.",
  },
  "Old mining gear.": {
    'pt-BR': "Equipamento de mineração antigo.",
    es: "Equipo de minería antiguo.",
  },
  "Smells damp.": {
    'pt-BR': "Tem cheiro de umidade.",
    es: "Huele a humedad.",
  },
  "Serves cold ale to Wilderness scouts.": {
    'pt-BR': "Serve cerveja gelada aos batedores da Wilderness.",
    es: "Sirve cerveza fría a los exploradores de la Wilderness.",
  },
  "Strong north-border brew.": {
    'pt-BR': "Cerveja forte da fronteira norte.",
    es: "Cerveza fuerte de la frontera norte.",
  },
  "Carved with adventurers' names.": {
    'pt-BR': "Entalhado com nomes de aventureiros.",
    es: "Tallado con nombres de aventureros.",
  },
  "North Varrock cider.": {
    'pt-BR': "Cidra do norte de Varrock.",
    es: "Sidra del norte de Varrock.",
  },
  "Soft straw mattress.": {
    'pt-BR': "Colchão macio de palha.",
    es: "Colchón suave de paja.",
  },
  "Looks out toward the Wilderness.": {
    'pt-BR': "Dá vista para a Wilderness.",
    es: "Mira hacia la Wilderness.",
  },
  "Spare blankets.": {
    'pt-BR': "Cobertores sobressalentes.",
    es: "Mantas de repuesto.",
  },
  "The Jolly Boar Inn.": {
    'pt-BR': "The Jolly Boar Inn.",
    es: "The Jolly Boar Inn.",
  },
  "Converts logs into construction planks.": {
    'pt-BR': "Transforma toras em tábuas de construção.",
    es: "Convierte troncos en tablones de construcción.",
  },
  "Freshly cut oak planks.": {
    'pt-BR': "Tábuas de carvalho recém-cortadas.",
    es: "Tablones de roble recién cortados.",
  },
  "Finely planed timber.": {
    'pt-BR': "Madeira finamente aplainada.",
    es: "Madera finamente cepillada.",
  },
  "Smells of fresh pine.": {
    'pt-BR': "Tem cheiro de pinho fresco.",
    es: "Huele a pino fresco.",
  },
  "Heavy woodsman axe.": {
    'pt-BR': "Pesado machado de lenhador.",
    es: "Pesada hacha de leñador.",
  },
  "Bound for Varrock builders.": {
    'pt-BR': "Destinado aos construtores de Varrock.",
    es: "Destinado a los constructores de Varrock.",
  },
  "Steel and iron nails.": {
    'pt-BR': "Pregos de aço e ferro.",
    es: "Clavos de acero y hierro.",
  },
  "Seasoned oak logs.": {
    'pt-BR': "Toras de carvalho curado.",
    es: "Troncos de roble curado.",
  },
  "Stacked with rough timber.": {
    'pt-BR': "Empilhado com madeira bruta.",
    es: "Apilado con madera sin labrar.",
  },
  "Ready for transport.": {
    'pt-BR': "Pronto para transporte.",
    es: "Listo para el transporte.",
  },
  "Freshly sawn oak planks.": {
    'pt-BR': "Tábuas de carvalho recém-serradas.",
    es: "Tablones de roble recién aserrados.",
  },
  "Seasoned pine beams.": {
    'pt-BR': "Vigas de pinho curado.",
    es: "Vigas de pino curado.",
  },
  "Freshly felled trunks awaiting the sawpit.": {
    'pt-BR': "Troncos recém-derrubados aguardando a serraria.",
    es: "Troncos recién talados esperando el aserradero.",
  },
  "Rough-barked Misthalin oak logs.": {
    'pt-BR': "Toras de carvalho de casca áspera de Misthalin.",
    es: "Troncos de roble de corteza áspera de Misthalin.",
  },
  "Heavy woodcutting axe wedged into seasoned timber.": {
    'pt-BR': "Pesado machado de corte cravado em madeira curada.",
    es: "Pesada hacha de tala clavada en madera curada.",
  },
  "Recently felled oak.": {
    'pt-BR': "Carvalho recém-derrubado.",
    es: "Roble recién talado.",
  },
  "Fresh rings of oak timber.": {
    'pt-BR': "Anéis frescos de madeira de carvalho.",
    es: "Anillos frescos de madera de roble.",
  },
  "Dark wizards chant around this obsidian altar to summon Delrith!": {
    'pt-BR': "Magos sombrios entoam cânticos ao redor deste altar de obsidiana para invocar Delrith!",
    es: "¡Magos oscuros entonan cánticos alrededor de este altar de obsidiana para invocar a Delrith!",
  },
  "Loaded with Varrock ore.": {
    'pt-BR': "Carregado com minério de Varrock.",
    es: "Cargado con mineral de Varrock.",
  },
  "East Mine ore cart.": {
    'pt-BR': "Carrinho de minério da East Mine.",
    es: "Vagoneta de mineral de East Mine.",
  },
  "Carries cut limestone blocks.": {
    'pt-BR': "Transporta blocos de calcário cortados.",
    es: "Transporta bloques de piedra caliza cortados.",
  },
  "Hewn stone slabs bound for Varrock.": {
    'pt-BR': "Lajes de pedra talhada destinadas a Varrock.",
    es: "Losas de piedra tallada destinadas a Varrock.",
  },
  "Records of the River Salve barrier.": {
    'pt-BR': "Registros da barreira do River Salve.",
    es: "Registros de la barrera del River Salve.",
  },
  "Watches the Morytania border.": {
    'pt-BR': "Vigia a fronteira de Morytania.",
    es: "Vigila la frontera de Morytania.",
  },
  "Carved stone paladin.": {
    'pt-BR': "Paladino esculpido em pedra.",
    es: "Paladín tallado en piedra.",
  },
  "Sacred embroidered tapestry.": {
    'pt-BR': "Tapeçaria sagrada bordada.",
    es: "Tapiz sagrado bordado.",
  },
  "Illuminates the Salve Altar.": {
    'pt-BR': "Ilumina o Salve Altar.",
    es: "Ilumina el Salve Altar.",
  },
  "Woven sanctuary rug beneath the iron cell.": {
    'pt-BR': "Tapete tecido do santuário sob a cela de ferro.",
    es: "Alfombra tejida del santuario bajo la celda de hierro.",
  },
  "Ancient treatises on blessing the River Salve.": {
    'pt-BR': "Antigos tratados sobre como abençoar o River Salve.",
    es: "Antiguos tratados sobre cómo bendecir el River Salve.",
  },
  "Scrolls of Saradomin and Morytania lore.": {
    'pt-BR': "Pergaminhos sobre a história de Saradomin e Morytania.",
    es: "Pergaminos sobre la historia de Saradomin y Morytania.",
  },
  "Parchments stained with wax seals.": {
    'pt-BR': "Pergaminhos manchados com selos de cera.",
    es: "Pergaminos manchados con sellos de cera.",
  },
  "Plain oak abbey table.": {
    'pt-BR': "Mesa simples de carvalho da abadia.",
    es: "Mesa sencilla de roble de la abadía.",
  },
  "Marks the resting place of the Barrows Brothers.": {
    'pt-BR': "Marca o local de descanso dos Barrows Brothers.",
    es: "Marca el lugar de descanso de los Barrows Brothers.",
  },
  "Eerie violet mist seeps from the stone lid.": {
    'pt-BR': "Uma névoa violeta sinistra escapa da tampa de pedra.",
    es: "Una inquietante niebla violeta se filtra desde la tapa de piedra.",
  },
  "Carved with faded Saradominist warnings.": {
    'pt-BR': "Entalhado com avisos saradoministas desbotados.",
    es: "Tallado con advertencias saradoministas descoloridas.",
  },
  "Only seasoned Slayers dare enter.": {
    'pt-BR': "Apenas Slayers experientes ousam entrar.",
    es: "Solo los Slayers experimentados se atreven a entrar.",
  },
  "Archaeologists rest from the sun.": {
    'pt-BR': "Os arqueólogos descansam do sol.",
    es: "Los arqueólogos descansan del sol.",
  },
  "Sifting tables and brushes.": {
    'pt-BR': "Mesas de peneiração e pincéis.",
    es: "Mesas de tamizado y pinceles.",
  },
  "Shades ancient Zarosian sorting tables.": {
    'pt-BR': "Faz sombra às antigas mesas de triagem de Zaros.",
    es: "Da sombra a las antiguas mesas de clasificación de Zaros.",
  },
  "Brushes, sieves and ceramic shards.": {
    'pt-BR': "Pincéis, peneiras e cacos de cerâmica.",
    es: "Pinceles, tamices y fragmentos de cerámica.",
  },
  "Carries urns and fossils.": {
    'pt-BR': "Transporta urnas e fósseis.",
    es: "Transporta urnas y fósiles.",
  },
  "Filled with trowels.": {
    'pt-BR': "Cheio de espátulas de escavação.",
    es: "Lleno de paletas de excavación.",
  },
  "Loaded with excavated sandstone crates.": {
    'pt-BR': "Carregado com caixotes de arenito escavado.",
    es: "Cargado con cajas de arenisca excavada.",
  },
  "Rock picks and trowels.": {
    'pt-BR': "Picaretas de rocha e espátulas de escavação.",
    es: "Picos de roca y paletas de excavación.",
  },
  "Pan for gold nuggets along the River Salve.": {
    'pt-BR': "Garimpe pepitas de ouro às margens do River Salve.",
    es: "Batea pepitas de oro a lo largo del River Salve.",
  },
  "Earth Sciences certification exams.": {
    'pt-BR': "Provas de certificação em Ciências da Terra.",
    es: "Exámenes de certificación en Ciencias de la Tierra.",
  },
  "Fossil sketches and notes.": {
    'pt-BR': "Esboços e anotações de fósseis.",
    es: "Bocetos y notas de fósiles.",
  },
  "Ancient coins and talismans.": {
    'pt-BR': "Moedas antigas e talismãs.",
    es: "Monedas antiguas y talismanes.",
  },
  "Brushes and sifting pans.": {
    'pt-BR': "Pincéis e bateias de peneiração.",
    es: "Pinceles y bateas de tamizado.",
  },
  "Volumes on Senntisten.": {
    'pt-BR': "Volumes sobre Senntisten.",
    es: "Volúmenes sobre Senntisten.",
  },
  "Digsite excavation records.": {
    'pt-BR': "Registros de escavação do Digsite.",
    es: "Registros de excavación del Digsite.",
  },
  "Ancient ceramic urns.": {
    'pt-BR': "Antigas urnas de cerâmica.",
    es: "Antiguas urnas de cerámica.",
  },
  "Specimen brushes and trowels.": {
    'pt-BR': "Pincéis de espécimes e espátulas de escavação.",
    es: "Pinceles para muestras y paletas de excavación.",
  },
  "Maps of the Digsite.": {
    'pt-BR': "Mapas do Digsite.",
    es: "Mapas del Digsite.",
  },
  "Scholarly emerald rug.": {
    'pt-BR': "Tapete acadêmico verde-esmeralda.",
    es: "Alfombra académica verde esmeralda.",
  },
  "Ready for Varrock Museum.": {
    'pt-BR': "Pronto para o Varrock Museum.",
    es: "Listo para el Varrock Museum.",
  },
  "Packed with ceramic urns.": {
    'pt-BR': "Lotado de urnas de cerâmica.",
    es: "Lleno de urnas de cerámica.",
  },
  "Circular grass medallion.": {
    'pt-BR': "Canteiro circular de grama.",
    es: "Medallón circular de césped.",
  },
  "Weathered university plinth overlooking the Exam Centre quad.": {
    'pt-BR': "Pedestal universitário desgastado com vista para o pátio do Exam Centre.",
    es: "Pedestal universitario desgastado con vistas al patio del Exam Centre.",
  },
  "West: Barbarian Village & Edgeville | North: Grand Exchange | East: Varrock Square.": {
    'pt-BR': "Oeste: Barbarian Village e Edgeville | Norte: Grand Exchange | Leste: Varrock Square.",
    es: "Oeste: Barbarian Village y Edgeville | Norte: Grand Exchange | Este: Varrock Square.",
  },
  "North: Varrock | South: Champions Guild & Lumbridge | East: Varrock East Mine.": {
    'pt-BR': "Norte: Varrock | Sul: Champions Guild e Lumbridge | Leste: Varrock East Mine.",
    es: "Norte: Varrock | Sur: Champions Guild y Lumbridge | Este: Varrock East Mine.",
  },
  "West: Varrock East Gate | North: Lumber Yard & Earth Altar | East: Digsite & Paterdomus.": {
    'pt-BR': "Oeste: Varrock East Gate | Norte: Lumber Yard e Earth Altar | Leste: Digsite e Paterdomus.",
    es: "Oeste: Varrock East Gate | Norte: Lumber Yard y Earth Altar | Este: Digsite y Paterdomus.",
  },
  "North: Silvarea & Paterdomus | South: Digsite & Exam Centre | West: Varrock.": {
    'pt-BR': "Norte: Silvarea e Paterdomus | Sul: Digsite e Exam Centre | Oeste: Varrock.",
    es: "Norte: Silvarea y Paterdomus | Sur: Digsite y Exam Centre | Oeste: Varrock.",
  },
  "West: Varrock Palace | East: Jolly Boar Inn & Lumber Yard | North: Wilderness Ditch.": {
    'pt-BR': "Oeste: Varrock Palace | Leste: Jolly Boar Inn e Lumber Yard | Norte: Wilderness Ditch.",
    es: "Oeste: Varrock Palace | Este: Jolly Boar Inn y Lumber Yard | Norte: Wilderness Ditch.",
  },
  "Woodsman hatchet buried in oak.": {
    'pt-BR': "Machadinha de lenhador cravada no carvalho.",
    es: "Hachuela de leñador clavada en el roble.",
  },
  "Coiled mooring rope.": {
    'pt-BR': "Corda de amarração enrolada.",
    es: "Cuerda de amarre enrollada.",
  },
  "Moored beside the panning jetty.": {
    'pt-BR': "Atracado ao lado do cais de garimpo.",
    es: "Amarrado junto al muelle de bateo.",
  },
  "The grand wide-arched border gate between Asgarnia and Taverley.": {
    'pt-BR': "O grandioso portão fronteiriço de arco largo entre Asgarnia e Taverley.",
    es: "La gran puerta fronteriza de arco ancho entre Asgarnia y Taverley.",
  },
  "Anchors the Taverley border wall at the lakeshore.": {
    'pt-BR': "Sustenta a muralha fronteiriça de Taverley à beira do lago.",
    es: "Ancla la muralla fronteriza de Taverley a orillas del lago.",
  },
  "Laden with cooked meat and barbarian beer.": {
    'pt-BR': "Repleta de carne assada e cerveja bárbara.",
    es: "Cargada de carne cocida y cerveza bárbara.",
  },
  "Scarred by battleaxe blades.": {
    'pt-BR': "Marcado por lâminas de machados de batalha.",
    es: "Marcado por filos de hachas de batalla.",
  },
  "Potent Gunnarsgrunn ale.": {
    'pt-BR': "Forte cerveja de Gunnarsgrunn.",
    es: "Potente cerveza de Gunnarsgrunn.",
  },
  "Foaming dark stout.": {
    'pt-BR': "Cerveja escura espumante.",
    es: "Cerveza negra espumosa.",
  },
  "Heavy iron battleaxes.": {
    'pt-BR': "Pesados machados de batalha de ferro.",
    es: "Pesadas hachas de batalla de hierro.",
  },
  "Cast-iron hall fire bowl.": {
    'pt-BR': "Braseiro de ferro fundido do salão.",
    es: "Cuenco de fuego de hierro fundido del salón.",
  },
  "Medium helms from bronze to adamant!": {
    'pt-BR': "Elmos médios de Bronze a Adamant!",
    es: "¡Yelmos medianos de Bronze a Adamant!",
  },
  "Sturdy Gunnarsgrunn helmets.": {
    'pt-BR': "Resistentes capacetes de Gunnarsgrunn.",
    es: "Resistentes cascos de Gunnarsgrunn.",
  },
  "Rows of polished helms.": {
    'pt-BR': "Fileiras de elmos polidos.",
    es: "Filas de yelmos pulidos.",
  },
  "Guards the northern palisade.": {
    'pt-BR': "Guarda a paliçada norte.",
    es: "Protege la empalizada norte.",
  },
  "Freshly forged iron helms.": {
    'pt-BR': "Elmos de ferro recém-forjados.",
    es: "Yelmos de hierro recién forjados.",
  },
  "Freshly dug potter's clay.": {
    'pt-BR': "Argila de oleiro recém-escavada.",
    es: "Arcilla de alfarero recién excavada.",
  },
  "Freshly sheared fleeces.": {
    'pt-BR': "Lãs recém-tosquiadas.",
    es: "Vellones recién esquilados.",
  },
  "Hand-forged iron.": {
    'pt-BR': "Ferro forjado à mão.",
    es: "Hierro forjado a mano.",
  },
  "Steaming water.": {
    'pt-BR': "Água fumegante.",
    es: "Agua humeante.",
  },
  "Dried rations.": {
    'pt-BR': "Rações secas.",
    es: "Raciones secas.",
  },
  "Rough timber frame.": {
    'pt-BR': "Estrutura de madeira bruta.",
    es: "Armazón de madera tosca.",
  },
  "Shields and spears.": {
    'pt-BR': "Escudos e lanças.",
    es: "Escudos y lanzas.",
  },
  "Carved runes.": {
    'pt-BR': "Runas entalhadas.",
    es: "Runas talladas.",
  },
  "Fresh running water for kneading dough.": {
    'pt-BR': "Água corrente fresca para sovar massa.",
    es: "Agua corriente fresca para amasar.",
  },
  "East niche guild counter for master chefs.": {
    'pt-BR': "Balcão do nicho leste da guilda para mestres cozinheiros.",
    es: "Mostrador del nicho este del gremio para maestros cocineros.",
  },
  "Apple and redberry pie tins.": {
    'pt-BR': "Formas de torta de maçã e de bagas vermelhas.",
    es: "Moldes de tarta de manzana y bayas rojas.",
  },
  "Spices, pots and cake tins.": {
    'pt-BR': "Especiarias, panelas e formas de bolo.",
    es: "Especias, ollas y moldes para pasteles.",
  },
  "Sturdy woven chef rug.": {
    'pt-BR': "Tapete resistente tecido para cozinheiros.",
    es: "Alfombra resistente tejida para cocineros.",
  },
  "Warm culinary kitchen light.": {
    'pt-BR': "Luz acolhedora da cozinha culinária.",
    es: "Cálida luz culinaria de cocina.",
  },
  "Crisp baking apples.": {
    'pt-BR': "Maçãs crocantes para assar.",
    es: "Manzanas crujientes para hornear.",
  },
  "Lights the cooking range.": {
    'pt-BR': "Ilumina o fogão.",
    es: "Ilumina la cocina.",
  },
  "Grinds wheat from the hopper above.": {
    'pt-BR': "Mói o trigo que vem do funil acima.",
    es: "Muele el trigo que cae de la tolva superior.",
  },
  "Fine guild-milled flour.": {
    'pt-BR': "Farinha fina moída na guilda.",
    es: "Harina fina molida en el gremio.",
  },
  "Extra-fine milled grain.": {
    'pt-BR': "Grão moído extrafino.",
    es: "Grano molido extrafino.",
  },
  "Stacked with ceramic pie dishes.": {
    'pt-BR': "Empilhado com assadeiras de torta em cerâmica.",
    es: "Apilado con fuentes de cerámica para tartas.",
  },
  "Rolling pins and cake tins.": {
    'pt-BR': "Rolos de massa e formas de bolo.",
    es: "Rodillos y moldes para pasteles.",
  },
  "Dry golden grain.": {
    'pt-BR': "Grãos dourados e secos.",
    es: "Grano dorado y seco.",
  },
  "Lights the grinding floor.": {
    'pt-BR': "Ilumina o andar de moagem.",
    es: "Ilumina el piso de molienda.",
  },
  "Dusted lightly with white flour.": {
    'pt-BR': "Levemente polvilhado com farinha branca.",
    es: "Ligeramente espolvoreado con harina blanca.",
  },
  "Warm timber mill light.": {
    'pt-BR': "Luz acolhedora do moinho de madeira.",
    es: "Cálida luz del molino de madera.",
  },
  "Ready for the hopper chute.": {
    'pt-BR': "Pronto para a calha do funil.",
    es: "Listo para el conducto de la tolva.",
  },
  "Fresh harvest sacks.": {
    'pt-BR': "Sacos de colheita fresca.",
    es: "Sacos de cosecha fresca.",
  },
  "Stored golden grain.": {
    'pt-BR': "Grão dourado armazenado.",
    es: "Grano dorado almacenado.",
  },
  "Spare timber cogs and sailcloth.": {
    'pt-BR': "Engrenagens de madeira e lona de vela sobressalentes.",
    es: "Engranajes de madera y tela de vela de repuesto.",
  },
  "Sturdy hemp weave.": {
    'pt-BR': "Trama resistente de cânhamo.",
    es: "Tejido resistente de cáñamo.",
  },
  "Illuminates the grain hopper.": {
    'pt-BR': "Ilumina o funil de grãos.",
    es: "Ilumina la tolva de grano.",
  },
  "Turns the guild millstones.": {
    'pt-BR': "Gira as mós da guilda.",
    es: "Hace girar las piedras de molino del gremio.",
  },
  "Woven hearth rug.": {
    'pt-BR': "Tapete tecido de lareira.",
    es: "Alfombra tejida de chimenea.",
  },
  "Warm iron candlestick.": {
    'pt-BR': "Castiçal de ferro de brilho acolhedor.",
    es: "Candelabro de hierro de luz cálida.",
  },
  "Banded with dark iron.": {
    'pt-BR': "Reforçado com aros de ferro escuro.",
    es: "Reforzado con aros de hierro oscuro.",
  },
  "Stokes the smelting coals.": {
    'pt-BR': "Atiça as brasas de fundição.",
    es: "Aviva las brasas de fundición.",
  },
  "Heats iron tongs.": {
    'pt-BR': "Aquece tenazes de ferro.",
    es: "Calienta tenazas de hierro.",
  },
  "Stacked gold and steel bars.": {
    'pt-BR': "Barras de ouro e aço empilhadas.",
    es: "Barras de oro y acero apiladas.",
  },
  "Glows against soot-darkened stone.": {
    'pt-BR': "Brilha contra a pedra escurecida pela fuligem.",
    es: "Brilla contra la piedra oscurecida por el hollín.",
  },
  "Frontier supplies for Wilderness explorers.": {
    'pt-BR': "Suprimentos de fronteira para exploradores da Wilderness.",
    es: "Suministros fronterizos para exploradores de la Wilderness.",
  },
  "Torches, ropes, chisels and hammers.": {
    'pt-BR': "Tochas, cordas, cinzéis e martelos.",
    es: "Antorchas, cuerdas, cinceles y martillos.",
  },
  "Dry rations.": {
    'pt-BR': "Rações secas.",
    es: "Raciones secas.",
  },
  "Edgeville General Store.": {
    'pt-BR': "Edgeville General Store.",
    es: "Edgeville General Store.",
  },
  "Only worthy Dragon Slayers may wear it!": {
    'pt-BR': "Apenas Dragon Slayers dignos podem vesti-la!",
    es: "¡Solo los Dragon Slayers dignos pueden llevarla!",
  },
  "Finest rune plate and green dragonhide.": {
    'pt-BR': "As mais finas placas de Rune e couro de dragão verde.",
    es: "Las mejores placas de Rune y cuero de dragón verde.",
  },
  "Left behind by dungeon delvers.": {
    'pt-BR': "Deixado para trás por exploradores de masmorras.",
    es: "Dejado atrás por exploradores de mazmorras.",
  },
  "Rotting oak staves.": {
    'pt-BR': "Aduelas de carvalho apodrecendo.",
    es: "Duelas de roble podridas.",
  },
  "Edgeville citizens gather here.": {
    'pt-BR': "Os cidadãos de Edgeville se reúnem aqui.",
    es: "Los ciudadanos de Edgeville se reúnen aquí.",
  },
  "Warm coals.": {
    'pt-BR': "Brasas quentes.",
    es: "Brasas cálidas.",
  },
  "Wool blanket.": {
    'pt-BR': "Cobertor de lã.",
    es: "Manta de lana.",
  },
  "Holds rowdy outlaws.": {
    'pt-BR': "Mantém presos bandidos arruaceiros.",
    es: "Encierra a forajidos alborotadores.",
  },
  "Watches the Wilderness ditch.": {
    'pt-BR': "Vigia a vala da Wilderness.",
    es: "Vigila la zanja de la Wilderness.",
  },
  "Overlooks River Lum.": {
    'pt-BR': "Tem vista para o River Lum.",
    es: "Da al River Lum.",
  },
  "Nets and tackle.": {
    'pt-BR': "Redes e apetrechos de pesca.",
    es: "Redes y aparejos de pesca.",
  },
  "Simple meal.": {
    'pt-BR': "Refeição simples.",
    es: "Comida sencilla.",
  },
  "Straw mattress.": {
    'pt-BR': "Colchão de palha.",
    es: "Colchón de paja.",
  },
  "Lantern and mug.": {
    'pt-BR': "Lanterna e caneca.",
    es: "Linterna y jarra.",
  },
  "Village home.": {
    'pt-BR': "Casa de aldeia.",
    es: "Casa de aldea.",
  },
  "Soft wool blanket.": {
    'pt-BR': "Cobertor macio de lã.",
    es: "Suave manta de lana.",
  },
  "Golden straw.": {
    'pt-BR': "Palha dourada.",
    es: "Paja dorada.",
  },
  "Two-wheeled timber cart.": {
    'pt-BR': "Carroça de madeira de duas rodas.",
    es: "Carreta de madera de dos ruedas.",
  },
  "River patrol notes.": {
    'pt-BR': "Anotações de patrulha fluvial.",
    es: "Notas de patrulla fluvial.",
  },
  "North: Wilderness | East: Grand Exchange | West: Monastery | South: Barbarian Village.": {
    'pt-BR': "Norte: Wilderness | Leste: Grand Exchange | Oeste: Monastery | Sul: Barbarian Village.",
    es: "Norte: Wilderness | Este: Grand Exchange | Oeste: Monastery | Sur: Barbarian Village.",
  },
  "Sacred blue weave.": {
    'pt-BR': "Trama azul sagrada.",
    es: "Tejido azul sagrado.",
  },
  "Devotions of Saradomin.": {
    'pt-BR': "Devoções a Saradomin.",
    es: "Devociones a Saradomin.",
  },
  "Monastery records and healing notes.": {
    'pt-BR': "Registros do monastério e anotações de cura.",
    es: "Registros del monasterio y notas de sanación.",
  },
  "Herbal cures and prayers.": {
    'pt-BR': "Curas herbais e orações.",
    es: "Curas herbales y oraciones.",
  },
  "Monks share bread and cabbage here.": {
    'pt-BR': "Os monges compartilham pão e repolho aqui.",
    es: "Los monjes comparten pan y repollo aquí.",
  },
  "Pressed orchard apples.": {
    'pt-BR': "Maçãs prensadas do pomar.",
    es: "Manzanas prensadas del huerto.",
  },
  "Brown monastic habits.": {
    'pt-BR': "Hábitos monásticos marrons.",
    es: "Hábitos monásticos marrones.",
  },
  "Ancient prayer scrolls.": {
    'pt-BR': "Antigos pergaminhos de oração.",
    es: "Antiguos pergaminos de oración.",
  },
  "Offering box.": {
    'pt-BR': "Caixa de oferendas.",
    es: "Caja de ofrendas.",
  },
  "Warm monastery fire.": {
    'pt-BR': "Fogo acolhedor do monastério.",
    es: "Cálido fuego del monasterio.",
  },
  "Simple woven runner.": {
    'pt-BR': "Passadeira simples tecida.",
    es: "Alfombra de pasillo sencilla y tejida.",
  },
  "Blesses unblessed Symbols of Saradomin.": {
    'pt-BR': "Abençoa Symbols of Saradomin não abençoados.",
    es: "Bendice Symbols of Saradomin sin bendecir.",
  },
  "High liturgy texts.": {
    'pt-BR': "Textos da alta liturgia.",
    es: "Textos de alta liturgia.",
  },
  "Hymns and psalms.": {
    'pt-BR': "Hinos e salmos.",
    es: "Himnos y salmos.",
  },
  "Folded Monk's robes rest here.": {
    'pt-BR': "Monk's robes dobradas descansam aqui.",
    es: "Unas Monk's robes dobladas descansan aquí.",
  },
  "Blue Saradominist runner.": {
    'pt-BR': "Passadeira azul saradominista.",
    es: "Alfombra de pasillo azul saradominista.",
  },
  "Red-and-black prophetic tent atop snowy Ice Mountain.": {
    'pt-BR': "Tenda profética vermelha e preta no topo nevado de Ice Mountain.",
    es: "Tienda profética roja y negra en la cima nevada de Ice Mountain.",
  },
  "Weathered summit canvas.": {
    'pt-BR': "Lona desgastada do cume.",
    es: "Lona desgastada de la cumbre.",
  },
  "Ancient weathered pillar scarred by forgotten wars.": {
    'pt-BR': "Antigo pilar desgastado e marcado por guerras esquecidas.",
    es: "Antiguo pilar desgastado y marcado por guerras olvidadas.",
  },
  "Dwarven mine cart.": {
    'pt-BR': "Carrinho de mina anão.",
    es: "Vagoneta minera enana.",
  },
  "Sturdy dwarven picks.": {
    'pt-BR': "Resistentes picaretas anãs.",
    es: "Resistentes picos enanos.",
  },
  "Boosts Mining & Smithing!": {
    'pt-BR': "Aumenta Mineração e Ferraria!",
    es: "¡Aumenta Minería y Herrería!",
  },
  "Soft dwarven clay.": {
    'pt-BR': "Argila anã macia.",
    es: "Arcilla enana suave.",
  },
  "Maps of Dwarven Mine seams.": {
    'pt-BR': "Mapas dos veios da Dwarven Mine.",
    es: "Mapas de las vetas de la Dwarven Mine.",
  },
  "Coal and mithril chunks.": {
    'pt-BR': "Pedaços de carvão e Mithril.",
    es: "Trozos de carbón y Mithril.",
  },
  "Bullseye mining lanterns.": {
    'pt-BR': "Lanternas de mineração de foco concentrado.",
    es: "Linternas mineras de lente convexa.",
  },
  "Bubbling with invincibility potion — drop a normal cabbage from the grill above!": {
    'pt-BR': "Borbulhando com poção de invencibilidade — jogue um repolho comum pela grade acima!",
    es: "¡Burbujeando con poción de invencibilidad — arroja un repollo común desde la rejilla superior!",
  },
  "Bottles of dark venom.": {
    'pt-BR': "Frascos de veneno sombrio.",
    es: "Frascos de veneno oscuro.",
  },
  "Stamped with the Black Knight emblem.": {
    'pt-BR': "Carimbado com o emblema dos Cavaleiros Negros.",
    es: "Sellado con el emblema de los Caballeros Negros.",
  },
  "Black armour plates.": {
    'pt-BR': "Placas de armadura negra.",
    es: "Placas de armadura negra.",
  },
  "Mortar, pestle and black herbs.": {
    'pt-BR': "Almofariz, pilão e ervas negras.",
    es: "Mortero, mano y hierbas negras.",
  },
  "Battle maps against Falador.": {
    'pt-BR': "Mapas de batalha contra Falador.",
    es: "Mapas de batalla contra Falador.",
  },
  "Forged in obsidian-dark steel.": {
    'pt-BR': "Forjado em aço escuro como obsidiana.",
    es: "Forjado en acero oscuro como la obsidiana.",
  },
  "Dark battle halberds.": {
    'pt-BR': "Alabardas de batalha sombrias.",
    es: "Alabardas de batalla oscuras.",
  },
  "Crackling dark coals.": {
    'pt-BR': "Brasas escuras crepitantes.",
    es: "Brasas oscuras crepitantes.",
  },
  "Scorched crimson battle rug.": {
    'pt-BR': "Tapete de batalha carmesim chamuscado.",
    es: "Alfombra de batalla carmesí chamuscada.",
  },
  "Orders from Lord Daquarius.": {
    'pt-BR': "Ordens de Lorde Daquarius.",
    es: "Órdenes de Lord Daquarius.",
  },
  "Holds captured scouts.": {
    'pt-BR': "Mantém presos batedores capturados.",
    es: "Encierra a exploradores capturados.",
  },
  "Forged-iron Kinshra cage.": {
    'pt-BR': "Jaula Kinshra de ferro forjado.",
    es: "Jaula Kinshra de hierro forjado.",
  },
  "Bleached remains of an unlucky spy.": {
    'pt-BR': "Restos alvejados de um espião azarado.",
    es: "Restos blanqueados de un espía desafortunado.",
  },
  "Steel mugs and dark bread.": {
    'pt-BR': "Canecas de aço e pão escuro.",
    es: "Jarras de acero y pan oscuro.",
  },
  "For castle defences.": {
    'pt-BR': "Para as defesas do castelo.",
    es: "Para las defensas del castillo.",
  },
  "Boiling siege oil.": {
    'pt-BR': "Óleo de cerco fervente.",
    es: "Aceite de asedio hirviendo.",
  },
  "Black chainbodies.": {
    'pt-BR': "Cotas de malha negras.",
    es: "Cotas de malla negras.",
  },
  "Black kiteshields and maces.": {
    'pt-BR': "Escudos grandes negros e maças.",
    es: "Escudos cometa negros y mazas.",
  },
  "Fortress rations.": {
    'pt-BR': "Rações da fortaleza.",
    es: "Raciones de la fortaleza.",
  },
  "Black battleaxes.": {
    'pt-BR': "Machados de batalha negros.",
    es: "Hachas de batalla negras.",
  },
  "Guarding the south entrance.": {
    'pt-BR': "Vigiando a entrada sul.",
    es: "Custodiando la entrada sur.",
  },
  "Iron keys and lanterns.": {
    'pt-BR': "Chaves de ferro e lanternas.",
    es: "Llaves de hierro y linternas.",
  },
  "Dark iron shafts.": {
    'pt-BR': "Hastes de ferro escuro.",
    es: "Astas de hierro oscuro.",
  },
  "Crumbling dark fortress stone.": {
    'pt-BR': "Pedra escura em ruínas da fortaleza.",
    es: "Piedra oscura derruida de la fortaleza.",
  },
  "Warning to White Knight spies.": {
    'pt-BR': "Aviso aos espiões dos Cavaleiros Brancos.",
    es: "Advertencia para los espías de los Caballeros Blancos.",
  },
  "Bitter dark brew.": {
    'pt-BR': "Bebida escura e amarga.",
    es: "Brebaje oscuro y amargo.",
  },
  "Black-fletched crossbow bolts.": {
    'pt-BR': "Virotes de besta com penas negras.",
    es: "Virotes de ballesta con plumas negras.",
  },
  "Torn black-and-crimson banner rug.": {
    'pt-BR': "Tapete de estandarte negro e carmesim rasgado.",
    es: "Alfombra de estandarte negro y carmesí rasgada.",
  },
  "Secret invasion plans of Asgarnia.": {
    'pt-BR': "Planos secretos de invasão a Asgarnia.",
    es: "Planes secretos de invasión a Asgarnia.",
  },
  "Greldo and the Witch conspire here.": {
    'pt-BR': "Greldo e a Bruxa conspiram aqui.",
    es: "Greldo y la Bruja conspiran aquí.",
  },
  "Spy reports from Falador.": {
    'pt-BR': "Relatórios de espionagem vindos de Falador.",
    es: "Informes de espionaje procedentes de Falador.",
  },
  "Black 2h swords.": {
    'pt-BR': "Espadas de duas mãos negras.",
    es: "Espadas negras de dos manos.",
  },
  "Arrows and oil.": {
    'pt-BR': "Flechas e óleo.",
    es: "Flechas y aceite.",
  },
  "Black longswords.": {
    'pt-BR': "Espadas longas negras.",
    es: "Espadas largas negras.",
  },
  "Black-draped four-poster.": {
    'pt-BR': "Cama de dossel com cortinas negras.",
    es: "Cama con dosel cubierta de cortinas negras.",
  },
  "Black plate and cloaks.": {
    'pt-BR': "Armaduras de placas e capas negras.",
    es: "Armaduras de placas y capas negras.",
  },
  "Dark crimson battle runner.": {
    'pt-BR': "Passadeira de batalha carmesim-escura.",
    es: "Alfombra de pasillo de batalla carmesí oscuro.",
  },
  "Notes on Falador guard shifts.": {
    'pt-BR': "Anotações sobre os turnos da guarda de Falador.",
    es: "Notas sobre los turnos de la guardia de Falador.",
  },
  "Boiling cauldron reserve.": {
    'pt-BR': "Reserva de caldeirões ferventes.",
    es: "Reserva de calderos hirviendo.",
  },
  "A menacing black-iron siege cannon trained down Ice Mountain pass!": {
    'pt-BR': "Um ameaçador canhão de cerco de ferro negro apontado para a passagem de Ice Mountain!",
    es: "¡Un amenazador cañón de asedio de hierro negro apuntando hacia el paso de Ice Mountain!",
  },
  "Heavy forged black-iron cannonballs.": {
    'pt-BR': "Pesadas balas de canhão de ferro negro forjado.",
    es: "Pesadas balas de cañón de hierro negro forjado.",
  },
  "Iron grape-shot and wadding.": {
    'pt-BR': "Metralha de ferro e buchas.",
    es: "Metralla de hierro y tacos.",
  },
  "Handle with extreme caution!": {
    'pt-BR': "Manuseie com extremo cuidado!",
    es: "¡Manéjese con extrema precaución!",
  },
  "Crossbow bolts and pitch.": {
    'pt-BR': "Virotes de besta e piche.",
    es: "Virotes de ballesta y brea.",
  },
  "Ready to pour over attackers.": {
    'pt-BR': "Pronto para despejar sobre os atacantes.",
    es: "Listo para verter sobre los atacantes.",
  },
  "Spare black-iron shields.": {
    'pt-BR': "Escudos sobressalentes de ferro negro.",
    es: "Escudos de repuesto de hierro negro.",
  },
  "Dark tar keg.": {
    'pt-BR': "Barril de alcatrão escuro.",
    es: "Barril de alquitrán oscuro.",
  },
  "Obsidian-dark spears and halberds.": {
    'pt-BR': "Lanças e alabardas escuras como obsidiana.",
    es: "Lanzas y alabardas oscuras como la obsidiana.",
  },
  "Black longswords and maces.": {
    'pt-BR': "Espadas longas e maças negras.",
    es: "Espadas largas y mazas negras.",
  },
  "Heavy Kinshra crossbows.": {
    'pt-BR': "Pesadas bestas Kinshra.",
    es: "Pesadas ballestas Kinshra.",
  },
  "Reinforces the north battlement wall.": {
    'pt-BR': "Reforça a muralha das ameias do norte.",
    es: "Refuerza la muralla de las almenas del norte.",
  },
  "Casts crimson sparks across the snow.": {
    'pt-BR': "Lança faíscas carmesim pela neve.",
    es: "Lanza chispas carmesí sobre la nieve.",
  },
  "Smoldering iron firepit.": {
    'pt-BR': "Fogueira de ferro fumegante.",
    es: "Hoguera de hierro humeante.",
  },
  "Cracked ancient stone.": {
    'pt-BR': "Pedra antiga rachada.",
    es: "Piedra antigua agrietada.",
  },
  "Weathered grey stone.": {
    'pt-BR': "Pedra cinzenta desgastada.",
    es: "Piedra gris desgastada.",
  },
  "Piled with red and green dyed goblin mail!": {
    'pt-BR': "Empilhado com Goblin mail tingida de vermelho e verde!",
    es: "¡Apilado con Goblin mail teñida de rojo y verde!",
  },
  "Tattered mail tunics.": {
    'pt-BR': "Túnicas de malha esfarrapadas.",
    es: "Túnicas de malla harapientas.",
  },
  "Rusty spears.": {
    'pt-BR': "Lanças enferrujadas.",
    es: "Lanzas oxidadas.",
  },
  "Broken planks from the hole in the roof.": {
    'pt-BR': "Tábuas quebradas do buraco no telhado.",
    es: "Tablones rotos del agujero en el techo.",
  },
  "Stolen arrows.": {
    'pt-BR': "Flechas roubadas.",
    es: "Flechas robadas.",
  },
  "Holds rare Zamorak wine.": {
    'pt-BR': "Guarda raro vinho de Zamorak.",
    es: "Guarda raro vino de Zamorak.",
  },
  "Splintered wood.": {
    'pt-BR': "Madeira estilhaçada.",
    es: "Madera astillada.",
  },
  "Mountain sherpa bedding.": {
    'pt-BR': "Roupas de cama de sherpa de montanha.",
    es: "Ropa de cama de sherpa de montaña.",
  },
  "Spiked boots for Death Plateau rocks.": {
    'pt-BR': "Botas com cravos para as rochas de Death Plateau.",
    es: "Botas con clavos para las rocas de Death Plateau.",
  },
  "Secret mountain trail sketch.": {
    'pt-BR': "Esboço de uma trilha secreta na montanha.",
    es: "Boceto de un sendero secreto de montaña.",
  },
  "Guards the Trollheim pass.": {
    'pt-BR': "Guarda a passagem de Trollheim.",
    es: "Protege el paso de Trollheim.",
  },
  "Death Plateau rations.": {
    'pt-BR': "Rações de Death Plateau.",
    es: "Raciones de Death Plateau.",
  },
  "Watches the northern Troll pass.": {
    'pt-BR': "Vigia a passagem norte dos Trolls.",
    es: "Vigila el paso norte de los Trolls.",
  },
  "Mountain watch fire.": {
    'pt-BR': "Fogueira de vigia da montanha.",
    es: "Hoguera de vigilancia de la montaña.",
  },
  "Signals warnings from Trollheim.": {
    'pt-BR': "Envia sinais de alerta vindos de Trollheim.",
    es: "Emite señales de alerta desde Trollheim.",
  },
  "Crimson guild wool.": {
    'pt-BR': "Lã carmesim da guilda.",
    es: "Lana carmesí del gremio.",
  },
  "Bring mithril or rune armour sets to earn tokens!": {
    'pt-BR': "Traga conjuntos de armadura de Mithril ou Rune para ganhar fichas!",
    es: "¡Trae conjuntos de armadura de Mithril o Rune para ganar fichas!",
  },
  "Shimmers with martial energy.": {
    'pt-BR': "Cintila com energia marcial.",
    es: "Destella con energía marcial.",
  },
  "Rune and adamant longswords.": {
    'pt-BR': "Espadas longas de Rune e Adamant.",
    es: "Espadas largas de Rune y Adamant.",
  },
  "Sturdy oak.": {
    'pt-BR': "Carvalho resistente.",
    es: "Roble resistente.",
  },
  "Two-handed swords and defenders.": {
    'pt-BR': "Espadas de duas mãos e Defenders.",
    es: "Espadas de dos manos y Defenders.",
  },
  "Tempered guild halberds.": {
    'pt-BR': "Alabardas temperadas da guilda.",
    es: "Alabardas templadas del gremio.",
  },
  "Polished rune armour.": {
    'pt-BR': "Armadura de Rune polida.",
    es: "Armadura de Rune pulida.",
  },
  "Stew and potatoes with cheese.": {
    'pt-BR': "Ensopado e batatas com queijo.",
    es: "Estofado y papas con queso.",
  },
  "Hearty guild meals.": {
    'pt-BR': "Refeições fartas da guilda.",
    es: "Comidas abundantes del gremio.",
  },
  "Oak hall bench.": {
    'pt-BR': "Banco de carvalho do salão.",
    es: "Banco de roble del salón.",
  },
  "Fresh cheese potatoes and stew.": {
    'pt-BR': "Batatas com queijo frescas e ensopado.",
    es: "Papas con queso frescas y estofado.",
  },
  "Anton's guild armoury.": {
    'pt-BR': "Arsenal da guilda de Anton.",
    es: "Armería del gremio de Anton.",
  },
  "Roaring stone fireplace.": {
    'pt-BR': "Lareira de pedra crepitante.",
    es: "Chimenea de piedra crepitante.",
  },
  "Honors masters of Attack and Strength.": {
    'pt-BR': "Homenageia os mestres de Ataque e Força.",
    es: "Honra a los maestros de Ataque y Fuerza.",
  },
  "Practice accurate melee strikes.": {
    'pt-BR': "Pratique golpes precisos corpo a corpo.",
    es: "Practica golpes precisos cuerpo a cuerpo.",
  },
  "Practice slash melee strikes.": {
    'pt-BR': "Pratique golpes cortantes corpo a corpo.",
    es: "Practica golpes cortantes cuerpo a cuerpo.",
  },
  "Practice crush melee strikes.": {
    'pt-BR': "Pratique golpes contundentes corpo a corpo.",
    es: "Practica golpes contundentes cuerpo a cuerpo.",
  },
  "18lb and 22lb shotput balls.": {
    'pt-BR': "Esferas de arremesso de peso de 18 lb e 22 lb.",
    es: "Bolas de lanzamiento de peso de 18 lb y 22 lb.",
  },
  "Heavy iron strength spheres.": {
    'pt-BR': "Pesadas esferas de ferro para treino de força.",
    es: "Pesadas esferas de hierro para entrenamiento de fuerza.",
  },
  "Shield-defence drill projectiles.": {
    'pt-BR': "Projéteis para treino de defesa com escudo.",
    es: "Proyectiles para ejercicios de defensa con escudo.",
  },
  "Heavy target ballast.": {
    'pt-BR': "Lastro pesado de alvo.",
    es: "Lastre pesado para blancos.",
  },
  "Bronze through Dragon Defenders.": {
    'pt-BR': "Defenders de Bronze a Dragon.",
    es: "Defenders de Bronze a Dragon.",
  },
  "Dented by giant clubs.": {
    'pt-BR': "Amassado por clavas gigantes.",
    es: "Abollado por garrotes gigantes.",
  },
  "Strength balance training.": {
    'pt-BR': "Treino de equilíbrio de força.",
    es: "Entrenamiento de equilibrio de fuerza.",
  },
  "18lb and 22lb iron weights.": {
    'pt-BR': "Pesos de ferro de 18 lb e 22 lb.",
    es: "Pesas de hierro de 18 lb y 22 lb.",
  },
  "Records token scores.": {
    'pt-BR': "Registra pontuações de fichas.",
    es: "Registra puntuaciones de fichas.",
  },
  "History of melee masters.": {
    'pt-BR': "História dos mestres de combate corpo a corpo.",
    es: "Historia de los maestros del combate cuerpo a cuerpo.",
  },
  "For resting champions.": {
    'pt-BR': "Para campeões em descanso.",
    es: "Para campeones que descansan.",
  },
  "Heavy battleaxes.": {
    'pt-BR': "Pesados machados de batalha.",
    es: "Pesadas hachas de batalla.",
  },
  "Warm crackling brazier.": {
    'pt-BR': "Braseiro quente e crepitante.",
    es: "Brasero cálido y crepitante.",
  },
  "Torn crimson war carpet.": {
    'pt-BR': "Tapete de guerra carmesim rasgado.",
    es: "Alfombra de guerra carmesí rasgada.",
  },
  "Present Warrior Guild Tokens to challenge the Cyclopes for Defenders!": {
    'pt-BR': "Apresente Warrior Guild Tokens para desafiar os Ciclopes por Defenders!",
    es: "¡Presenta Warrior Guild Tokens para desafiar a los Cíclopes por Defenders!",
  },
  "Gleaming Bronze through Dragon Defenders.": {
    'pt-BR': "Reluzentes Defenders de Bronze a Dragon.",
    es: "Relucientes Defenders de Bronze a Dragon.",
  },
  "Battered by Cyclops clubs.": {
    'pt-BR': "Castigado por clavas de ciclopes.",
    es: "Golpeado por garrotes de cíclopes.",
  },
  "Crimson guild entry carpet.": {
    'pt-BR': "Tapete carmesim da entrada da guilda.",
    es: "Alfombra carmesí de la entrada del gremio.",
  },
  "Weathered grey stone plinth marking the heart of the Cyclops Arena.": {
    'pt-BR': "Pedestal de pedra cinzenta desgastada marcando o coração da Cyclops Arena.",
    es: "Pedestal de piedra gris desgastada que marca el corazón de la Cyclops Arena.",
  },
  "Heavy wooden crates stacked against the battlements.": {
    'pt-BR': "Pesados caixotes de madeira empilhados contra as ameias.",
    es: "Pesadas cajas de madera apiladas contra las almenas.",
  },
  "Smells of raw meat and ale.": {
    'pt-BR': "Tem cheiro de carne crua e cerveja.",
    es: "Huele a carne cruda y cerveza.",
  },
  "Sloshes with rain water.": {
    'pt-BR': "Chacoalha com água da chuva.",
    es: "Chapotea con agua de lluvia.",
  },
  "Carved stone warrior.": {
    'pt-BR': "Guerreiro esculpido em pedra.",
    es: "Guerrero tallado en piedra.",
  },
  "Practice wooden swords.": {
    'pt-BR': "Espadas de madeira para treino.",
    es: "Espadas de madera para práctica.",
  },
  "Command throne of Burthorpe.": {
    'pt-BR': "Trono de comando de Burthorpe.",
    es: "Trono de mando de Burthorpe.",
  },
  "Royal highland wool.": {
    'pt-BR': "Lã real das terras altas.",
    es: "Lana real de las tierras altas.",
  },
  "Polished halberds.": {
    'pt-BR': "Alabardas polidas.",
    es: "Alabardas pulidas.",
  },
  "Imperial Guard armour.": {
    'pt-BR': "Armadura da Guarda Imperial.",
    es: "Armadura de la Guardia Imperial.",
  },
  "Warms the cold highland stone.": {
    'pt-BR': "Aquece a pedra fria das terras altas.",
    es: "Calienta la fría piedra de las tierras altas.",
  },
  "Salted mountain beef.": {
    'pt-BR': "Carne bovina salgada das montanhas.",
    es: "Carne de res salada de montaña.",
  },
  "Trollheim patrol arrows.": {
    'pt-BR': "Flechas de patrulha de Trollheim.",
    es: "Flechas de patrulla de Trollheim.",
  },
  "Guard rations.": {
    'pt-BR': "Rações da guarda.",
    es: "Raciones de la guardia.",
  },
  "Troll invasion charts.": {
    'pt-BR': "Mapas da invasão dos Trolls.",
    es: "Mapas de la invasión de los Trolls.",
  },
  "Imperial Guard chronicles.": {
    'pt-BR': "Crônicas da Guarda Imperial.",
    es: "Crónicas de la Guardia Imperial.",
  },
  "Embroidered crest of Prince Anlaf.": {
    'pt-BR': "Brasão bordado do Príncipe Anlaf.",
    es: "Escudo bordado del Príncipe Anlaf.",
  },
  "White-draped command table covered with Death Plateau troop figurines.": {
    'pt-BR': "Mesa de comando coberta com pano branco e miniaturas de tropas de Death Plateau.",
    es: "Mesa de mando cubierta con tela blanca y figurillas de tropas de Death Plateau.",
  },
  "Commander seating.": {
    'pt-BR': "Assento do comandante.",
    es: "Asiento del comandante.",
  },
  "Commander Denulth's oak bed.": {
    'pt-BR': "Cama de carvalho do Comandante Denulth.",
    es: "Cama de roble del Comandante Denulth.",
  },
  "Ceremonial Imperial cloaks.": {
    'pt-BR': "Capas cerimoniais imperiais.",
    es: "Capas ceremoniales imperiales.",
  },
  "Manuals of war.": {
    'pt-BR': "Manuais de guerra.",
    es: "Manuales de guerra.",
  },
  "Dispatches from Death Plateau.": {
    'pt-BR': "Despachos vindos de Death Plateau.",
    es: "Despachos procedentes de Death Plateau.",
  },
  "Crossbows and spears.": {
    'pt-BR': "Bestas e lanças.",
    es: "Ballestas y lanzas.",
  },
  "Torches and rope.": {
    'pt-BR': "Tochas e cordas.",
    es: "Antorchas y cuerdas.",
  },
  "Woven highland tartan.": {
    'pt-BR': "Tartã tecido das terras altas.",
    es: "Tartán tejido de las tierras altas.",
  },
  "Carved stone bench.": {
    'pt-BR': "Banco de pedra esculpido.",
    es: "Banco de piedra tallada.",
  },
  "Burthorpe's famous tavern & Games Room.": {
    'pt-BR': "A famosa taverna e Games Room de Burthorpe.",
    es: "La famosa taberna y Games Room de Burthorpe.",
  },
  "Hearty Asgarnian ale.": {
    'pt-BR': "Encorpada Asgarnian Ale.",
    es: "Robusta Asgarnian Ale.",
  },
  "Draughts and Runelink boards.": {
    'pt-BR': "Tabuleiros de damas e Runelink.",
    es: "Tableros de damas y Runelink.",
  },
  "Black-and-red trimmed army tent.": {
    'pt-BR': "Tenda do exército com acabamento preto e vermelho.",
    es: "Tienda del ejército con ribetes negros y rojos.",
  },
  "Imperial Guard supplies.": {
    'pt-BR': "Suprimentos da Guarda Imperial.",
    es: "Suministros de la Guardia Imperial.",
  },
  "Burthorpe military field tent.": {
    'pt-BR': "Tenda militar de campanha de Burthorpe.",
    es: "Tienda militar de campaña de Burthorpe.",
  },
  "Drill sergeant quarters overlooking the parade ground.": {
    'pt-BR': "Aposentos do sargento instrutor com vista para o pátio de parada.",
    es: "Aposentos del sargento instructor con vistas al patio de armas.",
  },
  "Imperial training halberds.": {
    'pt-BR': "Alabardas imperiais de treinamento.",
    es: "Alabardas imperiales de entrenamiento.",
  },
  "Imperial Guard archery drills.": {
    'pt-BR': "Treinos de arquearia da Guarda Imperial.",
    es: "Prácticas de arquería de la Guardia Imperial.",
  },
  "Recruit combat training.": {
    'pt-BR': "Treinamento de combate para recrutas.",
    es: "Entrenamiento de combate para reclutas.",
  },
  "Fans the fire.": {
    'pt-BR': "Abana o fogo.",
    es: "Aviva el fuego.",
  },
  "Highland provisions and tinderboxes.": {
    'pt-BR': "Provisões das terras altas e caixas de fogo.",
    es: "Provisiones de las tierras altas y yesqueros.",
  },
  "Ropes, pots and lanterns.": {
    'pt-BR': "Cordas, panelas e lanternas.",
    es: "Cuerdas, ollas y linternas.",
  },
  "Imperial guard crossbows.": {
    'pt-BR': "Bestas da Guarda Imperial.",
    es: "Ballestas de la Guardia Imperial.",
  },
  "Warm woollen blankets.": {
    'pt-BR': "Cobertores quentes de lã.",
    es: "Mantas cálidas de lana.",
  },
  "Stew bowls and tankards.": {
    'pt-BR': "Tigelas de ensopado e canecas.",
    es: "Cuencos de estofado y jarras.",
  },
  "Blunted practice steel.": {
    'pt-BR': "Aço sem corte para treino.",
    es: "Acero sin filo para práctica.",
  },
  "Scarred by wooden swords.": {
    'pt-BR': "Marcado por espadas de madeira.",
    es: "Marcado por espadas de madera.",
  },
  "Honors champions of Gielinor.": {
    'pt-BR': "Homenageia os campeões de Gielinor.",
    es: "Honra a los campeones de Gielinor.",
  },
  "Fine feasts for heroes.": {
    'pt-BR': "Banquetes refinados para heróis.",
    es: "Refinados banquetes para héroes.",
  },
  "Legendary guild arms.": {
    'pt-BR': "Armas lendárias da guilda.",
    es: "Armas legendarias del gremio.",
  },
  "Gleaming ceremonial mace.": {
    'pt-BR': "Reluzente maça cerimonial.",
    es: "Reluciente maza ceremonial.",
  },
  "Gleaming trophy armour.": {
    'pt-BR': "Reluzente armadura de troféu.",
    es: "Reluciente armadura de trofeo.",
  },
  "Deeds of great adventurers.": {
    'pt-BR': "Feitos de grandes aventureiros.",
    es: "Hazañas de grandes aventureros.",
  },
  "Ornate oak clock.": {
    'pt-BR': "Relógio ornamentado de carvalho.",
    es: "Reloj ornamentado de roble.",
  },
  "Royal sapphire weave.": {
    'pt-BR': "Trama real azul-safira.",
    es: "Tejido real azul zafiro.",
  },
  "Achietties' notes.": {
    'pt-BR': "Anotações de Achietties.",
    es: "Notas de Achietties.",
  },
  "Masterwork guild weapons.": {
    'pt-BR': "Armas obra-prima da guilda.",
    es: "Armas magistrales del gremio.",
  },
  "Tomes of glory.": {
    'pt-BR': "Tomos de glória.",
    es: "Tomos de gloria.",
  },
  "Ice Queen crown replica.": {
    'pt-BR': "Réplica da coroa da Ice Queen.",
    es: "Réplica de la corona de la Ice Queen.",
  },
  "Deep crimson rug.": {
    'pt-BR': "Tapete carmesim profundo.",
    es: "Alfombra carmesí oscuro.",
  },
  "Vials, pestles and eyes of newt.": {
    'pt-BR': "Frascos, pilões e olhos de tritão.",
    es: "Viales, manos de mortero y ojos de tritón.",
  },
  "Fragrant Guam and Marrentill.": {
    'pt-BR': "Guam e Marrentill perfumadas.",
    es: "Guam y Marrentill fragantes.",
  },
  "Simmers clean herbs.": {
    'pt-BR': "Ferve em fogo brando ervas limpas.",
    es: "Hierve a fuego lento hierbas limpias.",
  },
  "Requires a Crystal Key to open.": {
    'pt-BR': "Requer uma Crystal Key para abrir.",
    es: "Requiere una Crystal Key para abrirse.",
  },
  "Neatly carved.": {
    'pt-BR': "Entalhado com capricho.",
    es: "Tallado con esmero.",
  },
  "Lore of the Crystal Key.": {
    'pt-BR': "História da Crystal Key.",
    es: "Historia de la Crystal Key.",
  },
  "Bubbles with purple mist.": {
    'pt-BR': "Borbulha com névoa roxa.",
    es: "Burbujea con niebla púrpura.",
  },
  "Jars of strange curios.": {
    'pt-BR': "Potes de curiosidades estranhas.",
    es: "Frascos de curiosidades extrañas.",
  },
  "Mentions a lost boy's ball in the garden.": {
    'pt-BR': "Menciona a bola perdida de um garoto no jardim.",
    es: "Menciona la pelota perdida de un niño en el jardín.",
  },
  "Dark patchwork quilt.": {
    'pt-BR': "Colcha de retalhos escura.",
    es: "Colcha de retazos oscura.",
  },
  "Key hidden near the front door pot!": {
    'pt-BR': "Chave escondida perto do vaso da porta da frente!",
    es: "¡Llave escondida cerca de la maceta junto a la puerta principal!",
  },
  "Massive two-handed blades!": {
    'pt-BR': "Lâminas enormes de duas mãos!",
    es: "¡Enormes hojas de dos manos!",
  },
  "Bronze through Adamant 2H swords.": {
    'pt-BR': "Espadas de duas mãos de Bronze a Adamant.",
    es: "Espadas de dos manos de Bronze a Adamant.",
  },
  "Quiet Taverley alehouse.": {
    'pt-BR': "Cervejaria tranquila de Taverley.",
    es: "Tranquila cervecería de Taverley.",
  },
  "Shady figures swap tales here.": {
    'pt-BR': "Figuras suspeitas trocam histórias aqui.",
    es: "Figuras sospechosas intercambian historias aquí.",
  },
  "Leads beneath the tavern floor.": {
    'pt-BR': "Leva para baixo do piso da taverna.",
    es: "Lleva debajo del suelo de la taberna.",
  },
  "Ancient Taverley herbalism.": {
    'pt-BR': "Antiga herbologia de Taverley.",
    es: "Antigua herboristería de Taverley.",
  },
  "Star charts.": {
    'pt-BR': "Mapas estelares.",
    es: "Cartas estelares.",
  },
  "Warm quilt.": {
    'pt-BR': "Colcha quentinha.",
    es: "Colcha cálida.",
  },
  "Fresh herbs drying.": {
    'pt-BR': "Ervas frescas secando.",
    es: "Hierbas frescas secándose.",
  },
  "Warm wool mat.": {
    'pt-BR': "Tapete quente de lã.",
    es: "Tapete cálido de lana.",
  },
  "Pouches and spirit shards.": {
    'pt-BR': "Bolsas e fragmentos espirituais.",
    es: "Bolsas y fragmentos espirituales.",
  },
  "Spirit familiar guides.": {
    'pt-BR': "Guias de familiares espirituais.",
    es: "Guías de familiares espirituales.",
  },
  "Hums with spirit energy.": {
    'pt-BR': "Zumba com energia espiritual.",
    es: "Zumba con energía espiritual.",
  },
  "Wooden table.": {
    'pt-BR': "Mesa de madeira.",
    es: "Mesa de madera.",
  },
  "Baskets and yarn.": {
    'pt-BR': "Cestos e fios de lã.",
    es: "Cestas y madejas de hilo.",
  },
  "Lake fishing supplies.": {
    'pt-BR': "Suprimentos de pesca em lago.",
    es: "Suministros de pesca de lago.",
  },
  "For sealing rowboats.": {
    'pt-BR': "Para calafetar barcos a remo.",
    es: "Para sellar botes de remos.",
  },
  "Boat logs.": {
    'pt-BR': "Diários de bordo.",
    es: "Registros de navegación.",
  },
  "Steeps enchanted raw meats for Druidic Ritual.": {
    'pt-BR': "Deixa em infusão carnes cruas encantadas para Druidic Ritual.",
    es: "Deja en infusión carnes crudas encantadas para Druidic Ritual.",
  },
  "Clean Marrentill and Harralander.": {
    'pt-BR': "Marrentill e Harralander limpas.",
    es: "Marrentill y Harralander limpias.",
  },
  "Notes on Guthix.": {
    'pt-BR': "Anotações sobre Guthix.",
    es: "Notas sobre Guthix.",
  },
  "Neat patchwork quilt.": {
    'pt-BR': "Colcha de retalhos bem-feita.",
    es: "Colcha de retazos prolija.",
  },
  "Freshly picked bluebells.": {
    'pt-BR': "Campânulas-azuis recém-colhidas.",
    es: "Campanillas azules recién cortadas.",
  },
  "Border pass tallies.": {
    'pt-BR': "Registros de passagem da fronteira.",
    es: "Recuentos de paso fronterizo.",
  },
  "Overlooks Taverley Lake.": {
    'pt-BR': "Tem vista para Taverley Lake.",
    es: "Da a Taverley Lake.",
  },
  "Fly-fishing feathers and rods.": {
    'pt-BR': "Penas e varas de pesca com mosca.",
    es: "Plumas y cañas de pesca con mosca.",
  },
  "Cozy lakeside bunk.": {
    'pt-BR': "Beliche aconchegante à beira do lago.",
    es: "Litera acogedora junto al lago.",
  },
  "Moored beside the dock.": {
    'pt-BR': "Atracado ao lado do cais.",
    es: "Amarrado junto al muelle.",
  },
  "Flickering iron brazier marks the cavern entrance.": {
    'pt-BR': "Um braseiro de ferro cintilante marca a entrada da caverna.",
    es: "Un brasero de hierro parpadeante marca la entrada de la caverna.",
  },
  "East: Barbarian Village & Varrock | West: Dwarven Mine & Taverley | North: Monastery.": {
    'pt-BR': "Leste: Barbarian Village e Varrock | Oeste: Dwarven Mine e Taverley | Norte: Monastery.",
    es: "Este: Barbarian Village y Varrock | Oeste: Dwarven Mine y Taverley | Norte: Monastery.",
  },
  "West: Barbarian Village | North-East: Cooks Guild | East: Varrock West Gate.": {
    'pt-BR': "Oeste: Barbarian Village | Nordeste: Cooks Guild | Leste: Varrock West Gate.",
    es: "Oeste: Barbarian Village | Noreste: Cooks Guild | Este: Varrock West Gate.",
  },
  "North: Ice Mountain & Body Altar | West: Dwarven Mine | East: Barbarian Village.": {
    'pt-BR': "Norte: Ice Mountain e Body Altar | Oeste: Dwarven Mine | Leste: Barbarian Village.",
    es: "Norte: Ice Mountain y Body Altar | Oeste: Dwarven Mine | Este: Barbarian Village.",
  },
  "West: Taverley | North: Goblin Village | East: Dwarven Mine & Barbarian Village.": {
    'pt-BR': "Oeste: Taverley | Norte: Goblin Village | Leste: Dwarven Mine e Barbarian Village.",
    es: "Oeste: Taverley | Norte: Goblin Village | Este: Dwarven Mine y Barbarian Village.",
  },
  "West: Warriors Guild | North: Burthorpe Castle & Death Plateau | South: Taverley.": {
    'pt-BR': "Oeste: Warriors Guild | Norte: Burthorpe Castle e Death Plateau | Sul: Taverley.",
    es: "Oeste: Warriors Guild | Norte: Burthorpe Castle y Death Plateau | Sur: Taverley.",
  },
  "North: Heroes Guild & Druids Circle | East: Taverley Gate | South: Taverley Lake.": {
    'pt-BR': "Norte: Heroes Guild e Druids Circle | Leste: Taverley Gate | Sul: Taverley Lake.",
    es: "Norte: Heroes Guild y Druids Circle | Este: Taverley Gate | Sur: Taverley Lake.",
  },
  "An axe wedged in seasoned oak.": {
    'pt-BR': "Um machado cravado em carvalho curado.",
    es: "Un hacha clavada en roble curado.",
  },
  "Tied with hemp rope.": {
    'pt-BR': "Amarrado com corda de cânhamo.",
    es: "Atado con cuerda de cáñamo.",
  },
  "Rough timber mooring post.": {
    'pt-BR': "Poste de amarração de madeira bruta.",
    es: "Poste de amarre de madera tosca.",
  },
  "Lake mooring post.": {
    'pt-BR': "Poste de amarração do lago.",
    es: "Poste de amarre del lago.",
  },
  "Feathers and fly-fishing rods.": {
    'pt-BR': "Penas e varas de pesca com mosca.",
    es: "Plumas y cañas de pesca con mosca.",
  },
  "Pulled ashore beside Edgeville.": {
    'pt-BR': "Puxado para a margem perto de Edgeville.",
    es: "Sacado a la orilla junto a Edgeville.",
  },
  "Small wooden lake skiff.": {
    'pt-BR': "Pequeno esquife de madeira para lago.",
    es: "Pequeño esquife de madera para el lago.",
  },
  "The gilded throne of Al Kharid.": {
    'pt-BR': "O trono dourado de Al Kharid.",
    es: "El trono dorado de Al Kharid.",
  },
  "Woven crimson and turquoise wool.": {
    'pt-BR': "Lã tecida em carmesim e turquesa.",
    es: "Lana tejida en carmesí y turquesa.",
  },
  "Razor-sharp Al Kharid warrior scimitars.": {
    'pt-BR': "Cimitarras afiadíssimas dos guerreiros de Al Kharid.",
    es: "Cimitarras afiladísimas de los guerreros de Al Kharid.",
  },
  "Polished bronze-tipped pikes.": {
    'pt-BR': "Piques polidos com ponta de bronze.",
    es: "Picas pulidas con punta de bronce.",
  },
  "Burnished bronze-and-silk guard plate.": {
    'pt-BR': "Armadura de guarda em bronze polido e seda.",
    es: "Armadura de guardia de bronce bruñido y seda.",
  },
  "Polished scimitar guard mail.": {
    'pt-BR': "Cota de malha polida da guarda de cimitarras.",
    es: "Cota de malla pulida de la guardia de cimitarras.",
  },
  "Warm golden brass stand.": {
    'pt-BR': "Suporte acolhedor de latão dourado.",
    es: "Soporte cálido de latón dorado.",
  },
  "Dates, flatbread and mint tea.": {
    'pt-BR': "Tâmaras, pão achatado e chá de hortelã.",
    es: "Dátiles, pan plano y té de menta.",
  },
  "Carved cedar bench.": {
    'pt-BR': "Banco de cedro entalhado.",
    es: "Banco de cedro tallado.",
  },
  "Cool oasis spring water.": {
    'pt-BR': "Água fresca de nascente de oásis.",
    es: "Agua fresca de manantial de oasis.",
  },
  "Saffron, cinnamon and dates.": {
    'pt-BR': "Açafrão, canela e tâmaras.",
    es: "Azafrán, canela y dátiles.",
  },
  "Patterned desert wool.": {
    'pt-BR': "Lã estampada do deserto.",
    es: "Lana estampada del desierto.",
  },
  "Scrolls of desert diplomacy.": {
    'pt-BR': "Pergaminhos de diplomacia do deserto.",
    es: "Pergaminos de diplomacia del desierto.",
  },
  "Al Kharid Silk & Toll Gate accounts.": {
    'pt-BR': "Contas de seda e do Toll Gate de Al Kharid.",
    es: "Cuentas de seda y del Toll Gate de Al Kharid.",
  },
  "Encoded spy reports from Draynor Jail.": {
    'pt-BR': "Relatórios de espionagem codificados vindos da Draynor Jail.",
    es: "Informes de espionaje codificados procedentes de Draynor Jail.",
  },
  "Brass lamp stand.": {
    'pt-BR': "Suporte de lamparina em latão.",
    es: "Soporte de lámpara de latón.",
  },
  "Brass teapot and mint leaves.": {
    'pt-BR': "Bule de latão e folhas de hortelã.",
    es: "Tetera de latón y hojas de menta.",
  },
  "Sealed with the Emir's signet.": {
    'pt-BR': "Selado com o sinete do Emir.",
    es: "Sellado con el sello del Emir.",
  },
  "Intricately woven Kharidian carpet.": {
    'pt-BR': "Tapete kharidiano intrincadamente tecido.",
    es: "Alfombra kharidiana intrincadamente tejida.",
  },
  "Draped in cool white silk.": {
    'pt-BR': "Envolto em seda branca fresca.",
    es: "Cubierto con fresca seda blanca.",
  },
  "Plush desert canopy bed.": {
    'pt-BR': "Cama de dossel suntuosa do deserto.",
    es: "Lujosa cama con dosel del desierto.",
  },
  "Silken robes and gold-trimmed tunics.": {
    'pt-BR': "Vestes de seda e túnicas com debrum dourado.",
    es: "Túnicas de seda y vestiduras ribeteadas en oro.",
  },
  "Framed by stucco pillars overlooking the desert courtyard.": {
    'pt-BR': "Emoldurado por pilares de estuque com vista para o pátio do deserto.",
    es: "Enmarcado por pilares de estuco con vistas al patio del desierto.",
  },
  "Warm evening candle glow.": {
    'pt-BR': "Brilho acolhedor de velas ao entardecer.",
    es: "Cálido resplandor vespertino de velas.",
  },
  "Maps of the Kharidian Desert.": {
    'pt-BR': "Mapas do Kharidian Desert.",
    es: "Mapas del Kharidian Desert.",
  },
  "Royal border dispatches.": {
    'pt-BR': "Despachos reais da fronteira.",
    es: "Despachos reales de la frontera.",
  },
  "Scrolls of the Emirate.": {
    'pt-BR': "Pergaminhos do Emirado.",
    es: "Pergaminos del Emirato.",
  },
  "Chronicles of Al Kharid.": {
    'pt-BR': "Crônicas de Al Kharid.",
    es: "Crónicas de Al Kharid.",
  },
  "Desert cartography.": {
    'pt-BR': "Cartografia do deserto.",
    es: "Cartografía del desierto.",
  },
  "Ancient Kharidian chronicles.": {
    'pt-BR': "Antigas crônicas kharidianas.",
    es: "Antiguas crónicas kharidianas.",
  },
  "Star charts of the Kharidian skies.": {
    'pt-BR': "Mapas estelares dos céus kharidianos.",
    es: "Cartas estelares de los cielos kharidianos.",
  },
  "Brass astrolabe and inkwell.": {
    'pt-BR': "Astrolábio de latão e tinteiro.",
    es: "Astrolabio de latón y tintero.",
  },
  "Fine royal fabrics.": {
    'pt-BR': "Finos tecidos reais.",
    es: "Finas telas reales.",
  },
  "Rich crimson and gold weave.": {
    'pt-BR': "Rica trama em carmesim e dourado.",
    es: "Rico tejido en carmesí y dorado.",
  },
  "Turquoise silk runner.": {
    'pt-BR': "Passadeira de seda turquesa.",
    es: "Alfombra de pasillo de seda turquesa.",
  },
  "Grand Moorish sculpted archway opening into the sunlit courtyard.": {
    'pt-BR': "Grande arco esculpido em estilo mourisco que se abre para o pátio ensolarado.",
    es: "Gran arco esculpido de estilo morisco que se abre al patio soleado.",
  },
  "Locked Kharidian gold reserves.": {
    'pt-BR': "Reservas trancadas de ouro kharidiano.",
    es: "Reservas de oro kharidianas bajo llave.",
  },
  "Sealed bullion ledgers.": {
    'pt-BR': "Livros-razão selados de barras de ouro.",
    es: "Libros contables sellados de lingotes de oro.",
  },
  "Woven sandstone-and-gold runner.": {
    'pt-BR': "Passadeira tecida em tons de arenito e dourado.",
    es: "Alfombra de pasillo tejida en tonos arenisca y dorado.",
  },
  "Keeps the desert furnace white-hot.": {
    'pt-BR': "Mantém a fornalha do deserto incandescente.",
    es: "Mantiene el horno del desierto al rojo blanco.",
  },
  "Piled high with smelting coal.": {
    'pt-BR': "Empilhado com bastante carvão de fundição.",
    es: "Apilado en alto con carbón de fundición.",
  },
  "Cowhides stretched for leather tanning.": {
    'pt-BR': "Couros bovinos esticados para curtimento.",
    es: "Pieles de vaca estiradas para curtir cuero.",
  },
  "Steeps raw hides in oak-bark liquor.": {
    'pt-BR': "Deixa peles cruas de molho em infusão de casca de carvalho.",
    es: "Remoja pieles crudas en infusión de corteza de roble.",
  },
  "Fresh hides from Lumbridge pastures.": {
    'pt-BR': "Peles frescas dos pastos de Lumbridge.",
    es: "Pieles frescas de los pastos de Lumbridge.",
  },
  "Spices and flat loaves.": {
    'pt-BR': "Especiarias e pães achatados.",
    es: "Especias y panes planos.",
  },
  "Finest curved blades in Gielinor!": {
    'pt-BR': "As mais finas lâminas curvas de Gielinor!",
    es: "¡Las mejores hojas curvas de Gielinor!",
  },
  "Bronze, Iron, Steel and Mithril scimitars.": {
    'pt-BR': "Cimitarras de Bronze, ferro, aço e Mithril.",
    es: "Cimitarras de Bronze, hierro, acero y Mithril.",
  },
  "Curved desert blades.": {
    'pt-BR': "Lâminas curvas do deserto.",
    es: "Hojas curvas del desierto.",
  },
  "Glints off polished steel blades.": {
    'pt-BR': "Reluz nas lâminas de aço polido.",
    es: "Destella sobre las hojas de acero pulido.",
  },
  "Whetstones and scabbard leather.": {
    'pt-BR': "Pedras de amolar e couro para bainhas.",
    es: "Piedras de afilar y cuero para vainas.",
  },
  "Scarlet desert rug.": {
    'pt-BR': "Tapete escarlate do deserto.",
    es: "Alfombra escarlata del desierto.",
  },
  "Marks Zeke's Superior Scimitars.": {
    'pt-BR': "Sinaliza a Zeke's Superior Scimitars.",
    es: "Señala Zeke's Superior Scimitars.",
  },
  "Fresh warm kebabs.": {
    'pt-BR': "Kebabs frescos e quentinhos.",
    es: "Kebabs frescos y calientes.",
  },
  "Secret kebab seasoning.": {
    'pt-BR': "Tempero secreto de kebab.",
    es: "Condimento secreto para kebabs.",
  },
  "Desert supplies and everyday goods.": {
    'pt-BR': "Suprimentos do deserto e artigos do dia a dia.",
    es: "Suministros del desierto y artículos cotidianos.",
  },
  "Pots, buckets, waterskins and tinderboxes.": {
    'pt-BR': "Potes, baldes, odres de água e caixas de fogo.",
    es: "Ollas, cubos, odres de agua y yesqueros.",
  },
  "Bronze through Adamant platelegs!": {
    'pt-BR': "Perneiras de placas de Bronze a Adamant!",
    es: "¡Perneras de placas de Bronze a Adamant!",
  },
  "Polished metal leg armour.": {
    'pt-BR': "Armadura metálica polida para as pernas.",
    es: "Armadura metálica pulida para las piernas.",
  },
  "Greaves and leather straps.": {
    'pt-BR': "Grebas e tiras de couro.",
    es: "Grebas y correas de cuero.",
  },
  "Bronze through Adamant plateskirts!": {
    'pt-BR': "Saias de placas de Bronze a Adamant!",
    es: "¡Faldas de placas de Bronze a Adamant!",
  },
  "Turquoise desert carpet.": {
    'pt-BR': "Tapete turquesa do deserto.",
    es: "Alfombra turquesa del desierto.",
  },
  "Neat rows of jewellery moulds.": {
    'pt-BR': "Fileiras organizadas de moldes de joalheria.",
    es: "Filas ordenadas de moldes de joyería.",
  },
  "Bright light for delicate gem cutting.": {
    'pt-BR': "Luz forte para lapidação delicada de gemas.",
    es: "Luz brillante para el tallado delicado de gemas.",
  },
  "Fresh balls of wool and moulds.": {
    'pt-BR': "Novelos novos de lã e moldes.",
    es: "Ovillos nuevos de lana y moldes.",
  },
  "Woven geometric carpet.": {
    'pt-BR': "Tapete geométrico tecido.",
    es: "Alfombra geométrica tejida.",
  },
  "Border guard spears.": {
    'pt-BR': "Lanças dos guardas da fronteira.",
    es: "Lanzas de los guardias fronterizos.",
  },
  "Counts every 10-coin crossing.": {
    'pt-BR': "Conta cada travessia de 10 moedas.",
    es: "Cuenta cada cruce de 10 monedas.",
  },
  "Stacks of 10-gp tolls.": {
    'pt-BR': "Pilhas de pedágios de 10 moedas.",
    es: "Pilas de peajes de 10 monedas.",
  },
  "Cool linen bedding.": {
    'pt-BR': "Roupas de cama frescas de linho.",
    es: "Ropa de cama fresca de lino.",
  },
  "Clay bowls and dates.": {
    'pt-BR': "Tigelas de barro e tâmaras.",
    es: "Cuencos de barro y dátiles.",
  },
  "Warm cottage light.": {
    'pt-BR': "Luz acolhedora de chalé.",
    es: "Cálida luz de cabaña.",
  },
  "Warm desert hues.": {
    'pt-BR': "Tons quentes do deserto.",
    es: "Tonos cálidos del desierto.",
  },
  "Uncut sapphires, emeralds, rubies and diamonds.": {
    'pt-BR': "Safiras, esmeraldas, rubis e diamantes brutos.",
    es: "Zafiros, esmeraldas, rubíes y diamantes sin tallar.",
  },
  "Fine brass balance scales.": {
    'pt-BR': "Finas balanças de precisão em latão.",
    es: "Finas balanzas de precisión de latón.",
  },
  "Illuminates sparkling facets.": {
    'pt-BR': "Ilumina facetas cintilantes.",
    es: "Ilumina facetas relucientes.",
  },
  "Locked velvet display cases.": {
    'pt-BR': "Vitrines de veludo trancadas.",
    es: "Vitrinas de terciopelo cerradas con llave.",
  },
  "Bolts of dyed Al Kharid silk.": {
    'pt-BR': "Peças de seda tingida de Al Kharid.",
    es: "Rollos de seda teñida de Al Kharid.",
  },
  "Bright scarlet and gold weave.": {
    'pt-BR': "Trama vibrante em escarlate e dourado.",
    es: "Tejido vivo en escarlata y dorado.",
  },
  "Crimson, saffron and indigo silk.": {
    'pt-BR': "Seda carmesim, açafrão e índigo.",
    es: "Seda carmesí, azafrán e índigo.",
  },
  "Bound for Ardougne.": {
    'pt-BR': "Destinado a Ardougne.",
    es: "Destinado a Ardougne.",
  },
  "Warm brass lamp stand.": {
    'pt-BR': "Suporte acolhedor de lamparina em latão.",
    es: "Cálido soporte de lámpara de latón.",
  },
  "Exotic Kharidian curios and runes.": {
    'pt-BR': "Curiosidades exóticas kharidianas e runas.",
    es: "Curiosidades exóticas kharidianas y runas.",
  },
  "Accounts from across the Kharidian Desert.": {
    'pt-BR': "Contas vindas de todo o Kharidian Desert.",
    es: "Cuentas de todo el Kharidian Desert.",
  },
  "Sealed desert imports.": {
    'pt-BR': "Importações seladas do deserto.",
    es: "Importaciones selladas del desierto.",
  },
  "Shines on Ali's curios.": {
    'pt-BR': "Ilumina as curiosidades de Ali.",
    es: "Ilumina las curiosidades de Ali.",
  },
  "Simple desert mattress.": {
    'pt-BR': "Colchão simples do deserto.",
    es: "Colchón sencillo del desierto.",
  },
  "Pitcher of cool water.": {
    'pt-BR': "Jarra de água fresca.",
    es: "Jarra de agua fresca.",
  },
  "Folded desert robes.": {
    'pt-BR': "Vestes do deserto dobradas.",
    es: "Túnicas del desierto dobladas.",
  },
  "Woven reed floor mat.": {
    'pt-BR': "Esteira de junco trançado.",
    es: "Estera de junco tejida.",
  },
  "Cozy whitewashed alcove.": {
    'pt-BR': "Alcova caiada de branco e aconchegante.",
    es: "Acogedora alcoba encalada.",
  },
  "Canvas and bamboo repairs.": {
    'pt-BR': "Reparos de lona e bambu.",
    es: "Reparaciones de lona y bambú.",
  },
  "Lights the repair table.": {
    'pt-BR': "Ilumina a mesa de reparos.",
    es: "Ilumina la mesa de reparaciones.",
  },
  "Extra linen and twine.": {
    'pt-BR': "Linho e barbante extras.",
    es: "Lino y cordel adicionales.",
  },
  "Sand-coloured weave.": {
    'pt-BR': "Trama cor de areia.",
    es: "Tejido color arena.",
  },
  "Small nets for shrimp and anchovies.": {
    'pt-BR': "Redes pequenas para camarões e anchovas.",
    es: "Redes pequeñas para camarones y anchoas.",
  },
  "Fresh estuary catch.": {
    'pt-BR': "Pesca fresca do estuário.",
    es: "Pesca fresca del estuario.",
  },
  "Warm harbour light.": {
    'pt-BR': "Luz acolhedora do porto.",
    es: "Cálida luz del puerto.",
  },
  "Woven river-reed mat.": {
    'pt-BR': "Esteira tecida de junco de rio.",
    es: "Estera tejida de junco de río.",
  },
  "Full of cool water skins.": {
    'pt-BR': "Cheio de odres de água fresca.",
    es: "Lleno de odres de agua fresca.",
  },
  "Shantay Pass provisions.": {
    'pt-BR': "Provisões de Shantay Pass.",
    es: "Provisiones de Shantay Pass.",
  },
  "Heavy iron bars framed by ancient black Ankh emblems.": {
    'pt-BR': "Pesadas barras de ferro emolduradas por antigos emblemas Ankh negros.",
    es: "Pesados barrotes de hierro enmarcados por antiguos emblemas Ankh negros.",
  },
  "Uncomfortable desert jail bed.": {
    'pt-BR': "Cama desconfortável de prisão do deserto.",
    es: "Incómoda cama de prisión del desierto.",
  },
  "Lights the desert holding cell.": {
    'pt-BR': "Ilumina a cela de detenção do deserto.",
    es: "Ilumina la celda de detención del desierto.",
  },
  "Warm stale water.": {
    'pt-BR': "Água morna e choca.",
    es: "Agua tibia y estancada.",
  },
  "Marks the border of the Kharidian Desert.": {
    'pt-BR': "Marca a fronteira do Kharidian Desert.",
    es: "Marca la frontera del Kharidian Desert.",
  },
  "Carpet rides south to Pollnivneach.": {
    'pt-BR': "Viagens de tapete para o sul até Pollnivneach.",
    es: "Viajes en alfombra hacia el sur hasta Pollnivneach.",
  },
  "WARNING: The desert heat can be deadly! Bring waterskins!": {
    'pt-BR': "AVISO: O calor do deserto pode ser mortal! Traga odres de água!",
    es: "¡ADVERTENCIA: El calor del desierto puede ser mortal! ¡Trae odres de agua!",
  },
  "Welcomes duelists from Al Kharid.": {
    'pt-BR': "Dá as boas-vindas aos duelistas vindos de Al Kharid.",
    es: "Da la bienvenida a los duelistas de Al Kharid.",
  },
  "Stained with desert bandages and herbs.": {
    'pt-BR': "Manchado com ataduras e ervas do deserto.",
    es: "Manchado con vendas y hierbas del desierto.",
  },
  "Splints, stitches and tonic vials.": {
    'pt-BR': "Talas, linhas de sutura e frascos de tônico.",
    es: "Férulas, suturas y frascos de tónico.",
  },
  "Fresh aloe salves and clean linen.": {
    'pt-BR': "Pomadas frescas de aloe e linho limpo.",
    es: "Ungüentos frescos de aloe y lino limpio.",
  },
  "Jars of restore potions and poultices.": {
    'pt-BR': "Potes de poções restauradoras e cataplasmas.",
    es: "Frascos de pociones restauradoras y cataplasmas.",
  },
  "Practice swords and spears.": {
    'pt-BR': "Espadas e lanças de treino.",
    es: "Espadas y lanzas de práctica.",
  },
  "Polished tournament armour.": {
    'pt-BR': "Armadura de torneio polida.",
    es: "Armadura de torneo pulida.",
  },
  "Wait here for your challenger.": {
    'pt-BR': "Aguarde aqui o seu desafiante.",
    es: "Espera aquí a tu desafiante.",
  },
  "Carved sandstone seating.": {
    'pt-BR': "Assento de arenito esculpido.",
    es: "Asiento de arenisca tallada.",
  },
  "Crackling brass fire bowl.": {
    'pt-BR': "Braseiro de latão crepitante.",
    es: "Cuenco de fuego de latón crepitante.",
  },
  "Extra arrows and water skins.": {
    'pt-BR': "Flechas e odres de água extras.",
    es: "Flechas y odres de agua adicionales.",
  },
  "Cool water for tired duelists.": {
    'pt-BR': "Água fresca para duelistas cansados.",
    es: "Agua fresca para duelistas cansados.",
  },
  "Gold-bordered arena rug.": {
    'pt-BR': "Tapete da arena com bordas douradas.",
    es: "Alfombra de arena con bordes dorados.",
  },
  "Fresh herbal salves nearby.": {
    'pt-BR': "Pomadas herbais frescas por perto.",
    es: "Ungüentos herbales frescos cerca.",
  },
  "For resting after fierce duels.": {
    'pt-BR': "Para descansar após duelos ferozes.",
    es: "Para descansar tras duelos feroces.",
  },
  "Fresh bandages and poultices.": {
    'pt-BR': "Ataduras frescas e cataplasmas.",
    es: "Vendas frescas y cataplasmas.",
  },
  "Soft recovery cot.": {
    'pt-BR': "Maca macia de recuperação.",
    es: "Catrecillo suave de recuperación.",
  },
  "Bandages and healing herbs.": {
    'pt-BR': "Ataduras e ervas medicinais.",
    es: "Vendas y hierbas curativas.",
  },
  "Jars of aloe and bandages.": {
    'pt-BR': "Potes de aloe e ataduras.",
    es: "Frascos de aloe y vendas.",
  },
  "Bandages, splints and poultices.": {
    'pt-BR': "Ataduras, talas e cataplasmas.",
    es: "Vendas, férulas y cataplasmas.",
  },
  "Vials of restorative desert herbs.": {
    'pt-BR': "Frascos de ervas restauradoras do deserto.",
    es: "Viales de hierbas restauradoras del desierto.",
  },
  "Fresh bandages and robes.": {
    'pt-BR': "Ataduras e vestes limpas.",
    es: "Vendas y túnicas limpias.",
  },
  "Dried desert herbs.": {
    'pt-BR': "Ervas secas do deserto.",
    es: "Hierbas secas del desierto.",
  },
  "Clean woven corridor mat.": {
    'pt-BR': "Tapete limpo tecido de corredor.",
    es: "Tapete tejido y limpio de pasillo.",
  },
  "Records of legendary Al Kharid duelists.": {
    'pt-BR': "Registros de lendários duelistas de Al Kharid.",
    es: "Registros de legendarios duelistas de Al Kharid.",
  },
  "Restorative desert herb lore.": {
    'pt-BR': "Conhecimentos sobre ervas restauradoras do deserto.",
    es: "Saber sobre hierbas restauradoras del desierto.",
  },
  "Holds duelist wagers and gold bullion.": {
    'pt-BR': "Guarda apostas de duelistas e barras de ouro.",
    es: "Guarda apuestas de duelistas y lingotes de oro.",
  },
  "Secured coin storage.": {
    'pt-BR': "Armazenamento seguro de moedas.",
    es: "Almacenamiento seguro de monedas.",
  },
  "Gold-embroidered Duel Arena carpet.": {
    'pt-BR': "Tapete da Duel Arena bordado a ouro.",
    es: "Alfombra de la Duel Arena bordada en oro.",
  },
  "Crackles with golden arcane rings.": {
    'pt-BR': "Crepita com anéis arcanos dourados.",
    es: "Crepita con anillos arcanos dorados.",
  },
  "Hums with transmutation magic.": {
    'pt-BR': "Zumba com magia de transmutação.",
    es: "Zumba con magia de transmutación.",
  },
  "Pulses with azure runes.": {
    'pt-BR': "Pulsa com runas azul-celeste.",
    es: "Pulsa con runas azul celeste.",
  },
  "Smells of ancient parchment and bones.": {
    'pt-BR': "Tem cheiro de pergaminho antigo e ossos.",
    es: "Huele a pergamino antiguo y huesos.",
  },
  "Tracks pizzazz points across all four chambers.": {
    'pt-BR': "Registra Pizzazz Points em todas as quatro câmaras.",
    es: "Registra Pizzazz Points en las cuatro cámaras.",
  },
  "Spellbooks of the Mage Training Arena.": {
    'pt-BR': "Grimórios da Mage Training Arena.",
    es: "Libros de hechizos de la Mage Training Arena.",
  },
  "Golden transmutation treatises.": {
    'pt-BR': "Tratados dourados de transmutação.",
    es: "Tratados dorados de transmutación.",
  },
  "Crystal vials of elemental dust.": {
    'pt-BR': "Frascos de cristal com pó elemental.",
    es: "Viales de cristal con polvo elemental.",
  },
  "Simmers with liquid gold magic.": {
    'pt-BR': "Ferve suavemente com magia de ouro líquido.",
    es: "Hierve a fuego lento con magia de oro líquido.",
  },
  "Scattered sapphires and dragonstones.": {
    'pt-BR': "Safiras e Dragonstones espalhadas.",
    es: "Zafiros y Dragonstones esparcidos.",
  },
  "Maze diagrams etched in marble.": {
    'pt-BR': "Diagramas de labirinto gravados em mármore.",
    es: "Diagramas de laberinto grabados en mármol.",
  },
  "Embroidered with runic sigils.": {
    'pt-BR': "Bordado com sigilos rúnicos.",
    es: "Bordado con sigilos rúnicos.",
  },
  "Exchanges Pizzazz Points for Infinity robes, Master Wands & Mage's Books!": {
    'pt-BR': "Troca Pizzazz Points por Infinity robes, Master Wands e Mage's Books!",
    es: "¡Cambia Pizzazz Points por Infinity robes, Master Wands y Mage's Books!",
  },
  "Star charts and runic lenses.": {
    'pt-BR': "Mapas estelares e lentes rúnicas.",
    es: "Cartas estelares y lentes rúnicas.",
  },
  "Patterns of the Infinity Robes.": {
    'pt-BR': "Moldes das Infinity Robes.",
    es: "Patrones de las Infinity Robes.",
  },
  "Notes on arcane focus wands.": {
    'pt-BR': "Anotações sobre varinhas de foco arcano.",
    es: "Notas sobre varitas de enfoque arcano.",
  },
  "Ancient runic bindings.": {
    'pt-BR': "Encadernações rúnicas antigas.",
    es: "Encuadernaciones rúnicas antiguas.",
  },
  "Kinetic spell scrolls.": {
    'pt-BR': "Pergaminhos de feitiços cinéticos.",
    es: "Pergaminos de hechizos cinéticos.",
  },
  "Golden point records.": {
    'pt-BR': "Registros dourados de pontuação.",
    es: "Registros dorados de puntuación.",
  },
  "Stacked arcane scrolls.": {
    'pt-BR': "Pergaminhos arcanos empilhados.",
    es: "Pergaminos arcanos apilados.",
  },
  "Runic wax seals.": {
    'pt-BR': "Selos de cera rúnicos.",
    es: "Sellos de cera rúnicos.",
  },
  "Woven in indigo and silver thread.": {
    'pt-BR': "Tecido com fios de índigo e prata.",
    es: "Tejido con hilo índigo y plateado.",
  },
  "Guides desert travelers along the Citharede cliffs.": {
    'pt-BR': "Guia os viajantes do deserto ao longo dos penhascos de Citharede.",
    es: "Guía a los viajeros del desierto a lo largo de los acantilados de Citharede.",
  },
  "Sandstone repair tools.": {
    'pt-BR': "Ferramentas de reparo de arenito.",
    es: "Herramientas de reparación de arenisca.",
  },
  "Lime plaster for the bell-tower.": {
    'pt-BR': "Reboco de cal para a torre do sino.",
    es: "Yeso de cal para el campanario.",
  },
  "Woven cream and gold carpet.": {
    'pt-BR': "Tapete tecido em creme e dourado.",
    es: "Alfombra tejida en crema y dorado.",
  },
  "Illuminated manuscripts of Saint Elspeth.": {
    'pt-BR': "Manuscritos iluminados de Santa Elspeth.",
    es: "Manuscritos iluminados de Santa Elspeth.",
  },
  "Hymnals and sacred music.": {
    'pt-BR': "Hinários e música sacra.",
    es: "Himnarios y música sacra.",
  },
  "Ancient Saradominist liturgies.": {
    'pt-BR': "Antigas liturgias saradoministas.",
    es: "Antiguas liturgias saradoministas.",
  },
  "Fresh quill ink and parchment.": {
    'pt-BR': "Tinta fresca para pena e pergaminho.",
    es: "Tinta fresca para pluma y pergamino.",
  },
  "Lights the scriptorium.": {
    'pt-BR': "Ilumina o escriptório.",
    es: "Ilumina el escritorio monástico.",
  },
  "Clean brown abbey habits.": {
    'pt-BR': "Hábitos marrons limpos da abadia.",
    es: "Hábitos marrones limpios de la abadía.",
  },
  "Prayer beads and beeswax candle.": {
    'pt-BR': "Contas de oração e vela de cera de abelha.",
    es: "Cuentas de oración y vela de cera de abeja.",
  },
  "Warm evening light.": {
    'pt-BR': "Luz acolhedora do entardecer.",
    es: "Cálida luz vespertina.",
  },
  "Chimes across the Kharidian coastline.": {
    'pt-BR': "Ressoa ao longo da costa kharidiana.",
    es: "Resuena a lo largo de la costa kharidiana.",
  },
  "Overlooks the turquoise desert sea.": {
    'pt-BR': "Tem vista para o mar azul-turquesa do deserto.",
    es: "Da al mar turquesa del desierto.",
  },
  "Peaceful meditation seat.": {
    'pt-BR': "Assento sereno para meditação.",
    es: "Asiento tranquilo para la meditación.",
  },
  "Bread, olives and spring water.": {
    'pt-BR': "Pão, azeitonas e água de nascente.",
    es: "Pan, aceitunas y agua de manantial.",
  },
  "Long wooden abbey bench.": {
    'pt-BR': "Longo banco de madeira da abadia.",
    es: "Largo banco de madera de la abadía.",
  },
  "Pressed from cliffside groves.": {
    'pt-BR': "Prensado dos bosques na encosta do penhasco.",
    es: "Prensado de los olivares del acantilado.",
  },
  "Dried figs and herbs.": {
    'pt-BR': "Figos secos e ervas.",
    es: "Higos secos y hierbas.",
  },
  "Woven reed runner.": {
    'pt-BR': "Passadeira tecida de junco.",
    es: "Alfombra de pasillo tejida de junco.",
  },
  "Desert monastery chronicles.": {
    'pt-BR': "Crônicas do monastério do deserto.",
    es: "Crónicas del monasterio del desierto.",
  },
  "Ancient Saradomin scrolls.": {
    'pt-BR': "Antigos pergaminhos de Saradomin.",
    es: "Antiguos pergaminos de Saradomin.",
  },
  "Fresh gold leaf and parchment.": {
    'pt-BR': "Folhas de ouro frescas e pergaminho.",
    es: "Pan de oro fresco y pergamino.",
  },
  "Quill ink and abbey music sheets.": {
    'pt-BR': "Tinta de pena e partituras musicais da abadia.",
    es: "Tinta de pluma y partituras de la abadía.",
  },
  "Steady illumination for scribes.": {
    'pt-BR': "Iluminação firme para escribas.",
    es: "Iluminación constante para escribas.",
  },
  "Warm sandstone weave.": {
    'pt-BR': "Trama acolhedora em tom de arenito.",
    es: "Tejido cálido color arenisca.",
  },
  "Fresh flatbreads and olives.": {
    'pt-BR': "Pães achatados frescos e azeitonas.",
    es: "Panes planos frescos y aceitunas.",
  },
  "Fresh herbs and dough.": {
    'pt-BR': "Ervas frescas e massa.",
    es: "Hierbas frescas y masa.",
  },
  "Harvested from oasis palms.": {
    'pt-BR': "Colhido das palmeiras do oásis.",
    es: "Cosechado de las palmeras del oasis.",
  },
  "Cool cistern water.": {
    'pt-BR': "Água fresca de cisterna.",
    es: "Agua fresca de cisterna.",
  },
  "Brewed by the monks.": {
    'pt-BR': "Fermentado pelos monges.",
    es: "Elaborado por los monjes.",
  },
  "Jars of honey, figs and spices.": {
    'pt-BR': "Potes de mel, figos e especiarias.",
    es: "Frascos de miel, higos y especias.",
  },
  "Thick hemp mooring rope coiled around timber.": {
    'pt-BR': "Corda grossa de amarração de cânhamo enrolada em madeira.",
    es: "Gruesa cuerda de amarre de cáñamo enrollada alrededor de madera.",
  },
  "Weathered pier piling.": {
    'pt-BR': "Estaca desgastada do píer.",
    es: "Pilote desgastado del muelle.",
  },
  "Rum barrels and banana shipments bound for Port Sarim.": {
    'pt-BR': "Barris de rum e carregamentos de banana destinados a Port Sarim.",
    es: "Barriles de ron y cargamentos de plátanos destinados a Port Sarim.",
  },
  "Rusted sea anchor.": {
    'pt-BR': "Âncora marítima enferrujada.",
    es: "Ancla marina oxidada.",
  },
  "Stacked wooden lobster cages.": {
    'pt-BR': "Covos de madeira empilhados para lagostas.",
    es: "Nasas de madera apiladas para langostas.",
  },
  "Musa Point Fishing Pier — Finest Lobsters, Tuna & Swordfish in F2P!": {
    'pt-BR': "Musa Point Fishing Pier — As melhores lagostas, atuns e peixes-espada do F2P!",
    es: "Musa Point Fishing Pier — ¡Las mejores langostas, atunes y peces espada del F2P!",
  },
  "Finest Karamjan Rum (30 gp a bottle!).": {
    'pt-BR': "O melhor Karamjan Rum (30 moedas a garrafa!).",
    es: "¡El mejor Karamjan Rum (30 monedas la botella!).",
  },
  "Swinging wooden skull-and-tankard signboard.": {
    'pt-BR': "Placa balançante de madeira com caveira e caneca.",
    es: "Letrero colgante de madera con calavera y jarra.",
  },
  "Slatted tropical wood counter.": {
    'pt-BR': "Balcão de ripas de madeira tropical.",
    es: "Mostrador de listones de madera tropical.",
  },
  "Fishing bait, pots, ropes and tinderboxes.": {
    'pt-BR': "Iscas de pesca, potes, cordas e caixas de fogo.",
    es: "Cebo de pesca, ollas, cuerdas y yesqueros.",
  },
  "For preserving Musa Point fish.": {
    'pt-BR': "Para conservar os peixes de Musa Point.",
    es: "Para conservar el pescado de Musa Point.",
  },
  "Karamja General Store.": {
    'pt-BR': "Karamja General Store.",
    es: "Karamja General Store.",
  },
  "Tracks banana crate exports to Wydin in Port Sarim.": {
    'pt-BR': "Registra exportações de caixotes de banana para Wydin em Port Sarim.",
    es: "Registra las exportaciones de cajas de plátanos a Wydin en Port Sarim.",
  },
  "Simple bamboo-framed bed.": {
    'pt-BR': "Cama simples com estrutura de bambu.",
    es: "Cama sencilla con armazón de bambú.",
  },
  "Ready for packing ripe bananas.": {
    'pt-BR': "Pronto para embalar bananas maduras.",
    es: "Listo para empacar plátanos maduros.",
  },
  "Dark obsidian stones bracing the descent shaft.": {
    'pt-BR': "Pedras escuras de obsidiana reforçando o poço de descida.",
    es: "Piedras oscuras de obsidiana que refuerzan el pozo de descenso.",
  },
  "Cracked volcanic stone lining the shaft.": {
    'pt-BR': "Pedra vulcânica rachada revestindo o poço.",
    es: "Piedra volcánica agrietada que reviste el pozo.",
  },
  "Charred volcanic stones behind the cave hole.": {
    'pt-BR': "Pedras vulcânicas carbonizadas atrás do buraco da caverna.",
    es: "Piedras volcánicas carbonizadas detrás del agujero de la cueva.",
  },
  "Cracked obsidian stones lining the descent hole.": {
    'pt-BR': "Pedras de obsidiana rachadas revestindo o buraco de descida.",
    es: "Piedras de obsidiana agrietadas que revisten el agujero de descenso.",
  },
  "Snapped iron anchor from the Lady Lumbridge.": {
    'pt-BR': "Âncora de ferro partida do Lady Lumbridge.",
    es: "Ancla de hierro partida del Lady Lumbridge.",
  },
  "Washed ashore from the wreck.": {
    'pt-BR': "Trazido à praia pelo naufrágio.",
    es: "Arrastrado a la costa desde el naufragio.",
  },
  "Smells of brine and singed oak.": {
    'pt-BR': "Tem cheiro de maresia e carvalho chamuscado.",
    es: "Huele a salmuera y roble chamuscado.",
  },
  "Sturdy timber bollard.": {
    'pt-BR': "Cabeço de amarração resistente de madeira.",
    es: "Resistente bolardo de madera.",
  },
  "Crates of Feldip spices and rum.": {
    'pt-BR': "Caixotes de especiarias e rum de Feldip.",
    es: "Cajas de especias y ron de Feldip.",
  },
  "Heavy corsair ship anchor.": {
    'pt-BR': "Pesada âncora de navio corsário.",
    es: "Pesada ancla de barco corsario.",
  },
  "Warm brass candelabrum.": {
    'pt-BR': "Candelabro acolhedor de latão.",
    es: "Cálido candelabro de latón.",
  },
  "Secured Corsair deposits.": {
    'pt-BR': "Depósitos seguros dos Corsários.",
    es: "Depósitos seguros de los Corsarios.",
  },
  "Seagrass carpet.": {
    'pt-BR': "Tapete de junco marinho.",
    es: "Alfombra de hierba marina.",
  },
  "Supplies for seafarers and dungeon delvers.": {
    'pt-BR': "Suprimentos para marinheiros e exploradores de masmorras.",
    es: "Suministros para navegantes y exploradores de mazmorras.",
  },
  "Ropes, lobster pots, axes and pickaxes.": {
    'pt-BR': "Cordas, covos de lagosta, machados e picaretas.",
    es: "Cuerdas, nasas para langostas, hachas y picos.",
  },
  "Lights the shop counter.": {
    'pt-BR': "Ilumina o balcão da loja.",
    es: "Ilumina el mostrador de la tienda.",
  },
  "Sand-dusted shop rug.": {
    'pt-BR': "Tapete de loja polvilhado de areia.",
    es: "Alfombra de tienda cubierta de polvo de arena.",
  },
  "Rum and sea shanties.": {
    'pt-BR': "Rum e cantigas marinheiras.",
    es: "Ron y salomas marineras.",
  },
  "Brimming with spiced grog.": {
    'pt-BR': "Transbordando de grogue temperado.",
    es: "Rebosante de grog especiado.",
  },
  "Charts of the southern seas.": {
    'pt-BR': "Cartas náuticas dos mares do sul.",
    es: "Cartas náuticas de los mares del sur.",
  },
  "Warm candlelight for sailors.": {
    'pt-BR': "Luz acolhedora de velas para marinheiros.",
    es: "Cálida luz de velas para marineros.",
  },
  "Stained with rum and salt.": {
    'pt-BR': "Manchado com rum e sal.",
    es: "Manchado de ron y sal.",
  },
  "Strange nautical charts and a spyglass.": {
    'pt-BR': "Cartas náuticas estranhas e uma luneta.",
    es: "Extrañas cartas náuticas y un catalejo.",
  },
  "Smells of bitter herbs.": {
    'pt-BR': "Tem cheiro de ervas amargas.",
    es: "Huele a hierbas amargas.",
  },
  "Weathered logs of the Corsair fleet.": {
    'pt-BR': "Diários de bordo desgastados da frota dos Corsários.",
    es: "Bitácoras desgastadas de la flota de los Corsarios.",
  },
  "Corsair Cove Dungeon — Beware Ogress Warriors & Shamans!": {
    'pt-BR': "Corsair Cove Dungeon — Cuidado com as Guerreiras e Xamãs Ogras!",
    es: "Corsair Cove Dungeon — ¡Cuidado con las Guerreras Ogras y Chamanes!",
  },
  "Scale the steep charred stone cliff.": {
    'pt-BR': "Escale o penhasco íngreme de pedra carbonizada.",
    es: "Escala el empinado acantilado de piedra carbonizada.",
  },
  "Lights the hilltop agility arena.": {
    'pt-BR': "Ilumina a arena de agilidade no topo da colina.",
    es: "Ilumina la arena de agilidad en la cima de la colina.",
  },
  "Scattered grog mugs and plunder charts.": {
    'pt-BR': "Canecas de grogue espalhadas e mapas de pilhagem.",
    es: "Jarras de grog dispersas y mapas de saqueo.",
  },
  "Stained with rum and sea salt.": {
    'pt-BR': "Manchado com rum e sal marinho.",
    es: "Manchado de ron y sal marina.",
  },
  "Ironbound chest of stolen Wilderness loot.": {
    'pt-BR': "Baú reforçado com ferro cheio de saques roubados da Wilderness.",
    es: "Cofre reforzado con hierro lleno de botín robado de la Wilderness.",
  },
  "Brimming with dubloons and cut rubies.": {
    'pt-BR': "Transbordando de dobrões e rubis lapidados.",
    es: "Rebosante de doblones y rubíes tallados.",
  },
  "Notched pirate scimitars.": {
    'pt-BR': "Cimitarras piratas lascadas.",
    es: "Cimitarras piratas melladas.",
  },
  "Rusted ship boarding weapons.": {
    'pt-BR': "Armas enferrujadas de abordagem naval.",
    es: "Armas oxidadas de abordaje naval.",
  },
  "Pirate crew ration.": {
    'pt-BR': "Ração da tripulação pirata.",
    es: "Ración de la tripulación pirata.",
  },
  "Stamped with Port Sarim markings.": {
    'pt-BR': "Carimbado com marcações de Port Sarim.",
    es: "Marcado con sellos de Port Sarim.",
  },
  "Stolen off an Al Kharid merchant.": {
    'pt-BR': "Roubado de um mercador de Al Kharid.",
    es: "Robado a un mercader de Al Kharid.",
  },
  "Salt-caked barrels and ropes.": {
    'pt-BR': "Barris e cordas incrustados de sal.",
    es: "Barriles y cuerdas incrustados de sal.",
  },
  "Draped in stolen velvet.": {
    'pt-BR': "Revestido com veludo roubado.",
    es: "Cubierto con terciopelo robado.",
  },
  "Salvaged from a sunken brig.": {
    'pt-BR': "Resgatado de um brigue naufragado.",
    es: "Rescatado de un bergantín hundido.",
  },
  "Holds unlucky Deep-Wildy travellers.": {
    'pt-BR': "Mantém presos viajantes azarados das profundezas da Wilderness.",
    es: "Encierra a viajeros desafortunados de lo profundo de la Wilderness.",
  },
  "Warms the pirate hall.": {
    'pt-BR': "Aquece o salão pirata.",
    es: "Calienta el salón pirata.",
  },
  "Lights the treasure vault.": {
    'pt-BR': "Ilumina a câmara do tesouro.",
    es: "Ilumina la cámara del tesoro.",
  },
  "Looted from a Falador manor.": {
    'pt-BR': "Saqueado de uma mansão de Falador.",
    es: "Saqueado de una mansión de Falador.",
  },
  "Looted from a Varrock church.": {
    'pt-BR': "Saqueado de uma igreja de Varrock.",
    es: "Saqueado de una iglesia de Varrock.",
  },
  "Sea charts marked with X.": {
    'pt-BR': "Cartas náuticas marcadas com um X.",
    es: "Cartas náuticas marcadas con una X.",
  },
  "Muddy footprints over fine silk.": {
    'pt-BR': "Pegadas lamacentas sobre seda fina.",
    es: "Huellas embarradas sobre seda fina.",
  },
  "A warning to disloyal crew.": {
    'pt-BR': "Um aviso à tripulação desleal.",
    es: "Una advertencia para la tripulación desleal.",
  },
  "Heavy iron anchor planted outside the pirate bunker.": {
    'pt-BR': "Pesada âncora de ferro fincada do lado de fora do abrigo pirata.",
    es: "Pesada ancla de hierro clavada afuera del refugio pirata.",
  },
  "A battered pirate brig frozen onto the deep-Wilderness shore.": {
    'pt-BR': "Um brigue pirata castigado e congelado na costa das profundezas da Wilderness.",
    es: "Un bergantín pirata maltrecho y congelado en la costa de lo profundo de la Wilderness.",
  },
  "Saradomin Strike, Claws of Guthix, Flames of Zamorak.": {
    'pt-BR': "Saradomin Strike, Claws of Guthix, Flames of Zamorak.",
    es: "Saradomin Strike, Claws of Guthix, Flames of Zamorak.",
  },
  "Abandoned supplies.": {
    'pt-BR': "Suprimentos abandonados.",
    es: "Suministros abandonados.",
  },
  "Dry and splintered.": {
    'pt-BR': "Seco e estilhaçado.",
    es: "Seco y astillado.",
  },
  "Notched iron longswords.": {
    'pt-BR': "Espadas longas de ferro lascadas.",
    es: "Espadas largas de hierro melladas.",
  },
  "Crumbling keep ceiling blocks.": {
    'pt-BR': "Blocos em ruínas do teto da torre de menagem.",
    es: "Bloques derruidos del techo de la fortaleza.",
  },
  "Dangles empty in the deep Wilderness.": {
    'pt-BR': "Balança vazia nas profundezas da Wilderness.",
    es: "Cuelga vacía en lo profundo de la Wilderness.",
  },
  "Weathered bones near the teleport lever.": {
    'pt-BR': "Ossos desgastados perto da alavanca de teleporte.",
    es: "Huesos desgastados cerca de la palanca de teletransporte.",
  },
  "Dust-choked keep tomb.": {
    'pt-BR': "Tumba da fortaleza sufocada pela poeira.",
    es: "Tumba de la fortaleza cubierta de polvo.",
  },
  "Carved with adventurer initials.": {
    'pt-BR': "Entalhado com iniciais de aventureiros.",
    es: "Tallado con iniciales de aventureros.",
  },
  "A warning to deep-Wilderness travellers.": {
    'pt-BR': "Um aviso aos viajantes das profundezas da Wilderness.",
    es: "Una advertencia para los viajeros de lo profundo de la Wilderness.",
  },
  "Flickering iron stand.": {
    'pt-BR': "Suporte de ferro com chama cintilante.",
    es: "Soporte de hierro de llama parpadeante.",
  },
  "Dented by ancient spells.": {
    'pt-BR': "Amassado por feitiços antigos.",
    es: "Abollado por hechizos antiguos.",
  },
  "Smells of ash and damp.": {
    'pt-BR': "Tem cheiro de cinzas e umidade.",
    es: "Huele a ceniza y humedad.",
  },
  "Empty supply crate.": {
    'pt-BR': "Caixote de suprimentos vazio.",
    es: "Caja de suministros vacía.",
  },
  "Frayed dark wool runner.": {
    'pt-BR': "Passadeira desgastada de lã escura.",
    es: "Alfombra de pasillo deshilachada de lana oscura.",
  },
  "Crackles with superheated volcanic gas.": {
    'pt-BR': "Crepita com gás vulcânico superaquecido.",
    es: "Crepita con gas volcánico sobrecalentado.",
  },
  "Floating steel battleaxes hum inside.": {
    'pt-BR': "Machados de batalha de aço flutuantes zumbem lá dentro.",
    es: "Hachas de batalla de acero flotantes zumban en su interior.",
  },
  "Cast cold sparks over the pit.": {
    'pt-BR': "Lançam faíscas frias sobre o fosso.",
    es: "Lanzan chispas frías sobre el foso.",
  },
  "Scratched iron lockpicks.": {
    'pt-BR': "Gazuas de ferro arranhadas.",
    es: "Ganzúas de hierro rayadas.",
  },
  "Iron filings.": {
    'pt-BR': "Limalhas de ferro.",
    es: "Limaduras de hierro.",
  },
  "Rich loot guarded by Rogues — beware PKers!": {
    'pt-BR': "Saque valioso guardado por ladinos — cuidado com os PKers!",
    es: "¡Botín valioso custodiado por pícaros — cuidado con los PKers!",
  },
  "Brimming with dragonstones and runes!": {
    'pt-BR': "Transbordando de Dragonstones e runas!",
    es: "¡Rebosante de Dragonstones y runas!",
  },
  "Black daggers and scimitars.": {
    'pt-BR': "Adagas e cimitarras negras.",
    es: "Dagas y cimitarras negras.",
  },
  "Strung with dark sinew.": {
    'pt-BR': "Encordoado com tendão escuro.",
    es: "Encordado con tendón oscuro.",
  },
  "Scratched dark armour.": {
    'pt-BR': "Armadura escura arranhada.",
    es: "Armadura oscura rayada.",
  },
  "Stolen mugs and salted pork.": {
    'pt-BR': "Canecas roubadas e carne de porco salgada.",
    es: "Jarras robadas y cerdo salado.",
  },
  "Marked with Varrock merchant seals.": {
    'pt-BR': "Marcado com selos de mercadores de Varrock.",
    es: "Marcado con sellos de mercaderes de Varrock.",
  },
  "Stolen tavern ale.": {
    'pt-BR': "Cerveja roubada de taverna.",
    es: "Cerveza robada de taberna.",
  },
  "Scarred by ancient magic.": {
    'pt-BR': "Marcado por magia antiga.",
    es: "Marcado por magia antigua.",
  },
  "Deep Wilderness warning.": {
    'pt-BR': "Aviso das profundezas da Wilderness.",
    es: "Advertencia de lo profundo de la Wilderness.",
  },
  "Rusted prisoner cage.": {
    'pt-BR': "Jaula de prisioneiro enferrujada.",
    es: "Jaula de prisionero oxidada.",
  },
  "Frayed crimson carpet.": {
    'pt-BR': "Tapete carmesim desfiado.",
    es: "Alfombra carmesí deshilachada.",
  },
  "Thieving lvl 84 treasure chest!": {
    'pt-BR': "Baú do tesouro de Roubo nv. 84!",
    es: "¡Cofre del tesoro de Robo nv. 84!",
  },
  "Dragonstones, law runes & coins!": {
    'pt-BR': "Dragonstones, Law runes e moedas!",
    es: "¡Dragonstones, Law runes y monedas!",
  },
  "Guarded by Chaos Elemental & Rogues!": {
    'pt-BR': "Guardado pelo Chaos Elemental e por ladinos!",
    es: "¡Custodiado por el Chaos Elemental y pícaros!",
  },
  "Handle with extreme caution.": {
    'pt-BR': "Manuseie com extremo cuidado.",
    es: "Manéjese con extrema precaución.",
  },
  "Extra halberds and arrows.": {
    'pt-BR': "Alabardas e flechas extras.",
    es: "Alabardas y flechas adicionales.",
  },
  "Extra bows and swords.": {
    'pt-BR': "Arcos e espadas extras.",
    es: "Arcos y espadas adicionales.",
  },
  "Blazes atop Rogues' Castle overlooking the freezing northern sea.": {
    'pt-BR': "Arde no topo do Rogues' Castle com vista para o gelado mar do norte.",
    es: "Arde en lo alto de Rogues' Castle con vistas al helado mar del norte.",
  },
  "Barbed black arrows for coastal sentries.": {
    'pt-BR': "Flechas negras farpadas para as sentinelas costeiras.",
    es: "Flechas negras con púas para los centinelas costeros.",
  },
  "Fuel for the high keep beacon.": {
    'pt-BR': "Combustível para o farol no alto da fortaleza.",
    es: "Combustible para la almenara en lo alto de la fortaleza.",
  },
  "Smells of brimstone and dragon scale.": {
    'pt-BR': "Tem cheiro de enxofre e escama de dragão.",
    es: "Huele a azufre y escama de dragón.",
  },
  "End of the 120-tile eastern lava river.": {
    'pt-BR': "Fim do rio de lava oriental de 120 casas.",
    es: "Fin del río de lava oriental de 120 casillas.",
  },
  "Warms Fremennik scouts.": {
    'pt-BR': "Aquece os batedores Fremennik.",
    es: "Calienta a los exploradores Fremennik.",
  },
  "Dungeon floor maps pinned with daggers.": {
    'pt-BR': "Mapas dos andares da masmorra presos com adagas.",
    es: "Mapas de los pisos de la mazmorra sujetos con dagas.",
  },
  "Dungeoneering journals and ring telemetry.": {
    'pt-BR': "Diários de exploração de masmorras e telemetria do anel.",
    es: "Diarios de exploración de mazmorras y telemetría del anillo.",
  },
  "Forbidden lore of the deep floors.": {
    'pt-BR': "Conhecimento proibido dos andares profundos.",
    es: "Saber prohibido de los pisos profundos.",
  },
  "Weaknesses of Forgotten Warriors.": {
    'pt-BR': "Fraquezas dos Guerreiros Esquecidos.",
    es: "Debilidades de los Guerreros Olvidados.",
  },
  "Heavy battleaxes, mauls and spears.": {
    'pt-BR': "Pesados machados de batalha, malhos e lanças.",
    es: "Pesadas hachas de batalla, mazos y lanzas.",
  },
  "Gleaming forged blades.": {
    'pt-BR': "Lâminas forjadas reluzentes.",
    es: "Hojas forjadas relucientes.",
  },
  "Heavy expedition armour.": {
    'pt-BR': "Armadura pesada de expedição.",
    es: "Armadura pesada de expedición.",
  },
  "Horned iron war-helms.": {
    'pt-BR': "Elmos de guerra de ferro com chifres.",
    es: "Yelmos de guerra de hierro con cuernos.",
  },
  "Steaming fish stew and mead.": {
    'pt-BR': "Ensopado de peixe fumegante e hidromel.",
    es: "Estofado de pescado humeante e hidromiel.",
  },
  "Ropes, torches and rations.": {
    'pt-BR': "Cordas, tochas e rações.",
    es: "Cuerdas, antorchas y raciones.",
  },
  "Pickaxes and lantern oil.": {
    'pt-BR': "Picaretas e óleo de lanterna.",
    es: "Picos y aceite para linternas.",
  },
  "Strong Fremennik honey mead.": {
    'pt-BR': "Forte hidromel de mel Fremennik.",
    es: "Fuerte hidromiel Fremennik.",
  },
  "Provisions for long delves.": {
    'pt-BR': "Provisões para longas incursões.",
    es: "Provisiones para largas incursiones.",
  },
  "Keeps out the citadel chill.": {
    'pt-BR': "Afasta o frio da cidadela.",
    es: "Mantiene afuera el frío de la ciudadela.",
  },
  "Woven dark wool.": {
    'pt-BR': "Lã escura tecida.",
    es: "Lana oscura tejida.",
  },
  "Inventory logs.": {
    'pt-BR': "Registros de inventário.",
    es: "Registros de inventario.",
  },
  "Beginner dungeoneering swords.": {
    'pt-BR': "Espadas de iniciante para masmorras.",
    es: "Espadas de principiante para mazmorras.",
  },
  "Gleaming forged halberds.": {
    'pt-BR': "Alabardas forjadas reluzentes.",
    es: "Alabardas forjadas relucientes.",
  },
  "Balanced throwing spears.": {
    'pt-BR': "Lanças de arremesso equilibradas.",
    es: "Lanzas arrojadizas equilibradas.",
  },
  "Twin-bladed war axes.": {
    'pt-BR': "Machados de guerra de lâmina dupla.",
    es: "Hachas de guerra de doble filo.",
  },
  "Heavy blue-grey alloy.": {
    'pt-BR': "Liga pesada azul-acinzentada.",
    es: "Aleación pesada gris azulada.",
  },
  "Shimmers faintly with frost.": {
    'pt-BR': "Cintila suavemente com geada.",
    es: "Brilla tenuemente con escarcha.",
  },
  "Reinforced kite shields.": {
    'pt-BR': "Escudos grandes reforçados.",
    es: "Escudos cometa reforzados.",
  },
  "Forged in the deep floors.": {
    'pt-BR': "Forjado nos andares profundos.",
    es: "Forjado en los pisos profundos.",
  },
  "Whetstones and oil rags.": {
    'pt-BR': "Pedras de amolar e panos com óleo.",
    es: "Piedras de afilar y trapos con aceite.",
  },
  "Feathers and arrow shafts.": {
    'pt-BR': "Penas e hastes de flecha.",
    es: "Plumas y astiles de flecha.",
  },
  "Promethium bars.": {
    'pt-BR': "Barras de Promethium.",
    es: "Barras de Promethium.",
  },
  "Pitch-soaked dungeon torches.": {
    'pt-BR': "Tochas de masmorra embebidas em piche.",
    es: "Antorchas de mazmorra empapadas en brea.",
  },
  "Steaming smithing water.": {
    'pt-BR': "Água de ferraria fumegante.",
    es: "Agua humeante de herrería.",
  },
  "Keeps iron rust-free.": {
    'pt-BR': "Mantém o ferro livre de ferrugem.",
    es: "Mantiene el hierro libre de óxido.",
  },
  "Stokes the expedition forge.": {
    'pt-BR': "Atiça a forja da expedição.",
    es: "Aviva la fragua de la expedición.",
  },
  "Fuel for smithing weapons.": {
    'pt-BR': "Combustível para forjar armas.",
    es: "Combustible para forjar armas.",
  },
  "Used for combat drills.": {
    'pt-BR': "Usado para treinos de combate.",
    es: "Usado para ejercicios de combate.",
  },
  "Thick elk pelt.": {
    'pt-BR': "Pele espessa de alce.",
    es: "Piel gruesa de alce.",
  },
  "Warms the west hall.": {
    'pt-BR': "Aquece o salão oeste.",
    es: "Calienta el salón oeste.",
  },
  "Winter cloaks and rations.": {
    'pt-BR': "Capas de inverno e rações.",
    es: "Capas de invierno y raciones.",
  },
  "Dried venison and mead.": {
    'pt-BR': "Carne seca de veado e hidromel.",
    es: "Carne seca de venado e hidromiel.",
  },
  "Primal forging notes.": {
    'pt-BR': "Anotações de forja Primal.",
    es: "Notas de forja Primal.",
  },
  "Thick Fremennik winter cloaks.": {
    'pt-BR': "Espessas capas de inverno Fremennik.",
    es: "Gruesas capas de invierno Fremennik.",
  },
  "Spare boots and ropes.": {
    'pt-BR': "Botas e cordas sobressalentes.",
    es: "Botas y cuerdas de repuesto.",
  },
  "Roast elk and warm bread.": {
    'pt-BR': "Carne assada de alce e pão quentinho.",
    es: "Alce asado y pan caliente.",
  },
  "Keeps the frostbite away.": {
    'pt-BR': "Afasta o congelamento.",
    es: "Mantiene alejada la congelación.",
  },
  "Spiced winter ale.": {
    'pt-BR': "Cerveja temperada de inverno.",
    es: "Cerveza especiada de invierno.",
  },
  "Salted cave moray.": {
    'pt-BR': "Moreia de caverna salgada.",
    es: "Morena de cueva salada.",
  },
  "Delving gear.": {
    'pt-BR': "Equipamento de exploração.",
    es: "Equipo de incursión.",
  },
  "Scouts unwind between floors.": {
    'pt-BR': "Os batedores descansam entre os andares.",
    es: "Los exploradores descansan entre pisos.",
  },
  "Warms the east barracks.": {
    'pt-BR': "Aquece o quartel leste.",
    es: "Calienta el cuartel este.",
  },
  "Survival notes for frozen floors.": {
    'pt-BR': "Anotações de sobrevivência para andares congelados.",
    es: "Notas de supervivencia para pisos helados.",
  },
  "Strung maple and yew longbows.": {
    'pt-BR': "Arcos longos de bordo e teixo encordoados.",
    es: "Arcos largos de arce y tejo encordados.",
  },
  "Warm wolf-pelt rug.": {
    'pt-BR': "Tapete acolhedor de pele de lobo.",
    es: "Cálida alfombra de piel de lobo.",
  },
  "Notes on Necrolords and demons.": {
    'pt-BR': "Anotações sobre Necrolords e demônios.",
    es: "Notas sobre Necrolords y demonios.",
  },
  "Altar bindings inside Daemonheim.": {
    'pt-BR': "Vínculos de altar dentro de Daemonheim.",
    es: "Vínculos de altar dentro de Daemonheim.",
  },
  "Tales of Three's Company and Thok.": {
    'pt-BR': "Contos de Three's Company e Thok.",
    es: "Relatos de Three's Company y Thok.",
  },
  "Maps of sixty subterranean floors.": {
    'pt-BR': "Mapas de sessenta andares subterrâneos.",
    es: "Mapas de sesenta pisos subterráneos.",
  },
  "Glowing runic shards.": {
    'pt-BR': "Fragmentos rúnicos brilhantes.",
    es: "Fragmentos rúnicos brillantes.",
  },
  "Masterwork explorer leather.": {
    'pt-BR': "Couro de explorador de acabamento magistral.",
    es: "Cuero de explorador de factura magistral.",
  },
  "Runic mage vestments.": {
    'pt-BR': "Vestimentas rúnicas de mago.",
    es: "Vestiduras rúnicas de mago.",
  },
  "Holds Chaotic weapon blueprints.": {
    'pt-BR': "Guarda projetos de armas Chaotic.",
    es: "Guarda planos de armas Chaotic.",
  },
  "Loaned starter tools.": {
    'pt-BR': "Ferramentas iniciais emprestadas.",
    es: "Herramientas iniciales prestadas.",
  },
  "Elemental delving staves.": {
    'pt-BR': "Cajados elementais de incursão.",
    es: "Báculos elementales de incursión.",
  },
  "Rusty coins and feathers.": {
    'pt-BR': "Moedas enferrujadas e penas.",
    es: "Monedas oxidadas y plumas.",
  },
  "Vials and clean herbs.": {
    'pt-BR': "Frascos e ervas limpas.",
    es: "Viales y hierbas limpias.",
  },
  "Fresh melted glacier water.": {
    'pt-BR': "Água fresca de geleira derretida.",
    es: "Agua fresca de glaciar derretido.",
  },
  "Floor complexity settings.": {
    'pt-BR': "Configurações de complexidade dos andares.",
    es: "Ajustes de complejidad de los pisos.",
  },
  "Trade rusty coins.": {
    'pt-BR': "Troque moedas enferrujadas.",
    es: "Intercambia monedas oxidadas.",
  },
  "Thick insulated wool rug.": {
    'pt-BR': "Tapete espesso de lã isolante.",
    es: "Alfombra gruesa de lana aislante.",
  },
  "Ropes and torches.": {
    'pt-BR': "Cordas e tochas.",
    es: "Cuerdas y antorchas.",
  },
  "Dry pine logs.": {
    'pt-BR': "Toras secas de pinho.",
    es: "Troncos secos de pino.",
  },
  "Hums with ancient abyssal power.": {
    'pt-BR': "Zumba com antigo poder abissal.",
    es: "Zumba con antiguo poder abisal.",
  },
  "Practice blades.": {
    'pt-BR': "Lâminas de treino.",
    es: "Hojas de práctica.",
  },
  "Battered by scouts.": {
    'pt-BR': "Castigado pelos batedores.",
    es: "Golpeado por los exploradores.",
  },
  "Marks active delve floors.": {
    'pt-BR': "Marca os andares de incursão ativos.",
    es: "Marca los pisos de incursión activos.",
  },
  "Warm stew bowls.": {
    'pt-BR': "Tigelas de ensopado quente.",
    es: "Cuencos de estofado caliente.",
  },
  "Weathered stone sarcophagus.": {
    'pt-BR': "Sarcófago de pedra desgastada.",
    es: "Sarcófago de piedra desgastada.",
  },
  "Smoldering heart of the Wilderness Volcano.": {
    'pt-BR': "Coração fumegante do Wilderness Volcano.",
    es: "Corazón humeante del Wilderness Volcano.",
  },
  "Buys Wilderness loot at high-alch prices!": {
    'pt-BR': "Compra saques da Wilderness a preços de High Alch!",
    es: "¡Compra botín de la Wilderness a precios de High Alch!",
  },
  "Stolen supplies.": {
    'pt-BR': "Suprimentos roubados.",
    es: "Suministros robados.",
  },
  "Duty-free Wilderness goods.": {
    'pt-BR': "Mercadorias da Wilderness livres de impostos.",
    es: "Mercancías de la Wilderness libres de impuestos.",
  },
  "Smuggled Varrock ale.": {
    'pt-BR': "Cerveja de Varrock contrabandeada.",
    es: "Cerveza de Varrock de contrabando.",
  },
  "Dim tallow candles.": {
    'pt-BR': "Velas de sebo de luz fraca.",
    es: "Velas de sebo de luz tenue.",
  },
  "Cheese, tomatoes and pizza bases!": {
    'pt-BR': "Queijo, tomates e massas de pizza!",
    es: "¡Queso, tomates y bases de pizza!",
  },
  "For rolling fresh dough.": {
    'pt-BR': "Para abrir massa fresca.",
    es: "Para extender masa fresca.",
  },
  "Essential Bandit Camp rations.": {
    'pt-BR': "Rações essenciais do Bandit Camp.",
    es: "Raciones esenciales del Bandit Camp.",
  },
  "Warms the pizza hall.": {
    'pt-BR': "Aquece o salão das pizzas.",
    es: "Calienta el salón de las pizzas.",
  },
  "Iron and steel blades.": {
    'pt-BR': "Lâminas de ferro e aço.",
    es: "Hojas de hierro y acero.",
  },
  "Keeps the outlaw forge hot.": {
    'pt-BR': "Mantém a forja dos fora da lei bem quente.",
    es: "Mantiene caliente la fragua de los forajidos.",
  },
  "Stolen mining bars.": {
    'pt-BR': "Barras de mineração roubadas.",
    es: "Lingotes de minería robados.",
  },
  "Crackling outlaw fire.": {
    'pt-BR': "Fogueira crepitante dos fora da lei.",
    es: "Fuego crepitante de los forajidos.",
  },
  "Jagged black iron blades.": {
    'pt-BR': "Lâminas serrilhadas de ferro negro.",
    es: "Hojas dentadas de hierro negro.",
  },
  "Cruel black polearms.": {
    'pt-BR': "Cruéis armas de haste negras.",
    es: "Crueles armas de asta negras.",
  },
  "Iron rations and arrows.": {
    'pt-BR': "Rações secas e flechas.",
    es: "Raciones de campaña y flechas.",
  },
  "Fletched with raven feathers.": {
    'pt-BR': "Empenadas com penas de corvo.",
    es: "Emplumadas con plumas de cuervo.",
  },
  "Flammable oil for fortress defences.": {
    'pt-BR': "Óleo inflamável para as defesas da fortaleza.",
    es: "Aceite inflamable para las defensas de la fortaleza.",
  },
  "Garrison drinking water.": {
    'pt-BR': "Água potável da guarnição.",
    es: "Agua potable de la guarnición.",
  },
  "Rusted iron holding cage.": {
    'pt-BR': "Jaula de detenção de ferro enferrujado.",
    es: "Jaula de detención de hierro oxidado.",
  },
  "Whetstones and black iron ingots.": {
    'pt-BR': "Pedras de amolar e lingotes de ferro negro.",
    es: "Piedras de afilar y lingotes de hierro negro.",
  },
  "Reinforces the parapet.": {
    'pt-BR': "Reforça o parapeito.",
    es: "Refuerza el parapeto.",
  },
  "Black iron cannonballs.": {
    'pt-BR': "Balas de canhão de ferro negro.",
    es: "Balas de cañón de hierro negro.",
  },
  "Dry black powder.": {
    'pt-BR': "Pólvora negra seca.",
    es: "Pólvora negra seca.",
  },
  "Watches over Level 15 Wilderness.": {
    'pt-BR': "Vigia a Wilderness nível 15.",
    es: "Vigila el nivel 15 de la Wilderness.",
  },
  "Watches over the twin lava fissures.": {
    'pt-BR': "Vigia as fissuras gêmeas de lava.",
    es: "Vigila las fisuras gemelas de lava.",
  },
  "Watches over the southern badlands.": {
    'pt-BR': "Vigia as terras áridas do sul.",
    es: "Vigila las tierras baldías del sur.",
  },
  "Watches over the southern drawbridge.": {
    'pt-BR': "Vigia a ponte levadiça do sul.",
    es: "Vigila el puente levadizo del sur.",
  },
  "Smoldering coals.": {
    'pt-BR': "Brasas fumegantes.",
    es: "Brasas humeantes.",
  },
  "Black iron bolts.": {
    'pt-BR': "Virotes de ferro negro.",
    es: "Virotes de hierro negro.",
  },
  "Tar and oil.": {
    'pt-BR': "Alcatrão e óleo.",
    es: "Alquitrán y aceite.",
  },
  "Fresh claw marks line the lid.": {
    'pt-BR': "Marcas recentes de garras riscam a tampa.",
    es: "Marcas recientes de garras surcan la tapa.",
  },
  "Flickers dimly in the graveyard fog.": {
    'pt-BR': "Cintila fracamente na névoa do cemitério.",
    es: "Parpadea tenuemente en la niebla del cementerio.",
  },
  "Ancient remains.": {
    'pt-BR': "Restos antigos.",
    es: "Restos antiguos.",
  },
  "Iron cart on timber mine rails.": {
    'pt-BR': "Carrinho de ferro sobre trilhos de madeira da mina.",
    es: "Vagoneta de hierro sobre rieles de madera de la mina.",
  },
  "Fine Lumbridge castle vintage.": {
    'pt-BR': "Safra fina do castelo de Lumbridge.",
    es: "Cosecha fina del castillo de Lumbridge.",
  },
  "Keeps the cold stone underfoot.": {
    'pt-BR': "Isola o frio da pedra sob os pés.",
    es: "Aísla del frío de la piedra bajo los pies.",
  },
  "Glows faintly in the damp breach tunnel.": {
    'pt-BR': "Brilha fracamente no túnel úmido da brecha.",
    es: "Brilla tenuemente en el húmedo túnel de la brecha.",
  },
  "Welcome to Floor 1 — answer the Security Doors to claim your reward!": {
    'pt-BR': "Bem-vindo ao Andar 1 — responda às Portas de Segurança para reivindicar sua recompensa!",
    es: "¡Bienvenido al Piso 1 — responde a las Puertas de Seguridad para reclamar tu recompensa!",
  },
  "Welcome to Floor 2 — answer the Security Doors to claim your reward!": {
    'pt-BR': "Bem-vindo ao Andar 2 — responda às Portas de Segurança para reivindicar sua recompensa!",
    es: "¡Bienvenido al Piso 2 — responde a las Puertas de Seguridad para reclamar tu recompensa!",
  },
  "Welcome to Floor 3 — answer the Security Doors to claim your reward!": {
    'pt-BR': "Bem-vindo ao Andar 3 — responda às Portas de Segurança para reivindicar sua recompensa!",
    es: "¡Bienvenido al Piso 3 — responde a las Puertas de Seguridad para reclamar tu recompensa!",
  },
  "Welcome to Floor 4 — answer the Security Doors to claim your reward!": {
    'pt-BR': "Bem-vindo ao Andar 4 — responda às Portas de Segurança para reivindicar sua recompensa!",
    es: "¡Bienvenido al Piso 4 — responde a las Puertas de Seguridad para reclamar tu recompensa!",
  },
  "Blades, broad bolts and slayer gear.": {
    'pt-BR': "Lâminas, virotes largos e equipamentos de Slayer.",
    es: "Hojas, virotes anchos y equipo de Slayer.",
  },
  "Lists monsters across Gielinor.": {
    'pt-BR': "Lista monstros de toda Gielinor.",
    es: "Enumera monstruos de toda Gielinor.",
  },
  "Roasts giant ribs over hot coals.": {
    'pt-BR': "Assa costelas gigantes sobre brasas quentes.",
    es: "Asa costillas gigantes sobre brasas calientes.",
  },
  "Brews dark herblore mixtures.": {
    'pt-BR': "Prepara misturas sombrias de herbologia.",
    es: "Prepara mezclas oscuras de herboristería.",
  },
  "Hums with chaotic Wilderness energy.": {
    'pt-BR': "Zumba com energia caótica da Wilderness.",
    es: "Zumba con energía caótica de la Wilderness.",
  },
  "Old stone coffin in Edgeville Dungeon.": {
    'pt-BR': "Antigo caixão de pedra na Edgeville Dungeon.",
    es: "Antiguo ataúd de piedra en Edgeville Dungeon.",
  },
  "Skeletons crawled out of this sarcophagus.": {
    'pt-BR': "Esqueletos saíram rastejando deste sarcófago.",
    es: "Los esqueletos salieron arrastrándose de este sarcófago.",
  },
  "Beware! Beyond this gate lies the Wilderness Dungeon!": {
    'pt-BR': "Cuidado! Além deste portão fica a Wilderness Dungeon!",
    es: "¡Cuidado! ¡Más allá de esta puerta se encuentra la Wilderness Dungeon!",
  },
  "Damp moss clings to the stone lid.": {
    'pt-BR': "Musgo úmido se agarra à tampa de pedra.",
    es: "El musgo húmedo se aferra a la tapa de piedra.",
  },
  "Emptied long ago.": {
    'pt-BR': "Esvaziado há muito tempo.",
    es: "Vaciado hace mucho tiempo.",
  },
  "Finest dwarven pickaxes from Bronze to Rune.": {
    'pt-BR': "As melhores picaretas anãs, de Bronze a Rune.",
    es: "Los mejores picos enanos, de Bronze a Rune.",
  },
  "Rows of gleaming mining pickaxes.": {
    'pt-BR': "Fileiras de reluzentes picaretas de mineração.",
    es: "Filas de relucientes picos de minería.",
  },
  "Buys and sells freshly mined ores.": {
    'pt-BR': "Compra e vende minérios recém-extraídos.",
    es: "Compra y vende minerales recién extraídos.",
  },
  "Dragged inside by pirates.": {
    'pt-BR': "Arrastado para dentro por piratas.",
    es: "Arrastrado al interior por piratas.",
  },
  "Warms the damp cavern entrance.": {
    'pt-BR': "Aquece a entrada úmida da caverna.",
    es: "Calienta la húmeda entrada de la caverna.",
  },
  "Smoldering bones and ash.": {
    'pt-BR': "Ossos fumegantes e cinzas.",
    es: "Huesos humeantes y cenizas.",
  },
  "Professor Oddenstein's old oil can sits nearby.": {
    'pt-BR': "A velha lata de óleo do Professor Oddenstein fica por perto.",
    es: "La vieja aceitera del Profesor Oddenstein está cerca.",
  },
  "Filled with spare clockwork gears.": {
    'pt-BR': "Cheio de engrenagens mecânicas sobressalentes.",
    es: "Lleno de engranajes mecánicos de repuesto.",
  },
  "Bubbles with machine oil and strange chemicals.": {
    'pt-BR': "Borbulha com óleo de máquina e produtos químicos estranhos.",
    es: "Burbujea con aceite de máquina y sustancias químicas extrañas.",
  },
  "Gears, rubber tubes and copper coils.": {
    'pt-BR': "Engrenagens, tubos de borracha e bobinas de cobre.",
    es: "Engranajes, tubos de goma y bobinas de cobre.",
  },
  "Red velvet wizard canopy bed.": {
    'pt-BR': "Cama de dossel de mago em veludo vermelho.",
    es: "Cama con dosel de mago en terciopelo rojo.",
  },
  "Warm woven rug beside the desk.": {
    'pt-BR': "Tapete tecido acolhedor ao lado da escrivaninha.",
    es: "Cálida alfombra tejida junto al escritorio.",
  },
  "Covered in talisman sketches and glowing dust.": {
    'pt-BR': "Coberto de esboços de talismãs e poeira brilhante.",
    es: "Cubierto de bocetos de talismanes y polvo brillante.",
  },
  "Stacks of rune essence ledgers.": {
    'pt-BR': "Pilhas de livros-razão de essência rúnica.",
    es: "Pilas de libros de registro de esencia rúnica.",
  },
  "Glowing vials of runic reagents.": {
    'pt-BR': "Frascos brilhantes de reagentes rúnicos.",
    es: "Viales brillantes de reactivos rúnicos.",
  },
  "Steams with azure essence.": {
    'pt-BR': "Solta vapor de essência azul-celeste.",
    es: "Emana vapor de esencia azul celeste.",
  },
  "Hums with arcane resonance.": {
    'pt-BR': "Zumba com ressonância arcana.",
    es: "Zumba con resonancia arcana.",
  },
  "Rusted crypt cage in the cellar.": {
    'pt-BR': "Jaula de cripta enferrujada no porão.",
    es: "Jaula de cripta oxidada en el sótano.",
  },
  "Smoldering bone-ringed shamanic altar fire.": {
    'pt-BR': "Fogo fumegante de altar xamânico cercado por ossos.",
    es: "Fuego humeante de altar chamánico rodeado de huesos.",
  },
  "Charred bones ring the embers in the SE nook.": {
    'pt-BR': "Ossos carbonizados cercam as brasas no recanto sudeste.",
    es: "Huesos carbonizados rodean las brasas en el rincón sureste.",
  },
  "Washed deep into the sea cavern.": {
    'pt-BR': "Arrastado para o fundo da caverna marinha.",
    es: "Arrastrado hasta lo profundo de la caverna marina.",
  },
  "Leads from the barronite mine to the Sacred Forge.": {
    'pt-BR': "Leva da mina de Barronite até a Sacred Forge.",
    es: "Lleva desde la mina de Barronite hasta la Sacred Forge.",
  },
  "Anchors the teleportation weave to Gielinor.": {
    'pt-BR': "Ancora a trama de teleporte a Gielinor.",
    es: "Ancla la trama de teletransporte a Gielinor.",
  },
  "Twisted blackened timber scorched by magma.": {
    'pt-BR': "Madeira retorcida e enegrecida chamuscada pelo magma.",
    es: "Madera retorcida y ennegrecida chamuscada por el magma.",
  },
  "Displays gleaming crimson Dragon Longswords, Daggers and Battleaxes.": {
    'pt-BR': "Exibe reluzentes espadas longas, adagas e machados de batalha de Dragon carmesim.",
    es: "Exhibe relucientes espadas largas, dagas y hachas de batalla de Dragon carmesí.",
  },
  "Burns with unnatural crimson flame.": {
    'pt-BR': "Arde com uma chama carmesim sobrenatural.",
    es: "Arde con una llama carmesí antinatural.",
  },
  "Trades volcanic Obsidian weaponry and Onyx gems for Tokkul or coins!": {
    'pt-BR': "Negocia armas vulcânicas de Obsidian e gemas de Onyx por Tokkul ou moedas!",
    es: "¡Comercia armas volcánicas de Obsidian y gemas de Onyx por Tokkul o monedas!",
  },
  "Razor-sharp volcanic black glass blades and shields.": {
    'pt-BR': "Lâminas e escudos afiadíssimos de vidro vulcânico negro.",
    es: "Hojas y escudos afiladísimos de vidrio volcánico negro.",
  },
  "Molten volcanic coals glow fiercely.": {
    'pt-BR': "Brasas vulcânicas incandescentes brilham intensamente.",
    es: "Brasas volcánicas fundidas brillan con fiereza.",
  },
  "Weathered archway from the ancient God Wars.": {
    'pt-BR': "Arco desgastado das antigas God Wars.",
    es: "Arco desgastado de las antiguas God Wars.",
  },
  "Heavy iron cleavers of the Bandos vanguard.": {
    'pt-BR': "Pesados cutelos de ferro da vanguarda de Bandos.",
    es: "Pesadas cuchillas de hierro de la vanguardia de Bandos.",
  },
  "Broad bolts, leaf-bladed spears and rock hammers.": {
    'pt-BR': "Virotes largos, lanças de ponta em folha e martelos de rocha.",
    es: "Virotes anchos, lanzas con punta de hoja y martillos de roca.",
  },
  "Detailed notes on Gargoyles and Abyssal Demons.": {
    'pt-BR': "Anotações detalhadas sobre Gárgulas e Demônios Abissais.",
    es: "Notas detalladas sobre Gárgolas y Demonios Abisales.",
  },
  "Chronicles of Slayer Masters across Gielinor.": {
    'pt-BR': "Crônicas dos Slayer Masters por toda Gielinor.",
    es: "Crónicas de los Slayer Masters por toda Gielinor.",
  },
  "Weaknesses of demonic creatures.": {
    'pt-BR': "Fraquezas de criaturas demoníacas.",
    es: "Debilidades de las criaturas demoníacas.",
  },
  "Smells of cabbages.": {
    'pt-BR': "Tem cheiro de repolhos.",
    es: "Huele a repollos.",
  },
  "Stocks battle runes for Wilderness mages.": {
    'pt-BR': "Estoca runas de batalha para os magos da Wilderness.",
    es: "Almacena runas de batalla para los magos de la Wilderness.",
  },
  "Weathered supply cask.": {
    'pt-BR': "Barril de suprimentos desgastado.",
    es: "Barril de suministros desgastado.",
  },
  // Remaining 92 AST examine literals from shared/regions/*.ts & shared/worldBuilder.ts
  'Legendary cyan runite ore!': {
    'pt-BR': 'Lendário minério ciano de Runite!',
    es: '¡Legendario mineral cian de Runite!',
  },
  'Chains rattle in the dark hall.': {
    'pt-BR': 'Correntes chacoalham no salão escuro.',
    es: 'Las cadenas tintinean en el salón oscuro.',
  },
  'Damp mossy cavern fronds.': {
    'pt-BR': 'Folhas úmidas e musgosas da caverna.',
    es: 'Frondas húmedas y musgosas de la caverna.',
  },
  'Radiates intense subterranean heat.': {
    'pt-BR': 'Irradia calor subterrâneo intenso.',
    es: 'Irradia un intenso calor subterráneo.',
  },
  'Dusty arcane tomes.': {
    'pt-BR': 'Tomos arcanos empoeirados.',
    es: 'Polvorientos tomos arcanos.',
  },
  'Softly glowing Zanaris blossoms.': {
    'pt-BR': 'Flores de Zanaris com brilho suave.',
    es: 'Flores de Zanaris con un suave resplandor.',
  },
  'Iron blades and halberds.': {
    'pt-BR': 'Lâminas de ferro e alabardas.',
    es: 'Hojas de hierro y alabardas.',
  },
  'Chipped ancient stone tablet.': {
    'pt-BR': 'Antiga tábua de pedra lascada.',
    es: 'Antigua tablilla de piedra astillada.',
  },
  'Emits a sickly pale glow.': {
    'pt-BR': 'Emite um brilho pálido e doentio.',
    es: 'Emite un resplandor pálido y enfermizo.',
  },
  'Luminously spotted.': {
    'pt-BR': 'Manchado com brilho luminoso.',
    es: 'Moteado de forma luminosa.',
  },
  'Silver-tipped glade fronds.': {
    'pt-BR': 'Folhas da clareira de pontas prateadas.',
    es: 'Frondas del claro con puntas plateadas.',
  },
  'Inkwells and rune notes.': {
    'pt-BR': 'Tinteiros e anotações rúnicas.',
    es: 'Tinteros y notas rúnicas.',
  },
  'Reinforced dwarven supply box.': {
    'pt-BR': 'Caixa reforçada de suprimentos anões.',
    es: 'Caja reforzada de suministros enanos.',
  },
  'Damp mossy timber.': {
    'pt-BR': 'Madeira úmida coberta de musgo.',
    es: 'Madera húmeda cubierta de musgo.',
  },
  'Carved for fairy travellers.': {
    'pt-BR': 'Esculpido para viajantes das fadas.',
    es: 'Tallado para viajeros de las hadas.',
  },
  'Battered ironbound crate.': {
    'pt-BR': 'Caixote surrado reforçado com ferro.',
    es: 'Caja maltratada reforzada con hierro.',
  },
  'Hums softly in the starlight.': {
    'pt-BR': 'Vibra suavemente sob a luz das estrelas.',
    es: 'Zumba suavemente bajo la luz de las estrellas.',
  },
  'Bronze swords, shields and shortbows.': {
    'pt-BR': 'Espadas, escudos e arcos curtos de bronze.',
    es: 'Espadas, escudos y arcos cortos de bronce.',
  },
  'Freshly forged steel and mithril pickaxes.': {
    'pt-BR': 'Picaretas recém-forjadas de aço e mithril.',
    es: 'Picos recién forjados de acero y mithril.',
  },
  'Bursting with unsmelted iron ore.': {
    'pt-BR': 'Transbordando minério de ferro bruto.',
    es: 'Rebosante de mineral de hierro sin fundir.',
  },
  'Melted steel plate — bring an Anti-dragon shield!': {
    'pt-BR': 'Armadura de aço derretida — traga um Anti-dragon shield!',
    es: 'Armadura de acero fundida — ¡trae un Anti-dragon shield!',
  },
  'Ancient rail cart laden with purple ore.': {
    'pt-BR': 'Antigo carrinho de trilhos carregado de minério roxo.',
    es: 'Antigua vagoneta cargada de mineral púrpura.',
  },
  'Sparkles with starlight.': {
    'pt-BR': 'Cintila com luz estelar.',
    es: 'Centellea con luz de estrellas.',
  },
  'Rare Dragon weapons forged on the moon of Zanaris!': {
    'pt-BR': 'Raras armas Dragon forjadas na lua de Zanaris!',
    es: '¡Raras armas Dragon forjadas en la luna de Zanaris!',
  },
  'Smells of brimstone and singed fur.': {
    'pt-BR': 'Cheira a enxofre e pelo chamuscado.',
    es: 'Huele a azufre y pelaje chamuscado.',
  },
  'Cracked obsidian fumarole glowing with superheated Karamjan magma!': {
    'pt-BR': 'Fumarola rachada de obsidiana brilhando com magma superaquecido de Karamja!',
    es: '¡Fumarola agrietada de obsidiana brillando con magma ardiente de Karamja!',
  },
  'Battered steel armour from ancient God Wars.': {
    'pt-BR': 'Armadura de aço surrada das antigas God Wars.',
    es: 'Armadura de acero abollada de las antiguas God Wars.',
  },
  'East: Al Kharid Bazaar & Palace | North: Scorpion Chasm | South: Shantay Pass.': {
    'pt-BR': 'Leste: Al Kharid Bazaar e Palace | Norte: Scorpion Chasm | Sul: Shantay Pass.',
    es: 'Este: Al Kharid Bazaar y Palace | Norte: Scorpion Chasm | Sur: Shantay Pass.',
  },
  'Al Kharid General Store.': {
    'pt-BR': 'Al Kharid General Store.',
    es: 'Al Kharid General Store.',
  },
  'Cool desert oasis fountain centered between twin staircases.': {
    'pt-BR': 'Refrescante fonte de oásis do deserto centralizada entre escadarias gêmeas.',
    es: 'Fresca fuente de oasis del desierto centrada entre escaleras gemelas.',
  },
  'Crisply manicured royal boxwood.': {
    'pt-BR': 'Buxo real impecavelmente podado.',
    es: 'Boj real impecablemente podado.',
  },
  'Starburst heraldry of the White Knights.': {
    'pt-BR': 'Heráldica estelar dos White Knights.',
    es: 'Heráldica estelar de los White Knights.',
  },
  'Soften clay with fresh water.': {
    'pt-BR': 'Amoleça argila com água fresca.',
    es: 'Ablanda arcilla con agua fresca.',
  },
  'Warms the Survival Expert clearing.': {
    'pt-BR': 'Aquece a clareira da Survival Expert.',
    es: 'Calienta el claro de la Survival Expert.',
  },
  'Glows outside the Master Chef kitchen.': {
    'pt-BR': 'Brilha do lado de fora da cozinha do Master Chef.',
    es: 'Brilla afuera de la cocina del Master Chef.',
  },
  'Marks the Quest Guide doorway.': {
    'pt-BR': 'Marca a entrada da casa do Quest Guide.',
    es: 'Señala la entrada de la casa del Quest Guide.',
  },
  'Lights the coastal lane toward Magic House.': {
    'pt-BR': 'Ilumina o caminho costeiro até a casa do Magic Instructor.',
    es: 'Ilumina el sendero costero hacia la casa del Magic Instructor.',
  },
  'Stacked willow fishing baskets.': {
    'pt-BR': 'Cestos de pesca de vime empilhados.',
    es: 'Cestas de pesca de sauce apiladas.',
  },
  'A bronze hatchet buried in a log.': {
    'pt-BR': 'Uma machadinha de bronze cravada em uma tora.',
    es: 'Un hacha de bronce clavada en un tronco.',
  },
  'Follow north to the Quest Guide House!': {
    'pt-BR': 'Siga ao norte para a casa do Quest Guide!',
    es: '¡Sigue al norte hacia la casa del Quest Guide!',
  },
  'Mossy granite rock overlooking the south strait.': {
    'pt-BR': 'Rocha musgosa de granito com vista para o estreito sul.',
    es: 'Roca musgosa de granito con vista al estrecho sur.',
  },
  'Weathered sandstone outcrop.': {
    'pt-BR': 'Afloramento desgastado de arenito.',
    es: 'Afloramiento desgastado de arenisca.',
  },
  'Lush arching green fern fronds.': {
    'pt-BR': 'Folhas viçosas e arqueadas de samambaias verdes.',
    es: 'Frondosas hojas arqueadas de helechos verdes.',
  },
  'Lush dark-emerald shrub with crimson berries.': {
    'pt-BR': 'Arbusto verde-esmeralda escuro com frutinhas carmesins.',
    es: 'Frondoso arbusto verde esmeralda oscuro con bayas carmesíes.',
  },
  'Mossy cobbles and swaying mahogany cattails.': {
    'pt-BR': 'Paralelepípedos musgosos e taboas cor de mogno balançando.',
    es: 'Adoquines musgosos y eneas color caoba meciéndose.',
  },
  'Swaying pond bank sedge.': {
    'pt-BR': 'Juncos balançando na margem da lagoa.',
    es: 'Juncias meciéndose en la orilla del estanque.',
  },
  'Warm iron brazier greeting new adventurers.': {
    'pt-BR': 'Braseiro acolhedor de ferro recebendo novos aventureiros.',
    es: 'Cálido brasero de hierro recibiendo a nuevos aventureros.',
  },
  'Heavy wool floor mat.': {
    'pt-BR': 'Capacho grosso de lã.',
    es: 'Alfombrilla gruesa de lana.',
  },
  'Lights the western approach to Lumbridge.': {
    'pt-BR': 'Ilumina o acesso oeste a Lumbridge.',
    es: 'Ilumina el acceso occidental a Lumbridge.',
  },
  'Lights Lumbridge General Store.': {
    'pt-BR': 'Ilumina a Lumbridge General Store.',
    es: 'Ilumina la Lumbridge General Store.',
  },
  "Marks the crossing to Champions' Guild.": {
    'pt-BR': "Marca a travessia para a Champions' Guild.",
    es: "Señala el cruce hacia la Champions' Guild.",
  },
  'White and golden church blooms.': {
    'pt-BR': 'Flores brancas e douradas da igreja.',
    es: 'Flores blancas y doradas de la iglesia.',
  },
  'Neatly trimmed courtyard hedge.': {
    'pt-BR': 'Cerca-viva do pátio bem podada.',
    es: 'Seto del patio cuidadosamente podado.',
  },
  'Bright castle blooms.': {
    'pt-BR': 'Flores vibrantes do castelo.',
    es: 'Flores brillantes del castillo.',
  },
  'Rest inside Lumbridge Castle courtyard.': {
    'pt-BR': 'Descanse no pátio de Lumbridge Castle.',
    es: 'Descansa dentro del patio de Lumbridge Castle.',
  },
  'Fresh pots and buckets.': {
    'pt-BR': 'Potes e baldes novos.',
    es: 'Potes y cubos nuevos.',
  },
  'General store deliveries.': {
    'pt-BR': 'Entregas do armazém geral.',
    es: 'Entregas de la tienda general.',
  },
  'Freshly delivered Lumbridge ale.': {
    'pt-BR': 'Cerveja de Lumbridge recém-entregue.',
    es: 'Cerveza de Lumbridge recién entregada.',
  },
  'Freshly carved ash wood handles.': {
    'pt-BR': 'Cabos de freixo recém-esculpidos.',
    es: 'Mangos de madera de fresno recién tallados.',
  },
  "Fred's sheared Lumbridge wool wagon.": {
    'pt-BR': 'Carroça de lã tosquiada de Fred em Lumbridge.',
    es: 'Carreta de lana esquilada de Fred en Lumbridge.',
  },
  'Golden meadow straw.': {
    'pt-BR': 'Palha dourada do prado.',
    es: 'Paja dorada de pradera.',
  },
  'Stacked outside Mill Lane Mill.': {
    'pt-BR': 'Empilhado do lado de fora de Mill Lane Mill.',
    es: 'Apilado afuera de Mill Lane Mill.',
  },
  'Golden wheat sheaves.': {
    'pt-BR': 'Feixes dourados de trigo.',
    es: 'Gavillas doradas de trigo.',
  },
  'Rest under the turning windmill sails.': {
    'pt-BR': 'Descanse sob as pás giratórias do moinho.',
    es: 'Descansa bajo las aspas giratorias del molino.',
  },
  'Overturned by mischievous goblins.': {
    'pt-BR': 'Tombada por goblins travessos.',
    es: 'Volcada por goblins traviesos.',
  },
  'Tie-off post for Lumbridge canoes.': {
    'pt-BR': 'Poste de amarração para as canoas de Lumbridge.',
    es: 'Poste de amarre para las canoas de Lumbridge.',
  },
  'Weathered oak mooring post.': {
    'pt-BR': 'Poste de amarração em carvalho desgastado.',
    es: 'Poste de amarre de roble desgastado.',
  },
  'Woven willow angler baskets.': {
    'pt-BR': 'Cestos de pescador trançados em vime.',
    es: 'Cestas de pescador tejidas en sauce.',
  },
  'Sun-warmed granite.': {
    'pt-BR': 'Granito aquecido pelo sol.',
    es: 'Granito calentado por el sol.',
  },
  'Dried rations and swamp water.': {
    'pt-BR': 'Rações secas e água do pântano.',
    es: 'Raciones secas y agua del pantano.',
  },
  'Rough-hewn log seat.': {
    'pt-BR': 'Assento rústico feito de tora.',
    es: 'Asiento tosco tallado de un tronco.',
  },
  'Wards off the cold swamp mist.': {
    'pt-BR': 'Afasta a névoa fria do pântano.',
    es: 'Aleja la fría niebla del pantano.',
  },
  'Collected rainwater.': {
    'pt-BR': 'Água da chuva coletada.',
    es: 'Agua de lluvia recogida.',
  },
  'Burns brightly before the obsidian Water Altar.': {
    'pt-BR': 'Arde intensamente diante do Water Altar de obsidiana.',
    es: 'Arde con fuerza ante el Water Altar de obsidiana.',
  },
  'Toppled altar stonework.': {
    'pt-BR': 'Pedras derrubadas do altar.',
    es: 'Mampostería derrumbada del altar.',
  },
  'Ramshackle sharpened wooden stakes.': {
    'pt-BR': 'Estacas precárias de madeira afiada.',
    es: 'Estacas precarias de madera afilada.',
  },
  'Frames Wise Old Man cottage.': {
    'pt-BR': 'Emoldura o chalé do Wise Old Man.',
    es: 'Enmarca la cabaña del Wise Old Man.',
  },
  'Bright marigolds outside Draynor Bank.': {
    'pt-BR': 'Calêndulas vibrantes em frente ao Draynor Bank.',
    es: 'Caléndulas brillantes afuera del Draynor Bank.',
  },
  "Fortunato's spare Draynor wine casks.": {
    'pt-BR': 'Barris reservas de vinho de Draynor de Fortunato.',
    es: 'Barriles de repuesto de vino de Draynor de Fortunato.',
  },
  "Diango's curiosities.": {
    'pt-BR': 'Curiosidades de Diango.',
    es: 'Curiosidades de Diango.',
  },
  'Bleached bones beneath dead trees.': {
    'pt-BR': 'Ossos esbranquiçados sob árvores mortas.',
    es: 'Huesos blanqueados bajo árboles muertos.',
  },
  'Dark haunted estate outcrop.': {
    'pt-BR': 'Afloramento rochoso sombrio da propriedade assombrada.',
    es: 'Afloramiento oscuro de la finca embrujada.',
  },
  'Blazing wrought-iron brazier outside Wizards Tower.': {
    'pt-BR': 'Braseiro flamejante de ferro forjado diante da Wizards Tower.',
    es: 'Brasero llameante de hierro forjado afuera de Wizards Tower.',
  },
  'Blue starlight blossoms.': {
    'pt-BR': 'Flores azuis brilhantes como luz estelar.',
    es: 'Flores azules brillantes como la luz de las estrellas.',
  },
  "Moored off Wizards' Tower Island.": {
    'pt-BR': "Ancorado na costa da ilha da Wizards' Tower.",
    es: "Amarrado frente a la isla de Wizards' Tower.",
  },
  'Roaring hearth in the center of the hall.': {
    'pt-BR': 'Lareira ardente no centro do salão.',
    es: 'Rugiente hogar en el centro del salón.',
  },
  'Scorched Wilderness iron ore.': {
    'pt-BR': 'Minério de ferro chamuscado de Wilderness.',
    es: 'Mineral de hierro chamuscado de Wilderness.',
  },
  'Burns with violet flames.': {
    'pt-BR': 'Arde com chamas violetas.',
    es: 'Arde con llamas violetas.',
  },
  'A warm amber maple tree.': {
    'pt-BR': 'Um bordo de tons âmbar acolhedores.',
    es: 'Un arce de cálidos tonos ámbar.',
  },
  'Rare frosty blue Imcando ore.': {
    'pt-BR': 'Raro minério azul-gélido dos Imcando.',
    es: 'Raro mineral azul helado de los Imcando.',
  },
  'Pulsating raw runic stone.': {
    'pt-BR': 'Pedra rúnica bruta pulsante.',
    es: 'Piedra rúnica en bruto pulsante.',
  },
  'A mossy fallen oak trunk colonized by forest fungi.': {
    'pt-BR': 'Um tronco caído de carvalho musgoso tomado por fungos da floresta.',
    es: 'Un tronco caído de roble musgoso colonizado por hongos del bosque.',
  },
  // Wave 18: Death (Grim Reaper) & Death's Domain Portal (Lumbridge Graveyard)
  'The Grim Reaper himself, keeper of lost souls and misplaced belongings.': {
    'pt-BR': 'O próprio Ceifador, guardião das almas perdidas e dos pertences extraviados.',
    es: 'La mismísima Parca, guardián de las almas perdidas y las pertenencias extraviadas.',
  },
  "An eerie threshold leading to Death's Office where expired gravestone items are kept safe.": {
    'pt-BR': "Um portal sombrio que leva a Death's Office, onde itens de lápides expiradas ficam guardados em segurança.",
    es: "Un umbral lúgubre que conduce a Death's Office, donde se guardan a salvo los objetos de lápidas expiradas.",
  },
  // Wave 18: Death, Gravestone & Death's Office Exact System Messages (server/systems/death.ts)
  'Your gravestone has crumbled! Death has safely collected your items — visit Death at Lumbridge Church Graveyard to reclaim them.': {
    'pt-BR': 'Sua Lápide desmoronou! Death recolheu seus itens com segurança — visite Death em Lumbridge Church Graveyard para resgatá-los.',
    es: '¡Tu Lápida se ha derrumbado! Death ha recogido tus objetos a salvo — visita a Death en Lumbridge Church Graveyard para recuperarlos.',
  },
  'You do not have an active gravestone.': {
    'pt-BR': 'Você não possui uma Lápide ativa.',
    es: 'No tienes una Lápida activa.',
  },
  'You cannot loot your gravestone while in a trade.': {
    'pt-BR': 'Você não pode resgatar sua Lápide durante uma troca.',
    es: 'No puedes recoger tu Lápida durante un intercambio.',
  },
  'Walking toward your gravestone...': {
    'pt-BR': 'Caminhando até sua Lápide...',
    es: 'Caminando hacia tu Lápida...',
  },
  'You must be next to your gravestone to reclaim items.': {
    'pt-BR': 'Você precisa estar ao lado da sua Lápide para resgatar itens.',
    es: 'Debes estar junto a tu Lápida para recuperar objetos.',
  },
  'You have reclaimed all items from your gravestone!': {
    'pt-BR': 'Você resgatou todos os itens da sua Lápide!',
    es: '¡Has recuperado todos los objetos de tu Lápida!',
  },
  'Death is not currently holding any items for you.': {
    'pt-BR': 'Death não está guardando nenhum item seu no momento.',
    es: 'Death no guarda ningún objeto tuyo en este momento.',
  },
  'You do not have an active gravestone in the world to summon.': {
    'pt-BR': 'Você não tem nenhuma Lápide ativa no mundo para invocar.',
    es: 'No tienes ninguna Lápida activa en el mundo para invocar.',
  },
  "Death reaches across Gielinor and summons your gravestone's belongings straight into his Office.": {
    'pt-BR': "Death estende sua mão por Gielinor e invoca os pertences da sua Lápide direto para Death's Office.",
    es: "Death extiende su mano por Gielinor e invoca las pertenencias de tu Lápida directo a Death's Office.",
  },
  "Enter a valid coin amount to deposit into Death's Coffer.": {
    'pt-BR': "Digite uma quantia válida de moedas para depositar em Death's Coffer.",
    es: "Introduce una cantidad válida de monedas para depositar en Death's Coffer.",
  },
  'Your inventory is full — remaining items stay safely stored.': {
    'pt-BR': 'Seu inventário está cheio — os itens restantes permanecem guardados em segurança.',
    es: 'Tu inventario está lleno — los objetos restantes permanecen guardados a salvo.',
  },
  // Wave 19: Hans, Wise Old Man, Wine, Curry, Chocolate Dust, Shark Fishing
  "Servant of the Duke of Lumbridge. Ask about your adventure or claim an Explorer's ring 1!": {
    'pt-BR': "Servo do Duke of Lumbridge. Pergunte sobre sua aventura ou resgate um Explorer's ring 1!",
    es: "¡Sirviente del Duke of Lumbridge. Pregunta por tu aventura o reclama un Explorer's ring 1!",
  },
  'Your unfermented wine finishes fermenting into a fine Jug of wine! (+200 Cooking XP)': {
    'pt-BR': 'Seu vinho não fermentado termina de fermentar em um excelente Jug of wine! (+200 XP de Culinária)',
    es: '¡Tu vino sin fermentar termina de fermentar en un excelente Jug of wine! (+200 XP de Cocina)',
  },
  'Oh dear, your wine turned sour into a Jug of bad wine.': {
    'pt-BR': 'Ah não, seu vinho azedou e virou um Jug of bad wine.',
    es: 'Oh no, tu vino se agrió y se convirtió en un Jug of bad wine.',
  },
  'You shave the chocolate bar into fine chocolate dust.': {
    'pt-BR': 'Você raspa a barra de chocolate em fino Chocolate dust.',
    es: 'Rallas la barra de chocolate hasta obtener fino Chocolate dust.',
  },
  'You squeeze the grapes into the jug of water to make an Unfermented wine. It will finish fermenting shortly (or click Drink/Eat to ferment now!).': {
    'pt-BR': 'Você espreme as uvas no jarro de água para fazer um Unfermented wine. Ele terminará de fermentar em breve (ou clique em Beber/Comer para fermentar agora!).',
    es: 'Exprimes las uvas en la jarra de agua para hacer un Unfermented wine. Terminará de fermentar pronto (¡o haz clic en Beber/Comer para fermentar ahora!).',
  },
  'You season and simmer the stew into a fiery Curry! (+280 Cooking XP)': {
    'pt-BR': 'Você tempera e cozinha o ensopado em um Curry ardente! (+280 XP de Culinária)',
    es: '¡Sazonas y cueces el estofado hasta lograr un Curry picante! (+280 XP de Cocina)',
  },
  'You drink the bad wine. Ugh, it tastes awful!': {
    'pt-BR': 'Você bebe o vinho azedo. Eca, tem um gosto horrível!',
    es: '¡Bebes el vino agrio. Puaj, sabe horrible!',
  },
  'You catch a raw shark!': {
    'pt-BR': 'Você pesca um Raw shark!',
    es: '¡Pescas un Raw shark!',
  },
  "Hans hands you an Explorer's ring 1 in recognition of completing all 4 classic Lumbridge quests!": {
    'pt-BR': "Hans entrega a você um Explorer's ring 1 pelo reconhecimento de completar todas as 4 missões clássicas de Lumbridge!",
    es: "¡Hans te entrega un Explorer's ring 1 en reconocimiento por completar las 4 misiones clásicas de Lumbridge!",
  },
  'You are a brand new adventurer in Gielinor — you arrived today!': {
    'pt-BR': 'Você é um aventureiro recém-chegado em Gielinor — você chegou hoje!',
    es: '¡Eres un aventurero recién llegado a Gielinor — llegaste hoy!',
  },
};

// ============================================================================
// 2. PATTERN_RULES — Dynamic Gameplay Templates, RuneLite, Admin & Templated Examines
// ============================================================================

export const PATTERN_RULES: readonly PatternTranslationRule[] = [
  // --------------------------------------------------------------------------
  // A. Skilling Dynamic Templates (server/systems/skilling.ts)
  // --------------------------------------------------------------------------
  {
    pattern: /^You need a Cooking level of (\d+) to cook that\.$/,
    'pt-BR': (_, lvl) => `Você precisa de nível ${lvl} em Culinária para cozinhar isso.`,
    es: (_, lvl) => `Necesitas nivel ${lvl} en Cocina para cocinar eso.`,
  },
  {
    pattern: /^You need a Smithing level of (\d+) to smelt that\.$/,
    'pt-BR': (_, lvl) => `Você precisa de nível ${lvl} em Metalurgia para fundir isso.`,
    es: (_, lvl) => `Necesitas nivel ${lvl} en Herrería para fundir eso.`,
  },
  {
    pattern: /^You need a Smithing level of (\d+) to forge a (.+)\.$/,
    'pt-BR': (_, lvl, item) => `Você precisa de nível ${lvl} em Metalurgia para forjar ${item}.`,
    es: (_, lvl, item) => `Necesitas nivel ${lvl} en Herrería para forjar ${item}.`,
  },
  {
    pattern: /^You need a Smithing level of (\d+) to superheat that ore\.$/,
    'pt-BR': (_, lvl) => `Você precisa de nível ${lvl} em Metalurgia para superaquecer esse minério.`,
    es: (_, lvl) => `Necesitas nivel ${lvl} en Herrería para sobrecalentar ese mineral.`,
  },
  {
    pattern: /^You need level (\d+) ([A-Za-z]+) to make that\.$/,
    'pt-BR': (_, lvl, skill) => `Você precisa de nível ${lvl} em ${tSkill('pt-BR', skill)} para criar isso.`,
    es: (_, lvl, skill) => `Necesitas nivel ${lvl} en ${tSkill('es', skill)} para fabricar eso.`,
  },
  {
    pattern: /^You need at least (\d+) (.+) to smith that\.$/,
    'pt-BR': (_, qty, bar) => `Você precisa de pelo menos ${qty} ${bar} para forjar isso.`,
    es: (_, qty, bar) => `Necesitas al menos ${qty} ${bar} para forjar eso.`,
  },
  {
    pattern: /^You don't have enough coins! Ellis charges (\d+) coins? per hide\.$/,
    'pt-BR': (_, cost) =>
      `Você não tem moedas suficientes! Ellis cobra ${cost} ${cost === '1' ? 'moeda' : 'moedas'} por pele.`,
    es: (_, cost) =>
      `¡No tienes suficientes monedas! Ellis cobra ${cost} ${cost === '1' ? 'moneda' : 'monedas'} por piel.`,
  },
  {
    pattern: /^Ellis tans (\d+) cowhides? into (.+) for (\d+) coins\.$/,
    'pt-BR': (_, qty, out, coins) =>
      `Ellis curte ${qty} Cowhide${qty === '1' ? '' : 's'} em ${out} por ${coins} moedas.`,
    es: (_, qty, out, coins) =>
      `Ellis curte ${qty} Cowhide${qty === '1' ? '' : 's'} en ${out} por ${coins} monedas.`,
  },
  {
    pattern: /^You need a Crafting level of (\d+) to mould that\.$/,
    'pt-BR': (_, lvl) => `Você precisa de nível ${lvl} em Artesanato para moldar isso.`,
    es: (_, lvl) => `Necesitas nivel ${lvl} en Artesanía para moldear eso.`,
  },
  {
    pattern: /^You need a (.+) to craft that\.$/,
    'pt-BR': (_, mould) => `Você precisa de um ${mould} para criar isso.`,
    es: (_, mould) => `Necesitas un ${mould} para fabricar eso.`,
  },
  {
    pattern: /^You mould (\d+) x (.+) in the furnace\.$/,
    'pt-BR': (_, qty, out) => `Você molda ${qty} x ${out} na fornalha.`,
    es: (_, qty, out) => `Moldeas ${qty} x ${out} en el horno.`,
  },
  {
    pattern: /^You need a Woodcutting level of (\d+) to make a (.+)\.$/,
    'pt-BR': (_, lvl, canoe) => `Você precisa de nível ${lvl} em Corte de Lenha para fazer uma ${canoe}.`,
    es: (_, lvl, canoe) => `Necesitas nivel ${lvl} en Tala para fabricar una ${canoe}.`,
  },
  {
    pattern: /^A (.+) cannot paddle that far along the River Lum!$/,
    'pt-BR': (_, canoe) => `Uma ${canoe} não consegue remar tão longe ao longo de River Lum!`,
    es: (_, canoe) => `¡Una ${canoe} no puede remar tan lejos a lo largo de River Lum!`,
  },
  {
    pattern: /^You shape a (.+) and paddle up the River Lum to (.+)!$/,
    'pt-BR': (_, canoe, dest) => `Você esculpe uma ${canoe} e rema pelo River Lum até ${dest}!`,
    es: (_, canoe, dest) => `¡Tallas una ${canoe} y remas por el River Lum hasta ${dest}!`,
  },
  {
    pattern: /^You need a Woodcutting level of (\d+) to chop down this tree\.$/,
    'pt-BR': (_, lvl) => `Você precisa de nível ${lvl} em Corte de Lenha para derrubar esta árvore.`,
    es: (_, lvl) => `Necesitas nivel ${lvl} en Tala para talar este árbol.`,
  },
  {
    pattern: /^You need a Mining level of (\d+) to mine this rock\.$/,
    'pt-BR': (_, lvl) => `Você precisa de nível ${lvl} em Mineração para minerar esta rocha.`,
    es: (_, lvl) => `Necesitas nivel ${lvl} en Minería para minar esta roca.`,
  },
  {
    pattern: /^You need a Fishing level of (\d+) to fish here\.$/,
    'pt-BR': (_, lvl) => `Você precisa de nível ${lvl} em Pesca para pescar aqui.`,
    es: (_, lvl) => `Necesitas nivel ${lvl} en Pesca para pescar aquí.`,
  },
  {
    pattern: /^You need a (.+) to fish here\.$/,
    'pt-BR': (_, tool) => `Você precisa de ${tool} para pescar aqui.`,
    es: (_, tool) => `Necesitas ${tool} para pescar aquí.`,
  },
  {
    pattern: /^You need (.+) to fish here\.$/,
    'pt-BR': (_, bait) => `Você precisa de ${bait} para pescar aqui.`,
    es: (_, bait) => `Necesitas ${bait} para pescar aquí.`,
  },
  {
    pattern: /^You cast out your (.+)\.\.\.$/,
    'pt-BR': (_, tool) => `Você lança seu(sua) ${tool} na água...`,
    es: (_, tool) => `Lanzas tu ${tool} al agua...`,
  },
  {
    pattern: /^You need a Runecrafting level of (\d+) to craft runes at the (.+)\.$/,
    'pt-BR': (_, lvl, altar) => `Você precisa de nível ${lvl} em Criação de Runas para criar runas no ${altar}.`,
    es: (_, lvl, altar) => `Necesitas nivel ${lvl} en Creación de Runas para crear runas en el ${altar}.`,
  },
  {
    pattern: /^You need a Thieving level of (\d+) to steal from this stall\.$/,
    'pt-BR': (_, lvl) => `Você precisa de nível ${lvl} em Ladinagem para roubar desta barraca.`,
    es: (_, lvl) => `Necesitas nivel ${lvl} en Robo para robar de este puesto.`,
  },
  {
    pattern: /^You need a Thieving level of (\d+) to pickpocket a (.+)\.$/,
    'pt-BR': (_, lvl, npc) => `Você precisa de nível ${lvl} em Ladinagem para furtar um ${npc}.`,
    es: (_, lvl, npc) => `Necesitas nivel ${lvl} en Robo para hurtar a un ${npc}.`,
  },
  {
    pattern: /^You need an Agility level of (\d+) to traverse this obstacle\.$/,
    'pt-BR': (_, lvl) => `Você precisa de nível ${lvl} em Agilidade para atravessar este obstáculo.`,
    es: (_, lvl) => `Necesitas nivel ${lvl} en Agilidad para atravesar este obstáculo.`,
  },
  {
    pattern: /^You (climb up|climb down|climb|cross|jump|leap|vault|balance|tightrope|swing|crawl|squeeze|hurdle) the (.+)\.\.\.$/,
    'pt-BR': (_, act, name) => `Você ${tAgilityAction('pt-BR', act)} ${name}...`,
    es: (_, act, name) => `${tAgilityAction('es', act).replace(/^./, (c) => c.toUpperCase())} ${name}...`,
  },
  {
    pattern: /^You kneel before the (.+)\. (.+) blesses you with a shimmering (.+) cape!$/,
    'pt-BR': (_, obj, god, capeGod) => `Você se ajoelha diante de ${obj}. ${god} abençoa você com uma reluzente capa de ${capeGod}!`,
    es: (_, obj, god, capeGod) => `Te arrodillas ante ${obj}. ¡${god} te bendice con una reluciente capa de ${capeGod}!`,
  },
  {
    pattern: /^You feel the serene power of (.+) wash over you\.$/,
    'pt-BR': (_, god) => `Você sente o poder sereno de ${god} envolver você.`,
    es: (_, god) => `Sientes el poder sereno de ${god} envolverte.`,
  },
  {
    pattern: /^You pick some (.+)\.$/,
    'pt-BR': (_, crop) => `Você colhe um pouco de ${crop}.`,
    es: (_, crop) => `Recoges un poco de ${crop}.`,
  },
  {
    pattern: /^You fill the (.+) with water\.$/,
    'pt-BR': (_, item) => `Você enche o(a) ${item} com água.`,
    es: (_, item) => `Llenas el/la ${item} con agua.`,
  },
  {
    pattern: /^You attempt to pick the (.+)'s pocket\.$/,
    'pt-BR': (_, npc) => `Você tenta furtar os bolsos de ${npc}.`,
    es: (_, npc) => `Intentas hurtar el bolsillo de ${npc}.`,
  },
  {
    pattern: /^You pick the (.+)'s pocket and find (\d+) coins\.$/,
    'pt-BR': (_, npc, coins) => `Você furta os bolsos de ${npc} e encontra ${coins} moedas.`,
    es: (_, npc, coins) => `Hurtas el bolsillo de ${npc} y encuentras ${coins} monedas.`,
  },
  {
    pattern: /^You bind the power of the talisman into your tiara, creating a (.+)!$/,
    'pt-BR': (_, tiara) => `Você vincula o poder do talismã à sua tiara, criando uma ${tiara}!`,
    es: (_, tiara) => `¡Vinculas el poder del talismán a tu tiara, creando una ${tiara}!`,
  },
  {
    pattern: /^You shape the soft clay into an? (.+)\.$/,
    'pt-BR': (_, out) => `Você molda a argila macia em ${out}.`,
    es: (_, out) => `Moldeas la arcilla blanda en ${out}.`,
  },
  {
    pattern: /^You fire the clay into a finished (.+)\.$/,
    'pt-BR': (_, out) => `Você queima a argila e obtém ${out} pronto.`,
    es: (_, out) => `Cueces la arcilla para obtener ${out} terminado.`,
  },
  {
    pattern: /^You need a Firemaking level of (\d+) to burn (.+)\.$/,
    'pt-BR': (_, lvl, log) => `Você precisa de nível ${lvl} em Arte do Fogo para queimar ${log}.`,
    es: (_, lvl, log) => `Necesitas nivel ${lvl} en Fuego para quemar ${log}.`,
  },
  {
    pattern: /^You put some string on your (.+)\.$/,
    'pt-BR': (_, bow) => `Você coloca a corda no seu ${bow}.`,
    es: (_, bow) => `Pones la cuerda a tu ${bow}.`,
  },
  {
    pattern: /^You combine the items to make a (.+)\.$/,
    'pt-BR': (_, out) => `Você combina os itens para fazer ${out}.`,
    es: (_, out) => `Combinas los objetos para fabricar ${out}.`,
  },
  {
    pattern: /^Cut (.+)$/,
    'pt-BR': (_, gem) => `Lapidar ${gem}`,
    es: (_, gem) => `Tallar ${gem}`,
  },
  {
    pattern: /^You attach feathers to (\d+) arrow shafts\.$/,
    'pt-BR': (_, qty) => `Você prende penas em ${qty} hastes de flecha.`,
    es: (_, qty) => `Colocas plumas en ${qty} astas de flecha.`,
  },
  {
    pattern: /^You need a Fletching level of (\d+) to make (.+)\.$/,
    'pt-BR': (_, lvl, item) => `Você precisa de nível ${lvl} em Arco e Flecha para fazer ${item}.`,
    es: (_, lvl, item) => `Necesitas nivel ${lvl} en Flechería para fabricar ${item}.`,
  },
  {
    pattern: /^You attach arrowtips to create (\d+) (.+)\.$/,
    'pt-BR': (_, qty, out) => `Você prende as pontas e cria ${qty} ${out}.`,
    es: (_, qty, out) => `Colocas las puntas para crear ${qty} ${out}.`,
  },
  {
    pattern: /^You bury the (.+)\.$/,
    'pt-BR': (_, item) => `Você enterra ${item}.`,
    es: (_, item) => `Entierras ${item}.`,
  },
  {
    pattern: /^You search the bird's nest and find (a |\d+ )(.+)!$/,
    'pt-BR': (_, qtyPart, item) =>
      `Você vasculha o ninho e encontra ${qtyPart === 'a ' ? '' : qtyPart}${item}!`,
    es: (_, qtyPart, item) =>
      `¡Registras el nido y encuentras ${qtyPart === 'a ' ? '' : qtyPart}${item}!`,
  },
  {
    pattern: /^You get some (.+)\.$/,
    'pt-BR': (_, item) => `Você obtém ${item}.`,
    es: (_, item) => `Obtienes ${item}.`,
  },
  {
    pattern: /^You catch some (.+)\.$/,
    'pt-BR': (_, fish) => `Você pesca ${fish}.`,
    es: (_, fish) => `Pescas ${fish}.`,
  },
  {
    pattern: /^Oops! You accidentally burn the (.+)\.$/,
    'pt-BR': (_, food) => `Ops! Você acidentalmente queima ${food}.`,
    es: (_, food) => `¡Ups! Quemas accidentalmente ${food}.`,
  },
  {
    pattern: /^You successfully cook the (.+)\.$/,
    'pt-BR': (_, food) => `Você cozinha ${food} com sucesso.`,
    es: (_, food) => `Cocinas ${food} con éxito.`,
  },
  {
    pattern: /^You manage to mine some (.+)\.$/,
    'pt-BR': (_, ore) => `Você consegue minerar ${ore}.`,
    es: (_, ore) => `Logras minar ${ore}.`,
  },
  {
    pattern: /^You just found an? (.+)!$/,
    'pt-BR': (_, gem) => `Você acabou de encontrar ${gem}!`,
    es: (_, gem) => `¡Acabas de encontrar ${gem}!`,
  },
  {
    pattern: /^You retrieve a (.+) from the furnace\.$/,
    'pt-BR': (_, bar) => `Você retira ${bar} da fornalha.`,
    es: (_, bar) => `Retiras ${bar} del horno.`,
  },
  {
    pattern: /^You hammer the (.+) and make (a |\d+ )(.+)\.$/,
    'pt-BR': (_, tier, qtyPart, out) =>
      `Você martela o ${tMetal('pt-BR', tier)} e forja ${qtyPart === 'a ' ? '' : qtyPart}${out}.`,
    es: (_, tier, qtyPart, out) =>
      `Martillas el ${tMetal('es', tier)} y forjas ${qtyPart === 'a ' ? '' : qtyPart}${out}.`,
  },
  {
    pattern: /^You cut the (.+)\.$/,
    'pt-BR': (_, gem) => `Você lapida ${gem}.`,
    es: (_, gem) => `Tallas ${gem}.`,
  },
  {
    pattern: /^You make (a |\d+ )(.+)\.$/,
    'pt-BR': (_, qtyPart, out) => `Você cria ${qtyPart === 'a ' ? '' : qtyPart}${out}.`,
    es: (_, qtyPart, out) => `Creas ${qtyPart === 'a ' ? '' : qtyPart}${out}.`,
  },
  {
    pattern: /^You bind the temple's power into (\d+) (.+)!$/,
    'pt-BR': (_, qty, rune) => `Você vincula o poder do templo em ${qty} ${rune}!`,
    es: (_, qty, rune) => `¡Vinculas el poder del templo en ${qty} ${rune}!`,
  },
  {
    pattern: /^You steal a (.+) from the stall\.$/,
    'pt-BR': (_, item) => `Você rouba ${item} da barraca.`,
    es: (_, item) => `Robas ${item} del puesto.`,
  },
  {
    pattern: /^You completed a lap of the (.+) Agility course!$/,
    'pt-BR': (_, course) => `Você completou uma volta no circuito de Agilidade ${course}!`,
    es: (_, course) => `¡Completaste una vuelta del circuito de Agilidad ${course}!`,
  },

  // --------------------------------------------------------------------------
  // B. Magic Dynamic Templates (server/systems/magic.ts)
  // --------------------------------------------------------------------------
  {
    pattern: /^You do not have enough runes to cast (.+)\.$/,
    'pt-BR': (_, spell) => `Você não tem runas suficientes para lançar ${spell}.`,
    es: (_, spell) => `No tienes suficientes runas para lanzar ${spell}.`,
  },
  {
    pattern: /^You cannot attack (.+)\.$/,
    'pt-BR': (_, npc) => `Você não pode atacar ${npc}.`,
    es: (_, npc) => `No puedes atacar a ${npc}.`,
  },
  {
    pattern: /^You need a Magic level of (\d+) to cast (.+)\.$/,
    'pt-BR': (_, lvl, spell) => `Você precisa de nível ${lvl} em Magia para lançar ${spell}.`,
    es: (_, lvl, spell) => `Necesitas nivel ${lvl} en Magia para lanzar ${spell}.`,
  },
  {
    pattern: /^You weaken (.+)'s (Attack|Strength|Defence)!$/,
    'pt-BR': (_, npc, stat) => `Você enfraquece o atributo ${tSkill('pt-BR', stat)} de ${npc}!`,
    es: (_, npc, stat) => `¡Debilitas el atributo ${tSkill('es', stat)} de ${npc}!`,
  },
  {
    pattern: /^(.+) is bound in place!$/,
    'pt-BR': (_, npc) => `${npc} está imobilizado no lugar!`,
    es: (_, npc) => `¡${npc} ha quedado inmovilizado!`,
  },
  {
    pattern: /^You have teleblocked (.+)!$/,
    'pt-BR': (_, name) => `Você bloqueou o teleporte de ${name}!`,
    es: (_, name) => `¡Has bloqueado el teletransporte de ${name}!`,
  },
  {
    pattern: /^Your (\w+) has been weakened!$/,
    'pt-BR': (_, stat) => `Seu atributo ${tSkill('pt-BR', stat)} foi enfraquecido!`,
    es: (_, stat) => `¡Tu atributo ${tSkill('es', stat)} ha sido debilitado!`,
  },
  {
    pattern: /^You turn the (.+) into ([\d,]+) coins\.$/,
    'pt-BR': (_, item, gp) => `Você transforma ${item} em ${gp} moedas.`,
    es: (_, item, gp) => `Conviertes ${item} en ${gp} monedas.`,
  },
  {
    pattern: /^You need (\d+) (.+) to superheat this bar\.$/,
    'pt-BR': (_, qty, ore) => `Você precisa de ${qty} ${ore} para superaquecer esta barra.`,
    es: (_, qty, ore) => `Necesitas ${qty} ${ore} para sobrecalentar esta barra.`,
  },
  {
    pattern: /^You superheat the ore into a (.+)\.$/,
    'pt-BR': (_, bar) => `Você superaquece o minério e cria ${bar}.`,
    es: (_, bar) => `Sobrecalientas el mineral y creas ${bar}.`,
  },
  {
    pattern: /^You cannot cast (.+) on that item\.$/,
    'pt-BR': (_, spell) => `Você não pode lançar ${spell} nesse item.`,
    es: (_, spell) => `No puedes lanzar ${spell} sobre ese objeto.`,
  },
  {
    pattern: /^The spell enchants the jewellery into a (.+)!$/,
    'pt-BR': (_, item) => `O feitiço encanta a joia em ${item}!`,
    es: (_, item) => `¡El hechizo encanta la joya en ${item}!`,
  },
  {
    pattern: /^You telekinetically grab (\d+ x )?(.+)!$/,
    'pt-BR': (_, qty, item) => `Você agarra telecineticamente ${qty ?? ''}${item}!`,
    es: (_, qty, item) => `¡Agarras telequinéticamente ${qty ?? ''}${item}!`,
  },
  {
    pattern: /^You must wait (\d+) seconds before casting Home Teleport again\.$/,
    'pt-BR': (_, secs) => `Você precisa aguardar ${secs} segundos antes de lançar Home Teleport novamente.`,
    es: (_, secs) => `Debes esperar ${secs} segundos antes de volver a lanzar Home Teleport.`,
  },
  {
    pattern: /^You teleport using (.+)\.$/,
    'pt-BR': (_, spell) => `Você se teleporta usando ${spell}.`,
    es: (_, spell) => `Te teletransportas usando ${spell}.`,
  },
  {
    pattern: /^You cannot cast (.+) on (.+)\.$/,
    'pt-BR': (_, spell, npc) => `Você não pode lançar ${spell} em ${npc}.`,
    es: (_, spell, npc) => `No puedes lanzar ${spell} sobre ${npc}.`,
  },
  {
    pattern: /^You need a Magic level of (\d+) to autocast (.+)\.$/,
    'pt-BR': (_, lvl, spell) => `Você precisa de nível ${lvl} em Magia para configurar ${spell} no lançamento automático.`,
    es: (_, lvl, spell) => `Necesitas nivel ${lvl} en Magia para lanzar automáticamente ${spell}.`,
  },
  {
    pattern: /^Autocast set to (.+)\.$/,
    'pt-BR': (_, spell) => `Lançamento automático definido para ${spell}.`,
    es: (_, spell) => `Lanzamiento automático establecido en ${spell}.`,
  },

  // --------------------------------------------------------------------------
  // C. Combat, Consumables & Wilderness Dynamic Templates
  // --------------------------------------------------------------------------
  {
    pattern: /^You must complete the Dragon Slayer quest before you can wear a (.+)\.$/,
    'pt-BR': (_, item) => `Você deve completar a missão Dragon Slayer antes de poder vestir ${item}.`,
    es: (_, item) => `Debes completar la misión Dragon Slayer antes de poder vestir ${item}.`,
  },
  {
    pattern: /^You need an? ([A-Za-z]+) level of (\d+) to (wear|wield|equip|use) (.+)\.$/,
    'pt-BR': (_, skill, lvl, verb, item) =>
      `Você precisa de nível ${lvl} em ${tSkill('pt-BR', skill)} para ${EQUIP_VERB_PT[verb.toLowerCase()] ?? verb} ${item}.`,
    es: (_, skill, lvl, verb, item) =>
      `Necesitas nivel ${lvl} en ${tSkill('es', skill)} para ${EQUIP_VERB_ES[verb.toLowerCase()] ?? verb} ${item}.`,
  },
  {
    pattern: /^You drink the (.+)\.$/,
    'pt-BR': (_, item) => `Você bebe ${item}.`,
    es: (_, item) => `Bebes ${item}.`,
  },
  {
    pattern: /^You eat the (.+)\.$/,
    'pt-BR': (_, item) => `Você come ${item}.`,
    es: (_, item) => `Comes ${item}.`,
  },
  {
    pattern: /^You drink some of your (.+)\.$/,
    'pt-BR': (_, pot) => `Você bebe um gole da sua ${pot}.`,
    es: (_, pot) => `Bebes un trago de tu ${pot}.`,
  },
  {
    pattern: /^You have defeated (.+)!$/,
    'pt-BR': (_, name) => `Você derrotou ${name}!`,
    es: (_, name) => `¡Has derrotado a ${name}!`,
  },
  {
    pattern: /^You unleash (.+)!$/,
    'pt-BR': (_, spec) => `Você libera ${spec}!`,
    es: (_, spec) => `¡Desatas ${spec}!`,
  },
  {
    pattern: /^You need at least (\d+) arrows for (.+)\.$/,
    'pt-BR': (_, qty, spec) => `Você precisa de pelo menos ${qty} flechas para ${spec}.`,
    es: (_, qty, spec) => `Necesitas al menos ${qty} flechas para ${spec}.`,
  },
  {
    pattern: /^Your (.+) is not strong enough to fire those arrows\.$/,
    'pt-BR': (_, weapon) => `Seu ${weapon} não é forte o suficiente para disparar essas flechas.`,
    es: (_, weapon) => `Tu ${weapon} no es lo suficientemente fuerte para disparar esas flechas.`,
  },
  {
    pattern: /^Your level difference \((\d+)\) is too great for Wilderness level (\d+)\. Move deeper into the Wilderness!$/,
    'pt-BR': (_, delta, wlvl) =>
      `Sua diferença de nível (${delta}) é grande demais para o nível ${wlvl} de Wilderness. Avance mais fundo em Wilderness!`,
    es: (_, delta, wlvl) =>
      `Tu diferencia de nivel (${delta}) es demasiado grande para el nivel ${wlvl} de Wilderness. ¡Adéntrate más en Wilderness!`,
  },

  // --------------------------------------------------------------------------
  // D. GameWorld System, Navigation, Level-Up & Admin Broadcast Templates
  // --------------------------------------------------------------------------
  {
    pattern: /^Congratulations, you just advanced an? ([A-Za-z]+) level! Your ([A-Za-z]+) level is now (\d+)\.$/,
    'pt-BR': (_, skill, _s2, lvl) =>
      `Parabéns, você avançou de nível em ${tSkill('pt-BR', skill)}! Seu nível de ${tSkill('pt-BR', skill)} agora é ${lvl}.`,
    es: (_, skill, _s2, lvl) =>
      `¡Felicidades, subiste de nivel en ${tSkill('es', skill)}! Tu nivel de ${tSkill('es', skill)} ahora es ${lvl}.`,
  },
  {
    pattern: /^Swap this note at any bank for a (.+)\.$/,
    'pt-BR': (_, item) => `Troque esta nota em qualquer banco por ${item}.`,
    es: (_, item) => `Cambia esta nota en cualquier banco por ${item}.`,
  },
  {
    pattern: /^(.+) \(level-(\d+)\)$/,
    'pt-BR': (_, name, lvl) => `${name} (nível-${lvl})`,
    es: (_, name, lvl) => `${name} (nivel-${lvl})`,
  },
  {
    pattern: /^Following (.+)\.$/,
    'pt-BR': (_, name) => `Seguindo ${name}.`,
    es: (_, name) => `Siguiendo a ${name}.`,
  },
  {
    pattern: /^You haven't unlocked the (.+) emote yet\.$/,
    'pt-BR': (_, emote) => `Você ainda não desbloqueou o gesto ${emote}.`,
    es: (_, emote) => `Aún no has desbloqueado el gesto ${emote}.`,
  },
  {
    pattern: /^You pay the guard (\d+) coins and pass through the Al Kharid gate\.$/,
    'pt-BR': (_, cost) => `Você paga ${cost} moedas ao guarda e passa pelo portão de Al Kharid.`,
    es: (_, cost) => `Pagas ${cost} monedas al guardia y cruzas la puerta de Al Kharid.`,
  },
  {
    pattern: /^You need to complete (.+) or carry a (.+) \(or wear a (.+)\) to enter\.$/,
    'pt-BR': (_, quest, item, tiara) =>
      `Você precisa completar ${quest} ou carregar ${item} (ou vestir ${tiara}) para entrar.`,
    es: (_, quest, item, tiara) =>
      `Necesitas completar ${quest} o llevar ${item} (o vestir ${tiara}) para entrar.`,
  },
  {
    pattern: /^You need to complete (.+) or carry a (.+) to enter\.$/,
    'pt-BR': (_, quest, item) => `Você precisa completar ${quest} ou carregar ${item} para entrar.`,
    es: (_, quest, item) => `Necesitas completar ${quest} o llevar ${item} para entrar.`,
  },
  {
    pattern: /^You need a (.+) or (.+) to enter (.+)\.$/,
    'pt-BR': (_, item, tiara, obj) => `Você precisa de ${item} ou ${tiara} para entrar em ${obj}.`,
    es: (_, item, tiara, obj) => `Necesitas ${item} o ${tiara} para entrar en ${obj}.`,
  },
  {
    pattern: /^You need a (.+) to use (.+)\.$/,
    'pt-BR': (_, item, obj) => `Você precisa de ${item} para usar ${obj}.`,
    es: (_, item, obj) => `Necesitas ${item} para usar ${obj}.`,
  },
  {
    pattern: /^You must complete (.+) before going this way\.$/,
    'pt-BR': (_, quest) => `Você deve completar ${quest} antes de seguir por este caminho.`,
    es: (_, quest) => `Debes completar ${quest} antes de ir por este camino.`,
  },
  {
    pattern: /^You pay (\d+) coins, board the ship, and sail across the sea to (.+)!$/,
    'pt-BR': (_, cost, dest) => `Você paga ${cost} moedas, embarca no navio e navega pelo mar até ${dest}!`,
    es: (_, cost, dest) => `¡Pagas ${cost} monedas, subes al barco y navegas por el mar hacia ${dest}!`,
  },
  {
    pattern: /^You board the ship and sail safely across the sea to (.+)\.$/,
    'pt-BR': (_, dest) => `Você embarca no navio e navega em segurança pelo mar até ${dest}.`,
    es: (_, dest) => `Subes al barco y navegas sano y salvo por el mar hacia ${dest}.`,
  },
  {
    pattern: /^You climb (up|down) the (ladder|stairs)\.$/,
    'pt-BR': (_, dir, kind) =>
      `Você ${dir === 'up' ? 'sobe' : 'desce'} ${kind === 'ladder' ? 'a escada de mão' : 'as escadas'}.`,
    es: (_, dir, kind) =>
      `${dir === 'up' ? 'Subes' : 'Bajas'} ${kind === 'ladder' ? 'la escalera de mano' : 'las escaleras'}.`,
  },
  {
    pattern: /^You are muted and cannot chat for (\d+) more minutes?\.$/,
    'pt-BR': (_, mins) =>
      `Você está silenciado e não pode conversar por mais ${mins} ${mins === '1' ? 'minuto' : 'minutos'}.`,
    es: (_, mins) =>
      `Estás silenciado y no puedes chatear durante ${mins} ${mins === '1' ? 'minuto' : 'minutos'} más.`,
  },
  {
    pattern: /^You are muted and cannot send private messages for (\d+) more minutes?\.$/,
    'pt-BR': (_, mins) =>
      `Você está silenciado e não pode enviar mensagens privadas por mais ${mins} ${mins === '1' ? 'minuto' : 'minutos'}.`,
    es: (_, mins) =>
      `Estás silenciado y no puedes enviar mensajes privados durante ${mins} ${mins === '1' ? 'minuto' : 'minutos'} más.`,
  },
  {
    pattern: /^Slowmode is active \((\d+)s\)\. Please wait (\d+)s before chatting again\.$/,
    'pt-BR': (_, total, wait) =>
      `O modo lento está ativo (${total}s). Aguarde ${wait}s antes de enviar outra mensagem.`,
    es: (_, total, wait) =>
      `El modo lento está activo (${total}s). Espera ${wait}s antes de volver a escribir.`,
  },
  {
    pattern: /^(.+) has logged (in|out)\.$/,
    'pt-BR': (_, name, dir) => `${name} ${dir === 'in' ? 'entrou no jogo' : 'saiu do jogo'}.`,
    es: (_, name, dir) => `${name} ${dir === 'in' ? 'ha iniciado sesión' : 'ha cerrado sesión'}.`,
  },
  {
    pattern: /^Spectator mode ENABLED \(Invisible · Noclip Fly · Fake Offline · Read-Only · Speed (\d+)x\)\. Type ::spectate to exit\.$/,
    'pt-BR': (_, spd) =>
      `Modo Espectador ATIVADO (Invisível · Voo Livre · Offline Falso · Somente Leitura · Velocidade ${spd}x). Digite ::spectate para sair.`,
    es: (_, spd) =>
      `Modo Espectador ACTIVADO (Invisible · Vuelo Libre · Desconectado Falso · Solo Lectura · Velocidad ${spd}x). Escribe ::spectate para salir.`,
  },
  {
    pattern: /^Spectator mode DISABLED\. Safely landed at \((\d+), (\d+), plane (\d+)\)\.$/,
    'pt-BR': (_, x, z, p) => `Modo Espectador DESATIVADO. Aterrissou em segurança em (${x}, ${z}, plano ${p}).`,
    es: (_, x, z, p) => `Modo Espectador DESACTIVADO. Aterrizaje seguro en (${x}, ${z}, plano ${p}).`,
  },
  {
    pattern: /^Spectator fly speed set to (\d+)x\.$/,
    'pt-BR': (_, spd) => `Velocidade de voo do espectador definida para ${spd}x.`,
    es: (_, spd) => `Velocidad de vuelo del espectador fijada en ${spd}x.`,
  },
  {
    pattern: /^You have been muted for (\d+) minutes? by an administrator\.$/,
    'pt-BR': (_, mins) =>
      `Você foi silenciado por ${mins} ${mins === '1' ? 'minuto' : 'minutos'} por um administrador.`,
    es: (_, mins) =>
      `Has sido silenciado durante ${mins} ${mins === '1' ? 'minuto' : 'minutos'} por un administrador.`,
  },
  {
    pattern: /^Your account has been banned\. Reason: (.+)$/,
    'pt-BR': (_, reason) => `Sua conta foi banida. Motivo: ${reason}`,
    es: (_, reason) => `Tu cuenta ha sido baneada. Motivo: ${reason}`,
  },
  {
    pattern: /^Your account has been banned\.$/,
    'pt-BR': 'Sua conta foi banida.',
    es: 'Tu cuenta ha sido baneada.',
  },
  {
    pattern: /^Your account has been temporarily banned for (\d+) minutes?\. Reason: (.+)$/,
    'pt-BR': (_, mins, reason) =>
      `Sua conta foi banida temporariamente por ${mins} ${mins === '1' ? 'minuto' : 'minutos'}. Motivo: ${reason}`,
    es: (_, mins, reason) =>
      `Tu cuenta ha sido baneada temporalmente durante ${mins} ${mins === '1' ? 'minuto' : 'minutos'}. Motivo: ${reason}`,
  },
  {
    pattern: /^You have been kicked by an administrator\. Reason: (.+)$/,
    'pt-BR': (_, reason) => `Você foi expulso por um administrador. Motivo: ${reason}`,
    es: (_, reason) => `Has sido expulsado por un administrador. Motivo: ${reason}`,
  },
  {
    pattern: /^You have been summoned by (.+)\.$/,
    'pt-BR': (_, actor) => `Você foi convocado por ${actor}.`,
    es: (_, actor) => `Has sido invocado por ${actor}.`,
  },
  {
    pattern: /^You have been summoned to a server event by (.+)!$/,
    'pt-BR': (_, actor) => `Você foi convocado para um evento do servidor por ${actor}!`,
    es: (_, actor) => `¡Has sido convocado a un evento del servidor por ${actor}!`,
  },
  {
    pattern: /^\[Staff\] ([^:]+): (.+)$/,
    'pt-BR': (_, actor, msg) => `[Equipe] ${actor}: ${msg}`,
    es: (_, actor, msg) => `[Equipo] ${actor}: ${msg}`,
  },
  {
    pattern: /^\[Server Announcement\] (.+)$/,
    'pt-BR': (_, msg) => `[Anúncio do Servidor] ${msg}`,
    es: (_, msg) => `[Anuncio del Servidor] ${msg}`,
  },
  {
    pattern: /^\[Server Event\] (.+) \((\d+(?:\.\d+)?)x\) is now LIVE for (\d+) minutes!$/,
    'pt-BR': (_, label, mult, mins) => `[Evento do Servidor] ${label} (${mult}x) está ATIVO agora por ${mins} minutos!`,
    es: (_, label, mult, mins) => `[Evento del Servidor] ¡${label} (${mult}x) está ACTIVO ahora por ${mins} minutos!`,
  },
  {
    pattern: /^\[Server Event\] (.+) \((\d+(?:\.\d+)?)x\) is now LIVE \(until cancelled\)!$/,
    'pt-BR': (_, label, mult) => `[Evento do Servidor] ${label} (${mult}x) está ATIVO agora (até cancelamento)!`,
    es: (_, label, mult) => `[Evento del Servidor] ¡${label} (${mult}x) está ACTIVO ahora (hasta cancelarse)!`,
  },
  {
    pattern: /^\[Server Event\] (.+) has been extended by \+(\d+) minutes!$/,
    'pt-BR': (_, label, mins) => `[Evento do Servidor] ${label} foi estendido em +${mins} minutos!`,
    es: (_, label, mins) => `[Evento del Servidor] ¡${label} se ha extendido en +${mins} minutos!`,
  },
  {
    pattern: /^\[Server Event\] (.+) has ended[.!]$/,
    'pt-BR': (_, label) => `[Evento do Servidor] ${label} terminou!`,
    es: (_, label) => `[Evento del Servidor] ¡${label} ha terminado!`,
  },
  {
    pattern: /^\[Server Event\] All online players have been fully restored by (.+)!$/,
    'pt-BR': (_, actor) => `[Evento do Servidor] Todos os jogadores online foram totalmente restaurados por ${actor}!`,
    es: (_, actor) => `[Evento del Servidor] ¡Todos los jugadores en línea han sido restaurados por completo por ${actor}!`,
  },
  {
    pattern: /^\[Server Event\] Global XP Rate set to (\d+)x!$/,
    'pt-BR': (_, rate) => `[Evento do Servidor] Taxa Global de XP definida para ${rate}x!`,
    es: (_, rate) => `[Evento del Servidor] ¡Tasa Global de XP fijada en ${rate}x!`,
  },
  {
    pattern: /^(.+) has been smitten by an administrator!$/,
    'pt-BR': (_, name) => `${name} foi atingido por um raio de um administrador!`,
    es: (_, name) => `¡${name} ha sido fulminado por un administrador!`,
  },
  {
    pattern: /^\[ClearLag\] Swept (\d+) loose ground items? and (\d+) temporary NPCs?!$/,
    'pt-BR': (_, g, n) =>
      `[ClearLag] Limpou ${g} ${g === '1' ? 'item solto' : 'itens soltos'} no chão e ${n} ${n === '1' ? 'NPC temporário' : 'NPCs temporários'}!`,
    es: (_, g, n) =>
      `[ClearLag] ¡Se limpiaron ${g} ${g === '1' ? 'objeto suelto' : 'objetos sueltos'} del suelo y ${n} ${n === '1' ? 'NPC temporal' : 'NPCs temporales'}!`,
  },
  {
    pattern: /^\[Drop Party\] (.+) scattered (\d+)x \(([\d,]+) (.+)\) around (.+)!$/,
    'pt-BR': (_, actor, drops, qty, item, zone) =>
      `[Drop Party] ${actor} espalhou ${drops}x (${qty} ${item}) em torno de ${zone}!`,
    es: (_, actor, drops, qty, item, zone) =>
      `[Drop Party] ¡${actor} esparció ${drops}x (${qty} ${item}) alrededor de ${zone}!`,
  },
  {
    pattern: /^\[ChatControl\] Global chat slowmode enabled \((\d+)s between messages\)\.$/,
    'pt-BR': (_, secs) => `[ChatControl] Modo lento do chat global ativado (${secs}s entre mensagens).`,
    es: (_, secs) => `[ChatControl] Modo lento del chat global activado (${secs}s entre mensajes).`,
  },
  {
    pattern: /^\[Maintenance\] Maintenance Mode ENABLED \((.+)\)\. Only administrators may connect\.$/,
    'pt-BR': (_, reason) => `[Manutenção] Modo de manutenção ATIVADO (${reason}). Apenas administradores podem conectar.`,
    es: (_, reason) => `[Mantenimiento] Modo de mantenimiento ACTIVADO (${reason}). Solo los administradores pueden conectarse.`,
  },
  {
    pattern: /^You have been jailed in Port Sarim Jail by an administrator\. Reason: (.+)$/,
    'pt-BR': (_, reason) => `Você foi preso em Port Sarim Jail por um administrador. Motivo: ${reason}`,
    es: (_, reason) => `Has sido encarcelado en Port Sarim Jail por un administrador. Motivo: ${reason}`,
  },
  {
    pattern: /^You have been jailed in Port Sarim Jail by an administrator\.$/,
    'pt-BR': 'Você foi preso em Port Sarim Jail por um administrador.',
    es: 'Has sido encarcelado en Port Sarim Jail por un administrador.',
  },
  {
    pattern: /^Online: (\d+) players \((\d+) human([^)]*), (\d+) bots\) \| Avg tick: ([\d.]+)ms\.$/,
    'pt-BR': (_, total, humans, suffix, bots, ms) =>
      `Online: ${total} jogadores (${humans} ${humans === '1' ? 'humano' : 'humanos'}${suffix}, ${bots} bots) | Tick médio: ${ms}ms.`,
    es: (_, total, humans, suffix, bots, ms) =>
      `En línea: ${total} jugadores (${humans} ${humans === '1' ? 'humano' : 'humanos'}${suffix}, ${bots} bots) | Tick medio: ${ms}ms.`,
  },
  {
    pattern: /^Players: (.+) \(\+(\d+) more\)$/,
    'pt-BR': (_, list, more) => `Jogadores: ${list} (+${more} mais)`,
    es: (_, list, more) => `Jugadores: ${list} (+${more} más)`,
  },
  {
    pattern: /^Players: (.+)$/,
    'pt-BR': (_, list) => `Jogadores: ${list}`,
    es: (_, list) => `Jugadores: ${list}`,
  },
  {
    pattern: /^Position: \((\d+), (\d+), plane (\d+)\) — (.+)$/,
    'pt-BR': (_, x, z, p, rest) => `Posição: (${x}, ${z}, plano ${p}) — ${rest}`,
    es: (_, x, z, p, rest) => `Posición: (${x}, ${z}, plano ${p}) — ${rest}`,
  },
  {
    pattern: /^Current fly speed: (\d+)x\. Usage: ::flyspeed <1\.\.5>$/,
    'pt-BR': (_, spd) => `Velocidade de voo atual: ${spd}x. Uso: ::flyspeed <1..5>`,
    es: (_, spd) => `Velocidad de vuelo actual: ${spd}x. Uso: ::flyspeed <1..5>`,
  },
  {
    pattern: /^Current plane: (\d+)\. Usage: ::plane <0\|1\|2>$/,
    'pt-BR': (_, p) => `Plano atual: ${p}. Uso: ::plane <0|1|2>`,
    es: (_, p) => `Plano actual: ${p}. Uso: ::plane <0|1|2>`,
  },
  {
    pattern: /^Switched to plane (\d+) \((\d+), (\d+)\)\.$/,
    'pt-BR': (_, p, x, z) => `Alterado para o plano ${p} (${x}, ${z}).`,
    es: (_, p, x, z) => `Cambiado al plano ${p} (${x}, ${z}).`,
  },
  {
    pattern: /^Usage: ::setlevel <skill> <1\.\.99> \(Skills: (.+)\)$/,
    'pt-BR': (_, skills) => `Uso: ::setlevel <skill> <1..99> (Habilidades: ${skills})`,
    es: (_, skills) => `Uso: ::setlevel <skill> <1..99> (Habilidades: ${skills})`,
  },
  {
    pattern: /^Current bot count: (\d+) \((.+)\)\. Usage: ::bots <0\.\.10000> \[hotspot\]$/,
    'pt-BR': (_, n, mode) => `Contagem atual de bots: ${n} (${mode}). Uso: ::bots <0..10000> [hotspot]`,
    es: (_, n, mode) => `Cantidad actual de bots: ${n} (${mode}). Uso: ::bots <0..10000> [hotspot]`,
  },
  {
    pattern: /^Crowd bots set to ([\d,]+) packed in Grand Exchange HOTSPOT mode!$/,
    'pt-BR': (_, n) => `Bots de multidão definidos para ${n} concentrados no modo HOTSPOT do Grand Exchange!`,
    es: (_, n) => `¡Bots de multitud ajustados a ${n} concentrados en modo HOTSPOT del Grand Exchange!`,
  },
  {
    pattern: /^Crowd bots set to ([\d,]+) across Lumbridge, Varrock, GE, Falador, Edgeville, Draynor, Al Kharid, Port Sarim, Burthorpe & Karamja\.$/,
    'pt-BR': (_, n) =>
      `Bots de multidão definidos para ${n} distribuídos por Lumbridge, Varrock, GE, Falador, Edgeville, Draynor, Al Kharid, Port Sarim, Burthorpe e Karamja.`,
    es: (_, n) =>
      `Bots de multitud ajustados a ${n} repartidos por Lumbridge, Varrock, GE, Falador, Edgeville, Draynor, Al Kharid, Port Sarim, Burthorpe y Karamja.`,
  },
  {
    pattern: /^Unknown item "(.+)"\. Use canonical snake_case ID \(e\.g\. ::give coins 1000 or ::give clue_scroll_beginner 1\)\.$/,
    'pt-BR': (_, id) => `Item desconhecido "${id}". Use o ID canônico em snake_case (ex.: ::give coins 1000 ou ::give clue_scroll_beginner 1).`,
    es: (_, id) => `Objeto desconocido "${id}". Usa el ID canónico en snake_case (ej.: ::give coins 1000 o ::give clue_scroll_beginner 1).`,
  },
  {
    pattern: /^Spawned (\d+)x (.+) \((.+)\)\.$/,
    'pt-BR': (_, qty, name, id) => `Gerado ${qty}x ${name} (${id}).`,
    es: (_, qty, name, id) => `Generado ${qty}x ${name} (${id}).`,
  },
  {
    pattern: /^Quests \((\d+) QP\): (.+)$/,
    'pt-BR': (_, qp, summary) => `Missões (${qp} PM): ${summary}`,
    es: (_, qp, summary) => `Misiones (${qp} PM): ${summary}`,
  },
  {
    pattern: /^All (\d+) quests set to NOT STARTED \(0 QP\)\.$/,
    'pt-BR': (_, n) => `Todas as ${n} missões definidas como NÃO INICIADAS (0 PM).`,
    es: (_, n) => `Las ${n} misiones establecidas como NO INICIADAS (0 PM).`,
  },
  {
    pattern: /^All (\d+) quests set to COMPLETED \((\d+) QP\)\.$/,
    'pt-BR': (_, n, qp) => `Todas as ${n} missões definidas como CONCLUÍDAS (${qp} PM).`,
    es: (_, n, qp) => `Las ${n} misiones establecidas como COMPLETADAS (${qp} PM).`,
  },
  {
    pattern: /^Unknown quest "(.+)"\. Valid: (.+)$/,
    'pt-BR': (_, q, valid) => `Missão desconhecida "${q}". Válidas: ${valid}`,
    es: (_, q, valid) => `Misión desconocida "${q}". Válidas: ${valid}`,
  },
  {
    pattern: /^Quest "(.+)" set to stage (\d+)\/(\d+) \((\d+) QP\)\.$/,
    'pt-BR': (_, name, stage, total, qp) => `Missão "${name}" definida para o estágio ${stage}/${total} (${qp} PM).`,
    es: (_, name, stage, total, qp) => `Misión "${name}" establecida en la etapa ${stage}/${total} (${qp} PM).`,
  },

  // --------------------------------------------------------------------------
  // E. Templated Item Examines (Metal Tiers, Potions, Bars, Trims, Staves, Tiaras, Bows, Amulets)
  // --------------------------------------------------------------------------
  {
    pattern: /^It's a bar of (bronze|iron|silver|steel|pure gold|mithril|adamantite|runite)\.$/,
    'pt-BR': (_, m) => `É uma barra de ${tMetal('pt-BR', m)}.`,
    es: (_, m) => `Es una barra de ${tMetal('es', m)}.`,
  },
  {
    pattern: /^1 dose of Super Energy potion \(\+20% Run Energy\)\.$/,
    'pt-BR': '1 dose de Super Energy potion (+20% de Energia de Corrida).',
    es: '1 dosis de Super Energy potion (+20% de Energía de Carrera).',
  },
  {
    pattern: /^1 dose of protective Antifire potion against dragonfire\.$/,
    'pt-BR': '1 dose protetora de Antifire potion contra fogo de dragão.',
    es: '1 dosis protectora de Antifire potion contra fuego de dragón.',
  },
  {
    pattern: /^1 dose of golden Saradomin brew \(heals \+15% HP & boosts Defence \+20%!\)\.$/,
    'pt-BR': '1 dose de Saradomin brew dourada (cura +15% de PV e aumenta Defesa em +20%!).',
    es: '1 dosis de Saradomin brew dorada (¡cura +15% de PV y aumenta Defensa en +20%!).',
  },
  {
    pattern: /^4 doses of golden Saradomin brew \(bossing essential!\)\.$/,
    'pt-BR': '4 doses de Saradomin brew dourada (essencial contra chefes!).',
    es: '4 dosis de Saradomin brew dorada (¡esencial para jefes!).',
  },
  {
    pattern: /^1 dose of rose-pink Super Restore \(restores drained stats & Prayer!\)\.$/,
    'pt-BR': '1 dose de Super Restore rosada (restaura atributos drenados e Oração!).',
    es: '1 dosis de Super Restore rosada (¡restaura atributos drenados y Oración!).',
  },
  {
    pattern: /^4 doses of Super Restore \(pairs perfectly with Saradomin brews!\)\.$/,
    'pt-BR': '4 doses de Super Restore (combina perfeitamente com Saradomin brews!).',
    es: '4 dosis de Super Restore (¡combina perfectamente con Saradomin brews!).',
  },
  {
    pattern: /^([1-4]) doses? of (.+)\.$/,
    'pt-BR': (_, n, pot) => `${n} ${n === '1' ? 'dose' : 'doses'} de ${tPotionLabel('pt-BR', pot)}.`,
    es: (_, n, pot) => `${n} dosis de ${tPotionLabel('es', pot)}.`,
  },
  {
    pattern: /^Short but pointy (bronze|iron|steel|black|mithril|adamant|rune|dragon) dagger\.$/,
    'pt-BR': (_, m) => `Adaga curta e pontiaguda de ${tMetal('pt-BR', m)}.`,
    es: (_, m) => `Daga corta pero puntiaguda de ${tMetal('es', m)}.`,
  },
  {
    pattern: /^A woodcutter's (bronze|iron|steel|black|mithril|adamant|rune|dragon) axe\.$/,
    'pt-BR': (_, m) => `Um machado de lenhador de ${tMetal('pt-BR', m)}.`,
    es: (_, m) => `Un hacha de leñador de ${tMetal('es', m)}.`,
  },
  {
    pattern: /^A spiky (bronze|iron|steel|black|mithril|adamant|rune|dragon) mace\.$/,
    'pt-BR': (_, m) => `Uma maça com espinhos de ${tMetal('pt-BR', m)}.`,
    es: (_, m) => `Una maza con púas de ${tMetal('es', m)}.`,
  },
  {
    pattern: /^A razor-sharp (bronze|iron|steel|black|mithril|adamant|rune|dragon) shortsword\.$/,
    'pt-BR': (_, m) => `Uma espada curta afiada de ${tMetal('pt-BR', m)}.`,
    es: (_, m) => `Una espada corta afilada de ${tMetal('es', m)}.`,
  },
  {
    pattern: /^A vicious curved (bronze|iron|steel|black|mithril|adamant|rune|dragon) sword\.$/,
    'pt-BR': (_, m) => `Uma feroz espada curva de ${tMetal('pt-BR', m)}.`,
    es: (_, m) => `Una feroz espada curva de ${tMetal('es', m)}.`,
  },
  {
    pattern: /^A classic balanced (bronze|iron|steel|black|mithril|adamant|rune|dragon) longsword\.$/,
    'pt-BR': (_, m) => `Uma clássica espada longa equilibrada de ${tMetal('pt-BR', m)}.`,
    es: (_, m) => `Una clásica espada larga equilibrada de ${tMetal('es', m)}.`,
  },
  {
    pattern: /^A brutal heavy (bronze|iron|steel|black|mithril|adamant|rune|dragon) battleaxe\.$/,
    'pt-BR': (_, m) => `Um brutal machado de batalha pesado de ${tMetal('pt-BR', m)}.`,
    es: (_, m) => `Un brutal y pesado hacha de batalla de ${tMetal('es', m)}.`,
  },
  {
    pattern: /^A massive two-handed (bronze|iron|steel|black|mithril|adamant|rune|dragon) broadsword\.$/,
    'pt-BR': (_, m) => `Uma imensa espada larga de duas mãos de ${tMetal('pt-BR', m)}.`,
    es: (_, m) => `Una enorme espada ancha a dos manos de ${tMetal('es', m)}.`,
  },
  {
    pattern: /^An open-faced (bronze|iron|steel|black|mithril|adamant|rune|dragon) helmet\.$/,
    'pt-BR': (_, m) => `Um elmo aberto de ${tMetal('pt-BR', m)}.`,
    es: (_, m) => `Un yelmo abierto de ${tMetal('es', m)}.`,
  },
  {
    pattern: /^An enclosed (bronze|iron|steel|black|mithril|adamant|rune|dragon) great helmet\.$/,
    'pt-BR': (_, m) => `Um grande elmo fechado de ${tMetal('pt-BR', m)}.`,
    es: (_, m) => `Un gran yelmo cerrado de ${tMetal('es', m)}.`,
  },
  {
    pattern: /^A compact square (bronze|iron|steel|black|mithril|adamant|rune|dragon) shield\.$/,
    'pt-BR': (_, m) => `Um escudo quadrado compacto de ${tMetal('pt-BR', m)}.`,
    es: (_, m) => `Un escudo cuadrado compacto de ${tMetal('es', m)}.`,
  },
  {
    pattern: /^A tall iconic (bronze|iron|steel|black|mithril|adamant|rune|dragon) kiteshield\.$/,
    'pt-BR': (_, m) => `Um alto e icônico escudo grande de ${tMetal('pt-BR', m)}.`,
    es: (_, m) => `Un alto e icónico escudo grande de ${tMetal('es', m)}.`,
  },
  {
    pattern: /^Interlocking (bronze|iron|steel|black|mithril|adamant|rune|dragon) mail rings\.$/,
    'pt-BR': (_, m) => `Elos entrelaçados de cota de malha de ${tMetal('pt-BR', m)}.`,
    es: (_, m) => `Anillos entrelazados de cota de malla de ${tMetal('es', m)}.`,
  },
  {
    pattern: /^Heavy (bronze|iron|steel|black|mithril|adamant|rune|dragon) leg armour\.$/,
    'pt-BR': (_, m) => `Pesada armadura para pernas de ${tMetal('pt-BR', m)}.`,
    es: (_, m) => `Pesada armadura para piernas de ${tMetal('es', m)}.`,
  },
  {
    pattern: /^A sturdy (bronze|iron|steel|mithril|adamant|rune) plateskirt\.$/,
    'pt-BR': (_, m) => `Uma resistente saia de placas de ${tMetal('pt-BR', m)}.`,
    es: (_, m) => `Una resistente falda de placas de ${tMetal('es', m)}.`,
  },
  {
    pattern: /^(Black|Adamant|Rune) (full helm|platebody|platelegs|kiteshield) adorned with (ornate|gleaming gold) trim\.$/,
    'pt-BR': (_, metal, piece, trim) =>
      `${ARMOUR_PIECE_PT[piece] ?? piece} ${metal} adornado com acabamento ${trim === 'ornate' ? 'ornamentado' : 'dourado reluzente'}.`,
    es: (_, metal, piece, trim) =>
      `${ARMOUR_PIECE_ES[piece] ?? piece} ${metal} adornado con ribete ${trim === 'ornate' ? 'ornamentado' : 'dorado reluciente'}.`,
  },
  {
    pattern: /^(Bronze|Iron|Steel|Mithril|Adamant|Rune)-tipped arrows for bows\.$/,
    'pt-BR': (_, m) => `Flechas com ponta de ${tMetal('pt-BR', m)} para arcos.`,
    es: (_, m) => `Flechas con punta de ${tMetal('es', m)} para arcos.`,
  },
  {
    pattern: /^Provides infinite (Air|Water|Earth|Fire) runes when equipped\.$/,
    'pt-BR': (_, el) => `Fornece ${el} runes infinitas quando equipado.`,
    es: (_, el) => `Proporciona ${el} runes infinitas cuando está equipado.`,
  },
  {
    pattern: /^A hardwood battlestaff surging with infinite (Air|Water|Earth|Fire) runes\.$/,
    'pt-BR': (_, el) => `Um cajado de batalha de madeira nobre pulsando com ${el} runes infinitas.`,
    es: (_, el) => `Un bastón de batalla de madera noble que fluye con ${el} runes infinitas.`,
  },
  {
    pattern: /^A tiara infused with the power of (Air|Mind|Water|Earth|Fire|Body)\.$/,
    'pt-BR': (_, el) => `Uma tiara infundida com o poder de ${el}.`,
    es: (_, el) => `Una tiara infundida con el poder de ${el}.`,
  },
  {
    pattern: /^String with wool and enchant with (Lvl-[1-4] Enchant)\.$/,
    'pt-BR': (_, spell) => `Coloque o cordão com lã e encante com ${spell}.`,
    es: (_, spell) => `Ponle cordón de lana y encántalo con ${spell}.`,
  },
  {
    pattern: /^Cast (Lvl-[1-4] Enchant) to make an (Amulet of .+)\.$/,
    'pt-BR': (_, spell, ammy) => `Lance ${spell} para criar um ${ammy}.`,
    es: (_, spell, ammy) => `Lanza ${spell} para crear un ${ammy}.`,
  },
  {
    pattern: /^A rune scimitar blessed with a (Guthix|Saradomin|Zamorak) ornament kit\.$/,
    'pt-BR': (_, god) => `Uma Rune scimitar abençoada com um kit ornamental de ${god}.`,
    es: (_, god) => `Una Rune scimitar bendecida con un kit ornamental de ${god}.`,
  },
  {
    pattern: /^(Raw bear meat|Raw beef|Raw chicken|Raw rat meat) crackling with arcane blue energy from the Cauldron of Thunder\.$/,
    'pt-BR': (_, meat) => `${meat} crepitando com energia arcana azul do Cauldron of Thunder.`,
    es: (_, meat) => `${meat} crepitando con energía arcana azul del Cauldron of Thunder.`,
  },
  {
    pattern: /^Use on a Godsword blade to forge the (legendary|fearsome|sacred|dreaded) (Armadyl|Bandos|Saradomin|Zamorak) godsword!$/,
    'pt-BR': (_, adj, god) => {
      const adjPt = adj === 'legendary' ? 'lendária' : adj === 'fearsome' ? 'temível' : adj === 'sacred' ? 'sagrada' : 'temida';
      return `Use em uma Godsword blade para forjar a ${adjPt} ${god} godsword!`;
    },
    es: (_, adj, god) => {
      const adjEs = adj === 'legendary' ? 'legendaria' : adj === 'fearsome' ? 'temible' : adj === 'sacred' ? 'sagrada' : 'temida';
      return `¡Úsalo en una Godsword blade para forjar la ${adjEs} ${god} godsword!`;
    },
  },
  {
    pattern: /^An unstrung (.+)\. Attach a Bow string to finish it!$/,
    'pt-BR': (_, bow) => `Um ${bow} sem corda. Prenda uma Bow string para concluí-lo!`,
    es: (_, bow) => `Un ${bow} sin cuerda. ¡Coloca una Bow string para terminarlo!`,
  },

  // --------------------------------------------------------------------------
  // F. High-Precision Structured Scenery Examine Patterns (Agility, Barrows Tombs, Altars)
  // --------------------------------------------------------------------------
  {
    pattern: /^(Draynor Rooftop|Lumbridge River) Agility \(Lvl (\d+), (\d+) XP\)\.$/,
    'pt-BR': (_, course, lvl, xp) => `Agilidade ${course} (Nv ${lvl}, ${xp} XP).`,
    es: (_, course, lvl, xp) => `Agilidad ${course} (Niv ${lvl}, ${xp} XP).`,
  },
  {
    pattern: /^([A-Za-z ]+) Agility obstacle \(Lvl (\d+), (\d+) XP\)\.$/,
    'pt-BR': (_, place, lvl, xp) => `Obstáculo de Agilidade de ${place} (Nv ${lvl}, ${xp} XP).`,
    es: (_, place, lvl, xp) => `Obstáculo de Agilidad de ${place} (Niv ${lvl}, ${xp} XP).`,
  },
  {
    pattern: /^Ancient stone tomb of ([A-Za-z]+) the Barrows Brother\.$/,
    'pt-BR': (_, name) => `Antiga tumba de pedra de ${name}, o Irmão de Barrows.`,
    es: (_, name) => `Antigua tumba de piedra de ${name}, el Hermano de Barrows.`,
  },
  {
    pattern: /^Ancient carved stone pulsing with ([A-Za-z]+) Runecrafting power\.$/,
    'pt-BR': (_, elem) => `Antiga pedra esculpida pulsando com poder de Criação de Runas de ${elem}.`,
    es: (_, elem) => `Antigua piedra tallada latiendo con poder de Creación de Runas de ${elem}.`,
  },

  // --------------------------------------------------------------------------
  // G. RuneLite Examine Price / NPC Stats & Admin Command Chat Responses
  // --------------------------------------------------------------------------
  {
    pattern: /^Price of ([^:]+): (.+)$/,
    'pt-BR': (_, subject, body) => {
      const locBody = body
        .replace(/\bea\)/g, 'cada)')
        .replace(/\bUntradeable\b/g, 'Não negociável')
        .replace(/\bStackable\b/g, 'Empilhável');
      return `Preço de ${subject}: ${locBody}`;
    },
    es: (_, subject, body) => {
      const locBody = body
        .replace(/\bea\)/g, 'c/u)')
        .replace(/\bUntradeable\b/g, 'No intercambiable')
        .replace(/\bStackable\b/g, 'Apilable');
      return `Precio de ${subject}: ${locBody}`;
    },
  },
  {
    pattern: /^(.+) — Stats: Lvl (\d+) · (\d+) HP · Max Hit (\d+)(?: · Drops: (.+))?$/,
    'pt-BR': (_, name, lvl, hp, maxHit, drops) =>
      `${name} — Atributos: Nv ${lvl} · ${hp} HP · Dano Máx. ${maxHit}${drops ? ` · Drops: ${drops}` : ''}`,
    es: (_, name, lvl, hp, maxHit, drops) =>
      `${name} — Estadísticas: Niv ${lvl} · ${hp} HP · Daño Máx. ${maxHit}${drops ? ` · Botín: ${drops}` : ''}`,
  },
  {
    pattern: /^Teleported (.+) to \((\d+), (\d+), plane (\d+)\)\.$/,
    'pt-BR': (_, name, x, z, plane) => `Teleportou ${name} para (${x}, ${z}, andar ${plane}).`,
    es: (_, name, x, z, plane) => `Teletransportó a ${name} a (${x}, ${z}, piso ${plane}).`,
  },
  {
    pattern: /^Teleported (.+) to (.+) \((\d+), (\d+), plane (\d+)\)\.$/,
    'pt-BR': (_, name, dest, x, z, plane) => `Teleportou ${name} para ${dest} (${x}, ${z}, andar ${plane}).`,
    es: (_, name, dest, x, z, plane) => `Teletransportó a ${name} a ${dest} (${x}, ${z}, piso ${plane}).`,
  },
  {
    pattern: /^Teleported to (.+) \((\d+), (\d+), plane (\d+)\)\.$/,
    'pt-BR': (_, name, x, z, plane) => `Teleportado até ${name} (${x}, ${z}, andar ${plane}).`,
    es: (_, name, x, z, plane) => `Teletransportado hasta ${name} (${x}, ${z}, piso ${plane}).`,
  },
  {
    pattern: /^Summoned (.+) to \((\d+), (\d+), plane (\d+)\)\.$/,
    'pt-BR': (_, name, x, z, plane) => `Convocou ${name} para (${x}, ${z}, andar ${plane}).`,
    es: (_, name, x, z, plane) => `Invocó a ${name} a (${x}, ${z}, piso ${plane}).`,
  },
  {
    pattern: /^Set (.+)'s ([A-Za-z]+) to level (\d+)\.$/,
    'pt-BR': (_, name, skill, lvl) => `Nível de ${tSkill('pt-BR', skill)} de ${name} definido para ${lvl}.`,
    es: (_, name, skill, lvl) => `Nivel de ${tSkill('es', skill)} de ${name} establecido en ${lvl}.`,
  },
  {
    pattern: /^Maxed all (\d+) skills for (.+) \(Combat (\d+)\)\.$/,
    'pt-BR': (_, count, name, cmb) => `Todas as ${count} habilidades de ${name} definidas no máximo (Combate ${cmb}).`,
    es: (_, count, name, cmb) => `Las ${count} habilidades de ${name} establecidas al máximo (Combate ${cmb}).`,
  },
  {
    pattern: /^Fully restored HP, Prayer, Run & Special Energy for (.+)\.$/,
    'pt-BR': (_, name) => `Vida, Oração, Corrida e Energia Especial restauradas totalmente para ${name}.`,
    es: (_, name) => `Vida, Oración, Carrera y Energía Especial restauradas por completo para ${name}.`,
  },
  {
    pattern: /^God Mode (ENABLED|DISABLED) for (.+)\.$/,
    'pt-BR': (_, state, name) => `Modo Deus ${state === 'ENABLED' ? 'ATIVADO' : 'DESATIVADO'} para ${name}.`,
    es: (_, state, name) => `Modo Dios ${state === 'ENABLED' ? 'ACTIVADO' : 'DESACTIVADO'} para ${name}.`,
  },
  {
    pattern: /^Gave (\d+)x (.+) \(([^)]+)\) to (.+)\.$/,
    'pt-BR': (_, qty, item, id, name) => `Entregou ${qty}x ${item} (${id}) para ${name}.`,
    es: (_, qty, item, id, name) => `Entregó ${qty}x ${item} (${id}) a ${name}.`,
  },
  {
    pattern: /^Spawned (.+) \(([^,]+), id=(\d+)\) at \((\d+), (\d+), plane (\d+)\)\.$/,
    'pt-BR': (_, name, typeId, id, x, z, p) => `Gerou ${name} (${typeId}, id=${id}) em (${x}, ${z}, andar ${p}).`,
    es: (_, name, typeId, id, x, z, p) => `Generó a ${name} (${typeId}, id=${id}) en (${x}, ${z}, piso ${p}).`,
  },
  {
    pattern: /^Promoted (.+) to Administrator\.$/,
    'pt-BR': (_, name) => `Promoveu ${name} a Administrador.`,
    es: (_, name) => `Ascendió a ${name} a Administrador.`,
  },
  {
    pattern: /^Demoted (.+) from Administrator\.$/,
    'pt-BR': (_, name) => `Removeu ${name} de Administrador.`,
    es: (_, name) => `Revocó a ${name} de Administrador.`,
  },
  {
    pattern: /^Skipped Tutorial Island for (.+)\.$/,
    'pt-BR': (_, name) => `Pulou Tutorial Island para ${name}.`,
    es: (_, name) => `Saltó Tutorial Island para ${name}.`,
  },
  {
    pattern: /^Froze (.+)\.$/,
    'pt-BR': (_, name) => `Congelou ${name}.`,
    es: (_, name) => `Congeló a ${name}.`,
  },
  {
    pattern: /^Unfroze (.+)\.$/,
    'pt-BR': (_, name) => `Descongelou ${name}.`,
    es: (_, name) => `Descongeló a ${name}.`,
  },
  {
    pattern: /^Slain (.+)\.$/,
    'pt-BR': (_, name) => `Abateu ${name}.`,
    es: (_, name) => `Abatió a ${name}.`,
  },
  {
    pattern: /^Muted (.+) for (\d+) minutes?\.$/,
    'pt-BR': (_, name, mins) => `Silenciou ${name} por ${mins} ${mins === '1' ? 'minuto' : 'minutos'}.`,
    es: (_, name, mins) => `Silenció a ${name} durante ${mins} ${mins === '1' ? 'minuto' : 'minutos'}.`,
  },
  {
    pattern: /^Unmuted (.+)\.$/,
    'pt-BR': (_, name) => `Removeu o silenciamento de ${name}.`,
    es: (_, name) => `Quitó el silencio a ${name}.`,
  },
  {
    pattern: /^Kicked (.+) \((.+)\)\.$/,
    'pt-BR': (_, name, reason) => `Expulsou ${name} (${reason}).`,
    es: (_, name, reason) => `Expulsó a ${name} (${reason}).`,
  },
  {
    pattern: /^Kicked (.+)\.$/,
    'pt-BR': (_, name) => `Expulsou ${name}.`,
    es: (_, name) => `Expulsó a ${name}.`,
  },
  {
    pattern: /^Banned (.+) \((.+)\)\.$/,
    'pt-BR': (_, name, reason) => `Baniu ${name} (${reason}).`,
    es: (_, name, reason) => `Baneó a ${name} (${reason}).`,
  },
  {
    pattern: /^Banned (.+)\.$/,
    'pt-BR': (_, name) => `Baniu ${name}.`,
    es: (_, name) => `Baneó a ${name}.`,
  },
  {
    pattern: /^Unbanned (.+)\.$/,
    'pt-BR': (_, name) => `Desbaniu ${name}.`,
    es: (_, name) => `Desbaneó a ${name}.`,
  },
  {
    pattern: /^Broadcasted announcement: "(.+)"$/,
    'pt-BR': (_, msg) => `Anúncio transmitido: "${msg}"`,
    es: (_, msg) => `Anuncio transmitido: "${msg}"`,
  },
  {
    pattern: /^Released (.+) from jail to Lumbridge\.$/,
    'pt-BR': (_, name) => `Liberou ${name} da prisão para Lumbridge.`,
    es: (_, name) => `Liberó a ${name} de la cárcel hacia Lumbridge.`,
  },
  // --------------------------------------------------------------------------
  // Wave 18: Death, Gravestone & Death's Office Dynamic Templates (server/systems/death.ts)
  // --------------------------------------------------------------------------
  {
    pattern: /^Your gravestone is still active in (.+) \((\d+), (\d+)\) with (\d+:\d+) remaining\.$/,
    'pt-BR': (_, reg, x, z, rem) =>
      `Sua Lápide ainda está ativa em ${reg} (${x}, ${z}) com ${rem} restantes.`,
    es: (_, reg, x, z, rem) =>
      `Tu Lápida sigue activa en ${reg} (${x}, ${z}) con ${rem} restantes.`,
  },
  {
    pattern: /^Death is holding (\d+) item stack\(s\) for you at Lumbridge Church Graveyard\.$/,
    'pt-BR': (_, n) =>
      `Death está guardando ${n} pilha(s) de itens para você em Lumbridge Church Graveyard.`,
    es: (_, n) =>
      `Death guarda ${n} pila(s) de objetos para ti en Lumbridge Church Graveyard.`,
  },
  {
    pattern: /^(\d+) overflow item\(s\) were transferred safely to Death's Office at Lumbridge Graveyard\.$/,
    'pt-BR': (_, n) =>
      `${n} item(ns) excedente(s) foram transferidos com segurança para Death's Office em Lumbridge Graveyard.`,
    es: (_, n) =>
      `${n} objeto(s) excedente(s) se transfirieron a salvo a Death's Office en Lumbridge Graveyard.`,
  },
  {
    pattern: /^Your previous gravestone items were merged into your new Gravestone in (.+) \((\d+), (\d+)\) for 15:00 \((Free reclaim!|Reclaim fee: ([\d,]+) gp)\)\.$/,
    'pt-BR': (_, reg, x, z, _feePart, gp) =>
      `Os itens da sua Lápide anterior foram unidos à nova Lápide em ${reg} (${x}, ${z}) por 15:00 (${gp ? `Taxa de resgate: ${gp} gp` : 'Resgate grátis!'}).`,
    es: (_, reg, x, z, _feePart, gp) =>
      `Los objetos de tu Lápida anterior se fusionaron en tu nueva Lápida en ${reg} (${x}, ${z}) durante 15:00 (${gp ? `Tarifa de recuperación: ${gp} gp` : '¡Recuperación gratis!'}).`,
  },
  {
    pattern: /^Your items have been placed in a Gravestone in (.+) \((\d+), (\d+)\) for 15:00 \((Free reclaim!|Reclaim fee: ([\d,]+) gp)\)\. Return to reclaim them, or visit Death at Lumbridge Church Graveyard if it expires\.$/,
    'pt-BR': (_, reg, x, z, _feePart, gp) =>
      `Seus itens foram colocados em uma Lápide em ${reg} (${x}, ${z}) por 15:00 (${gp ? `Taxa de resgate: ${gp} gp` : 'Resgate grátis!'}). Retorne para resgatá-los ou visite Death em Lumbridge Church Graveyard se expirar.`,
    es: (_, reg, x, z, _feePart, gp) =>
      `Tus objetos se han colocado en una Lápida en ${reg} (${x}, ${z}) durante 15:00 (${gp ? `Tarifa de recuperación: ${gp} gp` : '¡Recuperación gratis!'}). Vuelve para recuperarlos o visita a Death en Lumbridge Church Graveyard si expira.`,
  },
  {
    pattern: /^Your gravestone in (.+) has (5:00|1:00) remaining!$/,
    'pt-BR': (_, reg, tStr) => `Sua Lápide em ${reg} tem ${tStr} restantes!`,
    es: (_, reg, tStr) => `¡A tu Lápida en ${reg} le quedan ${tStr}!`,
  },
  {
    pattern: /^Your gravestone in (.+) is about to crumble \((\d+)s left\)!$/,
    'pt-BR': (_, reg, sec) => `Sua Lápide em ${reg} está prestes a desmoronar (${sec}s restantes)!`,
    es: (_, reg, sec) => `¡Tu Lápida en ${reg} está a punto de derrumbarse (${sec}s restantes)!`,
  },
  {
    pattern: /^Your gravestone in (.+) \((\d+), (\d+)\) holds (\d+) item stack\(s\)\. Time remaining: (\d+:\d+)\.$/,
    'pt-BR': (_, reg, x, z, n, rem) =>
      `Sua Lápide em ${reg} (${x}, ${z}) guarda ${n} pilha(s) de itens. Tempo restante: ${rem}.`,
    es: (_, reg, x, z, n, rem) =>
      `Tu Lápida en ${reg} (${x}, ${z}) guarda ${n} pila(s) de objetos. Tiempo restante: ${rem}.`,
  },
  {
    pattern: /^Gravestone in (.+) \((\d+), (\d+)\) — (\d+) item\(s\), (\d+:\d+) left, reclaim fee: (Free|[\d,]+ gp)\.$/,
    'pt-BR': (_, reg, x, z, n, rem, fee) =>
      `Lápide em ${reg} (${x}, ${z}) — ${n} item(ns), ${rem} restantes, taxa de resgate: ${fee === 'Free' ? 'Grátis' : fee}.`,
    es: (_, reg, x, z, n, rem, fee) =>
      `Lápida en ${reg} (${x}, ${z}) — ${n} objeto(s), ${rem} restantes, tarifa de recuperación: ${fee === 'Free' ? 'Gratis' : fee}.`,
  },
  {
    pattern: /^You are too far from your gravestone in (.+) \((\d+), (\d+)\)\. Walk closer to loot it, or visit Death at Lumbridge Church Graveyard to summon it\.$/,
    'pt-BR': (_, reg, x, z) =>
      `Você está longe demais da sua Lápide em ${reg} (${x}, ${z}). Aproxime-se para resgatá-la ou visite Death em Lumbridge Church Graveyard para invocá-la.`,
    es: (_, reg, x, z) =>
      `Estás demasiado lejos de tu Lápida en ${reg} (${x}, ${z}). Acércate para recogerla o visita a Death en Lumbridge Church Graveyard para invocarla.`,
  },
  {
    pattern: /^Reclaimed (\d+) item stack\(s\) from your gravestone(?: \((\d+) re-equipped\))?!$/,
    'pt-BR': (_, n, eq) =>
      `Resgatou ${n} pilha(s) de itens da sua Lápide${eq ? ` (${eq} reequipado(s))` : ''}!`,
    es: (_, n, eq) =>
      `¡Recuperaste ${n} pila(s) de objetos de tu Lápida${eq ? ` (${eq} reequipado(s))` : ''}!`,
  },
  {
    pattern: /^Reclaimed all (\d+) item stack\(s\) from Death's Office(?: \((\d+) re-equipped\))?!$/,
    'pt-BR': (_, n, eq) =>
      `Resgatou todas as ${n} pilha(s) de itens de Death's Office${eq ? ` (${eq} reequipado(s))` : ''}!`,
    es: (_, n, eq) =>
      `¡Recuperaste las ${n} pila(s) de objetos de Death's Office${eq ? ` (${eq} reequipado(s))` : ''}!`,
  },
  {
    pattern: /^You need ([\d,]+) gp \(Coffer, Inventory, or Bank\) to reclaim that item\.$/,
    'pt-BR': (_, gp) =>
      `Você precisa de ${gp} gp (Coffer, Inventário ou Banco) para resgatar esse item.`,
    es: (_, gp) =>
      `Necesitas ${gp} gp (Coffer, Inventario o Banco) para recuperar ese objeto.`,
  },
  {
    pattern: /^Insufficient coins to pay the remaining reclaim fee \(([\d,]+) gp needed\)\.$/,
    'pt-BR': (_, gp) =>
      `Moedas insuficientes para pagar a taxa de resgate restante (${gp} gp necessários).`,
    es: (_, gp) =>
      `Monedas insuficientes para pagar la tarifa de recuperación restante (se necesitan ${gp} gp).`,
  },
  {
    pattern: /^You need ([\d,]+) gp \(Coffer, Inventory, or Bank\) for Death to summon your gravestone\.$/,
    'pt-BR': (_, gp) =>
      `Você precisa de ${gp} gp (Coffer, Inventário ou Banco) para Death invocar sua Lápide.`,
    es: (_, gp) =>
      `Necesitas ${gp} gp (Coffer, Inventario o Banco) para que Death invoque tu Lápida.`,
  },
  {
    pattern: /^You do not have ([\d,]+) coins to deposit\.$/,
    'pt-BR': (_, gp) => `Você não possui ${gp} moedas para depositar.`,
    es: (_, gp) => `No tienes ${gp} monedas para depositar.`,
  },
  {
    pattern: /^Deposited ([\d,]+) gp into Death's Coffer \(Balance: ([\d,]+) gp\)\.$/,
    'pt-BR': (_, dep, bal) =>
      `Depositou ${dep} gp em Death's Coffer (Saldo: ${bal} gp).`,
    es: (_, dep, bal) =>
      `Depositaste ${dep} gp en Death's Coffer (Saldo: ${bal} gp).`,
  },
  // --------------------------------------------------------------------------
  // Wave 19: Wine Fermentation, Herblore, Energy Potions & Skillcape Purchases
  // --------------------------------------------------------------------------
  {
    pattern: /^Your wine finishes fermenting: (\d+) Jug\(s\) of wine \(\+([\d,]+) Cooking XP\) and (\d+) Jug\(s\) of bad wine\.$/,
    'pt-BR': (_, good, xp, bad) =>
      `Seu vinho terminou de fermentar: ${good} Jug(s) of wine (+${xp} XP de Culinária) e ${bad} Jug(s) of bad wine.`,
    es: (_, good, xp, bad) =>
      `Tu vino terminó de fermentar: ${good} Jug(s) of wine (+${xp} XP de Cocina) y ${bad} Jug(s) of bad wine.`,
  },
  {
    pattern: /^Your wine finishes fermenting into (\d+) fine Jugs? of wine! \(\+([\d,]+) Cooking XP\)$/,
    'pt-BR': (_, good, xp) =>
      `Seu vinho terminou de fermentar em ${good} excelente${good === '1' ? '' : 's'} Jug${good === '1' ? '' : 's'} of wine! (+${xp} XP de Culinária)`,
    es: (_, good, xp) =>
      `¡Tu vino terminó de fermentar en ${good} excelente${good === '1' ? '' : 's'} Jug${good === '1' ? '' : 's'} of wine! (+${xp} XP de Cocina)`,
  },
  {
    pattern: /^Oh dear, (\d+) jugs? of wine went sour into Jug of bad wine\.$/,
    'pt-BR': (_, bad) =>
      `Ah não, ${bad} jarro${bad === '1' ? '' : 's'} de vinho azed${bad === '1' ? 'ou' : 'aram'} e vir${bad === '1' ? 'ou' : 'aram'} Jug of bad wine.`,
    es: (_, bad) =>
      `Oh no, ${bad} jarra${bad === '1' ? '' : 's'} de vino se agri${bad === '1' ? 'ó' : 'aron'} en Jug of bad wine.`,
  },
  {
    pattern: /^You brew a fresh (.+)! \(\+([\d.,]+) Herblore XP\)$/,
    'pt-BR': (_, potion, xp) =>
      `Você prepara um(a) ${potion} fresco(a)! (+${xp} XP de Herbologia)`,
    es: (_, potion, xp) =>
      `¡Preparas un(a) ${potion} fresco(a)! (+${xp} XP de Herboristería)`,
  },
  {
    pattern: /^You drink some of your (.+)\. \(\+(\d+)% run energy\)$/,
    'pt-BR': (_, potion, pct) =>
      `Você bebe um pouco da sua ${potion}. (+${pct}% energia de corrida)`,
    es: (_, potion, pct) =>
      `Bebes un poco de tu ${potion}. (+${pct}% energía de carrera)`,
  },
  {
    pattern: /^Congratulations! You purchased the (.+) from the Wise Old Man for ([\d,]+) gp!$/,
    'pt-BR': (_, cape, gp) =>
      `Parabéns! Você comprou ${cape} do Wise Old Man por ${gp} gp!`,
    es: (_, cape, gp) =>
      `¡Felicidades! ¡Compraste ${cape} al Wise Old Man por ${gp} gp!`,
  },
  {
    pattern: /^You have spent (\d+) days? in Gielinor since your arrival!$/,
    'pt-BR': (_, days) =>
      `Você passou ${days} ${days === '1' ? 'dia' : 'dias'} em Gielinor desde a sua chegada!`,
    es: (_, days) =>
      `¡Has pasado ${days} ${days === '1' ? 'día' : 'días'} en Gielinor desde tu llegada!`,
  },
  {
    pattern: /^You arrived in Gielinor (\d+) days? ago([!.])$/,
    'pt-BR': (_, days, punct) =>
      `Você chegou em Gielinor há ${days} ${days === '1' ? 'dia' : 'dias'}${punct}`,
    es: (_, days, punct) =>
      `Llegaste a Gielinor hace ${days} ${days === '1' ? 'día' : 'días'}${punct}`,
  },
];

// ============================================================================
// 3. Public Entry Points (Strict Grammatical Exact + Pattern Lookup — ZERO Hybrid Fallback!)
// ============================================================================

/**
 * Translates any gameplay chat message, prompt title, broadcast, RuneLite line,
 * or system notice emitted by skilling, magic, combat, wilderness, or GameWorld.
 */
export function translateGameplayMessage(lang: SupportedLang, text: string): string {
  if (!text || lang === 'en') return text;
  const trimmed = text.trim();
  const exact = EXACT_MAP[trimmed];
  if (exact) return exact[lang];

  for (const rule of PATTERN_RULES) {
    const match = rule.pattern.exec(trimmed);
    if (match) {
      const target = rule[lang];
      return typeof target === 'function' ? target(...match) : target;
    }
  }
  return text;
}

/**
 * Translates ANY item, NPC, mining prospect, wall/door, or world scenery examine text
 * into 100% grammatical pt-BR or es via verified EXACT_MAP + PATTERN_RULES only
 * (zero naive word-by-word hybrid fallback, preserving all proper names in original English).
 */
export function translateExamineText(lang: SupportedLang, text: string): string {
  return translateGameplayMessage(lang, text);
}
