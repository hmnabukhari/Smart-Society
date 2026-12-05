import React from 'react';
import { Building2 } from 'lucide-react';

export function AuthLayout({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 items-stretch bg-slate-50">
      <div className="hidden lg:flex lg:col-span-6 relative overflow-hidden bg-slate-950">
        <img
          src="/src/assets/images/auth_community_exterior_1796143562527.jpg"
          alt="Oakridge Residences landscaped residential community courtyard"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover opacity-85"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-slate-950/20" />
        <div className="absolute inset-x-0 bottom-0 p-10 text-white">
          <div className="flex items-center gap-2.5 text-sm font-medium text-teal-300">
            <Building2 className="w-4 h-4" aria-hidden="true" />
            <span>Oakridge Residences · Centralized Community Platform</span>
          </div>
          <h2 className="mt-3 text-3xl font-bold tracking-tight leading-tight max-w-lg text-balance">
            Smarter residential services, transparent maintenance, and faster resolution.
          </h2>
          <p className="mt-3 text-sm text-slate-300 max-w-md leading-relaxed">
            Connect residents, verified service providers, and society management in one unified workspace.
          </p>
        </div>
      </div>

      <main className="lg:col-span-6 flex flex-col justify-center px-6 py-10 sm:px-12 lg:px-16 bg-white">
        <div className="w-full max-w-md mx-auto">
          <div className="flex items-center gap-2.5 mb-8">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-white">
              <Building2 className="w-5 h-5" aria-hidden="true" />
            </div>
            <span className="text-xl font-bold tracking-tight text-slate-900 font-display">
              SmartSociety
            </span>
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{title}</h1>
          <p className="mt-1.5 text-sm text-slate-600">{subtitle}</p>

          <div className="mt-7">{children}</div>
        </div>
      </main>
    </div>
  );
}
