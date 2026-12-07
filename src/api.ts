import type {
  BillingSummary,
  ClientDocument,
  ClientDocumentDetail,
  ClientRecord,
  ComplianceTask,
  DashboardSummary,
  FeeInvoice,
  GlobalSearchResult,
  PaymentMode,
  PaymentStatus,
  StaffMember,
  VaultFolderSummary,
} from './types';

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers ?? {}),
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(typeof data.error === 'string' ? data.error : `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  getStaff: () => requestJson<StaffMember[]>('/api/staff'),

  getDashboard: () => requestJson<DashboardSummary>('/api/dashboard'),

  globalSearch: (q: string) =>
    requestJson<GlobalSearchResult>(`/api/search?q=${encodeURIComponent(q)}`),

  getClients: (params?: {
    search?: string;
    entity_type?: string;
    staff_id?: string;
    retainer_status?: string;
  }) => {
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (params?.entity_type && params.entity_type !== 'ALL') qs.set('entity_type', params.entity_type);
    if (params?.staff_id && params.staff_id !== 'ALL') qs.set('staff_id', params.staff_id);
    if (params?.retainer_status && params.retainer_status !== 'ALL')
      qs.set('retainer_status', params.retainer_status);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return requestJson<ClientRecord[]>(`/api/clients${suffix}`);
  },

  createClient: (payload: {
    client_name: string;
    entity_type: string;
    pan_number: string;
    gstin?: string;
    tan_number?: string;
    contact_person: string;
    mobile_number: string;
    email: string;
    assigned_staff_id: number;
    retainer_status?: 'ACTIVE' | 'INACTIVE';
  }) =>
    requestJson<ClientRecord>('/api/clients', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateClient: (id: number, payload: { retainer_status?: 'ACTIVE' | 'INACTIVE'; assigned_staff_id?: number }) =>
    requestJson<ClientRecord>(`/api/clients/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  getTasks: (params?: {
    status?: string;
    category?: string;
    staff_id?: string;
    client_id?: number;
    search?: string;
  }) => {
    const qs = new URLSearchParams();
    if (params?.status && params.status !== 'ALL') qs.set('status', params.status);
    if (params?.category && params.category !== 'ALL') qs.set('category', params.category);
    if (params?.staff_id && params.staff_id !== 'ALL') qs.set('staff_id', params.staff_id);
    if (params?.client_id) qs.set('client_id', String(params.client_id));
    if (params?.search) qs.set('search', params.search);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return requestJson<ComplianceTask[]>(`/api/tasks${suffix}`);
  },

  createTask: (payload: {
    client_id: number;
    filing_type: string;
    period: string;
    due_date: string;
    assigned_staff_id: number;
    priority: 'HIGH' | 'NORMAL';
    status: string;
    notes?: string;
  }) =>
    requestJson<ComplianceTask>('/api/tasks', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateTask: (
    id: number,
    payload: {
      status?: string;
      priority?: string;
      arn_number?: string;
      filed_date?: string;
      notes?: string;
      assigned_staff_id?: number;
    }
  ) =>
    requestJson<ComplianceTask>(`/api/tasks/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  sendTaskReminder: (id: number) =>
    requestJson<{ ok: boolean; reminder_sent_at: string; message: string }>(`/api/tasks/${id}/remind`, {
      method: 'POST',
    }),

  getVaultFolders: (search?: string) => {
    const suffix = search ? `?search=${encodeURIComponent(search)}` : '';
    return requestJson<VaultFolderSummary[]>(`/api/vault/folders${suffix}`);
  },

  unlockVaultFolder: (clientId: number, passcode: string) =>
    requestJson<{
      unlocked: boolean;
      method: 'PAN' | 'PARTNER_PIN';
      token: string;
      expires_at: number;
      client: { id: number; client_code: string; client_name: string; pan_number: string };
    }>(`/api/vault/folders/${clientId}/unlock`, {
      method: 'POST',
      body: JSON.stringify({ passcode }),
    }),

  getVaultDocuments: (clientId: number, vaultToken: string) =>
    requestJson<ClientDocument[]>(`/api/vault/folders/${clientId}/documents`, {
      headers: { 'X-Vault-Token': vaultToken },
    }),

  uploadVaultDocument: (
    clientId: number,
    vaultToken: string,
    payload: {
      category: string;
      file_name: string;
      mime_type?: string;
      file_size?: number;
      status?: 'VERIFIED' | 'PENDING_REVIEW';
      uploaded_by: string;
      financial_year: string;
      notes?: string;
      file_content?: string;
    }
  ) =>
    requestJson<ClientDocument>(`/api/vault/folders/${clientId}/documents`, {
      method: 'POST',
      headers: { 'X-Vault-Token': vaultToken },
      body: JSON.stringify(payload),
    }),

  previewVaultDocument: (docId: number, vaultToken: string) =>
    requestJson<ClientDocumentDetail>(`/api/vault/documents/${docId}/preview`, {
      headers: { 'X-Vault-Token': vaultToken },
    }),

  updateDocumentStatus: (docId: number, vaultToken: string, status: 'VERIFIED' | 'PENDING_REVIEW') =>
    requestJson<ClientDocument>(`/api/vault/documents/${docId}/status`, {
      method: 'PATCH',
      headers: { 'X-Vault-Token': vaultToken },
      body: JSON.stringify({ status }),
    }),

  downloadVaultDocument: async (docId: number, vaultToken: string, fileName: string) => {
    const res = await fetch(`/api/vault/documents/${docId}/download`, {
      headers: { 'X-Vault-Token': vaultToken },
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || 'Failed to download document.');
    }
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = `${fileName}.txt`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(objectUrl);
  },

  getInvoices: (params?: { status?: string; search?: string }) => {
    const qs = new URLSearchParams();
    if (params?.status && params.status !== 'ALL') qs.set('status', params.status);
    if (params?.search) qs.set('search', params.search);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return requestJson<{ summary: BillingSummary; invoices: FeeInvoice[] }>(`/api/invoices${suffix}`);
  },

  createInvoice: (payload: {
    client_id: number;
    service_description: string;
    professional_fee: number;
    payment_status: PaymentStatus;
    payment_mode?: PaymentMode | null;
    amount_paid?: number;
    invoice_date?: string;
    due_date?: string;
  }) =>
    requestJson<FeeInvoice>('/api/invoices', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  markInvoicePayment: (
    id: number,
    payload: { payment_status: PaymentStatus; payment_mode: PaymentMode; amount_paid?: number }
  ) =>
    requestJson<FeeInvoice>(`/api/invoices/${id}/pay`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
};
