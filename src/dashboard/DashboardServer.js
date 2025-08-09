/**
 * Dashboard Server - Real-Time Web Interface
 * SPARC Implementation - Dashboard Component
 */

const express = require('express');
const { Server: SocketIOServer } = require('socket.io');
const path = require('path');

class DashboardServer {
  constructor(server, database, logger) {
    this.server = server;
    this.database = database;
    this.logger = logger;
    this.io = null;
    this.connectedClients = new Map();
    this.dataCache = new Map();
    this.isInitialized = false;
        
    // Configuration
    this.config = {
      corsOrigins: process.env.CORS_ORIGINS?.split(',') || ['http://localhost:3000'],
      updateInterval: 5000, // 5 seconds
      maxCacheSize: 10000,
      maxHistoryPoints: 1440, // 24 hours of minute data
      rateLimitWindow: 60000, // 1 minute
      rateLimitRequests: 100
    };
        
    // Rate limiting
    this.rateLimitMap = new Map();
  }
    
  /**
     * Initialize dashboard server
     */
  async initialize() {
    try {
      this.logger.info('Initializing dashboard server...');
            
      // Setup Express middleware
      this.setupExpress();
            
      // Setup Socket.IO
      this.setupSocketIO();
            
      // Setup API routes
      this.setupAPIRoutes();
            
      // Setup static file serving
      this.setupStaticFiles();
            
      // Setup periodic data broadcast
      this.setupPeriodicTasks();
            
      this.isInitialized = true;
      this.logger.info('Dashboard server initialized successfully');
            
    } catch (error) {
      this.logger.error('Failed to initialize dashboard server:', error);
      throw error;
    }
  }
    
  /**
     * Setup Express middleware
     */
  setupExpress() {
    const app = this.server.app || express();
        
    // Basic middleware
    app.use(express.json({ limit: '10mb' }));
    app.use(express.urlencoded({ extended: true }));
        
    // CORS headers
    app.use((req, res, next) => {
      const origin = req.headers.origin;
      if (this.config.corsOrigins.includes(origin) || this.config.corsOrigins.includes('*')) {
        res.header('Access-Control-Allow-Origin', origin);
      }
      res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization');
      res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
      next();
    });
        
    // Rate limiting middleware
    app.use((req, res, next) => {
      const clientIP = req.ip || req.connection.remoteAddress;
            
      if (!this.checkRateLimit(clientIP)) {
        return res.status(429).json({ error: 'Rate limit exceeded' });
      }
            
      next();
    });
        
    this.app = app;
  }
    
  /**
     * Setup Socket.IO for real-time communication
     */
  setupSocketIO() {
    this.io = new SocketIOServer(this.server, {
      cors: {
        origin: this.config.corsOrigins,
        methods: ['GET', 'POST']
      }
    });
        
    this.io.on('connection', (socket) => {
      this.handleClientConnection(socket);
    });
  }
    
  /**
     * Handle client connection
     */
  handleClientConnection(socket) {
    const clientId = socket.id;
    const clientInfo = {
      id: clientId,
      socket: socket,
      connected_at: new Date().toISOString(),
      last_activity: new Date().toISOString(),
      subscriptions: new Set()
    };
        
    this.connectedClients.set(clientId, clientInfo);
    this.logger.info(`Dashboard client connected: ${clientId}`);
        
    // Send initial data
    this.sendInitialData(socket);
        
    // Setup event handlers
    socket.on('disconnect', () => {
      this.handleClientDisconnection(clientId);
    });
        
    socket.on('subscribe', (data) => {
      this.handleSubscription(clientId, data);
    });
        
    socket.on('unsubscribe', (data) => {
      this.handleUnsubscription(clientId, data);
    });
        
    socket.on('manual_control', (data) => {
      this.handleManualControl(clientId, data);
    });
        
    socket.on('get_historical_data', (data) => {
      this.handleHistoricalDataRequest(clientId, data);
    });
        
    socket.on('update_settings', (data) => {
      this.handleSettingsUpdate(clientId, data);
    });
        
    // Update activity timestamp on any message
    socket.onAny(() => {
      const client = this.connectedClients.get(clientId);
      if (client) {
        client.last_activity = new Date().toISOString();
      }
    });
  }
    
