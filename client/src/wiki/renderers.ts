// Data-driven HTML renderers for all 8 Open OldRune Wiki categories + cross-linked detail views.
// Multi-language aware (EN | PT-BR | ES) — Item names & NPC names NEVER translated!

import type {
  WikiData,
  WikiDungeon,
  WikiItem,
  WikiNpc,
  WikiQuest,
  WikiShop,
  WikiSkill,
} from './types.js';
import { renderSkillIcon, renderUiIcon, type UiIconName } from '../shared/customSvgIcons.js';
import { formatNumber, t, tQuest, tSkill } from '../i18n/index.js';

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

export function escapeHtml(raw: string): string {
  return String(raw)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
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
  if (it.id.endsWith('_rune') || it.id.endsWith('_talisman') || it.id.endsWith('_tiara') || it.id.includes('staff')) return 'magic';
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
// 1. ITEMS LIST & DETAIL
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
    if (state.cat !== 'all' && classifyItem(it) !== state.cat) return false;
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
                        <td style="color:var(--text-muted);font-size:13px;">${escapeHtml(srcParts.join(' · ') || t('wiki.items.sourceCraftQuest'))}</td>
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
  sprite: (id: string, boxed?: boolean) => string
): string {
  const b = it.bonuses;
  const fmtStat = (v?: number, suffix = '') => {
    const n = v ?? 0;
    if (n > 0) return `<span class="stat-pos">+${n}${suffix}</span>`;
    if (n < 0) return `<span class="stat-neg">${n}${suffix}</span>`;
    return `<span style="color:var(--text-dim)">0${suffix}</span>`;
  };

  const reqEntries = it.reqLevels ? Object.entries(it.reqLevels) : [];

  return `
    <div class="wiki-breadcrumb">
      <a href="#home">Wiki</a> <span>/</span> <a href="#items">${escapeHtml(t('wiki.side.items'))}</a> <span>/</span> <span>${escapeHtml(it.name)}</span>
    </div>

    <div class="wiki-detail-grid">
      <div>
        <div class="wiki-page-header">
          <div class="cell-item">
            ${sprite(it.id, true)}
            <div>
              <h1>${escapeHtml(it.name)}</h1>
              <p>“${escapeHtml(it.examine)}”</p>
            </div>
          </div>
        </div>

        ${
          it.specialAttack
            ? `<div class="wiki-callout">
                <strong>Special Attack — ${escapeHtml(it.specialAttack.name)}:</strong>
                <strong>${it.specialAttack.energyCost}%</strong> ·
                ${Math.round(it.specialAttack.accuracyMult * 100)}% Acc ·
                ${Math.round(it.specialAttack.damageMult * 100)}% Dmg ·
                ${it.specialAttack.hits}×
              </div>`
            : ''
        }

        ${
          b
            ? `<h2 class="wiki-section-title">${escapeHtml(t('wiki.items.bonuses'))}</h2>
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
          it.droppedBy.length > 0
            ? `<h2 class="wiki-section-title">${escapeHtml(t('wiki.items.droppedBy', { count: it.droppedBy.length }))}</h2>
              <div class="wiki-table-wrap">
                <table class="wiki-table">
                  <thead><tr><th>${escapeHtml(t('wiki.side.npcs'))}</th><th>${escapeHtml(t('wiki.npcs.colCombat'))}</th><th>${escapeHtml(t('wiki.npcs.colQty'))}</th><th>${escapeHtml(t('wiki.npcs.colRate'))}</th></tr></thead>
                  <tbody>
                    ${it.droppedBy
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
                            <td>${d.minQty === d.maxQty ? d.minQty : `${d.minQty}–${d.maxQty}`}</td>
                            <td><span class="wiki-badge ${d.chance >= 0.99 ? 'emerald' : d.chance <= 0.02 ? 'violet' : 'gold'}">${escapeHtml(formatDropRate(d.chance))}</span></td>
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
            ? `<h2 class="wiki-section-title">${escapeHtml(t('wiki.items.soldIn', { count: it.soldBy.length }))}</h2>
              <div class="wiki-table-wrap">
                <table class="wiki-table">
                  <thead><tr><th>${escapeHtml(t('wiki.shops.colName'))}</th><th>${escapeHtml(t('wiki.shops.colBaseStock'))}</th><th>${escapeHtml(t('wiki.shops.colBuy'))}</th></tr></thead>
                  <tbody>
                    ${it.soldBy
                      .map(
                        (s) => `
                          <tr>
                            <td><a href="#shops/${encodeURIComponent(s.shopId)}"><strong>${escapeHtml(s.name)}</strong></a></td>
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
      </div>

      <aside class="wiki-infobox">
        <div class="wiki-infobox-head">
          ${sprite(it.id, true)}
          <h2>${escapeHtml(it.name)}</h2>
        </div>
        <div class="wiki-infobox-rows">
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">ID</span><span class="wiki-infobox-v">${escapeHtml(it.id)} (#${it.numericId})</span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(t('wiki.items.colValue'))}</span><span class="wiki-infobox-v">${formatGp(it.value)} gp</span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(t('wiki.items.colAlch'))}</span><span class="wiki-infobox-v">${formatGp(it.highAlch)} gp</span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">Low Alch</span><span class="wiki-infobox-v">${formatGp(it.lowAlch)} gp</span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">kg</span><span class="wiki-infobox-v">${it.weightKg} kg</span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">GE / Trade</span><span class="wiki-infobox-v">${escapeHtml(it.tradeable ? t('wiki.common.yes') : t('wiki.common.no'))}</span></div>
          ${it.equipSlot ? `<div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(t('wiki.items.colSlot'))}</span><span class="wiki-infobox-v">${escapeHtml(translateEquipSlot(it.equipSlot, it.twoHanded))}</span></div>` : ''}
          ${it.attackSpeed ? `<div class="wiki-infobox-row"><span class="wiki-infobox-k">Speed</span><span class="wiki-infobox-v">${it.attackSpeed} ticks (${(it.attackSpeed * 0.6).toFixed(1)}s)</span></div>` : ''}
          ${it.healAmount ? `<div class="wiki-infobox-row"><span class="wiki-infobox-k">HP</span><span class="wiki-infobox-v">+${it.healAmount} HP</span></div>` : ''}
          ${
            reqEntries.length > 0
              ? `<div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(t('wiki.skills.colLevel'))}</span><span class="wiki-infobox-v">${reqEntries
                  .map(([sk, lv]) => `${lv} ${escapeHtml(tSkill(sk))}`)
                  .join(', ')}</span></div>`
              : ''
          }
        </div>
      </aside>
    </div>
  `;
}

