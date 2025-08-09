/**
 * Database Manager - Core Data Layer
 * SPARC Implementation - Data Layer Component
 */

const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs').promises;

class DatabaseManager {
  constructor(dbPath = null) {
    this.dbPath = dbPath || path.join(process.cwd(), 'data', 'growcontrol.db');
    this.db = null;
    this.preparedStatements = new Map();
    this.isInitialized = false;
  }
    
  /**
     * Initialize database connection and create tables
     */
  async initialize() {
    try {
      // Ensure data directory exists
      await fs.mkdir(path.dirname(this.dbPath), { recursive: true });
            
      // Open database connection
      this.db = await this.openDatabase();
            
      // Create tables if they don't exist
      await this.createTables();
            
      // Prepare common statements
      await this.prepareStatements();
            
      this.isInitialized = true;
            
    } catch (error) {
      throw new Error(`Database initialization failed: ${error.message}`);
    }
  }
    
  /**
     * Open database connection
     */
  openDatabase() {
    return new Promise((resolve, reject) => {
      const db = new sqlite3.Database(this.dbPath, (err) => {
        if (err) {
          reject(err);
        } else {
          // Enable foreign keys
          db.run('PRAGMA foreign_keys = ON');
          // Enable WAL mode for better concurrent access
          db.run('PRAGMA journal_mode = WAL');
          resolve(db);
        }
      });
    });
  }
    
  /**
     * Create database tables
     */
  async createTables() {
    const tables = [
      // Plants table
      `CREATE TABLE IF NOT EXISTS plants (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                species TEXT NOT NULL,
                variety TEXT,
                planted_date DATE NOT NULL,
                growth_stage TEXT DEFAULT 'seedling',
                target_conditions TEXT,
                ai_model_id TEXT,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )`,
            
      // Sensor data time-series table
      `CREATE TABLE IF NOT EXISTS sensor_data (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                sensor_id TEXT NOT NULL,
                plant_id TEXT,
                sensor_type TEXT NOT NULL,
                value REAL NOT NULL,
                unit TEXT NOT NULL,
                quality_score REAL DEFAULT 1.0,
                timestamp DATETIME NOT NULL,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (plant_id) REFERENCES plants(id)
            )`,
            
      // Control actions log
      `CREATE TABLE IF NOT EXISTS control_actions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                controller_id TEXT NOT NULL,
                plant_id TEXT,
                action_type TEXT NOT NULL,
                parameters TEXT,
                executed_by TEXT DEFAULT 'system',
                execution_time DATETIME NOT NULL,
                result_status TEXT DEFAULT 'pending',
                result_message TEXT,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (plant_id) REFERENCES plants(id)
            )`,
            
      // System alerts
      `CREATE TABLE IF NOT EXISTS alerts (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                alert_type TEXT NOT NULL,
                severity TEXT NOT NULL CHECK (severity IN ('low', 'medium', 'high', 'critical')),
                plant_id TEXT,
                sensor_id TEXT,
                message TEXT NOT NULL,
                acknowledged INTEGER DEFAULT 0,
                acknowledged_by TEXT,
                acknowledged_at DATETIME,
                created_at DATETIME NOT NULL,
                resolved_at DATETIME,
                FOREIGN KEY (plant_id) REFERENCES plants(id)
            )`,
            
      // System configuration
      `CREATE TABLE IF NOT EXISTS system_config (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL,
                data_type TEXT DEFAULT 'string',
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )`,
            
      // User management
      `CREATE TABLE IF NOT EXISTS users (
                id TEXT PRIMARY KEY,
                username TEXT UNIQUE NOT NULL,
                email TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                role TEXT DEFAULT 'user' CHECK (role IN ('admin', 'operator', 'user')),
                last_login DATETIME,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )`
    ];
        
    // Create indices for performance
    const indices = [
      'CREATE INDEX IF NOT EXISTS idx_sensor_data_timestamp ON sensor_data(timestamp DESC)',
      'CREATE INDEX IF NOT EXISTS idx_sensor_data_sensor_id ON sensor_data(sensor_id, timestamp DESC)',
      'CREATE INDEX IF NOT EXISTS idx_sensor_data_plant_id ON sensor_data(plant_id, timestamp DESC)',
      'CREATE INDEX IF NOT EXISTS idx_control_actions_timestamp ON control_actions(execution_time DESC)',
      'CREATE INDEX IF NOT EXISTS idx_control_actions_plant_id ON control_actions(plant_id, execution_time DESC)',
      'CREATE INDEX IF NOT EXISTS idx_alerts_created_at ON alerts(created_at DESC)',
      'CREATE INDEX IF NOT EXISTS idx_alerts_severity ON alerts(severity, created_at DESC)'
    ];
        
    // Execute table creation
    for (const sql of tables) {
      await this.run(sql);
    }
        
    // Execute index creation
    for (const sql of indices) {
      await this.run(sql);
    }
  }
    
