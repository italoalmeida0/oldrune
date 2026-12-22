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
import {
  EXACT_MAP as TUTORIAL_CORE_EXACT,
  PATTERN_RULES as TUTORIAL_CORE_PATTERNS,
  type ExactTranslationMap,
  type PatternTranslationRule,
} from './tutorialAndCoreDialogues.js';
import {
  EXACT_MAP as QUEST_PART1_EXACT,
  PATTERN_RULES as QUEST_PART1_PATTERNS,
} from './questDialoguesPart1.js';
import {
  EXACT_MAP as QUEST_PART2_EXACT,
  PATTERN_RULES as QUEST_PART2_PATTERNS,
} from './questDialoguesPart2.js';
import {
  EXACT_MAP as GAMEPLAY_EXACT,
  PATTERN_RULES as GAMEPLAY_PATTERNS,
  translateExamineText,
} from './gameplayMessages.js';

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

type NonEnLang = 'pt-BR' | 'es';

const EXTRA_CLIENT_EXACT_MAP: ExactTranslationMap = {
  'Choose an option': {
    'pt-BR': 'Escolha uma opção',
    es: 'Elige una opción',
  },
  'Choose an option:': {
    'pt-BR': 'Escolha uma opção:',
    es: 'Elige una opción:',
  },
  'Choose a destination': {
    'pt-BR': 'Escolha um destino',
    es: 'Elige un destino',
  },
  'Select a destination': {
    'pt-BR': 'Selecione um destino',
    es: 'Selecciona un destino',
  },
  '[Server Event] All active bonus events have ended.': {
    'pt-BR': '[Evento do Servidor] Todos os eventos bônus ativos terminaram.',
    es: '[Evento del Servidor] Todos los eventos de bonificación activos han terminado.',
  },
};

const EXTRA_CLIENT_PATTERN_RULES: PatternTranslationRule[] = [
  {
    pattern: /^([\d.]+)x Global XP Event$/,
    'pt-BR': 'Evento Global de XP $1x',
    es: 'Evento Global de XP $1x',
  },
  {
    pattern: /^([\d.]+)x ([A-Za-z]+) XP Boost$/,
    'pt-BR': (_m, mult, sk) => `Bônus de ${mult}x XP em ${translateSkillName('pt-BR', sk.toLowerCase())}`,
    es: (_m, mult, sk) => `Bonificación de ${mult}x XP en ${translateSkillName('es', sk.toLowerCase())}`,
  },
  {
    pattern: /^([\d.]+)x Drop Rate Boost$/,
    'pt-BR': 'Bônus de $1x Taxa de Drop',
    es: 'Bonificación de $1x Tasa de Botín',
  },
  {
    pattern: /^([\d.]+)x Gold Drop Boost$/,
    'pt-BR': 'Bônus de $1x Ouro',
    es: 'Bonificación de $1x Oro',
  },
  {
    pattern: /^([\d.]+)x Bonus Event LIVE(?: for (\d+) minutes| \(until cancelled\))?!$/,
    'pt-BR': (_m, mult, mins) =>
      mins
        ? `Evento Bônus ${mult}x AO VIVO por ${mins} minutos!`
        : `Evento Bônus ${mult}x AO VIVO (até ser encerrado)!`,
    es: (_m, mult, mins) =>
      mins
        ? `¡Evento de Bonificación ${mult}x EN VIVO durante ${mins} minutos!`
        : `¡Evento de Bonificación ${mult}x EN VIVO (hasta cancelarse)!`,
  },
  {
    pattern: /^\[Server Event\] (.+?) \(([\d.]+)x\) is now LIVE(?: for (\d+) minutes| \(until cancelled\))?!$/,
    'pt-BR': (_m, label, mult, mins) => {
      const locLabel = resolveCoreTranslation('pt-BR', label);
      return mins
        ? `[Evento do Servidor] ${locLabel} (${mult}x) está AO VIVO por ${mins} minutos!`
        : `[Evento do Servidor] ${locLabel} (${mult}x) está AO VIVO (até ser encerrado)!`;
    },
    es: (_m, label, mult, mins) => {
      const locLabel = resolveCoreTranslation('es', label);
      return mins
        ? `[Evento del Servidor] ¡${locLabel} (${mult}x) ya está EN VIVO durante ${mins} minutos!`
        : `[Evento del Servidor] ¡${locLabel} (${mult}x) ya está EN VIVO (hasta cancelarse)!`;
    },
  },
  {
    pattern: /^A worn (.+)\.$/,
    'pt-BR': 'Um item equipado: $1.',
    es: 'Un objeto equipado: $1.',
  },
];

// Unified Wave 17 translation maps & rules (3,070+ exact entries + 330 pattern rules).
// Priority: Tutorial/Core & Quests win on shared dialogue idioms; specific Wave 17 rules run
// before legacy generic rules in shared/i18n.ts so zero English verbs leak through!
const COMBINED_EXACT_MAP: ExactTranslationMap = {
  ...GAMEPLAY_EXACT,
  ...QUEST_PART2_EXACT,
  ...QUEST_PART1_EXACT,
  ...TUTORIAL_CORE_EXACT,
  ...EXTRA_CLIENT_EXACT_MAP,
};

