/**
 * Integration test specific setup
 */

// Integration tests can take longer
jest.setTimeout(30000);

// Start test server before integration tests
beforeAll(async () => {
  const app = require('../../src/app'); // Assuming we'll have an app.js
  const port = process.env.TEST_PORT || 3001;
  
  global.testServer = app.listen(port, () => {
    console.log(`Test server running on port ${port}`);
  });
  
  // Wait for server to be ready
  await global.testUtils.wait(1000);
});

afterAll(async () => {
  if (global.testServer) {
    await new Promise(resolve => {
      global.testServer.close(resolve);
    });
  }
});