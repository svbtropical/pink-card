# Deploying Pink Card on a Raspberry Pi

The app runs as a **single Node process**: the Express backend serves both the
API (`/api/*`) and the built SvelteKit frontend on one port. Tailscale puts an
HTTPS URL in front of it. The database is one SQLite file.

```
Browser ──HTTPS──> Tailscale ──> Node (Express :3000) ──> SQLite file
                                   ├── /api/*   backend
                                   └── /*       frontend/build (SPA)
```

---

## 1. One-time Pi setup

Install the prerequisites (Raspberry Pi OS 64-bit recommended):

```bash
# Node 20+ (via NodeSource) — check with: node -v
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs git sqlite3

# Tailscale (for private HTTPS + SSH from your laptop)
curl -fsSL https://tailscale.com/install.sh | sh
sudo tailscale up
```

The Pi has **git** and pulls the code itself (step 3). Make sure you can SSH in
and that the Pi can reach GitHub.

---

## 2. Configure the environment

```bash
cp backend/.env.example backend/.env
nano backend/.env
```

Minimum to fill in:
- `SESSION_SECRET` — `openssl rand -hex 32`
- `NODE_ENV=production`, `PORT=3000`
- `DATABASE_PATH=./data/partio.db` (fresh, empty DB — do **not** copy your dev DB).
  This is also the default in `backend/src/config/env.ts`, so leaving it unset gives
  you the same path.
- `FRONTEND_URL=https://<pi-name>.<your-tailnet>.ts.net` (your Tailscale URL — see step 5)

Email and Google are optional (see steps 6–7).

---

## 3. First deploy (on the Pi)

Push your work to GitHub from the laptop, then clone and build **on the Pi**:

```bash
git clone https://github.com/svbtropical/pink-card.git ~/pink-card
cd ~/pink-card
( cd frontend && npm ci --include=dev && npm run build )
( cd backend  && npm ci --include=dev && npm run build )
```

The build runs on the Pi because `argon2` and `@libsql/client` are native
modules that must match the Pi's CPU.

`backend/.env` and `backend/data/` are gitignored, so they live only on the Pi
and survive every pull — the Pi keeps its own config and database. Create the
`.env` now (step 2) and install the service (step 4), then migrate and start:

```bash
cd ~/pink-card/backend && npm run db:migrate
sudo systemctl restart pinkcard
```

---

## 4. Run it as a service (systemd)

```bash
sudo cp deploy/pinkcard.service /etc/systemd/system/pinkcard.service
sudo nano /etc/systemd/system/pinkcard.service   # set User + paths; check `which node`
sudo systemctl daemon-reload
sudo systemctl enable --now pinkcard
sudo systemctl status pinkcard          # should be "active (running)"
journalctl -u pinkcard -f               # live logs
```

Auto-starts on boot, restarts on crash.

---

## 5. Expose it over HTTPS (Tailscale)

Private to your tailnet (your devices + phones with the Tailscale app):

```bash
sudo tailscale serve --bg 3000
sudo tailscale serve status              # shows your https://<pi>.<tailnet>.ts.net URL
```

Public (teammates without Tailscale, any browser):

```bash
sudo tailscale funnel --bg 3000
```

Either way you get a real HTTPS cert — which the **share-to-Instagram** feature
needs (secure context) and secure login cookies require. Put that URL in
`FRONTEND_URL` (and re-run `./deploy.sh` if you changed it).

---

## 5b. Public access via No-IP + Caddy (for teammates)

Tailscale only reaches your own devices. To let the team in, use a free No-IP
hostname + Caddy (auto HTTPS).

**Step 0 — check you're not behind CGNAT (do this first!).** On the Pi:

```bash
curl -s ifconfig.me           # your public IP as the internet sees it
```

Compare that with the WAN/Internet IP shown in your router's admin page. If they
**differ**, your ISP uses CGNAT and port-forwarding cannot work — stop here and
use `sudo tailscale funnel --bg 3000` (public, no domain, no ports) or
Cloudflare Tunnel instead.

**1. Create the hostname** at https://www.noip.com (free) — e.g.
`pinkcard.ddns.net`. Free hostnames must be **confirmed every 30 days** via
their email, or they're deleted.

**2. Keep it pointed at your IP.** Easiest: your router's built-in DDNS (many
support No-IP directly). Otherwise install No-IP's client on the Pi:

```bash
sudo apt install -y ddclient     # or No-IP's DUC; configure with your account
```

**3. Forward ports 80 and 443** on your router to the Pi's LAN IP (`hostname -I`).
Port 80 is required for Let's Encrypt's HTTP-01 challenge, 443 for the site.

**4. Install Caddy** on the Pi:

```bash
sudo apt install -y debian-keyring debian-archive-keyring apt-transport-https curl
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list
sudo apt update && sudo apt install -y caddy
```

**5. Configure it:**