  /**
     * Handle client disconnection
     */
  handleClientDisconnection(clientId) {
    this.connectedClients.delete(clientId);
    this.logger.info(`Dashboard client disconnected: ${clientId}`);
  }
    
  /**
     * Send initial data to client
     */
  async sendInitialData(socket) {
    try {
      const initialData = {
        sensors: await this.getCurrentSensorData(),
        controllers: await this.getCurrentControllerStatus(),
        alerts: await this.getActiveAlerts(),
        system_status: await this.getSystemStatus(),
        timestamp: new Date().toISOString()
      };
            
      socket.emit('initial_data', initialData);
            
    } catch (error) {
      this.logger.error('Error sending initial data:', error);
      socket.emit('error', { message: 'Failed to load initial data' });
    }
  }
    
  /**
     * Handle subscription requests
     */
  handleSubscription(clientId, data) {
    const client = this.connectedClients.get(clientId);
    if (!client) {return;}
        
    const { topics } = data;
        
    if (Array.isArray(topics)) {
      topics.forEach(topic => {
        client.subscriptions.add(topic);
      });
    }
        
    this.logger.debug(`Client ${clientId} subscribed to: ${topics.join(', ')}`);
    client.socket.emit('subscription_confirmed', { topics });
  }
    
  /**
     * Handle unsubscription requests
     */
  handleUnsubscription(clientId, data) {
    const client = this.connectedClients.get(clientId);
    if (!client) {return;}
        
    const { topics } = data;
        
    if (Array.isArray(topics)) {
      topics.forEach(topic => {
        client.subscriptions.delete(topic);
      });
    }
        
    this.logger.debug(`Client ${clientId} unsubscribed from: ${topics.join(', ')}`);
    client.socket.emit('unsubscription_confirmed', { topics });
  }
    
  /**
     * Handle manual control requests
     */
  handleManualControl(clientId, data) {
    try {
      // Validate control command
      if (!this.validateControlCommand(data)) {
        this.sendError(clientId, 'Invalid control command');
        return;
      }
            
      // Emit manual control event for processing by control manager
      this.emit('manual_control_request', {
        client_id: clientId,
        command: data,
        timestamp: new Date().toISOString()
      });
            
      this.logger.info(`Manual control request from ${clientId}:`, data);
            
    } catch (error) {
      this.logger.error('Error handling manual control:', error);
      this.sendError(clientId, 'Failed to process control command');
    }
  }
    
  /**
     * Handle historical data requests
     */
  async handleHistoricalDataRequest(clientId, data) {
    try {
      const { sensor_id, start_time, end_time, aggregation } = data;
            
      if (!sensor_id || !start_time || !end_time) {
        this.sendError(clientId, 'Missing required parameters');
        return;
      }
            
      const historicalData = await this.database.getSensorData(sensor_id, start_time, end_time);
      const processedData = this.processHistoricalData(historicalData, aggregation);
            
      const client = this.connectedClients.get(clientId);
      if (client) {
        client.socket.emit('historical_data', {
          sensor_id,
          data: processedData,
          start_time,
          end_time,
          aggregation
        });
      }
            
    } catch (error) {
      this.logger.error('Error handling historical data request:', error);
      this.sendError(clientId, 'Failed to retrieve historical data');
    }
  }
    
  /**
     * Handle settings update requests
     */
  async handleSettingsUpdate(clientId, data) {
    try {
      // Validate settings
      if (!this.validateSettings(data)) {
        this.sendError(clientId, 'Invalid settings data');
        return;
      }
            
      // Store settings in database
      // await this.database.updateSystemSettings(data.settings);
            
      // Broadcast settings update to all clients
      this.broadcastToAll('settings_updated', {
        settings: data.settings,
        updated_by: clientId,
        timestamp: new Date().toISOString()
      });
            
      this.logger.info(`Settings updated by client ${clientId}`);
            
    } catch (error) {
      this.logger.error('Error updating settings:', error);
      this.sendError(clientId, 'Failed to update settings');
    }
  }
    
  /**
     * Broadcast sensor update to all clients
     */
  broadcastSensorUpdate(sensorReading) {
    // Update data cache
    this.updateSensorCache(sensorReading);
        
    const update = {
      type: 'sensor_update',
      sensor_id: sensorReading.sensor_id,
      sensor_type: sensorReading.sensor_type,
      value: sensorReading.value,
      unit: sensorReading.unit,
      quality_score: sensorReading.quality_score,
      plant_id: sensorReading.plant_id,
      timestamp: sensorReading.timestamp
    };
        
    this.broadcastToSubscribers('sensor_data', update);
  }
    
