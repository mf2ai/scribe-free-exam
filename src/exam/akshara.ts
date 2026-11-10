// Splitting words into the units a student would want spelled out.
// For English that is letters; for Telugu and Hindi it is aksharas (a consonant cluster with its vowel sign),
// because a vowel sign or a virama on its own means nothing when read aloud.

const VIRAMA = new Set([0x094d, 0x0c4d]); // Devanagari, Telugu

function isCombining(cp: number): boolean {
  return (
    // Generic combining marks and joiners
    (cp >= 0x0300 && cp <= 0x036f) ||
    cp === 0x200c ||
    cp === 0x200d ||
    // Devanagari signs
    (cp >= 0x0900 && cp <= 0x0903) ||
    (cp >= 0x093a && cp <= 0x093c) ||
    (cp >= 0x093e && cp <= 0x094f) ||
    (cp >= 0x0951 && cp <= 0x0957) ||
    (cp >= 0x0962 && cp <= 0x0963) ||
    // Telugu signs
    (cp >= 0x0c00 && cp <= 0x0c04) ||
    cp === 0x0c3c ||
    (cp >= 0x0c3e && cp <= 0x0c56) ||
    (cp >= 0x0c62 && cp <= 0x0c63)
  );
}

function isIndicLetter(cp: number): boolean {
  return (cp >= 0x0900 && cp <= 0x097f) || (cp >= 0x0c00 && cp <= 0x0c7f);
}

/** Splits text into spellable units: letters, or aksharas in Indian scripts. Spaces are dropped. */
export function spellUnits(word: string): string[] {
  const out: string[] = [];
  let prevVirama = false;
  for (const ch of Array.from(word)) {
    const cp = ch.codePointAt(0)!;
    if (/\s/.test(ch)) {
      prevVirama = false;
      continue;
    }
    if (out.length && (isCombining(cp) || (prevVirama && isIndicLetter(cp)))) out[out.length - 1] += ch;
    else out.push(ch);
    prevVirama = VIRAMA.has(cp);
  }
  return out;
}

/** Splits a sentence into words, keeping numbers whole and dropping punctuation around words. */
export function words(text: string): string[] {
  return text
    .split(/\s+/)
    .map((w) => w.replace(/^[\s"'“”‘’(\[{«]+|[\s"'“”‘’)\]}».,;:!?।॥]+$/g, ''))
    .filter(Boolean);
}
