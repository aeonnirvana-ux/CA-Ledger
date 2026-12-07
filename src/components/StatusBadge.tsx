import React from 'react';
import type { DocumentStatus, PaymentStatus, RetainerStatus, TaskPriority, TaskStatus } from '../types';
import type { UrgencyLevel } from '../utils/caRules';

type BadgeTone = 'emerald' | 'amber' | 'crimson' | 'navy' | 'slate';

const TONE_CLASSES: Record<BadgeTone, string> = {
  emerald: 'bg-emerald-500/12 text-emerald-700 border-emerald-500/20',
  amber: 'bg-orange-500/12 text-orange-700 border-orange-500/20',
  crimson: 'bg-rose-500/12 text-rose-700 border-rose-500/20',
  navy: 'bg-indigo-500/12 text-indigo-700 border-indigo-500/20',
  slate: 'bg-slate-500/10 text-slate-600 border-slate-500/15',
};

export function StatusBadge({
  label,
  tone,
}: {
  label: string;
  tone: BadgeTone;
}) {
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 text-[11.5px] font-medium rounded-lg border whitespace-nowrap shrink-0 ${TONE_CLASSES[tone]}`}
    >
      {label}
    </span>
  );
}

export function TaskStatusBadge({ status }: { status: TaskStatus }) {
  switch (status) {
    case 'FILED':
      return <StatusBadge label="Filed" tone="emerald" />;
    case 'PARTNER_REVIEW':
      return <StatusBadge label="Partner Review" tone="navy" />;
    case 'IN_PREPARATION':
      return <StatusBadge label="In Preparation" tone="amber" />;
    case 'WAITING_FOR_DOCS':
      return <StatusBadge label="Waiting for Docs" tone="crimson" />;
  }
}

export function UrgencyBadge({ urgency, label }: { urgency: UrgencyLevel; label: string }) {
  switch (urgency) {
    case 'OVERDUE':
      return <StatusBadge label={label} tone="crimson" />;
    case 'DUE_THIS_WEEK':
      return <StatusBadge label={label} tone="amber" />;
    case 'FILED':
      return <StatusBadge label="Filed" tone="emerald" />;
    default:
      return <StatusBadge label={label} tone="slate" />;
  }
}

export function PriorityBadge({ priority }: { priority: TaskPriority }) {
  return priority === 'HIGH' ? (
    <StatusBadge label="High Priority" tone="crimson" />
  ) : (
    <StatusBadge label="Normal" tone="slate" />
  );
}

export function RetainerBadge({ status }: { status: RetainerStatus }) {
  return status === 'ACTIVE' ? (
    <StatusBadge label="Active" tone="emerald" />
  ) : (
    <StatusBadge label="Inactive" tone="slate" />
  );
}

export function DocumentStatusBadge({ status }: { status: DocumentStatus }) {
  return status === 'VERIFIED' ? (
    <StatusBadge label="Verified" tone="emerald" />
  ) : (
    <StatusBadge label="Pending Review" tone="amber" />
  );
}

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  switch (status) {
    case 'PAID':
      return <StatusBadge label="Paid" tone="emerald" />;
    case 'PARTIALLY_PAID':
      return <StatusBadge label="Partially Paid" tone="amber" />;
    case 'UNPAID':
      return <StatusBadge label="Unpaid" tone="crimson" />;
  }
}
