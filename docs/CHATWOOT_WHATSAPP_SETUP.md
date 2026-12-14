# SmartSociety — Chatwoot, Gemini AI & WhatsApp Business Setup Guide

This document explains how to manually create, configure, and link **Chatwoot**, **Meta WhatsApp Cloud API**, and **Google Gemini AI** with your **SmartSociety** platform for unified AI-powered website and WhatsApp customer support with human agent handoff.

---

## 1. Architecture Overview

1. **Website Live Chat Widget (`ChatwootWidget`)**: Loads the Chatwoot Web SDK dynamically using non-secret runtime settings from `GET /api/chatwoot/widget-config`. Signed-in Residents and Vendors automatically sync their name, email, phone, and role (`resident` / `vendor`), while `/admin/*` pages hide the support launcher.
2. **WhatsApp Business Channel (Meta Cloud API -> Chatwoot)**: Inbound WhatsApp messages sent to SmartSociety's official WhatsApp Business number arrive in Chatwoot's WhatsApp Inbox and trigger the exact same webhook pipeline.
3. **Express Webhook (`POST /api/chatwoot/webhook`)**:
   - Validates MongoDB connection (`503` if disconnected — never sends unverified automated replies).
   - Verifies HMAC-SHA256 webhook signature (`X-Chatwoot-Signature` / `X-Chatwoot-Timestamp` or `X-Webhook-Secret`) using `CHATWOOT_WEBHOOK_SECRET`.
   - Atomically deduplicates events in MongoDB (`ChatwootWebhookEvent` unique `eventKey` index with 30-day TTL).
   - Filters out private agent notes, bot replies, non-incoming activity events, and delivery status updates.
   - Generates public replies using `generateCustomerSupportReply` (`gemini-4-hydrogen`) grounded strictly in authorized, non-confidential society/vendor/directory data.
   - Delivers **public** responses (`private: false`) back to Chatwoot and respects WhatsApp's 24-hour session window & formatting limits.
4. **Human Handoff & Resumption (`ChatwootConversationState`)**:
   - **Auto-Pause AI**: Triggered when a customer requests a human representative, triggers an emergency keyword (fire/sparks/gas leak), has a low-confidence/private-account query, or when a human agent sends a public reply or gets assigned in Chatwoot.
   - **Auto-Resume AI**: Triggered when a Chatwoot agent marks the conversation **Resolved** (or returns it to **Pending** with no assignee).

---

## 2. Step-by-Step Chatwoot Setup

