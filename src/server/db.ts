import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { calculateInvoiceAmounts, getComplianceCategory } from '../utils/caRules.ts';
import type { DocumentCategory, EntityType, FilingType, PaymentMode, PaymentStatus, TaskPriority, TaskStatus } from '../types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'ledgerguard.db');
const SCHEMA_PATH = path.join(__dirname, 'schema.sql');

export const REFERENCE_DATE = '2026-12-04';

let dbInstance: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  const db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');

  const schemaSql = fs.readFileSync(SCHEMA_PATH, 'utf8');
  db.exec(schemaSql);

  seedDatabaseIfEmpty(db);
  dbInstance = db;
  return db;
}

function seedDatabaseIfEmpty(db: DatabaseSync): void {
  const row = db.prepare('SELECT COUNT(*) AS count FROM staff_members').get() as { count: number };
  if (row && row.count > 0) return;

  db.exec('BEGIN TRANSACTION');
  try {
    // 1. Seed 5 realistic CA staff & articles
    const staffSeed = [
      {
        staff_code: 'STF-01',
        full_name: 'CA Vikram Deshmukh',
        role: 'Managing Partner',
        email: 'vikram.deshmukh@ledgerguardca.in',
        phone: '+91 98201 44110',
        icai_reg_no: 'M.No. 142890',
      },
      {
        staff_code: 'STF-02',
        full_name: 'CA Ananya Iyer',
        role: 'Senior Tax Manager',
        email: 'ananya.iyer@ledgerguardca.in',
        phone: '+91 98450 77219',
        icai_reg_no: 'M.No. 168421',
      },
      {
        staff_code: 'STF-03',
        full_name: 'Rohan Kulkarni',
        role: 'Articled Assistant (3rd Yr)',
        email: 'rohan.kulkarni@ledgerguardca.in',
        phone: '+91 97652 11908',
        icai_reg_no: 'WRO0642198',
      },
      {
        staff_code: 'STF-04',
        full_name: 'Sneha Nair',
        role: 'Audit & ROC Executive',
        email: 'sneha.nair@ledgerguardca.in',
        phone: '+91 98951 62043',
        icai_reg_no: 'SRO0591420',
      },
      {
        staff_code: 'STF-05',
        full_name: 'Aditya Joshi',
        role: 'GST & TDS Associate',
        email: 'aditya.joshi@ledgerguardca.in',
        phone: '+91 99230 85412',
        icai_reg_no: 'WRO0687312',
      },
    ];

    const insertStaff = db.prepare(`
      INSERT INTO staff_members (staff_code, full_name, role, email, phone, icai_reg_no)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    const staffIds: number[] = [];
    for (const s of staffSeed) {
      const info = insertStaff.run(s.staff_code, s.full_name, s.role, s.email, s.phone, s.icai_reg_no);
      staffIds.push(Number(info.lastInsertRowid));
    }

    // 2. Seed 12 realistic Indian clients across Pvt Ltd, LLP, Proprietorship, Individual
    const clientSeed: Array<{
      client_code: string;
      client_name: string;
      entity_type: EntityType;
      pan_number: string;
      gstin: string | null;
      tan_number: string | null;
      contact_person: string;
      mobile_number: string;
      email: string;
      staffIndex: number;
      retainer_status: 'ACTIVE' | 'INACTIVE';
    }> = [
      {
        client_code: 'CL-101',
        client_name: 'Meridian Auto Components Pvt Ltd',
        entity_type: 'Pvt Ltd',
        pan_number: 'AABCM4512K',
        gstin: '27AABCM4512K1Z5',
        tan_number: 'MUMM45812B',
        contact_person: 'Rajiv Patwardhan',
        mobile_number: '+91 98220 31044',
        email: 'accounts@meridianauto.co.in',
        staffIndex: 1,
        retainer_status: 'ACTIVE',
      },
      {
        client_code: 'CL-102',
        client_name: 'Kaveri Precision Robotics Pvt Ltd',
        entity_type: 'Pvt Ltd',
        pan_number: 'AADCK7741R',
        gstin: '29AADCK7741R1Z2',
        tan_number: 'BLRK88219C',
        contact_person: 'Deepak Krishnamurthy',
        mobile_number: '+91 98451 64209',
        email: 'finance@kaverirobotics.in',
        staffIndex: 3,
        retainer_status: 'ACTIVE',
      },
      {
        client_code: 'CL-103',
        client_name: 'Saffron Spice Exports LLP',
        entity_type: 'Partnership / LLP',
        pan_number: 'AAFFS9103M',
        gstin: '24AAFFS9103M1Z8',
        tan_number: 'AHMS33201D',
        contact_person: 'Harshvardhan Shah',
        mobile_number: '+91 98250 19844',
        email: 'harsh@saffronexports.in',
        staffIndex: 4,
        retainer_status: 'ACTIVE',
      },
      {
        client_code: 'CL-104',
        client_name: 'Bharati Diagnostic Labs Pvt Ltd',
        entity_type: 'Pvt Ltd',
        pan_number: 'AABCB6029E',
        gstin: '07AABCB6029E1Z1',
        tan_number: 'DELB71042F',
        contact_person: 'Dr. Meenakshi Verma',
        mobile_number: '+91 98111 54022',
        email: 'billing@bharatidlabs.in',
        staffIndex: 0,
        retainer_status: 'ACTIVE',
      },
      {
        client_code: 'CL-105',
        client_name: 'Apex Textile Mills LLP',
        entity_type: 'Partnership / LLP',
        pan_number: 'AAJFA3482H',
        gstin: '33AAJFA3482H1Z6',
        tan_number: 'CHEA90415G',
        contact_person: 'Senthil Murugan',
        mobile_number: '+91 98401 77631',
        email: 'cfo@apextextiles.co.in',
        staffIndex: 2,
        retainer_status: 'ACTIVE',
      },
      {
        client_code: 'CL-106',
        client_name: 'Shree Siddhivinayak Hardware',
        entity_type: 'Proprietorship',
        pan_number: 'AFJPK2918N',
        gstin: '27AFJPK2918N1Z4',
        tan_number: 'MUMS12904A',
        contact_person: 'Prakash Kadam',
        mobile_number: '+91 98204 88120',
        email: 'prakash@siddhivinayakhardware.in',
        staffIndex: 4,
        retainer_status: 'ACTIVE',
      },
      {
        client_code: 'CL-107',
        client_name: 'Deccan Cloud Systems Pvt Ltd',
        entity_type: 'Pvt Ltd',
        pan_number: 'AAECD5284Q',
        gstin: '36AAECD5284Q1Z9',
        tan_number: 'HYDD55890K',
        contact_person: 'Nikhil Reddy',
        mobile_number: '+91 98490 22318',
        email: 'compliance@deccancloud.io',
        staffIndex: 1,
        retainer_status: 'ACTIVE',
      },
      {
        client_code: 'CL-108',
        client_name: 'Malhotra Pharma Distributors',
        entity_type: 'Proprietorship',
        pan_number: 'AHBPM8417L',
        gstin: '06AHBPM8417L1Z3',
        tan_number: 'RTKM67213P',
        contact_person: 'Sandeep Malhotra',
        mobile_number: '+91 98104 39182',
        email: 'sandeep@malhotrapharma.in',
        staffIndex: 2,
        retainer_status: 'ACTIVE',
      },
      {
        client_code: 'CL-109',
        client_name: 'Narmada Infra Developers LLP',
        entity_type: 'Partnership / LLP',
        pan_number: 'AAKFN6610C',
        gstin: '23AAKFN6610C1Z7',
        tan_number: 'BPLN41928E',
        contact_person: 'Vivek Tiwari',
        mobile_number: '+91 98260 55409',
        email: 'accounts@narmadainfra.in',
        staffIndex: 3,
        retainer_status: 'ACTIVE',
      },
      {
        client_code: 'CL-110',
        client_name: 'Dr. Rajeshwari Subramanian',
        entity_type: 'Individual',
        pan_number: 'ABZPS7392D',
        gstin: null,
        tan_number: null,
        contact_person: 'Dr. Rajeshwari Subramanian',
        mobile_number: '+91 98409 11264',
        email: 'dr.rajeshwari@chennaiclinic.in',
        staffIndex: 2,
        retainer_status: 'ACTIVE',
      },
      {
        client_code: 'CL-111',
        client_name: 'Arjun Mehta (HNI Portfolio)',
        entity_type: 'Individual',
        pan_number: 'AFWPM5183G',
        gstin: null,
        tan_number: null,
        contact_person: 'Arjun Mehta',
        mobile_number: '+91 98200 74195',
        email: 'arjun.mehta@familyoffice.in',
        staffIndex: 0,
        retainer_status: 'ACTIVE',
      },
      {
        client_code: 'CL-112',
        client_name: 'Coastal Marine Logistics Pvt Ltd',
        entity_type: 'Pvt Ltd',
        pan_number: 'AAECC9014B',
        gstin: '32AAECC9014B1Z0',
        tan_number: 'CHNC28401M',
        contact_person: 'George Mathew',
        mobile_number: '+91 98470 61822',
        email: 'finance@coastalmarine.co.in',
        staffIndex: 3,
        retainer_status: 'INACTIVE',
      },
    ];

    const insertClient = db.prepare(`
      INSERT INTO clients (
        client_code, client_name, entity_type, pan_number, gstin, tan_number,
        contact_person, mobile_number, email, assigned_staff_id, retainer_status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertFolder = db.prepare(`
      INSERT INTO vault_folders (client_id, encryption_key_ref)
      VALUES (?, ?)
    `);

    const clientIds: number[] = [];
    const folderIds: number[] = [];
    for (let i = 0; i < clientSeed.length; i++) {
      const c = clientSeed[i];
      const info = insertClient.run(
        c.client_code,
        c.client_name,
        c.entity_type,
        c.pan_number,
        c.gstin,
        c.tan_number,
        c.contact_person,
        c.mobile_number,
        c.email,
        staffIds[c.staffIndex],
        c.retainer_status
      );
      const cid = Number(info.lastInsertRowid);
      clientIds.push(cid);

      const fInfo = insertFolder.run(cid, `AES256-VAULT-${c.client_code}`);
      folderIds.push(Number(fInfo.lastInsertRowid));
    }

    // 3. Seed 30 realistic compliance tasks spanning all 5 statutory categories & 4 workflow statuses
    // Reference date is 2026-12-04
    const tasksSeed: Array<{
      clientIdx: number;
      filing_type: FilingType;
      period: string;
      due_date: string;
      staffIdx: number;
      priority: TaskPriority;
      status: TaskStatus;
      arn_number: string | null;
      filed_date: string | null;
      notes: string;
    }> = [
      // OVERDUE (due before 2026-12-04)
      {
        clientIdx: 0,
        filing_type: 'AOC-4',
        period: 'FY 2025-26',
        due_date: '2026-11-30',
        staffIdx: 3,
        priority: 'HIGH',
        status: 'PARTNER_REVIEW',
        arn_number: null,
        filed_date: null,
        notes: 'Board resolution attached; awaiting Managing Partner DSC sign-off.',
      },
      {
        clientIdx: 2,
        filing_type: 'TDS 26Q',
        period: 'Q2 FY 2026-27',
        due_date: '2026-12-02',
        staffIdx: 4,
        priority: 'HIGH',
        status: 'WAITING_FOR_DOCS',
        arn_number: null,
        filed_date: null,
        notes: 'Pending October vendor PAN corrections and Challan 281 CIN.',
      },
      {
        clientIdx: 8,
        filing_type: 'Tax Audit 3CD',
        period: 'AY 2026-27',
        due_date: '2026-12-03',
        staffIdx: 3,
        priority: 'HIGH',
        status: 'IN_PREPARATION',
        arn_number: null,
        filed_date: null,
        notes: 'Clause 44 GST expenditure reconciliation in progress.',
      },

      // DUE THIS WEEK (2026-12-04 to 2026-12-11)
      {
        clientIdx: 0,
        filing_type: 'GSTR-1',
        period: 'Nov 2026',
        due_date: '2026-12-11',
        staffIdx: 4,
        priority: 'HIGH',
        status: 'IN_PREPARATION',
        arn_number: null,
        filed_date: null,
        notes: 'B2B invoices uploaded to reconciliation sheet; verifying e-Way bills.',
      },
      {
        clientIdx: 1,
        filing_type: 'GSTR-1',
        period: 'Nov 2026',
        due_date: '2026-12-11',
        staffIdx: 1,
        priority: 'NORMAL',
        status: 'PARTNER_REVIEW',
        arn_number: null,
        filed_date: null,
        notes: 'SEZ export LUT invoices verified; ready for OTP filing.',
      },
      {
        clientIdx: 3,
        filing_type: 'TDS 24Q',
        period: 'Nov 2026 Challan',
        due_date: '2026-12-07',
        staffIdx: 0,
        priority: 'HIGH',
        status: 'PARTNER_REVIEW',
        arn_number: null,
        filed_date: null,
        notes: 'Salary TDS working finalized for 68 lab staff.',
      },
      {
        clientIdx: 4,
        filing_type: 'GSTR-1',
        period: 'Nov 2026',
        due_date: '2026-12-11',
        staffIdx: 2,
        priority: 'HIGH',
        status: 'WAITING_FOR_DOCS',
        arn_number: null,
        filed_date: null,
        notes: 'Waiting on Coimbatore unit credit notes and sales register.',
      },
      {
        clientIdx: 5,
        filing_type: 'GSTR-1',
        period: 'Nov 2026',
        due_date: '2026-12-11',
        staffIdx: 4,
        priority: 'NORMAL',
        status: 'WAITING_FOR_DOCS',
        arn_number: null,
        filed_date: null,
        notes: 'Client yet to share Tally JSON export for November.',
      },
      {
        clientIdx: 6,
        filing_type: 'TDS 26Q',
        period: 'Nov 2026 Challan',
        due_date: '2026-12-07',
        staffIdx: 1,
        priority: 'HIGH',
        status: 'IN_PREPARATION',
        arn_number: null,
        filed_date: null,
        notes: 'Checking Section 194J cloud consulting invoices.',
      },
      {
        clientIdx: 7,
        filing_type: 'GSTR-1',
        period: 'Nov 2026',
        due_date: '2026-12-11',
        staffIdx: 2,
        priority: 'NORMAL',
        status: 'IN_PREPARATION',
        arn_number: null,
        filed_date: null,
        notes: 'HSN summary tallying complete.',
      },
      {
        clientIdx: 10,
        filing_type: 'ITR-3',
        period: 'AY 2026-27 (Revised)',
        due_date: '2026-12-09',
        staffIdx: 0,
        priority: 'HIGH',
        status: 'PARTNER_REVIEW',
        arn_number: null,
        filed_date: null,
        notes: 'Updated foreign dividend Schedule FA & Form 67 FTC claim.',
      },

      // UPCOMING LATER IN DEC 2026
      {
        clientIdx: 0,
        filing_type: 'GSTR-3B',
        period: 'Nov 2026',
        due_date: '2026-12-20',
        staffIdx: 4,
        priority: 'NORMAL',
        status: 'WAITING_FOR_DOCS',
        arn_number: null,
        filed_date: null,
        notes: 'Awaiting GSTR-2B auto-draft on 14 Dec for ITC reconciliation.',
      },
      {
        clientIdx: 1,
        filing_type: 'MGT-7',
        period: 'FY 2025-26',
        due_date: '2026-12-28',
        staffIdx: 3,
        priority: 'NORMAL',
        status: 'IN_PREPARATION',
        arn_number: null,
        filed_date: null,
        notes: 'Shareholding register updated; drafting annual return.',
      },
      {
        clientIdx: 2,
        filing_type: 'GSTR-3B',
        period: 'Nov 2026',
        due_date: '2026-12-20',
        staffIdx: 4,
        priority: 'NORMAL',
        status: 'WAITING_FOR_DOCS',
        arn_number: null,
        filed_date: null,
        notes: 'Export refund shipping bills pending from CHA.',
      },
      {
        clientIdx: 3,
        filing_type: 'MGT-7',
        period: 'FY 2025-26',
        due_date: '2026-12-28',
        staffIdx: 3,
        priority: 'NORMAL',
        status: 'IN_PREPARATION',
        arn_number: null,
        filed_date: null,
        notes: 'AGM minutes finalized; preparing Form MGT-7.',
      },
      {
        clientIdx: 6,
        filing_type: 'GSTR-3B',
        period: 'Nov 2026',
        due_date: '2026-12-20',
        staffIdx: 1,
        priority: 'NORMAL',
        status: 'WAITING_FOR_DOCS',
        arn_number: null,
        filed_date: null,
        notes: 'RCM liability on foreign SaaS subscriptions to be computed.',
      },
      {
        clientIdx: 9,
        filing_type: 'ITR-4',
        period: 'AY 2026-27 (Belated)',
        due_date: '2026-12-31',
        staffIdx: 2,
        priority: 'NORMAL',
        status: 'WAITING_FOR_DOCS',
        arn_number: null,
        filed_date: null,
        notes: 'Requested AIS/TIS download and clinic bank passbook.',
      },
      {
        clientIdx: 6,
        filing_type: 'Tax Audit 3CD',
        period: 'AY 2026-27',
        due_date: '2026-12-18',
        staffIdx: 1,
        priority: 'HIGH',
        status: 'PARTNER_REVIEW',
        arn_number: null,
        filed_date: null,
        notes: 'UDIN generation pending partner review of depreciation schedule.',
      },

      // COMPLETED FILINGS THIS MONTH (Dec 2026) — 8 completed in Dec 2026
      {
        clientIdx: 1,
        filing_type: 'AOC-4',
        period: 'FY 2025-26',
        due_date: '2026-12-01',
        staffIdx: 3,
        priority: 'NORMAL',
        status: 'FILED',
        arn_number: 'SRN-F98241033',
        filed_date: '2026-12-01',
        notes: 'Filed with MCA V3 portal; audited financials attached.',
      },
      {
        clientIdx: 3,
        filing_type: 'AOC-4',
        period: 'FY 2025-26',
        due_date: '2026-12-02',
        staffIdx: 3,
        priority: 'NORMAL',
        status: 'FILED',
        arn_number: 'SRN-F98255712',
        filed_date: '2026-12-02',
        notes: 'Approved STP mode on MCA portal.',
      },
      {
        clientIdx: 6,
        filing_type: 'GSTR-1',
        period: 'Nov 2026',
        due_date: '2026-12-11',
        staffIdx: 1,
        priority: 'NORMAL',
        status: 'FILED',
        arn_number: 'AA3612260048291',
        filed_date: '2026-12-03',
        notes: 'Filed early with zero B2B mismatches.',
      },
      {
        clientIdx: 2,
        filing_type: 'GSTR-1',
        period: 'Nov 2026',
        due_date: '2026-12-11',
        staffIdx: 4,
        priority: 'NORMAL',
        status: 'FILED',
        arn_number: 'AA2412260091422',
        filed_date: '2026-12-03',
        notes: 'Export zero-rated supplies reconciled with ICEGATE.',
      },
      {
        clientIdx: 0,
        filing_type: 'ITR-6',
        period: 'AY 2026-27',
        due_date: '2026-12-02',
        staffIdx: 1,
        priority: 'HIGH',
        status: 'FILED',
        arn_number: 'ITR-849201746510293',
        filed_date: '2026-12-02',
        notes: 'E-verified via Director DSC; MAT credit carried forward.',
      },
      {
        clientIdx: 1,
        filing_type: 'Tax Audit 3CD',
        period: 'AY 2026-27',
        due_date: '2026-12-01',
        staffIdx: 0,
        priority: 'HIGH',
        status: 'FILED',
        arn_number: 'UDIN-26142890ABCD1942',
        filed_date: '2026-12-01',
        notes: 'Form 3CA-3CD accepted by client on Income Tax portal.',
      },
      {
        clientIdx: 4,
        filing_type: 'TDS 26Q',
        period: 'Nov 2026 Challan',
        due_date: '2026-12-07',
        staffIdx: 2,
        priority: 'NORMAL',
        status: 'FILED',
        arn_number: 'CIN-2612030041982',
        filed_date: '2026-12-04',
        notes: 'Challan deposited via HDFC NetBanking.',
      },
      {
        clientIdx: 5,
        filing_type: 'ITR-4',
        period: 'AY 2026-27',
        due_date: '2026-12-03',
        staffIdx: 4,
        priority: 'NORMAL',
        status: 'FILED',
        arn_number: 'ITR-731904826155012',
        filed_date: '2026-12-03',
        notes: 'Filed under Section 44AD presumptive scheme; Aadhaar OTP verified.',
      },

      // COMPLETED PREVIOUS MONTH (Nov 2026) for realistic history
      {
        clientIdx: 0,
        filing_type: 'GSTR-3B',
        period: 'Oct 2026',
        due_date: '2026-11-20',
        staffIdx: 4,
        priority: 'NORMAL',
        status: 'FILED',
        arn_number: 'AA2711260081104',
        filed_date: '2026-11-19',
        notes: 'Net GST cash ledger paid ₹1,42,800.',
      },
      {
        clientIdx: 7,
        filing_type: 'ITR-3',
        period: 'AY 2026-27',
        due_date: '2026-11-15',
        staffIdx: 2,
        priority: 'NORMAL',
        status: 'FILED',
        arn_number: 'ITR-619042817362901',
        filed_date: '2026-11-14',
        notes: 'Verified with Form 26AS & AIS interest summary.',
      },
      {
        clientIdx: 8,
        filing_type: 'GSTR-3B',
        period: 'Oct 2026',
        due_date: '2026-11-20',
        staffIdx: 3,
        priority: 'NORMAL',
        status: 'FILED',
        arn_number: 'AA2311260037719',
        filed_date: '2026-11-20',
        notes: 'ITC claimed in full alignment with GSTR-2B.',
      },
      {
        clientIdx: 3,
        filing_type: 'Tax Audit 3CD',
        period: 'AY 2026-27',
        due_date: '2026-11-28',
        staffIdx: 0,
        priority: 'HIGH',
        status: 'FILED',
        arn_number: 'UDIN-26142890BHAR8821',
        filed_date: '2026-11-27',
        notes: 'Signed and approved on e-Filing portal.',
      },
    ];

    const insertTask = db.prepare(`
      INSERT INTO compliance_tasks (
        client_id, filing_type, compliance_category, period, due_date,
        assigned_staff_id, priority, status, arn_number, filed_date, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const t of tasksSeed) {
      insertTask.run(
        clientIds[t.clientIdx],
        t.filing_type,
        getComplianceCategory(t.filing_type),
        t.period,
        t.due_date,
        staffIds[t.staffIdx],
        t.priority,
        t.status,
        t.arn_number,
        t.filed_date,
        t.notes
      );
    }

    // 4. Seed realistic categorized documents across all 12 client vault folders
    const insertDoc = db.prepare(`
      INSERT INTO client_documents (
        client_id, folder_id, category, file_name, mime_type, file_size,
        status, uploaded_by, financial_year, notes, file_content
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const docTemplates: Array<{
      clientIdx: number;
      category: DocumentCategory;
      file_name: string;
      status: 'VERIFIED' | 'PENDING_REVIEW';
      uploaded_by: string;
      fy: string;
      notes: string;
    }> = [
      { clientIdx: 0, category: 'Bank Statements', file_name: 'HDFC_Current_Ac_Nov2026.pdf', status: 'VERIFIED', uploaded_by: 'Rajiv Patwardhan', fy: 'FY 2026-27', notes: 'Reconciled with Tally closing balance.' },
      { clientIdx: 0, category: 'Purchase & Sales Register', file_name: 'Meridian_GST_Sales_Nov2026.csv', status: 'PENDING_REVIEW', uploaded_by: 'Rajiv Patwardhan', fy: 'FY 2026-27', notes: '142 B2B invoices awaiting GSTR-1 review.' },
      { clientIdx: 0, category: 'Filed ITR-V / GST Receipts', file_name: 'ITR-6_Ack_AY2026-27.pdf', status: 'VERIFIED', uploaded_by: 'CA Ananya Iyer', fy: 'AY 2026-27', notes: 'Ack No. ITR-849201746510293' },
      { clientIdx: 0, category: 'Incorporation / Partnership Deed', file_name: 'COI_MOA_AOA_Meridian.pdf', status: 'VERIFIED', uploaded_by: 'CA Vikram Deshmukh', fy: 'Permanent', notes: 'CIN U29100MH2018PTC314829' },

      { clientIdx: 1, category: 'Form 16 / 26AS / AIS', file_name: 'Form_26AS_AIS_Kaveri_AY26-27.pdf', status: 'VERIFIED', uploaded_by: 'CA Ananya Iyer', fy: 'AY 2026-27', notes: 'TDS credits matched with books.' },
      { clientIdx: 1, category: 'Filed ITR-V / GST Receipts', file_name: 'MCA_AOC4_SRN_F98241033.pdf', status: 'VERIFIED', uploaded_by: 'Sneha Nair', fy: 'FY 2025-26', notes: 'Approved MCA challan receipt.' },
      { clientIdx: 1, category: 'Bank Statements', file_name: 'ICICI_EEFC_USD_Statement_Nov26.pdf', status: 'PENDING_REVIEW', uploaded_by: 'Deepak Krishnamurthy', fy: 'FY 2026-27', notes: 'Export realization FIRCs attached.' },

      { clientIdx: 2, category: 'Purchase & Sales Register', file_name: 'Saffron_Export_Register_Nov2026.csv', status: 'VERIFIED', uploaded_by: 'Aditya Joshi', fy: 'FY 2026-27', notes: 'Zero-rated LUT export invoices.' },
      { clientIdx: 2, category: 'Incorporation / Partnership Deed', file_name: 'LLP_Agreement_Saffron_Spice.pdf', status: 'VERIFIED', uploaded_by: 'Harshvardhan Shah', fy: 'Permanent', notes: 'Registered LLPIN AAZ-4821.' },
      { clientIdx: 2, category: 'Bank Statements', file_name: 'Axis_Bank_CC_Statement_Oct_Nov26.pdf', status: 'PENDING_REVIEW', uploaded_by: 'Harshvardhan Shah', fy: 'FY 2026-27', notes: 'Needs interest disallowance check.' },

      { clientIdx: 3, category: 'Form 16 / 26AS / AIS', file_name: 'Payroll_TDS_Working_Nov2026.csv', status: 'VERIFIED', uploaded_by: 'CA Vikram Deshmukh', fy: 'FY 2026-27', notes: '68 employees; Section 192 verified.' },
      { clientIdx: 3, category: 'Filed ITR-V / GST Receipts', file_name: 'Form_3CA_3CD_Bharati_AY26-27.pdf', status: 'VERIFIED', uploaded_by: 'CA Vikram Deshmukh', fy: 'AY 2026-27', notes: 'UDIN 26142890BHAR8821' },
      { clientIdx: 3, category: 'Incorporation / Partnership Deed', file_name: 'Certificate_of_Incorporation_Bharati.pdf', status: 'VERIFIED', uploaded_by: 'Sneha Nair', fy: 'Permanent', notes: 'ROC Delhi registered.' },

      { clientIdx: 4, category: 'Purchase & Sales Register', file_name: 'Apex_Purchase_Register_Nov26.csv', status: 'PENDING_REVIEW', uploaded_by: 'Senthil Murugan', fy: 'FY 2026-27', notes: 'Pending credit note annexure.' },
      { clientIdx: 4, category: 'Incorporation / Partnership Deed', file_name: 'Apex_Textile_LLP_Deed.pdf', status: 'VERIFIED', uploaded_by: 'Rohan Kulkarni', fy: 'Permanent', notes: 'Partner profit-sharing ratio 50:50.' },
      { clientIdx: 4, category: 'Bank Statements', file_name: 'SBI_OD_Statement_Nov2026.pdf', status: 'VERIFIED', uploaded_by: 'Rohan Kulkarni', fy: 'FY 2026-27', notes: 'Interest certificate verified.' },

      { clientIdx: 5, category: 'Bank Statements', file_name: 'Kotak_Current_Nov2026.pdf', status: 'PENDING_REVIEW', uploaded_by: 'Prakash Kadam', fy: 'FY 2026-27', notes: 'Cash deposits to be tagged.' },
      { clientIdx: 5, category: 'Filed ITR-V / GST Receipts', file_name: 'ITR-4_V_Receipt_AY26-27.pdf', status: 'VERIFIED', uploaded_by: 'Aditya Joshi', fy: 'AY 2026-27', notes: 'Ack No. ITR-731904826155012' },

      { clientIdx: 6, category: 'Purchase & Sales Register', file_name: 'DeccanCloud_SaaS_Sales_Nov26.csv', status: 'VERIFIED', uploaded_by: 'Nikhil Reddy', fy: 'FY 2026-27', notes: 'Reconciled with Stripe & Razorpay.' },
      { clientIdx: 6, category: 'Form 16 / 26AS / AIS', file_name: 'Form_26AS_DeccanCloud_Q2.pdf', status: 'VERIFIED', uploaded_by: 'CA Ananya Iyer', fy: 'FY 2026-27', notes: 'TDS u/s 194J verified.' },
      { clientIdx: 6, category: 'Filed ITR-V / GST Receipts', file_name: 'GSTR1_ARN_Nov2026.pdf', status: 'VERIFIED', uploaded_by: 'CA Ananya Iyer', fy: 'FY 2026-27', notes: 'ARN AA3612260048291' },

      { clientIdx: 7, category: 'Purchase & Sales Register', file_name: 'Malhotra_Pharma_HSN_Nov26.csv', status: 'VERIFIED', uploaded_by: 'Sandeep Malhotra', fy: 'FY 2026-27', notes: '5% & 12% GST drug slabs checked.' },
      { clientIdx: 7, category: 'Filed ITR-V / GST Receipts', file_name: 'ITR3_Ack_Malhotra_AY26-27.pdf', status: 'VERIFIED', uploaded_by: 'Rohan Kulkarni', fy: 'AY 2026-27', notes: 'Filed 14 Nov 2026.' },

      { clientIdx: 8, category: 'Incorporation / Partnership Deed', file_name: 'Narmada_LLP_Supplementary_Deed.pdf', status: 'VERIFIED', uploaded_by: 'Sneha Nair', fy: 'Permanent', notes: 'Capital contribution revised to ₹2.5 Cr.' },
      { clientIdx: 8, category: 'Bank Statements', file_name: 'HDFC_Escrow_RERA_Nov26.pdf', status: 'PENDING_REVIEW', uploaded_by: 'Vivek Tiwari', fy: 'FY 2026-27', notes: 'Required for Form 3CD audit sign-off.' },

      { clientIdx: 9, category: 'Form 16 / 26AS / AIS', file_name: 'Form_16A_Hospital_Retainer_FY26.pdf', status: 'PENDING_REVIEW', uploaded_by: 'Dr. Rajeshwari Subramanian', fy: 'AY 2026-27', notes: 'Awaiting Q4 AIS reconciliation.' },
      { clientIdx: 9, category: 'Bank Statements', file_name: 'ICICI_Savings_FY25-26.pdf', status: 'VERIFIED', uploaded_by: 'Rohan Kulkarni', fy: 'AY 2026-27', notes: '80TTA & FD interest summarized.' },

      { clientIdx: 10, category: 'Form 16 / 26AS / AIS', file_name: 'AIS_TIS_CapitalGains_AY26-27.pdf', status: 'VERIFIED', uploaded_by: 'CA Vikram Deshmukh', fy: 'AY 2026-27', notes: 'Includes US equity Schedule FA details.' },
      { clientIdx: 10, category: 'Bank Statements', file_name: 'HDFC_Imperia_Annual_Statement.pdf', status: 'VERIFIED', uploaded_by: 'Arjun Mehta', fy: 'AY 2026-27', notes: 'Dividend & PMS transactions tagged.' },

      { clientIdx: 11, category: 'Incorporation / Partnership Deed', file_name: 'Coastal_Marine_COI_PAN.pdf', status: 'VERIFIED', uploaded_by: 'Sneha Nair', fy: 'Permanent', notes: 'Archived inactive retainer records.' },
    ];

    for (const d of docTemplates) {
      const c = clientSeed[d.clientIdx];
      const content = [
        `LEDGERGUARD CA — ENCRYPTED CLIENT DOCUMENT RECORD`,
        `============================================================`,
        `Client Code   : ${c.client_code}`,
        `Client Name   : ${c.client_name}`,
        `PAN           : ${c.pan_number}`,
        `GSTIN         : ${c.gstin ?? 'Not Applicable'}`,
        `Category      : ${d.category}`,
        `Document Name : ${d.file_name}`,
        `Financial Yr  : ${d.fy}`,
        `Review Status : ${d.status}`,
        `Uploaded By   : ${d.uploaded_by}`,
        `------------------------------------------------------------`,
        `Audit Notes   : ${d.notes}`,
        ``,
        `Verification Hash: SHA256-${c.client_code}-${d.file_name.length * 9137}`,
        `Stored under AES-256 Vault Folder: AES256-VAULT-${c.client_code}`,
      ].join('\n');

      insertDoc.run(
        clientIds[d.clientIdx],
        folderIds[d.clientIdx],
        d.category,
        d.file_name,
        d.file_name.endsWith('.csv') ? 'text/csv' : 'text/plain',
        Buffer.byteLength(content, 'utf8') + 148000,
        d.status,
        d.uploaded_by,
        d.fy,
        d.notes,
        content
      );
    }

    // 5. Seed 14 realistic CA fee invoices (Dec 2026 & Nov 2026)
    const invoicesSeed: Array<{
      invoice_number: string;
      clientIdx: number;
      service_description: string;
      professional_fee: number;
      payment_status: PaymentStatus;
      amount_paid_ratio: number;
      payment_mode: PaymentMode | null;
      invoice_date: string;
      due_date: string;
      paid_date: string | null;
    }> = [
      {
        invoice_number: 'LG/26-27/1001',
        clientIdx: 0,
        service_description: 'Monthly GST Compliance Retainer (GSTR-1 & 3B) + ITR-6 Corporate Filing (AY 2026-27)',
        professional_fee: 45000,
        payment_status: 'PAID',
        amount_paid_ratio: 1,
        payment_mode: 'NEFT',
        invoice_date: '2026-12-01',
        due_date: '2026-12-15',
        paid_date: '2026-12-02',
      },
      {
        invoice_number: 'LG/26-27/1002',
        clientIdx: 1,
        service_description: 'Statutory Tax Audit u/s 44AB (Form 3CA-3CD) & MCA AOC-4 Annual Filing',
        professional_fee: 65000,
        payment_status: 'PAID',
        amount_paid_ratio: 1,
        payment_mode: 'NEFT',
        invoice_date: '2026-12-01',
        due_date: '2026-12-15',
        paid_date: '2026-12-03',
      },
      {
        invoice_number: 'LG/26-27/1003',
        clientIdx: 2,
        service_description: 'Export GST LUT Reconciliation, GSTR-1 Filing & Quarterly TDS 26Q Retainer',
        professional_fee: 28000,
        payment_status: 'UNPAID',
        amount_paid_ratio: 0,
        payment_mode: null,
        invoice_date: '2026-12-02',
        due_date: '2026-12-16',
        paid_date: null,
      },
      {
        invoice_number: 'LG/26-27/1004',
        clientIdx: 3,
        service_description: 'Tax Audit Representation (AY 2026-27), AOC-4 & Payroll TDS Compliance',
        professional_fee: 55000,
        payment_status: 'PARTIALLY_PAID',
        amount_paid_ratio: 0.5,
        payment_mode: 'NEFT',
        invoice_date: '2026-12-01',
        due_date: '2026-12-15',
        paid_date: '2026-12-03',
      },
      {
        invoice_number: 'LG/26-27/1005',
        clientIdx: 4,
        service_description: 'Monthly Accounting Supervision, GST Retainer & TDS Deposit Support',
        professional_fee: 24000,
        payment_status: 'UNPAID',
        amount_paid_ratio: 0,
        payment_mode: null,
        invoice_date: '2026-12-03',
        due_date: '2026-12-18',
        paid_date: null,
      },
      {
        invoice_number: 'LG/26-27/1006',
        clientIdx: 5,
        service_description: 'ITR-4 Presumptive Tax Filing (AY 2026-27) & Monthly GSTR-1/3B Retainer',
        professional_fee: 12000,
        payment_status: 'PAID',
        amount_paid_ratio: 1,
        payment_mode: 'UPI',
        invoice_date: '2026-12-03',
        due_date: '2026-12-13',
        paid_date: '2026-12-04',
      },
      {
        invoice_number: 'LG/26-27/1007',
        clientIdx: 6,
        service_description: 'SaaS Export GST Compliance, Form 3CD Audit & Transfer Pricing Advisory',
        professional_fee: 72000,
        payment_status: 'UNPAID',
        amount_paid_ratio: 0,
        payment_mode: null,
        invoice_date: '2026-12-02',
        due_date: '2026-12-17',
        paid_date: null,
      },
      {
        invoice_number: 'LG/26-27/1008',
        clientIdx: 7,
        service_description: 'Monthly GST Return Filing & Books of Accounts Review (Nov 2026)',
        professional_fee: 15000,
        payment_status: 'PAID',
        amount_paid_ratio: 1,
        payment_mode: 'UPI',
        invoice_date: '2026-12-01',
        due_date: '2026-12-10',
        paid_date: '2026-12-02',
      },
      {
        invoice_number: 'LG/26-27/1009',
        clientIdx: 8,
        service_description: 'RERA Escrow Certification & Tax Audit Form 3CD Preparation (AY 2026-27)',
        professional_fee: 48000,
        payment_status: 'PARTIALLY_PAID',
        amount_paid_ratio: 0.4,
        payment_mode: 'Cheque',
        invoice_date: '2026-12-02',
        due_date: '2026-12-16',
        paid_date: '2026-12-03',
      },
      {
        invoice_number: 'LG/26-27/1010',
        clientIdx: 9,
        service_description: 'Individual Income Tax Computation & ITR-4 Filing Advisory',
        professional_fee: 8500,
        payment_status: 'UNPAID',
        amount_paid_ratio: 0,
        payment_mode: null,
        invoice_date: '2026-12-04',
        due_date: '2026-12-19',
        paid_date: null,
      },
      {
        invoice_number: 'LG/26-27/1011',
        clientIdx: 10,
        service_description: 'HNI Capital Gains Computation, Schedule FA Foreign Assets & Form 67 FTC',
        professional_fee: 35000,
        payment_status: 'PAID',
        amount_paid_ratio: 1,
        payment_mode: 'NEFT',
        invoice_date: '2026-12-02',
        due_date: '2026-12-12',
        paid_date: '2026-12-04',
      },
      {
        invoice_number: 'LG/26-27/1012',
        clientIdx: 0,
        service_description: 'Monthly Statutory Retainer — October 2026 (GSTR-1, GSTR-3B & TDS)',
        professional_fee: 30000,
        payment_status: 'PAID',
        amount_paid_ratio: 1,
        payment_mode: 'NEFT',
        invoice_date: '2026-11-05',
        due_date: '2026-11-20',
        paid_date: '2026-11-12',
      },
      {
        invoice_number: 'LG/26-27/1013',
        clientIdx: 11,
        service_description: 'Final Retainer Settlement & Archive Handover Certification',
        professional_fee: 18000,
        payment_status: 'UNPAID',
        amount_paid_ratio: 0,
        payment_mode: null,
        invoice_date: '2026-11-18',
        due_date: '2026-12-02',
        paid_date: null,
      },
    ];

    const insertInvoice = db.prepare(`
      INSERT INTO fee_invoices (
        invoice_number, client_id, service_description, sac_code,
        professional_fee, gst_18_percent, total_amount, amount_paid,
        payment_status, payment_mode, invoice_date, due_date, paid_date
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const inv of invoicesSeed) {
      const calc = calculateInvoiceAmounts(inv.professional_fee);
      const amountPaid = Math.round(calc.totalAmount * inv.amount_paid_ratio * 100) / 100;
      insertInvoice.run(
        inv.invoice_number,
        clientIds[inv.clientIdx],
        inv.service_description,
        '998221',
        calc.professionalFee,
        calc.gst18Percent,
        calc.totalAmount,
        amountPaid,
        inv.payment_status,
        inv.payment_mode,
        inv.invoice_date,
        inv.due_date,
        inv.paid_date
      );
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
