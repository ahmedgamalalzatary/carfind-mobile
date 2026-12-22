import { useLiveStore } from '@/features/live/store';

import { signedInAs } from '../../../utils/auth';

const plate = (id: number) => ({
  id,
  normalizedPlate: 'ابج1234',
  vehicleType: null,
  isMatched: true,
  locationLink: null,
  checkedAt: '2026-12-05T09:00:00',
  bankName: null,
  vehicleTypeInCheckFile: null,
});

describe('useLiveStore', () => {
  it("does not show one account's plates to the next one on the same phone", async () => {
    await signedInAs('User');
    useLiveStore.getState().belongTo('u1');
    useLiveStore.getState().plateChecked(plate(1), 1);
    useLiveStore.getState().belongTo('u1');
    expect(useLiveStore.getState().plates).toHaveLength(1);
    useLiveStore.getState().belongTo('u2');
    expect(useLiveStore.getState()).toMatchObject({ plates: [], wanted: [], session: null });
  });

  it('forgets a deleted plate, and a wanted one that was seen', () => {
    useLiveStore.getState().clearPlates();
    useLiveStore.getState().plateChecked(plate(1), 1);
    useLiveStore.getState().plateChecked(plate(2), 2);
    useLiveStore.getState().seen(2);
    expect(useLiveStore.getState().wanted.map((p) => p.id)).toEqual([1]);
    useLiveStore.getState().removePlate(1);
    expect(useLiveStore.getState().wanted).toEqual([]);
    expect(useLiveStore.getState().plates.map((p) => p.id)).toEqual([2]);
  });
});
