import { act, renderHook } from '@testing-library/react-native';

import { useHasDetailPane } from '@/hooks/use-is-wide';
import { useLayout } from '@/store/layout';

let mockWidth = 0;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockWidth, height: 1000, scale: 2, fontScale: 1 }),
}));

const at = async (width: number, sidebarHidden: boolean) => {
  mockWidth = width;
  await act(async () => useLayout.setState({ sidebarHidden }));
  return (await renderHook(() => useHasDetailPane())).result.current;
};

it('shows the detail pane only when it fits next to the sidebar', async () => {
  expect(await at(820, false)).toBe(false); // iPad portrait, sidebar open
  expect(await at(820, true)).toBe(true);
  expect(await at(1180, false)).toBe(true); // iPad landscape
  expect(await at(390, true)).toBe(false); // iPhone
});
