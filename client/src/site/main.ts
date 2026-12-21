import './site.css';
import { getGalleryScreenshots } from './media';
import { initLivePortals } from './portal';
import { renderUiIcon } from '../shared/customSvgIcons';
import {
  SUPPORTED_LANGS,
  formatNumber,
  getLang,
  onLangChange,
  setLang,
  t,
  type SupportedLang,
} from '../i18n/index.js';

interface PublicStatsResponse {
  ok?: boolean;
  onlinePlayers?: number;
  onlineCount?: number;
  totalAccounts?: number;
  npcs?: number;
  npcCount?: number;
  quests?: number;
  skills?: number;
  dungeons?: number;
  items?: number;
  uptimeSec?: number;
}

let realmOnlineReceived = false;

/**
 * Forward password reset links arriving at `/` straight to `/play`
 * (handles Vite dev server as well as production fallback).
 */
function handleResetTokenRedirect(): boolean {
  const params = new URLSearchParams(window.location.search);
  if (params.has('reset_token')) {
    window.location.replace(`/play${window.location.search}`);
    return true;
  }
  return false;
}

function formatUptime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 60) return '<1m uptime';
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h uptime`;
  if (hours > 0) return `${hours}h ${mins}m uptime`;
  return `${mins}m uptime`;
}

function setStatElements(key: string, value: string): void {
  document.querySelectorAll<HTMLElement>(`[data-stat="${key}"]`).forEach((el) => {
    el.textContent = value;
  });
}

/**
 * Replaces the trailing text node inside an element without removing leading <svg> icons.
 */
function setLabelPreservingSvg(el: Element | null, text: string): void {
  if (!el) return;
  const svg = el.querySelector('svg');
  if (!svg) {
    el.textContent = text;
    return;
  }
  const clonedSvg = svg.cloneNode(true);
  el.textContent = '';
  el.appendChild(clonedSvg);
  el.appendChild(document.createTextNode(` ${text}`));
}

/**
 * Updates trailing text inside a metric badge while preserving its <strong data-stat="..."> value.
 */
function setMetricSuffix(metricEl: Element | null, suffix: string): void {
  if (!metricEl) return;
  const strong = metricEl.querySelector('strong');
  if (!strong) return;
  const kept = strong.cloneNode(true);
  metricEl.textContent = '';
  metricEl.appendChild(kept);
  metricEl.appendChild(document.createTextNode(` ${suffix}`));
}

function buildLangSwitcher(extraClass = ''): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = `lang-switcher${extraClass ? ` ${extraClass}` : ''}`;
  wrap.setAttribute('role', 'group');
  wrap.setAttribute('aria-label', t('lang.switchAria'));

  const globeSpan = document.createElement('span');
  globeSpan.className = 'lang-switcher-globe';
  globeSpan.setAttribute('aria-hidden', 'true');
  globeSpan.innerHTML = renderUiIcon('globe', 14);
  wrap.appendChild(globeSpan);

  for (const meta of SUPPORTED_LANGS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'lang-btn';
    btn.dataset.langCode = meta.code;
    btn.textContent = meta.shortLabel;
    btn.title = meta.nativeName;
    btn.setAttribute('aria-label', meta.nativeName);
    btn.addEventListener('click', () => {
      setLang(meta.code);
    });
    wrap.appendChild(btn);
  }

  return wrap;
}

function syncLangSwitcherButtons(lang: SupportedLang): void {
  document.querySelectorAll<HTMLElement>('.lang-switcher').forEach((sw) => {
    sw.setAttribute('aria-label', t('lang.switchAria'));
  });
  document.querySelectorAll<HTMLButtonElement>('.lang-btn[data-lang-code]').forEach((btn) => {
    const active = btn.dataset.langCode === lang;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
}

function initLanguageSwitchers(): void {
  const navActions = document.querySelector('.nav-actions');
  if (navActions && !navActions.querySelector('.lang-switcher')) {
    const desktopSwitcher = buildLangSwitcher('lang-switcher-nav');
    navActions.insertBefore(desktopSwitcher, navActions.firstChild);
  }

  const drawer = document.getElementById('mobile-drawer');
  if (drawer && !drawer.querySelector('.lang-switcher')) {
    const mobileWrap = document.createElement('div');
    mobileWrap.className = 'mobile-lang-row';
    mobileWrap.appendChild(buildLangSwitcher('lang-switcher-mobile'));
    drawer.insertBefore(mobileWrap, drawer.firstChild);
  }

  syncLangSwitcherButtons(getLang());
}

function applySiteTranslations(): void {
  const lang = getLang();
  syncLangSwitcherButtons(lang);
  document.title = t('site.metaTitle');

  // 1. Desktop Navigation
  const navLinks = document.querySelectorAll<HTMLAnchorElement>('.nav-links > .nav-link');
  const navKeys = [
    'site.nav.highscores',
    'site.nav.market',
    'site.nav.wiki',
    'site.nav.license',
    'site.nav.github',
  ] as const;
  navLinks.forEach((a, i) => {
    const key = navKeys[i];
    if (key) {
      const label = t(key);
      setLabelPreservingSvg(a, label);
      a.title = label;
    }
  });
  const navPlayBtn = document.querySelector<HTMLAnchorElement>('.nav-actions > a.btn');
  setLabelPreservingSvg(navPlayBtn, t('site.nav.playNow'));

  // 2. Mobile Drawer
  const drawerLinks = document.querySelectorAll<HTMLAnchorElement>('#mobile-drawer > .mobile-drawer-link');
  const drawerKeys = [
    'site.drawer.highscores',
    'site.drawer.market',
    'site.drawer.features',
    'site.drawer.media',
    'site.drawer.wiki',
    'site.drawer.license',
    'site.drawer.github',
  ] as const;
  drawerLinks.forEach((a, i) => {
    const key = drawerKeys[i];
    if (key) a.textContent = t(key);
  });
  setLabelPreservingSvg(
    document.querySelector('#mobile-drawer > .mobile-drawer-cta'),
    t('site.hero.ctaPlay')
  );

  // 3. Hero Section
  const statusLabel = document.getElementById('live-status-label');
  if (statusLabel) {
    statusLabel.textContent = realmOnlineReceived
      ? t('site.hero.realmOnline')
      : t('site.hero.liveRealm');
  }
  const heroVideo = document.getElementById('hero-bg-video') as HTMLVideoElement | null;
  const bgToggleLabel = document.getElementById('hero-bg-toggle-label');
  if (bgToggleLabel) {
    bgToggleLabel.textContent =
      heroVideo && heroVideo.paused ? t('site.hero.playBackdrop') : t('site.hero.pauseBackdrop');
  }

  const pillMetrics = document.querySelectorAll('.live-telemetry-pill .pill-metric');
  const pillKeys = [
    'site.hero.online',
    'site.hero.adventurers',
    'site.hero.npcs',
    'site.hero.dungeons',
  ] as const;
  pillMetrics.forEach((el, i) => {
    const key = pillKeys[i];
    if (key) setMetricSuffix(el, t(key));
  });

  const eyebrow = document.querySelector('.hero-eyebrow');
  if (eyebrow) eyebrow.textContent = t('site.hero.eyebrow');
  const heroSub = document.querySelector('.hero-subtitle');
  if (heroSub) heroSub.textContent = t('site.hero.subtitle');

  const heroCtas = document.querySelectorAll('.hero .hero-cta-row > a');
  setLabelPreservingSvg(heroCtas[0] ?? null, t('site.hero.ctaPlay'));
  setLabelPreservingSvg(heroCtas[1] ?? null, t('site.hero.ctaWiki'));
  setLabelPreservingSvg(heroCtas[2] ?? null, t('site.hero.ctaWatch'));

  const subnotes = document.querySelectorAll('.hero-subnote > span');
  setLabelPreservingSvg(subnotes[0] ?? null, t('site.hero.noteFree'));
  setLabelPreservingSvg(subnotes[1] ?? null, t('site.hero.noteZero'));
  setLabelPreservingSvg(subnotes[2] ?? null, t('site.hero.noteSec'));

  const statLabels = document.querySelectorAll('.stats-strip .stat-label');
  const statKeys = [
    'site.stats.quests',
    'site.stats.skills',
    'site.stats.realms',
    'site.stats.items',
    'site.stats.fps',
    'site.stats.engine',
  ] as const;
  statLabels.forEach((el, i) => {
    const key = statKeys[i];
    if (key) el.textContent = t(key);
  });

  // 4. Features Section
  const featHeader = document.querySelector('#features .section-header');
  if (featHeader) {
    const k = featHeader.querySelector('.section-kicker');
    const ti = featHeader.querySelector('.section-title');
    const le = featHeader.querySelector('.section-lead');
    if (k) k.textContent = t('site.features.kicker');
    if (ti) ti.textContent = t('site.features.title');
    if (le) le.textContent = t('site.features.lead');
  }
  const featureCards = document.querySelectorAll('#features .feature-card');
  const featureCardPairs = [
    ['site.features.c1.title', 'site.features.c1.body'],
    ['site.features.c2.title', 'site.features.c2.body'],
    ['site.features.c3.title', 'site.features.c3.body'],
    ['site.features.c4.title', 'site.features.c4.body'],
    ['site.features.c5.title', 'site.features.c5.body'],
    ['site.features.c6.title', 'site.features.c6.body'],
  ] as const;
  featureCards.forEach((card, i) => {
    const pair = featureCardPairs[i];
    if (!pair) return;
    const h3 = card.querySelector('h3');
    const p = card.querySelector('p');
    if (h3) h3.textContent = t(pair[0]);
    if (p) p.textContent = t(pair[1]);
  });

  // 5. Media & Gallery Section
  const mediaHeader = document.querySelector('#media .section-header');
  if (mediaHeader) {
    const k = mediaHeader.querySelector('.section-kicker');
    const ti = mediaHeader.querySelector('.section-title');
    const le = mediaHeader.querySelector('.section-lead');
    if (k) k.textContent = t('site.media.kicker');
    if (ti) ti.textContent = t('site.media.title');
    if (le) le.textContent = t('site.media.lead');
  }
  const vidTitle = document.querySelector('.cinema-caption-title');
  const vidDesc = document.querySelector('.cinema-caption-desc');
  const vidBadge = document.querySelector('.cinema-badge');
  if (vidTitle) vidTitle.textContent = t('site.media.videoTitle');
  if (vidDesc) vidDesc.textContent = t('site.media.videoDesc');
  setLabelPreservingSvg(vidBadge, t('site.media.videoBadge'));

  const galHeading = document.querySelector('.gallery-heading');
  const galHint = document.querySelector('.gallery-hint');
  if (galHeading) galHeading.textContent = t('site.media.galleryHeading');
  if (galHint) galHint.textContent = t('site.media.galleryHint');

  const shots = getGalleryScreenshots(lang);
  document.querySelectorAll<HTMLElement>('[data-gallery-index]').forEach((card) => {
    const idx = Number(card.dataset.galleryIndex ?? -1);
    const shot = shots[idx];
    if (!shot) return;
    const badge = card.querySelector('.gallery-overlay-badge');
    const h4 = card.querySelector('.gallery-meta h4');
    const p = card.querySelector('.gallery-meta p');
    if (badge) badge.textContent = shot.region;
    if (h4) h4.textContent = shot.title;
    if (p) p.textContent = shot.caption;
  });

  // 6. Highscores Chrome
  const hsHeader = document.querySelector('#highscores .section-header');
  if (hsHeader) {
    const k = hsHeader.querySelector('.section-kicker');
    const ti = hsHeader.querySelector('.section-title');
    const le = hsHeader.querySelector('.section-lead');
    if (k) k.textContent = t('site.hs.kicker');
    if (ti) ti.textContent = t('site.hs.title');
    if (le) le.textContent = t('site.hs.lead');
  }
  const hsInput = document.getElementById('hs-search-input') as HTMLInputElement | null;
  if (hsInput) hsInput.placeholder = t('site.hs.searchPlaceholder');
  const hsSubmit = document.querySelector('#hs-search-form button[type="submit"]');
  if (hsSubmit) hsSubmit.textContent = t('site.hs.inspectBtn');
  setLabelPreservingSvg(document.getElementById('hs-refresh-btn'), t('site.hs.refresh'));

  const hsThs = document.querySelectorAll('#highscores thead th');
  if (hsThs[0]) hsThs[0].textContent = t('site.hs.colRank');
  if (hsThs[1]) hsThs[1].textContent = t('site.hs.colPlayer');
  if (hsThs[2]) hsThs[2].textContent = t('site.hs.colCombat');

  // 7. Grand Exchange Market Chrome
  const geHeader = document.querySelector('#market .section-header');
  if (geHeader) {
    const k = geHeader.querySelector('.section-kicker');
    const ti = geHeader.querySelector('.section-title');
    const le = geHeader.querySelector('.section-lead');
    if (k) k.textContent = t('site.ge.kicker');
    if (ti) ti.textContent = t('site.ge.title');
    if (le) le.textContent = t('site.ge.lead');
  }
  const geSummarySpans = document.querySelectorAll('.ge-summary-metrics > span');
  setMetricSuffix(geSummarySpans[0] ?? null, t('site.ge.tradeableItems'));
  setMetricSuffix(geSummarySpans[1] ?? null, t('site.ge.activeOffers'));
  setLabelPreservingSvg(document.getElementById('ge-refresh-btn'), t('site.ge.refreshPrices'));

  const geInput = document.getElementById('ge-search-input') as HTMLInputElement | null;
  if (geInput) geInput.placeholder = t('site.ge.searchPlaceholder');
  const geActiveLabel = document.querySelector('.portal-checkbox > span');
  if (geActiveLabel) geActiveLabel.textContent = t('site.ge.activeOnly');

  const geSort = document.getElementById('ge-sort-select') as HTMLSelectElement | null;
  if (geSort) {
    const optMap: Record<string, string> = {
      offers: t('site.ge.sortOffers'),
      'price-desc': t('site.ge.sortPriceDesc'),
      'price-asc': t('site.ge.sortPriceAsc'),
      volume: t('site.ge.sortVolume'),
      name: t('site.ge.sortName'),
    };
    Array.from(geSort.options).forEach((opt) => {
      if (optMap[opt.value]) opt.textContent = optMap[opt.value];
    });
  }

  const geThs = document.querySelectorAll('#market thead th');
  const geColKeys = [
    'site.ge.colItem',
    'site.ge.colGuide',
    'site.ge.colBidAsk',
    'site.ge.colOffers',
    'site.ge.colVolume',
  ] as const;
  geThs.forEach((th, i) => {
    const key = geColKeys[i];
    if (key) th.textContent = t(key);
  });
  const geTradesH3 = document.querySelector('.ge-trades-header h3');
  if (geTradesH3) geTradesH3.textContent = t('site.ge.recentTrades');

  // 8. Wiki & Self-Host Split Panels (#world)
  const worldPanels = document.querySelectorAll('#world .stone-panel');
  const wikiPanel = worldPanels[0];
  if (wikiPanel) {
    const k = wikiPanel.querySelector('.section-kicker');
    const h3 = wikiPanel.querySelector('h3');
    const p = wikiPanel.querySelector('p');
    const lis = wikiPanel.querySelectorAll('.checklist li > span');
    const btn = wikiPanel.querySelector('.panel-actions a');
    if (k) k.textContent = t('site.world.wikiKicker');
    if (h3) h3.textContent = t('site.world.wikiTitle');
    if (p) p.textContent = t('site.world.wikiDesc');
    if (lis[0]) lis[0].textContent = t('site.world.wikiB1');
    if (lis[1]) lis[1].textContent = t('site.world.wikiB2');
    if (lis[2]) lis[2].textContent = t('site.world.wikiB3');
    setLabelPreservingSvg(btn, t('site.world.wikiBtn'));
  }
  const hostPanel = worldPanels[1];
  if (hostPanel) {
    const k = hostPanel.querySelector('.section-kicker');
    const h3 = hostPanel.querySelector('h3');
    const p = hostPanel.querySelector('p');
    const lis = hostPanel.querySelectorAll('.checklist li > span');
    const btns = hostPanel.querySelectorAll('.panel-actions a');
    if (k) k.textContent = t('site.world.hostKicker');
    if (h3) h3.textContent = t('site.world.hostTitle');
    if (p) p.textContent = t('site.world.hostDesc');
    if (lis[0]) lis[0].textContent = t('site.world.hostB1');
    if (lis[1]) lis[1].textContent = t('site.world.hostB2');
    if (lis[2]) lis[2].textContent = t('site.world.hostB3');
    setLabelPreservingSvg(btns[0] ?? null, t('site.world.hostGithub'));
    if (btns[1]) btns[1].textContent = t('site.world.hostEnter');
  }

  // 9. License & Fair-Play Section (#license)
  const licHeader = document.querySelector('#license .section-header');
  if (licHeader) {
    const k = licHeader.querySelector('.section-kicker');
    const ti = licHeader.querySelector('.section-title');
    const le = licHeader.querySelector('.section-lead');
    if (k) k.textContent = t('site.license.kicker');
    if (ti) ti.textContent = t('site.license.title');
    if (le) le.textContent = t('site.license.lead');
  }
  const licPanels = document.querySelectorAll('#license .stone-panel');
  const ccPanel = licPanels[0];
  if (ccPanel) {
    const h3 = ccPanel.querySelector('h3');
    if (h3) h3.textContent = t('site.license.ccTitle');
  }
  document.querySelectorAll<HTMLElement>('[data-i18n]').forEach((el) => {
    const key = el.dataset.i18n;
    if (key) el.textContent = t(key);
  });
  if (ccPanel) {
    const pillars = ccPanel.querySelectorAll('.license-pillar');
    const pillarPairs = [
      ['site.license.p1Title', 'site.license.p1Body'],
      ['site.license.p2Title', 'site.license.p2Body'],
      ['site.license.p3Title', 'site.license.p3Body'],
      ['site.license.p4Title', 'site.license.p4Body'],
    ] as const;
    pillars.forEach((pil, i) => {
      const pair = pillarPairs[i];
      if (!pair) return;
      const h4 = pil.querySelector('h4');
      const p = pil.querySelector('p');
      if (h4) h4.textContent = t(pair[0]);
      if (p) p.textContent = t(pair[1]);
    });
    const acts = ccPanel.querySelectorAll('.panel-actions a');
    if (acts[0]) acts[0].textContent = t('site.license.readGithub');
    if (acts[1]) acts[1].textContent = t('site.license.legalDeed');
  }
  const rulesPanel = licPanels[1];
  if (rulesPanel) {
    const k = rulesPanel.querySelector('.section-kicker');
    const h3 = rulesPanel.querySelector('h3');
    const lead = rulesPanel.querySelector('p');
    if (k) k.textContent = t('site.license.rulesKicker');
    if (h3) h3.textContent = t('site.license.rulesTitle');
    if (lead) lead.textContent = t('site.license.rulesLead');
    const rules = rulesPanel.querySelectorAll('.rules-list li > div');
    const rulePairs = [
      ['site.license.r1Title', 'site.license.r1Body'],
      ['site.license.r2Title', 'site.license.r2Body'],
      ['site.license.r3Title', 'site.license.r3Body'],
      ['site.license.r4Title', 'site.license.r4Body'],
    ] as const;
    rules.forEach((div, i) => {
      const pair = rulePairs[i];
      if (!pair) return;
      div.textContent = '';
      const strong = document.createElement('strong');
      strong.textContent = t(pair[0]);
      div.appendChild(strong);
      div.appendChild(document.createTextNode(t(pair[1])));
    });
  }

  // 10. Final CTA Banner
  const ctaBanner = document.querySelector('.cta-banner');
  if (ctaBanner) {
    const h2 = ctaBanner.querySelector('h2');
    const p = ctaBanner.querySelector('p');
    const btns = ctaBanner.querySelectorAll('.hero-cta-row a');
    if (h2) h2.textContent = t('site.cta.title');
    if (p) p.textContent = t('site.cta.desc');
    setLabelPreservingSvg(btns[0] ?? null, t('site.cta.play'));
    if (btns[1]) btns[1].textContent = t('site.cta.wiki');
  }

  // 11. Footer
  const footerAbout = document.querySelector('.footer-about p');
  if (footerAbout) footerAbout.textContent = t('site.footer.about');
  const footerCols = document.querySelectorAll('.footer-col');
  if (footerCols[0]) {
    const h4 = footerCols[0].querySelector('h4');
    if (h4) h4.textContent = t('site.footer.gameGuides');
    const links = footerCols[0].querySelectorAll('a');
    if (links[0]) links[0].textContent = t('site.footer.playClient');
    if (links[1]) links[1].textContent = t('site.drawer.highscores');
    if (links[2]) links[2].textContent = t('site.drawer.market');
    if (links[3]) links[3].textContent = t('site.footer.officialWiki');
    if (links[4]) links[4].textContent = t('site.footer.videoShots');
  }
  if (footerCols[1]) {
    const h4 = footerCols[1].querySelector('h4');
    if (h4) h4.textContent = t('site.footer.project');
    const links = footerCols[1].querySelectorAll('a');
    if (links[1]) links[1].textContent = t('site.drawer.license');
  }
}

async function fetchLiveStats(): Promise<void> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch('/api/stats', {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });
    if (!res.ok) return;

    const data = (await res.json()) as PublicStatsResponse;
    const online = typeof data.onlinePlayers === 'number'
      ? data.onlinePlayers
      : typeof data.onlineCount === 'number'
        ? data.onlineCount
        : null;

    if (online !== null) {
      setStatElements('onlinePlayers', formatNumber(online));
    }
    if (typeof data.totalAccounts === 'number') {
      setStatElements('totalAccounts', formatNumber(data.totalAccounts));
    }
    const npcs = typeof data.npcs === 'number' ? data.npcs : data.npcCount;
    if (typeof npcs === 'number') {
      setStatElements('npcs', formatNumber(npcs));
    }
    if (typeof data.quests === 'number') {
      setStatElements('quests', formatNumber(data.quests));
    }
    if (typeof data.skills === 'number') {
      setStatElements('skills', formatNumber(data.skills));
    }
    if (typeof data.dungeons === 'number') {
      setStatElements('dungeons', formatNumber(data.dungeons));
    }
    if (typeof data.items === 'number') {
      setStatElements('items', formatNumber(data.items));
    }
    if (typeof data.uptimeSec === 'number') {
      setStatElements('uptime', formatUptime(data.uptimeSec));
    }

    realmOnlineReceived = true;
    const statusLabel = document.getElementById('live-status-label');
    if (statusLabel) {
      statusLabel.textContent = t('site.hero.realmOnline');
    }
  } catch {
    // Graceful fallback: static default realm counts remain visible.
  } finally {
    window.clearTimeout(timer);
  }
}

function initHeaderAndMobileNav(): void {
  const header = document.getElementById('site-header');
  const toggleBtn = document.getElementById('mobile-menu-toggle');
  const drawer = document.getElementById('mobile-drawer');

  const syncHeaderScroll = (): void => {
    if (!header) return;
    header.classList.toggle('is-scrolled', window.scrollY > 24);
  };
  syncHeaderScroll();
  window.addEventListener('scroll', syncHeaderScroll, { passive: true });

  if (!toggleBtn || !drawer) return;

  const setOpen = (open: boolean): void => {
    drawer.classList.toggle('is-open', open);
    drawer.setAttribute('aria-hidden', open ? 'false' : 'true');
    toggleBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    toggleBtn.setAttribute('aria-label', open ? 'Close navigation menu' : 'Open navigation menu');
  };

  toggleBtn.addEventListener('click', () => {
    const isOpen = drawer.classList.contains('is-open');
    setOpen(!isOpen);
  });

  drawer.querySelectorAll<HTMLAnchorElement>('a').forEach((link) => {
    link.addEventListener('click', () => setOpen(false));
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && drawer.classList.contains('is-open')) {
      setOpen(false);
    }
  });

  window.addEventListener('resize', () => {
    if (window.innerWidth > 820 && drawer.classList.contains('is-open')) {
      setOpen(false);
    }
  });
}

function initHeroBackdropVideo(): void {
  const heroVideo = document.getElementById('hero-bg-video') as HTMLVideoElement | null;
  const toggleBtn = document.getElementById('hero-bg-toggle') as HTMLButtonElement | null;
  const toggleLabel = document.getElementById('hero-bg-toggle-label');
  const showcaseVideo = document.getElementById('showcase-video') as HTMLVideoElement | null;

  if (!heroVideo || !toggleBtn) return;

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const saveData =
    typeof navigator !== 'undefined' &&
    'connection' in navigator &&
    Boolean((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData);

  if (reducedMotion || saveData || window.innerWidth < 768) {
    toggleBtn.classList.add('is-hidden');
    return;
  }

  let userPaused = false;
  let videoAvailable = true;

  const updateToggleLabel = (): void => {
    if (!toggleLabel) return;
    toggleLabel.textContent = heroVideo.paused
      ? t('site.hero.playBackdrop')
      : t('site.hero.pauseBackdrop');
    toggleBtn.setAttribute('aria-pressed', heroVideo.paused ? 'true' : 'false');
  };

  heroVideo.addEventListener('playing', () => {
    heroVideo.classList.add('is-playing');
    toggleBtn.classList.remove('is-hidden');
    updateToggleLabel();
  });

  heroVideo.addEventListener('pause', () => {
    updateToggleLabel();
  });

  heroVideo.addEventListener('error', () => {
    videoAvailable = false;
    heroVideo.classList.remove('is-playing');
    toggleBtn.classList.add('is-hidden');
  });

  toggleBtn.addEventListener('click', () => {
    if (!videoAvailable) return;
    if (heroVideo.paused) {
      userPaused = false;
      void heroVideo.play().catch(() => {});
    } else {
      userPaused = true;
      heroVideo.pause();
    }
  });

  if (showcaseVideo) {
    showcaseVideo.addEventListener('play', () => {
      if (!heroVideo.paused) heroVideo.pause();
    });
  }

  const heroEl = document.getElementById('hero');
  if (heroEl && 'IntersectionObserver' in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry || !videoAvailable || userPaused) return;
        if (entry.isIntersecting) {
          void heroVideo.play().catch(() => {});
        } else if (!heroVideo.paused) {
          heroVideo.pause();
        }
      },
      { threshold: 0.1 }
    );
    observer.observe(heroEl);
  }

  heroVideo.muted = true;
  heroVideo.playsInline = true;
  void heroVideo.play().catch(() => {
    toggleBtn.classList.add('is-hidden');
  });
}

function initHeroEmbers(): void {
  const canvas = document.getElementById('hero-embers') as HTMLCanvasElement | null;
  const heroEl = document.getElementById('hero');
  if (!canvas || !heroEl) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  interface Ember {
    x: number;
    y: number;
    r: number;
    vy: number;
    vx: number;
    alpha: number;
    phase: number;
  }

  let width = 0;
  let height = 0;
  let rafId = 0;
  let active = true;

  const embers: Ember[] = [];
  const EMBER_COUNT = 28;

  const resize = (): void => {
    const rect = heroEl.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = Math.max(320, Math.floor(rect.width));
    height = Math.max(320, Math.floor(rect.height));
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  const resetEmber = (e: Ember, randomY: boolean): void => {
    e.x = Math.random() * width;
    e.y = randomY ? Math.random() * height : height + 10 + Math.random() * 40;
    e.r = 1.1 + Math.random() * 2.1;
    e.vy = 0.22 + Math.random() * 0.45;
    e.vx = (Math.random() - 0.5) * 0.24;
    e.alpha = 0.18 + Math.random() * 0.5;
    e.phase = Math.random() * Math.PI * 2;
  };

  resize();
  for (let i = 0; i < EMBER_COUNT; i++) {
    const ember: Ember = { x: 0, y: 0, r: 1, vy: 0.3, vx: 0, alpha: 0.3, phase: 0 };
    resetEmber(ember, true);
    embers.push(ember);
  }

  let tick = 0;
  const render = (): void => {
    if (!active) return;
    tick += 0.018;
    ctx.clearRect(0, 0, width, height);

    for (const e of embers) {
      e.y -= e.vy;
      e.x += e.vx + Math.sin(tick + e.phase) * 0.16;
      if (e.y < -12 || e.x < -12 || e.x > width + 12) {
        resetEmber(e, false);
      }

      const flicker = 0.72 + 0.28 * Math.sin(tick * 2.2 + e.phase);
      const grad = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, e.r * 3.4);
      grad.addColorStop(0, `rgba(255, 228, 152, ${(e.alpha * flicker).toFixed(3)})`);
      grad.addColorStop(0.45, `rgba(218, 158, 56, ${(e.alpha * 0.45 * flicker).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(218, 158, 56, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r * 3.4, 0, Math.PI * 2);
      ctx.fill();
    }

    rafId = window.requestAnimationFrame(render);
  };

  window.addEventListener('resize', resize, { passive: true });

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = Boolean(entries[0]?.isIntersecting);
        if (visible && !active) {
          active = true;
          rafId = window.requestAnimationFrame(render);
        } else if (!visible && active) {
          active = false;
          window.cancelAnimationFrame(rafId);
        }
      },
      { threshold: 0.05 }
    );
    observer.observe(heroEl);
  }

  rafId = window.requestAnimationFrame(render);
}