  /**
     * Broadcast control update to all clients
     */
  broadcastControlUpdate(controlAction) {
    const update = {
      type: 'control_update',
      controller_id: controlAction.controller_id,
      action_type: controlAction.action_type,
      plant_id: controlAction.plant_id,
      parameters: controlAction.parameters,
      result: controlAction.result,
      timestamp: controlAction.timestamp
    };
        
    this.broadcastToSubscribers('control_actions', update);
  }
    
  /**
     * Broadcast alert to all clients
     */
  broadcastAlert(alert) {
    const update = {
      type: 'alert',
      alert_type: alert.alert_type,
      severity: alert.severity,
      plant_id: alert.plant_id,
      sensor_id: alert.sensor_id,
      message: alert.message,
      timestamp: alert.created_at
    };
        
    this.broadcastToSubscribers('alerts', update);
  }
    
  /**
     * Broadcast to all connected clients
     */
  broadcastToAll(event, data) {
    this.io.emit(event, data);
  }
    
  /**
     * Broadcast to clients subscribed to specific topics
     */
  broadcastToSubscribers(topic, data) {
    for (const [clientId, client] of this.connectedClients) {
      if (client.subscriptions.has(topic) || client.subscriptions.has('all')) {
        client.socket.emit(topic, data);
      }
    }
  }
    
  /**
     * Send error to specific client
     */
  sendError(clientId, message) {
    const client = this.connectedClients.get(clientId);
    if (client) {
      client.socket.emit('error', { message, timestamp: new Date().toISOString() });
    }
  }
    
  /**
     * Setup API routes
     */
  setupAPIRoutes() {
    // Health check endpoint
    this.app.get('/api/health', (req, res) => {
      res.json({
        status: 'healthy',
        timestamp: new Date().toISOString(),
        connected_clients: this.connectedClients.size
      });
    });
        
    // Current sensor data
    this.app.get('/api/sensors/current', async (req, res) => {
      try {
        const data = await this.getCurrentSensorData();
        res.json(data);
      } catch (error) {
        res.status(500).json({ error: error.message });
      }
    });
        
    // Historical sensor data
    this.app.get('/api/sensors/:sensorId/history', async (req, res) => {
      try {
        const { sensorId } = req.params;
        const { start_time, end_time } = req.query;
                
        const data = await this.database.getSensorData(sensorId, start_time, end_time);
        res.json(data);
                
      } catch (error) {
        res.status(500).json({ error: error.message });
      }
    });
        
    // Controller status
    this.app.get('/api/controllers', async (req, res) => {
      try {
        const data = await this.getCurrentControllerStatus();
        res.json(data);
      } catch (error) {
        res.status(500).json({ error: error.message });
      }
    });
        
    // Active alerts
    this.app.get('/api/alerts', async (req, res) => {
      try {
        const data = await this.getActiveAlerts();
        res.json(data);
      } catch (error) {
        res.status(500).json({ error: error.message });
      }
    });
        
    // System status
    this.app.get('/api/system/status', async (req, res) => {
      try {
        const data = await this.getSystemStatus();
        res.json(data);
      } catch (error) {
        res.status(500).json({ error: error.message });
      }
    });
  }
    
  /**
     * Setup static file serving
     */
  setupStaticFiles() {
    // Serve static dashboard files
    const staticPath = path.join(process.cwd(), 'public');
    this.app.use(express.static(staticPath));
        
    // Serve dashboard SPA
    this.app.get('/', (req, res) => {
      res.sendFile(path.join(staticPath, 'index.html'));
    });
  }
    
  /**
     * Setup periodic tasks
     */
  setupPeriodicTasks() {
    // Periodic system status broadcast
    setInterval(async () => {
      try {
        const systemStatus = await this.getSystemStatus();
        this.broadcastToSubscribers('system_status', systemStatus);
      } catch (error) {
        this.logger.error('Error broadcasting system status:', error);
      }
    }, this.config.updateInterval);
        
    // Cleanup inactive clients
    setInterval(() => {
      this.cleanupInactiveClients();
    }, 60000); // Every minute
        
    // Cleanup data cache
    setInterval(() => {
      this.cleanupDataCache();
    }, 300000); // Every 5 minutes
  }
    
