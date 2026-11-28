import React from 'react';
import { BarChart3, ClipboardCheck, FileText, LogIn, LogOut, UploadCloud } from 'lucide-react';
import type { User } from 'firebase/auth';

export type AppTab = 'tests' | 'results' | 'analytics' | 'admin';

interface NavbarProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  user: User | null;
  isAdmin: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  authLoading: boolean;
  hideMobileBottomBar?: boolean;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  onSelectTab,
  user,
  isAdmin,
  onSignIn,
  onSignOut,
  authLoading,
  hideMobileBottomBar = false,
}) => {
  const navItems: { id: AppTab; label: string; mobileLabel: string; icon: React.ReactNode }[] = [
    { id: 'tests', label: 'Mock Tests', mobileLabel: 'Tests', icon: <FileText className="w-5 h-5" /> },
    { id: 'results', label: 'My Results', mobileLabel: 'Results', icon: <ClipboardCheck className="w-5 h-5" /> },
    { id: 'analytics', label: 'Analytics', mobileLabel: 'Analytics', icon: <BarChart3 className="w-5 h-5" /> },
    ...(isAdmin
      ? [
          {
            id: 'admin' as const,
            label: 'Admin Studio',
            mobileLabel: 'Admin',
            icon: <UploadCloud className="w-5 h-5" />,
          },
        ]
      : []),
  ];

  return (
    <>
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 md:h-16 flex items-center justify-between gap-3 sm:gap-8">
          {/* Zone 1: Brand wordmark (single text element) */}
          <button
            type="button"
            onClick={() => onSelectTab('tests')}
            className="font-display text-lg md:text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
          >
            ExamLens
          </button>

          {/* Zone 2: 4 single-line text navigation links (desktop) */}
          <nav className="hidden md:flex items-center gap-7" aria-label="Primary Navigation">
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`relative py-1 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded ${
                    isActive
                      ? 'text-blue-700'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                  {isActive && (
                    <span className="absolute left-0 right-0 -bottom-[21px] h-0.5 bg-blue-600" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center shrink-0">
            {user ? (
              <button
                type="button"
                onClick={onSignOut}
                title={`Signed in as ${user.email || user.displayName}. Click to sign out.`}
                className="min-h-[40px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs sm:text-sm font-medium text-slate-800 whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <span className="max-w-[110px] sm:max-w-[140px] truncate">
                  {user.displayName?.split(' ')[0] || user.email?.split('@')[0] || 'Account'}
                </span>
                <LogOut className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              </button>
            ) : (
              <button
                type="button"
                disabled={authLoading}
                onClick={onSignIn}
                className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-xs sm:text-sm font-medium text-white whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
              >
                <LogIn className="w-4 h-4 shrink-0" />
                <span>Sign In</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Bottom Thumb-Zone Navigation */}
      {!hideMobileBottomBar && (
        <nav
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-[env(safe-area-inset-bottom,0px)]"
          aria-label="Mobile Navigation"
        >
          <div className={`grid min-h-[56px] ${isAdmin ? 'grid-cols-4' : 'grid-cols-3'}`}>
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`flex flex-col items-center justify-center min-h-[44px] transition-colors cursor-pointer ${
                    isActive ? 'text-blue-600' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {item.icon}
                  <span className="text-[11px] font-medium tracking-tight mt-0.5 whitespace-nowrap">
                    {item.mobileLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </>
  );
};
