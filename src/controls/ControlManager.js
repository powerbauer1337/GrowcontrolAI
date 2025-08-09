/**
 * Control Manager - Automated Control System
 * SPARC Implementation - Control Layer Component
 */

const EventEmitter = require('events');
const cron = require('node-cron');

class ControlManager extends EventEmitter {
  constructor(database, logger) {
    super();
    this.database = database;
    this.logger = logger;
    this.controllers = new Map();
    this.controlRules = new Map();
    this.manualOverrides = new Map();
    this.safetyInterlocks = new Map();
    this.isInitialized = false;
    this.isMonitoring = false;
        
    // Configuration
    this.config = {
      safetyCheckInterval: 5000, // 5 seconds
      maxControlFrequency: 60000, // 1 minute minimum between same control actions
      emergencyShutdownThreshold: 30000, // 30 seconds for emergency response
      controlActionTimeout: 10000 // 10 seconds timeout for control actions
    };
        
    // Control action history for frequency limiting
    this.actionHistory = new Map();
  }
    
  /**
     * Initialize control manager
     */
  async initialize() {
    try {
      this.logger.info('Initializing control manager...');
            
      // Load controller configurations
      await this.loadControllerConfigurations();
            
      // Load control rules
      await this.loadControlRules();
            
      // Setup safety interlocks
      this.setupSafetyInterlocks();
            
      // Setup periodic safety checks
      this.setupPeriodicTasks();
            
      this.isInitialized = true;
      this.logger.info('Control manager initialized successfully');
            
    } catch (error) {
      this.logger.error('Failed to initialize control manager:', error);
      throw error;
    }
  }
    
  /**
     * Load controller configurations
     */
  async loadControllerConfigurations() {
    // In a real implementation, this would load from database or config file
    const defaultControllers = [
      {
        id: 'irrigation_001',
        type: 'irrigation',
        plant_id: 'plant_001',
        gpio_pin: 18,
        max_duration: 300000, // 5 minutes max
        cooldown_period: 1800000 // 30 minutes cooldown
      },
      {
        id: 'fan_001',
        type: 'ventilation',
        plant_id: 'plant_001',
        gpio_pin: 19,
        max_duration: 3600000, // 1 hour max
        cooldown_period: 300000 // 5 minutes cooldown
      },
      {
        id: 'light_001',
        type: 'lighting',
        plant_id: 'plant_001',
        gpio_pin: 20,
        max_duration: 43200000, // 12 hours max
        cooldown_period: 600000 // 10 minutes cooldown
      },
      {
        id: 'heater_001',
        type: 'heating',
        plant_id: 'plant_001',
        gpio_pin: 21,
        max_duration: 1800000, // 30 minutes max
        cooldown_period: 600000 // 10 minutes cooldown
      }
    ];
        
    defaultControllers.forEach(config => {
      this.controllers.set(config.id, {
        ...config,
        status: 'idle',
        last_action: null,
        total_runtime: 0,
        error_count: 0,
        created_at: new Date().toISOString()
      });
    });
        
    this.logger.info(`Loaded ${this.controllers.size} controller configurations`);
  }
    
  /**
     * Load control rules
     */
  async loadControlRules() {
    const defaultRules = [
      {
        id: 'irrigation_soil_moisture',
        name: 'Soil Moisture Irrigation',
        sensor_type: 'soil_moisture',
        condition: { operator: 'less_than', threshold: 30 },
        action: {
          controller_id: 'irrigation_001',
          action_type: 'activate',
          duration: 30000, // 30 seconds
          parameters: { flow_rate: 50 }
        },
        priority: 'high',
        enabled: true
      },
      {
        id: 'ventilation_temperature',
        name: 'Temperature Ventilation',
        sensor_type: 'temperature',
        condition: { operator: 'greater_than', threshold: 28 },
        action: {
          controller_id: 'fan_001',
          action_type: 'activate',
          duration: 600000, // 10 minutes
          parameters: { speed: 75 }
        },
        priority: 'medium',
        enabled: true
      },
      {
        id: 'heating_temperature',
        name: 'Temperature Heating',
        sensor_type: 'temperature',
        condition: { operator: 'less_than', threshold: 18 },
        action: {
          controller_id: 'heater_001',
          action_type: 'activate',
          duration: 900000, // 15 minutes
          parameters: { temperature: 22 }
        },
        priority: 'high',
        enabled: true
      },
      {
        id: 'lighting_schedule',
        name: 'Daily Light Cycle',
        sensor_type: 'time',
        condition: { operator: 'time_range', start: '06:00', end: '20:00' },
        action: {
          controller_id: 'light_001',
          action_type: 'activate',
          duration: null, // Until end time
          parameters: { intensity: 80 }
        },
        priority: 'medium',
        enabled: true
      }
    ];
        
    defaultRules.forEach(rule => {
      this.controlRules.set(rule.id, rule);
    });
        
    this.logger.info(`Loaded ${this.controlRules.size} control rules`);
  }
    
