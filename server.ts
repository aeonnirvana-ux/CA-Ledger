import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { getDb, REFERENCE_DATE } from './src/server/db.ts';
import { createVaultToken, verifyVaultPasscode, verifyVaultToken } from './src/server/vaultAuth.ts';
import {
  calculateInvoiceAmounts,
  COMPLIANCE_CATEGORIES,
  DOCUMENT_CATEGORIES,
  FILING_TYPES,
  getComplianceCategory,
  getNextClientCode,
  getNextInvoiceNumber,
  isValidGSTIN,
  isValidPAN,
  isValidTAN,
  maskPAN,
  normalizeStatutoryId,
  sanitizeFileName,
} from './src/utils/caRules.ts';
import type {
  CategoryBreakdownItem,
  ClientRecord,
  ComplianceTask,
  DocumentCategory,
  EntityType,
  FeeInvoice,
  FilingType,
  PaymentMode,
  PaymentStatus,
  TaskPriority,
  TaskStatus,
} from './src/types.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

const ALLOWED_ENTITY_TYPES: EntityType[] = [
  'Individual',
  'Proprietorship',
  'Partnership / LLP',
  'Pvt Ltd',
];
const ALLOWED_TASK_STATUSES: TaskStatus[] = [
  'WAITING_FOR_DOCS',
  'IN_PREPARATION',
  'PARTNER_REVIEW',
  'FILED',
];
const ALLOWED_PRIORITIES: TaskPriority[] = ['HIGH', 'NORMAL'];
const ALLOWED_PAYMENT_MODES: PaymentMode[] = ['UPI', 'NEFT', 'Cheque'];
const ALLOWED_PAYMENT_STATUSES: PaymentStatus[] = ['UNPAID', 'PARTIALLY_PAID', 'PAID'];
const ALLOWED_MIME_TYPES = new Set([
  'text/plain',
  'text/csv',
  'application/pdf',
  'image/png',
  'image/jpeg',
]);

