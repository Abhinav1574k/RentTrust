import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Building2,
  ClipboardCheck,
  Flag,
  History,
  LayoutDashboard,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { Badge } from '../ui/Badge';

const ADMIN_NAV_ITEMS = [
  { label: 'Overview', to: '/admin/dashboard', icon: LayoutDashboard },
  { label: 'Users', to: '/admin/users', icon: Users },
  { label: 'Verifications', to: '/admin/verifications', icon: ShieldCheck },
  { label: 'Property Moderation', to: '/admin/properties', icon: Building2 },
  { label: 'Reports & Disputes', to: '/admin/reports', icon: Flag },
  { label: 'Audit Logs', to: '/admin/audit-logs', icon: History },
];

export function AdminLayout({ title, subtitle, actions, children }) {
  const location = useLocation();

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Sidebar Navigation */}
        <aside className="lg:col-span-3">
          <div className="rounded-2xl border border-[#DCE2DC] bg-white p-4 shadow-sm lg:sticky lg:top-20">
            <div className="flex items-center gap-2 border-b border-[#ECEFED] pb-3 mb-3">
              <ClipboardCheck className="h-4 w-4 text-[#133A2E]" />
              <span className="font-['Plus_Jakarta_Sans'] text-xs font-bold uppercase tracking-wider text-[#133A2E]">
                Admin &amp; Trust Console
              </span>
            </div>

            <nav className="flex gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0">
              {ADMIN_NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = location.pathname === item.to;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={`inline-flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-[#133A2E] text-white'
                        : 'text-[#454E4B] hover:bg-[#FAF9F6] hover:text-[#133A2E]'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>
        </aside>

        {/* Main Content */}
        <section className="lg:col-span-9 space-y-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <Badge tone="emerald">RentTrust Trust &amp; Safety</Badge>
              <h1 className="mt-2 font-['Plus_Jakarta_Sans'] text-2xl font-bold tracking-tight text-[#1C2421] sm:text-3xl">
                {title}
              </h1>
              {subtitle && <p className="mt-1 text-sm text-[#525D59]">{subtitle}</p>}
            </div>
            {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
          </div>

          {children}
        </section>
      </div>
    </div>
  );
}

