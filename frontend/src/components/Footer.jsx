import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail, MapPin, ShieldCheck } from 'lucide-react';
import { fetchHealthStatus } from '../services/api';

export function Footer() {
  const [apiHealth, setApiHealth] = useState({ state: 'checking', label: 'Checking API...' });

  useEffect(() => {
    const controller = new AbortController();
    fetchHealthStatus(controller.signal)
      .then((data) => {
        if (data.status === 'ok' && data.database === 'connected') {
          setApiHealth({ state: 'ok', label: 'API & Database Connected' });
        } else {
          setApiHealth({ state: 'degraded', label: 'API Online (DB Degraded)' });
        }
      })
      .catch(() => {
        setApiHealth({ state: 'offline', label: 'Backend Offline' });
      });

    return () => controller.abort();
  }, []);

  const dotColor =
    apiHealth.state === 'ok'
      ? 'bg-emerald-500'
      : apiHealth.state === 'degraded'
        ? 'bg-amber-500'
        : apiHealth.state === 'checking'
          ? 'bg-slate-400'
          : 'bg-rose-500';

  return (
    <footer className="border-t border-[#DDE2DD] bg-[#133A2E] text-[#E6ECE8]">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-4">
          {/* Brand */}
          <div className="md:col-span-2">
            <Link to="/" className="inline-flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 border border-white/15">
                <ShieldCheck className="h-5 w-5 text-[#E6D5B4]" />
              </div>
              <span className="font-['Plus_Jakarta_Sans'] text-xl font-bold tracking-tight text-white">
                RentTrust
              </span>
            </Link>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-[#C2D1CA]">
              A direct rental platform built around digital identity verification, property
              evidence transparency, and direct owner-tenant relationships—without unnecessary
              intermediary friction.
            </p>
            <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-[#D5E1DB]">
              <span className={`h-2 w-2 rounded-full ${dotColor}`} />
              <span>{apiHealth.label}</span>
            </div>
          </div>

          {/* Navigation */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#E6D5B4]">
              Platform
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-[#C2D1CA]">
              <li>
                <Link to="/" className="hover:text-white transition-colors">
                  Home
                </Link>
              </li>
              <li>
                <Link to="/properties" className="hover:text-white transition-colors">
                  Explore Properties
                </Link>
              </li>
              <li>
                <Link to="/login" className="hover:text-white transition-colors">
                  Login
                </Link>
              </li>
              <li>
                <Link to="/register" className="hover:text-white transition-colors">
                  Create Account
                </Link>
              </li>
            </ul>
          </div>

          {/* Contact & Governance */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#E6D5B4]">
              Contact &amp; Governance
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-[#C2D1CA]">
              <li className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-[#E6D5B4]" />
                <span>hello@renttrust.example</span>
              </li>
              <li className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-[#E6D5B4]" />
                <span>Bengaluru, India</span>
              </li>
              <li className="pt-1">
                <Link to="/#trust-verification" className="hover:text-white transition-colors">
                  Verification Standards
                </Link>
              </li>
              <li>
                <Link to="/#how-it-works" className="hover:text-white transition-colors">
                  Platform Trust Notice
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-4 border-t border-white/10 pt-6 text-xs text-[#A5B8B0] sm:flex-row">
          <p>&copy; {new Date().getFullYear()} RentTrust. All rights reserved.</p>
          <p>Verified Direct Rental Discovery &amp; Onboarding Platform</p>
        </div>
      </div>
    </footer>
  );
}

