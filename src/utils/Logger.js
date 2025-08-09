/**
 * Logger Utility - Centralized Logging System
 * SPARC Implementation - Utility Component
 */

const winston = require('winston');
const path = require('path');
const fs = require('fs');

class Logger {
  constructor(options = {}) {
    this.options = {
      level: options.level || process.env.LOG_LEVEL || 'info',
      logDir: options.logDir || 'logs',
      maxSize: options.maxSize || '20m',
      maxFiles: options.maxFiles || '14d',
      enableConsole: options.enableConsole !== false,
      enableFile: options.enableFile !== false,
      ...options
    };
        
    this.logger = null;
    this.initialize();
  }
    
  /**
     * Initialize Winston logger
     */
  initialize() {
    // Ensure log directory exists
    if (this.options.enableFile) {
      this.ensureLogDirectory();
    }
        
    const transports = [];
        
    // Console transport
    if (this.options.enableConsole) {
      transports.push(
        new winston.transports.Console({
          format: winston.format.combine(
            winston.format.colorize(),
            winston.format.timestamp(),
            winston.format.printf(({ timestamp, level, message, ...meta }) => {
              const metaStr = Object.keys(meta).length ? JSON.stringify(meta, null, 2) : '';
              return `${timestamp} [${level}]: ${message} ${metaStr}`;
            })
          )
        })
      );
    }
        
    // File transports
    if (this.options.enableFile) {
      // Error log file
      transports.push(
        new winston.transports.File({
          filename: path.join(this.options.logDir, 'error.log'),
          level: 'error',
          maxsize: this.options.maxSize,
          maxFiles: this.options.maxFiles,
          format: winston.format.combine(
            winston.format.timestamp(),
            winston.format.errors({ stack: true }),
            winston.format.json()
          )
        })
      );
            
      // Combined log file
      transports.push(
        new winston.transports.File({
          filename: path.join(this.options.logDir, 'combined.log'),
          maxsize: this.options.maxSize,
          maxFiles: this.options.maxFiles,
          format: winston.format.combine(
            winston.format.timestamp(),
            winston.format.errors({ stack: true }),
            winston.format.json()
          )
        })
      );
            
      // Application-specific log file
      if (this.options.appName) {
        transports.push(
          new winston.transports.File({
            filename: path.join(this.options.logDir, `${this.options.appName}.log`),
            maxsize: this.options.maxSize,
            maxFiles: this.options.maxFiles,
            format: winston.format.combine(
              winston.format.timestamp(),
              winston.format.errors({ stack: true }),
              winston.format.json()
            )
          })
        );
      }
    }
        
    this.logger = winston.createLogger({
      level: this.options.level,
      defaultMeta: { service: this.options.service || 'growcontrol-ai' },
      transports,
      exitOnError: false
    });
        
    // Handle uncaught exceptions and unhandled rejections
    this.logger.exceptions.handle(
      new winston.transports.File({
        filename: path.join(this.options.logDir, 'exceptions.log')
      })
    );
        
    this.logger.rejections.handle(
      new winston.transports.File({
        filename: path.join(this.options.logDir, 'rejections.log')
      })
    );
  }
    
  /**
     * Ensure log directory exists
     */
  ensureLogDirectory() {
    if (!fs.existsSync(this.options.logDir)) {
      fs.mkdirSync(this.options.logDir, { recursive: true });
    }
  }
    
  /**
     * Create child logger with additional context
     */
  child(meta = {}) {
    return this.logger.child(meta);
  }
    
  /**
     * Log methods
     */
  error(message, meta = {}) {
    this.logger.error(message, meta);
  }
    
  warn(message, meta = {}) {
    this.logger.warn(message, meta);
  }
    
  info(message, meta = {}) {
    this.logger.info(message, meta);
  }
    
  debug(message, meta = {}) {
    this.logger.debug(message, meta);
  }
    
  verbose(message, meta = {}) {
    this.logger.verbose(message, meta);
  }
    
  /**
     * Log with custom level
     */
  log(level, message, meta = {}) {
    this.logger.log(level, message, meta);
  }
    
  /**
     * Performance timing utility
     */
  startTimer(label = 'operation') {
    const start = Date.now();
        
    return {
      end: (message = `${label} completed`) => {
        const duration = Date.now() - start;
        this.info(message, { duration_ms: duration });
        return duration;
      }
    };
  }
    
  /**
     * Log HTTP request
     */
  logRequest(req, res, responseTime) {
    this.info('HTTP Request', {
      method: req.method,
      url: req.url,
      status: res.statusCode,
      response_time_ms: responseTime,
      ip: req.ip,
      user_agent: req.get('User-Agent')
    });
  }
    
  /**
     * Log database operation
     */
  logDatabase(operation, table, duration, recordCount = null) {
    this.debug('Database Operation', {
      operation,
      table,
      duration_ms: duration,
      record_count: recordCount
    });
  }
    
  /**
     * Log sensor data
     */
  logSensorData(sensorId, sensorType, value, unit, quality) {
    this.debug('Sensor Data', {
      sensor_id: sensorId,
      sensor_type: sensorType,
      value,
      unit,
      quality_score: quality
    });
  }
    
  /**
     * Log control action
     */
  logControlAction(controllerId, action, result, duration) {
    this.info('Control Action', {
      controller_id: controllerId,
      action,
      result: result.success ? 'success' : 'failed',
      message: result.message,
      duration_ms: duration
    });
  }
    
  /**
     * Log AI prediction
     */
  logAIPrediction(plantId, modelType, prediction, confidence) {
    this.info('AI Prediction', {
      plant_id: plantId,
      model_type: modelType,
      prediction,
      confidence
    });
  }
    
  /**
     * Log system metrics
     */
  logSystemMetrics(metrics) {
    this.info('System Metrics', {
      memory_usage: metrics.memory,
      cpu_usage: metrics.cpu,
      uptime: metrics.uptime,
      connected_clients: metrics.clients
    });
  }
    
  /**
     * Configure log level dynamically
     */
  setLevel(level) {
    this.logger.level = level;
    this.options.level = level;
  }
    
  /**
     * Get current log level
     */
  getLevel() {
    return this.logger.level;
  }
    
  /**
     * Add new transport
     */
  addTransport(transport) {
    this.logger.add(transport);
  }
    
  /**
     * Remove transport
     */
  removeTransport(transport) {
    this.logger.remove(transport);
  }
    
  /**
     * Create application-specific logger
     */
  static createAppLogger(appName, options = {}) {
    return new Logger({
      appName,
      service: appName,
      ...options
    });
  }
    
  /**
     * Create module-specific logger
     */
  static createModuleLogger(moduleName, options = {}) {
    return new Logger({
      service: `growcontrol-${moduleName}`,
      ...options
    });
  }
    
  /**
     * Cleanup old log files
     */
  async cleanup() {
    // Winston handles log rotation automatically
    // This method is for any additional cleanup if needed
  }
    
  /**
     * Get log statistics
     */
  getStats() {
    return {
      level: this.logger.level,
      transports: this.logger.transports.length,
      log_directory: this.options.logDir,
      console_enabled: this.options.enableConsole,
      file_enabled: this.options.enableFile
    };
  }
}

module.exports = Logger;