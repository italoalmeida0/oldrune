import './site.css';
import { GALLERY_SCREENSHOTS } from './media';
import { initLivePortals } from './portal';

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

const numberFmt = new Intl.NumberFormat('en-US');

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
      setStatElements('onlinePlayers', numberFmt.format(online));
    }
    if (typeof data.totalAccounts === 'number') {
      setStatElements('totalAccounts', numberFmt.format(data.totalAccounts));
    }
    const npcs = typeof data.npcs === 'number' ? data.npcs : data.npcCount;
    if (typeof npcs === 'number') {
      setStatElements('npcs', numberFmt.format(npcs));
    }
    if (typeof data.quests === 'number') {
      setStatElements('quests', numberFmt.format(data.quests));
    }
    if (typeof data.skills === 'number') {
      setStatElements('skills', numberFmt.format(data.skills));
    }
    if (typeof data.dungeons === 'number') {
      setStatElements('dungeons', numberFmt.format(data.dungeons));
    }
    if (typeof data.items === 'number') {
      setStatElements('items', numberFmt.format(data.items));
    }
    if (typeof data.uptimeSec === 'number') {
      setStatElements('uptime', formatUptime(data.uptimeSec));
    }

    const statusLabel = document.getElementById('live-status-label');
    if (statusLabel) {
      statusLabel.textContent = 'Realm Online';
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
    toggleLabel.textContent = heroVideo.paused ? 'Play Backdrop' : 'Pause Backdrop';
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

  // Pause hero video while main showcase video plays
  if (showcaseVideo) {
    showcaseVideo.addEventListener('play', () => {
      if (!heroVideo.paused) heroVideo.pause();
    });
  }

  // Pause hero video when scrolled out of view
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

  // Kick off ambient muted playback once DOM is settled
  heroVideo.muted = true;
  heroVideo.playsInline = true;
  void heroVideo.play().catch(() => {
    // Autoplay blocked by browser policy — poster image remains crisp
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
    const item = GALLERY_SCREENSHOTS[(idx + GALLERY_SCREENSHOTS.length) % GALLERY_SCREENSHOTS.length];
    if (!item) return;
    const pre = new Image();
    pre.src = item.src;
  };

  const renderSlide = (index: number): void => {
    const total = GALLERY_SCREENSHOTS.length;
    currentIndex = ((index % total) + total) % total;
    const shot = GALLERY_SCREENSHOTS[currentIndex];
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
}

function bootstrap(): void {
  if (handleResetTokenRedirect()) return;

  initHeaderAndMobileNav();
  initHeroBackdropVideo();
  initHeroEmbers();
  initScrollReveal();
  initLightbox();
  initLivePortals();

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
