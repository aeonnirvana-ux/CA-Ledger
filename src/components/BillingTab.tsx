import React, { useEffect, useState } from 'react';
import { CheckCircle2, FileText, Plus, Printer, Search, X } from 'lucide-react';
import { api } from '../api';
import type { BillingSummary, ClientRecord, FeeInvoice, PaymentMode, PaymentStatus } from '../types';
import { calculateInvoiceAmounts, formatIndianDate, formatINR } from '../utils/caRules';
import { CircularGauge, MiniSparkline } from './Graphics';
import { PaymentStatusBadge } from './StatusBadge';

interface BillingTabProps {
  openCreateSignal: number;
  onDataChanged: () => void;
  onNotify: (message: string) => void;
}

export function BillingTab({
  openCreateSignal,
  onDataChanged,
  onNotify,
}: BillingTabProps) {
  const [summary, setSummary] = useState<BillingSummary | null>(null);
  const [invoices, setInvoices] = useState<FeeInvoice[]>([]);
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [receiptInvoice, setReceiptInvoice] = useState<FeeInvoice | null>(null);

  useEffect(() => {
    if (openCreateSignal > 0) setShowCreateModal(true);
  }, [openCreateSignal]);

  const fetchInvoices = async () => {
    setLoading(true);
    try {
      const [billingData, clientRows] = await Promise.all([
        api.getInvoices({ status: statusFilter, search }),
        clients.length > 0 ? Promise.resolve(clients) : api.getClients(),
      ]);
      setSummary(billingData.summary);
      setInvoices(billingData.invoices);
      if (clients.length === 0) setClients(clientRows);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load fee billing records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      fetchInvoices();
    }, 120);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, statusFilter]);

  const handleQuickMarkPaid = async (invoice: FeeInvoice, mode: PaymentMode = 'NEFT') => {
    try {
      const updated = await api.markInvoicePayment(invoice.id, {
        payment_status: 'PAID',
        payment_mode: mode,
      });
      if (receiptInvoice?.id === updated.id) {
        setReceiptInvoice(updated);
      }
      onNotify(`Invoice ${updated.invoice_number} marked PAID via ${mode}.`);
      fetchInvoices();
      onDataChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to mark invoice paid.');
    }
  };

  const totalVolume = summary
    ? summary.total_collected + summary.pending_receivables
    : 0;
  const collectedPct =
    summary && totalVolume > 0
      ? Math.round((summary.total_collected / totalVolume) * 100)
      : 0;

  return (
    <div className="space-y-6">
      {/* Apple Wallet-Style Colorful Billing Slide Cards with Live Graphics */}
      <section aria-label="Fee billing summary">
        <div className="slide-rail flex gap-4 overflow-x-auto snap-x snap-mandatory pb-1 -mx-1 px-1">
          <div className="snap-start shrink-0 w-[300px] md:flex-1 rounded-3xl p-5 bg-gradient-to-br from-[#0A84FF] via-[#5856D6] to-[#AF52DE] text-white shadow-[0_14px_30px_-14px_rgba(88,86,214,0.55)] flex flex-col justify-between min-h-[158px]">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-blue-100">Total Billed This Month</p>
                <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums tracking-tight">
                  {summary ? formatINR(summary.total_billed_this_month) : '—'}
                </p>
              </div>
              <MiniSparkline
                values={[28, 35, 32, 46, 52, 61, 68]}
                stroke="#FFFFFF"
                fill="rgba(255,255,255,0.2)"
                width={90}
                height={38}
              />
            </div>
            <p className="mt-3 pt-3 border-t border-white/15 text-xs text-blue-50">
              Inclusive of 18% GST · December 2026
            </p>
          </div>

          <div className="snap-start shrink-0 w-[300px] md:flex-1 rounded-3xl p-5 bg-gradient-to-br from-[#10B981] via-[#00B3A6] to-[#0EA5E9] text-white shadow-[0_14px_30px_-14px_rgba(16,185,129,0.5)] flex flex-col justify-between min-h-[158px]">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-emerald-50">Total Collected (₹)</p>
                <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums tracking-tight">
                  {summary ? formatINR(summary.total_collected) : '—'}
                </p>
              </div>
              <CircularGauge
                percentage={collectedPct}
                size={56}
                strokeWidth={5.5}
                trackColor="rgba(255,255,255,0.25)"
                strokeColor="#FFFFFF"
              />
            </div>
            <p className="mt-3 pt-3 border-t border-white/15 text-xs text-emerald-50">
              {summary
                ? `${summary.paid_count} paid · ${summary.partially_paid_count} partial receipts`
                : 'Loading...'}
            </p>
          </div>

          <div className="snap-start shrink-0 w-[300px] md:flex-1 rounded-3xl p-5 bg-gradient-to-br from-[#FF9500] via-[#FF6B2C] to-[#FF2D55] text-white shadow-[0_14px_30px_-14px_rgba(255,107,44,0.5)] flex flex-col justify-between min-h-[158px]">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-orange-50">Pending Receivables (₹)</p>
                <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums tracking-tight">
                  {summary ? formatINR(summary.pending_receivables) : '—'}
                </p>
              </div>
              <CircularGauge
                percentage={Math.max(0, 100 - collectedPct)}
                size={56}
                strokeWidth={5.5}
                trackColor="rgba(255,255,255,0.25)"
                strokeColor="#FFFFFF"
              />
            </div>
            <p className="mt-3 pt-3 border-t border-white/15 text-xs text-orange-50">
              {summary
                ? `${summary.unpaid_count + summary.partially_paid_count} open invoices awaiting settlement`
                : 'Loading...'}
            </p>
          </div>
        </div>
      </section>

      {/* Filter & Actions Toolbar */}
      <div className="apple-surface rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Invoice No., Client, PAN..."
              aria-label="Search fee invoices"
              className="w-full h-9 pl-9 pr-3 rounded-xl border border-slate-200/80 bg-slate-900/[0.03] text-sm text-[#1D1D1F] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20"
            />
          </div>

          <div className="inline-flex items-center p-1 bg-slate-900/[0.06] rounded-xl">
            {(
              [
                ['ALL', 'All'],
                ['UNPAID', 'Unpaid'],
                ['PARTIALLY_PAID', 'Partially Paid'],
                ['PAID', 'Paid'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setStatusFilter(val)}
                className={`h-8 px-3 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                  statusFilter === val
                    ? 'bg-white text-[#1D1D1F] shadow-xs'
                    : 'text-slate-600 hover:text-[#1D1D1F]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowCreateModal(true)}
          className="sm:hidden inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-gradient-to-b from-[#0A84FF] to-[#007AFF] text-white text-xs font-semibold hover:brightness-105 whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          Generate Invoice
        </button>
      </div>

      {/* Invoices Table */}
      <div className="apple-surface rounded-3xl overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading fee invoices...</div>
        ) : invoices.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No invoices match the selected filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200/70 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 px-6">Invoice &amp; Date</th>
                  <th className="py-3 px-3">Client &amp; Service Description</th>
                  <th className="py-3 px-3 text-right">Prof. Fee</th>
                  <th className="py-3 px-3 text-right">GST (18%)</th>
                  <th className="py-3 px-3 text-right">Total (₹)</th>
                  <th className="py-3 px-3">Status &amp; Mode</th>
                  <th className="py-3 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100/90 text-[13px]">
                {invoices.map((inv) => {
                  const balance = Math.max(0, inv.total_amount - inv.amount_paid);
                  return (
                    <tr key={inv.id} className="hover:bg-blue-50/30 transition-colors">
                      <td className="py-3.5 px-6 font-mono tabular-nums whitespace-nowrap">
                        <p className="text-xs font-bold text-[#1D1D1F]">{inv.invoice_number}</p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {formatIndianDate(inv.invoice_date)}
                        </p>
                      </td>
                      <td className="py-3.5 px-3 max-w-md">
                        <p className="font-semibold text-[#1D1D1F]">{inv.client_name}</p>
                        <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                          {inv.service_description}
                        </p>
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {formatINR(inv.professional_fee)}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-500 whitespace-nowrap">
                        {formatINR(inv.gst_18_percent)}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        <p className="font-bold text-[#1D1D1F]">{formatINR(inv.total_amount)}</p>
                        {balance > 0 && inv.payment_status === 'PARTIALLY_PAID' && (
                          <p className="text-[11px] text-rose-600 font-semibold">Bal: {formatINR(balance)}</p>
                        )}
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <PaymentStatusBadge status={inv.payment_status} />
                        <p className="text-[11px] text-slate-500 mt-1">
                          {inv.payment_mode ? `via ${inv.payment_mode}` : `Due ${formatIndianDate(inv.due_date)}`}
                        </p>
                      </td>
                      <td className="py-3.5 px-6 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setReceiptInvoice(inv)}
                            aria-label={`View printable receipt for ${inv.invoice_number}`}
                            className="inline-flex items-center gap-1 h-8 px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-blue-50 hover:text-[#007AFF] hover:border-blue-200 transition-colors"
                          >
                            <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                            Receipt
                          </button>
                          {inv.payment_status !== 'PAID' && (
                            <button
                              type="button"
                              onClick={() => handleQuickMarkPaid(inv, inv.payment_mode ?? 'NEFT')}
                              aria-label={`Mark ${inv.invoice_number} paid`}
                              className="inline-flex items-center gap-1 h-8 px-3.5 rounded-xl bg-gradient-to-b from-[#34C759] to-[#24B24B] text-white text-xs font-semibold shadow-xs hover:brightness-105"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                              Mark Paid
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showCreateModal && (
        <CreateInvoiceModal
          clients={clients}
          onClose={() => setShowCreateModal(false)}
          onCreated={(created) => {
            setShowCreateModal(false);
            setReceiptInvoice(created);
            fetchInvoices();
            onDataChanged();
            onNotify(`Generated Tax Invoice ${created.invoice_number} for ${created.client_name}.`);
          }}
        />
      )}

      {receiptInvoice && (
        <PrintableReceiptModal
          invoice={receiptInvoice}
          onClose={() => setReceiptInvoice(null)}
          onMarkPaid={(mode) => handleQuickMarkPaid(receiptInvoice, mode)}
        />
      )}
    </div>
  );
}

function CreateInvoiceModal({
  clients,
  onClose,
  onCreated,
}: {
  clients: ClientRecord[];
  onClose: () => void;
  onCreated: (invoice: FeeInvoice) => void;
}) {
  const [clientId, setClientId] = useState(clients[0] ? String(clients[0].id) : '');
  const [serviceDescription, setServiceDescription] = useState(
    'Monthly GST Compliance Retainer (GSTR-1 & 3B) & Advisory'
  );
  const [professionalFee, setProfessionalFee] = useState('25000');
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>('UNPAID');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('NEFT');
  const [invoiceDate, setInvoiceDate] = useState('2026-12-04');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const amounts = calculateInvoiceAmounts(Number(professionalFee) || 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const numericFee = Number(professionalFee);
    if (!Number.isFinite(numericFee) || numericFee <= 0) {
      setError('Enter a valid professional fee amount greater than ₹0.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await api.createInvoice({
        client_id: Number(clientId),
        service_description: serviceDescription.trim(),
        professional_fee: numericFee,
        payment_status: paymentStatus,
        payment_mode: paymentStatus === 'UNPAID' ? null : paymentMode,
        invoice_date: invoiceDate,
      });
      onCreated(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create invoice.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/40 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-invoice-title"
    >
      <div className="bg-white/95 backdrop-blur-xl border border-white/80 rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200/70 flex items-center justify-between">
          <div>
            <h2 id="create-invoice-title" className="text-sm font-bold text-[#1D1D1F]">
              Generate Professional Fee Invoice
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">SAC 998221 · Automatic 18% GST computation</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close generate invoice modal"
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

          <div>
            <label htmlFor="inv-client" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Select Client <span className="text-rose-500">*</span>
            </label>
            <select
              id="inv-client"
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm text-[#1D1D1F]"
            >
              {clients.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {c.client_code} — {c.client_name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="inv-desc" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Professional Service Description <span className="text-rose-500">*</span>
            </label>
            <textarea
              id="inv-desc"
              rows={2}
              required
              value={serviceDescription}
              onChange={(e) => setServiceDescription(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 text-sm text-[#1D1D1F]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="inv-fee" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Professional Fee (₹) <span className="text-rose-500">*</span>
              </label>
              <input
                id="inv-fee"
                type="number"
                min="1"
                step="1"
                required
                value={professionalFee}
                onChange={(e) => setProfessionalFee(e.target.value)}
                className="w-full h-10 px-3.5 rounded-xl border border-slate-200 bg-slate-50/70 text-sm font-mono tabular-nums text-[#1D1D1F]"
              />
            </div>

            <div>
              <label htmlFor="inv-date" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Invoice Date
              </label>
              <input
                id="inv-date"
                type="date"
                value={invoiceDate}
                onChange={(e) => setInvoiceDate(e.target.value)}
                className="w-full h-10 px-3.5 rounded-xl border border-slate-200 bg-slate-50/70 text-sm font-mono text-[#1D1D1F]"
              />
            </div>

            <div>
              <label htmlFor="inv-status" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Payment Status
              </label>
              <select
                id="inv-status"
                value={paymentStatus}
                onChange={(e) => setPaymentStatus(e.target.value as PaymentStatus)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm text-[#1D1D1F]"
              >
                <option value="UNPAID">UNPAID</option>
                <option value="PARTIALLY_PAID">PARTIALLY_PAID (50% Advance)</option>
                <option value="PAID">PAID</option>
              </select>
            </div>

            <div>
              <label htmlFor="inv-mode" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Payment Mode
              </label>
              <select
                id="inv-mode"
                disabled={paymentStatus === 'UNPAID'}
                value={paymentMode}
                onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm text-[#1D1D1F] disabled:bg-slate-100 disabled:text-slate-400"
              >
                <option value="NEFT">NEFT / RTGS</option>
                <option value="UPI">UPI</option>
                <option value="Cheque">Cheque</option>
              </select>
            </div>
          </div>

          {/* Live Tax Computation Summary */}
          <div className="bg-blue-50/60 border border-blue-200/60 rounded-2xl p-4 text-xs space-y-1.5 font-mono tabular-nums">
            <div className="flex justify-between text-slate-600">
              <span>Taxable Professional Fee</span>
              <span>{formatINR(amounts.professionalFee, true)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>CGST (9%) + SGST (9%)</span>
              <span>{formatINR(amounts.gst18Percent, true)}</span>
            </div>
            <div className="flex justify-between text-sm font-bold text-[#1D1D1F] pt-2 border-t border-blue-200/70">
              <span>Grand Total Payable</span>
              <span>{formatINR(amounts.totalAmount, true)}</span>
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
              {submitting ? 'Generating...' : 'Generate Tax Invoice'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function PrintableReceiptModal({
  invoice,
  onClose,
  onMarkPaid,
}: {
  invoice: FeeInvoice;
  onClose: () => void;
  onMarkPaid: (mode: PaymentMode) => void;
}) {
  const [selectedMode, setSelectedMode] = useState<PaymentMode>(invoice.payment_mode ?? 'NEFT');
  const amounts = calculateInvoiceAmounts(invoice.professional_fee);
  const balance = Math.max(0, invoice.total_amount - invoice.amount_paid);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="printable-invoice-title"
    >
      <div className="bg-white/95 backdrop-blur-xl border border-white/80 rounded-3xl shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Non-print Action Bar */}
        <div className="no-print px-6 py-4 bg-slate-50/90 border-b border-slate-200/70 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 id="printable-invoice-title" className="text-sm font-bold text-[#1D1D1F]">
              Tax Invoice / Fee Receipt — {invoice.invoice_number}
            </h2>
            <PaymentStatusBadge status={invoice.payment_status} />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-100"
            >
              <Printer className="w-3.5 h-3.5 text-[#007AFF]" aria-hidden="true" />
              Print / Save PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close invoice receipt modal"
              className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-200/70"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Invoice Sheet */}
        <div id="printable-invoice-sheet" className="p-6 sm:p-8 overflow-y-auto flex-1 bg-white text-[#1D1D1F] space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b-2 border-[#1D1D1F]">
            <div>
              <p className="font-display text-lg font-bold tracking-tight text-[#1D1D1F]">
                Deshmukh, Iyer &amp; Associates
              </p>
              <p className="text-xs font-medium text-slate-600">
                Chartered Accountants · ICAI Firm Reg. No. 114829W
              </p>
              <p className="text-xs text-slate-500 mt-1">
                402, Nariman Chambers, Nariman Point, Mumbai — 400021
              </p>
              <p className="text-xs font-mono text-slate-600 mt-0.5">
                Firm GSTIN: 27AAFDL4829K1Z4 · PAN: AAFDL4829K
              </p>
            </div>
            <div className="text-left sm:text-right">
              <p className="text-xs font-semibold tracking-wider text-[#007AFF]">
                {invoice.payment_status === 'PAID' ? 'TAX INVOICE & FEE RECEIPT' : 'TAX INVOICE / FEE MEMO'}
              </p>
              <p className="font-mono text-base font-bold text-[#1D1D1F] mt-1">
                {invoice.invoice_number}
              </p>
              <p className="text-xs text-slate-600 font-mono tabular-nums mt-1">
                Date: {formatIndianDate(invoice.invoice_date)}
              </p>
              <p className="text-xs text-slate-600 font-mono tabular-nums">
                Due: {formatIndianDate(invoice.due_date)}
              </p>
            </div>
          </div>

          {/* Bill To */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <p className="font-semibold text-slate-500">Billed To</p>
              <p className="text-sm font-bold text-[#1D1D1F] mt-1">{invoice.client_name}</p>
              <p className="text-slate-600 mt-0.5">
                Attn: {invoice.contact_person} ({invoice.entity_type})
              </p>
              <p className="text-slate-600">{invoice.email}</p>
            </div>
            <div className="sm:text-right font-mono tabular-nums space-y-1">
              <p className="text-slate-600">Client Code: {invoice.client_code}</p>
              <p className="text-[#1D1D1F] font-semibold">Client PAN: {invoice.pan_number}</p>
              <p className="text-slate-600">
                Client GSTIN: {invoice.gstin ?? 'Unregistered'}
              </p>
            </div>
          </div>

          {/* Line Items */}
          <table className="w-full text-left border-collapse border border-slate-200 rounded-xl overflow-hidden text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <th className="py-2.5 px-3">Particulars of Professional Services</th>
                <th className="py-2.5 px-3 text-center">SAC</th>
                <th className="py-2.5 px-3 text-right">Amount (₹)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              <tr>
                <td className="py-3.5 px-3 text-[#1D1D1F] font-medium">
                  {invoice.service_description}
                </td>
                <td className="py-3.5 px-3 text-center font-mono text-slate-600">
                  {invoice.sac_code}
                </td>
                <td className="py-3.5 px-3 text-right font-mono tabular-nums text-[#1D1D1F]">
                  {formatINR(amounts.professionalFee, true)}
                </td>
              </tr>
              <tr>
                <td className="py-2 px-3 text-slate-600" colSpan={2}>
                  Add: Central GST (CGST @ 9%)
                </td>
                <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700">
                  {formatINR(amounts.cgst9Percent, true)}
                </td>
              </tr>
              <tr>
                <td className="py-2 px-3 text-slate-600" colSpan={2}>
                  Add: State GST (SGST @ 9%)
                </td>
                <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700">
                  {formatINR(amounts.sgst9Percent, true)}
                </td>
              </tr>
              <tr className="bg-slate-50 font-bold text-sm">
                <td className="py-3 px-3 text-[#1D1D1F]" colSpan={2}>
                  Total Invoice Amount (Incl. 18% GST)
                </td>
                <td className="py-3 px-3 text-right font-mono tabular-nums text-[#1D1D1F]">
                  {formatINR(invoice.total_amount, true)}
                </td>
              </tr>
            </tbody>
          </table>

          {/* Settlement & Remittance Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 text-xs">
            <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-3.5 space-y-1">
              <p className="font-semibold text-[#1D1D1F]">NEFT / UPI Remittance Details</p>
              <p className="text-slate-600">Account Name: Deshmukh, Iyer &amp; Associates</p>
              <p className="font-mono text-slate-700">HDFC Bank · A/C 50200048192044</p>
              <p className="font-mono text-slate-700">IFSC: HDFC0000060 · UPI: ledgerguardca@hdfcbank</p>
            </div>
            <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-3.5 space-y-1 font-mono tabular-nums">
              <p className="font-sans font-semibold text-[#1D1D1F]">Payment Summary</p>
              <div className="flex justify-between text-slate-600">
                <span>Amount Received:</span>
                <span className="text-emerald-600 font-semibold">{formatINR(invoice.amount_paid, true)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Balance Due:</span>
                <span className={balance > 0 ? 'text-rose-600 font-semibold' : 'text-slate-700'}>
                  {formatINR(balance, true)}
                </span>
              </div>
              {invoice.payment_mode && (
                <p className="text-[11px] text-slate-500 pt-1">
                  Mode: {invoice.payment_mode}
                  {invoice.paid_date ? ` · Settled ${formatIndianDate(invoice.paid_date)}` : ''}
                </p>
              )}
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 flex items-end justify-between text-[11px] text-slate-500">
            <p>Subject to Mumbai Jurisdiction · E.&amp;O.E.</p>
            <div className="text-right">
              <p className="font-semibold text-[#1D1D1F]">For Deshmukh, Iyer &amp; Associates</p>
              <p className="mt-4">Authorized Partner Signatory (CA Vikram Deshmukh)</p>
            </div>
          </div>
        </div>

        {/* Bottom Quick Mark Paid Bar */}
        {invoice.payment_status !== 'PAID' && (
          <div className="no-print px-6 py-4 bg-slate-50/90 border-t border-slate-200/70 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <label htmlFor="receipt-pay-mode" className="text-xs font-semibold text-slate-700">
                Payment Mode:
              </label>
              <select
                id="receipt-pay-mode"
                value={selectedMode}
                onChange={(e) => setSelectedMode(e.target.value as PaymentMode)}
                className="h-8 px-2.5 rounded-xl border border-slate-200 bg-white text-xs font-medium text-[#1D1D1F]"
              >
                <option value="NEFT">NEFT</option>
                <option value="UPI">UPI</option>
                <option value="Cheque">Cheque</option>
              </select>
            </div>
            <button
              type="button"
              onClick={() => onMarkPaid(selectedMode)}
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-gradient-to-b from-[#34C759] to-[#24B24B] text-white text-xs font-semibold shadow-sm hover:brightness-105"
            >
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              Mark Paid ({formatINR(invoice.total_amount)})
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