const COMBINED_PATTERN_RULES: readonly PatternTranslationRule[] = [
  ...EXTRA_CLIENT_PATTERN_RULES,
  ...TUTORIAL_CORE_PATTERNS,
  ...QUEST_PART1_PATTERNS,
  ...QUEST_PART2_PATTERNS,
  ...GAMEPLAY_PATTERNS,
];

const MAX_CACHE_ENTRIES = 4096;
const dialogueCache: Record<NonEnLang, Map<string, string>> = {
  'pt-BR': new Map(),
  es: new Map(),
};
const examineCache: Record<NonEnLang, Map<string, string>> = {
  'pt-BR': new Map(),
  es: new Map(),
};

const ALREADY_LOCALIZED_RE = /[áàâãéêíóôõúüçñÁÀÂÃÉÊÍÓÔÕÚÜÇÑ¡¿]/;
const NON_EXAMINE_LINE_RE =
  /^(?:\[|From\s|To\s|Price of\s|Pre[çc]o de\s|Precio de\s)|\u00b7|\b(?:GE|HA|LA|gp|HP|Lvl|Nv|Niv|XP)\b/;

function looksLikeEnglishExamine(trimmed: string): boolean {
  if (!trimmed) return false;
  const last = trimmed[trimmed.length - 1];
  if (last !== '.' && last !== '!') return false;
  if (ALREADY_LOCALIZED_RE.test(trimmed)) return false;
  if (NON_EXAMINE_LINE_RE.test(trimmed)) return false;
  return true;
}

function memoGet(cache: Map<string, string>, key: string): string | undefined {
  return cache.get(key);
}

function memoSet(cache: Map<string, string>, key: string, value: string): void {
  if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, value);
}

function preserveWhitespace(original: string, trimmed: string, translated: string): string {
  if (original === trimmed) return translated;
  const start = original.indexOf(trimmed);
  if (start < 0) return translated;
  const lead = original.slice(0, start);
  const trail = original.slice(start + trimmed.length);
  return `${lead}${translated}${trail}`;
}

function resolveCoreTranslation(lang: NonEnLang, trimmed: string): string {
  const exact = COMBINED_EXACT_MAP[trimmed];
  if (exact) return exact[lang];

  for (let i = 0; i < COMBINED_PATTERN_RULES.length; i++) {
    const rule = COMBINED_PATTERN_RULES[i];
    const m = rule.pattern.exec(trimmed);
    if (m) {
      const target = rule[lang];
      return typeof target === 'function'
        ? target(...m)
        : trimmed.replace(rule.pattern, target);
    }
  }

  const sharedHit = translateSystemMessage(lang, trimmed);
  if (sharedHit !== trimmed) return sharedHit;

  return trimmed;
}

function resolveCachedDialogue(lang: NonEnLang, trimmed: string): string {
  const cache = dialogueCache[lang];
  const hit = memoGet(cache, trimmed);
  if (hit !== undefined) return hit;
  const out = resolveCoreTranslation(lang, trimmed);
  memoSet(cache, trimmed, out);
  return out;
}

function resolveCachedExamine(lang: NonEnLang, trimmed: string): string {
  const cache = examineCache[lang];
  const hit = memoGet(cache, trimmed);
  if (hit !== undefined) return hit;

  const core = resolveCoreTranslation(lang, trimmed);
  if (core !== trimmed) {
    memoSet(cache, trimmed, core);
    return core;
  }

  if (ALREADY_LOCALIZED_RE.test(trimmed) || NON_EXAMINE_LINE_RE.test(trimmed)) {
    memoSet(cache, trimmed, trimmed);
    return trimmed;
  }

  const out = translateExamineText(lang, trimmed);
  memoSet(cache, trimmed, out);
  return out;
}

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

export function tDialogue(text: string): string {
  if (!text || currentLang === 'en') return text;
  const trimmed = text.trim();
  if (!trimmed) return text;
  const translated = resolveCachedDialogue(currentLang, trimmed);
  return preserveWhitespace(text, trimmed, translated);
}

export function tExamine(text: string): string {
  if (!text || currentLang === 'en') return text;
  const trimmed = text.trim();
  if (!trimmed) return text;
  const translated = resolveCachedExamine(currentLang, trimmed);
  return preserveWhitespace(text, trimmed, translated);
}

export function tSystem(msg: string): string {
  if (!msg || currentLang === 'en') return msg;
  const trimmed = msg.trim();
  if (!trimmed) return msg;

  const core = resolveCachedDialogue(currentLang, trimmed);
  if (core !== trimmed) {
    return preserveWhitespace(msg, trimmed, core);
  }

  if (looksLikeEnglishExamine(trimmed)) {
    const ex = resolveCachedExamine(currentLang, trimmed);
    if (ex !== trimmed) {
      return preserveWhitespace(msg, trimmed, ex);
    }
  }

  return msg;
}

export function formatNumber(n: number): string {
  return new Intl.NumberFormat(getLangMeta(currentLang).locale).format(n);
}
