/**
 * Global test setup for GrowcontrolAI
 * Configures Jest testing environment and shared utilities
 */

// Set test environment
process.env.NODE_ENV = 'test';
process.env.PORT = process.env.TEST_PORT || '3001';
process.env.DB_PATH = ':memory:'; // Use in-memory database for tests

// Increase timeout for longer running tests
jest.setTimeout(30000);

// Global test utilities
global.testUtils = {
  // Test database helper
  createTestDb: () => {
    const sqlite3 = require('sqlite3');
    return new sqlite3.Database(':memory:');
  },
  
  // Mock sensor data generator
  generateSensorData: (overrides = {}) => ({
    temperature: 22.5,
    humidity: 65,
    soilMoisture: 45,
    lightLevel: 800,
    ph: 6.5,
    timestamp: new Date().toISOString(),
    ...overrides
  }),
  
  // Mock device data generator
  generateDeviceData: (overrides = {}) => ({
    id: 'device_001',
    type: 'pump',
    status: 'active',
    lastSeen: new Date().toISOString(),
    ...overrides
  }),
  
  // HTTP request helper for testing APIs
  makeRequest: (app, method = 'GET', path = '/', body = null) => {
    const request = require('supertest');
    let req = request(app)[method.toLowerCase()](path);
    
    if (body) {
      req = req.send(body);
    }
    
    return req;
  },
  
  // Wait helper for async operations
  wait: (ms) => new Promise(resolve => setTimeout(resolve, ms)),
  
  // Clean up helper
  cleanup: async () => {
    // Close any open connections, clear timers, etc.
    if (global.testServer) {
      await new Promise(resolve => {
        global.testServer.close(resolve);
      });
    }
  }
};

// Mock external dependencies
jest.mock('sqlite3', () => ({
  Database: jest.fn().mockImplementation(() => ({
    serialize: jest.fn(),
    run: jest.fn((query, params, callback) => callback?.()),
    get: jest.fn((query, params, callback) => callback?.(null, {})),
    all: jest.fn((query, params, callback) => callback?.(null, [])),
    close: jest.fn()
  }))
}));

jest.mock('mqtt', () => ({
  connect: jest.fn().mockReturnValue({
    on: jest.fn(),
    publish: jest.fn(),
    subscribe: jest.fn(),
    end: jest.fn()
  })
}));

// Suppress console logs during tests unless explicitly enabled
if (!process.env.VERBOSE_TESTS) {
  global.console = {
    ...console,
    log: jest.fn(),
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn()
  };
}

// Global error handlers for tests
process.on('unhandledRejection', (error) => {
  console.error('Unhandled promise rejection in tests:', error);
});

process.on('uncaughtException', (error) => {
  console.error('Uncaught exception in tests:', error);
});

// Clean up after all tests
afterAll(async () => {
  if (global.testUtils.cleanup) {
    await global.testUtils.cleanup();
  }
});