import { hasPermission } from '@/features/account/permissions';
import { drawerItemsFor, tabsFor } from '@/features/shell/navigation';

import { permissionsReply } from '../../../utils/auth';

const visible = (tabs: ReturnType<typeof tabsFor>) => tabs.filter((t) => t.visible).map((t) => t.name);

describe('tabsFor', () => {
  it('gives the user the five areas, hiding recording and check without permission', () => {
    expect(visible(tabsFor('User', permissionsReply({ canRecord: true, canCheck: true }) as never))).toEqual([
      'sorting',
      'recording',
      'check',
      'maps',
      'profile',
    ]);
    expect(visible(tabsFor('User', permissionsReply({ canRecord: false, canCheck: false }) as never))).toEqual([
      'sorting',
      'maps',
      'profile',
    ]);
  });

  it('keeps hidden tabs defined, so the router knows them', () => {
    expect(tabsFor('User', permissionsReply({ canRecord: false }) as never).map((t) => t.name)).toContain('recording');
  });

  it('shows record and check before permissions arrive (the backend default)', () => {
    expect(visible(tabsFor('User', undefined))).toContain('recording');
    expect(visible(tabsFor('User', undefined))).toContain('check');
  });

  it('gives the admin the work areas plus the team', () => {
    expect(visible(tabsFor('Admin', permissionsReply() as never))).toEqual(['sorting', 'recording', 'maps', 'team']);
  });

  it('always lets the super admin record and check', () => {
    expect(visible(tabsFor('SuperAdmin', permissionsReply({ canRecord: false, canCheck: false }) as never))).toEqual([
      'groups',
      'admins',
      'users',
      'recording',
      'check',
    ]);
  });
});

describe('drawerItemsFor', () => {
  const keys = (role: 'User' | 'Admin' | 'SuperAdmin') => drawerItemsFor(role).map((i) => i.key);

  it('gives everyone profile, password, guidelines, settings and logout', () => {
    for (const role of ['User', 'Admin', 'SuperAdmin'] as const) {
      expect(keys(role)).toEqual(expect.arrayContaining(['profile', 'change-password', 'guidelines', 'settings', 'logout']));
      expect(keys(role).at(-1)).toBe('logout');
    }
  });

  it('adds the team tools for the admin and the account for the super admin', () => {
    expect(keys('Admin')).toEqual(expect.arrayContaining(['team', 'member-locations', 'matched-plates', 'overview']));
    expect(keys('SuperAdmin')).toContain('account');
    expect(keys('User')).not.toContain('team');
  });
});

describe('hasPermission', () => {
  it('reads the server value once known', () => {
    expect(hasPermission(permissionsReply({ canSort: false }) as never, 'canSort')).toBe(false);
    expect(hasPermission(undefined, 'canSort')).toBe(false);
  });
});
