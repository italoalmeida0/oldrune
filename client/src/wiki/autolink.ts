// Open OldRune Wiki — Bidirectional Auto-Linker, Collapsible Contents TOC, OSRS Rarity Badges & Trilingual Helpers
// Zero emojis; preserves ALL proper names (NPCs, Items, Places, Quests, Skills, Spells, Prayers) in original English.

import type { WikiData, WikiLocationKind } from './types.js';
import { formatNumber, getLang, tSkill, type SupportedLang } from '../i18n/index.js';

export function wl(en: string, pt: string, es: string, lang: SupportedLang = getLang()): string {
  if (lang === 'pt-BR') return pt;
  if (lang === 'es') return es;
  return en;
}

export function escapeWikiHtml(raw: string): string {
  return String(raw)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function locationHref(id: string, kind: WikiLocationKind = 'location'): string {
  const seg = kind === 'dungeon' ? 'dungeons' : 'locations';
  return `#${seg}/${encodeURIComponent(id)}`;
}

export function formatCoords(coords: readonly [number, number, number]): string {
  const [plane, x, z] = coords;
  return plane > 0 ? `(${x}, ${z}, P${plane})` : `(${x}, ${z})`;
}

// ============================================================================
// CLASSIC OSRS WIKI RARITY COLOR BADGES
// Always (#9ec5fe), Common (#7ee787), Uncommon (#f2cc60), Rare (#ffa657), Very Rare (#ff7b72)
// ============================================================================
export type RarityTier = 'always' | 'common' | 'uncommon' | 'rare' | 'very-rare';

export function getRarityTier(chance: number): RarityTier {
  if (chance >= 0.999) return 'always';
  if (chance >= 1 / 16) return 'common';
  if (chance >= 1 / 64) return 'uncommon';
  if (chance >= 1 / 256) return 'rare';
  return 'very-rare';
}

export function getRarityLabel(tier: RarityTier, lang: SupportedLang = getLang()): string {
  switch (tier) {
    case 'always':
      return wl('Always', 'Sempre', 'Siempre', lang);
    case 'common':
      return wl('Common', 'Comum', 'Común', lang);
    case 'uncommon':
      return wl('Uncommon', 'Incomum', 'Poco común', lang);
    case 'rare':
      return wl('Rare', 'Raro', 'Raro', lang);
    case 'very-rare':
      return wl('Very Rare', 'Muito Raro', 'Muy raro', lang);
  }
}

export function renderRarityBadge(chance: number): string {
  const tier = getRarityTier(chance);
  const label = getRarityLabel(tier);
  if (tier === 'always') {
    return `<span class="wiki-rarity rarity-always">${escapeWikiHtml(label)}</span>`;
  }
  const denom = chance > 0 ? Math.max(2, Math.round(1 / chance)) : 512;
  const pct = (chance * 100).toFixed(chance >= 0.1 ? 1 : chance >= 0.01 ? 2 : 3);
  return `<span class="wiki-rarity rarity-${tier}" title="${escapeWikiHtml(`${label} — ${pct}%`)}">${escapeWikiHtml(label)} · 1/${formatNumber(denom)}</span>`;
}

// ============================================================================
// COLLAPSIBLE OSRS WIKI TABLE OF CONTENTS ("Contents [hide/show]")
// ============================================================================
export interface TocSection {
  id: string;
  label: string;
}

export function renderToc(sections: TocSection[]): string {
  if (sections.length < 2) return '';
  const heading = wl('Contents', 'Sumário', 'Contenido');
  const hideTxt = wl('hide', 'ocultar', 'ocultar');
  const showTxt = wl('show', 'mostrar', 'mostrar');
  return `
    <nav class="wiki-toc" aria-label="${escapeWikiHtml(heading)}">
      <div class="wiki-toc-head">
        <span class="wiki-toc-title">${escapeWikiHtml(heading)}</span>
        <button
          type="button"
          class="wiki-toc-toggle"
          data-toc-toggle
          data-label-hide="${escapeWikiHtml(hideTxt)}"
          data-label-show="${escapeWikiHtml(showTxt)}"
          aria-expanded="true"
        >[${escapeWikiHtml(hideTxt)}]</button>
      </div>
      <ol class="wiki-toc-list">
        ${sections
          .map(
            (s, i) =>
              `<li><button type="button" class="wiki-toc-link" data-toc-jump="${escapeWikiHtml(s.id)}"><span class="wiki-toc-num">${i + 1}</span><span>${escapeWikiHtml(s.label)}</span></button></li>`
          )
          .join('')}
      </ol>
    </nav>
  `;
}

// ============================================================================
// BIDIRECTIONAL INLINE ENTITY AUTO-LINKER
// Links Locations, Dungeons, Quests, NPCs, Items, Skills, Spells & Prayers
// inside descriptions, walkthroughs, combat tips, and guides!
// ============================================================================
export interface WikiLinkEntry {
  href: string;
  kind: 'location' | 'dungeon' | 'quest' | 'npc' | 'item' | 'skill' | 'spell' | 'prayer' | 'shop';
  title: string;
}

export interface WikiLinkIndex {
  map: Map<string, WikiLinkEntry>;
  regex: RegExp;
}

// Common English words or short generic nouns that should NOT be aggressively auto-linked
const AMBIGUOUS_SINGLE_WORDS = new Set([
  'man',
  'woman',
  'cook',
  'guard',
  'monk',
  'guide',
  'rat',
  'cow',
  'imp',
  'ram',
  'bat',
  'bear',
  'wolf',
  'spider',
  'goblin',
  'giant',
  'skeleton',
  'zombie',
  'ghost',
  'demon',
  'dragon',
  'knight',
  'wizard',
  'witch',
  'priest',
  'banker',
  'shopkeeper',
  'general',
  'logs',
  'ore',
  'bar',
  'key',
  'pie',
  'cake',
  'bread',
  'egg',
  'milk',
  'flour',
  'wool',
  'silk',
  'rope',
  'coal',
  'clay',
  'gold',
  'silver',
  'iron',
  'steel',
  'bronze',
  'rune',
  'meat',
  'fish',
  'bones',
  'ashes',
  'beer',
  'wine',
  'water',
  'fire',
  'air',
  'earth',
  'body',
  'mind',
  'chaos',
  'law',
  'death',
  'nature',
  'cosmic',
  'blood',
  'soul',
  'pot',
  'jug',
  'bowl',
  'bucket',
  'spade',
  'knife',
  'hammer',
  'chisel',
  'needle',
  'thread',
  'shears',
  'vial',
  'cape',
  'boots',
  'ring',
  'amulet',
  'shield',
  'sword',
  'bow',
  'staff',
  'mace',
  'axe',
  'pickaxe',
  'dagger',
  'helm',
  'platebody',
  'platelegs',
  'coins',
  'onion',
  'cabbage',
  'potato',
  'banana',
  'wheat',
  'grain',
  'cheese',
  'tomato',
  'apple',
  'garlic',
  'feather',
  'leather',
  'gem',
  'ruby',
  'sapphire',
  'emerald',
  'diamond',
  'shrimps',
  'trout',
  'salmon',
  'lobster',
  'swordfish',
  'shark',
  'tuna',
  'herring',
  'sardine',
  'anchovies',
  'pike',
  'attack',
  'strength',
  'defence',
  'defense',
  'magic',
  'prayer',
  'ranged',
  'mining',
  'fishing',
  'cooking',
  'crafting',
  'smithing',
  'slayer',
  'agility',
  'thieving',
  'herblore',
  'fletching',
  'farming',
  'hunter',
  'construction',
  'shop',
  'bank',
  'altar',
  'portal',
  'bridge',
  'castle',
  'tower',
  'dungeon',
  'swamp',
  'mine',
  'park',
  'guild',
  'inn',
  'jail',
  'maze',
  'cave',
  'caves',
  'sewers',
  'island',
  'mountain',
  'village',
  'city',
  'town',
  'square',
  'market',
  'docks',
  'pier',
  'harbour',
  'harbor',
  'fortress',
  'monastery',
  'temple',
  'church',
  'crypt',
  'lair',
  'arena',
  'stronghold',
  'ruins',
  'barrows',
]);

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function buildWikiLinkIndex(data: WikiData): WikiLinkIndex {
  const map = new Map<string, WikiLinkEntry>();

  const register = (rawName: string, entry: WikiLinkEntry, allowSingleWord = false) => {
    const clean = rawName.trim();
    if (clean.length < 4) return;
    const lower = clean.toLowerCase();
    const isSingle = !clean.includes(' ') && !clean.includes('-');
    if (isSingle && !allowSingleWord && AMBIGUOUS_SINGLE_WORDS.has(lower)) return;
    if (!map.has(lower)) {
      map.set(lower, entry);
    }
    // Also register straight apostrophe / curly apostrophe variant so prose matches both
    if (clean.includes("'")) {
      const curly = lower.replace(/'/g, '’');
      if (!map.has(curly)) map.set(curly, entry);
    } else if (clean.includes('’')) {
      const straight = lower.replace(/’/g, "'");
      if (!map.has(straight)) map.set(straight, entry);
    }
  };

  // 1. Locations (highest priority — e.g. Lumbridge, Varrock, Grand Exchange, Falador...)
  for (const loc of data.locations) {
    const entry: WikiLinkEntry = {
      href: `#locations/${encodeURIComponent(loc.id)}`,
      kind: 'location',
      title: loc.name,
    };
    register(loc.name, entry, true);
    // Short aliases for multi-part region names
    if (loc.id === 'draynor') {
      register('Draynor Village', entry);
      register('Draynor Manor', entry);
      register('Draynor', entry, true);
    } else if (loc.id === 'edgeville') {
      register('Edgeville', entry, true);
      register('Edgeville Monastery', entry);
    } else if (loc.id === 'karamja') {
      register('Karamja', entry, true);
      register('Musa Point', entry);
    } else if (loc.id === 'wilderness') {
      register('Wilderness', entry, true);
      register('The Wilderness', entry);
    } else if (loc.id === 'taverley') {
      register('Taverley', entry, true);
      register('Burthorpe', entry, true);
      register("Warriors' Guild", entry);
    } else if (loc.id === 'zanaris') {
      register('Zanaris', entry, true);
    } else if (loc.id === 'lumbridge') {
      register('Lumbridge Castle', entry);
      register('Lumbridge Swamp', entry);
    } else if (loc.id === 'varrock') {
      register('Varrock Palace', entry);
      register("Champions' Guild", entry);
    } else if (loc.id === 'falador') {
      register("White Knights' Castle", entry);
      register('Falador Park', entry);
    } else if (loc.id === 'port_sarim') {
      register('Port Sarim Docks', entry);
      register('Corsair Cove', entry);
    }
  }

  // 2. Dungeons
  for (const d of data.dungeons) {
    const entry: WikiLinkEntry = {
      href: `#dungeons/${encodeURIComponent(d.id)}`,
      kind: 'dungeon',
      title: d.name,
    };
    register(d.name, entry, d.id === 'barrows_crypt');
    if (d.id === 'stronghold_f1_war') {
      register('Stronghold of Security', entry);
    } else if (d.id === 'kbd_lair') {
      register('King Black Dragon Lair', entry);
      register('KBD Lair', entry);
    } else if (d.id === 'giant_mole_lair') {
      register("Giant Mole's Lair", entry);
      register('Giant Mole Lair', entry);
    } else if (d.id === 'ruins_of_camdozaal') {
      register('Ruins of Camdozaal', entry);
      register('Camdozaal', entry, true);
    } else if (d.id === 'barrows_crypt') {
      register('Barrows', entry, true);
      register('Barrows Crypts', entry);
      register('Barrows Crypt', entry);
    } else if (d.id === 'god_wars_dungeon') {
      register('God Wars Dungeon', entry);
    } else if (d.id === 'slayer_tower') {
      register('Slayer Tower', entry);
    } else if (d.id === 'varrock_sewers') {
      register('Varrock Sewers', entry);
    } else if (d.id === 'edgeville_dungeon') {
      register('Edgeville Dungeon', entry);
    } else if (d.id === 'dwarven_mine') {
      register('Dwarven Mine', entry);
      register('Mining Guild', entry);
    } else if (d.id === 'karamja_volcano_crandor') {
      register('Karamja Volcano', entry);
      register('Crandor', entry, true);
    } else if (d.id === 'mage_bank_cavern') {
      register('Mage Bank', entry);
    }
  }

  // 3. Quests
  for (const q of data.quests) {
    register(q.name, {
      href: `#quests/${encodeURIComponent(q.id)}`,
      kind: 'quest',
      title: q.name,
    });
  }

  // 4. Bosses & Named NPCs
  for (const npc of data.npcs) {
    const entry: WikiLinkEntry = {
      href: `#npcs/${encodeURIComponent(npc.typeId)}`,
      kind: 'npc',
      title: npc.name,
    };
    // Allow named unique NPCs (bosses, quest NPCs, tutors, single-word proper names like Elvarg/Obor/Oziach/Vannaka/Thurgo)
    const isProperNamed =
      npc.isBoss ||
      npc.involvedQuests.length > 0 ||
      Boolean(npc.shopId) ||
      npc.typeId === 'death_reaper' ||
      npc.name.includes(' ');
    if (isProperNamed) {
      register(npc.name, entry, npc.isBoss || npc.involvedQuests.length > 0);
    }
  }

  // 5. Shops (multi-word named shops)
  for (const sh of data.shops) {
    if (sh.name.includes(' ')) {
      register(sh.name, {
        href: `#shops/${encodeURIComponent(sh.id)}`,
        kind: 'shop',
        title: sh.name,
      });
    }
  }

  // 6. Spells & Prayers (multi-word authentic names)
  for (const sp of data.spells) {
    if (sp.name.includes(' ')) {
      register(sp.name, {
        href: '#spells',
        kind: 'spell',
        title: sp.name,
      });
    }
  }
  for (const pr of data.prayers) {
    if (pr.name.includes(' ')) {
      register(pr.name, {
        href: '#prayers',
        kind: 'prayer',
        title: pr.name,
      });
    }
  }

  // 7. Playable Skills (exact capitalized skill names like Runecrafting, Woodcutting, Hitpoints, Firemaking)
  for (const sk of data.skills) {
    if (sk.playable) {
      register(sk.name, {
        href: `#skills/${encodeURIComponent(sk.id)}`,
        kind: 'skill',
        title: tSkill(sk.id),
      });
    }
  }

  // 8. Multi-word Items (e.g., Abyssal whip, Anti-dragon shield, Rune platebody, Pot of flour, Dramen staff, Fire cape...)
  for (const it of data.items) {
    if (it.name.includes(' ') || it.name.includes('-')) {
      register(it.name, {
        href: `#items/${encodeURIComponent(it.id)}`,
        kind: 'item',
        title: it.name,
      });
    } else if (
      ['silverlight', 'darklight', 'chronicle', 'tokkul'].includes(it.name.toLowerCase())
    ) {
      register(it.name, {
        href: `#items/${encodeURIComponent(it.id)}`,
        kind: 'item',
        title: it.name,
      }, true);
    }
  }

  // Sort terms longest-first so "Lumbridge Castle" matches before "Lumbridge", "Rune platebody" before "Rune"
  // Include `-` in lookbehind/lookahead so hyphenated compounds like "Cook-o-matic" never partial-match "Cook"
  const sortedTerms = [...map.keys()].sort((a, b) => b.length - a.length);
  const regex =
    sortedTerms.length > 0
      ? new RegExp(`(?<![A-Za-z0-9_-])(${sortedTerms.map(escapeRegex).join('|')})(?![A-Za-z0-9_-])`, 'gi')
      : /(?!)/;

  return { map, regex };
}

/**
 * Escapes plain text and converts known Wiki entities (Locations, Dungeons, Quests, NPCs, Items, Spells, Prayers, Skills)
 * into clean clickable cross-links. Skips self-links matching `excludeHref` and limits duplicate spam per paragraph.
 */
export function linkifyText(
  raw: string,
  index: WikiLinkIndex,
  excludeHref?: string
): string {
  if (!raw) return '';
  const linkedHrefs = new Set<string>();
  const out: string[] = [];
  let lastIdx = 0;

  index.regex.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = index.regex.exec(raw)) !== null) {
    const matchedText = match[0];
    const start = match.index;
    const end = start + matchedText.length;
    const entry = index.map.get(matchedText.toLowerCase());

    if (
      !entry ||
      entry.href === excludeHref ||
      linkedHrefs.has(entry.href)
    ) {
      continue;
    }

    // For single-word NPC/Skill names, require original text to start with uppercase so normal English prose isn't over-linked
    const isSingleWord = !matchedText.includes(' ') && !matchedText.includes('-');
    if (isSingleWord && /^[a-z]/.test(matchedText) && entry.kind !== 'location' && entry.kind !== 'dungeon') {
      continue;
    }

    // Extra disambiguation for "Cook" (NPC lumbridge_cook) vs imperative English verb ("Cook raw fish...", "Cook on Range...", "Cook Lobsters...")
    if (entry.href === '#npcs/lumbridge_cook' && matchedText.toLowerCase() === 'cook') {
      const before = raw.slice(0, start);
      const after = raw.slice(end);
      const precededByNpcCue = /(?:^|[\s(])(?:to|the|for|with|from|ask|help|com|para|con|a|al)\s+$/i.test(before);
      const followedByVerbObj =
        /^\s+(?:raw|on|at|this|that|it|them|your|the|an?|some|any|all|shrimps?|herrings?|sardines?|anchovies|trout|salmon|tuna|lobsters?|swordfish|sharks?|monkfish|manta|meat|beef|chicken|fish|food|bread|dough|pies?|cakes?|pizzas?|stews?|\d+)/i.test(
          after
        );
      if (!precededByNpcCue || followedByVerbObj) {
        continue;
      }
    }

    if (start > lastIdx) {
      out.push(escapeWikiHtml(raw.slice(lastIdx, start)));
    }
    linkedHrefs.add(entry.href);
    out.push(
      `<a class="wiki-inline-link kind-${entry.kind}" href="${entry.href}" title="${escapeWikiHtml(entry.title)}">${escapeWikiHtml(matchedText)}</a>`
    );
    lastIdx = end;
  }

  if (lastIdx < raw.length) {
    out.push(escapeWikiHtml(raw.slice(lastIdx)));
  }
  return out.join('');
}
