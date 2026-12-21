// Curated Multi-Language Guides for the Open OldRune Wiki (`oldrune.cc/wiki`)
// Supports EN | PT-BR | ES — NPC names & Item names stay 100% original English!

import type { WikiData } from './types.js';
import { renderUiIcon } from '../shared/customSvgIcons.js';
import { getLang, t, type SupportedLang } from '../i18n/index.js';

interface RegionCardSpec {
  id: string;
  name: string;
  href: string;
  tag: Record<SupportedLang, string>;
  desc: Record<SupportedLang, string>;
}

const OVERWORLD_REGIONS: readonly RegionCardSpec[] = [
  {
    id: 'lumbridge',
    name: 'Lumbridge',
    href: '#quests/cooks_assistant',
    tag: { en: 'Starter Kingdom', 'pt-BR': 'Reino Inicial', es: 'Reino Inicial' },
    desc: {
      en: 'Lumbridge Castle rooftop bank, starter combat tutors, Cook’s Assistant, River Lum canoe station, and Lumbridge Swamp.',
      'pt-BR': 'Banco no terraço do Castelo de Lumbridge, tutores de combate, Ajudante do Cook, canoas no Rio Lum e Lumbridge Swamp.',
      es: 'Banco en la azotea del Castillo de Lumbridge, tutores de combate, Asistente de Cook, canoas del Río Lum y Lumbridge Swamp.',
    },
  },
  {
    id: 'varrock',
    name: 'Varrock',
    href: '#shops',
    tag: { en: 'Capital City', 'pt-BR': 'Capital', es: 'Capital' },
    desc: {
      en: 'Misthalin’s walled capital with Varrock Palace, two Banks, rune/staff/armour shops, Champions’ Guild, and Varrock Sewers.',
      'pt-BR': 'Capital murada de Misthalin com Varrock Palace, dois Bancos, lojas de runas/armaduras, Champions’ Guild e Varrock Sewers.',
      es: 'Capital amurallada de Misthalin con Varrock Palace, dos Bancos, tiendas de runas/armaduras, Champions’ Guild y Varrock Sewers.',
    },
  },
  {
    id: 'grand_exchange',
    name: 'Grand Exchange',
    href: '#items',
    tag: { en: 'Trade Hub', 'pt-BR': 'Centro Comercial', es: 'Centro Comercial' },
    desc: {
      en: 'Global 6-slot player marketplace in north-west Varrock with offline order matching, live market prices, and Bank Clerks.',
      'pt-BR': 'Mercado global de 6 slots no noroeste de Varrock com ofertas offline, preços ao vivo e banqueiros.',
      es: 'Mercado global de 6 ranuras al noroeste de Varrock con órdenes offline, precios en vivo y banqueros.',
    },
  },
  {
    id: 'falador',
    name: 'Falador',
    href: '#dungeons/dwarven_mine',
    tag: { en: 'White Knights’ City', 'pt-BR': 'Cidade Branca', es: 'Ciudad Blanca' },
    desc: {
      en: 'Gleaming white-stone fortress of Asgarnia featuring White Knights’ Castle, Falador Park (Giant Mole), and the Dwarven Mine.',
      'pt-BR': 'Fortaleza de pedra branca em Asgarnia com White Knights’ Castle, Falador Park (Giant Mole) e Dwarven Mine.',
      es: 'Fortaleza blanca de Asgarnia con White Knights’ Castle, Falador Park (Giant Mole) y Dwarven Mine.',
    },
  },
  {
    id: 'al_kharid',
    name: 'Al Kharid',
    href: '#quests/prince_ali_rescue',
    tag: { en: 'Desert Oasis', 'pt-BR': 'Oásis do Deserto', es: 'Oasis del Desierto' },
    desc: {
      en: 'Sandstone palace, scimitar & gem traders, tannery, fast furnace next to the bank, Duel Arena, and Shantay Pass.',
      'pt-BR': 'Palácio de arenito, mercadores de cimitarras e gemas, curtume, fornalha próxima ao banco, Duel Arena e Shantay Pass.',
      es: 'Palacio de arenisca, mercaderes de cimitarras y gemas, curtiduría, horno junto al banco, Duel Arena y Shantay Pass.',
    },
  },
  {
    id: 'draynor',
    name: 'Draynor Village & Manor',
    href: '#quests/vampyre_slayer',
    tag: { en: 'Skilling & Gothic', 'pt-BR': 'Treino e Gótico', es: 'Entreno y Gótico' },
    desc: {
      en: 'Willow trees right beside Draynor Bank, Rooftop Agility Course, Diango’s Chronicle, Wizards’ Tower, and Draynor Manor.',
      'pt-BR': 'Salgueiros ao lado do Banco de Draynor, pista de Agilidade, Diango, Wizards’ Tower e Draynor Manor.',
      es: 'Sauces junto al Banco de Draynor, circuito de Agilidad, Diango, Wizards’ Tower y Draynor Manor.',
    },
  },
  {
    id: 'port_sarim',
    name: 'Port Sarim',
    href: '#quests/pirates_treasure',
    tag: { en: 'Seaport & Docks', 'pt-BR': 'Porto e Docas', es: 'Puerto y Muelles' },
    desc: {
      en: 'Bustling southern harbour with Charter Ships to Karamja, Corsair Cove, and Crandor, plus fishing, rune & battleaxe shops.',
      'pt-BR': 'Porto movimentado ao sul com navios para Karamja, Corsair Cove e Crandor, além de lojas de pesca e runas.',
      es: 'Puerto sureño con barcos hacia Karamja, Corsair Cove y Crandor, además de tiendas de pesca y runas.',
    },
  },
  {
    id: 'edgeville',
    name: 'Edgeville & Monastery',
    href: '#dungeons/edgeville_dungeon',
    tag: { en: 'Frontier Hub', 'pt-BR': 'Fronteira', es: 'Frontera' },
    desc: {
      en: 'Northern outpost overlooking the Wilderness Ditch with Edgeville Bank, Furnace, Edgeville Dungeon (Obor & Vannaka), and Oziach.',
      'pt-BR': 'Posto ao norte junto à vala da Wilderness com Banco, Fornalha, Edgeville Dungeon (Obor e Vannaka) e Oziach.',
      es: 'Puesto norteño frente a la zanja de Wilderness con Banco, Horno, Edgeville Dungeon (Obor y Vannaka) y Oziach.',
    },
  },
  {
    id: 'barbarian_village',
    name: 'Barbarian Village',
    href: '#dungeons/stronghold_f1_war',
    tag: { en: 'Stronghold & Mining', 'pt-BR': 'Stronghold e Mineração', es: 'Stronghold y Minería' },
    desc: {
      en: 'Home to the 4-floor Stronghold of Security (10,000 gp + Fancy/Fighting Boots), trout/salmon fly-fishing, and Ice Mountain.',
      'pt-BR': 'Lar da Stronghold of Security de 4 andares (10.000 gp + Fancy/Fighting boots), pesca de truta/salmão e Ice Mountain.',
      es: 'Hogar de Stronghold of Security de 4 pisos (10.000 gp + Fancy/Fighting boots), pesca con mosca e Ice Mountain.',
    },
  },
  {
    id: 'karamja',
    name: 'Karamja & Volcano',
    href: '#dungeons/tzhaar_fight_cave',
    tag: { en: 'Tropical Island', 'pt-BR': 'Ilha Tropical', es: 'Isla Tropical' },
    desc: {
      en: 'Sail from Port Sarim for Lobster & Swordfish piers, Karamja Volcano (Elvarg’s Lair), and the blazing TzHaar Fight Cave.',
      'pt-BR': 'Navegue de Port Sarim para pesca de Lobster e Swordfish, Karamja Volcano (covil de Elvarg) e TzHaar Fight Cave.',
      es: 'Zarpa desde Port Sarim a muelles de Lobster y Swordfish, Karamja Volcano (guarida de Elvarg) y TzHaar Fight Cave.',
    },
  },
  {
    id: 'wilderness',
    name: 'The Wilderness',
    href: '#dungeons/mage_bank_cavern',
    tag: { en: 'PvP Levels 1–56', 'pt-BR': 'PvP Níveis 1–56', es: 'PvP Niveles 1–56' },
    desc: {
      en: 'High-risk northern wasteland with 6 Ancient Obelisks, Runite rocks, Lava Maze (KBD Lever), and the Deep-Wildy Mage Bank Lever.',
      'pt-BR': 'Terras selvagens ao norte com 6 Obeliscos, rochas de Runite, Lava Maze (alavanca KBD) e alavanca da Mage Bank.',
      es: 'Páramo norteño de alto riesgo con 6 Obeliscos, rocas de Runite, Lava Maze (palanca KBD) y palanca de Mage Bank.',
    },
  },
  {
    id: 'taverley',
    name: 'Taverley & Burthorpe',
    href: '#dungeons/taverley_dungeon',
    tag: { en: 'Druids & Warriors', 'pt-BR': 'Druidas e Guerreiros', es: 'Druidas y Guerreros' },
    desc: {
      en: 'Lush western valley hosting Druidic Ritual (Herblore), Taverley Dungeon (Blue Dragon), and the Warriors’ Guild Cyclops arena.',
      'pt-BR': 'Vale ocidental com Ritual Druídico (Herbologia), Taverley Dungeon (Blue Dragon) e a arena de Cyclops da Warriors’ Guild.',
      es: 'Valle occidental con Ritual Druídico (Herboristería), Taverley Dungeon (Blue Dragon) y arena de Cyclops en Warriors’ Guild.',
    },
  },
  {
    id: 'zanaris',
    name: 'Zanaris — Fairy City',
    href: '#dungeons/zanaris',
    tag: { en: 'Moonlit Realm', 'pt-BR': 'Reino Lunar', es: 'Reino Lunar' },
    desc: {
      en: 'Hidden fairy dimension entered via Lumbridge Swamp Shed with a Dramen staff — home to the Dragon longsword & Dragon dagger market.',
      'pt-BR': 'Dimensão feérica acessada pela cabana de Lumbridge Swamp com Dramen staff — lar do mercado de Dragon longsword e Dragon dagger.',
      es: 'Dimensión feérica accesible por la cabaña de Lumbridge Swamp con Dramen staff — hogar del mercado de Dragon longsword y Dragon dagger.',
    },
  },
  {
    id: 'tutorial_island',
    name: 'Tutorial Island',
    href: '#guides/getting-started',
    tag: { en: 'New Adventurers', 'pt-BR': 'Novos Aventureiros', es: 'Nuevos Aventureros' },
    desc: {
      en: '9-stage guided introduction to woodcutting, cooking, mining, smithing, combat, banking, prayer, and magic before arriving in Lumbridge.',
      'pt-BR': 'Introdução guiada de 9 estágios em coleta, culinária, mineração, combate, banco, oração e magia antes de chegar a Lumbridge.',
      es: 'Introducción guiada de 9 etapas en tala, cocina, minería, combate, banco, oración y magia antes de llegar a Lumbridge.',
    },
  },
];

