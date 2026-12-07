export type EntityType =
  | 'Individual'
  | 'Proprietorship'
  | 'Partnership / LLP'
  | 'Pvt Ltd';

export type RetainerStatus = 'ACTIVE' | 'INACTIVE';

export type FilingType =
  | 'GSTR-1'
  | 'GSTR-3B'
  | 'ITR-3'
  | 'ITR-4'
  | 'ITR-6'
  | 'TDS 24Q'
  | 'TDS 26Q'
  | 'AOC-4'
  | 'MGT-7'
  | 'Tax Audit 3CD';

export type ComplianceCategory =
  | 'GST (GSTR-1/3B)'
  | 'Income Tax (ITR)'
  | 'TDS Return'
  | 'ROC / MCA Annual'
  | 'Tax Audit';

export type TaskPriority = 'HIGH' | 'NORMAL';

export type TaskStatus =
  | 'WAITING_FOR_DOCS'
  | 'IN_PREPARATION'
  | 'PARTNER_REVIEW'
  | 'FILED';

export type DocumentCategory =
  | 'Bank Statements'
  | 'Form 16 / 26AS / AIS'
  | 'Purchase & Sales Register'
  | 'Incorporation / Partnership Deed'
  | 'Filed ITR-V / GST Receipts';

export type DocumentStatus = 'VERIFIED' | 'PENDING_REVIEW';

export type PaymentStatus = 'UNPAID' | 'PARTIALLY_PAID' | 'PAID';

export type PaymentMode = 'UPI' | 'NEFT' | 'Cheque';

export type TabKey = 'dashboard' | 'clients' | 'compliance' | 'vault' | 'billing';

export interface StaffMember {
  id: number;
  staff_code: string;
  full_name: string;
  role: string;
  email: string;
  phone: string;
  icai_reg_no: string | null;
  created_at: string;
}

export interface ClientRecord {
  id: number;
  client_code: string;
  client_name: string;
  entity_type: EntityType;
  pan_number: string;
  gstin: string | null;
  tan_number: string | null;
  contact_person: string;
  mobile_number: string;
  email: string;
  assigned_staff_id: number;
  assigned_staff_name?: string;
  retainer_status: RetainerStatus;
  created_at: string;
  updated_at: string;
}

export interface ComplianceTask {
  id: number;
  client_id: number;
  client_code: string;
  client_name: string;
  pan_number: string;
  filing_type: FilingType;
  compliance_category: ComplianceCategory;
  period: string;
  due_date: string;
  assigned_staff_id: number;
  assigned_staff_name: string;
  priority: TaskPriority;
  status: TaskStatus;
  arn_number: string | null;
  filed_date: string | null;
  reminder_sent_at: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface VaultFolderSummary {
  folder_id: number;
  client_id: number;
  client_code: string;
  client_name: string;
  entity_type: EntityType;
  pan_masked: string;
  encryption_key_ref: string;
  file_count: number;
  pending_review_count: number;
  last_activity_at: string;
}

export interface ClientDocument {
  id: number;
  client_id: number;
  folder_id: number;
  category: DocumentCategory;
  file_name: string;
  mime_type: string;
  file_size: number;
  status: DocumentStatus;
  uploaded_by: string;
  financial_year: string;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface ClientDocumentDetail extends ClientDocument {
  preview_text: string;
}

export interface FeeInvoice {
  id: number;
  invoice_number: string;
  client_id: number;
  client_code: string;
  client_name: string;
  entity_type: EntityType;
  pan_number: string;
  gstin: string | null;
  contact_person: string;
  email: string;
  service_description: string;
  sac_code: string;
  professional_fee: number;
  gst_18_percent: number;
  total_amount: number;
  amount_paid: number;
  payment_status: PaymentStatus;
  payment_mode: PaymentMode | null;
  invoice_date: string;
  due_date: string;
  paid_date: string | null;
  created_at: string;
  updated_at: string;
}

export interface CategoryBreakdownItem {
  category: ComplianceCategory;
  total: number;
  filed: number;
  in_progress: number;
  waiting_docs: number;
  overdue: number;
}

export interface StaffWorkloadItem {
  staff_id: number;
  staff_code: string;
  full_name: string;
  role: string;
  total_assigned: number;
  completed_count: number;
  overdue_count: number;
  in_review_count: number;
}

export interface DashboardSummary {
  reference_date: string;
  kpis: {
    total_active_clients: number;
    filings_due_this_week: number;
    overdue_filings: number;
    pending_client_documents: number;
    completed_filings_this_month: number;
  };
  category_breakdown: CategoryBreakdownItem[];
  staff_workload: StaffWorkloadItem[];
  urgent_queue: ComplianceTask[];
}

export interface BillingSummary {
  total_billed_this_month: number;
  total_collected: number;
  pending_receivables: number;
  unpaid_count: number;
  partially_paid_count: number;
  paid_count: number;
}

export interface GlobalSearchResult {
  clients: ClientRecord[];
  tasks: ComplianceTask[];
}
