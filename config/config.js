const path = require('path');
const crypto = require('crypto');

module.exports = {
  dashboardPort: parseInt(process.env.PORT) || parseInt(process.env.DASHBOARD_PORT) || 3456,
  sessionSecret: process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex'),
  dashboardPassword: process.env.DASHBOARD_PASSWORD || '',

  wgInterface: process.env.WG_INTERFACE || 'wg0',
  wgPort: parseInt(process.env.WG_PORT) || 51820,
  wgSubnet: process.env.WG_SUBNET || '10.0.0',
  serverEndpoint: process.env.SERVER_ENDPOINT || '',

  healthCheckInterval: parseInt(process.env.HEALTH_CHECK_INTERVAL) || 30000,

  serversFile: path.join(__dirname, '..', 'data', 'servers.json'),
  stateFile: path.join(__dirname, '..', 'data', 'state.json'),
  logDir: path.join(__dirname, '..', 'data', 'logs'),
  dataDir: path.join(__dirname, '..', 'data')
};
