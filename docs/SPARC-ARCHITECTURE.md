# SPARC Architecture Design - GrowcontrolAI

## A - Architecture Phase

### System Architecture Overview

```
┌─────────────────────────────────────────────────────────────┐
│                    GrowcontrolAI System                     │
├─────────────────────────────────────────────────────────────┤
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐  │
│  │   Web UI    │  │  Mobile UI  │  │   Admin Dashboard   │  │
│  └─────────────┘  └─────────────┘  └─────────────────────┘  │
│           │                │                    │           │
├───────────┼────────────────┼────────────────────┼───────────┤
│           │                │                    │           │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │              WebSocket / HTTP API Layer                │ │
│  └─────────────────────────────────────────────────────────┘ │
│                              │                              │
├──────────────────────────────┼──────────────────────────────┤
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐  │
│  │   Sensor    │  │  Control    │  │      AI Engine     │  │
│  │  Manager    │  │  Manager    │  │                     │  │
│  └─────────────┘  └─────────────┘  └─────────────────────┘  │
│         │                 │                    │           │
├─────────┼─────────────────┼────────────────────┼───────────┤
│         │                 │                    │           │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐  │
│  │    MQTT     │  │  Database   │  │   Alert Manager    │  │
│  │   Broker    │  │  Manager    │  │                     │  │
│  └─────────────┘  └─────────────┘  └─────────────────────┘  │
│         │                 │                    │           │
├─────────┼─────────────────┼────────────────────┼───────────┤
│  ┌─────────────────────────────────────────────────────────┐ │
│  │                IoT Hardware Layer                      │ │
│  │  ┌───────────┐ ┌──────────┐ ┌────────────┐ ┌─────────┐ │ │
│  │  │  Sensors  │ │ Cameras  │ │ Actuators  │ │Controllers│ │ │
│  │  └───────────┘ └──────────┘ └────────────┘ └─────────┘ │ │
│  └─────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────┘
```

### Layer Architecture

#### 1. Presentation Layer
- **Web Dashboard**: React/Vue.js SPA for desktop monitoring
- **Mobile Interface**: Responsive PWA for mobile access
- **Admin Panel**: System configuration and user management

#### 2. API Gateway Layer
- **HTTP REST API**: RESTful endpoints for CRUD operations
- **WebSocket Server**: Real-time bidirectional communication
- **Authentication Service**: JWT-based user authentication
- **Rate Limiting**: API rate limiting and throttling

#### 3. Business Logic Layer
- **Sensor Manager**: IoT sensor data collection and validation
- **Control Manager**: Automated control system orchestration
- **AI Engine**: Machine learning and optimization algorithms
- **Alert Manager**: Event-driven notification system

#### 4. Data Layer
- **Time-Series Database**: Optimized sensor data storage
- **Configuration Store**: System and user configuration
- **Cache Layer**: Redis for session and temporary data
- **File Storage**: Images, logs, and backup files

#### 5. Infrastructure Layer
- **MQTT Broker**: IoT device communication protocol
- **Message Queue**: Asynchronous task processing
- **Logging Service**: Centralized application logging
- **Monitoring**: Health checks and performance metrics

### Component Architecture

#### Core Components

##### 1. SensorManager Component
```
SensorManager
├── SensorDevice (Abstract)
│   ├── TemperatureSensor
│   ├── HumiditySensor
│   ├── SoilMoistureSensor
│   ├── LightSensor
│   └── PHSensor
├── SensorDataValidator
├── SensorCalibration
└── SensorHealthMonitor
```

##### 2. ControlManager Component
```
ControlManager
├── ControlDevice (Abstract)
│   ├── IrrigationController
│   ├── LightController
│   ├── FanController
│   ├── HeaterController
│   └── PumpController
├── ControlRuleEngine
├── SafetyInterlock
└── ManualOverride
```

##### 3. AIEngine Component
```
AIEngine
├── GrowthModels
│   ├── LinearRegressionModel
│   ├── NeuralNetworkModel
│   └── TimeSeriesModel
├── OptimizationAlgorithms
│   ├── GeneticAlgorithm
│   ├── GradientDescent
│   └── ParticleSwarmOptimization
├── PredictionEngine
└── LearningSystem
```

### Data Architecture

