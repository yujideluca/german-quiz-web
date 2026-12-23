// Language handling, ported from the Android app: which language is shown, UI text lookup, calendar names and the
// translated explanation text of the vocabulary data. Questions and answer options are German and never translated.
import { STRINGS } from './strings.js';

export const LANGUAGE_CHOICES = ['SYSTEM', 'en', 'de', 'pt', 'es'];
const SUPPORTED = ['en', 'de', 'pt', 'es'];
const LOCALES = { en: 'en-GB', de: 'de-DE', pt: 'pt-BR', es: 'es-ES' };

/** The language to show: an explicit choice wins; SYSTEM takes the first browser language the app offers, else English. */
export function resolveLanguage(preference, systemLanguages = []) {
  if (SUPPORTED.includes(preference)) return preference;
  for (const tag of systemLanguages) {
    const code = String(tag).toLowerCase().split('-')[0];
    if (SUPPORTED.includes(code)) return code;
  }
  return 'en';
}

export const localeOf = (language) => LOCALES[language] ?? LOCALES.en;

// Web-only texts added after the last generation of strings.js (the app's tools/gen_web_strings.py would drop them there).
const WEB_STRINGS = {
  en: {
    web_storage_blocked: 'This browser is not saving data. Your progress will be lost when you reload the page.',
    web_storage_damaged: 'Some saved data could not be read, so the quiz starts without it. The unreadable data is still kept in this browser.',
    web_backup_skipped_one: '{0} invalid entry was left out.',
    web_backup_skipped_other: '{0} invalid entries were left out.',
  },
  de: {
    web_storage_blocked: 'Dieser Browser speichert keine Daten. Dein Fortschritt geht beim Neuladen der Seite verloren.',
    web_storage_damaged: 'Einige gespeicherte Daten konnten nicht gelesen werden, deshalb startet das Quiz ohne sie. Die unlesbaren Daten sind weiterhin in diesem Browser aufbewahrt.',
    web_backup_skipped_one: '{0} ungültiger Eintrag wurde ausgelassen.',
    web_backup_skipped_other: '{0} ungültige Einträge wurden ausgelassen.',
  },
  pt: {
    web_storage_blocked: 'Este navegador não está salvando dados. Seu progresso será perdido quando a página for recarregada.',
    web_storage_damaged: 'Alguns dados salvos não puderam ser lidos, por isso o quiz começa sem eles. Os dados ilegíveis continuam guardados neste navegador.',
    web_backup_skipped_one: '{0} entrada inválida foi ignorada.',
    web_backup_skipped_other: '{0} entradas inválidas foram ignoradas.',
  },
  es: {
    web_storage_blocked: 'Este navegador no está guardando datos. Tu progreso se perderá al recargar la página.',
    web_storage_damaged: 'Algunos datos guardados no se pudieron leer, por eso el quiz empieza sin ellos. Los datos ilegibles siguen guardados en este navegador.',
    web_backup_skipped_one: 'Se omitió {0} entrada no válida.',
    web_backup_skipped_other: 'Se omitieron {0} entradas no válidas.',
  },
};

const format = (text, args) => text.replace(/\{(\d+)\}/g, (_, i) => String(args[Number(i)]));

/** t('key', ...args) looks the text up in [language] and falls back to English, then to the key itself. */
export function createTranslator(language) {
  const known = language in STRINGS ? language : 'en';
  const table = { ...STRINGS[known], ...WEB_STRINGS[known] };
  const t = (key, ...args) => format(table[key] ?? STRINGS.en[key] ?? key, args);
  const rules = new Intl.PluralRules(localeOf(language));
  t.plural = (key, count) => t(`${key}_${rules.select(count) === 'one' ? 'one' : 'other'}`, count);
  return t;
}

export function monthShort(language, monthIndex) {
  return new Intl.DateTimeFormat(localeOf(language), { month: 'short' }).format(new Date(2000, monthIndex, 1));
}

/** Narrow weekday names, Monday first. */
export function weekdayLetters(language) {
  const format = new Intl.DateTimeFormat(localeOf(language), { weekday: 'narrow' });
  return Array.from({ length: 7 }, (_, i) => format.format(new Date(2024, 0, 1 + i))); // 1 Jan 2024 is a Monday
}

export const NO_CONTENT_TRANSLATIONS = { hints: {}, errorTypes: {}, rules: {} };

export function translateHint(translations, text) {
  return translations.hints?.[text] ?? text;
}

/**
 * Explanation of an answered card. Only the part after the first blank line (the error type and rule of a
 * "Fehler finden" card) is translated; the corrected German sentence in front of it stays.
 */
export function translateExplanation(translations, text) {
  const split = text.indexOf('\n\n');
  if (split < 0) return text;
  const head = text.slice(0, split + 2);
  let tail = text.slice(split + 2);
  const rule = Object.keys(translations.rules ?? {}).find((key) => tail.includes(key));
  if (rule) tail = tail.replace(rule, () => translations.rules[rule]);
  const type = Object.keys(translations.errorTypes ?? {}).find((key) => tail.startsWith(`${key}: `));
  if (type) tail = translations.errorTypes[type] + tail.slice(type.length);
  return head + tail;
}
