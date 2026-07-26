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

Clone the repo:

```bash
cd ~
git clone https://github.com/svbtropical/pink-card.git
cd pink-card
```

---

## 2. Configure the environment

```bash
cp backend/.env.example backend/.env
nano backend/.env
```

Minimum to fill in:
- `SESSION_SECRET` — `openssl rand -hex 32`
- `NODE_ENV=production`, `PORT=3000`
- `DATABASE_PATH=./data/pinkcard.db` (fresh, empty DB — do **not** copy your dev DB)
- `FRONTEND_URL=https://<pi-name>.<your-tailnet>.ts.net` (your Tailscale URL — see step 5)

Email and Google are optional (see steps 6–7).

---

## 3. First deploy

```bash
chmod +x deploy.sh deploy/backup-db.sh
./deploy.sh
```

`deploy.sh` pulls latest, runs `npm ci` + build for frontend and backend
(native modules compile **on the Pi**), runs DB migrations (creating the fresh
schema), and restarts the service. On the very first run the service doesn't
exist yet — install it now (step 4), then re-run `./deploy.sh`.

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

---

## 9. Updating later (from your laptop)

Push from your laptop, then trigger a deploy on the Pi over Tailscale SSH:

```bash
# on your laptop
git push

# then
ssh <user>@<pi-name> 'cd ~/pink-card && ./deploy.sh'
```

That's the whole loop: push → one SSH command → live.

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
