// Open OldRune Wiki (`/wiki`) — Client Application, Hash Router & Global Instant Search
import './styles.css';
import type { WikiData } from './types.js';
import { renderGuidePage, renderHomeOverview } from './guides.js';
import {
  escapeHtml,
  makeSpriteHelper,
  renderDungeonDetail,
  renderDungeonsList,
  renderItemDetail,
  renderItemsList,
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
}

function runGlobalSearch(data: WikiData, raw: string): SearchHit[] {
  const q = raw.trim().toLowerCase();
  if (!q) return [];
  const hits: SearchHit[] = [];

  const guideEntries: { title: string; keywords: string; href: string }[] = [
    { title: 'Getting Started in Gielinor', keywords: 'tutorial start beginner lumbridge bank ge', href: '#guides/getting-started' },
    { title: 'Controls & Home Teleport (H)', keywords: 'controls keys hotkey camera home teleport ritual chat wave glow mobile', href: '#guides/controls' },
    { title: 'Account Security, Email Reset & 2FA', keywords: '2fa totp qr backup password reset email security authenticator', href: '#guides/security' },
    { title: 'World Regions, Travel & Wilderness', keywords: 'travel canoe ship obelisk lever fairy ring wilderness skull pvp', href: '#guides/travel' },
  ];
  for (const g of guideEntries) {
    if (g.title.toLowerCase().includes(q) || g.keywords.includes(q)) {
      hits.push({ group: 'Guides', title: g.title, meta: 'Guide', href: g.href });
    }
  }

  let count = 0;
  for (const it of data.items) {
    if (it.name.toLowerCase().includes(q) || it.id.includes(q)) {
      hits.push({ group: 'Items', title: it.name, meta: `${it.value.toLocaleString('en-US')} gp`, href: `#items/${encodeURIComponent(it.id)}`, itemId: it.id });
      if (++count >= 8) break;
    }
  }

  count = 0;
  for (const n of data.npcs) {
    if (n.name.toLowerCase().includes(q) || n.typeId.includes(q)) {
      hits.push({
        group: 'NPCs & Bosses',
        title: n.name,
        meta: n.combatLevel > 0 ? `Lv ${n.combatLevel}` : 'NPC',
        href: `#npcs/${encodeURIComponent(n.typeId)}`,
      });
      if (++count >= 6) break;
    }
  }

  count = 0;
  for (const qst of data.quests) {
    if (qst.name.toLowerCase().includes(q) || qst.startNpcName.toLowerCase().includes(q)) {
      hits.push({ group: 'Quests', title: qst.name, meta: `${qst.questPoints} QP`, href: `#quests/${encodeURIComponent(qst.id)}` });
      if (++count >= 5) break;
    }
  }

  count = 0;
  for (const d of data.dungeons) {
    if (d.name.toLowerCase().includes(q) || d.category.toLowerCase().includes(q)) {
      hits.push({ group: 'Dungeons & Realms', title: d.name, meta: d.category, href: `#dungeons/${encodeURIComponent(d.id)}` });
      if (++count >= 5) break;
    }
  }

  count = 0;
  for (const sh of data.shops) {
    if (sh.name.toLowerCase().includes(q)) {
      hits.push({ group: 'Shops', title: sh.name, meta: `${sh.stock.length} items`, href: `#shops/${encodeURIComponent(sh.id)}` });
      if (++count >= 4) break;
    }
  }

  count = 0;
  for (const sp of data.spells) {
    if (sp.name.toLowerCase().includes(q)) {
      hits.push({ group: 'Spells', title: sp.name, meta: `Lvl ${sp.level} Magic`, href: '#spells' });
      if (++count >= 4) break;
    }
  }

  count = 0;
  for (const pr of data.prayers) {
    if (pr.name.toLowerCase().includes(q)) {
      hits.push({ group: 'Prayers', title: pr.name, meta: `Lvl ${pr.level} Prayer`, href: '#prayers' });
      if (++count >= 4) break;
    }
  }

  count = 0;
  for (const sk of data.skills) {
    if (sk.name.toLowerCase().includes(q)) {
      hits.push({
        group: 'Skills',
        title: sk.name,
        meta: sk.playable ? 'Playable' : 'Coming Soon',
        href: sk.playable ? `#skills/${encodeURIComponent(sk.id)}` : '#skills',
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

async function bootWiki(): Promise<void> {
  const root = document.getElementById('wiki-app');
  if (!root) return;

  let data: WikiData;
  try {
    const res = await fetch('/wiki-data.json');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    data = (await res.json()) as WikiData;
  } catch (err) {
    root.innerHTML = `
      <div class="wiki-boot-loading">
        <div class="wiki-boot-crest">⚠</div>
        <h1>Unable to Load Wiki Scrolls</h1>
        <p>Could not fetch <code>/wiki-data.json</code> (${escapeHtml(String(err))}).</p>
        <a class="wiki-play-cta" href="/">Return to Open OldRune</a>
      </div>
    `;
    return;
  }

  const sprite = makeSpriteHelper(data);
  const c = data.meta.counts;

  root.innerHTML = `
    <header class="wiki-header">
      <button class="wiki-menu-btn" id="wiki-menu-btn" aria-label="Toggle navigation">☰</button>
      <a class="wiki-brand" href="#home">
        <span class="wiki-brand-emblem">✦</span>
        <span class="wiki-brand-text">
          <span class="wiki-brand-title">Open OldRune</span>
          <span class="wiki-brand-sub">Official Wiki</span>
        </span>
      </a>
      <div class="wiki-search-wrap">
        <span class="wiki-search-icon">🔍</span>
        <input
          id="wiki-global-search"
          class="wiki-search-input"
          type="search"
          placeholder="Search items, bosses, quests, shops, spells, dungeons…"
          autocomplete="off"
        />
        <span class="wiki-search-kbd">/</span>
        <div id="wiki-search-results" class="wiki-search-results"></div>
      </div>
      <div class="wiki-header-links">
        <a class="wiki-nav-link" href="/">Home</a>
        <a class="wiki-nav-link" href="${escapeHtml(data.meta.github)}" target="_blank" rel="noopener">GitHub</a>
        <a class="wiki-play-cta" href="/play">⚔ Play Now</a>
      </div>
    </header>

    <div class="wiki-sidebar-backdrop" id="wiki-sidebar-backdrop"></div>

    <div class="wiki-shell">
      <nav class="wiki-sidebar" id="wiki-sidebar" aria-label="Wiki sections">
        <div class="wiki-side-section">
          <div class="wiki-side-heading">Guides</div>
          <a class="wiki-side-link" data-nav="home" href="#home">🏰 Overview</a>
          <a class="wiki-side-link" data-nav="guides/getting-started" href="#guides/getting-started">📖 Getting Started</a>
          <a class="wiki-side-link" data-nav="guides/controls" href="#guides/controls">⌨ Controls &amp; Home TP (H)</a>
          <a class="wiki-side-link" data-nav="guides/security" href="#guides/security">🔐 Security &amp; 2FA</a>
          <a class="wiki-side-link" data-nav="guides/travel" href="#guides/travel">🧭 Travel &amp; Wilderness</a>
        </div>

        <div class="wiki-side-section">
          <div class="wiki-side-heading">Game Database</div>
          <a class="wiki-side-link" data-nav="items" href="#items">⚔ Items <span class="wiki-side-badge">${c.items}</span></a>
          <a class="wiki-side-link" data-nav="npcs" href="#npcs">🐉 NPCs &amp; Bosses <span class="wiki-side-badge">${c.npcs}</span></a>
          <a class="wiki-side-link" data-nav="quests" href="#quests">📜 Quests <span class="wiki-side-badge">${c.quests}</span></a>
          <a class="wiki-side-link" data-nav="skills" href="#skills">⛏ Skills <span class="wiki-side-badge">${c.playableSkills}</span></a>
          <a class="wiki-side-link" data-nav="shops" href="#shops">🪙 Shops <span class="wiki-side-badge">${c.shops}</span></a>
          <a class="wiki-side-link" data-nav="spells" href="#spells">✨ Spells <span class="wiki-side-badge">${c.spells}</span></a>
          <a class="wiki-side-link" data-nav="prayers" href="#prayers">🙏 Prayers <span class="wiki-side-badge">${c.prayers}</span></a>
          <a class="wiki-side-link" data-nav="dungeons" href="#dungeons">🕳 Dungeons <span class="wiki-side-badge">${c.dungeons}</span></a>
        </div>

        <div class="wiki-side-section">
          <div class="wiki-side-heading">Links</div>
          <a class="wiki-side-link" href="/">🌐 oldrune.cc Home</a>
          <a class="wiki-side-link" href="/play">▶ Play Open OldRune</a>
          <a class="wiki-side-link" href="${escapeHtml(data.meta.github)}" target="_blank" rel="noopener">💻 GitHub Repository</a>
        </div>
      </nav>

      <main class="wiki-main">
        <div id="wiki-content"></div>
        <footer class="wiki-footer">
          <div>
            <strong>Open OldRune</strong> · Licensed under
            <a href="${escapeHtml(data.meta.github)}/blob/main/LICENSE" target="_blank" rel="noopener">${escapeHtml(data.meta.license)}</a>
          </div>
          <div class="wiki-footer-links">
            <a href="/">Website</a>
            <a href="/play">Play Now</a>
            <a href="#home">Wiki Home</a>
            <a href="${escapeHtml(data.meta.github)}" target="_blank" rel="noopener">GitHub</a>
          </div>
        </footer>
      </main>
    </div>
  `;

  const contentEl = document.getElementById('wiki-content')!;
  const sidebarEl = document.getElementById('wiki-sidebar')!;
  const backdropEl = document.getElementById('wiki-sidebar-backdrop')!;
  const menuBtn = document.getElementById('wiki-menu-btn')!;
  const searchInput = document.getElementById('wiki-global-search') as HTMLInputElement;
  const searchResultsEl = document.getElementById('wiki-search-results')!;

  const closeSidebar = () => {
    sidebarEl.classList.remove('open');
    backdropEl.classList.remove('open');
  };
  menuBtn.addEventListener('click', () => {
    sidebarEl.classList.toggle('open');
    backdropEl.classList.toggle('open');
  });
  backdropEl.addEventListener('click', closeSidebar);

  // Global Instant Search
  const renderSearch = () => {
    const hits = runGlobalSearch(data, searchInput.value);
    if (!searchInput.value.trim()) {
      searchResultsEl.classList.remove('open');
      searchResultsEl.innerHTML = '';
      return;
    }
    searchResultsEl.classList.add('open');
    if (hits.length === 0) {
      searchResultsEl.innerHTML = `<div class="wiki-search-empty">No matches for “${escapeHtml(searchInput.value)}”.</div>`;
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
        html += `
          <a class="wiki-search-item" href="${item.href}">
            ${item.itemId ? sprite(item.itemId) : ''}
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

    // Active sidebar highlight
    const activeKey = section === 'guides' ? `guides/${slug}` : section;
    sidebarEl.querySelectorAll<HTMLElement>('.wiki-side-link[data-nav]').forEach((el) => {
      el.classList.toggle('active', el.dataset.nav === activeKey);
    });

    let titleSuffix = 'Complete Guide to Gielinor';
    let html = '';

    if (section === 'guides') {
      titleSuffix =
        slug === 'getting-started'
          ? 'Getting Started'
          : slug === 'controls'
            ? 'Controls & Home Teleport'
            : slug === 'security'
              ? 'Account Security & 2FA'
              : 'World Regions & Travel';
      html = renderGuidePage(slug, sprite);
    } else if (section === 'items') {
      if (slug) {
        const it = data.items.find((x) => x.id === slug);
        if (it) {
          titleSuffix = it.name;
          html = renderItemDetail(it, sprite);
        } else {
          html = renderItemsList(data, getFilterState('items'), sprite);
        }
      } else {
        titleSuffix = 'Items Database';
        html = renderItemsList(data, getFilterState('items'), sprite);
      }
    } else if (section === 'npcs') {
      if (slug) {
        const npc = data.npcs.find((x) => x.typeId === slug);
        if (npc) {
          titleSuffix = npc.name;
          html = renderNpcDetail(npc, data, sprite);
        } else {
          html = renderNpcsList(data, getFilterState('npcs'));
        }
      } else {
        titleSuffix = 'NPCs & Bosses';
        html = renderNpcsList(data, getFilterState('npcs'));
      }
    } else if (section === 'quests') {
      if (slug) {
        const quest = data.quests.find((x) => x.id === slug);
        if (quest) {
          titleSuffix = quest.name;
          html = renderQuestDetail(quest, sprite);
        } else {
          html = renderQuestsList(data, getFilterState('quests'));
        }
      } else {
        titleSuffix = 'Quests';
        html = renderQuestsList(data, getFilterState('quests'));
      }
    } else if (section === 'skills') {
      if (slug) {
        const sk = data.skills.find((x) => x.id === slug);
        if (sk) {
          titleSuffix = `${sk.name} Guide`;
          html = renderSkillDetail(sk, sprite);
        } else {
          html = renderSkillsList(data);
        }
      } else {
        titleSuffix = 'Skills';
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
        titleSuffix = 'Shops';
        html = renderShopsList(data, getFilterState('shops'));
      }
    } else if (section === 'spells') {
      titleSuffix = 'Standard Spellbook';
      html = renderSpellsPage(data, getFilterState('spells'), sprite);
    } else if (section === 'prayers') {
      titleSuffix = 'Prayer Book';
      html = renderPrayersPage(data);
    } else if (section === 'dungeons') {
      if (slug) {
        const d = data.dungeons.find((x) => x.id === slug);
        if (d) {
          titleSuffix = d.name;
          html = renderDungeonDetail(d);
        } else {
          html = renderDungeonsList(data, getFilterState('dungeons'));
        }
      } else {
        titleSuffix = 'Dungeons & Realms';
        html = renderDungeonsList(data, getFilterState('dungeons'));
      }
    } else {
      html = renderHomeOverview(data, sprite);
    }

    document.title = `${titleSuffix} — Open OldRune Wiki`;
    contentEl.innerHTML = html;

    // Bind interactive list filters/sorts/pagination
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

  window.addEventListener('hashchange', () => renderRoute(true));
  renderRoute(false);
}

bootWiki();
