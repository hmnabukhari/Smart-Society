import crypto from 'crypto';
import {
  formatReplyForChannel,
  isWithinWhatsApp24hWindow,
  parseAllowedInboxIds,
  sanitizeSafeBaseUrl,
  type ChatwootChannelType,
} from './chatwootHelpers';

export interface ChatwootConfig {
  baseUrl: string;
  accountId: number;
  websiteToken: string;
  agentBotToken: string;
  webhookSecret: string;
  allowedInboxIds: number[];
  supportTeamId: number | null;
  identitySecret: string;
}

export function getChatwootConfig(): ChatwootConfig {
  const baseUrl = sanitizeSafeBaseUrl(process.env.CHATWOOT_BASE_URL);
  const accountIdRaw = Number(process.env.CHATWOOT_ACCOUNT_ID || 0);
  const accountId = Number.isInteger(accountIdRaw) && accountIdRaw > 0 ? accountIdRaw : 0;
  const websiteToken = (process.env.CHATWOOT_WEBSITE_TOKEN || '').trim();
  const agentBotToken = (process.env.CHATWOOT_AGENT_BOT_TOKEN || '').trim();
  const webhookSecret = (process.env.CHATWOOT_WEBHOOK_SECRET || '').trim();
  const allowedInboxIds = parseAllowedInboxIds(
    process.env.CHATWOOT_INBOX_ID,
    process.env.CHATWOOT_WHATSAPP_INBOX_ID
  );
  const teamRaw = Number(process.env.CHATWOOT_SUPPORT_TEAM_ID || 0);
  const supportTeamId = Number.isInteger(teamRaw) && teamRaw > 0 ? teamRaw : null;
  const identitySecret = (process.env.CHATWOOT_IDENTITY_SECRET || '').trim();

  return {
    baseUrl,
    accountId,
    websiteToken,
    agentBotToken,
    webhookSecret,
    allowedInboxIds,
    supportTeamId,
    identitySecret,
  };
}

export function getChatwootPublicWidgetConfig(userId?: string): {
  enabled: boolean;
  baseUrl: string;
  websiteToken: string;
  identifierHash?: string;
} {
  const cfg = getChatwootConfig();
  if (!cfg.baseUrl || !cfg.websiteToken) {
    return {
      enabled: false,
      baseUrl: '',
      websiteToken: '',
    };
  }

  let identifierHash: string | undefined;
  if (userId && cfg.identitySecret) {
    identifierHash = crypto
      .createHmac('sha256', cfg.identitySecret)
      .update(userId)
      .digest('hex');
  }

  return {
    enabled: true,
    baseUrl: cfg.baseUrl,
    websiteToken: cfg.websiteToken,
    ...(identifierHash ? { identifierHash } : {}),
  };
}

async function chatwootApiRequest<T>(params: {
  path: string;
  method: 'POST' | 'PATCH' | 'GET';
  body?: Record<string, unknown>;
  timeoutMs?: number;
}): Promise<{ ok: boolean; status: number; data?: T; error?: string }> {
  const cfg = getChatwootConfig();
  if (!cfg.baseUrl || !cfg.agentBotToken) {
    return {
      ok: false,
      status: 503,
      error: 'Chatwoot API base URL or bot token is not configured.',
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), params.timeoutMs ?? 8000);

  try {
    const response = await fetch(`${cfg.baseUrl}${params.path}`, {
      method: params.method,
      headers: {
        'Content-Type': 'application/json',
        api_access_token: cfg.agentBotToken,
      },
      body: params.body ? JSON.stringify(params.body) : undefined,
      signal: controller.signal,
    });

    const text = await response.text();
    let parsed: T | undefined;
    try {
      parsed = text ? (JSON.parse(text) as T) : undefined;
    } catch {
      parsed = undefined;
    }

    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        data: parsed,
        error: `Chatwoot API returned HTTP ${response.status}`,
      };
    }

    return { ok: true, status: response.status, data: parsed };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Chatwoot request failed';
    return { ok: false, status: 502, error: message };
  } finally {
    clearTimeout(timer);
  }
}

export async function sendChatwootPublicMessage(params: {
  accountId: number;
  conversationId: number;
  content: string;
  channel: ChatwootChannelType;
  lastInboundAt?: Date;
}): Promise<{ ok: boolean; messageId?: number; error?: string }> {
  if (
    params.channel === 'whatsapp' &&
    params.lastInboundAt &&
    !isWithinWhatsApp24hWindow(params.lastInboundAt)
  ) {
    return {
      ok: false,
      error: 'Outside WhatsApp 24-hour free-form customer service window.',
    };
  }

  const formattedContent = formatReplyForChannel(params.content, params.channel);
  const res = await chatwootApiRequest<{ id?: number }>({
    path: `/api/v1/accounts/${params.accountId}/conversations/${params.conversationId}/messages`,
    method: 'POST',
    body: {
      content: formattedContent,
      message_type: 'outgoing',
      private: false,
    },
  });

  if (!res.ok) {
    return { ok: false, error: res.error };
  }

  return { ok: true, messageId: res.data?.id };
}

export async function triggerChatwootHumanHandoff(params: {
  accountId: number;
  conversationId: number;
  teamId?: number | null;
}): Promise<{ ok: boolean; error?: string }> {
  const statusRes = await chatwootApiRequest({
    path: `/api/v1/accounts/${params.accountId}/conversations/${params.conversationId}/toggle_status`,
    method: 'POST',
    body: { status: 'open' },
  });

  if (params.teamId) {
    const teamRes = await chatwootApiRequest({
      path: `/api/v1/accounts/${params.accountId}/conversations/${params.conversationId}/assignments`,
      method: 'POST',
      body: { team_id: params.teamId },
    });
    if (!teamRes.ok) {
      console.warn(
        `Chatwoot team assignment skipped for conversation ${params.conversationId}: ${teamRes.error}`
      );
    }
  }

  if (!statusRes.ok) {
    return { ok: false, error: statusRes.error };
  }
  return { ok: true };
}
