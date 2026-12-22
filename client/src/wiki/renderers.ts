// Authentic OSRS-Style Interlinked HTML Renderers for Open OldRune Wiki (`/wiki`)
// Covers all 9 Encyclopedia sections: Locations, Items, NPCs & Bosses, Quests, Skills, Shops, Spells, Prayers, Dungeons.
// Multi-language aware (EN | PT-BR | ES) — ALL proper names stay 100% original English, ZERO emojis!

import type {
  WikiData,
  WikiDungeon,
  WikiItem,
  WikiLocation,
  WikiNpc,
  WikiQuest,
  WikiShop,
  WikiSkill,
} from './types.js';
import { renderSkillIcon, renderUiIcon, type UiIconName } from '../shared/customSvgIcons.js';
import { formatNumber, getLang, t, tQuest, tSkill } from '../i18n/index.js';
import {
  escapeWikiHtml,
  formatCoords,
  linkifyText,
  locationHref,
  renderRarityBadge,
  renderToc,
  wl,
  type TocSection,
  type WikiLinkIndex,
} from './autolink.js';

export const escapeHtml = escapeWikiHtml;

function pickLoc(en: string, pt?: string, es?: string): string {
  const lang = getLang();
  if (lang === 'pt-BR') return pt || en;
  if (lang === 'es') return es || en;
  return en;
}

function pickLocArr(en: string[], pt?: string[], es?: string[]): string[] {
  const lang = getLang();
  if (lang === 'pt-BR' && pt && pt.length > 0) return pt;
  if (lang === 'es' && es && es.length > 0) return es;
  return en;
}

function skillCapeItemId(skillId: string): string {
  return skillId === 'runecrafting' ? 'runecraft_cape' : `${skillId}_cape`;
}

function getSpellIconName(kind: string): UiIconName {
  if (kind === 'combat') return 'spellCombat';
  if (kind === 'teleport') return 'spellTeleport';
  if (kind === 'alchemy') return 'spellAlchemy';
  if (kind === 'enchant') return 'spellEnchant';
  if (kind === 'curse' || kind === 'bind' || kind === 'teleblock') return 'spellCurse';
  return 'spellUtility';
}

function getPrayerIconName(group: string): UiIconName {
  if (group === 'OVERHEAD') return 'prayerOverhead';
  if (group === 'DEF') return 'prayerDef';
  if (group === 'ATK' || group === 'STR') return 'prayerMelee';
  if (group === 'RNG') return 'prayerRanged';
  if (group === 'MAG') return 'prayerMagic';
  return 'prayerUtil';
}

function getFacilityIconName(kind: string): UiIconName {
  const k = kind.toLowerCase();
  if (k.includes('bank') || k.includes('ge') || k.includes('exchange')) return 'coins';
  if (k.includes('altar') || k.includes('pray')) return 'prayerChalice';
  if (k.includes('furnace') || k.includes('anvil') || k.includes('mine')) return 'pickaxe';
  if (k.includes('ship') || k.includes('canoe') || k.includes('fairy') || k.includes('obelisk') || k.includes('lever')) {
    return 'compass';
  }
  if (k.includes('range') || k.includes('cook') || k.includes('mill') || k.includes('spin')) return 'sparkles';
  if (k.includes('agility') || k.includes('arena') || k.includes('combat')) return 'swords';
  return 'castle';
}

export function formatGp(n: number): string {
  return formatNumber(Math.max(0, Math.floor(n)));
}

export function formatDropRate(chance: number): string {
  if (chance >= 0.999) return t('wiki.common.always');
  if (chance <= 0) return t('wiki.common.rare');
  const denom = Math.round(1 / chance);
  if (denom <= 1) return t('wiki.common.always');
  const pct = (chance * 100).toFixed(chance >= 0.1 ? 1 : chance >= 0.01 ? 2 : 3);
  return `1/${formatNumber(denom)} (${pct}%)`;
}

export function makeSpriteHelper(data: WikiData): (itemId: string, boxed?: boolean) => string {
  const byId = new Map<string, [number, number]>();
  for (const it of data.items) byId.set(it.id, it.icon);
  return (itemId: string, boxed = false): string => {
    const [x, y] = byId.get(itemId) ?? [0, 0];
    const span = `<span class="item-sprite" style="background-position:-${x}px -${y}px" aria-hidden="true"></span>`;
    return boxed ? `<span class="item-sprite-box">${span}</span>` : span;
  };
}

function classifyItem(it: WikiItem): string {
  if (it.equipSlot === 'weapon') return 'weapons';
  if (it.equipSlot) return 'armour';
  if (it.healAmount || it.id.includes('potion') || it.id.includes('brew') || it.id.includes('restore')) return 'food';
  if (it.id.endsWith('_rune') || it.id.endsWith('_talisman') || it.id.endsWith('_tiara') || it.id.includes('staff')) {
    return 'magic';
  }
  if (
    it.id.endsWith('_ore') ||
    it.id.endsWith('_bar') ||
    it.id.endsWith('_logs') ||
    it.id.startsWith('raw_') ||
    it.id.includes('pickaxe') ||
    it.id.includes('_axe') ||
    it.id.includes('herb') ||
    it.id.includes('grimy_') ||
    it.id.includes('uncut_')
  ) {
    return 'skilling';
  }
  return 'misc';
}

export interface ListFilterState {
  q: string;
  cat: string;
  sort: string;
  page: number;
}

const PAGE_SIZE = 60;

// ============================================================================
// 1. ITEMS LIST & INTERLINKED OSRS WIKI DETAIL
// ============================================================================
function translateEquipSlot(slot: string, twoHanded?: boolean): string {
  const map: Record<string, string> = {
    weapon: 'wiki.items.slotWeapon',
    shield: 'wiki.items.slotShield',
    head: 'wiki.items.slotHead',
    body: 'wiki.items.slotBody',
    legs: 'wiki.items.slotLegs',
    feet: 'wiki.items.slotFeet',
    hands: 'wiki.items.slotHands',
    cape: 'wiki.items.slotCape',
    amulet: 'wiki.items.slotAmulet',
    neck: 'wiki.items.slotNeck',
    ring: 'wiki.items.slotRing',
    ammo: 'wiki.items.slotAmmo',
  };
  const key = map[slot.toLowerCase()];
  const base = key ? t(key).toUpperCase() : slot.toUpperCase();
  return twoHanded ? `${base} (2H)` : base;
}

