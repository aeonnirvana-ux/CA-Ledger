import React, { useRef, useState } from 'react';
import {
  ArrowUpRight,
  Bell,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { api } from '../api';
import type {
  BillingSummary,
  ComplianceCategory,
  ComplianceTask,
  DashboardSummary,
  TabKey,
} from '../types';
import { classifyDueDate, formatIndianDate, formatINR } from '../utils/caRules';
import {
  CATEGORY_COLORS,
  CategoryDonutChart,
  CircularGauge,
  MiniSparkline,
  StaffAvatar,
} from './Graphics';
import { MarkFiledModal } from './MarkFiledModal';
import { TaskStatusBadge, UrgencyBadge } from './StatusBadge';

interface DashboardTabProps {
  data: DashboardSummary | null;
  billingSummary: BillingSummary | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onNavigateTab: (tab: TabKey) => void;
  onNotify: (message: string) => void;
}

export function DashboardTab({
  data,
  billingSummary,
  loading,
  error,
  onRefresh,
  onNavigateTab,
  onNotify,
}: DashboardTabProps) {
  const [filingTask, setFilingTask] = useState<ComplianceTask | null>(null);
  const [remindingId, setRemindingId] = useState<number | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<ComplianceCategory | null>(null);
  const railRef = useRef<HTMLDivElement>(null);

  const scrollRail = (direction: 'left' | 'right') => {
    if (!railRef.current) return;
    const delta = direction === 'right' ? 340 : -340;
    railRef.current.scrollBy({ left: delta, behavior: 'smooth' });
  };

  const handleSendReminder = async (task: ComplianceTask) => {
    setRemindingId(task.id);
    try {
      const res = await api.sendTaskReminder(task.id);
      onNotify(res.message);
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to send document reminder.');
    } finally {
      setRemindingId(null);
    }
  };

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-44 apple-surface rounded-3xl p-5 animate-pulse">
              <div className="h-3 w-28 bg-slate-200 rounded" />
              <div className="h-8 w-20 bg-slate-200 rounded mt-5" />
            </div>
          ))}
        </div>
        <div className="h-72 apple-surface rounded-3xl animate-pulse" />
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="apple-surface rounded-3xl p-6 text-sm text-rose-700">
        <p className="font-semibold">Unable to load compliance dashboard</p>
        <p className="mt-1">{error}</p>
        <button
          type="button"
          onClick={onRefresh}
          className="mt-4 h-9 px-4 rounded-xl bg-[#007AFF] text-white text-xs font-semibold hover:brightness-105"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!data) return null;

  const { kpis, category_breakdown, staff_workload, urgent_queue, reference_date } = data;

  const totalTasks = category_breakdown.reduce((acc, c) => acc + c.total, 0);
  const totalFiled = category_breakdown.reduce((acc, c) => acc + c.filed, 0);
  const filingVelocityPct = totalTasks > 0 ? Math.round((totalFiled / totalTasks) * 100) : 0;

  const totalBilledAll = billingSummary
    ? billingSummary.total_collected + billingSummary.pending_receivables
    : 0;
  const collectionPct =
    totalBilledAll > 0 && billingSummary
      ? Math.round((billingSummary.total_collected / totalBilledAll) * 100)
      : 0;

  const filteredUrgentQueue = selectedCategory
    ? urgent_queue.filter((t) => t.compliance_category === selectedCategory)
    : urgent_queue;

  return (
    <div className="space-y-7">
      {/* Interactive Multi-Color Apple Slide Cards Rail */}
      <section aria-label="Practice KPI slide cards" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-[15px] font-bold text-[#1D1D1F]">
              Practice Pulse &amp; Live Metrics
            </h2>
            <p className="text-xs text-slate-500">
              Slide across active client retainers, statutory deadlines, document readiness, and fee collections
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => scrollRail('left')}
              aria-label="Slide cards left"
              className="w-8 h-8 rounded-full apple-surface flex items-center justify-center text-slate-600 hover:text-[#1D1D1F] hover:bg-white transition-all"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollRail('right')}
              aria-label="Slide cards right"
              className="w-8 h-8 rounded-full apple-surface flex items-center justify-center text-slate-600 hover:text-[#1D1D1F] hover:bg-white transition-all"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div
          ref={railRef}
          className="slide-rail flex gap-4 overflow-x-auto snap-x snap-mandatory pb-2 -mx-1 px-1"
        >
          {/* Slide Card 1: Total Active Clients (Apple Blue -> Indigo) */}
          <button
            type="button"
            onClick={() => onNavigateTab('clients')}
            className="snap-start shrink-0 w-[290px] sm:w-[310px] text-left rounded-3xl p-5 bg-gradient-to-br from-[#0A84FF] via-[#007AFF] to-[#5856D6] text-white shadow-[0_14px_30px_-14px_rgba(0,122,255,0.55)] hover:translate-y-[-2px] transition-transform duration-200 flex flex-col justify-between min-h-[176px]"
          >
            <div className="flex items-start justify-between gap-3 w-full">
              <div>
                <p className="text-xs font-medium text-blue-100">Total Active Clients</p>
                <p className="mt-1.5 text-4xl font-bold font-mono tabular-nums tracking-tight">
                  {kpis.total_active_clients}
                </p>
              </div>
              <CircularGauge
                percentage={Math.round((kpis.total_active_clients / Math.max(kpis.total_active_clients + 1, 1)) * 100)}
                size={58}
                strokeWidth={5.5}
                trackColor="rgba(255,255,255,0.22)"
                strokeColor="#FFFFFF"
                label={`${kpis.total_active_clients}/12`}
              />
            </div>
            <div className="mt-4 pt-3 border-t border-white/15 flex items-center justify-between text-xs text-blue-50 w-full">
              <span>Pvt Ltd, LLP, Proprietorship &amp; HNI</span>
              <ArrowUpRight className="w-4 h-4 shrink-0 opacity-85" aria-hidden="true" />
            </div>
          </button>

          {/* Slide Card 2: Filings Due This Week (Apple Orange -> Coral Red) */}
          <button
            type="button"
            onClick={() => onNavigateTab('compliance')}
            className="snap-start shrink-0 w-[290px] sm:w-[310px] text-left rounded-3xl p-5 bg-gradient-to-br from-[#FF9500] via-[#FF6B2C] to-[#FF3B30] text-white shadow-[0_14px_30px_-14px_rgba(255,95,46,0.55)] hover:translate-y-[-2px] transition-transform duration-200 flex flex-col justify-between min-h-[176px]"
          >
            <div className="flex items-start justify-between gap-3 w-full">
              <div>
                <p className="text-xs font-medium text-orange-50">Filings Due This Week</p>
                <div className="mt-1.5 flex items-baseline gap-2.5">
                  <p className="text-4xl font-bold font-mono tabular-nums tracking-tight">
                    {kpis.filings_due_this_week}
                  </p>
                  {kpis.overdue_filings > 0 && (
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-lg bg-black/20 font-mono tabular-nums">
                      {kpis.overdue_filings} overdue
                    </span>
                  )}
                </div>
              </div>
              <MiniSparkline
                values={[2, 4, 3, 7, 5, 9, kpis.filings_due_this_week]}
                stroke="#FFFFFF"
                fill="rgba(255,255,255,0.2)"
                width={94}
                height={42}
              />
            </div>
            <div className="mt-4 pt-3 border-t border-white/15 flex items-center justify-between text-xs text-orange-50 w-full">
              <span>Due on or before {formatIndianDate('2026-12-11')}</span>
              <ArrowUpRight className="w-4 h-4 shrink-0 opacity-85" aria-hidden="true" />
            </div>
          </button>

          {/* Slide Card 3: Pending Client Documents (Apple Purple -> Pink/Magenta) */}
          <button
            type="button"
            onClick={() => onNavigateTab('vault')}
            className="snap-start shrink-0 w-[290px] sm:w-[310px] text-left rounded-3xl p-5 bg-gradient-to-br from-[#AF52DE] via-[#9B4DFF] to-[#FF2D55] text-white shadow-[0_14px_30px_-14px_rgba(175,82,222,0.5)] hover:translate-y-[-2px] transition-transform duration-200 flex flex-col justify-between min-h-[176px]"
          >
            <div className="flex items-start justify-between gap-3 w-full">
              <div>
                <p className="text-xs font-medium text-purple-100">Pending Client Documents</p>
                <p className="mt-1.5 text-4xl font-bold font-mono tabular-nums tracking-tight">
                  {kpis.pending_client_documents}
                </p>
              </div>
              <div className="flex items-end gap-1.5 h-12 pt-2" aria-hidden="true">
                {[38, 62, 48, 84, 70].map((h, idx) => (
                  <span
                    key={idx}
                    className="w-2.5 rounded-full bg-white/80"
                    style={{ height: `${h}%`, opacity: idx === 3 ? 1 : 0.6 }}
                  />
                ))}
              </div>
            </div>
            <div className="mt-4 pt-3 border-t border-white/15 flex items-center justify-between text-xs text-purple-50 w-full">
              <span>Blocked returns &amp; vault files pending review</span>
              <ArrowUpRight className="w-4 h-4 shrink-0 opacity-85" aria-hidden="true" />
            </div>
          </button>

          {/* Slide Card 4: Completed Filings This Month (Apple Emerald -> Teal) */}
          <button
            type="button"
            onClick={() => onNavigateTab('compliance')}
            className="snap-start shrink-0 w-[290px] sm:w-[310px] text-left rounded-3xl p-5 bg-gradient-to-br from-[#10B981] via-[#00B3A6] to-[#0EA5E9] text-white shadow-[0_14px_30px_-14px_rgba(16,185,129,0.5)] hover:translate-y-[-2px] transition-transform duration-200 flex flex-col justify-between min-h-[176px]"
          >
            <div className="flex items-start justify-between gap-3 w-full">
              <div>
                <p className="text-xs font-medium text-emerald-50">Completed Filings (This Month)</p>
                <p className="mt-1.5 text-4xl font-bold font-mono tabular-nums tracking-tight">
                  {kpis.completed_filings_this_month}
                </p>
              </div>
              <CircularGauge
                percentage={filingVelocityPct}
                size={58}
                strokeWidth={5.5}
                trackColor="rgba(255,255,255,0.22)"
                strokeColor="#FFFFFF"
              />
            </div>
            <div className="mt-4 pt-3 border-t border-white/15 flex items-center justify-between text-xs text-emerald-50 w-full">
              <span>ARN verified in Dec 2026 · {filingVelocityPct}% cycle done</span>
              <ArrowUpRight className="w-4 h-4 shrink-0 opacity-85" aria-hidden="true" />
            </div>
          </button>

          {/* Slide Card 5: Fee Collection Snapshot (Apple Midnight Slate -> Teal Accent) */}
          <button
            type="button"
            onClick={() => onNavigateTab('billing')}
            className="snap-start shrink-0 w-[290px] sm:w-[310px] text-left rounded-3xl p-5 bg-gradient-to-br from-[#1D1D1F] via-[#2C2C34] to-[#3A3A4A] text-white shadow-[0_14px_30px_-14px_rgba(29,29,31,0.5)] hover:translate-y-[-2px] transition-transform duration-200 flex flex-col justify-between min-h-[176px]"
          >
            <div className="flex items-start justify-between gap-3 w-full">
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-300">Monthly Fee Collection</p>
                <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums tracking-tight truncate">
                  {billingSummary ? formatINR(billingSummary.total_collected) : '—'}
                </p>
                <p className="mt-1 text-[11px] text-amber-300 font-mono tabular-nums">
                  Pending: {billingSummary ? formatINR(billingSummary.pending_receivables) : '—'}
                </p>
              </div>
              <CircularGauge
                percentage={collectionPct}
                size={58}
                strokeWidth={5.5}
                trackColor="rgba(255,255,255,0.16)"
                strokeColor="#34D399"
              />
            </div>
            <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between text-xs text-slate-200 w-full">
              <span>Open Fee Billing &amp; GST Invoices</span>
              <ArrowUpRight className="w-4 h-4 shrink-0 opacity-85" aria-hidden="true" />
            </div>
          </button>
        </div>
      </section>

      {/* Rich Visual Analytics & Staff Workload Row */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        {/* Left: Interactive Donut Chart + Multi-Color Category Breakdown */}
        <div className="xl:col-span-6 apple-surface rounded-3xl p-6 flex flex-col">
          <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4 border-b border-slate-200/70">
            <div>
              <h2 className="text-[15px] font-bold text-[#1D1D1F]">
                Filing Status by Compliance Category
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Click any category ring or row to filter the urgent action queue below
              </p>
            </div>
            {selectedCategory && (
              <button
                type="button"
                onClick={() => setSelectedCategory(null)}
                className="text-xs font-semibold text-[#007AFF] hover:underline"
              >
                Show all categories
              </button>
            )}
          </div>

          <div className="mt-5 flex flex-col sm:flex-row items-center gap-6 flex-1">
            <div className="flex flex-col items-center gap-2 shrink-0">
              <CategoryDonutChart
                items={category_breakdown}
                selectedCategory={selectedCategory}
                onSelectCategory={setSelectedCategory}
              />
              <span className="text-[11px] text-slate-500 font-medium">
                Statutory Filing Mix
              </span>
            </div>

            <div className="w-full space-y-3.5 flex-1">
              {category_breakdown.map((item) => {
                const palette = CATEGORY_COLORS[item.category];
                const total = Math.max(item.total, 1);
                const filedPct = Math.round((item.filed / total) * 100);
                const isSelected = selectedCategory === item.category;

                return (
                  <button
                    key={item.category}
                    type="button"
                    onClick={() =>
                      setSelectedCategory(isSelected ? null : item.category)
                    }
                    className={`w-full text-left p-2.5 rounded-2xl transition-all ${
                      isSelected
                        ? 'bg-blue-50/70 ring-1 ring-[#007AFF]/30'
                        : 'hover:bg-slate-900/[0.03]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-2 font-semibold text-[#1D1D1F] min-w-0 truncate">
                        <span
                          className={`w-2.5 h-2.5 rounded-full shrink-0 ${palette.bg}`}
                          aria-hidden="true"
                        />
                        <span className="truncate">{item.category}</span>
                      </span>
                      <div className="flex items-center gap-1.5 font-mono tabular-nums text-slate-600 whitespace-nowrap shrink-0">
                        <span>
                          {item.filed}/{item.total} filed
                        </span>
                        {item.overdue > 0 && (
                          <span className="text-rose-600 font-semibold">
                            · {item.overdue} overdue
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="mt-2 h-2 w-full bg-slate-200/70 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full bg-gradient-to-r ${palette.bar} transition-all duration-300`}
                        style={{ width: `${filedPct}%` }}
                      />
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-500 font-mono tabular-nums">
                      <span>Prep/Review: {item.in_progress}</span>
                      <span aria-hidden="true">·</span>
                      <span>Waiting Docs: {item.waiting_docs}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Staff Workload Table with Colorful Avatars & Completion Bars */}
        <div className="xl:col-span-6 apple-surface rounded-3xl overflow-hidden flex flex-col">
          <div className="px-6 py-5 border-b border-slate-200/70">
            <h2 className="text-[15px] font-bold text-[#1D1D1F]">
              Article &amp; Staff Workload Allocation
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Live statutory workload, completion progress, and overdue risk per team member
            </p>
          </div>
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200/70 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 pl-5 pr-3">Staff Member</th>
                  <th className="py-3 px-2.5 text-right whitespace-nowrap">Assigned</th>
                  <th className="py-3 px-2.5 text-right whitespace-nowrap">Done</th>
                  <th className="py-3 px-2.5 text-right whitespace-nowrap">Overdue</th>
                  <th className="py-3 pl-2.5 pr-5 text-right whitespace-nowrap">Progress</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100/90 text-[13px]">
                {staff_workload.map((member, idx) => {
                  const pct =
                    member.total_assigned > 0
                      ? Math.round((member.completed_count / member.total_assigned) * 100)
                      : 0;
                  return (
                    <tr key={member.staff_id} className="hover:bg-blue-50/35 transition-colors">
                      <td className="py-3.5 pl-5 pr-3">
                        <div className="flex items-center gap-3 min-w-[180px]">
                          <StaffAvatar name={member.full_name} index={idx} />
                          <div className="min-w-0">
                            <p className="font-semibold text-[#1D1D1F] whitespace-nowrap truncate">
                              {member.full_name}
                            </p>
                            <p className="text-xs text-slate-500 whitespace-nowrap truncate">
                              {member.role}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-2.5 text-right font-mono tabular-nums font-medium text-slate-800">
                        {member.total_assigned}
                      </td>
                      <td className="py-3.5 px-2.5 text-right font-mono tabular-nums text-emerald-600 font-semibold">
                        {member.completed_count}
                      </td>
                      <td className="py-3.5 px-2.5 text-right font-mono tabular-nums">
                        {member.overdue_count > 0 ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-rose-500/12 text-rose-700 border border-rose-500/20 text-xs font-semibold">
                            {member.overdue_count}
                          </span>
                        ) : (
                          <span className="text-slate-400">0</span>
                        )}
                      </td>
                      <td className="py-3.5 pl-2.5 pr-5 text-right">
                        <div className="inline-flex items-center justify-end gap-2 w-24">
                          <div className="flex-1 h-2 bg-slate-200/75 rounded-full overflow-hidden">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-[#0A84FF] to-[#34C759]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="font-mono tabular-nums text-xs font-semibold text-slate-700 w-8 text-right">
                            {pct}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Urgent Action Queue (Next 7 Days + Overdue) */}
      <section className="apple-surface rounded-3xl overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-200/70 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[15px] font-bold text-[#1D1D1F]">
              Urgent Action Queue — Due Within 7 Days
              {selectedCategory ? ` · ${selectedCategory}` : ''}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Statutory filings approaching deadlines as of {formatIndianDate(reference_date)}
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums font-semibold text-[#007AFF] bg-blue-50 px-3 py-1 rounded-full">
            {filteredUrgentQueue.length} open filings
          </span>
        </div>

        {filteredUrgentQueue.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            All statutory filings in this view due within the next 7 days have been filed.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200/70 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 px-6">Client</th>
                  <th className="py-3 px-3">Filing &amp; Period</th>
                  <th className="py-3 px-3">Due Date</th>
                  <th className="py-3 px-3">Assigned To</th>
                  <th className="py-3 px-3">Stage</th>
                  <th className="py-3 px-6 text-right">Quick Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100/90 text-[13px]">
                {filteredUrgentQueue.map((task) => {
                  const dueInfo = classifyDueDate(task.due_date, task.status, reference_date);
                  const catPalette = CATEGORY_COLORS[task.compliance_category];
                  return (
                    <tr key={task.id} className="hover:bg-blue-50/30 transition-colors">
                      <td className="py-3.5 px-6">
                        <p className="font-semibold text-[#1D1D1F]">{task.client_name}</p>
                        <p className="text-xs text-slate-500 font-mono tabular-nums">
                          {task.client_code} · {task.pan_number}
                        </p>
                      </td>
                      <td className="py-3.5 px-3">
                        <p className="font-semibold text-[#1D1D1F]">{task.filing_type}</p>
                        <p className="text-xs mt-0.5 flex items-center gap-1.5 text-slate-500">
                          <span className={`w-2 h-2 rounded-full ${catPalette.bg}`} aria-hidden="true" />
                          <span>
                            {task.period} · {task.compliance_category}
                          </span>
                        </p>
                      </td>
                      <td className="py-3.5 px-3">
                        <p className="font-mono tabular-nums text-xs text-slate-800">
                          {formatIndianDate(task.due_date)}
                        </p>
                        <div className="mt-1">
                          <UrgencyBadge urgency={dueInfo.urgency} label={dueInfo.label} />
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-slate-700 whitespace-nowrap">
                        {task.assigned_staff_name}
                      </td>
                      <td className="py-3.5 px-3">
                        <TaskStatusBadge status={task.status} />
                        {task.reminder_sent_at && (
                          <p className="text-[11px] text-emerald-600 font-medium mt-1">
                            Reminder sent
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-6 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <button
                            type="button"
                            disabled={remindingId === task.id}
                            onClick={() => handleSendReminder(task)}
                            aria-label={`Send Doc Reminder for ${task.client_name} ${task.filing_type}`}
                            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl border border-slate-200/90 bg-white text-xs font-semibold text-slate-700 hover:bg-orange-50 hover:text-orange-700 hover:border-orange-200 whitespace-nowrap disabled:opacity-60 transition-colors"
                          >
                            <Bell className="w-3.5 h-3.5 text-[#FF9500]" aria-hidden="true" />
                            {remindingId === task.id ? 'Sending...' : 'Send Doc Reminder'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setFilingTask(task)}
                            aria-label={`Mark Filed for ${task.client_name} ${task.filing_type}`}
                            className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-xl bg-gradient-to-b from-[#34C759] to-[#24B24B] text-white text-xs font-semibold shadow-xs hover:brightness-105 whitespace-nowrap transition-all"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            Mark Filed
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {filingTask && (
        <MarkFiledModal
          task={filingTask}
          referenceDate={reference_date}
          onClose={() => setFilingTask(null)}
          onSuccess={(updated) => {
            setFilingTask(null);
            onNotify(
              `${updated.filing_type} for ${updated.client_name} marked FILED (ARN: ${updated.arn_number}).`
            );
            onRefresh();
          }}
        />
      )}
    </div>
  );
}
