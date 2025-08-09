#!/usr/bin/env node

/**
 * GrowcontrolAI Health Check Script
 * Comprehensive health monitoring for production and staging environments
 */

const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');

// Configuration
const config = {
  environments: {
    production: {
      baseUrl: 'https://growcontrolai.app',
      timeout: 10000,
      retries: 3
    },
    staging: {
      baseUrl: 'https://staging.growcontrolai.app',
      timeout: 10000,
      retries: 3
    },
    local: {
      baseUrl: 'http://localhost:3000',
      timeout: 5000,
      retries: 2
    }
  },
  thresholds: {
    responseTime: 2000, // ms
    memoryUsage: 0.8,   // 80%
    cpuUsage: 0.7,      // 70%
    diskUsage: 0.85     // 85%
  }
};

// Health check endpoints
const endpoints = [
  { path: '/health', name: 'Basic Health', critical: true },
  { path: '/api/sensors', name: 'Sensors API', critical: true },
  { path: '/api/devices', name: 'Devices API', critical: false },
  { path: '/api/analytics', name: 'Analytics API', critical: false },
  { path: '/api/auth/status', name: 'Auth Status', critical: true }
];

// Utility functions
const log = (message, type = 'info') => {
  const timestamp = new Date().toISOString();
  const colors = {
    info: '\x1b[36m',    // Cyan
    success: '\x1b[32m', // Green
    warning: '\x1b[33m', // Yellow
    error: '\x1b[31m',   // Red
    reset: '\x1b[0m'     // Reset
  };
  
  console.log(`${colors[type]}[${timestamp}] ${message}${colors.reset}`);
};

// HTTP request helper
const makeRequest = (url, options = {}) => {
  return new Promise((resolve, reject) => {
    const startTime = Date.now();
    const urlObj = new URL(url);
    const client = urlObj.protocol === 'https:' ? https : http;
    
    const requestOptions = {
      hostname: urlObj.hostname,
      port: urlObj.port,
      path: urlObj.pathname + urlObj.search,
      method: options.method || 'GET',
      headers: options.headers || {},
      timeout: options.timeout || 5000
    };
    
    const req = client.request(requestOptions, (res) => {
      const responseTime = Date.now() - startTime;
      let data = '';
      
      res.on('data', chunk => {
        data += chunk;
      });
      
      res.on('end', () => {
        try {
          const jsonData = data ? JSON.parse(data) : {};
          resolve({
            status: res.statusCode,
            headers: res.headers,
            data: jsonData,
            responseTime,
            rawData: data
          });
        } catch (e) {
          resolve({
            status: res.statusCode,
            headers: res.headers,
            data: null,
            responseTime,
            rawData: data
          });
        }
      });
    });
    
    req.on('error', (err) => {
      reject({
        error: err.message,
        responseTime: Date.now() - startTime
      });
    });
    
    req.on('timeout', () => {
      req.destroy();
      reject({
        error: 'Request timeout',
        responseTime: Date.now() - startTime
      });
    });
    
    req.end();
  });
};

// Retry wrapper
const withRetry = async (fn, retries = 3) => {
  for (let i = 0; i < retries; i++) {
    try {
      return await fn();
    } catch (error) {
      if (i === retries - 1) {throw error;}
      log(`Retry attempt ${i + 1}/${retries} after error: ${error.error || error.message}`, 'warning');
      await new Promise(resolve => setTimeout(resolve, 1000 * (i + 1))); // Exponential backoff
    }
  }
};

// Individual health checks
const checkEndpoint = async (baseUrl, endpoint, envConfig) => {
  const url = `${baseUrl}${endpoint.path}`;
  
  try {
    const result = await withRetry(
      () => makeRequest(url, { timeout: envConfig.timeout }),
      envConfig.retries
    );
    
    const isHealthy = result.status >= 200 && result.status < 300;
    const isSlowResponse = result.responseTime > config.thresholds.responseTime;
    
    return {
      name: endpoint.name,
      path: endpoint.path,
      url,
      healthy: isHealthy,
      critical: endpoint.critical,
      status: result.status,
      responseTime: result.responseTime,
      slow: isSlowResponse,
      data: result.data,
      headers: result.headers
    };
  } catch (error) {
    return {
      name: endpoint.name,
      path: endpoint.path,
      url,
      healthy: false,
      critical: endpoint.critical,
      error: error.error || error.message,
      responseTime: error.responseTime || 0
    };
  }
};

