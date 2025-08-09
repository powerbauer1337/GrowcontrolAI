/**
 * Alert Manager - Event-Driven Notification System
 * SPARC Implementation - Alert Component
 */

const EventEmitter = require('events');
const cron = require('node-cron');

class AlertManager extends EventEmitter {
  constructor(database, logger) {
    super();
    this.database = database;
    this.logger = logger;
    this.alertRules = new Map();
    this.activeAlerts = new Map();
    this.notificationChannels = new Map();
    this.alertHistory = new Map();
    this.isInitialized = false;
        
    // Configuration
    this.config = {
      maxActiveAlerts: 1000,
      alertCooldownPeriod: 300000, // 5 minutes
      escalationInterval: 1800000, // 30 minutes
      historyRetentionDays: 30,
      notificationRetryAttempts: 3,
      notificationRetryDelay: 5000
    };
        
    // Alert severity levels
    this.severityLevels = {
      low: { priority: 1, color: '#28a745', escalation_time: null },
      medium: { priority: 2, color: '#ffc107', escalation_time: 1800000 },
      high: { priority: 3, color: '#fd7e14', escalation_time: 900000 },
      critical: { priority: 4, color: '#dc3545', escalation_time: 300000 }
    };
  }
    
  /**
     * Initialize alert manager
     */
  async initialize() {
    try {
      this.logger.info('Initializing alert manager...');
            
      // Load alert rules
      await this.loadAlertRules();
            
      // Initialize notification channels
      await this.initializeNotificationChannels();
            
      // Load active alerts from database
      await this.loadActiveAlerts();
            
      // Setup periodic tasks
      this.setupPeriodicTasks();
            
      this.isInitialized = true;
      this.logger.info('Alert manager initialized successfully');
            
    } catch (error) {
      this.logger.error('Failed to initialize alert manager:', error);
      throw error;
    }
  }
    
  /**
     * Load alert rules configuration
     */
  async loadAlertRules() {
    const defaultRules = [
      {
        id: 'temperature_high',
        name: 'High Temperature Alert',
        description: 'Temperature exceeds safe limits',
        sensor_types: ['temperature'],
        condition: {
          operator: 'greater_than',
          threshold: 35,
          duration: 300000 // 5 minutes
        },
        severity: 'high',
        cooldown_period: 600000, // 10 minutes
        notification_channels: ['console', 'database'],
        auto_acknowledge: false,
        enabled: true
      },
      {
        id: 'temperature_low',
        name: 'Low Temperature Alert',
        description: 'Temperature below safe limits',
        sensor_types: ['temperature'],
        condition: {
          operator: 'less_than',
          threshold: 10,
          duration: 300000 // 5 minutes
        },
        severity: 'high',
        cooldown_period: 600000, // 10 minutes
        notification_channels: ['console', 'database'],
        auto_acknowledge: false,
        enabled: true
      },
      {
        id: 'soil_moisture_low',
        name: 'Low Soil Moisture Alert',
        description: 'Soil moisture levels are critically low',
        sensor_types: ['soil_moisture'],
        condition: {
          operator: 'less_than',
          threshold: 20,
          duration: 600000 // 10 minutes
        },
        severity: 'medium',
        cooldown_period: 1800000, // 30 minutes
        notification_channels: ['console', 'database'],
        auto_acknowledge: true,
        enabled: true
      },
      {
        id: 'humidity_high',
        name: 'High Humidity Alert',
        description: 'Humidity levels may promote fungal growth',
        sensor_types: ['humidity'],
        condition: {
          operator: 'greater_than',
          threshold: 85,
          duration: 1800000 // 30 minutes
        },
        severity: 'medium',
        cooldown_period: 3600000, // 1 hour
        notification_channels: ['console', 'database'],
        auto_acknowledge: false,
        enabled: true
      },
      {
        id: 'sensor_offline',
        name: 'Sensor Offline Alert',
        description: 'Sensor has stopped reporting data',
        sensor_types: ['all'],
        condition: {
          operator: 'no_data',
          threshold: null,
          duration: 900000 // 15 minutes
        },
        severity: 'medium',
        cooldown_period: 1800000, // 30 minutes
        notification_channels: ['console', 'database'],
        auto_acknowledge: false,
        enabled: true
      },
      {
        id: 'ph_level_extreme',
        name: 'Extreme pH Level Alert',
        description: 'pH level is outside acceptable range',
        sensor_types: ['ph_level'],
        condition: {
          operator: 'outside_range',
          threshold: { min: 5.5, max: 8.0 },
          duration: 900000 // 15 minutes
        },
        severity: 'high',
        cooldown_period: 1800000, // 30 minutes
        notification_channels: ['console', 'database'],
        auto_acknowledge: false,
        enabled: true
      },
      {
        id: 'control_failure',
        name: 'Control System Failure',
        description: 'Automated control system has failed',
        sensor_types: ['system'],
        condition: {
          operator: 'equals',
          threshold: 'failure',
          duration: 0
        },
        severity: 'critical',
        cooldown_period: 300000, // 5 minutes
        notification_channels: ['console', 'database'],
        auto_acknowledge: false,
        enabled: true
      }
    ];
        
    defaultRules.forEach(rule => {
      this.alertRules.set(rule.id, {
        ...rule,
        created_at: new Date().toISOString(),
        last_triggered: null,
        trigger_count: 0
      });
    });
        
    this.logger.info(`Loaded ${this.alertRules.size} alert rules`);
  }
    