function initScrollReveal(): void {
  const nodes = Array.from(document.querySelectorAll<HTMLElement>('.reveal'));
  if (!nodes.length) return;

  if (
    window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
    !('IntersectionObserver' in window)
  ) {
    nodes.forEach((n) => n.classList.add('is-visible'));
    return;
  }

  const revealVisibleNow = (): void => {
    const vh = window.innerHeight || document.documentElement.clientHeight;
    for (const n of nodes) {
      if (n.classList.contains('is-visible')) continue;
      const rect = n.getBoundingClientRect();
      if (rect.top < vh + 40 && rect.bottom > -40) {
        n.classList.add('is-visible');
      }
    }
  };

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting || entry.intersectionRatio > 0) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      }
    },
    { threshold: 0.01, rootMargin: '0px' }
  );

  nodes.forEach((n) => observer.observe(n));
  revealVisibleNow();
  window.addEventListener('hashchange', () => {
    window.requestAnimationFrame(revealVisibleNow);
  });
  window.addEventListener('scroll', revealVisibleNow, { passive: true });
}

function initLightbox(): void {
  const modal = document.getElementById('lightbox');
  const img = document.getElementById('lightbox-img') as HTMLImageElement | null;
  const title = document.getElementById('lightbox-title');
  const region = document.getElementById('lightbox-region');
  const desc = document.getElementById('lightbox-desc');
  const counter = document.getElementById('lightbox-counter');
  const closeBtn = document.getElementById('lightbox-close');
  const prevBtn = document.getElementById('lightbox-prev');
  const nextBtn = document.getElementById('lightbox-next');

  if (!modal || !img || !title || !region || !desc || !counter) return;

  let currentIndex = 0;
  let lastFocused: HTMLElement | null = null;
  let touchStartX = 0;

  const preloadNeighbor = (idx: number): void => {
    const shots = getGalleryScreenshots(getLang());
    const item = shots[(idx + shots.length) % shots.length];
    if (!item) return;
    const pre = new Image();
    pre.src = item.src;
  };

  const renderSlide = (index: number): void => {
    const shots = getGalleryScreenshots(getLang());
    const total = shots.length;
    currentIndex = ((index % total) + total) % total;
    const shot = shots[currentIndex];
    if (!shot) return;

    img.src = shot.src;
    img.alt = `${shot.title} — ${shot.caption}`;
    title.textContent = shot.title;
    region.textContent = shot.region;
    desc.textContent = shot.caption;
    counter.textContent = `${currentIndex + 1} / ${total}`;

    preloadNeighbor(currentIndex + 1);
    preloadNeighbor(currentIndex - 1);
  };

  const openLightbox = (index: number, triggerEl: HTMLElement | null): void => {
    lastFocused = triggerEl;
    renderSlide(index);
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    closeBtn?.focus();
  };

  const closeLightbox = (): void => {
    if (!modal.classList.contains('is-open')) return;
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    lastFocused?.focus();
  };

  document.querySelectorAll<HTMLElement>('[data-gallery-index]').forEach((card) => {
    card.addEventListener('click', () => {
      const idx = Number(card.dataset.galleryIndex ?? 0);
      openLightbox(Number.isFinite(idx) ? idx : 0, card);
    });
  });

  closeBtn?.addEventListener('click', closeLightbox);
  prevBtn?.addEventListener('click', () => renderSlide(currentIndex - 1));
  nextBtn?.addEventListener('click', () => renderSlide(currentIndex + 1));

  modal.addEventListener('click', (e) => {
    if (e.target === modal) {
      closeLightbox();
    }
  });

  modal.addEventListener(
    'touchstart',
    (e) => {
      touchStartX = e.changedTouches[0]?.clientX ?? 0;
    },
    { passive: true }
  );

  modal.addEventListener(
    'touchend',
    (e) => {
      const endX = e.changedTouches[0]?.clientX ?? 0;
      const dx = endX - touchStartX;
      if (Math.abs(dx) > 48) {
        renderSlide(dx < 0 ? currentIndex + 1 : currentIndex - 1);
      }
    },
    { passive: true }
  );

  window.addEventListener('keydown', (e) => {
    if (!modal.classList.contains('is-open')) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      closeLightbox();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      renderSlide(currentIndex - 1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      renderSlide(currentIndex + 1);
    }
  });

  onLangChange(() => {
    if (modal.classList.contains('is-open')) {
      renderSlide(currentIndex);
    }
  });
}

function bootstrap(): void {
  if (handleResetTokenRedirect()) return;

  initLanguageSwitchers();
  initHeaderAndMobileNav();
  initHeroBackdropVideo();
  initHeroEmbers();
  initScrollReveal();
  initLightbox();
  initLivePortals();

  applySiteTranslations();
  onLangChange(() => {
    applySiteTranslations();
  });

  if (window.location.hash.length > 1) {
    const target = document.getElementById(window.location.hash.slice(1));
    if (target) {
      target.scrollIntoView({ behavior: 'instant' as ScrollBehavior });
    }
  }

  void fetchLiveStats();
  window.setInterval(() => {
    if (document.visibilityState === 'visible') {
      void fetchLiveStats();
    }
  }, 30_000);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
} else {
  bootstrap();
}
