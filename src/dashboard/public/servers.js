function $(id) { return document.getElementById(id); }

const avatarColors = [
  'linear-gradient(135deg, #06b6d4, #3b82f6)',
  'linear-gradient(135deg, #8b5cf6, #ec4899)',
  'linear-gradient(135deg, #22c55e, #06b6d4)',
  'linear-gradient(135deg, #f97316, #ef4444)',
  'linear-gradient(135deg, #eab308, #f97316)',
];

let currentConfig = '';

async function fetchPeers() {
  try {
    const res = await fetch('/api/peers');
    if (res.status === 401) { window.location.href = '/login.html'; return; }
    const data = await res.json();
    renderPeers(data);
  } catch (e) {
    console.error('Fetch peers error:', e);
  }
}

function renderPeers(peers) {
  const container = $('peersList');
  if (!container) return;

  if (!peers || peers.length === 0) {
    container.innerHTML = '<p class="empty">No peers yet. Add one to get started.</p>';
    return;
  }

  container.innerHTML = `
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Peer</th>
            <th>Address</th>
            <th>DNS</th>
            <th>Status</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          ${peers.map((p, i) => {
            const color = avatarColors[i % avatarColors.length];
            return `
              <tr>
                <td>
                  <div style="display:flex; align-items:center; gap:10px;">
                    <div class="peer-avatar" style="background:${color}; width:32px; height:32px; font-size:12px;">${p.name[0].toUpperCase()}</div>
                    <div>
                      <div style="font-weight:600;">${p.name}</div>
                      <div style="font-size:11px; color:#64748b;">${p.id}</div>
                    </div>
                  </div>
                </td>
                <td><code style="font-size:12px; color:#94a3b8;">${p.address}/24</code></td>
                <td style="font-size:12px; color:#64748b;">${p.dns || '1.1.1.1'}</td>
                <td><span class="badge ${p.enabled ? 'connected' : 'disconnected'}">${p.enabled ? 'Enabled' : 'Disabled'}</span></td>
                <td>
                  <div style="display:flex; gap:6px;">
                    <button class="btn btn-ghost btn-sm" onclick="viewConfig('${p.id}')" title="View Config">Config</button>
                    <button class="btn btn-ghost btn-sm" onclick="editPeer('${p.id}')" title="Edit">Edit</button>
                    <button class="btn btn-ghost btn-sm" onclick="deletePeer('${p.id}')" title="Delete" style="color:#f87171;">Delete</button>
                  </div>
                </td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    </div>
  `;
}

function openAddModal() {
  $('modalTitle').textContent = 'Add Peer';
  $('editId').value = '';
  $('peerForm').reset();
  $('peerDns').value = '1.1.1.1, 1.0.0.1';
  $('peerAllowedIps').value = '0.0.0.0/0';
  $('addModal').classList.add('open');
}

function editPeer(id) {
  fetch('/api/peers')
    .then(r => r.json())
    .then(peers => {
      const peer = peers.find(p => p.id === id);
      if (!peer) return;
      $('modalTitle').textContent = 'Edit Peer';
      $('editId').value = id;
      $('peerName').value = peer.name;
      $('peerDns').value = peer.dns || '1.1.1.1, 1.0.0.1';
      $('peerAllowedIps').value = peer.allowedIps || '0.0.0.0/0';
      $('addModal').classList.add('open');
    });
}

function closeModal() { $('addModal').classList.remove('open'); }

async function viewConfig(id) {
  try {
    const res = await fetch(`/api/peers/${id}/config`);
    if (!res.ok) throw new Error('Failed to fetch config');
    currentConfig = await res.text();
    $('configPreview').textContent = currentConfig;
    $('configModal').classList.add('open');
  } catch (e) {
    alert('Error loading config: ' + e.message);
  }
}

function closeConfigModal() { $('configModal').classList.remove('open'); }

function copyConfig() {
  navigator.clipboard.writeText(currentConfig).then(() => {
    const btn = event.target;
    btn.textContent = 'Copied!';
    setTimeout(() => btn.textContent = 'Copy Config', 2000);
  });
}

async function deletePeer(id) {
  if (!confirm('Delete this peer? This cannot be undone.')) return;
  try {
    await fetch(`/api/peers/${id}`, { method: 'DELETE' });
    fetchPeers();
  } catch (e) {
    alert('Error deleting peer: ' + e.message);
  }
}

$('peerForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const editId = $('editId').value;
  const body = {
    name: $('peerName').value,
    dns: $('peerDns').value,
    allowedIps: $('peerAllowedIps').value
  };

  try {
    if (editId) {
      await fetch(`/api/peers/${editId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
    } else {
      const res = await fetch('/api/peers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      if (data.config) {
        currentConfig = data.config;
        $('configPreview').textContent = data.config;
        $('configModal').classList.add('open');
      }
    }
    closeModal();
    fetchPeers();
  } catch (e) {
    alert('Error saving peer: ' + e.message);
  }
});

document.addEventListener('DOMContentLoaded', fetchPeers);
