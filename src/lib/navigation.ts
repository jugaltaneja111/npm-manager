import { router, type Href } from 'expo-router';

/** Back if there's somewhere to go back to (not when opened directly / by deep link), else `fallback`. */
export function goBackOr(fallback: Href) {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}
