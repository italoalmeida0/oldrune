/* ==========================================================================
   Open OldRune — 100% Handcrafted Custom Fantasy SVG Icon Library
   Zero Unicode emojis. Crisp 24x24 viewBox, multi-tone layered solid fills
   (zero duplicate gradient ID collisions across repeated inline renders).
   ========================================================================== */

export type SkillIconId =
  | 'overall'
  | 'attack'
  | 'defence'
  | 'strength'
  | 'hitpoints'
  | 'ranged'
  | 'prayer'
  | 'magic'
  | 'cooking'
  | 'woodcutting'
  | 'fletching'
  | 'fishing'
  | 'firemaking'
  | 'crafting'
  | 'smithing'
  | 'mining'
  | 'herblore'
  | 'agility'
  | 'thieving'
  | 'slayer'
  | 'runecrafting'
  | 'farming'
  | 'construction'
  | 'hunter';

export type UiIconName =
  | 'crest'
  | 'swords'
  | 'book'
  | 'keyboard'
  | 'shieldLock'
  | 'compass'
  | 'castle'
  | 'dragon'
  | 'scroll'
  | 'pickaxe'
  | 'coins'
  | 'sparkles'
  | 'prayerChalice'
  | 'dungeonArch'
  | 'globe'
  | 'github'
  | 'search'
  | 'menu'
  | 'warning'
  | 'chevronRight'
  | 'diamond'
  | 'crown'
  | 'play'
  | 'trophy'
  | 'scales'
  | 'spellCombat'
  | 'spellTeleport'
  | 'spellAlchemy'
  | 'spellEnchant'
  | 'spellCurse'
  | 'spellUtility'
  | 'prayerOverhead'
  | 'prayerMelee'
  | 'prayerRanged'
  | 'prayerMagic'
  | 'prayerDef'
  | 'prayerUtil'
  | 'gravestone'
  | 'reaper';

