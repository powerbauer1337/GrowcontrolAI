/**
 * Global test teardown for GrowcontrolAI
 * Cleans up resources after all tests complete
 */

module.exports = async () => {
  // Clean up any global resources
  if (global.testUtils?.cleanup) {
    await global.testUtils.cleanup();
  }
  
  // Clean up any remaining timers
  if (global.timers) {
    global.timers.forEach(timer => clearTimeout(timer));
  }
  
  // Close any open handles
  if (global.testServer) {
    await new Promise(resolve => {
      global.testServer.close(resolve);
    });
  }
  
  // Wait a bit for cleanup to complete
  await new Promise(resolve => setTimeout(resolve, 100));
};