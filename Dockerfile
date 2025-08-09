# GrowcontrolAI Dockerfile
# Multi-stage build for optimized production image

# Build stage
FROM node:18-alpine AS builder

# Install build dependencies
RUN apk add --no-cache \
    python3 \
    make \
    g++ \
    git \
    && rm -rf /var/cache/apk/*

# Set working directory
WORKDIR /app

# Copy package files
COPY package*.json ./

# Install all dependencies (including dev dependencies)
RUN npm ci --prefer-offline

# Copy source code
COPY . .

# Run build process
RUN npm run build:ci

# Remove dev dependencies
RUN npm prune --production

# Production stage
FROM node:18-alpine AS production

# Install production dependencies
RUN apk add --no-cache \
    tini \
    curl \
    && rm -rf /var/cache/apk/*

# Create non-root user
RUN addgroup -g 1001 -S growcontrol && \
    adduser -S growcontrol -u 1001 -G growcontrol

# Set working directory
WORKDIR /app

# Copy production files from builder
COPY --from=builder --chown=growcontrol:growcontrol /app/node_modules ./node_modules
COPY --from=builder --chown=growcontrol:growcontrol /app/package*.json ./
COPY --from=builder --chown=growcontrol:growcontrol /app/src ./src
COPY --from=builder --chown=growcontrol:growcontrol /app/config ./config

# Create necessary directories
RUN mkdir -p data logs && \
    chown -R growcontrol:growcontrol data logs

# Switch to non-root user
USER growcontrol

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --retries=3 \
    CMD curl -f http://localhost:3000/health || exit 1

# Expose port
EXPOSE 3000

# Use tini as entrypoint for proper signal handling
ENTRYPOINT ["/sbin/tini", "--"]

# Start the application
CMD ["node", "src/index.js"]

# Labels for better maintainability
LABEL maintainer="GrowcontrolAI Team" \
      version="1.0.0" \
      description="AI-powered plant growth control and monitoring system" \
      org.opencontainers.image.source="https://github.com/growcontrolai/growcontrolai" \
      org.opencontainers.image.vendor="GrowcontrolAI" \
      org.opencontainers.image.licenses="MIT"