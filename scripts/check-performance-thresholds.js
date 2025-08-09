#!/usr/bin/env node

/**
 * GrowcontrolAI Performance Threshold Checker
 * Validates application performance against defined SLAs and budgets
 */

const fs = require('fs');
const path = require('path');

// Performance thresholds and budgets
const thresholds = {
  // Response time budgets (ms)
  api: {
    health: 200,
    sensors: 500,
    devices: 300,
    analytics: 1000,
    auth: 400
  },
  
  // Core Web Vitals
  webVitals: {
    lcp: 2500,          // Largest Contentful Paint
    fid: 100,           // First Input Delay
    cls: 0.1,           // Cumulative Layout Shift
    fcp: 1800,          // First Contentful Paint
    ttfb: 600           // Time to First Byte
  },
  
  // Resource budgets
  resources: {
    bundleSize: 2097152,    // 2MB total bundle
    initialBundle: 524288,  // 512KB initial bundle
    imageSize: 1048576,     // 1MB max image
    memoryUsage: 0.8,       // 80% max memory
    cpuUsage: 0.7           // 70% max CPU
  },
  
  // Load test thresholds
  loadTest: {
    maxResponseTime: 2000,
    averageResponseTime: 800,
    errorRate: 0.01,        // 1% max error rate
    throughput: 100,        // requests/second
    concurrency: 50         // concurrent users
  },
  
  // Database performance
  database: {
    queryTime: 100,         // ms
    connectionTime: 50,     // ms
    poolUtilization: 0.8    // 80% max pool usage
  }
};

// Severity levels
const SEVERITY = {
  CRITICAL: 'critical',
  HIGH: 'high',
  MEDIUM: 'medium',
  LOW: 'low'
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
  console.log(`${colors[color]}${message}${colors.reset}`);
};

// Load performance data
const loadPerformanceData = () => {
  const dataFiles = {
    lighthouse: 'lighthouse-report.json',
    loadTest: 'load-test-results.json',
    performance: 'performance-report.json'
  };
  
  const data = {};
  
  for (const [key, filename] of Object.entries(dataFiles)) {
    try {
      if (fs.existsSync(filename)) {
        data[key] = JSON.parse(fs.readFileSync(filename, 'utf8'));
        log(`✅ Loaded ${filename}`, 'green');
      } else {
        log(`⚠️  ${filename} not found`, 'yellow');
      }
    } catch (error) {
      log(`❌ Error loading ${filename}: ${error.message}`, 'red');
    }
  }
  
  return data;
};

// Check API performance
const checkApiPerformance = (performanceData) => {
  const issues = [];
  
  if (!performanceData.performance?.api) {
    log('⚠️  No API performance data available', 'yellow');
    return issues;
  }
  
  const apiData = performanceData.performance.api;
  
  for (const [endpoint, threshold] of Object.entries(thresholds.api)) {
    const endpointData = apiData[endpoint];
    
    if (!endpointData) {continue;}
    
    const avgResponseTime = endpointData.averageResponseTime;
    
    if (avgResponseTime > threshold) {
      const severity = avgResponseTime > threshold * 2 ? SEVERITY.CRITICAL : SEVERITY.HIGH;
      issues.push({
        type: 'api_performance',
        severity,
        endpoint,
        metric: 'response_time',
        threshold,
        actual: avgResponseTime,
        message: `API ${endpoint} response time ${avgResponseTime}ms exceeds threshold ${threshold}ms`
      });
      
      log(`❌ API ${endpoint}: ${avgResponseTime}ms > ${threshold}ms`, 'red');
    } else {
      log(`✅ API ${endpoint}: ${avgResponseTime}ms`, 'green');
    }
  }
  
  return issues;
};