  /**
     * Prepare common SQL statements
     */
  async prepareStatements() {
    const statements = {
      insertSensorReading: `
                INSERT INTO sensor_data (sensor_id, plant_id, sensor_type, value, unit, quality_score, timestamp)
                VALUES (?, ?, ?, ?, ?, ?, ?)
            `,
      getSensorDataRange: `
                SELECT * FROM sensor_data
                WHERE sensor_id = ? AND timestamp BETWEEN ? AND ?
                ORDER BY timestamp DESC
            `,
      getLatestSensorData: `
                SELECT * FROM sensor_data
                WHERE sensor_id = ?
                ORDER BY timestamp DESC
                LIMIT 1
            `,
      insertControlAction: `
                INSERT INTO control_actions (controller_id, plant_id, action_type, parameters, executed_by, execution_time, result_status, result_message)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            `,
      insertAlert: `
                INSERT INTO alerts (alert_type, severity, plant_id, sensor_id, message, created_at)
                VALUES (?, ?, ?, ?, ?, ?)
            `,
      getActiveAlerts: `
                SELECT * FROM alerts
                WHERE resolved_at IS NULL
                ORDER BY severity DESC, created_at DESC
            `
    };
        
    for (const [name, sql] of Object.entries(statements)) {
      this.preparedStatements.set(name, await this.prepare(sql));
    }
  }
    
  /**
     * Store sensor reading
     */
  async storeSensorReading(reading) {
    if (!this.isInitialized) {
      throw new Error('Database not initialized');
    }
        
    const stmt = this.preparedStatements.get('insertSensorReading');
        
    return this.runStatement(stmt, [
      reading.sensor_id,
      reading.plant_id,
      reading.sensor_type,
      reading.value,
      reading.unit,
      reading.quality_score || 1.0,
      reading.timestamp
    ]);
  }
    
  /**
     * Get sensor data within time range
     */
  async getSensorData(sensor_id, startTime, endTime) {
    if (!this.isInitialized) {
      throw new Error('Database not initialized');
    }
        
    const stmt = this.preparedStatements.get('getSensorDataRange');
        
    return this.allStatement(stmt, [sensor_id, startTime, endTime]);
  }
    
  /**
     * Get latest sensor reading
     */
  async getLatestSensorReading(sensor_id) {
    if (!this.isInitialized) {
      throw new Error('Database not initialized');
    }
        
    const stmt = this.preparedStatements.get('getLatestSensorData');
        
    return this.getStatement(stmt, [sensor_id]);
  }
    
  /**
     * Log control action
     */
  async logControlAction(action) {
    if (!this.isInitialized) {
      throw new Error('Database not initialized');
    }
        
    const stmt = this.preparedStatements.get('insertControlAction');
        
    return this.runStatement(stmt, [
      action.controller_id,
      action.plant_id,
      action.action_type,
      JSON.stringify(action.parameters),
      action.executed_by || 'system',
      action.execution_time,
      action.result_status || 'completed',
      action.result_message
    ]);
  }
    
  /**
     * Create alert
     */
  async createAlert(alert) {
    if (!this.isInitialized) {
      throw new Error('Database not initialized');
    }
        
    const stmt = this.preparedStatements.get('insertAlert');
        
    return this.runStatement(stmt, [
      alert.alert_type,
      alert.severity,
      alert.plant_id,
      alert.sensor_id,
      alert.message,
      alert.created_at || new Date().toISOString()
    ]);
  }
    
  /**
     * Get active alerts
     */
  async getActiveAlerts() {
    if (!this.isInitialized) {
      throw new Error('Database not initialized');
    }
        
    const stmt = this.preparedStatements.get('getActiveAlerts');
        
    return this.allStatement(stmt, []);
  }
    
  /**
     * Generic database operations
     */
  run(sql, params = []) {
    return new Promise((resolve, reject) => {
      this.db.run(sql, params, function(err) {
        if (err) {
          reject(err);
        } else {
          resolve({ id: this.lastID, changes: this.changes });
        }
      });
    });
  }
    
  get(sql, params = []) {
    return new Promise((resolve, reject) => {
      this.db.get(sql, params, (err, row) => {
        if (err) {
          reject(err);
        } else {
          resolve(row);
        }
      });
    });
  }
    
  all(sql, params = []) {
    return new Promise((resolve, reject) => {
      this.db.all(sql, params, (err, rows) => {
        if (err) {
          reject(err);
        } else {
          resolve(rows);
        }
      });
    });
  }
    
  prepare(sql) {
    return new Promise((resolve, reject) => {
      const stmt = this.db.prepare(sql, (err) => {
        if (err) {
          reject(err);
        } else {
          resolve(stmt);
        }
      });
    });
  }
    
  runStatement(stmt, params) {
    return new Promise((resolve, reject) => {
      stmt.run(params, function(err) {
        if (err) {
          reject(err);
        } else {
          resolve({ id: this.lastID, changes: this.changes });
        }
      });
    });
  }
    
  getStatement(stmt, params) {
    return new Promise((resolve, reject) => {
      stmt.get(params, (err, row) => {
        if (err) {
          reject(err);
        } else {
          resolve(row);
        }
      });
    });
  }
    
  allStatement(stmt, params) {
    return new Promise((resolve, reject) => {
      stmt.all(params, (err, rows) => {
        if (err) {
          reject(err);
        } else {
          resolve(rows);
        }
      });
    });
  }
    
  /**
     * Close database connection
     */
  async close() {
    if (this.db) {
      // Finalize prepared statements
      for (const stmt of this.preparedStatements.values()) {
        stmt.finalize();
      }
            
      return new Promise((resolve) => {
        this.db.close((err) => {
          if (err) {
            console.error('Error closing database:', err);
          }
          resolve();
        });
      });
    }
  }
}

module.exports = DatabaseManager;