// ============================================================================
// 2. NPCS & BOSSES LIST & DETAIL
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
                        <td style="color:var(--text-muted);font-size:13px;">${escapeHtml(n.locations.slice(0, 3).join(', ') || 'Gielinor')}</td>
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
  sprite: (id: string, boxed?: boolean) => string
): string {
  const shop = npc.shopId ? data.shops.find((s) => s.id === npc.shopId) : null;
  const startsQuests = data.quests.filter((q) => q.startNpcId === npc.typeId);

  return `
    <div class="wiki-breadcrumb">
      <a href="#home">Wiki</a> <span>/</span> <a href="#npcs">${escapeHtml(t('wiki.side.npcs'))}</a> <span>/</span> <span>${escapeHtml(npc.name)}</span>
    </div>

    <div class="wiki-detail-grid">
      <div>
        <div class="wiki-page-header">
          <h1>${escapeHtml(npc.name)} ${npc.isBoss ? `<span class="wiki-badge crimson" style="vertical-align:middle;">${escapeHtml(t('wiki.npcs.bossSingle'))}</span>` : ''}</h1>
          <p>“${escapeHtml(npc.examine)}”</p>
        </div>

        ${
          shop
            ? `<div class="wiki-callout">
                <strong>${escapeHtml(t('wiki.shops.colName'))}:</strong> <a href="#shops/${encodeURIComponent(shop.id)}"><strong>${escapeHtml(shop.name)}</strong></a> (${shop.stock.length} ${escapeHtml(t('wiki.side.items').toLowerCase())}).
              </div>`
            : ''
        }

        ${
          startsQuests.length > 0
            ? `<div class="wiki-callout">
                <strong>${escapeHtml(t('wiki.quests.startNpc'))}:</strong> ${startsQuests
                  .map((q) => {
                    const loc = tQuest(q.id);
                    return `<a href="#quests/${encodeURIComponent(q.id)}"><strong>${escapeHtml(loc?.name ?? q.name)}</strong></a> (${q.questPoints} ${escapeHtml(t('wiki.quests.colQp'))})`;
                  })
                  .join(', ')}.
              </div>`
            : ''
        }

        ${
          npc.pickpocket
            ? `<h2 class="wiki-section-title">${escapeHtml(tSkill('thieving'))}</h2>
              <div class="wiki-card">
                <p><strong>${escapeHtml(t('wiki.skills.colLevel'))} ${npc.pickpocket.reqLevel} ${escapeHtml(tSkill('thieving'))}</strong> · <strong>${npc.pickpocket.xp} XP</strong> · <strong>${npc.pickpocket.coins} gp</strong> (${npc.pickpocket.failDamage} dmg)</p>
              </div>`
            : ''
        }

        ${
          npc.drops.length > 0
            ? `<h2 class="wiki-section-title">${escapeHtml(t('wiki.npcs.dropTable', { count: npc.drops.length }))}</h2>
              <div class="wiki-table-wrap">
                <table class="wiki-table">
                  <thead><tr><th>${escapeHtml(t('wiki.items.colItem'))}</th><th>${escapeHtml(t('wiki.npcs.colQty'))}</th><th>${escapeHtml(t('wiki.npcs.colRate'))}</th></tr></thead>
                  <tbody>
                    ${npc.drops
                      .map(
                        (d) => `
                          <tr>
                            <td>
                              <a class="cell-item" href="#items/${encodeURIComponent(d.itemId)}">
                                ${sprite(d.itemId, true)}
                                <strong>${escapeHtml(d.itemName)}</strong>
                              </a>
                            </td>
                            <td>${d.minQty === d.maxQty ? d.minQty : `${d.minQty}–${d.maxQty}`}</td>
                            <td><span class="wiki-badge ${d.chance >= 0.99 ? 'emerald' : d.chance <= 0.02 ? 'violet' : 'gold'}">${escapeHtml(formatDropRate(d.chance))}</span></td>
                          </tr>
                        `
                      )
                      .join('')}
                  </tbody>
                </table>
              </div>`
            : `<p style="color:var(--text-muted);">${escapeHtml(t('wiki.npcs.noDrops'))}</p>`
        }
      </div>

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
          ${npc.combatLevel > 0 ? `<div class="wiki-infobox-row"><span class="wiki-infobox-k">Speed</span><span class="wiki-infobox-v">${npc.attackSpeed} ticks</span></div>` : ''}
          ${npc.combatLevel > 0 ? `<div class="wiki-infobox-row"><span class="wiki-infobox-k">Aggr.</span><span class="wiki-infobox-v">${escapeHtml(npc.aggressive ? t('wiki.common.yes') : t('wiki.common.no'))}</span></div>` : ''}
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">Spawns</span><span class="wiki-infobox-v">${npc.spawnCount > 0 ? npc.spawnCount : 'Quest'}</span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(t('wiki.npcs.colLocations'))}</span><span class="wiki-infobox-v">${escapeHtml(npc.locations.join(', ') || 'Quest')}</span></div>
        </div>
      </aside>
    </div>
  `;
}

