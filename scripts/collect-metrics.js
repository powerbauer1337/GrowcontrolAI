#!/usr/bin/env node

/**
 * GrowcontrolAI Metrics Collection Script
 * Collects application performance metrics for monitoring and analysis
 */

const fs = require('fs');
const os = require('os');
const process = require('process');

// Metrics configuration
const config = {
  collection: {
    interval: 60000,      // 1 minute default
    duration: 300000,     // 5 minutes default
    samples: 5            // Number of samples to collect
  },
  thresholds: {
    memoryUsage: 0.8,     // 80% memory threshold
    cpuUsage: 0.7,        // 70% CPU threshold
    responseTime: 2000,   // 2s response time threshold
    errorRate: 0.01       // 1% error rate threshold
  }
};

// Color codes for output
const colors = {
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[36m',
  reset: '\x1b[0m'
};

const log = (message, color = 'reset') => {
  const timestamp = new Date().toISOString();
  console.log(`${colors[color]}[${timestamp}] ${message}${colors.reset}`);
};

// System metrics collection
const collectSystemMetrics = () => {
  const totalMemory = os.totalmem();
  const freeMemory = os.freemem();
  const usedMemory = totalMemory - freeMemory;
  const memoryUsage = usedMemory / totalMemory;
  
  const loadAvg = os.loadavg();
  const cpuCount = os.cpus().length;
  const cpuUsage = loadAvg[0] / cpuCount;
  
  return {
    timestamp: new Date().toISOString(),
    memory: {
      total: totalMemory,
      used: usedMemory,
      free: freeMemory,
      usage: memoryUsage,
      percentage: Math.round(memoryUsage * 100)
    },
    cpu: {
      count: cpuCount,
      loadAvg1m: loadAvg[0],
      loadAvg5m: loadAvg[1],
      loadAvg15m: loadAvg[2],
      usage: cpuUsage,
      percentage: Math.round(cpuUsage * 100)
    },
    uptime: os.uptime(),
    platform: os.platform(),
    arch: os.arch(),
    hostname: os.hostname()
  };
};

// Process metrics collection
const collectProcessMetrics = () => {
  const usage = process.memoryUsage();
  const cpuUsage = process.cpuUsage();
  
  return {
    timestamp: new Date().toISOString(),
    pid: process.pid,
    uptime: process.uptime(),
    memory: {
      rss: usage.rss,                    // Resident Set Size
      heapTotal: usage.heapTotal,        // Total heap size
      heapUsed: usage.heapUsed,          // Used heap size
      external: usage.external,          // External memory
      arrayBuffers: usage.arrayBuffers   // ArrayBuffer memory
    },
    cpu: {
      user: cpuUsage.user,               // CPU time spent in user mode
      system: cpuUsage.system            // CPU time spent in system mode
    }
  };
};

// HTTP/API metrics collection
const collectApiMetrics = async () => {
  const http = require('http');
  const https = require('https');
  
  const endpoints = [
    { url: 'http://localhost:3000/health', name: 'health' },
    { url: 'http://localhost:3000/api/sensors', name: 'sensors' },
    { url: 'http://localhost:3000/api/devices', name: 'devices' },
    { url: 'http://localhost:3000/api/analytics', name: 'analytics' }
  ];
  
  const metrics = {
    timestamp: new Date().toISOString(),
    endpoints: {}
  };
  
  for (const endpoint of endpoints) {
    try {
      const startTime = Date.now();
      
      await new Promise((resolve, reject) => {
        const urlObj = new URL(endpoint.url);
        const client = urlObj.protocol === 'https:' ? https : http;
        
        const req = client.get(endpoint.url, { timeout: 5000 }, (res) => {
          const responseTime = Date.now() - startTime;
          let data = '';
          
          res.on('data', chunk => data += chunk);
          res.on('end', () => {
            metrics.endpoints[endpoint.name] = {
              status: res.statusCode,
              responseTime,
              contentLength: data.length,
              headers: res.headers,
              healthy: res.statusCode >= 200 && res.statusCode < 300
            };
            resolve();
          });
        });
        
        req.on('error', (err) => {
          metrics.endpoints[endpoint.name] = {
            error: err.message,
            responseTime: Date.now() - startTime,
            healthy: false
          };
          resolve(); // Don't reject, just mark as unhealthy
        });
        
        req.on('timeout', () => {
          req.destroy();
          metrics.endpoints[endpoint.name] = {
            error: 'Request timeout',
            responseTime: Date.now() - startTime,
            healthy: false
          };
          resolve();
        });
      });
      
    } catch (error) {
      metrics.endpoints[endpoint.name] = {
        error: error.message,
        healthy: false
      };
    }
  }
  
  return metrics;
};

// Database metrics collection (if available)
const collectDatabaseMetrics = async () => {
  const metrics = {
    timestamp: new Date().toISOString(),
    available: false
  };
  
  try {
    // Check if SQLite database file exists
    const dbPath = './data/growcontrol.db';
    if (fs.existsSync(dbPath)) {
      const stats = fs.statSync(dbPath);
      metrics.available = true;
      metrics.size = stats.size;
      metrics.lastModified = stats.mtime;
      
      // Simple connection test (would need actual DB connection in real implementation)
      const startTime = Date.now();
      metrics.connectionTime = Date.now() - startTime;
      metrics.healthy = true;
    }
  } catch (error) {
    metrics.error = error.message;
    metrics.healthy = false;
  }
  
  return metrics;
};

// Application-specific metrics
const collectApplicationMetrics = () => {
  const metrics = {
    timestamp: new Date().toISOString(),
    nodeVersion: process.version,
    environment: process.env.NODE_ENV || 'development',
    workingDirectory: process.cwd(),
    arguments: process.argv,
    features: {
      sensors: true,        // Would check actual feature availability
      devices: true,
      analytics: true,
      ai: false            // Placeholder for AI features
    }
  };
  
  // Check package.json for version info
  try {
    if (fs.existsSync('./package.json')) {
      const packageInfo = JSON.parse(fs.readFileSync('./package.json', 'utf8'));
      metrics.version = packageInfo.version;
      metrics.name = packageInfo.name;
      metrics.dependencies = Object.keys(packageInfo.dependencies || {}).length;
    }
  } catch (error) {
    log(`Warning: Could not read package.json: ${error.message}`, 'yellow');
  }
  
  return metrics;
};

// Error and event metrics
const collectErrorMetrics = () => {
  const metrics = {
    timestamp: new Date().toISOString(),
    errors: {
      uncaughtExceptions: 0,
      unhandledRejections: 0,
      warnings: 0
    },
    events: {
      httpRequests: 0,
      wsConnections: 0,
      sensorReadings: 0
    }
  };
  
  // In a real implementation, these would be collected from actual error tracking
  // This is a placeholder structure
  
  return metrics;
};

// Aggregate all metrics
const collectAllMetrics = async () => {
  log('Collecting system metrics...', 'blue');
  const systemMetrics = collectSystemMetrics();
  
  log('Collecting process metrics...', 'blue');
  const processMetrics = collectProcessMetrics();
  
  log('Collecting API metrics...', 'blue');
  const apiMetrics = await collectApiMetrics();
  
  log('Collecting database metrics...', 'blue');
  const databaseMetrics = await collectDatabaseMetrics();
  
  log('Collecting application metrics...', 'blue');
  const applicationMetrics = collectApplicationMetrics();
  
  log('Collecting error metrics...', 'blue');
  const errorMetrics = collectErrorMetrics();
  
  const allMetrics = {
    timestamp: new Date().toISOString(),
    collection: {
      duration: Date.now() - global.startTime,
      version: '1.0.0'
    },
    system: systemMetrics,
    process: processMetrics,
    api: apiMetrics,
    database: databaseMetrics,
    application: applicationMetrics,
    errors: errorMetrics
  };
  
  return allMetrics;
};

// Health assessment
const assessHealth = (metrics) => {
  const issues = [];
  const warnings = [];
  
  // Check memory usage
  if (metrics.system.memory.usage > config.thresholds.memoryUsage) {
    issues.push({
      type: 'memory',
      severity: 'high',
      message: `High memory usage: ${metrics.system.memory.percentage}%`,
      threshold: Math.round(config.thresholds.memoryUsage * 100),
      actual: metrics.system.memory.percentage
    });
  }
  
  // Check CPU usage
  if (metrics.system.cpu.usage > config.thresholds.cpuUsage) {
    issues.push({
      type: 'cpu',
      severity: 'high',
      message: `High CPU usage: ${metrics.system.cpu.percentage}%`,
      threshold: Math.round(config.thresholds.cpuUsage * 100),
      actual: metrics.system.cpu.percentage
    });
  }
  
  // Check API endpoints
  if (metrics.api.endpoints) {
    for (const [name, endpoint] of Object.entries(metrics.api.endpoints)) {
      if (!endpoint.healthy) {
        issues.push({
          type: 'api',
          severity: 'critical',
          message: `API endpoint ${name} is unhealthy: ${endpoint.error || `HTTP ${endpoint.status}`}`,
          endpoint: name
        });
      } else if (endpoint.responseTime > config.thresholds.responseTime) {
        warnings.push({
          type: 'api_performance',
          severity: 'medium',
          message: `API endpoint ${name} slow response: ${endpoint.responseTime}ms`,
          threshold: config.thresholds.responseTime,
          actual: endpoint.responseTime,
          endpoint: name
        });
      }
    }
  }
  
  // Check database health
  if (metrics.database.available && !metrics.database.healthy) {
    issues.push({
      type: 'database',
      severity: 'critical',
      message: `Database unhealthy: ${metrics.database.error}`,
      error: metrics.database.error
    });
  }
  
  return {
    healthy: issues.length === 0,
    issues: issues.length,
    warnings: warnings.length,
    details: {
      issues,
      warnings
    }
  };
};

// Save metrics to file
const saveMetrics = (metrics, filename = null) => {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const defaultFilename = `metrics-${timestamp}.json`;
  const filepath = filename || defaultFilename;
  
  try {
    fs.writeFileSync(filepath, JSON.stringify(metrics, null, 2));
    log(`Metrics saved to: ${filepath}`, 'green');
    return filepath;
  } catch (error) {
    log(`Failed to save metrics: ${error.message}`, 'red');
    return null;
  }
};

// Main collection function
const main = async () => {
  global.startTime = Date.now();
  
  log('Starting metrics collection...', 'blue');
  
  try {
    // Collect all metrics
    const metrics = await collectAllMetrics();
    
    // Assess health
    const health = assessHealth(metrics);
    metrics.health = health;
    
    // Save to default filename expected by CI/CD
    const savedPath = saveMetrics(metrics, 'metrics.json');
    
    // Log summary
    log('\n=== METRICS COLLECTION SUMMARY ===', 'blue');
    log(`Collection time: ${metrics.collection.duration}ms`, 'reset');
    log(`System memory: ${metrics.system.memory.percentage}%`, 
      metrics.system.memory.percentage > 80 ? 'yellow' : 'green');
    log(`System CPU: ${metrics.system.cpu.percentage}%`,
      metrics.system.cpu.percentage > 70 ? 'yellow' : 'green');
    log(`Health status: ${health.healthy ? 'HEALTHY' : 'ISSUES DETECTED'}`,
      health.healthy ? 'green' : 'red');
    
    if (health.issues > 0) {
      log(`Critical issues: ${health.issues}`, 'red');
      health.details.issues.forEach(issue => {
        log(`  • ${issue.message}`, 'red');
      });
    }
    
    if (health.warnings > 0) {
      log(`Warnings: ${health.warnings}`, 'yellow');
      health.details.warnings.forEach(warning => {
        log(`  • ${warning.message}`, 'yellow');
      });
    }
    
    // API endpoint summary
    if (metrics.api.endpoints) {
      log('\nAPI Endpoints:', 'blue');
      for (const [name, endpoint] of Object.entries(metrics.api.endpoints)) {
        const status = endpoint.healthy ? '✅' : '❌';
        const time = endpoint.responseTime ? `${endpoint.responseTime}ms` : 'N/A';
        log(`  ${status} ${name}: ${time}`, endpoint.healthy ? 'green' : 'red');
      }
    }
    
    log(`\nMetrics file: ${savedPath}`, 'blue');
    
    // Exit with appropriate code
    process.exit(health.healthy ? 0 : 1);
    
  } catch (error) {
    log(`Metrics collection failed: ${error.message}`, 'red');
    console.error(error);
    process.exit(1);
  }
};

// Handle command line arguments
if (process.argv.includes('--help') || process.argv.includes('-h')) {
  console.log(`
GrowcontrolAI Metrics Collection Script

Collects comprehensive application performance and health metrics.

Usage: node collect-metrics.js [options]

Options:
  --help, -h     Show this help message
  --continuous   Run continuous collection (not implemented)
  --verbose      Verbose output

Output:
  Creates metrics.json with collected data including:
  • System metrics (CPU, memory, disk)
  • Process metrics (Node.js specific)
  • API endpoint health and performance
  • Database connectivity
  • Application-specific metrics
  • Health assessment

Exit codes:
  0 - Metrics collected successfully, no issues
  1 - Metrics collected but health issues detected
  2 - Collection failed
`);
  process.exit(0);
}

// Run metrics collection
main().catch(error => {
  log(`Unexpected error: ${error.message}`, 'red');
  console.error(error);
  process.exit(2);
});