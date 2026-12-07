# ChhotaShop Production Deployment Guide (`pos.ikkish.in` / `chhotashop.in`)

## 1. Prerequisites on Ubuntu/Debian VPS
- Docker & Docker Compose v2 installed
- Domain DNS A record pointing `pos.ikkish.in` (and/or `chhotashop.in`) to your VPS Public IP

## 2. Configure Secrets
1. Copy `backend/.env.example` to `backend/.env` and fill in:
   - `ALLOWED_ORIGINS=https://pos.ikkish.in,https://chhotashop.in,https://www.chhotashop.in`
   - `RAZORPAY_KEY_ID=rzp_live_...`
   - `RAZORPAY_KEY_SECRET=...`
   - `RAZORPAY_WEBHOOK_SECRET=...`
   - `YEARLY_PLAN_AMOUNT_PAISE=299900` (₹2,999/year)
   - `TRIAL_DAYS=14`
   - `SUBSCRIPTION_ENFORCEMENT=true`
2. Copy `frontend/.env.example` to `frontend/.env` with `VITE_API_BASE_URL=/api` and your Firebase Web keys.
3. Ensure your Firebase Admin SDK `.json` file is present in `backend/` (matching the mount path in `deploy/docker-compose.yml`).

## 3. Launch Stack
```bash
cd deploy
POSTGRES_PASSWORD="YourStrongPgPassword2026" docker compose up -d --build
```
Verify API health:
```bash
curl http://localhost/api/health
```

## 4. Enable HTTPS SSL (Certbot)
1. Issue certificate:
   ```bash
   docker run --rm -v deploy_certbot_www:/var/www/certbot -v deploy_letsencrypt:/etc/letsencrypt certbot/certbot certonly --webroot -w /var/www/certbot -d pos.ikkish.in
   ```
2. Uncomment the `443 ssl` server block in `deploy/nginx.conf`, rebuild/restart `frontend`:
   ```bash
   docker compose up -d --build frontend
   ```

## 5. Razorpay Dashboard Webhook Setup
- In Razorpay Dashboard -> Webhooks -> Add New Webhook:
  - URL: `https://pos.ikkish.in/api/billing/webhook`
  - Secret: same value as `RAZORPAY_WEBHOOK_SECRET` in `backend/.env`
  - Events: `payment.captured`, `order.paid`

## 6. Automated Backups & Restore
- The `backup` container writes daily compressed PostgreSQL dumps to `backend/backups/chhotashop_pg_YYYYMMDD_HHMMSS.sql.gz` and deletes files older than 30 days.
- Manual backup anytime (works for both Postgres & SQLite):
  ```bash
  python backend/scripts/backup_db.py
  ```
- Restore PostgreSQL from a backup:
  ```bash
  gunzip -c backend/backups/chhotashop_pg_YYYYMMDD_HHMMSS.sql.gz | docker exec -i deploy-db-1 psql -U chhota_admin chhotashop_db
  ```