// System metrics check
const checkSystemMetrics = async (baseUrl, envConfig) => {
  try {
    const result = await withRetry(
      () => makeRequest(`${baseUrl}/metrics`, { timeout: envConfig.timeout }),
      envConfig.retries
    );
    
    if (result.status === 200 && result.data) {
      const metrics = result.data;
      return {
        memory: {
          usage: metrics.memory?.usage || 0,
          total: metrics.memory?.total || 0,
          percentage: metrics.memory?.percentage || 0,
          healthy: (metrics.memory?.percentage || 0) < config.thresholds.memoryUsage
        },
        cpu: {
          usage: metrics.cpu?.usage || 0,
          healthy: (metrics.cpu?.usage || 0) < config.thresholds.cpuUsage
        },
        disk: {
          usage: metrics.disk?.usage || 0,
          total: metrics.disk?.total || 0,
          percentage: metrics.disk?.percentage || 0,
          healthy: (metrics.disk?.percentage || 0) < config.thresholds.diskUsage
        },
        uptime: metrics.uptime || 0
      };
    }
    
    return { available: false, message: 'Metrics endpoint not available' };
  } catch (error) {
    return { available: false, error: error.error || error.message };
  }
};

// Database connectivity check
const checkDatabase = async (baseUrl, envConfig) => {
  try {
    const result = await withRetry(
      () => makeRequest(`${baseUrl}/health/database`, { timeout: envConfig.timeout }),
      envConfig.retries
    );
    
    return {
      healthy: result.status === 200,
      status: result.status,
      responseTime: result.responseTime,
      data: result.data
    };
  } catch (error) {
    return {
      healthy: false,
      error: error.error || error.message
    };
  }
};

// External dependencies check
const checkExternalDeps = async (baseUrl, envConfig) => {
  const dependencies = [
    { name: 'MQTT Broker', path: '/health/mqtt' },
    { name: 'Time Series DB', path: '/health/timeseries' },
    { name: 'AI Service', path: '/health/ai' }
  ];
  
  const results = [];
  
  for (const dep of dependencies) {
    try {
      const result = await withRetry(
        () => makeRequest(`${baseUrl}${dep.path}`, { timeout: envConfig.timeout }),
        envConfig.retries
      );
      
      results.push({
        name: dep.name,
        healthy: result.status === 200,
        status: result.status,
        responseTime: result.responseTime,
        data: result.data
      });
    } catch (error) {
      results.push({
        name: dep.name,
        healthy: false,
        error: error.error || error.message
      });
    }
  }
  
  return results;
};

