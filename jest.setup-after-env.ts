import { configure } from '@testing-library/react-native';

// First render in a cold Jest worker can exceed RNTL's 1s default for findBy*/waitFor.
configure({ asyncUtilTimeout: 5000 });
// With a cold transform cache the first component test also transforms RN's lazy modules.
jest.setTimeout(30_000);

// Under Reanimated's Jest mock, RNGH can't tell worklets apart and warns on every swipeable row.
// It's an artefact of the mock (the real app runs the gesture on the UI thread), so drop just that line.
const originalError = console.error;
console.error = (...args: unknown[]) => {
  if (
    typeof args[0] === 'string' &&
    args[0].includes('Some of the callbacks in the gesture are worklets')
  )
    return;
  originalError(...args);
};
