import type { ComplianceCategory, FilingType, TaskStatus } from '../types.ts';

export const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
export const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
export const TAN_REGEX = /^[A-Z]{4}[0-9]{5}[A-Z]$/;

export const DOCUMENT_CATEGORIES = [
  'Bank Statements',
  'Form 16 / 26AS / AIS',
  'Purchase & Sales Register',
  'Incorporation / Partnership Deed',
  'Filed ITR-V / GST Receipts',
] as const;

export const COMPLIANCE_CATEGORIES: ComplianceCategory[] = [
  'GST (GSTR-1/3B)',
  'Income Tax (ITR)',
  'TDS Return',
  'ROC / MCA Annual',
  'Tax Audit',
];

export const FILING_TYPES: FilingType[] = [
  'GSTR-1',
  'GSTR-3B',
  'ITR-3',
  'ITR-4',
  'ITR-6',
  'TDS 24Q',
  'TDS 26Q',
  'AOC-4',
  'MGT-7',
  'Tax Audit 3CD',
];

export function normalizeStatutoryId(value: string | null | undefined): string {
  return (value ?? '').trim().toUpperCase().replace(/\s+/g, '');
}

export function isValidPAN(pan: string): boolean {
  return PAN_REGEX.test(normalizeStatutoryId(pan));
}

export function isValidGSTIN(gstin: string): boolean {
  const cleaned = normalizeStatutoryId(gstin);
  if (!cleaned) return true; // Optional for non-GST registered entities
  return GSTIN_REGEX.test(cleaned);
}

export function isValidTAN(tan: string): boolean {
  const cleaned = normalizeStatutoryId(tan);
  if (!cleaned) return true; // Optional for non-deductor entities
  return TAN_REGEX.test(cleaned);
}

export function maskPAN(pan: string): string {
  const cleaned = normalizeStatutoryId(pan);
  if (cleaned.length !== 10) return '••••••••••';
  return `${cleaned.slice(0, 2)}••••${cleaned.slice(6)}`;
}

export function getComplianceCategory(filingType: FilingType): ComplianceCategory {
  switch (filingType) {
    case 'GSTR-1':
    case 'GSTR-3B':
      return 'GST (GSTR-1/3B)';
    case 'ITR-3':
    case 'ITR-4':
    case 'ITR-6':
      return 'Income Tax (ITR)';
    case 'TDS 24Q':
    case 'TDS 26Q':
      return 'TDS Return';
    case 'AOC-4':
    case 'MGT-7':
      return 'ROC / MCA Annual';
    case 'Tax Audit 3CD':
      return 'Tax Audit';
  }
}

export interface InvoiceAmounts {
  professionalFee: number;
  gst18Percent: number;
  cgst9Percent: number;
  sgst9Percent: number;
  totalAmount: number;
}

export function calculateInvoiceAmounts(professionalFee: number): InvoiceAmounts {
  const fee = Math.round(Math.max(0, Number(professionalFee) || 0) * 100) / 100;
  const gst18Percent = Math.round(fee * 0.18 * 100) / 100;
  const cgst9Percent = Math.round((gst18Percent / 2) * 100) / 100;
  const sgst9Percent = Math.round((gst18Percent - cgst9Percent) * 100) / 100;
  const totalAmount = Math.round((fee + gst18Percent) * 100) / 100;
  return {
    professionalFee: fee,
    gst18Percent,
    cgst9Percent,
    sgst9Percent,
    totalAmount,
  };
}

export function formatINR(amount: number, includePaise = false): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: includePaise ? 2 : 0,
    maximumFractionDigits: includePaise ? 2 : 0,
  }).format(safe);
}

export type UrgencyLevel = 'OVERDUE' | 'DUE_THIS_WEEK' | 'UPCOMING' | 'FILED';

export interface DueClassification {
  urgency: UrgencyLevel;
  daysRemaining: number;
  label: string;
}

export function classifyDueDate(
  dueDateIso: string,
  status: TaskStatus,
  referenceDateIso: string
): DueClassification {
  const dueMs = Date.parse(`${dueDateIso.slice(0, 10)}T00:00:00Z`);
  const refMs = Date.parse(`${referenceDateIso.slice(0, 10)}T00:00:00Z`);
  const daysRemaining = Math.round((dueMs - refMs) / 86_400_000);

  if (status === 'FILED') {
    return { urgency: 'FILED', daysRemaining, label: 'Filed' };
  }
  if (daysRemaining < 0) {
    const overdueDays = Math.abs(daysRemaining);
    return {
      urgency: 'OVERDUE',
      daysRemaining,
      label: overdueDays === 1 ? '1 day overdue' : `${overdueDays} days overdue`,
    };
  }
  if (daysRemaining === 0) {
    return { urgency: 'DUE_THIS_WEEK', daysRemaining: 0, label: 'Due today' };
  }
  if (daysRemaining <= 7) {
    return {
      urgency: 'DUE_THIS_WEEK',
      daysRemaining,
      label: daysRemaining === 1 ? 'Due tomorrow' : `Due in ${daysRemaining} days`,
    };
  }
  return {
    urgency: 'UPCOMING',
    daysRemaining,
    label: `Due in ${daysRemaining} days`,
  };
}

export function getNextClientCode(existingCodes: string[]): string {
  let maxNum = 100;
  for (const code of existingCodes) {
    const match = /^CL-(\d+)$/i.exec(code.trim());
    if (match) {
      const parsed = Number.parseInt(match[1], 10);
      if (parsed > maxNum) maxNum = parsed;
    }
  }
  return `CL-${maxNum + 1}`;
}

export function getNextInvoiceNumber(existingNumbers: string[], fyLabel = '26-27'): string {
  let maxSeq = 1000;
  const prefix = `LG/${fyLabel}/`;
  for (const inv of existingNumbers) {
    const parts = inv.split('/');
    const tail = parts[parts.length - 1];
    const parsed = Number.parseInt(tail, 10);
    if (Number.isFinite(parsed) && parsed > maxSeq) {
      maxSeq = parsed;
    }
  }
  return `${prefix}${maxSeq + 1}`;
}

export function sanitizeFileName(rawName: string): string {
  const base = rawName.replace(/[/\\]+/g, '_').replace(/\.\.+/g, '.').replace(/[^\w.\- ()]/g, '').trim();
  if (!base || base === '.' || base === '..') {
    return 'document.txt';
  }
  return base.slice(0, 120);
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatIndianDate(isoDate: string | null | undefined): string {
  if (!isoDate) return '—';
  const clean = isoDate.slice(0, 10);
  const parsed = new Date(`${clean}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(parsed);
}
