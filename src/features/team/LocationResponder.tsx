// Keeps the member-location responder running while a user is signed in (contract 11). Only users
// are asked: the server asks the active members of the admin's group, never the admin.
import { useEffect } from 'react';

import { useSession } from '@/stores/session';

import { createLocationHub, quietLocation } from './native';
import { MemberLocationResponder } from './responder';

export function LocationResponder() {
  const userId = useSession((s) => (s.session?.user.role === 'User' ? s.session.user.id : null));

  useEffect(() => {
    if (!userId) return;
    const responder = new MemberLocationResponder({ createHub: createLocationHub, locate: quietLocation });
    void responder.start();
    return () => void responder.stop();
  }, [userId]);

  return null;
}
