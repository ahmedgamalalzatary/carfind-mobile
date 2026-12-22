// The work areas of the shells. Areas behind a permission explain themselves when it is off.
import { useIsFocused } from 'expo-router';

import { PermissionGate } from '@/features/account/PermissionGate';
import { LiveCheckPanel } from '@/features/live/LiveCheckPanel';
import { MapsScreen } from '@/features/maps/MapsScreen';
import { RecordingPanel } from '@/features/recording/RecordingPanel';
import { SortingPage } from '@/features/sorting/SortingPage';

export const SortingArea = SortingPage;

export const RecordingArea = () => (
  <PermissionGate needs="canRecord">
    <RecordingPanel />
  </PermissionGate>
);

export function CheckArea() {
  const focused = useIsFocused();
  return (
    <PermissionGate needs="canCheck">
      <LiveCheckPanel focused={focused} />
    </PermissionGate>
  );
}

export const MapsArea = MapsScreen;