export function renderItemsList(
  data: WikiData,
  state: ListFilterState,
  sprite: (id: string, boxed?: boolean) => string
): string {
  const q = state.q.trim().toLowerCase();
  const filtered = data.items.filter((it) => {
    if (state.cat === 'obtainable') {
      if (!it.obtainable) return false;
    } else if (state.cat === 'unobtainable') {
      if (it.obtainable) return false;
    } else if (state.cat !== 'all' && classifyItem(it) !== state.cat) {
      return false;
    }
    if (q && !it.name.toLowerCase().includes(q) && !it.id.includes(q) && !it.examine.toLowerCase().includes(q)) {
      return false;
    }
    return true;
  });

  filtered.sort((a, b) => {
    if (state.sort === 'value') return b.value - a.value || a.name.localeCompare(b.name);
    if (state.sort === 'alch') return b.highAlch - a.highAlch || a.name.localeCompare(b.name);
    if (state.sort === 'str') return (b.bonuses?.meleeStr ?? -999) - (a.bonuses?.meleeStr ?? -999) || a.name.localeCompare(b.name);
    return a.name.localeCompare(b.name);
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const page = Math.min(Math.max(1, state.page), totalPages);
  const slice = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const cats: [string, string][] = [
    ['all', t('wiki.filter.all')],
    ['obtainable', `${t('wiki.items.filterObtainable')} (${data.meta.counts.obtainableItems})`],
    ['unobtainable', `${t('wiki.items.filterUnobtainable')} (${data.meta.counts.unobtainableItems})`],
    ['weapons', t('wiki.items.catWeapons')],
    ['armour', t('wiki.items.catArmour')],
    ['food', t('wiki.items.catFood')],
    ['magic', t('wiki.items.catMagic')],
    ['skilling', t('wiki.items.catSkilling')],
    ['misc', t('wiki.items.catMisc')],
  ];

  const from = filtered.length === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const to = Math.min(page * PAGE_SIZE, filtered.length);

  return `
    <div class="wiki-breadcrumb"><a href="#home">Wiki</a> <span>/</span> <span>${escapeHtml(t('wiki.side.items'))}</span></div>
    <div class="wiki-page-header">
      <h1>${escapeHtml(t('wiki.items.title', { count: data.items.length }))}</h1>
      <p>${escapeHtml(t('wiki.items.desc', { count: data.items.length }))}</p>
    </div>

    <div class="wiki-toolbar">
      <input class="wiki-filter-input" data-filter-q type="search" value="${escapeHtml(state.q)}" placeholder="${escapeHtml(t('wiki.items.placeholder'))}" />
      <select class="wiki-select" data-filter-sort aria-label="${escapeHtml(t('wiki.items.sortName'))}">
        <option value="name" ${state.sort === 'name' ? 'selected' : ''}>${escapeHtml(t('wiki.items.sortName'))}</option>
        <option value="value" ${state.sort === 'value' ? 'selected' : ''}>${escapeHtml(t('wiki.items.sortValue'))}</option>
        <option value="alch" ${state.sort === 'alch' ? 'selected' : ''}>${escapeHtml(t('wiki.items.sortAlch'))}</option>
        <option value="str" ${state.sort === 'str' ? 'selected' : ''}>${escapeHtml(t('wiki.items.sortStr'))}</option>
      </select>
      <div class="wiki-pills">
        ${cats
          .map(
            ([id, label]) =>
              `<button class="wiki-pill ${state.cat === id ? 'active' : ''}" data-filter-cat="${id}">${escapeHtml(label)}</button>`
          )
          .join('')}
      </div>
    </div>

    <div class="wiki-table-wrap">
      <table class="wiki-table">
        <thead>
          <tr>
            <th>${escapeHtml(t('wiki.items.colItem'))}</th>
            <th>${escapeHtml(t('wiki.items.colSlot'))}</th>
            <th>${escapeHtml(t('wiki.items.colValue'))}</th>
            <th>${escapeHtml(t('wiki.items.colAlch'))}</th>
            <th>${escapeHtml(t('wiki.items.colSources'))}</th>
          </tr>
        </thead>
        <tbody>
          ${
            slice.length === 0
              ? `<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:24px;">${escapeHtml(t('wiki.items.empty'))}</td></tr>`
              : slice
                  .map((it) => {
                    const slotLabel = it.equipSlot
                      ? translateEquipSlot(it.equipSlot, it.twoHanded)
                      : it.healAmount
                        ? `+${it.healAmount} HP`
                        : it.stackable
                          ? t('wiki.items.badgeStack')
                          : t('wiki.items.badgeItem');
                    let sourceCellHtml = '';
                    if (!it.obtainable) {
                      sourceCellHtml = `<span class="wiki-badge unobtainable">${escapeHtml(t('wiki.items.unobtainable'))}</span>`;
                    } else {
                      const srcParts: string[] = [];
                      if (it.droppedBy.length > 0) {
                        srcParts.push(
                          t(
                            it.droppedBy.length === 1 ? 'wiki.items.sourceDropOne' : 'wiki.items.sourceDropMany',
                            { n: it.droppedBy.length }
                          )
                        );
                      }
                      if (it.soldBy.length > 0) {
                        srcParts.push(
                          t(
                            it.soldBy.length === 1 ? 'wiki.items.sourceShopOne' : 'wiki.items.sourceShopMany',
                            { n: it.soldBy.length }
                          )
                        );
                      }
                      if (it.createdBy.length > 0) {
                        srcParts.push(wl(`${it.createdBy.length} skill`, `${it.createdBy.length} habilidade`, `${it.createdBy.length} habilidad`));
                      }
                      if (it.clueRewards.length > 0) {
                        srcParts.push(wl('Clue Casket', 'Baú Clue', 'Cofre Clue'));
                      }
                      if (it.npcGrants.length > 0) {
                        srcParts.push(
                          it.id.endsWith('_cape')
                            ? wl('Lv 99 Skillcape', 'Capa Nv 99', 'Capa Niv 99')
                            : wl('NPC Grant', 'NPC', 'NPC')
                        );
                      }
                      if (it.worldGathering.length > 0) {
                        srcParts.push(wl('Gathering', 'Coleta', 'Recolección'));
                      }
                      if (it.groundSpawns.length > 0) {
                        srcParts.push(wl(`${it.groundSpawns.length} spawn`, `${it.groundSpawns.length} chão`, `${it.groundSpawns.length} suelo`));
                      }
                      if (it.derivedFrom.length > 0) {
                        srcParts.push(wl('Consumed / Burnt', 'Consumo / Queimado', 'Consumo / Quemado'));
                      }
                      if (it.usedInQuests.some((uq) => uq.role === 'reward' || uq.role === 'obtained')) {
                        srcParts.push(wl('Quest', 'Missão', 'Misión'));
                      }
                      sourceCellHtml = escapeHtml(
                        srcParts.slice(0, 3).join(' · ') ||
                          (it.otherSources.length > 0
                            ? wl('Special Source', 'Fonte Especial', 'Fuente Especial')
                            : t('wiki.items.sourceCraftQuest'))
                      );
                    }
                    return `
                      <tr>
                        <td>
                          <a class="cell-item" href="#items/${encodeURIComponent(it.id)}">
                            ${sprite(it.id, true)}
                            <div>
                              <strong>${escapeHtml(it.name)}</strong>
                              <div style="font-size:12px;color:var(--text-dim);">${escapeHtml(it.examine)}</div>
                            </div>
                          </a>
                        </td>
                        <td><span class="wiki-badge ${it.equipSlot ? 'gold' : ''}">${escapeHtml(slotLabel)}</span></td>
                        <td>${formatGp(it.value)} gp</td>
                        <td>${formatGp(it.highAlch)} gp</td>
                        <td style="color:var(--text-muted);font-size:13px;">${sourceCellHtml}</td>
                      </tr>
                    `;
                  })
                  .join('')
          }
        </tbody>
      </table>
    </div>

    <div class="wiki-pager">
      <span>${escapeHtml(t('wiki.filter.showing', { from, to, total: filtered.length }))}</span>
      <div>
        <button data-page="${page - 1}" ${page <= 1 ? 'disabled' : ''}>${escapeHtml(t('wiki.filter.prev'))}</button>
        <span style="margin:0 10px;">${escapeHtml(t('wiki.filter.pageOf', { page, total: totalPages }))}</span>
        <button data-page="${page + 1}" ${page >= totalPages ? 'disabled' : ''}>${escapeHtml(t('wiki.filter.next'))}</button>
      </div>
    </div>
  `;
}

export function renderItemDetail(
  it: WikiItem,
  sprite: (id: string, boxed?: boolean) => string,
  linkIndex: WikiLinkIndex
): string {
  const lang = getLang();
  const selfHref = `#items/${encodeURIComponent(it.id)}`;
  const b = it.bonuses;
  const fmtStat = (v?: number, suffix = '') => {
    const n = v ?? 0;
    if (n > 0) return `<span class="stat-pos">+${n}${suffix}</span>`;
    if (n < 0) return `<span class="stat-neg">${n}${suffix}</span>`;
    return `<span style="color:var(--text-dim)">0${suffix}</span>`;
  };
  const reqEntries = it.reqLevels ? Object.entries(it.reqLevels) : [];
  const otherSourcesResolved =
    it.otherSourcesLocalized && it.otherSourcesLocalized.length > 0
      ? it.otherSourcesLocalized.map((locObj) => locObj[lang] || locObj.en)
      : it.otherSources;

  const toc: TocSection[] = [];
  if (b) toc.push({ id: 'item-bonuses', label: t('wiki.items.bonuses') });
  if (it.createdBy.length > 0) {
    toc.push({ id: 'item-creation', label: wl('Creation & Skilling', 'Criação e Habilidades', 'Creación y Habilidades') });
  }
  if (it.droppedBy.length > 0) {
    toc.push({ id: 'item-drops', label: t('wiki.items.droppedBy', { count: it.droppedBy.length }) });
  }
  if (it.soldBy.length > 0) {
    toc.push({ id: 'item-shops', label: t('wiki.items.soldIn', { count: it.soldBy.length }) });
  }
  if (it.clueRewards.length > 0) {
    toc.push({ id: 'item-clues', label: t('wiki.items.clueSource') });
  }
  if (it.npcGrants.length > 0) {
    toc.push({ id: 'item-npc-grants', label: wl('NPC Grants & Rewards', 'Concessões de NPCs', 'Recompensas de NPCs') });
  }
  if (it.worldGathering.length > 0) {
    toc.push({ id: 'item-gathering', label: wl('World Gathering & Activities', 'Coleta e Atividades', 'Recolección y Actividades') });
  }
  if (it.groundSpawns.length > 0) {
    toc.push({ id: 'item-spawns', label: wl('World Ground Spawns', 'Coletas no Mundo', 'Apariciones en el Mundo') });
  }
  if (it.derivedFrom.length > 0) {
    toc.push({ id: 'item-derived', label: wl('Consuming & Conversion', 'Consumo e Conversão', 'Consumo y Conversión') });
  }
  if (it.usedInQuests.length > 0) {
    toc.push({ id: 'item-quests', label: wl('Quest Uses & Rewards', 'Usos e Recompensas de Missões', 'Usos y Recompensas de Misiones') });
  }
  if (it.usedInRecipes.length > 0) {
    toc.push({ id: 'item-recipes', label: wl('Used in Recipes', 'Usado em Receitas', 'Usado en Recetas') });
  }
  if (it.usedBySpells.length > 0) {
    toc.push({ id: 'item-spells', label: wl('Used in Spells', 'Usado em Magias', 'Usado en Hechizos') });
  }
  if (otherSourcesResolved.length > 0) {
    toc.push({ id: 'item-other', label: wl('Other Sources', 'Outras Fontes', 'Otras Fuentes') });
  }

  // Synthesize natural encyclopedic lead sentence
  const leadParts: string[] = [];
  if (it.equipSlot) {
    leadParts.push(
      wl(
        `<strong>${escapeHtml(it.name)}</strong> is an equippable <strong>${escapeHtml(translateEquipSlot(it.equipSlot, it.twoHanded))}</strong> item${reqEntries.length > 0 ? ` requiring ${reqEntries.map(([sk, lv]) => `<a class="wiki-inline-link" href="#skills/${encodeURIComponent(sk)}">${lv} ${escapeHtml(tSkill(sk))}</a>`).join(' and ')}` : ''}.`,
        `<strong>${escapeHtml(it.name)}</strong> é um item equipável no espaço <strong>${escapeHtml(translateEquipSlot(it.equipSlot, it.twoHanded))}</strong>${reqEntries.length > 0 ? ` que requer ${reqEntries.map(([sk, lv]) => `<a class="wiki-inline-link" href="#skills/${encodeURIComponent(sk)}">${lv} ${escapeHtml(tSkill(sk))}</a>`).join(' e ')}` : ''}.`,
        `<strong>${escapeHtml(it.name)}</strong> es un objeto equipable en el espacio <strong>${escapeHtml(translateEquipSlot(it.equipSlot, it.twoHanded))}</strong>${reqEntries.length > 0 ? ` que requiere ${reqEntries.map(([sk, lv]) => `<a class="wiki-inline-link" href="#skills/${encodeURIComponent(sk)}">${lv} ${escapeHtml(tSkill(sk))}</a>`).join(' y ')}` : ''}.`
      )
    );
  } else if (it.healAmount) {
    leadParts.push(
      wl(
        `<strong>${escapeHtml(it.name)}</strong> is a consumable food item that restores <strong>+${it.healAmount} Hitpoints</strong> when eaten.`,
        `<strong>${escapeHtml(it.name)}</strong> é um alimento consumível que restaura <strong>+${it.healAmount} Hitpoints</strong> ao ser comido.`,
        `<strong>${escapeHtml(it.name)}</strong> es un alimento consumible que restaura <strong>+${it.healAmount} Hitpoints</strong> al comerse.`
      )
    );
  } else {
    leadParts.push(
      wl(
        `<strong>${escapeHtml(it.name)}</strong> is an item in Open OldRune with a base value of <strong>${formatGp(it.value)} gp</strong> (High Alchemy: <strong>${formatGp(it.highAlch)} gp</strong>).`,
        `<strong>${escapeHtml(it.name)}</strong> é um item em Open OldRune com valor base de <strong>${formatGp(it.value)} gp</strong> (High Alchemy: <strong>${formatGp(it.highAlch)} gp</strong>).`,
        `<strong>${escapeHtml(it.name)}</strong> es un objeto en Open OldRune con valor base de <strong>${formatGp(it.value)} gp</strong> (High Alchemy: <strong>${formatGp(it.highAlch)} gp</strong>).`
      )
    );
  }

  return `
    <div class="wiki-breadcrumb">
      <a href="#home">Wiki</a> <span>/</span> <a href="#items">${escapeHtml(t('wiki.side.items'))}</a> <span>/</span> <span>${escapeHtml(it.name)}</span>
    </div>

    <div class="wiki-detail-grid">
      <article class="wiki-article-main">
        <div class="wiki-page-header">
          <div class="cell-item">
            ${sprite(it.id, true)}
            <div>
              <h1>${escapeHtml(it.name)}</h1>
              <p class="wiki-examine-quote">“${linkifyText(it.examine, linkIndex, selfHref)}”</p>
            </div>
          </div>
        </div>

        ${
          !it.obtainable
            ? `<div class="wiki-unobtainable-banner" role="note">
                <span class="wiki-unobtainable-icon" aria-hidden="true">${renderUiIcon('warning', 20)}</span>
                <div>
                  <strong>${escapeHtml(t('wiki.items.unobtainableTitle'))}</strong>
                  <p>${linkifyText(it.unobtainableReason?.[lang] ?? it.unobtainableReason?.en ?? t('wiki.items.unobtainable'), linkIndex, selfHref)}</p>
                </div>
              </div>`
            : ''
        }

        <p class="wiki-lead">${leadParts.join(' ')}</p>

        ${renderToc(toc)}

        ${
          it.specialAttack
            ? `<div class="wiki-callout">
                <strong>${wl('Special Attack', 'Ataque Especial', 'Ataque Especial')} — ${escapeHtml(it.specialAttack.name)}:</strong>
                <strong>${it.specialAttack.energyCost}%</strong> ${wl('energy', 'energia', 'energía')} ·
                ${Math.round(it.specialAttack.accuracyMult * 100)}% ${wl('Accuracy', 'Precisão', 'Precisión')} ·
                ${Math.round(it.specialAttack.damageMult * 100)}% ${wl('Damage', 'Dano', 'Daño')} ·
                ${it.specialAttack.hits}× ${wl('hit(s)', 'golpe(s)', 'golpe(s)')}
              </div>`
            : ''
        }

        ${
          b
            ? `<h2 id="item-bonuses" class="wiki-section-title">${escapeHtml(t('wiki.items.bonuses'))}</h2>
              <div class="stats-bonus-grid">
                <div class="stats-bonus-box">
                  <h4>${escapeHtml(t('wiki.items.atkBonus'))}</h4>
                  <div class="stats-bonus-line"><span>Stab</span>${fmtStat(b.stabAtk)}</div>
                  <div class="stats-bonus-line"><span>Slash</span>${fmtStat(b.slashAtk)}</div>
                  <div class="stats-bonus-line"><span>Crush</span>${fmtStat(b.crushAtk)}</div>
                  <div class="stats-bonus-line"><span>${escapeHtml(tSkill('magic'))}</span>${fmtStat(b.magicAtk)}</div>
                  <div class="stats-bonus-line"><span>${escapeHtml(tSkill('ranged'))}</span>${fmtStat(b.rangedAtk)}</div>
                </div>
                <div class="stats-bonus-box">
                  <h4>${escapeHtml(t('wiki.items.defBonus'))}</h4>
                  <div class="stats-bonus-line"><span>Stab</span>${fmtStat(b.stabDef)}</div>
                  <div class="stats-bonus-line"><span>Slash</span>${fmtStat(b.slashDef)}</div>
                  <div class="stats-bonus-line"><span>Crush</span>${fmtStat(b.crushDef)}</div>
                  <div class="stats-bonus-line"><span>${escapeHtml(tSkill('magic'))}</span>${fmtStat(b.magicDef)}</div>
                  <div class="stats-bonus-line"><span>${escapeHtml(tSkill('ranged'))}</span>${fmtStat(b.rangedDef)}</div>
                </div>
                <div class="stats-bonus-box">
                  <h4>${escapeHtml(t('wiki.items.otherBonus'))}</h4>
                  <div class="stats-bonus-line"><span>Melee Str</span>${fmtStat(b.meleeStr)}</div>
                  <div class="stats-bonus-line"><span>Ranged Str</span>${fmtStat(b.rangedStr)}</div>
                  <div class="stats-bonus-line"><span>Magic Dmg</span>${fmtStat(b.magicDmgPct, '%')}</div>
                  <div class="stats-bonus-line"><span>${escapeHtml(tSkill('prayer'))}</span>${fmtStat(b.prayer)}</div>
                </div>
              </div>`
            : ''
        }

        ${
          it.createdBy.length > 0
            ? `<h2 id="item-creation" class="wiki-section-title">${escapeHtml(wl('Creation & Skilling', 'Criação e Habilidades', 'Creación y Habilidades'))} (${it.createdBy.length})</h2>
              <div class="wiki-table-wrap">
                <table class="wiki-table">
                  <thead>
                    <tr>
                      <th>${escapeHtml(t('wiki.side.skills'))}</th>
                      <th>${escapeHtml(wl('Method', 'Método', 'Método'))}</th>
                      <th>${escapeHtml(wl('Ingredients', 'Ingredientes', 'Ingredientes'))}</th>
                      <th>XP</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${it.createdBy
                      .map(
                        (r) => `
                          <tr>
                            <td>
                              <a class="cell-item" href="#skills/${encodeURIComponent(r.skillId)}">
                                <span class="wiki-mini-skill" aria-hidden="true">${renderSkillIcon(r.skillId, 20)}</span>
                                <span><strong>${escapeHtml(tSkill(r.skillId))}</strong> <span class="wiki-badge gold">Lv ${r.level}</span></span>
                              </a>
                            </td>
                            <td>${linkifyText(pickLoc(r.method, r.methodPt, r.methodEs), linkIndex, selfHref)}${r.outputQty > 1 ? ` <span class="wiki-badge">${r.outputQty}×</span>` : ''}</td>
                            <td>
                              ${
                                r.inputs.length > 0
                                  ? `<div class="rune-list">${r.inputs
                                      .map(
                                        (inp) =>
                                          `<a class="rune-chip" href="#items/${encodeURIComponent(inp.itemId)}">${sprite(inp.itemId)}<span>${inp.qty}× ${escapeHtml(inp.itemName)}</span></a>`
                                      )
                                      .join('')}</div>`
                                  : `<span style="color:var(--text-dim);">${escapeHtml(wl('Gathered directly', 'Coletado diretamente', 'Recolectado directamente'))}</span>`
                              }
                            </td>
                            <td><strong>${formatNumber(r.xp)} XP</strong></td>
                          </tr>
                        `
                      )
                      .join('')}
                  </tbody>
                </table>
              </div>`
            : ''
        }

        ${
          it.droppedBy.length > 0
            ? `<h2 id="item-drops" class="wiki-section-title">${escapeHtml(t('wiki.items.droppedBy', { count: it.droppedBy.length }))}</h2>
              <div class="wiki-table-wrap">
                <table class="wiki-table">
                  <thead>
                    <tr>
                      <th>${escapeHtml(t('wiki.side.npcs'))}</th>
                      <th>${escapeHtml(t('wiki.npcs.colCombat'))}</th>
                      <th>${escapeHtml(t('wiki.npcs.colQty'))}</th>
                      <th>${escapeHtml(wl('Rarity', 'Raridade', 'Rareza'))}</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${[...it.droppedBy]
                      .sort((a, b) => b.chance - a.chance || a.combatLevel - b.combatLevel)
                      .map(
                        (d) => `
                          <tr>
                            <td>
                              <a class="cell-item" href="#npcs/${encodeURIComponent(d.npcId)}">
                                <img class="wiki-npc-thumb sm" src="${escapeHtml(d.portrait)}" alt="${escapeHtml(d.name)}" width="36" height="36" loading="lazy" />
                                <strong>${escapeHtml(d.name)}</strong>
                              </a>
                            </td>
                            <td>Lv ${d.combatLevel}</td>
                            <td>${d.minQty === d.maxQty ? formatNumber(d.minQty) : `${formatNumber(d.minQty)}–${formatNumber(d.maxQty)}`}</td>
                            <td>${renderRarityBadge(d.chance)}</td>
                          </tr>
                        `
                      )
                      .join('')}
                  </tbody>
                </table>
              </div>`
            : ''
        }

        ${
          it.soldBy.length > 0
            ? `<h2 id="item-shops" class="wiki-section-title">${escapeHtml(t('wiki.items.soldIn', { count: it.soldBy.length }))}</h2>
              <div class="wiki-table-wrap">
                <table class="wiki-table">
                  <thead>
                    <tr>
                      <th>${escapeHtml(t('wiki.shops.colName'))}</th>
                      <th>${escapeHtml(wl('Location', 'Localização', 'Ubicación'))}</th>
                      <th>${escapeHtml(t('wiki.shops.colBaseStock'))}</th>
                      <th>${escapeHtml(t('wiki.shops.colBuy'))}</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${it.soldBy
                      .map(
                        (s) => `
                          <tr>
                            <td><a href="#shops/${encodeURIComponent(s.shopId)}"><strong>${escapeHtml(s.name)}</strong></a></td>
                            <td><a href="${locationHref(s.locationId, s.locationKind)}">${escapeHtml(s.locationName)}</a></td>
                            <td>${s.qty}</td>
                            <td>${formatGp(s.price)} gp</td>
                          </tr>
                        `
                      )
                      .join('')}
                  </tbody>
                </table>
              </div>`
            : ''
        }

        ${
          it.clueRewards.length > 0
            ? `<h2 id="item-clues" class="wiki-section-title">${escapeHtml(t('wiki.items.clueSource'))} (${it.clueRewards.length})</h2>
              <div class="wiki-table-wrap">
                <table class="wiki-table">
                  <thead>
                    <tr>
                      <th>${escapeHtml(wl('Casket', 'Baú', 'Cofre'))}</th>
                      <th>${escapeHtml(wl('Tier', 'Nível', 'Rango'))}</th>
                      <th>${escapeHtml(t('wiki.npcs.colQty'))}</th>
                      <th>${escapeHtml(wl('Rarity', 'Raridade', 'Rareza'))}</th>
                      <th>${escapeHtml(wl('Exact Chance', 'Chance Exata', 'Probabilidad'))}</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${it.clueRewards
                      .map((cr) => {
                        const pct = (cr.chance * 100).toFixed(cr.chance >= 0.1 ? 1 : cr.chance >= 0.01 ? 2 : 3);
                        return `
                          <tr>
                            <td>
                              <a class="cell-item" href="#items/reward_casket_beginner">
                                ${sprite('reward_casket_beginner', true)}
                                <strong>Reward casket (beginner)</strong>
                              </a>
                            </td>
                            <td><a class="wiki-badge gold" href="#guides/treasure-trails">${escapeHtml(cr.tier)}</a></td>
                            <td>${cr.minQty === cr.maxQty ? formatNumber(cr.minQty) : `${formatNumber(cr.minQty)}–${formatNumber(cr.maxQty)}`}</td>
                            <td>${renderRarityBadge(cr.chance)}</td>
                            <td style="color:var(--text-muted);font-family:var(--font-mono);font-size:12.5px;">1/${formatNumber(cr.oneIn)} (${pct}%)</td>
                          </tr>
                        `;
                      })
                      .join('')}
                  </tbody>
                </table>
              </div>`
            : ''
        }

        ${
          it.npcGrants.length > 0
            ? `<h2 id="item-npc-grants" class="wiki-section-title">${escapeHtml(wl('NPC Grants & Rewards', 'Concessões de NPCs', 'Recompensas de NPCs'))} (${it.npcGrants.length})</h2>
              <div class="wiki-table-wrap">
                <table class="wiki-table">
                  <thead>
                    <tr>
                      <th>${escapeHtml(t('wiki.side.npcs'))}</th>
                      <th>${escapeHtml(wl('Location', 'Localização', 'Ubicación'))}</th>
                      <th>${escapeHtml(wl('Cost', 'Custo', 'Costo'))}</th>
                      <th>${escapeHtml(wl('Requirement', 'Requisito', 'Requisito'))}</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${it.npcGrants
                      .map((ng) => {
                        const reqText = pickLoc(ng.requirement ?? '', ng.requirementPt, ng.requirementEs);
                        const questLink =
                          ng.questId && ng.questName
                            ? `<a class="wiki-badge gold" href="#quests/${encodeURIComponent(ng.questId)}">${escapeHtml(tQuest(ng.questId)?.name ?? ng.questName)}</a>`
                            : '';
                        return `
                          <tr>
                            <td>
                              <a class="cell-item" href="#npcs/${encodeURIComponent(ng.npcId)}">
                                <img class="wiki-npc-thumb sm" src="${escapeHtml(ng.portrait)}" alt="${escapeHtml(ng.npcName)}" width="36" height="36" loading="lazy" />
                                <strong>${escapeHtml(ng.npcName)}</strong>
                              </a>
                            </td>
                            <td><a href="${locationHref(ng.locationId, ng.locationKind)}">${escapeHtml(ng.locationName)}</a></td>
                            <td>${ng.costGp && ng.costGp > 0 ? `<strong>${formatGp(ng.costGp)} gp</strong>` : `<span class="wiki-badge emerald">${escapeHtml(wl('Free', 'Grátis', 'Gratis'))}</span>`}</td>
                            <td style="color:var(--text-muted);font-size:13px;">${questLink}${questLink && reqText ? ' · ' : ''}${reqText ? linkifyText(reqText, linkIndex, selfHref) : (!questLink ? '—' : '')}</td>
                          </tr>
                        `;
                      })
                      .join('')}
                  </tbody>
                </table>
              </div>`
            : ''
        }

        ${
          it.worldGathering.length > 0
            ? `<h2 id="item-gathering" class="wiki-section-title">${escapeHtml(wl('World Gathering & Activities', 'Coleta e Atividades no Mundo', 'Recolección y Actividades'))} (${it.worldGathering.length})</h2>
              <div class="wiki-table-wrap">
                <table class="wiki-table">
                  <thead>
                    <tr>
                      <th>${escapeHtml(wl('Method', 'Método', 'Método'))}</th>
                      <th>${escapeHtml(wl('Location', 'Localização', 'Ubicación'))}</th>
                      <th>${escapeHtml(wl('Details', 'Detalhes', 'Detalles'))}</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${it.worldGathering
                      .map((wg) => {
                        const methodTxt = pickLoc(wg.method, wg.methodPt, wg.methodEs);
                        const notesTxt = pickLoc(wg.notes ?? '', wg.notesPt, wg.notesEs);
                        const skillHtml = wg.skillId
                          ? `<a class="wiki-mini-skill" href="#skills/${encodeURIComponent(wg.skillId)}">${renderSkillIcon(wg.skillId, 18)}<span>${escapeHtml(tSkill(wg.skillId))}${wg.reqLevel ? ` Lv ${wg.reqLevel}` : ''}</span></a>${wg.xp ? ` <span class="wiki-badge emerald">+${formatNumber(wg.xp)} XP</span>` : ''} `
                          : '';
                        return `
                          <tr>
                            <td>${skillHtml}<strong>${linkifyText(methodTxt, linkIndex, selfHref)}</strong></td>
                            <td>${wg.locationId && wg.locationName ? `<a href="${locationHref(wg.locationId, wg.locationKind ?? 'location')}">${escapeHtml(wg.locationName)}</a>` : '—'}</td>
                            <td style="color:var(--text-muted);font-size:13px;">${notesTxt ? linkifyText(notesTxt, linkIndex, selfHref) : '—'}</td>
                          </tr>
                        `;
                      })
                      .join('')}
                  </tbody>
                </table>
              </div>`
            : ''
        }

        ${
          it.groundSpawns.length > 0
            ? `<h2 id="item-spawns" class="wiki-section-title">${escapeHtml(wl('World Ground Spawns', 'Coletas no Mundo', 'Apariciones en el Mundo'))} (${it.groundSpawns.length})</h2>
              <div class="wiki-table-wrap">
                <table class="wiki-table">
                  <thead>
                    <tr>
                      <th>${escapeHtml(wl('Location', 'Localização', 'Ubicación'))}</th>
                      <th>${escapeHtml(wl('Sub-Area', 'Área', 'Zona'))}</th>
                      <th>${escapeHtml(wl('Coords', 'Coordenadas', 'Coordenadas'))}</th>
                      <th>${escapeHtml(t('wiki.npcs.colQty'))}</th>
                      <th>${escapeHtml(wl('Respawn', 'Reaparecimento', 'Reaparición'))}</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${it.groundSpawns
                      .map(
                        (gs) => `
                          <tr>
                            <td><a href="${locationHref(gs.locationId, gs.locationKind)}"><strong>${escapeHtml(gs.locationName)}</strong></a></td>
                            <td style="color:var(--text-muted);">${escapeHtml(gs.zoneName)}</td>
                            <td><span class="wiki-coord">${formatCoords([gs.plane, gs.x, gs.z])}</span></td>
                            <td>${gs.qty}</td>
                            <td>${Math.round(gs.respawnTicks * 0.6)}s</td>
                          </tr>
                        `
                      )
                      .join('')}
                  </tbody>
                </table>
              </div>`
            : ''
        }

        ${
          it.derivedFrom.length > 0
            ? `<h2 id="item-derived" class="wiki-section-title">${escapeHtml(wl('Consuming & Conversion', 'Consumo e Conversão', 'Consumo y Conversión'))} (${it.derivedFrom.length})</h2>
              <div class="wiki-table-wrap">
                <table class="wiki-table">
                  <thead>
                    <tr>
                      <th>${escapeHtml(wl('Parent Item', 'Item de Origem', 'Objeto de Origen'))}</th>
                      <th>${escapeHtml(wl('Type', 'Tipo', 'Tipo'))}</th>
                      <th>${escapeHtml(wl('How Obtained', 'Como Obter', 'Cómo Obtener'))}</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${it.derivedFrom
                      .map((df) => {
                        const kindLabel =
                          df.kind === 'potion_dose'
                            ? wl('Potion Dose', 'Dose de Poção', 'Dosis de Poción')
                            : df.kind === 'food_bite'
                              ? wl('Multi-Bite Food', 'Alimento em Porções', 'Comida en Porciones')
                              : df.kind === 'burnt_food'
                                ? wl('Burnt Food', 'Alimento Queimado', 'Comida Quemada')
                                : df.kind === 'unfermented'
                                  ? wl('Fermentation', 'Fermentação', 'Fermentación')
                                  : wl('Empty Container', 'Recipiente Vazio', 'Recipiente Vacío');
                        const badgeCls =
                          df.kind === 'burnt_food'
                            ? 'crimson'
                            : df.kind === 'potion_dose'
                              ? 'violet'
                              : df.kind === 'food_bite'
                                ? 'emerald'
                                : 'sky';
                        return `
                          <tr>
                            <td>
                              <a class="cell-item" href="#items/${encodeURIComponent(df.parentItemId)}">
                                ${sprite(df.parentItemId, true)}
                                <strong>${escapeHtml(df.parentItemName)}</strong>
                              </a>
                            </td>
                            <td><span class="wiki-badge ${badgeCls}">${escapeHtml(kindLabel)}</span></td>
                            <td style="color:var(--text-muted);font-size:13px;">${linkifyText(pickLoc(df.note, df.notePt, df.noteEs), linkIndex, selfHref)}</td>
                          </tr>
                        `;
                      })
                      .join('')}
                  </tbody>
                </table>
              </div>`
            : ''
        }

        ${
          it.usedInQuests.length > 0
            ? `<h2 id="item-quests" class="wiki-section-title">${escapeHtml(wl('Quest Uses & Rewards', 'Usos e Recompensas de Missões', 'Usos y Recompensas de Misiones'))} (${it.usedInQuests.length})</h2>
              <div class="wiki-table-wrap">
                <table class="wiki-table">
                  <thead>
                    <tr>
                      <th>${escapeHtml(t('wiki.quests.colQuest'))}</th>
                      <th>${escapeHtml(wl('Role', 'Papel', 'Función'))}</th>
                      <th>${escapeHtml(t('wiki.npcs.colQty'))}</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${it.usedInQuests
                      .map((uq) => {
                        const qName = tQuest(uq.questId)?.name ?? uq.questName;
                        const roleBadge =
                          uq.role === 'reward'
                            ? `<span class="wiki-badge emerald">${escapeHtml(wl('Reward', 'Recompensa', 'Recompensa'))}</span>`
                            : uq.role === 'obtained'
                              ? `<span class="wiki-badge sky">${escapeHtml(wl('Obtained in Quest', 'Obtido na Missão', 'Obtenido en Misión'))}</span>`
                              : `<span class="wiki-badge gold">${escapeHtml(wl('Required', 'Necessário', 'Requerido'))}</span>`;
                        return `
                          <tr>
                            <td><a href="#quests/${encodeURIComponent(uq.questId)}"><strong>${escapeHtml(qName)}</strong></a></td>
                            <td>${roleBadge}</td>
                            <td>${formatNumber(uq.qty)}</td>
                          </tr>
                        `;
                      })
                      .join('')}
                  </tbody>
                </table>
              </div>`
            : ''
        }

        ${
          it.usedInRecipes.length > 0
            ? `<h2 id="item-recipes" class="wiki-section-title">${escapeHtml(wl('Used in Recipes', 'Usado em Receitas', 'Usado en Recetas'))} (${it.usedInRecipes.length})</h2>
              <div class="wiki-table-wrap">
                <table class="wiki-table">
                  <thead>
                    <tr>
                      <th>${escapeHtml(wl('Produces', 'Produz', 'Produce'))}</th>
                      <th>${escapeHtml(t('wiki.side.skills'))}</th>
                      <th>${escapeHtml(wl('Method', 'Método', 'Método'))}</th>
                      <th>${escapeHtml(wl('Input Qty', 'Qtd. Usada', 'Cant. Usada'))}</th>
                      <th>XP</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${it.usedInRecipes
                      .map(
                        (u) => `
                          <tr>
                            <td>
                              <a class="cell-item" href="#items/${encodeURIComponent(u.outputItemId)}">
                                ${sprite(u.outputItemId, true)}
                                <strong>${escapeHtml(u.outputItemName)}</strong>
                              </a>
                            </td>
                            <td>
                              <a href="#skills/${encodeURIComponent(u.skillId)}"><strong>${escapeHtml(tSkill(u.skillId))}</strong></a>
                              <span class="wiki-badge gold">Lv ${u.level}</span>
                            </td>
                            <td style="color:var(--text-muted);font-size:13px;">${escapeHtml(pickLoc(u.method, u.methodPt, u.methodEs))}</td>
                            <td>${u.qty}×</td>
                            <td>${formatNumber(u.xp)} XP</td>
                          </tr>
                        `
                      )
                      .join('')}
                  </tbody>
                </table>
              </div>`
            : ''
        }

        ${
          it.usedBySpells.length > 0
            ? `<h2 id="item-spells" class="wiki-section-title">${escapeHtml(wl('Used in Spells', 'Usado em Magias', 'Usado en Hechizos'))} (${it.usedBySpells.length})</h2>
              <div class="wiki-chip-grid">
                ${it.usedBySpells
                  .map(
                    (sp) =>
                      `<a class="wiki-entity-chip" href="#spells">${renderUiIcon('sparkles', 14)}<strong>${escapeHtml(sp.spellName)}</strong><span class="wiki-badge gold">Lv ${sp.level}</span><span class="wiki-chip-sub">${sp.role === 'staff' ? wl('Infinite staff', 'Cajado infinito', 'Bastón infinito') : `${sp.qty}×`}</span></a>`
                  )
                  .join('')}
              </div>`
            : ''
        }

        ${
          otherSourcesResolved.length > 0
            ? `<h2 id="item-other" class="wiki-section-title">${escapeHtml(wl('Other Sources', 'Outras Fontes', 'Otras Fuentes'))}</h2>
              <ul class="wiki-bullet-list">
                ${otherSourcesResolved.map((src) => `<li>${linkifyText(src, linkIndex, selfHref)}</li>`).join('')}
              </ul>`
            : ''
        }
      </article>

      <aside class="wiki-infobox">
        <div class="wiki-infobox-head">
          ${sprite(it.id, true)}
          <h2>${escapeHtml(it.name)}</h2>
          <div style="margin-top:6px;display:flex;justify-content:center;flex-wrap:wrap;gap:6px;">
            ${it.equipSlot ? `<span class="wiki-badge gold">${escapeHtml(translateEquipSlot(it.equipSlot, it.twoHanded))}</span>` : ''}
            ${!it.obtainable ? `<span class="wiki-badge unobtainable">${escapeHtml(t('wiki.items.unobtainable'))}</span>` : ''}
          </div>
        </div>
        <div class="wiki-infobox-rows">
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(wl('Availability', 'Disponibilidade', 'Disponibilidad'))}</span><span class="wiki-infobox-v">${it.obtainable ? `<span class="wiki-badge emerald">${escapeHtml(t('wiki.items.obtainable'))}</span>` : `<span class="wiki-badge unobtainable">${escapeHtml(t('wiki.items.unobtainable'))}</span>`}</span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">ID</span><span class="wiki-infobox-v">${escapeHtml(it.id)} (#${it.numericId})</span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(t('wiki.items.colValue'))}</span><span class="wiki-infobox-v">${formatGp(it.value)} gp</span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(t('wiki.items.colAlch'))}</span><span class="wiki-infobox-v">${formatGp(it.highAlch)} gp</span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">Low Alch</span><span class="wiki-infobox-v">${formatGp(it.lowAlch)} gp</span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(wl('Weight', 'Peso', 'Peso'))}</span><span class="wiki-infobox-v">${it.weightKg} kg</span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">GE / Trade</span><span class="wiki-infobox-v">${escapeHtml(it.tradeable ? t('wiki.common.yes') : t('wiki.common.no'))}</span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(wl('Stackable', 'Empilhável', 'Apilable'))}</span><span class="wiki-infobox-v">${escapeHtml(it.stackable ? t('wiki.common.yes') : t('wiki.common.no'))}</span></div>
          ${it.attackSpeed ? `<div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(wl('Attack Speed', 'Velocidade', 'Velocidad'))}</span><span class="wiki-infobox-v">${it.attackSpeed} ticks (${(it.attackSpeed * 0.6).toFixed(1)}s)</span></div>` : ''}
          ${it.weaponStyle ? `<div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(wl('Style', 'Estilo', 'Estilo'))}</span><span class="wiki-infobox-v">${escapeHtml(it.weaponStyle)}</span></div>` : ''}
          ${it.healAmount ? `<div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(wl('Heals', 'Cura', 'Cura'))}</span><span class="wiki-infobox-v">+${it.healAmount} HP</span></div>` : ''}
          ${
            reqEntries.length > 0
              ? `<div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(wl('Requirements', 'Requisitos', 'Requisitos'))}</span><span class="wiki-infobox-v">${reqEntries
                  .map(([sk, lv]) => `<a href="#skills/${encodeURIComponent(sk)}">${lv} ${escapeHtml(tSkill(sk))}</a>`)
                  .join(', ')}</span></div>`
              : ''
          }
        </div>
      </aside>
    </div>
  `;
}

