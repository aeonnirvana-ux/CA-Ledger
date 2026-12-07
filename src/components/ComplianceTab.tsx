import React, { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, Columns3, Plus, Search, Table2, X } from 'lucide-react';
import { api } from '../api';
import type { ClientRecord, ComplianceTask, FilingType, StaffMember, TaskPriority, TaskStatus } from '../types';
import {
  classifyDueDate,
  COMPLIANCE_CATEGORIES,
  FILING_TYPES,
  formatIndianDate,
} from '../utils/caRules';
import { CATEGORY_COLORS } from './Graphics';
import { MarkFiledModal } from './MarkFiledModal';
import { PriorityBadge, TaskStatusBadge, UrgencyBadge } from './StatusBadge';

interface ComplianceTabProps {
  staff: StaffMember[];
  referenceDate: string;
  initialSearch?: string;
  openCreateSignal: number;
  onDataChanged: () => void;
  onNotify: (message: string) => void;
}

const COLUMNS: Array<{
  key: TaskStatus;
  title: string;
  laneBg: string;
  headerDot: string;
  countBg: string;
  nextStatus?: TaskStatus;
  nextLabel?: string;
}> = [
  {
    key: 'WAITING_FOR_DOCS',
    title: 'Waiting for Docs',
    laneBg: 'bg-rose-500/[0.05] border-rose-200/70',
    headerDot: 'bg-gradient-to-r from-[#FF3B30] to-[#FF2D55]',
    countBg: 'bg-rose-500/12 text-rose-700',
    nextStatus: 'IN_PREPARATION',
    nextLabel: 'Start Prep',
  },
  {
    key: 'IN_PREPARATION',
    title: 'In Preparation',
    laneBg: 'bg-orange-500/[0.05] border-orange-200/70',
    headerDot: 'bg-gradient-to-r from-[#FF9500] to-[#FFCC00]',
    countBg: 'bg-orange-500/12 text-orange-700',
    nextStatus: 'PARTNER_REVIEW',
    nextLabel: 'Send to Review',
  },
  {
    key: 'PARTNER_REVIEW',
    title: 'Partner Review',
    laneBg: 'bg-indigo-500/[0.05] border-indigo-200/70',
    headerDot: 'bg-gradient-to-r from-[#5856D6] to-[#AF52DE]',
    countBg: 'bg-indigo-500/12 text-indigo-700',
    nextStatus: 'FILED',
    nextLabel: 'Mark Filed',
  },
  {
    key: 'FILED',
    title: 'Filed',
    laneBg: 'bg-emerald-500/[0.05] border-emerald-200/70',
    headerDot: 'bg-gradient-to-r from-[#34C759] to-[#00B3A6]',
    countBg: 'bg-emerald-500/12 text-emerald-700',
  },
];

