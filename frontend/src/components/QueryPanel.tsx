import React, { useState, useRef, useEffect } from 'react';
import type { QueryResponse, Citation } from '../types';
import { api } from '../services/api';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Send, Loader2, SlidersHorizontal, AlertCircle, Copy, Check } from 'lucide-react';

interface QueryPanelProps { hasItems: boolean; }

export const QueryPanel: React.FC<QueryPanelProps> = ({ hasItems }) => {
  const [question, setQuestion] = useState('');
  const [topK, setTopK] = useState(4);
  const [minSimilarity, setMinSimilarity] = useState(0.0);
  const [showSettings, setShowSettings] = useState(false);
  const [loading, setLoading] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [currentResult, setCurrentResult] = useState<QueryResponse | null>(null);
  const [copied, setCopied] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);
  const autoScrollRef = useRef(true);

  const handleScroll = () => {
    if (!scrollRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = scrollRef.current;
    autoScrollRef.current = scrollHeight - scrollTop - clientHeight < 40;
  };

  useEffect(() => {
    if (isStreaming && autoScrollRef.current && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [currentResult?.answer, isStreaming]);

  const handleCopy = () => {
    if (!currentResult?.answer) return;
    navigator.clipboard.writeText(currentResult.answer);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleQuery = async (queryText?: string) => {
    const q = (queryText || question).trim();
    if (!q) return;
    setLoading(true); setIsStreaming(true); setError(null); setCopied(false);
    autoScrollRef.current = true;
    setCurrentResult({ question: q, answer: '', citations: [], retrieval_count: 0, model_used: '', execution_time_ms: 0 });

    try {
      await api.queryKnowledgeStream(q, topK, minSimilarity, {
        onCitations: (citations: Citation[], model: string) => {
          setLoading(false);
          setCurrentResult(prev => prev ? { ...prev, citations, retrieval_count: citations.length, model_used: model } : prev);
        },
        onToken: (token: string) => {
          setLoading(false);
          setCurrentResult(prev => prev ? { ...prev, answer: prev.answer + token } : prev);
        },
        onDone: (ms: number) => {
          setIsStreaming(false); setLoading(false);
          setCurrentResult(prev => prev ? { ...prev, execution_time_ms: ms } : prev);
        },
        onError: (err: string) => { setIsStreaming(false); setLoading(false); setError(err); },
      });
    } catch (err: any) { setIsStreaming(false); setLoading(false); setError(err.message || 'Streaming failed'); }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleQuery(); }
  };

  const fmtMs = (ms: number) => ms >= 1000 ? `${(ms / 1000).toFixed(1)}s` : `${Math.round(ms)}ms`;

  return (
    <div className="glass-panel rounded-2xl p-5 flex flex-col h-full space-y-4 transition-colors">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-bold text-slate-950 dark:text-white">Ask Knowledge Base</h2>
        <button
          type="button"
          onClick={() => setShowSettings(!showSettings)}
          className={`flex items-center gap-1.5 px-3 py-1 rounded-xl border text-xs font-semibold transition-all ${
            showSettings
              ? 'bg-slate-950 dark:bg-sky-600 text-white border-transparent shadow-xs'
              : 'bg-white dark:bg-slate-800/80 text-slate-800 dark:text-slate-300 border-slate-300 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-slate-700'
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>Top-{topK}</span>
        </button>
      </div>

      {/* Settings */}
      {showSettings && (
        <div className="p-4 bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-white/5 rounded-xl space-y-3 text-xs">
          <div className="flex items-center justify-between gap-3">
            <span className="text-slate-900 dark:text-slate-300 font-semibold">Retrieved Chunks: {topK}</span>
            <input type="range" min="1" max="8" value={topK} onChange={(e) => setTopK(Number(e.target.value))} className="w-32 accent-sky-600" />
          </div>
          <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-white/5">
            <span className="text-slate-900 dark:text-slate-300 font-semibold">Min Similarity: {Math.round(minSimilarity * 100)}%</span>
            <input type="range" min="0.0" max="0.8" step="0.05" value={minSimilarity} onChange={(e) => setMinSimilarity(Number(e.target.value))} className="w-32 accent-sky-600" />
          </div>
        </div>
      )}

      {/* Input */}
      <div className="relative">
        <textarea
          rows={2}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ask a question about your saved notes or URLs..."
          className="w-full pl-3.5 pr-20 py-2.5 text-sm glass-input rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500/40 dark:focus:ring-sky-400/30 transition-all text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 resize-none font-medium"
        />
        <button
          type="button"
          disabled={loading || isStreaming || !question.trim()}
          onClick={() => handleQuery()}
          className="absolute right-2 bottom-2.5 px-3 py-1.5 bg-slate-950 hover:bg-slate-800 dark:bg-sky-600 dark:hover:bg-sky-500 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 dark:disabled:text-slate-600 text-white font-bold text-xs rounded-lg transition-all flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
        >
          {loading || isStreaming ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3 h-3" />}
          <span>{isStreaming ? 'Streaming...' : 'Ask'}</span>
        </button>
      </div>

      {/* Error */}
      {error && (
        <div className="p-3 bg-rose-50 dark:bg-rose-500/10 border border-rose-300 dark:border-rose-500/20 rounded-xl flex items-start gap-2 text-xs">
          <AlertCircle className="w-4 h-4 text-rose-700 dark:text-rose-400 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-rose-900 dark:text-rose-300">Query Failed</p>
            <p className="text-rose-800 dark:text-rose-300 mt-0.5">{error}</p>
          </div>
        </div>
      )}

      {/* Answer Area */}
      <div ref={scrollRef} onScroll={handleScroll} className="flex-1 overflow-y-auto space-y-4 pr-1">
        {(loading || isStreaming) && !currentResult?.answer && (
          <div className="p-8 border border-slate-200 dark:border-white/10 rounded-2xl flex flex-col items-center justify-center text-center space-y-2 bg-white/60 dark:bg-slate-900/40">
            <Loader2 className="w-6 h-6 animate-spin text-sky-500" />
            <p className="text-xs text-slate-800 dark:text-slate-400 font-semibold">Searching knowledge vectors & generating answer...</p>
          </div>
        )}

        {currentResult?.answer && (
          <div className="space-y-4">
            <div className="p-5 sm:p-6 bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-white/10 rounded-2xl shadow-xs space-y-4">
              {/* Meta bar */}
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-white/5">
                <span className="text-[11px] font-black uppercase tracking-wider text-slate-900 dark:text-slate-100">Answer</span>
                <div className="flex items-center gap-2">
                  {currentResult.execution_time_ms > 0 && (
                    <span className="text-[11px] bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-300 px-2 py-0.5 rounded-md font-mono font-semibold">
                      {fmtMs(currentResult.execution_time_ms)}
                    </span>
                  )}
                  <button
                    onClick={handleCopy}
                    className="flex items-center gap-1 text-[11px] text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 px-2.5 py-1 rounded-lg transition-colors border border-slate-200 dark:border-white/5 font-semibold"
                  >
                    {copied ? <><Check className="w-3 h-3 text-emerald-600" /><span className="text-emerald-700 dark:text-emerald-400">Copied</span></> : <><Copy className="w-3 h-3" /><span>Copy</span></>}
                  </button>
                </div>
              </div>

              {/* Markdown Content */}
              <div className="text-sm text-slate-900 dark:text-slate-100 leading-relaxed">
                <ReactMarkdown
                  remarkPlugins={[remarkGfm]}
                  components={{
                    p: ({ children }) => <p className="mb-4 leading-relaxed text-slate-900 dark:text-slate-100 last:mb-0">{children}</p>,
                    h1: ({ children }) => <h1 className="text-lg font-black text-slate-950 dark:text-white mt-6 mb-3 border-b border-slate-200 dark:border-white/10 pb-2">{children}</h1>,
                    h2: ({ children }) => <h2 className="text-base font-black text-slate-950 dark:text-white mt-5 mb-2.5">{children}</h2>,
                    h3: ({ children }) => <h3 className="text-sm font-bold text-slate-950 dark:text-white mt-4 mb-2">{children}</h3>,
                    ul: ({ children }) => <ul className="my-3.5 space-y-2 list-disc list-outside pl-4 text-slate-900 dark:text-slate-100">{children}</ul>,
                    ol: ({ children }) => <ol className="my-3.5 space-y-2 list-decimal list-outside pl-4 text-slate-900 dark:text-slate-100">{children}</ol>,
                    li: ({ children }) => <li className="leading-relaxed pl-1 text-slate-900 dark:text-slate-100">{children}</li>,
                    strong: ({ children }) => <strong className="font-black text-slate-950 dark:text-white">{children}</strong>,
                    em: ({ children }) => <em className="italic text-slate-800 dark:text-slate-200">{children}</em>,
                    blockquote: ({ children }) => (
                      <blockquote className="my-4 pl-4 border-l-[3px] border-sky-600 dark:border-sky-500 bg-sky-50 dark:bg-sky-500/10 py-2.5 pr-3 rounded-r-xl italic text-slate-800 dark:text-slate-200">
                        {children}
                      </blockquote>
                    ),
                    code: ({ className, children, ...props }) => {
                      const isInline = !className;
                      if (isInline) {
                        return (
                          <code className="bg-slate-200 dark:bg-slate-800 text-slate-950 dark:text-sky-300 font-bold px-1.5 py-0.5 rounded text-[12px] font-mono border border-slate-300 dark:border-white/5" {...props}>
                            {children}
                          </code>
                        );
                      }
                      return <code className={className} {...props}>{children}</code>;
                    },
                    pre: ({ children }) => (
                      <div className="relative my-4 overflow-x-auto rounded-xl bg-slate-950 p-4 text-xs text-slate-100 font-mono shadow-md border border-slate-800">
                        <pre>{children}</pre>
                      </div>
                    ),
                    table: ({ children }) => (
                      <div className="my-4 overflow-x-auto rounded-xl border border-slate-200 dark:border-white/10 shadow-xs">
                        <table className="min-w-full text-xs divide-y divide-slate-200 dark:divide-white/10">{children}</table>
                      </div>
                    ),
                    th: ({ children }) => <th className="bg-slate-100 dark:bg-slate-800/80 px-3.5 py-2.5 text-left font-black text-slate-950 dark:text-white text-xs">{children}</th>,
                    td: ({ children }) => <td className="px-3.5 py-2.5 border-t border-slate-100 dark:border-white/5 text-slate-900 dark:text-slate-200 text-xs">{children}</td>,
                  }}
                >
                  {currentResult.answer}
                </ReactMarkdown>
                {isStreaming && (
                  <span className="inline-block w-1.5 h-4 ml-1.5 bg-sky-500 dark:bg-sky-400 animate-pulse align-middle shadow-[0_0_8px_rgba(56,189,248,0.8)]" />
                )}
              </div>
            </div>
          </div>
        )}

        {!loading && !isStreaming && currentResult && !currentResult.answer && !error && (
          <div className="text-center py-8 px-4 border border-dashed border-slate-300 dark:border-white/10 rounded-2xl">
            <p className="text-xs text-slate-700 dark:text-slate-400 font-semibold">
              No answer content was returned for this query. Please try again.
            </p>
          </div>
        )}

        {!currentResult && !loading && (
          <div className="text-center py-10 px-4 border border-dashed border-slate-300 dark:border-white/10 rounded-2xl">
            <p className="text-xs text-slate-700 dark:text-slate-400 font-semibold">
              {hasItems ? 'Type your question above and press Ask or Enter.' : 'Save notes or URLs on the left to start querying.'}
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
