#!/bin/bash

# GrowcontrolAI Rollback Script
# Usage: ./rollback.sh [backup-directory]

set -e  # Exit on any error

BACKUP_DIR=${1:-""}
TIMESTAMP=$(date +%Y%m%d_%H%M%S)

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

# Find the most recent backup
find_backup() {
    if [[ -n "$BACKUP_DIR" && -d "$BACKUP_DIR" ]]; then
        echo "$BACKUP_DIR"
        return
    fi
    
    log "Searching for recent backups..."
    
    if [[ ! -d "backups" ]]; then
        error "No backups directory found"
        exit 1
    fi
    
    # Find the most recent backup
    LATEST_BACKUP=$(ls -t backups/ | head -n 1)
    
    if [[ -z "$LATEST_BACKUP" ]]; then
        error "No backups found"
        exit 1
    fi
    
    echo "backups/$LATEST_BACKUP"
}

# Stop current service
stop_service() {
    log "Stopping current service..."
    
    if sudo systemctl is-active --quiet growcontrolai; then
        sudo systemctl stop growcontrolai
        success "Service stopped"
    else
        warn "Service was not running"
    fi
}

# Create rollback backup
create_rollback_backup() {
    log "Creating rollback backup of current state..."
    
    local rollback_backup="backups/rollback_${TIMESTAMP}"
    mkdir -p "$rollback_backup"
    
    # Backup current deployment
    if [[ -d "/opt/growcontrolai" ]]; then
        sudo cp -r /opt/growcontrolai "$rollback_backup/app"
    fi
    
    # Backup service file
    if [[ -f "/etc/systemd/system/growcontrolai.service" ]]; then
        sudo cp /etc/systemd/system/growcontrolai.service "$rollback_backup/"
    fi
    
    success "Rollback backup created at $rollback_backup"
}

# Restore application
restore_application() {
    local backup_path=$1
    log "Restoring application from backup: $backup_path"
    
    # Verify backup contains application files
    if [[ ! -d "$backup_path/app" ]]; then
        error "Backup does not contain application files"
        exit 1
    fi
    
    # Remove current deployment
    sudo rm -rf /opt/growcontrolai
    
    # Restore from backup
    sudo cp -r "$backup_path/app" /opt/growcontrolai
    
    # Set correct permissions
    sudo chown -R growcontrol:growcontrol /opt/growcontrolai
    sudo chmod +x /opt/growcontrolai/src/index.js
    
    success "Application restored from backup"
}

# Restore service configuration
restore_service() {
    local backup_path=$1
    log "Restoring service configuration..."
    
    if [[ -f "$backup_path/growcontrolai.service" ]]; then
        sudo cp "$backup_path/growcontrolai.service" /etc/systemd/system/
        sudo systemctl daemon-reload
        success "Service configuration restored"
    else
        warn "No service configuration found in backup, keeping current"
    fi
}

# Restore database
restore_database() {
    local backup_path=$1
    log "Restoring database..."
    
    if [[ -f "$backup_path/growcontrol.db" ]]; then
        sudo mkdir -p /opt/growcontrolai/data
        sudo cp "$backup_path/growcontrol.db" /opt/growcontrolai/data/
        sudo chown growcontrol:growcontrol /opt/growcontrolai/data/growcontrol.db
        success "Database restored"
    else
        warn "No database backup found"
    fi
}

# Install dependencies
install_dependencies() {
    log "Installing dependencies..."
    
    cd /opt/growcontrolai
    sudo -u growcontrol npm ci --prefer-offline --production --silent
    
    success "Dependencies installed"
}

# Start service
start_service() {
    log "Starting service..."
    
    sudo systemctl start growcontrolai
    
    # Wait for service to start
    sleep 5
    
    if sudo systemctl is-active --quiet growcontrolai; then
        success "Service started successfully"
    else
        error "Service failed to start after rollback"
        sudo journalctl -u growcontrolai --no-pager -n 20
        exit 1
    fi
}

# Health check
health_check() {
    log "Running health check..."
    
    # Wait for application to be ready
    for i in {1..30}; do
        if curl -sf "http://localhost:3000/health" > /dev/null 2>&1; then
            success "Application is healthy after rollback"
            return 0
        fi
        
        if [[ $i -eq 30 ]]; then
            error "Health check failed after rollback"
            sudo journalctl -u growcontrolai --no-pager -n 20
            return 1
        fi
        
        sleep 2
    done
}

# List available backups
list_backups() {
    log "Available backups:"
    
    if [[ ! -d "backups" ]]; then
        warn "No backups directory found"
        return
    fi
    
    ls -la backups/ | grep -v "^total" | while read -r line; do
        if [[ "$line" =~ ^d ]]; then
            backup_name=$(echo "$line" | awk '{print $9}')
            if [[ "$backup_name" != "." && "$backup_name" != ".." ]]; then
                echo "  - $backup_name"
            fi
        fi
    done
}

# Main rollback process
main() {
    log "Starting rollback process..."
    
    # If no backup specified, list available backups and prompt
    if [[ -z "$BACKUP_DIR" ]]; then
        list_backups
        echo
        read -p "Enter backup directory name (or press Enter for latest): " user_backup
        
        if [[ -n "$user_backup" ]]; then
            BACKUP_DIR="backups/$user_backup"
        fi
    fi
    
    BACKUP_PATH=$(find_backup)
    
    if [[ ! -d "$BACKUP_PATH" ]]; then
        error "Backup directory not found: $BACKUP_PATH"
        exit 1
    fi
    
    log "Using backup: $BACKUP_PATH"
    
    # Confirmation
    read -p "Are you sure you want to rollback to this backup? (y/N): " confirm
    if [[ "$confirm" != "y" && "$confirm" != "Y" ]]; then
        log "Rollback cancelled"
        exit 0
    fi
    
    create_rollback_backup
    stop_service
    restore_application "$BACKUP_PATH"
    restore_service "$BACKUP_PATH"
    restore_database "$BACKUP_PATH"
    install_dependencies
    start_service
    
    if health_check; then
        success "Rollback completed successfully!"
        log "Rolled back to: $BACKUP_PATH"
        log "Current state backed up for future reference"
    else
        error "Rollback completed but health check failed"
        exit 1
    fi
}

# Show help
show_help() {
    echo "GrowcontrolAI Rollback Script"
    echo
    echo "Usage: $0 [backup-directory]"
    echo
    echo "Options:"
    echo "  backup-directory    Specific backup directory to restore from"
    echo "  -h, --help         Show this help message"
    echo "  -l, --list         List available backups"
    echo
    echo "Examples:"
    echo "  $0                                    # Interactive rollback"
    echo "  $0 backups/production_20231201_140530 # Rollback to specific backup"
    echo "  $0 --list                            # List available backups"
}

# Parse command line arguments
case "${1:-}" in
    -h|--help)
        show_help
        exit 0
        ;;
    -l|--list)
        list_backups
        exit 0
        ;;
    *)
        main
        ;;
esac