import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  Lock,
  Search,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import { api } from '../api';
import type {
  ClientDocument,
  ClientDocumentDetail,
  DocumentCategory,
  StaffMember,
  VaultFolderSummary,
} from '../types';
import { DOCUMENT_CATEGORIES, formatFileSize, formatIndianDate } from '../utils/caRules';
import { MacFolderGraphic } from './Graphics';
import { DocumentStatusBadge } from './StatusBadge';

interface UnlockedSession {
  token: string;
  pan: string;
  method: 'PAN' | 'PARTNER_PIN';
}

interface VaultTabProps {
  staff: StaffMember[];
  targetClientId: number | null;
  onClearTargetClient: () => void;
  onDataChanged: () => void;
  onNotify: (message: string) => void;
}

export function VaultTab({
  staff,
  targetClientId,
  onClearTargetClient,
  onDataChanged,
  onNotify,
}: VaultTabProps) {
  const [folders, setFolders] = useState<VaultFolderSummary[]>([]);
  const [loadingFolders, setLoadingFolders] = useState(true);
  const [search, setSearch] = useState('');

  // In-memory only vault unlock tokens (never persisted to browser storage)
  const [unlockedSessions, setUnlockedSessions] = useState<Record<number, UnlockedSession>>({});
  const [gateFolder, setGateFolder] = useState<VaultFolderSummary | null>(null);

  const [activeFolder, setActiveFolder] = useState<VaultFolderSummary | null>(null);
  const [documents, setDocuments] = useState<ClientDocument[]>([]);
  const [loadingDocs, setLoadingDocs] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');

  const [showUploadModal, setShowUploadModal] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<ClientDocumentDetail | null>(null);

  const fetchFolders = async (queryText = search) => {
    setLoadingFolders(true);
    try {
      const data = await api.getVaultFolders(queryText);
      setFolders(data);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load vault folders.');
    } finally {
      setLoadingFolders(false);
    }
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      fetchFolders(search);
    }, 120);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  useEffect(() => {
    if (!targetClientId || folders.length === 0) return;
    const match = folders.find((f) => f.client_id === targetClientId);
    if (match) {
      handleSelectFolder(match);
      onClearTargetClient();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetClientId, folders]);

  const loadFolderDocuments = async (folder: VaultFolderSummary, token: string) => {
    setLoadingDocs(true);
    try {
      const docs = await api.getVaultDocuments(folder.client_id, token);
      setDocuments(docs);
      setActiveFolder(folder);
      setCategoryFilter('ALL');
    } catch (err) {
      setUnlockedSessions((prev) => {
        const next = { ...prev };
        delete next[folder.client_id];
        return next;
      });
      setGateFolder(folder);
      onNotify(err instanceof Error ? err.message : 'Session expired. Verify PAN to unlock.');
    } finally {
      setLoadingDocs(false);
    }
  };

  const handleSelectFolder = (folder: VaultFolderSummary) => {
    const existing = unlockedSessions[folder.client_id];
    if (existing) {
      loadFolderDocuments(folder, existing.token);
    } else {
      setGateFolder(folder);
    }
  };

  const handleLockFolder = (clientId: number) => {
    setUnlockedSessions((prev) => {
      const next = { ...prev };
      delete next[clientId];
      return next;
    });
    setActiveFolder(null);
    setDocuments([]);
    onNotify('Client folder re-locked.');
  };

  const handleToggleDocStatus = async (doc: ClientDocument) => {
    if (!activeFolder) return;
    const session = unlockedSessions[activeFolder.client_id];
    if (!session) return;
    const nextStatus = doc.status === 'VERIFIED' ? 'PENDING_REVIEW' : 'VERIFIED';
    try {
      const updated = await api.updateDocumentStatus(doc.id, session.token, nextStatus);
      setDocuments((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
      onNotify(`Document "${updated.file_name}" marked ${updated.status === 'VERIFIED' ? 'Verified' : 'Pending Review'}.`);
      fetchFolders(search);
      onDataChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update document status.');
    }
  };

  const handleOpenPreview = async (doc: ClientDocument) => {
    if (!activeFolder) return;
    const session = unlockedSessions[activeFolder.client_id];
    if (!session) return;
    try {
      const detail = await api.previewVaultDocument(doc.id, session.token);
      setPreviewDoc(detail);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not load document preview.');
    }
  };

  const handleDownload = async (doc: ClientDocument) => {
    if (!activeFolder) return;
    const session = unlockedSessions[activeFolder.client_id];
    if (!session) return;
    try {
      await api.downloadVaultDocument(doc.id, session.token, doc.file_name);
      onNotify(`Downloaded ${doc.file_name}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Download failed.');
    }
  };

  // UNLOCKED FOLDER WORKSPACE VIEW
  if (activeFolder) {
    const session = unlockedSessions[activeFolder.client_id];
    const filteredDocs =
      categoryFilter === 'ALL'
        ? documents
        : documents.filter((d) => d.category === categoryFilter);

    return (
      <div className="space-y-5">
        {/* Unlocked Folder Hero Header */}
        <div className="apple-surface rounded-3xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <button
              type="button"
              onClick={() => setActiveFolder(null)}
              aria-label="Back to all client vault folders"
              className="p-2.5 rounded-2xl border border-slate-200/80 bg-white text-slate-600 hover:bg-slate-50 hover:text-[#1D1D1F] shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <MacFolderGraphic entityType={activeFolder.entity_type} unlocked />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-[#1D1D1F] truncate">
                  {activeFolder.client_name}
                </h2>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/12 text-emerald-700 border border-emerald-500/20">
                  <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  Unlocked ({session?.method === 'PAN' ? 'PAN Verified' : 'Partner PIN'})
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
                {activeFolder.client_code} · PAN {session?.pan ?? activeFolder.pan_masked} ·{' '}
                {activeFolder.encryption_key_ref}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleLockFolder(activeFolder.client_id)}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
              Lock Folder
            </button>
            <button
              type="button"
              onClick={() => setShowUploadModal(true)}
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-gradient-to-b from-[#0A84FF] to-[#007AFF] text-white text-xs font-semibold shadow-sm hover:brightness-105"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              Upload Document
            </button>
          </div>
        </div>

        {/* Horizontal Category Slide Filter Rail */}
        <div className="slide-rail flex items-center gap-2 overflow-x-auto apple-surface rounded-2xl p-2">
          <button
            type="button"
            onClick={() => setCategoryFilter('ALL')}
            className={`h-8 px-3.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
              categoryFilter === 'ALL'
                ? 'bg-gradient-to-r from-[#0A84FF] to-[#5856D6] text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-900/5 hover:text-[#1D1D1F]'
            }`}
          >
            All Documents ({documents.length})
          </button>
          {DOCUMENT_CATEGORIES.map((cat) => {
            const count = documents.filter((d) => d.category === cat).length;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`h-8 px-3.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                  categoryFilter === cat
                    ? 'bg-gradient-to-r from-[#AF52DE] to-[#5856D6] text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-900/5 hover:text-[#1D1D1F]'
                }`}
              >
                {cat} ({count})
              </button>
            );
          })}
        </div>

        {/* Documents Table */}
        <div className="apple-surface rounded-3xl overflow-hidden">
          {loadingDocs ? (
            <div className="p-8 text-center text-sm text-slate-500">Decrypting folder contents...</div>
          ) : filteredDocs.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm font-semibold text-slate-700">No documents in this category yet.</p>
              <p className="text-xs text-slate-500 mt-1">
                Upload bank statements, Form 26AS/AIS, GST registers, or filed acknowledgments.
              </p>
              <button
                type="button"
                onClick={() => setShowUploadModal(true)}
                className="mt-4 inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-gradient-to-b from-[#0A84FF] to-[#007AFF] text-white text-xs font-semibold hover:brightness-105"
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                Upload First Document
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200/70 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                    <th className="py-3 px-6">Document Name &amp; Category</th>
                    <th className="py-3 px-3">Financial Year</th>
                    <th className="py-3 px-3">Uploaded By</th>
                    <th className="py-3 px-3 text-right">Size</th>
                    <th className="py-3 px-3">Review Status</th>
                    <th className="py-3 px-6 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100/90 text-[13px]">
                  {filteredDocs.map((doc) => (
                    <tr key={doc.id} className="hover:bg-blue-50/30 transition-colors">
                      <td className="py-3.5 px-6">
                        <div className="flex items-start gap-3">
                          <span className="w-8 h-8 rounded-xl bg-blue-50 text-[#007AFF] flex items-center justify-center shrink-0">
                            <FileText className="w-4 h-4" aria-hidden="true" />
                          </span>
                          <div className="min-w-0">
                            <p className="font-semibold text-[#1D1D1F]">{doc.file_name}</p>
                            <p className="text-xs text-slate-500 mt-0.5">
                              {doc.category}
                              {doc.notes ? ` · ${doc.notes}` : ''}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-3 font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                        {doc.financial_year}
                      </td>
                      <td className="py-3.5 px-3 text-slate-700 whitespace-nowrap">
                        <p className="font-medium">{doc.uploaded_by}</p>
                        <p className="text-[11px] text-slate-400 font-mono tabular-nums">
                          {formatIndianDate(doc.created_at)}
                        </p>
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                        {formatFileSize(doc.file_size)}
                      </td>
                      <td className="py-3.5 px-3">
                        <button
                          type="button"
                          onClick={() => handleToggleDocStatus(doc)}
                          aria-label={`Toggle verification status for ${doc.file_name}`}
                          title="Click to toggle Verified / Pending Review"
                        >
                          <DocumentStatusBadge status={doc.status} />
                        </button>
                      </td>
                      <td className="py-3.5 px-6 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleOpenPreview(doc)}
                            aria-label={`Preview ${doc.file_name}`}
                            className="inline-flex items-center gap-1 h-8 px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-blue-50 hover:text-[#007AFF] hover:border-blue-200 transition-colors"
                          >
                            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                            Preview
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownload(doc)}
                            aria-label={`Download ${doc.file_name}`}
                            className="inline-flex items-center gap-1 h-8 px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <Download className="w-3.5 h-3.5" aria-hidden="true" />
                            Download
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {showUploadModal && session && (
          <UploadDocumentModal
            clientId={activeFolder.client_id}
            clientName={activeFolder.client_name}
            vaultToken={session.token}
            staff={staff}
            onClose={() => setShowUploadModal(false)}
            onUploaded={(created) => {
              setShowUploadModal(false);
              setDocuments((prev) => [created, ...prev]);
              fetchFolders(search);
              onDataChanged();
              onNotify(`Uploaded "${created.file_name}" into ${activeFolder.client_code} vault.`);
            }}
          />
        )}

        {previewDoc && (
          <DocumentPreviewModal
            doc={previewDoc}
            onClose={() => setPreviewDoc(null)}
            onDownload={() => handleDownload(previewDoc)}
            onVerify={async () => {
              await handleToggleDocStatus(previewDoc);
              setPreviewDoc((prev) =>
                prev
                  ? { ...prev, status: prev.status === 'VERIFIED' ? 'PENDING_REVIEW' : 'VERIFIED' }
                  : null
              );
            }}
          />
        )}
      </div>
    );
  }

  // CLIENT FOLDER GRID VIEW (macOS Finder-inspired multi-color 3D folder cards)
  return (
    <div className="space-y-5">
      <div className="apple-surface rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search client folder by Name, Code, or PAN..."
            aria-label="Search client vault folders"
            className="w-full h-9 pl-9 pr-3 rounded-xl border border-slate-200/80 bg-slate-900/[0.03] text-sm text-[#1D1D1F] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#AF52DE]/25"
          />
        </div>
        <p className="text-xs text-slate-500">
          Color-coded by entity · Protected by client 10-char PAN (or Master Partner PIN{' '}
          <span className="font-mono font-bold text-[#AF52DE]">1234</span>)
        </p>
      </div>

      {loadingFolders ? (
        <div className="apple-surface rounded-3xl p-8 text-center text-sm text-slate-500">
          Loading encrypted client folders...
        </div>
      ) : folders.length === 0 ? (
        <div className="apple-surface rounded-3xl p-10 text-center text-sm text-slate-500">
          No client folders match your search.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {folders.map((folder) => {
            const isUnlocked = Boolean(unlockedSessions[folder.client_id]);
            return (
              <button
                key={folder.folder_id}
                type="button"
                onClick={() => handleSelectFolder(folder)}
                className="text-left apple-surface rounded-3xl p-5 hover:bg-white hover:translate-y-[-2px] transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF]/30 flex flex-col justify-between gap-4"
              >
                <div className="flex items-start justify-between gap-3 w-full">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <MacFolderGraphic entityType={folder.entity_type} unlocked={isUnlocked} />
                    <div className="min-w-0">
                      <p className="text-[11px] font-mono tabular-nums text-slate-500 truncate">
                        {folder.client_code} · {folder.entity_type}
                      </p>
                      <h3 className="text-sm font-bold text-[#1D1D1F] mt-0.5 truncate">
                        {folder.client_name}
                      </h3>
                    </div>
                  </div>
                  <span className="font-mono tabular-nums text-xs font-bold px-2.5 py-1 rounded-full bg-slate-900/[0.06] text-[#1D1D1F] whitespace-nowrap shrink-0">
                    {folder.file_count} {folder.file_count === 1 ? 'file' : 'files'}
                  </span>
                </div>

                <div className="pt-3 border-t border-slate-200/70 flex items-center justify-between gap-2 text-xs w-full">
                  <span className="font-mono tabular-nums text-slate-600">
                    PAN: {isUnlocked ? unlockedSessions[folder.client_id].pan : folder.pan_masked}
                  </span>
                  <div className="flex items-center gap-2">
                    {folder.pending_review_count > 0 && (
                      <span className="text-[11px] font-semibold text-orange-700 bg-orange-500/12 border border-orange-500/20 px-2 py-0.5 rounded-lg">
                        {folder.pending_review_count} pending
                      </span>
                    )}
                    <span
                      className={`text-[11px] font-semibold ${
                        isUnlocked ? 'text-emerald-600' : 'text-slate-500'
                      }`}
                    >
                      {isUnlocked ? 'Unlocked' : 'PAN Locked'}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {gateFolder && (
        <PanSecurityGateModal
          folder={gateFolder}
          onClose={() => setGateFolder(null)}
          onUnlocked={(result) => {
            setUnlockedSessions((prev) => ({
              ...prev,
              [gateFolder.client_id]: {
                token: result.token,
                pan: result.client.pan_number,
                method: result.method,
              },
            }));
            const target = gateFolder;
            setGateFolder(null);
            loadFolderDocuments(target, result.token);
            onNotify(`Unlocked ${target.client_code} (${target.client_name}) document vault.`);
          }}
        />
      )}
    </div>
  );
}

function PanSecurityGateModal({
  folder,
  onClose,
  onUnlocked,
}: {
  folder: VaultFolderSummary;
  onClose: () => void;
  onUnlocked: (res: {
    token: string;
    method: 'PAN' | 'PARTNER_PIN';
    client: { id: number; client_code: string; client_name: string; pan_number: string };
  }) => void;
}) {
  const [passcode, setPasscode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!passcode.trim()) {
      setError('Enter the client 10-character PAN or Master Partner PIN.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.unlockVaultFolder(folder.client_id, passcode.trim());
      onUnlocked(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/40 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pan-gate-title"
    >
      <div className="bg-white/95 backdrop-blur-xl border border-white/80 rounded-3xl shadow-2xl w-full max-w-md overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200/70 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="w-7 h-7 rounded-xl bg-purple-500/15 text-[#AF52DE] flex items-center justify-center">
              <Lock className="w-4 h-4" aria-hidden="true" />
            </span>
            <h2 id="pan-gate-title" className="text-sm font-bold text-[#1D1D1F]">
              PAN Security Gate — Unlock Vault Folder
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close PAN security gate"
            className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 flex items-center gap-3.5 text-xs">
            <MacFolderGraphic entityType={folder.entity_type} unlocked={false} />
            <div>
              <p className="font-bold text-[#1D1D1F]">{folder.client_name}</p>
              <p className="mt-0.5 text-slate-500 font-mono tabular-nums">
                {folder.client_code} · Masked PAN: {folder.pan_masked}
              </p>
            </div>
          </div>

          {error && (
            <div role="alert" className="px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="vault-passcode" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Client 10-Character PAN or Master Partner PIN
            </label>
            <input
              id="vault-passcode"
              type="password"
              autoFocus
              required
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              placeholder="Enter Client PAN or PIN 1234"
              className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50/70 text-sm font-mono uppercase tracking-wider text-[#1D1D1F] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#AF52DE]/30"
            />
            <p className="mt-2 text-[11px] text-slate-500">
              Verified server-side. Demo access: enter this client&rsquo;s 10-char PAN or Partner PIN{' '}
              <span className="font-mono font-bold text-[#AF52DE]">1234</span>.
            </p>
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
              className="h-9 px-4 rounded-xl bg-gradient-to-b from-[#C16EF0] to-[#AF52DE] text-white text-xs font-semibold shadow-sm hover:brightness-105 disabled:opacity-60"
            >
              {submitting ? 'Verifying...' : 'Unlock Folder'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function UploadDocumentModal({
  clientId,
  clientName,
  vaultToken,
  staff,
  onClose,
  onUploaded,
}: {
  clientId: number;
  clientName: string;
  vaultToken: string;
  staff: StaffMember[];
  onClose: () => void;
  onUploaded: (doc: ClientDocument) => void;
}) {
  const [category, setCategory] = useState<DocumentCategory>('Bank Statements');
  const [fileName, setFileName] = useState('');
  const [financialYear, setFinancialYear] = useState('FY 2026-27');
  const [uploadedBy, setUploadedBy] = useState(staff[0]?.full_name ?? 'CA Vikram Deshmukh');
  const [status, setStatus] = useState<'VERIFIED' | 'PENDING_REVIEW'>('PENDING_REVIEW');
  const [notes, setNotes] = useState('');
  const [fileContent, setFileContent] = useState('');
  const [fileSize, setFileSize] = useState<number>(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setFileSize(file.size);
    if (file.type.startsWith('text/') || file.name.endsWith('.csv') || file.name.endsWith('.txt')) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setFileContent(reader.result.slice(0, 100_000));
        }
      };
      reader.readAsText(file);
    } else {
      setFileContent(`Binary attachment metadata recorded for ${file.name} (${formatFileSize(file.size)}).`);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!fileName.trim()) {
      setError('Enter a document file name or attach a file.');
      return;
    }
    setSubmitting(true);
    try {
      const created = await api.uploadVaultDocument(clientId, vaultToken, {
        category,
        file_name: fileName.trim(),
        financial_year: financialYear.trim(),
        uploaded_by: uploadedBy,
        status,
        notes: notes.trim(),
        file_content: fileContent.trim() || undefined,
        file_size: fileSize || undefined,
      });
      onUploaded(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/40 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upload-doc-title"
    >
      <div className="bg-white/95 backdrop-blur-xl border border-white/80 rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200/70 flex items-center justify-between">
          <div>
            <h2 id="upload-doc-title" className="text-sm font-bold text-[#1D1D1F]">
              Upload Document to Vault
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">{clientName}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close upload document modal"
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
            <label htmlFor="doc-file-picker" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Attach File (Optional — PDF, CSV, TXT, PNG)
            </label>
            <input
              id="doc-file-picker"
              type="file"
              accept=".pdf,.csv,.txt,.png,.jpg,.jpeg"
              onChange={handleFileInput}
              className="block w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-xl file:border file:border-slate-200 file:text-xs file:font-semibold file:bg-slate-50 file:text-slate-700 hover:file:bg-slate-100"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="doc-name" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Document File Name <span className="text-rose-500">*</span>
              </label>
              <input
                id="doc-name"
                type="text"
                required
                value={fileName}
                onChange={(e) => setFileName(e.target.value)}
                placeholder="e.g., HDFC_Bank_Statement_Nov2026.pdf"
                className="w-full h-10 px-3.5 rounded-xl border border-slate-200 bg-slate-50/70 text-sm text-[#1D1D1F]"
              />
            </div>

            <div>
              <label htmlFor="doc-category" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Document Category
              </label>
              <select
                id="doc-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as DocumentCategory)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm text-[#1D1D1F]"
              >
                {DOCUMENT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="doc-fy" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Financial / Assessment Year
              </label>
              <input
                id="doc-fy"
                type="text"
                value={financialYear}
                onChange={(e) => setFinancialYear(e.target.value)}
                placeholder="FY 2026-27"
                className="w-full h-10 px-3.5 rounded-xl border border-slate-200 bg-slate-50/70 text-sm text-[#1D1D1F]"
              />
            </div>

            <div>
              <label htmlFor="doc-uploader" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Uploaded By
              </label>
              <select
                id="doc-uploader"
                value={uploadedBy}
                onChange={(e) => setUploadedBy(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm text-[#1D1D1F]"
              >
                {staff.map((m) => (
                  <option key={m.id} value={m.full_name}>
                    {m.full_name}
                  </option>
                ))}
                <option value="Client Portal Upload">Client Portal Upload</option>
              </select>
            </div>

            <div>
              <label htmlFor="doc-status" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Initial Review Status
              </label>
              <select
                id="doc-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as 'VERIFIED' | 'PENDING_REVIEW')}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm text-[#1D1D1F]"
              >
                <option value="PENDING_REVIEW">Pending Review</option>
                <option value="VERIFIED">Verified</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="doc-notes" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Audit Notes / Verification Remarks
              </label>
              <textarea
                id="doc-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g., Reconciled against GSTR-2B summary"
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
              {submitting ? 'Encrypting & Saving...' : 'Save to Client Vault'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function DocumentPreviewModal({
  doc,
  onClose,
  onDownload,
  onVerify,
}: {
  doc: ClientDocumentDetail;
  onClose: () => void;
  onDownload: () => void;
  onVerify: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/40 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="preview-doc-title"
    >
      <div className="bg-white/95 backdrop-blur-xl border border-white/80 rounded-3xl shadow-2xl w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200/70 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 id="preview-doc-title" className="text-sm font-bold text-[#1D1D1F] truncate">
              {doc.file_name}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {doc.category} · {doc.financial_year} · {formatFileSize(doc.file_size)}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <DocumentStatusBadge status={doc.status} />
            <button
              type="button"
              onClick={onClose}
              aria-label="Close document preview"
              className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-6 overflow-y-auto flex-1 bg-slate-50/70">
          <pre className="bg-white border border-slate-200/80 rounded-2xl p-4 text-xs font-mono text-slate-800 whitespace-pre-wrap leading-relaxed shadow-xs">
            {doc.preview_text}
          </pre>
        </div>

        <div className="px-6 py-4 border-t border-slate-200/70 flex flex-wrap items-center justify-between gap-2 bg-white">
          <button
            type="button"
            onClick={onVerify}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
            {doc.status === 'VERIFIED' ? 'Mark Pending Review' : 'Mark Document Verified'}
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Close
            </button>
            <button
              type="button"
              onClick={onDownload}
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-gradient-to-b from-[#0A84FF] to-[#007AFF] text-white text-xs font-semibold shadow-sm hover:brightness-105"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Download Copy
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
