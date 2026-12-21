// Curated 100%-English Guides for the Open OldRune Wiki (`oldrune.cc/wiki`)

import type { WikiData } from './types.js';
import { renderUiIcon } from '../shared/customSvgIcons.js';

interface RegionCardSpec {
  id: string;
  name: string;
  tag: string;
  desc: string;
  href: string;
}

const OVERWORLD_REGIONS: readonly RegionCardSpec[] = [
  {
    id: 'lumbridge',
    name: 'Lumbridge',
    tag: 'Starter Kingdom',
    desc: 'Lumbridge Castle rooftop bank, starter combat tutors, Cook’s Assistant, River Lum canoe station, and Lumbridge Swamp.',
    href: '#quests/cooks_assistant',
  },
  {
    id: 'varrock',
    name: 'Varrock',
    tag: 'Capital City',
    desc: 'Misthalin’s walled capital with Varrock Palace, two Banks, rune/staff/armour shops, Champions’ Guild, and Varrock Sewers.',
    href: '#shops',
  },
  {
    id: 'grand_exchange',
    name: 'Grand Exchange',
    tag: 'Trade Hub',
    desc: 'Global 6-slot player marketplace in north-west Varrock with offline order matching, live market prices, and Bank Clerks.',
    href: '#items',
  },
  {
    id: 'falador',
    name: 'Falador',
    tag: 'White Knights’ City',
    desc: 'Gleaming white-stone fortress of Asgarnia featuring White Knights’ Castle, Falador Park (Giant Mole), and the Dwarven Mine.',
    href: '#dungeons/dwarven_mine',
  },
  {
    id: 'al_kharid',
    name: 'Al Kharid',
    tag: 'Desert Oasis',
    desc: 'Sandstone palace, scimitar & gem traders, tannery, fast furnace next to the bank, Duel Arena, and Shantay Pass.',
    href: '#quests/prince_ali_rescue',
  },
  {
    id: 'draynor',
    name: 'Draynor Village & Manor',
    tag: 'Skilling & Gothic',
    desc: 'Willow trees right beside Draynor Bank, Rooftop Agility Course, Diango’s Chronicle, Wizards’ Tower, and Draynor Manor.',
    href: '#quests/vampyre_slayer',
  },
  {
    id: 'port_sarim',
    name: 'Port Sarim',
    tag: 'Seaport & Docks',
    desc: 'Bustling southern harbour with Charter Ships to Karamja, Corsair Cove, and Crandor, plus fishing, rune & battleaxe shops.',
    href: '#quests/pirates_treasure',
  },
  {
    id: 'edgeville',
    name: 'Edgeville & Monastery',
    tag: 'Frontier Hub',
    desc: 'Northern outpost overlooking the Wilderness Ditch with Edgeville Bank, Furnace, Edgeville Dungeon (Obor & Vannaka), and Oziach.',
    href: '#dungeons/edgeville_dungeon',
  },
  {
    id: 'barbarian_village',
    name: 'Barbarian Village',
    tag: 'Stronghold & Mining',
    desc: 'Home to the 4-floor Stronghold of Security (10,000 gp + Fancy/Fighting Boots), trout/salmon fly-fishing, and Ice Mountain.',
    href: '#dungeons/stronghold_f1_war',
  },
  {
    id: 'karamja',
    name: 'Karamja & Volcano',
    tag: 'Tropical Island',
    desc: 'Sail from Port Sarim for Lobster & Swordfish piers, Karamja Volcano (Elvarg’s Lair), and the blazing TzHaar Fight Cave.',
    href: '#dungeons/tzhaar_fight_cave',
  },
  {
    id: 'wilderness',
    name: 'The Wilderness',
    tag: 'PvP Levels 1–56',
    desc: 'High-risk northern wasteland with 6 Ancient Obelisks, Runite rocks, Lava Maze (KBD Lever), and the Deep-Wildy Mage Bank Lever.',
    href: '#dungeons/mage_bank_cavern',
  },
  {
    id: 'taverley',
    name: 'Taverley & Burthorpe',
    tag: 'Druids & Warriors',
    desc: 'Lush western valley hosting Druidic Ritual (Herblore), Taverley Dungeon (Blue Dragons), and the Warriors’ Guild Defender Cyclopes.',
    href: '#dungeons/taverley_dungeon',
  },
  {
    id: 'zanaris',
    name: 'Zanaris — Fairy City',
    tag: 'Moonlit Realm',
    desc: 'Hidden fairy dimension entered via Lumbridge Swamp Shed with a Dramen Staff — home to the Dragon Longsword & Dragon Dagger market.',
    href: '#dungeons/zanaris',
  },
  {
    id: 'tutorial_island',
    name: 'Tutorial Island',
    tag: 'New Adventurers',
    desc: '9-stage guided introduction to woodcutting, cooking, mining, smithing, combat, banking, prayer, and magic before arriving in Lumbridge.',
    href: '#guides/getting-started',
  },
];

