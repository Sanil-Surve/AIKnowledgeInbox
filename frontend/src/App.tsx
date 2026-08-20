import { useState, useEffect, useCallback } from 'react';
import type { SavedItem, HealthResponse, IngestResponse } from './types';
import { api } from './services/api';
import { Header } from './components/Header';
import { IngestPanel } from './components/IngestPanel';
import { SavedItemsList } from './components/SavedItemsList';
import { QueryPanel } from './components/QueryPanel';
import { Inbox, PlusCircle, MessageSquare } from 'lucide-react';

export function App() {
  const [items, setItems] = useState<SavedItem[]>([]);
  const [itemsLoading, setItemsLoading] = useState(true);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthLoading, setHealthLoading] = useState(false);
  const [mobileTab, setMobileTab] = useState<'qa' | 'inbox' | 'ingest'>('qa');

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

  const fetchItems = useCallback(async () => {
    setItemsLoading(true);
    try {
      const res = await api.getItems();
      setItems(res.items || []);
    } catch (err) {
      console.error('Failed to fetch items:', err);
    } finally {
      setItemsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchHealth();
    fetchItems();
  }, [fetchHealth, fetchItems]);

  const handleIngestSuccess = (_res: IngestResponse) => {
    fetchItems();
    fetchHealth();
  };

  const handleItemDeleted = (id: string) => {
    setItems((prev) => prev.filter((i) => i.id !== id));
    fetchHealth();
  };

  return (
    <div className="min-h-screen relative bg-slate-100/70 dark:bg-[#0B0F19] text-slate-900 dark:text-slate-100 transition-colors duration-300 flex flex-col font-sans overflow-x-hidden">
      {/* Ambient Glassmorphism Glow Orbs */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
        <div className="absolute -top-40 -left-40 w-96 h-96 bg-sky-400/20 dark:bg-sky-500/15 rounded-full blur-3xl" />
        <div className="absolute top-1/3 -right-40 w-96 h-96 bg-indigo-400/20 dark:bg-indigo-600/15 rounded-full blur-3xl" />
        <div className="absolute -bottom-40 left-1/3 w-96 h-96 bg-purple-400/15 dark:bg-purple-600/10 rounded-full blur-3xl" />
      </div>

      {/* Top Header */}
      <div className="relative z-10">
        <Header
          health={health}
          loading={healthLoading}
          onRefreshHealth={() => {
            fetchHealth();
            fetchItems();
          }}
          theme={theme}
          onToggleTheme={toggleTheme}
        />
      </div>

      {/* Mobile Navigation */}
      <div className="relative z-10 lg:hidden bg-white/70 dark:bg-slate-900/70 backdrop-blur-md border-b border-slate-200/60 dark:border-white/10 px-4 py-2 flex items-center justify-around sticky top-14">
        <button
          onClick={() => setMobileTab('qa')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
            mobileTab === 'qa'
              ? 'bg-slate-900 dark:bg-sky-600 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <MessageSquare className="w-3.5 h-3.5" />
          <span>Ask</span>
        </button>

        <button
          onClick={() => setMobileTab('inbox')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
            mobileTab === 'inbox'
              ? 'bg-slate-900 dark:bg-sky-600 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Inbox className="w-3.5 h-3.5" />
          <span>Items ({items.length})</span>
        </button>

        <button
          onClick={() => setMobileTab('ingest')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
            mobileTab === 'ingest'
              ? 'bg-slate-900 dark:bg-sky-600 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <PlusCircle className="w-3.5 h-3.5" />
          <span>Ingest</span>
        </button>
      </div>

      {/* Main Workspace Layout */}
      <main className="relative z-10 max-w-7xl w-full mx-auto p-4 sm:p-6 flex-1">
        {/* Desktop Split View */}
        <div className="hidden lg:grid lg:grid-cols-12 gap-5 items-start">
          {/* Left Column: Ingest & Saved List */}
          <div className="lg:col-span-5 space-y-5">
            <IngestPanel onIngestSuccess={handleIngestSuccess} />
            <SavedItemsList
              items={items}
              loading={itemsLoading}
              onItemDeleted={handleItemDeleted}
              onRefresh={fetchItems}
            />
          </div>

          {/* Right Column: Q&A Interface */}
          <div className="lg:col-span-7 sticky top-20">
            <QueryPanel hasItems={items.length > 0} />
          </div>
        </div>

        {/* Mobile Views */}
        <div className="lg:hidden">
          {mobileTab === 'qa' && <QueryPanel hasItems={items.length > 0} />}
          {mobileTab === 'inbox' && (
            <SavedItemsList
              items={items}
              loading={itemsLoading}
              onItemDeleted={handleItemDeleted}
              onRefresh={fetchItems}
            />
          )}
          {mobileTab === 'ingest' && <IngestPanel onIngestSuccess={handleIngestSuccess} />}
        </div>
      </main>
    </div>
  );
}

export default App;
