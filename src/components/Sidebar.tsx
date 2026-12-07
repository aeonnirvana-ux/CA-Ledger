import React from 'react';
import {
  Building2,
  ClipboardCheck,
  FolderLock,
  IndianRupee,
  LayoutDashboard,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { TabKey } from '../types';

interface SidebarProps {
  activeTab: TabKey;
  onSelectTab: (tab: TabKey) => void;
  urgentCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{
  key: TabKey;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  iconGradient: string;
  activeBg: string;
  activeText: string;
}> = [
  {
    key: 'dashboard',
    label: 'Dashboard',
    subtitle: 'Compliance & Deadlines',
    icon: LayoutDashboard,
    iconGradient: 'from-[#0A84FF] to-[#007AFF]',
    activeBg: 'bg-[#007AFF]/10',
    activeText: 'text-[#0066D6]',
  },
  {
    key: 'clients',
    label: 'Client Directory',
    subtitle: 'PAN, GSTIN & Retainers',
    icon: Building2,
    iconGradient: 'from-[#6E6CE8] to-[#5856D6]',
    activeBg: 'bg-[#5856D6]/10',
    activeText: 'text-[#4B49C6]',
  },
  {
    key: 'compliance',
    label: 'Filing Tracker',
    subtitle: 'GST, ITR, TDS & ROC',
    icon: ClipboardCheck,
    iconGradient: 'from-[#FFAB2E] to-[#FF9500]',
    activeBg: 'bg-[#FF9500]/12',
    activeText: 'text-[#C96B00]',
  },
  {
    key: 'vault',
    label: 'Document Vault',
    subtitle: 'PAN-Locked Client Files',
    icon: FolderLock,
    iconGradient: 'from-[#C16EF0] to-[#AF52DE]',
    activeBg: 'bg-[#AF52DE]/10',
    activeText: 'text-[#8C32BC]',
  },
  {
    key: 'billing',
    label: 'Fee Billing',
    subtitle: 'Invoices & Receivables',
    icon: IndianRupee,
    iconGradient: 'from-[#34D399] to-[#10B981]',
    activeBg: 'bg-emerald-500/12',
    activeText: 'text-emerald-700',
  },
];

export function Sidebar({
  activeTab,
  onSelectTab,
  urgentCount,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const handleSelect = (tab: TabKey) => {
    onSelectTab(tab);
    onCloseMobile();
  };

  const navContent = (
    <div className="flex flex-col h-full apple-glass text-[#1D1D1F] w-[272px] shrink-0 border-r border-slate-200/80">
      {/* macOS App Brand Header */}
      <div className="flex items-center justify-between px-5 h-16 border-b border-slate-200/60 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#0A84FF] via-[#5856D6] to-[#AF52DE] flex items-center justify-center shrink-0 shadow-sm">
            <ShieldCheck className="w-5 h-5 text-white" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <span className="block font-display text-[15px] font-bold tracking-tight text-[#1D1D1F] whitespace-nowrap">
              LedgerGuard CA
            </span>
            <span className="block text-[11px] text-slate-500 truncate">
              Practice &amp; Compliance Suite
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-200/60"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Primary Module List with Colorful Apple Icon Tiles */}
      <nav aria-label="Practice modules" className="flex-1 px-3 py-5 space-y-1.5 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => handleSelect(item.key)}
              aria-current={isActive ? 'page' : undefined}
              className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-2xl text-left transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF]/40 ${
                isActive
                  ? `${item.activeBg} shadow-[inset_0_0_0_1px_rgba(15,23,42,0.06)]`
                  : 'text-slate-600 hover:bg-slate-900/[0.04] hover:text-[#1D1D1F]'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <span
                  className={`w-8 h-8 rounded-xl bg-gradient-to-br ${item.iconGradient} flex items-center justify-center shrink-0 shadow-xs ${
                    isActive ? 'opacity-100 scale-100' : 'opacity-85'
                  }`}
                >
                  <Icon className="w-4 h-4 text-white" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span
                    className={`block text-[13.5px] font-semibold leading-tight whitespace-nowrap truncate ${
                      isActive ? item.activeText : 'text-[#1D1D1F]'
                    }`}
                  >
                    {item.label}
                  </span>
                  <span className="block text-[11px] text-slate-500 leading-tight mt-0.5 truncate">
                    {item.subtitle}
                  </span>
                </span>
              </span>
              {item.key === 'dashboard' && urgentCount > 0 && (
                <span
                  className="font-mono tabular-nums text-[11px] font-semibold px-2 py-0.5 rounded-full bg-gradient-to-r from-[#FF9500] to-[#FF3B30] text-white shrink-0 shadow-xs"
                  aria-label={`${urgentCount} filings due this week`}
                >
                  {urgentCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Firm Context Card */}
      <div className="p-3.5 border-t border-slate-200/60">
        <div className="rounded-2xl bg-gradient-to-br from-slate-900 via-[#1C2541] to-[#2C3E6B] p-3.5 text-white shadow-sm">
          <p className="text-xs font-semibold truncate">Deshmukh, Iyer &amp; Associates</p>
          <p className="mt-0.5 text-[11px] text-slate-300">
            Chartered Accountants · FRN 114829W
          </p>
          <div className="mt-2.5 pt-2 border-t border-white/10 flex items-center justify-between text-[11px] font-mono text-sky-200">
            <span>FY 2026-27</span>
            <span>AY 2026-27</span>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:flex shrink-0 sticky top-0 h-screen">{navContent}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/35 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 flex">{navContent}</div>
        </div>
      )}
    </>
  );
}
