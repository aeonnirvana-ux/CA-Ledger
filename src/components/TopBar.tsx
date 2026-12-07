import React, { useEffect, useRef, useState } from 'react';
import { Menu, Search, X } from 'lucide-react';
import { api } from '../api';
import type { ClientRecord, ComplianceTask, GlobalSearchResult, TabKey } from '../types';
import { TaskStatusBadge } from './StatusBadge';

interface TopBarProps {
  activeTab: TabKey;
  onOpenMobileMenu: () => void;
  onJumpToClient: (client: ClientRecord) => void;
  onJumpToVault: (clientId: number) => void;
  onJumpToTask: (task: ComplianceTask) => void;
  primaryAction?: {
    label: string;
    onClick: () => void;
  };
}

const TAB_TITLES: Record<TabKey, { section: string; title: string }> = {
  dashboard: { section: 'Overview', title: 'Compliance & Deadline Dashboard' },
  clients: { section: 'Directory', title: 'Client Master Directory' },
  compliance: { section: 'Statutory Filings', title: 'Filing & Compliance Tracker' },
  vault: { section: 'Security Vault', title: 'Encrypted Client Document Vault' },
  billing: { section: 'Receivables', title: 'Fee Billing & Retainer Tracker' },
};

export function TopBar({
  activeTab,
  onOpenMobileMenu,
  onJumpToClient,
  onJumpToVault,
  onJumpToTask,
  primaryAction,
}: TopBarProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GlobalSearchResult | null>(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults(null);
      setOpen(false);
      return;
    }

    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const data = await api.globalSearch(trimmed);
        setResults(data);
        setOpen(true);
      } catch {
        setResults(null);
      } finally {
        setLoading(false);
      }
    }, 180);

    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const meta = TAB_TITLES[activeTab];

  return (
    <header className="sticky top-0 z-30 h-16 apple-glass border-b border-slate-200/70 px-4 lg:px-8 flex items-center justify-between gap-4 shrink-0">
      {/* Left: Mobile Trigger & Contextual Title */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="lg:hidden p-2 -ml-2 rounded-xl text-slate-600 hover:bg-slate-900/5 hover:text-slate-900"
        >
          <Menu className="w-5 h-5" />
        </button>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[11.5px] font-medium text-slate-500">
            <span className="hidden sm:inline">LedgerGuard CA</span>
            <span className="hidden sm:inline" aria-hidden="true">/</span>
            <span>{meta.section}</span>
          </div>
          <h1 className="text-[15px] sm:text-[17px] font-bold text-[#1D1D1F] truncate leading-tight">
            {meta.title}
          </h1>
        </div>
      </div>

      {/* Right: Apple Spotlight-Style Quick Search + Vibrant Blue Primary Action */}
      <div className="flex items-center gap-3 shrink-0">
        <div ref={containerRef} className="relative w-40 sm:w-64 md:w-80">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            ref={searchInputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={() => {
              if (results) setOpen(true);
            }}
            placeholder="Search Client, PAN, GSTIN..."
            aria-label="Quick search by Client Name, PAN, or GSTIN"
            className="w-full h-9 pl-9 pr-12 text-xs sm:text-sm bg-slate-900/[0.045] border border-slate-900/[0.08] rounded-xl text-[#1D1D1F] placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/25 focus:border-[#007AFF]/50 transition-all"
          />
          {query ? (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setResults(null);
                setOpen(false);
              }}
              aria-label="Clear quick search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          ) : (
            <kbd className="hidden md:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono text-slate-400 bg-white/80 border border-slate-200/80 rounded-md absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
              ⌘K
            </kbd>
          )}

          {open && results && (
            <div
              role="region"
              aria-label="Quick search results"
              className="absolute right-0 mt-2 w-[370px] max-w-[92vw] bg-white/95 backdrop-blur-xl border border-slate-200/80 rounded-2xl shadow-xl overflow-hidden z-50"
            >
              {loading && (
                <p className="px-4 py-3 text-xs text-slate-500">Searching clients &amp; filings...</p>
              )}

              {!loading && results.clients.length === 0 && results.tasks.length === 0 && (
                <p className="px-4 py-4 text-xs text-slate-500">
                  No matching client, PAN, or GSTIN found for &ldquo;{query}&rdquo;.
                </p>
              )}

              {results.clients.length > 0 && (
                <div className="border-b border-slate-100">
                  <div className="px-4 py-2 bg-slate-50/90 text-[11px] font-semibold text-slate-500">
                    Clients ({results.clients.length})
                  </div>
                  <ul className="divide-y divide-slate-100 max-h-56 overflow-y-auto">
                    {results.clients.map((c) => (
                      <li key={c.id} className="px-4 py-2.5 hover:bg-blue-50/50 flex items-center justify-between gap-2 transition-colors">
                        <button
                          type="button"
                          onClick={() => {
                            onJumpToClient(c);
                            setOpen(false);
                          }}
                          className="text-left min-w-0 flex-1"
                        >
                          <p className="text-xs font-semibold text-[#1D1D1F] truncate">
                            {c.client_name}
                          </p>
                          <p className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5 truncate">
                            {c.client_code} · PAN {c.pan_number}
                            {c.gstin ? ` · ${c.gstin}` : ''}
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onJumpToVault(c.id);
                            setOpen(false);
                          }}
                          className="px-2.5 py-1 text-[11px] font-semibold text-[#AF52DE] bg-purple-50 border border-purple-200/70 rounded-lg hover:bg-purple-100 whitespace-nowrap shrink-0"
                        >
                          Vault
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {results.tasks.length > 0 && (
                <div>
                  <div className="px-4 py-2 bg-slate-50/90 text-[11px] font-semibold text-slate-500">
                    Compliance Filings ({results.tasks.length})
                  </div>
                  <ul className="divide-y divide-slate-100 max-h-44 overflow-y-auto">
                    {results.tasks.map((t) => (
                      <li key={t.id}>
                        <button
                          type="button"
                          onClick={() => {
                            onJumpToTask(t);
                            setOpen(false);
                          }}
                          className="w-full px-4 py-2.5 hover:bg-blue-50/50 flex items-center justify-between gap-2 text-left transition-colors"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-[#1D1D1F] truncate">
                              {t.filing_type} · {t.client_name}
                            </p>
                            <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                              {t.period} · Due {t.due_date}
                            </p>
                          </div>
                          <TaskStatusBadge status={t.status} />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>

        {primaryAction && (
          <button
            type="button"
            onClick={primaryAction.onClick}
            className="hidden sm:inline-flex items-center h-9 px-4 rounded-xl bg-gradient-to-b from-[#0A84FF] to-[#007AFF] text-white text-[13px] font-semibold shadow-sm hover:brightness-105 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF] focus-visible:ring-offset-2"
          >
            {primaryAction.label}
          </button>
        )}
      </div>
    </header>
  );
}
