import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Globe, LogIn, LogOut, Menu, X } from 'lucide-react';
import { useApp } from '../contexts/AppContext';

export const Navbar: React.FC = () => {
  const { language, setLanguage, t, user, isAdmin, signInWithGoogle, signOutUser } = useApp();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [signingIn, setSigningIn] = useState(false);

  const navLinks = [
    { to: '/', label: t.nav.home },
    { to: '/farmer-portal', label: t.nav.farmerPortal },
    { to: '/owner-portal', label: t.nav.ownerPortal },
    { to: '/admin-portal', label: t.nav.adminPortal },
  ];

  const handleAuthClick = async () => {
    if (user) {
      await signOutUser();
      return;
    }
    setSigningIn(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      console.error('Google Sign-In failed:', err);
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-stone-200/80">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line brand wordmark */}
        <Link
          to="/"
          className="font-display text-lg font-bold tracking-tight text-[#0B2616] whitespace-nowrap shrink-0 hover:text-[#14532D] transition-colors"
        >
          {t.brand}
        </Link>

        {/* Zone 2: Clean single-line text nav links */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-stone-600">
          {navLinks.map((item) => {
            const active = location.pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                  active
                    ? 'text-[#14532D] border-[#14532D] font-semibold'
                    : 'border-transparent hover:text-[#0B2616] hover:border-stone-300'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Zone 3: Language toggle + Primary action */}
        <div className="hidden md:flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setLanguage(language === 'en' ? 'te' : 'en')}
            aria-label="Switch language between English and Telugu"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5 text-[#14532D]" />
            <span>{language === 'en' ? 'తెలుగు' : 'English'}</span>
          </button>

          <button
            type="button"
            disabled={signingIn}
            onClick={handleAuthClick}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#14532D] hover:bg-[#0B2616] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            {user ? (
              <>
                <LogOut className="w-3.5 h-3.5" />
                <span className="max-w-[120px] truncate">
                  {isAdmin ? 'Admin' : user.displayName?.split(' ')[0] || t.nav.signOut}
                </span>
              </>
            ) : (
              <>
                <LogIn className="w-3.5 h-3.5" />
                <span>{signingIn ? '...' : t.nav.signIn}</span>
              </>
            )}
          </button>
        </div>

        {/* Mobile menu trigger */}
        <div className="flex md:hidden items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setLanguage(language === 'en' ? 'te' : 'en')}
            className="px-2.5 py-1.5 text-xs font-medium text-stone-700 bg-stone-100 rounded-md whitespace-nowrap"
          >
            {language === 'en' ? 'తెలుగు' : 'EN'}
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            className="p-2 text-stone-700 hover:bg-stone-100 rounded-lg"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-stone-200 bg-white px-4 py-4 space-y-2">
          {navLinks.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              onClick={() => setMobileOpen(false)}
              className={`block px-3 py-2.5 rounded-lg text-sm font-medium ${
                location.pathname === item.to
                  ? 'bg-[#E8F3EC] text-[#14532D] font-semibold'
                  : 'text-stone-700 hover:bg-stone-50'
              }`}
            >
              {item.label}
            </Link>
          ))}
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              void handleAuthClick();
            }}
            className="w-full mt-2 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#14532D] rounded-lg"
          >
            {user ? <LogOut className="w-4 h-4" /> : <LogIn className="w-4 h-4" />}
            <span>{user ? `${t.nav.signOut} (${user.email})` : t.nav.signIn}</span>
          </button>
        </div>
      )}
    </header>
  );
};