export function ComplianceTab({
  staff,
  referenceDate,
  initialSearch = '',
  openCreateSignal,
  onDataChanged,
  onNotify,
}: ComplianceTabProps) {
  const [tasks, setTasks] = useState<ComplianceTask[]>([]);
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'board' | 'table'>('board');

  const [search, setSearch] = useState(initialSearch);
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [staffFilter, setStaffFilter] = useState('ALL');

  const [filingTask, setFilingTask] = useState<ComplianceTask | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);

  useEffect(() => {
    if (initialSearch) setSearch(initialSearch);
  }, [initialSearch]);

  useEffect(() => {
    if (openCreateSignal > 0) setShowCreateModal(true);
  }, [openCreateSignal]);

  const fetchTasks = async () => {
    setLoading(true);
    try {
      const [taskRows, clientRows] = await Promise.all([
        api.getTasks({
          category: categoryFilter,
          staff_id: staffFilter,
          search,
        }),
        clients.length > 0 ? Promise.resolve(clients) : api.getClients(),
      ]);
      setTasks(taskRows);
      if (clients.length === 0) setClients(clientRows);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load compliance tracker.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      fetchTasks();
    }, 120);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, categoryFilter, staffFilter]);

  const handleStatusChange = async (task: ComplianceTask, nextStatus: TaskStatus) => {
    if (nextStatus === 'FILED') {
      setFilingTask(task);
      return;
    }
    try {
      const updated = await api.updateTask(task.id, { status: nextStatus });
      setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      onNotify(`${updated.filing_type} (${updated.client_code}) moved to ${nextStatus.replace(/_/g, ' ')}.`);
      onDataChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update filing stage.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Apple Segmented Toolbar */}
      <div className="apple-surface rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
          <div className="inline-flex items-center p-1 bg-slate-900/[0.06] rounded-xl">
            <button
              type="button"
              onClick={() => setViewMode('board')}
              aria-pressed={viewMode === 'board'}
              className={`inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                viewMode === 'board'
                  ? 'bg-white text-[#1D1D1F] shadow-xs'
                  : 'text-slate-600 hover:text-[#1D1D1F]'
              }`}
            >
              <Columns3 className="w-3.5 h-3.5 text-[#007AFF]" aria-hidden="true" />
              Board View
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              aria-pressed={viewMode === 'table'}
              className={`inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                viewMode === 'table'
                  ? 'bg-white text-[#1D1D1F] shadow-xs'
                  : 'text-slate-600 hover:text-[#1D1D1F]'
              }`}
            >
              <Table2 className="w-3.5 h-3.5 text-[#5856D6]" aria-hidden="true" />
              Table View
            </button>
          </div>

          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search client, filing, ARN..."
              aria-label="Search compliance filings"
              className="w-full h-9 pl-9 pr-3 rounded-xl border border-slate-200/80 bg-slate-900/[0.03] text-sm text-[#1D1D1F] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by Compliance Category"
            className="h-9 px-3 rounded-xl border border-slate-200/80 bg-white text-xs font-semibold text-slate-700"
          >
            <option value="ALL">All Categories</option>
            {COMPLIANCE_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            value={staffFilter}
            onChange={(e) => setStaffFilter(e.target.value)}
            aria-label="Filter by Staff"
            className="h-9 px-3 rounded-xl border border-slate-200/80 bg-white text-xs font-semibold text-slate-700"
          >
            <option value="ALL">All Staff</option>
            {staff.map((m) => (
              <option key={m.id} value={String(m.id)}>
                {m.full_name}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => setShowCreateModal(true)}
          className="sm:hidden inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-gradient-to-b from-[#0A84FF] to-[#007AFF] text-white text-xs font-semibold hover:brightness-105 whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          New Filing Task
        </button>
      </div>

      {loading ? (
        <div className="apple-surface rounded-3xl p-8 text-center text-sm text-slate-500">
          Loading statutory compliance tracker...
        </div>
      ) : viewMode === 'board' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
          {COLUMNS.map((col) => {
            const colTasks = tasks.filter((t) => t.status === col.key);
            return (
              <section
                key={col.key}
                aria-label={col.title}
                className={`border rounded-3xl p-3.5 space-y-3 min-h-[260px] backdrop-blur-md ${col.laneBg}`}
              >
                <div className="flex items-center justify-between px-1.5 pt-0.5">
                  <div className="flex items-center gap-2">
                    <span className={`w-2.5 h-2.5 rounded-full ${col.headerDot}`} aria-hidden="true" />
                    <h2 className="text-xs font-bold text-[#1D1D1F]">{col.title}</h2>
                  </div>
                  <span
                    className={`font-mono tabular-nums text-xs font-bold px-2.5 py-0.5 rounded-full ${col.countBg}`}
                  >
                    {colTasks.length}
                  </span>
                </div>

                {colTasks.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-8">No filings in this stage</p>
                ) : (
                  <div className="space-y-3">
                    {colTasks.map((task) => {
                      const due = classifyDueDate(task.due_date, task.status, referenceDate);
                      const catColor = CATEGORY_COLORS[task.compliance_category];
                      return (
                        <article
                          key={task.id}
                          className="bg-white/95 border border-white rounded-2xl p-4 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.08),inset_0_0_0_1px_rgba(15,23,42,0.05)] hover:translate-y-[-1px] transition-transform space-y-2.5"
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-slate-500">
                            <span className="inline-flex items-center gap-1.5">
                              <span className={`w-2 h-2 rounded-full ${catColor.bg}`} aria-hidden="true" />
                              <span>{task.client_code}</span>
                            </span>
                            {task.priority === 'HIGH' && task.status !== 'FILED' ? (
                              <PriorityBadge priority="HIGH" />
                            ) : (
                              <span>Due {formatIndianDate(task.due_date)}</span>
                            )}
                          </div>

                          <div>
                            <h3 className="text-[13.5px] font-bold text-[#1D1D1F] leading-snug">
                              {task.filing_type} · {task.period}
                            </h3>
                            <p className="text-xs text-slate-600 mt-0.5 truncate">
                              {task.client_name}
                            </p>
                          </div>

                          {task.priority === 'HIGH' && task.status !== 'FILED' && (
                            <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                              Due {formatIndianDate(task.due_date)}
                            </p>
                          )}

                          <div className="flex items-center justify-between gap-2">
                            <UrgencyBadge urgency={due.urgency} label={due.label} />
                            <span className="text-[11px] text-slate-500 font-medium truncate">
                              {task.assigned_staff_name}
                            </span>
                          </div>

                          {task.status === 'FILED' && task.arn_number && (
                            <div className="pt-2.5 border-t border-emerald-100 text-[11px] font-mono text-emerald-800 bg-emerald-50/75 -mx-4 -mb-4 px-4 py-2.5 rounded-b-2xl">
                              <p className="truncate font-semibold">ARN: {task.arn_number}</p>
                              <p className="text-emerald-700/80">
                                Filed: {formatIndianDate(task.filed_date)}
                              </p>
                            </div>
                          )}

                          {col.nextStatus && (
                            <div className="pt-2.5 border-t border-slate-100 flex items-center justify-end gap-2">
                              {col.nextStatus === 'FILED' ? (
                                <button
                                  type="button"
                                  onClick={() => handleStatusChange(task, 'FILED')}
                                  className="inline-flex items-center gap-1 h-7 px-3 rounded-xl bg-gradient-to-b from-[#34C759] to-[#24B24B] text-white text-[11px] font-semibold shadow-xs hover:brightness-105"
                                >
                                  <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                                  Mark Filed (ARN)
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleStatusChange(task, col.nextStatus!)}
                                  className="inline-flex items-center gap-1 h-7 px-3 rounded-xl bg-slate-100 text-[#1D1D1F] text-[11px] font-semibold hover:bg-[#007AFF] hover:text-white transition-colors"
                                >
                                  {col.nextLabel}
                                  <ArrowRight className="w-3 h-3" aria-hidden="true" />
                                </button>
                              )}
                            </div>
                          )}
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      ) : (
        <div className="apple-surface rounded-3xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200/70 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 px-6">Client</th>
                  <th className="py-3 px-3">Filing Type &amp; Period</th>
                  <th className="py-3 px-3">Due Date</th>
                  <th className="py-3 px-3">Assigned Staff</th>
                  <th className="py-3 px-3">Priority</th>
                  <th className="py-3 px-3">Workflow Status</th>
                  <th className="py-3 px-6">ARN / Filing Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100/90 text-[13px]">
                {tasks.map((task) => {
                  const due = classifyDueDate(task.due_date, task.status, referenceDate);
                  const catColor = CATEGORY_COLORS[task.compliance_category];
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
                        <p className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5">
                          <span className={`w-2 h-2 rounded-full ${catColor.bg}`} aria-hidden="true" />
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
                          <UrgencyBadge urgency={due.urgency} label={due.label} />
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-slate-700 whitespace-nowrap">
                        {task.assigned_staff_name}
                      </td>
                      <td className="py-3.5 px-3">
                        <PriorityBadge priority={task.priority} />
                      </td>
                      <td className="py-3.5 px-3">
                        <div className="flex items-center gap-2">
                          <select
                            aria-label={`Change status for ${task.client_name} ${task.filing_type}`}
                            value={task.status}
                            onChange={(e) => handleStatusChange(task, e.target.value as TaskStatus)}
                            className="h-8 px-2.5 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-800"
                          >
                            <option value="WAITING_FOR_DOCS">Waiting for Docs</option>
                            <option value="IN_PREPARATION">In Preparation</option>
                            <option value="PARTNER_REVIEW">Partner Review</option>
                            <option value="FILED">Filed (Record ARN)</option>
                          </select>
                          <TaskStatusBadge status={task.status} />
                        </div>
                      </td>
                      <td className="py-3.5 px-6 font-mono tabular-nums text-xs">
                        {task.arn_number ? (
                          <div>
                            <p className="text-emerald-700 font-semibold">{task.arn_number}</p>
                            <p className="text-slate-500">{formatIndianDate(task.filed_date)}</p>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setFilingTask(task)}
                            className="text-xs font-sans font-semibold text-[#007AFF] hover:underline"
                          >
                            Record ARN
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {filingTask && (
        <MarkFiledModal
          task={filingTask}
          referenceDate={referenceDate}
          onClose={() => setFilingTask(null)}
          onSuccess={(updated) => {
            setFilingTask(null);
            setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
            onNotify(
              `${updated.filing_type} for ${updated.client_name} marked FILED (ARN: ${updated.arn_number}).`
            );
            onDataChanged();
          }}
        />
      )}

      {showCreateModal && (
        <CreateTaskModal
          clients={clients}
          staff={staff}
          defaultDueDate="2026-12-11"
          onClose={() => setShowCreateModal(false)}
          onCreated={(created) => {
            setShowCreateModal(false);
            setTasks((prev) => [created, ...prev]);
            onNotify(`Created ${created.filing_type} (${created.period}) for ${created.client_name}.`);
            onDataChanged();
          }}
        />
      )}
    </div>
  );
}

function CreateTaskModal({
  clients,
  staff,
  defaultDueDate,
  onClose,
  onCreated,
}: {
  clients: ClientRecord[];
  staff: StaffMember[];
  defaultDueDate: string;
  onClose: () => void;
  onCreated: (task: ComplianceTask) => void;
}) {
  const [clientId, setClientId] = useState(clients[0] ? String(clients[0].id) : '');
  const [filingType, setFilingType] = useState<FilingType>('GSTR-1');
  const [period, setPeriod] = useState('Nov 2026');
  const [dueDate, setDueDate] = useState(defaultDueDate);
  const [assignedStaffId, setAssignedStaffId] = useState(staff[0] ? String(staff[0].id) : '1');
  const [priority, setPriority] = useState<TaskPriority>('NORMAL');
  const [status, setStatus] = useState<TaskStatus>('WAITING_FOR_DOCS');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!clientId) {
      setError('Select a client.');
      return;
    }
    setSubmitting(true);
    try {
      const created = await api.createTask({
        client_id: Number(clientId),
        filing_type: filingType,
        period: period.trim(),
        due_date: dueDate,
        assigned_staff_id: Number(assignedStaffId),
        priority,
        status,
        notes: notes.trim(),
      });
      onCreated(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create filing task.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/40 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-task-title"
    >
      <div className="bg-white/95 backdrop-blur-xl border border-white/80 rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200/70 flex items-center justify-between">
          <h2 id="create-task-title" className="text-sm font-bold text-[#1D1D1F]">
            Create Statutory Filing Task
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close new filing modal"
            className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div role="alert" className="px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="task-client" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Client <span className="text-rose-500">*</span>
              </label>
              <select
                id="task-client"
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm text-[#1D1D1F]"
              >
                {clients.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.client_code} — {c.client_name} ({c.pan_number})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="task-filing-type" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Statutory Filing Type
              </label>
              <select
                id="task-filing-type"
                value={filingType}
                onChange={(e) => setFilingType(e.target.value as FilingType)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm text-[#1D1D1F]"
              >
                {FILING_TYPES.map((ft) => (
                  <option key={ft} value={ft}>
                    {ft}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="task-period" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Assessment Year / Period
              </label>
              <input
                id="task-period"
                type="text"
                required
                value={period}
                onChange={(e) => setPeriod(e.target.value)}
                placeholder="Nov 2026 or AY 2026-27"
                className="w-full h-10 px-3.5 rounded-xl border border-slate-200 bg-slate-50/70 text-sm text-[#1D1D1F]"
              />
            </div>

            <div>
              <label htmlFor="task-due-date" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Statutory Due Date
              </label>
              <input
                id="task-due-date"
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full h-10 px-3.5 rounded-xl border border-slate-200 bg-slate-50/70 text-sm font-mono text-[#1D1D1F]"
              />
            </div>

            <div>
              <label htmlFor="task-staff" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Assign To
              </label>
              <select
                id="task-staff"
                value={assignedStaffId}
                onChange={(e) => setAssignedStaffId(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm text-[#1D1D1F]"
              >
                {staff.map((m) => (
                  <option key={m.id} value={String(m.id)}>
                    {m.full_name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="task-priority" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Priority
              </label>
              <select
                id="task-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm text-[#1D1D1F]"
              >
                <option value="NORMAL">NORMAL</option>
                <option value="HIGH">HIGH</option>
              </select>
            </div>

            <div>
              <label htmlFor="task-status" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Initial Stage
              </label>
              <select
                id="task-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as TaskStatus)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm text-[#1D1D1F]"
              >
                <option value="WAITING_FOR_DOCS">Waiting for Docs</option>
                <option value="IN_PREPARATION">In Preparation</option>
                <option value="PARTNER_REVIEW">Partner Review</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="task-notes" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Working Notes
              </label>
              <textarea
                id="task-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Reconciliation notes or pending documents"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 text-sm text-[#1D1D1F]"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="h-9 px-4 rounded-xl bg-gradient-to-b from-[#0A84FF] to-[#007AFF] text-white text-xs font-semibold shadow-sm hover:brightness-105 disabled:opacity-60"
            >
              {submitting ? 'Creating...' : 'Create Filing Task'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