function renderRegionCard(r: RegionCardSpec): string {
  const lang = getLang();
  return `
    <a class="wiki-card wiki-card-link wiki-media-card" href="${r.href}">
      <div class="wiki-card-media">
        <img src="/assets/wiki/locations/${r.id}.webp" alt="${r.name}" loading="lazy" />
        <span class="wiki-media-tag">${r.tag[lang] ?? r.tag.en}</span>
      </div>
      <div class="wiki-card-body">
        <h3>${r.name}</h3>
        <p>${r.desc[lang] ?? r.desc.en}</p>
      </div>
    </a>
  `;
}

export function renderHomeOverview(data: WikiData, spriteHtml: (itemId: string) => string): string {
  const lang = getLang();
  const c = data.meta.counts;
  const featuredRegionIds = new Set([
    'lumbridge',
    'varrock',
    'grand_exchange',
    'falador',
    'al_kharid',
    'wilderness',
  ]);
  const featuredRegions = OVERWORLD_REGIONS.filter((r) => featuredRegionIds.has(r.id));

  const bossCopy = {
    en: {
      elvargTag: 'Dragon Slayer Boss',
      elvargDesc: 'Final boss beneath Crandor Island. Bring an Anti-dragon shield to unlock Rune platebody & Green d’hide body.',
      jadTag: 'TzHaar Fight Cave',
      jadDesc: 'Guardian beneath Karamja Volcano. Master Protection Prayers to claim the legendary Fire cape!',
      graardorTag: 'God Wars Dungeon',
      graardorDesc: 'Commander of the Bandos Stronghold in the frozen canyon. Drops Bandos chestplate, Bandos tassets & Godsword hilts.',
      kbdTag: 'Safe Lava Maze Lair',
      kbdDesc: 'Reached via the deep Wilderness Lava Maze lever (safe arena inside!). Drops Dragon pickaxe, Draconic visage & Dragon bones.',
    },
    'pt-BR': {
      elvargTag: 'Chefe de Matador de Dragões',
      elvargDesc: 'Chefe final sob Crandor Island. Leve um Anti-dragon shield para liberar Rune platebody e Green d’hide body.',
      jadTag: 'TzHaar Fight Cave',
      jadDesc: 'Guardião sob Karamja Volcano. Domine as Orações de Proteção para conquistar a lendária Fire cape!',
      graardorTag: 'God Wars Dungeon',
      graardorDesc: 'Comandante da fortaleza de Bandos no cânion congelado. Dropa Bandos chestplate, Bandos tassets e Godsword hilts.',
      kbdTag: 'Covil Seguro no Lava Maze',
      kbdDesc: 'Acessado pela alavanca do Lava Maze na Wilderness (arena segura!). Dropa Dragon pickaxe, Draconic visage e Dragon bones.',
    },
    es: {
      elvargTag: 'Jefe de Matadragones',
      elvargDesc: 'Jefe final bajo Crandor Island. Lleva un Anti-dragon shield para desbloquear Rune platebody y Green d’hide body.',
      jadTag: 'TzHaar Fight Cave',
      jadDesc: 'Guardián bajo Karamja Volcano. ¡Domina las Oraciones de Protección para ganar la legendaria Fire cape!',
      graardorTag: 'God Wars Dungeon',
      graardorDesc: 'Comandante del bastión Bandos en el cañón helado. Suelta Bandos chestplate, Bandos tassets y Godsword hilts.',
      kbdTag: 'Guarida Segura en Lava Maze',
      kbdDesc: 'Accesible por la palanca de Lava Maze en Wilderness (¡arena segura!). Suelta Dragon pickaxe, Draconic visage y Dragon bones.',
    },
  }[lang];

  return `
    <section class="wiki-hero">
      <div class="wiki-hero-kicker">${t('wiki.hero.kicker')}</div>
      <h1>${t('wiki.hero.title')}</h1>
      <p>${t('wiki.hero.desc')}</p>
      <div class="wiki-hero-actions">
        <a class="wiki-play-cta" href="/play">${renderUiIcon('swords', 15)}<span>${t('wiki.side.playGame')}</span></a>
        <a class="wiki-btn-secondary" href="#guides/getting-started">${renderUiIcon('book', 15)}<span>${t('wiki.side.gettingStarted')}</span></a>
        <a class="wiki-btn-secondary" href="#guides/controls">${renderUiIcon('keyboard', 15)}<span>${t('wiki.side.controls')}</span></a>
        <a class="wiki-btn-secondary" href="#guides/security">${renderUiIcon('shieldLock', 15)}<span>${t('wiki.side.security')}</span></a>
      </div>
    </section>

    <div class="wiki-stats-grid">
      <a class="wiki-stat-card" href="#items">
        <span class="wiki-stat-num">${c.items}</span>
        <span class="wiki-stat-label">${t('wiki.home.statItems')}</span>
        <span class="wiki-stat-sub">${t('wiki.home.statItemsSub')}</span>
      </a>
      <a class="wiki-stat-card" href="#npcs">
        <span class="wiki-stat-num">${c.npcs}</span>
        <span class="wiki-stat-label">${t('wiki.home.statNpcs')}</span>
        <span class="wiki-stat-sub">${t('wiki.home.statNpcsSub', { bosses: c.bosses })}</span>
      </a>
      <a class="wiki-stat-card" href="#quests">
        <span class="wiki-stat-num">${c.quests}</span>
        <span class="wiki-stat-label">${t('wiki.home.statQuests')}</span>
        <span class="wiki-stat-sub">${t('wiki.home.statQuestsSub', { qp: c.questPoints })}</span>
      </a>
      <a class="wiki-stat-card" href="#skills">
        <span class="wiki-stat-num">${c.playableSkills}</span>
        <span class="wiki-stat-label">${t('wiki.home.statSkills')}</span>
        <span class="wiki-stat-sub">${t('wiki.home.statSkillsSub')}</span>
      </a>
      <a class="wiki-stat-card" href="#shops">
        <span class="wiki-stat-num">${c.shops}</span>
        <span class="wiki-stat-label">${t('wiki.home.statShops')}</span>
        <span class="wiki-stat-sub">${t('wiki.home.statShopsSub')}</span>
      </a>
      <a class="wiki-stat-card" href="#spells">
        <span class="wiki-stat-num">${c.spells}</span>
        <span class="wiki-stat-label">${t('wiki.home.statSpells')}</span>
        <span class="wiki-stat-sub">${t('wiki.home.statSpellsSub')}</span>
      </a>
      <a class="wiki-stat-card" href="#prayers">
        <span class="wiki-stat-num">${c.prayers}</span>
        <span class="wiki-stat-label">${t('wiki.home.statPrayers')}</span>
        <span class="wiki-stat-sub">${t('wiki.home.statPrayersSub')}</span>
      </a>
      <a class="wiki-stat-card" href="#dungeons">
        <span class="wiki-stat-num">${c.dungeons}</span>
        <span class="wiki-stat-label">${t('wiki.home.statDungeons')}</span>
        <span class="wiki-stat-sub">${t('wiki.home.statDungeonsSub')}</span>
      </a>
    </div>

    <h2 class="wiki-section-title">${t('wiki.home.essentialGuides')}</h2>
    <div class="wiki-card-grid">
      <a class="wiki-card wiki-card-link" href="#guides/getting-started">
        <div class="wiki-card-head">
          <span class="wiki-emblem-box" aria-hidden="true">${renderUiIcon('book', 18)}</span>
          <h3>${t('wiki.guides.startTitle')}</h3>
        </div>
        <p>${t('wiki.guides.startSub')}</p>
      </a>
      <a class="wiki-card wiki-card-link" href="#guides/controls">
        <div class="wiki-card-head">
          <span class="wiki-emblem-box" aria-hidden="true">${renderUiIcon('keyboard', 18)}</span>
          <h3>${t('wiki.guides.controlsTitle')}</h3>
        </div>
        <p>${t('wiki.guides.controlsSub')}</p>
      </a>
      <a class="wiki-card wiki-card-link" href="#guides/security">
        <div class="wiki-card-head">
          <span class="wiki-emblem-box" aria-hidden="true">${renderUiIcon('shieldLock', 18)}</span>
          <h3>${t('wiki.guides.securityTitle')}</h3>
        </div>
        <p>${t('wiki.guides.securitySub')}</p>
      </a>
      <a class="wiki-card wiki-card-link" href="#guides/travel">
        <div class="wiki-card-head">
          <span class="wiki-emblem-box" aria-hidden="true">${renderUiIcon('compass', 18)}</span>
          <h3>${t('wiki.guides.travelTitle')}</h3>
        </div>
        <p>${t('wiki.guides.travelSub')}</p>
      </a>
    </div>

    <h2 class="wiki-section-title">${t('wiki.home.iconicBosses')}</h2>
    <div class="wiki-card-grid">
      <a class="wiki-card wiki-card-link" href="#npcs/elvarg_dragon">
        <div class="wiki-boss-card-head">
          <img class="wiki-npc-thumb lg boss" src="/assets/wiki/npcs/elvarg_dragon.webp" alt="Elvarg" width="64" height="64" loading="lazy" />
          <div>
            <h3>Elvarg (Lv 83)</h3>
            <div class="wiki-boss-loot">${spriteHtml('anti_dragon_shield')}<span>${bossCopy.elvargTag}</span></div>
          </div>
        </div>
        <p>${bossCopy.elvargDesc}</p>
      </a>
      <a class="wiki-card wiki-card-link" href="#npcs/tztok_jad">
        <div class="wiki-boss-card-head">
          <img class="wiki-npc-thumb lg boss" src="/assets/wiki/npcs/tztok_jad.webp" alt="TzTok-Jad" width="64" height="64" loading="lazy" />
          <div>
            <h3>TzTok-Jad (Lv 702)</h3>
            <div class="wiki-boss-loot">${spriteHtml('fire_cape')}<span>${bossCopy.jadTag}</span></div>
          </div>
        </div>
        <p>${bossCopy.jadDesc}</p>
      </a>
      <a class="wiki-card wiki-card-link" href="#npcs/general_graardor">
        <div class="wiki-boss-card-head">
          <img class="wiki-npc-thumb lg boss" src="/assets/wiki/npcs/general_graardor.webp" alt="General Graardor" width="64" height="64" loading="lazy" />
          <div>
            <h3>General Graardor (Lv 624)</h3>
            <div class="wiki-boss-loot">${spriteHtml('bandos_chestplate')}<span>${bossCopy.graardorTag}</span></div>
          </div>
        </div>
        <p>${bossCopy.graardorDesc}</p>
      </a>
      <a class="wiki-card wiki-card-link" href="#npcs/king_black_dragon">
        <div class="wiki-boss-card-head">
          <img class="wiki-npc-thumb lg boss" src="/assets/wiki/npcs/king_black_dragon.webp" alt="King Black Dragon" width="64" height="64" loading="lazy" />
          <div>
            <h3>King Black Dragon (Lv 276)</h3>
            <div class="wiki-boss-loot">${spriteHtml('dragon_pickaxe')}<span>${bossCopy.kbdTag}</span></div>
          </div>
        </div>
        <p>${bossCopy.kbdDesc}</p>
      </a>
    </div>

    <div class="wiki-section-head-row">
      <h2 class="wiki-section-title">${t('wiki.home.exploreRegions')}</h2>
      <a class="wiki-section-more" href="#guides/travel">${t('wiki.home.viewAllRegions')} ${renderUiIcon('chevronRight', 14)}</a>
    </div>
    <div class="wiki-card-grid">
      ${featuredRegions.map(renderRegionCard).join('')}
    </div>
  `;
}

