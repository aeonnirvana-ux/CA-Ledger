import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateInvoiceAmounts,
  classifyDueDate,
  formatINR,
  getComplianceCategory,
  getNextClientCode,
  getNextInvoiceNumber,
  isValidGSTIN,
  isValidPAN,
  isValidTAN,
  maskPAN,
  sanitizeFileName,
} from './caRules';

test('Indian PAN, GSTIN, and TAN validation enforces statutory formats', () => {
  assert.equal(isValidPAN('AABCM4512K'), true);
  assert.equal(isValidPAN('aabcm4512k'), true);
  assert.equal(isValidPAN('INVALID123'), false);
  assert.equal(isValidPAN('AABC12345K'), false);

  assert.equal(isValidGSTIN('27AABCM4512K1Z5'), true);
  assert.equal(isValidGSTIN(''), true); // optional
  assert.equal(isValidGSTIN('27INVALID'), false);

  assert.equal(isValidTAN('MUMM45812B'), true);
  assert.equal(isValidTAN(''), true);
  assert.equal(isValidTAN('1234567890'), false);
});

test('maskPAN hides middle characters while preserving structure', () => {
  assert.equal(maskPAN('AABCM4512K'), 'AA••••512K');
});

test('calculateInvoiceAmounts computes exact 18% GST and CGST/SGST split', () => {
  const res = calculateInvoiceAmounts(25000);
  assert.equal(res.professionalFee, 25000);
  assert.equal(res.gst18Percent, 4500);
  assert.equal(res.cgst9Percent, 2250);
  assert.equal(res.sgst9Percent, 2250);
  assert.equal(res.totalAmount, 29500);

  const odd = calculateInvoiceAmounts(12555);
  assert.equal(odd.gst18Percent, 2259.9);
  assert.equal(odd.cgst9Percent + odd.sgst9Percent, odd.gst18Percent);
  assert.equal(odd.totalAmount, 14814.9);
});

test('formatINR formats Indian Rupee numbers with lakh/crore grouping', () => {
  assert.equal(formatINR(125000), '₹1,25,000');
  assert.equal(formatINR(1540000, true), '₹15,40,000.00');
});

test('classifyDueDate classifies overdue, due this week, upcoming, and filed tasks accurately', () => {
  assert.equal(classifyDueDate('2026-12-02', 'IN_PREPARATION', '2026-12-04').urgency, 'OVERDUE');
  assert.equal(classifyDueDate('2026-12-04', 'PARTNER_REVIEW', '2026-12-04').label, 'Due today');
  assert.equal(classifyDueDate('2026-12-11', 'WAITING_FOR_DOCS', '2026-12-04').urgency, 'DUE_THIS_WEEK');
  assert.equal(classifyDueDate('2026-12-20', 'IN_PREPARATION', '2026-12-04').urgency, 'UPCOMING');
  assert.equal(classifyDueDate('2026-11-20', 'FILED', '2026-12-04').urgency, 'FILED');
});

test('getComplianceCategory maps every filing type to its statutory bucket', () => {
  assert.equal(getComplianceCategory('GSTR-1'), 'GST (GSTR-1/3B)');
  assert.equal(getComplianceCategory('ITR-6'), 'Income Tax (ITR)');
  assert.equal(getComplianceCategory('TDS 26Q'), 'TDS Return');
  assert.equal(getComplianceCategory('AOC-4'), 'ROC / MCA Annual');
  assert.equal(getComplianceCategory('Tax Audit 3CD'), 'Tax Audit');
});

test('sequential client code and invoice number generators increment cleanly', () => {
  assert.equal(getNextClientCode(['CL-101', 'CL-112', 'CL-105']), 'CL-113');
  assert.equal(getNextInvoiceNumber(['LG/26-27/1001', 'LG/26-27/1016']), 'LG/26-27/1017');
});

test('sanitizeFileName strips path traversal segments and invalid characters', () => {
  assert.equal(sanitizeFileName('../../etc/passwd'), '._._etc_passwd');
  assert.equal(sanitizeFileName('Form 26AS FY25-26.pdf'), 'Form 26AS FY25-26.pdf');
});
