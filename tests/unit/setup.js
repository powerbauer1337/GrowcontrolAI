/**
 * Unit test specific setup
 */

// Unit tests should be fast and isolated
jest.setTimeout(5000);

// Mock all external dependencies for unit tests
jest.mock('fs', () => ({
  ...jest.requireActual('fs'),
  writeFileSync: jest.fn(),
  readFileSync: jest.fn().mockReturnValue('{"test": true}'),
  existsSync: jest.fn().mockReturnValue(true)
}));

beforeEach(() => {
  jest.clearAllMocks();
});