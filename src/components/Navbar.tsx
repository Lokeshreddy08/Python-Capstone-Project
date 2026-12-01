import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import type { UserProfile } from '../types';

export type PageView = 'home' | 'available' | 'donate' | 'auth' | 'dashboard';

interface NavbarProps {
  currentPage: PageView;
  onNavigate: (page: PageView, sectionId?: string) => void;
  user: UserProfile | null;
  onLogout: () => void;
}

export function Navbar({ currentPage, onNavigate, user, onLogout }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLinkClick = (page: PageView, sectionId?: string) => {
    setMobileOpen(false);
    onNavigate(page, sectionId);
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-emerald-950/10">
      <div className="max-w-[1280px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Brand Wordmark (Single line, no subtitle/badges) */}
        <button
          type="button"
          onClick={() => handleLinkClick('home')}
          className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-[#0F2419] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-emerald-700 rounded-md"
        >
          <svg
            width="26"
            height="26"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            className="text-emerald-700 shrink-0"
          >
            <polygon
              points="12,5.2 4.8,18 19.2,18"
              fill="currentColor"
              fillOpacity="0.12"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            <circle cx="12" cy="5.2" r="2.8" fill="#EA580C" stroke="white" strokeWidth="1.2" />
            <circle cx="4.8" cy="18" r="2.8" fill="currentColor" stroke="white" strokeWidth="1.2" />
            <circle cx="19.2" cy="18" r="2.8" fill="currentColor" stroke="white" strokeWidth="1.2" />
          </svg>
          <span className="font-display">Lan Food Supplier</span>
        </button>

        {/* Zone 2: 4-5 Clean Single-Line Nav Links */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#3B5246]">
          <button
            type="button"
            onClick={() => handleLinkClick('home')}
            className={`whitespace-nowrap shrink-0 py-1 transition-colors cursor-pointer hover:text-[#0F2419] ${
              currentPage === 'home' ? 'text-emerald-800 underline underline-offset-8 decoration-2 decoration-emerald-700' : ''
            }`}
          >
            Home
          </button>
          <button
            type="button"
            onClick={() => handleLinkClick('available')}
            className={`whitespace-nowrap shrink-0 py-1 transition-colors cursor-pointer hover:text-[#0F2419] ${
              currentPage === 'available' ? 'text-emerald-800 underline underline-offset-8 decoration-2 decoration-emerald-700' : ''
            }`}
          >
            Available Food
          </button>
          <button
            type="button"
            onClick={() => handleLinkClick('donate')}
            className={`whitespace-nowrap shrink-0 py-1 transition-colors cursor-pointer hover:text-[#0F2419] ${
              currentPage === 'donate' ? 'text-emerald-800 underline underline-offset-8 decoration-2 decoration-emerald-700' : ''
            }`}
          >
            Donate Food
          </button>
          <button
            type="button"
            onClick={() => handleLinkClick('home', 'how-it-works')}
            className="whitespace-nowrap shrink-0 py-1 transition-colors cursor-pointer hover:text-[#0F2419]"
          >
            How It Works
          </button>
          {user && (
            <button
              type="button"
              onClick={() => handleLinkClick('dashboard')}
              className={`whitespace-nowrap shrink-0 py-1 transition-colors cursor-pointer hover:text-[#0F2419] ${
                currentPage === 'dashboard' ? 'text-emerald-800 underline underline-offset-8 decoration-2 decoration-emerald-700' : ''
              }`}
            >
              Dashboard
            </button>
          )}
        </nav>

        {/* Zone 3: 1 Primary Action */}
        <div className="hidden md:flex items-center shrink-0">
          {user ? (
            currentPage === 'dashboard' ? (
              <button
                type="button"
                onClick={onLogout}
                className="px-4 py-2 text-sm font-semibold text-emerald-900 bg-emerald-50 border border-emerald-950/15 rounded-lg hover:bg-emerald-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sign Out
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleLinkClick('dashboard')}
                className="px-4 py-2 text-sm font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Open Dashboard
              </button>
            )
          ) : (
            <button
              type="button"
              onClick={() => handleLinkClick('auth')}
              className="px-4 py-2 text-sm font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In
            </button>
          )}
        </div>

        {/* Mobile Menu Trigger */}
        <button
          type="button"
          onClick={() => setMobileOpen(!mobileOpen)}
          className="md:hidden p-2 rounded-lg text-[#0F2419] hover:bg-emerald-50 cursor-pointer"
          aria-label="Toggle navigation menu"
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-emerald-950/10 bg-white px-6 py-4 space-y-2">
          <button
            type="button"
            onClick={() => handleLinkClick('home')}
            className="block w-full text-left py-2.5 text-sm font-medium text-[#0F2419]"
          >
            Home
          </button>
          <button
            type="button"
            onClick={() => handleLinkClick('available')}
            className="block w-full text-left py-2.5 text-sm font-medium text-[#0F2419]"
          >
            Available Food
          </button>
          <button
            type="button"
            onClick={() => handleLinkClick('donate')}
            className="block w-full text-left py-2.5 text-sm font-medium text-[#0F2419]"
          >
            Donate Food
          </button>
          <button
            type="button"
            onClick={() => handleLinkClick('home', 'how-it-works')}
            className="block w-full text-left py-2.5 text-sm font-medium text-[#0F2419]"
          >
            How It Works
          </button>
          {user ? (
            <>
              <button
                type="button"
                onClick={() => handleLinkClick('dashboard')}
                className="block w-full text-left py-2.5 text-sm font-semibold text-emerald-800"
              >
                Dashboard
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onLogout();
                }}
                className="block w-full text-left py-2.5 text-sm font-medium text-orange-700"
              >
                Sign Out
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => handleLinkClick('auth')}
              className="mt-2 w-full py-2.5 px-4 text-sm font-semibold text-white bg-emerald-700 rounded-lg"
            >
              Sign In
            </button>
          )}
        </div>
      )}
    </header>
  );
}