// ============================================================================
// 2. NPCS & BOSSES LIST & INTERLINKED OSRS WIKI DETAIL
// ============================================================================
export function renderNpcsList(data: WikiData, state: ListFilterState): string {
  const q = state.q.trim().toLowerCase();
  const filtered = data.npcs.filter((n) => {
    if (state.cat === 'bosses' && !n.isBoss) return false;
    if (state.cat === 'combat' && (n.combatLevel <= 0 || n.isBoss)) return false;
    if (state.cat === 'shops' && !n.shopId) return false;
    if (state.cat === 'utility' && (n.combatLevel > 0 || n.shopId)) return false;
    if (state.cat === 'pickpocket' && !n.pickpocket) return false;
    if (
      q &&
      !n.name.toLowerCase().includes(q) &&
      !n.typeId.includes(q) &&
      !n.locations.some((l) => l.toLowerCase().includes(q))
    ) {
      return false;
    }
    return true;
  });

  filtered.sort((a, b) => {
    if (state.sort === 'cb_desc') return b.combatLevel - a.combatLevel || b.maxHp - a.maxHp;
    if (state.sort === 'hp_desc') return b.maxHp - a.maxHp || b.combatLevel - a.combatLevel;
    return a.name.localeCompare(b.name);
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const page = Math.min(Math.max(1, state.page), totalPages);
  const slice = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const cats: [string, string][] = [
    ['all', t('wiki.filter.all')],
    ['bosses', t('wiki.npcs.catBosses')],
    ['combat', t('wiki.npcs.catMonsters')],
    ['shops', t('wiki.npcs.catShops')],
    ['utility', t('wiki.npcs.catCitizens')],
    ['pickpocket', t('wiki.npcs.catPickpocket')],
  ];

  const from = filtered.length === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const to = Math.min(page * PAGE_SIZE, filtered.length);

  return `
    <div class="wiki-breadcrumb"><a href="#home">Wiki</a> <span>/</span> <span>${escapeHtml(t('wiki.side.npcs'))}</span></div>
    <div class="wiki-page-header">
      <h1>${escapeHtml(t('wiki.npcs.title', { count: data.npcs.length }))}</h1>
      <p>${escapeHtml(t('wiki.npcs.desc', { count: data.npcs.length, bosses: data.meta.counts.bosses }))}</p>
    </div>

    <div class="wiki-toolbar">
      <input class="wiki-filter-input" data-filter-q type="search" value="${escapeHtml(state.q)}" placeholder="${escapeHtml(t('wiki.npcs.placeholder'))}" />
      <select class="wiki-select" data-filter-sort aria-label="${escapeHtml(t('wiki.npcs.sortCombat'))}">
        <option value="cb_desc" ${state.sort === 'cb_desc' ? 'selected' : ''}>${escapeHtml(t('wiki.npcs.sortCombat'))}</option>
        <option value="hp_desc" ${state.sort === 'hp_desc' ? 'selected' : ''}>${escapeHtml(t('wiki.npcs.sortHp'))}</option>
        <option value="name" ${state.sort === 'name' ? 'selected' : ''}>${escapeHtml(t('wiki.items.sortName'))}</option>
      </select>
      <div class="wiki-pills">
        ${cats
          .map(
            ([id, label]) =>
              `<button class="wiki-pill ${state.cat === id ? 'active' : ''}" data-filter-cat="${id}">${escapeHtml(label)}</button>`
          )
          .join('')}
      </div>
    </div>

    <div class="wiki-table-wrap">
      <table class="wiki-table">
        <thead>
          <tr>
            <th>${escapeHtml(t('wiki.npcs.colName'))}</th>
            <th>${escapeHtml(t('wiki.npcs.colCombat'))}</th>
            <th>${escapeHtml(t('wiki.npcs.colHp'))}</th>
            <th>${escapeHtml(t('wiki.npcs.colRole'))}</th>
            <th>${escapeHtml(t('wiki.npcs.colLocations'))}</th>
          </tr>
        </thead>
        <tbody>
          ${
            slice.length === 0
              ? `<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:24px;">${escapeHtml(t('wiki.npcs.empty'))}</td></tr>`
              : slice
                  .map((n) => {
                    const roleBadge = n.isBoss
                      ? `<span class="wiki-badge crimson">${escapeHtml(t('wiki.npcs.bossSingle'))}</span>`
                      : n.shopId
                        ? `<span class="wiki-badge gold">${escapeHtml(t('wiki.npcs.shopkeeperSingle'))}</span>`
                        : n.isBanker
                          ? `<span class="wiki-badge gold">${escapeHtml(t('wiki.npcs.badgeBanker'))}</span>`
                          : n.isGeClerk
                            ? `<span class="wiki-badge sky">${escapeHtml(t('wiki.npcs.badgeGeClerk'))}</span>`
                            : n.combatLevel > 0
                              ? `<span class="wiki-badge">${escapeHtml(t(n.drops.length === 1 ? 'wiki.items.sourceDropOne' : 'wiki.items.sourceDropMany', { n: n.drops.length }))}</span>`
                              : '<span class="wiki-badge">NPC</span>';
                    const locLinksHtml =
                      n.locationLinks.length > 0
                        ? n.locationLinks
                            .slice(0, 3)
                            .map((ll) => `<a href="${locationHref(ll.locationId, ll.kind)}">${escapeHtml(ll.locationName)}</a>`)
                            .join(', ')
                        : escapeHtml(n.locations.slice(0, 3).join(', ') || 'Gielinor');
                    return `
                      <tr>
                        <td>
                          <a class="cell-item" href="#npcs/${encodeURIComponent(n.typeId)}">
                            <img class="wiki-npc-thumb${n.isBoss ? ' boss' : ''}" src="${escapeHtml(n.portrait)}" alt="${escapeHtml(n.name)}" width="42" height="42" loading="lazy" />
                            <div>
                              <strong>${escapeHtml(n.name)}</strong>
                              <div style="font-size:12px;color:var(--text-dim);">${escapeHtml(n.examine)}</div>
                            </div>
                          </a>
                        </td>
                        <td>${n.combatLevel > 0 ? `Lv ${n.combatLevel}` : '—'}</td>
                        <td>${n.combatLevel > 0 ? `${n.maxHp} HP / ${n.maxHit} max` : '—'}</td>
                        <td>${roleBadge}</td>
                        <td style="color:var(--text-muted);font-size:13px;">${locLinksHtml}</td>
                      </tr>
                    `;
                  })
                  .join('')
          }
        </tbody>
      </table>
    </div>

    <div class="wiki-pager">
      <span>${escapeHtml(t('wiki.filter.showing', { from, to, total: filtered.length }))}</span>
      <div>
        <button data-page="${page - 1}" ${page <= 1 ? 'disabled' : ''}>${escapeHtml(t('wiki.filter.prev'))}</button>
        <span style="margin:0 10px;">${escapeHtml(t('wiki.filter.pageOf', { page, total: totalPages }))}</span>
        <button data-page="${page + 1}" ${page >= totalPages ? 'disabled' : ''}>${escapeHtml(t('wiki.filter.next'))}</button>
      </div>
    </div>
  `;
}

export function renderNpcDetail(
  npc: WikiNpc,
  data: WikiData,
  sprite: (id: string, boxed?: boolean) => string,
  linkIndex: WikiLinkIndex
): string {
  const selfHref = `#npcs/${encodeURIComponent(npc.typeId)}`;
  const shop = npc.shopId ? data.shops.find((s) => s.id === npc.shopId) : null;

  const toc: TocSection[] = [];
  if (npc.combatTips || npc.weakness) {
    toc.push({ id: 'npc-strategy', label: wl('Combat Strategy & Weakness', 'Estratégia de Combate e Fraqueza', 'Estrategia de Combate y Debilidad') });
  }
  if (npc.locationLinks.length > 0) {
    toc.push({ id: 'npc-locations', label: wl('Locations & Spawns', 'Localizações e Spawns', 'Ubicaciones y Apariciones') });
  }
  if (shop) {
    toc.push({ id: 'npc-shop', label: wl('Shop Inventory', 'Estoque da Loja', 'Inventario de la Tienda') });
  }
  if (npc.involvedQuests.length > 0) {
    toc.push({ id: 'npc-quests', label: wl('Related Quests', 'Missões Relacionadas', 'Misiones Relacionadas') });
  }
  if (npc.pickpocket) {
    toc.push({ id: 'npc-thieving', label: tSkill('thieving') });
  }
  if (npc.drops.length > 0) {
    toc.push({ id: 'npc-drops', label: t('wiki.npcs.dropTable', { count: npc.drops.length }) });
  }

  const locBadges = npc.locationLinks
    .slice(0, 4)
    .map((ll) => `<a href="${locationHref(ll.locationId, ll.kind)}">${escapeHtml(ll.locationName)}</a>`)
    .join(', ');

  return `
    <div class="wiki-breadcrumb">
      <a href="#home">Wiki</a> <span>/</span> <a href="#npcs">${escapeHtml(t('wiki.side.npcs'))}</a> <span>/</span> <span>${escapeHtml(npc.name)}</span>
    </div>

    <div class="wiki-detail-grid">
      <article class="wiki-article-main">
        <div class="wiki-page-header">
          <h1>${escapeHtml(npc.name)} ${npc.isBoss ? `<span class="wiki-badge crimson" style="vertical-align:middle;">${escapeHtml(t('wiki.npcs.bossSingle'))}</span>` : ''}</h1>
          <p class="wiki-examine-quote">“${linkifyText(npc.examine, linkIndex, selfHref)}”</p>
        </div>

        <p class="wiki-lead">
          ${
            npc.combatLevel > 0
              ? wl(
                  `<strong>${escapeHtml(npc.name)}</strong> is a level <strong>${npc.combatLevel}</strong> ${npc.isBoss ? 'boss' : 'monster'} with <strong>${npc.maxHp} Hitpoints</strong>${locBadges ? `, found in ${locBadges}` : ''}.`,
                  `<strong>${escapeHtml(npc.name)}</strong> é um ${npc.isBoss ? 'chefe' : 'monstro'} de nível <strong>${npc.combatLevel}</strong> com <strong>${npc.maxHp} Hitpoints</strong>${locBadges ? `, encontrado em ${locBadges}` : ''}.`,
                  `<strong>${escapeHtml(npc.name)}</strong> es un ${npc.isBoss ? 'jefe' : 'monstruo'} de nivel <strong>${npc.combatLevel}</strong> con <strong>${npc.maxHp} Hitpoints</strong>${locBadges ? `, encontrado en ${locBadges}` : ''}.`
                )
              : wl(
                  `<strong>${escapeHtml(npc.name)}</strong> is a non-combat NPC${locBadges ? ` located in ${locBadges}` : ''}.`,
                  `<strong>${escapeHtml(npc.name)}</strong> é um NPC pacífico${locBadges ? ` localizado em ${locBadges}` : ''}.`,
                  `<strong>${escapeHtml(npc.name)}</strong> es un NPC pacífico${locBadges ? ` ubicado en ${locBadges}` : ''}.`
                )
          }
        </p>

        ${renderToc(toc)}

        ${
          npc.combatTips || npc.weakness
            ? `<h2 id="npc-strategy" class="wiki-section-title">${escapeHtml(wl('Combat Strategy & Weakness', 'Estratégia de Combate e Fraqueza', 'Estrategia de Combate y Debilidad'))}</h2>
              <div class="wiki-callout">
                ${npc.weakness ? `<div style="margin-bottom:6px;"><strong>${escapeHtml(wl('Weakness', 'Fraqueza', 'Debilidad'))}:</strong> <span class="wiki-badge sky">${escapeHtml(npc.weakness)}</span></div>` : ''}
                ${npc.combatTips ? `<p style="margin:0;">${linkifyText(npc.combatTips, linkIndex, selfHref)}</p>` : ''}
              </div>`
            : ''
        }

        ${
          npc.locationLinks.length > 0
            ? `<h2 id="npc-locations" class="wiki-section-title">${escapeHtml(wl('Locations & Spawns', 'Localizações e Spawns', 'Ubicaciones y Apariciones'))}</h2>
              <div class="wiki-table-wrap">
                <table class="wiki-table">
                  <thead>
                    <tr>
                      <th>${escapeHtml(wl('Location', 'Localização', 'Ubicación'))}</th>
                      <th>${escapeHtml(wl('Count', 'Qtd.', 'Cant.'))}</th>
                      <th>${escapeHtml(wl('Sample Coordinates', 'Coordenadas', 'Coordenadas'))}</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${npc.locationLinks
                      .map(
                        (ll) => `
                          <tr>
                            <td><a href="${locationHref(ll.locationId, ll.kind)}"><strong>${escapeHtml(ll.locationName)}</strong></a></td>
                            <td><span class="wiki-badge gold">${ll.count > 0 ? ll.count : wl('Quest / Boss', 'Missão / Chefe', 'Misión / Jefe')}</span></td>
                            <td>
                              ${
                                ll.coords.length > 0
                                  ? ll.coords
                                      .slice(0, 4)
                                      .map((c) => `<span class="wiki-coord">${formatCoords(c)}</span>`)
                                      .join(' ')
                                  : '<span style="color:var(--text-dim);">—</span>'
                              }
                            </td>
                          </tr>
                        `
                      )
                      .join('')}
                  </tbody>
                </table>
              </div>`
            : ''
        }

        ${
          shop
            ? `<h2 id="npc-shop" class="wiki-section-title">${escapeHtml(wl('Shop Inventory', 'Estoque da Loja', 'Inventario de la Tienda'))}</h2>
              <div class="wiki-callout">
                <strong>${escapeHtml(t('wiki.shops.colName'))}:</strong> <a href="#shops/${encodeURIComponent(shop.id)}"><strong>${escapeHtml(shop.name)}</strong></a> (${shop.stock.length} ${escapeHtml(t('wiki.side.items').toLowerCase())}).
              </div>
              <div class="rune-list">
                ${shop.stock
                  .slice(0, 12)
                  .map(
                    (st) =>
                      `<a class="rune-chip" href="#items/${encodeURIComponent(st.itemId)}">${sprite(st.itemId)}<span>${escapeHtml(st.itemName)} (${formatGp(st.buyPrice)} gp)</span></a>`
                  )
                  .join('')}
              </div>`
            : ''
        }

        ${
          npc.involvedQuests.length > 0
            ? `<h2 id="npc-quests" class="wiki-section-title">${escapeHtml(wl('Related Quests', 'Missões Relacionadas', 'Misiones Relacionadas'))}</h2>
              <div class="wiki-chip-grid">
                ${npc.involvedQuests
                  .map((qr) => {
                    const qName = tQuest(qr.questId)?.name ?? qr.questName;
                    return `<a class="wiki-entity-chip" href="#quests/${encodeURIComponent(qr.questId)}">${renderUiIcon('scroll', 15)}<strong>${escapeHtml(qName)}</strong><span class="wiki-badge ${qr.role === 'starter' ? 'gold' : 'sky'}">${escapeHtml(qr.role === 'starter' ? wl('Quest Starter', 'Início da Missão', 'Inicio de Misión') : wl('Involved', 'Participa', 'Participa'))}</span></a>`;
                  })
                  .join('')}
              </div>`
            : ''
        }

        ${
          npc.pickpocket
            ? `<h2 id="npc-thieving" class="wiki-section-title">${escapeHtml(tSkill('thieving'))}</h2>
              <div class="wiki-card">
                <p><strong>${escapeHtml(t('wiki.skills.colLevel'))} ${npc.pickpocket.reqLevel} <a href="#skills/thieving">${escapeHtml(tSkill('thieving'))}</a></strong> · <strong>${npc.pickpocket.xp} XP</strong> · <strong>${npc.pickpocket.coins} gp</strong> (${wl('fail damage', 'dano ao falhar', 'daño al fallar')}: ${npc.pickpocket.failDamage})</p>
              </div>`
            : ''
        }

        ${
          npc.drops.length > 0
            ? `<h2 id="npc-drops" class="wiki-section-title">${escapeHtml(t('wiki.npcs.dropTable', { count: npc.drops.length }))}</h2>
              <div class="wiki-table-wrap">
                <table class="wiki-table">
                  <thead>
                    <tr>
                      <th>${escapeHtml(t('wiki.items.colItem'))}</th>
                      <th>${escapeHtml(t('wiki.npcs.colQty'))}</th>
                      <th>${escapeHtml(wl('Rarity', 'Raridade', 'Rareza'))}</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${[...npc.drops]
                      .sort((a, b) => b.chance - a.chance || a.itemName.localeCompare(b.itemName))
                      .map(
                        (d) => `
                          <tr>
                            <td>
                              <a class="cell-item" href="#items/${encodeURIComponent(d.itemId)}">
                                ${sprite(d.itemId, true)}
                                <strong>${escapeHtml(d.itemName)}</strong>
                              </a>
                            </td>
                            <td>${d.minQty === d.maxQty ? formatNumber(d.minQty) : `${formatNumber(d.minQty)}–${formatNumber(d.maxQty)}`}</td>
                            <td>${renderRarityBadge(d.chance)}</td>
                          </tr>
                        `
                      )
                      .join('')}
                  </tbody>
                </table>
              </div>`
            : `<p style="color:var(--text-muted);margin-top:16px;">${escapeHtml(t('wiki.npcs.noDrops'))}</p>`
        }
      </article>

      <aside class="wiki-infobox">
        <div class="wiki-infobox-head">
          <div class="wiki-infobox-portrait${npc.isBoss ? ' boss' : ''}">
            <img src="${escapeHtml(npc.portrait)}" alt="${escapeHtml(npc.name)}" width="220" height="220" />
          </div>
          <h2>${escapeHtml(npc.name)}</h2>
          ${npc.isBoss ? `<div style="margin-top:6px;"><span class="wiki-badge crimson">${escapeHtml(t('wiki.npcs.bossEncounter'))}</span></div>` : ''}
        </div>
        <div class="wiki-infobox-rows">
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">NPC ID</span><span class="wiki-infobox-v">${escapeHtml(npc.typeId)}</span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(t('wiki.npcs.colCombat'))}</span><span class="wiki-infobox-v">${npc.combatLevel > 0 ? `Lv ${npc.combatLevel}` : escapeHtml(t('wiki.npcs.nonCombat'))}</span></div>
          ${npc.combatLevel > 0 ? `<div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(tSkill('hitpoints'))}</span><span class="wiki-infobox-v">${npc.maxHp}</span></div>` : ''}
          ${npc.combatLevel > 0 ? `<div class="wiki-infobox-row"><span class="wiki-infobox-k">Max Hit</span><span class="wiki-infobox-v">${npc.maxHit} (${escapeHtml(npc.attackStyle)})</span></div>` : ''}
          ${npc.combatLevel > 0 ? `<div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(wl('Attack Speed', 'Velocidade', 'Velocidad'))}</span><span class="wiki-infobox-v">${npc.attackSpeed} ticks</span></div>` : ''}
          ${npc.combatLevel > 0 ? `<div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(wl('Aggressive', 'Agressivo', 'Agresivo'))}</span><span class="wiki-infobox-v">${escapeHtml(npc.aggressive ? t('wiki.common.yes') : t('wiki.common.no'))}</span></div>` : ''}
          ${npc.weakness ? `<div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(wl('Weakness', 'Fraqueza', 'Debilidad'))}</span><span class="wiki-infobox-v">${escapeHtml(npc.weakness)}</span></div>` : ''}
          ${npc.shopId && npc.shopName ? `<div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(wl('Shop', 'Loja', 'Tienda'))}</span><span class="wiki-infobox-v"><a href="#shops/${encodeURIComponent(npc.shopId)}">${escapeHtml(npc.shopName)}</a></span></div>` : ''}
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">Spawns</span><span class="wiki-infobox-v">${npc.spawnCount > 0 ? npc.spawnCount : 'Quest'}</span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(t('wiki.npcs.colLocations'))}</span><span class="wiki-infobox-v">${locBadges || 'Quest'}</span></div>
        </div>
      </aside>
    </div>
  `;
}

