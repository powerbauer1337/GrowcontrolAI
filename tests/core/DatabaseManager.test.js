/**
 * Database Manager Tests
 * SPARC Implementation - Test Suite for Database Layer
 */

const DatabaseManager = require('../../src/core/DatabaseManager');
const path = require('path');
const fs = require('fs').promises;

describe('DatabaseManager', () => {
  let database;
  let testDbPath;
    
  beforeEach(async () => {
    // Create temporary database for testing
    testDbPath = path.join(__dirname, '..', 'tmp', `test_${Date.now()}.db`);
    await fs.mkdir(path.dirname(testDbPath), { recursive: true });
        
    database = new DatabaseManager(testDbPath);
    await database.initialize();
  });
    
  afterEach(async () => {
    // Clean up test database
    if (database) {
      await database.close();
    }
        
    try {
      await fs.unlink(testDbPath);
    } catch (error) {
      // Ignore cleanup errors
    }
  });
    
  describe('Initialization', () => {
    test('should initialize database successfully', async () => {
      expect(database.isInitialized).toBe(true);
      expect(database.db).toBeTruthy();
    });
        
    test('should create all required tables', async () => {
      const tables = await database.all("SELECT name FROM sqlite_master WHERE type='table'");
      const tableNames = tables.map(table => table.name);
            
      expect(tableNames).toContain('plants');
      expect(tableNames).toContain('sensor_data');
      expect(tableNames).toContain('control_actions');
      expect(tableNames).toContain('alerts');
      expect(tableNames).toContain('system_config');
      expect(tableNames).toContain('users');
    });
        
    test('should create all required indices', async () => {
      const indices = await database.all("SELECT name FROM sqlite_master WHERE type='index'");
      const indexNames = indices.map(index => index.name);
            
      expect(indexNames).toContain('idx_sensor_data_timestamp');
      expect(indexNames).toContain('idx_sensor_data_sensor_id');
      expect(indexNames).toContain('idx_control_actions_timestamp');
      expect(indexNames).toContain('idx_alerts_created_at');
    });
  });
    
  describe('Sensor Data Operations', () => {
    const sampleReading = {
      sensor_id: 'temp_001',
      plant_id: 'plant_001',
      sensor_type: 'temperature',
      value: 23.5,
      unit: 'C',
      quality_score: 0.95,
      timestamp: new Date().toISOString()
    };
        
    test('should store sensor reading', async () => {
      const result = await database.storeSensorReading(sampleReading);
            
      expect(result).toBeTruthy();
      expect(result.id).toBeGreaterThan(0);
      expect(result.changes).toBe(1);
    });
        
    test('should retrieve latest sensor reading', async () => {
      await database.storeSensorReading(sampleReading);
            
      const reading = await database.getLatestSensorReading('temp_001');
            
      expect(reading).toBeTruthy();
      expect(reading.sensor_id).toBe('temp_001');
      expect(reading.value).toBe(23.5);
      expect(reading.unit).toBe('C');
    });
        
    test('should retrieve sensor data within time range', async () => {
      const startTime = new Date().toISOString();
            
      // Store multiple readings
      await database.storeSensorReading(sampleReading);
      await database.storeSensorReading({
        ...sampleReading,
        value: 24.0,
        timestamp: new Date().toISOString()
      });
            
      const endTime = new Date().toISOString();
            
      const readings = await database.getSensorData('temp_001', startTime, endTime);
            
      expect(readings).toHaveLength(2);
      expect(readings[0].value).toBe(24.0); // Latest first (DESC order)
      expect(readings[1].value).toBe(23.5);
    });
        
    test('should handle invalid sensor readings', async () => {
      const invalidReading = {
        sensor_id: null,
        value: 'invalid',
        timestamp: 'invalid-date'
      };
            
      await expect(database.storeSensorReading(invalidReading))
        .rejects.toThrow();
    });
  });
    
  describe('Control Actions', () => {
    const sampleAction = {
      controller_id: 'irrigation_001',
      plant_id: 'plant_001',
      action_type: 'activate',
      parameters: { duration: 30000, flow_rate: 50 },
      executed_by: 'system',
      execution_time: new Date().toISOString(),
      result_status: 'completed',
      result_message: 'Irrigation activated successfully'
    };
        
    test('should log control action', async () => {
      const result = await database.logControlAction(sampleAction);
            
      expect(result).toBeTruthy();
      expect(result.id).toBeGreaterThan(0);
      expect(result.changes).toBe(1);
    });
        
    test('should store parameters as JSON', async () => {
      await database.logControlAction(sampleAction);
            
      const actions = await database.all(
        'SELECT * FROM control_actions WHERE controller_id = ?',
        ['irrigation_001']
      );
            
      expect(actions).toHaveLength(1);
      const storedParameters = JSON.parse(actions[0].parameters);
      expect(storedParameters.duration).toBe(30000);
      expect(storedParameters.flow_rate).toBe(50);
    });
  });
    
  describe('Alerts', () => {
    const sampleAlert = {
      alert_type: 'temperature_high',
      severity: 'high',
      plant_id: 'plant_001',
      sensor_id: 'temp_001',
      message: 'Temperature exceeds safe limits',
      created_at: new Date().toISOString()
    };
        
    test('should create alert', async () => {
      const result = await database.createAlert(sampleAlert);
            
      expect(result).toBeTruthy();
      expect(result.id).toBeGreaterThan(0);
      expect(result.changes).toBe(1);
    });
        
    test('should retrieve active alerts', async () => {
      await database.createAlert(sampleAlert);
      await database.createAlert({
        ...sampleAlert,
        alert_type: 'humidity_low',
        severity: 'medium'
      });
            
      const activeAlerts = await database.getActiveAlerts();
            
      expect(activeAlerts).toHaveLength(2);
      expect(activeAlerts[0].severity).toBe('high'); // Ordered by severity DESC
      expect(activeAlerts[1].severity).toBe('medium');
    });
        
    test('should validate severity values', async () => {
      const invalidAlert = {
        ...sampleAlert,
        severity: 'invalid_severity'
      };
            
      await expect(database.createAlert(invalidAlert))
        .rejects.toThrow();
    });
  });
    
  describe('Database Performance', () => {
    test('should handle large number of sensor readings', async () => {
      const startTime = Date.now();
      const readings = [];
            
      // Generate 1000 test readings
      for (let i = 0; i < 1000; i++) {
        readings.push({
          sensor_id: `sensor_${i % 10}`,
          plant_id: 'plant_001',
          sensor_type: 'temperature',
          value: 20 + Math.random() * 10,
          unit: 'C',
          quality_score: 0.9 + Math.random() * 0.1,
          timestamp: new Date(Date.now() + i * 1000).toISOString()
        });
      }
            
      // Store all readings
      for (const reading of readings) {
        await database.storeSensorReading(reading);
      }
            
      const endTime = Date.now();
      const duration = endTime - startTime;
            
      // Should complete within reasonable time (adjust threshold as needed)
      expect(duration).toBeLessThan(5000); // 5 seconds
            
      // Verify all readings were stored
      const count = await database.get('SELECT COUNT(*) as count FROM sensor_data');
      expect(count.count).toBe(1000);
    });
        
    test('should efficiently query with indices', async () => {
      // Store test data
      for (let i = 0; i < 100; i++) {
        await database.storeSensorReading({
          sensor_id: 'temp_001',
          plant_id: 'plant_001',
          sensor_type: 'temperature',
          value: 20 + Math.random() * 10,
          unit: 'C',
          quality_score: 0.95,
          timestamp: new Date(Date.now() + i * 60000).toISOString()
        });
      }
            
      const startTime = Date.now();
            
      // Query recent data
      const recentData = await database.getSensorData(
        'temp_001',
        new Date(Date.now() - 30 * 60000).toISOString(), // Last 30 minutes
        new Date().toISOString()
      );
            
      const queryTime = Date.now() - startTime;
            
      // Query should be fast due to indices
      expect(queryTime).toBeLessThan(100); // 100ms
      expect(recentData.length).toBeGreaterThan(0);
    });
  });
    
  describe('Error Handling', () => {
    test('should handle database connection errors gracefully', async () => {
      const invalidDatabase = new DatabaseManager('/invalid/path/test.db');
            
      await expect(invalidDatabase.initialize())
        .rejects.toThrow();
    });
        
    test('should handle SQL injection attempts', async () => {
      const maliciousReading = {
        sensor_id: "'; DROP TABLE sensor_data; --",
        plant_id: 'plant_001',
        sensor_type: 'temperature',
        value: 23.5,
        unit: 'C',
        quality_score: 0.95,
        timestamp: new Date().toISOString()
      };
            
      // Should not cause SQL injection due to prepared statements
      await database.storeSensorReading(maliciousReading);
            
      // Verify table still exists and data is stored safely
      const reading = await database.getLatestSensorReading("'; DROP TABLE sensor_data; --");
      expect(reading).toBeTruthy();
      expect(reading.sensor_id).toBe("'; DROP TABLE sensor_data; --");
    });
  });
    
  describe('Database Maintenance', () => {
    test('should close database connection properly', async () => {
      await database.close();
            
      // Attempting to use database after close should fail
      await expect(database.storeSensorReading({
        sensor_id: 'test',
        sensor_type: 'temperature',
        value: 20,
        unit: 'C',
        timestamp: new Date().toISOString()
      })).rejects.toThrow();
    });
        
    test('should handle prepared statement finalization', async () => {
      // Store some data to ensure prepared statements are used
      await database.storeSensorReading({
        sensor_id: 'test',
        plant_id: 'plant_001',
        sensor_type: 'temperature',
        value: 20,
        unit: 'C',
        quality_score: 0.95,
        timestamp: new Date().toISOString()
      });
            
      // Close should finalize all prepared statements
      await expect(database.close()).resolves.not.toThrow();
    });
  });
});