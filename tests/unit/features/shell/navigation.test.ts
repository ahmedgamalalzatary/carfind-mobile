import { hasPermission } from '@/features/account/permissions';
import { drawerSectionsFor, tabsFor } from '@/features/shell/navigation';

import { permissionsReply } from '../../../utils/auth';

const visible = (tabs: ReturnType<typeof tabsFor>) => tabs.filter((t) => t.visible).map((t) => t.name);

describe('tabsFor', () => {
  it('gives the user the four areas, hiding recording and check without permission', () => {
    expect(visible(tabsFor('User', permissionsReply({ canRecord: true, canCheck: true }) as never))).toEqual([
      'sorting',
      'recording',
      'check',
      'maps',
    ]);
    expect(visible(tabsFor('User', permissionsReply({ canRecord: false, canCheck: false }) as never))).toEqual([
      'sorting',
      'maps',
    ]);
  });

  it('keeps hidden tabs defined, so the router knows them', () => {
    expect(tabsFor('User', permissionsReply({ canRecord: false }) as never).map((t) => t.name)).toContain('recording');
  });

  it('shows record and check before permissions arrive (the backend default)', () => {
    expect(visible(tabsFor('User', undefined))).toContain('recording');
    expect(visible(tabsFor('User', undefined))).toContain('check');
  });

  it('gives the admin the work areas, with the team opened from the menu', () => {
    expect(visible(tabsFor('Admin', permissionsReply() as never))).toEqual(['sorting', 'recording', 'maps']);
    expect(tabsFor('Admin', undefined).find((t) => t.name === 'team')).toMatchObject({ inMenu: true, visible: false });
  });

  it('gives the super admin the system pages, with record and check opened from the menu', () => {
    expect(visible(tabsFor('SuperAdmin', permissionsReply({ canRecord: false, canCheck: false }) as never))).toEqual([
      'groups',
      'admins',
      'users',
      'system',
    ]);
    expect(tabsFor('SuperAdmin', undefined).filter((t) => t.inMenu).map((t) => t.name)).toEqual(['recording', 'check']);
  });
});

describe('drawerSectionsFor', () => {
  const keys = (role: 'User' | 'Admin' | 'SuperAdmin') => drawerSectionsFor(role).flatMap((s) => s.items.map((i) => i.key));

  it('gives everyone profile, password, guidelines and settings', () => {
    for (const role of ['User', 'Admin', 'SuperAdmin'] as const) {
      expect(keys(role)).toEqual(expect.arrayContaining(['profile', 'change-password', 'guidelines', 'settings']));
    }
  });

  it('adds the team tools for the admin and the field work for the super admin', () => {
    expect(keys('Admin')).toEqual(expect.arrayContaining(['team', 'member-locations', 'matched-plates', 'overview']));
    expect(keys('SuperAdmin')).toEqual(expect.arrayContaining(['recording', 'check', 'broadcast']));
    expect(keys('Admin')).not.toContain('broadcast');
    expect(keys('User')).not.toContain('team');
  });
});

describe('hasPermission', () => {
  it('reads the server value once known', () => {
    expect(hasPermission(permissionsReply({ canSort: false }) as never, 'canSort')).toBe(false);
    expect(hasPermission(undefined, 'canSort')).toBe(false);
  });
});
