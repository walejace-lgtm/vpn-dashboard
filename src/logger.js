const winston = require('winston');
const path = require('path');
const fs = require('fs');

class Logger {
  constructor(label) {
    this.label = label;
    this.logDir = null;
    this.fileLogger = null;
  }

  setLogDir(logDir) {
    this.logDir = logDir;
    if (!fs.existsSync(logDir)) {
      fs.mkdirSync(logDir, { recursive: true });
    }
    const date = new Date().toISOString().split('T')[0];
    const logFile = path.join(logDir, `${date}.log`);
    this.fileLogger = winston.createLogger({
      level: 'info',
      format: winston.format.combine(
        winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
        winston.format.printf(({ timestamp, level, message }) => {
          return `[${timestamp}] ${level.toUpperCase()}: ${message}`;
        })
      ),
      transports: [new winston.transports.File({ filename: logFile })]
    });
  }

  info(msg) {
    console.log(`[${this.label}] ${msg}`);
    if (this.fileLogger) this.fileLogger.info(msg);
  }

  warn(msg) {
    console.warn(`[${this.label}] ⚠ ${msg}`);
    if (this.fileLogger) this.fileLogger.warn(msg);
  }

  error(msg) {
    console.error(`[${this.label}] ✖ ${msg}`);
    if (this.fileLogger) this.fileLogger.error(msg);
  }

  success(msg) {
    console.log(`[${this.label}] ✓ ${msg}`);
    if (this.fileLogger) this.fileLogger.info(`✓ ${msg}`);
  }
}

module.exports = Logger;