const SKILL_BODIES: Record<SkillIconId, string> = {
  overall:
    '<path d="M4 19h16v2.2H4z" fill="#9c6a1b"/>' +
    '<rect x="5" y="12.5" width="3.6" height="6.5" rx="0.8" fill="#c99032"/>' +
    '<rect x="10.2" y="8.2" width="3.6" height="10.8" rx="0.8" fill="#f3cb6c"/>' +
    '<rect x="15.4" y="10.8" width="3.6" height="8.2" rx="0.8" fill="#dca340"/>' +
    '<path d="M12 2l1.2 2.6L16 5.2l-2.1 1.7.6 2.6L12 8.1 9.5 9.5l.6-2.6L8 5.2l2.8-.6z" fill="#fff0b5"/>',

  attack:
    '<path d="M19.8 3.2L15.4 4l-7.2 7.2 3.6 3.6L19 7.6l.8-4.4z" fill="#d9e3f0"/>' +
    '<path d="M19.8 3.2L10.3 12.7l1.5 1.5L19 7.6l.8-4.4z" fill="#9fb0c7"/>' +
    '<path d="M6.4 10.6l7 7-1.5 1.5-2.2-2.2-2.8 2.8-2.2-2.2 2.8-2.8-2.6-2.6z" fill="#d6a03e"/>' +
    '<circle cx="4.8" cy="19.2" r="1.7" fill="#dc4a4a" stroke="#7d4f12" stroke-width="0.8"/>',

  defence:
    '<path d="M12 2.5L4.5 5.4v6.2c0 4.9 3.2 8.7 7.5 10 4.3-1.3 7.5-5.1 7.5-10V5.4L12 2.5z" fill="#3a86cf" stroke="#cfd8e6" stroke-width="1.5"/>' +
    '<path d="M12 3.2v17.6c3.8-1.2 6.6-4.6 6.6-9.1V6L12 3.2z" fill="#235b96" fill-opacity="0.72"/>' +
    '<path d="M12 7l2.5 4.2L12 15.4 9.5 11.2 12 7z" fill="#f5d57a"/>',

  strength:
    '<path d="M7.5 11.2V7.8a1.4 1.4 0 0 1 2.8 0v2.2h.4V6.6a1.4 1.4 0 0 1 2.8 0v3.4h.4V7.3a1.4 1.4 0 0 1 2.8 0v3.2h.4V9a1.3 1.3 0 0 1 2.5.4v4.4c0 3.7-2.6 6.7-6.4 6.7h-1.8c-3.2 0-5.8-2.4-6-5.6l-.3-3.1a1.5 1.5 0 0 1 2.4-1.3z" fill="#d96348" stroke="#6b2316" stroke-width="1"/>' +
    '<path d="M8.4 13.5h8.2" stroke="#f6c782" stroke-width="1.4" stroke-linecap="round"/>' +
    '<path d="M4 5.5l1.8 1.2M19.8 4.8l-1.7 1.3M12 2.2v1.9" stroke="#f5d678" stroke-width="1.5" stroke-linecap="round"/>',

  hitpoints:
    '<path d="M12 20.6C7.2 17 3.2 13.4 3.2 8.9 3.2 5.9 5.5 3.6 8.3 3.6c1.7 0 3.1.9 3.7 2.2.6-1.3 2-2.2 3.7-2.2 2.8 0 5.1 2.3 5.1 5.3 0 4.5-4 8.1-8.8 11.7z" fill="#de3342" stroke="#7d141e" stroke-width="1"/>' +
    '<path d="M12 6.1v13.8c4.4-3.3 8.1-6.7 8.1-10.9 0-2.6-2-4.6-4.4-4.6-1.6 0-3 .9-3.7 1.7z" fill="#a81d2b" fill-opacity="0.55"/>' +
    '<path d="M6.4 8.6c0-1.6 1.1-2.8 2.5-3" stroke="#ff9aa2" stroke-width="1.5" stroke-linecap="round" fill="none"/>',

  ranged:
    '<path d="M6.2 4.2C11.8 6.4 15.6 10.2 17.8 17.8" stroke="#c88d48" stroke-width="2.4" stroke-linecap="round" fill="none"/>' +
    '<path d="M6.2 4.2l11.6 13.6" stroke="#d5dce8" stroke-width="1" stroke-dasharray="1.5 1"/>' +
    '<path d="M5 19L18.5 5.5" stroke="#b37c3e" stroke-width="1.8" stroke-linecap="round"/>' +
    '<path d="M19.6 4.4l-4.2.9 3.3 3.3.9-4.2z" fill="#dce6f2"/>' +
    '<path d="M4.2 17.4l2.4.3-.3 2.4-2.1-2.7z" fill="#5bd46e"/>',

  prayer:
    '<path d="M12 2.2l2.1 6.2 6.4 1-5 4 1.5 6.4L12 16.5l-5 3.3 1.5-6.4-5-4 6.4-1L12 2.2z" fill="#f7d56b" stroke="#996818" stroke-width="0.9"/>' +
    '<path d="M12 6l1.2 3.6 3.7.6-2.9 2.3.8 3.7L12 14.3l-2.8 1.9.8-3.7-2.9-2.3 3.7-.6L12 6z" fill="#fff5cc"/>' +
    '<circle cx="12" cy="11.8" r="1.9" fill="#63d8ff"/>',

  magic:
    '<path d="M12.6 3.2L7 15.8h10.8L12.6 3.2z" fill="#3b5bd1" stroke="#1e2f7a" stroke-width="1"/>' +
    '<ellipse cx="12" cy="17.2" rx="9" ry="2.8" fill="#2c44a6" stroke="#1a2869" stroke-width="1"/>' +
    '<path d="M7.6 14.5c2.9.8 5.9.8 9.2 0l.4 1.6c-3.4.9-6.6.9-10 0l.4-1.6z" fill="#e5b344"/>' +
    '<path d="M12.4 7.8l.7 1.6 1.7.2-1.3 1.1.4 1.6-1.5-.9-1.5.9.4-1.6-1.3-1.1 1.7-.2z" fill="#ffe999"/>',

  cooking:
    '<path d="M5 11.2h14v2.6a6.8 6.8 0 0 1-6.8 6.8h-.4A6.8 6.8 0 0 1 5 13.8v-2.6z" fill="#555e6e" stroke="#2d333d" stroke-width="1"/>' +
    '<rect x="3.5" y="10" width="17" height="2.4" rx="1.2" fill="#8b95a6"/>' +
    '<path d="M7.2 10c1.2-1.6 3.2-2.2 4.8-2.2s3.6.6 4.8 2.2H7.2z" fill="#e39d42"/>' +
    '<path d="M9 7.2c-.5-1 .5-1.9 0-2.9M12.2 6.8c-.5-1 .5-1.9 0-2.9M15.2 7.2c-.5-1 .5-1.9 0-2.9" stroke="#e6dcc8" stroke-width="1.3" stroke-linecap="round" fill="none"/>',

  woodcutting:
    '<path d="M16.5 4.2l3.8 5.8h-2l2.4 4.2h-2.2l1.8 3.2H13l1.8-3.2h-2.1l2.3-4.2h-1.8l3.3-5.8z" fill="#46b560" stroke="#226332" stroke-width="0.9"/>' +
    '<rect x="15.7" y="17.2" width="1.8" height="3.6" fill="#8c5828"/>' +
    '<path d="M5.2 19.6l6.8-12" stroke="#b87e3e" stroke-width="2.2" stroke-linecap="round"/>' +
    '<path d="M8.8 5.8c2.6-.7 4.4.4 4.9 2.3l-2.6 2.8-3.3-2.6 1-2.5z" fill="#d5dfec" stroke="#6b778a" stroke-width="0.9"/>',

  fletching:
    '<path d="M4.8 19.2L18.4 5.6" stroke="#c28a48" stroke-width="2.2" stroke-linecap="round"/>' +
    '<path d="M20 4l-5.2 1.2 4 4L20 4z" fill="#dbe5f2" stroke="#6f7d91" stroke-width="0.8"/>' +
    '<path d="M5.5 15.2l3.3 3.3-1.9 1.9-3.3-3.3 1.9-1.9z" fill="#e05248"/>' +
    '<path d="M8.1 12.6l3.3 3.3-1.4 1.4-3.3-3.3 1.4-1.4z" fill="#f5cc66"/>',

  fishing:
    '<path d="M4.2 13.2c2.2-3.8 6.4-5.4 11.4-4.2 1.8.4 3.4 1.4 4.4 2.8-1 1.4-2.6 2.4-4.4 2.8-5 1.2-9.2-.4-11.4-1.4z" fill="#53b3f0" stroke="#1e5f8f" stroke-width="1"/>' +
    '<path d="M5.6 12.2l-3.1-2.6v5.2l3.1-2.6z" fill="#3289c9"/>' +
    '<circle cx="16.5" cy="11.2" r="1.1" fill="#0f1724"/>' +
    '<path d="M3.5 18.2c2-1.2 4-1.2 6 0s4 1.2 6 0 4-1.2 5 0" stroke="#9ad8ff" stroke-width="1.5" stroke-linecap="round" fill="none"/>',

  firemaking:
    '<path d="M12.3 2.6c2.6 2.8 5.9 5.5 5.9 9.5a6.2 6.2 0 1 1-12.4 0c0-2.6 1.5-5 3.1-6.5.2 1.6 1 2.7 1.9 3.1-.4-2.3.2-4.5 1.5-6.1z" fill="#f05a28"/>' +
    '<path d="M12.2 8.2c1.7 1.8 3.4 3.4 3.4 5.6a3.6 3.6 0 1 1-7.2 0c0-1.4.8-2.8 1.9-3.8.2 1 .7 1.6 1.2 1.9-.2-1.4 0-2.6.7-3.7z" fill="#ffbe3b"/>' +
    '<path d="M5.2 19.6l13.6-2.4M5.2 17.2l13.6 2.4" stroke="#8f5725" stroke-width="2.2" stroke-linecap="round"/>',

  crafting:
    '<path d="M12 3.4l6.2 5.2-6.2 11.4L5.8 8.6 12 3.4z" fill="#4bc4ff" stroke="#1d6fa3" stroke-width="1"/>' +
    '<path d="M5.8 8.6h12.4L12 20 5.8 8.6z" fill="#2a8fd1" fill-opacity="0.65"/>' +
    '<path d="M12 3.4l2.8 5.2L12 20 9.2 8.6 12 3.4z" fill="#a8e6ff" fill-opacity="0.55"/>' +
    '<path d="M3.6 17.6l5-5" stroke="#e3b659" stroke-width="1.8" stroke-linecap="round"/>',

  smithing:
    '<path d="M4 11h14.5c-.2 2.4-2 4.1-4.5 4.4V18h3v2.5H7V18h3v-2.6c-2.6-.3-4.7-1.6-6-4.4z" fill="#7c8799" stroke="#363d4a" stroke-width="1"/>' +
    '<path d="M18.5 11h2.7c-.2 1.7-1.3 2.8-2.9 3.1l.2-3.1z" fill="#5e6878"/>' +
    '<path d="M9.6 5.2l4.8-2.2 1.5 3.1-4.8 2.2-1.5-3.1z" fill="#c9d3e3"/>' +
    '<path d="M13.2 6.8l3.5 2.7" stroke="#b57c3e" stroke-width="1.9" stroke-linecap="round"/>' +
    '<circle cx="8" cy="8.5" r="1" fill="#ffbe44"/><circle cx="6.2" cy="7" r="0.8" fill="#ffe28a"/>',

  mining:
    '<path d="M5.2 18.8l11.2-11.2" stroke="#b87d3e" stroke-width="2.3" stroke-linecap="round"/>' +
    '<path d="M7.5 4.8c4.4-.8 8.4.8 11.4 4.2l1.4 3.4-3-1.4c-2.4-2.4-5.2-3.6-8.6-3.4l-1.2-2.8z" fill="#cfd9e8" stroke="#626f82" stroke-width="0.9"/>' +
    '<path d="M14.5 16l3.2-1.6 2.8 2.2-1.4 3.2-3.8-.4-.8-3.4z" fill="#59c9f7" stroke="#22688c" stroke-width="0.9"/>',

  herblore:
    '<path d="M9.5 4.2h5v2.2l-.9.8v2.6l3.4 6.2a2.8 2.8 0 0 1-2.5 4.2H9.5A2.8 2.8 0 0 1 7 16l3.4-6.2V7.2l-.9-.8V4.2z" fill="#354054" stroke="#b5c3d6" stroke-width="1.1"/>' +
    '<path d="M7.8 15.8h8.4l1 1.6a1.9 1.9 0 0 1-1.6 2.8H8.4a1.9 1.9 0 0 1-1.6-2.8l1-1.6z" fill="#4ce088"/>' +
    '<path d="M13 8.8c1.6-3.1 4.6-4.2 7-3.4-.5 2.7-2.4 4.7-5.5 4.8" fill="#52c962" stroke="#1f6b2c" stroke-width="0.8"/>',

  agility:
    '<path d="M14.2 5.4a2 2 0 1 1 4 0 2 2 0 0 1-4 0z" fill="#f5d57a"/>' +
    '<path d="M10.2 10.2l3.8-1.8 3.2 2.2 2.4-.8" stroke="#f5d57a" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>' +
    '<path d="M14 8.6l-1.8 4.4 3.4 2.4-1.2 4.4M12.2 13l-4.2 2.6-2.8-.6" stroke="#76d6ff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>' +
    '<path d="M3.5 9h3.8M2.8 12.2h3.2" stroke="#e5b852" stroke-width="1.4" stroke-linecap="round"/>',

  thieving:
    '<path d="M3.2 10.6c2.6-2.8 5.6-3.4 8.8-1.6 3.2-1.8 6.2-1.2 8.8 1.6-.6 4.4-3.4 6.8-6.4 6.2-1.2-.2-2-.9-2.4-1.7-.4.8-1.2 1.5-2.4 1.7-3 .6-5.8-1.8-6.4-6.2z" fill="#7c56d9" stroke="#361f73" stroke-width="1.1"/>' +
    '<ellipse cx="8.3" cy="12" rx="2.1" ry="1.3" fill="#121420"/>' +
    '<ellipse cx="15.7" cy="12" rx="2.1" ry="1.3" fill="#121420"/>' +
    '<path d="M11 6.5l1-2 1 2" stroke="#f5d57a" stroke-width="1.4" stroke-linecap="round" fill="none"/>',

  slayer:
    '<path d="M4.2 19.8L19.8 4.2" stroke="#d8e3f0" stroke-width="2.1" stroke-linecap="round"/>' +
    '<path d="M17.2 4.2h2.6v2.6" stroke="#d94545" stroke-width="1.6" stroke-linecap="round" fill="none"/>' +
    '<path d="M12 5.2c3.7 0 6.4 2.6 6.4 6 0 2.1-1 3.9-2.5 4.9V18H8.1v-1.9C6.6 15.1 5.6 13.3 5.6 11.2c0-3.4 2.7-6 6.4-6z" fill="#e6dfd0" stroke="#6b6456" stroke-width="1"/>' +
    '<circle cx="9.8" cy="11.4" r="1.4" fill="#181512"/><circle cx="14.2" cy="11.4" r="1.4" fill="#181512"/>' +
    '<path d="M10.4 16.2v1.8M12 16.2v1.8M13.6 16.2v1.8" stroke="#6b6456" stroke-width="1"/>',

  runecrafting:
    '<path d="M7.2 3.4h9.6l3.2 4.4-1.8 11.4-6.2 1.8-6.2-1.8L4 7.8l3.2-4.4z" fill="#9ea8b8" stroke="#4f5866" stroke-width="1.1"/>' +
    '<path d="M8 5l8 0 2 3-1.4 9.5-4.6 1.3-4.6-1.3L6 8l2-3z" fill="#778294" fill-opacity="0.6"/>' +
    '<path d="M12 6.8l3.6 5.2-3.6 5.2-3.6-5.2L12 6.8z" fill="#9e7bff" stroke="#d2f2ff" stroke-width="1"/>',

  farming:
    '<path d="M12 20V8.5" stroke="#57b85e" stroke-width="2" stroke-linecap="round"/>' +
    '<path d="M12 14.5c-3.2-.2-5.4-2.2-5.8-5.2 3 .2 5.2 2 5.8 5.2z" fill="#68d16f"/>' +
    '<path d="M12 12.2c3.2-.2 5.4-2.2 5.8-5.2-3 .2-5.2 2-5.8 5.2z" fill="#4eb557"/>' +
    '<path d="M12 4l2.2 3.8H9.8L12 4z" fill="#f3cb64"/>' +
    '<path d="M5.5 20h13" stroke="#996832" stroke-width="2" stroke-linecap="round"/>',

  construction:
    '<path d="M4.2 15.8L15.6 4.4l4 4L8.2 19.8H4.2v-4z" fill="#d3dce8" stroke="#667285" stroke-width="1"/>' +
    '<path d="M13.8 6.2l4 4" stroke="#c88d48" stroke-width="2.6"/>' +
    '<path d="M7.5 18.8l1.2-1.2 1.2 1.2 1.2-1.2 1.2 1.2" stroke="#47505e" stroke-width="1.1" fill="none"/>',

  hunter:
    '<ellipse cx="12" cy="15.2" rx="4.2" ry="3.4" fill="#c99352" stroke="#6b451a" stroke-width="1"/>' +
    '<circle cx="7.4" cy="10.2" r="1.7" fill="#c99352" stroke="#6b451a" stroke-width="0.9"/>' +
    '<circle cx="10.6" cy="7.8" r="1.7" fill="#c99352" stroke="#6b451a" stroke-width="0.9"/>' +
    '<circle cx="13.8" cy="7.8" r="1.7" fill="#c99352" stroke="#6b451a" stroke-width="0.9"/>' +
    '<circle cx="16.8" cy="10.2" r="1.7" fill="#c99352" stroke="#6b451a" stroke-width="0.9"/>',
};

