/**
 * AI Engine - Growth Optimization and Predictive Analytics
 * SPARC Implementation - AI/ML Component
 */

const EventEmitter = require('events');
const cron = require('node-cron');

class AIEngine extends EventEmitter {
  constructor(database, logger) {
    super();
    this.database = database;
    this.logger = logger;
    this.models = new Map();
    this.optimizationData = new Map();
    this.predictionCache = new Map();
    this.isInitialized = false;
    this.isOptimizing = false;
        
    // Configuration
    this.config = {
      optimizationInterval: 3600000, // 1 hour
      predictionCacheSize: 1000,
      predictionCacheTTL: 1800000, // 30 minutes
      dataRetentionDays: 30,
      confidenceThreshold: 0.7,
      learningRate: 0.01
    };
        
    // Model performance tracking
    this.modelMetrics = new Map();
        
    // Feature extraction parameters
    this.featureConfig = {
      windowSize: 24, // 24 hours of data
      aggregationInterval: 3600000, // 1 hour aggregation
      features: [
        'temperature_avg', 'temperature_min', 'temperature_max',
        'humidity_avg', 'humidity_min', 'humidity_max',
        'soil_moisture_avg', 'soil_moisture_min', 'soil_moisture_max',
        'light_intensity_total', 'light_intensity_avg',
        'ph_level_avg', 'co2_concentration_avg'
      ]
    };
  }
    
  /**
     * Initialize AI engine
     */
  async initialize() {
    try {
      this.logger.info('Initializing AI engine...');
            
      // Initialize growth models
      await this.initializeModels();
            
      // Load historical optimization data
      await this.loadOptimizationData();
            
      // Setup periodic tasks
      this.setupPeriodicTasks();
            
      this.isInitialized = true;
      this.logger.info('AI engine initialized successfully');
            
    } catch (error) {
      this.logger.error('Failed to initialize AI engine:', error);
      throw error;
    }
  }
    
  /**
     * Initialize growth models
     */
  async initializeModels() {
    const supportedPlantTypes = ['tomato', 'lettuce', 'basil', 'pepper', 'cucumber'];
        
    for (const plantType of supportedPlantTypes) {
      const model = this.createGrowthModel(plantType);
      this.models.set(plantType, model);
            
      // Initialize model metrics
      this.modelMetrics.set(plantType, {
        predictions_made: 0,
        accuracy_score: 0.0,
        last_training: null,
        last_evaluation: null
      });
    }
        
    this.logger.info(`Initialized ${this.models.size} growth models`);
  }
    
  /**
     * Create growth model for plant type
     */
  createGrowthModel(plantType) {
    return {
      type: plantType,
      parameters: this.getDefaultParameters(plantType),
      weights: this.initializeWeights(),
      optimum_conditions: this.getOptimumConditions(plantType),
      growth_stages: this.getGrowthStages(plantType),
      created_at: new Date().toISOString(),
      version: '1.0.0'
    };
  }
    
  /**
     * Get default parameters for plant type
     */
  getDefaultParameters(plantType) {
    const defaults = {
      tomato: {
        temperature_optimal: [20, 25],
        humidity_optimal: [60, 70],
        soil_moisture_optimal: [70, 80],
        ph_optimal: [6.0, 6.8],
        light_daily_hours: 14,
        growth_rate_base: 0.05
      },
      lettuce: {
        temperature_optimal: [15, 20],
        humidity_optimal: [50, 60],
        soil_moisture_optimal: [60, 70],
        ph_optimal: [6.0, 7.0],
        light_daily_hours: 12,
        growth_rate_base: 0.08
      },
      basil: {
        temperature_optimal: [18, 24],
        humidity_optimal: [40, 60],
        soil_moisture_optimal: [60, 75],
        ph_optimal: [6.0, 7.0],
        light_daily_hours: 16,
        growth_rate_base: 0.06
      },
      pepper: {
        temperature_optimal: [21, 26],
        humidity_optimal: [50, 70],
        soil_moisture_optimal: [65, 80],
        ph_optimal: [6.0, 6.8],
        light_daily_hours: 14,
        growth_rate_base: 0.04
      },
      cucumber: {
        temperature_optimal: [20, 24],
        humidity_optimal: [70, 80],
        soil_moisture_optimal: [75, 85],
        ph_optimal: [6.0, 6.8],
        light_daily_hours: 14,
        growth_rate_base: 0.07
      }
    };
        
    return defaults[plantType] || defaults.tomato;
  }
    
