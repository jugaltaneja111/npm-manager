import { useWindowDimensions } from 'react-native';

import { SidebarWidth } from '@/constants/theme';
import { useLayout } from '@/store/layout';

/** iPad full screen / large split (≥ 768pt): sidebar + list + detail. iPhone and narrow multitasking: one stack. */
export const WIDE_BREAKPOINT = 768;

export function useIsWide() {
  return useWindowDimensions().width >= WIDE_BREAKPOINT;
}

/** List pane (380) plus the narrowest detail pane whose rows still read well (320). */
const SPLIT_MIN_WIDTH = 700;

/**
 * Whether a list and its detail fit side by side next to the sidebar. In iPad portrait they don't
 * while the sidebar is open: the list then takes the full width and rows open the detail screen.
 */
export function useHasDetailPane() {
  const { width } = useWindowDimensions();
  const sidebarHidden = useLayout((s) => s.sidebarHidden);
  return width >= WIDE_BREAKPOINT && width - (sidebarHidden ? 0 : SidebarWidth) >= SPLIT_MIN_WIDTH;
}