// ============================================================================
// 3. QUESTS LIST & OSRS WIKI INTERLINKED DETAIL
// ============================================================================
export function renderQuestsList(data: WikiData, state: ListFilterState): string {
  const q = state.q.trim().toLowerCase();
  const filtered = data.quests.filter((quest) => {
    const loc = tQuest(quest.id);
    if (state.cat !== 'all' && quest.difficulty.toLowerCase() !== state.cat) return false;
    if (
      q &&
      !quest.name.toLowerCase().includes(q) &&
      !(loc?.name.toLowerCase().includes(q)) &&
      !quest.startNpcName.toLowerCase().includes(q) &&
      !quest.startLocation.toLowerCase().includes(q) &&
      !(loc?.startLocation.toLowerCase().includes(q))
    ) {
      return false;
    }
    return true;
  });

  return `
    <div class="wiki-breadcrumb"><a href="#home">Wiki</a> <span>/</span> <span>${escapeHtml(t('wiki.side.quests'))}</span></div>
    <div class="wiki-page-header">
      <h1>${escapeHtml(t('wiki.quests.title', { count: data.quests.length, qp: data.meta.counts.questPoints }))}</h1>
      <p>${escapeHtml(t('wiki.quests.desc'))}</p>
    </div>

    <div class="wiki-toolbar">
      <input class="wiki-filter-input" data-filter-q type="search" value="${escapeHtml(state.q)}" placeholder="${escapeHtml(t('wiki.quests.placeholder'))}" />
      <div class="wiki-pills">
        <button class="wiki-pill ${state.cat === 'all' ? 'active' : ''}" data-filter-cat="all">${escapeHtml(t('wiki.filter.all'))} (${data.quests.length})</button>
        <button class="wiki-pill ${state.cat === 'novice' ? 'active' : ''}" data-filter-cat="novice">${escapeHtml(t('wiki.quests.novice'))}</button>
        <button class="wiki-pill ${state.cat === 'intermediate' ? 'active' : ''}" data-filter-cat="intermediate">${escapeHtml(t('wiki.quests.intermediate'))}</button>
      </div>
    </div>

    <div class="wiki-table-wrap">
      <table class="wiki-table">
        <thead>
          <tr>
            <th>${escapeHtml(t('wiki.quests.colQuest'))}</th>
            <th>${escapeHtml(t('wiki.quests.colDiff'))}</th>
            <th>${escapeHtml(wl('Length', 'Duração', 'Duración'))}</th>
            <th>${escapeHtml(t('wiki.quests.colQp'))}</th>
            <th>${escapeHtml(t('wiki.quests.colStart'))}</th>
            <th>${escapeHtml(t('wiki.quests.colRewards'))}</th>
          </tr>
        </thead>
        <tbody>
          ${filtered
            .map((quest) => {
              const loc = tQuest(quest.id);
              const qName = loc?.name ?? quest.name;
              const qDiff = loc?.difficulty ?? quest.difficulty;
              const qLoc = loc?.startLocation ?? quest.startLocation;
              const qUnlock = loc?.unlockText ?? quest.unlockText;
              const xpList = Object.entries(quest.xpRewards)
                .map(([sk, amt]) => `${formatNumber(amt)} ${tSkill(sk)}`)
                .join(', ');
              const lenLabel =
                quest.length === 'Long'
                  ? wl('Long', 'Longa', 'Larga')
                  : quest.length === 'Medium'
                    ? wl('Medium', 'Média', 'Media')
                    : wl('Short', 'Curta', 'Corta');
              return `
                <tr>
                  <td>
                    <a class="cell-item" href="#quests/${encodeURIComponent(quest.id)}">
                      <img class="wiki-npc-thumb" src="${escapeHtml(quest.startNpcPortrait)}" alt="${escapeHtml(quest.startNpcName)}" width="40" height="40" loading="lazy" />
                      <strong>${escapeHtml(qName)}</strong>
                    </a>
                  </td>
                  <td><span class="wiki-badge ${quest.difficulty === 'Intermediate' ? 'violet' : 'emerald'}">${escapeHtml(qDiff)}</span></td>
                  <td><span class="wiki-badge">${escapeHtml(lenLabel)}</span></td>
                  <td><span class="wiki-badge gold">${quest.questPoints} ${escapeHtml(t('wiki.quests.colQp'))}</span></td>
                  <td>
                    <a href="#npcs/${encodeURIComponent(quest.startNpcId)}">${escapeHtml(quest.startNpcName)}</a>
                    <div style="font-size:12px;color:var(--text-dim);"><a href="${locationHref(quest.startLocationId, 'location')}">${escapeHtml(qLoc)}</a></div>
                  </td>
                  <td style="font-size:13px;color:var(--text-muted);">${escapeHtml(xpList || qUnlock || 'Items & GP')}</td>
                </tr>
              `;
            })
            .join('')}
        </tbody>
      </table>
    </div>
  `;
}

