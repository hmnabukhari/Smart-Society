import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';

interface ChatwootWidgetConfig {
  enabled: boolean;
  baseUrl: string;
  websiteToken: string;
  identifierHash?: string;
}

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
          return;
        }
        configRef.current = cfg;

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
        // Non-blocking: website remains fully operational if Chatwoot widget is not yet configured
      }
    };

    void initWidget();

    return () => {
      cancelled = true;
      window.removeEventListener('chatwoot:ready', handleReady);
    };
  }, [user?._id, user?.fullName, user?.email, user?.phone, user?.role, society?.name, isAdminRoute]);

  return null;
}
