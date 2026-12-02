// Reanimated/Worklets need their native runtime; use the official mocks under Jest.
// jest.mock factories are hoisted above imports, so they must use require().
/* eslint-disable @typescript-eslint/no-require-imports */
jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