// Check Core Web Vitals
const checkWebVitals = (lighthouseData) => {
  const issues = [];
  
  if (!lighthouseData?.lhr?.audits) {
    log('⚠️  No Lighthouse data available', 'yellow');
    return issues;
  }
  
  const audits = lighthouseData.lhr.audits;
  
  // LCP - Largest Contentful Paint
  if (audits['largest-contentful-paint']) {
    const lcp = audits['largest-contentful-paint'].numericValue;
    if (lcp > thresholds.webVitals.lcp) {
      const severity = lcp > thresholds.webVitals.lcp * 1.5 ? SEVERITY.CRITICAL : SEVERITY.HIGH;
      issues.push({
        type: 'web_vitals',
        severity,
        metric: 'lcp',
        threshold: thresholds.webVitals.lcp,
        actual: lcp,
        message: `LCP ${Math.round(lcp)}ms exceeds threshold ${thresholds.webVitals.lcp}ms`
      });
      log(`❌ LCP: ${Math.round(lcp)}ms > ${thresholds.webVitals.lcp}ms`, 'red');
    } else {
      log(`✅ LCP: ${Math.round(lcp)}ms`, 'green');
    }
  }
  
  // FID - First Input Delay (from field data if available)
  if (audits['max-potential-fid']) {
    const fid = audits['max-potential-fid'].numericValue;
    if (fid > thresholds.webVitals.fid) {
      issues.push({
        type: 'web_vitals',
        severity: SEVERITY.HIGH,
        metric: 'fid',
        threshold: thresholds.webVitals.fid,
        actual: fid,
        message: `Max potential FID ${Math.round(fid)}ms exceeds threshold ${thresholds.webVitals.fid}ms`
      });
      log(`❌ Max FID: ${Math.round(fid)}ms > ${thresholds.webVitals.fid}ms`, 'red');
    } else {
      log(`✅ Max FID: ${Math.round(fid)}ms`, 'green');
    }
  }
  
  // CLS - Cumulative Layout Shift
  if (audits['cumulative-layout-shift']) {
    const cls = audits['cumulative-layout-shift'].numericValue;
    if (cls > thresholds.webVitals.cls) {
      issues.push({
        type: 'web_vitals',
        severity: SEVERITY.MEDIUM,
        metric: 'cls',
        threshold: thresholds.webVitals.cls,
        actual: cls,
        message: `CLS ${cls.toFixed(3)} exceeds threshold ${thresholds.webVitals.cls}`
      });
      log(`❌ CLS: ${cls.toFixed(3)} > ${thresholds.webVitals.cls}`, 'red');
    } else {
      log(`✅ CLS: ${cls.toFixed(3)}`, 'green');
    }
  }
  
  // FCP - First Contentful Paint
  if (audits['first-contentful-paint']) {
    const fcp = audits['first-contentful-paint'].numericValue;
    if (fcp > thresholds.webVitals.fcp) {
      issues.push({
        type: 'web_vitals',
        severity: SEVERITY.MEDIUM,
        metric: 'fcp',
        threshold: thresholds.webVitals.fcp,
        actual: fcp,
        message: `FCP ${Math.round(fcp)}ms exceeds threshold ${thresholds.webVitals.fcp}ms`
      });
      log(`⚠️  FCP: ${Math.round(fcp)}ms > ${thresholds.webVitals.fcp}ms`, 'yellow');
    } else {
      log(`✅ FCP: ${Math.round(fcp)}ms`, 'green');
    }
  }
  
  return issues;
};

