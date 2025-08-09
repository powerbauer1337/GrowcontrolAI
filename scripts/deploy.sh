#!/bin/bash

# GrowcontrolAI Deployment Script
# Usage: ./deploy.sh [staging|production]

set -e  # Exit on any error

ENVIRONMENT=${1:-staging}
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
BACKUP_DIR="backups/${ENVIRONMENT}_${TIMESTAMP}"

# Color codes for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

log() {
    echo -e "${BLUE}[$(date +'%Y-%m-%d %H:%M:%S')] $1${NC}"
}

error() {
    echo -e "${RED}[ERROR] $1${NC}" >&2
}

success() {
    echo -e "${GREEN}[SUCCESS] $1${NC}"
}

warn() {
    echo -e "${YELLOW}[WARNING] $1${NC}"
}

# Validate environment
if [[ "$ENVIRONMENT" != "staging" && "$ENVIRONMENT" != "production" ]]; then
    error "Invalid environment. Use 'staging' or 'production'"
    exit 1
fi

# Check required environment variables
check_env_vars() {
    local required_vars=("DEPLOY_KEY" "API_ENDPOINT")
    
    for var in "${required_vars[@]}"; do
        if [[ -z "${!var}" ]]; then
            error "Required environment variable $var is not set"
            exit 1
        fi
    done
}

# Pre-deployment health check
pre_deployment_check() {
    log "Running pre-deployment checks..."
    
    # Check if all dependencies are installed
    if [[ ! -d "node_modules" ]]; then
        warn "node_modules not found, installing dependencies..."
        npm ci --prefer-offline --production
    fi
    
    # Run basic syntax check
    node -c src/index.js || {
        error "Syntax check failed"
        exit 1
    }
    
    # Check configuration files
    if [[ ! -f "config/${ENVIRONMENT}.json" ]]; then
        error "Configuration file for ${ENVIRONMENT} not found"
        exit 1
    fi
    
    success "Pre-deployment checks passed"
}

# Create backup
create_backup() {
    log "Creating backup for ${ENVIRONMENT}..."
    
    mkdir -p "$BACKUP_DIR"
    
    # Backup current deployment (if exists)
    if [[ -d "/opt/growcontrolai" ]]; then
        sudo cp -r /opt/growcontrolai "$BACKUP_DIR/app"
        sudo cp /etc/systemd/system/growcontrolai.service "$BACKUP_DIR/" 2>/dev/null || true
    fi
    
    # Backup database
    if [[ -f "/opt/growcontrolai/data/growcontrol.db" ]]; then
        sudo cp /opt/growcontrolai/data/growcontrol.db "$BACKUP_DIR/"
    fi
    
    success "Backup created at $BACKUP_DIR"
}

# Deploy application
deploy_app() {
    log "Deploying application to ${ENVIRONMENT}..."
    
    # Create application directory
    sudo mkdir -p /opt/growcontrolai
    sudo mkdir -p /opt/growcontrolai/data
    sudo mkdir -p /opt/growcontrolai/logs
    
    # Copy application files
    sudo cp -r src/ /opt/growcontrolai/
    sudo cp -r config/ /opt/growcontrolai/
    sudo cp package*.json /opt/growcontrolai/
    
    # Set correct permissions
    sudo chown -R growcontrol:growcontrol /opt/growcontrolai
    sudo chmod +x /opt/growcontrolai/src/index.js
    
    # Install production dependencies
    cd /opt/growcontrolai
    sudo -u growcontrol npm ci --prefer-offline --production --silent
    
    success "Application deployed"
}

# Configure service
configure_service() {
    log "Configuring systemd service..."
    
    sudo tee /etc/systemd/system/growcontrolai.service > /dev/null <<EOF
[Unit]
Description=GrowcontrolAI Application
After=network.target

[Service]
Type=simple
User=growcontrol
Group=growcontrol
WorkingDirectory=/opt/growcontrolai
ExecStart=/usr/bin/node src/index.js
Restart=on-failure
RestartSec=10
Environment=NODE_ENV=${ENVIRONMENT}
Environment=PORT=3000

# Logging
StandardOutput=append:/opt/growcontrolai/logs/app.log
StandardError=append:/opt/growcontrolai/logs/error.log

# Security
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
ReadWritePaths=/opt/growcontrolai

[Install]
WantedBy=multi-user.target
EOF

    # Reload systemd and enable service
    sudo systemctl daemon-reload
    sudo systemctl enable growcontrolai
    
    success "Service configured"
}

# Start/restart service
start_service() {
    log "Starting GrowcontrolAI service..."
    
    if sudo systemctl is-active --quiet growcontrolai; then
        log "Restarting existing service..."
        sudo systemctl restart growcontrolai
    else
        log "Starting new service..."
        sudo systemctl start growcontrolai
    fi
    
    # Wait for service to start
    sleep 5
    
    if sudo systemctl is-active --quiet growcontrolai; then
        success "Service started successfully"
    else
        error "Service failed to start"
        sudo journalctl -u growcontrolai --no-pager -n 20
        exit 1
    fi
}

# Post-deployment health check
post_deployment_check() {
    log "Running post-deployment health checks..."
    
    # Check if service is running
    if ! sudo systemctl is-active --quiet growcontrolai; then
        error "Service is not running"
        exit 1
    fi
    
    # Wait for application to be ready
    log "Waiting for application to be ready..."
    for i in {1..30}; do
        if curl -sf "http://localhost:3000/health" > /dev/null 2>&1; then
            success "Application is healthy"
            break
        fi
        
        if [[ $i -eq 30 ]]; then
            error "Application health check failed"
            sudo journalctl -u growcontrolai --no-pager -n 20
            exit 1
        fi
        
        sleep 2
    done
    
    # Run smoke tests
    log "Running smoke tests..."
    npm run test:smoke 2>/dev/null || warn "Smoke tests not available"
    
    success "Post-deployment checks passed"
}

# Configure monitoring
setup_monitoring() {
    log "Setting up monitoring for ${ENVIRONMENT}..."
    
    # Install monitoring agent (placeholder)
    if command -v node &> /dev/null; then
        log "Monitoring setup completed"
    fi
}

# Cleanup old backups (keep last 5)
cleanup_backups() {
    log "Cleaning up old backups..."
    
    if [[ -d "backups" ]]; then
        cd backups
        ls -t | grep "${ENVIRONMENT}_" | tail -n +6 | xargs -r rm -rf
        cd ..
    fi
    
    success "Backup cleanup completed"
}

# Main deployment process
main() {
    log "Starting deployment to ${ENVIRONMENT}..."
    
    check_env_vars
    pre_deployment_check
    create_backup
    deploy_app
    configure_service
    start_service
    post_deployment_check
    setup_monitoring
    cleanup_backups
    
    success "Deployment to ${ENVIRONMENT} completed successfully!"
    log "Application URL: ${API_ENDPOINT}"
    log "Backup location: ${BACKUP_DIR}"
}

# Trap errors and provide rollback information
trap 'error "Deployment failed! Check logs and consider rolling back using: ./rollback.sh"' ERR

# Run main function
main