  /**
     * Initialize neural network weights
     */
  initializeWeights() {
    const weights = {};
    const featureCount = this.featureConfig.features.length;
        
    // Initialize weights for feature importance
    for (let i = 0; i < featureCount; i++) {
      weights[this.featureConfig.features[i]] = Math.random() * 0.1 + 0.05;
    }
        
    return weights;
  }
    
  /**
     * Get optimum conditions for plant type
     */
  getOptimumConditions(plantType) {
    const params = this.getDefaultParameters(plantType);
        
    return {
      temperature: (params.temperature_optimal[0] + params.temperature_optimal[1]) / 2,
      humidity: (params.humidity_optimal[0] + params.humidity_optimal[1]) / 2,
      soil_moisture: (params.soil_moisture_optimal[0] + params.soil_moisture_optimal[1]) / 2,
      ph_level: (params.ph_optimal[0] + params.ph_optimal[1]) / 2,
      daily_light_hours: params.light_daily_hours
    };
  }
    
  /**
     * Get growth stages for plant type
     */
  getGrowthStages(plantType) {
    return {
      germination: { duration_days: 7, special_conditions: {} },
      seedling: { duration_days: 14, special_conditions: {} },
      vegetative: { duration_days: 30, special_conditions: {} },
      flowering: { duration_days: 21, special_conditions: {} },
      fruiting: { duration_days: 45, special_conditions: {} }
    };
  }
    
  /**
     * Process sensor data for AI analysis
     */
  async processSensorData(sensorReading) {
    try {
      // Update optimization data
      this.updateOptimizationData(sensorReading);
            
      // Check for anomalies
      const anomaly = await this.detectAnomaly(sensorReading);
      if (anomaly) {
        this.emit('anomaly_detected', {
          sensor_reading: sensorReading,
          anomaly: anomaly
        });
      }
            
      // Update real-time predictions if needed
      await this.updateRealtimePredictions(sensorReading);
            
    } catch (error) {
      this.logger.error('Error processing sensor data in AI engine:', error);
    }
  }
    
  /**
     * Analyze growth conditions for a plant
     */
  async analyzeGrowthConditions(plantId) {
    try {
      // Get plant configuration
      const plantConfig = await this.getPlantConfig(plantId);
      if (!plantConfig) {
        throw new Error(`Plant configuration not found: ${plantId}`);
      }
            
      // Get recent sensor data
      const recentData = await this.getRecentSensorData(plantId, this.config.dataRetentionDays);
            
      // Extract features
      const features = this.extractFeatures(recentData);
            
      // Get model for plant type
      const model = this.models.get(plantConfig.species) || this.models.get('tomato');
            
      // Predict growth rate
      const growthPrediction = this.predictGrowthRate(model, features);
            
      // Generate optimization recommendations
      const optimizations = this.generateOptimizations(model, features, growthPrediction);
            
      // Cache prediction
      this.cachePrediction(plantId, {
        growth_prediction: growthPrediction,
        optimizations: optimizations,
        features: features,
        timestamp: new Date().toISOString(),
        confidence: growthPrediction.confidence
      });
            
      return {
        plant_id: plantId,
        growth_prediction: growthPrediction,
        optimizations: optimizations,
        current_conditions: features,
        model_used: model.type,
        analysis_timestamp: new Date().toISOString()
      };
            
    } catch (error) {
      this.logger.error(`Error analyzing growth conditions for plant ${plantId}:`, error);
      throw error;
    }
  }
    
  /**
     * Extract features from sensor data
     */
  extractFeatures(sensorData) {
    const features = {};
    const sensorTypes = ['temperature', 'humidity', 'soil_moisture', 'light_intensity', 'ph_level', 'co2_concentration'];
        
    sensorTypes.forEach(sensorType => {
      const typeData = sensorData.filter(d => d.sensor_type === sensorType);
            
      if (typeData.length > 0) {
        const values = typeData.map(d => d.value);
        features[`${sensorType}_avg`] = this.calculateAverage(values);
        features[`${sensorType}_min`] = Math.min(...values);
        features[`${sensorType}_max`] = Math.max(...values);
                
        if (sensorType === 'light_intensity') {
          features[`${sensorType}_total`] = values.reduce((sum, val) => sum + val, 0);
        }
      } else {
        // Use default values if no data available
        features[`${sensorType}_avg`] = 0;
        features[`${sensorType}_min`] = 0;
        features[`${sensorType}_max`] = 0;
                
        if (sensorType === 'light_intensity') {
          features[`${sensorType}_total`] = 0;
        }
      }
    });
        
    return features;
  }
    
