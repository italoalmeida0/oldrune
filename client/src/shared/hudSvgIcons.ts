/* ==========================================================================
   Open OldRune — Rich Beveled Medieval OSRS/HDOS HUD & Emote SVG Library
   Zero Unicode emojis. Crisp 24x24 viewBox, multi-tone layered solid fills
   (zero <defs> / zero duplicate gradient ID collisions across inline renders).
   ========================================================================== */

export type EmoteSvgId =
  | 'yes'
  | 'no'
  | 'bow'
  | 'angry'
  | 'think'
  | 'wave'
  | 'shrug'
  | 'cheer'
  | 'beckon'
  | 'laugh'
  | 'jump_for_joy'
  | 'yawn'
  | 'dance'
  | 'jig'
  | 'spin'
  | 'headbang'
  | 'cry'
  | 'blow_kiss'
  | 'panic'
  | 'raspberry'
  | 'clap'
  | 'salute'
  | 'flap'
  | 'slap_head'
  | 'idea'
  | 'stomp'
  | 'flex';

export type HudIconName =
  | 'close'
  | 'check'
  | 'cross'
  | 'warning'
  | 'info'
  | 'play'
  | 'pause'
  | 'reset'
  | 'refresh'
  | 'pin'
  | 'unpin'
  | 'collapse'
  | 'expand'
  | 'chevronDown'
  | 'chevronUp'
  | 'chevronLeft'
  | 'chevronRight'
  | 'settings'
  | 'display'
  | 'audio'
  | 'controls'
  | 'account'
  | 'sun'
  | 'moon'
  | 'roof'
  | 'sky'
  | 'volumeHigh'
  | 'volumeLow'
  | 'volumeMute'
  | 'musicNote'
  | 'loop'
  | 'shuffle'
  | 'autoMode'
  | 'manualMode'
  | 'lock'
  | 'unlock'
  | 'desktop'
  | 'mobile'
  | 'fixedMode'
  | 'resizableMode'
  | 'fullscreen'
  | 'logout'
  | 'shield'
  | 'crown'
  | 'eyeOff'
  | 'wings'
  | 'stairs'
  | 'landDown'
  | 'send'
  | 'chatAll'
  | 'chatGame'
  | 'chatPublic'
  | 'chatPrivate'
  | 'chatClan'
  | 'chatTrade'
  | 'report'
  | 'zoomIn'
  | 'zoomOut'
  | 'recenter'
  | 'compass'
  | 'worldMap'
  | 'pinMarker'
  | 'pathRoute'
  | 'questStar'
  | 'search'
  | 'filter'
  | 'trash'
  | 'exportIcon'
  | 'importIcon'
  | 'palette'
  | 'tag'
  | 'clock'
  | 'skull'
  | 'lootBag'
  | 'calc'
  | 'plugins'
  | 'swordAccurate'
  | 'swordAggressive'
  | 'swordDefensive'
  | 'swordControlled'
  | 'bowRapid'
  | 'bowLongrange'
  | 'magicCast'
  | 'specialAttack'
  | 'autoRetaliate'
  | 'equipStats'
  | 'priceCheck'
  | 'deathKeep'
  | 'runBoot'
  | 'heart'
  | 'prayerStar'
  | 'globeLang'
  | 'shiftDrop'
  | 'escKey'
  | 'aidHeart'
  | 'npcMonster'
  | 'treeIcon'
  | 'pickaxeOre'
  | 'anvilBar'
  | 'fishHook'
  | 'flameFire'
  | 'bonePrayer'
  | 'runeAltar'
  | 'agilityCourse'
  | 'thievingMask';

// ============================================================================
// 27 ILLUSTRATED MULTI-COLOR MEDIEVAL EMOTE SVGs (24x24 viewBox)
// ============================================================================

