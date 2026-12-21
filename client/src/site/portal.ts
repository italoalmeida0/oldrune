/* ==========================================================================
   Open OldRune — Live Highscores & Grand Exchange Market Portal
   Connects to GET /api/highscores, /api/highscores/player/:username, /api/ge/market
   Multi-language aware (EN | PT-BR | ES) — Item names & player names stay verbatim!
   ========================================================================== */

import { renderSkillIcon, renderUiIcon } from '../shared/customSvgIcons';
import { formatNumber, onLangChange, t, tSkill } from '../i18n/index.js';

export interface PlayableSkillDef {
  id: string;
  name: string;
  shortName: string;
}

export const PLAYABLE_SKILLS: readonly PlayableSkillDef[] = [
  { id: 'overall', name: 'Overall', shortName: 'All' },
  { id: 'attack', name: 'Attack', shortName: 'Atk' },
  { id: 'defence', name: 'Defence', shortName: 'Def' },
  { id: 'strength', name: 'Strength', shortName: 'Str' },
  { id: 'hitpoints', name: 'Hitpoints', shortName: 'HP' },
  { id: 'ranged', name: 'Ranged', shortName: 'Rng' },
  { id: 'prayer', name: 'Prayer', shortName: 'Pry' },
  { id: 'magic', name: 'Magic', shortName: 'Mag' },
  { id: 'cooking', name: 'Cooking', shortName: 'Cok' },
  { id: 'woodcutting', name: 'Woodcutting', shortName: 'WC' },
  { id: 'fletching', name: 'Fletching', shortName: 'Flt' },
  { id: 'fishing', name: 'Fishing', shortName: 'Fsh' },
  { id: 'firemaking', name: 'Firemaking', shortName: 'FM' },
  { id: 'crafting', name: 'Crafting', shortName: 'Crf' },
  { id: 'smithing', name: 'Smithing', shortName: 'Smi' },
  { id: 'mining', name: 'Mining', shortName: 'Min' },
  { id: 'herblore', name: 'Herblore', shortName: 'Hrb' },
  { id: 'agility', name: 'Agility', shortName: 'Agi' },
  { id: 'thieving', name: 'Thieving', shortName: 'Thv' },
  { id: 'slayer', name: 'Slayer', shortName: 'Sly' },
  { id: 'runecrafting', name: 'Runecraft', shortName: 'RC' },
] as const;

interface HighscoreRow {
  rank: number;
  username: string;
  isAdmin?: boolean;
  online?: boolean;
  totalLevel: number;
  combatLevel: number;
  totalXp: number;
  skillLevel?: number;
  skillXp?: number;
}

interface HighscoresResponse {
  ok?: boolean;
  skill?: string;
  totalAccounts?: number;
  rows?: HighscoreRow[];
  error?: string;
}

interface PlayerSkillEntry {
  id: string;
  name?: string;
  level: number;
  xp: number;
  rank?: number | null;
}

interface PlayerProfileResponse {
  ok?: boolean;
  error?: string;
  username?: string;
  isAdmin?: boolean;
  online?: boolean;
  rank?: number | null;
  overallRank?: number | null;
  totalLevel?: number;
  combatLevel?: number;
  totalXp?: number;
  skills?: PlayerSkillEntry[] | Record<string, { level?: number; xp?: number; rank?: number | null }>;
  player?: {
    username?: string;
    isAdmin?: boolean;
    online?: boolean;
    rank?: number | null;
    overallRank?: number | null;
    totalLevel?: number;
    combatLevel?: number;
    totalXp?: number;
    skills?: PlayerSkillEntry[] | Record<string, { level?: number; xp?: number; rank?: number | null }>;
  };
}

interface SpriteFrame {
  x: number;
  y: number;
  w?: number;
  h?: number;
}

interface GeMarketItem {
  id: string;
  name: string;
  examine?: string;
  guidePrice: number;
  highAlch?: number;
  activeBuyOffers: number;
  activeSellOffers: number;
  bestBuyPrice?: number | null;
  bestSellPrice?: number | null;
  volume24h?: number;
  lastTradePrice?: number | null;
  icon?: SpriteFrame | string | null;
}