// ============================================================================
// 3. QUESTS LIST & DETAIL (FULL EN / PT-BR / ES WALKTHROUGHS!)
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
              return `
                <tr>
                  <td>
                    <a class="cell-item" href="#quests/${encodeURIComponent(quest.id)}">
                      <img class="wiki-npc-thumb" src="${escapeHtml(quest.startNpcPortrait)}" alt="${escapeHtml(quest.startNpcName)}" width="40" height="40" loading="lazy" />
                      <strong>${escapeHtml(qName)}</strong>
                    </a>
                  </td>
                  <td><span class="wiki-badge ${quest.difficulty === 'Intermediate' ? 'violet' : 'emerald'}">${escapeHtml(qDiff)}</span></td>
                  <td><span class="wiki-badge gold">${quest.questPoints} ${escapeHtml(t('wiki.quests.colQp'))}</span></td>
                  <td>
                    <a href="#npcs/${encodeURIComponent(quest.startNpcId)}">${escapeHtml(quest.startNpcName)}</a>
                    <div style="font-size:12px;color:var(--text-dim);">${escapeHtml(qLoc)}</div>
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
  sprite: (id: string, boxed?: boolean) => string
): string {
  const loc = tQuest(quest.id);
  const qName = loc?.name ?? quest.name;
  const qDiff = loc?.difficulty ?? quest.difficulty;
  const qLoc = loc?.startLocation ?? quest.startLocation;
  const qUnlock = loc?.unlockText ?? quest.unlockText;

  const stageKeys = Object.keys(quest.stages)
    .map(Number)
    .sort((a, b) => a - b);
  const xpEntries = Object.entries(quest.xpRewards);

  const npcLinkHtml = `<a href="#npcs/${encodeURIComponent(quest.startNpcId)}"><strong>${escapeHtml(quest.startNpcName)}</strong></a>`;
  const startPromptHtml = escapeHtml(
    t('wiki.quests.startPrompt', { npc: '__NPC_SLOT__', location: qLoc })
  ).replace('__NPC_SLOT__', npcLinkHtml);

  return `
    <div class="wiki-breadcrumb">
      <a href="#home">Wiki</a> <span>/</span> <a href="#quests">${escapeHtml(t('wiki.side.quests'))}</a> <span>/</span> <span>${escapeHtml(qName)}</span>
    </div>

    <div class="wiki-detail-grid">
      <div>
        <div class="wiki-page-header">
          <h1>${escapeHtml(qName)}</h1>
          <p>${startPromptHtml}</p>
        </div>

        <h2 class="wiki-section-title">${escapeHtml(t('wiki.quests.walkthrough'))}</h2>
        ${stageKeys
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
                ${lines.map((l) => `<p style="margin:4px 0;">${escapeHtml(l)}</p>`).join('')}
              </div>
            `;
          })
          .join('')}

        <h2 class="wiki-section-title">${escapeHtml(t('wiki.quests.rewards'))}</h2>
        <div class="wiki-card">
          <div><span class="wiki-badge gold">${escapeHtml(t(quest.questPoints === 1 ? 'wiki.quests.questPointOne' : 'wiki.quests.questPointMany', { n: quest.questPoints }))}</span></div>
          ${
            xpEntries.length > 0
              ? `<p><strong>${escapeHtml(t('wiki.quests.experience'))}:</strong> ${xpEntries
                  .map(([sk, amt]) => escapeHtml(t('wiki.quests.xpRewardFmt', { amt: formatNumber(amt), skill: tSkill(sk) })))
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
          ${qUnlock ? `<p style="color:var(--accent-emerald);margin-top:6px;"><strong>${escapeHtml(t('wiki.quests.unlock'))}:</strong> ${escapeHtml(qUnlock)}</p>` : ''}
        </div>
      </div>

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
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(t('wiki.quests.questPoints'))}</span><span class="wiki-infobox-v">${quest.questPoints} ${escapeHtml(t('wiki.quests.colQp'))}</span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(t('wiki.quests.startNpc'))}</span><span class="wiki-infobox-v"><a href="#npcs/${encodeURIComponent(quest.startNpcId)}">${escapeHtml(quest.startNpcName)}</a></span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(t('wiki.quests.startLocation'))}</span><span class="wiki-infobox-v">${escapeHtml(qLoc)}</span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(t('wiki.quests.stages'))}</span><span class="wiki-infobox-v">${quest.completeStage}</span></div>
        </div>
      </aside>
    </div>
  `;
}

// ============================================================================
// 4. SKILLS LIST & DETAIL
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
          return sk.playable
            ? `<a class="skill-tile playable" href="#skills/${encodeURIComponent(sk.id)}">
                <div class="skill-tile-top">
                  <div class="skill-tile-title">
                    <span class="skill-icon-badge" aria-hidden="true">${renderSkillIcon(sk.id, 28)}</span>
                    <span class="skill-tile-name">${escapeHtml(skName)}</span>
                  </div>
                  <span class="wiki-badge emerald">${escapeHtml(t('wiki.skills.playable'))}</span>
                </div>
                <p style="margin:0;font-size:13px;color:var(--text-muted);">${escapeHtml(sk.summary)}</p>
                <div class="skill-tile-cta"><span>${escapeHtml(t('wiki.skills.milestones', { count: totalEntries }))}</span>${renderUiIcon('chevronRight', 14)}</div>
              </a>`
            : `<div class="skill-tile locked">
                <div class="skill-tile-top">
                  <div class="skill-tile-title">
                    <span class="skill-icon-badge" aria-hidden="true">${renderSkillIcon(sk.id, 28)}</span>
                    <span class="skill-tile-name">${escapeHtml(skName)}</span>
                  </div>
                  <span class="wiki-badge">${escapeHtml(t('wiki.skills.comingSoon'))}</span>
                </div>
                <p style="margin:0;font-size:13px;color:var(--text-dim);">${escapeHtml(sk.summary)}</p>
              </div>`;
        })
        .join('')}
    </div>
  `;
}