const UI_BODIES: Record<UiIconName, string> = {
  crest:
    '<path d="M12 2L20.5 5.5V13c0 5-3.8 8.3-8.5 9.8C7.3 21.3 3.5 18 3.5 13V5.5L12 2z" fill="#181c29" stroke="#e2ae4b" stroke-width="1.7"/>' +
    '<path d="M12 6.2L16.2 10.6 12 18.6 7.8 10.6 12 6.2z" fill="#f0c869"/>' +
    '<path d="M12 8.8l2 2.1-2 4.4-2-4.4 2-2.1z" fill="#161926"/>' +
    '<circle cx="12" cy="11.2" r="1" fill="#957aff"/>',

  swords:
    '<path d="M19.5 4.5L14 5.5 5.5 14l2.5 2.5L16.5 8l3-3.5z" fill="#d9e3f0"/>' +
    '<path d="M4.5 4.5L10 5.5 18.5 14 16 16.5 7.5 8l-3-3.5z" fill="#b4c2d6"/>' +
    '<path d="M5 13l4.5 4.5-1.6 1.6L5 16.2l-1.5 1.5L2.4 16.6 4 15 2.5 13.5z" fill="#dca43e"/>' +
    '<path d="M19 13l-4.5 4.5 1.6 1.6 2.9-2.9 1.5 1.5 1.1-1.1L20 15l1.5-1.5z" fill="#dca43e"/>',

  book:
    '<path d="M4 5.2A2.6 2.6 0 0 1 6.6 2.6H20v16.8H6.6A2.6 2.6 0 0 0 4 22V5.2z" fill="#7a4c22" stroke="#e3b14c" stroke-width="1.3"/>' +
    '<path d="M6.6 17.8H20V21H6.6a1.6 1.6 0 0 1 0-3.2z" fill="#f0e4c8"/>' +
    '<path d="M8.5 7.2h7.5M8.5 10.4h5.8" stroke="#f5d782" stroke-width="1.5" stroke-linecap="round"/>',

  keyboard:
    '<rect x="2.5" y="6" width="19" height="12" rx="2" fill="#232838" stroke="#d8a544" stroke-width="1.4"/>' +
    '<path d="M6 10h2M10 10h2M14 10h2M17.5 10h1M6 13h2M10 13h2M14 13h4M8 15.5h8" stroke="#f2d68a" stroke-width="1.5" stroke-linecap="round"/>',

  shieldLock:
    '<path d="M12 2.4L4.5 5.4v5.8c0 4.8 3.2 8.6 7.5 10.1 4.3-1.5 7.5-5.3 7.5-10.1V5.4L12 2.4z" fill="#243047" stroke="#e4b34e" stroke-width="1.5"/>' +
    '<rect x="8.8" y="10.8" width="6.4" height="5" rx="1" fill="#f2cd6d"/>' +
    '<path d="M10.1 10.8V9.2a1.9 1.9 0 0 1 3.8 0v1.6" stroke="#f2cd6d" stroke-width="1.5" fill="none"/>',

  compass:
    '<circle cx="12" cy="12" r="9.2" fill="#1c2130" stroke="#e0ad48" stroke-width="1.5"/>' +
    '<path d="M15.8 8.2l-2.3 5.5-5.3 2.1 2.3-5.5 5.3-2.1z" fill="#d94848"/>' +
    '<path d="M8.2 15.8l2.3-5.5 3 3.4-5.3 2.1z" fill="#e6ecf5"/>' +
    '<circle cx="12" cy="12" r="1.2" fill="#161926"/>',

  castle:
    '<path d="M4 20V8h3v2.4h2.5V8h5v2.4H17V8h3v12H4z" fill="#9ea8b8" stroke="#495261" stroke-width="1"/>' +
    '<path d="M9.6 20v-5a2.4 2.4 0 0 1 4.8 0v5h-4.8z" fill="#2b2118"/>' +
    '<path d="M12 3v5M12 3l3.6 1.4L12 5.8" stroke="#e24a4a" stroke-width="1.4" stroke-linecap="round" fill="#e24a4a"/>',

  dragon:
    '<path d="M18.6 6.2c-2.2-.8-4.4-.2-6.2 1.2L9.2 4.6 9.8 8C7 9.4 5.2 12 4.8 15.2l3.8-.8c1.2 1.8 3.2 3.2 6 3.6-1.4-1.4-1.6-3-1-4.4 2.4.6 4.8-.2 6.4-2.2l-2.6-.8 2.4-2.2-1.2-2.2z" fill="#d9423a" stroke="#6e1a16" stroke-width="1"/>' +
    '<circle cx="14.5" cy="9.8" r="1.1" fill="#ffe270"/>' +
    '<path d="M17.5 14.5l2.5 1.8-2.8.8" fill="#ff9f38"/>',

  scroll:
    '<path d="M6.5 4.2h11a2 2 0 0 1 2 2v1.6H8.5V6.2a2 2 0 0 0-2-2z" fill="#c79e5e"/>' +
    '<path d="M6.5 4.2a2 2 0 0 0-2 2v11.6a2 2 0 0 0 2 2h10.2a2 2 0 0 0 2-2V7.8H8.5v9.8" fill="#ebd9b2" stroke="#8f6832" stroke-width="1.1"/>' +
    '<path d="M9.5 10.6h6M9.5 13.6h4.6" stroke="#825a24" stroke-width="1.3" stroke-linecap="round"/>',

  pickaxe: SKILL_BODIES.mining,

  coins:
    '<ellipse cx="9.2" cy="16.2" rx="5.5" ry="2.6" fill="#c48a24" stroke="#754d0c" stroke-width="1"/>' +
    '<ellipse cx="9.2" cy="13.2" rx="5.5" ry="2.6" fill="#e5b042" stroke="#754d0c" stroke-width="1"/>' +
    '<ellipse cx="14.8" cy="11.2" rx="5.5" ry="2.6" fill="#d9a032" stroke="#754d0c" stroke-width="1"/>' +
    '<ellipse cx="14.8" cy="8.2" rx="5.5" ry="2.6" fill="#f7da7c" stroke="#8a5c12" stroke-width="1"/>',

  sparkles:
    '<path d="M12 2.4l1.9 5.7 5.7 1.9-5.7 1.9L12 17.6l-1.9-5.7-5.7-1.9 5.7-1.9L12 2.4z" fill="#b492ff"/>' +
    '<path d="M18.2 14.5l.9 2.6 2.6.9-2.6.9-.9 2.6-.9-2.6-2.6-.9 2.6-.9.9-2.6z" fill="#6be2ff"/>' +
    '<path d="M6 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7.7-1.8z" fill="#ffe68a"/>',

  prayerChalice:
    '<path d="M6.8 4.2h10.4v4.4a5.2 5.2 0 0 1-10.4 0V4.2z" fill="#f0c762" stroke="#8a5c12" stroke-width="1"/>' +
    '<path d="M12 13.8v4.8M8 20h8" stroke="#e2ae45" stroke-width="2" stroke-linecap="round"/>' +
    '<path d="M12 6.2l.8 1.6 1.7.3-1.2 1.1.3 1.7-1.6-.8-1.6.8.3-1.7-1.2-1.1 1.7-.3.8-1.6z" fill="#fff7d6"/>',

  dungeonArch:
    '<path d="M3.5 20V11a8.5 8.5 0 0 1 17 0v9H3.5z" fill="#6f7787" stroke="#363c47" stroke-width="1.2"/>' +
    '<path d="M7.6 20v-7.2a4.4 4.4 0 0 1 8.8 0V20H7.6z" fill="#12141c"/>' +
    '<path d="M12 14.2c1.2 1.2 1.8 2.2 1.8 3.2a1.8 1.8 0 0 1-3.6 0c0-1 .6-2 1.8-3.2z" fill="#ff9e38"/>',

  globe:
    '<circle cx="12" cy="12" r="8.8" fill="#1e3c5e" stroke="#6bc5f0" stroke-width="1.4"/>' +
    '<ellipse cx="12" cy="12" rx="4.2" ry="8.8" fill="none" stroke="#6bc5f0" stroke-width="1.2"/>' +
    '<path d="M3.5 12h17M4.8 8h14.4M4.8 16h14.4" stroke="#6bc5f0" stroke-width="1.1"/>',

  github:
    '<path d="M12 2.2A9.8 9.8 0 0 0 8.9 21.3c.5.1.7-.2.7-.5v-1.8c-2.7.6-3.3-1.3-3.3-1.3-.4-1.1-1.1-1.4-1.1-1.4-.9-.6.1-.6.1-.6 1 .1 1.5 1 1.5 1 .9 1.5 2.3 1.1 2.9.8.1-.6.3-1.1.6-1.3-2.2-.2-4.5-1.1-4.5-4.9 0-1.1.4-2 1-2.6-.1-.2-.4-1.2.1-2.6 0 0 .8-.3 2.7 1a9.4 9.4 0 0 1 4.9 0c1.9-1.3 2.7-1 2.7-1 .5 1.4.2 2.4.1 2.6.6.7 1 1.5 1 2.6 0 3.8-2.3 4.6-4.5 4.9.4.3.7.9.7 1.8v2.7c0 .3.2.6.7.5A9.8 9.8 0 0 0 12 2.2z" fill="currentColor"/>',

  search:
    '<circle cx="10.8" cy="10.8" r="6.4" fill="none" stroke="currentColor" stroke-width="2"/>' +
    '<line x1="20" y1="20" x2="15.5" y2="15.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',

  menu:
    '<line x1="3.5" y1="6.5" x2="20.5" y2="6.5" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>' +
    '<line x1="3.5" y1="12" x2="20.5" y2="12" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>' +
    '<line x1="3.5" y1="17.5" x2="20.5" y2="17.5" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>',

  warning:
    '<path d="M12 3L2.8 19.4h18.4L12 3z" fill="#e6a832" stroke="#7d530b" stroke-width="1.2" stroke-linejoin="round"/>' +
    '<line x1="12" y1="9.4" x2="12" y2="14.2" stroke="#1a1206" stroke-width="2" stroke-linecap="round"/>' +
    '<circle cx="12" cy="16.8" r="1.1" fill="#1a1206"/>',

  chevronRight:
    '<polyline points="9 5.5 15.5 12 9 18.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',

  diamond:
    '<path d="M12 3l7.2 9L12 21 4.8 12 12 3z" fill="#e8ba55" stroke="#8c5f16" stroke-width="1.1"/>' +
    '<path d="M12 6.8l3.8 5.2L12 17.2 8.2 12 12 6.8z" fill="#fff0be" fill-opacity="0.65"/>',

  crown:
    '<path d="M2.5 16.5L4.6 6.8l4.8 4.8L12 4.8l2.6 6.8 4.8-4.8 2.1 9.7H2.5z" fill="#f3cb64" stroke="#664109" stroke-width="1.2" stroke-linejoin="round"/>' +
    '<rect x="3.4" y="16.8" width="17.2" height="3" rx="1.1" fill="#d89d34" stroke="#664109" stroke-width="1.1"/>' +
    '<circle cx="12" cy="13.4" r="1.4" fill="#d93636"/>',

  play:
    '<path d="M7 4.8l12.5 7.2L7 19.2V4.8z" fill="currentColor"/>',

  trophy:
    '<path d="M6.5 4.2h11v4.8a5.5 5.5 0 0 1-11 0V4.2z" fill="#f0c762" stroke="#8a5c12" stroke-width="1"/>' +
    '<path d="M6.5 6H4.2a2 2 0 0 0 2 3.4M17.5 6h2.3a2 2 0 0 1-2 3.4" fill="none" stroke="#dca340" stroke-width="1.5"/>' +
    '<path d="M12 14.5v3.5M8.2 19.8h7.6" stroke="#e2ae45" stroke-width="2" stroke-linecap="round"/>',

  scales:
    '<path d="M12 4v15M5.5 7.2h13M8 19.5h8" stroke="#e2ae45" stroke-width="1.7" stroke-linecap="round"/>' +
    '<path d="M5.5 7.2L3.2 13h4.6L5.5 7.2zM18.5 7.2L16.2 13h4.6l-2.3-5.8z" fill="#f3cf74" stroke="#855912" stroke-width="0.9"/>',

  spellCombat:
    '<path d="M12 2.8c3.2 2.4 6.2 5.4 6.2 9.4a6.2 6.2 0 1 1-12.4 0c0-2.6 1.5-5 3.2-6.6.2 1.5 1 2.4 1.8 2.8-.3-2.2.2-4.2 1.2-5.6z" fill="#f05a28"/>' +
    '<circle cx="12" cy="13.4" r="2.8" fill="#ffe482"/>',

  spellTeleport:
    '<circle cx="12" cy="12" r="8.2" fill="none" stroke="#9e7bff" stroke-width="1.7" stroke-dasharray="4 2"/>' +
    '<circle cx="12" cy="12" r="4.8" fill="#63d8ff" fill-opacity="0.28" stroke="#63d8ff" stroke-width="1.4"/>' +
    '<path d="M12 6.2l1.4 4.4 4.4 1.4-4.4 1.4-1.4 4.4-1.4-4.4-4.4-1.4 4.4-1.4 1.4-4.4z" fill="#eef4ff"/>',

  spellAlchemy:
    '<ellipse cx="12" cy="15.4" rx="6.6" ry="3.2" fill="#e6b042" stroke="#82550e" stroke-width="1"/>' +
    '<ellipse cx="12" cy="12" rx="6.6" ry="3.2" fill="#f7da7c" stroke="#82550e" stroke-width="1"/>' +
    '<path d="M12 3.2l1 2.5 2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1 1-2.5z" fill="#78e2ff"/>',

  spellEnchant:
    '<path d="M12 3.5l6 4.8L12 19.5 6 8.3 12 3.5z" fill="#a27bff" stroke="#5332a8" stroke-width="1"/>' +
    '<path d="M12 6.6l2.8 4.2-2.8 5.2-2.8-5.2L12 6.6z" fill="#e6dcff" fill-opacity="0.7"/>' +
    '<circle cx="18.6" cy="5.4" r="1.2" fill="#ffe68a"/>',

  spellCurse:
    '<circle cx="12" cy="12" r="8" fill="#2c1d3d" stroke="#a652d9" stroke-width="1.5"/>' +
    '<path d="M8.6 9.5l2.2 2.2M10.8 9.5l-2.2 2.2M13.2 9.5l2.2 2.2M15.4 9.5l-2.2 2.2" stroke="#ff6678" stroke-width="1.4" stroke-linecap="round"/>' +
    '<path d="M9 15.6c1.8-1.2 4.2-1.2 6 0" stroke="#c88fff" stroke-width="1.5" stroke-linecap="round" fill="none"/>',

  spellUtility:
    '<path d="M12 3l2.2 6.4 6.4 2.2-6.4 2.2L12 20.2l-2.2-6.4-6.4-2.2 6.4-2.2L12 3z" fill="#63d8ff" stroke="#1e6c99" stroke-width="1"/>' +
    '<circle cx="12" cy="11.6" r="2.2" fill="#fff5cc"/>',

  prayerOverhead:
    '<path d="M12 2.8L4.6 6v5.6c0 4.8 3.2 8.4 7.4 9.8 4.2-1.4 7.4-5 7.4-9.8V6L12 2.8z" fill="#243a5e" stroke="#f5d57a" stroke-width="1.6"/>' +
    '<path d="M12 6.6l1.5 3.6 3.8.5-2.8 2.4.8 3.8L12 15l-3.3 1.9.8-3.8-2.8-2.4 3.8-.5L12 6.6z" fill="#7be2ff"/>',

  prayerMelee:
    '<circle cx="12" cy="12" r="8.8" fill="#2a1e18" stroke="#f0c45a" stroke-width="1.4"/>' +
    '<path d="M16.8 6.8l-3.2.6-5.2 5.2 2.4 2.4 5.2-5.2.8-3z" fill="#e2ebf5"/>' +
    '<path d="M7.6 13.8l2.6 2.6-1.4 1.4-2.6-2.6 1.4-1.4z" fill="#e0a83e"/>',

  prayerRanged:
    '<circle cx="12" cy="12" r="8.8" fill="#182b20" stroke="#f0c45a" stroke-width="1.4"/>' +
    '<path d="M7.5 16.5l8.8-8.8" stroke="#e2ebf5" stroke-width="1.8" stroke-linecap="round"/>' +
    '<path d="M17.2 6.8l-3.6.8 2.8 2.8.8-3.6z" fill="#66e07a"/>',

  prayerMagic:
    '<circle cx="12" cy="12" r="8.8" fill="#1d2240" stroke="#f0c45a" stroke-width="1.4"/>' +
    '<path d="M12 6l1.6 4.4L18 12l-4.4 1.6L12 18l-1.6-4.4L6 12l4.4-1.6L12 6z" fill="#7be0ff"/>',

  prayerDef:
    '<path d="M12 3L5.2 5.8v5.5c0 4.5 2.9 7.8 6.8 9.2 3.9-1.4 6.8-4.7 6.8-9.2V5.8L12 3z" fill="#4696db" stroke="#f5d57a" stroke-width="1.5"/>' +
    '<path d="M12 6.5v10.5M8.2 10.5h7.6" stroke="#fff4cc" stroke-width="1.8" stroke-linecap="round"/>',

  prayerUtil:
    '<path d="M12 3.4l2 5.4 5.6 1-4.2 3.6 1.2 5.6L12 16l-4.6 3 1.2-5.6-4.2-3.6 5.6-1 2-5.4z" fill="#f5d57a" stroke="#8c5f14" stroke-width="1"/>' +
    '<circle cx="12" cy="11.6" r="2.2" fill="#5ce696"/>',

  gravestone:
    '<rect x="3.5" y="18.2" width="17" height="3.2" rx="0.8" fill="#58544e" stroke="#181512" stroke-width="1.1"/>' +
    '<path d="M6.2 18.2V9.8a5.8 5.8 0 0 1 11.6 0v8.4z" fill="#8b8882" stroke="#1e1b18" stroke-width="1.2"/>' +
    '<path d="M12 4.4a5.4 5.4 0 0 1 5.4 5.4v8.2H12z" fill="#6d6a64" fill-opacity="0.55"/>' +
    '<path d="M12 7.2v6.6M9.4 9.8h5.2" stroke="#2c2925" stroke-width="1.7" stroke-linecap="round"/>' +
    '<path d="M12 7.2v6.6M9.4 9.8h5.2" stroke="#78e8ff" stroke-width="0.9" stroke-linecap="round"/>' +
    '<circle cx="6.2" cy="6.4" r="1.1" fill="#78e8ff" fill-opacity="0.75"/>' +
    '<circle cx="18.2" cy="7.8" r="0.9" fill="#ffe078" fill-opacity="0.8"/>',

  reaper:
    '<path d="M12 3C8.2 3 6 6 5.4 10.2L4 20.5h16L18.6 10.2C18 6 15.8 3 12 3z" fill="#25232b" stroke="#0d0c10" stroke-width="1.2"/>' +
    '<ellipse cx="12" cy="9.6" rx="3.4" ry="3.8" fill="#0d0c12"/>' +
    '<circle cx="10.7" cy="9.4" r="0.85" fill="#78f0ff"/>' +
    '<circle cx="13.3" cy="9.4" r="0.85" fill="#78f0ff"/>' +
    '<path d="M17.8 4.2L15.4 20.6" stroke="#7d5932" stroke-width="1.5" stroke-linecap="round"/>' +
    '<path d="M17.8 4.2C20.8 4.6 22.2 6.8 21.5 9.8c-1.5-1.6-2.9-2.2-4.2-2.2z" fill="#cfd9e6" stroke="#364152" stroke-width="0.9"/>',
};