interface GeRecentTrade {
  itemId?: string;
  id?: string;
  itemName?: string;
  name?: string;
  execPrice?: number;
  price?: number;
  unitPrice?: number;
  qty?: number;
  quantity?: number;
  executedAt?: number | string;
  timestamp?: number | string;
  at?: number | string;
  createdAt?: number | string;
  icon?: SpriteFrame | string | null;
}

interface GeMarketResponse {
  ok?: boolean;
  totalTradeable?: number;
  activeOffersCount?: number;
  items?: GeMarketItem[];
  recentTrades?: GeRecentTrade[];
  error?: string;
}

const ADMIN_CROWN_SVG = renderUiIcon('crown', 16, 'portal-admin-crown');

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatCoins(amount: number | null | undefined): { text: string; tier: 'none' | 'gold' | 'white' | 'green' } {
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) {
    return { text: '—', tier: 'none' };
  }
  if (amount >= 10_000_000) {
    return { text: `${(amount / 1_000_000).toFixed(amount >= 100_000_000 ? 0 : 1)}M gp`, tier: 'green' };
  }
  if (amount >= 100_000) {
    return { text: `${formatNumber(Math.floor(amount / 1_000))}K gp`, tier: 'white' };
  }
  return { text: `${formatNumber(Math.floor(amount))} gp`, tier: 'gold' };
}

function formatRelativeTime(raw: number | string | undefined): string {
  if (raw === undefined || raw === null) return t('site.ge.recently');
  const ms = typeof raw === 'number'
    ? raw < 1e12 ? raw * 1000 : raw
    : Date.parse(raw);
  if (!Number.isFinite(ms)) return t('site.ge.recently');
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return t('site.ge.justNow');
  if (diffSec < 3600) return t('site.ge.minsAgo', { n: Math.floor(diffSec / 60) });
  if (diffSec < 86400) return t('site.ge.hoursAgo', { n: Math.floor(diffSec / 3600) });
  return t('site.ge.daysAgo', { n: Math.floor(diffSec / 86400) });
}

let atlasFramesPromise: Promise<Record<string, SpriteFrame> | null> | null = null;
function loadAtlasFrames(): Promise<Record<string, SpriteFrame> | null> {
  if (!atlasFramesPromise) {
    atlasFramesPromise = fetch('/assets/icons/items_atlas.json')
      .then((r) => (r.ok ? r.json() : null))
      .then((json: { frames?: Record<string, SpriteFrame> } | null) => json?.frames ?? null)
      .catch(() => null);
  }
  return atlasFramesPromise;
}

function renderSpriteHtml(
  icon: SpriteFrame | string | null | undefined,
  fallbackId: string,
  atlas: Record<string, SpriteFrame> | null
): string {
  let frame: SpriteFrame | null = null;
  if (icon && typeof icon === 'object' && typeof icon.x === 'number' && typeof icon.y === 'number') {
    frame = icon;
  } else if (typeof icon === 'string' && atlas?.[icon]) {
    frame = atlas[icon];
  } else if (atlas?.[fallbackId]) {
    frame = atlas[fallbackId];
  }

  if (frame) {
    return `<span class="portal-item-sprite-box"><span class="portal-item-sprite" style="background-position:-${Math.round(frame.x)}px -${Math.round(frame.y)}px" aria-hidden="true"></span></span>`;
  }
  return `<span class="portal-item-sprite-box portal-item-sprite-fallback" aria-hidden="true">${renderUiIcon('diamond', 16)}</span>`;
}

function skillDisplayName(skillId: string): string {
  return tSkill(skillId);
}

/* ==========================================================================
   1. LIVE HIGHSCORES PORTAL (#highscores)
   ========================================================================== */