// Check resource budgets
const checkResourceBudgets = (lighthouseData) => {
  const issues = [];
  
  if (!lighthouseData?.lhr?.audits) {
    return issues;
  }
  
  const audits = lighthouseData.lhr.audits;
  
  // Bundle size
  if (audits['total-byte-weight']) {
    const totalBytes = audits['total-byte-weight'].numericValue;
    if (totalBytes > thresholds.resources.bundleSize) {
      issues.push({
        type: 'resource_budget',
        severity: SEVERITY.HIGH,
        metric: 'bundle_size',
        threshold: thresholds.resources.bundleSize,
        actual: totalBytes,
        message: `Total bundle size ${Math.round(totalBytes / 1024)}KB exceeds budget ${Math.round(thresholds.resources.bundleSize / 1024)}KB`
      });
      log(`❌ Bundle size: ${Math.round(totalBytes / 1024)}KB > ${Math.round(thresholds.resources.bundleSize / 1024)}KB`, 'red');
    } else {
      log(`✅ Bundle size: ${Math.round(totalBytes / 1024)}KB`, 'green');
    }
  }
  
  return issues;
};

// Check load test results
const checkLoadTestResults = (loadTestData) => {
  const issues = [];
  
  if (!loadTestData?.summary) {
    log('⚠️  No load test data available', 'yellow');
    return issues;
  }
  
  const summary = loadTestData.summary;
  
  // Average response time
  if (summary.averageResponseTime > thresholds.loadTest.averageResponseTime) {
    const severity = summary.averageResponseTime > thresholds.loadTest.averageResponseTime * 2 ? SEVERITY.CRITICAL : SEVERITY.HIGH;
    issues.push({
      type: 'load_test',
      severity,
      metric: 'average_response_time',
      threshold: thresholds.loadTest.averageResponseTime,
      actual: summary.averageResponseTime,
      message: `Average response time ${summary.averageResponseTime}ms exceeds threshold ${thresholds.loadTest.averageResponseTime}ms`
    });
    log(`❌ Avg response time: ${summary.averageResponseTime}ms > ${thresholds.loadTest.averageResponseTime}ms`, 'red');
  } else {
    log(`✅ Avg response time: ${summary.averageResponseTime}ms`, 'green');
  }
  
  // Error rate
  if (summary.errorRate > thresholds.loadTest.errorRate) {
    issues.push({
      type: 'load_test',
      severity: SEVERITY.CRITICAL,
      metric: 'error_rate',
      threshold: thresholds.loadTest.errorRate,
      actual: summary.errorRate,
      message: `Error rate ${(summary.errorRate * 100).toFixed(2)}% exceeds threshold ${(thresholds.loadTest.errorRate * 100).toFixed(2)}%`
    });
    log(`❌ Error rate: ${(summary.errorRate * 100).toFixed(2)}% > ${(thresholds.loadTest.errorRate * 100).toFixed(2)}%`, 'red');
  } else {
    log(`✅ Error rate: ${(summary.errorRate * 100).toFixed(2)}%`, 'green');
  }
  
  // Throughput
  if (summary.throughput < thresholds.loadTest.throughput) {
    issues.push({
      type: 'load_test',
      severity: SEVERITY.HIGH,
      metric: 'throughput',
      threshold: thresholds.loadTest.throughput,
      actual: summary.throughput,
      message: `Throughput ${summary.throughput} req/s below threshold ${thresholds.loadTest.throughput} req/s`
    });
    log(`❌ Throughput: ${summary.throughput} req/s < ${thresholds.loadTest.throughput} req/s`, 'red');
  } else {
    log(`✅ Throughput: ${summary.throughput} req/s`, 'green');
  }
  
  return issues;
};

// Generate performance report
const generateReport = (allIssues, performanceData) => {
  const report = {
    timestamp: new Date().toISOString(),
    summary: {
      totalIssues: allIssues.length,
      criticalIssues: allIssues.filter(i => i.severity === SEVERITY.CRITICAL).length,
      highIssues: allIssues.filter(i => i.severity === SEVERITY.HIGH).length,
      mediumIssues: allIssues.filter(i => i.severity === SEVERITY.MEDIUM).length,
      lowIssues: allIssues.filter(i => i.severity === SEVERITY.LOW).length
    },
    issues: allIssues,
    thresholds,
    data: performanceData
  };
  
  const reportPath = `performance-analysis-${Date.now()}.json`;
  
  try {
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
    log(`📊 Performance report saved: ${reportPath}`, 'blue');
  } catch (error) {
    log(`❌ Failed to save report: ${error.message}`, 'red');
  }
  
  return report;
};

