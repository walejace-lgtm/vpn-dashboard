#!/bin/bash
set -e

echo "========================================="
echo "  VPN Dashboard - Server Setup"
echo "========================================="
echo ""

# Check if running as root
if [ "$EUID" -ne 0 ]; then
  echo "Please run as root: sudo bash setup.sh"
  exit 1
fi

# Detect public IP
PUBLIC_IP=$(curl -s ifconfig.me)
echo "Detected public IP: $PUBLIC_IP"
echo ""

# Update system
echo "[1/6] Updating system..."
apt-get update -qq
apt-get upgrade -y -qq

# Install dependencies
echo "[2/6] Installing dependencies..."
apt-get install -y -qq wireguard wireguard-tools ufw curl

# Enable IP forwarding
echo "[3/6] Configuring network..."
echo "net.ipv4.ip_forward=1" > /etc/sysctl.d/99-wireguard.conf
echo "net.ipv6.conf.all.forwarding=1" >> /etc/sysctl.d/99-wireguard.conf
sysctl -p /etc/sysctl.d/99-wireguard.conf

# Generate WireGuard keys
echo "[4/6] Generating WireGuard keys..."
wg genkey | tee /etc/wireguard/server_private.key | wg pubkey > /etc/wireguard/server_public.key
chmod 600 /etc/wireguard/server_private.key

SERVER_PRIVATE_KEY=$(cat /etc/wireguard/server_private.key)
SERVER_PUBLIC_KEY=$(cat /etc/wireguard/server_public.key)

# Create WireGuard config
echo "[5/6] Creating WireGuard configuration..."
cat > /etc/wireguard/wg0.conf << EOF
[Interface]
PrivateKey = $SERVER_PRIVATE_KEY
Address = 10.0.0.1/24
ListenPort = 51820
PostUp = ufw allow on wg0 from 10.0.0.0/24
PostDown = ufw deny on wg0 from 10.0.0.0/24

# Peers will be added here by the dashboard
EOF

chmod 600 /etc/wireguard/wg0.conf

# Configure firewall
echo "[6/6] Configuring firewall..."
ufw --force reset
ufw default deny incoming
ufw default allow outgoing
ufw allow 22/tcp comment "SSH"
ufw allow 51820/udp comment "WireGuard"
ufw --force enable

# Start WireGuard
echo "Starting WireGuard..."
wg-quick up wg0
systemctl enable wg-quick@wg0

# Install Node.js if not present
if ! command -v node &> /dev/null; then
  echo "Installing Node.js..."
  curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
  apt-get install -y -qq nodejs
fi

# Setup dashboard
echo ""
echo "Setting up dashboard..."
DASH_DIR="/opt/vpn-dashboard"

if [ ! -d "$DASH_DIR" ]; then
  mkdir -p "$DASH_DIR"
fi

# Copy project files if running from project directory
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
if [ -f "$SCRIPT_DIR/package.json" ]; then
  cp -r "$SCRIPT_DIR"/* "$DASH_DIR/"
fi

cd "$DASH_DIR"

# Create .env
if [ ! -f .env ]; then
  SESSION_SECRET=$(openssl rand -hex 32)
  cat > .env << EOF
DASHBOARD_PASSWORD=vpnadmin
DASHBOARD_PORT=3456
WG_INTERFACE=wg0
WG_PORT=51820
WG_SUBNET=10.0.0
SERVER_ENDPOINT=$PUBLIC_IP:51820
SESSION_SECRET=$SESSION_SECRET
EOF
fi

# Install npm packages
if [ -f package.json ]; then
  npm install --production
fi

# Create systemd service
cat > /etc/systemd/system/vpn-dashboard.service << EOF
[Unit]
Description=VPN Dashboard
After=network.target wg-quick@wg0.service

[Service]
Type=simple
WorkingDirectory=$DASH_DIR
ExecStart=$(which node) src/index.js
Restart=always
RestartSec=5
Environment=NODE_ENV=production

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable vpn-dashboard
systemctl start vpn-dashboard

echo ""
echo "========================================="
echo "  Setup Complete!"
echo "========================================="
echo ""
echo "  WireGuard:"
echo "    Interface: wg0"
echo "    Port: 51820/udp"
echo "    Public Key: $SERVER_PUBLIC_KEY"
echo "    Subnet: 10.0.0.0/24"
echo ""
echo "  Dashboard:"
echo "    URL: http://$PUBLIC_IP:3456"
echo "    Password: vpnadmin"
echo ""
echo "  Server Endpoint: $PUBLIC_IP:51820"
echo ""
echo "  Commands:"
echo "    systemctl status vpn-dashboard"
echo "    systemctl restart vpn-dashboard"
echo "    wg show"
echo ""
echo "  IMPORTANT: Change the dashboard password!"
echo "  Edit /opt/vpn-dashboard/.env and restart:"
echo "    systemctl restart vpn-dashboard"
echo ""
echo "========================================="
