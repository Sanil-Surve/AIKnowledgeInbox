import { useState, useEffect, useCallback } from 'react';
import type { HealthResponse } from './types';
import { api } from './services/api';
import { Header } from './components/Header';
import { QueryPanel } from './components/QueryPanel';
import { AdminPage } from './components/AdminPage';

function resolveRoute(pathname: string): 'chat' | 'admin' {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  return normalized === '/admin' ? 'admin' : 'chat';
}

export function App() {
  const [route, setRoute] = useState<'chat' | 'admin'>(() =>
    resolveRoute(window.location.pathname)
  );
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthLoading, setHealthLoading] = useState(false);
  const [adminUsername, setAdminUsername] = useState<string | null>(null);

  // Theme Management
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('theme');
    if (saved === 'dark' || saved === 'light') return saved;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('theme', theme);
  }, [theme]);

  useEffect(() => {
    const onPopState = () => {
      setRoute(resolveRoute(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((path: string) => {
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
    setRoute(resolveRoute(path));
    window.scrollTo({ top: 0 });
  }, []);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  };

  const fetchHealth = useCallback(async () => {
    setHealthLoading(true);
    try {
      const data = await api.getHealth();
      setHealth(data);
    } catch {
      setHealth({
        status: 'offline',
        items_count: 0,
        chunks_count: 0,
        embedding_model: 'unknown',
        chat_model: 'unknown',
        openrouter_configured: false,
      });
    } finally {
      setHealthLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const loadInitialHealth = async () => {
      try {
        const data = await api.getHealth();
        if (active) setHealth(data);
      } catch {
        if (active) {
          setHealth({
            status: 'offline',
            items_count: 0,
            chunks_count: 0,
            embedding_model: 'unknown',
            chat_model: 'unknown',
            openrouter_configured: false,
          });
        }
      }
    };
    void loadInitialHealth();
    return () => {
      active = false;
    };
  }, []);

  const handleAdminLogout = useCallback(() => {
    api.adminLogout();
    setAdminUsername(null);
  }, []);

  const isChat = route === 'chat';

  return (
    <div
      className={`${
        isChat ? 'h-screen overflow-hidden' : 'min-h-screen overflow-x-hidden'
      } relative bg-slate-50 dark:bg-[#0B0F19] text-slate-900 dark:text-slate-100 transition-colors duration-300 flex flex-col font-sans`}
    >
      {/* Subtle Ambient Glow Orbs */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
        <div className="absolute -top-40 -left-40 w-96 h-96 bg-sky-400/15 dark:bg-sky-500/12 rounded-full blur-3xl" />
        <div className="absolute top-1/3 -right-40 w-96 h-96 bg-indigo-400/15 dark:bg-indigo-600/12 rounded-full blur-3xl" />
        <div className="absolute -bottom-40 left-1/3 w-96 h-96 bg-purple-400/10 dark:bg-purple-600/10 rounded-full blur-3xl" />
      </div>

      {/* Top Header */}
      <div className="relative z-10 shrink-0">
        <Header
          health={health}
          loading={healthLoading}
          onRefreshHealth={fetchHealth}
          theme={theme}
          onToggleTheme={toggleTheme}
          currentRoute={route}
          onNavigate={navigate}
          adminUsername={adminUsername}
          onAdminLogout={handleAdminLogout}
        />
      </div>

      {/* Active Route View */}
      <main className="relative z-10 flex-1 flex flex-col min-h-0">
        {isChat ? (
          <QueryPanel
            health={health}
            onOpenAdmin={() => navigate('/admin')}
          />
        ) : (
          <AdminPage
            health={health}
            onRefreshHealth={fetchHealth}
            onNavigate={navigate}
            adminUsername={adminUsername}
            onAuthChange={setAdminUsername}
          />
        )}
      </main>
    </div>
  );
}

export default App;
