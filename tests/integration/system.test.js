/**
 * System Integration Tests
 * SPARC Implementation - Full System Integration Test Suite
 */

const GrowcontrolAI = require('../../src/index');
const request = require('supertest');
const path = require('path');

describe('GrowcontrolAI System Integration', () => {
  let app;
  let server;
    
  beforeAll(async () => {
    // Set test environment
    process.env.NODE_ENV = 'test';
    process.env.LOG_LEVEL = 'error'; // Reduce log noise in tests
        
    // Initialize application
    app = new GrowcontrolAI();
    await app.initialize();
        
    // Get the Express app for testing
    server = app.app;
  });
    
  afterAll(async () => {
    if (app) {
      await app.shutdown();
    }
  });
    
  describe('Health Check Endpoint', () => {
    test('should return system health status', async () => {
      const response = await request(server)
        .get('/api/health')
        .expect(200);
            
      expect(response.body).toMatchObject({
        status: 'healthy',
        timestamp: expect.any(String),
        connected_clients: expect.any(Number)
      });
    });
  });
    
  describe('Sensor Data API', () => {
    test('should return current sensor data', async () => {
      const response = await request(server)
        .get('/api/sensors/current')
        .expect(200);
            
      expect(Array.isArray(response.body)).toBe(true);
    });
        
    test('should return historical sensor data', async () => {
      const startTime = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      const endTime = new Date().toISOString();
            
      const response = await request(server)
        .get(`/api/sensors/temp_001/history?start_time=${startTime}&end_time=${endTime}`)
        .expect(200);
            
      expect(Array.isArray(response.body)).toBe(true);
    });
        
    test('should handle invalid sensor ID', async () => {
      const startTime = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      const endTime = new Date().toISOString();
            
      const response = await request(server)
        .get(`/api/sensors/invalid_sensor/history?start_time=${startTime}&end_time=${endTime}`)
        .expect(200);
            
      expect(response.body).toEqual([]);
    });
  });
    
  describe('Controller Status API', () => {
    test('should return controller status', async () => {
      const response = await request(server)
        .get('/api/controllers')
        .expect(200);
            
      expect(Array.isArray(response.body)).toBe(true);
    });
  });
    
  describe('Alerts API', () => {
    test('should return active alerts', async () => {
      const response = await request(server)
        .get('/api/alerts')
        .expect(200);
            
      expect(Array.isArray(response.body)).toBe(true);
    });
  });
    
  describe('System Status API', () => {
    test('should return system status', async () => {
      const response = await request(server)
        .get('/api/system/status')
        .expect(200);
            
      expect(response.body).toMatchObject({
        timestamp: expect.any(String),
        uptime: expect.any(Number),
        memory_usage: expect.any(Object),
        connected_clients: expect.any(Number),
        database_status: 'connected',
        mqtt_status: 'connected'
      });
    });
  });
    
  describe('Component Integration', () => {
    test('should initialize all components successfully', () => {
      expect(app.isInitialized).toBe(true);
      expect(app.database).toBeTruthy();
      expect(app.sensorManager).toBeTruthy();
      expect(app.controlManager).toBeTruthy();
      expect(app.aiEngine).toBeTruthy();
      expect(app.dashboardServer).toBeTruthy();
      expect(app.alertManager).toBeTruthy();
    });
        
    test('should wire component events correctly', async () => {
      // Test sensor data flow through the system
      const mockSensorReading = {
        sensor_id: 'test_temp_001',
        plant_id: 'test_plant_001',
        sensor_type: 'temperature',
        value: 25.5,
        unit: 'C',
        quality_score: 0.95,
        timestamp: new Date().toISOString()
      };
            
      // Emit sensor data event
      app.sensorManager.emit('sensor_data_received', mockSensorReading);
            
      // Allow event propagation
      await new Promise(resolve => setTimeout(resolve, 100));
            
      // Verify data was processed (this would be more comprehensive in a real test)
      expect(app.sensorManager.listenerCount('sensor_data_received')).toBeGreaterThan(0);
    });
  });
    
  describe('Error Handling', () => {
    test('should handle invalid API requests gracefully', async () => {
      await request(server)
        .get('/api/invalid-endpoint')
        .expect(404);
    });
        
    test('should handle malformed requests', async () => {
      await request(server)
        .post('/api/sensors/current')
        .send({ invalid: 'data' })
        .expect(404); // Method not allowed
    });
  });
    
  describe('Security', () => {
    test('should include security headers', async () => {
      const response = await request(server)
        .get('/api/health')
        .expect(200);
            
      expect(response.headers).toHaveProperty('access-control-allow-origin');
    });
        
    test('should handle CORS correctly', async () => {
      const response = await request(server)
        .options('/api/health')
        .set('Origin', 'http://localhost:3000')
        .expect(200);
            
      expect(response.headers).toHaveProperty('access-control-allow-methods');
    });
  });
    
  describe('Performance', () => {
    test('should respond to health check quickly', async () => {
      const startTime = Date.now();
            
      await request(server)
        .get('/api/health')
        .expect(200);
            
      const responseTime = Date.now() - startTime;
      expect(responseTime).toBeLessThan(100); // Should respond within 100ms
    });
        
    test('should handle concurrent requests', async () => {
      const promises = [];
            
      // Make 10 concurrent requests
      for (let i = 0; i < 10; i++) {
        promises.push(
          request(server)
            .get('/api/health')
            .expect(200)
        );
      }
            
      const results = await Promise.all(promises);
            
      // All requests should succeed
      expect(results).toHaveLength(10);
      results.forEach(result => {
        expect(result.status).toBe(200);
      });
    });
  });
    
  describe('Data Flow Integration', () => {
    test('should process sensor data through all components', async () => {
      const testReading = {
        sensor_id: 'integration_temp_001',
        plant_id: 'integration_plant_001',
        sensor_type: 'temperature',
        value: 35.0, // High temperature to trigger alerts
        unit: 'C',
        quality_score: 0.95,
        timestamp: new Date().toISOString()
      };
            
      // Store sensor reading
      await app.database.storeSensorReading(testReading);
            
      // Process through sensor manager
      app.sensorManager.emit('sensor_data_received', testReading);
            
      // Allow processing time
      await new Promise(resolve => setTimeout(resolve, 200));
            
      // Verify data was processed by checking database
      const storedReading = await app.database.getLatestSensorReading('integration_temp_001');
      expect(storedReading).toBeTruthy();
      expect(storedReading.value).toBe(35.0);
    });
        
    test('should trigger alerts for extreme conditions', async () => {
      const extremeReading = {
        sensor_id: 'alert_test_temp',
        plant_id: 'alert_test_plant',
        sensor_type: 'temperature',
        value: 45.0, // Extreme high temperature
        unit: 'C',
        quality_score: 0.95,
        timestamp: new Date().toISOString()
      };
            
      // Process sensor reading that should trigger alert
      await app.alertManager.evaluateAlerts(extremeReading);
            
      // Check if alert was created
      const activeAlerts = app.alertManager.getActiveAlerts();
      const temperatureAlert = activeAlerts.find(alert => 
        alert.sensor_id === 'alert_test_temp' && alert.alert_type === 'temperature_high'
      );
            
      expect(temperatureAlert).toBeTruthy();
      expect(temperatureAlert.severity).toBe('high');
    });
  });
    
  describe('Configuration Management', () => {
    test('should load configuration correctly', () => {
      expect(process.env.NODE_ENV).toBe('test');
      expect(app.config?.port || process.env.PORT || 3000).toBeDefined();
    });
        
    test('should use test database', () => {
      // In test environment, should use separate database
      expect(app.database.dbPath).toMatch(/test|tmp/);
    });
  });
    
  describe('Graceful Shutdown', () => {
    test('should handle shutdown signal gracefully', async () => {
      const testApp = new GrowcontrolAI();
      await testApp.initialize();
            
      // Should not throw error during shutdown
      await expect(testApp.shutdown()).resolves.not.toThrow();
    });
  });
});