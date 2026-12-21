// The accounts offered on the login screen, as in the first app: name and email only. The first app
// also kept the passwords; ours never does (contract 3, owner's decision).

export type SavedAccount = { email: string; name: string };

export const MAX_SAVED_ACCOUNTS = 5;

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export function forgetAccount(accounts: SavedAccount[], email: string): SavedAccount[] {
  return accounts.filter((account) => !same(account.email, email));
}

/** The account just used goes first; one entry per email. */
export function rememberAccount(accounts: SavedAccount[], account: SavedAccount): SavedAccount[] {
  const email = account.email.trim();
  return [{ ...account, email }, ...forgetAccount(accounts, email)].slice(0, MAX_SAVED_ACCOUNTS);
}