  /**
     * Initialize notification channels
     */
  async initializeNotificationChannels() {
    // Console notification channel
    this.notificationChannels.set('console', {
      type: 'console',
      enabled: true,
      send: (alert) => this.sendConsoleNotification(alert)
    });
        
    // Database notification channel
    this.notificationChannels.set('database', {
      type: 'database',
      enabled: true,
      send: (alert) => this.sendDatabaseNotification(alert)
    });
        
    // Email notification channel (placeholder)
    this.notificationChannels.set('email', {
      type: 'email',
      enabled: process.env.EMAIL_ENABLED === 'true',
      config: {
        smtp_host: process.env.SMTP_HOST,
        smtp_port: process.env.SMTP_PORT,
        smtp_user: process.env.SMTP_USER,
        smtp_pass: process.env.SMTP_PASS,
        from_address: process.env.EMAIL_FROM
      },
      send: (alert) => this.sendEmailNotification(alert)
    });
        
    // SMS notification channel (placeholder)
    this.notificationChannels.set('sms', {
      type: 'sms',
      enabled: process.env.SMS_ENABLED === 'true',
      config: {
        api_key: process.env.SMS_API_KEY,
        sender_id: process.env.SMS_SENDER_ID
      },
      send: (alert) => this.sendSMSNotification(alert)
    });
        
    // Webhook notification channel
    this.notificationChannels.set('webhook', {
      type: 'webhook',
      enabled: process.env.WEBHOOK_ENABLED === 'true',
      config: {
        url: process.env.WEBHOOK_URL,
        headers: {
          'Content-Type': 'application/json',
          'Authorization': process.env.WEBHOOK_AUTH
        }
      },
      send: (alert) => this.sendWebhookNotification(alert)
    });
        
    const enabledChannels = Array.from(this.notificationChannels.values())
      .filter(channel => channel.enabled)
      .map(channel => channel.type);
        
    this.logger.info(`Initialized notification channels: ${enabledChannels.join(', ')}`);
  }
    
  /**
     * Load active alerts from database
     */
  async loadActiveAlerts() {
    try {
      const alerts = await this.database.getActiveAlerts();
            
      alerts.forEach(alert => {
        this.activeAlerts.set(alert.id, {
          ...alert,
          loaded_from_db: true
        });
      });
            
      this.logger.info(`Loaded ${alerts.length} active alerts from database`);
            
    } catch (error) {
      this.logger.error('Error loading active alerts:', error);
    }
  }
    
