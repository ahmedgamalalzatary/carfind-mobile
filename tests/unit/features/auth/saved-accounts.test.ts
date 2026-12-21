import { forgetAccount, MAX_SAVED_ACCOUNTS, rememberAccount, type SavedAccount } from '@/features/auth/savedAccounts';

const sara: SavedAccount = { email: 'sara@example.com', name: 'سارة' };
const omar: SavedAccount = { email: 'omar@example.com', name: 'عمر' };

describe('rememberAccount', () => {
  it('puts the account just used first', () => {
    expect(rememberAccount([sara], omar)).toEqual([omar, sara]);
  });

  it('keeps one entry per email, whatever its case, with the newest name', () => {
    expect(rememberAccount([omar, sara], { email: ' Sara@Example.com ', name: 'سارة محمود' })).toEqual([
      { email: 'Sara@Example.com', name: 'سارة محمود' },
      omar,
    ]);
  });

  it('drops the oldest past the limit', () => {
    const full = Array.from({ length: MAX_SAVED_ACCOUNTS }, (_, i) => ({ email: `u${i}@x.com`, name: `u${i}` }));
    const next = rememberAccount(full, sara);
    expect(next).toHaveLength(MAX_SAVED_ACCOUNTS);
    expect(next[0]).toEqual(sara);
    expect(next).not.toContainEqual(full.at(-1));
  });
});

describe('forgetAccount', () => {
  it('removes that email only, whatever its case', () => {
    expect(forgetAccount([sara, omar], 'SARA@example.com ')).toEqual([omar]);
    expect(forgetAccount([omar], 'nobody@example.com')).toEqual([omar]);
  });
});