export function renderQuestDetail(
  quest: WikiQuest,
  sprite: (id: string, boxed?: boolean) => string,
  linkIndex: WikiLinkIndex
): string {
  const lang = getLang();
  const selfHref = `#quests/${encodeURIComponent(quest.id)}`;
  const loc = tQuest(quest.id);
  const qName = loc?.name ?? quest.name;
  const qDiff = loc?.difficulty ?? quest.difficulty;
  const qLoc = loc?.startLocation ?? quest.startLocation;
  const qUnlock = loc?.unlockText ?? quest.unlockText;
  const lenLabel =
    quest.length === 'Long'
      ? wl('Long', 'Longa', 'Larga')
      : quest.length === 'Medium'
        ? wl('Medium', 'Média', 'Media')
        : wl('Short', 'Curta', 'Corta');

  const xpEntries = Object.entries(quest.xpRewards);
  const skillReqs = Object.entries(quest.requiredSkills ?? {});

  const toc: TocSection[] = [
    { id: 'quest-reqs', label: wl('Requirements & Items Needed', 'Requisitos e Itens Necessários', 'Requisitos y Objetos Necesarios') },
    { id: 'quest-walkthrough', label: t('wiki.quests.walkthrough') },
    { id: 'quest-rewards', label: t('wiki.quests.rewards') },
  ];
  if (quest.involvedNpcs.length > 0 || quest.relatedLocations.length > 0) {
    toc.push({ id: 'quest-cast', label: wl('Involved NPCs & Locations', 'NPCs e Localizações', 'NPCs y Ubicaciones') });
  }

  const npcLinkHtml = `<a href="#npcs/${encodeURIComponent(quest.startNpcId)}"><strong>${escapeHtml(quest.startNpcName)}</strong></a>`;
  const locLinkHtml = `<a href="${locationHref(quest.startLocationId, 'location')}"><strong>${escapeHtml(qLoc)}</strong></a>`;
  const startPromptHtml = escapeHtml(
    t('wiki.quests.startPrompt', { npc: '__NPC_SLOT__', location: '__LOC_SLOT__' })
  )
    .replace('__NPC_SLOT__', npcLinkHtml)
    .replace('__LOC_SLOT__', locLinkHtml);

  return `
    <div class="wiki-breadcrumb">
      <a href="#home">Wiki</a> <span>/</span> <a href="#quests">${escapeHtml(t('wiki.side.quests'))}</a> <span>/</span> <span>${escapeHtml(qName)}</span>
    </div>

    <div class="wiki-detail-grid">
      <article class="wiki-article-main">
        <div class="wiki-page-header">
          <h1>${escapeHtml(qName)}</h1>
          <p>${startPromptHtml}</p>
        </div>

        ${renderToc(toc)}

        <h2 id="quest-reqs" class="wiki-section-title">${escapeHtml(wl('Requirements & Items Needed', 'Requisitos e Itens Necessários', 'Requisitos y Objetos Necesarios'))}</h2>
        <div class="wiki-card" style="margin-bottom:16px;">
          <div class="rune-list" style="margin-bottom:8px;">
            <span class="wiki-badge ${quest.requiredQp > 0 ? 'crimson' : 'emerald'}">
              ${quest.requiredQp > 0 ? `${quest.requiredQp} ${escapeHtml(t('wiki.quests.colQp'))} ${escapeHtml(wl('Required', 'Necessários', 'Requeridos'))}` : escapeHtml(wl('No Quest Point Requirement', 'Sem Requisito de QP', 'Sin Requisito de QP'))}
            </span>
            ${skillReqs
              .map(
                ([sk, lv]) =>
                  `<a class="wiki-badge gold" href="#skills/${encodeURIComponent(sk)}">${lv} ${escapeHtml(tSkill(sk))}</a>`
              )
              .join('')}
          </div>
          ${
            quest.requiredItems.length > 0
              ? `<div class="wiki-table-wrap" style="margin:8px 0 0;">
                  <table class="wiki-table">
                    <thead>
                      <tr>
                        <th>${escapeHtml(wl('Required Item', 'Item Necessário', 'Objeto Requerido'))}</th>
                        <th>${escapeHtml(t('wiki.npcs.colQty'))}</th>
                        <th>${escapeHtml(wl('How to Obtain', 'Como Obter', 'Cómo Obtener'))}</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${quest.requiredItems
                        .map((ri) => {
                          const howText =
                            lang === 'pt-BR'
                              ? ri.howToGetPt || ri.howToGet
                              : lang === 'es'
                                ? ri.howToGetEs || ri.howToGet
                                : ri.howToGet;
                          return `
                            <tr>
                              <td>
                                <a class="cell-item" href="#items/${encodeURIComponent(ri.itemId)}">
                                  ${sprite(ri.itemId, true)}
                                  <strong>${escapeHtml(ri.itemName)}</strong>
                                </a>
                              </td>
                              <td>${formatNumber(ri.qty)}×</td>
                              <td style="color:var(--text-muted);font-size:13px;">${linkifyText(howText, linkIndex, selfHref)}</td>
                            </tr>
                          `;
                        })
                        .join('')}
                    </tbody>
                  </table>
                </div>`
              : `<p style="margin:0;color:var(--text-muted);">${escapeHtml(wl('No required items to start — everything can be gathered during the quest.', 'Nenhum item obrigatório para começar — tudo pode ser coletado durante a missão.', 'No se requieren objetos para empezar — todo se puede reunir durante la misión.'))}</p>`
          }
          ${
            quest.recommendedItems.length > 0
              ? `<div style="margin-top:12px;">
                  <div class="wiki-sublabel">${escapeHtml(wl('Recommended Items', 'Itens Recomendados', 'Objetos Recomendados'))}</div>
                  <div class="rune-list">
                    ${quest.recommendedItems
                      .map(
                        (rec) =>
                          `<a class="rune-chip" href="#items/${encodeURIComponent(rec.itemId)}" title="${escapeHtml(rec.note)}">${sprite(rec.itemId)}<span>${escapeHtml(rec.itemName)}</span></a>`
                      )
                      .join('')}
                  </div>
                </div>`
              : ''
          }
        </div>

        <h2 id="quest-walkthrough" class="wiki-section-title">${escapeHtml(t('wiki.quests.walkthrough'))}</h2>
        ${
          quest.walkthroughSteps.length > 0
            ? quest.walkthroughSteps
                .map((step, idx) => {
                  const stepTitle =
                    lang === 'pt-BR'
                      ? step.titlePt || step.title
                      : lang === 'es'
                        ? step.titleEs || step.title
                        : step.title;
                  const tipText =
                    lang === 'pt-BR'
                      ? step.detailedTipPt || step.detailedTip
                      : lang === 'es'
                        ? step.detailedTipEs || step.detailedTip
                        : step.detailedTip;
                  const stageLines = loc?.stageJournal[step.stage] ?? step.description;
                  const subSteps = step.subSteps ?? [];
                  const subStepsHaveDialogue = subSteps.some(
                    (s) => s.dialogueHint && s.dialogueHint.length > 0
                  );
                  return `
                    <div class="quest-stage-card">
                      <div class="quest-stage-head">
                        <span class="quest-stage-num">${escapeHtml(wl(`Step ${idx + 1}`, `Passo ${idx + 1}`, `Paso ${idx + 1}`))}</span>
                        <span class="quest-stage-meta">
                          ${step.targetNpcId && step.targetNpcName ? `<a href="#npcs/${encodeURIComponent(step.targetNpcId)}">${escapeHtml(step.targetNpcName)}</a> · ` : ''}
                          <a href="${locationHref(step.locationId, step.locationKind)}">${escapeHtml(step.locationName)}</a>
                          <span class="wiki-coord">${formatCoords(step.coords)}</span>
                        </span>
                      </div>
                      <h3 class="quest-step-title">${linkifyText(stepTitle, linkIndex, selfHref)}</h3>
                      ${
                        tipText
                          ? `<div class="quest-stage-tip"><strong>${escapeHtml(wl('Tip', 'Dica', 'Consejo'))}:</strong> ${linkifyText(tipText, linkIndex, selfHref)}</div>`
                          : ''
                      }
                      ${stageLines.map((l) => `<p class="quest-journal-line">${linkifyText(l, linkIndex, selfHref)}</p>`).join('')}
                      ${
                        step.requiredItems.length > 0
                          ? `<div class="rune-list" style="margin-top:8px;">
                              ${step.requiredItems
                                .map(
                                  (ri) =>
                                    `<a class="rune-chip" href="#items/${encodeURIComponent(ri.itemId)}">${sprite(ri.itemId)}<span>${ri.qty}× ${escapeHtml(ri.itemName)}</span></a>`
                                )
                                .join('')}
                            </div>`
                          : ''
                      }
                      ${
                        subSteps.length > 0
                          ? `<ol class="quest-substeps">
                              ${subSteps
                                .map((sub, subIdx) => {
                                  const subHint =
                                    lang === 'pt-BR'
                                      ? sub.hintPt || sub.hint
                                      : lang === 'es'
                                        ? sub.hintEs || sub.hint
                                        : sub.hint;
                                  const targetHtml =
                                    sub.targetNpcId && sub.targetNpcName
                                      ? `<a href="#npcs/${encodeURIComponent(sub.targetNpcId)}">${escapeHtml(sub.targetNpcName)}</a>`
                                      : sub.targetItemId
                                        ? `<a href="#items/${encodeURIComponent(sub.targetItemId)}">${escapeHtml(sub.targetName)}</a>`
                                        : sub.targetObjectName
                                          ? `<span class="quest-substep-obj">${escapeHtml(sub.targetObjectName)}</span>`
                                          : '';
                                  return `
                                    <li class="quest-substep-item">
                                      <div class="quest-substep-top">
                                        <span class="quest-substep-num">${idx + 1}.${subIdx + 1}</span>
                                        ${sub.actionVerb ? `<span class="quest-substep-verb">${escapeHtml(sub.actionVerb)}</span>` : ''}
                                        <span class="quest-substep-hint">${linkifyText(subHint, linkIndex, selfHref)}</span>
                                      </div>
                                      <div class="quest-substep-meta">
                                        ${targetHtml ? `${targetHtml} <span class="quest-meta-sep">·</span> ` : ''}
                                        <a href="${locationHref(sub.locationId, sub.locationKind)}">${escapeHtml(sub.locationName)}</a>
                                        <span class="wiki-coord">${formatCoords(sub.coords)}</span>
                                      </div>
                                      ${
                                        sub.requiredItems.length > 0
                                          ? `<div class="rune-list" style="margin-top:6px;">
                                              ${sub.requiredItems
                                                .map(
                                                  (ri) =>
                                                    `<a class="rune-chip" href="#items/${encodeURIComponent(ri.itemId)}">${sprite(ri.itemId)}<span>${ri.qty}× ${escapeHtml(ri.itemName)}</span></a>`
                                                )
                                                .join('')}
                                            </div>`
                                          : ''
                                      }
                                      ${
                                        sub.dialogueHint && sub.dialogueHint.length > 0
                                          ? `<div class="quest-dialogue-hint"><strong>${escapeHtml(wl('Dialogue choice', 'Opção de diálogo', 'Opción de diálogo'))}:</strong> ${sub.dialogueHint.map((h) => `<code>${escapeHtml(h)}</code>`).join(' → ')}</div>`
                                          : ''
                                      }
                                    </li>
                                  `;
                                })
                                .join('')}
                            </ol>`
                          : ''
                      }
                      ${
                        !subStepsHaveDialogue && step.dialogueHint && step.dialogueHint.length > 0
                          ? `<div class="quest-dialogue-hint"><strong>${escapeHtml(wl('Dialogue choice', 'Opção de diálogo', 'Opción de diálogo'))}:</strong> ${step.dialogueHint.map((h) => `<code>${escapeHtml(h)}</code>`).join(' → ')}</div>`
                          : ''
                      }
                    </div>
                  `;
                })
                .join('')
            : Object.keys(quest.stages)
                .map(Number)
                .sort((a, b) => a - b)
                .map((st) => {
                  const label =
                    st === 0
                      ? t('wiki.quests.stageStart')
                      : st >= quest.completeStage
                        ? t('wiki.quests.stageDone')
                        : t('wiki.quests.stageNum', { n: st });
                  const lines = loc?.stageJournal[st] ?? quest.stages[String(st)] ?? [];
                  return `
                    <div class="quest-stage-card">
                      <div class="quest-stage-num">${escapeHtml(label)}</div>
                      ${lines.map((l) => `<p style="margin:4px 0;">${linkifyText(l, linkIndex, selfHref)}</p>`).join('')}
                    </div>
                  `;
                })
                .join('')
        }

        <h2 id="quest-rewards" class="wiki-section-title">${escapeHtml(t('wiki.quests.rewards'))}</h2>
        <div class="wiki-card">
          <div><span class="wiki-badge gold">${escapeHtml(t(quest.questPoints === 1 ? 'wiki.quests.questPointOne' : 'wiki.quests.questPointMany', { n: quest.questPoints }))}</span></div>
          ${
            xpEntries.length > 0
              ? `<p><strong>${escapeHtml(t('wiki.quests.experience'))}:</strong> ${xpEntries
                  .map(
                    ([sk, amt]) =>
                      `<a href="#skills/${encodeURIComponent(sk)}"><strong>${formatNumber(amt)} ${escapeHtml(tSkill(sk))} XP</strong></a>`
                  )
                  .join(' · ')}</p>`
              : ''
          }
          ${
            quest.itemRewards.length > 0
              ? `<div class="rune-list" style="margin-top:6px;">
                  ${quest.itemRewards
                    .map(
                      (r) =>
                        `<a class="rune-chip" href="#items/${encodeURIComponent(r.itemId)}">${sprite(r.itemId)}<span>${formatNumber(r.qty)}× ${escapeHtml(r.itemName)}</span></a>`
                    )
                    .join('')}
                </div>`
              : ''
          }
          ${qUnlock ? `<p style="color:var(--accent-emerald);margin-top:6px;"><strong>${escapeHtml(t('wiki.quests.unlock'))}:</strong> ${linkifyText(qUnlock, linkIndex, selfHref)}</p>` : ''}
        </div>

        ${
          quest.involvedNpcs.length > 0 || quest.relatedLocations.length > 0
            ? `<h2 id="quest-cast" class="wiki-section-title">${escapeHtml(wl('Involved NPCs & Locations', 'NPCs e Localizações', 'NPCs y Ubicaciones'))}</h2>
              ${
                quest.involvedNpcs.length > 0
                  ? `<div class="wiki-sublabel">${escapeHtml(t('wiki.side.npcs'))}</div>
                    <div class="wiki-chip-grid" style="margin-bottom:12px;">
                      ${quest.involvedNpcs
                        .map(
                          (n) =>
                            `<a class="wiki-entity-chip" href="#npcs/${encodeURIComponent(n.typeId)}"><img class="wiki-npc-thumb sm" src="${escapeHtml(n.portrait)}" alt="${escapeHtml(n.name)}" width="28" height="28" loading="lazy" /><strong>${escapeHtml(n.name)}</strong>${n.role === 'starter' ? `<span class="wiki-badge gold">${escapeHtml(wl('Start', 'Início', 'Inicio'))}</span>` : ''}</a>`
                        )
                        .join('')}
                    </div>`
                  : ''
              }
              ${
                quest.relatedLocations.length > 0
                  ? `<div class="wiki-sublabel">${escapeHtml(wl('Locations Visited', 'Locais Visitados', 'Lugares Visitados'))}</div>
                    <div class="wiki-chip-grid">
                      ${quest.relatedLocations
                        .map(
                          (rl) =>
                            `<a class="wiki-entity-chip" href="${locationHref(rl.id, rl.kind)}">${renderUiIcon(rl.kind === 'dungeon' ? 'dungeonArch' : 'castle', 15)}<strong>${escapeHtml(rl.name)}</strong></a>`
                        )
                        .join('')}
                    </div>`
                  : ''
              }`
            : ''
        }
      </article>

      <aside class="wiki-infobox">
        <div class="wiki-infobox-banner">
          <img src="${escapeHtml(quest.locationImage)}" alt="${escapeHtml(qLoc)}" />
        </div>
        <div class="wiki-infobox-head">
          <h2>${escapeHtml(qName)}</h2>
          <a class="wiki-quest-infobox-npc" href="#npcs/${encodeURIComponent(quest.startNpcId)}">
            <img class="wiki-npc-thumb md" src="${escapeHtml(quest.startNpcPortrait)}" alt="${escapeHtml(quest.startNpcName)}" width="52" height="52" />
            <div>
              <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.08em;color:var(--text-dim);">${escapeHtml(t('wiki.quests.startNpc'))}</div>
              <strong>${escapeHtml(quest.startNpcName)}</strong>
            </div>
          </a>
        </div>
        <div class="wiki-infobox-rows">
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(t('wiki.quests.colDiff'))}</span><span class="wiki-infobox-v">${escapeHtml(qDiff)}</span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(wl('Length', 'Duração', 'Duración'))}</span><span class="wiki-infobox-v">${escapeHtml(lenLabel)}</span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(t('wiki.quests.questPoints'))}</span><span class="wiki-infobox-v">${quest.questPoints} ${escapeHtml(t('wiki.quests.colQp'))}</span></div>
          ${quest.requiredQp > 0 ? `<div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(wl('QP Needed', 'QP Necess.', 'QP Req.'))}</span><span class="wiki-infobox-v">${quest.requiredQp} QP</span></div>` : ''}
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(t('wiki.quests.startNpc'))}</span><span class="wiki-infobox-v"><a href="#npcs/${encodeURIComponent(quest.startNpcId)}">${escapeHtml(quest.startNpcName)}</a></span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(t('wiki.quests.startLocation'))}</span><span class="wiki-infobox-v"><a href="${locationHref(quest.startLocationId, 'location')}">${escapeHtml(qLoc)}</a></span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(wl('Start Coords', 'Coord. Início', 'Coord. Inicio'))}</span><span class="wiki-infobox-v"><span class="wiki-coord">${formatCoords(quest.startCoords)}</span></span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(t('wiki.quests.stages'))}</span><span class="wiki-infobox-v">${quest.completeStage}</span></div>
        </div>
      </aside>
    </div>
  `;
}

// ============================================================================
// 4. LOCATIONS & CITIES (NEW FIRST-CLASS ENCYCLOPEDIA SECTION!)
// ============================================================================
export function renderLocationsList(data: WikiData, state: ListFilterState): string {
  const q = state.q.trim().toLowerCase();
  const filtered = data.locations.filter((loc) => {
    if (state.cat !== 'all' && loc.category.toLowerCase() !== state.cat) return false;
    const locSummary = pickLoc(loc.summary, loc.summaryPt, loc.summaryEs);
    const locSubAreas = pickLocArr(loc.subAreas, loc.subAreasPt, loc.subAreasEs);
    if (
      q &&
      !loc.name.toLowerCase().includes(q) &&
      !loc.region.toLowerCase().includes(q) &&
      !loc.summary.toLowerCase().includes(q) &&
      !locSummary.toLowerCase().includes(q) &&
      !loc.subAreas.some((s) => s.toLowerCase().includes(q)) &&
      !locSubAreas.some((s) => s.toLowerCase().includes(q)) &&
      !loc.shops.some((sh) => sh.name.toLowerCase().includes(q))
    ) {
      return false;
    }
    return true;
  });

  const cats: [string, string][] = [
    ['all', `${t('wiki.filter.all')} (${data.locations.length})`],
    ['city', wl('Cities', 'Cidades', 'Ciudades')],
    ['town', wl('Towns', 'Vilas', 'Pueblos')],
    ['hub', wl('Hubs', 'Centros', 'Centros')],
    ['island', wl('Islands', 'Ilhas', 'Islas')],
    ['wilderness', 'Wilderness'],
    ['realm', wl('Realms', 'Reinos', 'Reinos')],
  ];

  return `
    <div class="wiki-breadcrumb"><a href="#home">Wiki</a> <span>/</span> <span>${escapeHtml(wl('Locations & Cities', 'Localizações e Cidades', 'Ubicaciones y Ciudades'))}</span></div>
    <div class="wiki-page-header">
      <h1>${escapeHtml(wl(`Locations & Cities (${data.locations.length})`, `Localizações e Cidades (${data.locations.length})`, `Ubicaciones y Ciudades (${data.locations.length})`))}</h1>
      <p>${escapeHtml(wl('Explore every kingdom, town, trading hub, island, and frontier in Open OldRune — complete with facilities, shops, NPCs, quests, ground spawns, and connected dungeons.', 'Explore cada reino, vila, centro comercial, ilha e fronteira em Open OldRune — completo com instalações, lojas, NPCs, missões, coletas e masmorras conectadas.', 'Explora cada reino, pueblo, centro comercial, isla y frontera en Open OldRune — completo con instalaciones, tiendas, NPCs, misiones, apariciones y mazmorras conectadas.'))}</p>
    </div>

    <div class="wiki-toolbar">
      <input class="wiki-filter-input" data-filter-q type="search" value="${escapeHtml(state.q)}" placeholder="${escapeHtml(wl('Filter cities, towns, regions, shops…', 'Filtrar cidades, vilas, regiões, lojas…', 'Filtrar ciudades, pueblos, regiones, tiendas…'))}" />
      <div class="wiki-pills">
        ${cats
          .map(
            ([id, label]) =>
              `<button class="wiki-pill ${state.cat === id ? 'active' : ''}" data-filter-cat="${escapeHtml(id)}">${escapeHtml(label)}</button>`
          )
          .join('')}
      </div>
    </div>

    <div class="wiki-card-grid">
      ${filtered
        .map((loc) => {
          const locCat = pickLoc(loc.category, loc.categoryPt, loc.categoryEs);
          const locSummary = pickLoc(loc.summary, loc.summaryPt, loc.summaryEs);
          return `
            <a class="wiki-card wiki-card-link wiki-media-card" href="#locations/${encodeURIComponent(loc.id)}">
              <div class="wiki-card-media">
                <img src="${escapeHtml(loc.image)}" alt="${escapeHtml(loc.name)}" loading="lazy" />
                <span class="wiki-media-tag ${loc.safeZone ? '' : 'crimson'}">${escapeHtml(loc.safeZone ? locCat : 'PvP Lv 1–56')}</span>
              </div>
              <div class="wiki-card-body">
                <h3>${escapeHtml(loc.name)}</h3>
                <p>${escapeHtml(locSummary)}</p>
                <div class="wiki-loc-card-stats">
                  <span>${loc.shops.length} ${escapeHtml(wl('shops', 'lojas', 'tiendas'))}</span>
                  <span>·</span>
                  <span>${loc.npcs.length + loc.monsters.length} NPCs</span>
                  <span>·</span>
                  <span>${loc.quests.length} ${escapeHtml(wl('quests', 'missões', 'misiones'))}</span>
                  ${loc.connectedDungeons.length > 0 ? `<span>·</span><span>${loc.connectedDungeons.length} ${escapeHtml(wl('dungeons', 'masmorras', 'mazmorras'))}</span>` : ''}
                </div>
              </div>
            </a>
          `;
        })
        .join('')}
    </div>

    <div class="wiki-callout" style="margin-top:24px;">
      <strong>${escapeHtml(wl('Looking for underground areas & boss lairs?', 'Procurando áreas subterrâneas e covis de chefes?', '¿Buscas áreas subterráneas y guaridas de jefes?'))}</strong>
      <a href="#dungeons"><strong>${escapeHtml(wl(`Browse all ${data.dungeons.length} Dungeons & Realms`, `Ver todas as ${data.dungeons.length} Masmorras e Reinos`, `Ver las ${data.dungeons.length} Mazmorras y Reinos`))}</strong></a>.
    </div>
  `;
}

