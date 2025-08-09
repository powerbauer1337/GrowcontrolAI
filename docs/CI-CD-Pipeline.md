# GrowcontrolAI CI/CD Pipeline Documentation

## Overview

This document describes the comprehensive CI/CD pipeline implemented for the GrowcontrolAI project, focusing on performance engineering, reliability, and automated quality gates.

## Pipeline Architecture

### 🔄 Continuous Integration (CI)

**Workflow**: `.github/workflows/ci.yml`

#### Multi-Matrix Testing
- **Node.js versions**: 16, 18, 20
- **Test types**: Unit, Integration, E2E
- **Quality gates**: Linting, Type checking, Security scanning, Coverage

#### Performance Budgets
- **Response time**: < 2s API endpoints
- **Bundle size**: < 2MB total, < 512KB initial
- **Memory usage**: < 80% system memory
- **Test coverage**: ≥ 80% branches, functions, lines, statements

### 🚀 Continuous Deployment (CD)

**Workflow**: `.github/workflows/deploy.yml`

#### Environments
- **Staging**: Auto-deploy on main branch merge
- **Production**: Manual deploy on version tags
- **Rollback**: Automated rollback on failure

#### Deployment Strategy
- **Blue/Green deployments** with health checks
- **Database migrations** with rollback capability
- **Zero-downtime deployment** with gradual traffic shifting

### 📊 Performance Monitoring

**Workflow**: `.github/workflows/monitoring.yml`

#### Monitoring Schedule
- **Performance tests**: Every 6 hours
- **Health checks**: Every 30 minutes
- **Security scans**: Daily
- **Dependency audits**: Weekly

## Quality Gates

### 8-Step Validation Framework

1. **Syntax Validation**: ESLint, Prettier formatting
2. **Type Checking**: Node.js syntax validation
3. **Linting**: Code quality, security patterns
4. **Security Scanning**: Vulnerability assessment, OWASP compliance
5. **Testing**: Unit (≥80%), Integration (≥70%), E2E coverage
6. **Performance**: Response time, memory, CPU thresholds
7. **Documentation**: Completeness, accuracy validation
8. **Integration**: Cross-service compatibility, API contracts

### Performance Thresholds

#### API Performance
```yaml
endpoints:
  health: 200ms
  sensors: 500ms
  devices: 300ms
  analytics: 1000ms
  auth: 400ms
```

#### Core Web Vitals
```yaml
metrics:
  lcp: 2500ms    # Largest Contentful Paint
  fid: 100ms     # First Input Delay
  cls: 0.1       # Cumulative Layout Shift
  fcp: 1800ms    # First Contentful Paint
  ttfb: 600ms    # Time to First Byte
```

#### Load Testing
```yaml
thresholds:
  max_response_time: 2000ms
  average_response_time: 800ms
  error_rate: 1%
  throughput: 100 req/s
  concurrent_users: 50
```

## Security Integration

### Automated Security Scanning
- **npm audit**: Dependency vulnerability scanning
- **Snyk**: Third-party security analysis
- **CodeQL**: Static code analysis for security patterns
- **Container scanning**: Docker image vulnerability assessment

### Security Thresholds
- **Critical vulnerabilities**: 0 allowed
- **High vulnerabilities**: ≤ 5 allowed
- **OWASP compliance**: Required for production
- **Dependency freshness**: Weekly updates

## Monitoring & Alerting

### Health Monitoring
- **Uptime monitoring**: 99.9% SLA target
- **Response time**: < 2s average
- **Error rate**: < 1% threshold
- **Resource usage**: Memory < 80%, CPU < 70%

### Alert Triggers
- **Critical**: Service down, security vulnerabilities
- **High**: Performance degradation > 50%
- **Medium**: Resource usage > 80%
- **Low**: Dependency updates available

### Metrics Collection
```javascript
// System metrics
- memory: { total, used, free, usage, percentage }
- cpu: { count, loadAvg, usage, percentage }
- uptime: system_uptime

// API metrics  
- endpoints: { status, responseTime, contentLength, healthy }
- database: { connectionTime, queryTime, healthy }

// Application metrics
- version: package_version
- environment: NODE_ENV
- features: { sensors, devices, analytics, ai }
```

## Scripts & Tools

### Deployment Scripts
- **`scripts/deploy.sh`**: Production deployment with rollback
- **`scripts/rollback.sh`**: Automated rollback with backup restore
- **`scripts/health-check.js`**: Comprehensive health validation

### Monitoring Scripts
- **`scripts/collect-metrics.js`**: Application metrics collection
- **`scripts/check-performance-thresholds.js`**: SLA validation