  /**
     * Setup safety interlocks
     */
  setupSafetyInterlocks() {
    // Emergency temperature shutdown
    this.safetyInterlocks.set('emergency_temp_high', {
      sensor_type: 'temperature',
      condition: { operator: 'greater_than', threshold: 50 },
      action: 'emergency_shutdown',
      message: 'Emergency shutdown due to high temperature'
    });
        
    // Emergency temperature shutdown (low)
    this.safetyInterlocks.set('emergency_temp_low', {
      sensor_type: 'temperature',
      condition: { operator: 'less_than', threshold: 0 },
      action: 'emergency_shutdown',
      message: 'Emergency shutdown due to freezing temperature'
    });
        
    // Water overflow protection
    this.safetyInterlocks.set('water_overflow', {
      sensor_type: 'soil_moisture',
      condition: { operator: 'greater_than', threshold: 95 },
      action: 'disable_irrigation',
      message: 'Irrigation disabled due to potential overflow'
    });
  }
    
  /**
     * Process sensor data for control decisions
     */
  async processSensorData(sensorReading) {
    try {
      // Check safety interlocks first
      await this.checkSafetyInterlocks(sensorReading);
            
      // Process control rules
      await this.evaluateControlRules(sensorReading);
            
    } catch (error) {
      this.logger.error('Error processing sensor data for control:', error);
    }
  }
    
  /**
     * Check safety interlocks
     */
  async checkSafetyInterlocks(sensorReading) {
    for (const [interlockId, interlock] of this.safetyInterlocks) {
      if (interlock.sensor_type === sensorReading.sensor_type) {
        if (this.evaluateCondition(sensorReading.value, interlock.condition)) {
          await this.triggerSafetyInterlock(interlockId, interlock, sensorReading);
        }
      }
    }
  }
    
  /**
     * Trigger safety interlock
     */
  async triggerSafetyInterlock(interlockId, interlock, sensorReading) {
    this.logger.error(`Safety interlock triggered: ${interlockId} - ${interlock.message}`);
        
    switch (interlock.action) {
      case 'emergency_shutdown':
        await this.emergencyShutdown(interlock.message);
        break;
      case 'disable_irrigation':
        await this.disableController('irrigation_001', interlock.message);
        break;
      default:
        this.logger.warn(`Unknown safety interlock action: ${interlock.action}`);
    }
        
    // Emit safety event
    this.emit('safety_interlock_triggered', {
      interlock_id: interlockId,
      sensor_reading: sensorReading,
      message: interlock.message
    });
  }
    
  /**
     * Emergency shutdown all controllers
     */
  async emergencyShutdown(reason) {
    this.logger.error(`EMERGENCY SHUTDOWN: ${reason}`);
        
    const shutdownPromises = [];
        
    for (const [controllerId, controller] of this.controllers) {
      if (controller.status === 'active') {
        shutdownPromises.push(this.executeControlAction({
          controller_id: controllerId,
          action_type: 'deactivate',
          reason: `Emergency shutdown: ${reason}`,
          priority: 'emergency'
        }));
      }
    }
        
    await Promise.all(shutdownPromises);
        
    this.emit('emergency_shutdown', { reason });
  }
    
  /**
     * Evaluate control rules
     */
  async evaluateControlRules(sensorReading) {
    for (const [ruleId, rule] of this.controlRules) {
      if (!rule.enabled) {
        continue;
      }
            
      if (rule.sensor_type === sensorReading.sensor_type) {
        if (this.evaluateCondition(sensorReading.value, rule.condition)) {
          // Check if controller is available
          const controller = this.controllers.get(rule.action.controller_id);
          if (!controller) {
            this.logger.warn(`Controller not found: ${rule.action.controller_id}`);
            continue;
          }
                    
          // Check manual overrides
          if (this.manualOverrides.has(rule.action.controller_id)) {
            this.logger.info(`Control action blocked by manual override: ${rule.action.controller_id}`);
            continue;
          }
                    
          // Check action frequency limits
          if (!this.checkActionFrequency(rule.action.controller_id)) {
            this.logger.info(`Control action rate limited: ${rule.action.controller_id}`);
            continue;
          }
                    
          // Execute control action
          await this.executeControlAction({
            ...rule.action,
            rule_id: ruleId,
            plant_id: sensorReading.plant_id,
            trigger_sensor: sensorReading.sensor_id,
            trigger_value: sensorReading.value
          });
        }
      }
    }
  }
    
