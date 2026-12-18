import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Headphones, MessageSquare, RotateCcw, Send, UserCheck, X } from 'lucide-react';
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
  isError?: boolean;
  retryText?: string;
  offerHumanSupport?: boolean;
}

interface HistoryResponse {
  success: boolean;
  data?: {
    messages?: Array<{ id: string; role: 'user' | 'assistant'; text: string }>;
    handoffActive?: boolean;
  };
}

const DEFAULT_WELCOME_MESSAGE: SupportMessage = {
  id: 'welcome',
  role: 'assistant',
  text: 'Welcome to SmartSociety AI Support. Ask about community services, vendor availability, doctors, tutors, gyms, bookings, or complaints. Need a person? Click "Talk to Human Support" anytime.',
};

const RESIDENT_STARTER_PROMPTS = [
  'What plumbing or AC services are available?',
  'Show doctor clinic and gym timings',
  'How do I submit a complaint?',
  'How do I manage email notifications?',
];

const VENDOR_STARTER_PROMPTS = [
  'How do I accept and complete a booking?',
  'Where do I update my availability schedule?',
  'How do I adjust my service pricing?',
  'How do I manage email notifications?',
];

const GUEST_STARTER_PROMPTS = [
  'What plumbing or AC services are available?',
  'Show doctor clinic and gym timings',
  'How do I submit a complaint?',
  'How do vendors manage bookings?',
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
      toggle?: (state?: 'open' | 'close') => void;
      isOpen?: boolean;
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
  const previousHistoryUserRef = useRef<string | undefined>(undefined);
  const configRef = useRef<ChatwootWidgetConfig | null>(null);
  const humanChatOpenRef = useRef(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const [chatwootEnabled, setChatwootEnabled] = useState(false);
  const [chatwootReady, setChatwootReady] = useState(false);
  const [humanChatOpen, setHumanChatOpen] = useState(false);
  const [humanNotice, setHumanNotice] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [handoffPaused, setHandoffPaused] = useState(false);
  const [messages, setMessages] = useState<SupportMessage[]>([DEFAULT_WELCOME_MESSAGE]);

  const isAdminRoute = location.pathname.startsWith('/admin');

  useEffect(() => {
    humanChatOpenRef.current = humanChatOpen;
  }, [humanChatOpen]);

  // Load/reset persisted MongoDB chat history for authenticated residents & vendors
  useEffect(() => {
    const currentUserKey = user?._id || '';
    if (previousHistoryUserRef.current === currentUserKey) {
      return;
    }
    previousHistoryUserRef.current = currentUserKey;
    setHumanNotice('');

    if (!user?._id) {
      setHandoffPaused(false);
      setMessages([DEFAULT_WELCOME_MESSAGE]);
      return;
    }

    let cancelled = false;
    const loadHistory = async () => {
      try {
        const res = await api.get<HistoryResponse>('/chatwoot/assistant/history');
        if (cancelled) return;
        const saved = res.data?.data?.messages || [];
        if (saved.length > 0) {
          setMessages([DEFAULT_WELCOME_MESSAGE, ...saved]);
          setHandoffPaused(Boolean(res.data?.data?.handoffActive));
        } else {
          setMessages([DEFAULT_WELCOME_MESSAGE]);
          setHandoffPaused(false);
        }
      } catch {
        if (!cancelled) {
          setMessages([DEFAULT_WELCOME_MESSAGE]);
          setHandoffPaused(false);
        }
      }
    };

    void loadHistory();
    return () => {
      cancelled = true;
    };
  }, [user?._id]);

  // Initialize Chatwoot Web SDK silently in the background for human-support handoff only
  useEffect(() => {
    let cancelled = false;

    const syncUserIdentity = (cfg: ChatwootWidgetConfig) => {
      const chatwoot = window.$chatwoot;
      if (!chatwoot) return;

      // Keep Chatwoot's bubble hidden unless the user actively opened human support
      if (!isAdminRoute && humanChatOpenRef.current) {
        chatwoot.toggleBubbleVisibility('show');
      } else {
        chatwoot.toggleBubbleVisibility('hide');
      }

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
      if (cancelled) return;
      setChatwootReady(true);
      if (configRef.current) {
        syncUserIdentity(configRef.current);
      }
    };

    const handleClosed = () => {
      if (cancelled) return;
      setHumanChatOpen(false);
      window.$chatwoot?.toggleBubbleVisibility('hide');
    };

    window.addEventListener('chatwoot:ready', handleReady);
    window.addEventListener('chatwoot:closed', handleClosed);

    const initChatwoot = async () => {
      try {
        const res = await api.get<{ success: boolean; data: ChatwootWidgetConfig }>(
          '/chatwoot/widget-config'
        );
        if (cancelled) return;
        const cfg = res.data?.data;
        if (!cfg?.enabled || !cfg.websiteToken || !isValidHttpOrigin(cfg.baseUrl)) {
          setChatwootEnabled(false);
          setChatwootReady(false);
          return;
        }

        configRef.current = cfg;
        setChatwootEnabled(true);

        if (!sdkLoadedRef.current) {
          window.chatwootSettings = {
            hideMessageBubble: true,
            position: 'right',
            locale: 'en',
            type: 'standard',
            showPopoutButton: true,
            launcherTitle: 'SmartSociety Human Support',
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
            script.onerror = () => {
              if (!cancelled) {
                setChatwootEnabled(false);
                setChatwootReady(false);
              }
            };
            document.body.appendChild(script);
          }
          sdkLoadedRef.current = true;
        } else if (window.$chatwoot) {
          setChatwootReady(true);
          syncUserIdentity(cfg);
        }
      } catch {
        if (!cancelled) {
          setChatwootEnabled(false);
          setChatwootReady(false);
        }
      }
    };

    void initChatwoot();

    return () => {
      cancelled = true;
      window.removeEventListener('chatwoot:ready', handleReady);
      window.removeEventListener('chatwoot:closed', handleClosed);
    };
  }, [user?._id, user?.fullName, user?.email, user?.phone, user?.role, society?.name, isAdminRoute]);

  useEffect(() => {
    if (isAdminRoute && humanChatOpen) {
      setHumanChatOpen(false);
      window.$chatwoot?.toggle?.('close');
      window.$chatwoot?.toggleBubbleVisibility('hide');
    }
  }, [isAdminRoute, humanChatOpen]);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen, sending]);

  const handleResetChat = () => {
    setHandoffPaused(false);
    setHumanNotice('');
    setInput('');
    setMessages([
      {
        id: `welcome-${Date.now()}`,
        role: 'assistant',
        text: 'Started a fresh conversation. How can SmartSociety AI Support help you today?',
      },
    ]);
    if (user?._id) {
      void api.delete('/chatwoot/assistant/history').catch(() => {});
    }
  };

  const handleOpenHumanSupport = () => {
    const chatwoot = window.$chatwoot;
    if (chatwoot && typeof chatwoot.toggle === 'function') {
      setHumanNotice('');
      setIsOpen(false);
      setHumanChatOpen(true);
      chatwoot.toggleBubbleVisibility('show');
      chatwoot.toggle('open');
      return;
    }

    if (chatwootEnabled && !chatwootReady) {
      setHumanNotice('Live human support chat is still connecting. Please try again in a few seconds.');
    } else {
      setHumanNotice(
        user?.role === 'resident'
          ? 'Live human chat is currently unavailable. Please submit a complaint in the Resident Portal and our management team will respond.'
          : 'Live human chat is currently unavailable. Please try again shortly or sign in to the portal for support.'
      );
    }
  };

  const sendMessage = async (textToSend: string, options?: { isRetry?: boolean; errorMsgId?: string }) => {
    const trimmed = textToSend.trim();
    if (!trimmed || sending) return;

    setHumanNotice('');
    const isRetry = Boolean(options?.isRetry);

    let historyBase = messages;
    if (isRetry && options?.errorMsgId) {
      historyBase = messages.filter((m) => m.id !== options.errorMsgId);
      setMessages(historyBase);
    } else {
      const userMsg: SupportMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        text: trimmed,
      };
      historyBase = messages;
      setMessages((prev) => [...prev, userMsg]);
      setInput('');
    }

    if (handoffPaused && !isRetry) {
      setMessages((prev) => [
        ...prev,
        {
          id: `h-${Date.now()}`,
          role: 'assistant',
          text: 'For direct assistance from our team, click "Talk to Human Support" above. You can also click "Resume AI" to start a new AI question.',
          offerHumanSupport: true,
        },
      ]);
      return;
    }

    setSending(true);
    try {
      const historyPayload = historyBase
        .filter((m) => m.id !== 'welcome' && !m.id.startsWith('welcome-') && !m.isError)
        .slice(-8)
        .map((m) => ({ role: m.role, text: m.text }));

      const res = await api.post<{
        success: boolean;
        data: {
          reply: string;
          needsHumanHandoff?: boolean;
          offerHumanSupport?: boolean;
        };
      }>('/chatwoot/assistant', {
        message: trimmed,
        history: historyPayload,
      });

      const replyText =
        res.data?.data?.reply ||
        'Thank you for reaching out. Click "Talk to Human Support" to chat with our team.';
      const needsHandoff = Boolean(
        res.data?.data?.needsHumanHandoff || res.data?.data?.offerHumanSupport
      );

      if (needsHandoff) {
        setHandoffPaused(true);
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: replyText,
          offerHumanSupport: needsHandoff,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          text: getApiErrorMessage(
            err,
            'Unable to reach SmartSociety AI right now. You can retry or talk to human support.'
          ),
          isError: true,
          retryText: trimmed,
          offerHumanSupport: true,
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

  if (isAdminRoute) {
    return null;
  }

  const starterPrompts =
    user?.role === 'vendor'
      ? VENDOR_STARTER_PROMPTS
      : user?.role === 'resident'
      ? RESIDENT_STARTER_PROMPTS
      : GUEST_STARTER_PROMPTS;

  return (
    <div className="fixed bottom-4 right-4 sm:bottom-5 sm:right-5 z-50 flex flex-col items-end">
      {isOpen && (
        <section
          aria-label="SmartSociety Support Chat"
          className="mb-3 w-[calc(100vw-2rem)] sm:w-[390px] h-[540px] max-h-[calc(100vh-7rem)] rounded-2xl border border-[#E6E4DD] bg-white shadow-2xl flex flex-col overflow-hidden"
        >
          <header className="bg-gradient-to-r from-[#0F1E36] to-[#1B4332] px-4 py-3 text-white flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 border border-[#8FB89D]/35 text-[#DCE8E0]">
                <MessageSquare className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-bold tracking-tight truncate">
                  SmartSociety AI Support
                </h2>
                <p className="text-[11px] text-[#DCE8E0]/85 truncate">
                  {user
                    ? `${user.fullName} · ${user.role}`
                    : society?.name || 'Oakridge Residences'}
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

          {/* Always-visible Human Support escalation bar */}
          <div className="bg-[#F2F5F3] border-b border-[#DCE8E0] px-3.5 py-2 flex items-center justify-between gap-2 shrink-0">
            <span className="text-[11px] text-slate-600">
              Prefer a live team member?
            </span>
            <button
              type="button"
              onClick={handleOpenHumanSupport}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B4332] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#143326] transition-colors shrink-0"
            >
              <Headphones className="w-3.5 h-3.5" aria-hidden="true" />
              Talk to Human Support
            </button>
          </div>

          {humanNotice && (
            <div className="bg-amber-50 border-b border-amber-200 px-3.5 py-2 text-xs text-amber-900 shrink-0">
              {humanNotice}
            </div>
          )}

          {handoffPaused && (
            <div className="bg-[#EBF2ED] border-b border-[#B9D3C2] px-3.5 py-2 flex items-center justify-between gap-2 text-xs text-[#1B4332] shrink-0">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <UserCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                Human support recommended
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
                className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
                    msg.role === 'user'
                      ? 'bg-[#1B4332] text-white rounded-br-sm shadow-xs'
                      : msg.isError
                      ? 'bg-red-50 text-red-900 border border-red-200 rounded-bl-sm shadow-xs'
                      : 'bg-white text-[#0F1E36] border border-[#E6E4DD] rounded-bl-sm shadow-xs'
                  }`}
                >
                  {msg.text}

                  {(msg.isError || msg.offerHumanSupport) && (
                    <div className="mt-2.5 pt-2 border-t border-black/10 flex flex-wrap gap-2">
                      {msg.isError && msg.retryText && (
                        <button
                          type="button"
                          onClick={() =>
                            void sendMessage(msg.retryText!, {
                              isRetry: true,
                              errorMsgId: msg.id,
                            })
                          }
                          disabled={sending}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-300 bg-white px-2.5 py-1 text-xs font-semibold text-red-800 hover:bg-red-100 transition-colors disabled:opacity-50"
                        >
                          <RotateCcw className="w-3 h-3" aria-hidden="true" />
                          Retry
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleOpenHumanSupport}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#1B4332] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#143326] transition-colors"
                      >
                        <Headphones className="w-3 h-3" aria-hidden="true" />
                        Talk to Human Support
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}

            {messages.length <= 1 && !sending && (
              <div className="pt-1 flex flex-wrap gap-1.5">
                {starterPrompts.map((prompt) => (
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

      {!humanChatOpen && (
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
      )}
    </div>
  );
}
