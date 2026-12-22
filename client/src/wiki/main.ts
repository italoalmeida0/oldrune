// Open OldRune Wiki (`/wiki`) — Client Application, Hash Router, Global Search & Multi-Language i18n (EN | PT-BR | ES)
import './styles.css';
import type { WikiData } from './types.js';
import { versionedAssetUrl } from '../render/assetUrl.js';
import { renderSkillIcon, renderUiIcon, type UiIconName } from '../shared/customSvgIcons.js';
import { buildWikiLinkIndex, wl } from './autolink.js';
import { WIKI_GUIDES, getGuideTitle, renderGuidePage, renderHomeOverview } from './guides.js';
import {
  SUPPORTED_LANGS,
  formatNumber,
  getLang,
  onLangChange,
  setLang,
  t,
  tQuest,
  tSkill,
} from '../i18n/index.js';
import {
  escapeHtml,
  makeSpriteHelper,
  renderDungeonDetail,
  renderDungeonsList,
  renderItemDetail,
  renderItemsList,
  renderLocationDetail,
  renderLocationsList,
  renderNpcDetail,
  renderNpcsList,
  renderPrayersPage,
  renderQuestDetail,
  renderQuestsList,
  renderShopDetail,
  renderShopsList,
  renderSkillDetail,
  renderSkillsList,
  renderSpellsPage,
  type ListFilterState,
} from './renderers.js';

const filterStateByRoute = new Map<string, ListFilterState>();

function getFilterState(section: string): ListFilterState {
  let st = filterStateByRoute.get(section);
  if (!st) {
    st = {
      q: '',
      cat: 'all',
      sort: section === 'npcs' ? 'cb_desc' : 'name',
      page: 1,
    };
    filterStateByRoute.set(section, st);
  }
  return st;
}

interface SearchHit {
  group: string;
  title: string;
  meta: string;
  href: string;
  itemId?: string;
  thumb?: string;
  thumbWide?: boolean;
  skillId?: string;
  uiIcon?: UiIconName;
}

