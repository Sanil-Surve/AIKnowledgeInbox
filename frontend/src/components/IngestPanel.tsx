import React, { useState } from 'react';
import { api, ApiError } from '../services/api';
import type { IngestResponse } from '../types';
import { FileText, Globe, Loader2, CheckCircle2, AlertCircle } from 'lucide-react';

interface IngestPanelProps {
  onIngestSuccess: (result: IngestResponse) => void;
  onAuthError?: () => void;
}

const inputCls =
  'w-full px-3.5 py-2.5 text-sm glass-input rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500/40 dark:focus:ring-sky-400/30 transition-all text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 font-medium';

export const IngestPanel: React.FC<IngestPanelProps> = ({ onIngestSuccess, onAuthError }) => {
  const [activeTab, setActiveTab] = useState<'note' | 'url'>('note');
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [urlAddress, setUrlAddress] = useState('');
  const [urlTitle, setUrlTitle] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSubmitNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteContent.trim()) return;
    setLoading(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await api.ingestNote(noteContent, noteTitle);
      setSuccessMsg(`Added "${res.title}" (${res.chunks_created} chunks)`);
      setNoteTitle('');
      setNoteContent('');
      onIngestSuccess(res);
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        onAuthError?.();
        return;
      }
      setError(err instanceof Error ? err.message : 'Failed to save note');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlAddress.trim()) return;
    setLoading(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await api.ingestUrl(urlAddress, urlTitle);
      setSuccessMsg(`Added "${res.title}" (${res.chunks_created} chunks)`);
      setUrlAddress('');
      setUrlTitle('');
      onIngestSuccess(res);
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        onAuthError?.();
        return;
      }
      setError(err instanceof Error ? err.message : 'Failed to ingest URL');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="glass-panel rounded-2xl p-5 transition-colors">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-sm font-bold text-slate-950 dark:text-white">Ingest Content</h2>

        <div className="flex p-0.5 bg-slate-200/80 dark:bg-slate-800/80 rounded-xl text-xs font-medium">
          {(['note', 'url'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => {
                setActiveTab(tab);
                setError(null);
              }}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-lg transition-all capitalize ${
                activeTab === tab
                  ? 'bg-white dark:bg-slate-700 text-slate-950 dark:text-white shadow-sm font-bold'
                  : 'text-slate-700 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
              }`}
            >
              {tab === 'note' ? <FileText className="w-3.5 h-3.5" /> : <Globe className="w-3.5 h-3.5" />}
              {tab === 'note' ? 'Note' : 'URL'}
            </button>
          ))}
        </div>
      </div>

      {/* Success */}
      {successMsg && (
        <div className="mb-3.5 p-2.5 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-300 dark:border-emerald-500/20 rounded-xl flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
            <span className="text-emerald-900 dark:text-emerald-300 font-semibold">{successMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMsg(null)}
            className="text-emerald-700 dark:text-emerald-400 font-bold ml-2"
          >
            ×
          </button>
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="mb-3.5 p-2.5 bg-rose-50 dark:bg-rose-500/10 border border-rose-300 dark:border-rose-500/20 rounded-xl flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-700 dark:text-rose-400 shrink-0" />
            <span className="text-rose-900 dark:text-rose-300 font-semibold">{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError(null)}
            className="text-rose-700 dark:text-rose-400 font-bold ml-2"
          >
            ×
          </button>
        </div>
      )}

      {/* Note Form */}
      {activeTab === 'note' ? (
        <form onSubmit={handleSubmitNote} className="space-y-3">
          <input
            type="text"
            placeholder="Title (optional)"
            value={noteTitle}
            onChange={(e) => setNoteTitle(e.target.value)}
            className={inputCls}
          />
          <textarea
            rows={6}
            placeholder="Write or paste note content here..."
            value={noteContent}
            onChange={(e) => setNoteContent(e.target.value)}
            required
            className={`${inputCls} resize-y`}
          />
          <button
            type="submit"
            disabled={loading || !noteContent.trim()}
            className="w-full py-2.5 px-4 bg-slate-950 hover:bg-slate-800 dark:bg-sky-600 dark:hover:bg-sky-500 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 dark:disabled:text-slate-600 text-white font-bold text-xs rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed shadow-sm"
          >
            {loading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Processing...</span>
              </>
            ) : (
              <span>Save Note</span>
            )}
          </button>
        </form>
      ) : (
        <form onSubmit={handleSubmitUrl} className="space-y-3">
          <input
            type="url"
            placeholder="https://example.com/article"
            value={urlAddress}
            onChange={(e) => setUrlAddress(e.target.value)}
            required
            className={inputCls}
          />
          <input
            type="text"
            placeholder="Custom title (optional)"
            value={urlTitle}
            onChange={(e) => setUrlTitle(e.target.value)}
            className={inputCls}
          />
          <button
            type="submit"
            disabled={loading || !urlAddress.trim()}
            className="w-full py-2.5 px-4 bg-slate-950 hover:bg-slate-800 dark:bg-sky-600 dark:hover:bg-sky-500 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 dark:disabled:text-slate-600 text-white font-bold text-xs rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed shadow-sm"
          >
            {loading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Fetching & Indexing...</span>
              </>
            ) : (
              <span>Fetch & Save URL</span>
            )}
          </button>
        </form>
      )}
    </div>
  );
};
