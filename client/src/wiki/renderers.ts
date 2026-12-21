// Data-driven HTML renderers for all 8 Open OldRune Wiki categories + cross-linked detail views.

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
  return Math.max(0, Math.floor(n)).toLocaleString('en-US');
}

export function formatDropRate(chance: number): string {
  if (chance >= 0.999) return 'Always (100%)';
  if (chance <= 0) return 'Rare';
  const denom = Math.round(1 / chance);
  if (denom <= 1) return 'Always';
  const pct = (chance * 100).toFixed(chance >= 0.1 ? 1 : chance >= 0.01 ? 2 : 3);
  return `1/${denom.toLocaleString('en-US')} (${pct}%)`;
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
    ['all', 'All'],
    ['weapons', 'Weapons'],
    ['armour', 'Armour'],
    ['food', 'Food & Potions'],
    ['magic', 'Runes & Magic'],
    ['skilling', 'Skilling'],
    ['misc', 'Quest & Misc'],
  ];

  return `
    <div class="wiki-breadcrumb"><a href="#home">Wiki</a> <span>/</span> <span>Items</span></div>
    <div class="wiki-page-header">
      <h1>Items Database (${data.items.length})</h1>
      <p>Browse all ${data.items.length} items in Open OldRune with real sprites, equipment bonuses, special attacks, High Alchemy values, monster drop sources, and shop availability.</p>
    </div>

    <div class="wiki-toolbar">
      <input class="wiki-filter-input" data-filter-q type="search" value="${escapeHtml(state.q)}" placeholder="Filter items by name or examine text…" />
      <select class="wiki-select" data-filter-sort aria-label="Sort items">
        <option value="name" ${state.sort === 'name' ? 'selected' : ''}>Sort: Name (A–Z)</option>
        <option value="value" ${state.sort === 'value' ? 'selected' : ''}>Sort: Base Value</option>
        <option value="alch" ${state.sort === 'alch' ? 'selected' : ''}>Sort: High Alch</option>
        <option value="str" ${state.sort === 'str' ? 'selected' : ''}>Sort: Melee Strength</option>
      </select>
      <div class="wiki-pills">
        ${cats
          .map(
            ([id, label]) =>
              `<button class="wiki-pill ${state.cat === id ? 'active' : ''}" data-filter-cat="${id}">${label}</button>`
          )
          .join('')}
      </div>
    </div>

    <div class="wiki-table-wrap">
      <table class="wiki-table">
        <thead>
          <tr>
            <th>Item</th>
            <th>Slot / Type</th>
            <th>Value</th>
            <th>High Alch</th>
            <th>Sources</th>
          </tr>
        </thead>
        <tbody>
          ${
            slice.length === 0
              ? `<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:24px;">No matching items found.</td></tr>`
              : slice
                  .map((it) => {
                    const slotLabel = it.equipSlot
                      ? `${it.equipSlot.toUpperCase()}${it.twoHanded ? ' (2H)' : ''}`
                      : it.healAmount
                        ? `Food (+${it.healAmount} HP)`
                        : it.stackable
                          ? 'Stackable'
                          : 'Item';
                    const srcParts: string[] = [];
                    if (it.droppedBy.length > 0) srcParts.push(`${it.droppedBy.length} drop${it.droppedBy.length > 1 ? 's' : ''}`);
                    if (it.soldBy.length > 0) srcParts.push(`${it.soldBy.length} shop${it.soldBy.length > 1 ? 's' : ''}`);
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
                        <td style="color:var(--text-muted);font-size:13px;">${srcParts.join(' · ') || 'Craft / Quest'}</td>
                      </tr>
                    `;
                  })
                  .join('')
          }
        </tbody>
      </table>
    </div>

    <div class="wiki-pager">
      <span>Showing ${filtered.length === 0 ? 0 : (page - 1) * PAGE_SIZE + 1}–${Math.min(page * PAGE_SIZE, filtered.length)} of ${filtered.length} items</span>
      <div>
        <button data-page="${page - 1}" ${page <= 1 ? 'disabled' : ''}>← Prev</button>
        <span style="margin:0 10px;">Page ${page} / ${totalPages}</span>
        <button data-page="${page + 1}" ${page >= totalPages ? 'disabled' : ''}>Next →</button>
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
      <a href="#home">Wiki</a> <span>/</span> <a href="#items">Items</a> <span>/</span> <span>${escapeHtml(it.name)}</span>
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
                Costs <strong>${it.specialAttack.energyCost}%</strong> Special Energy ·
                ${Math.round(it.specialAttack.accuracyMult * 100)}% Accuracy ·
                ${Math.round(it.specialAttack.damageMult * 100)}% Damage ·
                ${it.specialAttack.hits} hit${it.specialAttack.hits > 1 ? 's' : ''}.
              </div>`
            : ''
        }

        ${
          b
            ? `<h2 class="wiki-section-title">Equipment Bonuses</h2>
              <div class="stats-bonus-grid">
                <div class="stats-bonus-box">
                  <h4>Attack Bonus</h4>
                  <div class="stats-bonus-line"><span>Stab</span>${fmtStat(b.stabAtk)}</div>
                  <div class="stats-bonus-line"><span>Slash</span>${fmtStat(b.slashAtk)}</div>
                  <div class="stats-bonus-line"><span>Crush</span>${fmtStat(b.crushAtk)}</div>
                  <div class="stats-bonus-line"><span>Magic</span>${fmtStat(b.magicAtk)}</div>
                  <div class="stats-bonus-line"><span>Ranged</span>${fmtStat(b.rangedAtk)}</div>
                </div>
                <div class="stats-bonus-box">
                  <h4>Defence Bonus</h4>
                  <div class="stats-bonus-line"><span>Stab</span>${fmtStat(b.stabDef)}</div>
                  <div class="stats-bonus-line"><span>Slash</span>${fmtStat(b.slashDef)}</div>
                  <div class="stats-bonus-line"><span>Crush</span>${fmtStat(b.crushDef)}</div>
                  <div class="stats-bonus-line"><span>Magic</span>${fmtStat(b.magicDef)}</div>
                  <div class="stats-bonus-line"><span>Ranged</span>${fmtStat(b.rangedDef)}</div>
                </div>
                <div class="stats-bonus-box">
                  <h4>Other Bonuses</h4>
                  <div class="stats-bonus-line"><span>Melee Str</span>${fmtStat(b.meleeStr)}</div>
                  <div class="stats-bonus-line"><span>Ranged Str</span>${fmtStat(b.rangedStr)}</div>
                  <div class="stats-bonus-line"><span>Magic Dmg</span>${fmtStat(b.magicDmgPct, '%')}</div>
                  <div class="stats-bonus-line"><span>Prayer</span>${fmtStat(b.prayer)}</div>
                </div>
              </div>`
            : ''
        }

        ${
          it.droppedBy.length > 0
            ? `<h2 class="wiki-section-title">Dropped By (${it.droppedBy.length})</h2>
              <div class="wiki-table-wrap">
                <table class="wiki-table">
                  <thead><tr><th>Monster / Boss</th><th>Combat</th><th>Quantity</th><th>Drop Rate</th></tr></thead>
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
                            <td><span class="wiki-badge ${d.chance >= 0.99 ? 'emerald' : d.chance <= 0.02 ? 'violet' : 'gold'}">${formatDropRate(d.chance)}</span></td>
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
            ? `<h2 class="wiki-section-title">Sold In Shops (${it.soldBy.length})</h2>
              <div class="wiki-table-wrap">
                <table class="wiki-table">
                  <thead><tr><th>Shop</th><th>Base Stock</th><th>Buy Price</th></tr></thead>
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
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">Item ID</span><span class="wiki-infobox-v">${escapeHtml(it.id)} (#${it.numericId})</span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">Base Value</span><span class="wiki-infobox-v">${formatGp(it.value)} gp</span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">High Alchemy</span><span class="wiki-infobox-v">${formatGp(it.highAlch)} gp</span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">Low Alchemy</span><span class="wiki-infobox-v">${formatGp(it.lowAlch)} gp</span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">Weight</span><span class="wiki-infobox-v">${it.weightKg} kg</span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">Tradeable</span><span class="wiki-infobox-v">${it.tradeable ? 'Yes' : 'No'}</span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">Stackable / Noteable</span><span class="wiki-infobox-v">${it.stackable ? 'Stackable' : it.noteable ? 'Noteable' : 'No'}</span></div>
          ${it.equipSlot ? `<div class="wiki-infobox-row"><span class="wiki-infobox-k">Equip Slot</span><span class="wiki-infobox-v">${escapeHtml(it.equipSlot)}${it.twoHanded ? ' (2-Handed)' : ''}</span></div>` : ''}
          ${it.attackSpeed ? `<div class="wiki-infobox-row"><span class="wiki-infobox-k">Attack Speed</span><span class="wiki-infobox-v">${it.attackSpeed} ticks (${(it.attackSpeed * 0.6).toFixed(1)}s)</span></div>` : ''}
          ${it.healAmount ? `<div class="wiki-infobox-row"><span class="wiki-infobox-k">Heals</span><span class="wiki-infobox-v">+${it.healAmount} HP</span></div>` : ''}
          ${
            reqEntries.length > 0
              ? `<div class="wiki-infobox-row"><span class="wiki-infobox-k">Requirements</span><span class="wiki-infobox-v">${reqEntries
                  .map(([sk, lv]) => `${lv} ${sk.charAt(0).toUpperCase() + sk.slice(1)}`)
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
    ['all', 'All'],
    ['bosses', 'Bosses'],
    ['combat', 'Monsters'],
    ['shops', 'Shopkeepers'],
    ['utility', 'Quest & Citizens'],
    ['pickpocket', 'Pickpocketable'],
  ];

  return `
    <div class="wiki-breadcrumb"><a href="#home">Wiki</a> <span>/</span> <span>NPCs &amp; Bosses</span></div>
    <div class="wiki-page-header">
      <h1>NPCs, Monsters &amp; Bosses (${data.npcs.length})</h1>
      <p>Complete bestiary of ${data.npcs.length} characters and creatures across Gielinor — including ${data.meta.counts.bosses} iconic bosses, exact spawn zones, combat stats, and full drop tables.</p>
    </div>

    <div class="wiki-toolbar">
      <input class="wiki-filter-input" data-filter-q type="search" value="${escapeHtml(state.q)}" placeholder="Filter NPCs by name or location (e.g. Elvarg, Lumbridge, TzTok-Jad)…" />
      <select class="wiki-select" data-filter-sort aria-label="Sort NPCs">
        <option value="cb_desc" ${state.sort === 'cb_desc' ? 'selected' : ''}>Sort: Highest Combat</option>
        <option value="hp_desc" ${state.sort === 'hp_desc' ? 'selected' : ''}>Sort: Highest HP</option>
        <option value="name" ${state.sort === 'name' ? 'selected' : ''}>Sort: Name (A–Z)</option>
      </select>
      <div class="wiki-pills">
        ${cats
          .map(
            ([id, label]) =>
              `<button class="wiki-pill ${state.cat === id ? 'active' : ''}" data-filter-cat="${id}">${label}</button>`
          )
          .join('')}
      </div>
    </div>

    <div class="wiki-table-wrap">
      <table class="wiki-table">
        <thead>
          <tr><th>Name</th><th>Combat</th><th>HP / Max Hit</th><th>Role / Drops</th><th>Locations</th></tr>
        </thead>
        <tbody>
          ${
            slice.length === 0
              ? `<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:24px;">No matching NPCs found.</td></tr>`
              : slice
                  .map((n) => {
                    const roleBadge = n.isBoss
                      ? '<span class="wiki-badge crimson">Boss</span>'
                      : n.shopId
                        ? '<span class="wiki-badge gold">Shopkeeper</span>'
                        : n.isBanker
                          ? '<span class="wiki-badge gold">Banker</span>'
                          : n.isGeClerk
                            ? '<span class="wiki-badge sky">GE Clerk</span>'
                            : n.combatLevel > 0
                              ? `<span class="wiki-badge">${n.drops.length} drops</span>`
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
                        <td style="color:var(--text-muted);font-size:13px;">${escapeHtml(n.locations.slice(0, 3).join(', ') || (n.isBoss ? 'Quest / Boss Spawn' : 'Gielinor'))}</td>
                      </tr>
                    `;
                  })
                  .join('')
          }
        </tbody>
      </table>
    </div>

    <div class="wiki-pager">
      <span>Showing ${filtered.length === 0 ? 0 : (page - 1) * PAGE_SIZE + 1}–${Math.min(page * PAGE_SIZE, filtered.length)} of ${filtered.length} NPCs</span>
      <div>
        <button data-page="${page - 1}" ${page <= 1 ? 'disabled' : ''}>← Prev</button>
        <span style="margin:0 10px;">Page ${page} / ${totalPages}</span>
        <button data-page="${page + 1}" ${page >= totalPages ? 'disabled' : ''}>Next →</button>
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
      <a href="#home">Wiki</a> <span>/</span> <a href="#npcs">NPCs &amp; Bosses</a> <span>/</span> <span>${escapeHtml(npc.name)}</span>
    </div>

    <div class="wiki-detail-grid">
      <div>
        <div class="wiki-page-header">
          <h1>${escapeHtml(npc.name)} ${npc.isBoss ? '<span class="wiki-badge crimson" style="vertical-align:middle;">Boss</span>' : ''}</h1>
          <p>“${escapeHtml(npc.examine)}”</p>
        </div>

        ${
          shop
            ? `<div class="wiki-callout">
                <strong>Shopkeeper:</strong> Runs <a href="#shops/${encodeURIComponent(shop.id)}"><strong>${escapeHtml(shop.name)}</strong></a> (${shop.stock.length} items stocked).
              </div>`
            : ''
        }

        ${
          startsQuests.length > 0
            ? `<div class="wiki-callout">
                <strong>Quest Start NPC:</strong> Starts ${startsQuests
                  .map((q) => `<a href="#quests/${encodeURIComponent(q.id)}"><strong>${escapeHtml(q.name)}</strong></a> (${q.questPoints} QP)`)
                  .join(', ')}.
              </div>`
            : ''
        }

        ${
          npc.pickpocket
            ? `<h2 class="wiki-section-title">Thieving (Pickpocket)</h2>
              <div class="wiki-card">
                <p>Requires <strong>Level ${npc.pickpocket.reqLevel} Thieving</strong> · Awards <strong>${npc.pickpocket.xp} XP</strong> and <strong>${npc.pickpocket.coins} gp</strong> per pickpocket (Stun on fail: ${npc.pickpocket.failDamage} dmg).</p>
              </div>`
            : ''
        }

        ${
          npc.drops.length > 0
            ? `<h2 class="wiki-section-title">Drop Table (${npc.drops.length} Items)</h2>
              <div class="wiki-table-wrap">
                <table class="wiki-table">
                  <thead><tr><th>Item</th><th>Quantity</th><th>Drop Rate</th></tr></thead>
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
                            <td><span class="wiki-badge ${d.chance >= 0.99 ? 'emerald' : d.chance <= 0.02 ? 'violet' : 'gold'}">${formatDropRate(d.chance)}</span></td>
                          </tr>
                        `
                      )
                      .join('')}
                  </tbody>
                </table>
              </div>`
            : `<p style="color:var(--text-muted);">This NPC does not have a combat drop table.</p>`
        }
      </div>

      <aside class="wiki-infobox">
        <div class="wiki-infobox-head">
          <div class="wiki-infobox-portrait${npc.isBoss ? ' boss' : ''}">
            <img src="${escapeHtml(npc.portrait)}" alt="${escapeHtml(npc.name)}" width="220" height="220" />
          </div>
          <h2>${escapeHtml(npc.name)}</h2>
          ${npc.isBoss ? '<div style="margin-top:6px;"><span class="wiki-badge crimson">Boss Encounter</span></div>' : ''}
        </div>
        <div class="wiki-infobox-rows">
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">NPC ID</span><span class="wiki-infobox-v">${escapeHtml(npc.typeId)}</span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">Combat Level</span><span class="wiki-infobox-v">${npc.combatLevel > 0 ? `Level ${npc.combatLevel}` : 'Non-combat'}</span></div>
          ${npc.combatLevel > 0 ? `<div class="wiki-infobox-row"><span class="wiki-infobox-k">Hitpoints</span><span class="wiki-infobox-v">${npc.maxHp}</span></div>` : ''}
          ${npc.combatLevel > 0 ? `<div class="wiki-infobox-row"><span class="wiki-infobox-k">Max Hit</span><span class="wiki-infobox-v">${npc.maxHit} (${escapeHtml(npc.attackStyle)})</span></div>` : ''}
          ${npc.combatLevel > 0 ? `<div class="wiki-infobox-row"><span class="wiki-infobox-k">Attack Speed</span><span class="wiki-infobox-v">${npc.attackSpeed} ticks</span></div>` : ''}
          ${npc.combatLevel > 0 ? `<div class="wiki-infobox-row"><span class="wiki-infobox-k">Aggressive</span><span class="wiki-infobox-v">${npc.aggressive ? 'Yes' : 'No'}</span></div>` : ''}
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">World Spawns</span><span class="wiki-infobox-v">${npc.spawnCount > 0 ? npc.spawnCount : 'Summoned / Quest'}</span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">Locations</span><span class="wiki-infobox-v">${escapeHtml(npc.locations.join(', ') || 'Quest / Instanced')}</span></div>
        </div>
      </aside>
    </div>
  `;
}

// ============================================================================
// 3. QUESTS LIST & DETAIL
// ============================================================================
export function renderQuestsList(data: WikiData, state: ListFilterState): string {
  const q = state.q.trim().toLowerCase();
  const filtered = data.quests.filter((quest) => {
    if (state.cat !== 'all' && quest.difficulty.toLowerCase() !== state.cat) return false;
    if (
      q &&
      !quest.name.toLowerCase().includes(q) &&
      !quest.startNpcName.toLowerCase().includes(q) &&
      !quest.startLocation.toLowerCase().includes(q)
    ) {
      return false;
    }
    return true;
  });

  return `
    <div class="wiki-breadcrumb"><a href="#home">Wiki</a> <span>/</span> <span>Quests</span></div>
    <div class="wiki-page-header">
      <h1>Quests (${data.quests.length} Quests · ${data.meta.counts.questPoints} Total QP)</h1>
      <p>Complete walkthroughs for all 22 classic F2P quests plus 3 free bonus quests (Druidic Ritual, Lost City &amp; Warriors' Guild Defenders).</p>
    </div>

    <div class="wiki-toolbar">
      <input class="wiki-filter-input" data-filter-q type="search" value="${escapeHtml(state.q)}" placeholder="Filter quests by title, start NPC, or location…" />
      <div class="wiki-pills">
        <button class="wiki-pill ${state.cat === 'all' ? 'active' : ''}" data-filter-cat="all">All (${data.quests.length})</button>
        <button class="wiki-pill ${state.cat === 'novice' ? 'active' : ''}" data-filter-cat="novice">Novice</button>
        <button class="wiki-pill ${state.cat === 'intermediate' ? 'active' : ''}" data-filter-cat="intermediate">Intermediate</button>
      </div>
    </div>

    <div class="wiki-table-wrap">
      <table class="wiki-table">
        <thead><tr><th>Quest</th><th>Difficulty</th><th>QP</th><th>Start NPC &amp; Location</th><th>XP / Unlocks</th></tr></thead>
        <tbody>
          ${filtered
            .map((quest) => {
              const xpList = Object.entries(quest.xpRewards)
                .map(([sk, amt]) => `${amt.toLocaleString('en-US')} ${sk.charAt(0).toUpperCase() + sk.slice(1)}`)
                .join(', ');
              return `
                <tr>
                  <td>
                    <a class="cell-item" href="#quests/${encodeURIComponent(quest.id)}">
                      <img class="wiki-npc-thumb" src="${escapeHtml(quest.startNpcPortrait)}" alt="${escapeHtml(quest.startNpcName)}" width="40" height="40" loading="lazy" />
                      <strong>${escapeHtml(quest.name)}</strong>
                    </a>
                  </td>
                  <td><span class="wiki-badge ${quest.difficulty === 'Intermediate' ? 'violet' : 'emerald'}">${quest.difficulty}</span></td>
                  <td><span class="wiki-badge gold">${quest.questPoints} QP</span></td>
                  <td>
                    <a href="#npcs/${encodeURIComponent(quest.startNpcId)}">${escapeHtml(quest.startNpcName)}</a>
                    <div style="font-size:12px;color:var(--text-dim);">${escapeHtml(quest.startLocation)}</div>
                  </td>
                  <td style="font-size:13px;color:var(--text-muted);">${escapeHtml(xpList || quest.unlockText || 'Items & Gold')}</td>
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
  const stageKeys = Object.keys(quest.stages)
    .map(Number)
    .sort((a, b) => a - b);
  const xpEntries = Object.entries(quest.xpRewards);

  return `
    <div class="wiki-breadcrumb">
      <a href="#home">Wiki</a> <span>/</span> <a href="#quests">Quests</a> <span>/</span> <span>${escapeHtml(quest.name)}</span>
    </div>

    <div class="wiki-detail-grid">
      <div>
        <div class="wiki-page-header">
          <h1>${escapeHtml(quest.name)}</h1>
          <p>Start by speaking to <a href="#npcs/${encodeURIComponent(quest.startNpcId)}"><strong>${escapeHtml(quest.startNpcName)}</strong></a> at ${escapeHtml(quest.startLocation)}.</p>
        </div>

        <h2 class="wiki-section-title">Stage-by-Stage Journal Walkthrough</h2>
        ${stageKeys
          .map((st) => {
            const label = st === 0 ? 'Starting the Quest' : st >= quest.completeStage ? 'Completion' : `Stage ${st}`;
            const lines = quest.stages[String(st)] ?? [];
            return `
              <div class="quest-stage-card">
                <div class="quest-stage-num">${label}</div>
                ${lines.map((l) => `<p style="margin:4px 0;">${escapeHtml(l)}</p>`).join('')}
              </div>
            `;
          })
          .join('')}

        <h2 class="wiki-section-title">Rewards</h2>
        <div class="wiki-card">
          <div><span class="wiki-badge gold">${quest.questPoints} Quest Point${quest.questPoints > 1 ? 's' : ''}</span></div>
          ${
            xpEntries.length > 0
              ? `<p><strong>Experience:</strong> ${xpEntries
                  .map(([sk, amt]) => `${amt.toLocaleString('en-US')} ${sk.charAt(0).toUpperCase() + sk.slice(1)} XP`)
                  .join(' · ')}</p>`
              : ''
          }
          ${
            quest.itemRewards.length > 0
              ? `<div class="rune-list" style="margin-top:6px;">
                  ${quest.itemRewards
                    .map(
                      (r) =>
                        `<a class="rune-chip" href="#items/${encodeURIComponent(r.itemId)}">${sprite(r.itemId)}<span>${r.qty.toLocaleString('en-US')}× ${escapeHtml(r.itemName)}</span></a>`
                    )
                    .join('')}
                </div>`
              : ''
          }
          ${quest.unlockText ? `<p style="color:var(--accent-emerald);margin-top:6px;"><strong>Unlock:</strong> ${escapeHtml(quest.unlockText)}</p>` : ''}
        </div>
      </div>

      <aside class="wiki-infobox">
        <div class="wiki-infobox-banner">
          <img src="${escapeHtml(quest.locationImage)}" alt="${escapeHtml(quest.startLocation)}" />
        </div>
        <div class="wiki-infobox-head">
          <h2>${escapeHtml(quest.name)}</h2>
          <a class="wiki-quest-infobox-npc" href="#npcs/${encodeURIComponent(quest.startNpcId)}">
            <img class="wiki-npc-thumb md" src="${escapeHtml(quest.startNpcPortrait)}" alt="${escapeHtml(quest.startNpcName)}" width="52" height="52" />
            <div>
              <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.08em;color:var(--text-dim);">Start NPC</div>
              <strong>${escapeHtml(quest.startNpcName)}</strong>
            </div>
          </a>
        </div>
        <div class="wiki-infobox-rows">
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">Difficulty</span><span class="wiki-infobox-v">${quest.difficulty}</span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">Quest Points</span><span class="wiki-infobox-v">${quest.questPoints} QP</span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">Start NPC</span><span class="wiki-infobox-v"><a href="#npcs/${encodeURIComponent(quest.startNpcId)}">${escapeHtml(quest.startNpcName)}</a></span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">Start Location</span><span class="wiki-infobox-v">${escapeHtml(quest.startLocation)}</span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">Stages</span><span class="wiki-infobox-v">${quest.completeStage}</span></div>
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
    <div class="wiki-breadcrumb"><a href="#home">Wiki</a> <span>/</span> <span>Skills</span></div>
    <div class="wiki-page-header">
      <h1>Skills (${data.meta.counts.playableSkills} Playable Skills · Levels 1–99)</h1>
      <p>Every classic F2P skill plus 5 free bonus skills (Agility, Herblore, Thieving, Fletching &amp; Slayer) with authentic classic 2007 XP tables up to Level 99 (13,034,431 XP).</p>
    </div>

    <div class="skills-grid">
      ${data.skills
        .map((sk) => {
          const totalEntries = sk.categories.reduce((acc, c) => acc + c.entries.length, 0);
          return sk.playable
            ? `<a class="skill-tile playable" href="#skills/${encodeURIComponent(sk.id)}">
                <div class="skill-tile-top">
                  <div class="skill-tile-title">
                    <span class="skill-icon-badge" aria-hidden="true">${renderSkillIcon(sk.id, 28)}</span>
                    <span class="skill-tile-name">${escapeHtml(sk.name)}</span>
                  </div>
                  <span class="wiki-badge emerald">Playable</span>
                </div>
                <p style="margin:0;font-size:13px;color:var(--text-muted);">${escapeHtml(sk.summary)}</p>
                <div class="skill-tile-cta"><span>${totalEntries} unlock milestones</span>${renderUiIcon('chevronRight', 14)}</div>
              </a>`
            : `<div class="skill-tile locked">
                <div class="skill-tile-top">
                  <div class="skill-tile-title">
                    <span class="skill-icon-badge" aria-hidden="true">${renderSkillIcon(sk.id, 28)}</span>
                    <span class="skill-tile-name">${escapeHtml(sk.name)}</span>
                  </div>
                  <span class="wiki-badge">Coming Soon</span>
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
  return `
    <div class="wiki-breadcrumb">
      <a href="#home">Wiki</a> <span>/</span> <a href="#skills">Skills</a> <span>/</span> <span>${escapeHtml(sk.name)}</span>
    </div>
    <div class="wiki-page-header">
      <div class="cell-item">
        <span class="skill-icon-badge lg" aria-hidden="true">${renderSkillIcon(sk.id, 36)}</span>
        <div>
          <h1>${escapeHtml(sk.name)} ${sk.playable ? '<span class="wiki-badge emerald">Playable</span>' : '<span class="wiki-badge">Coming Soon</span>'}</h1>
          <p>${escapeHtml(sk.summary)}</p>
        </div>
      </div>
    </div>

    <div class="wiki-callout">
      <strong>Training Tip:</strong> ${escapeHtml(sk.tips)}
    </div>

    ${sk.categories
      .map(
        (cat) => `
          <h2 class="wiki-section-title">${escapeHtml(cat.name)}</h2>
          <div class="wiki-table-wrap">
            <table class="wiki-table">
              <thead><tr><th style="width:90px;">Level</th><th>Unlock / Activity</th></tr></thead>
              <tbody>
                ${cat.entries
                  .map(
                    (e) => `
                      <tr>
                        <td><span class="wiki-badge gold">Lvl ${e.lvl}</span></td>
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
    <div class="wiki-breadcrumb"><a href="#home">Wiki</a> <span>/</span> <span>Shops</span></div>
    <div class="wiki-page-header">
      <h1>NPC Shops (${data.shops.length})</h1>
      <p>Search any shop by name, town, shopkeeper, or item stocked — all ${data.shops.length} shops feature dynamic stock pricing and 30-second restock timers.</p>
    </div>

    <div class="wiki-toolbar">
      <input class="wiki-filter-input" data-filter-q type="search" value="${escapeHtml(state.q)}" placeholder="Search shops, towns, or stocked items (e.g. Rune pickaxe, Varrock)…" />
      <div class="wiki-pills">
        <button class="wiki-pill ${state.cat === 'all' ? 'active' : ''}" data-filter-cat="all">All (${data.shops.length})</button>
        <button class="wiki-pill ${state.cat === 'specialty' ? 'active' : ''}" data-filter-cat="specialty">Specialty</button>
        <button class="wiki-pill ${state.cat === 'general' ? 'active' : ''}" data-filter-cat="general">General Stores</button>
      </div>
    </div>

    <div class="wiki-table-wrap">
      <table class="wiki-table">
        <thead><tr><th>Shop Name</th><th>Type</th><th>Shopkeeper &amp; Location</th><th>Items</th></tr></thead>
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
                  <td><span class="wiki-badge ${sh.isGeneralStore ? 'sky' : 'gold'}">${sh.isGeneralStore ? 'General Store' : 'Specialty'}</span></td>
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
  return `
    <div class="wiki-breadcrumb">
      <a href="#home">Wiki</a> <span>/</span> <a href="#shops">Shops</a> <span>/</span> <span>${escapeHtml(sh.name)}</span>
    </div>

    <div class="wiki-detail-grid">
      <div>
        <div class="wiki-page-header">
          <div class="cell-item">
            <img class="wiki-npc-thumb md" src="${escapeHtml(keeperPortrait)}" alt="${escapeHtml(primaryKeeper?.name ?? sh.name)}" width="56" height="56" />
            <div>
              <h1>${escapeHtml(sh.name)} <span class="wiki-badge ${sh.isGeneralStore ? 'sky' : 'gold'}">${sh.isGeneralStore ? 'General Store' : 'Specialty Shop'}</span></h1>
              <p>
                Run by ${
                  sh.keepers.length > 0
                    ? sh.keepers
                        .map(
                          (k) =>
                            `<a href="#npcs/${encodeURIComponent(k.typeId)}"><strong>${escapeHtml(k.name)}</strong></a>${k.locations.length ? ` (${escapeHtml(k.locations.join(', '))})` : ''}`
                        )
                        .join(', ')
                    : 'local merchants'
                }.
              </p>
            </div>
          </div>
        </div>

        <div class="wiki-table-wrap">
          <table class="wiki-table">
            <thead><tr><th>Item</th><th>Base Stock</th><th>Buy Price</th><th>Sell Price</th></tr></thead>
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
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">Type</span><span class="wiki-infobox-v">${sh.isGeneralStore ? 'General Store' : 'Specialty Shop'}</span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">Items Stocked</span><span class="wiki-infobox-v">${sh.stock.length}</span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">Buy Multiplier</span><span class="wiki-infobox-v">${sh.isGeneralStore ? '130%' : '100%'}</span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">Restock Rate</span><span class="wiki-infobox-v">Every 30s</span></div>
          ${primaryLocations.length > 0 ? `<div class="wiki-infobox-row"><span class="wiki-infobox-k">Location</span><span class="wiki-infobox-v">${escapeHtml(primaryLocations.join(', '))}</span></div>` : ''}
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
    ['all', 'All (32)'],
    ['combat', 'Combat'],
    ['teleport', 'Teleports'],
    ['utility', 'Alch & Utility'],
    ['enchant', 'Enchant'],
    ['curse', 'Curse / Bind / TB'],
  ];

  return `
    <div class="wiki-breadcrumb"><a href="#home">Wiki</a> <span>/</span> <span>Spells</span></div>
    <div class="wiki-page-header">
      <h1>Standard Spellbook (${data.spells.length} Spells)</h1>
      <p>Every spell from Level 1 Lumbridge Home Teleport (<span class="wiki-kbd">H</span>) and Wind Strike up to Level 85 Tele Block. Elemental Staves provide infinite runes of their element!</p>
    </div>

    <div class="wiki-toolbar">
      <input class="wiki-filter-input" data-filter-q type="search" value="${escapeHtml(state.q)}" placeholder="Filter spells by name or effect…" />
      <div class="wiki-pills">
        ${cats
          .map(
            ([id, label]) =>
              `<button class="wiki-pill ${state.cat === id ? 'active' : ''}" data-filter-cat="${id}">${label}</button>`
          )
          .join('')}
      </div>
    </div>

    <div class="wiki-table-wrap">
      <table class="wiki-table">
        <thead><tr><th>Lvl</th><th>Spell</th><th>Type</th><th>Max Hit / Base XP</th><th>Runes Required</th></tr></thead>
        <tbody>
          ${filtered
            .map(
              (sp) => `
                <tr>
                  <td><span class="wiki-badge gold">Lvl ${sp.level}</span></td>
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
                        ? '<span class="wiki-badge emerald">Free (16-tick ritual)</span>'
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
    <div class="wiki-breadcrumb"><a href="#home">Wiki</a> <span>/</span> <span>Prayers</span></div>
    <div class="wiki-page-header">
      <h1>Prayer Book (${data.prayers.length} Prayers · Levels 1–45)</h1>
      <p>Drain resistance follows exact classic mechanics: <code>R = 60 + 2 × Prayer Bonus</code>. Protection Prayers block <strong>100% of PvM damage</strong> and reduce <strong>PvP damage by 40%</strong>!</p>
    </div>

    <div class="wiki-table-wrap">
      <table class="wiki-table">
        <thead><tr><th>Lvl</th><th>Prayer</th><th>Group</th><th>Drain</th><th>Effect</th></tr></thead>
        <tbody>
          ${data.prayers
            .map(
              (p) => `
                <tr>
                  <td><span class="wiki-badge gold">Lvl ${p.level}</span></td>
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
    <div class="wiki-breadcrumb"><a href="#home">Wiki</a> <span>/</span> <span>Dungeons &amp; Realms</span></div>
    <div class="wiki-page-header">
      <h1>Dungeons, Caves &amp; Pocket Realms (${data.dungeons.length})</h1>
      <p>Explore all ${data.dungeons.length} hand-sculpted 3D underground realms, sewers, elemental Runecrafting Altars, Stronghold floors, and boss lairs — every single underground realm is a safe non-PvP zone!</p>
    </div>

    <div class="wiki-toolbar">
      <input class="wiki-filter-input" data-filter-q type="search" value="${escapeHtml(state.q)}" placeholder="Filter dungeons by name, entrance, or monster…" />
      <div class="wiki-pills">
        ${cats
          .map(
            (c) =>
              `<button class="wiki-pill ${state.cat === c ? 'active' : ''}" data-filter-cat="${escapeHtml(c)}">${c === 'all' ? `All (${data.dungeons.length})` : escapeHtml(c)}</button>`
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
                  <strong>Entrance:</strong> ${escapeHtml(d.entrance)}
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
      <a href="#home">Wiki</a> <span>/</span> <a href="#dungeons">Dungeons &amp; Realms</a> <span>/</span> <span>${escapeHtml(d.name)}</span>
    </div>

    <div class="wiki-detail-grid">
      <div>
        <div class="wiki-page-header">
          <h1>${escapeHtml(d.name)}</h1>
          <p>${escapeHtml(d.description)}</p>
        </div>

        <h2 class="wiki-section-title">Key Highlights</h2>
        <ul>
          ${d.highlights.map((h) => `<li>${escapeHtml(h)}</li>`).join('')}
        </ul>

        ${
          d.ores.length > 0
            ? `<h2 class="wiki-section-title">Minable Ores &amp; Resources</h2>
              <div class="rune-list">${d.ores.map((o) => `<span class="wiki-badge gold">${escapeHtml(o)}</span>`).join('')}</div>`
            : ''
        }

        ${
          d.monsters.length > 0
            ? `<h2 class="wiki-section-title">Inhabitants &amp; Bosses</h2>
              <div class="wiki-table-wrap">
                <table class="wiki-table">
                  <thead><tr><th>NPC / Monster</th><th>Combat Level</th><th>Spawns</th></tr></thead>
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
                                  ${m.isBoss ? ' <span class="wiki-badge crimson">Boss</span>' : ''}
                                </div>
                              </a>
                            </td>
                            <td>${m.combatLevel > 0 ? `Lv ${m.combatLevel}` : 'Non-combat'}</td>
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
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">Category</span><span class="wiki-infobox-v">${escapeHtml(d.category)}</span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">Entrance</span><span class="wiki-infobox-v">${escapeHtml(d.entrance)}</span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">PvP Danger</span><span class="wiki-infobox-v" style="color:var(--accent-emerald);">Safe Zone (No PvP)</span></div>
          <div class="wiki-infobox-row"><span class="wiki-infobox-k">Unique NPCs</span><span class="wiki-infobox-v">${d.monsters.length}</span></div>
        </div>
      </aside>
    </div>
  `;
}