function addDays(isoDate: string, days: number): string {
  const dt = new Date(`${isoDate}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '4mb' }));

// Initialize SQLite schema & seed on boot
const db = getDb();

// --- STAFF ---
app.get('/api/staff', (_req, res) => {
  try {
    const rows = db.prepare('SELECT * FROM staff_members ORDER BY id ASC').all();
    res.json(rows);
  } catch (err) {
    console.error('GET /api/staff error:', err);
    res.status(500).json({ error: 'Failed to load staff members.' });
  }
});

// --- GLOBAL QUICK SEARCH (Client Name, PAN, or GSTIN) ---
app.get('/api/search', (req, res) => {
  try {
    const q = String(req.query.q ?? '').trim();
    if (!q) {
      return res.json({ clients: [], tasks: [] });
    }
    const pattern = `%${q}%`;
    const clients = db
      .prepare(
        `SELECT c.*, s.full_name AS assigned_staff_name
         FROM clients c
         JOIN staff_members s ON s.id = c.assigned_staff_id
         WHERE c.client_name LIKE ? OR c.pan_number LIKE ? OR COALESCE(c.gstin, '') LIKE ? OR c.client_code LIKE ?
         ORDER BY c.client_code ASC
         LIMIT 8`
      )
      .all(pattern, pattern, pattern, pattern);

    const tasks = db
      .prepare(
        `SELECT t.*, c.client_code, c.client_name, c.pan_number, s.full_name AS assigned_staff_name
         FROM compliance_tasks t
         JOIN clients c ON c.id = t.client_id
         JOIN staff_members s ON s.id = t.assigned_staff_id
         WHERE c.client_name LIKE ? OR c.pan_number LIKE ? OR COALESCE(c.gstin, '') LIKE ? OR t.filing_type LIKE ?
         ORDER BY t.due_date ASC
         LIMIT 6`
      )
      .all(pattern, pattern, pattern, pattern);

    res.json({ clients, tasks });
  } catch (err) {
    console.error('GET /api/search error:', err);
    res.status(500).json({ error: 'Search query failed.' });
  }
});

// --- TAB 1: DASHBOARD SUMMARY ---
app.get('/api/dashboard', (_req, res) => {
  try {
    const weekEnd = addDays(REFERENCE_DATE, 7);
    const monthPrefix = REFERENCE_DATE.slice(0, 7); // 2026-12

    const activeClientsRow = db
      .prepare(`SELECT COUNT(*) AS count FROM clients WHERE retainer_status = 'ACTIVE'`)
      .get() as { count: number };

    const dueThisWeekRow = db
      .prepare(
        `SELECT COUNT(*) AS count FROM compliance_tasks
         WHERE status != 'FILED' AND due_date <= ?`
      )
      .get(weekEnd) as { count: number };

    const overdueRow = db
      .prepare(
        `SELECT COUNT(*) AS count FROM compliance_tasks
         WHERE status != 'FILED' AND due_date < ?`
      )
      .get(REFERENCE_DATE) as { count: number };

    const pendingDocsTasksRow = db
      .prepare(`SELECT COUNT(*) AS count FROM compliance_tasks WHERE status = 'WAITING_FOR_DOCS'`)
      .get() as { count: number };

    const pendingDocsVaultRow = db
      .prepare(`SELECT COUNT(*) AS count FROM client_documents WHERE status = 'PENDING_REVIEW'`)
      .get() as { count: number };

    const completedMonthRow = db
      .prepare(
        `SELECT COUNT(*) AS count FROM compliance_tasks
         WHERE status = 'FILED' AND filed_date LIKE ?`
      )
      .get(`${monthPrefix}%`) as { count: number };

    const allTasks = db
      .prepare(
        `SELECT t.*, c.client_code, c.client_name, c.pan_number, s.full_name AS assigned_staff_name
         FROM compliance_tasks t
         JOIN clients c ON c.id = t.client_id
         JOIN staff_members s ON s.id = t.assigned_staff_id
         ORDER BY t.due_date ASC`
      )
      .all() as unknown as ComplianceTask[];

    const categoryMap = new Map<string, CategoryBreakdownItem>();
    for (const cat of COMPLIANCE_CATEGORIES) {
      categoryMap.set(cat, {
        category: cat,
        total: 0,
        filed: 0,
        in_progress: 0,
        waiting_docs: 0,
        overdue: 0,
      });
    }

    for (const task of allTasks) {
      const bucket = categoryMap.get(task.compliance_category);
      if (!bucket) continue;
      bucket.total += 1;
      if (task.status === 'FILED') {
        bucket.filed += 1;
      } else {
        if (task.due_date < REFERENCE_DATE) {
          bucket.overdue += 1;
        }
        if (task.status === 'WAITING_FOR_DOCS') {
          bucket.waiting_docs += 1;
        } else {
          bucket.in_progress += 1;
        }
      }
    }

    const staffWorkload = db
      .prepare(
        `SELECT
           s.id AS staff_id,
           s.staff_code,
           s.full_name,
           s.role,
           COUNT(t.id) AS total_assigned,
           SUM(CASE WHEN t.status = 'FILED' THEN 1 ELSE 0 END) AS completed_count,
           SUM(CASE WHEN t.status != 'FILED' AND t.due_date < ? THEN 1 ELSE 0 END) AS overdue_count,
           SUM(CASE WHEN t.status = 'PARTNER_REVIEW' THEN 1 ELSE 0 END) AS in_review_count
         FROM staff_members s
         LEFT JOIN compliance_tasks t ON t.assigned_staff_id = s.id
         GROUP BY s.id
         ORDER BY s.id ASC`
      )
      .all(REFERENCE_DATE);

    const urgentQueue = db
      .prepare(
        `SELECT t.*, c.client_code, c.client_name, c.pan_number, s.full_name AS assigned_staff_name
         FROM compliance_tasks t
         JOIN clients c ON c.id = t.client_id
         JOIN staff_members s ON s.id = t.assigned_staff_id
         WHERE t.status != 'FILED' AND t.due_date <= ?
         ORDER BY t.due_date ASC, CASE WHEN t.priority = 'HIGH' THEN 0 ELSE 1 END ASC`
      )
      .all(weekEnd);

    res.json({
      reference_date: REFERENCE_DATE,
      kpis: {
        total_active_clients: activeClientsRow.count,
        filings_due_this_week: dueThisWeekRow.count,
        overdue_filings: overdueRow.count,
        pending_client_documents: pendingDocsTasksRow.count + pendingDocsVaultRow.count,
        completed_filings_this_month: completedMonthRow.count,
      },
      category_breakdown: Array.from(categoryMap.values()),
      staff_workload: staffWorkload,
      urgent_queue: urgentQueue,
    });
  } catch (err) {
    console.error('GET /api/dashboard error:', err);
    res.status(500).json({ error: 'Failed to load compliance dashboard.' });
  }
});

// --- TAB 2: CLIENT MASTER DIRECTORY ---
app.get('/api/clients', (req, res) => {
  try {
    const search = String(req.query.search ?? '').trim();
    const entityType = String(req.query.entity_type ?? '').trim();
    const staffId = String(req.query.staff_id ?? '').trim();
    const retainerStatus = String(req.query.retainer_status ?? '').trim();

    const conditions: string[] = [];
    const params: (string | number)[] = [];

    if (search) {
      const p = `%${search}%`;
      conditions.push(
        `(c.client_name LIKE ? OR c.pan_number LIKE ? OR COALESCE(c.gstin, '') LIKE ? OR c.client_code LIKE ? OR c.contact_person LIKE ?)`
      );
      params.push(p, p, p, p, p);
    }
    if (entityType && entityType !== 'ALL') {
      conditions.push('c.entity_type = ?');
      params.push(entityType);
    }
    if (staffId && staffId !== 'ALL') {
      const parsedId = Number.parseInt(staffId, 10);
      if (Number.isFinite(parsedId)) {
        conditions.push('c.assigned_staff_id = ?');
        params.push(parsedId);
      }
    }
    if (retainerStatus && retainerStatus !== 'ALL') {
      conditions.push('c.retainer_status = ?');
      params.push(retainerStatus);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = db
      .prepare(
        `SELECT c.*, s.full_name AS assigned_staff_name
         FROM clients c
         JOIN staff_members s ON s.id = c.assigned_staff_id
         ${whereClause}
         ORDER BY c.id DESC`
      )
      .all(...params);

    res.json(rows);
  } catch (err) {
    console.error('GET /api/clients error:', err);
    res.status(500).json({ error: 'Failed to fetch client directory.' });
  }
});

app.post('/api/clients', (req, res) => {
  try {
    const body = req.body ?? {};
    const clientName = String(body.client_name ?? '').trim();
    const entityType = String(body.entity_type ?? '').trim() as EntityType;
    const pan = normalizeStatutoryId(body.pan_number);
    const gstin = normalizeStatutoryId(body.gstin) || null;
    const tan = normalizeStatutoryId(body.tan_number) || null;
    const contactPerson = String(body.contact_person ?? '').trim();
    const mobileNumber = String(body.mobile_number ?? '').trim();
    const email = String(body.email ?? '').trim();
    const assignedStaffId = Number.parseInt(String(body.assigned_staff_id ?? ''), 10);
    const retainerStatus = body.retainer_status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE';

    if (!clientName || clientName.length < 2) {
      return res.status(400).json({ error: 'Client / Business Name is required.' });
    }
    if (!ALLOWED_ENTITY_TYPES.includes(entityType)) {
      return res.status(400).json({ error: 'Invalid entity type selected.' });
    }
    if (!isValidPAN(pan)) {
      return res.status(400).json({ error: 'PAN must be a valid 10-character Indian PAN (e.g., AABCM4512K).' });
    }
    if (gstin && !isValidGSTIN(gstin)) {
      return res.status(400).json({ error: 'GSTIN must be a valid 15-character uppercase GSTIN.' });
    }
    if (tan && !isValidTAN(tan)) {
      return res.status(400).json({ error: 'TAN must be a valid 10-character TAN (e.g., MUMM45812B).' });
    }
    if (!contactPerson || !mobileNumber || !email) {
      return res.status(400).json({ error: 'Contact person, mobile number, and email are required.' });
    }

    const staffExists = db.prepare('SELECT id FROM staff_members WHERE id = ?').get(assignedStaffId);
    if (!staffExists) {
      return res.status(400).json({ error: 'Assigned staff member does not exist.' });
    }

    const dupPan = db.prepare('SELECT id FROM clients WHERE pan_number = ?').get(pan);
    if (dupPan) {
      return res.status(409).json({ error: `A client with PAN ${pan} already exists.` });
    }

    const existingCodes = (
      db.prepare('SELECT client_code FROM clients').all() as Array<{ client_code: string }>
    ).map((r) => r.client_code);
    const clientCode = getNextClientCode(existingCodes);

    db.exec('BEGIN TRANSACTION');
    try {
      const insertClient = db.prepare(`
        INSERT INTO clients (
          client_code, client_name, entity_type, pan_number, gstin, tan_number,
          contact_person, mobile_number, email, assigned_staff_id, retainer_status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const info = insertClient.run(
        clientCode,
        clientName,
        entityType,
        pan,
        gstin,
        tan,
        contactPerson,
        mobileNumber,
        email,
        assignedStaffId,
        retainerStatus
      );
      const clientId = Number(info.lastInsertRowid);

      // Auto-create encrypted client folder in Document Vault (Tab 4)
      db.prepare(`INSERT INTO vault_folders (client_id, encryption_key_ref) VALUES (?, ?)`).run(
        clientId,
        `AES256-VAULT-${clientCode}`
      );

      db.exec('COMMIT');

      const created = db
        .prepare(
          `SELECT c.*, s.full_name AS assigned_staff_name
           FROM clients c
           JOIN staff_members s ON s.id = c.assigned_staff_id
           WHERE c.id = ?`
        )
        .get(clientId);

      res.status(201).json(created);
    } catch (innerErr) {
      db.exec('ROLLBACK');
      throw innerErr;
    }
  } catch (err) {
    console.error('POST /api/clients error:', err);
    res.status(500).json({ error: 'Failed to create client record.' });
  }
});

