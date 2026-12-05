import { act, screen, waitFor } from '@testing-library/react-native';
import { Text } from 'react-native';

import { PermissionGate } from '@/features/account/PermissionGate';
import { PERMISSION_INFO } from '@/features/account/permissions';

import { fail, ok, routeFetch } from '../../../utils/api';
import { permissionsReply, signedInAs } from '../../../utils/auth';
import { renderWithProviders } from '../../../utils/render';

const content = <Text>محتوى الفرز</Text>;

describe('PermissionGate', () => {
  it('shows the content when the permission is on', async () => {
    await signedInAs('User');
    routeFetch({ 'GET /Auth/me/permissions': () => ok(permissionsReply({ canSort: true })) });
    await renderWithProviders(<PermissionGate needs="canSort">{content}</PermissionGate>);
    expect(await screen.findByText('محتوى الفرز')).toBeOnTheScreen();
  });

  it('explains who can turn it on when it is off', async () => {
    await signedInAs('User');
    routeFetch({ 'GET /Auth/me/permissions': () => ok(permissionsReply({ canSort: false })) });
    await renderWithProviders(<PermissionGate needs="canSort">{content}</PermissionGate>);
    expect(await screen.findByText(PERMISSION_INFO.canSort.denied)).toBeOnTheScreen();
    expect(screen.queryByText('محتوى الفرز')).toBeNull();
  });

  it('offers a retry when the permissions cannot be read', async () => {
    await signedInAs('User');
    routeFetch({ 'GET /Auth/me/permissions': () => fail(503, 'down') });
    await renderWithProviders(<PermissionGate needs="canSort">{content}</PermissionGate>);
    expect(await screen.findByRole('button', { name: 'إعادة المحاولة' })).toBeOnTheScreen();
  });

  it('always lets the super admin record and check', async () => {
    await signedInAs('SuperAdmin');
    const fetchMock = routeFetch({
      'GET /Auth/me/permissions': () => ok(permissionsReply({ role: 'SuperAdmin', canCheck: false })),
    });
    await renderWithProviders(<PermissionGate needs="canCheck">{content}</PermissionGate>);
    expect(screen.getByText('محتوى الفرز')).toBeOnTheScreen();
    // Let the permissions reply land inside the test, and check it changes nothing.
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    expect(screen.getByText('محتوى الفرز')).toBeOnTheScreen();
  });
});