  /**
     * Evaluate condition
     */
  evaluateCondition(value, condition) {
    switch (condition.operator) {
      case 'greater_than':
        return value > condition.threshold;
      case 'less_than':
        return value < condition.threshold;
      case 'equals':
        return value === condition.threshold;
      case 'between':
        return value >= condition.min && value <= condition.max;
      case 'time_range':
        return this.isWithinTimeRange(condition.start, condition.end);
      default:
        this.logger.warn(`Unknown condition operator: ${condition.operator}`);
        return false;
    }
  }
    
  /**
     * Check if current time is within specified range
     */
  isWithinTimeRange(startTime, endTime) {
    const now = new Date();
    const currentTime = now.getHours() * 60 + now.getMinutes();
        
    const start = this.parseTime(startTime);
    const end = this.parseTime(endTime);
        
    if (start <= end) {
      return currentTime >= start && currentTime <= end;
    } else {
      // Handle overnight ranges (e.g., 22:00 to 06:00)
      return currentTime >= start || currentTime <= end;
    }
  }
    
  /**
     * Parse time string to minutes
     */
  parseTime(timeStr) {
    const [hours, minutes] = timeStr.split(':').map(Number);
    return hours * 60 + minutes;
  }
    
  /**
     * Check action frequency limits
     */
  checkActionFrequency(controllerId) {
    const now = Date.now();
    const lastAction = this.actionHistory.get(controllerId);
        
    if (lastAction && (now - lastAction) < this.config.maxControlFrequency) {
      return false;
    }
        
    return true;
  }
    
  /**
     * Execute control action
     */
  async executeControlAction(action) {
    try {
      const controller = this.controllers.get(action.controller_id);
      if (!controller) {
        throw new Error(`Controller not found: ${action.controller_id}`);
      }
            
      this.logger.info(`Executing control action: ${action.action_type} on ${action.controller_id}`);
            
      // Update controller status
      controller.status = action.action_type === 'activate' ? 'active' : 'idle';
      controller.last_action = new Date().toISOString();
            
      // Record action history for frequency limiting
      this.actionHistory.set(action.controller_id, Date.now());
            
      // Simulate control execution (in real implementation, this would interface with hardware)
      const result = await this.simulateControlExecution(controller, action);
            
      // Log action to database
      await this.database.logControlAction({
        controller_id: action.controller_id,
        plant_id: action.plant_id,
        action_type: action.action_type,
        parameters: action.parameters,
        executed_by: action.executed_by || 'system',
        execution_time: new Date().toISOString(),
        result_status: result.success ? 'completed' : 'failed',
        result_message: result.message
      });
            
      // Emit event
      this.emit('control_action_executed', {
        ...action,
        result,
        timestamp: new Date().toISOString()
      });
            
      // Schedule deactivation if duration is specified
      if (action.duration && action.action_type === 'activate') {
        setTimeout(async () => {
          await this.executeControlAction({
            controller_id: action.controller_id,
            action_type: 'deactivate',
            plant_id: action.plant_id,
            reason: 'Scheduled deactivation'
          });
        }, action.duration);
      }
            
      return result;
            
    } catch (error) {
      this.logger.error(`Failed to execute control action:`, error);
            
      // Log failed action
      await this.database.logControlAction({
        controller_id: action.controller_id,
        plant_id: action.plant_id,
        action_type: action.action_type,
        parameters: action.parameters,
        executed_by: action.executed_by || 'system',
        execution_time: new Date().toISOString(),
        result_status: 'failed',
        result_message: error.message
      });
            
      throw error;
    }
  }
    
  /**
     * Simulate control execution (replace with real hardware interface)
     */
  async simulateControlExecution(controller, action) {
    // Simulate execution delay
    await new Promise(resolve => setTimeout(resolve, 1000));
        
    // Simulate success/failure based on controller reliability
    const successRate = 0.95; // 95% success rate
    const success = Math.random() < successRate;
        
    if (success) {
      return {
        success: true,
        message: `${action.action_type} completed successfully`,
        execution_time: Date.now()
      };
    } else {
      controller.error_count += 1;
      return {
        success: false,
        message: `${action.action_type} failed - hardware error`,
        execution_time: Date.now(),
        error_code: 'HARDWARE_ERROR'
      };
    }
  }
    
