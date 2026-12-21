import { fillBoxes, formatPlate, parsePlate, plateError, toApiPlate } from '@/lib/plate';

describe('parsePlate', () => {
  it.each([
    ['أ ب ج 1234', 'ابج', '1234'],
    ['1234 أ ب ج', 'ابج', '1234'],
    ['ابج1234', 'ابج', '1234'],
    ['  ا ب ج   1 2 3 4 ', 'ابج', '1234'],
    ['أبج-١٢٣٤', 'ابج', '1234'],
    ['ابج ۱۲۳۴', 'ابج', '1234'],
    ['إ ة ى 5', 'اهي', '5'],
    ['آ ؤ ئ 9', 'اوي', '9'],
    ['بَـــبْ 12', 'بب', '12'],
  ])('reads %s', (raw, letters, digits) => {
    expect(parsePlate(raw)).toMatchObject({ letters, digits });
  });

  it('reads spoken letters and digits', () => {
    expect(parsePlate('ألف باء جيم واحد اثنين ثلاثة أربعة')).toMatchObject({ letters: 'ابج', digits: '1234' });
    expect(parsePlate('سين صاد عين صفر خمسة تسعة')).toMatchObject({ letters: 'سصع', digits: '059' });
    expect(parsePlate('لام ميم نون ثمانية سبعة ستة')).toMatchObject({ letters: 'لمن', digits: '876' });
  });

  it('mixes spoken words and typed characters', () => {
    expect(parsePlate('دال ر 4 خمسه')).toMatchObject({ letters: 'در', digits: '45' });
  });

  it('turns English plate letters into Arabic, in plate order (as the backend does)', () => {
    expect(parsePlate('ABJ 1234')).toMatchObject({ letters: 'حبا', digits: '1234' });
    expect(parsePlate('k s 77')).toMatchObject({ letters: 'سك', digits: '77' });
  });

  it('ignores direction marks pasted with the plate', () => {
    expect(parsePlate('‏ا ب ج‎ 12')).toMatchObject({ letters: 'ابج', digits: '12' });
  });

  it('keeps what it cannot read, so the user is told', () => {
    expect(parsePlate('ابج 12 ؟').unknown).toBe('؟');
    expect(parsePlate('ابج 12').unknown).toBe('');
  });
});

describe('plateError', () => {
  it.each([
    ['', 'أدخل رقم اللوحة.'],
    ['1234', 'أدخل حروف اللوحة.'],
    ['ابج', 'أدخل أرقام اللوحة.'],
    ['ابجد 1234', 'اللوحة 3 حروف على الأكثر.'],
    ['ابج 12345', 'اللوحة 4 أرقام على الأكثر.'],
    ['ابج 12 ؟', 'رموز غير مفهومة: ؟'],
  ])('%s → %s', (raw, message) => {
    expect(plateError(parsePlate(raw))).toBe(message);
  });

  it('accepts a full or short plate', () => {
    expect(plateError(parsePlate('ا ب ج 1234'))).toBeNull();
    expect(plateError(parsePlate('ع 7'))).toBeNull();
  });
});

describe('formatPlate and toApiPlate', () => {
  it('shows letters spaced, then digits', () => {
    expect(formatPlate(parsePlate('ابج1234'))).toBe('ا ب ج 1234');
    expect(formatPlate('ابج1234')).toBe('ا ب ج 1234');
    expect(formatPlate('')).toBe('');
  });

  it('sends the compact form', () => {
    expect(toApiPlate(parsePlate('أ ب ج ١٢٣٤'))).toBe('ابج1234');
  });
});

describe('fillBoxes', () => {
  const empty = { letters: '', digits: '' };

  it('keeps each group to its own characters and size', () => {
    expect(fillBoxes(empty, 'letters', 'ابجد')).toEqual({ letters: 'ابج', digits: '' });
    expect(fillBoxes({ letters: 'ابج', digits: '' }, 'digits', '٩٨٧٦٥')).toEqual({ letters: 'ابج', digits: '9876' });
  });

  it('takes a whole plate pasted or spoken into either group', () => {
    expect(fillBoxes(empty, 'letters', 'أ ب ج 1234')).toEqual({ letters: 'ابج', digits: '1234' });
    expect(fillBoxes(empty, 'letters', 'سين صاد خمسة سبعة')).toEqual({ letters: 'سص', digits: '57' });
    expect(fillBoxes(empty, 'digits', '1234 ا ب ج')).toEqual({ letters: 'ابج', digits: '1234' });
  });

  it('erasing one group leaves the other', () => {
    expect(fillBoxes({ letters: 'اب', digits: '12' }, 'letters', '')).toEqual({ letters: '', digits: '12' });
  });
});