const EMOTE_BODIES: Record<EmoteSvgId, string> = {
  // 1. Yes — nodding smiling adventurer + crisp emerald approval badge
  yes:
    '<circle cx="10.2" cy="7.6" r="3.4" fill="#f0c495" stroke="#472d18" stroke-width="0.9"/>' +
    '<path d="M7 6.8c.5-2.1 2.2-3 3.5-3 1.7 0 2.9 1.1 3.1 2.7-1.2-.8-3.8-.9-6.6.3z" fill="#5e3a1e"/>' +
    '<circle cx="9.2" cy="7.5" r="0.55" fill="#2c1a0e"/><circle cx="11.3" cy="7.5" r="0.55" fill="#2c1a0e"/>' +
    '<path d="M8.8 9.1c.9.8 2 .8 2.9 0" stroke="#472d18" stroke-width="0.85" stroke-linecap="round" fill="none"/>' +
    '<path d="M6.4 12.2c0-.9.8-1.4 1.8-1.4h4c1 0 1.8.5 1.8 1.4l.7 6.8H5.7l.7-6.8z" fill="#3c7d48" stroke="#224a29" stroke-width="0.9"/>' +
    '<rect x="6" y="16" width="8.4" height="1.5" fill="#b88437"/>' +
    '<path d="M5.2 4.6l1.3 1.3M5.2 6.7l1.3 1.3" stroke="#ffd966" stroke-width="1" stroke-linecap="round"/>' +
    '<circle cx="17.8" cy="15.8" r="4.6" fill="#2ca84a" stroke="#145926" stroke-width="1"/>' +
    '<path d="M15.6 15.8l1.6 1.7 3.1-3.4" stroke="#f7fff8" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',

  // 2. No — shaking head / crossed arms + crimson decline badge
  no:
    '<circle cx="10.2" cy="7.4" r="3.3" fill="#f0c495" stroke="#472d18" stroke-width="0.9"/>' +
    '<path d="M7.1 6.5c.6-2 2.2-2.8 3.4-2.8 1.6 0 2.8 1 3 2.5-1.4-.6-3.7-.7-6.4.3z" fill="#5e3a1e"/>' +
    '<path d="M8.7 9.4c1-.7 2-.7 3 0" stroke="#472d18" stroke-width="0.9" stroke-linecap="round" fill="none"/>' +
    '<path d="M6.2 12c0-.8.8-1.3 1.8-1.3h4.4c1 0 1.8.5 1.8 1.3l.6 7H5.6l.6-7z" fill="#8f3b3b" stroke="#4f1c1c" stroke-width="0.9"/>' +
    '<path d="M6.4 13.4l7.6 2.8M14 13.4l-7.6 2.8" stroke="#f0c495" stroke-width="1.9" stroke-linecap="round"/>' +
    '<circle cx="17.8" cy="15.8" r="4.6" fill="#cf3333" stroke="#6b1414" stroke-width="1"/>' +
    '<path d="M15.9 13.9l3.8 3.8M19.7 13.9l-3.8 3.8" stroke="#fff2f2" stroke-width="1.8" stroke-linecap="round"/>',

  // 3. Bow — courteous medieval adventurer bowing forward with sweeping arm
  bow:
    '<ellipse cx="12" cy="20.8" rx="7.5" ry="1.5" fill="#241910" fill-opacity="0.45"/>' +
    '<path d="M9 14.5l-1.5 6M12.2 14.5l.6 6" stroke="#5c422a" stroke-width="2.3" stroke-linecap="round"/>' +
    '<path d="M7.6 13.2c1.2-3.2 4.3-4.3 7.6-2.9l1.3 2.8-6.7 2.4-2.2-2.3z" fill="#3a6ea5" stroke="#1f3f63" stroke-width="0.9"/>' +
    '<circle cx="17.3" cy="10.2" r="2.9" fill="#f0c495" stroke="#472d18" stroke-width="0.9"/>' +
    '<path d="M15.6 8c1.4-1 3.3-.6 4.1.9-1.3-.4-2.7-.2-4.1-.9z" fill="#5e3a1e"/>' +
    '<path d="M14.4 12.6l2.6 4.2" stroke="#f0c495" stroke-width="1.9" stroke-linecap="round"/>' +
    '<path d="M12.8 5.2c2.5-.6 4.6.4 5.7 2.2" stroke="#f5d26b" stroke-width="1.2" stroke-linecap="round" stroke-dasharray="1.8 1.3" fill="none"/>',

  // 4. Angry — furrowed crimson-flushed face with jagged rage sparks
  angry:
    '<circle cx="12" cy="12.5" r="7.4" fill="#e6735a" stroke="#6b1e14" stroke-width="1.1"/>' +
    '<path d="M6.2 9.4c1.2-2.9 3.6-4.1 6-4.1 2.6 0 4.8 1.5 5.6 4.1-2.5-1.2-7.8-1.3-11.6 0z" fill="#4f2d18"/>' +
    '<path d="M7.6 10.6l3.4 1.6M16.4 10.6l-3.4 1.6" stroke="#3b120c" stroke-width="1.5" stroke-linecap="round"/>' +
    '<circle cx="9.4" cy="12.7" r="0.9" fill="#240b08"/><circle cx="14.6" cy="12.7" r="0.9" fill="#240b08"/>' +
    '<path d="M8.8 16.6c1.6-1.5 4.8-1.5 6.4 0" stroke="#3b120c" stroke-width="1.4" stroke-linecap="round" fill="none"/>' +
    '<path d="M3.5 5.2l2.3 1.4-1.4 2.1M20.5 5.2l-2.3 1.4 1.4 2.1M12 2v2.4" stroke="#ffd24d" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',

  // 5. Think — character with chin-resting hand & parchment thought cloud
  think:
    '<circle cx="9.2" cy="11.2" r="4.1" fill="#f0c495" stroke="#472d18" stroke-width="0.95"/>' +
    '<path d="M5.6 10c.7-2.4 2.5-3.4 4.1-3.3 1.9.1 3.3 1.3 3.5 3.1-1.9-.9-4.9-.9-7.6.2z" fill="#5c391d"/>' +
    '<circle cx="8" cy="11" r="0.6" fill="#2c1a0e"/><circle cx="10.8" cy="11" r="0.6" fill="#2c1a0e"/>' +
    '<path d="M8.3 13.1h2.1" stroke="#472d18" stroke-width="0.9" stroke-linecap="round"/>' +
    '<path d="M5.4 16.2c0-.9.8-1.5 1.9-1.5h4.1c1.1 0 1.9.6 1.9 1.5l.6 4.8H4.8l.6-4.8z" fill="#4f6d9e" stroke="#253859" stroke-width="0.9"/>' +
    '<path d="M12.6 18.2l-2-3.4" stroke="#f0c495" stroke-width="2" stroke-linecap="round"/>' +
    '<circle cx="15" cy="10.2" r="1" fill="#f5ead0" stroke="#7d6442" stroke-width="0.6"/>' +
    '<path d="M16.2 7.8a2.3 2.3 0 0 1-.4-4.5 2.7 2.7 0 0 1 5.1.8A2 2 0 0 1 20 8h-3.8z" fill="#f7eed7" stroke="#7d6442" stroke-width="0.85"/>' +
    '<circle cx="17.2" cy="5.7" r="0.65" fill="#a87c32"/><circle cx="19.1" cy="5.7" r="0.65" fill="#a87c32"/>',

  // 6. Wave — smiling adventurer raising waving hand with gold motion arcs
  wave:
    '<circle cx="10.4" cy="7.5" r="3.3" fill="#f0c495" stroke="#472d18" stroke-width="0.9"/>' +
    '<path d="M7.3 6.6c.5-2 2.1-2.8 3.4-2.8 1.6 0 2.7 1 2.9 2.6-1.4-.7-3.8-.8-6.3.2z" fill="#633e20"/>' +
    '<circle cx="9.3" cy="7.4" r="0.55" fill="#2c1a0e"/><circle cx="11.5" cy="7.4" r="0.55" fill="#2c1a0e"/>' +
    '<path d="M9.1 9c.8.8 1.9.8 2.7 0" stroke="#472d18" stroke-width="0.85" stroke-linecap="round" fill="none"/>' +
    '<path d="M6.4 12.2c0-.9.8-1.4 1.8-1.4h4.4c1 0 1.8.5 1.8 1.4l.7 8.5H5.7l.7-8.5z" fill="#3c7d48" stroke="#224a29" stroke-width="0.9"/>' +
    '<path d="M14.2 12.6l3.9-4.8" stroke="#f0c495" stroke-width="2.4" stroke-linecap="round"/>' +
    '<circle cx="18.6" cy="7" r="1.7" fill="#f0c495" stroke="#472d18" stroke-width="0.8"/>' +
    '<path d="M16.2 3.8c1.5-.8 3.2-.5 4.2.7M19.8 9.2c1.1-.8 1.7-2 1.6-3.3" stroke="#ffd966" stroke-width="1.3" stroke-linecap="round" fill="none"/>',

  // 7. Shrug — tilted shoulders with both palms raised upward
  shrug:
    '<circle cx="12" cy="7.6" r="3.3" fill="#f0c495" stroke="#472d18" stroke-width="0.9"/>' +
    '<path d="M8.8 6.8c.6-2 2.2-2.9 3.4-2.9 1.6 0 2.8 1 3 2.6-1.5-.7-3.9-.8-6.4.3z" fill="#5e3a1e"/>' +
    '<circle cx="10.9" cy="7.6" r="0.55" fill="#2c1a0e"/><circle cx="13.1" cy="7.6" r="0.55" fill="#2c1a0e"/>' +
    '<path d="M10.7 9.4l2.6-.5" stroke="#472d18" stroke-width="0.85" stroke-linecap="round"/>' +
    '<path d="M8.1 12.4c0-.8.8-1.3 1.7-1.3h4.4c.9 0 1.7.5 1.7 1.3l.7 8.2H7.4l.7-8.2z" fill="#7c5b3b" stroke="#422e1c" stroke-width="0.9"/>' +
    '<path d="M8 13.4L4.4 11.2v-1.8M16 13.4l3.6-2.2V9.4" stroke="#f0c495" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>' +
    '<path d="M3.1 8.8h2.8M18.1 8.8h2.8" stroke="#ffd966" stroke-width="1.3" stroke-linecap="round"/>',

  // 8. Cheer — triumphant adventurer raising both arms with golden stars
  cheer:
    '<circle cx="12" cy="8.2" r="3.2" fill="#f0c495" stroke="#472d18" stroke-width="0.9"/>' +
    '<path d="M9 7.3c.6-1.9 2-2.7 3.2-2.7 1.5 0 2.6.9 2.8 2.4-1.4-.6-3.7-.7-6 .3z" fill="#633e20"/>' +
    '<path d="M10.6 9.4c.9.9 1.9.9 2.8 0" stroke="#472d18" stroke-width="0.9" stroke-linecap="round" fill="none"/>' +
    '<path d="M8.3 12.5c0-.8.7-1.3 1.6-1.3h4.2c.9 0 1.6.5 1.6 1.3l.7 8.2H7.6l.7-8.2z" fill="#c98d2b" stroke="#6e4810" stroke-width="0.9"/>' +
    '<path d="M8.2 12.6L4.5 6.8M15.8 12.6l3.7-5.8" stroke="#f0c495" stroke-width="2.2" stroke-linecap="round"/>' +
    '<path d="M5 3l.7 1.4 1.5.2-1.1 1 .3 1.5L5 6.3l-1.4.8.3-1.5-1.1-1 1.5-.2zM19 3l.7 1.4 1.5.2-1.1 1 .3 1.5-1.4-.8-1.4.8.3-1.5-1.1-1 1.5-.2z" fill="#ffe066"/>',

  // 9. Beckon — adventurer curling hand inward with golden beckon curve
  beckon:
    '<circle cx="8.5" cy="7.8" r="3.2" fill="#f0c495" stroke="#472d18" stroke-width="0.9"/>' +
    '<path d="M5.5 7c.5-1.9 2-2.7 3.2-2.7 1.5 0 2.6.9 2.8 2.4-1.4-.6-3.6-.7-6 .3z" fill="#5e3a1e"/>' +
    '<path d="M4.8 12.3c0-.8.7-1.3 1.6-1.3h4.2c.9 0 1.6.5 1.6 1.3l.6 8.3H4.2l.6-8.3z" fill="#3c7d48" stroke="#224a29" stroke-width="0.9"/>' +
    '<path d="M12.2 13.4l4.8-1.6 1.6-2.4" stroke="#f0c495" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" fill="none"/>' +
    '<path d="M20.2 11.4c-1.1 2.2-3 3.4-5.4 3.4" stroke="#ffd966" stroke-width="1.5" stroke-linecap="round" fill="none"/>' +
    '<path d="M16.2 13.2l-2 1.6 2 1.6" stroke="#ffd966" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',

  // 10. Laugh — hearty laughing face with crinkled happy eyes & joy bursts
  laugh:
    '<circle cx="12" cy="12.5" r="7.5" fill="#f2c693" stroke="#5c391d" stroke-width="1.1"/>' +
    '<path d="M6 9.5c1.2-3 3.6-4.2 6-4.2 2.6 0 4.9 1.5 5.8 4.2-2.6-1.3-7.9-1.4-11.8 0z" fill="#633e20"/>' +
    '<path d="M7.6 11.6c.7-.9 1.7-.9 2.4 0M14 11.6c.7-.9 1.7-.9 2.4 0" stroke="#3b2312" stroke-width="1.4" stroke-linecap="round" fill="none"/>' +
    '<path d="M8.1 14h7.8c-.4 2.7-2 4.1-3.9 4.1S8.5 16.7 8.1 14z" fill="#7d1f24" stroke="#3b120e" stroke-width="0.9"/>' +
    '<path d="M9.1 14.3h5.8v1.2H9.1z" fill="#fff8eb"/>' +
    '<path d="M3.4 6.2l1.8 1M20.6 6.2l-1.8 1M3 10.5h1.6M19.4 10.5H21" stroke="#ffd966" stroke-width="1.3" stroke-linecap="round"/>',

  // 11. Jump for Joy — airborne leaping adventurer with upward trail & gold sparkles
  jump_for_joy:
    '<ellipse cx="12" cy="21.4" rx="5.6" ry="1.1" fill="#241910" fill-opacity="0.4"/>' +
    '<circle cx="12" cy="5.8" r="2.7" fill="#f0c495" stroke="#472d18" stroke-width="0.85"/>' +
    '<path d="M9.6 10.2c0-.7.6-1.2 1.4-1.2h2c.8 0 1.4.5 1.4 1.2l.5 4.8H9.1l.5-4.8z" fill="#3c7d48" stroke="#224a29" stroke-width="0.85"/>' +
    '<path d="M9.2 10.2L5.6 6.4M14.8 10.2l3.6-3.8" stroke="#f0c495" stroke-width="2" stroke-linecap="round"/>' +
    '<path d="M10.2 15l-2.4 3.6M13.8 15l2.4 3.6" stroke="#5c422a" stroke-width="2.1" stroke-linecap="round"/>' +
    '<path d="M5.2 14.5l.6 1.2 1.3.2-1 .9.2 1.3-1.1-.7-1.1.7.2-1.3-1-.9 1.3-.2zM18.8 13.5l.6 1.2 1.3.2-1 .9.2 1.3-1.1-.7-1.1.7.2-1.3-1-.9 1.3-.2z" fill="#ffe066"/>',

  // 12. Yawn — sleepy open-mouth adventurer covering mouth with floating Zzz
  yawn:
    '<circle cx="9.6" cy="12.2" r="6.1" fill="#f0c495" stroke="#5c391d" stroke-width="1"/>' +
    '<path d="M4.8 9.6c1-2.5 3-3.5 5-3.5 2.2 0 4 1.3 4.7 3.5-2.2-1-6.5-1.1-9.7 0z" fill="#5e3a1e"/>' +
    '<path d="M6.6 11.4h2.1M10.6 11.4h2.1" stroke="#3b2312" stroke-width="1.2" stroke-linecap="round"/>' +
    '<ellipse cx="9.6" cy="14.7" rx="1.8" ry="2.2" fill="#7d252b" stroke="#3b120e" stroke-width="0.8"/>' +
    '<path d="M11.6 17.8l1.6-2.4" stroke="#f0c495" stroke-width="2.4" stroke-linecap="round"/>' +
    '<path d="M15.8 5.2h3.4l-3.4 3.4h3.4M18.2 10.6h2.4l-2.4 2.4h2.4" stroke="#9fd6ff" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',

  // 13. Dance — grooving silhouette with golden musical notes
  dance:
    '<circle cx="10.6" cy="6.2" r="2.7" fill="#f0c495" stroke="#472d18" stroke-width="0.85"/>' +
    '<path d="M8.3 10.4c0-.7.6-1.2 1.4-1.2h2c.8 0 1.4.5 1.4 1.2l-.4 5.2H7.9l.4-5.2z" fill="#b84a8c" stroke="#5e1f45" stroke-width="0.85"/>' +
    '<path d="M8.3 10.8L4.6 9.2M12.9 10.8l3.5-2.6" stroke="#f0c495" stroke-width="2" stroke-linecap="round"/>' +
    '<path d="M9.1 15.6L7.2 20.4M11.9 15.6l2.8 4.6" stroke="#5c422a" stroke-width="2.1" stroke-linecap="round"/>' +
    '<path d="M17.5 4.2v5.4M17.5 4.2l3.4-.8v5" stroke="#ffd966" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" fill="none"/>' +
    '<circle cx="16.4" cy="9.9" r="1.25" fill="#ffd966"/><circle cx="19.8" cy="8.9" r="1.25" fill="#ffd966"/>',

  // 14. Jig — lively kicking-foot tavern jig with twin emerald/gold notes
  jig:
    '<circle cx="10.2" cy="6" r="2.6" fill="#f0c495" stroke="#472d18" stroke-width="0.85"/>' +
    '<path d="M7.9 10.1c0-.7.6-1.1 1.4-1.1h2c.8 0 1.4.4 1.4 1.1l.4 4.8H7.5l.4-4.8z" fill="#2e8a57" stroke="#184f30" stroke-width="0.85"/>' +
    '<path d="M7.8 10.6L5.1 13M12.7 10.6l2.8 2.4" stroke="#f0c495" stroke-width="1.9" stroke-linecap="round"/>' +
    '<path d="M9.1 14.9L8.2 20.4M11.9 14.9l4.8 1.9" stroke="#5c422a" stroke-width="2.1" stroke-linecap="round"/>' +
    '<path d="M15.8 18.8c1.5-.3 2.7-1.1 3.3-2.3" stroke="#ffd966" stroke-width="1.3" stroke-linecap="round" fill="none"/>' +
    '<path d="M17.6 4.5v4.6" stroke="#ffd966" stroke-width="1.4" stroke-linecap="round"/>' +
    '<path d="M17.6 4.5l2.7-.7" stroke="#ffd966" stroke-width="1.5" stroke-linecap="round"/>' +
    '<circle cx="16.5" cy="9.3" r="1.2" fill="#ffd966"/>',

  // 15. Spin — twirling character encircled by golden spiral motion ribbon
  spin:
    '<circle cx="12" cy="5.8" r="2.6" fill="#f0c495" stroke="#472d18" stroke-width="0.85"/>' +
    '<path d="M9.6 9.8c0-.7.6-1.1 1.4-1.1h2c.8 0 1.4.4 1.4 1.1l.6 5.6H9l.6-5.6z" fill="#3a7ab8" stroke="#1e446b" stroke-width="0.85"/>' +
    '<path d="M9.4 10.4L5 11.4M14.6 10.4l4.4 1" stroke="#f0c495" stroke-width="1.9" stroke-linecap="round"/>' +
    '<path d="M10.7 15.4v5M13.3 15.4v5" stroke="#5c422a" stroke-width="2" stroke-linecap="round"/>' +
    '<path d="M4.2 14.4c1.6 2.1 13.8 2.4 15.6-.3" stroke="#ffd966" stroke-width="1.5" stroke-linecap="round" fill="none"/>' +
    '<path d="M18.2 12.6l2.1 1.2-1.4 2" stroke="#ffd966" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',

  // 16. Headbang — rocking head motion with electric golden arcs
  headbang:
    '<path d="M6.8 14.5c.4-1 1.2-1.6 2.3-1.6h4.6c1.2 0 2 .6 2.4 1.6l.8 6.2H6l.8-6.2z" fill="#4f4863" stroke="#242030" stroke-width="0.9"/>' +
    '<circle cx="13.8" cy="10.2" r="3.4" fill="#f0c495" stroke="#472d18" stroke-width="0.9"/>' +
    '<path d="M11 8.4c1.4-2.1 4.4-2.3 5.8-.3l1.6-1.2-1 3.3c-1.8-1-4.1-1.3-6.4-1.8z" fill="#3d2412"/>' +
    '<path d="M5.5 6.4c1.6-2.4 4.8-3.4 7.8-2.6M4.2 9.4c1.2-2.2 3.4-3.3 5.8-3.1" stroke="#ffd966" stroke-width="1.4" stroke-linecap="round" fill="none"/>' +
    '<path d="M17.5 14.2l2.2-1.8-1.1 2.9" stroke="#ff7a45" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',

  // 17. Cry — sorrowful face with glistening blue teardrops streaming down
  cry:
    '<circle cx="12" cy="12" r="7.3" fill="#f0c495" stroke="#5c391d" stroke-width="1.05"/>' +
    '<path d="M6.2 9.2c1.2-2.8 3.5-4 5.8-4 2.5 0 4.7 1.4 5.6 4-2.5-1.1-7.6-1.2-11.4 0z" fill="#5e3a1e"/>' +
    '<path d="M7.8 11.4c.8.5 1.8.5 2.4 0M13.8 11.4c.8.5 1.8.5 2.4 0" stroke="#3b2312" stroke-width="1.3" stroke-linecap="round" fill="none"/>' +
    '<path d="M9.4 16.4c1.4-1.2 3.8-1.2 5.2 0" stroke="#3b2312" stroke-width="1.3" stroke-linecap="round" fill="none"/>' +
    '<path d="M8.8 12.6c-.7 1.4-1.2 2.4-1.2 3.3a1.3 1.3 0 0 0 2.6 0c0-.9-.5-1.9-1.4-3.3z" fill="#52b8ff" stroke="#1e6ba8" stroke-width="0.6"/>' +
    '<path d="M15.2 12.6c-.7 1.4-1.2 2.4-1.2 3.3a1.3 1.3 0 0 0 2.6 0c0-.9-.5-1.9-1.4-3.3z" fill="#52b8ff" stroke="#1e6ba8" stroke-width="0.6"/>',

  // 18. Blow Kiss — adventurer blowing a floating crimson heart
  blow_kiss:
    '<circle cx="8.6" cy="9.2" r="3.8" fill="#f0c495" stroke="#472d18" stroke-width="0.9"/>' +
    '<path d="M5.3 8.2c.6-2.2 2.2-3.1 3.7-3.1 1.7 0 3 1.1 3.2 2.8-1.7-.7-4.4-.8-6.9.3z" fill="#633e20"/>' +
    '<circle cx="9.8" cy="8.9" r="0.6" fill="#2c1a0e"/>' +
    '<circle cx="11.8" cy="10.8" r="0.7" fill="#c9404b"/>' +
    '<path d="M4.8 14.3c0-.9.8-1.5 1.9-1.5h3.8c1.1 0 1.9.6 1.9 1.5l.6 6.4H4.2l.6-6.4z" fill="#b54368" stroke="#631e36" stroke-width="0.9"/>' +
    '<path d="M11.6 15.2l2.6-2.8" stroke="#f0c495" stroke-width="2" stroke-linecap="round"/>' +
    '<path d="M18.2 13.6c-2.1-1.6-3.8-3.1-3.8-5.1 0-1.4 1-2.5 2.3-2.5.8 0 1.3.4 1.5 1 .2-.6.7-1 1.5-1 1.3 0 2.3 1.1 2.3 2.5 0 2-1.7 3.5-3.8 5.1z" fill="#e63956" stroke="#7d1527" stroke-width="0.8"/>',

  // 19. Panic — wide-eyed alarmed face with hands on cheeks & exclamation lines
  panic:
    '<circle cx="12" cy="12.2" r="6.8" fill="#f2c693" stroke="#5c391d" stroke-width="1"/>' +
    '<path d="M6.4 9c1.2-2.6 3.3-3.7 5.6-3.7 2.4 0 4.4 1.3 5.4 3.7-2.4-1-7.3-1.1-11 0z" fill="#5e3a1e"/>' +
    '<circle cx="9.4" cy="11.2" r="1.5" fill="#fff" stroke="#3b2312" stroke-width="0.8"/><circle cx="9.4" cy="11.2" r="0.6" fill="#1e120a"/>' +
    '<circle cx="14.6" cy="11.2" r="1.5" fill="#fff" stroke="#3b2312" stroke-width="0.8"/><circle cx="14.6" cy="11.2" r="0.6" fill="#1e120a"/>' +
    '<ellipse cx="12" cy="15.3" rx="1.6" ry="2.1" fill="#7d1f24" stroke="#3b120e" stroke-width="0.85"/>' +
    '<ellipse cx="5.2" cy="14.8" rx="1.7" ry="2.6" fill="#f0c495" stroke="#5c391d" stroke-width="0.85"/>' +
    '<ellipse cx="18.8" cy="14.8" rx="1.7" ry="2.6" fill="#f0c495" stroke="#5c391d" stroke-width="0.85"/>' +
    '<path d="M4.2 5l1.6 1.8M19.8 5l-1.6 1.8M12 2.2v2" stroke="#ff5252" stroke-width="1.5" stroke-linecap="round"/>',

  // 20. Raspberry — playful cheek puff sticking out pink tongue
  raspberry:
    '<circle cx="12" cy="11.8" r="7.2" fill="#f2c693" stroke="#5c391d" stroke-width="1.05"/>' +
    '<path d="M6.2 9c1.2-2.7 3.5-3.9 5.8-3.9 2.5 0 4.7 1.4 5.6 3.9-2.5-1.1-7.6-1.2-11.4 0z" fill="#633e20"/>' +
    '<path d="M7.9 10.7l2.5 1-2.5 1M16.1 10.7l-2.5 1 2.5 1" stroke="#3b2312" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>' +
    '<path d="M8.6 14.4h6.8" stroke="#3b2312" stroke-width="1.2" stroke-linecap="round"/>' +
    '<path d="M10.1 14.4h3.8v3.1a1.9 1.9 0 0 1-3.8 0v-3.1z" fill="#e85878" stroke="#7d1c34" stroke-width="0.85"/>' +
    '<path d="M12 14.6v2.7" stroke="#a62947" stroke-width="0.7"/>',

  // 21. Clap — two detailed hands clapping with crisp golden burst lines
  clap:
    '<path d="M5.2 14.6l4.4-5.4c.7-.9 2-.8 2.5.1l.4.8-4.2 5.4c-.7.9-2 .9-2.8.2l-.3-1.1z" fill="#f0c495" stroke="#5c391d" stroke-width="0.9"/>' +
    '<path d="M8 17.4l4.8-5.8c.7-.8 2-.7 2.4.2l.4 1.1-4.8 5.8c-.7.9-2 .9-2.7.1l-.1-1.4z" fill="#e2b07d" stroke="#5c391d" stroke-width="0.9"/>' +
    '<path d="M11.6 14.8l4.4-5.2c.7-.9 2-.9 2.7-.1l.6 1.1-4.6 5.6c-.8.9-2 .9-2.8.1l-.3-1.5z" fill="#f0c495" stroke="#5c391d" stroke-width="0.9"/>' +
    '<path d="M8.2 4.6l1.3 2.1M12.2 3.2v2.4M16.4 4.8l-1.5 2M19.4 9.5h-2.1" stroke="#ffd966" stroke-width="1.5" stroke-linecap="round"/>',

  // 22. Salute — crisp knight in steel helm performing formal brow salute
  salute:
    '<path d="M7.6 8.2a4.4 4.4 0 0 1 8.8 0v2.6H7.6V8.2z" fill="#cfd9e6" stroke="#475569" stroke-width="0.95"/>' +
    '<path d="M12 3.6c1.1-1.5 3.4-1.5 4.2-.2-1.2.4-2.4.8-4.2.2z" fill="#d93838"/>' +
    '<rect x="8.8" y="9.4" width="6.4" height="2.4" rx="0.6" fill="#f0c495" stroke="#472d18" stroke-width="0.7"/>' +
    '<path d="M6.8 13.4c0-.9.8-1.4 1.8-1.4h6.8c1 0 1.8.5 1.8 1.4l.6 7.4H6.2l.6-7.4z" fill="#8b9db5" stroke="#3b4859" stroke-width="0.95"/>' +
    '<path d="M12 12v8.8" stroke="#f3ca5a" stroke-width="1.3"/>' +
    '<path d="M17.4 15.8l2-4.6-4.2-2.2" stroke="#f0c495" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',

  // 23. Flap — comical flapping chicken-wing arms with floating feathers
  flap:
    '<circle cx="12" cy="6.6" r="2.9" fill="#f0c495" stroke="#472d18" stroke-width="0.9"/>' +
    '<path d="M9.1 10.8c0-.7.6-1.2 1.4-1.2h3c.8 0 1.4.5 1.4 1.2l.6 8.8H8.5l.6-8.8z" fill="#d49b3b" stroke="#6e4a12" stroke-width="0.9"/>' +
    '<path d="M8.8 11.4L4.2 9.4l2.4 3.6M15.2 11.4l4.6-2-2.4 3.6" stroke="#f0c495" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" fill="none"/>' +
    '<path d="M3.4 6.2c1.2-.5 2.4-.2 3 .7M20.6 6.2c-1.2-.5-2.4-.2-3 .7M4.5 15.2l1.6-1.2M19.5 15.2l-1.6-1.2" stroke="#fff0c2" stroke-width="1.3" stroke-linecap="round" fill="none"/>',

  // 24. Slap Head — facepalm with palm on forehead & comic impact star
  slap_head:
    '<circle cx="11.2" cy="12.6" r="6.8" fill="#f0c495" stroke="#5c391d" stroke-width="1.05"/>' +
    '<path d="M5.6 9.8c1.1-2.6 3.3-3.7 5.6-3.7 2.4 0 4.4 1.3 5.4 3.7-2.4-1-7.3-1.1-11 0z" fill="#5e3a1e"/>' +
    '<path d="M7.9 14.2h1.9M12.8 14.2h1.9" stroke="#3b2312" stroke-width="1.2" stroke-linecap="round"/>' +
    '<path d="M9.6 16.5c1-.7 2.2-.7 3.2 0" stroke="#3b2312" stroke-width="1.1" stroke-linecap="round" fill="none"/>' +
    '<path d="M13.2 7.2l2.6 2.8c.7.7.6 1.9-.2 2.5l-1.4 1-3.3-3.3 1-1.6c.4-.8.8-1.2 1.3-1.4z" fill="#e5b17e" stroke="#472d18" stroke-width="0.9"/>' +
    '<path d="M17.2 3.2l.8 1.8 1.9.3-1.4 1.3.3 1.9-1.6-.9-1.6.9.3-1.9-1.4-1.3 1.9-.3z" fill="#ffd24d"/>',

  // 25. Idea — glowing golden eureka lantern/bulb above head with rays
  idea:
    '<path d="M12 5.4a4.9 4.9 0 0 0-3 8.8c.6.5 1 1.2 1 2h4c0-.8.4-1.5 1-2a4.9 4.9 0 0 0-3-8.8z" fill="#ffe270" stroke="#996b14" stroke-width="1"/>' +
    '<path d="M10.4 11.2c.5-1.1 1.2-1.8 1.6-2.4.4.6 1.1 1.3 1.6 2.4" stroke="#fff9d6" stroke-width="1.3" stroke-linecap="round" fill="none"/>' +
    '<rect x="9.8" y="16.4" width="4.4" height="2" rx="0.5" fill="#9aa8ba" stroke="#475569" stroke-width="0.7"/>' +
    '<rect x="10.4" y="18.6" width="3.2" height="1.6" rx="0.6" fill="#707e91"/>' +
    '<path d="M12 2v1.8M4.6 5.4l1.5 1.1M19.4 5.4l-1.5 1.1M3.4 10.6h2M18.6 10.6h2" stroke="#ffd966" stroke-width="1.5" stroke-linecap="round"/>',

  // 26. Stomp — heavy iron-shod medieval boot slamming down with dust shockwaves
  stomp:
    '<path d="M9 3.6h5.4v8.2l4.4 2.1c1 .5 1.5 1.4 1.5 2.5v1.4H7.6V5.2C7.6 4.3 8.2 3.6 9 3.6z" fill="#7a4e2c" stroke="#3b2312" stroke-width="1"/>' +
    '<rect x="7.6" y="15.8" width="12.7" height="2.2" rx="0.6" fill="#4a311e"/>' +
    '<rect x="8.8" y="6" width="5.6" height="1.7" fill="#c79538"/>' +
    '<path d="M3.2 19.6l2.4-1.4M6.6 21l1.6-1.5M20.8 19.6l-2.4-1.4M17.4 21l-1.6-1.5" stroke="#ffd966" stroke-width="1.5" stroke-linecap="round"/>',

  // 27. Flex — heroic muscular flexed arm with golden strength glint
  flex:
    '<path d="M5.2 18.4c0-3.2 2.4-6.4 6.2-6.8 1.5-.2 2.7.5 3.6 1.4l.8-3.8c.2-1.1-.3-2.1-1.2-2.6l-1.3-.7c-1-.5-1.2-1.9-.3-2.5.8-.6 1.9-.5 2.8.1l2.4 1.7c1.6 1.2 2.4 3.3 1.9 5.3l-1.4 5.6c-.6 2.5-2.8 4.2-5.4 4.2H7.6c-1.4 0-2.4-.8-2.4-1.9z" fill="#f0c495" stroke="#5c391d" stroke-width="1.05"/>' +
    '<path d="M9.2 14.6c1.4-1.1 3.3-1.1 4.6 0" stroke="#c48a58" stroke-width="1.4" stroke-linecap="round" fill="none"/>' +
    '<path d="M6.4 5l.8 1.8 1.9.3-1.4 1.3.3 1.9-1.6-.9-1.6.9.3-1.9-1.4-1.3 1.9-.3z" fill="#ffe066"/>',
};

