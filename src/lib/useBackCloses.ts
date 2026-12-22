import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { BackHandler } from 'react-native';

/** Android's back button closes a card that lies open on the page, before it leaves the page. */
export function useBackCloses(open: boolean, close: () => void) {
  useFocusEffect(
    useCallback(() => {
      if (!open) return;
      const back = BackHandler.addEventListener('hardwareBackPress', () => {
        close();
        return true;
      });
      return () => back.remove();
    }, [open, close]),
  );
}
