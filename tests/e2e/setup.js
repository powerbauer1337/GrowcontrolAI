/**
 * End-to-end test specific setup
 */

// E2E tests can take much longer
jest.setTimeout(60000);

// Set up test environment for E2E tests
beforeAll(async () => {
  // Start the full application
  process.env.NODE_ENV = 'test';
  process.env.PORT = process.env.TEST_PORT || 3001;
  
  // Could start with Docker Compose for full environment
  console.log('Setting up E2E test environment...');
  
  // Wait for services to be ready
  await global.testUtils.wait(2000);
});

afterAll(async () => {
  console.log('Cleaning up E2E test environment...');
  // Clean up test environment
});