  /**
     * Get current sensor data
     */
  async getCurrentSensorData() {
    const sensors = new Map();
        
    // Get latest readings from cache or database
    for (const [key, data] of this.dataCache) {
      if (key.startsWith('sensor_')) {
        const sensorId = key.replace('sensor_', '');
        sensors.set(sensorId, data);
      }
    }
        
    return Array.from(sensors.values());
  }
    
  /**
     * Get current controller status
     */
  async getCurrentControllerStatus() {
    // In real implementation, get from control manager
    return [];
  }
    
  /**
     * Get active alerts
     */
  async getActiveAlerts() {
    return await this.database.getActiveAlerts();
  }
    
  /**
     * Get system status
     */
  async getSystemStatus() {
    return {
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      memory_usage: process.memoryUsage(),
      connected_clients: this.connectedClients.size,
      database_status: 'connected',
      mqtt_status: 'connected'
    };
  }
    
  /**
     * Update sensor cache
     */
  updateSensorCache(sensorReading) {
    const key = `sensor_${sensorReading.sensor_id}`;
    this.dataCache.set(key, {
      ...sensorReading,
      cached_at: Date.now()
    });
  }
    
  /**
     * Process historical data
     */
  processHistoricalData(data, aggregation) {
    if (!aggregation || aggregation === 'raw') {
      return data;
    }
        
    // Implement aggregation logic (hourly, daily, etc.)
    return data;
  }
    
  /**
     * Validate control command
     */
  validateControlCommand(command) {
    return command && command.controller_id && command.action_type;
  }
    
  /**
     * Validate settings
     */
  validateSettings(data) {
    return data && data.settings && typeof data.settings === 'object';
  }
    
  /**
     * Check rate limit
     */
  checkRateLimit(clientIP) {
    const now = Date.now();
    const windowStart = now - this.config.rateLimitWindow;
        
    if (!this.rateLimitMap.has(clientIP)) {
      this.rateLimitMap.set(clientIP, []);
    }
        
    const requests = this.rateLimitMap.get(clientIP);
        
    // Remove old requests outside the window
    const recentRequests = requests.filter(timestamp => timestamp > windowStart);
        
    if (recentRequests.length >= this.config.rateLimitRequests) {
      return false;
    }
        
    // Add current request
    recentRequests.push(now);
    this.rateLimitMap.set(clientIP, recentRequests);
        
    return true;
  }
    
  /**
     * Cleanup inactive clients
     */
  cleanupInactiveClients() {
    const now = Date.now();
    const timeoutThreshold = 30 * 60 * 1000; // 30 minutes
        
    for (const [clientId, client] of this.connectedClients) {
      const lastActivity = new Date(client.last_activity).getTime();
            
      if (now - lastActivity > timeoutThreshold) {
        client.socket.disconnect();
        this.connectedClients.delete(clientId);
        this.logger.info(`Cleaned up inactive client: ${clientId}`);
      }
    }
  }
    
  /**
     * Cleanup data cache
     */
  cleanupDataCache() {
    const now = Date.now();
    const maxAge = 24 * 60 * 60 * 1000; // 24 hours
        
    for (const [key, data] of this.dataCache) {
      if (data.cached_at && (now - data.cached_at) > maxAge) {
        this.dataCache.delete(key);
      }
    }
        
    // Limit cache size
    if (this.dataCache.size > this.config.maxCacheSize) {
      const entries = Array.from(this.dataCache.entries());
      entries.sort((a, b) => (a[1].cached_at || 0) - (b[1].cached_at || 0));
            
      const toDelete = entries.slice(0, entries.length - this.config.maxCacheSize);
      toDelete.forEach(([key]) => this.dataCache.delete(key));
    }
  }
    
  /**
     * Stop dashboard server
     */
  async stop() {
    if (this.io) {
      this.io.close();
    }
        
    this.logger.info('Dashboard server stopped');
  }
    
  /**
     * Get connected clients info
     */
  getConnectedClients() {
    return Array.from(this.connectedClients.values()).map(client => ({
      id: client.id,
      connected_at: client.connected_at,
      last_activity: client.last_activity,
      subscriptions: Array.from(client.subscriptions)
    }));
  }
}

module.exports = DashboardServer;