export function renderGuidePage(slug: string, spriteHtml: (itemId: string) => string): string {
  const lang = getLang();

  if (slug === 'getting-started') {
    const starterRegions = OVERWORLD_REGIONS.filter((r) =>
      ['tutorial_island', 'lumbridge', 'grand_exchange', 'zanaris'].includes(r.id)
    );

    const prose = {
      en: `
        <h2>1. Creating Your Account</h2>
        <p>Head to <a href="/play"><strong>Play Open OldRune (/play)</strong></a> and click <strong>Create Account</strong>. Choose a unique username, a strong password, and optionally enter an <strong>email address</strong> so you can recover your password later.</p>
        <div class="wiki-callout"><strong>Tutorial Island vs. Skip Tutorial:</strong> New players are encouraged to experience the full 9-stage Tutorial Island. Returning veterans can check <strong>Skip Tutorial Island</strong> during registration — or click <strong>Skip Tutorial</strong> inside Settings at any time — to teleport directly to Lumbridge Courtyard with a full starter kit!</div>
        <h2>2. Your First 15 Minutes in Lumbridge</h2>
        <ol>
          <li><strong>Lumbridge Castle Bank (Plane 2):</strong> Climb either spiral staircase twice to reach the 3 rooftop Bankers (400 bank slots, 8 tabs, search, placeholders, and Bank Notes!).</li>
          <li><strong>Free Starter Gear from Tutors:</strong> Speak to <strong>Harlan</strong>, <strong>Nemarti</strong>, and <strong>Mikasi</strong> north of Lumbridge Castle for free starter gear and 30 Air rune &amp; Mind rune.</li>
          <li><strong>Early Quests for Fast XP:</strong> Complete <a href="#quests/cooks_assistant">Cook's Assistant</a>, <a href="#quests/sheep_shearer">Sheep Shearer</a>, <a href="#quests/restless_ghost">The Restless Ghost</a>, and <a href="#quests/x_marks_the_spot">X Marks the Spot</a>.</li>
          <li><strong>Stronghold of Security:</strong> Clear all 4 floors in Barbarian Village for <strong>10,000 Coins</strong> and <strong>Fancy boots</strong> or <strong>Fighting boots</strong>!</li>
          <li><strong>Visit the Grand Exchange (NW Varrock):</strong> Trade seamlessly with players across 6 offer slots, even while offline!</li>
        </ol>
      `,
      'pt-BR': `
        <h2>1. Criando Sua Conta</h2>
        <p>Acesse <a href="/play"><strong>Jogar Open OldRune (/play)</strong></a> e clique em <strong>Criar Conta</strong>. Escolha um nome único, uma senha forte e opcionalmente informe um <strong>e-mail</strong> para recuperação de senha.</p>
        <div class="wiki-callout"><strong>Tutorial Island ou Pular Tutorial:</strong> Novos jogadores podem curtir os 9 estágios completos de Tutorial Island. Veteranos podem marcar <strong>Pular Tutorial Island</strong> no cadastro — ou clicar em <strong>Pular Tutorial</strong> em Opções a qualquer momento — para ir direto a Lumbridge com o kit inicial!</div>
        <h2>2. Seus Primeiros 15 Minutos em Lumbridge</h2>
        <ol>
          <li><strong>Banco do Castelo de Lumbridge (Andar 2):</strong> Suba as escadas em espiral duas vezes para acessar seus 400 espaços de banco, 8 abas e notas bancárias.</li>
          <li><strong>Equipamento Inicial Grátis:</strong> Fale com <strong>Harlan</strong>, <strong>Nemarti</strong> e <strong>Mikasi</strong> ao norte do Castelo de Lumbridge para receber armas iniciais, Air rune e Mind rune grátis.</li>
          <li><strong>Missões Iniciais para XP Rápido:</strong> Complete <a href="#quests/cooks_assistant">Ajudante do Cook</a>, <a href="#quests/sheep_shearer">Tosquiador de Ovelhas</a>, <a href="#quests/restless_ghost">O Fantasma Inquieto</a> e <a href="#quests/x_marks_the_spot">O X Marca o Local</a>.</li>
          <li><strong>Stronghold of Security:</strong> Limpe os 4 andares em Barbarian Village para coletar <strong>10.000 Coins</strong> e <strong>Fancy boots</strong> ou <strong>Fighting boots</strong>!</li>
          <li><strong>Visite o Grand Exchange (NO de Varrock):</strong> Negocie com outros jogadores em 6 slots de ofertas, mesmo offline!</li>
        </ol>
      `,
      es: `
        <h2>1. Creando Tu Cuenta</h2>
        <p>Ve a <a href="/play"><strong>Jugar Open OldRune (/play)</strong></a> y haz clic en <strong>Crear Cuenta</strong>. Elige un nombre único, una contraseña fuerte y opcionalmente añade tu <strong>correo</strong> para recuperación.</p>
        <div class="wiki-callout"><strong>Tutorial Island o Saltar Tutorial:</strong> Los nuevos jugadores pueden disfrutar las 9 etapas de Tutorial Island. Los veteranos pueden marcar <strong>Saltar Tutorial Island</strong> al registrarse — o pulsar <strong>Saltar Tutorial</strong> en Ajustes — para ir directo a Lumbridge con el equipo inicial.</div>
        <h2>2. Tus Primeros 15 Minutos en Lumbridge</h2>
        <ol>
          <li><strong>Banco del Castillo de Lumbridge (Piso 2):</strong> Sube las escaleras de caracol dos veces para acceder a tus 400 espacios de banco, 8 pestañas y notas.</li>
          <li><strong>Equipo Inicial Gratis:</strong> Habla con <strong>Harlan</strong>, <strong>Nemarti</strong> y <strong>Mikasi</strong> al norte del Castillo de Lumbridge para recibir armas gratis, Air rune y Mind rune.</li>
          <li><strong>Misiones Iniciales de XP Rápido:</strong> Completa <a href="#quests/cooks_assistant">Asistente de Cook</a>, <a href="#quests/sheep_shearer">Esquilador de Ovejas</a>, <a href="#quests/restless_ghost">El Fantasma Inquieto</a> y <a href="#quests/x_marks_the_spot">La X Marca el Lugar</a>.</li>
          <li><strong>Stronghold of Security:</strong> Completa los 4 pisos en Barbarian Village para conseguir <strong>10.000 Coins</strong> y <strong>Fancy boots</strong> o <strong>Fighting boots</strong>.</li>
          <li><strong>Visita el Grand Exchange (NO de Varrock):</strong> Comercia con otros jugadores en 6 ranuras de oferta, incluso desconectado.</li>
        </ol>
      `,
    }[lang];

    const h3Regions = lang === 'pt-BR' ? '3. Regiões Iniciais e Marcos' : lang === 'es' ? '3. Regiones Iniciales e Hitos' : '3. Key Starter & Milestone Regions';
    const h4Milestones = lang === 'pt-BR' ? '4. Grandes Objetivos' : lang === 'es' ? '4. Grandes Objetivos' : '4. Iconic Progression Milestones';

    return `
      <div class="wiki-breadcrumb"><a href="#home">Wiki</a> <span>/</span> <span>${t('wiki.side.guides')}</span> <span>/</span> <span>${t('wiki.side.gettingStarted')}</span></div>
      <div class="wiki-page-header">
        <h1>${t('wiki.guides.startTitle')}</h1>
        <p>${t('wiki.guides.startSub')}</p>
      </div>
      <div class="wiki-prose">
        ${prose}
        <h2>${h3Regions}</h2>
        <div class="wiki-card-grid wiki-guide-gallery">
          ${starterRegions.map(renderRegionCard).join('')}
        </div>
        <h2>${h4Milestones}</h2>
        <div class="wiki-card-grid">
          <div class="wiki-card">
            <div class="cell-item">${spriteHtml('rune_platebody')}<h3>Dragon Slayer (32 QP)</h3></div>
            <p>${lang === 'pt-BR' ? 'Derrote Elvarg sob Crandor Island para liberar Rune platebody e Green d’hide body.' : lang === 'es' ? 'Derrota a Elvarg bajo Crandor Island para desbloquear Rune platebody y Green d’hide body.' : 'Defeat Elvarg beneath Crandor Island to unlock Rune platebody and Green d’hide body.'}</p>
          </div>
          <div class="wiki-card">
            <div class="cell-item">${spriteHtml('dramen_staff')}<h3>Lost City &amp; Zanaris</h3></div>
            <p>${lang === 'pt-BR' ? 'Crie um Dramen staff para entrar em Zanaris e comprar Dragon longsword e Dragon dagger.' : lang === 'es' ? 'Fabrica un Dramen staff para entrar en Zanaris y comprar Dragon longsword y Dragon dagger.' : 'Craft a Dramen staff to enter Zanaris Fairy City and buy Dragon longsword &amp; Dragon dagger.'}</p>
          </div>
          <div class="wiki-card">
            <div class="cell-item">${spriteHtml('dragon_defender')}<h3>Warriors' Guild P2</h3></div>
            <p>${lang === 'pt-BR' ? 'Derrote Cyclops no 2º andar por Bronze defender até Dragon defender com Kamfreena.' : lang === 'es' ? 'Derrota Cyclops en el 2.º piso por Bronze defender hasta Dragon defender con Kamfreena.' : 'Fight Cyclops on Floor 2 for Bronze defender through Dragon defender guided by Kamfreena.'}</p>
          </div>
        </div>
      </div>
    `;
  }

  if (slug === 'controls') {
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

    const colIn = lang === 'pt-BR' ? 'Comando' : lang === 'es' ? 'Entrada' : 'Input';
    const colAct = lang === 'pt-BR' ? 'Ação' : lang === 'es' ? 'Acción' : 'Action';
    const hDesktop = lang === 'pt-BR' ? 'Controles e Atalhos (Desktop)' : lang === 'es' ? 'Controles y Atajos (Escritorio)' : 'Desktop Controls & Hotkeys';
    const hMobile = lang === 'pt-BR' ? 'Controles Mobile e Toque' : lang === 'es' ? 'Controles Móvil y Táctil' : 'Mobile & Touch Controls';
    const mobileDesc =
      lang === 'pt-BR'
        ? 'Detecção automática em celulares/tablets com troca instantânea entre Desktop e Mobile em Opções. Toque para andar, segure para menu de contexto, arraste para girar a câmera e faça pinça para zoom.'
        : lang === 'es'
          ? 'Detección automática en teléfonos/tablets con cambio instantáneo entre Escritorio y Móvil en Ajustes. Toca para caminar, mantén pulsado para menú contextual, arrastra para girar cámara y pellizca para zoom.'
          : 'Auto-detected on phones and tablets with instant Desktop/Mobile switching in Settings. Tap to walk, long-press for context menu, drag to orbit camera, and pinch to zoom.';

    return `
      <div class="wiki-breadcrumb"><a href="#home">Wiki</a> <span>/</span> <span>${t('wiki.side.guides')}</span> <span>/</span> <span>${t('wiki.side.controls')}</span></div>
      <div class="wiki-page-header">
        <h1>${t('wiki.guides.controlsTitle')}</h1>
        <p>${t('wiki.guides.controlsSub')}</p>
      </div>
      <div class="wiki-prose">
        <h2>${hDesktop}</h2>
        <div class="wiki-table-wrap">
          <table class="wiki-table">
            <thead><tr><th>${colIn}</th><th>${colAct}</th></tr></thead>
            <tbody>
              ${rows.map(([k, v]) => `<tr><td><span class="wiki-kbd">${k}</span></td><td>${v}</td></tr>`).join('')}
            </tbody>
          </table>
        </div>
        <h2>${hMobile}</h2>
        <p>${mobileDesc}</p>
        <h2>Chat Effects</h2>
        <p><code>yellow:</code> <code>red:</code> <code>green:</code> <code>cyan:</code> <code>purple:</code> <code>flash1:</code> <code>glow1:</code> · <code>wave:</code> <code>wave2:</code> <code>shake:</code> <code>scroll:</code> <code>slide:</code></p>
      </div>
    `;
  }

  if (slug === 'security') {
    const body = {
      en: `
        <h2>1. Binding Your Email &amp; Password Recovery</h2>
        <p>Add an email during registration or in <strong>Settings → Account Security</strong>. Your email is never shown publicly and enables one-time 6-digit SMTP password reset codes.</p>
        <h2>2. RFC 6238 Authenticator Two-Factor Authentication (2FA)</h2>
        <ol>
          <li>Open <strong>Settings → Account Security → Enable 2FA</strong>.</li>
          <li>Scan the on-screen <strong>QR Code</strong> with Google Authenticator, Authy, 1Password, or Bitwarden.</li>
          <li>Enter the 6-digit code to activate 2FA and store your <strong>8 one-time backup codes</strong> safely offline.</li>
        </ol>
        <div class="wiki-callout"><strong>Golden Rule:</strong> Never share your password or 2FA codes. Official staff display a metallic Golden Crown and will never ask for credentials.</div>
      `,
      'pt-BR': `
        <h2>1. Vincular E-mail e Recuperação de Senha</h2>
        <p>Adicione um e-mail no cadastro ou em <strong>Opções → Segurança</strong>. Seu e-mail nunca é exibido publicamente e permite redefinir a senha com códigos SMTP de 6 dígitos.</p>
        <h2>2. Autenticação em Dois Fatores (2FA RFC 6238)</h2>
        <ol>
          <li>Abra <strong>Opções → Segurança → Ativar 2FA</strong>.</li>
          <li>Escaneie o <strong>QR Code</strong> com Google Authenticator, Authy, 1Password ou Bitwarden.</li>
          <li>Digite o código de 6 dígitos para ativar e guarde seus <strong>8 códigos de backup</strong> em local seguro offline.</li>
        </ol>
        <div class="wiki-callout"><strong>Regra de Ouro:</strong> Nunca compartilhe sua senha ou códigos 2FA. Administradores oficiais exibem uma Coroa Dourada e jamais pedem credenciais.</div>
      `,
      es: `
        <h2>1. Vincular Correo y Recuperación de Contraseña</h2>
        <p>Añade un correo al registrarte o en <strong>Ajustes → Seguridad</strong>. Tu correo nunca es público y permite recuperar la contraseña con códigos SMTP de 6 dígitos.</p>
        <h2>2. Autenticación de Dos Factores (2FA RFC 6238)</h2>
        <ol>
          <li>Abre <strong>Ajustes → Seguridad → Activar 2FA</strong>.</li>
          <li>Escanea el <strong>Código QR</strong> con Google Authenticator, Authy, 1Password o Bitwarden.</li>
          <li>Ingresa el código de 6 dígitos y guarda tus <strong>8 códigos de respaldo</strong> de forma segura sin conexión.</li>
        </ol>
        <div class="wiki-callout"><strong>Regla de Oro:</strong> Nunca compartas tu contraseña ni códigos 2FA. Los administradores oficiales llevan una Corona Dorada y jamás piden credenciales.</div>
      `,
    }[lang];

    return `
      <div class="wiki-breadcrumb"><a href="#home">Wiki</a> <span>/</span> <span>${t('wiki.side.guides')}</span> <span>/</span> <span>${t('wiki.side.security')}</span></div>
      <div class="wiki-page-header">
        <h1>${t('wiki.guides.securityTitle')}</h1>
        <p>${t('wiki.guides.securitySub')}</p>
      </div>
      <div class="wiki-prose">${body}</div>
    `;
  }

  // Default: travel & regions guide
  const hAtlas =
    lang === 'pt-BR'
      ? 'Atlas das Regiões de Superfície (14 Reinos)'
      : lang === 'es'
        ? 'Atlas de Regiones de Superficie (14 Reinos)'
        : 'Overworld Regions Atlas (14 Realms)';

  const wildyProse = {
    en: `
      <h2>Wilderness PvP, Skulling &amp; Safe Sanctuaries</h2>
      <ul>
        <li><strong>Wilderness Ditch:</strong> Leap across north of Edgeville &amp; Varrock to enter PvP from Level 1 to Level 56.</li>
        <li><strong>PK Skull:</strong> Unskulled players keep <strong>3 items</strong> on death (+1 with Protect Item); skulled keep <strong>0</strong> (+1 with Protect Item).</li>
        <li><strong>Level 20 Teleport Limit:</strong> Standard city teleports and Home Teleport stop past Level 20 Wilderness.</li>
        <li><strong>Safe Underground Sanctuaries:</strong> <a href="#dungeons/mage_bank_cavern">Mage Bank Cavern</a> and <a href="#dungeons/kbd_lair">King Black Dragon Lair</a> are 100% safe non-PvP zones!</li>
      </ul>
    `,
    'pt-BR': `
      <h2>Wilderness PvP, Caveira (Skull) e Santuários Seguros</h2>
      <ul>
        <li><strong>Vala da Wilderness:</strong> Salte ao norte de Edgeville e Varrock para entrar no PvP do Nível 1 ao Nível 56.</li>
        <li><strong>Caveira PK:</strong> Sem caveira você mantém os <strong>3 itens</strong> mais valiosos (+1 com Protect Item); com caveira mantém <strong>0</strong> (+1 com Protect Item).</li>
        <li><strong>Limite de Teleporte Nível 20:</strong> Teleportes de cidade e Home Teleport não funcionam acima do Nível 20 da Wilderness.</li>
        <li><strong>Santuários Subterrâneos Seguros:</strong> <a href="#dungeons/mage_bank_cavern">Mage Bank Cavern</a> e <a href="#dungeons/kbd_lair">King Black Dragon Lair</a> são zonas 100% seguras sem PvP!</li>
      </ul>
    `,
    es: `
      <h2>Wilderness PvP, Calavera (Skull) y Santuarios Seguros</h2>
      <ul>
        <li><strong>Zanja de Wilderness:</strong> Salta al norte de Edgeville y Varrock para entrar en PvP del Nivel 1 al Nivel 56.</li>
        <li><strong>Calavera PK:</strong> Sin calavera conservas tus <strong>3 objetos</strong> más valiosos (+1 con Protect Item); con calavera conservas <strong>0</strong> (+1 con Protect Item).</li>
        <li><strong>Límite de Teletransporte Nivel 20:</strong> Los teletransportes de ciudad y Home Teleport se bloquean sobre el Nivel 20 de Wilderness.</li>
        <li><strong>Santuarios Subterráneos Seguros:</strong> <a href="#dungeons/mage_bank_cavern">Mage Bank Cavern</a> y <a href="#dungeons/kbd_lair">King Black Dragon Lair</a> son zonas 100% seguras sin PvP.</li>
      </ul>
    `,
  }[lang];

  return `
    <div class="wiki-breadcrumb"><a href="#home">Wiki</a> <span>/</span> <span>${t('wiki.side.guides')}</span> <span>/</span> <span>${t('wiki.side.travel')}</span></div>
    <div class="wiki-page-header">
      <h1>${t('wiki.guides.travelTitle')}</h1>
      <p>${t('wiki.guides.travelSub')}</p>
    </div>

    <h2 class="wiki-section-title">${hAtlas}</h2>
    <div class="wiki-card-grid" style="margin-bottom:28px;">
      ${OVERWORLD_REGIONS.map(renderRegionCard).join('')}
    </div>

    <div class="wiki-prose">${wildyProse}</div>
  `;
}