  /**
     * Evaluate alerts for sensor reading
     */
  async evaluateAlerts(sensorReading) {
    try {
      for (const [ruleId, rule] of this.alertRules) {
        if (!rule.enabled) {
          continue;
        }
                
        // Check if rule applies to this sensor type
        if (!this.ruleAppliesTo(rule, sensorReading)) {
          continue;
        }
                
        // Check if rule is in cooldown period
        if (this.isInCooldown(rule)) {
          continue;
        }
                
        // Evaluate condition
        const conditionMet = await this.evaluateCondition(rule, sensorReading);
                
        if (conditionMet) {
          await this.triggerAlert(rule, sensorReading);
        } else {
          // Check if we should clear existing alert
          await this.checkAlertResolution(rule, sensorReading);
        }
      }
            
    } catch (error) {
      this.logger.error('Error evaluating alerts:', error);
    }
  }
    
  /**
     * Check if rule applies to sensor reading
     */
  ruleAppliesTo(rule, sensorReading) {
    if (rule.sensor_types.includes('all')) {
      return true;
    }
        
    return rule.sensor_types.includes(sensorReading.sensor_type);
  }
    
  /**
     * Check if rule is in cooldown period
     */
  isInCooldown(rule) {
    if (!rule.last_triggered) {
      return false;
    }
        
    const lastTriggeredTime = new Date(rule.last_triggered).getTime();
    const now = Date.now();
        
    return (now - lastTriggeredTime) < rule.cooldown_period;
  }
    
  /**
     * Evaluate alert condition
     */
  async evaluateCondition(rule, sensorReading) {
    const condition = rule.condition;
        
    switch (condition.operator) {
      case 'greater_than':
        return await this.checkThresholdCondition(rule, sensorReading, 
          (value, threshold) => value > threshold);
            
      case 'less_than':
        return await this.checkThresholdCondition(rule, sensorReading,
          (value, threshold) => value < threshold);
            
      case 'equals':
        return await this.checkThresholdCondition(rule, sensorReading,
          (value, threshold) => value === threshold);
            
      case 'outside_range':
        return await this.checkRangeCondition(rule, sensorReading);
            
      case 'no_data':
        return await this.checkNoDataCondition(rule, sensorReading);
            
      default:
        this.logger.warn(`Unknown condition operator: ${condition.operator}`);
        return false;
    }
  }
    
  /**
     * Check threshold condition with duration
     */
  async checkThresholdCondition(rule, sensorReading, compareFunction) {
    const value = sensorReading.value;
    const threshold = rule.condition.threshold;
    const duration = rule.condition.duration;
        
    if (!compareFunction(value, threshold)) {
      return false;
    }
        
    if (duration === 0) {
      return true;
    }
        
    // Check if condition has been true for the required duration
    const endTime = new Date(sensorReading.timestamp);
    const startTime = new Date(endTime.getTime() - duration);
        
    const historicalData = await this.database.getSensorData(
      sensorReading.sensor_id,
      startTime.toISOString(),
      endTime.toISOString()
    );
        
    // Check if all readings in the duration meet the condition
    const conditionMet = historicalData.every(reading => 
      compareFunction(reading.value, threshold)
    );
        
    return conditionMet && historicalData.length > 0;
  }
    
  /**
     * Check range condition
     */
  async checkRangeCondition(rule, sensorReading) {
    const value = sensorReading.value;
    const range = rule.condition.threshold;
    const duration = rule.condition.duration;
        
    const outsideRange = value < range.min || value > range.max;
        
    if (!outsideRange) {
      return false;
    }
        
    if (duration === 0) {
      return true;
    }
        
    // Check duration similar to threshold condition
    const endTime = new Date(sensorReading.timestamp);
    const startTime = new Date(endTime.getTime() - duration);
        
    const historicalData = await this.database.getSensorData(
      sensorReading.sensor_id,
      startTime.toISOString(),
      endTime.toISOString()
    );
        
    const conditionMet = historicalData.every(reading => 
      reading.value < range.min || reading.value > range.max
    );
        
    return conditionMet && historicalData.length > 0;
  }
    