### Test Scripts
- **`tests/smoke/smoke-test.js`**: Post-deployment validation
- **Unit tests**: Fast, isolated component testing
- **Integration tests**: API and service integration
- **E2E tests**: Full user workflow validation

## Configuration Management

### Environment Variables
```bash
# Production
NODE_ENV=production
PORT=3000
DB_PATH=/opt/growcontrolai/data/growcontrol.db

# Monitoring
MONITORING_API_KEY=<secret>
MONITORING_ENDPOINT=<url>

# Deployment
DEPLOY_KEY=<secret>
API_ENDPOINT=<url>
```

### Docker Configuration
- **Multi-stage build**: Optimized production image
- **Security**: Non-root user, minimal attack surface
- **Health checks**: Built-in container health validation
- **Resource limits**: Memory and CPU constraints

## Performance Optimization

### Caching Strategy
- **NPM cache**: GitHub Actions cache for dependencies
- **Docker layer cache**: Multi-stage build optimization
- **Application cache**: Redis/Memory caching for API responses

### Parallel Execution
- **Test parallelization**: Jest with 50% max workers
- **Multi-matrix builds**: Parallel Node.js version testing
- **Concurrent deployments**: Blue/Green with load balancing

### Bundle Optimization
- **Tree shaking**: Remove unused code
- **Code splitting**: Lazy loading for non-critical components
- **Compression**: Gzip/Brotli for static assets
- **Image optimization**: WebP format, lazy loading

## Troubleshooting

### Common Issues

#### Build Failures
1. **Dependency conflicts**: Check package-lock.json
2. **Test failures**: Review test logs, increase timeouts
3. **Linting errors**: Run `npm run lint:fix`
4. **Type errors**: Validate Node.js syntax

#### Deployment Issues
1. **Health check failures**: Check service logs
2. **Database migration errors**: Review migration scripts
3. **Permission issues**: Validate file ownership
4. **Port conflicts**: Check service configuration

#### Performance Issues
1. **Memory leaks**: Monitor heap usage
2. **Slow queries**: Analyze database performance
3. **High CPU**: Profile application bottlenecks
4. **Network latency**: Check external service dependencies

### Monitoring Commands
```bash
# Check application health
npm run health

# Collect metrics
npm run metrics  

# Run smoke tests
npm run test:smoke production

# Performance analysis
npm run benchmark
```

## Best Practices

### Development Workflow
1. **Branch protection**: Require PR reviews, CI checks
2. **Semantic versioning**: Automated version bumps
3. **Commit conventions**: Conventional commits for changelog
4. **Code review**: Security, performance, maintainability

### Testing Strategy  
1. **Test pyramid**: 70% unit, 20% integration, 10% E2E
2. **Coverage targets**: ≥80% overall, ≥85% critical paths
3. **Performance testing**: Load, stress, spike testing
4. **Security testing**: Vulnerability, penetration testing

### Deployment Strategy
1. **Gradual rollout**: Canary → Blue/Green → Full deployment
2. **Monitoring first**: Establish baselines before deployment
3. **Rollback readiness**: Automated rollback triggers
4. **Communication**: Status updates, incident response

## Metrics & KPIs

### Development Metrics
- **Lead time**: Commit to production < 4 hours
- **Deployment frequency**: Multiple per day
- **Change failure rate**: < 5%
- **Mean time to recovery**: < 30 minutes

### Performance Metrics  
- **Availability**: 99.9% uptime SLA
- **Response time**: 95th percentile < 2s
- **Error rate**: < 0.1% for critical endpoints
- **Throughput**: > 1000 req/min peak capacity

### Quality Metrics
- **Test coverage**: ≥80% code coverage
- **Security vulnerabilities**: 0 critical, ≤5 high
- **Technical debt**: < 10% of development time
- **Documentation coverage**: ≥90% API endpoints

## Support & Maintenance

### Monitoring Dashboards
- **Application Performance**: Response times, error rates
- **Infrastructure**: CPU, memory, disk usage
- **Business Metrics**: User engagement, feature usage
- **Security**: Vulnerability scan results, audit logs

### Alert Escalation
1. **Level 1**: Development team notification
2. **Level 2**: On-call engineer escalation
3. **Level 3**: Management notification
4. **Level 4**: Customer communication

### Maintenance Windows
- **Scheduled**: Monthly security updates
- **Emergency**: Critical vulnerability patches
- **Database**: Weekly backup verification
- **Performance**: Quarterly optimization reviews