### Step 1: Create a Chatwoot Account (Cloud or Self-Hosted)
1. Sign up at [app.chatwoot.com](https://www.chatwoot.com/) (or deploy your own self-hosted Chatwoot instance).
2. Create an Account for **SmartSociety / Oakridge Residences**.
3. Note your **Chatwoot Base URL** (e.g., `https://app.chatwoot.com` or `https://support.yourdomain.com`) and **Account ID** (visible in the URL: `.../app/accounts/<ACCOUNT_ID>/...`).

### Step 2: Create the Website Live Chat Inbox
1. In Chatwoot, go to **Settings → Inboxes → Add Inbox → Website**.
2. Configure:
   - **Website Name**: `SmartSociety Support`
   - **Website Domain**: Your deployed frontend domain (e.g., `smartsociety.vercel.app` or Cloud Run URL).
   - **Widget Color**: `#1B4332` (Forest Green) or `#0F1E36` (Deep Navy) to match SmartSociety's palette.
   - **Welcome Heading / Tagline**: `Welcome to SmartSociety Support` / `Ask about services, facilities, bookings, or complaints.`
3. Assign your human support agents to this inbox.
4. Copy the **Website Token** from the generated embed script → save as `CHATWOOT_WEBSITE_TOKEN`.
5. Note the **Inbox ID** (visible in the URL: `.../inboxes/<INBOX_ID>`) → save as `CHATWOOT_INBOX_ID`.
6. *(Optional HMAC Identity Security)*: Under **Inbox Settings → Configuration**, copy the **Identity Validation Secret** → save as `CHATWOOT_IDENTITY_SECRET`.

### Step 3: Create an Agent Bot (for AI + Handoff Behavior)
Using a Chatwoot **Agent Bot** ensures new conversations start in `pending` (handled by Gemini AI) and only move to `open` (human agent queue) when handoff is triggered:
1. Obtain a Super Admin / Platform API token or create an **Agent Bot** in Chatwoot (**Profile Settings → Access Token**, or Super Admin Console → **Agent Bots → New Agent Bot**):
   - **Name**: `SmartSociety AI Support`
   - **Outgoing URL**: `https://<YOUR-DEPLOYED-BACKEND-DOMAIN>/api/chatwoot/webhook`
2. Assign this Agent Bot to both your **Website Inbox** and **WhatsApp Inbox** (**Settings → Inboxes → [Inbox] → Bot Configuration**).
3. Copy the Agent Bot's **Access Token** → save as `CHATWOOT_AGENT_BOT_TOKEN`.
   - *(Note: If you use Chatwoot Cloud without Super Admin access to Agent Bots, create a dedicated support bot user or **Settings → Integrations → Webhooks**, subscribe to `message_created`, `message_updated`, `conversation_status_changed`, and `conversation_updated`, and use the account API access token as `CHATWOOT_AGENT_BOT_TOKEN`.)*

### Step 4: Configure Webhook Secret & Events
1. In **Chatwoot Webhook / Agent Bot** configuration, set:
   - **Webhook URL**: `https://<YOUR-DEPLOYED-BACKEND-DOMAIN>/api/chatwoot/webhook`
   - **Events**:
     - `message_created`
     - `message_updated`
     - `conversation_status_changed`
     - `conversation_updated`
2. Set or copy your **Webhook Signing Secret** → save as `CHATWOOT_WEBHOOK_SECRET`.
   - SmartSociety verifies `X-Chatwoot-Signature` (HMAC-SHA256 over `${X-Chatwoot-Timestamp}.${rawBody}` or raw body) or `X-Webhook-Secret`.
   - **Important**: If `CHATWOOT_WEBHOOK_SECRET` is empty on the server, the webhook rejects all requests (`401`) and never sends automated replies.

### Step 5: Create a Support Team for Human Handoff (Optional, Recommended)
1. Go to **Settings → Teams → Create New Team** (e.g., `Society Helpdesk`).
2. Add your human support agents to the team.
3. Note the **Team ID** from the URL (`.../teams/<TEAM_ID>`) → save as `CHATWOOT_SUPPORT_TEAM_ID`.

---

## 3. WhatsApp Business Cloud API Integration (via Meta + Chatwoot)

Connect SmartSociety's official WhatsApp Business phone number so WhatsApp users hit the exact same Gemini AI & human handoff workflow:

### Step 1: Create a Meta Business App
1. Open [developers.facebook.com](https://developers.facebook.com/) and log in with your Meta Business account.
2. Click **Create App → Other → Business**.
3. On the App Dashboard, add the **WhatsApp** product.

### Step 2: Register Official Phone Number & System User Token
1. In **Meta Business Suite → Business Settings → Users → System Users**, create an Admin System User and generate a **Permanent Access Token** with permissions:
   - `whatsapp_business_management`
   - `whatsapp_business_messaging`
2. Under **WhatsApp → API Setup**, add and verify SmartSociety's official phone number (cannot already be active on standard WhatsApp personal/business mobile app).
3. Record:
   - **Phone Number ID**
   - **WhatsApp Business Account ID (WABA ID)**
   - **Permanent Access Token**

### Step 3: Link WhatsApp Cloud API inside Chatwoot
1. In Chatwoot, go to **Settings → Inboxes → Add Inbox → WhatsApp**.
2. Choose **WhatsApp Cloud** as the API provider.
3. Enter:
   - **Inbox Name**: `SmartSociety WhatsApp`
   - **Phone Number**: Official SmartSociety WhatsApp number (with country code, e.g., `+92...`)
   - **Phone Number ID**
   - **Business Account ID**
   - **API Key**: Permanent Meta System User Token
4. Chatwoot will display a **Webhook Callback URL** and **Verify Token**.
5. Copy those back into **Meta Developer Portal → WhatsApp → Configuration → Webhook → Edit**, paste the Chatwoot Callback URL + Verify Token, click **Verify and Save**, and subscribe to the **`messages`** webhook field.
6. In Chatwoot, assign the same **SmartSociety AI Support** Agent Bot (from Section 2, Step 3) to this WhatsApp Inbox.
7. Copy the WhatsApp Inbox ID → save as `CHATWOOT_WHATSAPP_INBOX_ID`.

### WhatsApp Operational Limitations Handled Automatically
- **24-Hour Customer Service Window**: Meta only allows free-form replies within 24 hours of a customer's last inbound message. SmartSociety records `lastInboundAt` in MongoDB and verifies the 24h window before sending replies.
- **Formatting & Length Limits**: `formatReplyForChannel` strips HTML/markdown links and caps replies cleanly for WhatsApp.
- **Delivery Receipts**: `message_updated` events (`sent`, `delivered`, `read`, `failed`) are logged without triggering loops or replies.

---

## 4. Environment Variables Reference

Add these variables to your backend environment (Render, Railway, Cloud Run, or local `.env` — **never** commit `.env` to GitHub):

```env
# Required existing SmartSociety secrets
GEMINI_API_KEY=your_gemini_api_key
MONGODB_URI=your_mongodb_atlas_connection_string
JWT_SECRET=your_long_random_jwt_secret

# Chatwoot Website Widget & Backend Integration
CHATWOOT_BASE_URL=https://app.chatwoot.com
CHATWOOT_ACCOUNT_ID=12345
CHATWOOT_WEBSITE_TOKEN=your_public_website_inbox_token
CHATWOOT_AGENT_BOT_TOKEN=your_secret_agent_bot_or_api_token
CHATWOOT_WEBHOOK_SECRET=your_random_webhook_signing_secret
CHATWOOT_INBOX_ID=1
CHATWOOT_WHATSAPP_INBOX_ID=2
CHATWOOT_SUPPORT_TEAM_ID=1
CHATWOOT_IDENTITY_SECRET=optional_website_inbox_hmac_secret
```

- **Split Frontend Deployment (Vercel / Netlify + Render / Railway)**:
  - Put all `CHATWOOT_*`, `GEMINI_API_KEY`, and `MONGODB_URI` variables on the **Backend** (Render / Railway).
  - On the **Frontend** (Vercel / Netlify, both Production and Preview), only set `VITE_API_URL=https://your-backend.onrender.com`. The frontend automatically fetches non-secret widget configuration from `${VITE_API_URL}/api/chatwoot/widget-config`.

---

## 5. Human Handoff & Operations Playbook

| Scenario | What Happens Automatically |
| :--- | :--- |
| Customer asks general society/service/facility question | Gemini AI responds publicly (`private: false`) using authorized catalog & directory info. |
| Customer asks for a human (*"connect me to an agent"*) | AI sends a transfer confirmation, pauses AI (`handoffActive: true`), sets Chatwoot status to `open`, and assigns `CHATWOOT_SUPPORT_TEAM_ID`. |
| Customer reports fire, sparks, gas leak, or break-in | Deterministic emergency override warns the customer immediately and transfers to human support (`open`). |
| Human agent replies in Chatwoot or assigns conversation | Webhook detects `sender.type === "user"` outgoing reply / assignee and pauses AI immediately to prevent conflicting messages. |
| Human agent clicks **Resolve** in Chatwoot | `conversation_status_changed` (`resolved`) clears `handoffActive: false` so AI resumes for future inquiries. |
