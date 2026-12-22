// Curated Multi-Language Guides & Home Overview for the Open OldRune Wiki (`oldrune.cc/wiki`)
// Supports EN | PT-BR | ES — ALL proper names stay 100% original English, ZERO emojis!
// Every guide includes a Collapsible Table of Contents, Right-Hand Quick-Reference Infobox & real Wiki hyperlinks.

import type { WikiData, WikiLocation } from './types.js';
import { renderSkillIcon, renderUiIcon, type UiIconName } from '../shared/customSvgIcons.js';
import { formatNumber, getLang, t, tSkill, type SupportedLang } from '../i18n/index.js';
import { escapeWikiHtml, renderRarityBadge, renderToc, wl, type TocSection } from './autolink.js';

export interface GuideCatalogEntry {
  slug: string;
  icon: UiIconName;
  title: Record<SupportedLang, string>;
  subtitle: Record<SupportedLang, string>;
  keywords: string;
}

export const WIKI_GUIDES: readonly GuideCatalogEntry[] = [
  {
    slug: 'getting-started',
    icon: 'book',
    title: {
      en: 'Getting Started & Tutorial Island',
      'pt-BR': 'Primeiros Passos e Tutorial Island',
      es: 'Primeros Pasos y Tutorial Island',
    },
    subtitle: {
      en: 'Account creation, 9-stage Tutorial Island, Skip Tutorial, and your first 15 minutes in Lumbridge.',
      'pt-BR': 'Criação de conta, Tutorial Island de 9 estágios, Pular Tutorial e seus primeiros 15 minutos em Lumbridge.',
      es: 'Creación de cuenta, Tutorial Island de 9 etapas, Saltar Tutorial y tus primeros 15 minutos en Lumbridge.',
    },
    keywords: 'tutorial start beginner lumbridge skip primeiros passos inicio primeros pasos',
  },
  {
    slug: 'death-gravestones',
    icon: 'shieldLock',
    title: {
      en: "Death, Gravestones & Death's Office",
      'pt-BR': "Morte, Lápides e Death's Office",
      es: "Muerte, Lápidas y Death's Office",
    },
    subtitle: {
      en: "15-minute Gravestones, Death's Office retrieval, Death's Coffer, Items Kept on Death, and Wilderness PvP skull risk.",
      'pt-BR': "Lápides de 15 minutos, recuperação no Death's Office, Death's Coffer, Itens Mantidos ao Morrer e risco PvP na Wilderness.",
      es: "Lápidas de 15 minutos, recuperación en Death's Office, Death's Coffer, Objetos Conservados al Morir y riesgo PvP en Wilderness.",
    },
    keywords: 'death gravestone reaper office coffer skull protect item kept on death morte lapide muerte lapida',
  },
  {
    slug: 'combat',
    icon: 'swords',
    title: {
      en: 'Combat & Formulas',
      'pt-BR': 'Combate e Fórmulas',
      es: 'Combate y Fórmulas',
    },
    subtitle: {
      en: 'Combat Triangle, tick speeds, accuracy & max hit rolls, Special Attacks, Protection Prayers, and boss telegraphs.',
      'pt-BR': 'Triângulo de Combate, velocidade em ticks, precisão e dano máximo, Ataques Especiais, Orações de Proteção e chefes.',
      es: 'Triángulo de Combate, velocidad en ticks, precisión y golpe máximo, Ataques Especiales, Plegarias de Protección y jefes.',
    },
    keywords: 'combat triangle formula max hit accuracy ticks special attack spec prayer jad boss combate formulas dano',
  },
  {
    slug: 'plugins',
    icon: 'sparkles',
    title: {
      en: 'Quest Helper & RuneLite Plugins',
      'pt-BR': 'Quest Helper e Plugins RuneLite',
      es: 'Quest Helper y Plugins RuneLite',
    },
    subtitle: {
      en: 'All 14 built-in RuneLite Plugins: Quest Helper PRO MAX, Shortest Path, Skill Calculator, XP & Loot Trackers, Ground Items.',
      'pt-BR': 'Todos os 14 Plugins RuneLite integrados: Quest Helper PRO MAX, Shortest Path, Skill Calculator, Rastreadores de XP e Saque.',
      es: 'Los 14 Plugins RuneLite integrados: Quest Helper PRO MAX, Shortest Path, Skill Calculator, Rastreadores de XP y Botín.',
    },
    keywords: 'runelite plugin quest helper shortest path skill calculator xp tracker loot tracker ground items tile markers plugins',
  },
  {
    slug: 'economy',
    icon: 'coins',
    title: {
      en: 'Grand Exchange & Economy',
      'pt-BR': 'Grand Exchange e Economia',
      es: 'Grand Exchange y Economía',
    },
    subtitle: {
      en: '6-slot offline Grand Exchange trading, 400-slot 8-tab Bank with Placeholders & Notes, shop pricing, and High Alchemy.',
      'pt-BR': 'Comércio offline de 6 slots no Grand Exchange, Banco de 400 espaços e 8 abas com Notas, lojas e High Alchemy.',
      es: 'Comercio offline de 6 ranuras en Grand Exchange, Banco de 400 espacios y 8 pestañas con Notas, tiendas y High Alchemy.',
    },
    keywords: 'grand exchange ge economy market bank notes placeholders trade high alch gold coins economia mercado banco ouro oro',
  },
  {
    slug: 'controls',
    icon: 'keyboard',
    title: {
      en: 'Controls, Audio & Shortcuts',
      'pt-BR': 'Controles, Áudio e Atalhos',
      es: 'Controles, Audio y Atajos',
    },
    subtitle: {
      en: 'Camera orbit, F-key hotkeys, 0–100% Master/Music/SFX/Ambient audio sliders, Fixed vs Resizable vs Mobile UI, and chat effects.',
      'pt-BR': 'Órbita de câmera, atalhos de teclado, controles de áudio 0–100%, modos Fixo/Redimensionável/Mobile e efeitos de chat.',
      es: 'Órbita de cámara, atajos de teclado, controles de audio 0–100%, modos Fijo/Redimensionable/Móvil y efectos de chat.',
    },
    keywords: 'controls keys hotkey camera audio volume slider fixed resizable mobile chat effects controles teclas audio atalhos atajos',
  },
  {
    slug: 'travel',
    icon: 'compass',
    title: {
      en: 'World Travel & Teleports',
      'pt-BR': 'Viagens e Teleportes',
      es: 'Viajes y Teletransportes',
    },
    subtitle: {
      en: 'Home Teleport, Standard Spellbook teleports, River Lum Canoes, Port Sarim Ships, Wilderness Obelisks, Fairy Rings, and Region Atlas.',
      'pt-BR': 'Home Teleport, teleportes do Grimório, Canoas do River Lum, Navios de Port Sarim, Obeliscos, Fairy Rings e Atlas das Regiões.',
      es: 'Home Teleport, teletransportes mágicos, Canoas del River Lum, Barcos de Port Sarim, Obeliscos, Fairy Rings y Atlas de Regiones.',
    },
    keywords: 'travel teleport home canoe ship charter obelisk lever fairy ring chronicle skull sceptre viagem viagens viajes barco',
  },
  {
    slug: 'treasure-trails',
    icon: 'scroll',
    title: {
      en: 'Treasure Trails (Clue Scrolls)',
      'pt-BR': 'Treasure Trails (Pistas)',
      es: 'Treasure Trails (Pistas)',
    },
    subtitle: {
      en: 'How to earn Beginner Clue Scrolls, dig for Reward Caskets, and browse all 70 unique rewards including Trimmed (t)/(g) and God Armour.',
      'pt-BR': 'Como obter Beginner Clue Scrolls, escavar Reward Caskets e conferir todas as 70 recompensas, incluindo armaduras Trimmed (t)/(g) e God Armour.',
      es: 'Cómo obtener Beginner Clue Scrolls, excavar Reward Caskets y ver las 70 recompensas únicas, incluyendo armaduras Trimmed (t)/(g) y God Armour.',
    },
    keywords: 'treasure trails clue scroll beginner casket trimmed gold god armour saradomin zamorak guthix pistas tesouro bau cofre',
  },
  {
    slug: 'skillcapes',
    icon: 'crown',
    title: {
      en: 'Skillcapes (Lv 99) & Mastery',
      'pt-BR': 'Capas de Perícia (Nv 99)',
      es: 'Capas de Habilidad (Niv 99)',
    },
    subtitle: {
      en: "All 20 playable Level-99 Capes of Accomplishment sold by Wise Old Man in Draynor Village (99,000 gp) plus Explorer's ring 1 from Hans.",
      'pt-BR': "Todas as 20 Capas de Conquista Nível 99 vendidas por Wise Old Man em Draynor Village (99.000 gp), além do Explorer's ring 1 com Hans.",
      es: "Las 20 Capas de Logro de Nivel 99 vendidas por Wise Old Man en Draynor Village (99.000 gp) y el Explorer's ring 1 de Hans.",
    },
    keywords: 'skillcape cape accomplishment 99 mastery wise old man draynor hans explorers ring capa pericia habilidade nivel 99 maestria',
  },
  {
    slug: 'security',
    icon: 'shieldLock',
    title: {
      en: 'Account Security & 2FA',
      'pt-BR': 'Segurança de Conta e 2FA',
      es: 'Seguridad de Cuenta y 2FA',
    },
    subtitle: {
      en: 'Email binding, 6-digit SMTP password recovery, RFC 6238 Authenticator 2FA with backup codes, and anti-scam protection.',
      'pt-BR': 'Vinculação de e-mail, recuperação por código SMTP de 6 dígitos, 2FA RFC 6238 com códigos de backup e proteção contra golpes.',
      es: 'Vinculación de correo, recuperación por código SMTP de 6 dígitos, 2FA RFC 6238 con códigos de respaldo y protección contra estafas.',
    },
    keywords: '2fa totp qr backup password reset email security strongold seguranca senha seguridad clave correo',
  },
];

export function getGuideTitle(slug: string, lang: SupportedLang = getLang()): string {
  const entry = WIKI_GUIDES.find((g) => g.slug === slug);
  if (!entry) return wl('Guides & Mechanics', 'Guias e Mecânicas', 'Guías y Mecánicas', lang);
  return entry.title[lang] ?? entry.title.en;
}

function renderLocationCard(loc: WikiLocation): string {
  const lang = getLang();
  const locCat = lang === 'pt-BR' ? loc.categoryPt || loc.category : lang === 'es' ? loc.categoryEs || loc.category : loc.category;
  const locSummary = lang === 'pt-BR' ? loc.summaryPt || loc.summary : lang === 'es' ? loc.summaryEs || loc.summary : loc.summary;
  return `
    <a class="wiki-card wiki-card-link wiki-media-card" href="#locations/${encodeURIComponent(loc.id)}">
      <div class="wiki-card-media">
        <img src="${escapeWikiHtml(loc.image)}" alt="${escapeWikiHtml(loc.name)}" loading="lazy" />
        <span class="wiki-media-tag ${loc.safeZone ? '' : 'crimson'}">${escapeWikiHtml(loc.safeZone ? locCat : 'PvP Lv 1–56')}</span>
      </div>
      <div class="wiki-card-body">
        <h3>${escapeWikiHtml(loc.name)}</h3>
        <p>${escapeWikiHtml(locSummary)}</p>
        <div class="wiki-loc-card-stats">
          <span>${loc.shops.length} ${escapeWikiHtml(wl('shops', 'lojas', 'tiendas'))}</span>
          <span>·</span>
          <span>${loc.quests.length} ${escapeWikiHtml(wl('quests', 'missões', 'misiones'))}</span>
          <span>·</span>
          <span>${loc.npcs.length + loc.monsters.length} NPCs</span>
        </div>
      </div>
    </a>
  `;
}

