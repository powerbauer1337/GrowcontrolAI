/**
 * Sensor Manager - IoT Sensor Data Collection System
 * SPARC Implementation - Sensor Layer Component
 */

const mqtt = require('mqtt');
const EventEmitter = require('events');
const cron = require('node-cron');

class SensorManager extends EventEmitter {
  constructor(database, logger) {
    super();
    this.database = database;
    this.logger = logger;
    this.mqttClient = null;
    this.sensors = new Map();
    this.dataBuffer = [];
    this.isInitialized = false;
    this.isCollecting = false;
        
    // Configuration
    this.config = {
      mqttBroker: process.env.MQTT_BROKER_URL || 'mqtt://localhost:1883',
      bufferSize: 1000,
      batchSaveInterval: 10000, // 10 seconds
      sensorTimeout: 30000, // 30 seconds
      topics: {
        sensorData: 'growcontrol/sensors/+/data',
        sensorStatus: 'growcontrol/sensors/+/status'
      }
    };
        
    // Sensor validation ranges
    this.validationRanges = {
      temperature: { min: -10, max: 60, unit: 'C' },
      humidity: { min: 0, max: 100, unit: '%' },
      soil_moisture: { min: 0, max: 100, unit: '%' },
      light_intensity: { min: 0, max: 100000, unit: 'lux' },
      ph_level: { min: 0, max: 14, unit: 'pH' },
      co2_concentration: { min: 0, max: 5000, unit: 'ppm' }
    };
  }
    
  /**
     * Initialize sensor manager
     */
  async initialize() {
    try {
      this.logger.info('Initializing sensor manager...');
            
      // Connect to MQTT broker
      await this.connectMQTT();
            
      // Load sensor configurations
      await this.loadSensorConfigurations();
            
      // Set up periodic tasks
      this.setupPeriodicTasks();
            
      this.isInitialized = true;
      this.logger.info('Sensor manager initialized successfully');
            
    } catch (error) {
      this.logger.error('Failed to initialize sensor manager:', error);
      throw error;
    }
  }
    
  /**
     * Connect to MQTT broker
     */
  connectMQTT() {
    return new Promise((resolve, reject) => {
      this.mqttClient = mqtt.connect(this.config.mqttBroker, {
        clientId: `growcontrol_sensor_manager_${Date.now()}`,
        clean: true,
        connectTimeout: 30000,
        reconnectPeriod: 1000
      });
            
      this.mqttClient.on('connect', () => {
        this.logger.info('Connected to MQTT broker');
                
        // Subscribe to sensor topics
        Object.values(this.config.topics).forEach(topic => {
          this.mqttClient.subscribe(topic, (err) => {
            if (err) {
              this.logger.error(`Failed to subscribe to topic ${topic}:`, err);
            } else {
              this.logger.info(`Subscribed to topic: ${topic}`);
            }
          });
        });
                
        resolve();
      });
            
      this.mqttClient.on('error', (error) => {
        this.logger.error('MQTT connection error:', error);
        reject(error);
      });
            
      this.mqttClient.on('message', (topic, message) => {
        this.handleMQTTMessage(topic, message);
      });
            
      this.mqttClient.on('disconnect', () => {
        this.logger.warn('Disconnected from MQTT broker');
      });
            
      this.mqttClient.on('reconnect', () => {
        this.logger.info('Reconnecting to MQTT broker...');
      });
    });
  }
    
  /**
     * Handle incoming MQTT messages
     */
  handleMQTTMessage(topic, message) {
    try {
      const topicParts = topic.split('/');
      const sensorId = topicParts[2];
      const messageType = topicParts[3];
            
      if (messageType === 'data') {
        const data = JSON.parse(message.toString());
        this.processSensorData(sensorId, data);
      } else if (messageType === 'status') {
        const status = JSON.parse(message.toString());
        this.processSensorStatus(sensorId, status);
      }
            
    } catch (error) {
      this.logger.error('Error processing MQTT message:', error);
    }
  }
    
