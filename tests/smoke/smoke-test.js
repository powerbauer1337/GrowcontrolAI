#!/usr/bin/env node

/**
 * GrowcontrolAI Smoke Tests
 * Quick validation that core functionality works after deployment
 */

const http = require('http');
const https = require('https');

// Configuration
const config = {
  environments: {
    local: 'http://localhost:3000',
    staging: 'https://staging.growcontrolai.app',
    production: 'https://growcontrolai.app'
  },
  timeout: 10000,
  retries: 3
};

// Color codes
const colors = {
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[36m',
  reset: '\x1b[0m'
};

const log = (message, color = 'reset') => {
  console.log(`${colors[color]}${message}${colors.reset}`);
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
      path: urlObj.pathname,
      method: options.method || 'GET',
      headers: options.headers || {},
      timeout: options.timeout || config.timeout
    };
    
    const req = client.request(requestOptions, (res) => {
      const responseTime = Date.now() - startTime;
      let data = '';
      
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        resolve({
          status: res.statusCode,
          responseTime,
          data: data ? JSON.parse(data) : null,
          headers: res.headers
        });
      });
    });
    
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Request timeout'));
    });
    
    req.end();
  });
};

// Smoke tests
const smokeTests = [
  {
    name: 'Health Check',
    path: '/health',
    expectedStatus: 200,
    critical: true,
    validate: (response) => {
      return response.data && response.data.status === 'ok';
    }
  },
  {
    name: 'Sensors API',
    path: '/api/sensors',
    expectedStatus: 200,
    critical: true,
    validate: (response) => {
      return Array.isArray(response.data) || response.data === null;
    }
  },
  {
    name: 'Devices API',
    path: '/api/devices',
    expectedStatus: 200,
    critical: false,
    validate: (response) => {
      return Array.isArray(response.data) || response.data === null;
    }
  },
  {
    name: 'Analytics API',
    path: '/api/analytics',
    expectedStatus: 200,
    critical: false,
    validate: (response) => {
      return response.data !== undefined;
    }
  },
  {
    name: 'Auth Status',
    path: '/api/auth/status',
    expectedStatus: 200,
    critical: false,
    validate: (response) => {
      return response.data && typeof response.data.authenticated === 'boolean';
    }
  }
];

// Run individual smoke test
const runSmokeTest = async (baseUrl, test) => {
  const url = `${baseUrl}${test.path}`;
  
  try {
    const response = await makeRequest(url);
    
    // Check status code
    if (response.status !== test.expectedStatus) {
      return {
        ...test,
        passed: false,
        error: `Expected status ${test.expectedStatus}, got ${response.status}`,
        responseTime: response.responseTime
      };
    }
    
    // Check custom validation
    if (test.validate && !test.validate(response)) {
      return {
        ...test,
        passed: false,
        error: 'Custom validation failed',
        responseTime: response.responseTime,
        data: response.data
      };
    }
    
    return {
      ...test,
      passed: true,
      responseTime: response.responseTime,
      data: response.data
    };
    
  } catch (error) {
    return {
      ...test,
      passed: false,
      error: error.message,
      responseTime: 0
    };
  }
};

// Run all smoke tests for an environment
const runSmokeTestSuite = async (environment) => {
  const baseUrl = config.environments[environment];
  if (!baseUrl) {
    throw new Error(`Unknown environment: ${environment}`);
  }
  
  log(`Running smoke tests against: ${baseUrl}`, 'blue');
  log('', 'reset');
  
  const results = {
    environment,
    baseUrl,
    timestamp: new Date().toISOString(),
    tests: [],
    summary: {
      total: smokeTests.length,
      passed: 0,
      failed: 0,
      critical_failed: 0
    }
  };
  
  for (const test of smokeTests) {
    log(`Running: ${test.name}...`, 'blue');
    
    const result = await runSmokeTest(baseUrl, test);
    results.tests.push(result);
    
    if (result.passed) {
      results.summary.passed++;
      log(`✅ ${test.name}: ${result.responseTime}ms`, 'green');
    } else {
      results.summary.failed++;
      if (test.critical) {
        results.summary.critical_failed++;
      }
      log(`❌ ${test.name}: ${result.error}`, 'red');
    }
  }
  
  return results;
};

// Generate simple report
const generateReport = (results) => {
  log('\n=== SMOKE TEST RESULTS ===', 'blue');
  log(`Environment: ${results.environment}`, 'reset');
  log(`Target: ${results.baseUrl}`, 'reset');
  log(`Timestamp: ${results.timestamp}`, 'reset');
  log('', 'reset');
  
  log('Summary:', 'blue');
  log(`Total tests: ${results.summary.total}`, 'reset');
  log(`Passed: ${results.summary.passed}`, results.summary.passed === results.summary.total ? 'green' : 'yellow');
  log(`Failed: ${results.summary.failed}`, results.summary.failed === 0 ? 'green' : 'red');
  log(`Critical failures: ${results.summary.critical_failed}`, results.summary.critical_failed === 0 ? 'green' : 'red');
  
  if (results.summary.failed > 0) {
    log('\nFailed tests:', 'red');
    results.tests
      .filter(test => !test.passed)
      .forEach(test => {
        const critical = test.critical ? ' (CRITICAL)' : '';
        log(`  • ${test.name}${critical}: ${test.error}`, 'red');
      });
  }
  
  // Performance summary
  const avgResponseTime = results.tests
    .filter(test => test.passed && test.responseTime > 0)
    .reduce((sum, test) => sum + test.responseTime, 0) / results.tests.filter(test => test.passed).length;
  
  if (avgResponseTime) {
    log(`\nAverage response time: ${Math.round(avgResponseTime)}ms`, 'blue');
  }
  
  return results;
};

// Main execution
const main = async () => {
  const environment = process.argv[2] || 'local';
  
  try {
    const results = await runSmokeTestSuite(environment);
    generateReport(results);
    
    // Exit with appropriate code
    const success = results.summary.critical_failed === 0;
    log(`\n${success ? '🎉 Smoke tests PASSED' : '💥 Smoke tests FAILED'}`, success ? 'green' : 'red');
    
    process.exitCode = success ? 0 : 1;
    
  } catch (error) {
    log(`Smoke tests failed: ${error.message}`, 'red');
    process.exitCode = 1;
    return;
  }
};

// Handle help
if (process.argv.includes('--help') || process.argv.includes('-h')) {
  console.log(`
GrowcontrolAI Smoke Tests

Usage: node smoke-test.js [environment]

Environments:
  local       - http://localhost:3000 (default)
  staging     - https://staging.growcontrolai.app
  production  - https://growcontrolai.app

Examples:
  node smoke-test.js                # Test local environment
  node smoke-test.js staging        # Test staging environment
  node smoke-test.js production     # Test production environment
`);
  process.exitCode = 0;
}

// Run smoke tests
main().catch(error => {
  log(`Unexpected error: ${error.message}`, 'red');
  console.error(error);
  process.exitCode = 1;
});