function renderRegionCard(r: RegionCardSpec): string {
  return `
    <a class="wiki-card wiki-card-link wiki-media-card" href="${r.href}">
      <div class="wiki-card-media">
        <img src="/assets/wiki/locations/${r.id}.webp" alt="${r.name}" loading="lazy" />
        <span class="wiki-media-tag">${r.tag}</span>
      </div>
      <div class="wiki-card-body">
        <h3>${r.name}</h3>
        <p>${r.desc}</p>
      </div>
    </a>
  `;
}

export function renderHomeOverview(data: WikiData, spriteHtml: (itemId: string) => string): string {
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

  return `
    <section class="wiki-hero">
      <div class="wiki-hero-kicker">Official Open OldRune Encyclopedia · oldrune.cc</div>
      <h1>Welcome to the Open OldRune Wiki</h1>
      <p>
        Your complete, live-generated compendium for <strong>Open OldRune</strong> — an open-source 3D HDOS
        classic 2007 fantasy MMORPG. Every item stat, monster drop table, quest journal,
        shop stock, spell rune cost, prayer multiplier, and sculpted dungeon below is compiled straight from
        the live game data.
      </p>
      <div class="wiki-hero-actions">
        <a class="wiki-play-cta" href="/play">${renderUiIcon('swords', 15)}<span>Play Open OldRune</span></a>
        <a class="wiki-btn-secondary" href="#guides/getting-started">${renderUiIcon('book', 15)}<span>Getting Started</span></a>
        <a class="wiki-btn-secondary" href="#guides/controls">${renderUiIcon('keyboard', 15)}<span>Controls &amp; Home Teleport (H)</span></a>
        <a class="wiki-btn-secondary" href="#guides/security">${renderUiIcon('shieldLock', 15)}<span>Account Security &amp; 2FA</span></a>
      </div>
    </section>

    <div class="wiki-stats-grid">
      <a class="wiki-stat-card" href="#items">
        <span class="wiki-stat-num">${c.items}</span>
        <span class="wiki-stat-label">Items &amp; Gear</span>
        <span class="wiki-stat-sub">Bronze → Godswords &amp; Barrows</span>
      </a>
      <a class="wiki-stat-card" href="#npcs">
        <span class="wiki-stat-num">${c.npcs}</span>
        <span class="wiki-stat-label">NPCs &amp; Bosses</span>
        <span class="wiki-stat-sub">${c.bosses} iconic bosses w/ drops</span>
      </a>
      <a class="wiki-stat-card" href="#quests">
        <span class="wiki-stat-num">${c.quests}</span>
        <span class="wiki-stat-label">Full Quests</span>
        <span class="wiki-stat-sub">${c.questPoints} total Quest Points</span>
      </a>
      <a class="wiki-stat-card" href="#skills">
        <span class="wiki-stat-num">${c.playableSkills}</span>
        <span class="wiki-stat-label">Playable Skills</span>
        <span class="wiki-stat-sub">All F2P + 5 Bonus Skills</span>
      </a>
      <a class="wiki-stat-card" href="#shops">
        <span class="wiki-stat-num">${c.shops}</span>
        <span class="wiki-stat-label">NPC Shops</span>
        <span class="wiki-stat-sub">Dynamic stock &amp; pricing</span>
      </a>
      <a class="wiki-stat-card" href="#spells">
        <span class="wiki-stat-num">${c.spells}</span>
        <span class="wiki-stat-label">Standard Spells</span>
        <span class="wiki-stat-sub">Strikes → Tele Block &amp; Alch</span>
      </a>
      <a class="wiki-stat-card" href="#prayers">
        <span class="wiki-stat-num">${c.prayers}</span>
        <span class="wiki-stat-label">Prayers</span>
        <span class="wiki-stat-sub">Overheads &amp; Quick-Prayers</span>
      </a>
      <a class="wiki-stat-card" href="#dungeons">
        <span class="wiki-stat-num">${c.dungeons}</span>
        <span class="wiki-stat-label">Sculpted Dungeons</span>
        <span class="wiki-stat-sub">Caves, Altars &amp; Boss Lairs</span>
      </a>
    </div>

    <h2 class="wiki-section-title">Essential Player Guides</h2>
    <div class="wiki-card-grid">
      <a class="wiki-card wiki-card-link" href="#guides/getting-started">
        <div class="wiki-card-head">
          <span class="wiki-emblem-box" aria-hidden="true">${renderUiIcon('book', 18)}</span>
          <h3>Getting Started in Gielinor</h3>
        </div>
        <p>Create your account, complete or skip Tutorial Island, bank at Lumbridge Castle P2, and start earning coins and Quest Points.</p>
      </a>
      <a class="wiki-card wiki-card-link" href="#guides/controls">
        <div class="wiki-card-head">
          <span class="wiki-emblem-box" aria-hidden="true">${renderUiIcon('keyboard', 18)}</span>
          <h3>Controls, Camera &amp; Home Teleport (H)</h3>
        </div>
        <p>Desktop &amp; Mobile controls, F-key tab shortcuts, chat color/wave effects, and the 16-tick 3-phase Home Teleport ritual.</p>
      </a>
      <a class="wiki-card wiki-card-link" href="#guides/security">
        <div class="wiki-card-head">
          <span class="wiki-emblem-box" aria-hidden="true">${renderUiIcon('shieldLock', 18)}</span>
          <h3>Account Security, Email Reset &amp; 2FA</h3>
        </div>
        <p>Bind an email address, recover forgotten passwords via SMTP, and lock your character with RFC 6238 TOTP Authenticator 2FA &amp; backup codes.</p>
      </a>
      <a class="wiki-card wiki-card-link" href="#guides/travel">
        <div class="wiki-card-head">
          <span class="wiki-emblem-box" aria-hidden="true">${renderUiIcon('compass', 18)}</span>
          <h3>World Regions, Travel &amp; Wilderness</h3>
        </div>
        <p>Teleports, River Lum Canoes, Charter Ships, Fairy Rings, 6 Wilderness Obelisks, Mage Bank Lever, and PvP Skulling rules.</p>
      </a>
    </div>

    <h2 class="wiki-section-title">Iconic Bosses &amp; Endgame Targets</h2>
    <div class="wiki-card-grid">
      <a class="wiki-card wiki-card-link" href="#npcs/elvarg_dragon">
        <div class="wiki-boss-card-head">
          <img class="wiki-npc-thumb lg boss" src="/assets/wiki/npcs/elvarg_dragon.webp" alt="Elvarg" width="64" height="64" loading="lazy" />
          <div>
            <h3>Elvarg (Lv 83)</h3>
            <div class="wiki-boss-loot">${spriteHtml('anti_dragon_shield')}<span>Dragon Slayer I Boss</span></div>
          </div>
        </div>
        <p>Final boss beneath Crandor Island. Bring an Anti-dragon shield to unlock Rune Platebody &amp; Green D'hide Body.</p>
      </a>
      <a class="wiki-card wiki-card-link" href="#npcs/tztok_jad">
        <div class="wiki-boss-card-head">
          <img class="wiki-npc-thumb lg boss" src="/assets/wiki/npcs/tztok_jad.webp" alt="TzTok-Jad" width="64" height="64" loading="lazy" />
          <div>
            <h3>TzTok-Jad (Lv 702)</h3>
            <div class="wiki-boss-loot">${spriteHtml('fire_cape')}<span>TzHaar Fight Cave</span></div>
          </div>
        </div>
        <p>Guardian beneath Karamja Volcano. Master Protection Prayers to claim the legendary Fire Cape!</p>
      </a>
      <a class="wiki-card wiki-card-link" href="#npcs/general_graardor">
        <div class="wiki-boss-card-head">
          <img class="wiki-npc-thumb lg boss" src="/assets/wiki/npcs/general_graardor.webp" alt="General Graardor" width="64" height="64" loading="lazy" />
          <div>
            <h3>General Graardor (Lv 624)</h3>
            <div class="wiki-boss-loot">${spriteHtml('bandos_chestplate')}<span>God Wars Dungeon</span></div>
          </div>
        </div>
        <p>Commander of the Bandos Stronghold in the frozen canyon. Drops Bandos Chestplate, Tassets &amp; Godsword Hilts.</p>
      </a>
      <a class="wiki-card wiki-card-link" href="#npcs/king_black_dragon">
        <div class="wiki-boss-card-head">
          <img class="wiki-npc-thumb lg boss" src="/assets/wiki/npcs/king_black_dragon.webp" alt="King Black Dragon" width="64" height="64" loading="lazy" />
          <div>
            <h3>King Black Dragon (Lv 276)</h3>
            <div class="wiki-boss-loot">${spriteHtml('dragon_pickaxe')}<span>Safe Lava Maze Lair</span></div>
          </div>
        </div>
        <p>Reached via the deep Wilderness Lava Maze lever (safe arena inside!). Drops Dragon Pickaxe, Draconic Visage &amp; Dragon Bones.</p>
      </a>
    </div>

    <div class="wiki-section-head-row">
      <h2 class="wiki-section-title">Explore Gielinor’s Overworld Regions</h2>
      <a class="wiki-section-more" href="#guides/travel">View all 14 Regions ${renderUiIcon('chevronRight', 14)}</a>
    </div>
    <div class="wiki-card-grid">
      ${featuredRegions.map(renderRegionCard).join('')}
    </div>
  `;
}

