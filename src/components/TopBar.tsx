import { Menu, X } from 'lucide-react';
import { useState } from 'react';
import type { User } from 'firebase/auth';
import type { PageKey, UserRole } from '../types/clinic';

interface TopBarProps {
  activePage: PageKey;
  onNavigate: (page: PageKey) => void;
  user: User | null;
  userRole: UserRole;
  authLoading: boolean;
  onOpenAuth: (role: UserRole) => void;
  onSignOut: () => void;
}

const NAV_ITEMS: { key: PageKey; label: string }[] = [
  { key: 'find-doctor', label: 'Find Doctor' },
  { key: 'available-slots', label: 'Available Slots' },
  { key: 'my-appointments', label: 'My Appointments' },
  { key: 'clinic-console', label: 'Clinic Console' },
];

export function TopBar({
  activePage,
  onNavigate,
  user,
  userRole,
  authLoading,
  onOpenAuth,
  onSignOut,
}: TopBarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleSelect = (page: PageKey) => {
    onNavigate(page);
    setMobileMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        {/* Zone 1: Brand Wordmark */}
        <button
          type="button"
          onClick={() => handleSelect('find-doctor')}
          className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
        >
          Serene Health
        </button>

        {/* Zone 2: Navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden lg:flex items-center gap-6 text-sm font-medium"
        >
          {NAV_ITEMS.map((item) => {
            const active = activePage === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleSelect(item.key)}
                aria-current={active ? 'page' : undefined}
                className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 ${
                  active
                    ? 'border-teal-700 text-slate-900 font-semibold'
                    : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Separate Patient / Clinic Sign In controls */}
        <div className="flex items-center gap-2 shrink-0">
          {user ? (
            <div className="flex items-center gap-2.5">
              <span className="hidden sm:inline-block text-xs font-medium text-slate-700 truncate max-w-[180px]">
                {userRole === 'staff' ? 'Clinic Staff' : 'Patient'} · {user.email}
              </span>
              <button
                type="button"
                onClick={onSignOut}
                disabled={authLoading}
                className="px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
              >
                Sign Out
              </button>
            </div>
          ) : (
            <div className="hidden sm:flex items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenAuth('patient')}
                disabled={authLoading}
                className="px-3.5 py-2 text-xs sm:text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                Patient Sign In / Sign Up
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth('staff')}
                disabled={authLoading}
                className="px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                Clinic Sign In / Sign Up
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileMenuOpen}
            className="lg:hidden p-2 text-slate-700 hover:bg-slate-100 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <nav
          aria-label="Mobile navigation"
          className="lg:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-2"
        >
          {NAV_ITEMS.map((item) => {
            const active = activePage === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleSelect(item.key)}
                aria-current={active ? 'page' : undefined}
                className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  active
                    ? 'bg-teal-50 text-teal-900 font-semibold'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                {item.label}
              </button>
            );
          })}

          {!user && (
            <div className="pt-2 border-t border-slate-100 grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenAuth('patient');
                }}
                className="w-full px-3.5 py-2.5 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg text-center"
              >
                Patient Sign In / Sign Up
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenAuth('staff');
                }}
                className="w-full px-3.5 py-2.5 text-sm font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg text-center"
              >
                Clinic Sign In / Sign Up
              </button>
            </div>
          )}
        </nav>
      )}
    </header>
  );
}
