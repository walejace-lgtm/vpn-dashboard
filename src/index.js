require('dotenv').config();
const config = require('../config/config');
const Logger = require('./logger');
const StateManager = require('./state');
const ServerStore = require('./server-store');
const VpnManager = require('./vpn-manager');
const Dashboard = require('./dashboard/server');

async function main() {
  const logger = new Logger('vpn');
  logger.setLogDir(config.logDir);

  logger.info('Starting VPN Dashboard...');

  if (!config.serverEndpoint) {
    logger.warn('SERVER_ENDPOINT not set. Config generation will need manual IP.');
  }

  const state = new StateManager(config.stateFile);
  const serverStore = new ServerStore(config.serversFile);
  const vpn = new VpnManager(config, logger, state);

  logger.info(`WireGuard interface: ${config.wgInterface}`);
  logger.info(`WireGuard port: ${config.wgPort}`);
  logger.info(`Peers: ${serverStore.getAll().length}`);

  if (vpn.isInstalled()) {
    logger.success('WireGuard is installed');
    if (vpn.isRunning()) {
      logger.success('WireGuard is running');
      const status = vpn.getStatus();
      logger.info(`Connected peers: ${status.peers.filter(p => p.connected).length}`);
    } else {
      logger.warn('WireGuard is not running');
    }
  } else {
    logger.warn('WireGuard is not installed. Run setup.sh to install.');
  }

  const dashboard = new Dashboard(serverStore, vpn, state, config);
  dashboard.start(config.dashboardPort);

  process.on('SIGINT', async () => {
    logger.info('Shutting down...');
    dashboard.stop();
    process.exit(0);
  });

  process.on('SIGTERM', async () => {
    logger.info('Shutting down...');
    dashboard.stop();
    process.exit(0);
  });
}

main().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