// ============================================================================
// 105 BEVELED MEDIEVAL HUD CONTROL & INDICATOR SVGs (24x24 viewBox)
// ============================================================================

const HUD_BODIES: Record<HudIconName, string> = {
  // General Actions & Status
  close:
    '<path d="M6.2 6.2l11.6 11.6M17.8 6.2L6.2 17.8" stroke="#f0d49c" stroke-width="2.5" stroke-linecap="round"/>' +
    '<path d="M6.2 6.2l11.6 11.6M17.8 6.2L6.2 17.8" stroke="#ff9c7a" stroke-width="1.1" stroke-linecap="round"/>',

  check:
    '<path d="M4.6 12.6l4.8 5L19.4 6.8" stroke="#4ce06b" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round" fill="none"/>' +
    '<path d="M4.6 12.6l4.8 5L19.4 6.8" stroke="#d8ffe0" stroke-width="0.9" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',

  cross:
    '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11" stroke="#eb4d4b" stroke-width="2.6" stroke-linecap="round"/>' +
    '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11" stroke="#ffd2d2" stroke-width="0.8" stroke-linecap="round"/>',

  warning:
    '<path d="M12 3L2.8 19.6h18.4L12 3z" fill="#f0a830" stroke="#7d4c0b" stroke-width="1.2" stroke-linejoin="round"/>' +
    '<path d="M12 8.6v5.2" stroke="#2d1906" stroke-width="2.1" stroke-linecap="round"/>' +
    '<circle cx="12" cy="16.8" r="1.25" fill="#2d1906"/>',

  info:
    '<circle cx="12" cy="12" r="9" fill="#3a7cc7" stroke="#b9d9ff" stroke-width="1.3"/>' +
    '<circle cx="12" cy="7.6" r="1.3" fill="#fff7e6"/>' +
    '<path d="M12 11v5.6" stroke="#fff7e6" stroke-width="2.2" stroke-linecap="round"/>',

  play:
    '<path d="M7.2 4.6L19.4 12 7.2 19.4V4.6z" fill="#e8bf5a" stroke="#785110" stroke-width="1.2" stroke-linejoin="round"/>' +
    '<path d="M8.6 7.2L16.4 12 8.6 16.8V7.2z" fill="#fff0b5" fill-opacity="0.45"/>',

  pause:
    '<rect x="6" y="4.8" width="4.4" height="14.4" rx="1" fill="#e8bf5a" stroke="#785110" stroke-width="1.1"/>' +
    '<rect x="13.6" y="4.8" width="4.4" height="14.4" rx="1" fill="#e8bf5a" stroke="#785110" stroke-width="1.1"/>',

  reset:
    '<path d="M6.2 8.6A7 7 0 1 1 5.4 14" stroke="#f0c766" stroke-width="2.2" stroke-linecap="round" fill="none"/>' +
    '<path d="M4.2 5.2l1.2 4.4 4.4-1.2" stroke="#f0c766" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',

  refresh:
    '<path d="M18.4 8.2A7 7 0 0 0 6.2 7.4M5.6 15.8a7 7 0 0 0 12.2.8" stroke="#cfd9e6" stroke-width="2.1" stroke-linecap="round" fill="none"/>' +
    '<path d="M18.8 4.4v4.2h-4.2M5.2 19.6v-4.2h4.2" stroke="#f3ca5a" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',

  pin:
    '<path d="M15.2 4.2l4.6 4.6-2 2-1.4-.4-3.4 3.4.6 2.8-1.6 1.6-3.2-3.2-4 4-.9-.9 4-4-3.2-3.2 1.6-1.6 2.8.6 3.4-3.4-.4-1.4 2-2z" fill="#f0c766" stroke="#734b12" stroke-width="1" stroke-linejoin="round"/>',

  unpin:
    '<path d="M15.2 4.2l4.6 4.6-2 2-1.4-.4-3.4 3.4.6 2.8-1.6 1.6-3.2-3.2-4 4-.9-.9 4-4-3.2-3.2 1.6-1.6 2.8.6 3.4-3.4-.4-1.4 2-2z" fill="#9aa8ba" stroke="#475569" stroke-width="1"/>' +
    '<path d="M4.5 4.5l15 15" stroke="#eb4d4b" stroke-width="2.2" stroke-linecap="round"/>',

  collapse:
    '<path d="M6.5 14.5L12 9l5.5 5.5" stroke="#f0d49c" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',

  expand:
    '<path d="M6.5 9.5L12 15l5.5-5.5" stroke="#f0d49c" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',

  chevronDown:
    '<path d="M6.5 9.2L12 14.8l5.5-5.6" stroke="#f0d49c" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',

  chevronUp:
    '<path d="M6.5 14.8L12 9.2l5.5 5.6" stroke="#f0d49c" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',

  chevronLeft:
    '<path d="M14.8 6.5L9.2 12l5.6 5.5" stroke="#f0d49c" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',

  chevronRight:
    '<path d="M9.2 6.5L14.8 12l-5.6 5.5" stroke="#f0d49c" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',

  // Settings, Display, Audio, Controls, Account
  settings:
    '<path d="M10.4 3.2h3.2l.6 2.4 2 .9 2.1-1.3 2.3 2.3-1.3 2.1.9 2 2.4.6v3.2l-2.4.6-.9 2 1.3 2.1-2.3 2.3-2.1-1.3-2 .9-.6 2.4h-3.2l-.6-2.4-2-.9-2.1 1.3-2.3-2.3 1.3-2.1-.9-2-2.4-.6v-3.2l2.4-.6.9-2-1.3-2.1 2.3-2.3 2.1 1.3 2-.9.6-2.4z" fill="#c7d2e0" stroke="#515f73" stroke-width="1"/>' +
    '<circle cx="12" cy="12" r="3.4" fill="#3a4554" stroke="#f0c766" stroke-width="1.2"/>',

  display:
    '<rect x="3" y="4.5" width="18" height="12" rx="1.6" fill="#2c4466" stroke="#cfd9e6" stroke-width="1.4"/>' +
    '<path d="M5 13.8l4-3.8 3.2 2.6 3.3-3.4 3.5 4.6H5z" fill="#5da6e8"/>' +
    '<path d="M9 19.5h6M12 16.5v3" stroke="#cfd9e6" stroke-width="1.8" stroke-linecap="round"/>',

  audio:
    '<path d="M4.5 9.2h3.8L13.5 5v14l-5.2-4.2H4.5V9.2z" fill="#e8bf5a" stroke="#734b12" stroke-width="1.1" stroke-linejoin="round"/>' +
    '<path d="M16.4 8.6a4.8 4.8 0 0 1 0 6.8M18.8 6.4a7.8 7.8 0 0 1 0 11.2" stroke="#8ad4ff" stroke-width="1.7" stroke-linecap="round" fill="none"/>',

  controls:
    '<rect x="2.8" y="6.8" width="18.4" height="10.4" rx="2.6" fill="#736657" stroke="#d9c6a3" stroke-width="1.2"/>' +
    '<path d="M7.6 10v4M5.6 12h4" stroke="#fff3d6" stroke-width="1.7" stroke-linecap="round"/>' +
    '<circle cx="15.8" cy="10.6" r="1.2" fill="#f3ca5a"/><circle cx="17.8" cy="13.2" r="1.2" fill="#eb5e55"/>',

  account:
    '<circle cx="12" cy="8" r="4" fill="#f0c495" stroke="#6b4423" stroke-width="1.1"/>' +
    '<path d="M4.8 19.8c.6-3.7 3.4-5.8 7.2-5.8s6.6 2.1 7.2 5.8H4.8z" fill="#467eb8" stroke="#1f4166" stroke-width="1.1"/>',

  sun:
    '<circle cx="12" cy="12" r="4.6" fill="#ffd966" stroke="#b87b16" stroke-width="1.1"/>' +
    '<path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M18.5 5.5l-1.7 1.7M7.2 16.8l-1.7 1.7" stroke="#ffdf7a" stroke-width="1.8" stroke-linecap="round"/>',

  moon:
    '<path d="M15.8 4.2a8 8 0 1 0 4 14.2A6.6 6.6 0 0 1 15.8 4.2z" fill="#e8d48b" stroke="#856b24" stroke-width="1.1"/>' +
    '<circle cx="16.8" cy="8.2" r="1" fill="#fff6cc"/>',

  roof:
    '<path d="M3 12.2L12 4.6l9 7.6" stroke="#d96b43" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" fill="none"/>' +
    '<path d="M6 11.4v8.2h12v-8.2L12 6.4 6 11.4z" fill="#b8986b" stroke="#5e4628" stroke-width="1.1"/>' +
    '<rect x="10.2" y="13.8" width="3.6" height="5.8" fill="#5e3a1e"/>',

  sky:
    '<path d="M7.2 17.5a4 4 0 0 1-.4-7.9A5.4 5.4 0 0 1 17 8.4a3.8 3.8 0 0 1 .6 7.5H7.2z" fill="#a8dcff" stroke="#3c7eb8" stroke-width="1.1"/>' +
    '<circle cx="17.8" cy="6.6" r="2.2" fill="#ffe066"/>',

  volumeHigh:
    '<path d="M4 9.2h3.8L13 5v14l-5.2-4.2H4V9.2z" fill="#e8bf5a" stroke="#734b12" stroke-width="1.1" stroke-linejoin="round"/>' +
    '<path d="M16 8.6a4.8 4.8 0 0 1 0 6.8M18.6 6.2a8 8 0 0 1 0 11.6" stroke="#72d8ff" stroke-width="1.7" stroke-linecap="round" fill="none"/>',

  volumeLow:
    '<path d="M5 9.2h3.8L14 5v14l-5.2-4.2H5V9.2z" fill="#e8bf5a" stroke="#734b12" stroke-width="1.1" stroke-linejoin="round"/>' +
    '<path d="M17.2 9a4.4 4.4 0 0 1 0 6" stroke="#72d8ff" stroke-width="1.8" stroke-linecap="round" fill="none"/>',

  volumeMute:
    '<path d="M4 9.2h3.8L13 5v14l-5.2-4.2H4V9.2z" fill="#9aa6b5" stroke="#475569" stroke-width="1.1" stroke-linejoin="round"/>' +
    '<path d="M16 9l4.8 6M20.8 9L16 15" stroke="#eb4d4b" stroke-width="2.1" stroke-linecap="round"/>',

  musicNote:
    '<path d="M9.6 17V6.2l9.2-2v10.2" stroke="#f0c766" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" fill="none"/>' +
    '<ellipse cx="7.4" cy="17.4" rx="2.6" ry="2" fill="#f0c766" stroke="#734b12" stroke-width="0.9"/>' +
    '<ellipse cx="16.6" cy="14.8" rx="2.6" ry="2" fill="#f0c766" stroke="#734b12" stroke-width="0.9"/>',

  loop:
    '<path d="M17 6.8H8.4a4.2 4.2 0 0 0-4.2 4.2v1M7 17.2h8.6a4.2 4.2 0 0 0 4.2-4.2v-1" stroke="#7ad98c" stroke-width="2" stroke-linecap="round" fill="none"/>' +
    '<path d="M14.8 4.4l2.8 2.4-2.8 2.4M9.2 14.8l-2.8 2.4 2.8 2.4" stroke="#7ad98c" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',

  shuffle:
    '<path d="M4.5 7.5h3.2l7.6 9h4.2M4.5 16.5h3.2l2.4-2.9M13.5 9.8l1.8-2.3h4.2" stroke="#9cd4ff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>' +
    '<path d="M17.4 5.3l2.4 2.2-2.4 2.2M17.4 14.3l2.4 2.2-2.4 2.2" stroke="#9cd4ff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',

  autoMode:
    '<circle cx="12" cy="12" r="8.4" fill="#2e6b40" stroke="#9ce8aa" stroke-width="1.3"/>' +
    '<path d="M8.6 15.8L12 7.2l3.4 8.6M9.8 13.2h4.4" stroke="#fff7df" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',

  manualMode:
    '<circle cx="12" cy="12" r="8.4" fill="#6b4e24" stroke="#f0c766" stroke-width="1.3"/>' +
    '<path d="M8.2 15.8V8.2l3.8 4.8 3.8-4.8v7.6" stroke="#fff7df" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',

  lock:
    '<path d="M8 10.6V8a4 4 0 0 1 8 0v2.6" stroke="#cfd9e6" stroke-width="2.1" stroke-linecap="round" fill="none"/>' +
    '<rect x="5.4" y="10.4" width="13.2" height="9.4" rx="1.8" fill="#c98e32" stroke="#6b450f" stroke-width="1.1"/>' +
    '<circle cx="12" cy="14.6" r="1.4" fill="#3b230a"/><path d="M12 15.6v2.1" stroke="#3b230a" stroke-width="1.5" stroke-linecap="round"/>',

  unlock:
    '<path d="M8 10.6V7.8a4 4 0 0 1 7.6-1.6" stroke="#cfd9e6" stroke-width="2.1" stroke-linecap="round" fill="none"/>' +
    '<rect x="5.4" y="10.4" width="13.2" height="9.4" rx="1.8" fill="#47a85c" stroke="#1e542a" stroke-width="1.1"/>' +
    '<circle cx="12" cy="14.6" r="1.4" fill="#163b1e"/><path d="M12 15.6v2.1" stroke="#163b1e" stroke-width="1.5" stroke-linecap="round"/>',

  desktop:
    '<rect x="3" y="4.5" width="18" height="12" rx="1.5" fill="#3a4c63" stroke="#d5dfed" stroke-width="1.4"/>' +
    '<path d="M8.5 19.5h7M12 16.5v3" stroke="#d5dfed" stroke-width="1.8" stroke-linecap="round"/>',

  mobile:
    '<rect x="7" y="3" width="10" height="18" rx="2" fill="#3a4c63" stroke="#d5dfed" stroke-width="1.4"/>' +
    '<circle cx="12" cy="18.2" r="1" fill="#f0c766"/>',

  fixedMode:
    '<rect x="3.5" y="4.5" width="17" height="15" rx="1.4" fill="#544636" stroke="#e0c796" stroke-width="1.4"/>' +
    '<rect x="5.4" y="6.4" width="8.6" height="7.4" fill="#2c5985"/>' +
    '<rect x="14.8" y="6.4" width="3.8" height="11.2" fill="#826d52"/>' +
    '<rect x="5.4" y="14.6" width="8.6" height="3" fill="#a8906e"/>',

  resizableMode:
    '<rect x="3.5" y="4.5" width="17" height="15" rx="1.4" fill="#2c5985" stroke="#e0c796" stroke-width="1.4"/>' +
    '<path d="M6.5 9.5V6.8h2.7M17.5 14.5v2.7h-2.7M6.8 6.8l3.6 3.6M17.2 17.2l-3.6-3.6" stroke="#ffe066" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',

  fullscreen:
    '<path d="M4.5 9V4.5H9M15 4.5h4.5V9M19.5 15v4.5H15M9 19.5H4.5V15" stroke="#f0d49c" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',

  logout:
    '<path d="M10.5 4.5H5.8a1.6 1.6 0 0 0-1.6 1.6v11.8a1.6 1.6 0 0 0 1.6 1.6h4.7" stroke="#d9c6a3" stroke-width="2" stroke-linecap="round" fill="none"/>' +
    '<path d="M10 12h9.2M16 8.2L19.8 12 16 15.8" stroke="#eb5757" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',

  shield:
    '<path d="M12 2.8L4.8 5.6v6c0 4.8 3.1 8.4 7.2 9.8 4.1-1.4 7.2-5 7.2-9.8v-6L12 2.8z" fill="#3d82c7" stroke="#dbe5f2" stroke-width="1.3"/>' +
    '<path d="M9.4 11.8l2 2.1 3.8-4.2" stroke="#fff7df" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',

  crown:
    '<path d="M3.4 17.2L5 7.4l4.4 4.2L12 5.4l2.6 6.2L19 7.4l1.6 9.8H3.4z" fill="#f3ca5a" stroke="#855a12" stroke-width="1.1" stroke-linejoin="round"/>' +
    '<rect x="3.8" y="17.2" width="16.4" height="2.4" rx="0.8" fill="#d9a12b" stroke="#855a12" stroke-width="0.9"/>' +
    '<circle cx="12" cy="14.2" r="1.2" fill="#e03a48"/>',

  // Spectator HUD
  eyeOff:
    '<path d="M3.2 12c2.2-3.8 5.4-5.6 8.8-5.6s6.6 1.8 8.8 5.6c-2.2 3.8-5.4 5.6-8.8 5.6S5.4 15.8 3.2 12z" fill="#2d3b4e" stroke="#9ec5eb" stroke-width="1.4"/>' +
    '<circle cx="12" cy="12" r="2.6" fill="#63b3ed"/>' +
    '<path d="M4.2 4.2l15.6 15.6" stroke="#ff7a70" stroke-width="2.2" stroke-linecap="round"/>',

  wings:
    '<path d="M12 14.5C9.8 11.4 6.2 8.2 2.8 7c.8 3 2.3 5.5 4.4 6.8-1.4.4-2.6.3-3.6 0 1.4 2.2 4.2 3.6 8.4 3.4 4.2.2 7-1.2 8.4-3.4-1 .3-2.2.4-3.6 0 2.1-1.3 3.6-3.8 4.4-6.8-3.4 1.2-7 4.4-9.2 7.5z" fill="#e8eef7" stroke="#627894" stroke-width="1.1" stroke-linejoin="round"/>' +
    '<circle cx="12" cy="14.2" r="2.1" fill="#f3ca5a" stroke="#855a12" stroke-width="0.8"/>',

  stairs:
    '<path d="M4 19.5h4.5v-4.2H13V11h4.5V6.8H20v12.7H4z" fill="#b8a58b" stroke="#524333" stroke-width="1.1" stroke-linejoin="round"/>' +
    '<path d="M5 10.6l5.5-5.5M7 5.1h3.5v3.5" stroke="#ffe066" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',

  landDown:
    '<path d="M12 4v11.6M7.6 11.4L12 16l4.4-4.6" stroke="#76e38f" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" fill="none"/>' +
    '<path d="M4.5 19.2h15" stroke="#d9c6a3" stroke-width="2.2" stroke-linecap="round"/>',

  // Chatbox
  send:
    '<path d="M3.6 11.6L20 4.6l-4.2 15-3.4-5.4-8.8-2.6z" fill="#f0c766" stroke="#785110" stroke-width="1.1" stroke-linejoin="round"/>' +
    '<path d="M12.4 14.2L20 4.6" stroke="#785110" stroke-width="1.1"/>',

  chatAll:
    '<path d="M4 5.5h16a1.5 1.5 0 0 1 1.5 1.5v8.5A1.5 1.5 0 0 1 20 17H9.6l-4.2 3v-3H4a1.5 1.5 0 0 1-1.5-1.5V7A1.5 1.5 0 0 1 4 5.5z" fill="#e8d4a2" stroke="#6e532b" stroke-width="1.1"/>' +
    '<path d="M7 9.6h10M7 12.8h7" stroke="#4a3519" stroke-width="1.5" stroke-linecap="round"/>',

  chatGame:
    '<path d="M4 5.5h16a1.5 1.5 0 0 1 1.5 1.5v8.5A1.5 1.5 0 0 1 20 17H9.6l-4.2 3v-3H4a1.5 1.5 0 0 1-1.5-1.5V7A1.5 1.5 0 0 1 4 5.5z" fill="#c9d6e8" stroke="#43546b" stroke-width="1.1"/>' +
    '<path d="M9.5 13.8l5-5M11.6 8.8h2.9v2.9" stroke="#2c3e50" stroke-width="1.6" stroke-linecap="round" fill="none"/>',

  chatPublic:
    '<path d="M4 5.5h16a1.5 1.5 0 0 1 1.5 1.5v8.5A1.5 1.5 0 0 1 20 17H9.6l-4.2 3v-3H4a1.5 1.5 0 0 1-1.5-1.5V7A1.5 1.5 0 0 1 4 5.5z" fill="#77b6f2" stroke="#255485" stroke-width="1.1"/>' +
    '<circle cx="8.8" cy="11.2" r="1.2" fill="#fff"/><circle cx="12" cy="11.2" r="1.2" fill="#fff"/><circle cx="15.2" cy="11.2" r="1.2" fill="#fff"/>',

  chatPrivate:
    '<path d="M4 5.5h16a1.5 1.5 0 0 1 1.5 1.5v8.5A1.5 1.5 0 0 1 20 17H9.6l-4.2 3v-3H4a1.5 1.5 0 0 1-1.5-1.5V7A1.5 1.5 0 0 1 4 5.5z" fill="#63d8e6" stroke="#1e6a75" stroke-width="1.1"/>' +
    '<circle cx="12" cy="11.2" r="2.1" fill="#184952"/>',

  chatClan:
    '<path d="M4 5.5h16a1.5 1.5 0 0 1 1.5 1.5v8.5A1.5 1.5 0 0 1 20 17H9.6l-4.2 3v-3H4a1.5 1.5 0 0 1-1.5-1.5V7A1.5 1.5 0 0 1 4 5.5z" fill="#e69249" stroke="#7d4414" stroke-width="1.1"/>' +
    '<path d="M12 8l1.2 2.4 2.6.4-1.9 1.8.4 2.6L12 14l-2.3 1.2.4-2.6-1.9-1.8 2.6-.4z" fill="#fff3c4"/>',

  chatTrade:
    '<path d="M4 5.5h16a1.5 1.5 0 0 1 1.5 1.5v8.5A1.5 1.5 0 0 1 20 17H9.6l-4.2 3v-3H4a1.5 1.5 0 0 1-1.5-1.5V7A1.5 1.5 0 0 1 4 5.5z" fill="#c78ae8" stroke="#5b2c78" stroke-width="1.1"/>' +
    '<path d="M8 10h8M14 8l2 2-2 2M16 13.4H8M10 11.4l-2 2 2 2" stroke="#fff5ff" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',

  report:
    '<path d="M6.4 4v16.5" stroke="#d9c6a3" stroke-width="2" stroke-linecap="round"/>' +
    '<path d="M7.2 4.6h11.6l-2.8 4.4 2.8 4.4H7.2V4.6z" fill="#dc4444" stroke="#751717" stroke-width="1" stroke-linejoin="round"/>',

  // Minimap & World Map
  zoomIn:
    '<circle cx="10.5" cy="10.5" r="6.4" fill="#2c3e52" stroke="#e0c796" stroke-width="1.7"/>' +
    '<path d="M15.4 15.4L20 20" stroke="#e0c796" stroke-width="2.3" stroke-linecap="round"/>' +
    '<path d="M10.5 7.6v5.8M7.6 10.5h5.8" stroke="#76e38f" stroke-width="1.9" stroke-linecap="round"/>',

  zoomOut:
    '<circle cx="10.5" cy="10.5" r="6.4" fill="#2c3e52" stroke="#e0c796" stroke-width="1.7"/>' +
    '<path d="M15.4 15.4L20 20" stroke="#e0c796" stroke-width="2.3" stroke-linecap="round"/>' +
    '<path d="M7.6 10.5h5.8" stroke="#ffd27d" stroke-width="1.9" stroke-linecap="round"/>',

  recenter:
    '<circle cx="12" cy="12" r="5.6" fill="none" stroke="#e0c796" stroke-width="1.8"/>' +
    '<circle cx="12" cy="12" r="2" fill="#ffe066"/>' +
    '<path d="M12 3v3.2M12 17.8V21M3 12h3.2M17.8 12H21" stroke="#e0c796" stroke-width="1.8" stroke-linecap="round"/>',

  compass:
    '<circle cx="12" cy="12" r="9" fill="#3a2f22" stroke="#d9b25f" stroke-width="1.5"/>' +
    '<path d="M12 4.4l2.4 7.6H9.6L12 4.4z" fill="#e04343"/>' +
    '<path d="M12 19.6L9.6 12h4.8L12 19.6z" fill="#dce4f0"/>' +
    '<circle cx="12" cy="12" r="1.4" fill="#f3ca5a"/>',

  worldMap:
    '<path d="M3.2 6l5.6-2 6.4 2 5.6-2v14l-5.6 2-6.4-2-5.6 2V6z" fill="#e6cfa0" stroke="#6e4e24" stroke-width="1.2" stroke-linejoin="round"/>' +
    '<path d="M8.8 4v14M15.2 6v14" stroke="#8f6b36" stroke-width="1"/>' +
    '<circle cx="12" cy="11.4" r="1.8" fill="#d94545"/>',

  pinMarker:
    '<path d="M12 2.8c-3.8 0-6.8 3-6.8 6.7 0 5.1 6.8 11.7 6.8 11.7s6.8-6.6 6.8-11.7c0-3.7-3-6.7-6.8-6.7z" fill="#e8524a" stroke="#751c17" stroke-width="1.1"/>' +
    '<circle cx="12" cy="9.4" r="2.4" fill="#fff2d6"/>',

  pathRoute:
    '<circle cx="6.2" cy="18" r="2.6" fill="#4cd964" stroke="#185926" stroke-width="1"/>' +
    '<circle cx="17.8" cy="6" r="2.6" fill="#ffd966" stroke="#855a12" stroke-width="1"/>' +
    '<path d="M8.4 16.4c4.2-1.8 1.4-6.2 7.2-8.8" stroke="#5ed8ff" stroke-width="2.1" stroke-linecap="round" stroke-dasharray="2.6 2.1" fill="none"/>',

  questStar:
    '<path d="M12 2.6l2.6 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.4l-5.3 2.9 1.1-6.1-4.5-4.2 6.1-.8L12 2.6z" fill="#4aa8ff" stroke="#174d85" stroke-width="1.1" stroke-linejoin="round"/>' +
    '<path d="M12 6l1.4 3.2 3.4.5-2.5 2.4.6 3.4L12 14l-2.9 1.5.6-3.4-2.5-2.4 3.4-.5z" fill="#d4edff"/>',

  // RuneLite Hub & Utility Icons
  search:
    '<circle cx="10.4" cy="10.4" r="6.2" fill="none" stroke="#f0d49c" stroke-width="2"/>' +
    '<path d="M15.2 15.2l4.8 4.8" stroke="#f0d49c" stroke-width="2.3" stroke-linecap="round"/>',

  filter:
    '<path d="M3.6 5.2h16.8l-6.4 7.4v5.6l-4 1.6v-7.2L3.6 5.2z" fill="#c9a86a" stroke="#5e441c" stroke-width="1.1" stroke-linejoin="round"/>',

  trash:
    '<path d="M5 7h14M9 7V4.8h6V7" stroke="#e0c796" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>' +
    '<path d="M6.8 7l1 12.6h8.4l1-12.6H6.8z" fill="#9c4242" stroke="#4f1b1b" stroke-width="1.1"/>' +
    '<path d="M10.2 10.2v6.6M13.8 10.2v6.6" stroke="#f5d4d4" stroke-width="1.4" stroke-linecap="round"/>',

  exportIcon:
    '<path d="M12 14.5V4.4M8.2 8.2L12 4.4l3.8 3.8" stroke="#76e38f" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" fill="none"/>' +
    '<path d="M4.8 14.2v4.6a1.4 1.4 0 0 0 1.4 1.4h11.6a1.4 1.4 0 0 0 1.4-1.4v-4.6" stroke="#d9c6a3" stroke-width="1.9" stroke-linecap="round" fill="none"/>',

  importIcon:
    '<path d="M12 4.4v10.1M8.2 10.8L12 14.6l3.8-3.8" stroke="#6cc8ff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" fill="none"/>' +
    '<path d="M4.8 14.2v4.6a1.4 1.4 0 0 0 1.4 1.4h11.6a1.4 1.4 0 0 0 1.4-1.4v-4.6" stroke="#d9c6a3" stroke-width="1.9" stroke-linecap="round" fill="none"/>',

  palette:
    '<path d="M12 3.2a8.8 8.8 0 1 0 0 17.6c1.5 0 2.4-.9 2.4-2 0-.6-.2-1-.4-1.4-.3-.5 0-1.1.6-1.1h2c2.3 0 4.2-1.8 4.2-4.3 0-4.9-3.9-8.8-8.8-8.8z" fill="#d9b47a" stroke="#63451d" stroke-width="1.1"/>' +
    '<circle cx="7.8" cy="10.4" r="1.4" fill="#e04343"/>' +
    '<circle cx="10.8" cy="7.4" r="1.4" fill="#ffe066"/>' +
    '<circle cx="15" cy="8.2" r="1.4" fill="#4cd964"/>' +
    '<circle cx="16.4" cy="12" r="1.4" fill="#4aa8ff"/>',

  tag:
    '<path d="M3.8 11.8V4.6h7.2l8.8 8.8-6.4 6.4-9.6-8z" fill="#e6b95c" stroke="#734b12" stroke-width="1.1" stroke-linejoin="round"/>' +
    '<circle cx="8" cy="8.4" r="1.4" fill="#4a310d"/>',

  clock:
    '<circle cx="12" cy="12" r="8.6" fill="#3a3329" stroke="#e8bf5a" stroke-width="1.6"/>' +
    '<path d="M12 7.2V12l3.6 2.2" stroke="#fff3d1" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',

  skull:
    '<path d="M12 3.2c-4.3 0-7.4 3-7.4 6.9 0 2.4 1.1 4.4 2.8 5.5v2.8h9.2v-2.8c1.7-1.1 2.8-3.1 2.8-5.5 0-3.9-3.1-6.9-7.4-6.9z" fill="#e8e2d3" stroke="#4d453a" stroke-width="1.1"/>' +
    '<circle cx="9.2" cy="10.8" r="1.7" fill="#2b241d"/>' +
    '<circle cx="14.8" cy="10.8" r="1.7" fill="#2b241d"/>' +
    '<path d="M11.2 14.2l.8-1.4.8 1.4h-1.6zM9.8 18.4v-1.8M12 18.4v-1.8M14.2 18.4v-1.8" stroke="#4d453a" stroke-width="1.1" stroke-linecap="round"/>',

  lootBag:
    '<path d="M8.8 6.4l-1.4-2.4h9.2l-1.4 2.4H8.8z" fill="#b88437" stroke="#5c3d10" stroke-width="0.9"/>' +
    '<path d="M8.6 6.8h6.8c2.6 2.4 4.2 5.4 4.2 8.4 0 3.2-2.2 5.2-7.6 5.2s-7.6-2-7.6-5.2c0-3 1.6-6 4.2-8.4z" fill="#c79544" stroke="#5c3d10" stroke-width="1.1"/>' +
    '<circle cx="12" cy="13.6" r="2.6" fill="#ffd966" stroke="#855a12" stroke-width="0.9"/>',

  calc:
    '<rect x="4.8" y="3" width="14.4" height="18" rx="1.8" fill="#595043" stroke="#d9c6a3" stroke-width="1.2"/>' +
    '<rect x="7" y="5.2" width="10" height="4" rx="0.6" fill="#7fc78c" stroke="#2c5935" stroke-width="0.8"/>' +
    '<circle cx="8.4" cy="12.2" r="1.1" fill="#f0d49c"/><circle cx="12" cy="12.2" r="1.1" fill="#f0d49c"/><circle cx="15.6" cy="12.2" r="1.1" fill="#f0d49c"/>' +
    '<circle cx="8.4" cy="15.4" r="1.1" fill="#f0d49c"/><circle cx="12" cy="15.4" r="1.1" fill="#f0d49c"/><circle cx="15.6" cy="15.4" r="1.1" fill="#f0a848"/>' +
    '<circle cx="8.4" cy="18.4" r="1.1" fill="#f0d49c"/><circle cx="12" cy="18.4" r="1.1" fill="#f0d49c"/><circle cx="15.6" cy="18.4" r="1.1" fill="#f0a848"/>',

  plugins:
    '<path d="M14.8 4.4a4.6 4.6 0 0 0-5.4 6.2L4.2 15.8a2.1 2.1 0 1 0 3 3l5.2-5.2a4.6 4.6 0 0 0 6.2-5.4l-2.6 2.6-2.4-2.4 2.6-2.6a4.4 4.4 0 0 0-1.4-1.4z" fill="#cfd9e6" stroke="#475569" stroke-width="1.1" stroke-linejoin="round"/>' +
    '<circle cx="6.2" cy="17.8" r="0.9" fill="#f3ca5a"/>',

  // Combat Styles & Equipment Tab
  swordAccurate:
    '<path d="M19.4 4.6l-4.2.8-6.6 6.6 3.4 3.4 6.6-6.6.8-4.2z" fill="#dce6f2" stroke="#4f6178" stroke-width="0.9"/>' +
    '<path d="M6.4 10.6l7 7-1.4 1.4-2.1-2.1-2.8 2.8-2.2-2.2 2.8-2.8-2.7-2.7z" fill="#e0a93e" stroke="#6e4810" stroke-width="0.8"/>' +
    '<circle cx="17.5" cy="16.5" r="3" fill="none" stroke="#ffd966" stroke-width="1.4"/><circle cx="17.5" cy="16.5" r="1" fill="#ff5e57"/>',

  swordAggressive:
    '<path d="M19.6 4.2l-4.4.8-6.8 6.8 3.6 3.6 6.8-6.8.8-4.4z" fill="#f2d6d6" stroke="#852626" stroke-width="0.95"/>' +
    '<path d="M6.2 10.8l7 7-1.4 1.4-2-2-2.8 2.8-2.2-2.2 2.8-2.8-2.8-2.8z" fill="#d94444" stroke="#6b1616" stroke-width="0.85"/>' +
    '<path d="M4.2 5.4l3 1.4M6.4 3.2l1.4 3" stroke="#ff9933" stroke-width="1.5" stroke-linecap="round"/>',

  swordDefensive:
    '<path d="M18.6 4.6l-3.6.7-5.6 5.6 2.8 2.8 5.6-5.6.8-3.5z" fill="#cfd9e6" stroke="#475569" stroke-width="0.9"/>' +
    '<path d="M10.4 9.8L4.8 12v4.6c0 3.3 2.3 5.8 5.6 6.6 3.3-.8 5.6-3.3 5.6-6.6V12l-5.6-2.2z" fill="#3a86cf" stroke="#dbe5f2" stroke-width="1.2"/>',

  swordControlled:
    '<path d="M19 4.4l-4 .8-6.4 6.4 3.2 3.2 6.4-6.4.8-4z" fill="#dce6f2" stroke="#475569" stroke-width="0.9"/>' +
    '<path d="M5 4.4l4 .8 6.4 6.4-3.2 3.2-6.4-6.4-.8-4z" fill="#b8c9de" stroke="#475569" stroke-width="0.9"/>' +
    '<path d="M6.8 14.8l2.4 2.4-2.8 2.8-2.4-2.4zM17.2 14.8l-2.4 2.4 2.8 2.8 2.4-2.4z" fill="#e0a93e"/>',

  bowRapid:
    '<path d="M6.2 4.2C11.8 6.4 15.6 10.2 17.8 17.8" stroke="#c88d48" stroke-width="2.4" stroke-linecap="round" fill="none"/>' +
    '<path d="M6.2 4.2l11.6 13.6" stroke="#d5dce8" stroke-width="1"/>' +
    '<path d="M4.6 16.4L17 4M7.4 19.4l12.4-12.4" stroke="#b37c3e" stroke-width="1.6" stroke-linecap="round"/>' +
    '<path d="M17.8 3.2l-3.4.8 2.6 2.6.8-3.4zM20.6 6.2l-3.4.8 2.6 2.6.8-3.4z" fill="#dce6f2"/>',

  bowLongrange:
    '<path d="M5.6 4.4C11 6.6 14.6 10.4 16.8 17.8" stroke="#c88d48" stroke-width="2.3" stroke-linecap="round" fill="none"/>' +
    '<path d="M5.6 4.4l11.2 13.4" stroke="#d5dce8" stroke-width="1"/>' +
    '<path d="M4.4 18.6L19.4 3.6" stroke="#b37c3e" stroke-width="1.8" stroke-linecap="round"/>' +
    '<path d="M20.4 2.6l-4 .9 3.1 3.1.9-4z" fill="#72d8ff"/>' +
    '<circle cx="17.8" cy="17.8" r="2.8" fill="none" stroke="#ffd966" stroke-width="1.2"/>',

  magicCast:
    '<path d="M5.4 19.4L15 9.8" stroke="#9e6d36" stroke-width="2.4" stroke-linecap="round"/>' +
    '<circle cx="16.8" cy="7.6" r="3.4" fill="#52b8ff" stroke="#d4f1ff" stroke-width="1.1"/>' +
    '<path d="M16.8 2.2v1.6M21.8 7.6h-1.6M20.4 4l-1.1 1.1" stroke="#ffe066" stroke-width="1.4" stroke-linecap="round"/>',

  specialAttack:
    '<path d="M13.6 2.6L5.4 13h5.8l-1.6 8.4L18.6 11h-5.8l.8-8.4z" fill="#ffd94a" stroke="#99640c" stroke-width="1.1" stroke-linejoin="round"/>' +
    '<path d="M12.4 5.8L7.8 11.8h4.2l-.8 5.2 4.8-5.8h-4.2l.6-5.4z" fill="#fff7cc"/>',

  autoRetaliate:
    '<path d="M18.6 5.2l-3.6.7-5.8 5.8 2.8 2.8 5.8-5.8.8-3.5z" fill="#dce6f2" stroke="#475569" stroke-width="0.9"/>' +
    '<path d="M5.4 5.2l3.6.7 5.8 5.8-2.8 2.8-5.8-5.8-.8-3.5z" fill="#b8c9de" stroke="#475569" stroke-width="0.9"/>' +
    '<path d="M16.5 17.8a5.4 5.4 0 0 1-9.6-.8" stroke="#ff7a45" stroke-width="1.9" stroke-linecap="round" fill="none"/>' +
    '<path d="M5.6 16.4l1.2 2.8 2.6-1.4" stroke="#ff7a45" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',

  equipStats:
    '<path d="M7.6 5.2L12 3.8l4.4 1.4 3.2 2.8-2 3.4-1.6-1V19.6H8v-9.2l-1.6 1-2-3.4 3.2-2.8z" fill="#8b9db5" stroke="#3b4859" stroke-width="1.1" stroke-linejoin="round"/>' +
    '<path d="M12 6.8v10.6M9.6 10.6h4.8" stroke="#f3ca5a" stroke-width="1.4" stroke-linecap="round"/>',

  priceCheck:
    '<ellipse cx="10" cy="16.4" rx="5.4" ry="2.6" fill="#d9a02b" stroke="#785110" stroke-width="1"/>' +
    '<ellipse cx="10" cy="13.4" rx="5.4" ry="2.6" fill="#f3ca5a" stroke="#785110" stroke-width="1"/>' +
    '<ellipse cx="14.6" cy="10.4" rx="5.4" ry="2.6" fill="#ffe066" stroke="#785110" stroke-width="1"/>' +
    '<ellipse cx="14.6" cy="7.6" rx="5.4" ry="2.6" fill="#fff0a6" stroke="#785110" stroke-width="1"/>',

  deathKeep:
    '<path d="M12 3.2c-4.1 0-7 2.8-7 6.6 0 2.2 1 4.1 2.6 5.1v2.5h8.8v-2.5c1.6-1 2.6-2.9 2.6-5.1 0-3.8-2.9-6.6-7-6.6z" fill="#d9d3c5" stroke="#4a4339" stroke-width="1.1"/>' +
    '<circle cx="9.4" cy="10.4" r="1.5" fill="#2b241d"/><circle cx="14.6" cy="10.4" r="1.5" fill="#2b241d"/>' +
    '<path d="M14.4 15.2l3.8-1.5v3.2c0 2-1.4 3.6-3.8 4.3-2.4-.7-3.8-2.3-3.8-4.3v-3.2l3.8 1.5z" fill="#47a85c" stroke="#184f26" stroke-width="0.95"/>',

  // Orbs & Settings Toggles
  runBoot:
    '<path d="M8.6 4.2h4.8v7.6l4.6 2.2c1 .5 1.6 1.4 1.6 2.4v1.6H7.2V5.6c0-.8.6-1.4 1.4-1.4z" fill="#c78d3e" stroke="#5e3b12" stroke-width="1.1"/>' +
    '<path d="M3.4 9.2h3M2.8 12.6h3.6M4 16h2.4" stroke="#ffe066" stroke-width="1.5" stroke-linecap="round"/>',

  heart:
    '<path d="M12 20.4C7.2 16.9 3.4 13.4 3.4 9c0-2.9 2.2-5.2 5-5.2 1.6 0 3 .8 3.6 2.1.6-1.3 2-2.1 3.6-2.1 2.8 0 5 2.3 5 5.2 0 4.4-3.8 7.9-8.6 11.4z" fill="#de3342" stroke="#7d141e" stroke-width="1.1"/>' +
    '<path d="M6.8 8.8c0-1.5 1-2.6 2.4-2.8" stroke="#ff9aa2" stroke-width="1.5" stroke-linecap="round" fill="none"/>',

  prayerStar:
    '<path d="M12 2.4l2.2 6.2 6.2 1-4.8 4 1.4 6.4-5-3.2-5 3.2 1.4-6.4-4.8-4 6.2-1L12 2.4z" fill="#63d8ff" stroke="#1b6b8c" stroke-width="1"/>' +
    '<circle cx="12" cy="12" r="2.2" fill="#e8fbff"/>',

  globeLang:
    '<circle cx="12" cy="12" r="8.6" fill="#2c639e" stroke="#b9dcff" stroke-width="1.3"/>' +
    '<ellipse cx="12" cy="12" rx="4.2" ry="8.6" fill="none" stroke="#b9dcff" stroke-width="1.1"/>' +
    '<path d="M3.8 9.2h16.4M3.8 14.8h16.4" stroke="#b9dcff" stroke-width="1.1"/>',

  shiftDrop:
    '<path d="M12 3.8l6.2 6.4h-3.6v5h-5.2v-5H5.8L12 3.8z" fill="#f0c766" stroke="#734b12" stroke-width="1.1" stroke-linejoin="round"/>' +
    '<path d="M6.8 19.2h10.4" stroke="#ff8a66" stroke-width="2.1" stroke-linecap="round"/>',

  escKey:
    '<rect x="3" y="5.6" width="18" height="12.8" rx="2.4" fill="#595043" stroke="#e0c796" stroke-width="1.4"/>' +
    '<path d="M6.2 14.2V9.8h2.6M6.2 12h2M6.2 14.2h2.6M10.8 14.2h2.4v-2.2h-2.4V9.8h2.4M17.8 10.2h-2.2v4h2.2" stroke="#fff4d6" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',

  aidHeart:
    '<path d="M12 20C7.5 16.8 4 13.5 4 9.3 4 6.6 6.1 4.4 8.7 4.4c1.5 0 2.7.8 3.3 2 .6-1.2 1.8-2 3.3-2 2.6 0 4.7 2.2 4.7 4.9 0 4.2-3.5 7.5-8 10.7z" fill="#46a868" stroke="#1b5430" stroke-width="1.1"/>' +
    '<path d="M12 8.2v5.6M9.2 11h5.6" stroke="#f0fff4" stroke-width="2" stroke-linecap="round"/>',

  // Skill Calculator & World Category Icons
  npcMonster:
    '<path d="M6.4 6.2L4.2 3.2l4.4 1.6A7.6 7.6 0 0 1 15.4 4.8l4.4-1.6-2.2 3c1.2 1.4 1.8 3.2 1.8 5.2 0 4.6-3.3 8.2-7.4 8.2s-7.4-3.6-7.4-8.2c0-2 .6-3.8 1.8-5.2z" fill="#b84a42" stroke="#591c18" stroke-width="1.1"/>' +
    '<circle cx="9.2" cy="11.2" r="1.4" fill="#ffe066"/><circle cx="14.8" cy="11.2" r="1.4" fill="#ffe066"/>' +
    '<path d="M9 15.6l1.5-1.2 1.5 1.2 1.5-1.2 1.5 1.2" stroke="#fff2d6" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',

  treeIcon:
    '<rect x="10.2" y="14.2" width="3.6" height="6.8" rx="0.6" fill="#7a4e2c" stroke="#422814" stroke-width="0.9"/>' +
    '<circle cx="12" cy="8.4" r="5" fill="#3a8f46" stroke="#1f5427" stroke-width="1"/>' +
    '<circle cx="8.2" cy="11.8" r="3.6" fill="#4aa854" stroke="#1f5427" stroke-width="0.9"/>' +
    '<circle cx="15.8" cy="11.8" r="3.6" fill="#2e7539" stroke="#1f5427" stroke-width="0.9"/>',

  pickaxeOre:
    '<path d="M5.4 19.2L15.4 9.2" stroke="#8f5d32" stroke-width="2.4" stroke-linecap="round"/>' +
    '<path d="M9.2 4.4c4.4-.6 8.2 1.6 10.2 5.4l-2.6 1.2c-1.4-2.6-3.8-4-7-3.8l-.6-2.8z" fill="#7aa9c9" stroke="#2c4b63" stroke-width="1" stroke-linejoin="round"/>',

  anvilBar:
    '<path d="M4 9.2h16v3.2c0 1.4-1.2 2.4-2.8 2.4h-2.2l1.6 4.4H7.4l1.6-4.4H6.8C5.2 14.8 4 13.8 4 12.4V9.2z" fill="#8b98a8" stroke="#3b434f" stroke-width="1.1" stroke-linejoin="round"/>' +
    '<rect x="7" y="5.6" width="10" height="3.2" rx="0.7" fill="#e0a93e" stroke="#6e4810" stroke-width="0.9"/>',

  fishHook:
    '<path d="M18.6 12c-2.6-3.4-6.4-4.8-10.2-3.4l-3.6-2.4v11.6l3.6-2.4c3.8 1.4 7.6 0 10.2-3.4z" fill="#6cc2e8" stroke="#235c78" stroke-width="1.1" stroke-linejoin="round"/>' +
    '<circle cx="15" cy="11.4" r="1" fill="#1a3b4d"/>',

  flameFire:
    '<path d="M12.4 2.8c2.8 3.2 6.2 6.2 6.2 10.8 0 3.9-3 7.2-6.6 7.2s-6.6-3.3-6.6-7.2c0-2.6 1.2-4.8 2.6-6.6.2 1.8 1 2.8 1.8 3.2-.2-3 1-5.4 2.6-7.4z" fill="#f06824" stroke="#85270b" stroke-width="1"/>' +
    '<path d="M12 10.2c1.4 1.8 3 3.4 3 5.8a3 3 0 0 1-6 0c0-2.4 1.6-4 3-5.8z" fill="#ffe066"/>',

  bonePrayer:
    '<path d="M6.6 18.8a2.2 2.2 0 1 1 1.6-3.6l6.8-6.8a2.2 2.2 0 1 1 3.6-1.6 2.2 2.2 0 1 1-1.6 3.6l-6.8 6.8a2.2 2.2 0 1 1-3.6 1.6z" fill="#f0ead8" stroke="#6e6452" stroke-width="1.1"/>',

  runeAltar:
    '<ellipse cx="12" cy="12" rx="8.4" ry="9" fill="#9ea8b5" stroke="#47505c" stroke-width="1.2"/>' +
    '<path d="M9.2 15.6L12 7.4l2.8 8.2M10.1 13h3.8" stroke="#4aa8ff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',

  agilityCourse:
    '<circle cx="15.2" cy="5.4" r="2.2" fill="#f0c495" stroke="#472d18" stroke-width="0.85"/>' +
    '<path d="M10.6 10.2l3.8-1.4 2.6 2.4M12.4 9.6l-1.2 4.6 3.8 2.8-.6 3.6M11.2 14.2l-3.8 2.2-1.8 3.4" stroke="#58b8e8" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',

  thievingMask:
    '<path d="M3.6 11.4c1.6-2.4 4.8-3.4 8.4-3.4s6.8 1 8.4 3.4c-.6 3.6-2.8 5.4-5.6 5.2-1.4-.1-2.2-.9-2.8-1.8-.6.9-1.4 1.7-2.8 1.8-2.8.2-5-1.6-5.6-5.2z" fill="#3a2c47" stroke="#b99cd6" stroke-width="1.1"/>' +
    '<ellipse cx="8.6" cy="11.8" rx="1.8" ry="1.1" fill="#ffe699"/>' +
    '<ellipse cx="15.4" cy="11.8" rx="1.8" ry="1.1" fill="#ffe699"/>',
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

export function renderEmoteIcon(emoteId: string, size = 26, className?: string): string {
  const key = emoteId.trim().toLowerCase() as EmoteSvgId;
  const body = EMOTE_BODIES[key] ?? EMOTE_BODIES.yes;
  return wrapSvg(body, size, 'or-emote-icon', className);
}

export function renderHudIcon(name: HudIconName, size = 18, className?: string): string {
  const body = HUD_BODIES[name] ?? HUD_BODIES.info;
  return wrapSvg(body, size, 'or-hud-icon', className);
}

export const ALL_EMOTE_SVG_IDS: readonly EmoteSvgId[] = Object.keys(EMOTE_BODIES) as EmoteSvgId[];
export const ALL_HUD_ICON_NAMES: readonly HudIconName[] = Object.keys(HUD_BODIES) as HudIconName[];