  /**
     * Predict growth rate using model
     */
  predictGrowthRate(model, features) {
    try {
      let growthRate = model.parameters.growth_rate_base;
      let confidence = 1.0;
            
      // Calculate growth rate based on optimal conditions
      const conditions = [
        {
          feature: 'temperature_avg',
          optimal: model.parameters.temperature_optimal,
          weight: 0.25
        },
        {
          feature: 'humidity_avg',
          optimal: model.parameters.humidity_optimal,
          weight: 0.20
        },
        {
          feature: 'soil_moisture_avg',
          optimal: model.parameters.soil_moisture_optimal,
          weight: 0.30
        },
        {
          feature: 'ph_level_avg',
          optimal: model.parameters.ph_optimal,
          weight: 0.15
        }
      ];
            
      let totalWeight = 0;
      let weightedScore = 0;
            
      conditions.forEach(condition => {
        const value = features[condition.feature] || 0;
        const [optimalMin, optimalMax] = condition.optimal;
                
        let score = 1.0;
        if (value < optimalMin) {
          score = Math.max(0, 1 - (optimalMin - value) / optimalMin);
        } else if (value > optimalMax) {
          score = Math.max(0, 1 - (value - optimalMax) / optimalMax);
        }
                
        weightedScore += score * condition.weight;
        totalWeight += condition.weight;
                
        // Reduce confidence for values far from optimal
        const deviation = Math.min(
          Math.abs(value - optimalMin),
          Math.abs(value - optimalMax)
        ) / ((optimalMax - optimalMin) / 2);
                
        confidence *= Math.max(0.3, 1 - deviation * 0.3);
      });
            
      if (totalWeight > 0) {
        growthRate *= (weightedScore / totalWeight);
      }
            
      // Calculate growth stage adjustment
      const stageMultiplier = this.calculateStageMultiplier(model);
      growthRate *= stageMultiplier;
            
      return {
        rate: Math.max(0, growthRate),
        confidence: Math.max(0.1, Math.min(1.0, confidence)),
        factors: {
          base_rate: model.parameters.growth_rate_base,
          condition_score: weightedScore / totalWeight,
          stage_multiplier: stageMultiplier
        }
      };
            
    } catch (error) {
      this.logger.error('Error predicting growth rate:', error);
      return {
        rate: 0.05,
        confidence: 0.1,
        error: error.message
      };
    }
  }
    