#### Database Schema Design

##### Core Tables
```sql
-- Sensor data time-series
sensors_data (
    id BIGINT PRIMARY KEY,
    sensor_id VARCHAR(50) NOT NULL,
    plant_id VARCHAR(50),
    value DECIMAL(10,4) NOT NULL,
    unit VARCHAR(20) NOT NULL,
    quality_score DECIMAL(3,2),
    timestamp DATETIME NOT NULL,
    INDEX(sensor_id, timestamp),
    INDEX(plant_id, timestamp)
);

-- Control actions log
control_actions (
    id BIGINT PRIMARY KEY,
    controller_id VARCHAR(50) NOT NULL,
    plant_id VARCHAR(50),
    action_type VARCHAR(50) NOT NULL,
    parameters JSON,
    executed_by VARCHAR(100),
    execution_time DATETIME NOT NULL,
    result_status VARCHAR(20),
    INDEX(controller_id, execution_time),
    INDEX(plant_id, execution_time)
);

-- Plant configurations
plants (
    id VARCHAR(50) PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    species VARCHAR(100) NOT NULL,
    variety VARCHAR(100),
    planted_date DATE NOT NULL,
    growth_stage VARCHAR(50),
    target_conditions JSON,
    ai_model_id VARCHAR(50),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- System alerts
alerts (
    id BIGINT PRIMARY KEY,
    alert_type VARCHAR(50) NOT NULL,
    severity VARCHAR(20) NOT NULL,
    plant_id VARCHAR(50),
    sensor_id VARCHAR(50),
    message TEXT NOT NULL,
    acknowledged BOOLEAN DEFAULT FALSE,
    acknowledged_by VARCHAR(100),
    created_at DATETIME NOT NULL,
    resolved_at DATETIME,
    INDEX(severity, created_at),
    INDEX(plant_id, created_at)
);
```

### Integration Architecture

#### External Integrations
- **Weather API**: External weather data for optimization
- **IoT Platforms**: AWS IoT Core, Azure IoT Hub compatibility
- **Notification Services**: SMS, email, push notification providers
- **Analytics Platforms**: Export data to external analytics tools

#### Communication Protocols
- **MQTT**: Primary IoT device communication (QoS 1)
- **HTTP/HTTPS**: Web API and dashboard communication
- **WebSocket**: Real-time dashboard updates
- **Modbus RTU**: Industrial sensor compatibility

### Security Architecture

#### Authentication & Authorization
```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   User Login    │───▶│  JWT Service    │───▶│  Role Manager   │
└─────────────────┘    └─────────────────┘    └─────────────────┘
         │                       │                       │
         ▼                       ▼                       ▼
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│  Session Store  │    │  Token Cache    │    │ Permission DB   │
└─────────────────┘    └─────────────────┘    └─────────────────┘
```

#### Security Layers
1. **Network Security**: TLS encryption, firewall rules
2. **API Security**: Rate limiting, input validation, CORS
3. **Data Security**: Database encryption, sensitive data hashing
4. **Device Security**: Device certificates, secure bootstrapping

### Deployment Architecture

#### Production Environment
```
Load Balancer (nginx)
├── Web Server Cluster
│   ├── Node.js App Server 1
│   ├── Node.js App Server 2
│   └── Node.js App Server 3
├── Database Cluster
│   ├── Primary PostgreSQL
│   └── Replica PostgreSQL
├── Cache Layer
│   └── Redis Cluster
└── Message Broker
    └── MQTT Broker (Mosquitto)
```

#### Development Environment
- **Docker Compose**: Containerized development stack
- **Hot Reload**: Development server with auto-restart
- **Test Database**: Isolated SQLite for testing
- **Mock IoT**: Simulated sensors for testing

### Scalability Considerations

#### Horizontal Scaling Points
- **Application Servers**: Load-balanced Node.js instances
- **Database**: Read replicas and partitioning
- **MQTT Broker**: Clustered broker setup
- **Cache**: Redis sharding and clustering

#### Performance Optimization
- **Data Indexing**: Strategic database indices
- **Query Optimization**: Prepared statements and query caching
- **Connection Pooling**: Database and MQTT connection pools
- **Async Processing**: Non-blocking I/O and event-driven architecture