function runGlobalSearch(data: WikiData, raw: string): SearchHit[] {
  const q = raw.trim().toLowerCase();
  if (!q) return [];
  const hits: SearchHit[] = [];
  const lang = getLang();

  const grpGuides = t('wiki.side.guides');
  for (const g of WIKI_GUIDES) {
    const locTitle = g.title[lang] ?? g.title.en;
    const locSub = g.subtitle[lang] ?? g.subtitle.en;
    if (
      locTitle.toLowerCase().includes(q) ||
      g.title.en.toLowerCase().includes(q) ||
      locSub.toLowerCase().includes(q) ||
      g.keywords.includes(q)
    ) {
      hits.push({
        group: grpGuides,
        title: locTitle,
        meta: grpGuides,
        href: `#guides/${encodeURIComponent(g.slug)}`,
        uiIcon: g.icon,
      });
    }
  }

  let count = 0;
  const grpLocations = wl('Locations', 'Locais', 'Ubicaciones', lang);
  for (const loc of data.locations) {
    const locSummary = lang === 'pt-BR' ? loc.summaryPt || loc.summary : lang === 'es' ? loc.summaryEs || loc.summary : loc.summary;
    const locCat = lang === 'pt-BR' ? loc.categoryPt || loc.category : lang === 'es' ? loc.categoryEs || loc.category : loc.category;
    const locSubAreas = lang === 'pt-BR' ? loc.subAreasPt : lang === 'es' ? loc.subAreasEs : loc.subAreas;
    if (
      loc.name.toLowerCase().includes(q) ||
      loc.id.toLowerCase().includes(q) ||
      loc.category.toLowerCase().includes(q) ||
      locCat.toLowerCase().includes(q) ||
      loc.summary.toLowerCase().includes(q) ||
      locSummary.toLowerCase().includes(q) ||
      loc.subAreas.some((sa) => sa.toLowerCase().includes(q)) ||
      locSubAreas.some((sa) => sa.toLowerCase().includes(q))
    ) {
      hits.push({
        group: grpLocations,
        title: loc.name,
        meta: loc.safeZone ? locCat : 'PvP Lv 1–56',
        href: `#locations/${encodeURIComponent(loc.id)}`,
        thumb: loc.image,
        thumbWide: true,
      });
      if (++count >= 6) break;
    }
  }

  count = 0;
  const grpItems = t('wiki.side.items');
  for (const it of data.items) {
    if (it.name.toLowerCase().includes(q) || it.id.includes(q)) {
      hits.push({
        group: grpItems,
        title: it.name, // Item names ALWAYS stay original English!
        meta: `${formatNumber(it.value)} gp`,
        href: `#items/${encodeURIComponent(it.id)}`,
        itemId: it.id,
      });
      if (++count >= 8) break;
    }
  }

  count = 0;
  const grpNpcs = t('wiki.side.npcs');
  for (const n of data.npcs) {
    if (n.name.toLowerCase().includes(q) || n.typeId.includes(q)) {
      hits.push({
        group: grpNpcs,
        title: n.name, // NPC names ALWAYS stay original English!
        meta: n.combatLevel > 0 ? `Lv ${n.combatLevel}` : 'NPC',
        href: `#npcs/${encodeURIComponent(n.typeId)}`,
        thumb: n.portrait,
      });
      if (++count >= 6) break;
    }
  }

  count = 0;
  const grpQuests = t('wiki.side.quests');
  for (const qst of data.quests) {
    const loc = tQuest(qst.id);
    const displayName = loc?.name ?? qst.name;
    if (
      qst.name.toLowerCase().includes(q) ||
      displayName.toLowerCase().includes(q) ||
      qst.startNpcName.toLowerCase().includes(q)
    ) {
      hits.push({
        group: grpQuests,
        title: displayName,
        meta: `${qst.questPoints} ${t('wiki.quests.colQp')}`,
        href: `#quests/${encodeURIComponent(qst.id)}`,
        thumb: qst.startNpcPortrait,
      });
      if (++count >= 5) break;
    }
  }

  count = 0;
  const grpDungeons = t('wiki.side.dungeons');
  for (const d of data.dungeons) {
    if (d.name.toLowerCase().includes(q) || d.category.toLowerCase().includes(q)) {
      hits.push({
        group: grpDungeons,
        title: d.name,
        meta: d.category,
        href: `#dungeons/${encodeURIComponent(d.id)}`,
        thumb: d.image,
        thumbWide: true,
      });
      if (++count >= 5) break;
    }
  }

  count = 0;
  const grpShops = t('wiki.side.shops');
  for (const sh of data.shops) {
    if (sh.name.toLowerCase().includes(q)) {
      hits.push({
        group: grpShops,
        title: sh.name,
        meta: `${sh.stock.length} ${t('wiki.side.items').toLowerCase()}`,
        href: `#shops/${encodeURIComponent(sh.id)}`,
        thumb: sh.keepers[0]?.portrait ?? '/assets/wiki/npcs/shopkeeper.webp',
      });
      if (++count >= 4) break;
    }
  }

  count = 0;
  const grpSpells = t('wiki.side.spells');
  for (const sp of data.spells) {
    if (sp.name.toLowerCase().includes(q)) {
      hits.push({
        group: grpSpells,
        title: sp.name,
        meta: `${t('wiki.spells.colLvl')} ${sp.level} ${tSkill('magic')}`,
        href: '#spells',
        uiIcon: 'sparkles',
      });
      if (++count >= 4) break;
    }
  }

  count = 0;
  const grpPrayers = t('wiki.side.prayers');
  for (const pr of data.prayers) {
    if (pr.name.toLowerCase().includes(q)) {
      hits.push({
        group: grpPrayers,
        title: pr.name,
        meta: `${t('wiki.spells.colLvl')} ${pr.level} ${tSkill('prayer')}`,
        href: '#prayers',
        uiIcon: 'prayerChalice',
      });
      if (++count >= 4) break;
    }
  }

  count = 0;
  const grpSkills = t('wiki.side.skills');
  for (const sk of data.skills) {
    const locName = tSkill(sk.id);
    if (sk.name.toLowerCase().includes(q) || locName.toLowerCase().includes(q)) {
      hits.push({
        group: grpSkills,
        title: locName,
        meta: sk.playable ? t('wiki.skills.playable') : t('wiki.skills.comingSoon'),
        href: sk.playable ? `#skills/${encodeURIComponent(sk.id)}` : '#skills',
        skillId: sk.id,
      });
      if (++count >= 4) break;
    }
  }

  return hits;
}

