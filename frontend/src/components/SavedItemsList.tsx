import React, { useState } from 'react';
import type { SavedItem } from '../types';
import { api, ApiError } from '../services/api';
import {
  FileText,
  Globe,
  Trash2,
  ExternalLink,
  Search,
  Eye,
  X,
  Loader2,
  RefreshCw,
  AlertCircle,
} from 'lucide-react';

interface SavedItemsListProps {
  items: SavedItem[];
  loading: boolean;
  onItemDeleted: (id: string) => void;
  onRefresh?: () => void;
  onAuthError?: () => void;
}

export const SavedItemsList: React.FC<SavedItemsListProps> = ({
  items,
  loading,
  onItemDeleted,
  onRefresh,
  onAuthError,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'note' | 'url'>('all');
  const [selectedItem, setSelectedItem] = useState<SavedItem | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!window.confirm('Delete this item and its vector embeddings?')) return;
    setDeletingId(id);
    setDeleteError(null);
    try {
      await api.deleteItem(id);
      onItemDeleted(id);
      if (selectedItem?.id === id) setSelectedItem(null);
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        onAuthError?.();
        return;
      }
      setDeleteError(err instanceof Error ? err.message : 'Failed to delete item');
    } finally {
      setDeletingId(null);
    }
  };

  const filteredItems = items.filter((item) => {
    const matchesFilter = filterType === 'all' || item.source_type === filterType;
    const q = searchTerm.toLowerCase();
    const matchesSearch =
      item.title.toLowerCase().includes(q) ||
      (item.url && item.url.toLowerCase().includes(q)) ||
      item.raw_content.toLowerCase().includes(q);
    return matchesFilter && matchesSearch;
  });

  const formatDate = (iso: string) => {
    try {
      return new Date(iso).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  const tabBtn = (label: string, value: typeof filterType) => (
    <button
      type="button"
      onClick={() => setFilterType(value)}
      className={`px-2.5 py-1 rounded-lg transition-all text-xs ${
        filterType === value
          ? 'bg-white dark:bg-slate-700 text-slate-950 dark:text-white font-bold shadow-sm'
          : 'text-slate-700 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
      }`}
    >
      {label}
    </button>
  );

  return (
    <div className="glass-panel rounded-2xl p-5 flex flex-col transition-colors">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 mb-3.5">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-bold text-slate-950 dark:text-white">
            Saved Items ({items.length})
          </h2>
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              title="Refresh saved items"
              className="p-1 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          )}
        </div>
        <div className="flex items-center p-0.5 bg-slate-200/80 dark:bg-slate-800/80 rounded-xl font-medium">
          {tabBtn('All', 'all')}
          {tabBtn('Notes', 'note')}
          {tabBtn('URLs', 'url')}
        </div>
      </div>

      {/* Delete Error */}
      {deleteError && (
        <div className="mb-3 p-2.5 bg-rose-50 dark:bg-rose-500/10 border border-rose-300 dark:border-rose-500/20 rounded-xl flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-700 dark:text-rose-400 shrink-0" />
            <span className="text-rose-900 dark:text-rose-300 font-semibold">{deleteError}</span>
          </div>
          <button
            type="button"
            onClick={() => setDeleteError(null)}
            className="text-rose-700 dark:text-rose-400 font-bold ml-2"
          >
            ×
          </button>
        </div>
      )}

      {/* Search */}
      <div className="relative mb-3">
        <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          placeholder="Filter saved items..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full pl-9 pr-7 py-2 text-xs glass-input rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500/40 dark:focus:ring-sky-400/30 transition-all text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 font-medium"
        />
        {searchTerm && (
          <button
            type="button"
            onClick={() => setSearchTerm('')}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-900 font-bold"
          >
            ×
          </button>
        )}
      </div>

      {/* Items List */}
      <div className="overflow-y-auto space-y-2 max-h-[560px] pr-1">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-10">
            <Loader2 className="w-5 h-5 animate-spin mb-1.5 text-sky-500" />
            <p className="text-xs text-slate-700 dark:text-slate-400">Loading items...</p>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="text-center py-10 px-3 border border-dashed border-slate-300 dark:border-white/10 rounded-xl">
            <p className="text-xs text-slate-700 dark:text-slate-400 font-medium">
              {searchTerm ? 'No matching items found.' : 'No items saved yet.'}
            </p>
          </div>
        ) : (
          filteredItems.map((item) => {
            const isUrl = item.source_type === 'url';
            return (
              <div
                key={item.id}
                onClick={() => setSelectedItem(item)}
                className="group p-3.5 rounded-xl border border-slate-200/80 dark:border-white/[0.06] bg-white/80 dark:bg-slate-800/40 hover:bg-white dark:hover:bg-slate-800/80 transition-all cursor-pointer flex items-start justify-between gap-3 shadow-sm hover:shadow"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <span
                      className={`inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded capitalize ${
                        isUrl
                          ? 'bg-indigo-100 dark:bg-indigo-500/15 text-indigo-800 dark:text-indigo-300'
                          : 'bg-sky-100 dark:bg-sky-500/15 text-sky-800 dark:text-sky-300'
                      }`}
                    >
                      {isUrl ? <Globe className="w-2.5 h-2.5" /> : <FileText className="w-2.5 h-2.5" />}
                      {item.source_type}
                    </span>
                    <h3 className="text-xs font-bold text-slate-950 dark:text-slate-100 truncate group-hover:text-sky-700 dark:group-hover:text-sky-400 transition-colors">
                      {item.title}
                    </h3>
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-400 line-clamp-2 leading-relaxed">
                    {item.raw_content}
                  </p>
                  <div className="flex items-center gap-2 mt-1.5 text-[10px] text-slate-600 dark:text-slate-500 font-semibold">
                    <span>{formatDate(item.created_at)}</span>
                    <span>•</span>
                    <span>{item.chunk_count} chunks</span>
                  </div>
                </div>

                <div className="flex items-center gap-0.5 opacity-60 group-hover:opacity-100 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedItem(item);
                    }}
                    title="View content"
                    className="p-1.5 text-slate-600 hover:text-slate-950 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/60 rounded-lg transition-colors"
                  >
                    <Eye className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={deletingId === item.id}
                    onClick={(e) => handleDelete(item.id, e)}
                    title="Delete item"
                    className="p-1.5 text-slate-600 hover:text-rose-700 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors"
                  >
                    {deletingId === item.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-600" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Raw Content Modal */}
      {selectedItem && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="glass-panel bg-white dark:bg-slate-900/95 rounded-2xl max-w-2xl w-full max-h-[85vh] flex flex-col shadow-2xl border border-slate-200 dark:border-white/10">
            <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-white/10 flex items-center justify-between">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-950 dark:text-white truncate">
                  {selectedItem.title}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 font-medium">
                  {selectedItem.chunk_count} chunks • {formatDate(selectedItem.created_at)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto flex-1 bg-slate-50 dark:bg-slate-950/40">
              {selectedItem.url && (
                <div className="mb-3 p-2.5 bg-white dark:bg-slate-800/80 rounded-xl border border-slate-200 dark:border-white/5 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-400">Source:</span>
                  <a
                    href={selectedItem.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-sky-700 dark:text-sky-400 hover:underline flex items-center gap-1 truncate max-w-[80%] font-semibold"
                  >
                    {selectedItem.url}
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                </div>
              )}
              <div className="whitespace-pre-wrap bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-white/10 font-mono text-xs text-slate-900 dark:text-slate-200 leading-relaxed">
                {selectedItem.raw_content}
              </div>
            </div>

            <div className="p-3.5 border-t border-slate-200 dark:border-white/10 flex justify-end bg-slate-50 dark:bg-slate-950/50 rounded-b-2xl">
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                className="px-4 py-1.5 bg-slate-950 hover:bg-slate-800 dark:bg-sky-600 dark:hover:bg-sky-500 text-white rounded-xl text-xs font-bold transition-colors shadow-sm"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