  /**
     * Process incoming sensor data
     */
  processSensorData(sensorId, data) {
    try {
      const reading = {
        sensor_id: sensorId,
        sensor_type: data.type,
        value: parseFloat(data.value),
        unit: data.unit,
        plant_id: data.plant_id,
        timestamp: data.timestamp || new Date().toISOString(),
        quality_score: this.calculateQualityScore(data)
      };
            
      // Validate reading
      if (!this.validateSensorReading(reading)) {
        this.logger.warn(`Invalid sensor reading from ${sensorId}:`, reading);
        return;
      }
            
      // Update sensor status
      this.updateSensorStatus(sensorId, 'online');
            
      // Add to buffer
      this.dataBuffer.push(reading);
            
      // Emit event for real-time processing
      this.emit('sensor_data_received', reading);
            
      // Check if immediate action is required
      if (this.requiresImmediateAction(reading)) {
        this.emit('immediate_action_required', reading);
      }
            
    } catch (error) {
      this.logger.error(`Error processing sensor data from ${sensorId}:`, error);
    }
  }
    
  /**
     * Validate sensor reading
     */
  validateSensorReading(reading) {
    const range = this.validationRanges[reading.sensor_type];
        
    if (!range) {
      this.logger.warn(`Unknown sensor type: ${reading.sensor_type}`);
      return false;
    }
        
    if (reading.value < range.min || reading.value > range.max) {
      this.logger.warn(`Sensor value out of range: ${reading.value} ${reading.unit} (expected ${range.min}-${range.max})`);
      return false;
    }
        
    if (reading.unit !== range.unit) {
      this.logger.warn(`Sensor unit mismatch: expected ${range.unit}, got ${reading.unit}`);
      return false;
    }
        
    return true;
  }
    
  /**
     * Calculate data quality score
     */
  calculateQualityScore(data) {
    let score = 1.0;
        
    // Reduce score for missing timestamp
    if (!data.timestamp) {
      score -= 0.1;
    }
        
    // Reduce score for missing plant_id
    if (!data.plant_id) {
      score -= 0.1;
    }
        
    // Reduce score for low battery (if reported)
    if (data.battery_level && data.battery_level < 20) {
      score -= 0.2;
    }
        
    // Reduce score for poor signal quality (if reported)
    if (data.signal_strength && data.signal_strength < -80) {
      score -= 0.1;
    }
        
    return Math.max(0.0, Math.min(1.0, score));
  }
    
  /**
     * Check if reading requires immediate action
     */
  requiresImmediateAction(reading) {
    const criticalThresholds = {
      temperature: { min: 5, max: 45 },
      humidity: { min: 20, max: 90 },
      soil_moisture: { min: 10, max: 95 },
      ph_level: { min: 5.5, max: 8.0 }
    };
        
    const threshold = criticalThresholds[reading.sensor_type];
        
    if (threshold) {
      return reading.value < threshold.min || reading.value > threshold.max;
    }
        
    return false;
  }
    
  /**
     * Process sensor status updates
     */
  processSensorStatus(sensorId, status) {
    this.updateSensorStatus(sensorId, status.status, status);
        
    if (status.status === 'error') {
      this.logger.error(`Sensor ${sensorId} reported error:`, status.message);
      this.emit('sensor_error', { sensor_id: sensorId, status });
    }
  }
    
  /**
     * Update sensor status
     */
  updateSensorStatus(sensorId, status, details = {}) {
    const now = new Date().toISOString();
        
    if (!this.sensors.has(sensorId)) {
      this.sensors.set(sensorId, {
        id: sensorId,
        status: 'unknown',
        last_seen: null,
        created_at: now
      });
    }
        
    const sensor = this.sensors.get(sensorId);
    sensor.status = status;
    sensor.last_seen = now;
    sensor.updated_at = now;
        
    // Add additional details
    Object.assign(sensor, details);
        
    this.emit('sensor_status_updated', sensor);
  }
    