// Main health check function
const performHealthCheck = async (environment) => {
  const envConfig = config.environments[environment];
  if (!envConfig) {
    throw new Error(`Unknown environment: ${environment}`);
  }
  
  log(`Starting health check for ${environment} environment`, 'info');
  log(`Target: ${envConfig.baseUrl}`, 'info');
  
  const results = {
    environment,
    timestamp: new Date().toISOString(),
    baseUrl: envConfig.baseUrl,
    endpoints: [],
    systemMetrics: null,
    database: null,
    externalDeps: [],
    overall: {
      healthy: true,
      criticalIssues: 0,
      totalIssues: 0
    }
  };
  
  // Check all endpoints
  log('Checking API endpoints...', 'info');
  for (const endpoint of endpoints) {
    const result = await checkEndpoint(envConfig.baseUrl, endpoint, envConfig);
    results.endpoints.push(result);
    
    if (!result.healthy) {
      results.overall.totalIssues++;
      if (result.critical) {
        results.overall.criticalIssues++;
      }
      log(`❌ ${result.name}: ${result.error || `HTTP ${result.status}`}`, 'error');
    } else {
      const slowWarning = result.slow ? ' (SLOW)' : '';
      log(`✅ ${result.name}: ${result.responseTime}ms${slowWarning}`, 'success');
    }
  }
  
  // Check system metrics
  log('Checking system metrics...', 'info');
  results.systemMetrics = await checkSystemMetrics(envConfig.baseUrl, envConfig);
  if (results.systemMetrics.available !== false) {
    const metrics = results.systemMetrics;
    if (!metrics.memory.healthy || !metrics.cpu.healthy || !metrics.disk.healthy) {
      results.overall.totalIssues++;
      log('⚠️  System metrics show resource constraints', 'warning');
    } else {
      log('✅ System metrics are healthy', 'success');
    }
  }
  
  // Check database
  log('Checking database connectivity...', 'info');
  results.database = await checkDatabase(envConfig.baseUrl, envConfig);
  if (!results.database.healthy) {
    results.overall.totalIssues++;
    results.overall.criticalIssues++;
    log('❌ Database connectivity failed', 'error');
  } else {
    log(`✅ Database: ${results.database.responseTime}ms`, 'success');
  }
  
  // Check external dependencies
  log('Checking external dependencies...', 'info');
  results.externalDeps = await checkExternalDeps(envConfig.baseUrl, envConfig);
  for (const dep of results.externalDeps) {
    if (!dep.healthy) {
      results.overall.totalIssues++;
      log(`⚠️  ${dep.name}: ${dep.error || `HTTP ${dep.status}`}`, 'warning');
    } else {
      log(`✅ ${dep.name}: ${dep.responseTime}ms`, 'success');
    }
  }
  
  // Overall health assessment
  results.overall.healthy = results.overall.criticalIssues === 0;
  
  return results;
};

// Generate report
const generateReport = (results) => {
  const reportPath = `health-report-${results.environment}-${Date.now()}.json`;
  
  try {
    fs.writeFileSync(reportPath, JSON.stringify(results, null, 2));
    log(`Health report saved: ${reportPath}`, 'info');
  } catch (error) {
    log(`Failed to save report: ${error.message}`, 'error');
  }
  
  return results;
};

// Main execution
const main = async () => {
  const environment = process.argv[2] || 'local';
  const generateReportFile = process.argv.includes('--report');
  
  try {
    const results = await performHealthCheck(environment);
    
    if (generateReportFile) {
      generateReport(results);
    }
    
    // Summary
    log('\n=== HEALTH CHECK SUMMARY ===', 'info');
    log(`Environment: ${results.environment}`, 'info');
    log(`Total Issues: ${results.overall.totalIssues}`, results.overall.totalIssues > 0 ? 'warning' : 'success');
    log(`Critical Issues: ${results.overall.criticalIssues}`, results.overall.criticalIssues > 0 ? 'error' : 'success');
    log(`Overall Status: ${results.overall.healthy ? 'HEALTHY' : 'UNHEALTHY'}`, results.overall.healthy ? 'success' : 'error');
    
    // Exit with appropriate code
    process.exit(results.overall.healthy ? 0 : 1);
    
  } catch (error) {
    log(`Health check failed: ${error.message}`, 'error');
    process.exit(1);
  }
};

// Handle command line help
if (process.argv.includes('--help') || process.argv.includes('-h')) {
  console.log(`
GrowcontrolAI Health Check Script

Usage: node health-check.js [environment] [options]

Environments:
  local       - http://localhost:3000 (default)
  staging     - https://staging.growcontrolai.app
  production  - https://growcontrolai.app

Options:
  --report    - Generate detailed JSON report
  --help, -h  - Show this help message

Examples:
  node health-check.js                    # Check local environment
  node health-check.js production         # Check production
  node health-check.js staging --report   # Check staging with report
`);
  process.exit(0);
}

// Run the health check
main().catch(error => {
  log(`Unexpected error: ${error.message}`, 'error');
  console.error(error);
  process.exit(1);
});