  /**
     * Check no data condition
     */
  async checkNoDataCondition(rule, sensorReading) {
    const duration = rule.condition.duration;
    const now = Date.now();
    const lastReadingTime = new Date(sensorReading.timestamp).getTime();
        
    return (now - lastReadingTime) > duration;
  }
    
  /**
     * Trigger alert
     */
  async triggerAlert(rule, sensorReading) {
    try {
      // Check if alert already exists
      const existingAlertId = `${rule.id}_${sensorReading.sensor_id}`;
            
      if (this.activeAlerts.has(existingAlertId)) {
        // Update existing alert
        const existingAlert = this.activeAlerts.get(existingAlertId);
        existingAlert.last_occurrence = new Date().toISOString();
        existingAlert.occurrence_count += 1;
        return;
      }
            
      // Create new alert
      const alert = {
        id: existingAlertId,
        rule_id: rule.id,
        alert_type: rule.id,
        severity: rule.severity,
        name: rule.name,
        description: rule.description,
        plant_id: sensorReading.plant_id,
        sensor_id: sensorReading.sensor_id,
        sensor_type: sensorReading.sensor_type,
        trigger_value: sensorReading.value,
        trigger_unit: sensorReading.unit,
        message: this.generateAlertMessage(rule, sensorReading),
        acknowledged: false,
        acknowledged_by: null,
        acknowledged_at: null,
        created_at: new Date().toISOString(),
        last_occurrence: new Date().toISOString(),
        occurrence_count: 1,
        resolved_at: null,
        escalated: false,
        escalation_level: 0
      };
            
      // Store alert
      this.activeAlerts.set(existingAlertId, alert);
            
      // Update rule stats
      rule.last_triggered = alert.created_at;
      rule.trigger_count += 1;
            
      // Send notifications
      await this.sendNotifications(alert, rule);
            
      // Store in database
      await this.database.createAlert(alert);
            
      this.logger.warn(`Alert triggered: ${alert.name} (${alert.severity})`);
            
      // Emit event
      this.emit('alert_triggered', alert);
            
      // Schedule escalation if configured
      this.scheduleEscalation(alert);
            
    } catch (error) {
      this.logger.error('Error triggering alert:', error);
    }
  }
    
  /**
     * Generate alert message
     */
  generateAlertMessage(rule, sensorReading) {
    const templates = {
      temperature_high: `High temperature detected: ${sensorReading.value}°${sensorReading.unit} (threshold: ${rule.condition.threshold}°${sensorReading.unit})`,
      temperature_low: `Low temperature detected: ${sensorReading.value}°${sensorReading.unit} (threshold: ${rule.condition.threshold}°${sensorReading.unit})`,
      soil_moisture_low: `Low soil moisture: ${sensorReading.value}% (threshold: ${rule.condition.threshold}%)`,
      humidity_high: `High humidity detected: ${sensorReading.value}% (threshold: ${rule.condition.threshold}%)`,
      sensor_offline: `Sensor ${sensorReading.sensor_id} is offline`,
      ph_level_extreme: `Extreme pH level: ${sensorReading.value} (acceptable range: ${rule.condition.threshold.min}-${rule.condition.threshold.max})`,
      control_failure: `Control system failure detected: ${sensorReading.value}`
    };
        
    return templates[rule.id] || `Alert condition met for ${rule.name}`;
  }
    
