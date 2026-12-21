// Open OldRune — Reactive Client i18n Store (`EN | PT-BR | ES`)
// Persisted in localStorage (`oldrune_lang_v1`) with navigator.language auto-detection on first visit.
// Shared across Portal (`/`), 3D Game Client (`/play`), and Official Wiki (`/wiki`).

import {
  SUPPORTED_LANGS,
  getLangMeta,
  normalizeLang,
  translate,
  translateActionVerb,
  translateClue,
  translateMenuOption,
  translateQuest,
  translateSkillName,
  translateSystemMessage,
  translateTutorialStep,
  type LangMeta,
  type LocalizedQuest,
  type LocalizedTutorialStep,
  type SupportedLang,
  type TranslationKey,
} from '../../../shared/i18n.js';
import type { QuestId } from '../../../shared/quests.js';
import type { SkillId } from '../../../shared/skills.js';

export {
  SUPPORTED_LANGS,
  getLangMeta,
  normalizeLang,
  type LangMeta,
  type LocalizedQuest,
  type LocalizedTutorialStep,
  type SupportedLang,
  type TranslationKey,
};

const STORAGE_KEY = 'oldrune_lang_v1';

type LangListener = (lang: SupportedLang) => void;
const listeners = new Set<LangListener>();

function detectInitialLang(): SupportedLang {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === 'en' || saved === 'pt-BR' || saved === 'es') {
        return saved;
      }
      if (saved) {
        return normalizeLang(saved);
      }
    }
  } catch {
    // Storage unavailable (private browsing / sandbox)
  }

  try {
    if (typeof navigator !== 'undefined') {
      const langs = Array.isArray(navigator.languages) && navigator.languages.length > 0
        ? navigator.languages
        : [navigator.language];
      for (const candidate of langs) {
        const norm = normalizeLang(candidate);
        if (norm !== 'en') return norm;
        if (candidate && candidate.toLowerCase().startsWith('en')) return 'en';
      }
    }
  } catch {
    // Fallback to English
  }

  return 'en';
}

let currentLang: SupportedLang = detectInitialLang();

function syncDocumentLang(lang: SupportedLang): void {
  try {
    if (typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.lang = getLangMeta(lang).htmlLang;
    }
  } catch {
    // Non-DOM environment
  }
}

syncDocumentLang(currentLang);

// Keep multiple tabs (e.g. `/` Portal + `/wiki` + `/play`) seamlessly synchronized!
try {
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', (ev: StorageEvent) => {
      if (ev.key !== STORAGE_KEY || !ev.newValue) return;
      const next = normalizeLang(ev.newValue);
      if (next !== currentLang) {
        currentLang = next;
        syncDocumentLang(currentLang);
        for (const fn of listeners) {
          try {
            fn(currentLang);
          } catch {
            // Isolate listener errors
          }
        }
      }
    });
  }
} catch {
  // Non-browser environment
}

export function getLang(): SupportedLang {
  return currentLang;
}

export function setLang(lang: SupportedLang | string): void {
  const next = normalizeLang(lang);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(STORAGE_KEY, next);
    }
  } catch {
    // Ignore storage quota / privacy errors
  }

  if (next === currentLang) {
    syncDocumentLang(currentLang);
    return;
  }

  currentLang = next;
  syncDocumentLang(currentLang);

  for (const fn of listeners) {
    try {
      fn(currentLang);
    } catch {
      // Isolate listener errors
    }
  }
}

export function onLangChange(fn: LangListener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function t(
  key: TranslationKey | (string & {}),
  params?: Record<string, string | number>
): string {
  return translate(currentLang, key, params);
}

export function tSkill(skillId: SkillId | string): string {
  return translateSkillName(currentLang, skillId);
}

export function tAction(action: string): string {
  return translateActionVerb(currentLang, action);
}

export function tMenuOption(action: string, target?: string): string {
  return translateMenuOption(currentLang, action, target);
}

export function tQuest(questId: QuestId | string): LocalizedQuest | null {
  return translateQuest(currentLang, questId);
}

export function tClue(clueId: string): string {
  return translateClue(currentLang, clueId);
}

export function tTutorial(step: number): LocalizedTutorialStep | null {
  return translateTutorialStep(currentLang, step);
}

export function tSystem(msg: string): string {
  return translateSystemMessage(currentLang, msg);
}

export function formatNumber(n: number): string {
  return new Intl.NumberFormat(getLangMeta(currentLang).locale).format(n);
}