const SKILL_ALIASES: Record<string, SkillIconId> = {
  overall: 'overall',
  total: 'overall',
  attack: 'attack',
  atk: 'attack',
  defence: 'defence',
  defense: 'defence',
  def: 'defence',
  strength: 'strength',
  str: 'strength',
  hitpoints: 'hitpoints',
  hp: 'hitpoints',
  ranged: 'ranged',
  range: 'ranged',
  rng: 'ranged',
  prayer: 'prayer',
  pray: 'prayer',
  magic: 'magic',
  mage: 'magic',
  cooking: 'cooking',
  cook: 'cooking',
  woodcutting: 'woodcutting',
  wc: 'woodcutting',
  fletching: 'fletching',
  fletch: 'fletching',
  fishing: 'fishing',
  fish: 'fishing',
  firemaking: 'firemaking',
  fm: 'firemaking',
  crafting: 'crafting',
  craft: 'crafting',
  smithing: 'smithing',
  smith: 'smithing',
  mining: 'mining',
  mine: 'mining',
  herblore: 'herblore',
  herb: 'herblore',
  agility: 'agility',
  agil: 'agility',
  thieving: 'thieving',
  thief: 'thieving',
  slayer: 'slayer',
  slay: 'slayer',
  runecrafting: 'runecrafting',
  runecraft: 'runecrafting',
  rc: 'runecrafting',
  farming: 'farming',
  farm: 'farming',
  construction: 'construction',
  hunter: 'hunter',
};

function sanitizeClassName(className?: string): string {
  if (!className) return '';
  return className.replace(/[^a-zA-Z0-9_\-\s]/g, '').trim();
}

function wrapSvg(body: string, size: number, baseClass: string, extraClass?: string): string {
  const safeSize = Number.isFinite(size) && size > 0 ? Math.round(size) : 20;
  const extra = sanitizeClassName(extraClass);
  const cls = extra ? `${baseClass} ${extra}` : baseClass;
  return `<svg class="${cls}" viewBox="0 0 24 24" width="${safeSize}" height="${safeSize}" aria-hidden="true" focusable="false" style="display:inline-block;vertical-align:middle;flex-shrink:0">${body}</svg>`;
}

export function renderSkillIcon(skillId: string, size = 18, className?: string): string {
  const key = SKILL_ALIASES[skillId.trim().toLowerCase()] ?? 'overall';
  const body = SKILL_BODIES[key] ?? SKILL_BODIES.overall;
  return wrapSvg(body, size, 'or-skill-icon', className);
}

export function renderUiIcon(name: UiIconName, size = 18, className?: string): string {
  const body = UI_BODIES[name] ?? UI_BODIES.diamond;
  return wrapSvg(body, size, 'or-ui-icon', className);
}