function parseHash(): { section: string; slug: string } {
  const raw = window.location.hash.replace(/^#\/?/, '').trim();
  if (!raw) return { section: 'home', slug: '' };
  const idx = raw.indexOf('/');
  if (idx < 0) return { section: raw.toLowerCase(), slug: '' };
  return {
    section: raw.slice(0, idx).toLowerCase(),
    slug: decodeURIComponent(raw.slice(idx + 1)),
  };
}

function renderLangSwitcherHtml(extraClass = ''): string {
  const active = getLang();
  return `
    <div class="wiki-lang-switcher${extraClass ? ` ${extraClass}` : ''}" role="group" aria-label="${escapeHtml(t('lang.switchAria'))}">
      <span class="wiki-lang-globe" aria-hidden="true">${renderUiIcon('globe', 14)}</span>
      ${SUPPORTED_LANGS.map(
        (m) =>
          `<button type="button" class="wiki-lang-btn${m.code === active ? ' active' : ''}" data-wiki-lang="${m.code}" title="${escapeHtml(m.nativeName)}" aria-pressed="${m.code === active ? 'true' : 'false'}">${m.shortLabel}</button>`
      ).join('')}
    </div>
  `;
}

async function bootWiki(): Promise<void> {
  const root = document.getElementById('wiki-app');
  if (!root) return;

  let data: WikiData;
  try {
    const res = await fetch(versionedAssetUrl('/wiki-data.json'));
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    data = (await res.json()) as WikiData;
  } catch (err) {
    root.innerHTML = `
      <div class="wiki-boot-loading">
        <div class="wiki-boot-crest">${renderUiIcon('warning', 44)}</div>
        <h1>Unable to Load Wiki Scrolls</h1>
        <p>Could not fetch <code>/wiki-data.json</code> (${escapeHtml(String(err))}).</p>
        <a class="wiki-play-cta" href="/">Return to Open OldRune</a>
      </div>
    `;
    return;
  }

  const sprite = makeSpriteHelper(data);
  const linkIndex = buildWikiLinkIndex(data);
  const c = data.meta.counts;
  const sideIcon = (name: UiIconName) =>
    `<span class="wiki-side-icon" aria-hidden="true">${renderUiIcon(name, 16)}</span>`;

  const getSearchPlaceholder = (): string =>
    window.innerWidth <= 640 ? t('wiki.search.mobilePlaceholder') : t('wiki.searchPlaceholder');

  const renderShellHtml = (): string => `
    <header class="wiki-header">
      <button class="wiki-menu-btn" id="wiki-menu-btn" aria-label="Toggle navigation">${renderUiIcon('menu', 20)}</button>
      <a class="wiki-brand" href="#home">
        <span class="wiki-brand-emblem" aria-hidden="true">${renderUiIcon('crest', 22)}</span>
        <span class="wiki-brand-text">
          <span class="wiki-brand-title">Open OldRune</span>
          <span class="wiki-brand-sub" data-wiki-t="wiki.subtitle">${escapeHtml(t('wiki.subtitle'))}</span>
        </span>
      </a>
      <div class="wiki-search-wrap">
        <span class="wiki-search-icon" aria-hidden="true">${renderUiIcon('search', 15)}</span>
        <input
          id="wiki-global-search"
          class="wiki-search-input"
          type="search"
          placeholder="${escapeHtml(getSearchPlaceholder())}"
          autocomplete="off"
        />
        <span class="wiki-search-kbd">/</span>
        <div id="wiki-search-results" class="wiki-search-results"></div>
      </div>
      <div class="wiki-header-links">
        ${renderLangSwitcherHtml('wiki-lang-desktop')}
        <a class="wiki-nav-link" href="/" data-wiki-t="wiki.home">${escapeHtml(t('wiki.home'))}</a>
        <a class="wiki-nav-link" href="${escapeHtml(data.meta.github)}" target="_blank" rel="noopener">GitHub</a>
        <a class="wiki-play-cta" href="/play">${renderUiIcon('swords', 15)}<span data-wiki-t="wiki.playNow">${escapeHtml(t('wiki.playNow'))}</span></a>
      </div>
    </header>

    <div class="wiki-sidebar-backdrop" id="wiki-sidebar-backdrop"></div>

    <div class="wiki-shell">
      <nav class="wiki-sidebar" id="wiki-sidebar" aria-label="Wiki sections">
        <div class="wiki-side-lang-wrap">${renderLangSwitcherHtml('wiki-lang-mobile')}</div>

        <div class="wiki-side-section">
          <div class="wiki-side-heading" data-wiki-t="wiki.side.guides">${escapeHtml(t('wiki.side.guides'))}</div>
          <a class="wiki-side-link" data-nav="home" href="#home">${sideIcon('castle')}<span data-wiki-t="wiki.side.overview">${escapeHtml(t('wiki.side.overview'))}</span></a>
          ${WIKI_GUIDES.map(
            (g) =>
              `<a class="wiki-side-link" data-nav="guides/${g.slug}" href="#guides/${encodeURIComponent(g.slug)}">${sideIcon(g.icon)}<span data-wiki-guide-slug="${g.slug}">${escapeHtml(getGuideTitle(g.slug))}</span></a>`
          ).join('')}
        </div>

        <div class="wiki-side-section">
          <div class="wiki-side-heading" data-wiki-t="wiki.side.database">${escapeHtml(t('wiki.side.database'))}</div>
          <a class="wiki-side-link" data-nav="locations" href="#locations">${sideIcon('compass')}<span data-wiki-loc-label>${escapeHtml(wl('Locations', 'Locais', 'Ubicaciones'))}</span><span class="wiki-side-badge">${c.locations}</span></a>
          <a class="wiki-side-link" data-nav="items" href="#items">${sideIcon('swords')}<span data-wiki-t="wiki.side.items">${escapeHtml(t('wiki.side.items'))}</span><span class="wiki-side-badge">${c.items}</span></a>
          <a class="wiki-side-link" data-nav="npcs" href="#npcs">${sideIcon('dragon')}<span data-wiki-t="wiki.side.npcs">${escapeHtml(t('wiki.side.npcs'))}</span><span class="wiki-side-badge">${c.npcs}</span></a>
          <a class="wiki-side-link" data-nav="quests" href="#quests">${sideIcon('scroll')}<span data-wiki-t="wiki.side.quests">${escapeHtml(t('wiki.side.quests'))}</span><span class="wiki-side-badge">${c.quests}</span></a>
          <a class="wiki-side-link" data-nav="skills" href="#skills">${sideIcon('pickaxe')}<span data-wiki-t="wiki.side.skills">${escapeHtml(t('wiki.side.skills'))}</span><span class="wiki-side-badge">${c.playableSkills}</span></a>
          <a class="wiki-side-link" data-nav="shops" href="#shops">${sideIcon('coins')}<span data-wiki-t="wiki.side.shops">${escapeHtml(t('wiki.side.shops'))}</span><span class="wiki-side-badge">${c.shops}</span></a>
          <a class="wiki-side-link" data-nav="spells" href="#spells">${sideIcon('sparkles')}<span data-wiki-t="wiki.side.spells">${escapeHtml(t('wiki.side.spells'))}</span><span class="wiki-side-badge">${c.spells}</span></a>
          <a class="wiki-side-link" data-nav="prayers" href="#prayers">${sideIcon('prayerChalice')}<span data-wiki-t="wiki.side.prayers">${escapeHtml(t('wiki.side.prayers'))}</span><span class="wiki-side-badge">${c.prayers}</span></a>
          <a class="wiki-side-link" data-nav="dungeons" href="#dungeons">${sideIcon('dungeonArch')}<span data-wiki-t="wiki.side.dungeons">${escapeHtml(t('wiki.side.dungeons'))}</span><span class="wiki-side-badge">${c.dungeons}</span></a>
        </div>

        <div class="wiki-side-section">
          <div class="wiki-side-heading" data-wiki-t="wiki.side.links">${escapeHtml(t('wiki.side.links'))}</div>
          <a class="wiki-side-link" href="/">${sideIcon('globe')}<span data-wiki-t="wiki.side.siteHome">${escapeHtml(t('wiki.side.siteHome'))}</span></a>
          <a class="wiki-side-link" href="/play">${sideIcon('play')}<span data-wiki-t="wiki.side.playGame">${escapeHtml(t('wiki.side.playGame'))}</span></a>
          <a class="wiki-side-link" href="${escapeHtml(data.meta.github)}" target="_blank" rel="noopener">${sideIcon('github')}<span data-wiki-t="wiki.side.githubRepo">${escapeHtml(t('wiki.side.githubRepo'))}</span></a>
        </div>
      </nav>

      <main class="wiki-main">
        <div id="wiki-content"></div>
        <footer class="wiki-footer">
          <div>
            <strong>Open OldRune</strong> · <span data-wiki-t="wiki.licensedUnder">${escapeHtml(t('wiki.licensedUnder'))}</span>
            <a href="${escapeHtml(data.meta.github)}/blob/main/LICENSE" target="_blank" rel="noopener">${escapeHtml(data.meta.license)}</a>
          </div>
          <div class="wiki-footer-links">
            <a href="/" data-wiki-t="wiki.website">${escapeHtml(t('wiki.website'))}</a>
            <a href="/play" data-wiki-t="wiki.playNow">${escapeHtml(t('wiki.playNow'))}</a>
            <a href="#home" data-wiki-t="wiki.wikiHome">${escapeHtml(t('wiki.wikiHome'))}</a>
            <a href="${escapeHtml(data.meta.github)}" target="_blank" rel="noopener">GitHub</a>
          </div>
        </footer>
      </main>
    </div>
  `;

  root.innerHTML = renderShellHtml();

  const contentEl = document.getElementById('wiki-content')!;
  const sidebarEl = document.getElementById('wiki-sidebar')!;
  const backdropEl = document.getElementById('wiki-sidebar-backdrop')!;
  const menuBtn = document.getElementById('wiki-menu-btn')!;
  const searchInput = document.getElementById('wiki-global-search') as HTMLInputElement;
  const searchResultsEl = document.getElementById('wiki-search-results')!;

  const syncShellI18n = (): void => {
    const active = getLang();
    searchInput.placeholder = getSearchPlaceholder();
    root.querySelectorAll<HTMLElement>('[data-wiki-t]').forEach((el) => {
      const key = el.dataset.wikiT;
      if (key) {
        const text = t(key);
        el.textContent = text;
        el.title = text;
      }
    });
    root.querySelectorAll<HTMLElement>('[data-wiki-guide-slug]').forEach((el) => {
      const slug = el.dataset.wikiGuideSlug;
      if (slug) {
        const text = getGuideTitle(slug, active);
        el.textContent = text;
        el.title = text;
      }
    });
    const locLabel = wl('Locations', 'Locais', 'Ubicaciones', active);
    root.querySelectorAll<HTMLElement>('[data-wiki-loc-label]').forEach((el) => {
      el.textContent = locLabel;
      el.title = locLabel;
    });
    root.querySelectorAll<HTMLButtonElement>('[data-wiki-lang]').forEach((btn) => {
      const isAct = btn.dataset.wikiLang === active;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-pressed', isAct ? 'true' : 'false');
    });
  };

  root.addEventListener('click', (e) => {
    const target = e.target as HTMLElement | null;
    const langBtn = target?.closest<HTMLButtonElement>('[data-wiki-lang]');
    if (langBtn?.dataset.wikiLang) {
      setLang(langBtn.dataset.wikiLang);
      return;
    }
    const tocToggle = target?.closest<HTMLButtonElement>('[data-toc-toggle]');
    if (tocToggle) {
      const toc = tocToggle.closest('.wiki-toc');
      if (toc) {
        const collapsed = toc.classList.toggle('collapsed');
        const hideLbl = tocToggle.dataset.labelHide ?? 'hide';
        const showLbl = tocToggle.dataset.labelShow ?? 'show';
        tocToggle.textContent = `[${collapsed ? showLbl : hideLbl}]`;
        tocToggle.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
      }
      return;
    }
    const tocJump = target?.closest<HTMLButtonElement>('[data-toc-jump]');
    if (tocJump?.dataset.tocJump) {
      const heading = document.getElementById(tocJump.dataset.tocJump);
      if (heading) {
        heading.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  });

  const closeSidebar = () => {
    sidebarEl.classList.remove('open');
    backdropEl.classList.remove('open');
  };
  menuBtn.addEventListener('click', () => {
    sidebarEl.classList.toggle('open');
    backdropEl.classList.toggle('open');
  });
  backdropEl.addEventListener('click', closeSidebar);

  const renderSearch = () => {
    const hits = runGlobalSearch(data, searchInput.value);
    if (!searchInput.value.trim()) {
      searchResultsEl.classList.remove('open');
      searchResultsEl.innerHTML = '';
      return;
    }
    searchResultsEl.classList.add('open');
    if (hits.length === 0) {
      searchResultsEl.innerHTML = `<div class="wiki-search-empty">${escapeHtml(t('wiki.noMatches', { q: searchInput.value }))}</div>`;
      return;
    }
    const groups = new Map<string, SearchHit[]>();
    for (const h of hits) {
      if (!groups.has(h.group)) groups.set(h.group, []);
      groups.get(h.group)!.push(h);
    }
    let html = '';
    for (const [grp, list] of groups.entries()) {
      html += `<div class="wiki-search-group-label">${escapeHtml(grp)}</div>`;
      for (const item of list) {
        const visual = item.itemId
          ? sprite(item.itemId)
          : item.thumb
            ? `<img class="wiki-search-thumb${item.thumbWide ? ' wide' : ''}" src="${escapeHtml(item.thumb)}" alt="" loading="lazy" />`
            : item.skillId
              ? `<span class="wiki-search-svg" aria-hidden="true">${renderSkillIcon(item.skillId, 20)}</span>`
              : item.uiIcon
                ? `<span class="wiki-search-svg" aria-hidden="true">${renderUiIcon(item.uiIcon, 17)}</span>`
                : '';
        html += `
          <a class="wiki-search-item" href="${item.href}">
            ${visual}
            <span>${escapeHtml(item.title)}</span>
            <span class="wiki-search-item-meta">${escapeHtml(item.meta)}</span>
          </a>
        `;
      }
    }
    searchResultsEl.innerHTML = html;
  };

  searchInput.addEventListener('input', renderSearch);
  searchInput.addEventListener('focus', renderSearch);
  searchResultsEl.addEventListener('click', () => {
    searchResultsEl.classList.remove('open');
    searchInput.value = '';
  });
  document.addEventListener('click', (e) => {
    if (!searchInput.contains(e.target as Node) && !searchResultsEl.contains(e.target as Node)) {
      searchResultsEl.classList.remove('open');
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'SELECT') {
      e.preventDefault();
      searchInput.focus();
    } else if (e.key === 'Escape') {
      searchResultsEl.classList.remove('open');
      searchInput.blur();
      closeSidebar();
    }
  });

  const renderRoute = (scrollToTop = true): void => {
    const { section, slug } = parseHash();
    closeSidebar();

    const activeKey = section === 'guides' ? `guides/${slug || 'getting-started'}` : section;
    sidebarEl.querySelectorAll<HTMLElement>('.wiki-side-link[data-nav]').forEach((el) => {
      el.classList.toggle('active', el.dataset.nav === activeKey);
    });

    let titleSuffix = t('wiki.subtitle');
    let html = '';

    if (section === 'guides') {
      const guideSlug = slug || 'getting-started';
      titleSuffix = getGuideTitle(guideSlug);
      html = renderGuidePage(guideSlug, data, sprite);
    } else if (section === 'locations') {
      if (slug) {
        const loc = data.locations.find((x) => x.id === slug);
        if (loc) {
          titleSuffix = loc.name;
          html = renderLocationDetail(loc, sprite, linkIndex);
        } else {
          titleSuffix = wl('Locations', 'Locais', 'Ubicaciones');
          html = renderLocationsList(data, getFilterState('locations'));
        }
      } else {
        titleSuffix = wl('Locations', 'Locais', 'Ubicaciones');
        html = renderLocationsList(data, getFilterState('locations'));
      }
    } else if (section === 'items') {
      if (slug) {
        const it = data.items.find((x) => x.id === slug);
        if (it) {
          titleSuffix = it.name;
          html = renderItemDetail(it, sprite, linkIndex);
        } else {
          html = renderItemsList(data, getFilterState('items'), sprite);
        }
      } else {
        titleSuffix = t('wiki.side.items');
        html = renderItemsList(data, getFilterState('items'), sprite);
      }
    } else if (section === 'npcs') {
      if (slug) {
        const npc = data.npcs.find((x) => x.typeId === slug);
        if (npc) {
          titleSuffix = npc.name;
          html = renderNpcDetail(npc, data, sprite, linkIndex);
        } else {
          html = renderNpcsList(data, getFilterState('npcs'));
        }
      } else {
        titleSuffix = t('wiki.side.npcs');
        html = renderNpcsList(data, getFilterState('npcs'));
      }
    } else if (section === 'quests') {
      if (slug) {
        const quest = data.quests.find((x) => x.id === slug);
        if (quest) {
          titleSuffix = tQuest(quest.id)?.name ?? quest.name;
          html = renderQuestDetail(quest, sprite, linkIndex);
        } else {
          html = renderQuestsList(data, getFilterState('quests'));
        }
      } else {
        titleSuffix = t('wiki.side.quests');
        html = renderQuestsList(data, getFilterState('quests'));
      }
    } else if (section === 'skills') {
      if (slug) {
        const sk = data.skills.find((x) => x.id === slug);
        if (sk) {
          titleSuffix = t('skillguide.title', { skill: tSkill(sk.id) });
          html = renderSkillDetail(sk, sprite, linkIndex);
        } else {
          html = renderSkillsList(data);
        }
      } else {
        titleSuffix = t('wiki.side.skills');
        html = renderSkillsList(data);
      }
    } else if (section === 'shops') {
      if (slug) {
        const sh = data.shops.find((x) => x.id === slug);
        if (sh) {
          titleSuffix = sh.name;
          html = renderShopDetail(sh, sprite);
        } else {
          html = renderShopsList(data, getFilterState('shops'));
        }
      } else {
        titleSuffix = t('wiki.side.shops');
        html = renderShopsList(data, getFilterState('shops'));
      }
    } else if (section === 'spells') {
      titleSuffix = t('wiki.side.spells');
      html = renderSpellsPage(data, getFilterState('spells'), sprite, linkIndex);
    } else if (section === 'prayers') {
      titleSuffix = t('wiki.side.prayers');
      html = renderPrayersPage(data, linkIndex);
    } else if (section === 'dungeons') {
      if (slug) {
        const d = data.dungeons.find((x) => x.id === slug);
        if (d) {
          titleSuffix = d.name;
          html = renderDungeonDetail(d, sprite, linkIndex);
        } else {
          html = renderDungeonsList(data, getFilterState('dungeons'));
        }
      } else {
        titleSuffix = t('wiki.side.dungeons');
        html = renderDungeonsList(data, getFilterState('dungeons'));
      }
    } else {
      html = renderHomeOverview(data, sprite);
    }

    document.title = `${titleSuffix} — Open OldRune Wiki`;
    contentEl.innerHTML = html;

    const st = getFilterState(section);
    const qInput = contentEl.querySelector<HTMLInputElement>('[data-filter-q]');
    if (qInput) {
      qInput.addEventListener('input', () => {
        st.q = qInput.value;
        st.page = 1;
        const caret = qInput.selectionStart ?? st.q.length;
        renderRoute(false);
        const nextInput = contentEl.querySelector<HTMLInputElement>('[data-filter-q]');
        if (nextInput) {
          nextInput.focus();
          nextInput.setSelectionRange(caret, caret);
        }
      });
    }
    const sortSel = contentEl.querySelector<HTMLSelectElement>('[data-filter-sort]');
    if (sortSel) {
      sortSel.addEventListener('change', () => {
        st.sort = sortSel.value;
        st.page = 1;
        renderRoute(false);
      });
    }
    contentEl.querySelectorAll<HTMLButtonElement>('[data-filter-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        st.cat = btn.dataset.filterCat ?? 'all';
        st.page = 1;
        renderRoute(false);
      });
    });
    contentEl.querySelectorAll<HTMLButtonElement>('[data-page]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = Number(btn.dataset.page);
        if (Number.isFinite(target) && target >= 1) {
          st.page = target;
          renderRoute(true);
        }
      });
    });

    if (scrollToTop) window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  onLangChange(() => {
    syncShellI18n();
    renderRoute(false);
    if (searchInput.value.trim()) renderSearch();
  });

  window.addEventListener('resize', () => {
    searchInput.placeholder = getSearchPlaceholder();
  });
  window.addEventListener('hashchange', () => renderRoute(true));
  syncShellI18n();
  renderRoute(false);
}

bootWiki();