export function renderLocationDetail(
  loc: WikiLocation,
  sprite: (id: string, boxed?: boolean) => string,
  linkIndex: WikiLinkIndex
): string {
  const selfHref = `#locations/${encodeURIComponent(loc.id)}`;
  const locCat = pickLoc(loc.category, loc.categoryPt, loc.categoryEs);
  const locSummary = pickLoc(loc.summary, loc.summaryPt, loc.summaryEs);
  const locDesc = pickLoc(loc.description, loc.descriptionPt, loc.descriptionEs);
  const locSubAreas = pickLocArr(loc.subAreas, loc.subAreasPt, loc.subAreasEs);

  const toc: TocSection[] = [];
  if (loc.facilities.length > 0 || loc.subAreas.length > 0) {
    toc.push({ id: 'loc-facilities', label: wl('Facilities & Landmarks', 'Instalações e Pontos de Interesse', 'Instalaciones y Lugares de Interés') });
  }
  if (loc.transport.length > 0) {
    toc.push({ id: 'loc-transport', label: wl('Transport & Getting There', 'Transporte e Como Chegar', 'Transporte y Cómo Llegar') });
  }
  if (loc.shops.length > 0) {
    toc.push({ id: 'loc-shops', label: `${t('wiki.side.shops')} (${loc.shops.length})` });
  }
  if (loc.quests.length > 0) {
    toc.push({ id: 'loc-quests', label: `${t('wiki.side.quests')} (${loc.quests.length})` });
  }
  if (loc.monsters.length > 0) {
    toc.push({ id: 'loc-monsters', label: wl(`Monsters & Bosses (${loc.monsters.length})`, `Monstros e Chefes (${loc.monsters.length})`, `Monstruos y Jefes (${loc.monsters.length})`) });
  }
  if (loc.npcs.length > 0) {
    toc.push({ id: 'loc-npcs', label: wl(`Citizens & Services (${loc.npcs.length})`, `Cidadãos e Serviços (${loc.npcs.length})`, `Ciudadanos y Servicios (${loc.npcs.length})`) });
  }
  if (loc.groundSpawns.length > 0) {
    toc.push({ id: 'loc-spawns', label: wl(`Ground Item Spawns (${loc.groundSpawns.length})`, `Itens no Chão (${loc.groundSpawns.length})`, `Objetos en el Suelo (${loc.groundSpawns.length})`) });
  }
  if (loc.connectedDungeons.length > 0) {
    toc.push({ id: 'loc-dungeons', label: wl(`Connected Dungeons (${loc.connectedDungeons.length})`, `Masmorras Conectadas (${loc.connectedDungeons.length})`, `Mazmorras Conectadas (${loc.connectedDungeons.length})`) });
  }

  const hasSkillingRes =
    loc.skillingResources.trees.length > 0 ||
    loc.skillingResources.rocks.length > 0 ||
    loc.skillingResources.fishing.length > 0 ||
    loc.skillingResources.stalls.length > 0;

  return `
    <div class="wiki-breadcrumb">
      <a href="#home">Wiki</a> <span>/</span> <a href="#locations">${escapeHtml(wl('Locations', 'Localizações', 'Ubicaciones'))}</a> <span>/</span> <span>${escapeHtml(loc.name)}</span>
    </div>

    <div class="wiki-detail-grid">
      <article class="wiki-article-main">
        <div class="wiki-page-header">
          <h1>${escapeHtml(loc.name)} <span class="wiki-badge ${loc.safeZone ? 'emerald' : 'crimson'}" style="vertical-align:middle;">${escapeHtml(loc.safeZone ? t('wiki.dungeons.safeZone') : 'PvP Lv 1–56')}</span></h1>
          <p>${linkifyText(locSummary, linkIndex, selfHref)}</p>
        </div>

        <p class="wiki-lead">${linkifyText(locDesc, linkIndex, selfHref)}</p>

        ${renderToc(toc)}

        ${
          loc.facilities.length > 0 || locSubAreas.length > 0 || hasSkillingRes
            ? `<h2 id="loc-facilities" class="wiki-section-title">${escapeHtml(wl('Facilities & Landmarks', 'Instalações e Pontos de Interesse', 'Instalaciones y Lugares de Interés'))}</h2>
              ${
                locSubAreas.length > 0
                  ? `<div class="rune-list" style="margin-bottom:12px;">
                      ${locSubAreas.map((sa) => `<span class="wiki-badge gold">${escapeHtml(sa)}</span>`).join('')}
                    </div>`
                  : ''
              }
              ${
                loc.facilities.length > 0
                  ? `<div class="wiki-facility-grid">
                      ${loc.facilities
                        .map(
                          (f) => `
                            <div class="wiki-facility-card">
                              <span class="wiki-emblem-box" aria-hidden="true">${renderUiIcon(getFacilityIconName(f.kind), 18)}</span>
                              <div style="min-width:0;">
                                <div class="wiki-facility-name">${escapeHtml(pickLoc(f.label, f.labelPt, f.labelEs))} <span class="wiki-badge">${f.count}×</span></div>
                                ${f.coords.length > 0 ? `<div class="wiki-facility-coords">${f.coords.slice(0, 2).map((c) => formatCoords(c)).join(' · ')}</div>` : ''}
                              </div>
                            </div>
                          `
                        )
                        .join('')}
                    </div>`
                  : ''
              }
              ${
                hasSkillingRes
                  ? `<div class="wiki-card" style="margin-top:12px;">
                      <div class="wiki-sublabel">${escapeHtml(wl('Skilling Resources', 'Recursos de Coleta', 'Recursos de Habilidades'))}</div>
                      ${loc.skillingResources.trees.length > 0 ? `<p><strong><a href="#skills/woodcutting">${escapeHtml(tSkill('woodcutting'))}</a>:</strong> ${escapeHtml(loc.skillingResources.trees.join(', '))}</p>` : ''}
                      ${loc.skillingResources.rocks.length > 0 ? `<p><strong><a href="#skills/mining">${escapeHtml(tSkill('mining'))}</a>:</strong> ${escapeHtml(loc.skillingResources.rocks.join(', '))}</p>` : ''}
                      ${loc.skillingResources.fishing.length > 0 ? `<p><strong><a href="#skills/fishing">${escapeHtml(tSkill('fishing'))}</a>:</strong> ${escapeHtml(loc.skillingResources.fishing.join(', '))}</p>` : ''}
                      ${loc.skillingResources.stalls.length > 0 ? `<p><strong><a href="#skills/thieving">${escapeHtml(tSkill('thieving'))}</a>:</strong> ${escapeHtml(loc.skillingResources.stalls.join(', '))}</p>` : ''}
                    </div>`
                  : ''
              }`
            : ''
        }

        ${
          loc.transport.length > 0
            ? `<h2 id="loc-transport" class="wiki-section-title">${escapeHtml(wl('Transport & Getting There', 'Transporte e Como Chegar', 'Transporte y Cómo Llegar'))}</h2>
              <div class="wiki-table-wrap">
                <table class="wiki-table">
                  <thead>
                    <tr>
                      <th>${escapeHtml(wl('Method', 'Método', 'Método'))}</th>
                      <th>${escapeHtml(wl('Requirement', 'Requisito', 'Requisito'))}</th>
                      <th>${escapeHtml(wl('Details', 'Detalhes', 'Detalles'))}</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${loc.transport
                      .map((tr) => {
                        const trMethod = pickLoc(tr.method, tr.methodPt, tr.methodEs);
                        const trReq = tr.requirement ? pickLoc(tr.requirement, tr.requirementPt, tr.requirementEs) : '';
                        const trNotes = tr.notes ? pickLoc(tr.notes, tr.notesPt, tr.notesEs) : '';
                        return `
                          <tr>
                            <td><strong>${linkifyText(trMethod, linkIndex, selfHref)}</strong></td>
                            <td>${trReq ? `<span class="wiki-badge gold">${escapeHtml(trReq)}</span>` : `<span class="wiki-badge emerald">${escapeHtml(wl('None', 'Nenhum', 'Ninguno'))}</span>`}</td>
                            <td style="color:var(--text-muted);">${trNotes ? linkifyText(trNotes, linkIndex, selfHref) : '—'}</td>
                          </tr>
                        `;
                      })
                      .join('')}
                  </tbody>
                </table>
              </div>`
            : ''
        }

        ${
          loc.shops.length > 0
            ? `<h2 id="loc-shops" class="wiki-section-title">${escapeHtml(t('wiki.side.shops'))} (${loc.shops.length})</h2>
              <div class="wiki-table-wrap">
                <table class="wiki-table">
                  <thead>
                    <tr>
                      <th>${escapeHtml(t('wiki.shops.colName'))}</th>
                      <th>${escapeHtml(t('wiki.shops.colType'))}</th>
                      <th>${escapeHtml(t('wiki.shops.colKeeper'))}</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${loc.shops
                      .map(
                        (sh) => `
                          <tr>
                            <td><a href="#shops/${encodeURIComponent(sh.id)}"><strong>${escapeHtml(sh.name)}</strong></a></td>
                            <td><span class="wiki-badge ${sh.isGeneralStore ? 'sky' : 'gold'}">${escapeHtml(sh.isGeneralStore ? t('wiki.shops.generalSingle') : t('wiki.shops.specialty'))}</span></td>
                            <td style="color:var(--text-muted);">${sh.keeperName ? linkifyText(sh.keeperName, linkIndex, selfHref) : '—'}</td>
                          </tr>
                        `
                      )
                      .join('')}
                  </tbody>
                </table>
              </div>`
            : ''
        }

        ${
          loc.quests.length > 0
            ? `<h2 id="loc-quests" class="wiki-section-title">${escapeHtml(t('wiki.side.quests'))} (${loc.quests.length})</h2>
              <div class="wiki-table-wrap">
                <table class="wiki-table">
                  <thead>
                    <tr>
                      <th>${escapeHtml(t('wiki.quests.colQuest'))}</th>
                      <th>${escapeHtml(t('wiki.quests.colDiff'))}</th>
                      <th>${escapeHtml(wl('Role', 'Papel', 'Función'))}</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${loc.quests
                      .map((q) => {
                        const qName = tQuest(q.id)?.name ?? q.name;
                        return `
                          <tr>
                            <td><a href="#quests/${encodeURIComponent(q.id)}"><strong>${escapeHtml(qName)}</strong></a></td>
                            <td><span class="wiki-badge ${q.difficulty === 'Intermediate' ? 'violet' : 'emerald'}">${escapeHtml(q.difficulty)}</span></td>
                            <td><span class="wiki-badge ${q.role === 'start' ? 'gold' : ''}">${escapeHtml(q.role === 'start' ? wl('Starts Here', 'Começa Aqui', 'Comienza Aquí') : wl('Visited', 'Visitada', 'Visitada'))}</span></td>
                          </tr>
                        `;
                      })
                      .join('')}
                  </tbody>
                </table>
              </div>`
            : ''
        }

        ${
          loc.monsters.length > 0
            ? `<h2 id="loc-monsters" class="wiki-section-title">${escapeHtml(wl('Monsters & Bosses', 'Monstros e Chefes', 'Monstruos y Jefes'))} (${loc.monsters.length})</h2>
              <div class="wiki-table-wrap">
                <table class="wiki-table">
                  <thead>
                    <tr>
                      <th>${escapeHtml(t('wiki.npcs.colName'))}</th>
                      <th>${escapeHtml(t('wiki.npcs.colCombat'))}</th>
                      <th>Spawns</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${loc.monsters
                      .map(
                        (m) => `
                          <tr>
                            <td>
                              <a class="cell-item" href="#npcs/${encodeURIComponent(m.typeId)}">
                                <img class="wiki-npc-thumb sm${m.isBoss ? ' boss' : ''}" src="${escapeHtml(m.portrait)}" alt="${escapeHtml(m.name)}" width="36" height="36" loading="lazy" />
                                <div>
                                  <strong>${escapeHtml(m.name)}</strong>
                                  ${m.isBoss ? ` <span class="wiki-badge crimson">${escapeHtml(t('wiki.npcs.bossSingle'))}</span>` : ''}
                                </div>
                              </a>
                            </td>
                            <td>Lv ${m.combatLevel}</td>
                            <td>${m.count}</td>
                          </tr>
                        `
                      )
                      .join('')}
                  </tbody>
                </table>
              </div>`
            : ''
        }

        ${
          loc.npcs.length > 0
            ? `<h2 id="loc-npcs" class="wiki-section-title">${escapeHtml(wl('Citizens & Services', 'Cidadãos e Serviços', 'Ciudadanos y Servicios'))} (${loc.npcs.length})</h2>
              <div class="wiki-table-wrap">
                <table class="wiki-table">
                  <thead>
                    <tr>
                      <th>${escapeHtml(t('wiki.npcs.colName'))}</th>
                      <th>${escapeHtml(t('wiki.npcs.colRole'))}</th>
                      <th>Spawns</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${loc.npcs
                      .map(
                        (n) => `
                          <tr>
                            <td>
                              <a class="cell-item" href="#npcs/${encodeURIComponent(n.typeId)}">
                                <img class="wiki-npc-thumb sm" src="${escapeHtml(n.portrait)}" alt="${escapeHtml(n.name)}" width="36" height="36" loading="lazy" />
                                <strong>${escapeHtml(n.name)}</strong>
                              </a>
                            </td>
                            <td>
                              ${
                                n.shopId && n.shopName
                                  ? `<a href="#shops/${encodeURIComponent(n.shopId)}" class="wiki-badge gold">${escapeHtml(n.shopName)}</a>`
                                  : n.isBanker
                                    ? `<span class="wiki-badge gold">${escapeHtml(t('wiki.npcs.badgeBanker'))}</span>`
                                    : '<span class="wiki-badge">NPC</span>'
                              }
                            </td>
                            <td>${n.count}</td>
                          </tr>
                        `
                      )
                      .join('')}
                  </tbody>
                </table>
              </div>`
            : ''
        }

        ${
          loc.groundSpawns.length > 0
            ? `<h2 id="loc-spawns" class="wiki-section-title">${escapeHtml(wl('Ground Item Spawns', 'Itens no Chão', 'Objetos en el Suelo'))} (${loc.groundSpawns.length})</h2>
              <div class="wiki-table-wrap">
                <table class="wiki-table">
                  <thead>
                    <tr>
                      <th>${escapeHtml(t('wiki.items.colItem'))}</th>
                      <th>${escapeHtml(t('wiki.npcs.colQty'))}</th>
                      <th>${escapeHtml(wl('Coords', 'Coordenadas', 'Coordenadas'))}</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${loc.groundSpawns
                      .map(
                        (gs) => `
                          <tr>
                            <td>
                              <a class="cell-item" href="#items/${encodeURIComponent(gs.itemId)}">
                                ${sprite(gs.itemId, true)}
                                <strong>${escapeHtml(gs.itemName)}</strong>
                              </a>
                            </td>
                            <td>${gs.qty}</td>
                            <td><span class="wiki-coord">${formatCoords([gs.plane, gs.x, gs.z])}</span></td>
                          </tr>
                        `
                      )
                      .join('')}
                  </tbody>
                </table>
              </div>`
            : ''
        }

        ${
          loc.connectedDungeons.length > 0
            ? `<h2 id="loc-dungeons" class="wiki-section-title">${escapeHtml(wl('Connected Dungeons & Realms', 'Masmorras e Reinos Conectados', 'Mazmorras y Reinos Conectados'))}</h2>
              <div class="wiki-card-grid">
                ${loc.connectedDungeons
                  .map(
                    (cd) => `
                      <a class="wiki-card wiki-card-link" href="#dungeons/${encodeURIComponent(cd.id)}">
                        <div class="wiki-card-head">
                          <span class="wiki-emblem-box" aria-hidden="true">${renderUiIcon('dungeonArch', 18)}</span>
                          <h3>${escapeHtml(cd.name)}</h3>
                        </div>
                        <p><strong>${escapeHtml(t('wiki.dungeons.entrance'))}:</strong> ${escapeHtml(cd.entrance)}</p>
                      </a>
                    `
                  )
                  .join('')}
              </div>`
            : ''
        }
      </article>

      <aside class="wiki-infobox">
        <div class="wiki-infobox-banner">
          <img src="${escapeHtml(loc.image)}" alt="${escapeHtml(loc.name)}" />
        </div>
        <div class="wiki-infobox-head">
          <h2>${escapeHtml(loc.name)}</h2>
          <div style="margin-top:6px;"><span class="wiki-badge gold">${escapeHtml(loc.region)}</span></div>
        </div>
        <div class="wiki-infobox-rows">
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(t('wiki.dungeons.category'))}</span><span class="wiki-infobox-v">${escapeHtml(locCat)}</span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(t('wiki.dungeons.pvpDanger'))}</span><span class="wiki-infobox-v" style="color:${loc.safeZone ? 'var(--accent-emerald)' : 'var(--accent-crimson)'};">${escapeHtml(loc.safeZone ? t('wiki.dungeons.safeZone') : 'PvP Lv 1–56')}</span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(wl('Center', 'Centro', 'Centro'))}</span><span class="wiki-infobox-v"><span class="wiki-coord">${formatCoords(loc.centerCoords)}</span></span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(wl('Facilities', 'Instalações', 'Instalaciones'))}</span><span class="wiki-infobox-v">${loc.facilities.length}</span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(t('wiki.side.shops'))}</span><span class="wiki-infobox-v">${loc.shops.length}</span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(t('wiki.side.quests'))}</span><span class="wiki-infobox-v">${loc.quests.length}</span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(wl('Monsters', 'Monstros', 'Monstruos'))}</span><span class="wiki-infobox-v">${loc.monsters.length}</span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(wl('Citizens', 'Cidadãos', 'Ciudadanos'))}</span><span class="wiki-infobox-v">${loc.npcs.length}</span></div>
          ${loc.connectedDungeons.length > 0 ? `<div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(t('wiki.side.dungeons'))}</span><span class="wiki-infobox-v">${loc.connectedDungeons.length}</span></div>` : ''}
        </div>
      </aside>
    </div>
  `;
}

// ============================================================================
// 5. SKILLS LIST & 1–99 TRAINING ROADMAP DETAIL
// ============================================================================
export function renderSkillsList(data: WikiData): string {
  return `
    <div class="wiki-breadcrumb"><a href="#home">Wiki</a> <span>/</span> <span>${escapeHtml(t('wiki.side.skills'))}</span></div>
    <div class="wiki-page-header">
      <h1>${escapeHtml(t('wiki.skills.title', { count: data.meta.counts.playableSkills }))}</h1>
      <p>${escapeHtml(t('wiki.skills.desc'))}</p>
    </div>

    <div class="skills-grid">
      ${data.skills
        .map((sk) => {
          const totalEntries = sk.categories.reduce((acc, c) => acc + c.entries.length, 0);
          const skName = tSkill(sk.id);
          const skSummary = pickLoc(sk.summary, sk.summaryPt, sk.summaryEs);
          return sk.playable
            ? `<a class="skill-tile playable" href="#skills/${encodeURIComponent(sk.id)}">
                <div class="skill-tile-top">
                  <div class="skill-tile-title">
                    <span class="skill-icon-badge" aria-hidden="true">${renderSkillIcon(sk.id, 28)}</span>
                    <span class="skill-tile-name">${escapeHtml(skName)}</span>
                  </div>
                  <span class="wiki-badge emerald">${escapeHtml(t('wiki.skills.playable'))}</span>
                </div>
                <p style="margin:0;font-size:13px;color:var(--text-muted);">${escapeHtml(skSummary)}</p>
                <div class="skill-tile-cta"><span>${escapeHtml(t('wiki.skills.milestones', { count: totalEntries }))}${sk.methods.length > 0 ? ` · ${sk.methods.length} ${wl('methods', 'métodos', 'métodos')}` : ''}</span>${renderUiIcon('chevronRight', 14)}</div>
              </a>`
            : `<div class="skill-tile locked">
                <div class="skill-tile-top">
                  <div class="skill-tile-title">
                    <span class="skill-icon-badge" aria-hidden="true">${renderSkillIcon(sk.id, 28)}</span>
                    <span class="skill-tile-name">${escapeHtml(skName)}</span>
                  </div>
                  <span class="wiki-badge">${escapeHtml(t('wiki.skills.comingSoon'))}</span>
                </div>
                <p style="margin:0;font-size:13px;color:var(--text-dim);">${escapeHtml(skSummary)}</p>
              </div>`;
        })
        .join('')}
    </div>
  `;
}