```bash
sudo cp ~/pink-card/deploy/Caddyfile /etc/caddy/Caddyfile
sudo nano /etc/caddy/Caddyfile          # replace pinkcard.ddns.net with yours
sudo systemctl reload caddy
sudo journalctl -u caddy -f             # watch the certificate being issued
```

**6. Point the app at the public URL:**

```bash
nano ~/pink-card/backend/.env
#   FRONTEND_URL=https://pinkcard.ddns.net
sudo systemctl restart pinkcard
```

Then open `https://pinkcard.ddns.net` from anywhere. Caddy sets
`X-Forwarded-Proto`, which the app trusts (`trust proxy`), so secure login
cookies work — and HTTPS means the Instagram share feature works on phones.

> **Note:** keep the app bound to :3000 behind Caddy; don't forward :3000 itself.
> Google sign-in on a `.ddns.net` host may or may not be accepted by Google
> (it wants a domain you can verify) — test it; email/password always works.

---

## 6. Become the admin

The **first** user to register is auto-promoted to admin. So: open the app,
register your account, done.

If you registered after someone else, or email verification isn't set up (so you
can't confirm your address), promote + verify yourself directly:

```bash
cd backend
node dist/scripts/make-admin.js you@email.com
```

Starting from a **fresh DB** means only real accounts exist — none of the dev
test accounts come along.

### Becoming the owner

There is a third role above `admin`: **`owner`**. Only the owner can grant or
revoke admin — which matters because admins can see player ratings. Promote
yourself once:

```bash
cd ~/pink-card/backend
node dist/scripts/make-owner.js you@email.com
```

**Run this only AFTER deploying a build that understands the `owner` role.**
Older builds compare `role === 'admin'` exactly, so an `owner` row against old
code locks you out of every admin page until you deploy the new build or set the
column back to `'admin'`. The same applies in reverse if you ever roll back.

Until it runs, nobody is owner and admin cannot be granted from anywhere in the
app.

---

## 7. Optional: email + Google sign-in

- **Email** (verification / password reset): set `GMAIL_USER` + `GMAIL_APP_PASSWORD`
  (a Gmail App Password) or `RESEND_API_KEY`. Without it, use `make-admin` to get
  yourself in; other users just can't self-verify by email yet.
- **Google sign-in**: create an OAuth client at
  https://console.cloud.google.com/apis/credentials, add
  `https://<your-url>/api/auth/google/callback` as an authorized redirect URI,
  and set `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` / `GOOGLE_CALLBACK_URL`.
  (Google requires your own domain for a public app — see the note in the login
  section; localhost works for testing.)

---

## 8. Backups (do this — it's your insurance)

```bash
mkdir -p ~/pink-card-backups
crontab -e
# add:
0 3 * * *  /home/pi/pink-card/deploy/backup-db.sh >> /home/pi/pink-card-backups/backup.log 2>&1
```

Keeps the last 14 nightly copies. Occasionally copy `~/pink-card-backups` off the
Pi entirely (another machine / cloud) so a dead SD card can't lose the data.

### Retención de datos

For GDPR compliance, the written reason on a sanction is scrubbed 12 months
after it's issued (the level and points are kept for the disciplinary point
count). Schedule the purge script monthly:

```bash
crontab -e
# add:
0 4 1 * *  cd /home/pi/pink-card/backend && node dist/scripts/purge-old-sanction-reasons.js >> /home/pi/pink-card-backups/purge.log 2>&1
```

---

## 9. Updating later

Push from the laptop, pull on the Pi:

```bash
# on your laptop
git push origin main

# on the Pi
cd ~/pink-card
git pull
( cd frontend && npm ci --include=dev && npm run build )
( cd backend  && npm ci --include=dev && npm run build && npm run db:migrate )
sudo systemctl restart pinkcard
sudo systemctl status pinkcard      # confirm "active (running)"
```

`restart` is enough — no need to stop and start separately. `npm ci` is only
strictly needed when dependencies changed, but it is cheap and safest to leave in.

Check the logs if anything looks off: `journalctl -u pinkcard -f`.

> **Legacy:** `deploy.sh` and `deploy/remote-build.sh` implement an older
> Tailscale rsync-from-the-laptop flow that predates having git on the Pi. They
> are no longer the deploy path described here.

---

## Troubleshooting

- **`sudo systemctl status pinkcard` shows failed** → `journalctl -u pinkcard -e`.
  Common causes: missing `SESSION_SECRET`, wrong `node` path in the unit, or
  `backend/data/` not writable.
- **Avatars / images don't load** → they come from `gravatar.com` /
  `googleusercontent.com`; the CSP already allows `https:` images, so check the
  Pi has internet.
- **`redirect_uri_mismatch` on Google login** → the `GOOGLE_CALLBACK_URL` must
  match a redirect URI registered in Google Cloud, character for character.
- **Build fails on `tsc`** → `deploy.sh` uses `npm ci --include=dev` so the
  TypeScript toolchain is present; make sure you didn't export
  `NODE_ENV=production` in your shell (only the *service* should have it).
