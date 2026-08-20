import React from 'react';
import type { HealthResponse } from '../types';
import { Sparkles, RefreshCw, Sun, Moon } from 'lucide-react';

interface HeaderProps {
  health: HealthResponse | null;
  loading: boolean;
  onRefreshHealth: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  health,
  loading,
  onRefreshHealth,
  theme,
  onToggleTheme,
}) => {
  const isHealthy = health?.status === 'healthy';

  return (
    <header className="sticky top-0 z-30 bg-white/85 dark:bg-slate-900/80 backdrop-blur-md border-b border-slate-200 dark:border-white/10 transition-colors shadow-xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between">
        {/* Brand */}
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-slate-950 dark:bg-sky-600 flex items-center justify-center text-white shadow-md shadow-slate-900/10 dark:shadow-sky-500/20">
            <Sparkles className="w-4 h-4 text-sky-400 dark:text-white" />
          </div>
          <span className="font-bold text-slate-950 dark:text-white tracking-tight text-sm sm:text-base">
            AI Knowledge Inbox
          </span>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-2 text-xs">
          {health && isHealthy && (
            <span className="hidden sm:inline-block px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-300/80 dark:border-white/5 font-semibold text-slate-900 dark:text-slate-300">
              {health.items_count} {health.items_count === 1 ? 'item' : 'items'} saved
            </span>
          )}

          {/* Connection Status */}
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-300/80 dark:border-white/5">
            <span
              className={`w-2 h-2 rounded-full ${
                isHealthy
                  ? 'bg-emerald-600 dark:bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.6)]'
                  : 'bg-amber-600 dark:bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.6)]'
              }`}
            />
            <span className="font-semibold text-slate-900 dark:text-slate-200">
              {isHealthy ? 'Connected' : 'Offline'}
            </span>
          </div>

          {/* Refresh Health */}
          <button
            onClick={onRefreshHealth}
            disabled={loading}
            title="Refresh status"
            className="p-1.5 text-slate-700 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-300/80 dark:border-white/5 rounded-lg transition-all"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>

          {/* Dark / Light Toggle */}
          <button
            onClick={onToggleTheme}
            title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            className="p-1.5 text-slate-700 dark:text-amber-400 hover:text-slate-950 dark:hover:text-amber-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-300/80 dark:border-white/5 rounded-lg transition-all"
          >
            {theme === 'dark' ? (
              <Sun className="w-3.5 h-3.5 transition-transform hover:rotate-45" />
            ) : (
              <Moon className="w-3.5 h-3.5 transition-transform hover:-rotate-12" />
            )}
          </button>
        </div>
      </div>
    </header>
  );
};