function initHighscoresPortal(): void {
  const filterWrap = document.getElementById('hs-skill-filters');
  const searchInput = document.getElementById('hs-search-input') as HTMLInputElement | null;
  const searchForm = document.getElementById('hs-search-form') as HTMLFormElement | null;
  const refreshBtn = document.getElementById('hs-refresh-btn');
  const tbody = document.getElementById('hs-table-body');
  const statusEl = document.getElementById('hs-status-bar');
  const levelColHeader = document.getElementById('hs-col-level');
  const xpColHeader = document.getElementById('hs-col-xp');

  const modal = document.getElementById('player-modal');
  const modalClose = document.getElementById('player-modal-close');
  const modalBody = document.getElementById('player-modal-body');

  if (!filterWrap || !tbody) return;

  let activeSkill = 'overall';
  let searchQuery = '';
  let fetchSeq = 0;
  let debounceTimer = 0;
  let lastFocused: HTMLElement | null = null;
  let lastRows: HighscoreRow[] | null = null;
  let lastTotalAccounts: number | undefined;
  let lastFetchFailed = false;

  const renderSkillPills = (): void => {
    filterWrap.innerHTML = PLAYABLE_SKILLS.map((s) => {
      const label = skillDisplayName(s.id);
      return `<button type="button" class="portal-skill-pill${s.id === activeSkill ? ' is-active' : ''}" data-hs-skill="${s.id}" aria-pressed="${s.id === activeSkill ? 'true' : 'false'}" title="${escapeHtml(label)}">${renderSkillIcon(s.id, 16)}<span>${escapeHtml(label)}</span></button>`;
    }).join('');
  };

  const updateActivePill = (): void => {
    filterWrap.querySelectorAll<HTMLButtonElement>('[data-hs-skill]').forEach((btn) => {
      const isCurrent = btn.dataset.hsSkill === activeSkill;
      btn.classList.toggle('is-active', isCurrent);
      btn.setAttribute('aria-pressed', isCurrent ? 'true' : 'false');
    });
    if (levelColHeader) {
      const label =
        activeSkill === 'overall'
          ? t('site.hs.colTotalLevel')
          : t('site.hs.colSkillLevel', { skill: skillDisplayName(activeSkill) });
      levelColHeader.innerHTML = `<span class="hs-col-level-inner">${renderSkillIcon(activeSkill, 15)}<span>${escapeHtml(label)}</span></span>`;
    }
    if (xpColHeader) {
      xpColHeader.textContent =
        activeSkill === 'overall'
          ? t('site.hs.colTotalXp')
          : t('site.hs.colSkillXp', { skill: skillDisplayName(activeSkill) });
    }
  };

  const renderRows = (rows: HighscoreRow[], totalAccounts?: number): void => {
    lastRows = rows;
    lastTotalAccounts = totalAccounts;
    lastFetchFailed = false;

    if (statusEl) {
      const count = typeof totalAccounts === 'number' ? totalAccounts : rows.length;
      statusEl.textContent = t('site.hs.showing', {
        skill: skillDisplayName(activeSkill),
        count: formatNumber(count),
      });
    }

    if (!rows.length) {
      const emptyMsg = searchQuery
        ? escapeHtml(
            t('site.hs.emptySearch', {
              query: searchQuery,
              skill: skillDisplayName(activeSkill),
            })
          )
        : escapeHtml(t('site.hs.emptyNone'));
      tbody.innerHTML = `<tr><td colspan="5" class="portal-empty-cell">${emptyMsg}</td></tr>`;
      return;
    }

    const onlineTitle = escapeHtml(t('site.hs.onlineNow'));
    tbody.innerHTML = rows
      .map((row) => {
        const rankClass =
          row.rank === 1 ? ' rank-1' : row.rank === 2 ? ' rank-2' : row.rank === 3 ? ' rank-3' : '';
        const levelVal =
          activeSkill === 'overall'
            ? row.totalLevel
            : typeof row.skillLevel === 'number'
              ? row.skillLevel
              : row.totalLevel;
        const xpVal =
          activeSkill === 'overall'
            ? row.totalXp
            : typeof row.skillXp === 'number'
              ? row.skillXp
              : row.totalXp;

        const onlineBadge = row.online
          ? `<span class="portal-online-dot" title="${onlineTitle}" aria-label="${onlineTitle}"></span>`
          : '';
        const crown = row.isAdmin ? ADMIN_CROWN_SVG : '';

        return `<tr>
          <td class="portal-col-rank"><span class="portal-rank-badge${rankClass}">#${formatNumber(row.rank)}</span></td>
          <td class="portal-col-player">
            <button type="button" class="portal-player-btn" data-inspect-player="${escapeHtml(row.username)}">
              ${onlineBadge}${crown}<span class="portal-player-name">${escapeHtml(row.username)}</span>
            </button>
          </td>
          <td class="portal-col-num">Cb ${formatNumber(row.combatLevel)}</td>
          <td class="portal-col-num portal-level-val">${formatNumber(levelVal)}</td>
          <td class="portal-col-num portal-xp-val">${formatNumber(Math.floor(xpVal))}</td>
        </tr>`;
      })
      .join('');
  };

  const renderOffline = (): void => {
    lastFetchFailed = true;
    if (statusEl) {
      statusEl.textContent = t('site.hs.offlineBar');
    }
    tbody.innerHTML = `<tr><td colspan="5" class="portal-empty-cell">${escapeHtml(t('site.hs.offlineRow'))}</td></tr>`;
  };

  const loadHighscores = async (): Promise<void> => {
    const seq = ++fetchSeq;
    const params = new URLSearchParams({
      skill: activeSkill,
      limit: '50',
    });
    if (searchQuery.trim()) {
      params.set('search', searchQuery.trim());
    }

    try {
      const res = await fetch(`/api/highscores?${params.toString()}`, {
        headers: { Accept: 'application/json' },
        cache: 'no-store',
      });
      if (seq !== fetchSeq) return;
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as HighscoresResponse;
      renderRows(Array.isArray(data.rows) ? data.rows : [], data.totalAccounts);
    } catch {
      if (seq !== fetchSeq) return;
      renderOffline();
    }
  };

  const closePlayerModal = (): void => {
    if (!modal || !modal.classList.contains('is-open')) return;
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    lastFocused?.focus();
  };

  const openPlayerModal = async (username: string, triggerEl: HTMLElement | null): Promise<void> => {
    if (!modal || !modalBody) return;
    lastFocused = triggerEl;
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    modalBody.innerHTML = `<div class="portal-modal-loading">${escapeHtml(t('site.hs.loadingProfile', { name: username }))}</div>`;
    modalClose?.focus();

    try {
      const res = await fetch(`/api/highscores/player/${encodeURIComponent(username)}`, {
        headers: { Accept: 'application/json' },
        cache: 'no-store',
      });
      const raw = (await res.json()) as PlayerProfileResponse;
      if (!res.ok || raw.ok === false) {
        modalBody.innerHTML = `<div class="portal-modal-error">${escapeHtml(raw.error || t('site.hs.notFound', { name: username }))}</div>`;
        return;
      }

      const p = raw.player ?? raw;
      const name = p.username ?? username;
      const overallRank = p.overallRank ?? p.rank ?? null;
      const totalLevel = p.totalLevel ?? 0;
      const combatLevel = p.combatLevel ?? 3;
      const totalXp = p.totalXp ?? 0;

      const skillList: PlayerSkillEntry[] = [];
      const playableOrder = PLAYABLE_SKILLS.filter((s) => s.id !== 'overall');

      if (Array.isArray(p.skills)) {
        const byId = new Map(p.skills.map((s) => [s.id.toLowerCase(), s]));
        for (const def of playableOrder) {
          const hit = byId.get(def.id);
          skillList.push({
            id: def.id,
            name: skillDisplayName(def.id),
            level: hit?.level ?? (def.id === 'hitpoints' ? 10 : 1),
            xp: hit?.xp ?? 0,
            rank: hit?.rank ?? null,
          });
        }
      } else if (p.skills && typeof p.skills === 'object') {
        for (const def of playableOrder) {
          const hit = p.skills[def.id];
          skillList.push({
            id: def.id,
            name: skillDisplayName(def.id),
            level: hit?.level ?? (def.id === 'hitpoints' ? 10 : 1),
            xp: hit?.xp ?? 0,
            rank: hit?.rank ?? null,
          });
        }
      }

      const skillsGridHtml = skillList
        .map((sk) => {
          const pct = Math.min(100, Math.max(2, Math.round((sk.level / 99) * 100)));
          const rankLabel = typeof sk.rank === 'number' && sk.rank > 0 ? `#${formatNumber(sk.rank)}` : '—';
          return `<div class="player-skill-card">
            <div class="player-skill-top">
              <span class="player-skill-name-wrap">${renderSkillIcon(sk.id, 18)}<span class="player-skill-name">${escapeHtml(sk.name ?? skillDisplayName(sk.id))}</span></span>
              <span class="player-skill-level">${formatNumber(sk.level)}<small>/99</small></span>
            </div>
            <div class="player-skill-bar"><span style="width:${pct}%"></span></div>
            <div class="player-skill-meta">
              <span>${formatNumber(Math.floor(sk.xp))} XP</span>
              <span>${escapeHtml(t('site.hs.rankLabel', { rank: rankLabel }))}</span>
            </div>
          </div>`;
        })
        .join('');

      modalBody.innerHTML = `
        <div class="player-modal-header">
          <div class="player-modal-identity">
            ${p.isAdmin ? ADMIN_CROWN_SVG : ''}
            <h3 id="player-modal-title">${escapeHtml(name)}</h3>
            <span class="player-presence-pill${p.online ? ' is-online' : ''}">
              ${escapeHtml(p.online ? t('site.hs.onlineNow') : t('site.hs.offline'))}
            </span>
          </div>
          <div class="player-modal-summary">
            <div class="player-summary-box">
              <span>${escapeHtml(t('site.hs.overallRank'))}</span>
              <strong>${overallRank ? `#${formatNumber(overallRank)}` : '—'}</strong>
            </div>
            <div class="player-summary-box">
              <span>${escapeHtml(t('site.hs.colTotalLevel'))}</span>
              <strong>${formatNumber(totalLevel)}</strong>
            </div>
            <div class="player-summary-box">
              <span>${escapeHtml(t('site.hs.combatLevel'))}</span>
              <strong>${formatNumber(combatLevel)}</strong>
            </div>
            <div class="player-summary-box">
              <span>${escapeHtml(t('site.hs.colTotalXp'))}</span>
              <strong>${formatNumber(Math.floor(totalXp))}</strong>
            </div>
          </div>
        </div>
        <div class="player-skills-grid">${skillsGridHtml}</div>
      `;
    } catch {
      modalBody.innerHTML = `<div class="portal-modal-error">${escapeHtml(t('site.hs.profileError', { name: username }))}</div>`;
    }
  };

  filterWrap.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>('[data-hs-skill]');
    if (!btn?.dataset.hsSkill || btn.dataset.hsSkill === activeSkill) return;
    activeSkill = btn.dataset.hsSkill;
    updateActivePill();
    void loadHighscores();
  });

  searchInput?.addEventListener('input', () => {
    searchQuery = searchInput.value;
    window.clearTimeout(debounceTimer);
    debounceTimer = window.setTimeout(() => {
      void loadHighscores();
    }, 220);
  });

  searchForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = searchInput?.value.trim() ?? '';
    if (q) {
      void openPlayerModal(q, searchInput);
    }
  });

  refreshBtn?.addEventListener('click', () => {
    void loadHighscores();
  });

  tbody.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>('[data-inspect-player]');
    if (!btn?.dataset.inspectPlayer) return;
    void openPlayerModal(btn.dataset.inspectPlayer, btn);
  });

  modalClose?.addEventListener('click', closePlayerModal);
  modal?.addEventListener('click', (e) => {
    if (e.target === modal) closePlayerModal();
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modal?.classList.contains('is-open')) {
      e.preventDefault();
      closePlayerModal();
    }
  });

  onLangChange(() => {
    renderSkillPills();
    updateActivePill();
    if (lastRows !== null) {
      renderRows(lastRows, lastTotalAccounts);
    } else if (lastFetchFailed) {
      renderOffline();
    } else if (statusEl) {
      statusEl.textContent = t('site.hs.loading');
    }
  });

  renderSkillPills();
  updateActivePill();
  void loadHighscores();
}

/* ==========================================================================
   2. LIVE GRAND EXCHANGE MARKET PORTAL (#market)
   ========================================================================== */

function initMarketPortal(): void {
  const searchInput = document.getElementById('ge-search-input') as HTMLInputElement | null;
  const sortSelect = document.getElementById('ge-sort-select') as HTMLSelectElement | null;
  const activeOnlyToggle = document.getElementById('ge-active-only') as HTMLInputElement | null;
  const refreshBtn = document.getElementById('ge-refresh-btn');
  const tbody = document.getElementById('ge-table-body');
  const tradesList = document.getElementById('ge-recent-trades');
  const summaryTotal = document.getElementById('ge-stat-tradeable');
  const summaryOffers = document.getElementById('ge-stat-offers');

  if (!tbody) return;

  let cachedItems: GeMarketItem[] = [];
  let cachedTrades: GeRecentTrade[] = [];
  let cachedAtlas: Record<string, SpriteFrame> | null = null;
  let searchQuery = '';
  let fetchSeq = 0;
  let debounceTimer = 0;
  let hasLoadedOnce = false;
  let lastFetchFailed = false;

  const renderMarket = (): void => {
    const activeOnly = Boolean(activeOnlyToggle?.checked);
    const sortBy = sortSelect?.value ?? 'offers';

    let items = cachedItems.slice();
    if (activeOnly) {
      items = items.filter((it) => (it.activeBuyOffers || 0) + (it.activeSellOffers || 0) > 0);
    }

    items.sort((a, b) => {
      if (sortBy === 'price-desc') return (b.guidePrice || 0) - (a.guidePrice || 0);
      if (sortBy === 'price-asc') return (a.guidePrice || 0) - (b.guidePrice || 0);
      if (sortBy === 'volume') return (b.volume24h || 0) - (a.volume24h || 0) || (b.guidePrice || 0) - (a.guidePrice || 0);
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      const oa = (a.activeBuyOffers || 0) + (a.activeSellOffers || 0);
      const ob = (b.activeBuyOffers || 0) + (b.activeSellOffers || 0);
      return ob - oa || (b.volume24h || 0) - (a.volume24h || 0) || (b.guidePrice || 0) - (a.guidePrice || 0);
    });

    if (!items.length) {
      const msg = activeOnly
        ? escapeHtml(t('site.ge.emptyActive'))
        : searchQuery.trim()
          ? escapeHtml(t('site.ge.emptySearch', { query: searchQuery.trim() }))
          : escapeHtml(t('site.ge.emptyOffline'));
      tbody.innerHTML = `<tr><td colspan="5" class="portal-empty-cell">${msg}</td></tr>`;
    } else {
      const bidLbl = escapeHtml(t('site.ge.bid'));
      const askLbl = escapeHtml(t('site.ge.ask'));
      tbody.innerHTML = items
        .map((item) => {
          const guide = formatCoins(item.guidePrice);
          const bid = formatCoins(item.bestBuyPrice);
          const ask = formatCoins(item.bestSellPrice);
          const last = formatCoins(item.lastTradePrice);
          const vol = typeof item.volume24h === 'number' && item.volume24h > 0 ? formatNumber(item.volume24h) : '0';
          const spriteHtml = renderSpriteHtml(item.icon, item.id, cachedAtlas);
          const examineHtml = item.examine
            ? `<span class="ge-item-examine">${escapeHtml(item.examine)}</span>`
            : '';

          // Item names ALWAYS stay verbatim original English!
          return `<tr>
            <td class="ge-col-item">
              <div class="ge-item-cell">
                ${spriteHtml}
                <div class="ge-item-text">
                  <a href="/wiki#items/${encodeURIComponent(item.id)}" class="ge-item-name">${escapeHtml(item.name)}</a>
                  ${examineHtml}
                </div>
              </div>
            </td>
            <td class="portal-col-num">
              <span class="coin-val coin-${guide.tier}">${guide.text}</span>
            </td>
            <td class="portal-col-num">
              <div class="ge-bid-ask">
                <span class="ge-bid">${bidLbl}: <strong class="coin-${bid.tier}">${bid.text}</strong></span>
                <span class="ge-ask">${askLbl}: <strong class="coin-${ask.tier}">${ask.text}</strong></span>
              </div>
            </td>
            <td class="portal-col-num">
              <div class="ge-offer-pills">
                <span class="ge-pill ge-pill-buy">${escapeHtml(t('site.ge.buyPill', { n: formatNumber(item.activeBuyOffers || 0) }))}</span>
                <span class="ge-pill ge-pill-sell">${escapeHtml(t('site.ge.sellPill', { n: formatNumber(item.activeSellOffers || 0) }))}</span>
              </div>
            </td>
            <td class="portal-col-num">
              <div class="ge-vol-cell">
                <span>${escapeHtml(t('site.ge.traded', { vol }))}</span>
                <small>${escapeHtml(last.tier !== 'none' ? t('site.ge.lastPrice', { price: last.text }) : t('site.ge.guideActive'))}</small>
              </div>
            </td>
          </tr>`;
        })
        .join('');
    }

    if (tradesList) {
      if (!cachedTrades.length) {
        tradesList.innerHTML = `<li class="ge-trade-empty">${escapeHtml(t('site.ge.noTrades'))}</li>`;
      } else {
        tradesList.innerHTML = cachedTrades
          .slice(0, 10)
          .map((tr) => {
            const id = tr.itemId ?? tr.id ?? '';
            const name = tr.itemName ?? tr.name ?? id;
            const qty = tr.qty ?? tr.quantity ?? 1;
            const price = formatCoins(tr.execPrice ?? tr.price ?? tr.unitPrice ?? 0);
            const when = formatRelativeTime(tr.executedAt ?? tr.timestamp ?? tr.at ?? tr.createdAt);
            const spriteHtml = renderSpriteHtml(tr.icon, id, cachedAtlas);
            return `<li class="ge-trade-row">
              ${spriteHtml}
              <div class="ge-trade-info">
                <a href="/wiki#items/${encodeURIComponent(id)}" class="ge-trade-name">${escapeHtml(name)}</a>
                <span class="ge-trade-meta">${escapeHtml(t('site.ge.qtyAt', { qty: formatNumber(qty) }))} <strong class="coin-${price.tier}">${price.text}</strong></span>
              </div>
              <span class="ge-trade-time">${escapeHtml(when)}</span>
            </li>`;
          })
          .join('');
      }
    }
  };

  const renderOffline = (): void => {
    lastFetchFailed = true;
    tbody.innerHTML = `<tr><td colspan="5" class="portal-empty-cell">${escapeHtml(t('site.ge.emptyOffline'))}</td></tr>`;
    if (tradesList) {
      tradesList.innerHTML = `<li class="ge-trade-empty">${escapeHtml(t('site.ge.awaitingFeed'))}</li>`;
    }
  };

  const loadMarket = async (): Promise<void> => {
    const seq = ++fetchSeq;
    const params = new URLSearchParams({ limit: '60' });
    if (searchQuery.trim()) {
      params.set('search', searchQuery.trim());
    }

    try {
      const res = await fetch(`/api/ge/market?${params.toString()}`, {
        headers: { Accept: 'application/json' },
        cache: 'no-store',
      });
      if (seq !== fetchSeq) return;
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as GeMarketResponse;

      cachedItems = Array.isArray(data.items) ? data.items : [];
      cachedTrades = Array.isArray(data.recentTrades) ? data.recentTrades : [];
      hasLoadedOnce = true;
      lastFetchFailed = false;

      if (summaryTotal && typeof data.totalTradeable === 'number') {
        summaryTotal.textContent = formatNumber(data.totalTradeable);
      }
      if (summaryOffers && typeof data.activeOffersCount === 'number') {
        summaryOffers.textContent = formatNumber(data.activeOffersCount);
      }

      const needsAtlas =
        cachedItems.some((it) => !it.icon || typeof it.icon === 'string') ||
        cachedTrades.some((tr) => !tr.icon || typeof tr.icon === 'string');
      if (needsAtlas && !cachedAtlas) {
        cachedAtlas = await loadAtlasFrames();
        if (seq !== fetchSeq) return;
      }

      renderMarket();
    } catch {
      if (seq !== fetchSeq) return;
      renderOffline();
    }
  };

  searchInput?.addEventListener('input', () => {
    searchQuery = searchInput.value;
    window.clearTimeout(debounceTimer);
    debounceTimer = window.setTimeout(() => {
      void loadMarket();
    }, 220);
  });

  sortSelect?.addEventListener('change', renderMarket);
  activeOnlyToggle?.addEventListener('change', renderMarket);
  refreshBtn?.addEventListener('click', () => {
    void loadMarket();
  });

  onLangChange(() => {
    if (hasLoadedOnce) {
      renderMarket();
    } else if (lastFetchFailed) {
      renderOffline();
    }
  });

  void loadMarket();
}

export function initLivePortals(): void {
  initHighscoresPortal();
  initMarketPortal();
}
