PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS staff_members (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  staff_code TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT NOT NULL,
  icai_reg_no TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS clients (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  client_code TEXT NOT NULL UNIQUE,
  client_name TEXT NOT NULL,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('Individual', 'Proprietorship', 'Partnership / LLP', 'Pvt Ltd')),
  pan_number TEXT NOT NULL UNIQUE,
  gstin TEXT,
  tan_number TEXT,
  contact_person TEXT NOT NULL,
  mobile_number TEXT NOT NULL,
  email TEXT NOT NULL,
  assigned_staff_id INTEGER NOT NULL REFERENCES staff_members(id),
  retainer_status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (retainer_status IN ('ACTIVE', 'INACTIVE')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS vault_folders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id INTEGER NOT NULL UNIQUE REFERENCES clients(id) ON DELETE CASCADE,
  encryption_key_ref TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS compliance_tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  filing_type TEXT NOT NULL,
  compliance_category TEXT NOT NULL,
  period TEXT NOT NULL,
  due_date TEXT NOT NULL,
  assigned_staff_id INTEGER NOT NULL REFERENCES staff_members(id),
  priority TEXT NOT NULL DEFAULT 'NORMAL' CHECK (priority IN ('HIGH', 'NORMAL')),
  status TEXT NOT NULL DEFAULT 'WAITING_FOR_DOCS' CHECK (status IN ('WAITING_FOR_DOCS', 'IN_PREPARATION', 'PARTNER_REVIEW', 'FILED')),
  arn_number TEXT,
  filed_date TEXT,
  reminder_sent_at TEXT,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS client_documents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  folder_id INTEGER NOT NULL REFERENCES vault_folders(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL DEFAULT 'text/plain',
  file_size INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'PENDING_REVIEW' CHECK (status IN ('VERIFIED', 'PENDING_REVIEW')),
  uploaded_by TEXT NOT NULL,
  financial_year TEXT NOT NULL DEFAULT 'FY 2025-26',
  notes TEXT,
  file_content TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS fee_invoices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  invoice_number TEXT NOT NULL UNIQUE,
  client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  service_description TEXT NOT NULL,
  sac_code TEXT NOT NULL DEFAULT '998221',
  professional_fee REAL NOT NULL,
  gst_18_percent REAL NOT NULL,
  total_amount REAL NOT NULL,
  amount_paid REAL NOT NULL DEFAULT 0,
  payment_status TEXT NOT NULL DEFAULT 'UNPAID' CHECK (payment_status IN ('UNPAID', 'PARTIALLY_PAID', 'PAID')),
  payment_mode TEXT CHECK (payment_mode IS NULL OR payment_mode IN ('UPI', 'NEFT', 'Cheque')),
  invoice_date TEXT NOT NULL,
  due_date TEXT NOT NULL,
  paid_date TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_clients_pan ON clients(pan_number);
CREATE INDEX IF NOT EXISTS idx_clients_gstin ON clients(gstin);
CREATE INDEX IF NOT EXISTS idx_clients_staff ON clients(assigned_staff_id);
CREATE INDEX IF NOT EXISTS idx_tasks_due_status ON compliance_tasks(due_date, status);
CREATE INDEX IF NOT EXISTS idx_tasks_client ON compliance_tasks(client_id);
CREATE INDEX IF NOT EXISTS idx_tasks_staff ON compliance_tasks(assigned_staff_id);
CREATE INDEX IF NOT EXISTS idx_docs_client ON client_documents(client_id);
CREATE INDEX IF NOT EXISTS idx_invoices_client ON fee_invoices(client_id);
CREATE INDEX IF NOT EXISTS idx_invoices_status ON fee_invoices(payment_status);
