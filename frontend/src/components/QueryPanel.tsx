import React, { useState, useRef, useEffect } from 'react';
import type { ChatMessage, Citation, HealthResponse } from '../types';
import { api } from '../services/api';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Send,
  Loader2,
  SlidersHorizontal,
  AlertCircle,
  Copy,
  Check,
  Sparkles,
  RotateCcw,
  FileText,
  Globe,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  Shield,
} from 'lucide-react';

interface QueryPanelProps {
  health: HealthResponse | null;
  onOpenAdmin?: () => void;
}

const STARTER_PROMPTS = [
  'Summarize the key ideas across my saved notes',
  'What are the main topics in the knowledge base?',
  'List the most important takeaways from my saved articles',
];

export const QueryPanel: React.FC<QueryPanelProps> = ({
  health,
  onOpenAdmin,
}) => {
  const isHealthy = health?.status === 'healthy';
  const isOffline = health?.status === 'offline';
  const itemsCount = health?.items_count;
  const hasItems = Boolean(isHealthy && (itemsCount ?? 0) > 0);
  const isEmptyKb = Boolean(isHealthy && (itemsCount ?? 0) === 0);
  const [question, setQuestion] = useState('');
  const [topK, setTopK] = useState(4);
  const [minSimilarity, setMinSimilarity] = useState(0.0);
  const [showSettings, setShowSettings] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedSourcesMsgId, setExpandedSourcesMsgId] = useState<string | null>(null);
  const [selectedCitationKey, setSelectedCitationKey] = useState<string | null>(null);

  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const autoScrollRef = useRef(true);
  const msgSeqRef = useRef(0);

  const isStreamingAny = messages.some((m) => m.isStreaming);

  const handleScroll = () => {
    if (!scrollRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = scrollRef.current;
    autoScrollRef.current = scrollHeight - scrollTop - clientHeight < 60;
  };

  useEffect(() => {
    if (autoScrollRef.current && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 150)}px`;
  }, [question]);

  const handleCopy = (msgId: string, content: string) => {
    if (!content) return;
    navigator.clipboard.writeText(content);
    setCopiedId(msgId);
    setTimeout(() => setCopiedId((prev) => (prev === msgId ? null : prev)), 2000);
  };

  const handleNewChat = () => {
    if (isStreamingAny) return;
    setMessages([]);
    setExpandedSourcesMsgId(null);
    setSelectedCitationKey(null);
    setCopiedId(null);
    textareaRef.current?.focus();
  };

  const handleQuery = async (queryText?: string) => {
    const q = (queryText ?? question).trim();
    if (!q || isStreamingAny) return;

    if (!queryText) {
      setQuestion('');
    }
    setShowSettings(false);
    autoScrollRef.current = true;

    msgSeqRef.current += 1;
    const seq = msgSeqRef.current;
    const userId = `u-${seq}`;
    const assistantId = `a-${seq}`;

    const userMsg: ChatMessage = {
      id: userId,
      role: 'user',
      content: q,
    };

    const assistantMsg: ChatMessage = {
      id: assistantId,
      role: 'assistant',
      content: '',
      citations: [],
      isStreaming: true,
    };

    setMessages((prev) => [...prev, userMsg, assistantMsg]);

    try {
      await api.queryKnowledgeStream(q, topK, minSimilarity, {
        onCitations: (citations: Citation[], model: string) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId ? { ...m, citations, model_used: model } : m
            )
          );
        },
        onToken: (token: string) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId ? { ...m, content: m.content + token } : m
            )
          );
        },
        onDone: (ms: number) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? { ...m, isStreaming: false, execution_time_ms: ms }
                : m
            )
          );
        },
        onError: (err: string) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId ? { ...m, isStreaming: false, error: err } : m
            )
          );
        },
      });
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : 'Streaming failed';
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId ? { ...m, isStreaming: false, error: errMsg } : m
        )
      );
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleQuery();
    }
  };

  const fmtMs = (ms: number) =>
    ms >= 1000 ? `${(ms / 1000).toFixed(1)}s` : `${Math.round(ms)}ms`;

  const toggleSources = (msgId: string) => {
    setExpandedSourcesMsgId((prev) => (prev === msgId ? null : msgId));
    setSelectedCitationKey(null);
  };

  return (
    <div className="flex-1 flex flex-col h-full min-h-0 max-w-3xl w-full mx-auto px-4 sm:px-6">
      {/* Scrollable Chat Thread or Centered Welcome */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto min-h-0 py-6 sm:py-8 pr-1"
      >
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-2 py-8">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-slate-900 to-slate-700 dark:from-sky-500 dark:to-indigo-600 flex items-center justify-center text-white shadow-lg shadow-slate-900/10 dark:shadow-sky-500/20 mb-5">
              <Sparkles className="w-5 h-5 text-sky-300 dark:text-white" />
            </div>

            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-white">
              What would you like to know?
            </h1>

            <p className="mt-2.5 text-sm text-slate-600 dark:text-slate-400 max-w-md leading-relaxed">
              {isOffline
                ? 'Backend appears offline. Check that the API server is running and try refreshing.'
                : isEmptyKb
                  ? 'Your knowledge base is currently empty. Add notes or web articles in the Admin console to get started.'
                  : hasItems
                    ? `Ask questions across ${itemsCount} saved ${itemsCount === 1 ? 'source' : 'sources'} and get grounded answers with source citations.`
                    : 'Ask questions across your saved notes and articles and get grounded answers with source citations.'}
            </p>

            {isEmptyKb && onOpenAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="mt-5 inline-flex items-center gap-2 px-4 py-2 rounded-full bg-slate-900 dark:bg-sky-600 hover:bg-slate-800 dark:hover:bg-sky-500 text-white text-xs font-semibold shadow-sm transition-all"
              >
                <Shield className="w-3.5 h-3.5" />
                <span>Open Admin Console</span>
              </button>
            )}

            {hasItems && (
              <div className="mt-7 flex flex-wrap items-center justify-center gap-2 max-w-xl">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => handleQuery(prompt)}
                    className="px-3.5 py-2 rounded-full text-xs font-medium bg-white/75 dark:bg-slate-900/60 hover:bg-white dark:hover:bg-slate-800/90 text-slate-700 dark:text-slate-300 border border-slate-200/80 dark:border-white/[0.08] shadow-sm hover:shadow transition-all text-left"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-6 pb-4">
            {messages.map((msg) => {
              if (msg.role === 'user') {
                return (
                  <div key={msg.id} className="flex justify-end">
                    <div className="max-w-[85%] sm:max-w-[78%] px-4 py-2.5 rounded-2xl rounded-br-md bg-slate-900 dark:bg-sky-600 text-white text-sm leading-relaxed shadow-sm whitespace-pre-wrap">
                      {msg.content}
                    </div>
                  </div>
                );
              }

              const citations = msg.citations ?? [];
              const sourcesOpen = expandedSourcesMsgId === msg.id;

              return (
                <div key={msg.id} className="flex items-start gap-3">
                  <div className="w-7 h-7 rounded-xl bg-gradient-to-br from-slate-900 to-slate-700 dark:from-sky-500 dark:to-indigo-600 flex items-center justify-center text-white shrink-0 mt-1 shadow-sm">
                    <Sparkles className="w-3.5 h-3.5 text-sky-300 dark:text-white" />
                  </div>

                  <div className="min-w-0 flex-1 space-y-2.5">
                    <div className="rounded-2xl rounded-tl-md bg-white/75 dark:bg-slate-900/65 backdrop-blur-md border border-slate-200/75 dark:border-white/[0.07] px-4 sm:px-5 py-3.5 sm:py-4 shadow-sm">
                      {msg.error ? (
                        <div className="flex items-start gap-2.5 text-xs text-rose-700 dark:text-rose-300">
                          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                          <div>
                            <p className="font-semibold">Unable to answer query</p>
                            <p className="mt-0.5 opacity-90">{msg.error}</p>
                          </div>
                        </div>
                      ) : msg.isStreaming && !msg.content ? (
                        <div className="flex items-center gap-2.5 py-1 text-xs text-slate-500 dark:text-slate-400 font-medium">
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-500" />
                          <span>Searching knowledge base & composing answer...</span>
                        </div>
                      ) : !msg.isStreaming && !msg.content ? (
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          No answer content was returned for this query. Please try again.
                        </p>
                      ) : (
                        <div className="text-[14px] text-slate-800 dark:text-slate-100 leading-relaxed">
                          <ReactMarkdown
                            remarkPlugins={[remarkGfm]}
                            components={{
                              p: ({ children }) => (
                                <p className="mb-3.5 leading-relaxed text-slate-800 dark:text-slate-100 last:mb-0">
                                  {children}
                                </p>
                              ),
                              h1: ({ children }) => (
                                <h1 className="text-base font-bold text-slate-950 dark:text-white mt-5 mb-2.5 border-b border-slate-200 dark:border-white/10 pb-1.5">
                                  {children}
                                </h1>
                              ),
                              h2: ({ children }) => (
                                <h2 className="text-[15px] font-bold text-slate-950 dark:text-white mt-4 mb-2">
                                  {children}
                                </h2>
                              ),
                              h3: ({ children }) => (
                                <h3 className="text-sm font-semibold text-slate-950 dark:text-white mt-3.5 mb-1.5">
                                  {children}
                                </h3>
                              ),
                              ul: ({ children }) => (
                                <ul className="my-3 space-y-1.5 list-disc list-outside pl-4 text-slate-800 dark:text-slate-100">
                                  {children}
                                </ul>
                              ),
                              ol: ({ children }) => (
                                <ol className="my-3 space-y-1.5 list-decimal list-outside pl-4 text-slate-800 dark:text-slate-100">
                                  {children}
                                </ol>
                              ),
                              li: ({ children }) => (
                                <li className="leading-relaxed pl-1 text-slate-800 dark:text-slate-100">
                                  {children}
                                </li>
                              ),
                              strong: ({ children }) => (
                                <strong className="font-semibold text-slate-950 dark:text-white">
                                  {children}
                                </strong>
                              ),
                              em: ({ children }) => (
                                <em className="italic text-slate-700 dark:text-slate-200">
                                  {children}
                                </em>
                              ),
                              blockquote: ({ children }) => (
                                <blockquote className="my-3.5 pl-3.5 border-l-2 border-sky-500 bg-sky-50/70 dark:bg-sky-500/10 py-2 pr-3 rounded-r-xl italic text-slate-700 dark:text-slate-200">
                                  {children}
                                </blockquote>
                              ),
                              code: ({ className, children, ...props }) => {
                                const isInline = !className;
                                if (isInline) {
                                  return (
                                    <code
                                      className="bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-sky-300 font-medium px-1.5 py-0.5 rounded text-[12px] font-mono border border-slate-200 dark:border-white/5"
                                      {...props}
                                    >
                                      {children}
                                    </code>
                                  );
                                }
                                return (
                                  <code className={className} {...props}>
                                    {children}
                                  </code>
                                );
                              },
                              pre: ({ children }) => (
                                <div className="relative my-3.5 overflow-x-auto rounded-xl bg-slate-950 p-3.5 text-xs text-slate-100 font-mono shadow-sm border border-slate-800">
                                  <pre>{children}</pre>
                                </div>
                              ),
                              table: ({ children }) => (
                                <div className="my-3.5 overflow-x-auto rounded-xl border border-slate-200 dark:border-white/10">
                                  <table className="min-w-full text-xs divide-y divide-slate-200 dark:divide-white/10">
                                    {children}
                                  </table>
                                </div>
                              ),
                              th: ({ children }) => (
                                <th className="bg-slate-100 dark:bg-slate-800/80 px-3 py-2 text-left font-semibold text-slate-950 dark:text-white text-xs">
                                  {children}
                                </th>
                              ),
                              td: ({ children }) => (
                                <td className="px-3 py-2 border-t border-slate-100 dark:border-white/5 text-slate-800 dark:text-slate-200 text-xs">
                                  {children}
                                </td>
                              ),
                            }}
                          >
                            {msg.content}
                          </ReactMarkdown>
                          {msg.isStreaming && (
                            <span className="inline-block w-1.5 h-4 ml-1 bg-sky-500 dark:bg-sky-400 animate-pulse align-middle rounded-full" />
                          )}
                        </div>
                      )}
                    </div>

                    {/* Subtle Footer Meta & Citations */}
                    {!msg.isStreaming && msg.content && !msg.error && (
                      <div className="space-y-2 px-1">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                          <button
                            type="button"
                            onClick={() => handleCopy(msg.id, msg.content)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-white/80 dark:hover:bg-slate-800/80 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors font-medium"
                          >
                            {copiedId === msg.id ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-500" />
                                <span className="text-emerald-600 dark:text-emerald-400">Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>

                          {citations.length > 0 && (
                            <button
                              type="button"
                              onClick={() => toggleSources(msg.id)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-white/80 dark:hover:bg-slate-800/80 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors font-medium"
                            >
                              <span>
                                Sources ({citations.length})
                              </span>
                              {sourcesOpen ? (
                                <ChevronUp className="w-3 h-3" />
                              ) : (
                                <ChevronDown className="w-3 h-3" />
                              )}
                            </button>
                          )}

                          {typeof msg.execution_time_ms === 'number' && msg.execution_time_ms > 0 && (
                            <span className="font-mono text-[10px] text-slate-400 dark:text-slate-500">
                              {fmtMs(msg.execution_time_ms)}
                            </span>
                          )}
                        </div>

                        {sourcesOpen && citations.length > 0 && (
                          <div className="space-y-2 pt-1">
                            <div className="flex flex-wrap gap-1.5">
                              {citations.map((cit, idx) => {
                                const citKey = `${msg.id}-${cit.chunk_id}-${idx}`;
                                const isSelected = selectedCitationKey === citKey;
                                const isUrl = cit.source_type === 'url';
                                return (
                                  <button
                                    key={citKey}
                                    type="button"
                                    onClick={() =>
                                      setSelectedCitationKey(isSelected ? null : citKey)
                                    }
                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border transition-all ${
                                      isSelected
                                        ? 'bg-slate-900 dark:bg-sky-600 text-white border-transparent shadow-sm'
                                        : 'bg-white/80 dark:bg-slate-900/70 text-slate-700 dark:text-slate-300 border-slate-200/80 dark:border-white/[0.08] hover:border-slate-300 dark:hover:border-white/20'
                                    }`}
                                  >
                                    {isUrl ? (
                                      <Globe className="w-3 h-3 shrink-0 opacity-75" />
                                    ) : (
                                      <FileText className="w-3 h-3 shrink-0 opacity-75" />
                                    )}
                                    <span className="truncate max-w-[180px]">{cit.item_title}</span>
                                    <span className="opacity-65 font-mono text-[10px]">
                                      {Math.round(cit.similarity_score * 100)}%
                                    </span>
                                  </button>
                                );
                              })}
                            </div>

                            {selectedCitationKey &&
                              citations.map((cit, idx) => {
                                const citKey = `${msg.id}-${cit.chunk_id}-${idx}`;
                                if (citKey !== selectedCitationKey) return null;
                                return (
                                  <div
                                    key={`preview-${citKey}`}
                                    className="p-3 rounded-xl bg-white/85 dark:bg-slate-900/80 border border-slate-200/80 dark:border-white/[0.08] text-xs space-y-1.5 shadow-sm"
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="font-semibold text-slate-900 dark:text-white truncate">
                                        {cit.item_title}
                                      </span>
                                      {cit.url && (
                                        <a
                                          href={cit.url}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400 hover:underline shrink-0 font-medium"
                                        >
                                          <span>Open</span>
                                          <ExternalLink className="w-3 h-3" />
                                        </a>
                                      )}
                                    </div>
                                    <p className="text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                                      {cit.snippet}
                                    </p>
                                  </div>
                                );
                              })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom Anchored Composer */}
      <div className="shrink-0 pt-2 pb-4 sm:pb-6 relative">
        {/* Retrieval Tuning Popover */}
        {showSettings && (
          <div className="mb-2.5 p-3.5 glass-panel rounded-2xl space-y-3 text-xs shadow-lg">
            <div className="flex items-center justify-between gap-4">
              <span className="text-slate-700 dark:text-slate-300 font-semibold">
                Retrieved Chunks: {topK}
              </span>
              <input
                type="range"
                min="1"
                max="8"
                value={topK}
                onChange={(e) => setTopK(Number(e.target.value))}
                className="w-36 accent-sky-600"
              />
            </div>
            <div className="flex items-center justify-between gap-4 pt-2.5 border-t border-slate-200/70 dark:border-white/[0.06]">
              <span className="text-slate-700 dark:text-slate-300 font-semibold">
                Min Similarity: {Math.round(minSimilarity * 100)}%
              </span>
              <input
                type="range"
                min="0.0"
                max="0.8"
                step="0.05"
                value={minSimilarity}
                onChange={(e) => setMinSimilarity(Number(e.target.value))}
                className="w-36 accent-sky-600"
              />
            </div>
          </div>
        )}

        <div className="glass-panel rounded-2xl p-2 pl-4 flex items-end gap-2 shadow-lg focus-within:ring-2 focus-within:ring-sky-500/30 dark:focus-within:ring-sky-400/25 transition-all">
          <textarea
            ref={textareaRef}
            rows={1}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask a question about your knowledge base..."
            className="flex-1 py-2 bg-transparent border-0 focus:outline-none text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 resize-none max-h-[150px] leading-relaxed"
          />

          <div className="flex items-center gap-1 shrink-0 pb-0.5">
            {messages.length > 0 && (
              <button
                type="button"
                disabled={isStreamingAny}
                onClick={handleNewChat}
                title="New conversation"
                className="p-2 rounded-xl text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/80 disabled:opacity-40 transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowSettings((prev) => !prev)}
              title={`Search tuning (Top-${topK}, ${Math.round(minSimilarity * 100)}% min)`}
              className={`p-2 rounded-xl transition-colors ${
                showSettings
                  ? 'bg-slate-900 dark:bg-sky-600 text-white'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/80'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>

            <button
              type="button"
              disabled={isStreamingAny || !question.trim()}
              onClick={() => handleQuery()}
              title="Send message"
              className="w-9 h-9 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-sky-600 dark:hover:bg-sky-500 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 dark:disabled:text-slate-600 text-white flex items-center justify-center transition-all shadow-sm cursor-pointer disabled:cursor-not-allowed"
            >
              {isStreamingAny ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        <p className="mt-2 text-center text-[11px] text-slate-400 dark:text-slate-500">
          Answers are grounded in your saved knowledge base · Press Enter to send
        </p>
      </div>
    </div>
  );
};
