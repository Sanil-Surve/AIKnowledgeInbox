import React from 'react';
import type { HealthResponse } from '../types';
import { Sparkles, RefreshCw, Sun, Moon, Shield, MessageSquare, LogOut } from 'lucide-react';

interface HeaderProps {
  health: HealthResponse | null;
  loading: boolean;
  onRefreshHealth: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  currentRoute: 'chat' | 'admin';
  onNavigate: (path: string) => void;
  adminUsername?: string | null;
  onAdminLogout?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  health,
  loading,
  onRefreshHealth,
  theme,
  onToggleTheme,
  currentRoute,
  onNavigate,
  adminUsername,
  onAdminLogout,
}) => {
  const isHealthy = health?.status === 'healthy';

  return (
    <header className="sticky top-0 z-30 bg-white/75 dark:bg-slate-950/70 backdrop-blur-xl border-b border-slate-200/70 dark:border-white/[0.08] transition-colors">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
        {/* Brand */}
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="flex items-center gap-2.5 group text-left focus:outline-none"
        >
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-slate-900 to-slate-700 dark:from-sky-500 dark:to-indigo-600 flex items-center justify-center text-white shadow-sm group-hover:scale-[1.03] transition-transform">
            <Sparkles className="w-4 h-4 text-sky-300 dark:text-white" />
          </div>
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-900 dark:text-white tracking-tight text-sm sm:text-[15px]">
              AI Knowledge Inbox
            </span>
            {currentRoute === 'admin' && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-500/20">
                Admin
              </span>
            )}
          </div>
        </button>

        {/* Right Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 text-xs">
          {health && isHealthy && (
            <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100/90 dark:bg-slate-900/80 border border-slate-200/80 dark:border-white/[0.08] font-medium text-slate-600 dark:text-slate-300">
              <span className="w-1.5 h-1.5 rounded-full bg-sky-500" />
              {health.items_count} {health.items_count === 1 ? 'source' : 'sources'}
            </span>
          )}

          {/* Connection Status */}
          <div
            title={isHealthy ? 'Backend Connected' : 'Backend Offline'}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100/90 dark:bg-slate-900/80 border border-slate-200/80 dark:border-white/[0.08]"
          >
            <span
              className={`w-2 h-2 rounded-full ${
                isHealthy
                  ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.55)]'
                  : 'bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.55)]'
              }`}
            />
            <span className="hidden sm:inline font-medium text-slate-700 dark:text-slate-300">
              {isHealthy ? 'Online' : 'Offline'}
            </span>
          </div>

          {/* Route Switcher */}
          {currentRoute === 'chat' ? (
            <button
              type="button"
              onClick={() => onNavigate('/admin')}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100/90 dark:bg-slate-900/80 hover:bg-slate-200/80 dark:hover:bg-slate-800 border border-slate-200/80 dark:border-white/[0.08] text-slate-700 dark:text-slate-300 font-medium transition-colors"
              title="Open Admin Console"
            >
              <Shield className="w-3.5 h-3.5 text-slate-500 dark:text-sky-400" />
              <span>Admin</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-900 dark:bg-sky-600 hover:bg-slate-800 dark:hover:bg-sky-500 text-white font-medium transition-colors shadow-sm"
              title="Back to Chat"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Chat</span>
            </button>
          )}

          {currentRoute === 'admin' && adminUsername && onAdminLogout && (
            <button
              type="button"
              onClick={onAdminLogout}
              title={`Signed in as ${adminUsername} — Sign out`}
              className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-50 dark:bg-rose-500/10 hover:bg-rose-100 dark:hover:bg-rose-500/20 border border-rose-200/80 dark:border-rose-500/20 text-rose-700 dark:text-rose-300 font-medium transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          )}

          {/* Refresh Health */}
          <button
            type="button"
            onClick={onRefreshHealth}
            disabled={loading}
            title="Refresh status"
            className="p-1.5 text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white bg-slate-100/90 dark:bg-slate-900/80 hover:bg-slate-200/80 dark:hover:bg-slate-800 border border-slate-200/80 dark:border-white/[0.08] rounded-full transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>

          {/* Dark / Light Toggle */}
          <button
            type="button"
            onClick={onToggleTheme}
            title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            className="p-1.5 text-slate-600 dark:text-amber-400 hover:text-slate-950 dark:hover:text-amber-300 bg-slate-100/90 dark:bg-slate-900/80 hover:bg-slate-200/80 dark:hover:bg-slate-800 border border-slate-200/80 dark:border-white/[0.08] rounded-full transition-colors"
          >
            {theme === 'dark' ? (
              <Sun className="w-3.5 h-3.5" />
            ) : (
              <Moon className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>
    </header>
  );
};