  /**
     * Generate optimization recommendations
     */
  generateOptimizations(model, features, growthPrediction) {
    const optimizations = [];
    const params = model.parameters;
        
    // Temperature optimization
    const tempAvg = features.temperature_avg || 0;
    const [tempMin, tempMax] = params.temperature_optimal;
        
    if (tempAvg < tempMin) {
      optimizations.push({
        type: 'temperature_increase',
        current_value: tempAvg,
        target_value: (tempMin + tempMax) / 2,
        priority: 'high',
        confidence: 0.9,
        action: {
          controller_id: 'heater_001',
          action_type: 'activate',
          parameters: { target_temperature: (tempMin + tempMax) / 2 },
          duration: 1800000 // 30 minutes
        },
        reasoning: `Temperature ${tempAvg}°C is below optimal range ${tempMin}-${tempMax}°C`
      });
    } else if (tempAvg > tempMax) {
      optimizations.push({
        type: 'temperature_decrease',
        current_value: tempAvg,
        target_value: (tempMin + tempMax) / 2,
        priority: 'high',
        confidence: 0.9,
        action: {
          controller_id: 'fan_001',
          action_type: 'activate',
          parameters: { speed: 75 },
          duration: 900000 // 15 minutes
        },
        reasoning: `Temperature ${tempAvg}°C is above optimal range ${tempMin}-${tempMax}°C`
      });
    }
        
    // Soil moisture optimization
    const moistureAvg = features.soil_moisture_avg || 0;
    const [moistureMin, moistureMax] = params.soil_moisture_optimal;
        
    if (moistureAvg < moistureMin) {
      optimizations.push({
        type: 'irrigation_increase',
        current_value: moistureAvg,
        target_value: (moistureMin + moistureMax) / 2,
        priority: 'high',
        confidence: 0.95,
        action: {
          controller_id: 'irrigation_001',
          action_type: 'activate',
          parameters: { flow_rate: 60 },
          duration: 45000 // 45 seconds
        },
        reasoning: `Soil moisture ${moistureAvg}% is below optimal range ${moistureMin}-${moistureMax}%`
      });
    }
        
    // Humidity optimization
    const humidityAvg = features.humidity_avg || 0;
    const [humidityMin, humidityMax] = params.humidity_optimal;
        
    if (humidityAvg > humidityMax) {
      optimizations.push({
        type: 'humidity_decrease',
        current_value: humidityAvg,
        target_value: (humidityMin + humidityMax) / 2,
        priority: 'medium',
        confidence: 0.8,
        action: {
          controller_id: 'fan_001',
          action_type: 'activate',
          parameters: { speed: 60 },
          duration: 1200000 // 20 minutes
        },
        reasoning: `Humidity ${humidityAvg}% is above optimal range ${humidityMin}-${humidityMax}%`
      });
    }
        
    return optimizations.sort((a, b) => {
      const priorityOrder = { high: 3, medium: 2, low: 1 };
      return (priorityOrder[b.priority] || 0) - (priorityOrder[a.priority] || 0);
    });
  }
    
  /**
     * Detect anomalies in sensor data
     */
  async detectAnomaly(sensorReading) {
    // Simple anomaly detection based on historical data
    const historical = await this.database.getSensorData(
      sensorReading.sensor_id,
      new Date(Date.now() - 7 * 24 * 3600000).toISOString(), // Last 7 days
      new Date().toISOString()
    );
        
    if (historical.length < 10) {
      return null; // Not enough data for anomaly detection
    }
        
    const values = historical.map(d => d.value);
    const mean = this.calculateAverage(values);
    const stdDev = this.calculateStandardDeviation(values);
        
    const threshold = 3; // 3 standard deviations
    const zScore = Math.abs((sensorReading.value - mean) / stdDev);
        
    if (zScore > threshold) {
      return {
        type: 'statistical_outlier',
        z_score: zScore,
        threshold: threshold,
        historical_mean: mean,
        current_value: sensorReading.value,
        severity: zScore > 4 ? 'high' : 'medium'
      };
    }
        
    return null;
  }
    
  /**
     * Periodic optimization task
     */
  async performOptimization() {
    try {
      this.logger.info('Starting periodic AI optimization...');
            
      // Get all active plants
      const activePlants = await this.getActivePlants();
            
      for (const plant of activePlants) {
        const analysis = await this.analyzeGrowthConditions(plant.id);
                
        // Process high-confidence optimizations
        for (const optimization of analysis.optimizations) {
          if (optimization.confidence >= this.config.confidenceThreshold) {
            this.emit('control_recommendation', {
              plant_id: plant.id,
              type: optimization.type,
              action: optimization.action,
              confidence: optimization.confidence,
              reasoning: optimization.reasoning
            });
          }
        }
      }
            
      this.logger.info('Completed periodic AI optimization');
            
    } catch (error) {
      this.logger.error('Error during periodic optimization:', error);
    }
  }
    
  /**
     * Update model based on outcomes
     */
  async updateModel(plantType, outcomeData) {
    const model = this.models.get(plantType);
    if (!model) {
      return;
    }
        
    // Simple learning rate adjustment based on outcome
    const learningRate = this.config.learningRate;
        
    // Update model parameters based on successful outcomes
    if (outcomeData.success) {
      // Reinforce successful conditions
      for (const [feature, value] of Object.entries(outcomeData.conditions)) {
        if (model.weights[feature]) {
          model.weights[feature] += learningRate * 0.1;
        }
      }
    } else {
      // Reduce weight for unsuccessful conditions
      for (const [feature, value] of Object.entries(outcomeData.conditions)) {
        if (model.weights[feature]) {
          model.weights[feature] = Math.max(0.01, model.weights[feature] - learningRate * 0.05);
        }
      }
    }
        
    // Update model metrics
    const metrics = this.modelMetrics.get(plantType);
    if (metrics) {
      metrics.predictions_made += 1;
      metrics.accuracy_score = (metrics.accuracy_score * 0.9) + (outcomeData.success ? 0.1 : 0);
      metrics.last_training = new Date().toISOString();
    }
        
    this.logger.info(`Updated model for ${plantType}, accuracy: ${metrics.accuracy_score.toFixed(3)}`);
  }
    
