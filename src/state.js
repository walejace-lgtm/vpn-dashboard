const fs = require('fs');
const path = require('path');

class StateManager {
  constructor(statePath) {
    this.statePath = statePath;
    this.state = this._load();
  }

  _load() {
    try {
      if (fs.existsSync(this.statePath)) {
        return JSON.parse(fs.readFileSync(this.statePath, 'utf8'));
      }
    } catch (e) { /* ignore */ }
    return this._default();
  }

  _default() {
    return {
      connections: {},
      bandwidth: { totalIn: 0, totalOut: 0 },
      lastCheck: null
    };
  }

  _save() {
    const dir = path.dirname(this.statePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(this.statePath, JSON.stringify(this.state, null, 2));
  }

  getConnection(peerId) {
    if (!this.state.connections[peerId]) {
      this.state.connections[peerId] = {
        connected: false,
        lastHandshake: null,
        transferIn: 0,
        transferOut: 0,
        lastSeen: null
      };
    }
    return this.state.connections[peerId];
  }

  updateConnection(peerId, data) {
    const conn = this.getConnection(peerId);
    Object.assign(conn, data, { lastSeen: new Date().toISOString() });
    this._save();
  }

  setConnected(peerId, connected) {
    this.updateConnection(peerId, { connected });
  }

  addBandwidth(inBytes, outBytes) {
    this.state.bandwidth.totalIn += inBytes;
    this.state.bandwidth.totalOut += outBytes;
    this._save();
  }

  getStats() {
    const connections = Object.values(this.state.connections);
    return {
      activeConnections: connections.filter(c => c.connected).length,
      totalPeers: connections.length,
      bandwidth: this.state.bandwidth,
      lastCheck: this.state.lastCheck
    };
  }
}

module.exports = StateManager;