  /**
     * Send notifications for alert
     */
  async sendNotifications(alert, rule) {
    const notificationPromises = rule.notification_channels.map(async (channelName) => {
      const channel = this.notificationChannels.get(channelName);
            
      if (channel && channel.enabled) {
        try {
          await this.retryNotification(channel, alert);
        } catch (error) {
          this.logger.error(`Failed to send notification via ${channelName}:`, error);
        }
      }
    });
        
    await Promise.allSettled(notificationPromises);
  }
    
  /**
     * Retry notification with exponential backoff
     */
  async retryNotification(channel, alert, attempt = 1) {
    try {
      await channel.send(alert);
    } catch (error) {
      if (attempt < this.config.notificationRetryAttempts) {
        const delay = this.config.notificationRetryDelay * Math.pow(2, attempt - 1);
        await new Promise(resolve => setTimeout(resolve, delay));
        return this.retryNotification(channel, alert, attempt + 1);
      }
      throw error;
    }
  }
    
  /**
     * Send console notification
     */
  async sendConsoleNotification(alert) {
    const severity = alert.severity.toUpperCase();
    const timestamp = new Date().toISOString();
        
    console.log(`[${timestamp}] ${severity} ALERT: ${alert.message}`);
    console.log(`  Sensor: ${alert.sensor_id} | Plant: ${alert.plant_id || 'N/A'}`);
    console.log(`  Value: ${alert.trigger_value} ${alert.trigger_unit || ''}`);
  }
    
  /**
     * Send database notification (already handled in triggerAlert)
     */
  async sendDatabaseNotification(alert) {
    // Database storage is handled in triggerAlert method
    return Promise.resolve();
  }
    
  /**
     * Send email notification (placeholder)
     */
  async sendEmailNotification(alert) {
    // Placeholder for email notification implementation
    this.logger.info(`Email notification would be sent for alert: ${alert.id}`);
  }
    
  /**
     * Send SMS notification (placeholder)
     */
  async sendSMSNotification(alert) {
    // Placeholder for SMS notification implementation
    this.logger.info(`SMS notification would be sent for alert: ${alert.id}`);
  }
    
  /**
     * Send webhook notification (placeholder)
     */
  async sendWebhookNotification(alert) {
    // Placeholder for webhook notification implementation
    this.logger.info(`Webhook notification would be sent for alert: ${alert.id}`);
  }
    
  /**
     * Check if alert should be resolved
     */
  async checkAlertResolution(rule, sensorReading) {
    const alertId = `${rule.id}_${sensorReading.sensor_id}`;
    const alert = this.activeAlerts.get(alertId);
        
    if (!alert || alert.resolved_at) {
      return;
    }
        
    // Check if conditions for resolution are met
    const shouldResolve = await this.shouldResolveAlert(rule, sensorReading, alert);
        
    if (shouldResolve) {
      await this.resolveAlert(alertId, 'auto_resolved', 'Conditions returned to normal');
    }
  }
    
  /**
     * Determine if alert should be resolved
     */
  async shouldResolveAlert(rule, sensorReading, alert) {
    if (rule.auto_acknowledge) {
      // For auto-acknowledge rules, resolve when condition is no longer met
      return !(await this.evaluateCondition(rule, sensorReading));
    }
        
    return false; // Manual alerts require manual resolution
  }
    
  /**
     * Resolve alert
     */
  async resolveAlert(alertId, resolvedBy = 'system', reason = '') {
    const alert = this.activeAlerts.get(alertId);
        
    if (!alert) {
      return;
    }
        
    alert.resolved_at = new Date().toISOString();
    alert.resolved_by = resolvedBy;
    alert.resolution_reason = reason;
        
    // Remove from active alerts
    this.activeAlerts.delete(alertId);
        
    this.logger.info(`Alert resolved: ${alert.name} (${alertId})`);
        
    // Emit event
    this.emit('alert_resolved', alert);
        
    // Update in database (placeholder)
    // await this.database.updateAlert(alert);
  }
    
