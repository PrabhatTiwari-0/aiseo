# Deploying OpticGEO

The production layout is **Cloudflare → Caddy (on the server) → Next.js container → FastAPI container**, all on one small Linux server.

| File | Goes to |
|---|---|
| [Caddyfile](Caddyfile) | `/etc/caddy/Caddyfile` on the server |
| [production.env.example](production.env.example) | `.env` in the repo root on the server |

## Visitor IPs, and why it matters

The free checks are rate-limited per visitor IP, so the app must see each visitor's real address and nobody must be able to fake it:

1. **Cloudflare** adds the visitor's address as `CF-Connecting-IP`.
2. **Caddy** believes that header only when the request comes from Cloudflare's IP ranges, then passes the resolved address on as a single `X-Forwarded-For`.
3. **The backend** trusts `X-Forwarded-For` only from the Docker network (`FORWARDED_ALLOW_IPS=172.28.0.0/16`) and ignores `CF-Connecting-IP` (`TRUST_CF_CONNECTING_IP=false`).

Tested on 2026-12-12 with real Caddy in front of the Compose stack. Requests through Cloudflare showed the visitor's address and ignored a forged `X-Forwarded-For`; requests sent straight to the server ignored forged `CF-Connecting-IP` and `X-Forwarded-For`.

## Server requirements

- Ubuntu 24.04 (or similar), **at least 2 GB RAM** (the Next.js build and headless Chrome need it), 20 GB disk
- Build the images **on the server**. Images built on an Apple Silicon Mac are ARM; most servers are x86.

## One-time setup

**1. Cloudflare**
- Add the domain to Cloudflare. Create `A` records for `your-domain.com` and `www` pointing at the server, both **Proxied** (orange cloud).
- SSL/TLS → mode **Full (strict)**.
- SSL/TLS → Origin Server → **Create certificate** (covers `your-domain.com` and `*.your-domain.com`). Keep the certificate and private key for step 3.

**2. Server packages**
```bash
sudo apt update && sudo apt install -y git ufw
curl -fsSL https://get.docker.com | sudo sh
sudo apt install -y debian-keyring debian-archive-keyring apt-transport-https curl
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list
sudo apt update && sudo apt install -y caddy
```

**3. Origin certificate**
```bash
sudo mkdir -p /etc/caddy/certs
sudo nano /etc/caddy/certs/origin.pem       # paste the Cloudflare origin certificate
sudo nano /etc/caddy/certs/origin-key.pem   # paste the private key
sudo chown -R caddy:caddy /etc/caddy/certs && sudo chmod 600 /etc/caddy/certs/origin-key.pem
```

**4. Firewall:** SSH from anywhere, web traffic only from Cloudflare
```bash
sudo ufw default deny incoming && sudo ufw default allow outgoing
sudo ufw allow OpenSSH
for ip in $(curl -s https://www.cloudflare.com/ips-v4) $(curl -s https://www.cloudflare.com/ips-v6); do
  sudo ufw allow proto tcp from "$ip" to any port 80,443
done
sudo ufw enable
```
Ports 3000 and 8000 are bound to `127.0.0.1` by `docker-compose.yml`, so they are never public.

**5. App**
```bash
git clone https://github.com/PrabhatTiwari-0/aiseo.git /opt/opticgeo && cd /opt/opticgeo
cp deploy/production.env.example .env && chmod 600 .env
nano .env                                   # fill in AUTH_SECRET, APP_BASE_URL, GEMINI_API_KEY, RESEND_API_KEY
docker compose up --build -d
docker compose ps                           # backend should show "healthy"
```

**6. Caddy**
```bash
sudo cp deploy/Caddyfile /etc/caddy/Caddyfile
sudo sed -i 's/your-domain.com/<your real domain>/g' /etc/caddy/Caddyfile
sudo caddy validate --config /etc/caddy/Caddyfile && sudo systemctl reload caddy
```

## Smoke test after deploy

- `https://your-domain.com` loads; `https://www.your-domain.com` redirects to it
- Homepage quick check on a real site returns a score
- Sign up, run a scan, export Markdown; PDF is locked on Free
- Share a scan and open `/r/<id>` in a private window
- Forgot password sends an email
- `docker compose restart`, then sign in again: scans are still there
- `docker compose logs backend | grep audit/quick`: each line shows a real visitor IP, not `172.28.x.x`

## Updating

```bash
cd /opt/opticgeo && git pull && docker compose up --build -d
```

Data lives in the `aiseo_data` Docker volume and survives rebuilds. Never run `docker compose down -v`, which deletes it.

## Release checks

Run `uv run python -m deploy.preflight` from the checkout with the intended production .env.
It validates local settings without contacting providers. Add `--paid` only for a paid release.
Set APP_BASE_URL and SUPPORT_EMAIL before building. Rebuild the frontend after either changes.
Verify the public sitemap uses the right origin and send a real password reset before inviting users.

## Backups, recovery and monitoring

On the Linux host, test `deploy/backup.sh` and `deploy/monitor.sh` from the checkout.
The backup job uses SQLite online backup on the mounted data volume, verifies the snapshot
and writes it to /var/backups/opticgeo with mode 0600. Restrict access, copy backups to encrypted
off-host storage and set a retention policy. This job keeps every local snapshot. Monitor disk space.
Keep a separate protected copy of configuration and secrets.

Example root crontab for a host with working cron mail. Set MAILTO to an actual operator and
confirm an alert arrives. Monitor the public homepage and /api/health externally too, since local
cron cannot report a host outage.

```cron
MAILTO=operator@example.org
15 2 * * * cd /opt/opticgeo && deploy/backup.sh >/dev/null
*/5 * * * * cd /opt/opticgeo && deploy/monitor.sh
```

Restore drill on the host, using an existing snapshot and a new filename.

```sh
docker compose run --rm --no-deps -T -v /var/backups/opticgeo:/snapshots backend \
  python -m app.maintenance restore --file /snapshots/CHOOSE-SNAPSHOT.db --database /snapshots/recovered.db
```

Inspect recovered accounts, reports and schedules in isolation before any cutover. The command
refuses to overwrite a database. Keep the existing volume intact during recovery.
For daily UTC page views, registrations and completed interactive scans, run
`docker compose exec -T backend python -m app.maintenance counts`. These are aggregate event
counts, including repeat visits. The public page counters are approximate and are never used for billing.

## Stripe test-mode rehearsal

Leave Stripe settings empty for the free beta. For a billing rehearsal, configure six recurring
USD prices in Stripe matching app/core/entitlements.py. Yearly prices are twelve times the
displayed annual-plan monthly equivalent. Set STRIPE_PRICES as shown in production.env.example.
Enable Customer Portal cancellation at period end, payment changes and switching between those
prices. Enable Stripe's one-subscription-per-customer checkout setting. Register
`/api/billing/webhook` for the events in app/services/billing.py and set its signing secret.
Use test keys, test prices and test customers together.

1. Sign up, check out monthly, verify the return URL and check Settings. Repeat on an annual plan.
2. Upgrade to Growth and export a PDF. Switch to Starter and verify the PDF lock and daily scan restriction.
3. Fail a renewal and test recovery. Past-due users get Free access and can still open the portal.
4. Cancel at period end. Check that access lasts through the paid period, then returns to Free.
5. Confirm duplicate or delayed events leave the account matching the current subscription.
   Investigate webhook failures before selling plans. Customer IDs must be linked by checkout.
   Reconcile any pre-existing paid accounts manually before enabling the new flow.
