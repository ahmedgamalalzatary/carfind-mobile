// Saudi plates (contract 1, 16): up to 3 Arabic letters and up to 4 digits, shown "ا ب ج 1234" and
// sent compact "ابج1234". The letter rules match the backend's PlateNormalizer (أ/إ/آ/ٱ→ا, ة→ه, ى→ي,
// ؤ→و, ئ→ي, English plate letters → Arabic in plate order) so the app and the server always agree.
// Added for people: Arabic-Indic digits and spoken words ("ألف باء جيم واحد اثنين").

export type ParsedPlate = {
  letters: string;
  digits: string;
  /** Characters that are neither letters nor digits, kept so the user can be told. */
  unknown: string;
};

export const MAX_LETTERS = 3;
export const MAX_DIGITS = 4;

/** The backend's EnglishToArabicPlateLetters. */
const ENGLISH_TO_ARABIC: Record<string, string> = {
  A: 'ا', B: 'ب', Z: 'م', R: 'ر', D: 'د', V: 'ي', J: 'ح', E: 'ع', K: 'ك',
  G: 'ق', X: 'ص', U: 'و', L: 'ل', T: 'ط', S: 'س', N: 'ن', H: 'ه',
};

/** Spoken names, already in unified spelling (see unify). */
const SPOKEN_LETTERS: Record<string, string> = {
  الف: 'ا', باء: 'ب', با: 'ب', تاء: 'ت', تا: 'ت', ثاء: 'ث', جيم: 'ج', حاء: 'ح', حا: 'ح', خاء: 'خ',
  دال: 'د', ذال: 'ذ', راء: 'ر', را: 'ر', زاي: 'ز', زين: 'ز', سين: 'س', شين: 'ش', صاد: 'ص', ضاد: 'ض',
  طاء: 'ط', طا: 'ط', ظاء: 'ظ', عين: 'ع', غين: 'غ', فاء: 'ف', فا: 'ف', قاف: 'ق', كاف: 'ك', لام: 'ل',
  ميم: 'م', نون: 'ن', هاء: 'ه', ها: 'ه', واو: 'و', ياء: 'ي', يا: 'ي',
};

const SPOKEN_DIGITS: Record<string, string> = {
  صفر: '0', واحد: '1', واحده: '1', اثنين: '2', اثنان: '2', اتنين: '2', ثلاثه: '3', ثلاث: '3', تلاته: '3',
  اربعه: '4', اربع: '4', خمسه: '5', خمس: '5', سته: '6', ست: '6', سبعه: '7', سبع: '7', ثمانيه: '8',
  ثمان: '8', تمانيه: '8', تسعه: '9', تسع: '9',
};

const ARABIC_LETTER = /[ء-ي]/;

function unify(ch: string): string {
  const code = ch.charCodeAt(0);
  if (code >= 0x0660 && code <= 0x0669) return String(code - 0x0660);
  if (code >= 0x06f0 && code <= 0x06f9) return String(code - 0x06f0);
  if ('أإآٱ'.includes(ch)) return 'ا';
  if (ch === 'ة') return 'ه';
  if (ch === 'ى' || ch === 'ئ') return 'ي';
  if (ch === 'ؤ') return 'و';
  return ch.toUpperCase();
}

/** Drops tatweel, harakat, direction marks and separators; unifies letters and digits. */
function clean(raw: string): string {
  return Array.from(raw.normalize('NFC'))
    .filter((ch) => !/[ـً-ٟ​‎‏‪-‮⁦-⁩]/.test(ch))
    .map((ch) => (ch === '-' || ch === '_' || ch === '.' || ch === '/' ? ' ' : unify(ch)))
    .join('');
}

export function parsePlate(raw: string): ParsedPlate {
  let arabic = '';
  let latin = '';
  let digits = '';
  let unknown = '';

  for (const token of clean(raw).split(/\s+/).filter(Boolean)) {
    const spokenLetter = SPOKEN_LETTERS[token];
    const spokenDigit = SPOKEN_DIGITS[token];
    if (spokenLetter) {
      arabic += spokenLetter;
      continue;
    }
    if (spokenDigit) {
      digits += spokenDigit;
      continue;
    }
    for (const ch of token) {
      if (/[0-9]/.test(ch)) digits += ch;
      else if (ARABIC_LETTER.test(ch)) arabic += ch;
      else if (/[A-Z]/.test(ch)) latin += ch;
      else unknown += ch;
    }
  }

  // As the backend: Arabic letters win; English-only letters are mapped and read in plate order.
  let letters = arabic;
  if (!letters && latin) {
    letters = Array.from(latin)
      .reverse()
      .map((ch) => ENGLISH_TO_ARABIC[ch] ?? ch)
      .join('');
    unknown += Array.from(letters).filter((ch) => !ARABIC_LETTER.test(ch)).join('');
    letters = Array.from(letters).filter((ch) => ARABIC_LETTER.test(ch)).join('');
  }

  return { letters, digits, unknown };
}

/** Why the plate cannot be used yet, or null. */
export function plateError(plate: ParsedPlate): string | null {
  if (!plate.letters && !plate.digits && !plate.unknown) return 'أدخل رقم اللوحة.';
  if (plate.unknown) return `رموز غير مفهومة: ${plate.unknown}`;
  if (!plate.letters) return 'أدخل حروف اللوحة.';
  if (!plate.digits) return 'أدخل أرقام اللوحة.';
  if (plate.letters.length > MAX_LETTERS) return `اللوحة ${MAX_LETTERS} حروف على الأكثر.`;
  if (plate.digits.length > MAX_DIGITS) return `اللوحة ${MAX_DIGITS} أرقام على الأكثر.`;
  return null;
}

/** "ا ب ج 1234"; accepts a parsed plate or any plate text (e.g. the server's compact form). */
export function formatPlate(plate: ParsedPlate | string | null | undefined): string {
  if (!plate) return '';
  const parsed = typeof plate === 'string' ? parsePlate(plate) : plate;
  return [Array.from(parsed.letters).join(' '), parsed.digits].filter(Boolean).join(' ');
}

export type PlateBoxes = Pick<ParsedPlate, 'letters' | 'digits'>;

/**
 * What was typed into one group of the plate boxes. A whole plate pasted or spoken into either group fills
 * both; otherwise the other group stays as it was.
 */
export function fillBoxes(boxes: PlateBoxes, group: 'letters' | 'digits', text: string): PlateBoxes {
  const typed = parsePlate(text);
  return {
    letters: group === 'letters' || typed.letters ? typed.letters.slice(0, MAX_LETTERS) : boxes.letters,
    digits: group === 'digits' || typed.digits ? typed.digits.slice(0, MAX_DIGITS) : boxes.digits,
  };
}

/** The compact form the API expects: "ابج1234". */
export function toApiPlate(plate: ParsedPlate): string {
  return plate.letters + plate.digits;
}