  /**
     * Process AI recommendations
     */
  async processRecommendation(recommendation) {
    try {
      this.logger.info(`Processing AI recommendation: ${recommendation.type}`);
            
      // Validate recommendation
      if (recommendation.confidence < 0.7) {
        this.logger.info(`Skipping low-confidence AI recommendation: ${recommendation.confidence}`);
        return;
      }
            
      // Execute recommended action
      await this.executeControlAction({
        ...recommendation.action,
        executed_by: 'ai_engine',
        ai_confidence: recommendation.confidence,
        ai_reasoning: recommendation.reasoning
      });
            
    } catch (error) {
      this.logger.error('Failed to process AI recommendation:', error);
    }
  }
    
  /**
     * Set manual override
     */
  setManualOverride(controllerId, reason, duration = null) {
    this.manualOverrides.set(controllerId, {
      reason,
      created_at: new Date().toISOString(),
      expires_at: duration ? new Date(Date.now() + duration).toISOString() : null
    });
        
    this.logger.info(`Manual override set for ${controllerId}: ${reason}`);
        
    // Auto-clear override if duration is specified
    if (duration) {
      setTimeout(() => {
        this.clearManualOverride(controllerId);
      }, duration);
    }
        
    this.emit('manual_override_set', { controller_id: controllerId, reason });
  }
    
  /**
     * Clear manual override
     */
  clearManualOverride(controllerId) {
    if (this.manualOverrides.delete(controllerId)) {
      this.logger.info(`Manual override cleared for ${controllerId}`);
      this.emit('manual_override_cleared', { controller_id: controllerId });
    }
  }
    
  /**
     * Disable controller
     */
  async disableController(controllerId, reason) {
    const controller = this.controllers.get(controllerId);
    if (controller) {
      controller.status = 'disabled';
      controller.disabled_reason = reason;
      controller.disabled_at = new Date().toISOString();
            
      this.logger.warn(`Controller disabled: ${controllerId} - ${reason}`);
      this.emit('controller_disabled', { controller_id: controllerId, reason });
    }
  }
    
  /**
     * Setup periodic tasks
     */
  setupPeriodicTasks() {
    // Safety checks every 5 seconds
    setInterval(() => {
      this.performSafetyChecks();
    }, this.config.safetyCheckInterval);
        
    // Clear expired manual overrides every minute
    cron.schedule('* * * * *', () => {
      this.clearExpiredOverrides();
    });
  }
    
  /**
     * Perform periodic safety checks
     */
  performSafetyChecks() {
    // Check for controllers running too long
    for (const [controllerId, controller] of this.controllers) {
      if (controller.status === 'active' && controller.max_duration) {
        const actionTime = new Date(controller.last_action).getTime();
        const now = Date.now();
                
        if (now - actionTime > controller.max_duration) {
          this.logger.warn(`Controller ${controllerId} running too long, forcing deactivation`);
          this.executeControlAction({
            controller_id: controllerId,
            action_type: 'deactivate',
            reason: 'Maximum duration exceeded'
          });
        }
      }
    }
  }
    
  /**
     * Clear expired manual overrides
     */
  clearExpiredOverrides() {
    const now = new Date().toISOString();
        
    for (const [controllerId, override] of this.manualOverrides) {
      if (override.expires_at && override.expires_at <= now) {
        this.clearManualOverride(controllerId);
      }
    }
  }
    
  /**
     * Start monitoring
     */
  async startMonitoring() {
    if (!this.isInitialized) {
      throw new Error('Control manager not initialized');
    }
        
    this.isMonitoring = true;
    this.logger.info('Started control system monitoring');
  }
    
  /**
     * Stop control manager
     */
  async stop() {
    this.isMonitoring = false;
        
    // Deactivate all active controllers
    const deactivationPromises = [];
        
    for (const [controllerId, controller] of this.controllers) {
      if (controller.status === 'active') {
        deactivationPromises.push(this.executeControlAction({
          controller_id: controllerId,
          action_type: 'deactivate',
          reason: 'System shutdown'
        }));
      }
    }
        
    await Promise.all(deactivationPromises);
        
    this.logger.info('Control manager stopped');
  }
    
  /**
     * Get controller status
     */
  getControllerStatus(controllerId) {
    return this.controllers.get(controllerId);
  }
    
  /**
     * Get all controllers
     */
  getAllControllers() {
    return Array.from(this.controllers.values());
  }
    
  /**
     * Get control rules
     */
  getControlRules() {
    return Array.from(this.controlRules.values());
  }
    
  /**
     * Get manual overrides
     */
  getManualOverrides() {
    return Object.fromEntries(this.manualOverrides);
  }
}

module.exports = ControlManager;