export function renderSkillDetail(
  sk: WikiSkill,
  sprite: (id: string, boxed?: boolean) => string,
  linkIndex: WikiLinkIndex
): string {
  const selfHref = `#skills/${encodeURIComponent(sk.id)}`;
  const skName = tSkill(sk.id);
  const skSummary = pickLoc(sk.summary, sk.summaryPt, sk.summaryEs);
  const skTips = pickLoc(sk.tips, sk.tipsPt, sk.tipsEs);
  const capeId = skillCapeItemId(sk.id);
  const totalMilestones = sk.categories.reduce((a, c) => a + c.entries.length, 0);

  const toc: TocSection[] = [];
  if (sk.trainingBrackets.length > 0) {
    toc.push({ id: 'skill-roadmap', label: wl('1–99 Training Roadmap', 'Guia de Treino 1–99', 'Guía de Entrenamiento 1–99') });
  }
  if (sk.questXpRewards.length > 0) {
    toc.push({ id: 'skill-quests', label: wl('Quests Granting XP', 'Missões que Dão XP', 'Misiones que Otorgan XP') });
  }
  if (sk.methods.length > 0) {
    toc.push({ id: 'skill-methods', label: wl(`XP Methods (${sk.methods.length})`, `Métodos de XP (${sk.methods.length})`, `Métodos de XP (${sk.methods.length})`) });
  }
  sk.categories.forEach((cat, idx) => {
    toc.push({ id: `skill-cat-${idx}`, label: pickLoc(cat.name, cat.namePt, cat.nameEs) });
  });

  return `
    <div class="wiki-breadcrumb">
      <a href="#home">Wiki</a> <span>/</span> <a href="#skills">${escapeHtml(t('wiki.side.skills'))}</a> <span>/</span> <span>${escapeHtml(skName)}</span>
    </div>

    <div class="wiki-detail-grid">
      <article class="wiki-article-main">
        <div class="wiki-page-header">
          <div class="cell-item">
            <span class="skill-icon-badge lg" aria-hidden="true">${renderSkillIcon(sk.id, 36)}</span>
            <div>
              <h1>${escapeHtml(skName)} ${sk.playable ? `<span class="wiki-badge emerald">${escapeHtml(t('wiki.skills.playable'))}</span>` : `<span class="wiki-badge">${escapeHtml(t('wiki.skills.comingSoon'))}</span>`}</h1>
              <p>${linkifyText(skSummary, linkIndex, selfHref)}</p>
            </div>
          </div>
        </div>

        <div class="wiki-callout">
          <strong>${escapeHtml(t('wiki.skills.tip'))}:</strong> ${linkifyText(skTips, linkIndex, selfHref)}
        </div>

        ${renderToc(toc)}

        ${
          sk.trainingBrackets.length > 0
            ? `<h2 id="skill-roadmap" class="wiki-section-title">${escapeHtml(wl('1–99 Training Roadmap', 'Guia de Treino 1–99', 'Guía de Entrenamiento 1–99'))}</h2>
              <div class="wiki-roadmap-list">
                ${sk.trainingBrackets
                  .map(
                    (br) => `
                      <div class="wiki-roadmap-card">
                        <div class="wiki-roadmap-head">
                          <span class="wiki-badge gold">${escapeHtml(wl('Lv', 'Nív.', 'Niv.'))} ${escapeHtml(br.levelRange)}</span>
                          <h3>${escapeHtml(pickLoc(br.method, br.methodPt, br.methodEs))}</h3>
                          <span class="wiki-badge emerald">${formatNumber(br.xpPerAction)} XP</span>
                        </div>
                        <p style="margin:6px 0 8px;color:var(--text-muted);font-size:14px;">${linkifyText(pickLoc(br.notes, br.notesPt, br.notesEs), linkIndex, selfHref)}</p>
                        <div class="rune-list">
                          ${br.targetItemId && br.targetItemName ? `<a class="rune-chip" href="#items/${encodeURIComponent(br.targetItemId)}">${sprite(br.targetItemId)}<span>${escapeHtml(br.targetItemName)}</span></a>` : ''}
                          ${br.locationId && br.locationName ? `<a class="wiki-badge sky" href="${locationHref(br.locationId, br.locationKind ?? 'location')}">${escapeHtml(br.locationName)}</a>` : ''}
                          ${br.npcId && br.npcName ? `<a class="wiki-badge" href="#npcs/${encodeURIComponent(br.npcId)}">${escapeHtml(br.npcName)}</a>` : ''}
                        </div>
                      </div>
                    `
                  )
                  .join('')}
              </div>`
            : ''
        }

        ${
          sk.questXpRewards.length > 0
            ? `<h2 id="skill-quests" class="wiki-section-title">${escapeHtml(wl(`Quests Granting ${skName} XP`, `Missões que Dão XP de ${skName}`, `Misiones que Otorgan XP de ${skName}`))}</h2>
              <div class="wiki-table-wrap">
                <table class="wiki-table">
                  <thead>
                    <tr>
                      <th>${escapeHtml(t('wiki.quests.colQuest'))}</th>
                      <th>${escapeHtml(wl('XP Reward', 'XP de Recompensa', 'XP de Recompensa'))}</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${sk.questXpRewards
                      .map((qr) => {
                        const qName = tQuest(qr.questId)?.name ?? qr.questName;
                        return `
                          <tr>
                            <td><a href="#quests/${encodeURIComponent(qr.questId)}"><strong>${escapeHtml(qName)}</strong></a></td>
                            <td><span class="wiki-badge emerald">+${formatNumber(qr.xp)} XP</span></td>
                          </tr>
                        `;
                      })
                      .join('')}
                  </tbody>
                </table>
              </div>`
            : ''
        }

        ${
          sk.methods.length > 0
            ? `<h2 id="skill-methods" class="wiki-section-title">${escapeHtml(wl('All Training & Action XP Rates', 'Todos os Métodos e Taxas de XP', 'Todos los Métodos y Tasas de XP'))} (${sk.methods.length})</h2>
              <div class="wiki-table-wrap">
                <table class="wiki-table">
                  <thead>
                    <tr>
                      <th style="width:85px;">${escapeHtml(t('wiki.skills.colLevel'))}</th>
                      <th>${escapeHtml(wl('Action / Method', 'Ação / Método', 'Acción / Método'))}</th>
                      <th>${escapeHtml(t('wiki.dungeons.category'))}</th>
                      <th>XP</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${sk.methods
                      .map((m) => {
                        const href = m.iconItemId
                          ? `#items/${encodeURIComponent(m.iconItemId)}`
                          : m.npcId
                            ? `#npcs/${encodeURIComponent(m.npcId)}`
                            : m.spellId
                              ? '#spells'
                              : '';
                        const labelHtml = m.iconItemId
                          ? `<a class="cell-item" href="${href}">${sprite(m.iconItemId, true)}<strong>${escapeHtml(m.name)}</strong></a>`
                          : href
                            ? `<a href="${href}"><strong>${escapeHtml(m.name)}</strong></a>`
                            : `<strong>${escapeHtml(m.name)}</strong>`;
                        return `
                          <tr>
                            <td><span class="wiki-badge gold">Lv ${m.level}</span></td>
                            <td>${labelHtml}</td>
                            <td><span class="wiki-badge">${escapeHtml(m.category)}</span></td>
                            <td><strong>${formatNumber(m.xp)} XP</strong></td>
                          </tr>
                        `;
                      })
                      .join('')}
                  </tbody>
                </table>
              </div>`
            : ''
        }

        ${sk.categories
          .map(
            (cat, idx) => `
              <h2 id="skill-cat-${idx}" class="wiki-section-title">${escapeHtml(pickLoc(cat.name, cat.namePt, cat.nameEs))}</h2>
              <div class="wiki-table-wrap">
                <table class="wiki-table">
                  <thead><tr><th style="width:90px;">${escapeHtml(t('wiki.skills.colLevel'))}</th><th>${escapeHtml(t('wiki.skills.colUnlock'))}</th></tr></thead>
                  <tbody>
                    ${cat.entries
                      .map((e) => {
                        const eLabel = pickLoc(e.label, e.labelPt, e.labelEs);
                        const eSub = e.sub ? pickLoc(e.sub, e.subPt, e.subEs) : '';
                        return `
                          <tr>
                            <td><span class="wiki-badge gold">${escapeHtml(t('wiki.spells.colLvl'))} ${e.lvl}</span></td>
                            <td>
                              <a class="cell-item" href="#items/${encodeURIComponent(e.itemId)}">
                                ${sprite(e.itemId, true)}
                                <div>
                                  <strong>${escapeHtml(eLabel)}</strong>
                                  ${eSub ? `<div style="font-size:12.5px;color:var(--text-dim);">${escapeHtml(eSub)}</div>` : ''}
                                </div>
                              </a>
                            </td>
                          </tr>
                        `;
                      })
                      .join('')}
                  </tbody>
                </table>
              </div>
            `
          )
          .join('')}
      </article>

      <aside class="wiki-infobox">
        <div class="wiki-infobox-head">
          <div style="display:flex;justify-content:center;margin-bottom:8px;">
            <span class="skill-icon-badge lg" aria-hidden="true">${renderSkillIcon(sk.id, 38)}</span>
          </div>
          <h2>${escapeHtml(skName)}</h2>
          <div style="margin-top:6px;"><span class="wiki-badge ${sk.playable ? 'emerald' : ''}">${escapeHtml(sk.playable ? t('wiki.skills.playable') : t('wiki.skills.comingSoon'))}</span></div>
        </div>
        <div class="wiki-infobox-rows">
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(wl('Max Level', 'Nível Máx.', 'Nivel Máx.'))}</span><span class="wiki-infobox-v">99 (13,034,431 XP)</span></div>
          ${sk.playable ? `<div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(wl('Lv 99 Cape', 'Capa Nv 99', 'Capa Niv 99'))}</span><span class="wiki-infobox-v"><a href="#items/${encodeURIComponent(capeId)}">${escapeHtml(sk.name === 'Runecrafting' ? 'Runecraft cape' : `${sk.name} cape`)}</a></span></div>` : ''}
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(wl('Training Stages', 'Etapas 1–99', 'Etapas 1–99'))}</span><span class="wiki-infobox-v">${sk.trainingBrackets.length}</span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(wl('XP Methods', 'Métodos XP', 'Métodos XP'))}</span><span class="wiki-infobox-v">${sk.methods.length}</span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(wl('Unlocks', 'Desbloqueios', 'Desbloqueos'))}</span><span class="wiki-infobox-v">${totalMilestones}</span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(wl('Quest XP Rewards', 'Missões com XP', 'Misiones con XP'))}</span><span class="wiki-infobox-v">${sk.questXpRewards.length}</span></div>
        </div>
      </aside>
    </div>
  `;
}

// ============================================================================
// 6. SHOPS LIST & INTERLINKED DETAIL
// ============================================================================
export function renderShopsList(data: WikiData, state: ListFilterState): string {
  const q = state.q.trim().toLowerCase();
  const filtered = data.shops.filter((sh) => {
    if (state.cat === 'general' && !sh.isGeneralStore) return false;
    if (state.cat === 'specialty' && sh.isGeneralStore) return false;
    if (
      q &&
      !sh.name.toLowerCase().includes(q) &&
      !sh.locationName.toLowerCase().includes(q) &&
      !sh.keepers.some((k) => k.name.toLowerCase().includes(q) || k.locations.some((l) => l.toLowerCase().includes(q))) &&
      !sh.stock.some((st) => st.itemName.toLowerCase().includes(q))
    ) {
      return false;
    }
    return true;
  });

  return `
    <div class="wiki-breadcrumb"><a href="#home">Wiki</a> <span>/</span> <span>${escapeHtml(t('wiki.side.shops'))}</span></div>
    <div class="wiki-page-header">
      <h1>${escapeHtml(t('wiki.shops.title', { count: data.shops.length }))}</h1>
      <p>${escapeHtml(t('wiki.shops.desc', { count: data.shops.length }))}</p>
    </div>

    <div class="wiki-toolbar">
      <input class="wiki-filter-input" data-filter-q type="search" value="${escapeHtml(state.q)}" placeholder="${escapeHtml(t('wiki.shops.placeholder'))}" />
      <div class="wiki-pills">
        <button class="wiki-pill ${state.cat === 'all' ? 'active' : ''}" data-filter-cat="all">${escapeHtml(t('wiki.filter.all'))} (${data.shops.length})</button>
        <button class="wiki-pill ${state.cat === 'specialty' ? 'active' : ''}" data-filter-cat="specialty">${escapeHtml(t('wiki.shops.specialty'))}</button>
        <button class="wiki-pill ${state.cat === 'general' ? 'active' : ''}" data-filter-cat="general">${escapeHtml(t('wiki.shops.general'))}</button>
      </div>
    </div>

    <div class="wiki-table-wrap">
      <table class="wiki-table">
        <thead>
          <tr>
            <th>${escapeHtml(t('wiki.shops.colName'))}</th>
            <th>${escapeHtml(t('wiki.shops.colType'))}</th>
            <th>${escapeHtml(wl('Location', 'Localização', 'Ubicación'))}</th>
            <th>${escapeHtml(t('wiki.shops.colKeeper'))}</th>
            <th>${escapeHtml(t('wiki.shops.colItems'))}</th>
          </tr>
        </thead>
        <tbody>
          ${filtered
            .map((sh) => {
              const primaryKeeper = sh.keepers[0];
              const keeperPortrait = primaryKeeper?.portrait ?? '/assets/wiki/npcs/shopkeeper.webp';
              const keeperAlt = primaryKeeper?.name ?? sh.name;
              const keepersHtml =
                sh.keepers.length > 0
                  ? sh.keepers
                      .map((k) => `<a href="#npcs/${encodeURIComponent(k.typeId)}">${escapeHtml(k.name)}</a>`)
                      .join(', ')
                  : '—';
              return `
                <tr>
                  <td>
                    <a class="cell-item" href="#shops/${encodeURIComponent(sh.id)}">
                      <img class="wiki-npc-thumb" src="${escapeHtml(keeperPortrait)}" alt="${escapeHtml(keeperAlt)}" width="40" height="40" loading="lazy" />
                      <strong>${escapeHtml(sh.name)}</strong>
                    </a>
                  </td>
                  <td><span class="wiki-badge ${sh.isGeneralStore ? 'sky' : 'gold'}">${escapeHtml(sh.isGeneralStore ? t('wiki.shops.generalSingle') : t('wiki.shops.specialty'))}</span></td>
                  <td><a href="${locationHref(sh.locationId, sh.locationKind)}">${escapeHtml(sh.locationName)}</a></td>
                  <td style="color:var(--text-muted);font-size:13px;">${keepersHtml}</td>
                  <td>${sh.stock.length}</td>
                </tr>
              `;
            })
            .join('')}
        </tbody>
      </table>
    </div>
  `;
}

export function renderShopDetail(
  sh: WikiShop,
  sprite: (id: string, boxed?: boolean) => string
): string {
  const primaryKeeper = sh.keepers[0];
  const keeperPortrait = primaryKeeper?.portrait ?? '/assets/wiki/npcs/shopkeeper.webp';
  const typeLabel = sh.isGeneralStore ? t('wiki.shops.generalSingle') : t('wiki.shops.specialtySingle');

  return `
    <div class="wiki-breadcrumb">
      <a href="#home">Wiki</a> <span>/</span> <a href="#shops">${escapeHtml(t('wiki.side.shops'))}</a> <span>/</span> <span>${escapeHtml(sh.name)}</span>
    </div>

    <div class="wiki-detail-grid">
      <article class="wiki-article-main">
        <div class="wiki-page-header">
          <div class="cell-item">
            <img class="wiki-npc-thumb md" src="${escapeHtml(keeperPortrait)}" alt="${escapeHtml(primaryKeeper?.name ?? sh.name)}" width="56" height="56" />
            <div>
              <h1>${escapeHtml(sh.name)} <span class="wiki-badge ${sh.isGeneralStore ? 'sky' : 'gold'}">${escapeHtml(typeLabel)}</span></h1>
              <p>
                ${escapeHtml(t('wiki.shops.runBy'))} ${
                  sh.keepers.length > 0
                    ? sh.keepers
                        .map(
                          (k) =>
                            `<a href="#npcs/${encodeURIComponent(k.typeId)}"><strong>${escapeHtml(k.name)}</strong></a>`
                        )
                        .join(', ')
                    : 'NPC'
                } · <a href="${locationHref(sh.locationId, sh.locationKind)}"><strong>${escapeHtml(sh.locationName)}</strong></a>.
              </p>
            </div>
          </div>
        </div>

        <h2 class="wiki-section-title">${escapeHtml(wl('Shop Stock', 'Estoque da Loja', 'Inventario de la Tienda'))} (${sh.stock.length})</h2>
        <div class="wiki-table-wrap">
          <table class="wiki-table">
            <thead>
              <tr>
                <th>${escapeHtml(t('wiki.items.colItem'))}</th>
                <th>${escapeHtml(t('wiki.shops.colBaseStock'))}</th>
                <th>${escapeHtml(t('wiki.shops.colBuy'))}</th>
                <th>${escapeHtml(t('wiki.shops.colSell'))}</th>
              </tr>
            </thead>
            <tbody>
              ${sh.stock
                .map(
                  (st) => `
                    <tr>
                      <td>
                        <a class="cell-item" href="#items/${encodeURIComponent(st.itemId)}">
                          ${sprite(st.itemId, true)}
                          <strong>${escapeHtml(st.itemName)}</strong>
                        </a>
                      </td>
                      <td>${st.qty}</td>
                      <td>${formatGp(st.buyPrice)} gp</td>
                      <td>${formatGp(st.sellPrice)} gp</td>
                    </tr>
                  `
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </article>

      <aside class="wiki-infobox">
        <div class="wiki-infobox-banner">
          <img src="${escapeHtml(sh.locationImage)}" alt="${escapeHtml(sh.name)}" />
        </div>
        <div class="wiki-infobox-head">
          <h2>${escapeHtml(sh.name)}</h2>
        </div>
        <div class="wiki-infobox-rows">
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(t('wiki.shops.colType'))}</span><span class="wiki-infobox-v">${escapeHtml(typeLabel)}</span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(wl('Location', 'Localização', 'Ubicación'))}</span><span class="wiki-infobox-v"><a href="${locationHref(sh.locationId, sh.locationKind)}">${escapeHtml(sh.locationName)}</a></span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(t('wiki.shops.colItems'))}</span><span class="wiki-infobox-v">${sh.stock.length}</span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">Buy Mult.</span><span class="wiki-infobox-v">${sh.isGeneralStore ? '130%' : '100%'}</span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">Restock</span><span class="wiki-infobox-v">30s</span></div>
        </div>
      </aside>
    </div>
  `;
}