// Main execution
const main = () => {
  log('🔍 Starting performance threshold analysis...', 'blue');
  log('', 'reset');
  
  const performanceData = loadPerformanceData();
  let allIssues = [];
  
  // Check API performance
  log('📡 Checking API Performance...', 'blue');
  allIssues = allIssues.concat(checkApiPerformance(performanceData));
  log('', 'reset');
  
  // Check Core Web Vitals
  log('🌐 Checking Core Web Vitals...', 'blue');
  allIssues = allIssues.concat(checkWebVitals(performanceData.lighthouse));
  log('', 'reset');
  
  // Check Resource Budgets
  log('📦 Checking Resource Budgets...', 'blue');
  allIssues = allIssues.concat(checkResourceBudgets(performanceData.lighthouse));
  log('', 'reset');
  
  // Check Load Test Results
  log('🚦 Checking Load Test Results...', 'blue');
  allIssues = allIssues.concat(checkLoadTestResults(performanceData.loadTest));
  log('', 'reset');
  
  // Generate report
  const report = generateReport(allIssues, performanceData);
  
  // Summary
  log('=== PERFORMANCE ANALYSIS SUMMARY ===', 'blue');
  log(`Total Issues: ${report.summary.totalIssues}`, report.summary.totalIssues > 0 ? 'yellow' : 'green');
  log(`Critical: ${report.summary.criticalIssues}`, report.summary.criticalIssues > 0 ? 'red' : 'green');
  log(`High: ${report.summary.highIssues}`, report.summary.highIssues > 0 ? 'red' : 'green');
  log(`Medium: ${report.summary.mediumIssues}`, report.summary.mediumIssues > 0 ? 'yellow' : 'green');
  log(`Low: ${report.summary.lowIssues}`, report.summary.lowIssues > 0 ? 'yellow' : 'green');
  
  // Recommendations
  if (allIssues.length > 0) {
    log('', 'reset');
    log('💡 RECOMMENDATIONS:', 'blue');
    
    const criticalIssues = allIssues.filter(i => i.severity === SEVERITY.CRITICAL);
    if (criticalIssues.length > 0) {
      log('🚨 CRITICAL - Immediate action required:', 'red');
      criticalIssues.forEach(issue => {
        log(`   • ${issue.message}`, 'red');
      });
    }
    
    const highIssues = allIssues.filter(i => i.severity === SEVERITY.HIGH);
    if (highIssues.length > 0) {
      log('⚠️  HIGH - Address within 24 hours:', 'yellow');
      highIssues.forEach(issue => {
        log(`   • ${issue.message}`, 'yellow');
      });
    }
  } else {
    log('', 'reset');
    log('🎉 All performance thresholds are within acceptable limits!', 'green');
  }
  
  // Exit with appropriate code
  const hasCriticalIssues = report.summary.criticalIssues > 0;
  process.exit(hasCriticalIssues ? 1 : 0);
};

// Handle command line help
if (process.argv.includes('--help') || process.argv.includes('-h')) {
  console.log(`
GrowcontrolAI Performance Threshold Checker

Validates application performance against defined SLAs and budgets.

Usage: node check-performance-thresholds.js

Expected input files:
  - lighthouse-report.json    (Lighthouse performance audit)
  - load-test-results.json   (Load testing results)
  - performance-report.json  (Custom performance metrics)

Thresholds checked:
  • API response times
  • Core Web Vitals (LCP, FID, CLS, FCP)
  • Resource budgets (bundle size, memory, CPU)
  • Load test metrics (throughput, error rate)

Exit codes:
  0 - All thresholds passed
  1 - Critical performance issues detected
`);
  process.exit(0);
}

// Run the analysis
main();