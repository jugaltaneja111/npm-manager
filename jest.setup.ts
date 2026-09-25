// In-memory SecureStore so components and the servers store work under Jest.
jest.mock('expo-secure-store', () => {
  const map = new Map<string, string>();
  return {
    WHEN_UNLOCKED: 'WHEN_UNLOCKED',
    getItemAsync: jest.fn(async (k: string) => map.get(k) ?? null),
    setItemAsync: jest.fn(async (k: string, v: string) => void map.set(k, v)),
    deleteItemAsync: jest.fn(async (k: string) => void map.delete(k)),
    __reset: () => map.clear(),
  };
});

// Swipeable rows use Reanimated; its official mock replaces the native worklet runtime.
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