  /**
     * Acknowledge alert
     */
  async acknowledgeAlert(alertId, acknowledgedBy, note = '') {
    const alert = this.activeAlerts.get(alertId);
        
    if (!alert) {
      throw new Error(`Alert not found: ${alertId}`);
    }
        
    alert.acknowledged = true;
    alert.acknowledged_by = acknowledgedBy;
    alert.acknowledged_at = new Date().toISOString();
    alert.acknowledgment_note = note;
        
    this.logger.info(`Alert acknowledged: ${alert.name} by ${acknowledgedBy}`);
        
    // Emit event
    this.emit('alert_acknowledged', alert);
        
    // Update in database (placeholder)
    // await this.database.updateAlert(alert);
  }
    
  /**
     * Schedule alert escalation
     */
  scheduleEscalation(alert) {
    const severityConfig = this.severityLevels[alert.severity];
        
    if (severityConfig.escalation_time) {
      setTimeout(() => {
        this.escalateAlert(alert.id);
      }, severityConfig.escalation_time);
    }
  }
    
  /**
     * Escalate alert
     */
  async escalateAlert(alertId) {
    const alert = this.activeAlerts.get(alertId);
        
    if (!alert || alert.acknowledged || alert.resolved_at) {
      return;
    }
        
    alert.escalated = true;
    alert.escalation_level += 1;
    alert.last_escalation = new Date().toISOString();
        
    this.logger.warn(`Alert escalated: ${alert.name} (level ${alert.escalation_level})`);
        
    // Send escalation notifications
    // Implementation would send to higher-priority channels
        
    // Emit event
    this.emit('alert_escalated', alert);
        
    // Schedule next escalation if needed
    if (alert.escalation_level < 3) {
      setTimeout(() => {
        this.escalateAlert(alertId);
      }, this.config.escalationInterval);
    }
  }
    
  /**
     * Setup periodic tasks
     */
  setupPeriodicTasks() {
    // Check for sensor timeouts every minute
    cron.schedule('* * * * *', () => {
      this.checkSensorTimeouts();
    });
        
    // Cleanup resolved alerts every hour
    cron.schedule('0 * * * *', () => {
      this.cleanupResolvedAlerts();
    });
        
    // Generate alert summary every day at midnight
    cron.schedule('0 0 * * *', () => {
      this.generateDailySummary();
    });
  }
    
  /**
     * Check for sensor timeouts
     */
  async checkSensorTimeouts() {
    // Implementation would check for sensors that haven't reported data
    // and trigger sensor_offline alerts
  }
    
  /**
     * Cleanup resolved alerts
     */
  cleanupResolvedAlerts() {
    // Remove old resolved alerts from memory
    // Keep database records for historical analysis
  }
    
  /**
     * Generate daily alert summary
     */
  async generateDailySummary() {
    const now = new Date();
    const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
        
    // Generate summary of alerts from the past day
    this.logger.info('Generating daily alert summary...');
  }
    
  /**
     * Stop alert manager
     */
  async stop() {
    this.logger.info('Alert manager stopped');
  }
    
  /**
     * Get active alerts
     */
  getActiveAlerts() {
    return Array.from(this.activeAlerts.values());
  }
    
  /**
     * Get alert rules
     */
  getAlertRules() {
    return Array.from(this.alertRules.values());
  }
    
  /**
     * Get alert statistics
     */
  getAlertStatistics() {
    const stats = {
      active_alerts: this.activeAlerts.size,
      alert_rules: this.alertRules.size,
      enabled_rules: Array.from(this.alertRules.values()).filter(rule => rule.enabled).length,
      severity_breakdown: {},
      notification_channels: Array.from(this.notificationChannels.keys()).filter(
        name => this.notificationChannels.get(name).enabled
      )
    };
        
    // Calculate severity breakdown
    for (const alert of this.activeAlerts.values()) {
      stats.severity_breakdown[alert.severity] = 
                (stats.severity_breakdown[alert.severity] || 0) + 1;
    }
        
    return stats;
  }
}

module.exports = AlertManager;