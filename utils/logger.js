// utils/logger.js
const winston = require('winston');
const path = require('path');
const config = require('../config');

const logger = winston.createLogger({
    level: config.LOGGING.LEVEL,
    format: winston.format.combine(
        winston.format.timestamp(),
        winston.format.errors({ stack: true }),
        winston.format.json()
    ),
    defaultMeta: { service: 'telegram-video-bot' },
    transports: []
});

// Console logging
if (config.LOGGING.CONSOLE_LOGGING) {
    logger.add(new winston.transports.Console({
        format: winston.format.combine(
            winston.format.colorize(),
            winston.format.simple()
        )
    }));
}

// File logging
if (config.LOGGING.FILE_LOGGING) {
    logger.add(new winston.transports.File({
        filename: path.join(config.LOGS_DIR, 'error.log'),
        level: 'error',
        maxsize: config.LOGGING.MAX_LOG_SIZE,
        maxFiles: config.LOGGING.MAX_LOG_FILES
    }));
    
    logger.add(new winston.transports.File({
        filename: path.join(config.LOGS_DIR, 'combined.log'),
        maxsize: config.LOGGING.MAX_LOG_SIZE,
        maxFiles: config.LOGGING.MAX_LOG_FILES
    }));
}

module.exports = logger;