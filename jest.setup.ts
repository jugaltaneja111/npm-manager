// In-memory SecureStore so components and the servers store work under Jest.
jest.mock('expo-secure-store', () => {
  const map = new Map<string, string>();
  return {
    WHEN_UNLOCKED: 'WHEN_UNLOCKED',
    WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'WHEN_UNLOCKED_THIS_DEVICE_ONLY',
    getItemAsync: jest.fn(async (k: string) => map.get(k) ?? null),
    setItemAsync: jest.fn(async (k: string, v: string) => void map.set(k, v)),
    deleteItemAsync: jest.fn(async (k: string) => void map.delete(k)),
    __reset: () => map.clear(),
  };
});

// Swipeable rows use Reanimated and Worklets; the mocks they ship replace the native worklet runtime.
// Reanimated's mock also needs its Jest resolver (jest.config.js). If it fails to load,
// expo-router/testing-library hides the error and puts an empty object in its place.
jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
// Its mocked shared values have no listener methods, which Gesture Handler 3 calls on every gesture. They are
// added on the mock file, because expo-router/testing-library builds its own package mock from that.
jest.mock('react-native-reanimated/mock', () => {
  const mock = jest.requireActual('react-native-reanimated/mock');
  const useSharedValue = (initial: unknown) =>
    new Proxy(mock.useSharedValue(initial), {
      get: (value, key) =>
        key === 'addListener' || key === 'removeListener' ? () => {} : Reflect.get(value, key),
    });
  return { ...mock, useSharedValue };
});
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