  /**
     * Helper methods
     */
  calculateAverage(values) {
    return values.length > 0 ? values.reduce((sum, val) => sum + val, 0) / values.length : 0;
  }
    
  calculateStandardDeviation(values) {
    const mean = this.calculateAverage(values);
    const squaredDiffs = values.map(value => Math.pow(value - mean, 2));
    return Math.sqrt(this.calculateAverage(squaredDiffs));
  }
    
  calculateStageMultiplier(model) {
    // Simplified stage multiplier - in real implementation, this would be based on plant age
    return 1.0;
  }
    
  async getPlantConfig(plantId) {
    // Mock implementation - in real system, get from database
    return {
      id: plantId,
      species: 'tomato',
      planted_date: '2024-01-01',
      growth_stage: 'vegetative'
    };
  }
    
  async getRecentSensorData(plantId, days) {
    const endTime = new Date().toISOString();
    const startTime = new Date(Date.now() - days * 24 * 3600000).toISOString();
        
    // Mock implementation - get from database
    return [];
  }
    
  async getActivePlants() {
    // Mock implementation - get from database
    return [{ id: 'plant_001' }];
  }
    
  updateOptimizationData(sensorReading) {
    const plantId = sensorReading.plant_id;
    if (!plantId) {return;}
        
    if (!this.optimizationData.has(plantId)) {
      this.optimizationData.set(plantId, []);
    }
        
    const plantData = this.optimizationData.get(plantId);
    plantData.push(sensorReading);
        
    // Keep only recent data
    const maxDataPoints = 1000;
    if (plantData.length > maxDataPoints) {
      plantData.splice(0, plantData.length - maxDataPoints);
    }
  }
    
  async updateRealtimePredictions(sensorReading) {
    // Update predictions if conditions have changed significantly
    // Implementation would check if update is needed based on threshold changes
  }
    
  cachePrediction(key, prediction) {
    this.predictionCache.set(key, {
      ...prediction,
      cached_at: Date.now()
    });
        
    // Cleanup old cache entries
    if (this.predictionCache.size > this.config.predictionCacheSize) {
      const oldestKey = this.predictionCache.keys().next().value;
      this.predictionCache.delete(oldestKey);
    }
  }
    
  async loadOptimizationData() {
    // Load historical data for optimization
    this.logger.info('Loading optimization data...');
  }
    
  setupPeriodicTasks() {
    // Run optimization every hour
    cron.schedule('0 * * * *', () => {
      this.performOptimization();
    });
        
    // Clean prediction cache every 30 minutes
    cron.schedule('*/30 * * * *', () => {
      this.cleanupPredictionCache();
    });
  }
    
  cleanupPredictionCache() {
    const now = Date.now();
    for (const [key, prediction] of this.predictionCache) {
      if (now - prediction.cached_at > this.config.predictionCacheTTL) {
        this.predictionCache.delete(key);
      }
    }
  }
    
  async startOptimization() {
    if (!this.isInitialized) {
      throw new Error('AI engine not initialized');
    }
        
    this.isOptimizing = true;
    this.logger.info('Started AI optimization engine');
  }
    
  async stop() {
    this.isOptimizing = false;
    this.logger.info('AI engine stopped');
  }
    
  /**
     * Get model performance metrics
     */
  getModelMetrics(plantType = null) {
    if (plantType) {
      return this.modelMetrics.get(plantType);
    }
    return Object.fromEntries(this.modelMetrics);
  }
    
  /**
     * Get cached prediction
     */
  getCachedPrediction(plantId) {
    return this.predictionCache.get(plantId);
  }
}

module.exports = AIEngine;