app.patch('/api/clients/:id', (req, res) => {
  try {
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isFinite(id)) return res.status(400).json({ error: 'Invalid client ID.' });

    const existing = db.prepare('SELECT * FROM clients WHERE id = ?').get(id) as ClientRecord | undefined;
    if (!existing) return res.status(404).json({ error: 'Client not found.' });

    const retainerStatus =
      req.body?.retainer_status === 'ACTIVE' || req.body?.retainer_status === 'INACTIVE'
        ? req.body.retainer_status
        : existing.retainer_status;

    const assignedStaffId = Number.isFinite(Number(req.body?.assigned_staff_id))
      ? Number(req.body.assigned_staff_id)
      : existing.assigned_staff_id;

    db.prepare(
      `UPDATE clients SET retainer_status = ?, assigned_staff_id = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`
    ).run(retainerStatus, assignedStaffId, id);

    const updated = db
      .prepare(
        `SELECT c.*, s.full_name AS assigned_staff_name
         FROM clients c
         JOIN staff_members s ON s.id = c.assigned_staff_id
         WHERE c.id = ?`
      )
      .get(id);

    res.json(updated);
  } catch (err) {
    console.error('PATCH /api/clients/:id error:', err);
    res.status(500).json({ error: 'Failed to update client.' });
  }
});