export function renderGuidePage(slug: string, spriteHtml: (itemId: string) => string): string {
  if (slug === 'getting-started') {
    const starterRegions = OVERWORLD_REGIONS.filter((r) =>
      ['tutorial_island', 'lumbridge', 'grand_exchange', 'zanaris'].includes(r.id)
    );
    return `
      <div class="wiki-breadcrumb"><a href="#home">Wiki</a> <span>/</span> <span>Guides</span> <span>/</span> <span>Getting Started</span></div>
      <div class="wiki-page-header">
        <h1>Getting Started in Open OldRune</h1>
        <p>From your very first login on Tutorial Island to mastering Lumbridge, banking, quests, and the Grand Exchange.</p>
      </div>
      <div class="wiki-prose">
        <h2>1. Creating Your Account</h2>
        <p>
          Head to <a href="/play"><strong>Play Open OldRune (/play)</strong></a> and click <strong>Create Account</strong>.
          Choose a unique username, a strong password, and optionally enter an <strong>email address</strong> so you can
          recover your password later via email reset.
        </p>
        <div class="wiki-callout">
          <strong>Tutorial Island vs. Skip Tutorial:</strong> New players are encouraged to experience the full 9-stage
          Tutorial Island (woodcutting, cooking, mining, smithing, melee/ranged combat, banking, prayer, and magic).
          Returning veterans can check <strong>Skip Tutorial Island</strong> during registration — or click
          <strong>Skip Tutorial</strong> inside Settings at any time — to teleport directly to Lumbridge Courtyard with
          a full starter kit!
        </div>

        <h2>2. Your First 15 Minutes in Lumbridge</h2>
        <ol>
          <li><strong>Lumbridge Castle Bank (Top Floor — Plane 2):</strong> Climb either spiral staircase twice to reach the 3 rooftop Bankers (400 bank slots, 8 tabs, search, placeholders, and Bank Notes!).</li>
          <li><strong>Free Starter Gear from Tutors:</strong> Speak to <strong>Harlan</strong> (Melee), <strong>Nemarti</strong> (Ranged), and <strong>Mikasi</strong> (Magic) just north of Lumbridge Castle for free starter sword/shield, training bow/arrows, and 30 Air &amp; Mind runes.</li>
          <li><strong>Early Quests for Fast XP:</strong> Complete <a href="#quests/cooks_assistant">Cook's Assistant</a> (300 Cooking XP), <a href="#quests/sheep_shearer">Sheep Shearer</a> (150 Crafting XP), <a href="#quests/restless_ghost">The Restless Ghost</a> (1,125 Prayer XP), and <a href="#quests/x_marks_the_spot">X Marks the Spot</a> (300 XP Antique Lamp in any skill!).</li>
          <li><strong>Stronghold of Security (10,000 Free GP + Boots!):</strong> Travel north-west to Barbarian Village and clear all 4 themed Stronghold floors to collect <strong>10,000 coins</strong>, 4 emotes, and your choice of <strong>Fancy Boots</strong> or <strong>Fighting Boots</strong>!</li>
          <li><strong>Visit the Grand Exchange (NW Varrock):</strong> Trade items with other players seamlessly across 6 Grand Exchange offer slots, even while offline!</li>
        </ol>

        <h2>3. Key Starter &amp; Milestone Regions</h2>
        <div class="wiki-card-grid wiki-guide-gallery">
          ${starterRegions.map(renderRegionCard).join('')}
        </div>

        <h2>4. Banking, Bank Notes &amp; Player Trading</h2>
        <ul>
          <li><strong>Bank Booths &amp; Bank Chests:</strong> Click any Bank Booth, Bank Chest (such as Lumbridge Cellar's Culinaromancer Chest or Mage Bank), or Banker NPC to open your 400-slot bank.</li>
          <li><strong>Un-Noting Items:</strong> Withdraw tradeable items as stackable <em>Bank Notes</em> for easy transport, then use any Bank Note directly on a Banker, Bank Booth, or Bank Chest to exchange it back into physical items.</li>
          <li><strong>Safe 2-Screen Player Trading:</strong> Right-click another player and choose <strong>Trade</strong>. Both players verify offers on Screen 1, get a flashing warning if anything changes, and confirm a complete value ledger on Screen 2.</li>
        </ul>

        <h2>5. Iconic Progression Milestones</h2>
        <div class="wiki-card-grid">
          <div class="wiki-card">
            <div class="cell-item">${spriteHtml('rune_platebody')}<h3>Dragon Slayer I (32 QP)</h3></div>
            <p>Defeat Elvarg beneath Crandor Island to unlock Rune Platebody and Green Dragonhide Body.</p>
          </div>
          <div class="wiki-card">
            <div class="cell-item">${spriteHtml('dramen_staff')}<h3>Lost City &amp; Zanaris</h3></div>
            <p>Craft a Dramen Staff to enter Zanaris Fairy City and buy Dragon Longswords &amp; Dragon Daggers.</p>
          </div>
          <div class="wiki-card">
            <div class="cell-item">${spriteHtml('dragon_defender')}<h3>Warriors' Guild P2</h3></div>
            <p>Fight Cyclopes on Floor 2 for Bronze through Dragon Defenders guided by Kamfreena.</p>
          </div>
        </div>
      </div>
    `;
  }

  if (slug === 'controls') {
    return `
      <div class="wiki-breadcrumb"><a href="#home">Wiki</a> <span>/</span> <span>Guides</span> <span>/</span> <span>Controls &amp; Home Teleport</span></div>
      <div class="wiki-page-header">
        <h1>Controls, Camera &amp; Home Teleport (H)</h1>
        <p>Complete Desktop &amp; Mobile control guide, hotkeys, authentic 16-tick Home Teleport ritual, and classic chat effects.</p>
      </div>
      <div class="wiki-prose">
        <h2>Desktop Controls &amp; Hotkeys</h2>
        <div class="wiki-table-wrap">
          <table class="wiki-table">
            <thead>
              <tr><th>Input</th><th>Action</th></tr>
            </thead>
            <tbody>
              <tr><td><span class="wiki-kbd">Left-Click</span></td><td>Walk to tile, attack enemy, talk to NPC, or perform default object/item action.</td></tr>
              <tr><td><span class="wiki-kbd">Right-Click</span></td><td>Open classic context menu (Walk here, Examine, Pickpocket, Trade, Follow, etc.).</td></tr>
              <tr><td><span class="wiki-kbd">Middle-Drag</span> / <span class="wiki-kbd">Arrow Keys</span></td><td>Orbit 3D camera smoothly (yaw &amp; pitch 18°–78°).</td></tr>
              <tr><td><span class="wiki-kbd">Mouse Wheel</span></td><td>Zoom camera smoothly from close-up (5.5m) out to panoramic HDOS long-vista (58m).</td></tr>
              <tr><td><span class="wiki-kbd">H</span></td><td>Cast <strong>Lumbridge Home Teleport</strong> (free 16-tick / 9.6-second ritual!).</td></tr>
              <tr><td><span class="wiki-kbd">Shift + Click</span> (Inventory)</td><td>Quick-drop item directly to the ground.</td></tr>
              <tr><td><span class="wiki-kbd">Ctrl + Click</span> (Ground)</td><td>Run immediately for that single movement click (even if Run is toggled off).</td></tr>
              <tr><td><span class="wiki-kbd">F1</span> – <span class="wiki-kbd">F6</span></td><td>Quick-switch Combat, Skills, Quests, Inventory, Equipment, Prayer &amp; Magic stone tabs.</td></tr>
              <tr><td><span class="wiki-kbd">Space</span> / <span class="wiki-kbd">1</span>–<span class="wiki-kbd">4</span></td><td>Advance NPC quest dialogue and pick numbered dialogue options effortlessly.</td></tr>
              <tr><td><span class="wiki-kbd">Esc</span></td><td>Close active modals (Bank, Shop, Grand Exchange, World Map, Settings).</td></tr>
            </tbody>
          </table>
        </div>

        <h2>Mobile &amp; Touch Controls</h2>
        <ul>
          <li><strong>Auto-Detected or Manual Toggle:</strong> Open OldRune adapts automatically on phones/tablets, and you can switch cleanly between <strong>Desktop</strong> and <strong>Mobile</strong> layouts anytime in <strong>Settings</strong>.</li>
          <li><strong>Tap</strong> to walk/interact, <strong>Long-Press</strong> to open the right-click context menu, <strong>1-Finger Drag on open sky/water</strong> or <strong>2-Finger Drag</strong> to rotate camera, and <strong>Pinch</strong> to zoom.</li>
          <li><strong>Tap-to-Drop Toggle:</strong> Toggle the dedicated Tap-to-Drop stone button on Mobile for fast woodcutting, mining, and fishing drops (automatically safeguarded while Bank/Shop/Trade is open).</li>
        </ul>

        <h2>Authentic 16-Tick (9.6s) Home Teleport Ritual (<span class="wiki-kbd">H</span>)</h2>
        <p>
          In classic 2007 fantasy MMORPG fashion, pressing <span class="wiki-kbd">H</span> (or clicking
          <strong>Lumbridge Home Teleport</strong> in your Spellbook) channels a free, dramatic
          <strong>3-phase, 16-tick (9.6-second) arcane ritual</strong> with zero rune cost:
        </p>
        <div class="wiki-card-grid">
          <div class="wiki-card">
            <span class="wiki-badge violet">Phase 1 · Ticks 0–4 (0.0s – 3.0s)</span>
            <h3>Draw the Rune Circle</h3>
            <p>Your character kneels and sweeps a luminous violet-white magical circle onto the ground around their feet.</p>
          </div>
          <div class="wiki-card">
            <span class="wiki-badge sky">Phase 2 · Ticks 5–11 (3.0s – 7.2s)</span>
            <h3>Read the Arcane Spellbook</h3>
            <p>A glowing mystical spellbook hovers in front of your hands while violet arcane sparks rise from the pulsing rune circle.</p>
          </div>
          <div class="wiki-card">
            <span class="wiki-badge gold">Phase 3 · Ticks 12–16 (7.2s – 9.6s)</span>
            <h3>Ascension Beam to Lumbridge</h3>
            <p>The tome dissolves as you rise smoothly into a blazing vertical ascension beam and materialize safely in Lumbridge Courtyard!</p>
          </div>
        </div>
        <div class="wiki-callout">
          <strong>Interrupt &amp; Wilderness Rules:</strong> Walking, clicking an object, or taking combat damage immediately
          cancels the Home Teleport ritual and clears the rune circle. Home Teleport cannot be cast above Level 20 Wilderness
          or while affected by <strong>Tele Block</strong>.
        </div>

        <h2>Classic Open OldRune Chat Color &amp; Motion Effects</h2>
        <p>Prefix any public chat message with classic color and animation tags (combinable like <code>glow1:wave:Selling lobsters 200gp!</code>):</p>
        <ul>
          <li><strong>Colors:</strong> <code>yellow:</code>, <code>red:</code>, <code>green:</code>, <code>cyan:</code>, <code>purple:</code>, <code>white:</code>, <code>flash1:</code>, <code>flash2:</code>, <code>flash3:</code>, <code>glow1:</code>, <code>glow2:</code>, <code>glow3:</code></li>
          <li><strong>Motion:</strong> <code>wave:</code>, <code>wave2:</code>, <code>shake:</code>, <code>scroll:</code>, <code>slide:</code></li>
        </ul>
      </div>
    `;
  }

  if (slug === 'security') {
    return `
      <div class="wiki-breadcrumb"><a href="#home">Wiki</a> <span>/</span> <span>Guides</span> <span>/</span> <span>Account Security &amp; 2FA</span></div>
      <div class="wiki-page-header">
        <h1>Account Security, Email Recovery &amp; 2FA</h1>
        <p>Protect your Open OldRune character with email recovery, strong passwords, and RFC 6238 Authenticator Two-Factor Authentication.</p>
      </div>
      <div class="wiki-prose">
        <h2>1. Binding &amp; Updating Your Email Address</h2>
        <p>
          You can add an email address when registering on <a href="/play">oldrune.cc/play</a>, or bind/update it at any time
          in-game by opening <strong>Settings → Account Security</strong>. Your email address is never shown publicly to other
          players and is used exclusively for password recovery.
        </p>

        <h2>2. Resetting a Forgotten Password (SMTP Email Recovery)</h2>
        <ol>
          <li>On the login screen, click <strong>Forgot password?</strong> and enter your registered username or email address.</li>
          <li>Open OldRune sends a time-limited <strong>6-digit recovery code</strong> and direct reset link (<code>/play?reset_token=...</code>) to your email.</li>
          <li>Enter the code (or follow the link) and choose a new password. All reset tokens expire automatically and can only be used once.</li>
        </ol>

        <h2>3. Changing Your Password In-Game</h2>
        <p>
          Open <strong>Settings → Account Security → Change Password</strong>, verify your current password, and enter your
          new password twice. Password hashes use strong cryptographic salting on the server.
        </p>

        <h2>4. Enabling RFC 6238 TOTP Two-Factor Authentication (2FA)</h2>
        <p>
          Open OldRune supports standard <strong>TOTP (Time-Based One-Time Password, RFC 6238)</strong> compatible with
          <strong>Google Authenticator</strong>, <strong>Authy</strong>, <strong>1Password</strong>, <strong>Bitwarden</strong>,
          and <strong>Apple Passwords</strong>:
        </p>
        <ol>
          <li>In-game, open <strong>Settings → Account Security → Two-Factor Authentication</strong> and click <strong>Enable 2FA</strong>.</li>
          <li>Scan the on-screen <strong>QR Code</strong> with your authenticator app (or copy the manual Base32 secret key).</li>
          <li>Enter the 6-digit code shown in your app to confirm setup.</li>
          <li><strong>Save your 8 One-Time Backup Recovery Codes!</strong> Copy and store them safely offline — each backup code can unlock your account once if you lose your phone.</li>
        </ol>
        <div class="wiki-callout">
          <strong>Stronghold of Security Wisdom:</strong> Never share your password or 2FA codes with anyone — including players
          claiming to be staff or offering "free trimming" or "doubling gold." Every trade in Open OldRune uses a protected
          2-screen verification window so you can always inspect the exact items before accepting.
        </div>
      </div>
    `;
  }

  // Default: travel & regions guide
  return `
    <div class="wiki-breadcrumb"><a href="#home">Wiki</a> <span>/</span> <span>Guides</span> <span>/</span> <span>World Regions &amp; Travel</span></div>
    <div class="wiki-page-header">
      <h1>World Regions, Fast Travel &amp; Wilderness Rules</h1>
      <p>Navigate the full 1024×1024 3D HDOS continent of Gielinor across 14 iconic overworld regions, rivers, obelisks, and all 35 underground realms.</p>
    </div>

    <h2 class="wiki-section-title">Overworld Regions Atlas (14 Realms)</h2>
    <div class="wiki-card-grid" style="margin-bottom:28px;">
      ${OVERWORLD_REGIONS.map(renderRegionCard).join('')}
    </div>

    <div class="wiki-prose">
      <h2>Fast Travel Networks</h2>
      <div class="wiki-table-wrap">
        <table class="wiki-table">
          <thead>
            <tr><th>Transport Method</th><th>Requirements</th><th>Destinations</th></tr>
          </thead>
          <tbody>
            <tr><td><strong>Home Teleport (<span class="wiki-kbd">H</span>)</strong></td><td>Level 1 Magic (Free)</td><td>Lumbridge Courtyard (16-tick 3-phase ritual)</td></tr>
            <tr><td><strong>Standard Teleports</strong></td><td>Magic 25 / 31 / 37 + Law Runes</td><td>Varrock Square (25), Lumbridge (31), Falador (37)</td></tr>
            <tr><td><strong>Diango's Chronicle</strong></td><td>Buy from Diango (Draynor Market)</td><td>South of Champions' Guild (chargeable w/ Teleport Cards)</td></tr>
            <tr><td><strong>Skull Sceptre</strong></td><td>Assemble 4 Stronghold of Security drops</td><td>Instant teleport to Barbarian Village</td></tr>
            <tr><td><strong>River Lum Canoes</strong></td><td>Woodcutting 12 / 27 / 42 / 57 + Axe</td><td>Lumbridge, Champions' Guild, Barbarian Village, Edgeville, Wilderness Pond</td></tr>
            <tr><td><strong>Port Sarim Charter Ships</strong></td><td>30 gp (Karamja) / Free (Corsair)</td><td>Musa Point (Karamja), Corsair Cove, Crandor Island (Dragon Slayer I)</td></tr>
            <tr><td><strong>Fairy Ring &amp; Dramen Staff</strong></td><td>Lost City Quest</td><td>Lumbridge Swamp Shed and Zanaris Fairy City (two-way)</td></tr>
            <tr><td><strong>Wilderness Obelisks (6 Sites)</strong></td><td>Activate any Obelisk Pillar (no Teleblock)</td><td>Random teleport between Level 13, 27W, 27E, 35, 44 &amp; 50 Wilderness</td></tr>
            <tr><td><strong>Wilderness Levers</strong></td><td>Pull Lever at Lava Maze / Mage Arena</td><td>Safe King Black Dragon Lair &amp; Safe Mage Bank Cavern</td></tr>
          </tbody>
        </table>
      </div>

      <h2>Wilderness PvP, Skulling &amp; Safe Sanctuaries</h2>
      <ul>
        <li><strong>Wilderness Ditch (North of Edgeville &amp; Varrock):</strong> Leap across the ditch to enter PvP territory ranging from <strong>Level 1</strong> at the ditch up to <strong>Level 56</strong> at Rogues' Castle and the Mage Arena.</li>
        <li><strong>Combat Level Bracket:</strong> You may only attack players whose combat level is within <code>± Wilderness Level</code> of yours.</li>
        <li><strong>20-Minute PK Skull:</strong> Attacking an unskulled player applies a 20-minute PK Skull. Unskulled players keep their <strong>3 most valuable items</strong> on death (+1 with <a href="#prayers">Protect Item</a>); skulled players keep <strong>0 items</strong> (+1 with Protect Item).</li>
        <li><strong>Tele Block &amp; Level 20 Limit:</strong> Standard city teleports stop working past Level 20 Wilderness, and <a href="#spells">Tele Block</a> (Level 85 Magic) prevents teleports and Obelisk activation for 5 minutes (2m 30s with Protect from Magic).</li>
        <li><strong>100% Safe Deep-Wilderness Realms:</strong> Pulling the lever into <a href="#dungeons/mage_bank_cavern">Mage Bank Cavern</a> or <a href="#dungeons/kbd_lair">King Black Dragon Lair</a> brings you into a safe non-PvP underground sanctuary (<code>Wilderness Level 0</code>).</li>
      </ul>
    </div>
  `;
}
