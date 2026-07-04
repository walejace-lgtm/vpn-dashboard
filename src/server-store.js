const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

class ServerStore {
  constructor(storePath) {
    this.storePath = storePath;
    this.peers = this._load();
  }

  _load() {
    try {
      if (fs.existsSync(this.storePath)) {
        return JSON.parse(fs.readFileSync(this.storePath, 'utf8'));
      }
    } catch (e) { /* ignore */ }
    return [];
  }

  _save() {
    const dir = path.dirname(this.storePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(this.storePath, JSON.stringify(this.peers, null, 2));
  }

  _generateId() {
    return 'peer_' + crypto.randomBytes(6).toString('hex');
  }

  _generateKey() {
    return crypto.generateKeyPairSync('x25519', {
      publicKeyEncoding: { type: 'spki', format: 'der' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
    });
  }

  _generatePresharedKey() {
    return crypto.randomBytes(32).toString('base64');
  }

  getAll() { return this.peers; }
  getById(id) { return this.peers.find(p => p.id === id) || null; }
  getEnabled() { return this.peers.filter(p => p.enabled !== false); }

  getNextAddress() {
    const used = this.peers.map(p => p.address).filter(Boolean);
    for (let i = 2; i < 255; i++) {
      const addr = `10.0.0.${i}`;
      if (!used.includes(addr)) return addr;
    }
    return null;
  }

  add(peer) {
    const id = peer.id || this._generateId();
    const address = peer.address || this.getNextAddress();
    if (!address) return null;

    const keys = this._generateKey();
    const newPeer = {
      id,
      name: peer.name || `Peer ${this.peers.length + 1}`,
      address,
      publicKey: keys.publicKey.toString('base64'),
      privateKey: keys.privateKey,
      presharedKey: this._generatePresharedKey(),
      allowedIps: peer.allowedIps || '0.0.0.0/0',
      dns: peer.dns || '1.1.1.1, 1.0.0.1',
      enabled: peer.enabled !== false,
      createdAt: new Date().toISOString()
    };
    this.peers.push(newPeer);
    this._save();
    return newPeer;
  }

  update(id, updates) {
    const index = this.peers.findIndex(p => p.id === id);
    if (index === -1) return null;
    const allowed = ['name', 'address', 'allowedIps', 'dns', 'enabled'];
    for (const key of allowed) {
      if (updates[key] !== undefined) this.peers[index][key] = updates[key];
    }
    this.peers[index].updatedAt = new Date().toISOString();
    this._save();
    return this.peers[index];
  }

  remove(id) {
    const index = this.peers.findIndex(p => p.id === id);
    if (index === -1) return false;
    this.peers.splice(index, 1);
    this._save();
    return true;
  }

  toggle(id) {
    const peer = this.getById(id);
    if (!peer) return null;
    peer.enabled = !peer.enabled;
    peer.updatedAt = new Date().toISOString();
    this._save();
    return peer;
  }

  toConfigFormat() {
    return this.getEnabled().map(p => ({
      id: p.id,
      address: p.address,
      publicKey: p.publicKey,
      presharedKey: p.presharedKey,
      allowedIps: p.allowedIps,
      dns: p.dns
    }));
  }
}

module.exports = ServerStore;
