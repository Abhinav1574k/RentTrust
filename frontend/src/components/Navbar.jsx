import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Building2,
  ClipboardCheck,
  FileText,
  Flag,
  Heart,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  ShieldCheck,
  UserCircle2,
  X,
} from 'lucide-react';
import { getDashboardPathForRole, useAuth } from '../context/AuthContext';
import { Button } from './ui/Button';

const NAV_LINKS = [
  { label: 'Home', to: '/' },
  { label: 'Explore Properties', to: '/properties' },
  { label: 'How It Works', to: '/#how-it-works' },
  { label: 'Trust & Verification', to: '/#trust-verification' },
];

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, isAuthenticated, logout } = useAuth();

  const dashboardPath = user ? getDashboardPathForRole(user.role) : '/login';
  const isReviewer = user?.role === 'reviewer' || user?.role === 'admin';

  const handleNavClick = (e, to) => {
    setMobileOpen(false);
    if (to.startsWith('/#')) {
      const id = to.slice(2);
      if (location.pathname === '/') {
        e.preventDefault();
        document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
      } else {
        e.preventDefault();
        navigate('/');
        setTimeout(() => {
          document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
        }, 80);
      }
    }
  };

  const handleLogout = async () => {
    setMobileOpen(false);
    await logout();
    navigate('/login');
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#E3E7E3] bg-[#FAF9F6]/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        {/* Brand */}
        <Link to="/" className="flex shrink-0 items-center gap-2.5 group">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#133A2E] text-white shadow-sm transition-transform duration-150 group-hover:scale-[1.03]">
            <ShieldCheck className="h-5 w-5 text-[#E6D5B4]" />
          </div>
          <div className="flex flex-col">
            <span className="font-['Plus_Jakarta_Sans'] text-lg font-bold tracking-tight text-[#133A2E] leading-none">
              RentTrust
            </span>
            <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-[#5D6965] mt-0.5">
              Direct &amp; Verified
            </span>
          </div>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden items-center gap-4 xl:flex 2xl:gap-6 shrink-0" aria-label="Main navigation">
          {NAV_LINKS.map((item) => {
            const isActive =
              item.to === '/'
                ? location.pathname === '/' && !location.hash
                : location.pathname === item.to;
            const hideAnchorAtXl =
              isAuthenticated && (item.to === '/#how-it-works' || item.to === '/#trust-verification');
            return (
              <Link
                key={item.label}
                to={item.to}
                onClick={(e) => handleNavClick(e, item.to)}
                className={`whitespace-nowrap text-xs xl:text-[13px] font-medium transition-colors duration-150 ${
                  hideAnchorAtXl ? 'hidden 2xl:inline-block' : ''
                } ${
                  isActive
                    ? 'text-[#133A2E] font-semibold'
                    : 'text-[#4A5551] hover:text-[#133A2E]'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Desktop Auth Actions */}
        <div className="hidden items-center gap-1 xl:flex 2xl:gap-2 min-w-0">
          {isAuthenticated ? (
            <>
              {isReviewer ? (
                <>
                  {user?.role === 'admin' && (
                    <Link to="/admin/dashboard">
                      <Button variant="primary" size="sm" className="!px-2.5 !py-1.5 whitespace-nowrap">
                        <LayoutDashboard className="h-4 w-4" />
                        Admin Console
                      </Button>
                    </Link>
                  )}
                  <Link to="/admin/verifications">
                    <Button variant="secondary" size="sm" className="!px-2.5 !py-1.5 whitespace-nowrap">
                      <ClipboardCheck className="h-4 w-4" />
                      Review Queue
                    </Button>
                  </Link>
                </>
              ) : (
                <>
                  {user?.role === 'owner' && (
                    <>
                      <Link to="/owner/properties">
                        <Button variant="ghost" size="sm" className="!px-2 !py-1.5 !text-xs whitespace-nowrap">
                          <Building2 className="h-3.5 w-3.5 text-[#236B62]" />
                          My Properties
                        </Button>
                      </Link>
                      <Link to="/owner/applications">
                        <Button variant="ghost" size="sm" className="!px-2 !py-1.5 !text-xs whitespace-nowrap">
                          <FileText className="h-3.5 w-3.5 text-[#236B62]" />
                          Applications
                        </Button>
                      </Link>
                      <Link to="/owner/messages">
                        <Button variant="ghost" size="sm" className="!px-2 !py-1.5 !text-xs whitespace-nowrap">
                          <MessageSquare className="h-3.5 w-3.5 text-[#236B62]" />
                          Messages
                        </Button>
                      </Link>
                    </>
                  )}
                  {user?.role === 'tenant' && (
                    <>
                      <Link to="/favorites">
                        <Button variant="ghost" size="sm" className="!px-2 !py-1.5 !text-xs whitespace-nowrap">
                          <Heart className="h-3.5 w-3.5 text-[#236B62]" />
                          Saved
                        </Button>
                      </Link>
                      <Link to="/tenant/applications">
                        <Button variant="ghost" size="sm" className="!px-2 !py-1.5 !text-xs whitespace-nowrap">
                          <FileText className="h-3.5 w-3.5 text-[#236B62]" />
                          Applications
                        </Button>
                      </Link>
                      <Link to="/tenant/messages">
                        <Button variant="ghost" size="sm" className="!px-2 !py-1.5 !text-xs whitespace-nowrap">
                          <MessageSquare className="h-3.5 w-3.5 text-[#236B62]" />
                          Messages
                        </Button>
                      </Link>
                    </>
                  )}
                  <Link to="/reports">
                    <Button variant="ghost" size="sm" className="!px-2 !py-1.5 !text-xs whitespace-nowrap">
                      <Flag className="h-3.5 w-3.5 text-[#236B62]" />
                      Reports
                    </Button>
                  </Link>
                  <Link to="/verification">
                    <Button variant="ghost" size="sm" className="!px-2 !py-1.5 !text-xs whitespace-nowrap">
                      <ShieldCheck className="h-3.5 w-3.5 text-[#236B62]" />
                      Verification
                    </Button>
                  </Link>
                  <Link to={dashboardPath}>
                    <Button variant="secondary" size="sm" className="!px-2.5 !py-1.5 !text-xs whitespace-nowrap">
                      <LayoutDashboard className="h-3.5 w-3.5" />
                      Dashboard
                    </Button>
                  </Link>
                </>
              )}
              <Link to="/profile">
                <Button variant="ghost" size="sm" className="!px-2 !py-1.5 !text-xs whitespace-nowrap">
                  <UserCircle2 className="h-3.5 w-3.5" />
                  <span className="max-w-[96px] truncate">{user.full_name}</span>
                </Button>
              </Link>
              <Button variant="ghost" size="sm" className="!px-2 !py-1.5 !text-xs whitespace-nowrap" onClick={handleLogout} aria-label="Sign out">
                <LogOut className="h-3.5 w-3.5 text-[#6B7773]" />
                Logout
              </Button>
            </>
          ) : (
            <>
              <Link to="/login">
                <Button variant="ghost" size="sm">
                  Login
                </Button>
              </Link>
              <Link to="/register">
                <Button variant="primary" size="sm">
                  Sign Up
                </Button>
              </Link>
            </>
          )}
        </div>

        {/* Mobile Menu Button */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="inline-flex items-center justify-center rounded-lg p-2 text-[#1C2421] hover:bg-[#EAECE9] xl:hidden"
          aria-label="Toggle navigation menu"
          aria-expanded={mobileOpen}
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="border-t border-[#E3E7E3] bg-[#FAF9F6] px-4 py-4 xl:hidden">
          <nav className="flex flex-col gap-2" aria-label="Mobile navigation">
            {NAV_LINKS.map((item) => (
              <Link
                key={item.label}
                to={item.to}
                onClick={(e) => handleNavClick(e, item.to)}
                className="rounded-lg px-3 py-2.5 text-sm font-medium text-[#2E3834] hover:bg-[#EEF1EE]"
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="mt-4 flex flex-col gap-2 border-t border-[#E3E7E3] pt-4">
            {isAuthenticated ? (
              <>
                {isReviewer ? (
                  <>
                    {user?.role === 'admin' && (
                      <Link to="/admin/dashboard" onClick={() => setMobileOpen(false)}>
                        <Button variant="primary" className="w-full">
                          <LayoutDashboard className="h-4 w-4" />
                          Admin Console
                        </Button>
                      </Link>
                    )}
                    <Link to="/admin/verifications" onClick={() => setMobileOpen(false)}>
                      <Button variant="secondary" className="w-full">
                        <ClipboardCheck className="h-4 w-4" />
                        Review Queue
                      </Button>
                    </Link>
                  </>
                ) : (
                  <>
                    {user?.role === 'owner' && (
                      <>
                        <Link to="/owner/properties" onClick={() => setMobileOpen(false)}>
                          <Button variant="ghost" className="w-full">
                            <Building2 className="h-4 w-4 text-[#236B62]" />
                            My Properties
                          </Button>
                        </Link>
                        <Link to="/owner/applications" onClick={() => setMobileOpen(false)}>
                          <Button variant="ghost" className="w-full">
                            <FileText className="h-4 w-4 text-[#236B62]" />
                            Received Applications
                          </Button>
                        </Link>
                        <Link to="/owner/messages" onClick={() => setMobileOpen(false)}>
                          <Button variant="ghost" className="w-full">
                            <MessageSquare className="h-4 w-4 text-[#236B62]" />
                            Messages
                          </Button>
                        </Link>
                      </>
                    )}
                    {user?.role === 'tenant' && (
                      <>
                        <Link to="/favorites" onClick={() => setMobileOpen(false)}>
                          <Button variant="ghost" className="w-full">
                            <Heart className="h-4 w-4 text-[#236B62]" />
                            Saved Properties
                          </Button>
                        </Link>
                        <Link to="/tenant/applications" onClick={() => setMobileOpen(false)}>
                          <Button variant="ghost" className="w-full">
                            <FileText className="h-4 w-4 text-[#236B62]" />
                            My Applications
                          </Button>
                        </Link>
                        <Link to="/tenant/messages" onClick={() => setMobileOpen(false)}>
                          <Button variant="ghost" className="w-full">
                            <MessageSquare className="h-4 w-4 text-[#236B62]" />
                            Messages
                          </Button>
                        </Link>
                      </>
                    )}
                    <Link to="/reports" onClick={() => setMobileOpen(false)}>
                      <Button variant="ghost" className="w-full">
                        <Flag className="h-4 w-4 text-[#236B62]" />
                        My Reports
                      </Button>
                    </Link>
                    <Link to="/verification" onClick={() => setMobileOpen(false)}>
                      <Button variant="ghost" className="w-full">
                        <ShieldCheck className="h-4 w-4 text-[#236B62]" />
                        Verification Center
                      </Button>
                    </Link>
                    <Link to={dashboardPath} onClick={() => setMobileOpen(false)}>
                      <Button variant="secondary" className="w-full">
                        <LayoutDashboard className="h-4 w-4" />
                        Dashboard ({user.role === 'owner' ? 'Owner' : 'Tenant'})
                      </Button>
                    </Link>
                  </>
                )}
                <Link to="/profile" onClick={() => setMobileOpen(false)}>
                  <Button variant="ghost" className="w-full">
                    <UserCircle2 className="h-4 w-4" />
                    Profile ({user.full_name})
                  </Button>
                </Link>
                <Button variant="primary" className="w-full" onClick={handleLogout}>
                  <LogOut className="h-4 w-4" />
                  Logout
                </Button>
              </>
            ) : (
              <>
                <Link to="/login" onClick={() => setMobileOpen(false)}>
                  <Button variant="secondary" className="w-full">
                    Login
                  </Button>
                </Link>
                <Link to="/register" onClick={() => setMobileOpen(false)}>
                  <Button variant="primary" className="w-full">
                    Sign Up
                  </Button>
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