export function renderHomeOverview(data: WikiData, spriteHtml: (itemId: string) => string): string {
  const lang = getLang();
  const c = data.meta.counts;
  const featuredIds = new Set(['lumbridge', 'varrock', 'grand_exchange', 'falador', 'al_kharid', 'wilderness']);
  const featuredLocations = data.locations.filter((l) => featuredIds.has(l.id));

  const bossCopy = {
    en: {
      elvargTag: 'Dragon Slayer Boss',
      elvargDesc:
        'Final boss beneath <a href="#locations/karamja">Crandor Island</a>. Bring an <a href="#items/anti_dragon_shield">Anti-dragon shield</a> to unlock <a href="#items/rune_platebody">Rune platebody</a> &amp; <a href="#items/green_dhide_body">Green d’hide body</a>.',
      jadTag: 'TzHaar Fight Cave',
      jadDesc:
        'Guardian inside <a href="#dungeons/tzhaar_fight_cave">TzHaar Fight Cave</a>. Master <a href="#prayers">Protection Prayers</a> to claim the legendary <a href="#items/fire_cape">Fire cape</a>!',
      graardorTag: 'God Wars Dungeon',
      graardorDesc:
        'Commander inside <a href="#dungeons/god_wars_dungeon">God Wars Dungeon</a>. Drops <a href="#items/bandos_chestplate">Bandos chestplate</a>, <a href="#items/bandos_tassets">Bandos tassets</a> &amp; Godsword hilts.',
      kbdTag: 'Safe Lava Maze Lair',
      kbdDesc:
        'Reached via the <a href="#locations/wilderness">Wilderness</a> Lava Maze lever (<a href="#dungeons/kbd_lair">safe arena inside</a>!). Drops <a href="#items/dragon_pickaxe">Dragon pickaxe</a>, <a href="#items/draconic_visage">Draconic visage</a> &amp; Dragon bones.',
    },
    'pt-BR': {
      elvargTag: 'Chefe de Dragon Slayer',
      elvargDesc:
        'Chefe final sob <a href="#locations/karamja">Crandor Island</a>. Leve um <a href="#items/anti_dragon_shield">Anti-dragon shield</a> para liberar <a href="#items/rune_platebody">Rune platebody</a> e <a href="#items/green_dhide_body">Green d’hide body</a>.',
      jadTag: 'TzHaar Fight Cave',
      jadDesc:
        'Guardião dentro de <a href="#dungeons/tzhaar_fight_cave">TzHaar Fight Cave</a>. Domine as <a href="#prayers">Orações de Proteção</a> para conquistar a lendária <a href="#items/fire_cape">Fire cape</a>!',
      graardorTag: 'God Wars Dungeon',
      graardorDesc:
        'Comandante em <a href="#dungeons/god_wars_dungeon">God Wars Dungeon</a>. Dropa <a href="#items/bandos_chestplate">Bandos chestplate</a>, <a href="#items/bandos_tassets">Bandos tassets</a> e punhos de Godsword.',
      kbdTag: 'Covil Seguro no Lava Maze',
      kbdDesc:
        'Acessado pela alavanca do Lava Maze na <a href="#locations/wilderness">Wilderness</a> (<a href="#dungeons/kbd_lair">arena segura!</a>). Dropa <a href="#items/dragon_pickaxe">Dragon pickaxe</a>, <a href="#items/draconic_visage">Draconic visage</a> e Dragon bones.',
    },
    es: {
      elvargTag: 'Jefe de Dragon Slayer',
      elvargDesc:
        'Jefe final bajo <a href="#locations/karamja">Crandor Island</a>. Lleva un <a href="#items/anti_dragon_shield">Anti-dragon shield</a> para desbloquear <a href="#items/rune_platebody">Rune platebody</a> y <a href="#items/green_dhide_body">Green d’hide body</a>.',
      jadTag: 'TzHaar Fight Cave',
      jadDesc:
        'Guardián en <a href="#dungeons/tzhaar_fight_cave">TzHaar Fight Cave</a>. ¡Domina las <a href="#prayers">Plegarias de Protección</a> para obtener la legendaria <a href="#items/fire_cape">Fire cape</a>!',
      graardorTag: 'God Wars Dungeon',
      graardorDesc:
        'Comandante en <a href="#dungeons/god_wars_dungeon">God Wars Dungeon</a>. Suelta <a href="#items/bandos_chestplate">Bandos chestplate</a>, <a href="#items/bandos_tassets">Bandos tassets</a> y empuñaduras de Godsword.',
      kbdTag: 'Guarida Segura en Lava Maze',
      kbdDesc:
        'Accesible por la palanca del Lava Maze en <a href="#locations/wilderness">Wilderness</a> (<a href="#dungeons/kbd_lair">¡arena segura!</a>). Suelta <a href="#items/dragon_pickaxe">Dragon pickaxe</a>, <a href="#items/draconic_visage">Draconic visage</a> y Dragon bones.',
    },
  }[lang];

  return `
    <section class="wiki-hero">
      <div class="wiki-hero-kicker">${escapeWikiHtml(t('wiki.hero.kicker'))}</div>
      <h1>${escapeWikiHtml(t('wiki.hero.title'))}</h1>
      <p>${escapeWikiHtml(t('wiki.hero.desc'))}</p>
      <div class="wiki-hero-actions">
        <a class="wiki-play-cta" href="/play">${renderUiIcon('swords', 15)}<span>${escapeWikiHtml(t('wiki.side.playGame'))}</span></a>
        <a class="wiki-btn-secondary" href="#guides/getting-started">${renderUiIcon('book', 15)}<span>${escapeWikiHtml(t('wiki.side.gettingStarted'))}</span></a>
        <a class="wiki-btn-secondary" href="#guides/death-gravestones">${renderUiIcon('shieldLock', 15)}<span>${escapeWikiHtml(wl("Death & Gravestones", "Morte e Lápides", "Muerte y Lápidas"))}</span></a>
        <a class="wiki-btn-secondary" href="#locations">${renderUiIcon('castle', 15)}<span>${escapeWikiHtml(wl('Explore Locations', 'Explorar Locais', 'Explorar Lugares'))}</span></a>
      </div>
    </section>

    <div class="wiki-stats-grid">
      <a class="wiki-stat-card" href="#locations">
        <span class="wiki-stat-num">${c.locations}</span>
        <span class="wiki-stat-label">${escapeWikiHtml(wl('Locations & Cities', 'Localizações', 'Ubicaciones'))}</span>
        <span class="wiki-stat-sub">${escapeWikiHtml(wl('Full region articles', 'Artigos de região', 'Artículos de región'))}</span>
      </a>
      <a class="wiki-stat-card" href="#items">
        <span class="wiki-stat-num">${c.items}</span>
        <span class="wiki-stat-label">${escapeWikiHtml(t('wiki.home.statItems'))}</span>
        <span class="wiki-stat-sub">${escapeWikiHtml(wl(`${c.obtainableItems} obtainable · 100% sourced`, `${c.obtainableItems} obtíveis · 100% catalogados`, `${c.obtainableItems} obtenibles · 100% catalogados`))}</span>
      </a>
      <a class="wiki-stat-card" href="#npcs">
        <span class="wiki-stat-num">${c.npcs}</span>
        <span class="wiki-stat-label">${escapeWikiHtml(t('wiki.home.statNpcs'))}</span>
        <span class="wiki-stat-sub">${escapeWikiHtml(t('wiki.home.statNpcsSub', { bosses: c.bosses }))}</span>
      </a>
      <a class="wiki-stat-card" href="#quests">
        <span class="wiki-stat-num">${c.quests}</span>
        <span class="wiki-stat-label">${escapeWikiHtml(t('wiki.home.statQuests'))}</span>
        <span class="wiki-stat-sub">${escapeWikiHtml(t('wiki.home.statQuestsSub', { qp: c.questPoints }))}</span>
      </a>
      <a class="wiki-stat-card" href="#skills">
        <span class="wiki-stat-num">${c.playableSkills}</span>
        <span class="wiki-stat-label">${escapeWikiHtml(t('wiki.home.statSkills'))}</span>
        <span class="wiki-stat-sub">${escapeWikiHtml(t('wiki.home.statSkillsSub'))}</span>
      </a>
      <a class="wiki-stat-card" href="#shops">
        <span class="wiki-stat-num">${c.shops}</span>
        <span class="wiki-stat-label">${escapeWikiHtml(t('wiki.home.statShops'))}</span>
        <span class="wiki-stat-sub">${escapeWikiHtml(t('wiki.home.statShopsSub'))}</span>
      </a>
      <a class="wiki-stat-card" href="#spells">
        <span class="wiki-stat-num">${c.spells}</span>
        <span class="wiki-stat-label">${escapeWikiHtml(t('wiki.home.statSpells'))}</span>
        <span class="wiki-stat-sub">${escapeWikiHtml(t('wiki.home.statSpellsSub'))}</span>
      </a>
      <a class="wiki-stat-card" href="#prayers">
        <span class="wiki-stat-num">${c.prayers}</span>
        <span class="wiki-stat-label">${escapeWikiHtml(t('wiki.home.statPrayers'))}</span>
        <span class="wiki-stat-sub">${escapeWikiHtml(t('wiki.home.statPrayersSub'))}</span>
      </a>
      <a class="wiki-stat-card" href="#dungeons">
        <span class="wiki-stat-num">${c.dungeons}</span>
        <span class="wiki-stat-label">${escapeWikiHtml(t('wiki.home.statDungeons'))}</span>
        <span class="wiki-stat-sub">${escapeWikiHtml(t('wiki.home.statDungeonsSub'))}</span>
      </a>
    </div>

    <h2 class="wiki-section-title">${escapeWikiHtml(wl('Guides & Game Mechanics', 'Guias e Mecânicas do Jogo', 'Guías y Mecánicas del Juego'))}</h2>
    <div class="wiki-card-grid">
      ${WIKI_GUIDES.map(
        (g) => `
          <a class="wiki-card wiki-card-link" href="#guides/${g.slug}">
            <div class="wiki-card-head">
              <span class="wiki-emblem-box" aria-hidden="true">${renderUiIcon(g.icon, 18)}</span>
              <h3>${escapeWikiHtml(g.title[lang] ?? g.title.en)}</h3>
            </div>
            <p>${escapeWikiHtml(g.subtitle[lang] ?? g.subtitle.en)}</p>
          </a>
        `
      ).join('')}
    </div>

    <h2 class="wiki-section-title">${escapeWikiHtml(t('wiki.home.iconicBosses'))}</h2>
    <div class="wiki-card-grid">
      <div class="wiki-card">
        <a class="wiki-boss-card-head" href="#npcs/elvarg_dragon">
          <img class="wiki-npc-thumb lg boss" src="/assets/wiki/npcs/elvarg_dragon.webp" alt="Elvarg" width="64" height="64" loading="lazy" />
          <div>
            <h3>Elvarg (Lv 83)</h3>
            <div class="wiki-boss-loot">${spriteHtml('anti_dragon_shield')}<span>${escapeWikiHtml(bossCopy.elvargTag)}</span></div>
          </div>
        </a>
        <p>${bossCopy.elvargDesc}</p>
      </div>
      <div class="wiki-card">
        <a class="wiki-boss-card-head" href="#npcs/tztok_jad">
          <img class="wiki-npc-thumb lg boss" src="/assets/wiki/npcs/tztok_jad.webp" alt="TzTok-Jad" width="64" height="64" loading="lazy" />
          <div>
            <h3>TzTok-Jad (Lv 702)</h3>
            <div class="wiki-boss-loot">${spriteHtml('fire_cape')}<span>${escapeWikiHtml(bossCopy.jadTag)}</span></div>
          </div>
        </a>
        <p>${bossCopy.jadDesc}</p>
      </div>
      <div class="wiki-card">
        <a class="wiki-boss-card-head" href="#npcs/general_graardor">
          <img class="wiki-npc-thumb lg boss" src="/assets/wiki/npcs/general_graardor.webp" alt="General Graardor" width="64" height="64" loading="lazy" />
          <div>
            <h3>General Graardor (Lv 624)</h3>
            <div class="wiki-boss-loot">${spriteHtml('bandos_chestplate')}<span>${escapeWikiHtml(bossCopy.graardorTag)}</span></div>
          </div>
        </a>
        <p>${bossCopy.graardorDesc}</p>
      </div>
      <div class="wiki-card">
        <a class="wiki-boss-card-head" href="#npcs/king_black_dragon">
          <img class="wiki-npc-thumb lg boss" src="/assets/wiki/npcs/king_black_dragon.webp" alt="King Black Dragon" width="64" height="64" loading="lazy" />
          <div>
            <h3>King Black Dragon (Lv 276)</h3>
            <div class="wiki-boss-loot">${spriteHtml('dragon_pickaxe')}<span>${escapeWikiHtml(bossCopy.kbdTag)}</span></div>
          </div>
        </a>
        <p>${bossCopy.kbdDesc}</p>
      </div>
    </div>

    <div class="wiki-section-head-row">
      <h2 class="wiki-section-title">${escapeWikiHtml(t('wiki.home.exploreRegions'))}</h2>
      <a class="wiki-section-more" href="#locations">${escapeWikiHtml(wl(`View all ${data.locations.length} Locations`, `Ver todas as ${data.locations.length} Localizações`, `Ver las ${data.locations.length} Ubicaciones`))} ${renderUiIcon('chevronRight', 14)}</a>
    </div>
    <div class="wiki-card-grid">
      ${featuredLocations.map(renderLocationCard).join('')}
    </div>
  `;
}

function wrapGuideLayout(opts: {
  slug: string;
  icon: UiIconName;
  title: string;
  subtitle: string;
  toc: TocSection[];
  bodyHtml: string;
  infoboxRows: [string, string][];
  bannerImg?: string;
}): string {
  return `
    <div class="wiki-breadcrumb">
      <a href="#home">Wiki</a> <span>/</span> <span>${escapeWikiHtml(t('wiki.side.guides'))}</span> <span>/</span> <span>${escapeWikiHtml(opts.title)}</span>
    </div>

    <div class="wiki-detail-grid">
      <article class="wiki-article-main wiki-prose">
        <div class="wiki-page-header">
          <div class="cell-item">
            <span class="wiki-emblem-box" aria-hidden="true">${renderUiIcon(opts.icon, 20)}</span>
            <div>
              <h1>${escapeWikiHtml(opts.title)}</h1>
              <p>${escapeWikiHtml(opts.subtitle)}</p>
            </div>
          </div>
        </div>
        ${renderToc(opts.toc)}
        ${opts.bodyHtml}
      </article>

      <aside class="wiki-infobox">
        ${opts.bannerImg ? `<div class="wiki-infobox-banner"><img src="${escapeWikiHtml(opts.bannerImg)}" alt="${escapeWikiHtml(opts.title)}" /></div>` : ''}
        <div class="wiki-infobox-head">
          <h2>${escapeWikiHtml(wl('Quick Reference', 'Referência Rápida', 'Referencia Rápida'))}</h2>
        </div>
        <div class="wiki-infobox-rows">
          ${opts.infoboxRows
            .map(
              ([k, v]) =>
                `<div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeWikiHtml(k)}</span><span class="wiki-infobox-v">${v}</span></div>`
            )
            .join('')}
        </div>
      </aside>
    </div>
  `;
}

