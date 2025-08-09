/**
 * GrowcontrolAI - Main Application Entry Point
 * SPARC Implementation - Entry Point Module
 */

const express = require('express');
const http = require('http');
const path = require('path');
const winston = require('winston');

const DatabaseManager = require('./core/DatabaseManager');
const SensorManager = require('./sensors/SensorManager');
const ControlManager = require('./controls/ControlManager');
const AIEngine = require('./ai/AIEngine');
const DashboardServer = require('./dashboard/DashboardServer');
const AlertManager = require('./alerts/AlertManager');

class GrowcontrolAI {
  constructor() {
    this.logger = this.initializeLogger();
    this.app = express();
    this.server = http.createServer(this.app);
        
    // Core components
    this.database = null;
    this.sensorManager = null;
    this.controlManager = null;
    this.aiEngine = null;
    this.dashboardServer = null;
    this.alertManager = null;
        
    this.isInitialized = false;
    this.isShuttingDown = false;
  }
    
  /**
     * Initialize logging system
     */
  initializeLogger() {
    return winston.createLogger({
      level: process.env.LOG_LEVEL || 'info',
      format: winston.format.combine(
        winston.format.timestamp(),
        winston.format.errors({ stack: true }),
        winston.format.json()
      ),
      transports: [
        new winston.transports.Console({
          format: winston.format.combine(
            winston.format.colorize(),
            winston.format.simple()
          )
        }),
        new winston.transports.File({ 
          filename: 'logs/error.log', 
          level: 'error' 
        }),
        new winston.transports.File({ 
          filename: 'logs/combined.log' 
        })
      ]
    });
  }
    
  /**
     * Initialize all system components
     */
  async initialize() {
    try {
      this.logger.info('Initializing GrowcontrolAI system...');
            
      // Initialize database
      this.database = new DatabaseManager();
      await this.database.initialize();
      this.logger.info('Database initialized');
            
      // Initialize sensor manager
      this.sensorManager = new SensorManager(this.database, this.logger);
      await this.sensorManager.initialize();
      this.logger.info('Sensor manager initialized');
            
      // Initialize control manager
      this.controlManager = new ControlManager(this.database, this.logger);
      await this.controlManager.initialize();
      this.logger.info('Control manager initialized');
            
      // Initialize AI engine
      this.aiEngine = new AIEngine(this.database, this.logger);
      await this.aiEngine.initialize();
      this.logger.info('AI engine initialized');
            
      // Initialize alert manager
      this.alertManager = new AlertManager(this.database, this.logger);
      await this.alertManager.initialize();
      this.logger.info('Alert manager initialized');
            
      // Initialize dashboard server
      this.dashboardServer = new DashboardServer(
        this.server, 
        this.database, 
        this.logger
      );
      await this.dashboardServer.initialize();
      this.logger.info('Dashboard server initialized');
            
      // Wire up component interactions
      this.wireComponentEvents();
            
      this.isInitialized = true;
      this.logger.info('GrowcontrolAI system initialized successfully');
            
    } catch (error) {
      this.logger.error('Failed to initialize GrowcontrolAI system:', error);
      process.exitCode = 1;
      throw error;
    }
  }
    
  /**
     * Wire up events between components
     */
  wireComponentEvents() {
    // Sensor data → Control system
    this.sensorManager.on('sensor_data_received', (reading) => {
      this.controlManager.processSensorData(reading);
      this.aiEngine.processSensorData(reading);
      this.alertManager.evaluateAlerts(reading);
    });
        
    // AI recommendations → Control system
    this.aiEngine.on('control_recommendation', (recommendation) => {
      this.controlManager.processRecommendation(recommendation);
    });
        
    // Control actions → Dashboard
    this.controlManager.on('control_action_executed', (action) => {
      this.dashboardServer.broadcastControlUpdate(action);
    });
        
    // Alerts → Dashboard
    this.alertManager.on('alert_triggered', (alert) => {
      this.dashboardServer.broadcastAlert(alert);
    });
        
    // Sensor data → Dashboard
    this.sensorManager.on('sensor_data_received', (reading) => {
      this.dashboardServer.broadcastSensorUpdate(reading);
    });
  }
    
  /**
     * Start the application
     */
  async start() {
    try {
      if (!this.isInitialized) {
        await this.initialize();
      }
            
      const port = process.env.PORT || 3000;
            
      this.server.listen(port, () => {
        this.logger.info(`GrowcontrolAI server running on port ${port}`);
        this.logger.info('System ready for monitoring and control');
      });
            
      // Start component services
      await this.sensorManager.startDataCollection();
      await this.controlManager.startMonitoring();
      await this.aiEngine.startOptimization();
            
      this.registerShutdownHandlers();
            
    } catch (error) {
      this.logger.error('Failed to start GrowcontrolAI system:', error);
      process.exitCode = 1;
      throw error;
    }
  }
    
  /**
     * Graceful shutdown
     */
  async shutdown() {
    if (this.isShuttingDown) {
      return;
    }
        
    this.isShuttingDown = true;
    this.logger.info('Initiating graceful shutdown...');
        
    try {
      // Stop component services
      if (this.aiEngine) {await this.aiEngine.stop();}
      if (this.controlManager) {await this.controlManager.stop();}
      if (this.sensorManager) {await this.sensorManager.stop();}
      if (this.dashboardServer) {await this.dashboardServer.stop();}
      if (this.alertManager) {await this.alertManager.stop();}
            
      // Close database connections
      if (this.database) {await this.database.close();}
            
      // Close server
      if (this.server) {
        this.server.close();
      }
            
      this.logger.info('Graceful shutdown completed');
            
    } catch (error) {
      this.logger.error('Error during shutdown:', error);
    }
        
    process.exitCode = 0;
  }
    
  /**
     * Register process shutdown handlers
     */
  registerShutdownHandlers() {
    const signals = ['SIGTERM', 'SIGINT', 'SIGUSR2'];
        
    signals.forEach((signal) => {
      process.on(signal, () => {
        this.logger.info(`Received ${signal}, shutting down gracefully`);
        this.shutdown();
      });
    });
        
    process.on('uncaughtException', (error) => {
      this.logger.error('Uncaught exception:', error);
      this.shutdown();
    });
        
    process.on('unhandledRejection', (reason, promise) => {
      this.logger.error('Unhandled rejection at:', promise, 'reason:', reason);
      this.shutdown();
    });
  }
}

// Start the application if this file is run directly
if (require.main === module) {
  const app = new GrowcontrolAI();
  app.start().catch(console.error);
}

module.exports = GrowcontrolAI;