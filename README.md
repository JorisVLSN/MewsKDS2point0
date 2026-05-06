# KDS TCP Bridge — Fly.io Deploy

Receives ESC/POS print jobs from Mews POS on TCP port 9100,
parses them, and forwards orders to your Lovable KDS app.

Fly.io gives you a **dedicated IP address** so you can use port 9100
directly in Mews POS — no random port numbers.

---

## Deploy in 6 steps

### Step 1 — Install flyctl
**Windows (PowerShell):**
```powershell
pwsh -Command "iwr https://fly.io/install.ps1 -useb | iex"
```
**Mac:**
```bash
brew install flyctl
```

### Step 2 — Sign up & log in
```bash
fly auth signup
# or if you already have an account:
fly auth login
```

### Step 3 — Launch the app
Open a terminal, navigate to this project folder, then run:
```bash
fly launch --no-deploy
```
When prompted:
- App name: `kds-tcp-bridge` (or any name you like)
- Region: choose `ams` (Amsterdam) — closest to Belgium
- Say **NO** to creating a Postgres database
- Say **NO** to creating a Redis database

### Step 4 — Set your secret environment variables
```bash
fly secrets set LOVABLE_API_URL="https://your-app.lovableproject.com/api/orders"
fly secrets set KDS_TOKEN="your-station-uuid-token-here"
```

### Step 5 — Deploy
```bash
fly deploy
```

### Step 6 — Get your dedicated IP address
```bash
fly ips allocate-v4
fly ips list
```
This gives you a real public IPv4 like `66.241.124.x`

---

## Configure Mews POS

Set your printer to:
- **IP address:** the IPv4 from `fly ips list`
- **Port:** `9100`

No port forwarding, no random ports.

---

## Useful commands

```bash
fly logs          # live log stream
fly status        # check if running  
fly restart       # restart the service
fly secrets list  # see which secrets are set (values hidden)
```

## Multiple KDS stations

Each station needs its own deployed app and IP:
```bash
fly launch --no-deploy --name kds-tcp-bridge-bar
fly secrets set LOVABLE_API_URL="..." KDS_TOKEN="..." STATION_NAME="Bar"
fly deploy
fly ips allocate-v4
```
Enter each station's IP as a separate printer in Mews POS.
