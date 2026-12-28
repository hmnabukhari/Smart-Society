# SmartSociety WhatsApp Integration (WAHA + n8n)

This folder connects a **WAHA** WhatsApp session to your existing **SmartSociety Gemini AI** backend through **n8n**, with minimal setup and zero changes required inside the n8n nodes.

```
WhatsApp User -> WAHA (Docker) -> n8n (Docker) -> SmartSociety (/api/whatsapp/incoming) -> WAHA -> WhatsApp User
```

## 1. Set the Shared Secret on Azure
Generate a strong secret once:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```
Add it to **Azure Portal → App Service `smartsociety` → Environment variables**:
- `WHATSAPP_WEBHOOK_SECRET` = *(the generated secret)*

Then click **Save** (or push the updated code to `main` first).

## 2. Start WAHA + n8n Locally (or on Any Docker Host)
```bash
cd integrations/whatsapp
cp .env.example .env
# Fill in WHATSAPP_WEBHOOK_SECRET (same as Azure), WAHA_API_KEY, and WAHA_DASHBOARD_PASSWORD
docker compose up -d
```

- **WAHA** is already pre-configured to forward incoming `message` webhooks to `http://n8n:5678/webhook/waha-incoming`.
- **n8n** is already pre-configured with `SMARTSOCIETY_API_URL`, `WHATSAPP_WEBHOOK_SECRET`, `WAHA_URL`, and `WAHA_API_KEY`.

## 3. Import & Activate the n8n Workflow (1 Time)
1. Open **`http://localhost:5678`** and create your local n8n login.
2. Click **Create Workflow → ⋮ (top right) → Import from File**.
3. Select **`n8n-workflow-smartsociety-whatsapp.json`** (from this folder).
4. Toggle **Active** ON (no node editing needed).

## 4. Scan the WhatsApp QR Code (1 Time)
1. Open **`http://localhost:3001/dashboard`** (sign in with `WAHA_DASHBOARD_USERNAME` / `WAHA_DASHBOARD_PASSWORD`).
2. Start or open the **`default`** session and scan the QR code using **WhatsApp → Linked Devices** (use a test/secondary WhatsApp number).
3. Send a message to that WhatsApp number (e.g., `"What plumbing services are available?"`).

## Useful Commands
- Test SmartSociety endpoint status: `GET https://<your-azure-url>/api/whatsapp/status`
- Resume AI after a human-handoff pause: reply **`RESUME AI`** in WhatsApp.
- View logs: `docker compose logs -f`
- Stop containers (session stays saved in Docker volumes): `docker compose down`
