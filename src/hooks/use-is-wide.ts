import { useWindowDimensions } from 'react-native';

/** iPad full screen / large split (≥ 768pt): sidebar + list + detail. iPhone and narrow multitasking: one stack. */
export const WIDE_BREAKPOINT = 768;

export function useIsWide() {
  return useWindowDimensions().width >= WIDE_BREAKPOINT;
}
