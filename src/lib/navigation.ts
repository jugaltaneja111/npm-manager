import { router, type Href } from 'expo-router';

/** Back if there's somewhere to go back to (not when opened directly / by deep link), else `fallback`. */
export function goBackOr(fallback: Href) {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}

/**
 * Drop stacked detail/edit screens and any servers modal, then show the dashboard.
 * Used when switching servers so a host id from the previous server cannot stay on screen.
 */
export function resetAfterServerSwitch() {
  if (router.canDismiss()) router.dismissAll();
  router.replace('/');
}