// ============================================================================
// 7. SPELLS REFERENCE
// ============================================================================
export function renderSpellsPage(
  data: WikiData,
  state: ListFilterState,
  sprite: (id: string, boxed?: boolean) => string,
  linkIndex: WikiLinkIndex
): string {
  const q = state.q.trim().toLowerCase();
  const filtered = data.spells.filter((sp) => {
    if (state.cat === 'combat' && sp.kind !== 'combat') return false;
    if (state.cat === 'teleport' && sp.kind !== 'teleport') return false;
    if (state.cat === 'utility' && !['alchemy', 'superheat', 'bones_to_bananas', 'telegrab'].includes(sp.kind)) return false;
    if (state.cat === 'enchant' && sp.kind !== 'enchant') return false;
    if (state.cat === 'curse' && !['curse', 'bind', 'teleblock'].includes(sp.kind)) return false;
    if (q && !sp.name.toLowerCase().includes(q) && !sp.description.toLowerCase().includes(q)) return false;
    return true;
  });

  const cats: [string, string][] = [
    ['all', `${t('wiki.filter.all')} (${data.spells.length})`],
    ['combat', t('wiki.spells.catCombat')],
    ['teleport', t('wiki.spells.catTeleport')],
    ['utility', t('wiki.spells.catUtility')],
    ['enchant', t('wiki.spells.catEnchant')],
    ['curse', t('wiki.spells.catCurse')],
  ];

  return `
    <div class="wiki-breadcrumb"><a href="#home">Wiki</a> <span>/</span> <span>${escapeHtml(t('wiki.side.spells'))}</span></div>
    <div class="wiki-page-header">
      <h1>${escapeHtml(t('wiki.spells.title', { count: data.spells.length }))}</h1>
      <p>${escapeHtml(t('wiki.spells.desc'))}</p>
    </div>

    <div class="wiki-toolbar">
      <input class="wiki-filter-input" data-filter-q type="search" value="${escapeHtml(state.q)}" placeholder="${escapeHtml(t('wiki.spells.placeholder'))}" />
      <div class="wiki-pills">
        ${cats
          .map(
            ([id, label]) =>
              `<button class="wiki-pill ${state.cat === id ? 'active' : ''}" data-filter-cat="${id}">${escapeHtml(label)}</button>`
          )
          .join('')}
      </div>
    </div>

    <div class="wiki-table-wrap">
      <table class="wiki-table">
        <thead>
          <tr>
            <th>${escapeHtml(t('wiki.spells.colLvl'))}</th>
            <th>${escapeHtml(t('wiki.spells.colSpell'))}</th>
            <th>${escapeHtml(t('wiki.spells.colType'))}</th>
            <th>${escapeHtml(t('wiki.spells.colMaxXp'))}</th>
            <th>${escapeHtml(t('wiki.spells.colRunes'))}</th>
          </tr>
        </thead>
        <tbody>
          ${filtered
            .map(
              (sp) => `
                <tr>
                  <td><span class="wiki-badge gold">${escapeHtml(t('wiki.spells.colLvl'))} ${sp.level}</span></td>
                  <td>
                    <div class="cell-item">
                      <span class="wiki-emblem-box spell" style="border-color:${escapeHtml(sp.colorHex)}66;" aria-hidden="true">${renderUiIcon(getSpellIconName(sp.kind), 20)}</span>
                      <div>
                        <strong style="color:${escapeHtml(sp.colorHex)}">${escapeHtml(sp.name)}</strong>
                        <div style="font-size:12.5px;color:var(--text-dim);">${linkifyText(sp.description, linkIndex, '#spells')}</div>
                      </div>
                    </div>
                  </td>
                  <td><span class="wiki-badge">${escapeHtml(sp.kind)}</span></td>
                  <td>${sp.maxHit > 0 ? `Max ${sp.maxHit} · ` : ''}${sp.baseXp} XP</td>
                  <td>
                    ${
                      sp.runes.length === 0
                        ? `<span class="wiki-badge emerald">${escapeHtml(t('wiki.spells.freeRitual'))}</span>`
                        : `<div class="rune-list">
                            ${sp.runes
                              .map(
                                (r) =>
                                  `<a class="rune-chip" href="#items/${encodeURIComponent(r.itemId)}" title="${escapeHtml(r.itemName)}">${sprite(r.itemId)}<span>${r.qty}×</span></a>`
                              )
                              .join('')}
                          </div>`
                    }
                  </td>
                </tr>
              `
            )
            .join('')}
        </tbody>
      </table>
    </div>
  `;
}

// ============================================================================
// 8. PRAYERS REFERENCE
// ============================================================================
export function renderPrayersPage(data: WikiData, linkIndex: WikiLinkIndex): string {
  return `
    <div class="wiki-breadcrumb"><a href="#home">Wiki</a> <span>/</span> <span>${escapeHtml(t('wiki.side.prayers'))}</span></div>
    <div class="wiki-page-header">
      <h1>${escapeHtml(t('wiki.prayers.title', { count: data.prayers.length }))}</h1>
      <p>${escapeHtml(t('wiki.prayers.desc'))}</p>
    </div>

    <div class="wiki-table-wrap">
      <table class="wiki-table">
        <thead>
          <tr>
            <th>${escapeHtml(t('wiki.spells.colLvl'))}</th>
            <th>${escapeHtml(t('wiki.prayers.colPrayer'))}</th>
            <th>${escapeHtml(t('wiki.prayers.colGroup'))}</th>
            <th>${escapeHtml(t('wiki.prayers.colDrain'))}</th>
            <th>${escapeHtml(t('wiki.prayers.colEffect'))}</th>
          </tr>
        </thead>
        <tbody>
          ${data.prayers
            .map(
              (p) => `
                <tr>
                  <td><span class="wiki-badge gold">${escapeHtml(t('wiki.spells.colLvl'))} ${p.level}</span></td>
                  <td>
                    <div class="cell-item">
                      <span class="wiki-emblem-box${p.group === 'OVERHEAD' ? ' overhead' : ''}" aria-hidden="true">${renderUiIcon(getPrayerIconName(p.group), 20)}</span>
                      <strong>${escapeHtml(p.name)}</strong>
                    </div>
                  </td>
                  <td><span class="wiki-badge ${p.group === 'OVERHEAD' ? 'sky' : ''}">${escapeHtml(p.group)}</span></td>
                  <td>${p.drainEffect}/tick</td>
                  <td style="color:var(--text-muted);">${linkifyText(p.description, linkIndex, '#prayers')}</td>
                </tr>
              `
            )
            .join('')}
        </tbody>
      </table>
    </div>
  `;
}

// ============================================================================
// 9. DUNGEONS & REALMS (35) LIST & INTERLINKED DETAIL
// ============================================================================
export function renderDungeonsList(data: WikiData, state: ListFilterState): string {
  const q = state.q.trim().toLowerCase();
  const filtered = data.dungeons.filter((d) => {
    if (state.cat !== 'all' && d.category !== state.cat) return false;
    if (
      q &&
      !d.name.toLowerCase().includes(q) &&
      !d.entrance.toLowerCase().includes(q) &&
      !d.parentLocationName.toLowerCase().includes(q) &&
      !d.description.toLowerCase().includes(q) &&
      !d.monsters.some((m) => m.name.toLowerCase().includes(q))
    ) {
      return false;
    }
    return true;
  });

  const cats = [
    'all',
    'F2P Dungeon',
    'Stronghold of Security',
    'Runecrafting Altar',
    'Boss Lair',
    'Bonus & Endgame',
  ];

  return `
    <div class="wiki-breadcrumb"><a href="#home">Wiki</a> <span>/</span> <span>${escapeHtml(t('wiki.side.dungeons'))}</span></div>
    <div class="wiki-page-header">
      <h1>${escapeHtml(t('wiki.dungeons.title', { count: data.dungeons.length }))}</h1>
      <p>${escapeHtml(t('wiki.dungeons.desc', { count: data.dungeons.length }))}</p>
    </div>

    <div class="wiki-toolbar">
      <input class="wiki-filter-input" data-filter-q type="search" value="${escapeHtml(state.q)}" placeholder="${escapeHtml(t('wiki.dungeons.placeholder'))}" />
      <div class="wiki-pills">
        ${cats
          .map(
            (c) =>
              `<button class="wiki-pill ${state.cat === c ? 'active' : ''}" data-filter-cat="${escapeHtml(c)}">${c === 'all' ? `${escapeHtml(t('wiki.filter.all'))} (${data.dungeons.length})` : escapeHtml(c)}</button>`
          )
          .join('')}
      </div>
    </div>

    <div class="wiki-card-grid">
      ${filtered
        .map(
          (d) => `
            <a class="wiki-card wiki-card-link wiki-media-card" href="#dungeons/${encodeURIComponent(d.id)}">
              <div class="wiki-card-media">
                <img src="${escapeHtml(d.image)}" alt="${escapeHtml(d.name)}" loading="lazy" />
                <span class="wiki-media-tag ${d.category === 'Boss Lair' ? 'crimson' : d.category === 'Runecrafting Altar' ? 'violet' : 'gold'}">${escapeHtml(d.category)}</span>
              </div>
              <div class="wiki-card-body">
                <h3>${escapeHtml(d.name)}</h3>
                <p>${escapeHtml(d.description)}</p>
                <div style="font-size:12px;color:var(--text-dim);margin-top:auto;">
                  <strong>${escapeHtml(t('wiki.dungeons.entrance'))}:</strong> ${escapeHtml(d.entrance)}
                </div>
              </div>
            </a>
          `
        )
        .join('')}
    </div>
  `;
}

export function renderDungeonDetail(
  d: WikiDungeon,
  sprite: (id: string, boxed?: boolean) => string,
  linkIndex: WikiLinkIndex
): string {
  const selfHref = `#dungeons/${encodeURIComponent(d.id)}`;

  const toc: TocSection[] = [
    { id: 'dng-highlights', label: t('wiki.dungeons.highlights') },
  ];
  if (d.facilities.length > 0 || d.ores.length > 0) {
    toc.push({ id: 'dng-facilities', label: wl('Facilities & Mining', 'Instalações e Mineração', 'Instalaciones y Minería') });
  }
  if (d.monsters.length > 0) {
    toc.push({ id: 'dng-monsters', label: `${t('wiki.dungeons.inhabitants')} (${d.monsters.length})` });
  }
  if (d.shops.length > 0) {
    toc.push({ id: 'dng-shops', label: `${t('wiki.side.shops')} (${d.shops.length})` });
  }
  if (d.groundSpawns.length > 0) {
    toc.push({ id: 'dng-spawns', label: wl(`Ground Item Spawns (${d.groundSpawns.length})`, `Itens no Chão (${d.groundSpawns.length})`, `Objetos en el Suelo (${d.groundSpawns.length})`) });
  }
  if (d.relatedQuests.length > 0) {
    toc.push({ id: 'dng-quests', label: wl(`Related Quests (${d.relatedQuests.length})`, `Missões Relacionadas (${d.relatedQuests.length})`, `Misiones Relacionadas (${d.relatedQuests.length})`) });
  }

  return `
    <div class="wiki-breadcrumb">
      <a href="#home">Wiki</a> <span>/</span> <a href="#dungeons">${escapeHtml(t('wiki.side.dungeons'))}</a> <span>/</span> <span>${escapeHtml(d.name)}</span>
    </div>

    <div class="wiki-detail-grid">
      <article class="wiki-article-main">
        <div class="wiki-page-header">
          <h1>${escapeHtml(d.name)}</h1>
          <p>${linkifyText(d.description, linkIndex, selfHref)}</p>
        </div>

        ${renderToc(toc)}

        <h2 id="dng-highlights" class="wiki-section-title">${escapeHtml(t('wiki.dungeons.highlights'))}</h2>
        <ul class="wiki-bullet-list">
          ${d.highlights.map((h) => `<li>${linkifyText(h, linkIndex, selfHref)}</li>`).join('')}
        </ul>

        ${
          d.facilities.length > 0 || d.ores.length > 0
            ? `<h2 id="dng-facilities" class="wiki-section-title">${escapeHtml(wl('Facilities & Mining', 'Instalações e Mineração', 'Instalaciones y Minería'))}</h2>
              ${
                d.ores.length > 0
                  ? `<div style="margin-bottom:10px;">
                      <div class="wiki-sublabel">${escapeHtml(t('wiki.dungeons.ores'))}</div>
                      <div class="rune-list">${d.ores.map((o) => `<span class="wiki-badge gold">${escapeHtml(o)}</span>`).join('')}</div>
                    </div>`
                  : ''
              }
              ${
                d.facilities.length > 0
                  ? `<div class="wiki-facility-grid">
                      ${d.facilities
                        .map(
                          (f) => `
                            <div class="wiki-facility-card">
                              <span class="wiki-emblem-box" aria-hidden="true">${renderUiIcon(getFacilityIconName(f.kind), 18)}</span>
                              <div>
                                <div class="wiki-facility-name">${escapeHtml(pickLoc(f.label, f.labelPt, f.labelEs))} <span class="wiki-badge">${f.count}×</span></div>
                                ${f.coords.length > 0 ? `<div class="wiki-facility-coords">${f.coords.slice(0, 2).map((c) => formatCoords(c)).join(' · ')}</div>` : ''}
                              </div>
                            </div>
                          `
                        )
                        .join('')}
                    </div>`
                  : ''
              }`
            : ''
        }

        ${
          d.monsters.length > 0
            ? `<h2 id="dng-monsters" class="wiki-section-title">${escapeHtml(t('wiki.dungeons.inhabitants'))} (${d.monsters.length})</h2>
              <div class="wiki-table-wrap">
                <table class="wiki-table">
                  <thead>
                    <tr>
                      <th>${escapeHtml(t('wiki.side.npcs'))}</th>
                      <th>${escapeHtml(t('wiki.npcs.colCombat'))}</th>
                      <th>Spawns</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${d.monsters
                      .map(
                        (m) => `
                          <tr>
                            <td>
                              <a class="cell-item" href="#npcs/${encodeURIComponent(m.typeId)}">
                                <img class="wiki-npc-thumb sm${m.isBoss ? ' boss' : ''}" src="${escapeHtml(m.portrait)}" alt="${escapeHtml(m.name)}" width="36" height="36" loading="lazy" />
                                <div>
                                  <strong>${escapeHtml(m.name)}</strong>
                                  ${m.isBoss ? ` <span class="wiki-badge crimson">${escapeHtml(t('wiki.npcs.bossSingle'))}</span>` : ''}
                                </div>
                              </a>
                            </td>
                            <td>${m.combatLevel > 0 ? `Lv ${m.combatLevel}` : escapeHtml(t('wiki.npcs.nonCombat'))}</td>
                            <td>${m.count}</td>
                          </tr>
                        `
                      )
                      .join('')}
                  </tbody>
                </table>
              </div>`
            : ''
        }

        ${
          d.shops.length > 0
            ? `<h2 id="dng-shops" class="wiki-section-title">${escapeHtml(t('wiki.side.shops'))}</h2>
              <div class="wiki-chip-grid">
                ${d.shops
                  .map(
                    (sh) =>
                      `<a class="wiki-entity-chip" href="#shops/${encodeURIComponent(sh.id)}">${renderUiIcon('coins', 15)}<strong>${escapeHtml(sh.name)}</strong></a>`
                  )
                  .join('')}
              </div>`
            : ''
        }

        ${
          d.groundSpawns.length > 0
            ? `<h2 id="dng-spawns" class="wiki-section-title">${escapeHtml(wl('Ground Item Spawns', 'Itens no Chão', 'Objetos en el Suelo'))}</h2>
              <div class="wiki-table-wrap">
                <table class="wiki-table">
                  <thead>
                    <tr>
                      <th>${escapeHtml(t('wiki.items.colItem'))}</th>
                      <th>${escapeHtml(t('wiki.npcs.colQty'))}</th>
                      <th>${escapeHtml(wl('Coords', 'Coordenadas', 'Coordenadas'))}</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${d.groundSpawns
                      .map(
                        (gs) => `
                          <tr>
                            <td>
                              <a class="cell-item" href="#items/${encodeURIComponent(gs.itemId)}">
                                ${sprite(gs.itemId, true)}
                                <strong>${escapeHtml(gs.itemName)}</strong>
                              </a>
                            </td>
                            <td>${gs.qty}</td>
                            <td><span class="wiki-coord">${formatCoords([gs.plane, gs.x, gs.z])}</span></td>
                          </tr>
                        `
                      )
                      .join('')}
                  </tbody>
                </table>
              </div>`
            : ''
        }

        ${
          d.relatedQuests.length > 0
            ? `<h2 id="dng-quests" class="wiki-section-title">${escapeHtml(wl('Related Quests', 'Missões Relacionadas', 'Misiones Relacionadas'))}</h2>
              <div class="wiki-chip-grid">
                ${d.relatedQuests
                  .map((rq) => {
                    const qName = tQuest(rq.id)?.name ?? rq.name;
                    return `<a class="wiki-entity-chip" href="#quests/${encodeURIComponent(rq.id)}">${renderUiIcon('scroll', 15)}<strong>${escapeHtml(qName)}</strong></a>`;
                  })
                  .join('')}
              </div>`
            : ''
        }
      </article>

      <aside class="wiki-infobox">
        <div class="wiki-infobox-banner">
          <img src="${escapeHtml(d.image)}" alt="${escapeHtml(d.name)}" />
        </div>
        <div class="wiki-infobox-head">
          <h2>${escapeHtml(d.name)}</h2>
        </div>
        <div class="wiki-infobox-rows">
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(t('wiki.dungeons.category'))}</span><span class="wiki-infobox-v">${escapeHtml(d.category)}</span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(wl('Region', 'Região', 'Región'))}</span><span class="wiki-infobox-v"><a href="${locationHref(d.parentLocationId, 'location')}">${escapeHtml(d.parentLocationName)}</a></span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(t('wiki.dungeons.entrance'))}</span><span class="wiki-infobox-v">${escapeHtml(d.entrance)}</span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(wl('Center', 'Centro', 'Centro'))}</span><span class="wiki-infobox-v"><span class="wiki-coord">${formatCoords(d.centerCoords)}</span></span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(t('wiki.dungeons.pvpDanger'))}</span><span class="wiki-infobox-v" style="color:${d.safeZone ? 'var(--accent-emerald)' : 'var(--accent-crimson)'};">${escapeHtml(d.safeZone ? t('wiki.dungeons.safeZone') : 'PvP')}</span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(t('wiki.dungeons.uniqueNpcs'))}</span><span class="wiki-infobox-v">${d.monsters.length}</span></div>
        </div>
      </aside>
    </div>
  `;
}