  /**
     * Load sensor configurations
     */
  async loadSensorConfigurations() {
    // In a real implementation, this would load from database or config file
    const defaultSensors = [
      { id: 'temp_001', type: 'temperature', plant_id: 'plant_001' },
      { id: 'humid_001', type: 'humidity', plant_id: 'plant_001' },
      { id: 'soil_001', type: 'soil_moisture', plant_id: 'plant_001' },
      { id: 'light_001', type: 'light_intensity', plant_id: 'plant_001' }
    ];
        
    defaultSensors.forEach(config => {
      this.sensors.set(config.id, {
        ...config,
        status: 'offline',
        last_seen: null,
        created_at: new Date().toISOString()
      });
    });
        
    this.logger.info(`Loaded ${this.sensors.size} sensor configurations`);
  }
    
  /**
     * Setup periodic tasks
     */
  setupPeriodicTasks() {
    // Batch save sensor data every 10 seconds
    setInterval(() => {
      this.batchSaveSensorData();
    }, this.config.batchSaveInterval);
        
    // Check sensor health every minute
    cron.schedule('* * * * *', () => {
      this.checkSensorHealth();
    });
        
    // Cleanup old buffer data every hour
    cron.schedule('0 * * * *', () => {
      this.cleanupBufferData();
    });
  }
    
  /**
     * Batch save sensor data to database
     */
  async batchSaveSensorData() {
    if (this.dataBuffer.length === 0) {
      return;
    }
        
    const batchData = this.dataBuffer.splice(0);
        
    try {
      for (const reading of batchData) {
        await this.database.storeSensorReading(reading);
      }
            
      this.logger.debug(`Saved ${batchData.length} sensor readings to database`);
            
    } catch (error) {
      this.logger.error('Failed to save sensor data batch:', error);
      // Put data back in buffer for retry
      this.dataBuffer.unshift(...batchData);
    }
  }
    
  /**
     * Check sensor health and detect offline sensors
     */
  checkSensorHealth() {
    const now = Date.now();
    const timeoutThreshold = now - this.config.sensorTimeout;
        
    for (const [sensorId, sensor] of this.sensors) {
      if (sensor.last_seen) {
        const lastSeenTime = new Date(sensor.last_seen).getTime();
                
        if (lastSeenTime < timeoutThreshold && sensor.status !== 'offline') {
          this.updateSensorStatus(sensorId, 'offline');
          this.logger.warn(`Sensor ${sensorId} appears to be offline`);
          this.emit('sensor_timeout', sensor);
        }
      }
    }
  }
    
  /**
     * Cleanup old buffer data
     */
  cleanupBufferData() {
    if (this.dataBuffer.length > this.config.bufferSize) {
      const excess = this.dataBuffer.length - this.config.bufferSize;
      this.dataBuffer.splice(0, excess);
      this.logger.debug(`Cleaned up ${excess} old buffer entries`);
    }
  }
    
  /**
     * Start data collection
     */
  async startDataCollection() {
    if (!this.isInitialized) {
      throw new Error('Sensor manager not initialized');
    }
        
    this.isCollecting = true;
    this.logger.info('Started sensor data collection');
  }
    
  /**
     * Stop data collection
     */
  async stop() {
    this.isCollecting = false;
        
    if (this.mqttClient) {
      await new Promise((resolve) => {
        this.mqttClient.end(resolve);
      });
    }
        
    // Save any remaining buffer data
    await this.batchSaveSensorData();
        
    this.logger.info('Sensor manager stopped');
  }
    
  /**
     * Get sensor status
     */
  getSensorStatus(sensorId) {
    return this.sensors.get(sensorId);
  }
    
  /**
     * Get all sensors
     */
  getAllSensors() {
    return Array.from(this.sensors.values());
  }
    
  /**
     * Get latest sensor reading from database
     */
  async getLatestReading(sensorId) {
    return this.database.getLatestSensorReading(sensorId);
  }
    
  /**
     * Get sensor data history from database
     */
  async getSensorHistory(sensorId, startTime, endTime) {
    return this.database.getSensorData(sensorId, startTime, endTime);
  }
}

module.exports = SensorManager;