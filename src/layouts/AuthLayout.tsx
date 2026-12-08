import React from 'react';
import { Building2 } from 'lucide-react';

export function AuthLayout({
  title,
  subtitle,
  heroImage = '/src/assets/images/auth_community_exterior_1796143562527.jpg',
  heroAlt = 'Oakridge Residences landscaped residential community courtyard',
  heroEyebrow = 'Private Residential Estate',
  heroHeadline = 'Elevated living, verified home care, and seamless community governance.',
  children,
}: {
  title: string;
  subtitle: string;
  heroImage?: string;
  heroAlt?: string;
  heroEyebrow?: string;
  heroHeadline?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 items-stretch app-canvas">
      <div className="hidden lg:flex lg:col-span-6 lg:sticky lg:top-0 lg:h-screen relative overflow-hidden bg-gradient-to-br from-[#091426] via-[#0F1E36] to-[#1B4332]">
        <img
          src={heroImage}
          alt={heroAlt}
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover opacity-80 scale-[1.01]"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#091426] via-[#0F1E36]/65 to-[#1B4332]/40" />
        <div className="absolute inset-0 hero-grid-pattern opacity-30" aria-hidden="true" />

        <div className="absolute inset-x-0 top-0 p-10 flex items-center justify-between">
          <div className="inline-flex items-center gap-3 text-white">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#1B4332]/85 border border-[#8FB89D]/35 text-[#DCE8E0] backdrop-blur-sm shadow-sm">
              <Building2 className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <span className="block text-base font-bold tracking-tight font-display">
                Oakridge Residences
              </span>
              <span className="block text-[11px] font-medium text-[#95B89E]">
                Estates & Smart Living
              </span>
            </div>
          </div>
          <span className="text-xs font-medium text-[#DCE8E0]/90 tracking-wide">
            Community Operations Suite
          </span>
        </div>

        <div className="absolute inset-x-0 bottom-0 p-8 xl:p-10 text-white space-y-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[#95B89E]">
              {heroEyebrow}
            </p>
            <h2 className="mt-2 text-2xl xl:text-[2rem] font-bold tracking-tight leading-[1.18] max-w-xl text-balance">
              {heroHeadline}
            </h2>
            <p className="mt-2.5 text-sm text-slate-200/90 max-w-md leading-relaxed">
              Connect residents, verified service providers, and society leadership inside one cohesive luxury portal.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-5 pt-4 border-t border-white/15">
            <div>
              <p className="text-base xl:text-lg font-bold font-mono text-white tabular-nums">6+ Trades</p>
              <p className="text-xs text-slate-300 mt-0.5">Verified on-call community pros</p>
            </div>
            <div>
              <p className="text-base xl:text-lg font-bold font-mono text-[#95B89E] tabular-nums">AI Triage</p>
              <p className="text-xs text-slate-300 mt-0.5">Instant urgency & dept routing</p>
            </div>
            <div>
              <p className="text-base xl:text-lg font-bold font-mono text-white tabular-nums">Real-Time</p>
              <p className="text-xs text-slate-300 mt-0.5">Booking & email status alerts</p>
            </div>
          </div>
        </div>
      </div>

      <main className="lg:col-span-6 flex flex-col justify-center px-5 py-10 sm:px-10 lg:px-14">
        <div className="w-full max-w-md mx-auto surface-card rounded-2xl p-7 sm:p-9">
          <div className="flex items-center gap-3 mb-7">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#1B4332] to-[#0F1E36] text-white shadow-sm">
              <Building2 className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <span className="block text-xl font-bold tracking-tight text-[#0F1E36] font-display leading-none">
                SmartSociety
              </span>
              <span className="block text-[11px] font-semibold text-[#1B4332] mt-1">
                Oakridge Residential Portal
              </span>
            </div>
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-[#0F1E36]">{title}</h1>
          <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">{subtitle}</p>

          <div className="mt-6">{children}</div>
        </div>
      </main>
    </div>
  );
}
