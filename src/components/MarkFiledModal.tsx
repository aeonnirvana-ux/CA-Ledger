import React, { useState } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import { api } from '../api';
import type { ComplianceTask } from '../types';

interface MarkFiledModalProps {
  task: ComplianceTask;
  referenceDate: string;
  onClose: () => void;
  onSuccess: (updated: ComplianceTask) => void;
}

export function MarkFiledModal({
  task,
  referenceDate,
  onClose,
  onSuccess,
}: MarkFiledModalProps) {
  const [arnNumber, setArnNumber] = useState(task.arn_number ?? '');
  const [filedDate, setFiledDate] = useState(task.filed_date ?? referenceDate);
  const [notes, setNotes] = useState(task.notes ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedArn = arnNumber.trim().toUpperCase();
    if (trimmedArn.length < 4) {
      setError('Enter a valid ARN / SRN / Acknowledgment Number (minimum 4 characters).');
      return;
    }

    setSubmitting(true);
    try {
      const updated = await api.updateTask(task.id, {
        status: 'FILED',
        arn_number: trimmedArn,
        filed_date: filedDate,
        notes: notes.trim(),
      });
      onSuccess(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not mark filing as filed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/40 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mark-filed-title"
    >
      <div className="bg-white/95 backdrop-blur-xl border border-white/80 rounded-3xl shadow-2xl w-full max-w-md overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200/70 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="w-7 h-7 rounded-xl bg-emerald-500/15 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
            </span>
            <h2 id="mark-filed-title" className="text-sm font-bold text-[#1D1D1F]">
              Record Statutory Filing Acknowledgment
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close acknowledgment modal"
            className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-3.5 text-xs text-slate-700">
            <p className="font-semibold text-[#1D1D1F]">{task.client_name}</p>
            <p className="mt-0.5 text-slate-500">
              {task.filing_type} · {task.period} · PAN{' '}
              <span className="font-mono text-slate-700">{task.pan_number}</span>
            </p>
          </div>

          {error && (
            <div role="alert" className="px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="arn-input" className="block text-xs font-semibold text-slate-700 mb-1.5">
              ARN / SRN / Acknowledgment Number <span className="text-rose-500">*</span>
            </label>
            <input
              id="arn-input"
              type="text"
              required
              autoFocus
              value={arnNumber}
              onChange={(e) => setArnNumber(e.target.value)}
              placeholder="e.g., AA2712260094812 or ITR-849201746510293"
              className="w-full h-10 px-3.5 rounded-xl border border-slate-200 bg-slate-50/70 text-sm font-mono uppercase text-[#1D1D1F] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/25 focus:border-[#007AFF]/50"
            />
          </div>

          <div>
            <label htmlFor="filed-date-input" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Filing Date <span className="text-rose-500">*</span>
            </label>
            <input
              id="filed-date-input"
              type="date"
              required
              value={filedDate}
              onChange={(e) => setFiledDate(e.target.value)}
              className="w-full h-10 px-3.5 rounded-xl border border-slate-200 bg-slate-50/70 text-sm font-mono text-[#1D1D1F] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/25"
            />
          </div>

          <div>
            <label htmlFor="filed-notes-input" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Verification / Portal Remarks
            </label>
            <textarea
              id="filed-notes-input"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="DSC / EVC verification note or challan reference"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 text-sm text-[#1D1D1F] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/25"
            />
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
              className="h-9 px-4 rounded-xl bg-gradient-to-b from-[#34C759] to-[#24B24B] text-white text-xs font-semibold shadow-xs hover:brightness-105 disabled:opacity-60"
            >
              {submitting ? 'Saving...' : 'Confirm & Mark Filed'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
