import React, { useState, useEffect, useCallback } from 'react';
import type { SavedItem, HealthResponse, IngestResponse } from '../types';
import { api, ApiError } from '../services/api';
import { IngestPanel } from './IngestPanel';
import { SavedItemsList } from './SavedItemsList';
import {
  Shield,
  Lock,
  User,
  Eye,
  EyeOff,
  Loader2,
  AlertCircle,
  ArrowLeft,
  PlusCircle,
  Inbox,
  Database,
  FileText,
  Globe,
} from 'lucide-react';

interface AdminPageProps {
  health: HealthResponse | null;
  onRefreshHealth: () => void;
  onNavigate: (path: string) => void;
  adminUsername: string | null;
  onAuthChange: (username: string | null) => void;
}

export const AdminPage: React.FC<AdminPageProps> = ({
  health,
  onRefreshHealth,
  onNavigate,
  adminUsername,
  onAuthChange,
}) => {
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  const [items, setItems] = useState<SavedItem[]>([]);
  const [itemsLoading, setItemsLoading] = useState(false);
  const [mobileTab, setMobileTab] = useState<'ingest' | 'items'>('ingest');

  const handleAuthExpired = useCallback(
    (msg: string = 'Your admin session expired. Please sign in again.') => {
      api.adminLogout();
      onAuthChange(null);
      setItems([]);
      setLoginError(msg);
    },
    [onAuthChange]
  );

  const fetchItems = useCallback(async () => {
    setItemsLoading(true);
    try {
      const res = await api.getItems();
      setItems(res.items || []);
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        handleAuthExpired();
      } else {
        console.error('Failed to fetch items:', err);
      }
    } finally {
      setItemsLoading(false);
    }
  }, [handleAuthExpired]);

  useEffect(() => {
    let active = true;
    const verifySession = async () => {
      const token = api.getAdminToken();
      if (!token) {
        if (active) {
          onAuthChange(null);
          setCheckingAuth(false);
        }
        return;
      }

      try {
        const me = await api.getAdminMe();
        if (active) {
          onAuthChange(me.username);
          await fetchItems();
        }
      } catch {
        if (active) {
          api.adminLogout();
          onAuthChange(null);
        }
      } finally {
        if (active) {
          setCheckingAuth(false);
        }
      }
    };

    verifySession();
    return () => {
      active = false;
    };
  }, [fetchItems, onAuthChange]);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) return;

    setLoginLoading(true);
    setLoginError(null);
    try {
      const res = await api.adminLogin(username.trim(), password);
      onAuthChange(res.username);
      setPassword('');
      await fetchItems();
      onRefreshHealth();
    } catch (err: unknown) {
      setLoginError(err instanceof Error ? err.message : 'Invalid username or password.');
    } finally {
      setLoginLoading(false);
    }
  };

  const handleIngestSuccess = (_res: IngestResponse) => {
    fetchItems();
    onRefreshHealth();
  };

  const handleItemDeleted = (id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
    onRefreshHealth();
  };

  if (checkingAuth) {
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="glass-panel rounded-2xl px-8 py-10 flex flex-col items-center gap-3 text-center">
          <Loader2 className="w-6 h-6 animate-spin text-sky-500" />
          <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
            Verifying admin session...
          </p>
        </div>
      </div>
    );
  }

  if (!adminUsername) {
    return (
      <div className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md glass-panel rounded-3xl p-6 sm:p-8 shadow-xl">
          <div className="flex flex-col items-center text-center mb-6">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-slate-900 to-slate-700 dark:from-sky-500 dark:to-indigo-600 flex items-center justify-center text-white shadow-md mb-4">
              <Shield className="w-5 h-5" />
            </div>
            <h1 className="text-lg font-bold text-slate-950 dark:text-white tracking-tight">
              Admin Console
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
              Sign in to ingest notes or URLs and manage saved knowledge items.
            </p>
          </div>

          {loginError && (
            <div className="mb-4 p-3 bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/20 rounded-xl flex items-start gap-2.5 text-xs">
              <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <span className="text-rose-900 dark:text-rose-300 font-medium">{loginError}</span>
            </div>
          )}

          <form onSubmit={handleLoginSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="admin-username"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Username
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="admin-username"
                  type="text"
                  autoComplete="username"
                  placeholder="Enter admin username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                  className="w-full pl-10 pr-3.5 py-2.5 text-sm glass-input rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500/40 dark:focus:ring-sky-400/30 transition-all text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="admin-password"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="admin-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Enter admin password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="w-full pl-10 pr-10 py-2.5 text-sm glass-input rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500/40 dark:focus:ring-sky-400/30 transition-all text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  title={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loginLoading || !username.trim() || !password}
              className="w-full py-2.5 px-4 bg-slate-950 hover:bg-slate-800 dark:bg-sky-600 dark:hover:bg-sky-500 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 dark:disabled:text-slate-600 text-white font-semibold text-sm rounded-xl transition-all flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:cursor-not-allowed"
            >
              {loginLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Signing in...</span>
                </>
              ) : (
                <span>Sign In</span>
              )}
            </button>
          </form>

          <div className="mt-6 pt-4 border-t border-slate-200/70 dark:border-white/[0.08] flex justify-center">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Chat</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const notesCount = items.filter((item) => item.source_type === 'note').length;
  const urlsCount = items.filter((item) => item.source_type === 'url').length;
  const totalChunks = health?.chunks_count ?? items.reduce((sum, i) => sum + i.chunk_count, 0);

  return (
    <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-6 flex-1 space-y-5">
      {/* Admin Summary Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="glass-panel rounded-2xl px-4 py-3.5 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Saved Sources
            </p>
            <p className="text-xl font-bold text-slate-950 dark:text-white mt-0.5">{items.length}</p>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-sky-500/10 text-sky-700 dark:text-sky-300 font-medium">
              <FileText className="w-3 h-3" />
              {notesCount}
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 font-medium">
              <Globe className="w-3 h-3" />
              {urlsCount}
            </span>
          </div>
        </div>

        <div className="glass-panel rounded-2xl px-4 py-3.5 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Indexed Chunks
            </p>
            <p className="text-xl font-bold text-slate-950 dark:text-white mt-0.5">{totalChunks}</p>
          </div>
          <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-sky-400">
            <Database className="w-4 h-4" />
          </div>
        </div>

        <div className="glass-panel rounded-2xl px-4 py-3.5 flex items-center justify-between">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Signed In Admin
            </p>
            <p className="text-sm font-bold text-slate-950 dark:text-white mt-1 truncate">
              {adminUsername}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
              {health?.openrouter_configured ? health.chat_model : 'Demo fallback mode'}
            </p>
          </div>
          <div className="w-9 h-9 rounded-xl bg-emerald-500/10 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
            <Shield className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* Mobile Tabs */}
      <div className="lg:hidden flex items-center gap-2 p-1 glass-panel rounded-2xl">
        <button
          type="button"
          onClick={() => setMobileTab('ingest')}
          className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold transition-all ${
            mobileTab === 'ingest'
              ? 'bg-slate-950 dark:bg-sky-600 text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
          }`}
        >
          <PlusCircle className="w-3.5 h-3.5" />
          <span>Ingest Content</span>
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('items')}
          className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold transition-all ${
            mobileTab === 'items'
              ? 'bg-slate-950 dark:bg-sky-600 text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
          }`}
        >
          <Inbox className="w-3.5 h-3.5" />
          <span>Saved Items ({items.length})</span>
        </button>
      </div>

      {/* Desktop Split View */}
      <div className="hidden lg:grid lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-5">
          <IngestPanel
            onIngestSuccess={handleIngestSuccess}
            onAuthError={() => handleAuthExpired()}
          />
        </div>
        <div className="lg:col-span-7">
          <SavedItemsList
            items={items}
            loading={itemsLoading}
            onItemDeleted={handleItemDeleted}
            onRefresh={fetchItems}
            onAuthError={() => handleAuthExpired()}
          />
        </div>
      </div>

      {/* Mobile View */}
      <div className="lg:hidden">
        {mobileTab === 'ingest' ? (
          <IngestPanel
            onIngestSuccess={handleIngestSuccess}
            onAuthError={() => handleAuthExpired()}
          />
        ) : (
          <SavedItemsList
            items={items}
            loading={itemsLoading}
            onItemDeleted={handleItemDeleted}
            onRefresh={fetchItems}
            onAuthError={() => handleAuthExpired()}
          />
        )}
      </div>
    </div>
  );
};
