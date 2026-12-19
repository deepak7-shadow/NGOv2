import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { ChevronDown, Heart, LayoutDashboard, LogOut, Menu, Sparkles, X } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { NotificationBell } from './NotificationBell';

export const Navbar: React.FC = () => {
  const { profile, isAuthenticated, dashboardRoute, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [coordOpen, setCoordOpen] = useState(false);
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    setMobileOpen(false);
    navigate('/');
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `relative py-1 text-sm font-medium transition ${
      isActive
        ? 'font-semibold text-[#7629D9] after:absolute after:bottom-0 after:left-0 after:h-0.5 after:w-full after:rounded-full after:bg-[#7629D9]'
        : 'text-[#4B4458] hover:text-[#7629D9]'
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-[#EBD5FF]/70 bg-white/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Brand Logo */}
        <Link to="/" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl hope-gradient-btn shadow-hope-sm">
            <Heart className="h-5 w-5 fill-white text-white" />
          </div>
          <span className="text-xl font-extrabold tracking-tight text-[#191322]">
            Hope<span className="text-[#7629D9]">Sphere</span>
          </span>
        </Link>

        {/* Desktop Navigation */}
        <nav className="hidden items-center gap-7 md:flex">
          <NavLink to="/" end className={navLinkClass}>
            Home
          </NavLink>
          <NavLink to="/ngos" className={navLinkClass}>
            Explore NGOs
          </NavLink>
          <NavLink to="/campaigns" className={navLinkClass}>
            Campaigns
          </NavLink>
          <div className="relative">
            <button
              type="button"
              onClick={() => setCoordOpen((o) => !o)}
              className="inline-flex items-center gap-1 py-1 text-sm font-medium text-[#4B4458] transition hover:text-[#7629D9]"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#7629D9]" />
              Coordination
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
            {coordOpen && (
              <div
                onMouseLeave={() => setCoordOpen(false)}
                className="absolute left-0 z-50 mt-2 w-60 rounded-2xl border border-[#EBD5FF] bg-white p-2 shadow-hope"
              >
                <p className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#9A8FB0]">
                  Community Need Coordination
                </p>
                <Link
                  to="/coordination/needs"
                  onClick={() => setCoordOpen(false)}
                  className="block rounded-xl px-3 py-2 text-xs font-semibold text-[#191322] hover:bg-[#FBF7FF] hover:text-[#7629D9]"
                >
                  Explore Community Needs
                </Link>
                {profile?.role === 'NGO' && (
                  <Link
                    to="/coordination/ngo"
                    onClick={() => setCoordOpen(false)}
                    className="block rounded-xl px-3 py-2 text-xs font-semibold text-[#191322] hover:bg-[#FBF7FF] hover:text-[#7629D9]"
                  >
                    NGO Requirement & Pool Hub
                  </Link>
                )}
                {profile?.role === 'ADMIN' && (
                  <Link
                    to="/coordination/admin"
                    onClick={() => setCoordOpen(false)}
                    className="block rounded-xl px-3 py-2 text-xs font-semibold text-[#191322] hover:bg-[#FBF7FF] hover:text-[#7629D9]"
                  >
                    Admin Coordination Analytics
                  </Link>
                )}
              </div>
            )}
          </div>
          <a href="/#how-it-works" className="text-sm font-medium text-[#4B4458] transition hover:text-[#7629D9]">
            How It Works
          </a>
          <a href="/#about-us" className="text-sm font-medium text-[#4B4458] transition hover:text-[#7629D9]">
            About Us
          </a>
          <a href="/#contact" className="text-sm font-medium text-[#4B4458] transition hover:text-[#7629D9]">
            Contact
          </a>
        </nav>

        {/* Desktop Right Actions */}
        <div className="hidden items-center gap-3 md:flex">
          {isAuthenticated && profile ? (
            <>
              <NotificationBell userId={profile.id} />
              <Link
                to={dashboardRoute}
                className="inline-flex items-center gap-2 rounded-xl border border-[#EBD5FF] bg-[#FBF7FF] px-3.5 py-2 text-sm font-semibold text-[#4B168C] transition hover:bg-[#EBD5FF]/50"
              >
                <LayoutDashboard className="h-4 w-4" />
                Dashboard
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium text-[#645A75] transition hover:bg-rose-50 hover:text-rose-600"
              >
                <LogOut className="h-4 w-4" />
                Logout
              </button>
            </>
          ) : (
            <>
              <Link
                to="/login"
                className="px-3 py-2 text-sm font-semibold text-[#191322] transition hover:text-[#7629D9]"
              >
                Login
              </Link>
              <Link
                to="/campaigns"
                className="inline-flex items-center gap-2 rounded-xl hope-gradient-btn px-4 py-2.5 text-sm font-semibold text-white shadow-hope-glow transition"
              >
                <Heart className="h-4 w-4" />
                Donate Now
              </Link>
            </>
          )}
        </div>

        {/* Mobile Menu Toggle */}
        <button
          type="button"
          onClick={() => setMobileOpen((o) => !o)}
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#EBD5FF] text-[#191322] md:hidden"
          aria-label="Toggle Menu"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="border-t border-[#EBD5FF] bg-white px-4 py-4 md:hidden">
          <div className="flex flex-col gap-3">
            <Link to="/" onClick={() => setMobileOpen(false)} className="text-sm font-semibold text-[#191322]">
              Home
            </Link>
            <Link to="/ngos" onClick={() => setMobileOpen(false)} className="text-sm font-medium text-[#4B4458]">
              Explore NGOs
            </Link>
            <Link to="/campaigns" onClick={() => setMobileOpen(false)} className="text-sm font-medium text-[#4B4458]">
              Campaigns
            </Link>
            <Link to="/coordination/needs" onClick={() => setMobileOpen(false)} className="text-sm font-semibold text-[#7629D9]">
              Community Need Coordination
            </Link>
            {profile?.role === 'NGO' && (
              <Link to="/coordination/ngo" onClick={() => setMobileOpen(false)} className="text-sm font-medium text-[#4B4458]">
                NGO Coordination Hub
              </Link>
            )}
            {profile?.role === 'ADMIN' && (
              <Link to="/coordination/admin" onClick={() => setMobileOpen(false)} className="text-sm font-medium text-[#4B4458]">
                Admin Coordination Analytics
              </Link>
            )}
            <a href="/#how-it-works" onClick={() => setMobileOpen(false)} className="text-sm font-medium text-[#4B4458]">
              How It Works
            </a>
            <div className="mt-2 flex flex-col gap-2 border-t border-[#F3E8FF] pt-3">
              {isAuthenticated && profile ? (
                <>
                  <Link
                    to={dashboardRoute}
                    onClick={() => setMobileOpen(false)}
                    className="rounded-xl bg-[#FBF7FF] px-4 py-2.5 text-center text-sm font-semibold text-[#7629D9]"
                  >
                    Go to Dashboard ({profile.role})
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="rounded-xl border border-rose-200 px-4 py-2.5 text-sm font-semibold text-rose-600"
                  >
                    Logout
                  </button>
                </>
              ) : (
                <>
                  <Link
                    to="/login"
                    onClick={() => setMobileOpen(false)}
                    className="rounded-xl border border-[#EBD5FF] px-4 py-2.5 text-center text-sm font-semibold text-[#191322]"
                  >
                    Login
                  </Link>
                  <Link
                    to="/campaigns"
                    onClick={() => setMobileOpen(false)}
                    className="rounded-xl hope-gradient-btn px-4 py-2.5 text-center text-sm font-semibold text-white"
                  >
                    Donate Now
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
};
