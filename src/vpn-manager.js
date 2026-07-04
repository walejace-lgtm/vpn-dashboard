const { execSync, exec } = require('child_process');
const fs = require('fs');
const path = require('path');

class VpnManager {
  constructor(config, logger, stateManager) {
    this.config = config;
    this.logger = logger;
    this.state = stateManager;
    this.interface = config.wgInterface || 'wg0';
  }

  isInstalled() {
    try {
      execSync('which wg', { stdio: 'ignore' });
      return true;
    } catch { return false; }
  }

  isRunning() {
    try {
      execSync(`wg show ${this.interface}`, { stdio: 'ignore' });
      return true;
    } catch { return false; }
  }

  getServerPublicKey() {
    try {
      return execSync(`wg show ${this.interface} public-key`).toString().trim();
    } catch { return null; }
  }

  getServerPort() {
    return this.config.wgPort || 51820;
  }

  generateConfig(peer) {
    const endpoint = this.config.serverEndpoint || 'YOUR_SERVER_IP';
    const port = this.getServerPort();
    const pubKey = this.getServerPublicKey() || peer.publicKey;

    return `[Interface]
PrivateKey = <YOUR_PRIVATE_KEY>
Address = ${peer.address}/24
DNS = ${peer.dns || '1.1.1.1, 1.0.0.1'}

[Peer]
PublicKey = ${pubKey}
PresharedKey = ${peer.presharedKey}
Endpoint = ${endpoint}:${port}
AllowedIPs = ${peer.allowedIps || '0.0.0.0/0'}
PersistentKeepalive = 25`;
  }

  generateQR(peer) {
    const config = this.generateConfig(peer);
    try {
      const qr = require('qrcode');
      return qr.toStringSync(config, { type: 'terminal', small: true });
    } catch {
      return null;
    }
  }

  async addPeer(peer) {
    if (!this.isRunning()) {
      this.logger.warn('WireGuard is not running, peer saved but not applied');
      return { applied: false, saved: true };
    }

    try {
      const pskFile = `/tmp/wg_psk_${peer.id}`;
      const cmd = [
        `wg set ${this.interface} peer ${peer.publicKey}`,
        `persistent-keepalive 25`,
        `allowed-ips ${peer.allowedIps || '0.0.0.0/0'}`,
        `preshared-key <(echo "${peer.presharedKey}" | base64 -d)`
      ].join(' ');

      execSync(cmd, { stdio: 'ignore', shell: '/bin/bash' });
      execSync(`wg-quick save ${this.interface}`, { stdio: 'ignore' });
      this.logger.success(`Peer ${peer.name} added to WireGuard`);
      return { applied: true, saved: true };
    } catch (e) {
      this.logger.error(`Failed to add peer to WireGuard: ${e.message}`);
      return { applied: false, saved: true, error: e.message };
    }
  }

  async removePeer(publicKey) {
    if (!this.isRunning()) return false;
    try {
      execSync(`wg set ${this.interface} peer ${publicKey} remove`, { stdio: 'ignore' });
      execSync(`wg-quick save ${this.interface}`, { stdio: 'ignore' });
      return true;
    } catch (e) {
      this.logger.error(`Failed to remove peer: ${e.message}`);
      return false;
    }
  }

  getStatus() {
    if (!this.isRunning()) {
      return { running: false, interface: this.interface, peers: [] };
    }

    try {
      const output = execSync(`wg show ${this.interface} dump`).toString();
      const lines = output.trim().split('\n').slice(1);
      const peers = lines.map(line => {
        const [publicKey, , endpoint, allowedIps, latestHandshake, transferIn, transferOut] = line.split('\t');
        return {
          publicKey,
          endpoint,
          allowedIps,
          latestHandshake: latestHandshake ? new Date(parseInt(latestHandshake) * 1000).toISOString() : null,
          transferIn: parseInt(transferIn) || 0,
          transferOut: parseInt(transferOut) || 0,
          connected: latestHandshake ? (Date.now() - parseInt(latestHandshake) * 1000 < 180000) : false
        };
      });

      return { running: true, interface: this.interface, peers };
    } catch {
      return { running: false, interface: this.interface, peers: [] };
    }
  }

  async start() {
    if (this.isRunning()) return true;
    try {
      execSync(`wg-quick up ${this.interface}`, { stdio: 'ignore' });
      this.logger.success(`WireGuard ${this.interface} started`);
      return true;
    } catch (e) {
      this.logger.error(`Failed to start WireGuard: ${e.message}`);
      return false;
    }
  }

  async stop() {
    if (!this.isRunning()) return true;
    try {
      execSync(`wg-quick down ${this.interface}`, { stdio: 'ignore' });
      this.logger.success(`WireGuard ${this.interface} stopped`);
      return true;
    } catch (e) {
      this.logger.error(`Failed to stop WireGuard: ${e.message}`);
      return false;
    }
  }
}

module.exports = VpnManager;
