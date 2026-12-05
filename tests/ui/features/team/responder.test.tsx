import { act, render } from '@testing-library/react-native';

import { LocationResponder } from '@/features/team/LocationResponder';
import { createLocationHub } from '@/features/team/native';
import { useSession } from '@/stores/session';

import { resetSession, signedInAs } from '../../../utils/auth';

jest.mock('@/features/team/native', () => ({
  createLocationHub: jest.fn(() => ({
    start: jest.fn(async () => undefined),
    stop: jest.fn(async () => undefined),
    invoke: jest.fn(),
    on: jest.fn(),
    onclose: jest.fn(),
  })),
  quietLocation: jest.fn(async () => null),
}));

describe('LocationResponder', () => {
  it('connects for a signed-in user and disconnects on sign-out', async () => {
    await signedInAs('User');
    await render(<LocationResponder />);
    const hub = jest.mocked(createLocationHub).mock.results[0]!.value as { start: jest.Mock; stop: jest.Mock };
    expect(hub.start).toHaveBeenCalled();
    await act(async () => {
      resetSession();
    });
    expect(hub.stop).toHaveBeenCalled();
    expect(useSession.getState().session).toBeNull();
  });

  it('stays off for an admin', async () => {
    await signedInAs('Admin');
    await render(<LocationResponder />);
    expect(createLocationHub).not.toHaveBeenCalled();
  });
});
