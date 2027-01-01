import { useRootNavigation } from 'expo-router';
import { useEffect } from 'react';
import { Alert } from 'react-native';

type BeforeRemoveEvent = {
  preventDefault: () => void;
  data: { action: unknown };
};

type Nav = {
  addListener: (event: 'beforeRemove', cb: (e: BeforeRemoveEvent) => void) => () => void;
  dispatch: (action: unknown) => void;
};

/**
 * Warn before leaving a form that has unsaved edits. No-ops when there is no navigator
 * (component tests that render a form on its own).
 */
export function useUnsavedChangesWarning(dirty: boolean) {
  const navigation = useRootNavigation() as unknown as Nav | null;
  useEffect(() => {
    if (!dirty || !navigation || typeof navigation.addListener !== 'function') return;
    return navigation.addListener('beforeRemove', (e) => {
      e.preventDefault();
      Alert.alert('Discard changes?', 'You have unsaved changes.', [
        { text: 'Keep editing', style: 'cancel' },
        {
          text: 'Discard',
          style: 'destructive',
          onPress: () => navigation.dispatch(e.data.action),
        },
      ]);
    });
  }, [dirty, navigation]);
}
