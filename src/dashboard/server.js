const express = require('express');
const session = require('express-session');
const path = require('path');

class Dashboard {
  constructor(serverStore, vpnManager, state, config) {
    this.serverStore = serverStore;
    this.vpn = vpnManager;
    this.state = state;
    this.config = config;
    this.app = express();
    this._setup();
  }

  _setup() {
    this.app.use(express.json());
    this.app.use(express.urlencoded({ extended: true }));

    this.app.use(session({
      secret: this.config.sessionSecret,
      resave: false,
      saveUninitialized: false,
      cookie: { maxAge: 24 * 60 * 60 * 1000 }
    }));

    const publicDir = path.join(__dirname, 'public');

    this.app.get('/login.html', (req, res) => res.sendFile(path.join(publicDir, 'login.html')));

    this.app.post('/api/login', (req, res) => {
      const { password } = req.body;
      const expected = this.config.dashboardPassword;
      if (!expected) {
        req.session.authenticated = true;
        return res.json({ success: true, noPassword: true });
      }
      if (password === expected) {
        req.session.authenticated = true;
        return res.json({ success: true });
      }
      res.status(401).json({ error: 'Invalid password' });
    });

    this.app.get('/api/logout', (req, res) => { req.session.destroy(); res.redirect('/login.html'); });

    this.app.use((req, res, next) => {
      if (!this.config.dashboardPassword) return next();
      if (req.path === '/login.html' || req.path === '/api/login') return next();
      if (req.session && req.session.authenticated) return next();
      if (req.path.startsWith('/api/')) return res.status(401).json({ error: 'Unauthorized' });
      return res.redirect('/login.html');
    });

    this.app.use(express.static(publicDir));

    this.app.get('/api/stats', (req, res) => {
      const wgStatus = this.vpn.getStatus();
      const stateStats = this.state.getStats();
      const peers = this.serverStore.getAll();

      res.json({
        vpn: wgStatus,
        stats: stateStats,
        peers: peers.map(p => ({
          ...p,
          privateKey: undefined,
          presharedKey: undefined
        })),
        config: {
          interface: this.config.wgInterface,
          port: this.config.wgPort,
          endpoint: this.config.serverEndpoint,
          subnet: this.config.wgSubnet
        }
      });
    });

    this.app.get('/api/vpn/status', (req, res) => res.json(this.vpn.getStatus()));

    this.app.post('/api/vpn/start', async (req, res) => {
      const ok = await this.vpn.start();
      res.json({ success: ok });
    });

    this.app.post('/api/vpn/stop', async (req, res) => {
      const ok = await this.vpn.stop();
      res.json({ success: ok });
    });

    this._setupPeerRoutes();
  }

  _setupPeerRoutes() {
    this.app.get('/api/peers', (req, res) => {
      const peers = this.serverStore.getAll().map(p => ({
        ...p, privateKey: undefined, presharedKey: undefined
      }));
      res.json(peers);
    });

    this.app.post('/api/peers', async (req, res) => {
      const peer = this.serverStore.add(req.body);
      if (!peer) return res.status(400).json({ error: 'No available addresses' });
      const result = await this.vpn.addPeer(peer);
      res.json({ ...peer, privateKey: undefined, presharedKey: undefined, ...result });
    });

    this.app.put('/api/peers/:id', (req, res) => {
      const updated = this.serverStore.update(req.params.id, req.body);
      if (!updated) return res.status(404).json({ error: 'Peer not found' });
      res.json({ ...updated, privateKey: undefined, presharedKey: undefined });
    });

    this.app.delete('/api/peers/:id', async (req, res) => {
      const peer = this.serverStore.getById(req.params.id);
      if (!peer) return res.status(404).json({ error: 'Peer not found' });
      await this.vpn.removePeer(peer.publicKey);
      this.serverStore.remove(req.params.id);
      res.json({ deleted: true });
    });

    this.app.post('/api/peers/:id/toggle', (req, res) => {
      const peer = this.serverStore.toggle(req.params.id);
      if (!peer) return res.status(404).json({ error: 'Peer not found' });
      res.json({ ...peer, privateKey: undefined, presharedKey: undefined });
    });

    this.app.get('/api/peers/:id/config', (req, res) => {
      const peer = this.serverStore.getById(req.params.id);
      if (!peer) return res.status(404).json({ error: 'Peer not found' });
      const config = this.vpn.generateConfig(peer);
      res.setHeader('Content-Type', 'text/plain');
      res.setHeader('Content-Disposition', `attachment; filename="${peer.name}.conf"`);
      res.send(config);
    });
  }

  start(port) {
    this.server = this.app.listen(port, () => {
      console.log(`[dashboard] Running on http://localhost:${port}`);
    });
  }

  stop() { if (this.server) this.server.close(); }
}

module.exports = Dashboard;
