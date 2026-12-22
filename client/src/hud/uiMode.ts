// Shared Desktop / Mobile UI Mode & Mobile Quick-Toggle State for Open OldRune

export type UiMode = 'desktop' | 'mobile';

export const UI_MODE_STORAGE_KEY = 'gielinor_ui_mode';

export interface MobileQuickToggles {
  tapToDrop: boolean;
  singleTapMenu: boolean;
}

type UiModeListener = (mode: UiMode) => void;
type MobileTogglesListener = (toggles: MobileQuickToggles) => void;

const modeListeners = new Set<UiModeListener>();
const toggleListeners = new Set<MobileTogglesListener>();

let initialized = false;
let currentMode: UiMode = 'desktop';
let tapToDropEnabled = false;
let singleTapMenuEnabled = false;

export function isAutoDetectedMobile(): boolean {
  if (typeof window === 'undefined') return false;
  const minSide = Math.min(window.innerWidth, window.innerHeight);
  const coarse =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const hasTouch =
    coarse || (typeof navigator !== 'undefined' && (navigator.maxTouchPoints ?? 0) > 0);
  const mobileUa =
    typeof navigator !== 'undefined' &&
    /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
  // Classic OSRS 765x503 non-touch desktop windows stay in Desktop mode;
  // only real touch devices (<= 900 short edge), mobile UAs, or narrow phone widths (< 700px) auto-switch to Mobile.
  return (hasTouch && minSide <= 900) || mobileUa || window.innerWidth < 700;
}

export function getPersistedUiMode(): UiMode | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const val = window.localStorage.getItem(UI_MODE_STORAGE_KEY);
    if (val === 'desktop' || val === 'mobile') return val;
    return null;
  } catch {
    return null;
  }
}

export function detectDefaultUiMode(): UiMode {
  const saved = getPersistedUiMode();
  if (saved) return saved;
  return isAutoDetectedMobile() ? 'mobile' : 'desktop';
}

function applyBodyClasses(): void {
  if (typeof document === 'undefined' || !document.body) return;
  const isMob = currentMode === 'mobile';
  document.body.classList.toggle('osrs-mobile-mode', isMob);
  document.body.dataset.uiMode = currentMode;
  document.body.classList.toggle('osrs-mobile-tap-to-drop', isMob && tapToDropEnabled);
  document.body.classList.toggle('osrs-mobile-single-tap-menu', isMob && singleTapMenuEnabled);
}

function ensureInitialized(): void {
  if (initialized) return;
  initialized = true;
  currentMode = detectDefaultUiMode();
  applyBodyClasses();
}

export function getUiMode(): UiMode {
  ensureInitialized();
  return currentMode;
}

export function isMobileMode(): boolean {
  return getUiMode() === 'mobile';
}

export function setUiMode(mode: UiMode, persist = true): UiMode {
  ensureInitialized();
  const changed = currentMode !== mode;
  currentMode = mode;
  applyBodyClasses();
  if (persist) {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(UI_MODE_STORAGE_KEY, mode);
      }
    } catch {
      // ignore storage errors
    }
  }
  if (changed) {
    for (const cb of modeListeners) {
      try {
        cb(currentMode);
      } catch {
        // isolate listener errors
      }
    }
  }
  return currentMode;
}

export function onUiModeChange(cb: UiModeListener): () => void {
  ensureInitialized();
  modeListeners.add(cb);
  return () => {
    modeListeners.delete(cb);
  };
}

export function isTapToDropEnabled(): boolean {
  ensureInitialized();
  return currentMode === 'mobile' && tapToDropEnabled;
}

export function setTapToDropEnabled(enabled: boolean): void {
  ensureInitialized();
  const next = !!enabled;
  if (tapToDropEnabled === next) return;
  tapToDropEnabled = next;
  applyBodyClasses();
  const snap: MobileQuickToggles = {
    tapToDrop: tapToDropEnabled,
    singleTapMenu: singleTapMenuEnabled,
  };
  for (const cb of toggleListeners) {
    try {
      cb(snap);
    } catch {
      // isolate listener errors
    }
  }
}

export function isSingleTapMenuEnabled(): boolean {
  ensureInitialized();
  return currentMode === 'mobile' && singleTapMenuEnabled;
}

export function setSingleTapMenuEnabled(enabled: boolean): void {
  ensureInitialized();
  const next = !!enabled;
  if (singleTapMenuEnabled === next) return;
  singleTapMenuEnabled = next;
  applyBodyClasses();
  const snap: MobileQuickToggles = {
    tapToDrop: tapToDropEnabled,
    singleTapMenu: singleTapMenuEnabled,
  };
  for (const cb of toggleListeners) {
    try {
      cb(snap);
    } catch {
      // isolate listener errors
    }
  }
}

export function onMobileTogglesChange(cb: MobileTogglesListener): () => void {
  ensureInitialized();
  toggleListeners.add(cb);
  return () => {
    toggleListeners.delete(cb);
  };
}

let activeLongPressCancel: (() => void) | null = null;
let globalLongPressBlurWired = false;

function ensureGlobalLongPressGuard(): void {
  if (globalLongPressBlurWired || typeof window === 'undefined') return;
  globalLongPressBlurWired = true;
  const cancelAny = () => {
    activeLongPressCancel?.();
  };
  window.addEventListener('blur', cancelAny);
  document.addEventListener('visibilitychange', cancelAny);
}

/**
 * Attach authentic OSRS Mobile touch long-press (420ms stationary < 12px) to an element.
 * Only activates for touch pointers; mouse/pen interactions remain 100% untouched.
 * Uses a single global blur/visibility guard (zero per-slot window listener leaks!).
 * Returns a checker `wasJustLongPressed()` to suppress the follow-up click event cleanly.
 */
export function attachTouchLongPress(
  el: HTMLElement,
  onLongPress: (clientX: number, clientY: number) => void,
  durationMs = 420
): { wasJustLongPressed: () => boolean } {
  ensureGlobalLongPressGuard();
  let timer: number | null = null;
  let activePointerId: number | null = null;
  let startX = 0;
  let startY = 0;
  let longPressedAt = 0;

  const cancel = () => {
    if (timer !== null) {
      window.clearTimeout(timer);
      timer = null;
    }
    activePointerId = null;
    if (activeLongPressCancel === cancel) {
      activeLongPressCancel = null;
    }
  };

  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return;
    activeLongPressCancel?.();
    cancel();
    activeLongPressCancel = cancel;
    activePointerId = e.pointerId;
    startX = e.clientX;
    startY = e.clientY;
    timer = window.setTimeout(() => {
      timer = null;
      if (activePointerId === null) return;
      longPressedAt = performance.now();
      activePointerId = null;
      if (activeLongPressCancel === cancel) activeLongPressCancel = null;
      onLongPress(startX, startY);
    }, durationMs);
  });

  el.addEventListener('pointermove', (e) => {
    if (e.pointerId !== activePointerId) return;
    if (Math.hypot(e.clientX - startX, e.clientY - startY) >= 12) {
      cancel();
    }
  });

  el.addEventListener('pointerup', (e) => {
    if (e.pointerId === activePointerId) cancel();
  });

  el.addEventListener('pointercancel', (e) => {
    if (e.pointerId === activePointerId) cancel();
  });

  return {
    wasJustLongPressed: () => performance.now() - longPressedAt < 500,
  };
}