export function renderSkillDetail(
  sk: WikiSkill,
  sprite: (id: string, boxed?: boolean) => string
): string {
  const skName = tSkill(sk.id);
  return `
    <div class="wiki-breadcrumb">
      <a href="#home">Wiki</a> <span>/</span> <a href="#skills">${escapeHtml(t('wiki.side.skills'))}</a> <span>/</span> <span>${escapeHtml(skName)}</span>
    </div>
    <div class="wiki-page-header">
      <div class="cell-item">
        <span class="skill-icon-badge lg" aria-hidden="true">${renderSkillIcon(sk.id, 36)}</span>
        <div>
          <h1>${escapeHtml(skName)} ${sk.playable ? `<span class="wiki-badge emerald">${escapeHtml(t('wiki.skills.playable'))}</span>` : `<span class="wiki-badge">${escapeHtml(t('wiki.skills.comingSoon'))}</span>`}</h1>
          <p>${escapeHtml(sk.summary)}</p>
        </div>
      </div>
    </div>

    <div class="wiki-callout">
      <strong>${escapeHtml(t('wiki.skills.tip'))}:</strong> ${escapeHtml(sk.tips)}
    </div>

    ${sk.categories
      .map(
        (cat) => `
          <h2 class="wiki-section-title">${escapeHtml(cat.name)}</h2>
          <div class="wiki-table-wrap">
            <table class="wiki-table">
              <thead><tr><th style="width:90px;">${escapeHtml(t('wiki.skills.colLevel'))}</th><th>${escapeHtml(t('wiki.skills.colUnlock'))}</th></tr></thead>
              <tbody>
                ${cat.entries
                  .map(
                    (e) => `
                      <tr>
                        <td><span class="wiki-badge gold">${escapeHtml(t('wiki.spells.colLvl'))} ${e.lvl}</span></td>
                        <td>
                          <a class="cell-item" href="#items/${encodeURIComponent(e.itemId)}">
                            ${sprite(e.itemId, true)}
                            <div>
                              <strong>${escapeHtml(e.label)}</strong>
                              ${e.sub ? `<div style="font-size:12.5px;color:var(--text-dim);">${escapeHtml(e.sub)}</div>` : ''}
                            </div>
                          </a>
                        </td>
                      </tr>
                    `
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        `
      )
      .join('')}
  `;
}

// ============================================================================
// 5. SHOPS LIST & DETAIL
// ============================================================================
export function renderShopsList(data: WikiData, state: ListFilterState): string {
  const q = state.q.trim().toLowerCase();
  const filtered = data.shops.filter((sh) => {
    if (state.cat === 'general' && !sh.isGeneralStore) return false;
    if (state.cat === 'specialty' && sh.isGeneralStore) return false;
    if (
      q &&
      !sh.name.toLowerCase().includes(q) &&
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
              const keeperTxt =
                sh.keepers
                  .map((k) => `${k.name}${k.locations.length ? ` (${k.locations[0]})` : ''}`)
                  .join(', ') || 'Gielinor';
              return `
                <tr>
                  <td>
                    <a class="cell-item" href="#shops/${encodeURIComponent(sh.id)}">
                      <img class="wiki-npc-thumb" src="${escapeHtml(keeperPortrait)}" alt="${escapeHtml(keeperAlt)}" width="40" height="40" loading="lazy" />
                      <strong>${escapeHtml(sh.name)}</strong>
                    </a>
                  </td>
                  <td><span class="wiki-badge ${sh.isGeneralStore ? 'sky' : 'gold'}">${escapeHtml(sh.isGeneralStore ? t('wiki.shops.generalSingle') : t('wiki.shops.specialty'))}</span></td>
                  <td style="color:var(--text-muted);font-size:13px;">${escapeHtml(keeperTxt)}</td>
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
  const primaryLocations = [...new Set(sh.keepers.flatMap((k) => k.locations))];
  const typeLabel = sh.isGeneralStore ? t('wiki.shops.generalSingle') : t('wiki.shops.specialtySingle');

  return `
    <div class="wiki-breadcrumb">
      <a href="#home">Wiki</a> <span>/</span> <a href="#shops">${escapeHtml(t('wiki.side.shops'))}</a> <span>/</span> <span>${escapeHtml(sh.name)}</span>
    </div>

    <div class="wiki-detail-grid">
      <div>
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
                            `<a href="#npcs/${encodeURIComponent(k.typeId)}"><strong>${escapeHtml(k.name)}</strong></a>${k.locations.length ? ` (${escapeHtml(k.locations.join(', '))})` : ''}`
                        )
                        .join(', ')
                    : 'NPC'
                }.
              </p>
            </div>
          </div>
        </div>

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
      </div>

      <aside class="wiki-infobox">
        <div class="wiki-infobox-banner">
          <img src="${escapeHtml(sh.locationImage)}" alt="${escapeHtml(sh.name)}" />
        </div>
        <div class="wiki-infobox-head">
          <h2>${escapeHtml(sh.name)}</h2>
        </div>
        <div class="wiki-infobox-rows">
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(t('wiki.shops.colType'))}</span><span class="wiki-infobox-v">${escapeHtml(typeLabel)}</span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(t('wiki.shops.colItems'))}</span><span class="wiki-infobox-v">${sh.stock.length}</span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">Buy Mult.</span><span class="wiki-infobox-v">${sh.isGeneralStore ? '130%' : '100%'}</span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">Restock</span><span class="wiki-infobox-v">30s</span></div>
          ${primaryLocations.length > 0 ? `<div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(t('wiki.npcs.colLocations'))}</span><span class="wiki-infobox-v">${escapeHtml(primaryLocations.join(', '))}</span></div>` : ''}
        </div>
      </aside>
    </div>
  `;
}

// ============================================================================
// 6. SPELLS REFERENCE
// ============================================================================
export function renderSpellsPage(
  data: WikiData,
  state: ListFilterState,
  sprite: (id: string, boxed?: boolean) => string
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
                        <div style="font-size:12.5px;color:var(--text-dim);">${escapeHtml(sp.description)}</div>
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
                                  `<a class="rune-chip" href="#items/${encodeURIComponent(r.itemId)}">${sprite(r.itemId)}<span>${r.qty}×</span></a>`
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
// 7. PRAYERS REFERENCE
// ============================================================================
export function renderPrayersPage(data: WikiData): string {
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
                  <td style="color:var(--text-muted);">${escapeHtml(p.description)}</td>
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
// 8. DUNGEONS & REALMS (35) LIST & DETAIL
// ============================================================================
export function renderDungeonsList(data: WikiData, state: ListFilterState): string {
  const q = state.q.trim().toLowerCase();
  const filtered = data.dungeons.filter((d) => {
    if (state.cat !== 'all' && d.category !== state.cat) return false;
    if (
      q &&
      !d.name.toLowerCase().includes(q) &&
      !d.entrance.toLowerCase().includes(q) &&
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

export function renderDungeonDetail(d: WikiDungeon): string {
  return `
    <div class="wiki-breadcrumb">
      <a href="#home">Wiki</a> <span>/</span> <a href="#dungeons">${escapeHtml(t('wiki.side.dungeons'))}</a> <span>/</span> <span>${escapeHtml(d.name)}</span>
    </div>

    <div class="wiki-detail-grid">
      <div>
        <div class="wiki-page-header">
          <h1>${escapeHtml(d.name)}</h1>
          <p>${escapeHtml(d.description)}</p>
        </div>

        <h2 class="wiki-section-title">${escapeHtml(t('wiki.dungeons.highlights'))}</h2>
        <ul>
          ${d.highlights.map((h) => `<li>${escapeHtml(h)}</li>`).join('')}
        </ul>

        ${
          d.ores.length > 0
            ? `<h2 class="wiki-section-title">${escapeHtml(t('wiki.dungeons.ores'))}</h2>
              <div class="rune-list">${d.ores.map((o) => `<span class="wiki-badge gold">${escapeHtml(o)}</span>`).join('')}</div>`
            : ''
        }

        ${
          d.monsters.length > 0
            ? `<h2 class="wiki-section-title">${escapeHtml(t('wiki.dungeons.inhabitants'))}</h2>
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
      </div>

      <aside class="wiki-infobox">
        <div class="wiki-infobox-banner">
          <img src="${escapeHtml(d.image)}" alt="${escapeHtml(d.name)}" />
        </div>
        <div class="wiki-infobox-head">
          <h2>${escapeHtml(d.name)}</h2>
        </div>
        <div class="wiki-infobox-rows">
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(t('wiki.dungeons.category'))}</span><span class="wiki-infobox-v">${escapeHtml(d.category)}</span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(t('wiki.dungeons.entrance'))}</span><span class="wiki-infobox-v">${escapeHtml(d.entrance)}</span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(t('wiki.dungeons.pvpDanger'))}</span><span class="wiki-infobox-v" style="color:var(--accent-emerald);">${escapeHtml(t('wiki.dungeons.safeZone'))}</span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">${escapeHtml(t('wiki.dungeons.uniqueNpcs'))}</span><span class="wiki-infobox-v">${d.monsters.length}</span></div>
        </div>
      </aside>
    </div>
  `;
}