export function renderGuidePage(
  slug: string,
  data: WikiData,
  spriteHtml: (itemId: string) => string
): string {
  const lang = getLang();
  const guideMeta = WIKI_GUIDES.find((g) => g.slug === slug) ?? WIKI_GUIDES[0];
  const title = guideMeta.title[lang] ?? guideMeta.title.en;
  const subtitle = guideMeta.subtitle[lang] ?? guideMeta.subtitle.en;

  // =========================================================================
  // GUIDE 1: GETTING STARTED & TUTORIAL ISLAND
  // =========================================================================
  if (slug === 'getting-started') {
    const starterLocs = data.locations.filter((l) =>
      ['tutorial_island', 'lumbridge', 'grand_exchange', 'zanaris'].includes(l.id)
    );
    const toc: TocSection[] = [
      { id: 'gs-account', label: wl('Creating Your Account', 'Criando Sua Conta', 'Creando Tu Cuenta') },
      { id: 'gs-tutorial', label: wl('Tutorial Island (9 Stages)', 'Tutorial Island (9 Estágios)', 'Tutorial Island (9 Etapas)') },
      { id: 'gs-lumbridge', label: wl('First 15 Minutes in Lumbridge', 'Primeiros 15 Minutos em Lumbridge', 'Primeros 15 Minutos en Lumbridge') },
      { id: 'gs-milestones', label: wl('Progression Milestones', 'Grandes Marcos de Progressão', 'Hitos de Progresión') },
    ];
    const bodyHtml = {
      en: `
        <h2 id="gs-account">1. Creating Your Account</h2>
        <p>Open <a href="/play"><strong>Play Open OldRune (/play)</strong></a> and click <strong>Create Account</strong>. Pick a unique username, a strong password, and optionally bind an <strong>email address</strong> for password resets and <a href="#guides/security">2FA Account Security</a>.</p>
        <div class="wiki-callout"><strong>Tutorial Island vs. Skip Tutorial:</strong> New players are encouraged to complete all 9 stages of <a href="#locations/tutorial_island">Tutorial Island</a>. Returning players can check <strong>Skip Tutorial Island</strong> during registration — or click <strong>Skip Tutorial</strong> inside Settings at any time — to arrive directly in <a href="#locations/lumbridge">Lumbridge</a> with the complete starter kit!</div>

        <h2 id="gs-tutorial">2. Tutorial Island (9 Guided Stages)</h2>
        <ol>
          <li><strong><a href="#npcs/gielinor_guide">Gielinor Guide</a>:</strong> Customize your character, inspect Settings, and step outside.</li>
          <li><strong><a href="#npcs/survival_expert">Survival Expert</a>:</strong> Chop trees with your <a href="#items/bronze_axe">Bronze axe</a>, light a fire with a <a href="#items/tinderbox">Tinderbox</a>, net <a href="#items/raw_shrimps">Raw shrimps</a>, and cook them.</li>
          <li><strong><a href="#npcs/master_chef">Master Chef</a>:</strong> Combine <a href="#items/pot_of_flour">Pot of flour</a> + <a href="#items/bucket_of_water">Bucket of water</a> and bake <a href="#items/bread">Bread</a>.</li>
          <li><strong><a href="#npcs/quest_guide">Quest Guide</a>:</strong> Open your Quest Journal and descend to the underground mine.</li>
          <li><strong><a href="#npcs/mining_instructor">Mining Instructor</a>:</strong> Mine <a href="#items/tin_ore">Tin ore</a> &amp; <a href="#items/copper_ore">Copper ore</a>, smelt a <a href="#items/bronze_bar">Bronze bar</a>, and smith a <a href="#items/bronze_dagger">Bronze dagger</a>.</li>
          <li><strong><a href="#npcs/combat_instructor">Combat Instructor</a>:</strong> Equip melee gear and a <a href="#items/shortbow">Shortbow</a> to defeat a Giant rat.</li>
          <li><strong>Account Guide &amp; Bank:</strong> Visit the Bank booth (400 slots, 8 tabs, placeholders &amp; Bank Notes).</li>
          <li><strong><a href="#npcs/brother_brace">Brother Brace</a>:</strong> Learn <a href="#skills/prayer">Prayer</a> and Friends/Ignore lists.</li>
          <li><strong><a href="#npcs/magic_instructor">Magic Instructor</a>:</strong> Cast <a href="#spells">Wind Strike</a> on a chicken and teleport to <a href="#locations/lumbridge">Lumbridge</a>!</li>
        </ol>

        <h2 id="gs-lumbridge">3. Your First 15 Minutes in Lumbridge</h2>
        <ol>
          <li><strong>Lumbridge Castle Rooftop Bank (Plane 2):</strong> Climb either spiral staircase twice to access your 400-slot Bank.</li>
          <li><strong>Free Starter Supplies:</strong> Speak to <a href="#npcs/melee_tutor">Harlan</a>, <a href="#npcs/ranged_tutor">Nemarti</a>, and <a href="#npcs/magic_tutor">Mikasi</a> north of <a href="#locations/lumbridge">Lumbridge Castle</a> for free starter weapons, arrows, and 30 <a href="#items/air_rune">Air rune</a> + <a href="#items/mind_rune">Mind rune</a>.</li>
          <li><strong>Quick Starter Quests:</strong> Complete <a href="#quests/cooks_assistant">Cook's Assistant</a>, <a href="#quests/sheep_shearer">Sheep Shearer</a>, <a href="#quests/restless_ghost">The Restless Ghost</a>, and <a href="#quests/x_marks_the_spot">X Marks the Spot</a> using the built-in <a href="#guides/plugins">Quest Helper</a>.</li>
          <li><strong>Stronghold of Security:</strong> Descend in <a href="#locations/barbarian_village">Barbarian Village</a> for <strong>10,000 Coins</strong> and <a href="#items/fancy_boots">Fancy boots</a> or <a href="#items/fighting_boots">Fighting boots</a>!</li>
          <li><strong>Grand Exchange:</strong> Head north-west of <a href="#locations/varrock">Varrock</a> to the <a href="#locations/grand_exchange">Grand Exchange</a> to buy gear or sell resources offline.</li>
        </ol>

        <h2 id="gs-milestones">4. Iconic Progression Milestones</h2>
        <div class="wiki-card-grid">
          <a class="wiki-card wiki-card-link" href="#quests/dragon_slayer">
            <div class="cell-item">${spriteHtml('rune_platebody')}<h3>Dragon Slayer (32 QP)</h3></div>
            <p>Defeat Elvarg beneath Crandor Island to unlock Rune platebody and Green d’hide body.</p>
          </a>
          <a class="wiki-card wiki-card-link" href="#quests/lost_city">
            <div class="cell-item">${spriteHtml('dramen_staff')}<h3>Lost City &amp; Zanaris</h3></div>
            <p>Carve a Dramen staff to enter Zanaris Fairy City and unlock the Dragon Weapon Market.</p>
          </a>
          <a class="wiki-card wiki-card-link" href="#locations/taverley">
            <div class="cell-item">${spriteHtml('dragon_defender')}<h3>Warriors' Guild P2</h3></div>
            <p>Fight Cyclops on Floor 2 to climb from Bronze defender all the way to Dragon defender.</p>
          </a>
        </div>
        <div class="wiki-card-grid wiki-guide-gallery" style="margin-top:16px;">
          ${starterLocs.map(renderLocationCard).join('')}
        </div>
      `,
      'pt-BR': `
        <h2 id="gs-account">1. Criando Sua Conta</h2>
        <p>Acesse <a href="/play"><strong>Jogar Open OldRune (/play)</strong></a> e clique em <strong>Criar Conta</strong>. Escolha um nome único, uma senha forte e vincule opcionalmente um <strong>e-mail</strong> para recuperação de senha e <a href="#guides/security">Segurança 2FA</a>.</p>
        <div class="wiki-callout"><strong>Tutorial Island ou Pular Tutorial:</strong> Novos jogadores podem curtir os 9 estágios completos de <a href="#locations/tutorial_island">Tutorial Island</a>. Veteranos podem marcar <strong>Pular Tutorial Island</strong> no cadastro — ou clicar em <strong>Pular Tutorial</strong> em Opções — para chegar direto em <a href="#locations/lumbridge">Lumbridge</a> com o kit inicial!</div>

        <h2 id="gs-tutorial">2. Tutorial Island (9 Estágios Guiados)</h2>
        <ol>
          <li><strong><a href="#npcs/gielinor_guide">Gielinor Guide</a>:</strong> Personalize seu personagem, abra Opções e saia pela porta.</li>
          <li><strong><a href="#npcs/survival_expert">Survival Expert</a>:</strong> Corte árvores com seu <a href="#items/bronze_axe">Bronze axe</a>, acenda uma fogueira com <a href="#items/tinderbox">Tinderbox</a>, pesque <a href="#items/raw_shrimps">Raw shrimps</a> e cozinhe.</li>
          <li><strong><a href="#npcs/master_chef">Master Chef</a>:</strong> Misture <a href="#items/pot_of_flour">Pot of flour</a> + <a href="#items/bucket_of_water">Bucket of water</a> e asse <a href="#items/bread">Bread</a>.</li>
          <li><strong><a href="#npcs/quest_guide">Quest Guide</a>:</strong> Abra seu Diário de Missões e desça para a mina subterrânea.</li>
          <li><strong><a href="#npcs/mining_instructor">Mining Instructor</a>:</strong> Minere <a href="#items/tin_ore">Tin ore</a> e <a href="#items/copper_ore">Copper ore</a>, funda uma <a href="#items/bronze_bar">Bronze bar</a> e forje uma <a href="#items/bronze_dagger">Bronze dagger</a>.</li>
          <li><strong><a href="#npcs/combat_instructor">Combat Instructor</a>:</strong> Equipe armas corpo a corpo e um <a href="#items/shortbow">Shortbow</a> para derrotar um Giant rat.</li>
          <li><strong>Account Guide e Banco:</strong> Conheça o Banco (400 espaços, 8 abas, marcadores e Notas Bancárias).</li>
          <li><strong><a href="#npcs/brother_brace">Brother Brace</a>:</strong> Aprenda <a href="#skills/prayer">Prayer</a> e listas de Amigos/Ignorados.</li>
          <li><strong><a href="#npcs/magic_instructor">Magic Instructor</a>:</strong> Lance <a href="#spells">Wind Strike</a> em uma galinha e teleporte para <a href="#locations/lumbridge">Lumbridge</a>!</li>
        </ol>

        <h2 id="gs-lumbridge">3. Seus Primeiros 15 Minutos em Lumbridge</h2>
        <ol>
          <li><strong>Banco no Terraço de Lumbridge Castle (Andar 2):</strong> Suba as escadas em espiral duas vezes para acessar seus 400 espaços de banco.</li>
          <li><strong>Suprimentos Grátis dos Tutores:</strong> Fale com <a href="#npcs/melee_tutor">Harlan</a>, <a href="#npcs/ranged_tutor">Nemarti</a> e <a href="#npcs/magic_tutor">Mikasi</a> ao norte de <a href="#locations/lumbridge">Lumbridge Castle</a> para receber armas, flechas e 30 <a href="#items/air_rune">Air rune</a> + <a href="#items/mind_rune">Mind rune</a> grátis.</li>
          <li><strong>Missões Iniciais Rápidas:</strong> Complete <a href="#quests/cooks_assistant">Cook's Assistant</a>, <a href="#quests/sheep_shearer">Sheep Shearer</a>, <a href="#quests/restless_ghost">The Restless Ghost</a> e <a href="#quests/x_marks_the_spot">X Marks the Spot</a> com o <a href="#guides/plugins">Quest Helper</a> integrado.</li>
          <li><strong>Stronghold of Security:</strong> Desça em <a href="#locations/barbarian_village">Barbarian Village</a> para conquistar <strong>10.000 Coins</strong> e <a href="#items/fancy_boots">Fancy boots</a> ou <a href="#items/fighting_boots">Fighting boots</a>!</li>
          <li><strong>Grand Exchange:</strong> Vá ao noroeste de <a href="#locations/varrock">Varrock</a> até o <a href="#locations/grand_exchange">Grand Exchange</a> para negociar mesmo offline.</li>
        </ol>

        <h2 id="gs-milestones">4. Grandes Marcos de Progressão</h2>
        <div class="wiki-card-grid">
          <a class="wiki-card wiki-card-link" href="#quests/dragon_slayer">
            <div class="cell-item">${spriteHtml('rune_platebody')}<h3>Dragon Slayer (32 QP)</h3></div>
            <p>Derrote Elvarg sob Crandor Island para liberar Rune platebody e Green d’hide body.</p>
          </a>
          <a class="wiki-card wiki-card-link" href="#quests/lost_city">
            <div class="cell-item">${spriteHtml('dramen_staff')}<h3>Lost City &amp; Zanaris</h3></div>
            <p>Esculpa um Dramen staff para entrar em Zanaris e liberar o mercado de armas Dragon.</p>
          </a>
          <a class="wiki-card wiki-card-link" href="#locations/taverley">
            <div class="cell-item">${spriteHtml('dragon_defender')}<h3>Warriors' Guild P2</h3></div>
            <p>Derrote Cyclops no 2º andar para evoluir de Bronze defender até Dragon defender.</p>
          </a>
        </div>
        <div class="wiki-card-grid wiki-guide-gallery" style="margin-top:16px;">
          ${starterLocs.map(renderLocationCard).join('')}
        </div>
      `,
      es: `
        <h2 id="gs-account">1. Creando Tu Cuenta</h2>
        <p>Abre <a href="/play"><strong>Jugar Open OldRune (/play)</strong></a> y haz clic en <strong>Crear Cuenta</strong>. Elige un nombre único, una contraseña fuerte y vincula opcionalmente un <strong>correo</strong> para recuperación y <a href="#guides/security">Seguridad 2FA</a>.</p>
        <div class="wiki-callout"><strong>Tutorial Island o Saltar Tutorial:</strong> Los nuevos jugadores pueden vivir las 9 etapas de <a href="#locations/tutorial_island">Tutorial Island</a>. Los veteranos pueden marcar <strong>Saltar Tutorial Island</strong> al registrarse — o pulsar <strong>Saltar Tutorial</strong> en Ajustes — para aparecer en <a href="#locations/lumbridge">Lumbridge</a> con el kit inicial completo.</div>

        <h2 id="gs-tutorial">2. Tutorial Island (9 Etapas Guiadas)</h2>
        <ol>
          <li><strong><a href="#npcs/gielinor_guide">Gielinor Guide</a>:</strong> Personaliza tu personaje, abre Ajustes y sal por la puerta.</li>
          <li><strong><a href="#npcs/survival_expert">Survival Expert</a>:</strong> Tala con tu <a href="#items/bronze_axe">Bronze axe</a>, enciende fuego con <a href="#items/tinderbox">Tinderbox</a>, pesca <a href="#items/raw_shrimps">Raw shrimps</a> y cocínalos.</li>
          <li><strong><a href="#npcs/master_chef">Master Chef</a>:</strong> Combina <a href="#items/pot_of_flour">Pot of flour</a> + <a href="#items/bucket_of_water">Bucket of water</a> y hornea <a href="#items/bread">Bread</a>.</li>
          <li><strong><a href="#npcs/quest_guide">Quest Guide</a>:</strong> Abre el Diario de Misiones y baja a la mina subterránea.</li>
          <li><strong><a href="#npcs/mining_instructor">Mining Instructor</a>:</strong> Mina <a href="#items/tin_ore">Tin ore</a> y <a href="#items/copper_ore">Copper ore</a>, funde una <a href="#items/bronze_bar">Bronze bar</a> y forja una <a href="#items/bronze_dagger">Bronze dagger</a>.</li>
          <li><strong><a href="#npcs/combat_instructor">Combat Instructor</a>:</strong> Equipa armas cuerpo a cuerpo y un <a href="#items/shortbow">Shortbow</a> para vencer a una Giant rat.</li>
          <li><strong>Account Guide y Banco:</strong> Conoce el Banco (400 espacios, 8 pestañas, marcadores y Notas Bancarias).</li>
          <li><strong><a href="#npcs/brother_brace">Brother Brace</a>:</strong> Aprende <a href="#skills/prayer">Prayer</a> y listas de Amigos/Ignorados.</li>
          <li><strong><a href="#npcs/magic_instructor">Magic Instructor</a>:</strong> Lanza <a href="#spells">Wind Strike</a> a una gallina y teletranspórtate a <a href="#locations/lumbridge">Lumbridge</a>.</li>
        </ol>

        <h2 id="gs-lumbridge">3. Tus Primeros 15 Minutos en Lumbridge</h2>
        <ol>
          <li><strong>Banco de la Azotea de Lumbridge Castle (Piso 2):</strong> Sube las escaleras de caracol dos veces para usar tus 400 espacios de banco.</li>
          <li><strong>Equipo Gratis de Tutores:</strong> Habla con <a href="#npcs/melee_tutor">Harlan</a>, <a href="#npcs/ranged_tutor">Nemarti</a> y <a href="#npcs/magic_tutor">Mikasi</a> al norte de <a href="#locations/lumbridge">Lumbridge Castle</a> por armas, flechas y 30 <a href="#items/air_rune">Air rune</a> + <a href="#items/mind_rune">Mind rune</a> gratis.</li>
          <li><strong>Misiones Iniciales Rápidas:</strong> Completa <a href="#quests/cooks_assistant">Cook's Assistant</a>, <a href="#quests/sheep_shearer">Sheep Shearer</a>, <a href="#quests/restless_ghost">The Restless Ghost</a> y <a href="#quests/x_marks_the_spot">X Marks the Spot</a> con el <a href="#guides/plugins">Quest Helper</a>.</li>
          <li><strong>Stronghold of Security:</strong> Baja en <a href="#locations/barbarian_village">Barbarian Village</a> por <strong>10.000 Coins</strong> y <a href="#items/fancy_boots">Fancy boots</a> o <a href="#items/fighting_boots">Fighting boots</a>.</li>
          <li><strong>Grand Exchange:</strong> Ve al noroeste de <a href="#locations/varrock">Varrock</a> hacia el <a href="#locations/grand_exchange">Grand Exchange</a> para comerciar incluso desconectado.</li>
        </ol>

        <h2 id="gs-milestones">4. Hitos Clave de Progresión</h2>
        <div class="wiki-card-grid">
          <a class="wiki-card wiki-card-link" href="#quests/dragon_slayer">
            <div class="cell-item">${spriteHtml('rune_platebody')}<h3>Dragon Slayer (32 QP)</h3></div>
            <p>Derrota a Elvarg bajo Crandor Island para desbloquear Rune platebody y Green d’hide body.</p>
          </a>
          <a class="wiki-card wiki-card-link" href="#quests/lost_city">
            <div class="cell-item">${spriteHtml('dramen_staff')}<h3>Lost City &amp; Zanaris</h3></div>
            <p>Talla un Dramen staff para entrar a Zanaris y desbloquear el mercado de armas Dragon.</p>
          </a>
          <a class="wiki-card wiki-card-link" href="#locations/taverley">
            <div class="cell-item">${spriteHtml('dragon_defender')}<h3>Warriors' Guild P2</h3></div>
            <p>Vence Cyclops en el 2.º piso para subir de Bronze defender hasta Dragon defender.</p>
          </a>
        </div>
        <div class="wiki-card-grid wiki-guide-gallery" style="margin-top:16px;">
          ${starterLocs.map(renderLocationCard).join('')}
        </div>
      `,
    }[lang];

    return wrapGuideLayout({
      slug,
      icon: guideMeta.icon,
      title,
      subtitle,
      toc,
      bodyHtml,
      bannerImg: '/assets/wiki/locations/lumbridge.webp',
      infoboxRows: [
        [wl('Starter Town', 'Cidade Inicial', 'Ciudad Inicial'), '<a href="#locations/lumbridge">Lumbridge</a>'],
        [wl('Tutorial', 'Tutorial', 'Tutorial'), '<a href="#locations/tutorial_island">Tutorial Island (9 stages)</a>'],
        [wl('Bank Capacity', 'Espaços no Banco', 'Capacidad del Banco'), '400 slots · 8 tabs'],
        [wl('Playable Skills', 'Habilidades', 'Habilidades'), `<a href="#skills">${data.meta.counts.playableSkills}</a>`],
        [wl('Total Quests', 'Missões', 'Misiones'), `<a href="#quests">${data.meta.counts.quests} (${data.meta.counts.questPoints} QP)</a>`],
      ],
    });
  }

  // =========================================================================
  // GUIDE 2: DEATH, GRAVESTONES & DEATH'S OFFICE (NEW WAVE 18!)
  // =========================================================================
  if (slug === 'death-gravestones') {
    const toc: TocSection[] = [
      { id: 'dg-pvm', label: wl('PvM Death & 15-Minute Gravestones', 'Morte em PvM e Lápides de 15 Minutos', 'Muerte PvM y Lápidas de 15 Minutos') },
      { id: 'dg-office', label: wl("Death's Office & Death's Coffer", "Death's Office e Death's Coffer", "Death's Office y Death's Coffer") },
      { id: 'dg-fees', label: wl('Reclaim Fees & Kept Items', 'Taxas de Recuperação e Itens Mantidos', 'Tarifas de Recuperación y Objetos Conservados') },
      { id: 'dg-wildy', label: wl('Wilderness PvP & PK Skulling', 'Wilderness PvP e Caveira PK', 'Wilderness PvP y Calavera PK') },
    ];
    const bodyHtml = {
      en: `
        <h2 id="dg-pvm">1. PvM Death &amp; 15-Minute Gravestones</h2>
        <p>When defeated by a monster outside PvP <a href="#locations/wilderness">Wilderness</a>, you respawn safely in <a href="#locations/lumbridge">Lumbridge</a> keeping your <strong>3 most valuable items</strong> (or <strong>4 items</strong> with <a href="#prayers">Protect Item</a> active). Every other carried or worn item is placed securely inside your personal <strong>Gravestone</strong> at the exact spot you fell!</p>
        <ul>
          <li><strong>15-Minute Active Countdown:</strong> Your Gravestone lasts for <strong>15:00 of logged-in time</strong> — the timer pauses whenever you log out, and persists across server restarts!</li>
          <li><strong>Live HUD Tracker &amp; Pathing:</strong> A compact Gravestone pill appears on your HUD displaying remaining <code>MM:SS</code> and region name. Clicking it plots a <a href="#guides/plugins">Shortest Path</a> trail directly back to your Gravestone on both the Minimap and World Map.</li>
          <li><strong>One-Click Recovery:</strong> Interact with your Gravestone to open the recovery interface and click <strong>Loot All &amp; Re-Equip</strong> to restore your gear instantly!</li>
        </ul>

        <h2 id="dg-office">2. Death's Office &amp; Death's Coffer</h2>
        <p>If your 15-minute Gravestone expires — or if you prefer not to run back into a dangerous boss lair — your items are <strong>never deleted</strong>! They are automatically transferred to <strong><a href="#npcs/death_reaper">Death</a></strong> inside <strong>Death's Domain</strong>, located directly beside <a href="#locations/lumbridge">Lumbridge Church Graveyard</a> <code>(467, 836)</code>.</p>
        <div class="wiki-callout"><strong>Summon Active Gravestone:</strong> Speak with <a href="#npcs/death_reaper">Death</a> or click the <strong>Death's Domain</strong> portal in Lumbridge Graveyard to reclaim expired items at any time — or pull an active Gravestone directly to Death's Office!</div>
        <ul>
          <li><strong>Death's Coffer:</strong> Deposit GP into your personal Death's Coffer to pay reclaim fees seamlessly without carrying cash.</li>
          <li><strong>Safe Minigame / Tutorial Deaths:</strong> Deaths on <a href="#locations/tutorial_island">Tutorial Island</a> or designated safe zones keep 100% of your items with zero fee.</li>
        </ul>

        <h2 id="dg-fees">3. Reclaim Fees &amp; Items Kept on Death</h2>
        <p>Open the <strong>Items Kept on Death</strong> modal from your Equipment tab before challenging bosses like <a href="#npcs/elvarg_dragon">Elvarg</a>, <a href="#npcs/tztok_jad">TzTok-Jad</a>, or <a href="#npcs/general_graardor">General Graardor</a> to preview exactly which items are protected, which go to your Gravestone, and their exact reclaim fees:</p>
        <div class="wiki-table-wrap">
          <table class="wiki-table">
            <thead><tr><th>Death Scenario</th><th>Kept Items</th><th>Remaining Items</th><th>Fee</th></tr></thead>
            <tbody>
              <tr><td><strong>PvM (Unskulled)</strong></td><td>3 (+1 Protect Item)</td><td>15:00 Gravestone → Death's Office</td><td>Low value-tiered fee (low-value items free!)</td></tr>
              <tr><td><strong>Death's Office (Expired)</strong></td><td>3 (+1 Protect Item)</td><td>Held safely indefinitely by <a href="#npcs/death_reaper">Death</a></td><td>5% item value (capped) via Coins / Coffer</td></tr>
              <tr><td><strong>Wilderness PvP (Unskulled)</strong></td><td>3 (+1 Protect Item)</td><td>Dropped as loot for the killer</td><td>Full PvP risk</td></tr>
              <tr><td><strong>Wilderness PvP (Skulled)</strong></td><td>0 (+1 Protect Item)</td><td>Dropped as loot for the killer</td><td>Full PvP risk</td></tr>
            </tbody>
          </table>
        </div>

        <h2 id="dg-wildy">4. Wilderness PvP &amp; PK Skulling</h2>
        <p>Crossing the <a href="#locations/wilderness">Wilderness Ditch</a> enables player-versus-player combat (Levels 1–56). Attacking another player first grants a <strong>PK Skull</strong>, reducing your protected items from 3 down to <strong>0</strong> (or <strong>1</strong> with <a href="#prayers">Protect Item</a>). Note that <a href="#dungeons/mage_bank_cavern">Mage Bank Cavern</a> and <a href="#dungeons/kbd_lair">King Black Dragon Lair</a> are 100% safe non-PvP interiors!</p>
      `,
      'pt-BR': `
        <h2 id="dg-pvm">1. Morte em PvM e Lápides de 15 Minutos</h2>
        <p>Ao ser derrotado por um monstro fora do PvP da <a href="#locations/wilderness">Wilderness</a>, você renasce em segurança em <a href="#locations/lumbridge">Lumbridge</a> mantendo seus <strong>3 itens mais valiosos</strong> (ou <strong>4 itens</strong> com <a href="#prayers">Protect Item</a> ativo). Todos os demais itens carregados ou equipados ficam guardados em sua <strong>Lápide (Gravestone)</strong> exatamente onde você caiu!</p>
        <ul>
          <li><strong>Contador de 15 Minutos:</strong> Sua Lápide dura <strong>15:00 de tempo conectado</strong> — o cronômetro pausa quando você sai do jogo e sobrevive a reinícios do servidor!</li>
          <li><strong>Rastreador no HUD e Rota:</strong> Um emblema compacto no HUD exibe o tempo <code>MM:SS</code> e a região. Clicar nele traça a rota do <a href="#guides/plugins">Shortest Path</a> direto até sua Lápide no Minimapa e no Mapa-Múndi.</li>
          <li><strong>Recuperação em 1 Clique:</strong> Interaja com sua Lápide para abrir a janela de recuperação e clique em <strong>Saquear Tudo e Reequipar</strong>!</li>
        </ul>

        <h2 id="dg-office">2. Death's Office e Death's Coffer</h2>
        <p>Se sua Lápide de 15 minutos expirar — ou se você preferir não voltar a um covil perigoso — seus itens <strong>nunca são apagados</strong>! Eles são transferidos automaticamente para <strong><a href="#npcs/death_reaper">Death</a></strong> em <strong>Death's Domain</strong>, bem ao lado do cemitério da igreja de <a href="#locations/lumbridge">Lumbridge</a> <code>(467, 836)</code>.</p>
        <div class="wiki-callout"><strong>Trazer Lápide Ativa:</strong> Fale com <a href="#npcs/death_reaper">Death</a> ou clique no portal de <strong>Death's Domain</strong> no cemitério de Lumbridge para resgatar itens expirados a qualquer momento — ou puxar sua Lápide ativa direto para o Death's Office!</div>
        <ul>
          <li><strong>Death's Coffer:</strong> Deposite moedas no cofre de Death para pagar taxas de recuperação automaticamente.</li>
          <li><strong>Mortes Seguras:</strong> Mortes em <a href="#locations/tutorial_island">Tutorial Island</a> ou zonas seguras preservam 100% dos itens sem custo.</li>
        </ul>

        <h2 id="dg-fees">3. Taxas de Recuperação e Itens Mantidos ao Morrer</h2>
        <p>Abra o modal <strong>Itens Mantidos ao Morrer</strong> na aba de Equipamentos antes de enfrentar chefes como <a href="#npcs/elvarg_dragon">Elvarg</a>, <a href="#npcs/tztok_jad">TzTok-Jad</a> ou <a href="#npcs/general_graardor">General Graardor</a> para conferir exatamente o que fica protegido e o custo de resgate:</p>
        <div class="wiki-table-wrap">
          <table class="wiki-table">
            <thead><tr><th>Cenário</th><th>Itens Mantidos</th><th>Restante</th><th>Taxa</th></tr></thead>
            <tbody>
              <tr><td><strong>PvM (Sem Caveira)</strong></td><td>3 (+1 Protect Item)</td><td>Lápide 15:00 → Death's Office</td><td>Taxa escalonada baixa (itens simples grátis!)</td></tr>
              <tr><td><strong>Death's Office (Expirada)</strong></td><td>3 (+1 Protect Item)</td><td>Guardado sem prazo por <a href="#npcs/death_reaper">Death</a></td><td>5% do valor (com teto) via Coins / Coffer</td></tr>
              <tr><td><strong>Wilderness PvP (Sem Caveira)</strong></td><td>3 (+1 Protect Item)</td><td>Saque deixado para o abatedor</td><td>Risco total PvP</td></tr>
              <tr><td><strong>Wilderness PvP (Com Caveira)</strong></td><td>0 (+1 Protect Item)</td><td>Saque deixado para o abatedor</td><td>Risco total PvP</td></tr>
            </tbody>
          </table>
        </div>

        <h2 id="dg-wildy">4. Wilderness PvP e Caveira PK</h2>
        <p>Saltar a <a href="#locations/wilderness">Wilderness Ditch</a> ativa combate PvP (Níveis 1–56). Atacar outro jogador primeiro aplica uma <strong>Caveira PK</strong>, reduzindo seus itens protegidos de 3 para <strong>0</strong> (ou <strong>1</strong> com <a href="#prayers">Protect Item</a>). Lembre-se que <a href="#dungeons/mage_bank_cavern">Mage Bank Cavern</a> e <a href="#dungeons/kbd_lair">King Black Dragon Lair</a> são interiores 100% seguros!</p>
      `,
      es: `
        <h2 id="dg-pvm">1. Muerte PvM y Lápidas de 15 Minutos</h2>
        <p>Al caer ante un monstruo fuera del PvP de <a href="#locations/wilderness">Wilderness</a>, reapareces a salvo en <a href="#locations/lumbridge">Lumbridge</a> conservando tus <strong>3 objetos más valiosos</strong> (o <strong>4 objetos</strong> con <a href="#prayers">Protect Item</a> activo). El resto de tus objetos queda protegido en tu <strong>Lápida (Gravestone)</strong> justo donde caíste.</p>
        <ul>
          <li><strong>Temporizador de 15 Minutos:</strong> Tu Lápida dura <strong>15:00 de tiempo conectado</strong> — se pausa al desconectarte y persiste tras reinicios del servidor.</li>
          <li><strong>Rastreador en HUD y Ruta:</strong> Una insignia compacta en el HUD muestra el tiempo <code>MM:SS</code> y la región; al hacer clic traza la ruta de <a href="#guides/plugins">Shortest Path</a> en el Minimapa y Mapa Mundial.</li>
          <li><strong>Recuperación en 1 Clic:</strong> Interactúa con tu Lápida y pulsa <strong>Recoger Todo y Reequipar</strong> para volver al combate al instante.</li>
        </ul>

        <h2 id="dg-office">2. Death's Office y Death's Coffer</h2>
        <p>Si tu Lápida de 15 minutos expira — o prefieres no volver a una guarida peligrosa — tus objetos <strong>jamás se pierden</strong>. Pasan automáticamente a custodia de <strong><a href="#npcs/death_reaper">Death</a></strong> en <strong>Death's Domain</strong>, junto al cementerio de la iglesia de <a href="#locations/lumbridge">Lumbridge</a> <code>(467, 836)</code>.</p>
        <div class="wiki-callout"><strong>Invocar Lápida Activa:</strong> Habla con <a href="#npcs/death_reaper">Death</a> o usa el portal de <strong>Death's Domain</strong> para reclamar objetos expirados o traer tu Lápida activa directamente a Death's Office.</div>
        <ul>
          <li><strong>Death's Coffer:</strong> Deposita GP en tu cofre personal de Death para cubrir tarifas automáticamente.</li>
          <li><strong>Muertes Seguras:</strong> Morir en <a href="#locations/tutorial_island">Tutorial Island</a> o zonas seguras conserva el 100% de tus objetos sin coste.</li>
        </ul>

        <h2 id="dg-fees">3. Tarifas de Recuperación y Objetos Conservados</h2>
        <p>Consulta la ventana <strong>Objetos Conservados al Morir</strong> en tu pestaña de Equipo antes de enfrentar a <a href="#npcs/elvarg_dragon">Elvarg</a>, <a href="#npcs/tztok_jad">TzTok-Jad</a> o <a href="#npcs/general_graardor">General Graardor</a>:</p>
        <div class="wiki-table-wrap">
          <table class="wiki-table">
            <thead><tr><th>Escenario</th><th>Conservados</th><th>Resto de Objetos</th><th>Tarifa</th></tr></thead>
            <tbody>
              <tr><td><strong>PvM (Sin Calavera)</strong></td><td>3 (+1 Protect Item)</td><td>Lápida 15:00 → Death's Office</td><td>Tarifa escalonada baja (objetos baratos gratis)</td></tr>
              <tr><td><strong>Death's Office (Expirada)</strong></td><td>3 (+1 Protect Item)</td><td>Guardados indefinidamente por <a href="#npcs/death_reaper">Death</a></td><td>5% del valor (con tope) vía Coins / Coffer</td></tr>
              <tr><td><strong>Wilderness PvP (Sin Calavera)</strong></td><td>3 (+1 Protect Item)</td><td>Botín para el vencedor</td><td>Riesgo PvP total</td></tr>
              <tr><td><strong>Wilderness PvP (Con Calavera)</strong></td><td>0 (+1 Protect Item)</td><td>Botín para el vencedor</td><td>Riesgo PvP total</td></tr>
            </tbody>
          </table>
        </div>

        <h2 id="dg-wildy">4. Wilderness PvP y Calavera PK</h2>
        <p>Saltar la <a href="#locations/wilderness">Wilderness Ditch</a> habilita combate PvP (Niveles 1–56). Atacar primero a otro jugador otorga <strong>Calavera PK</strong>, reduciendo los objetos protegidos a <strong>0</strong> (o <strong>1</strong> con <a href="#prayers">Protect Item</a>). <a href="#dungeons/mage_bank_cavern">Mage Bank Cavern</a> y <a href="#dungeons/kbd_lair">King Black Dragon Lair</a> son interiores 100% seguros.</p>
      `,
    }[lang];

    return wrapGuideLayout({
      slug,
      icon: guideMeta.icon,
      title,
      subtitle,
      toc,
      bodyHtml,
      bannerImg: '/assets/wiki/locations/lumbridge.webp',
      infoboxRows: [
        [wl('Gravestone Timer', 'Duração da Lápide', 'Duración de Lápida'), escapeWikiHtml(t('wiki.death.onlineTime'))],
        [wl("Death's Office", "Death's Office", "Death's Office"), '<a href="#locations/lumbridge">Lumbridge Graveyard (467, 836)</a>'],
        [wl('Keeper NPC', 'NPC Guardião', 'NPC Guardián'), '<a href="#npcs/death_reaper">Death</a>'],
        [wl('PvM Kept', 'Mantidos PvM', 'Conservados PvM'), '3 (+1 Protect Item)'],
        [wl('Skulled PvP Kept', 'PvP com Caveira', 'PvP con Calavera'), '0 (+1 Protect Item)'],
      ],
    });
  }

  // =========================================================================
  // GUIDE 3: COMBAT & FORMULAS
  // =========================================================================
  if (slug === 'combat') {
    const toc: TocSection[] = [
      { id: 'cb-triangle', label: wl('The Combat Triangle', 'O Triângulo de Combate', 'El Triángulo de Combate') },
      { id: 'cb-ticks', label: wl('Tick Speed & Attack Styles', 'Velocidade em Ticks e Estilos', 'Velocidad en Ticks y Estilos') },
      { id: 'cb-specs', label: wl('Special Attacks & Boss Weapons', 'Ataques Especiais e Armas de Chefe', 'Ataques Especiales y Armas de Jefe') },
      { id: 'cb-prayers', label: wl('Protection Prayers & Boss Telegraphs', 'Orações de Proteção e Sinais de Chefes', 'Plegarias de Protección y Señales de Jefes') },
    ];
    const bodyHtml = {
      en: `
        <h2 id="cb-triangle">1. The Combat Triangle</h2>
        <p>Open OldRune follows the classic 0.6-second tick Combat Triangle across <a href="#skills/attack">Attack</a>, <a href="#skills/strength">Strength</a>, <a href="#skills/defence">Defence</a>, <a href="#skills/ranged">Ranged</a>, and <a href="#skills/magic">Magic</a>:</p>
        <ul>
          <li><strong>Melee beats Ranged:</strong> High Slash/Stab/Crush defence shrugs off arrows while slicing through dragonhide armour.</li>
          <li><strong>Ranged beats Magic:</strong> Dragonhide grants massive Magic defence while bows strike rapidly from up to 7–10 tiles.</li>
          <li><strong>Magic beats Melee:</strong> Heavy plate armour carries negative Magic defence, letting <a href="#spells">Fire Blast</a> and Ice/Bind spells shred armoured targets.</li>
        </ul>

        <h2 id="cb-ticks">2. Tick Speed &amp; Attack Styles</h2>
        <p>Every server tick is <strong>0.6 seconds</strong>. Choosing faster 4-tick weapons like a <a href="#items/rune_scimitar">Rune scimitar</a>, <a href="#items/abyssal_whip">Abyssal whip</a>, or <a href="#items/dragon_scimitar">Dragon scimitar</a> (2.4s per swing) dramatically increases DPS over 6-tick 2H swords (3.6s).</p>
        <div class="wiki-table-wrap">
          <table class="wiki-table">
            <thead><tr><th>Weapon Class</th><th>Ticks</th><th>Seconds</th><th>Examples</th></tr></thead>
            <tbody>
              <tr><td><strong>Rapid Shortbows</strong></td><td>3 ticks</td><td>1.8s</td><td><a href="#items/maple_shortbow">Maple shortbow</a>, <a href="#items/magic_shortbow">Magic shortbow</a></td></tr>
              <tr><td><strong>Scimitars, Daggers &amp; Whips</strong></td><td>4 ticks</td><td>2.4s</td><td><a href="#items/rune_scimitar">Rune scimitar</a>, <a href="#items/dragon_scimitar">Dragon scimitar</a>, <a href="#items/abyssal_whip">Abyssal whip</a></td></tr>
              <tr><td><strong>Longswords &amp; Spells</strong></td><td>5 ticks</td><td>3.0s</td><td><a href="#items/dragon_longsword">Dragon longsword</a>, <a href="#spells">Fire Blast</a></td></tr>
              <tr><td><strong>Godswords &amp; 2H Swords</strong></td><td>6 ticks</td><td>3.6s</td><td><a href="#items/armadyl_godsword">Armadyl godsword</a>, <a href="#items/rune_2h_sword">Rune 2h sword</a></td></tr>
            </tbody>
          </table>
        </div>

        <h2 id="cb-specs">3. Special Attacks &amp; Boss Weapons</h2>
        <p>Special Attack energy regenerates automatically (+10% every 30s) up to <strong>100%</strong>. Iconic special attacks include:</p>
        <ul>
          <li>${spriteHtml('dragon_dagger_p')} <a href="#items/dragon_dagger_p"><strong>Dragon dagger(p++)</strong></a> (25%): Puncture — 2 rapid boosted strikes with deadly poison.</li>
          <li>${spriteHtml('dragon_claws')} <a href="#items/dragon_claws"><strong>Dragon claws</strong></a> (50%): Slice and Dice — devastating 4-hit burst combo.</li>
          <li>${spriteHtml('armadyl_godsword')} <a href="#items/armadyl_godsword"><strong>Armadyl godsword</strong></a> (50%): The Judgement — massive single-hit KO multiplier.</li>
          <li>${spriteHtml('saradomin_godsword')} <a href="#items/saradomin_godsword"><strong>Saradomin godsword</strong></a> (50%): Healing Blade — restores Hitpoints &amp; Prayer on hit!</li>
        </ul>

        <h2 id="cb-prayers">4. Protection Prayers &amp; Boss Telegraphs</h2>
        <p>Train <a href="#skills/prayer">Prayer</a> to Level 37–43 to unlock <a href="#prayers">Protect from Magic</a> (37), <a href="#prayers">Protect from Missiles</a> (40), and <a href="#prayers">Protect from Melee</a> (43) — blocking 100% of matching PvM damage! Against <a href="#npcs/tztok_jad">TzTok-Jad</a>, watch the animation telegraph closely: <strong>front-leg slam = Protect from Missiles</strong>, <strong>fiery rear-up = Protect from Magic</strong>!</p>
      `,
      'pt-BR': `
        <h2 id="cb-triangle">1. O Triângulo de Combate</h2>
        <p>Open OldRune segue o clássico Triângulo de Combate em ticks de 0,6 segundo envolvendo <a href="#skills/attack">Attack</a>, <a href="#skills/strength">Strength</a>, <a href="#skills/defence">Defence</a>, <a href="#skills/ranged">Ranged</a> e <a href="#skills/magic">Magic</a>:</p>
        <ul>
          <li><strong>Corpo a Corpo vence Distância:</strong> Alta defesa física bloqueia flechas enquanto corta armaduras de couro de dragão.</li>
          <li><strong>Distância vence Magia:</strong> Armaduras Dragonhide dão altíssima defesa mágica enquanto arcos atacam rápido à distância.</li>
          <li><strong>Magia vence Corpo a Corpo:</strong> Armaduras pesadas de metal têm defesa mágica negativa, deixando alvos vulneráveis a <a href="#spells">Fire Blast</a> e feitiços de congelamento.</li>
        </ul>

        <h2 id="cb-ticks">2. Velocidade em Ticks e Estilos</h2>
        <p>Cada tick do servidor dura <strong>0,6 segundo</strong>. Armas rápidas de 4 ticks como <a href="#items/rune_scimitar">Rune scimitar</a>, <a href="#items/abyssal_whip">Abyssal whip</a> ou <a href="#items/dragon_scimitar">Dragon scimitar</a> (2,4s) oferecem muito mais DPS do que espadas de duas mãos de 6 ticks (3,6s).</p>
        <div class="wiki-table-wrap">
          <table class="wiki-table">
            <thead><tr><th>Classe de Arma</th><th>Ticks</th><th>Segundos</th><th>Exemplos</th></tr></thead>
            <tbody>
              <tr><td><strong>Shortbows (Rapid)</strong></td><td>3 ticks</td><td>1,8s</td><td><a href="#items/maple_shortbow">Maple shortbow</a>, <a href="#items/magic_shortbow">Magic shortbow</a></td></tr>
              <tr><td><strong>Cimitarras, Adagas e Whips</strong></td><td>4 ticks</td><td>2,4s</td><td><a href="#items/rune_scimitar">Rune scimitar</a>, <a href="#items/dragon_scimitar">Dragon scimitar</a>, <a href="#items/abyssal_whip">Abyssal whip</a></td></tr>
              <tr><td><strong>Espadas Longas e Magias</strong></td><td>5 ticks</td><td>3,0s</td><td><a href="#items/dragon_longsword">Dragon longsword</a>, <a href="#spells">Fire Blast</a></td></tr>
              <tr><td><strong>Godswords e Espadas 2H</strong></td><td>6 ticks</td><td>3,6s</td><td><a href="#items/armadyl_godsword">Armadyl godsword</a>, <a href="#items/rune_2h_sword">Rune 2h sword</a></td></tr>
            </tbody>
          </table>
        </div>

        <h2 id="cb-specs">3. Ataques Especiais e Armas de Chefe</h2>
        <p>A energia especial regenera automaticamente (+10% a cada 30s) até <strong>100%</strong>:</p>
        <ul>
          <li>${spriteHtml('dragon_dagger_p')} <a href="#items/dragon_dagger_p"><strong>Dragon dagger(p++)</strong></a> (25%): Puncture — 2 golpes rápidos com veneno potente.</li>
          <li>${spriteHtml('dragon_claws')} <a href="#items/dragon_claws"><strong>Dragon claws</strong></a> (50%): Slice and Dice — combo explosivo de 4 acertos.</li>
          <li>${spriteHtml('armadyl_godsword')} <a href="#items/armadyl_godsword"><strong>Armadyl godsword</strong></a> (50%): The Judgement — dano massivo em golpe único.</li>
          <li>${spriteHtml('saradomin_godsword')} <a href="#items/saradomin_godsword"><strong>Saradomin godsword</strong></a> (50%): Healing Blade — restaura Hitpoints e Prayer ao acertar!</li>
        </ul>

        <h2 id="cb-prayers">4. Orações de Proteção e Sinais de Chefes</h2>
        <p>Treine <a href="#skills/prayer">Prayer</a> até os níveis 37–43 para liberar <a href="#prayers">Protect from Magic</a> (37), <a href="#prayers">Protect from Missiles</a> (40) e <a href="#prayers">Protect from Melee</a> (43) — anulando 100% do dano PvM correspondente! Contra <a href="#npcs/tztok_jad">TzTok-Jad</a>, observe o sinal: <strong>pisão com patas dianteiras = Protect from Missiles</strong>, <strong>erguer-se em chamas = Protect from Magic</strong>!</p>
      `,
      es: `
        <h2 id="cb-triangle">1. El Triángulo de Combate</h2>
        <p>Open OldRune sigue el clásico Triángulo de Combate en ticks de 0,6 segundos con <a href="#skills/attack">Attack</a>, <a href="#skills/strength">Strength</a>, <a href="#skills/defence">Defence</a>, <a href="#skills/ranged">Ranged</a> y <a href="#skills/magic">Magic</a>:</p>
        <ul>
          <li><strong>Cuerpo a cuerpo vence a Distancia:</strong> La defensa física resiste flechas mientras atraviesa armaduras de cuero de dragón.</li>
          <li><strong>Distancia vence a Magia:</strong> Dragonhide otorga gran defensa mágica mientras los arcos atacan rápido desde lejos.</li>
          <li><strong>Magia vence a Cuerpo a cuerpo:</strong> Las armaduras pesadas de metal tienen defensa mágica negativa frente a <a href="#spells">Fire Blast</a> y hechizos de congelación.</li>
        </ul>

        <h2 id="cb-ticks">2. Velocidad en Ticks y Estilos</h2>
        <p>Cada tick del servidor dura <strong>0,6 segundos</strong>. Armas rápidas de 4 ticks como <a href="#items/rune_scimitar">Rune scimitar</a>, <a href="#items/abyssal_whip">Abyssal whip</a> o <a href="#items/dragon_scimitar">Dragon scimitar</a> (2,4s) superan ampliamente en DPS a espadas de 6 ticks (3,6s).</p>
        <div class="wiki-table-wrap">
          <table class="wiki-table">
            <thead><tr><th>Clase de Arma</th><th>Ticks</th><th>Segundos</th><th>Ejemplos</th></tr></thead>
            <tbody>
              <tr><td><strong>Shortbows (Rapid)</strong></td><td>3 ticks</td><td>1,8s</td><td><a href="#items/maple_shortbow">Maple shortbow</a>, <a href="#items/magic_shortbow">Magic shortbow</a></td></tr>
              <tr><td><strong>Cimitarras, Dagas y Whips</strong></td><td>4 ticks</td><td>2,4s</td><td><a href="#items/rune_scimitar">Rune scimitar</a>, <a href="#items/dragon_scimitar">Dragon scimitar</a>, <a href="#items/abyssal_whip">Abyssal whip</a></td></tr>
              <tr><td><strong>Espadas Largas y Hechizos</strong></td><td>5 ticks</td><td>3,0s</td><td><a href="#items/dragon_longsword">Dragon longsword</a>, <a href="#spells">Fire Blast</a></td></tr>
              <tr><td><strong>Godswords y Espadas 2H</strong></td><td>6 ticks</td><td>3,6s</td><td><a href="#items/armadyl_godsword">Armadyl godsword</a>, <a href="#items/rune_2h_sword">Rune 2h sword</a></td></tr>
            </tbody>
          </table>
        </div>

        <h2 id="cb-specs">3. Ataques Especiales y Armas de Jefe</h2>
        <p>La energía especial se regenera automáticamente (+10% cada 30s) hasta <strong>100%</strong>:</p>
        <ul>
          <li>${spriteHtml('dragon_dagger_p')} <a href="#items/dragon_dagger_p"><strong>Dragon dagger(p++)</strong></a> (25%): Puncture — 2 golpes rápidos con veneno letal.</li>
          <li>${spriteHtml('dragon_claws')} <a href="#items/dragon_claws"><strong>Dragon claws</strong></a> (50%): Slice and Dice — ráfaga devastadora de 4 impactos.</li>
          <li>${spriteHtml('armadyl_godsword')} <a href="#items/armadyl_godsword"><strong>Armadyl godsword</strong></a> (50%): The Judgement — multiplicador masivo en un golpe.</li>
          <li>${spriteHtml('saradomin_godsword')} <a href="#items/saradomin_godsword"><strong>Saradomin godsword</strong></a> (50%): Healing Blade — restaura Hitpoints y Prayer al golpear.</li>
        </ul>

        <h2 id="cb-prayers">4. Plegarias de Protección y Señales de Jefes</h2>
        <p>Sube <a href="#skills/prayer">Prayer</a> a los niveles 37–43 para desbloquear <a href="#prayers">Protect from Magic</a> (37), <a href="#prayers">Protect from Missiles</a> (40) y <a href="#prayers">Protect from Melee</a> (43) — bloqueando el 100% del daño PvM correspondiente. Ante <a href="#npcs/tztok_jad">TzTok-Jad</a>: <strong>golpe delantero = Protect from Missiles</strong>, <strong>alzarse en llamas = Protect from Magic</strong>.</p>
      `,
    }[lang];

    return wrapGuideLayout({
      slug,
      icon: guideMeta.icon,
      title,
      subtitle,
      toc,
      bodyHtml,
      bannerImg: '/assets/wiki/locations/wilderness.webp',
      infoboxRows: [
        [wl('Game Tick', 'Tick do Jogo', 'Tick del Juego'), '0.6s (600 ms)'],
        [wl('Max Combat', 'Combate Máx.', 'Combate Máx.'), 'Level 126'],
        [wl('Spec Regen', 'Regen. Especial', 'Regen. Especial'), '+10% / 30s'],
        [wl('Spells', 'Magias', 'Hechizos'), `<a href="#spells">${data.meta.counts.spells}</a>`],
        [wl('Prayers', 'Orações', 'Plegarias'), `<a href="#prayers">${data.meta.counts.prayers}</a>`],
      ],
    });
  }

  // =========================================================================
  // GUIDE 4: QUEST HELPER & RUNELITE PLUGINS
  // =========================================================================
  if (slug === 'plugins') {
    const toc: TocSection[] = [
      { id: 'pl-qh', label: wl('Quest Helper PRO MAX', 'Quest Helper PRO MAX', 'Quest Helper PRO MAX') },
      { id: 'pl-path', label: wl('Shortest Path & Map Pins', 'Shortest Path e Marcadores no Mapa', 'Shortest Path y Marcadores en el Mapa') },
      { id: 'pl-suite', label: wl('All 14 Built-in Plugins', 'Todos os 14 Plugins Integrados', 'Los 14 Plugins Integrados') },
    ];
    const bodyHtml = {
      en: `
        <h2 id="pl-qh">1. Quest Helper PRO MAX</h2>
        <p>Open the <strong>Plugins Hub</strong> icon on your HUD sidebar to activate <strong>Quest Helper</strong> for any of the <a href="#quests">25 Quests</a>:</p>
        <ul>
          <li><strong>Live Item Tracking (Inventory + Equipment + Bank):</strong> Required items turn green when carried, amber when stored in your Bank, and show "How to obtain" hints when missing!</li>
          <li><strong>Step-by-Step Checklist:</strong> Completed stages automatically cross off in green while the active objective stays highlighted with live tile distance and compass direction.</li>
          <li><strong>3D World Arrows &amp; Dialogue Highlights:</strong> Active NPCs, doors, and objects glow in 3D with a floating beacon, and correct dialogue options are highlighted automatically in the Chatbox!</li>
        </ul>

        <h2 id="pl-path">2. Shortest Path &amp; World Map Navigation</h2>
        <p>Click <strong>Plot Path</strong> in Quest Helper, click your active <a href="#guides/death-gravestones">Gravestone</a> pill, or click any tile on the <strong>World Map</strong> to project a live cyan navigation trail across bridges, cities, and multi-floor staircases directly in 3D and on your Minimap!</p>

        <h2 id="pl-suite">3. All 14 Built-in RuneLite Plugins</h2>
        <div class="wiki-table-wrap">
          <table class="wiki-table">
            <thead><tr><th>Plugin</th><th>What It Does</th></tr></thead>
            <tbody>
              <tr><td><strong>Quest Helper</strong></td><td>Live step tracker, item checks (Inv/Bank), dialogue highlights &amp; 3D beacons across all 25 quests.</td></tr>
              <tr><td><strong>Shortest Path</strong></td><td>Real-time A* pathfinding ribbon across the entire 1024×1024 continent, Minimap &amp; World Map.</td></tr>
              <tr><td><strong>Skill Calculator</strong></td><td>Exact actions needed from current XP to any target level across all <a href="#skills">20 playable skills</a>.</td></tr>
              <tr><td><strong>XP Tracker &amp; Drops</strong></td><td>Live XP/hr rate, progress bars, and floating XP drops per skill.</td></tr>
              <tr><td><strong>Loot Tracker</strong></td><td>Session drop log &amp; total GP value per monster/boss defeated.</td></tr>
              <tr><td><strong>Ground Items</strong></td><td>Color-coded value overlays on dropped loot so you never miss a rare drop!</td></tr>
              <tr><td><strong>Tile Indicators &amp; Markers</strong></td><td>Highlights true tile, destination tile, hovered tile, and custom saved markers.</td></tr>
              <tr><td><strong>NPC Indicators &amp; HP Bars</strong></td><td>Overhead HP/status overlays, respawn timers, and boss telegraph callouts.</td></tr>
              <tr><td><strong>Entity Hider &amp; FPS Control</strong></td><td>Clean visual toggles for crowded hubs like the <a href="#locations/grand_exchange">Grand Exchange</a>.</td></tr>
            </tbody>
          </table>
        </div>
      `,
      'pt-BR': `
        <h2 id="pl-qh">1. Quest Helper PRO MAX</h2>
        <p>Abra o ícone <strong>Plugins Hub</strong> na barra lateral do HUD para ativar o <strong>Quest Helper</strong> em qualquer uma das <a href="#quests">25 Missões</a>:</p>
        <ul>
          <li><strong>Rastreamento de Itens (Mochila + Equipamento + Banco):</strong> Itens necessários ficam verdes quando carregados, âmbar quando guardados no Banco e mostram dicas de onde obter quando faltam!</li>
          <li><strong>Checklist Passo a Passo:</strong> Estágios concluídos ficam riscados em verde enquanto o objetivo ativo exibe distância em tiles e direção na bússola.</li>
          <li><strong>Setas 3D e Destaque de Diálogo:</strong> NPCs e objetos da missão recebem destaque visual no mundo 3D e as respostas corretas ficam realçadas na caixa de diálogo!</li>
        </ul>

        <h2 id="pl-path">2. Shortest Path e Navegação no Mapa</h2>
        <p>Clique em <strong>Traçar Rota</strong> no Quest Helper, no emblema da sua <a href="#guides/death-gravestones">Lápide</a> ou em qualquer ponto do <strong>Mapa-Múndi</strong> para projetar uma trilha ciano em tempo real pelo mundo 3D e Minimapa!</p>

        <h2 id="pl-suite">3. Todos os 14 Plugins RuneLite Integrados</h2>
        <div class="wiki-table-wrap">
          <table class="wiki-table">
            <thead><tr><th>Plugin</th><th>Função</th></tr></thead>
            <tbody>
              <tr><td><strong>Quest Helper</strong></td><td>Passos ao vivo, checagem de itens (Mochila/Banco), destaque de diálogo e sinalizadores 3D nas 25 missões.</td></tr>
              <tr><td><strong>Shortest Path</strong></td><td>Rota A* em tempo real por todo o continente 1024×1024, Minimapa e Mapa-Múndi.</td></tr>
              <tr><td><strong>Skill Calculator</strong></td><td>Ações exatas do XP atual até qualquer nível desejado nas <a href="#skills">20 habilidades jogáveis</a>.</td></tr>
              <tr><td><strong>XP Tracker e Drops</strong></td><td>Taxa de XP/hora ao vivo, barras de progresso e drops flutuantes de XP.</td></tr>
              <tr><td><strong>Loot Tracker</strong></td><td>Histórico de saques da sessão e valor total em GP por monstro/chefe.</td></tr>
              <tr><td><strong>Ground Items</strong></td><td>Etiquetas coloridas por valor nos itens do chão para nunca perder um drop raro!</td></tr>
              <tr><td><strong>Tile Indicators &amp; Markers</strong></td><td>Destaca seu tile real, destino, tile sob o cursor e marcadores personalizados.</td></tr>
              <tr><td><strong>NPC Indicators &amp; HP Bars</strong></td><td>Barras de vida, tempos de respawn e avisos de mecânicas de chefe.</td></tr>
              <tr><td><strong>Entity Hider &amp; FPS</strong></td><td>Controles visuais limpos para áreas movimentadas como o <a href="#locations/grand_exchange">Grand Exchange</a>.</td></tr>
            </tbody>
          </table>
        </div>
      `,
      es: `
        <h2 id="pl-qh">1. Quest Helper PRO MAX</h2>
        <p>Abre el icono <strong>Plugins Hub</strong> en el HUD para activar <strong>Quest Helper</strong> en cualquiera de las <a href="#quests">25 Misiones</a>:</p>
        <ul>
          <li><strong>Seguimiento de Objetos (Mochila + Equipo + Banco):</strong> Los objetos requeridos se marcan en verde si los llevas, ámbar si están en el Banco y muestran dónde conseguirlos si faltan.</li>
          <li><strong>Lista Paso a Paso:</strong> Las etapas completadas se tachan en verde mientras el objetivo activo muestra distancia y dirección.</li>
          <li><strong>Flechas 3D y Resaltado de Diálogo:</strong> Los NPCs y objetos activos brillan en 3D y las respuestas correctas se resaltan automáticamente en el chat.</li>
        </ul>

        <h2 id="pl-path">2. Shortest Path y Navegación del Mapa</h2>
        <p>Pulsa <strong>Trazar Ruta</strong> en Quest Helper, en tu insignia de <a href="#guides/death-gravestones">Lápida</a> o en el <strong>Mapa Mundial</strong> para proyectar un rastro cian en tiempo real en 3D y en el Minimapa.</p>

        <h2 id="pl-suite">3. Los 14 Plugins RuneLite Integrados</h2>
        <div class="wiki-table-wrap">
          <table class="wiki-table">
            <thead><tr><th>Plugin</th><th>Función</th></tr></thead>
            <tbody>
              <tr><td><strong>Quest Helper</strong></td><td>Pasos en vivo, comprobación de objetos (Mochila/Banco), diálogos resaltados y guías 3D en las 25 misiones.</td></tr>
              <tr><td><strong>Shortest Path</strong></td><td>Ruta A* en tiempo real por todo el continente 1024×1024, Minimapa y Mapa Mundial.</td></tr>
              <tr><td><strong>Skill Calculator</strong></td><td>Acciones exactas desde tu XP actual hasta cualquier nivel en las <a href="#skills">20 habilidades jugables</a>.</td></tr>
              <tr><td><strong>XP Tracker y Drops</strong></td><td>Ritmo de XP/hora en vivo, barras de progreso y drops flotantes de XP.</td></tr>
              <tr><td><strong>Loot Tracker</strong></td><td>Registro de botín por sesión y valor total en GP por monstruo/jefe.</td></tr>
              <tr><td><strong>Ground Items</strong></td><td>Etiquetas por valor sobre objetos del suelo para no perder nunca un botín raro.</td></tr>
              <tr><td><strong>Tile Indicators y Markers</strong></td><td>Resalta tu casilla real, destino, cursor y marcadores personalizados.</td></tr>
              <tr><td><strong>NPC Indicators y HP</strong></td><td>Barras de vida, tiempos de reaparición y avisos de ataques de jefe.</td></tr>
              <tr><td><strong>Entity Hider y FPS</strong></td><td>Controles visuales limpios para zonas concurridas como el <a href="#locations/grand_exchange">Grand Exchange</a>.</td></tr>
            </tbody>
          </table>
        </div>
      `,
    }[lang];

    return wrapGuideLayout({
      slug,
      icon: guideMeta.icon,
      title,
      subtitle,
      toc,
      bodyHtml,
      bannerImg: '/assets/wiki/locations/varrock.webp',
      infoboxRows: [
        [wl('Built-in Plugins', 'Plugins Integrados', 'Plugins Integrados'), '14 (Zero Install)'],
        [wl('Quest Helper', 'Quest Helper', 'Quest Helper'), '25 / 25 Quests'],
        [wl('Skill Calculator', 'Calculadora', 'Calculadora'), '20 Skills · 413 Methods'],
        [wl('Pathfinding', 'Navegação', 'Navegación'), 'A* 1024×1024 + Multi-Plane'],
      ],
    });
  }

  // =========================================================================
  // GUIDE 5: GRAND EXCHANGE & ECONOMY
  // =========================================================================
  if (slug === 'economy') {
    const toc: TocSection[] = [
      { id: 'ec-ge', label: wl('Grand Exchange (6 Offer Slots)', 'Grand Exchange (6 Slots de Oferta)', 'Grand Exchange (6 Ranuras de Oferta)') },
      { id: 'ec-bank', label: wl('Banking, Tabs, Placeholders & Notes', 'Banco, Abas, Marcadores e Notas', 'Banco, Pestañas, Marcadores y Notas') },
      { id: 'ec-shops', label: wl('NPC Shops & Early Money-Making', 'Lojas de NPCs e Ouro Inicial', 'Tiendas de NPCs y Oro Inicial') },
    ];
    const bodyHtml = {
      en: `
        <h2 id="ec-ge">1. Grand Exchange (6 Offer Slots)</h2>
        <p>Located in north-west <a href="#locations/varrock">Varrock</a>, the <a href="#locations/grand_exchange">Grand Exchange</a> matches Buy and Sell offers between all players using strict FIFO price-time priority — even while you are logged out!</p>
        <ul>
          <li><strong>6 Concurrent Slots:</strong> Place up to 6 Buy or Sell orders simultaneously across <strong>706+ tradeable items</strong>.</li>
          <li><strong>Live Portal Market Feed:</strong> Check live bids, asks, and recent executed trades directly on the <a href="/#market">Open OldRune Live Market</a>.</li>
          <li><strong>Collect to Bank or Inventory:</strong> Claim completed coins and items directly as Bank Notes or into your Bank.</li>
        </ul>

        <h2 id="ec-bank">2. Banking, Tabs, Placeholders &amp; Notes</h2>
        <p>Visit Bankers in <a href="#locations/lumbridge">Lumbridge Castle (P2)</a>, <a href="#locations/varrock">Varrock</a>, <a href="#locations/grand_exchange">Grand Exchange</a>, <a href="#locations/falador">Falador</a>, <a href="#locations/al_kharid">Al Kharid</a>, <a href="#locations/draynor">Draynor</a>, <a href="#locations/edgeville">Edgeville</a>, or <a href="#dungeons/mage_bank_cavern">Mage Bank Cavern</a>:</p>
        <ul>
          <li><strong>400 Slots &amp; 8 Tabs:</strong> Organize gear and skilling supplies with Swap/Insert modes, live Search, and Placeholders.</li>
          <li><strong>Withdraw as Note:</strong> Toggle <strong>Note</strong> to withdraw stackable certificates for trading or <a href="#spells">High Level Alchemy</a>; use any Bank Note on a Banker to un-note cleanly!</li>
        </ul>

        <h2 id="ec-shops">3. NPC Shops &amp; Early Money-Making</h2>
        <p>Browse all <a href="#shops">62 NPC Shops</a> for specialty gear, runes, and skilling tools. Proven early-to-mid money-makers include:</p>
        <ul>
          <li><strong>Stronghold of Security:</strong> Instant <strong>10,000 Coins</strong> from all 4 floor reward chests in <a href="#locations/barbarian_village">Barbarian Village</a>.</li>
          <li><strong>Fishing &amp; Cooking:</strong> Catch <a href="#items/raw_lobster">Raw lobster</a> &amp; <a href="#items/raw_swordfish">Raw swordfish</a> at <a href="#locations/karamja">Karamja</a> or <a href="#items/raw_shark">Raw shark</a> for strong GE demand.</li>
          <li><strong>Mining &amp; Smithing:</strong> Mine <a href="#items/coal">Coal</a>, <a href="#items/mithril_ore">Mithril ore</a>, <a href="#items/adamantite_ore">Adamantite ore</a>, or <a href="#items/runite_ore">Runite ore</a> (<a href="#skills/mining">Lv 50 Mining</a>!) and alch Rune equipment with <a href="#spells">High Level Alchemy</a>.</li>
          <li><strong>Bossing &amp; Barrows:</strong> Farm <a href="#dungeons/barrows_crypt">Barrows Crypts</a>, <a href="#npcs/giant_mole">Giant Mole</a>, <a href="#npcs/king_black_dragon">King Black Dragon</a>, and <a href="#npcs/general_graardor">General Graardor</a>!</li>
        </ul>
      `,
      'pt-BR': `
        <h2 id="ec-ge">1. Grand Exchange (6 Slots de Oferta)</h2>
        <p>Localizado no noroeste de <a href="#locations/varrock">Varrock</a>, o <a href="#locations/grand_exchange">Grand Exchange</a> combina ofertas de Compra e Venda entre todos os jogadores com prioridade FIFO — mesmo enquanto você está offline!</p>
        <ul>
          <li><strong>6 Slots Simultâneos:</strong> Crie até 6 ofertas de Compra ou Venda em mais de <strong>706 itens negociáveis</strong>.</li>
          <li><strong>Painel de Mercado ao Vivo:</strong> Confira ofertas ativas e negociações recentes no <a href="/#market">Mercado ao Vivo do Open OldRune</a>.</li>
          <li><strong>Coletar para Banco ou Mochila:</strong> Receba moedas e itens concluídos como Notas Bancárias ou direto no Banco.</li>
        </ul>

        <h2 id="ec-bank">2. Banco, Abas, Marcadores e Notas</h2>
        <p>Visite banqueiros em <a href="#locations/lumbridge">Lumbridge Castle (P2)</a>, <a href="#locations/varrock">Varrock</a>, <a href="#locations/grand_exchange">Grand Exchange</a>, <a href="#locations/falador">Falador</a>, <a href="#locations/al_kharid">Al Kharid</a>, <a href="#locations/draynor">Draynor</a>, <a href="#locations/edgeville">Edgeville</a> ou <a href="#dungeons/mage_bank_cavern">Mage Bank Cavern</a>:</p>
        <ul>
          <li><strong>400 Espaços e 8 Abas:</strong> Organize equipamentos com modos Trocar/Inserir, Busca instantânea e Placeholders.</li>
          <li><strong>Retirar como Nota:</strong> Ative <strong>Nota</strong> para sacar itens empilháveis para trocas ou <a href="#spells">High Level Alchemy</a>; use qualquer Nota em um banqueiro para desnotar!</li>
        </ul>

        <h2 id="ec-shops">3. Lojas de NPCs e Ouro Inicial</h2>
        <p>Explore todas as <a href="#shops">62 Lojas de NPCs</a>. Ótimas formas de fazer ouro do início ao endgame:</p>
        <ul>
          <li><strong>Stronghold of Security:</strong> <strong>10.000 Coins</strong> garantidos nos baús dos 4 andares em <a href="#locations/barbarian_village">Barbarian Village</a>.</li>
          <li><strong>Pesca e Culinária:</strong> Pesque <a href="#items/raw_lobster">Raw lobster</a> e <a href="#items/raw_swordfish">Raw swordfish</a> em <a href="#locations/karamja">Karamja</a> ou <a href="#items/raw_shark">Raw shark</a> para vender no GE.</li>
          <li><strong>Mineração e Metalurgia:</strong> Minere <a href="#items/coal">Coal</a>, <a href="#items/mithril_ore">Mithril ore</a>, <a href="#items/adamantite_ore">Adamantite ore</a> ou <a href="#items/runite_ore">Runite ore</a> (<a href="#skills/mining">Nív. 50 Mining</a>!) e use <a href="#spells">High Level Alchemy</a>.</li>
          <li><strong>Chefes e Barrows:</strong> Derrote os irmãos de <a href="#dungeons/barrows_crypt">Barrows</a>, <a href="#npcs/giant_mole">Giant Mole</a>, <a href="#npcs/king_black_dragon">King Black Dragon</a> e <a href="#npcs/general_graardor">General Graardor</a>!</li>
        </ul>
      `,
      es: `
        <h2 id="ec-ge">1. Grand Exchange (6 Ranuras de Oferta)</h2>
        <p>Ubicado al noroeste de <a href="#locations/varrock">Varrock</a>, el <a href="#locations/grand_exchange">Grand Exchange</a> empareja órdenes de Compra y Venta entre todos los jugadores con prioridad FIFO — incluso sin conexión.</p>
        <ul>
          <li><strong>6 Ranuras Simultáneas:</strong> Coloca hasta 6 órdenes entre más de <strong>706 objetos comerciables</strong>.</li>
          <li><strong>Mercado en Vivo:</strong> Consulta precios y ventas recientes en el <a href="/#market">Mercado en Vivo de Open OldRune</a>.</li>
          <li><strong>Recoger al Banco o Mochila:</strong> Cobra monedas y objetos completados como Notas Bancarias o directo al Banco.</li>
        </ul>

        <h2 id="ec-bank">2. Banco, Pestañas, Marcadores y Notas</h2>
        <p>Visita banqueros en <a href="#locations/lumbridge">Lumbridge Castle (P2)</a>, <a href="#locations/varrock">Varrock</a>, <a href="#locations/grand_exchange">Grand Exchange</a>, <a href="#locations/falador">Falador</a>, <a href="#locations/al_kharid">Al Kharid</a>, <a href="#locations/draynor">Draynor</a>, <a href="#locations/edgeville">Edgeville</a> o <a href="#dungeons/mage_bank_cavern">Mage Bank Cavern</a>:</p>
        <ul>
          <li><strong>400 Espacios y 8 Pestañas:</strong> Ordena tu equipo con modos Intercambiar/Insertar, Búsqueda y Marcadores.</li>
          <li><strong>Retirar como Nota:</strong> Activa <strong>Nota</strong> para sacar certificados apilables para comerciar o usar <a href="#spells">High Level Alchemy</a>.</li>
        </ul>

        <h2 id="ec-shops">3. Tiendas de NPCs y Oro Inicial</h2>
        <p>Explora las <a href="#shops">62 Tiendas de NPCs</a>. Métodos recomendados de oro:</p>
        <ul>
          <li><strong>Stronghold of Security:</strong> <strong>10.000 Coins</strong> garantizados en los 4 pisos de <a href="#locations/barbarian_village">Barbarian Village</a>.</li>
          <li><strong>Pesca y Cocina:</strong> Pesca <a href="#items/raw_lobster">Raw lobster</a> y <a href="#items/raw_swordfish">Raw swordfish</a> en <a href="#locations/karamja">Karamja</a> o <a href="#items/raw_shark">Raw shark</a>.</li>
          <li><strong>Minería y Herrería:</strong> Mina <a href="#items/coal">Coal</a>, <a href="#items/mithril_ore">Mithril ore</a>, <a href="#items/adamantite_ore">Adamantite ore</a> o <a href="#items/runite_ore">Runite ore</a> (<a href="#skills/mining">Niv. 50 Mining</a>) y usa <a href="#spells">High Level Alchemy</a>.</li>
          <li><strong>Jefes y Barrows:</strong> Farmea <a href="#dungeons/barrows_crypt">Barrows</a>, <a href="#npcs/giant_mole">Giant Mole</a>, <a href="#npcs/king_black_dragon">King Black Dragon</a> y <a href="#npcs/general_graardor">General Graardor</a>.</li>
        </ul>
      `,
    }[lang];

    return wrapGuideLayout({
      slug,
      icon: guideMeta.icon,
      title,
      subtitle,
      toc,
      bodyHtml,
      bannerImg: '/assets/wiki/locations/grand_exchange.webp',
      infoboxRows: [
        [wl('GE Hub', 'Local do GE', 'Ubicación GE'), '<a href="#locations/grand_exchange">Grand Exchange</a>'],
        [wl('Offer Slots', 'Slots de Oferta', 'Ranuras'), '6 (Offline FIFO)'],
        [wl('Bank Slots', 'Espaços no Banco', 'Espacios Banco'), '400 · 8 Tabs'],
        [wl('NPC Shops', 'Lojas de NPC', 'Tiendas NPC'), `<a href="#shops">${data.meta.counts.shops}</a>`],
      ],
    });
  }

  // =========================================================================
  // GUIDE 6: CONTROLS, AUDIO & SHORTCUTS
  // =========================================================================
  if (slug === 'controls') {
    const toc: TocSection[] = [
      { id: 'ctrl-desktop', label: wl('Desktop Controls & Hotkeys', 'Controles e Atalhos (Desktop)', 'Controles y Atajos (Escritorio)') },
      { id: 'ctrl-audio', label: wl('0–100% Audio Mixer & Layouts', 'Mixer de Áudio 0–100% e Modos', 'Mezclador de Audio 0–100% y Modos') },
      { id: 'ctrl-mobile', label: wl('Mobile & Touch Controls', 'Controles Mobile e Toque', 'Controles Móvil y Táctil') },
      { id: 'ctrl-chat', label: wl('Classic Chat Effects', 'Efeitos Clássicos de Chat', 'Efectos Clásicos de Chat') },
    ];
    const rows = {
      en: [
        ['Left-Click', 'Walk to tile, attack enemy, talk to NPC, or perform default object/item action.'],
        ['Right-Click', 'Open classic context menu (Walk here, Examine, Pickpocket, Trade, Follow).'],
        ['Middle-Drag / Arrows', 'Orbit 3D camera smoothly (yaw & pitch 18°–78°).'],
        ['Mouse Wheel', 'Zoom camera smoothly from close-up (5.5m) to wide HDOS vista (58m).'],
        ['H', 'Cast Lumbridge Home Teleport (free 16-tick / 9.6s 3-phase ritual!).'],
        ['Shift + Click', 'Quick-drop item directly from Inventory to the ground.'],
        ['Ctrl + Click', 'Run immediately for that movement click even if Run is off.'],
        ['F1 – F6 / Esc', 'Switch HUD stone tabs quickly; press Esc to close open modals.'],
      ],
      'pt-BR': [
        ['Clique Esquerdo', 'Andar, atacar inimigo, falar com NPC ou executar a ação padrão.'],
        ['Clique Direito', 'Abrir menu de contexto (Andar aqui, Examinar, Furtar, Trocar, Seguir).'],
        ['Botão Meio / Setas', 'Girar a câmera 3D suavemente em qualquer ângulo.'],
        ['Roda do Mouse', 'Aproximar ou afastar o zoom panorâmico HDOS.'],
        ['H', 'Lançar Lumbridge Home Teleport (ritual gratuito de 16 ticks / 9,6s).'],
        ['Shift + Clique', 'Soltar item rapidamente da Mochila direto no chão.'],
        ['Ctrl + Clique', 'Correr naquele movimento mesmo com Corrida desativada.'],
        ['F1 – F6 / Esc', 'Alternar abas do painel rapidamente; Esc fecha janelas abertas.'],
      ],
      es: [
        ['Clic Izquierdo', 'Caminar, atacar enemigo, hablar con NPC o ejecutar la acción por defecto.'],
        ['Clic Derecho', 'Abrir menú contextual (Caminar aquí, Examinar, Robar, Comerciar, Seguir).'],
        ['Rueda / Flechas', 'Orbitar la cámara 3D con suavidad en cualquier ángulo.'],
        ['Rueda del Ratón', 'Acercar o alejar el zoom panorámico HDOS.'],
        ['H', 'Lanzar Lumbridge Home Teleport (ritual gratis de 16 ticks / 9,6s).'],
        ['Shift + Clic', 'Soltar objeto rápido de la Mochila directamente al suelo.'],
        ['Ctrl + Clic', 'Correr en ese clic aunque Correr esté desactivado.'],
        ['F1 – F6 / Esc', 'Cambiar pestañas del HUD rápidamente; Esc cierra modales.'],
      ],
    }[lang];

    const bodyHtml = `
      <h2 id="ctrl-desktop">${escapeWikiHtml(wl('Desktop Controls & Hotkeys', 'Controles e Atalhos (Desktop)', 'Controles y Atajos (Escritorio)'))}</h2>
      <div class="wiki-table-wrap">
        <table class="wiki-table">
          <thead><tr><th>${escapeWikiHtml(wl('Input', 'Comando', 'Entrada'))}</th><th>${escapeWikiHtml(wl('Action', 'Ação', 'Acción'))}</th></tr></thead>
          <tbody>
            ${rows.map(([k, v]) => `<tr><td><span class="wiki-kbd">${escapeWikiHtml(k)}</span></td><td>${escapeWikiHtml(v)}</td></tr>`).join('')}
          </tbody>
        </table>
      </div>

      <h2 id="ctrl-audio">${escapeWikiHtml(wl('0–100% Audio Mixer & Interface Modes', 'Mixer de Áudio 0–100% e Modos de Interface', 'Mezclador de Audio 0–100% y Modos de Interfaz'))}</h2>
      <p>${escapeWikiHtml(
        wl(
          'Open Settings → Audio for smooth 0–100% sliders and individual Mute buttons for Master, Music, Sound Effects, and Area/Ambient audio — all saved automatically. Switch seamlessly between Classic Fixed (765×503), Modern Resizable, and Mobile layouts anytime!',
          'Abra Opções → Áudio para controles deslizantes suaves de 0–100% e botões individuais de Mudo para Mestre, Música, Efeitos Sonoros e Ambiente — salvos automaticamente. Alterne entre Clássico Fixo (765×503), Redimensionável Moderno e Mobile a qualquer momento!',
          'Abre Ajustes → Audio para deslizadores suaves de 0–100% y botones individuales de Silencio para Maestro, Música, Efectos y Ambiente — guardados automáticamente. Cambia entre Fijo Clásico (765×503), Redimensionable Moderno y Móvil en cualquier momento.'
        )
      )}</p>

      <h2 id="ctrl-mobile">${escapeWikiHtml(wl('Mobile & Touch Controls', 'Controles Mobile e Toque', 'Controles Móvil y Táctil'))}</h2>
      <p>${escapeWikiHtml(
        wl(
          'Auto-detected on phones and tablets with instant Desktop/Mobile switching in Settings. Tap to walk, long-press for context menu, drag to orbit camera, and pinch to zoom.',
          'Detecção automática em celulares/tablets com troca instantânea entre Desktop e Mobile em Opções. Toque para andar, segure para menu de contexto, arraste para girar a câmera e faça pinça para zoom.',
          'Detección automática en teléfonos/tablets con cambio instantáneo entre Escritorio y Móvil en Ajustes. Toca para caminar, mantén pulsado para menú contextual, arrastra para girar cámara y pellizca para zoom.'
        )
      )}</p>

      <h2 id="ctrl-chat">${escapeWikiHtml(wl('Classic Chat Effects', 'Efeitos Clássicos de Chat', 'Efectos Clásicos de Chat'))}</h2>
      <p><code>yellow:</code> <code>red:</code> <code>green:</code> <code>cyan:</code> <code>purple:</code> <code>white:</code> <code>flash1:</code> <code>flash2:</code> <code>glow1:</code> · <code>wave:</code> <code>wave2:</code> <code>shake:</code> <code>scroll:</code> <code>slide:</code></p>
    `;

    return wrapGuideLayout({
      slug,
      icon: guideMeta.icon,
      title,
      subtitle,
      toc,
      bodyHtml,
      infoboxRows: [
        [wl('Audio Buses', 'Canais de Áudio', 'Canales de Audio'), 'Master · Music · SFX · Ambient (0–100%)'],
        [wl('HUD Modes', 'Modos de HUD', 'Modos de HUD'), 'Fixed (765×503) · Resizable · Mobile'],
        [wl('Languages', 'Idiomas', 'Idiomas'), 'EN · PT-BR · ES'],
        [wl('Home Teleport', 'Home Teleport', 'Home Teleport'), '<span class="wiki-kbd">H</span> (Free)'],
      ],
    });
  }

  // =========================================================================
  // GUIDE 7: ACCOUNT SECURITY & 2FA
  // =========================================================================
  if (slug === 'security') {
    const toc: TocSection[] = [
      { id: 'sec-email', label: wl('Email Binding & Password Recovery', 'E-mail e Recuperação de Senha', 'Correo y Recuperación de Contraseña') },
      { id: 'sec-2fa', label: wl('RFC 6238 Two-Factor Authentication (2FA)', 'Autenticação em Dois Fatores (2FA)', 'Autenticación de Dos Factores (2FA)') },
      { id: 'sec-rules', label: wl('Stronghold Anti-Scam Rules', 'Regras Anti-Golpe da Stronghold', 'Reglas Antiestafa de la Stronghold') },
    ];
    const bodyHtml = {
      en: `
        <h2 id="sec-email">1. Binding Your Email &amp; Password Recovery</h2>
        <p>Add an email during registration or in <strong>Settings → Account Security</strong>. Your email is never shown publicly and enables one-time 6-digit SMTP password reset codes from the login screen.</p>
        <h2 id="sec-2fa">2. RFC 6238 Authenticator Two-Factor Authentication (2FA)</h2>
        <ol>
          <li>Open <strong>Settings → Account Security → Enable 2FA</strong>.</li>
          <li>Scan the on-screen <strong>QR Code</strong> with Google Authenticator, Authy, 1Password, or Bitwarden.</li>
          <li>Enter the 6-digit code to activate 2FA and store your <strong>8 one-time backup codes</strong> safely offline.</li>
        </ol>
        <h2 id="sec-rules">3. Stronghold of Security Anti-Scam Rules</h2>
        <div class="wiki-callout"><strong>Golden Rule:</strong> Never share your password or 2FA codes. Official staff display a metallic Golden Crown and will never ask for credentials. Visit the <a href="#dungeons/stronghold_f1_war">Stronghold of Security</a> in <a href="#locations/barbarian_village">Barbarian Village</a> to claim 10,000 gp and <a href="#items/fancy_boots">Fancy boots</a> / <a href="#items/fighting_boots">Fighting boots</a>!</div>
      `,
      'pt-BR': `
        <h2 id="sec-email">1. Vincular E-mail e Recuperação de Senha</h2>
        <p>Adicione um e-mail no cadastro ou em <strong>Opções → Segurança</strong>. Seu e-mail nunca é exibido publicamente e permite redefinir a senha com códigos SMTP de 6 dígitos direto pela tela de login.</p>
        <h2 id="sec-2fa">2. Autenticação em Dois Fatores (2FA RFC 6238)</h2>
        <ol>
          <li>Abra <strong>Opções → Segurança → Ativar 2FA</strong>.</li>
          <li>Escaneie o <strong>QR Code</strong> com Google Authenticator, Authy, 1Password ou Bitwarden.</li>
          <li>Digite o código de 6 dígitos para ativar e guarde seus <strong>8 códigos de backup</strong> em local seguro offline.</li>
        </ol>
        <h2 id="sec-rules">3. Regras Anti-Golpe da Stronghold of Security</h2>
        <div class="wiki-callout"><strong>Regra de Ouro:</strong> Nunca compartilhe sua senha ou códigos 2FA. Administradores oficiais exibem uma Coroa Dourada e jamais pedem credenciais. Visite a <a href="#dungeons/stronghold_f1_war">Stronghold of Security</a> em <a href="#locations/barbarian_village">Barbarian Village</a> para resgatar 10.000 gp e <a href="#items/fancy_boots">Fancy boots</a> / <a href="#items/fighting_boots">Fighting boots</a>!</div>
      `,
      es: `
        <h2 id="sec-email">1. Vincular Correo y Recuperación de Contraseña</h2>
        <p>Añade un correo al registrarte o en <strong>Ajustes → Seguridad</strong>. Tu correo nunca es público y permite recuperar la contraseña con códigos SMTP de 6 dígitos desde la pantalla de acceso.</p>
        <h2 id="sec-2fa">2. Autenticación de Dos Factores (2FA RFC 6238)</h2>
        <ol>
          <li>Abre <strong>Ajustes → Seguridad → Activar 2FA</strong>.</li>
          <li>Escanea el <strong>Código QR</strong> con Google Authenticator, Authy, 1Password o Bitwarden.</li>
          <li>Ingresa el código de 6 dígitos y guarda tus <strong>8 códigos de respaldo</strong> de forma segura sin conexión.</li>
        </ol>
        <h2 id="sec-rules">3. Reglas Antiestafa de Stronghold of Security</h2>
        <div class="wiki-callout"><strong>Regla de Oro:</strong> Nunca compartas tu contraseña ni códigos 2FA. Los administradores oficiales llevan una Corona Dorada y jamás piden credenciales. ¡Visita <a href="#dungeons/stronghold_f1_war">Stronghold of Security</a> en <a href="#locations/barbarian_village">Barbarian Village</a> por 10.000 gp y <a href="#items/fancy_boots">Fancy boots</a> / <a href="#items/fighting_boots">Fighting boots</a>!</div>
      `,
    }[lang];

    return wrapGuideLayout({
      slug,
      icon: guideMeta.icon,
      title,
      subtitle,
      toc,
      bodyHtml,
      infoboxRows: [
        [wl('Standard', 'Padrão', 'Estándar'), 'RFC 6238 TOTP (6-digit)'],
        [wl('Backup Codes', 'Códigos de Backup', 'Códigos de Respaldo'), '8 One-Time Codes'],
        [wl('Password Reset', 'Redefinição', 'Restablecimiento'), 'SMTP 6-Digit Email Code'],
      ],
    });
  }

  // =========================================================================
  // GUIDE 9: TREASURE TRAILS & CLUE SCROLLS (ALL 70 BEGINNER CASKET REWARDS!)
  // =========================================================================
  if (slug === 'treasure-trails') {
    const clueRows = [...data.clueTable].sort((a, b) => a.chance - b.chance || b.value - a.value);
    const toc: TocSection[] = [
      { id: 'tt-how', label: wl('How Treasure Trails Work', 'Como Funcionam as Treasure Trails', 'Cómo Funcionan las Treasure Trails') },
      { id: 'tt-rewards', label: wl(`All ${clueRows.length} Beginner Casket Rewards`, `Todas as ${clueRows.length} Recompensas do Baú`, `Las ${clueRows.length} Recompensas del Cofre`) },
    ];
    const introHtml = {
      en: `
        <h2 id="tt-how">1. How Treasure Trails Work</h2>
        <p><strong>Treasure Trails</strong> are classic OSRS treasure hunts started by looting a <a href="#items/clue_scroll_beginner">Clue scroll (beginner)</a> from monsters across <a href="#locations/lumbridge">Lumbridge</a>, <a href="#locations/varrock">Varrock</a>, <a href="#locations/falador">Falador</a>, and <a href="#dungeons/edgeville_dungeon">Edgeville Dungeon</a>.</p>
        <ul>
          <li><strong>Read &amp; Follow Steps:</strong> Click your <a href="#items/clue_scroll_beginner">Clue scroll (beginner)</a> for coordinates, riddles, hot/cold hints (using a <a href="#items/strange_device">Strange device</a> from <a href="#npcs/reldo">Reldo</a>), or NPC talks.</li>
          <li><strong>Dig with a Spade:</strong> Bring a <a href="#items/spade">Spade</a> to uncover a <a href="#items/reward_casket_beginner">Reward casket (beginner)</a>.</li>
          <li><strong>Prestige Drops:</strong> Every casket rolls from all <strong>${clueRows.length}</strong> authentic rewards below — including rare <strong>Black (t)/(g)</strong>, <strong>Adamant (t)/(g)</strong>, <strong>Rune (t)/(g)</strong>, and <strong>Saradomin / Zamorak / Guthix God Armour</strong>!</li>
        </ul>
      `,
      'pt-BR': `
        <h2 id="tt-how">1. Como Funcionam as Treasure Trails</h2>
        <p><strong>Treasure Trails</strong> são caças ao tesouro clássicas de OSRS iniciadas ao saquear um <a href="#items/clue_scroll_beginner">Clue scroll (beginner)</a> de monstros em <a href="#locations/lumbridge">Lumbridge</a>, <a href="#locations/varrock">Varrock</a>, <a href="#locations/falador">Falador</a> e <a href="#dungeons/edgeville_dungeon">Edgeville Dungeon</a>.</p>
        <ul>
          <li><strong>Leia e Siga as Pistas:</strong> Clique no seu <a href="#items/clue_scroll_beginner">Clue scroll (beginner)</a> para receber coordenadas, charadas, pistas de quente/frio (com o <a href="#items/strange_device">Strange device</a> de <a href="#npcs/reldo">Reldo</a>) ou diálogos com NPCs.</li>
          <li><strong>Escave com uma Spade:</strong> Leve uma <a href="#items/spade">Spade</a> para desenterrar um <a href="#items/reward_casket_beginner">Reward casket (beginner)</a>.</li>
          <li><strong>Recompensas Raras:</strong> Cada baú sorteia entre todas as <strong>${clueRows.length}</strong> recompensas autênticas abaixo — incluindo <strong>Black (t)/(g)</strong>, <strong>Adamant (t)/(g)</strong>, <strong>Rune (t)/(g)</strong> e <strong>Saradomin / Zamorak / Guthix God Armour</strong>!</li>
        </ul>
      `,
      es: `
        <h2 id="tt-how">1. Cómo Funcionan las Treasure Trails</h2>
        <p><strong>Treasure Trails</strong> son búsquedas del tesoro clásicas de OSRS que comienzan al obtener un <a href="#items/clue_scroll_beginner">Clue scroll (beginner)</a> de monstruos en <a href="#locations/lumbridge">Lumbridge</a>, <a href="#locations/varrock">Varrock</a>, <a href="#locations/falador">Falador</a> y <a href="#dungeons/edgeville_dungeon">Edgeville Dungeon</a>.</p>
        <ul>
          <li><strong>Lee y Sigue las Pistas:</strong> Haz clic en tu <a href="#items/clue_scroll_beginner">Clue scroll (beginner)</a> para obtener coordenadas, acertijos, pistas frío/caliente (con el <a href="#items/strange_device">Strange device</a> de <a href="#npcs/reldo">Reldo</a>) o charlas con NPCs.</li>
          <li><strong>Excava con una Spade:</strong> Lleva una <a href="#items/spade">Spade</a> para desenterrar un <a href="#items/reward_casket_beginner">Reward casket (beginner)</a>.</li>
          <li><strong>Recompensas Exclusivas:</strong> Cada cofre sortea entre las <strong>${clueRows.length}</strong> recompensas auténticas de abajo — incluyendo <strong>Black (t)/(g)</strong>, <strong>Adamant (t)/(g)</strong>, <strong>Rune (t)/(g)</strong> y <strong>Saradomin / Zamorak / Guthix God Armour</strong>.</li>
        </ul>
      `,
    }[lang];

    const tableHtml = `
      <h2 id="tt-rewards">${escapeWikiHtml(wl(`2. All ${clueRows.length} Beginner Casket Rewards`, `2. Todas as ${clueRows.length} Recompensas do Baú`, `2. Las ${clueRows.length} Recompensas del Cofre`))}</h2>
      <div class="wiki-table-wrap">
        <table class="wiki-table">
          <thead>
            <tr>
              <th>${escapeWikiHtml(t('wiki.items.colItem'))}</th>
              <th>${escapeWikiHtml(t('wiki.npcs.colQty'))}</th>
              <th>${escapeWikiHtml(wl('Rarity', 'Raridade', 'Rareza'))}</th>
              <th>${escapeWikiHtml(wl('Exact Odds', 'Chance Exata', 'Probabilidad'))}</th>
              <th>${escapeWikiHtml(t('wiki.items.colValue'))}</th>
            </tr>
          </thead>
          <tbody>
            ${clueRows
              .map((row) => {
                const pct = (row.chance * 100).toFixed(row.chance >= 0.1 ? 1 : row.chance >= 0.01 ? 2 : 3);
                return `
                  <tr>
                    <td>
                      <a class="cell-item" href="#items/${encodeURIComponent(row.itemId)}">
                        ${spriteHtml(row.itemId)}
                        <strong>${escapeWikiHtml(row.itemName)}</strong>
                      </a>
                    </td>
                    <td>${row.minQty === row.maxQty ? formatNumber(row.minQty) : `${formatNumber(row.minQty)}–${formatNumber(row.maxQty)}`}</td>
                    <td>${renderRarityBadge(row.chance)}</td>
                    <td style="color:var(--text-muted);font-family:var(--font-mono);font-size:12.5px;">1/${formatNumber(row.oneIn)} (${pct}%)</td>
                    <td>${formatNumber(row.value)} gp</td>
                  </tr>
                `;
              })
              .join('')}
          </tbody>
        </table>
      </div>
    `;

    return wrapGuideLayout({
      slug,
      icon: guideMeta.icon,
      title,
      subtitle,
      toc,
      bodyHtml: introHtml + tableHtml,
      bannerImg: '/assets/wiki/locations/varrock.webp',
      infoboxRows: [
        [wl('Clue Tier', 'Nível da Pista', 'Rango de Pista'), 'Beginner'],
        [wl('Reward Casket', 'Baú de Prêmio', 'Cofre de Premio'), '<a href="#items/reward_casket_beginner">Reward casket (beginner)</a>'],
        [wl('Unique Rewards', 'Recompensas Únicas', 'Recompensas Únicas'), `${clueRows.length}`],
        [wl('Hot/Cold Tool', 'Detector Quente/Frio', 'Detector Frío/Caliente'), '<a href="#items/strange_device">Strange device</a> (<a href="#npcs/reldo">Reldo</a>)'],
        [wl('Required Tool', 'Ferramenta', 'Herramienta'), '<a href="#items/spade">Spade</a>'],
      ],
    });
  }

  // =========================================================================
  // GUIDE 10: LEVEL-99 SKILLCAPES & MASTERY (ALL 20 PLAYABLE CAPES + EXPLORER'S RING 1!)
  // =========================================================================
  if (slug === 'skillcapes') {
    const playableSkills = data.skills.filter((sk) => sk.playable);
    const futureSkills = data.skills.filter((sk) => !sk.playable);
    const itemById = new Map(data.items.map((it) => [it.id, it]));
    const toc: TocSection[] = [
      { id: 'sc-overview', label: wl('Capes of Accomplishment', 'Capas de Conquista', 'Capas de Logro') },
      { id: 'sc-all', label: wl(`All ${playableSkills.length} Playable Skillcapes`, `Todas as ${playableSkills.length} Capas de Perícia`, `Las ${playableSkills.length} Capas de Habilidad`) },
      { id: 'sc-lumbridge', label: wl("Explorer's ring 1 (Lumbridge Mastery)", "Explorer's ring 1 (Maestria de Lumbridge)", "Explorer's ring 1 (Maestría de Lumbridge)") },
      { id: 'sc-future', label: wl('Upcoming Expansion Capes', 'Capas de Expansão Futura', 'Capas de Expansión Futura') },
    ];

    const introHtml = {
      en: `
        <h2 id="sc-overview">1. Capes of Accomplishment (Level 99)</h2>
        <p>Reaching <strong>Level 99 (13,034,431 XP)</strong> in any of Open OldRune's <strong>${playableSkills.length} playable skills</strong> unlocks its iconic <strong>Cape of Accomplishment</strong>! Visit the <a href="#npcs/wise_old_man">Wise Old Man</a> inside his house in <a href="#locations/draynor">Draynor Village</a> and choose <strong>Capes of Accomplishment</strong> to purchase any unlocked Skillcape for <strong>99,000 gp</strong>.</p>
        <div class="wiki-callout"><strong>Skillcape Bonuses:</strong> Every Cape of Accomplishment grants solid all-around defensive stats (+9 Stab/Slash/Crush/Magic/Ranged Defence) and showcases true Level 99 mastery across Gielinor.</div>
      `,
      'pt-BR': `
        <h2 id="sc-overview">1. Capas de Conquista (Nível 99)</h2>
        <p>Alcançar o <strong>Nível 99 (13.034.431 XP)</strong> em qualquer uma das <strong>${playableSkills.length} habilidades jogáveis</strong> do Open OldRune libera sua lendária <strong>Cape of Accomplishment</strong>! Visite o <a href="#npcs/wise_old_man">Wise Old Man</a> em sua casa em <a href="#locations/draynor">Draynor Village</a> e escolha <strong>Capes of Accomplishment</strong> para comprar cada capa por <strong>99.000 gp</strong>.</p>
        <div class="wiki-callout"><strong>Bônus das Capas de Perícia:</strong> Cada Cape of Accomplishment concede sólidos bônus defensivos (+9 em todas as Defesas) e exibe sua verdadeira maestria de Nível 99 por toda Gielinor.</div>
      `,
      es: `
        <h2 id="sc-overview">1. Capas de Logro (Nivel 99)</h2>
        <p>Alcanzar el <strong>Nivel 99 (13.034.431 XP)</strong> en cualquiera de las <strong>${playableSkills.length} habilidades jugables</strong> de Open OldRune desbloquea su icónica <strong>Cape of Accomplishment</strong>. Visita al <a href="#npcs/wise_old_man">Wise Old Man</a> en su casa de <a href="#locations/draynor">Draynor Village</a> y elige <strong>Capes of Accomplishment</strong> para comprar cada capa por <strong>99.000 gp</strong>.</p>
        <div class="wiki-callout"><strong>Bonos de las Capas de Habilidad:</strong> Cada Cape of Accomplishment otorga sólidos bonos defensivos (+9 a todas las Defensas) y demuestra tu maestría de Nivel 99 por todo Gielinor.</div>
      `,
    }[lang];

    const capesTableHtml = `
      <h2 id="sc-all">${escapeWikiHtml(wl(`2. All ${playableSkills.length} Playable Skillcapes`, `2. Todas as ${playableSkills.length} Capas de Perícia`, `2. Las ${playableSkills.length} Capas de Habilidad`))}</h2>
      <div class="wiki-table-wrap">
        <table class="wiki-table">
          <thead>
            <tr>
              <th>${escapeWikiHtml(wl('Skillcape', 'Capa de Perícia', 'Capa de Habilidad'))}</th>
              <th>${escapeWikiHtml(t('wiki.side.skills'))}</th>
              <th>${escapeWikiHtml(wl('Requirement', 'Requisito', 'Requisito'))}</th>
              <th>${escapeWikiHtml(wl('Vendor & Price', 'Vendedor e Preço', 'Vendedor y Precio'))}</th>
            </tr>
          </thead>
          <tbody>
            ${playableSkills
              .map((sk) => {
                const capeId = sk.id === 'runecrafting' ? 'runecraft_cape' : `${sk.id}_cape`;
                const capeItem = itemById.get(capeId);
                const capeName = capeItem?.name ?? `${sk.name} cape`;
                return `
                  <tr>
                    <td>
                      <a class="cell-item" href="#items/${encodeURIComponent(capeId)}">
                        ${spriteHtml(capeId)}
                        <strong>${escapeWikiHtml(capeName)}</strong>
                      </a>
                    </td>
                    <td>
                      <a class="cell-item" href="#skills/${encodeURIComponent(sk.id)}">
                        <span class="wiki-mini-skill" aria-hidden="true">${renderSkillIcon(sk.id, 18)}</span>
                        <strong>${escapeWikiHtml(tSkill(sk.id))}</strong>
                      </a>
                    </td>
                    <td><span class="wiki-badge gold">99 ${escapeWikiHtml(tSkill(sk.id))}</span></td>
                    <td><a href="#npcs/wise_old_man">Wise Old Man</a> · <strong>99,000 gp</strong></td>
                  </tr>
                `;
              })
              .join('')}
          </tbody>
        </table>
      </div>
    `;

    const lumbridgeHtml = {
      en: `
        <h2 id="sc-lumbridge">3. Explorer's ring 1 (Lumbridge Mastery)</h2>
        <p>Speak to <a href="#npcs/hans">Hans</a> walking around <a href="#locations/lumbridge">Lumbridge Castle</a> Courtyard after completing all four classic Lumbridge quests — <a href="#quests/cooks_assistant">Cook's Assistant</a>, <a href="#quests/sheep_shearer">Sheep Shearer</a>, <a href="#quests/restless_ghost">The Restless Ghost</a>, and <a href="#quests/rune_mysteries">Rune Mysteries</a> — to claim a free <a href="#items/explorers_ring_1">Explorer's ring 1</a> (replaceable anytime for free if lost!).</p>
        <h2 id="sc-future">4. Upcoming Expansion Skillcapes</h2>
        <p>Three Skillcapes are reserved in the catalog for future skill expansions and are clearly marked <em>Currently Unobtainable</em> until their skills launch:</p>
        <ul>
          ${futureSkills.map((sk) => `<li><a href="#items/${encodeURIComponent(`${sk.id}_cape`)}">${escapeWikiHtml(`${sk.name} cape`)}</a> — ${escapeWikiHtml(tSkill(sk.id))} (${escapeWikiHtml(t('wiki.skills.comingSoon'))})</li>`).join('')}
        </ul>
      `,
      'pt-BR': `
        <h2 id="sc-lumbridge">3. Explorer's ring 1 (Maestria de Lumbridge)</h2>
        <p>Fale com <a href="#npcs/hans">Hans</a> no pátio de <a href="#locations/lumbridge">Lumbridge Castle</a> após concluir as quatro missões clássicas de Lumbridge — <a href="#quests/cooks_assistant">Cook's Assistant</a>, <a href="#quests/sheep_shearer">Sheep Shearer</a>, <a href="#quests/restless_ghost">The Restless Ghost</a> e <a href="#quests/rune_mysteries">Rune Mysteries</a> — para receber grátis o <a href="#items/explorers_ring_1">Explorer's ring 1</a> (substituível de graça se perdido!).</p>
        <h2 id="sc-future">4. Capas de Expansão Futura</h2>
        <p>Três Skillcapes estão reservadas no catálogo para futuras expansões e aparecem claramente marcadas como <em>Atualmente Indisponível</em> até o lançamento de suas habilidades:</p>
        <ul>
          ${futureSkills.map((sk) => `<li><a href="#items/${encodeURIComponent(`${sk.id}_cape`)}">${escapeWikiHtml(`${sk.name} cape`)}</a> — ${escapeWikiHtml(tSkill(sk.id))} (${escapeWikiHtml(t('wiki.skills.comingSoon'))})</li>`).join('')}
        </ul>
      `,
      es: `
        <h2 id="sc-lumbridge">3. Explorer's ring 1 (Maestría de Lumbridge)</h2>
        <p>Habla con <a href="#npcs/hans">Hans</a> en el patio de <a href="#locations/lumbridge">Lumbridge Castle</a> tras completar las cuatro misiones clásicas de Lumbridge — <a href="#quests/cooks_assistant">Cook's Assistant</a>, <a href="#quests/sheep_shearer">Sheep Shearer</a>, <a href="#quests/restless_ghost">The Restless Ghost</a> y <a href="#quests/rune_mysteries">Rune Mysteries</a> — para reclamar gratis el <a href="#items/explorers_ring_1">Explorer's ring 1</a> (reemplazable gratis si lo pierdes).</p>
        <h2 id="sc-future">4. Capas de Expansión Futura</h2>
        <p>Tres Skillcapes están reservadas en el catálogo para futuras expansiones y aparecen marcadas claramente como <em>Actualmente No Obtenible</em> hasta el lanzamiento de sus habilidades:</p>
        <ul>
          ${futureSkills.map((sk) => `<li><a href="#items/${encodeURIComponent(`${sk.id}_cape`)}">${escapeWikiHtml(`${sk.name} cape`)}</a> — ${escapeWikiHtml(tSkill(sk.id))} (${escapeWikiHtml(t('wiki.skills.comingSoon'))})</li>`).join('')}
        </ul>
      `,
    }[lang];

    return wrapGuideLayout({
      slug,
      icon: guideMeta.icon,
      title,
      subtitle,
      toc,
      bodyHtml: introHtml + capesTableHtml + lumbridgeHtml,
      bannerImg: '/assets/wiki/locations/draynor.webp',
      infoboxRows: [
        [wl('Playable Capes', 'Capas Jogáveis', 'Capas Jugables'), `${playableSkills.length}`],
        [wl('Requirement', 'Requisito', 'Requisito'), 'Lv 99 (13,034,431 XP)'],
        [wl('Vendor', 'Vendedor', 'Vendedor'), '<a href="#npcs/wise_old_man">Wise Old Man</a>'],
        [wl('Location', 'Localização', 'Ubicación'), '<a href="#locations/draynor">Draynor Village</a>'],
        [wl('Cost', 'Preço', 'Costo'), '99,000 gp'],
        [wl('Lumbridge Bonus', 'Bônus Lumbridge', 'Bono Lumbridge'), '<a href="#items/explorers_ring_1">Explorer’s ring 1</a> (<a href="#npcs/hans">Hans</a>)'],
      ],
    });
  }

  // =========================================================================
  // GUIDE 8: WORLD TRAVEL & TELEPORTS (DEFAULT)
  // =========================================================================
  const toc: TocSection[] = [
    { id: 'tr-magic', label: wl('Teleports, Items & Fairy Rings', 'Teleportes, Itens e Fairy Rings', 'Teletransportes, Objetos y Fairy Rings') },
    { id: 'tr-transport', label: wl('Canoes, Ships & Wilderness Levers', 'Canoas, Navios e Alavancas', 'Canoas, Barcos y Palancas') },
    { id: 'tr-atlas', label: wl(`All ${data.locations.length} Overworld Locations`, `Todas as ${data.locations.length} Localizações`, `Las ${data.locations.length} Ubicaciones`) },
  ];
  const bodyHtml = `
    <h2 id="tr-magic">${escapeWikiHtml(wl('1. Teleports, Items & Fairy Rings', '1. Teleportes, Itens e Fairy Rings', '1. Teletransportes, Objetos y Fairy Rings'))}</h2>
    <div class="wiki-table-wrap">
      <table class="wiki-table">
        <thead><tr><th>${escapeWikiHtml(wl('Method', 'Método', 'Método'))}</th><th>${escapeWikiHtml(wl('Destination', 'Destino', 'Destino'))}</th><th>${escapeWikiHtml(wl('Requirement', 'Requisito', 'Requisito'))}</th></tr></thead>
        <tbody>
          <tr><td><strong>Home Teleport (<span class="wiki-kbd">H</span>)</strong></td><td><a href="#locations/lumbridge">Lumbridge Courtyard</a></td><td>${escapeWikiHtml(wl('Free (16-tick ritual)', 'Grátis (ritual de 16 ticks)', 'Gratis (ritual de 16 ticks)'))}</td></tr>
          <tr><td><strong><a href="#spells">Varrock / Lumbridge / Falador Teleport</a></strong></td><td><a href="#locations/varrock">Varrock</a> · <a href="#locations/lumbridge">Lumbridge</a> · <a href="#locations/falador">Falador</a></td><td>25 / 31 / 37 <a href="#skills/magic">Magic</a></td></tr>
          <tr><td><strong>${spriteHtml('chronicle')} <a href="#items/chronicle">Chronicle</a></strong></td><td>South of <a href="#locations/varrock">Champions' Guild</a></td><td><a href="#npcs/shop_diango">Diango</a> in <a href="#locations/draynor">Draynor</a></td></tr>
          <tr><td><strong>${spriteHtml('skull_sceptre')} <a href="#items/skull_sceptre">Skull sceptre</a></strong></td><td><a href="#locations/barbarian_village">Barbarian Village</a></td><td>4 pieces from <a href="#dungeons/stronghold_f1_war">Stronghold of Security</a></td></tr>
          <tr><td><strong>${spriteHtml('dramen_staff')} <a href="#items/dramen_staff">Dramen staff</a> Shed</strong></td><td><a href="#locations/zanaris">Zanaris Fairy City</a></td><td><a href="#quests/lost_city">Lost City</a></td></tr>
        </tbody>
      </table>
    </div>

    <h2 id="tr-transport">${escapeWikiHtml(wl('2. Canoes, Charter Ships & Wilderness Obelisks', '2. Canoas, Navios e Obeliscos da Wilderness', '2. Canoas, Barcos y Obeliscos de Wilderness'))}</h2>
    <ul>
      <li><strong>River Lum Canoes (<a href="#skills/woodcutting">12 / 27 / 42 / 57 Woodcutting</a>):</strong> Paddle from <a href="#locations/lumbridge">Lumbridge</a> → Champions' Guild → <a href="#locations/barbarian_village">Barbarian Village</a> → <a href="#locations/edgeville">Edgeville</a> → Level 35 <a href="#locations/wilderness">Wilderness</a> (Waka)!</li>
      <li><strong><a href="#locations/port_sarim">Port Sarim</a> Charter Ships:</strong> Sail to <a href="#locations/karamja">Karamja</a> (30 gp), Corsair Cove (free with <a href="#npcs/captain_tock">Captain Tock</a>), or Crandor Island aboard The Lady Lumbridge (<a href="#quests/dragon_slayer">Dragon Slayer</a>).</li>
      <li><strong>Wilderness Obelisks &amp; Safe Levers:</strong> Activate any of the 6 Ancient Obelisks in the <a href="#locations/wilderness">Wilderness</a> (blocked while Teleblocked!), pull the Lava Maze Lever to <a href="#dungeons/kbd_lair">KBD Lair</a>, or pull the Deep-Wildy Lever into <a href="#dungeons/mage_bank_cavern">Mage Bank Cavern</a>!</li>
    </ul>

    <h2 id="tr-atlas">${escapeWikiHtml(wl(`3. Overworld Regions Atlas (${data.locations.length} Locations)`, `3. Atlas das Regiões (${data.locations.length} Localizações)`, `3. Atlas de Regiones (${data.locations.length} Ubicaciones)`))}</h2>
    <div class="wiki-card-grid">
      ${data.locations.map(renderLocationCard).join('')}
    </div>
  `;

  return wrapGuideLayout({
    slug: 'travel',
    icon: guideMeta.icon,
    title,
    subtitle,
    toc,
    bodyHtml,
    bannerImg: '/assets/wiki/locations/port_sarim.webp',
    infoboxRows: [
      [wl('Overworld Regions', 'Regiões', 'Regiones'), `<a href="#locations">${data.locations.length}</a>`],
      [wl('Dungeons & Realms', 'Masmorras', 'Mazmorras'), `<a href="#dungeons">${data.dungeons.length}</a>`],
      [wl('Wilderness Obelisks', 'Obeliscos', 'Obeliscos'), '6 (Lv 13–50)'],
      [wl('Canoe Stations', 'Estações de Canoa', 'Estaciones de Canoa'), '4 + Wildy Pond'],
      [wl('Teleport Limit', 'Limite Wildy', 'Límite Wildy'), 'Level 20 Wilderness'],
    ],
  });
}
