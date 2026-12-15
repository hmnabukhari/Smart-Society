import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { MessageSquare, RotateCcw, Send, UserCheck, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { api, getApiErrorMessage } from '../../services/api';

interface ChatwootWidgetConfig {
  enabled: boolean;
  baseUrl: string;
  websiteToken: string;
  identifierHash?: string;
}

interface SupportMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

const STARTER_PROMPTS = [
  'What plumbing or AC services are available?',
  'Show doctor clinic and gym timings',
  'How do I submit a complaint?',
  'Talk to a human representative',
];

declare global {
  interface Window {
    chatwootSettings?: {
      hideMessageBubble?: boolean;
      position?: 'left' | 'right';
      locale?: string;
      type?: 'standard' | 'expanded_bubble';
      showPopoutButton?: boolean;
      launcherTitle?: string;
      darkMode?: 'light' | 'auto';
    };
    chatwootSDK?: {
      run: (opts: { websiteToken: string; baseUrl: string }) => void;
    };
    $chatwoot?: {
      setUser: (
        identifier: string,
        user: {
          name?: string;
          email?: string;
          phone_number?: string;
          identifier_hash?: string;
        }
      ) => void;
      setCustomAttributes: (attrs: Record<string, string>) => void;
      toggleBubbleVisibility: (visibility: 'show' | 'hide') => void;
      reset: () => void;
    };
  }
}

function isValidHttpOrigin(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function ChatwootWidget() {
  const { user, society } = useAuth();
  const location = useLocation();
  const sdkLoadedRef = useRef(false);
  const previousUserIdRef = useRef<string | null>(null);
  const configRef = useRef<ChatwootWidgetConfig | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const [useExternalChatwoot, setUseExternalChatwoot] = useState(false);
  const [configResolved, setConfigResolved] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [handoffPaused, setHandoffPaused] = useState(false);
  const [messages, setMessages] = useState<SupportMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Welcome to SmartSociety Support. Ask about community services, vendor availability, doctors, tutors, gyms, bookings, or complaints.',
    },
  ]);

  const isAdminRoute = location.pathname.startsWith('/admin');

  useEffect(() => {
    let cancelled = false;

    const syncUserIdentity = (cfg: ChatwootWidgetConfig) => {
      const chatwoot = window.$chatwoot;
      if (!chatwoot) return;

      chatwoot.toggleBubbleVisibility(isAdminRoute ? 'hide' : 'show');

      if (user?._id) {
        chatwoot.setUser(user._id, {
          name: user.fullName,
          email: user.email,
          phone_number: user.phone,
          ...(cfg.identifierHash ? { identifier_hash: cfg.identifierHash } : {}),
        });
        chatwoot.setCustomAttributes({
          portal_role: user.role,
          society_name: society?.name || 'SmartSociety',
          channel_source: 'website_portal',
        });
        previousUserIdRef.current = user._id;
      } else if (previousUserIdRef.current) {
        chatwoot.reset();
        previousUserIdRef.current = null;
      }
    };

    const handleReady = () => {
      if (configRef.current) {
        syncUserIdentity(configRef.current);
      }
    };

    window.addEventListener('chatwoot:ready', handleReady);

    const initWidget = async () => {
      try {
        const res = await api.get<{ success: boolean; data: ChatwootWidgetConfig }>(
          '/chatwoot/widget-config'
        );
        if (cancelled) return;
        const cfg = res.data?.data;
        if (!cfg?.enabled || !cfg.websiteToken || !isValidHttpOrigin(cfg.baseUrl)) {
          setUseExternalChatwoot(false);
          setConfigResolved(true);
          const nextUserId = user?._id || null;
          if (previousUserIdRef.current !== nextUserId) {
            previousUserIdRef.current = nextUserId;
            setHandoffPaused(false);
            setIsOpen(false);
            setMessages([
              {
                id: 'welcome',
                role: 'assistant',
                text: 'Welcome to SmartSociety Support. Ask about community services, vendor availability, doctors, tutors, gyms, bookings, or complaints.',
              },
            ]);
          }
          return;
        }

        configRef.current = cfg;
        setUseExternalChatwoot(true);
        setConfigResolved(true);

        if (!sdkLoadedRef.current) {
          window.chatwootSettings = {
            hideMessageBubble: isAdminRoute,
            position: 'right',
            locale: 'en',
            type: 'standard',
            showPopoutButton: true,
            launcherTitle: 'SmartSociety Support',
            darkMode: 'light',
          };

          const existingScript = document.getElementById('smart-society-chatwoot-sdk');
          if (!existingScript) {
            const script = document.createElement('script');
            script.id = 'smart-society-chatwoot-sdk';
            script.src = `${cfg.baseUrl}/packs/js/sdk.js`;
            script.async = true;
            script.defer = true;
            script.onload = () => {
              if (!cancelled && window.chatwootSDK) {
                window.chatwootSDK.run({
                  websiteToken: cfg.websiteToken,
                  baseUrl: cfg.baseUrl,
                });
              }
            };
            document.body.appendChild(script);
          }
          sdkLoadedRef.current = true;
        } else {
          syncUserIdentity(cfg);
        }
      } catch {
        if (!cancelled) {
          setUseExternalChatwoot(false);
          setConfigResolved(true);
        }
      }
    };

    void initWidget();

    return () => {
      cancelled = true;
      window.removeEventListener('chatwoot:ready', handleReady);
    };
  }, [user?._id, user?.fullName, user?.email, user?.phone, user?.role, society?.name, isAdminRoute]);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen, sending]);

  const handleResetChat = () => {
    setHandoffPaused(false);
    setInput('');
    setMessages([
      {
        id: `welcome-${Date.now()}`,
        role: 'assistant',
        text: 'Started a fresh conversation. How can SmartSociety Support help you today?',
      },
    ]);
  };

  const sendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || sending) return;

    const userMsg: SupportMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput('');

    if (handoffPaused) {
      setMessages((prev) => [
        ...prev,
        {
          id: `h-${Date.now()}`,
          role: 'assistant',
          text: 'Your conversation has already been transferred to a SmartSociety support representative. Start a new conversation above if you would like AI assistance on a new topic.',
        },
      ]);
      return;
    }

    setSending(true);
    try {
      const historyPayload = messages
        .filter((m) => m.id !== 'welcome')
        .slice(-8)
        .map((m) => ({ role: m.role, text: m.text }));

      const res = await api.post<{
        success: boolean;
        data: {
          reply: string;
          needsHumanHandoff?: boolean;
        };
      }>('/chatwoot/assistant', {
        message: trimmed,
        history: historyPayload,
      });

      const replyText =
        res.data?.data?.reply ||
        'Thank you for reaching out. Let me connect you with our society support team.';
      const needsHandoff = Boolean(res.data?.data?.needsHumanHandoff);

      if (needsHandoff) {
        setHandoffPaused(true);
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: replyText,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          text: getApiErrorMessage(err, 'Unable to reach SmartSociety Support right now.'),
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  // When external Chatwoot Web SDK is active, Chatwoot renders its own launcher & window
  if (!configResolved || useExternalChatwoot || isAdminRoute) {
    return null;
  }

  return (
    <div className="fixed bottom-4 right-4 sm:bottom-5 sm:right-5 z-50 flex flex-col items-end">
      {isOpen && (
        <section
          aria-label="SmartSociety Support Chat"
          className="mb-3 w-[calc(100vw-2rem)] sm:w-[380px] h-[520px] max-h-[calc(100vh-7rem)] rounded-2xl border border-[#E6E4DD] bg-white shadow-2xl flex flex-col overflow-hidden"
        >
          <header className="bg-gradient-to-r from-[#0F1E36] to-[#1B4332] px-4 py-3.5 text-white flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 border border-[#8FB89D]/35 text-[#DCE8E0]">
                <MessageSquare className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-bold tracking-tight truncate">
                  SmartSociety Support
                </h2>
                <p className="text-[11px] text-[#DCE8E0]/85 truncate">
                  {user ? `${user.fullName} · ${user.role}` : society?.name || 'Oakridge Residences'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleResetChat}
                title="New conversation"
                aria-label="Start new conversation"
                className="rounded-lg p-1.5 text-slate-200 hover:bg-white/15 transition-colors"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close support chat"
                className="rounded-lg p-1.5 text-slate-200 hover:bg-white/15 transition-colors"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </header>

          {handoffPaused && (
            <div className="bg-[#EBF2ED] border-b border-[#B9D3C2] px-4 py-2 flex items-center justify-between gap-2 text-xs text-[#1B4332]">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <UserCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                Transferred to human support (AI paused)
              </span>
              <button
                type="button"
                onClick={handleResetChat}
                className="font-semibold underline hover:text-[#0F1E36] shrink-0"
              >
                Resume AI
              </button>
            </div>
          )}

          <div className="flex-1 overflow-y-auto bg-[#F7F6F2] p-4 space-y-3">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
                    msg.role === 'user'
                      ? 'bg-[#1B4332] text-white rounded-br-sm shadow-xs'
                      : 'bg-white text-[#0F1E36] border border-[#E6E4DD] rounded-bl-sm shadow-xs'
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            ))}

            {messages.length <= 1 && !sending && (
              <div className="pt-1 flex flex-wrap gap-1.5">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void sendMessage(prompt)}
                    className="rounded-xl border border-[#DCE8E0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1B4332] hover:bg-[#EBF2ED] transition-colors text-left"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            )}

            {sending && (
              <div className="flex justify-start">
                <div className="rounded-2xl rounded-bl-sm border border-[#E6E4DD] bg-white px-3.5 py-2.5 text-xs text-slate-500">
                  SmartSociety AI is typing...
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          <form
            onSubmit={handleSubmit}
            className="border-t border-[#E6E4DD] bg-white p-3 flex items-center gap-2 shrink-0"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about services, facilities, or support..."
              aria-label="Support message"
              maxLength={1000}
              className="flex-1 rounded-xl border border-[#D5D1C7] bg-[#F7F6F2] px-3.5 py-2 text-sm text-[#0F1E36] placeholder:text-slate-400 focus:bg-white"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              aria-label="Send support message"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1B4332] text-white hover:bg-[#143326] transition-colors disabled:opacity-50"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
            </button>
          </form>
        </section>
      )}

      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        aria-label={isOpen ? 'Close SmartSociety Support chat' : 'Open SmartSociety Support chat'}
        className="inline-flex items-center gap-2.5 rounded-full bg-gradient-to-r from-[#0F1E36] to-[#1B4332] px-4 py-3 text-sm font-semibold text-white shadow-lg hover:shadow-xl hover:brightness-110 transition-all border border-[#8FB89D]/40"
      >
        {isOpen ? (
          <X className="w-4 h-4 text-[#DCE8E0]" aria-hidden="true" />
        ) : (
          <MessageSquare className="w-4 h-4 text-[#DCE8E0]" aria-hidden="true" />
        )}
        <span>SmartSociety Support</span>
      </button>
    </div>
  );
}
