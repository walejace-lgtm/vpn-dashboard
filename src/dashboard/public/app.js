function $(id) { return document.getElementById(id); }

function formatBytes(bytes) {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

function timeAgo(dateStr) {
  if (!dateStr) return 'Never';
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return mins + 'm ago';
  const hours = Math.floor(mins / 60);
  if (hours < 24) return hours + 'h ago';
  return Math.floor(hours / 24) + 'd ago';
}

async function fetchStats() {
  try {
    const res = await fetch('/api/stats');
    if (res.status === 401) { window.location.href = '/login.html'; return; }
    const data = await res.json();
    renderStats(data);
  } catch (e) {
    console.error('Stats fetch error:', e);
  }
}

function renderStats(data) {
  const vpn = data.vpn;
  const stats = data.stats;

  const vpnStatusEl = $('vpnStatus');
  const vpnSubEl = $('vpnSub');
  const statusDot = $('statusDot');
  const statusText = $('statusText');
  const vpnToggle = $('vpnToggle');

  if (vpn.running) {
    if (vpnStatusEl) vpnStatusEl.textContent = 'Online';
    if (vpnSubEl) { vpnSubEl.textContent = 'Running'; vpnSubEl.className = 'sub'; }
    if (statusDot) statusDot.className = 'status-dot active';
    if (statusText) statusText.textContent = 'Running';
    if (vpnToggle) { vpnToggle.textContent = 'Stop'; vpnToggle.className = 'btn btn-danger'; }
  } else {
    if (vpnStatusEl) vpnStatusEl.textContent = 'Offline';
    if (vpnSubEl) { vpnSubEl.textContent = 'Not running'; vpnSubEl.className = 'sub red'; }
    if (statusDot) statusDot.className = 'status-dot stopped';
    if (statusText) statusText.textContent = 'Stopped';
    if (vpnToggle) { vpnToggle.textContent = 'Start'; vpnToggle.className = 'btn btn-success'; }
  }

  const connected = vpn.peers ? vpn.peers.filter(p => p.connected).length : 0;
  updateCard('activePeers', connected);
  const peerSub = $('peerSub');
  if (peerSub) peerSub.textContent = `${connected} connected`;

  updateCard('totalPeers', data.peers ? data.peers.length : 0);

  const totalTransfer = (stats.bandwidth.totalIn || 0) + (stats.bandwidth.totalOut || 0);
  const transferEl = $('transfer');
  if (transferEl) transferEl.textContent = formatBytes(totalTransfer);
  const transferSub = $('transferSub');
  if (transferSub) transferSub.textContent = `↑ ${formatBytes(stats.bandwidth.totalOut || 0)} / ↓ ${formatBytes(stats.bandwidth.totalIn || 0)}`;

  renderConnectedPeers(vpn.peers || [], data.peers || []);
  renderServerInfo(data.config);
}

const prevValues = {};
function updateCard(id, value) {
  const el = $(id);
  if (!el) return;
  const num = parseInt(value) || 0;
  if (prevValues[id] !== undefined && prevValues[id] !== num) {
    const start = prevValues[id];
    const startTime = performance.now();
    function animate(now) {
      const progress = Math.min((now - startTime) / 600, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      el.textContent = Math.round(start + (num - start) * eased);
      if (progress < 1) requestAnimationFrame(animate);
    }
    requestAnimationFrame(animate);
  } else {
    el.textContent = num;
  }
  prevValues[id] = num;
}

function renderConnectedPeers(wgPeers, storePeers) {
  const container = $('peersList');
  if (!container) return;

  if (!wgPeers || wgPeers.length === 0) {
    container.innerHTML = '<p class="empty">No peers connected</p>';
    return;
  }

  const colors = [
    'linear-gradient(135deg, #06b6d4, #3b82f6)',
    'linear-gradient(135deg, #8b5cf6, #ec4899)',
    'linear-gradient(135deg, #22c55e, #06b6d4)',
    'linear-gradient(135deg, #f97316, #ef4444)',
  ];

  container.innerHTML = wgPeers.map((p, i) => {
    const name = storePeers.find(sp => sp.publicKey === p.publicKey)?.name || 'Unknown';
    const color = colors[i % colors.length];
    return `
      <div class="peer-row">
        <div class="peer-info">
          <div class="peer-avatar" style="background:${color};">${name[0].toUpperCase()}</div>
          <div>
            <div class="peer-name">${name} <span class="badge ${p.connected ? 'connected' : 'disconnected'}">${p.connected ? 'Connected' : 'Offline'}</span></div>
            <div class="peer-address">${p.endpoint || 'No endpoint'}</div>
          </div>
        </div>
        <div style="text-align:right; font-size:12px; color:#64748b;">
          <div>↑ ${formatBytes(p.transferOut)} / ↓ ${formatBytes(p.transferIn)}</div>
          <div>Last: ${timeAgo(p.latestHandshake)}</div>
        </div>
      </div>
    `;
  }).join('');
}

function renderServerInfo(config) {
  const container = $('serverInfo');
  if (!container) return;

  container.innerHTML = `
    <div>
      <div style="font-size:11px; color:#64748b; text-transform:uppercase; margin-bottom:4px;">Interface</div>
      <div style="font-weight:600; font-family:monospace;">${config.interface || 'wg0'}</div>
    </div>
    <div>
      <div style="font-size:11px; color:#64748b; text-transform:uppercase; margin-bottom:4px;">Port</div>
      <div style="font-weight:600; font-family:monospace;">${config.port || 51820}</div>
    </div>
    <div>
      <div style="font-size:11px; color:#64748b; text-transform:uppercase; margin-bottom:4px;">Subnet</div>
      <div style="font-weight:600; font-family:monospace;">${config.subnet || '10.0.0'}.0/24</div>
    </div>
    <div>
      <div style="font-size:11px; color:#64748b; text-transform:uppercase; margin-bottom:4px;">Endpoint</div>
      <div style="font-weight:600; font-family:monospace;">${config.endpoint || 'Not set'}</div>
    </div>
  `;
}

async function toggleVpn() {
  const btn = $('vpnToggle');
  if (!btn) return;
  const isRunning = btn.textContent === 'Stop';
  try {
    btn.disabled = true;
    btn.textContent = isRunning ? 'Stopping...' : 'Starting...';
    await fetch(`/api/vpn/${isRunning ? 'stop' : 'start'}`, { method: 'POST' });
    setTimeout(fetchStats, 1000);
  } catch (e) {
    console.error('VPN toggle error:', e);
  } finally {
    btn.disabled = false;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  fetchStats();
  setInterval(fetchStats, 5000);
});
