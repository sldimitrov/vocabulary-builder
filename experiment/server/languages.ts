/** Languages the importer builds. To add one, add a row here and run `npm run import`. */
export const LANGUAGES = {
  en: { name: 'English', wordnet: null, speech: 'en-US' },
  es: { name: 'Spanish', wordnet: 'mcr/wn-data-spa.tab', speech: 'es-ES' },
  fr: { name: 'French', wordnet: 'fra/wn-data-fra.tab', speech: 'fr-FR' },
  it: { name: 'Italian', wordnet: 'ita/wn-data-ita.tab', speech: 'it-IT' },
  pt: { name: 'Portuguese', wordnet: 'por/wn-data-por.tab', speech: 'pt-PT' },
  bg: { name: 'Bulgarian', wordnet: 'bul/wn-data-bul.tab', speech: 'bg-BG' },
} as const;

export type Lang = keyof typeof LANGUAGES;
export const isLang = (v: unknown): v is Lang => typeof v === 'string' && Object.hasOwn(LANGUAGES, v);

/** Highest frequency rank in each band. Bands are estimates, not official CEFR lists. */
export const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;
const LEVEL_LIMITS = [1000, 2500, 5000, 10000, 20000];
export function levelForRank(rank: number): number {
  const i = LEVEL_LIMITS.findIndex((limit) => rank <= limit);
  return i === -1 ? LEVELS.length : i + 1;
}

/** Lower-cased and accent-free, for forgiving search ("cafe" finds "café"). Keeps Cyrillic й. */
export function fold(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/(?<!и)\p{M}/gu, '').normalize('NFC');
}