// --- TAB 3: FILING & COMPLIANCE TRACKER ---
app.get('/api/tasks', (req, res) => {
  try {
    const status = String(req.query.status ?? '').trim();
    const category = String(req.query.category ?? '').trim();
    const staffId = String(req.query.staff_id ?? '').trim();
    const clientId = String(req.query.client_id ?? '').trim();
    const search = String(req.query.search ?? '').trim();

    const conditions: string[] = [];
    const params: (string | number)[] = [];

    if (status && status !== 'ALL') {
      conditions.push('t.status = ?');
      params.push(status);
    }
    if (category && category !== 'ALL') {
      conditions.push('t.compliance_category = ?');
      params.push(category);
    }
    if (staffId && staffId !== 'ALL') {
      const parsed = Number.parseInt(staffId, 10);
      if (Number.isFinite(parsed)) {
        conditions.push('t.assigned_staff_id = ?');
        params.push(parsed);
      }
    }
    if (clientId) {
      const parsed = Number.parseInt(clientId, 10);
      if (Number.isFinite(parsed)) {
        conditions.push('t.client_id = ?');
        params.push(parsed);
      }
    }
    if (search) {
      const p = `%${search}%`;
      conditions.push(
        `(c.client_name LIKE ? OR c.pan_number LIKE ? OR t.filing_type LIKE ? OR t.period LIKE ? OR COALESCE(t.arn_number, '') LIKE ?)`
      );
      params.push(p, p, p, p, p);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = db
      .prepare(
        `SELECT t.*, c.client_code, c.client_name, c.pan_number, s.full_name AS assigned_staff_name
         FROM compliance_tasks t
         JOIN clients c ON c.id = t.client_id
         JOIN staff_members s ON s.id = t.assigned_staff_id
         ${whereClause}
         ORDER BY CASE WHEN t.status = 'FILED' THEN 1 ELSE 0 END ASC, t.due_date ASC`
      )
      .all(...params);

    res.json(rows);
  } catch (err) {
    console.error('GET /api/tasks error:', err);
    res.status(500).json({ error: 'Failed to load compliance tasks.' });
  }
});

app.post('/api/tasks', (req, res) => {
  try {
    const body = req.body ?? {};
    const clientId = Number.parseInt(String(body.client_id ?? ''), 10);
    const filingType = String(body.filing_type ?? '').trim() as FilingType;
    const period = String(body.period ?? '').trim();
    const dueDate = String(body.due_date ?? '').trim().slice(0, 10);
    const assignedStaffId = Number.parseInt(String(body.assigned_staff_id ?? ''), 10);
    const priority = (String(body.priority ?? 'NORMAL').toUpperCase() as TaskPriority);
    const status = (String(body.status ?? 'WAITING_FOR_DOCS').toUpperCase() as TaskStatus);
    const notes = String(body.notes ?? '').trim() || null;

    if (!Number.isFinite(clientId) || !db.prepare('SELECT id FROM clients WHERE id = ?').get(clientId)) {
      return res.status(400).json({ error: 'Please select a valid client.' });
    }
    if (!FILING_TYPES.includes(filingType)) {
      return res.status(400).json({ error: 'Invalid statutory filing type.' });
    }
    if (!period || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
      return res.status(400).json({ error: 'Assessment period and valid due date (YYYY-MM-DD) are required.' });
    }
    if (!Number.isFinite(assignedStaffId) || !db.prepare('SELECT id FROM staff_members WHERE id = ?').get(assignedStaffId)) {
      return res.status(400).json({ error: 'Please assign a valid staff member.' });
    }
    if (!ALLOWED_PRIORITIES.includes(priority) || !ALLOWED_TASK_STATUSES.includes(status)) {
      return res.status(400).json({ error: 'Invalid priority or status value.' });
    }

    const category = getComplianceCategory(filingType);
    const info = db
      .prepare(
        `INSERT INTO compliance_tasks (
           client_id, filing_type, compliance_category, period, due_date,
           assigned_staff_id, priority, status, notes
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(clientId, filingType, category, period, dueDate, assignedStaffId, priority, status, notes);

    const created = db
      .prepare(
        `SELECT t.*, c.client_code, c.client_name, c.pan_number, s.full_name AS assigned_staff_name
         FROM compliance_tasks t
         JOIN clients c ON c.id = t.client_id
         JOIN staff_members s ON s.id = t.assigned_staff_id
         WHERE t.id = ?`
      )
      .get(Number(info.lastInsertRowid));

    res.status(201).json(created);
  } catch (err) {
    console.error('POST /api/tasks error:', err);
    res.status(500).json({ error: 'Failed to create compliance task.' });
  }
});

app.patch('/api/tasks/:id', (req, res) => {
  try {
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isFinite(id)) return res.status(400).json({ error: 'Invalid task ID.' });

    const existing = db.prepare('SELECT * FROM compliance_tasks WHERE id = ?').get(id) as ComplianceTask | undefined;
    if (!existing) return res.status(404).json({ error: 'Compliance task not found.' });

    const body = req.body ?? {};
    const nextStatus = (body.status ? String(body.status).toUpperCase() : existing.status) as TaskStatus;
    if (!ALLOWED_TASK_STATUSES.includes(nextStatus)) {
      return res.status(400).json({ error: 'Invalid task status.' });
    }

    const nextPriority = (body.priority ? String(body.priority).toUpperCase() : existing.priority) as TaskPriority;
    if (!ALLOWED_PRIORITIES.includes(nextPriority)) {
      return res.status(400).json({ error: 'Invalid priority.' });
    }

    let arnNumber = body.arn_number !== undefined ? String(body.arn_number).trim() : existing.arn_number;
    let filedDate = body.filed_date !== undefined ? String(body.filed_date).trim().slice(0, 10) : existing.filed_date;

    if (nextStatus === 'FILED') {
      if (!arnNumber || arnNumber.length < 4) {
        return res.status(400).json({
          error: 'ARN / Acknowledgment Number (min 4 characters) is required when marking a filing as FILED.',
        });
      }
      if (!filedDate || !/^\d{4}-\d{2}-\d{2}$/.test(filedDate)) {
        filedDate = REFERENCE_DATE;
      }
    }

    const nextNotes = body.notes !== undefined ? String(body.notes).trim() : existing.notes;
    const nextStaffId = Number.isFinite(Number(body.assigned_staff_id))
      ? Number(body.assigned_staff_id)
      : existing.assigned_staff_id;

    db.prepare(
      `UPDATE compliance_tasks
       SET status = ?, priority = ?, arn_number = ?, filed_date = ?, notes = ?,
           assigned_staff_id = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`
    ).run(nextStatus, nextPriority, arnNumber || null, filedDate || null, nextNotes || null, nextStaffId, id);

    const updated = db
      .prepare(
        `SELECT t.*, c.client_code, c.client_name, c.pan_number, s.full_name AS assigned_staff_name
         FROM compliance_tasks t
         JOIN clients c ON c.id = t.client_id
         JOIN staff_members s ON s.id = t.assigned_staff_id
         WHERE t.id = ?`
      )
      .get(id);

    res.json(updated);
  } catch (err) {
    console.error('PATCH /api/tasks/:id error:', err);
    res.status(500).json({ error: 'Failed to update compliance task.' });
  }
});

app.post('/api/tasks/:id/remind', (req, res) => {
  try {
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isFinite(id)) return res.status(400).json({ error: 'Invalid task ID.' });

    const task = db
      .prepare(
        `SELECT t.id, t.filing_type, t.period, c.client_name, c.email, c.contact_person
         FROM compliance_tasks t
         JOIN clients c ON c.id = t.client_id
         WHERE t.id = ?`
      )
      .get(id) as
      | { id: number; filing_type: string; period: string; client_name: string; email: string; contact_person: string }
      | undefined;

    if (!task) return res.status(404).json({ error: 'Compliance task not found.' });

    const sentAt = `${REFERENCE_DATE} ${new Date().toISOString().slice(11, 19)}`;
    db.prepare(`UPDATE compliance_tasks SET reminder_sent_at = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(
      sentAt,
      id
    );

    res.json({
      ok: true,
      reminder_sent_at: sentAt,
      message: `Document reminder logged for ${task.contact_person} (${task.email}) regarding ${task.filing_type} (${task.period}).`,
    });
  } catch (err) {
    console.error('POST /api/tasks/:id/remind error:', err);
    res.status(500).json({ error: 'Failed to send document reminder.' });
  }
});

// --- TAB 4: ENCRYPTED CLIENT DOCUMENT VAULT ---
app.get('/api/vault/folders', (req, res) => {
  try {
    const search = String(req.query.search ?? '').trim();
    const params: string[] = [];
    let whereClause = '';
    if (search) {
      const p = `%${search}%`;
      whereClause = `WHERE c.client_name LIKE ? OR c.client_code LIKE ? OR c.pan_number LIKE ? OR COALESCE(c.gstin, '') LIKE ?`;
      params.push(p, p, p, p);
    }

    const rows = db
      .prepare(
        `SELECT
           vf.id AS folder_id,
           c.id AS client_id,
           c.client_code,
           c.client_name,
           c.entity_type,
           c.pan_number,
           vf.encryption_key_ref,
           COUNT(d.id) AS file_count,
           SUM(CASE WHEN d.status = 'PENDING_REVIEW' THEN 1 ELSE 0 END) AS pending_review_count,
           COALESCE(MAX(d.updated_at), vf.created_at) AS last_activity_at
         FROM vault_folders vf
         JOIN clients c ON c.id = vf.client_id
         LEFT JOIN client_documents d ON d.folder_id = vf.id
         ${whereClause}
         GROUP BY vf.id
         ORDER BY c.client_code ASC`
      )
      .all(...params) as Array<{
      folder_id: number;
      client_id: number;
      client_code: string;
      client_name: string;
      entity_type: EntityType;
      pan_number: string;
      encryption_key_ref: string;
      file_count: number;
      pending_review_count: number | null;
      last_activity_at: string;
    }>;

    // Mask PAN in folder listing so the PAN Security Gate remains genuinely meaningful
    const safeFolders = rows.map((r) => ({
      folder_id: r.folder_id,
      client_id: r.client_id,
      client_code: r.client_code,
      client_name: r.client_name,
      entity_type: r.entity_type,
      pan_masked: maskPAN(r.pan_number),
      encryption_key_ref: r.encryption_key_ref,
      file_count: Number(r.file_count ?? 0),
      pending_review_count: Number(r.pending_review_count ?? 0),
      last_activity_at: r.last_activity_at,
    }));

    res.json(safeFolders);
  } catch (err) {
    console.error('GET /api/vault/folders error:', err);
    res.status(500).json({ error: 'Failed to load document vault folders.' });
  }
});

app.post('/api/vault/folders/:clientId/unlock', (req, res) => {
  try {
    const clientId = Number.parseInt(req.params.clientId, 10);
    if (!Number.isFinite(clientId)) return res.status(400).json({ error: 'Invalid client ID.' });

    const passcode = String(req.body?.passcode ?? '').trim();
    if (!passcode) {
      return res.status(400).json({ error: 'Enter the client 10-character PAN or Partner PIN.' });
    }

    const client = db
      .prepare('SELECT id, client_code, client_name, pan_number FROM clients WHERE id = ?')
      .get(clientId) as { id: number; client_code: string; client_name: string; pan_number: string } | undefined;

    if (!client) return res.status(404).json({ error: 'Client vault folder not found.' });

    const verification = verifyVaultPasscode(passcode, client.pan_number);
    if (!verification.valid) {
      return res.status(403).json({
        error: 'Access denied. PAN does not match this client folder (or enter Master Partner PIN 1234).',
      });
    }

    const { token, expiresAt } = createVaultToken(clientId);
    res.json({
      unlocked: true,
      method: verification.method,
      token,
      expires_at: expiresAt,
      client: {
        id: client.id,
        client_code: client.client_code,
        client_name: client.client_name,
        pan_number: client.pan_number,
      },
    });
  } catch (err) {
    console.error('POST /api/vault/folders/:clientId/unlock error:', err);
    res.status(500).json({ error: 'Vault unlock verification failed.' });
  }
});

app.get('/api/vault/folders/:clientId/documents', (req, res) => {
  try {
    const clientId = Number.parseInt(req.params.clientId, 10);
    if (!Number.isFinite(clientId)) return res.status(400).json({ error: 'Invalid client ID.' });

    const vaultToken = req.header('x-vault-token');
    if (!verifyVaultToken(vaultToken, clientId)) {
      return res.status(401).json({ error: 'Folder is locked. Verify client PAN or Partner PIN first.' });
    }

    const docs = db
      .prepare(
        `SELECT id, client_id, folder_id, category, file_name, mime_type, file_size,
                status, uploaded_by, financial_year, notes, created_at, updated_at
         FROM client_documents
         WHERE client_id = ?
         ORDER BY created_at DESC, id DESC`
      )
      .all(clientId);

    res.json(docs);
  } catch (err) {
    console.error('GET /api/vault/folders/:clientId/documents error:', err);
    res.status(500).json({ error: 'Failed to load client documents.' });
  }
});

app.post('/api/vault/folders/:clientId/documents', (req, res) => {
  try {
    const clientId = Number.parseInt(req.params.clientId, 10);
    if (!Number.isFinite(clientId)) return res.status(400).json({ error: 'Invalid client ID.' });

    const vaultToken = req.header('x-vault-token');
    if (!verifyVaultToken(vaultToken, clientId)) {
      return res.status(401).json({ error: 'Folder is locked. Verify client PAN or Partner PIN first.' });
    }

    const folder = db
      .prepare('SELECT id, encryption_key_ref FROM vault_folders WHERE client_id = ?')
      .get(clientId) as { id: number; encryption_key_ref: string } | undefined;
    if (!folder) return res.status(404).json({ error: 'Vault folder not found.' });

    const client = db.prepare('SELECT client_code, client_name, pan_number FROM clients WHERE id = ?').get(clientId) as {
      client_code: string;
      client_name: string;
      pan_number: string;
    };

    const body = req.body ?? {};
    const category = String(body.category ?? '').trim() as DocumentCategory;
    if (!(DOCUMENT_CATEGORIES as readonly string[]).includes(category)) {
      return res.status(400).json({ error: 'Invalid document category.' });
    }

    const rawFileName = String(body.file_name ?? '').trim();
    if (!rawFileName) {
      return res.status(400).json({ error: 'File name is required.' });
    }
    const fileName = sanitizeFileName(rawFileName);
    const mimeType = ALLOWED_MIME_TYPES.has(String(body.mime_type)) ? String(body.mime_type) : 'text/plain';
    const uploadedBy = String(body.uploaded_by ?? 'CA Vikram Deshmukh').trim() || 'CA Vikram Deshmukh';
    const financialYear = String(body.financial_year ?? 'FY 2026-27').trim() || 'FY 2026-27';
    const notes = String(body.notes ?? '').trim() || null;
    const status = body.status === 'VERIFIED' ? 'VERIFIED' : 'PENDING_REVIEW';

    const rawContent = String(body.file_content ?? '').trim();
    const fileContent =
      rawContent ||
      [
        `LEDGERGUARD CA — UPLOADED CLIENT DOCUMENT`,
        `Client        : ${client.client_name} (${client.client_code})`,
        `PAN           : ${client.pan_number}`,
        `Category      : ${category}`,
        `Document Name : ${fileName}`,
        `Financial Yr  : ${financialYear}`,
        `Uploaded By   : ${uploadedBy}`,
        `Status        : ${status}`,
        `Notes         : ${notes ?? 'Uploaded via LedgerGuard CA Encrypted Vault.'}`,
      ].join('\n');

    const fileSize = Number.isFinite(Number(body.file_size)) && Number(body.file_size) > 0
      ? Math.min(Number(body.file_size), 50 * 1024 * 1024)
      : Buffer.byteLength(fileContent, 'utf8');

    const info = db
      .prepare(
        `INSERT INTO client_documents (
           client_id, folder_id, category, file_name, mime_type, file_size,
           status, uploaded_by, financial_year, notes, file_content
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        clientId,
        folder.id,
        category,
        fileName,
        mimeType,
        fileSize,
        status,
        uploadedBy,
        financialYear,
        notes,
        fileContent
      );

    const created = db
      .prepare(
        `SELECT id, client_id, folder_id, category, file_name, mime_type, file_size,
                status, uploaded_by, financial_year, notes, created_at, updated_at
         FROM client_documents WHERE id = ?`
      )
      .get(Number(info.lastInsertRowid));

    res.status(201).json(created);
  } catch (err) {
    console.error('POST /api/vault/folders/:clientId/documents error:', err);
    res.status(500).json({ error: 'Failed to upload client document.' });
  }
});

app.get('/api/vault/documents/:docId/preview', (req, res) => {
  try {
    const docId = Number.parseInt(req.params.docId, 10);
    if (!Number.isFinite(docId)) return res.status(400).json({ error: 'Invalid document ID.' });

    const doc = db.prepare('SELECT * FROM client_documents WHERE id = ?').get(docId) as
      | (Record<string, unknown> & { client_id: number; file_content: string })
      | undefined;
    if (!doc) return res.status(404).json({ error: 'Document not found.' });

    const vaultToken = req.header('x-vault-token');
    if (!verifyVaultToken(vaultToken, doc.client_id)) {
      return res.status(401).json({ error: 'Folder is locked. Verify client PAN or Partner PIN first.' });
    }

    const { file_content, ...meta } = doc;
    res.json({
      ...meta,
      preview_text: file_content,
    });
  } catch (err) {
    console.error('GET /api/vault/documents/:docId/preview error:', err);
    res.status(500).json({ error: 'Failed to load document preview.' });
  }
});

app.get('/api/vault/documents/:docId/download', (req, res) => {
  try {
    const docId = Number.parseInt(req.params.docId, 10);
    if (!Number.isFinite(docId)) return res.status(400).json({ error: 'Invalid document ID.' });

    const doc = db.prepare('SELECT * FROM client_documents WHERE id = ?').get(docId) as
      | { client_id: number; file_name: string; mime_type: string; file_content: string }
      | undefined;
    if (!doc) return res.status(404).json({ error: 'Document not found.' });

    const vaultToken = req.header('x-vault-token');
    if (!verifyVaultToken(vaultToken, doc.client_id)) {
      return res.status(401).json({ error: 'Folder is locked. Verify client PAN or Partner PIN first.' });
    }

    const safeName = sanitizeFileName(doc.file_name);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}.txt"`);
    res.send(doc.file_content);
  } catch (err) {
    console.error('GET /api/vault/documents/:docId/download error:', err);
    res.status(500).json({ error: 'Failed to download document.' });
  }
});

app.patch('/api/vault/documents/:docId/status', (req, res) => {
  try {
    const docId = Number.parseInt(req.params.docId, 10);
    if (!Number.isFinite(docId)) return res.status(400).json({ error: 'Invalid document ID.' });

    const doc = db.prepare('SELECT id, client_id FROM client_documents WHERE id = ?').get(docId) as
      | { id: number; client_id: number }
      | undefined;
    if (!doc) return res.status(404).json({ error: 'Document not found.' });

    const vaultToken = req.header('x-vault-token');
    if (!verifyVaultToken(vaultToken, doc.client_id)) {
      return res.status(401).json({ error: 'Folder is locked. Verify client PAN or Partner PIN first.' });
    }

    const nextStatus = req.body?.status === 'VERIFIED' ? 'VERIFIED' : 'PENDING_REVIEW';
    db.prepare(`UPDATE client_documents SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(
      nextStatus,
      docId
    );

    const updated = db
      .prepare(
        `SELECT id, client_id, folder_id, category, file_name, mime_type, file_size,
                status, uploaded_by, financial_year, notes, created_at, updated_at
         FROM client_documents WHERE id = ?`
      )
      .get(docId);

    res.json(updated);
  } catch (err) {
    console.error('PATCH /api/vault/documents/:docId/status error:', err);
    res.status(500).json({ error: 'Failed to update document status.' });
  }
});

// --- TAB 5: FEE BILLING & RETAINER TRACKER ---
app.get('/api/invoices', (req, res) => {
  try {
    const status = String(req.query.status ?? '').trim();
    const search = String(req.query.search ?? '').trim();

    const conditions: string[] = [];
    const params: string[] = [];

    if (status && status !== 'ALL') {
      conditions.push('i.payment_status = ?');
      params.push(status);
    }
    if (search) {
      const p = `%${search}%`;
      conditions.push(
        `(i.invoice_number LIKE ? OR c.client_name LIKE ? OR c.pan_number LIKE ? OR i.service_description LIKE ?)`
      );
      params.push(p, p, p, p);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const invoices = db
      .prepare(
        `SELECT i.*, c.client_code, c.client_name, c.entity_type, c.pan_number, c.gstin, c.contact_person, c.email
         FROM fee_invoices i
         JOIN clients c ON c.id = i.client_id
         ${whereClause}
         ORDER BY i.invoice_date DESC, i.id DESC`
      )
      .all(...params) as unknown as FeeInvoice[];

    const monthPrefix = REFERENCE_DATE.slice(0, 7);
    const allInvoices = db.prepare('SELECT * FROM fee_invoices').all() as Array<{
      invoice_date: string;
      total_amount: number;
      amount_paid: number;
      payment_status: PaymentStatus;
    }>;

    let totalBilledThisMonth = 0;
    let totalCollected = 0;
    let pendingReceivables = 0;
    let unpaidCount = 0;
    let partiallyPaidCount = 0;
    let paidCount = 0;

    for (const inv of allInvoices) {
      if (inv.invoice_date.startsWith(monthPrefix)) {
        totalBilledThisMonth += inv.total_amount;
      }
      totalCollected += inv.amount_paid;
      pendingReceivables += Math.max(0, inv.total_amount - inv.amount_paid);
      if (inv.payment_status === 'PAID') paidCount += 1;
      else if (inv.payment_status === 'PARTIALLY_PAID') partiallyPaidCount += 1;
      else unpaidCount += 1;
    }

    res.json({
      summary: {
        total_billed_this_month: Math.round(totalBilledThisMonth * 100) / 100,
        total_collected: Math.round(totalCollected * 100) / 100,
        pending_receivables: Math.round(pendingReceivables * 100) / 100,
        unpaid_count: unpaidCount,
        partially_paid_count: partiallyPaidCount,
        paid_count: paidCount,
      },
      invoices,
    });
  } catch (err) {
    console.error('GET /api/invoices error:', err);
    res.status(500).json({ error: 'Failed to load fee invoices.' });
  }
});

app.post('/api/invoices', (req, res) => {
  try {
    const body = req.body ?? {};
    const clientId = Number.parseInt(String(body.client_id ?? ''), 10);
    const serviceDescription = String(body.service_description ?? '').trim();
    const professionalFee = Number(body.professional_fee);
    const paymentStatus = (String(body.payment_status ?? 'UNPAID').toUpperCase() as PaymentStatus);
    const paymentMode = body.payment_mode ? (String(body.payment_mode) as PaymentMode) : null;
    const invoiceDate = String(body.invoice_date ?? REFERENCE_DATE).trim().slice(0, 10);
    const dueDate = String(body.due_date ?? addDays(invoiceDate, 15)).trim().slice(0, 10);

    if (!Number.isFinite(clientId) || !db.prepare('SELECT id FROM clients WHERE id = ?').get(clientId)) {
      return res.status(400).json({ error: 'Please select a valid client.' });
    }
    if (!serviceDescription || serviceDescription.length < 4) {
      return res.status(400).json({ error: 'Service description is required.' });
    }
    if (!Number.isFinite(professionalFee) || professionalFee <= 0) {
      return res.status(400).json({ error: 'Professional fee must be a positive amount in ₹.' });
    }
    if (!ALLOWED_PAYMENT_STATUSES.includes(paymentStatus)) {
      return res.status(400).json({ error: 'Invalid payment status.' });
    }
    if (paymentMode && !ALLOWED_PAYMENT_MODES.includes(paymentMode)) {
      return res.status(400).json({ error: 'Payment mode must be UPI, NEFT, or Cheque.' });
    }

    const calc = calculateInvoiceAmounts(professionalFee);
    let amountPaid = 0;
    let paidDate: string | null = null;
    if (paymentStatus === 'PAID') {
      amountPaid = calc.totalAmount;
      paidDate = invoiceDate;
    } else if (paymentStatus === 'PARTIALLY_PAID') {
      const partial = Number(body.amount_paid);
      amountPaid = Number.isFinite(partial) && partial > 0 && partial < calc.totalAmount
        ? Math.round(partial * 100) / 100
        : Math.round(calc.totalAmount * 0.5 * 100) / 100;
      paidDate = invoiceDate;
    }

    const existingNums = (
      db.prepare('SELECT invoice_number FROM fee_invoices').all() as Array<{ invoice_number: string }>
    ).map((r) => r.invoice_number);
    const invoiceNumber = getNextInvoiceNumber(existingNums);

    const info = db
      .prepare(
        `INSERT INTO fee_invoices (
           invoice_number, client_id, service_description, sac_code,
           professional_fee, gst_18_percent, total_amount, amount_paid,
           payment_status, payment_mode, invoice_date, due_date, paid_date
         ) VALUES (?, ?, ?, '998221', ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        invoiceNumber,
        clientId,
        serviceDescription,
        calc.professionalFee,
        calc.gst18Percent,
        calc.totalAmount,
        amountPaid,
        paymentStatus,
        paymentStatus === 'UNPAID' ? null : (paymentMode ?? 'NEFT'),
        invoiceDate,
        dueDate,
        paidDate
      );

    const created = db
      .prepare(
        `SELECT i.*, c.client_code, c.client_name, c.entity_type, c.pan_number, c.gstin, c.contact_person, c.email
         FROM fee_invoices i
         JOIN clients c ON c.id = i.client_id
         WHERE i.id = ?`
      )
      .get(Number(info.lastInsertRowid));

    res.status(201).json(created);
  } catch (err) {
    console.error('POST /api/invoices error:', err);
    res.status(500).json({ error: 'Failed to generate fee invoice.' });
  }
});

app.patch('/api/invoices/:id/pay', (req, res) => {
  try {
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isFinite(id)) return res.status(400).json({ error: 'Invalid invoice ID.' });

    const existing = db.prepare('SELECT * FROM fee_invoices WHERE id = ?').get(id) as FeeInvoice | undefined;
    if (!existing) return res.status(404).json({ error: 'Invoice not found.' });

    const mode = (req.body?.payment_mode ?? existing.payment_mode ?? 'NEFT') as PaymentMode;
    if (!ALLOWED_PAYMENT_MODES.includes(mode)) {
      return res.status(400).json({ error: 'Payment mode must be UPI, NEFT, or Cheque.' });
    }

    const status = (req.body?.payment_status ?? 'PAID') as PaymentStatus;
    if (!ALLOWED_PAYMENT_STATUSES.includes(status)) {
      return res.status(400).json({ error: 'Invalid payment status.' });
    }

    let amountPaid = existing.total_amount;
    let paidDate: string | null = REFERENCE_DATE;

    if (status === 'PARTIALLY_PAID') {
      const requested = Number(req.body?.amount_paid);
      if (!Number.isFinite(requested) || requested <= 0 || requested >= existing.total_amount) {
        return res.status(400).json({ error: 'Partial payment amount must be between ₹1 and total invoice amount.' });
      }
      amountPaid = Math.round(requested * 100) / 100;
    } else if (status === 'UNPAID') {
      amountPaid = 0;
      paidDate = null;
    }

    db.prepare(
      `UPDATE fee_invoices
       SET payment_status = ?, amount_paid = ?, payment_mode = ?, paid_date = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`
    ).run(status, amountPaid, status === 'UNPAID' ? null : mode, paidDate, id);

    const updated = db
      .prepare(
        `SELECT i.*, c.client_code, c.client_name, c.entity_type, c.pan_number, c.gstin, c.contact_person, c.email
         FROM fee_invoices i
         JOIN clients c ON c.id = i.client_id
         WHERE i.id = ?`
      )
      .get(id);

    res.json(updated);
  } catch (err) {
    console.error('PATCH /api/invoices/:id/pay error:', err);
    res.status(500).json({ error: 'Failed to update payment status.' });
  }
});

// --- FRONTEND STATIC / VITE MIDDLEWARE ---
async function startServer() {
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LedgerGuard CA server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start LedgerGuard CA server:', err);
  process.exit(1);
});
