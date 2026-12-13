import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDashboardKpis,
  computeInvoiceTotals,
  detectAccountingAnomalies,
  formatTND,
  reconcileInvoiceAndTransaction,
  roundMillimes,
  validateInvoiceIntegrity,
} from './accounting';
import type { Anomaly, Invoice, Transaction } from '../types/accounting';

test('roundMillimes and formatTND preserve 3 decimal places for Tunisian Dinars', () => {
  assert.equal(roundMillimes(125.4567), 125.457);
  assert.equal(roundMillimes(1.0004), 1);
  const formatted = formatTND(1488.5);
  assert.ok(formatted.includes('500'));
  assert.ok(formatted.endsWith('TND'));
});

test('computeInvoiceTotals calculates HT, TVA (19%), Timbre Fiscal (1.000 TND), and TTC accurately', () => {
  const totals = computeInvoiceTotals(
    [
      { description: 'Audit mensuel', quantity: 2, unitPriceHt: 500, vatRate: 19, totalHt: 1000 },
      { description: 'Frais dossier', quantity: 1, unitPriceHt: 250, vatRate: 19, totalHt: 250 },
    ],
    1.0
  );
  assert.equal(totals.subtotalHt, 1250);
  assert.equal(totals.vatAmount, 237.5);
  assert.equal(totals.timbreFiscal, 1);
  assert.equal(totals.totalTtc, 1488.5);
});

test('validateInvoiceIntegrity flags missing fields, arithmetic mismatch, and duplicate invoice numbers', () => {
  const existing: Invoice[] = [
    {
      id: 'inv-1',
      organizationId: 'org-1',
      invoiceType: 'purchase',
      invoiceNumber: 'TT-2026-0841',
      supplierName: 'Tunisie Telecom',
      supplierTaxId: '0001234/B/A/M/000',
      invoiceDate: '2026-10-12',
      currency: 'TND',
      subtotalHt: 420,
      vatRate: 19,
      vatAmount: 79.8,
      timbreFiscal: 1,
      totalTtc: 500.8,
      paymentStatus: 'paid',
      validationStatus: 'validated',
      missingFields: [],
      isPossibleDuplicate: false,
      lineItems: [],
    },
  ];

  const check = validateInvoiceIntegrity(
    {
      id: 'inv-2',
      invoiceType: 'purchase',
      invoiceNumber: 'TT-2026-0841',
      supplierName: 'Tunisie Telecom',
      supplierTaxId: '',
      invoiceDate: '2026-10-15',
      subtotalHt: 100,
      vatRate: 19,
      vatAmount: 19,
      timbreFiscal: 1,
      totalTtc: 150,
      aiConfidence: 95,
    },
    existing
  );

  assert.equal(check.isPossibleDuplicate, true);
  assert.ok(check.missingFields.includes('supplierTaxId'));
  assert.ok(check.missingFields.includes('arithmetic_mismatch_ht_tva_ttc'));
  assert.ok(check.adjustedConfidence < 95);
});

test('computeDashboardKpis strictly ignores unvalidated invoices in financial totals', () => {
  const invoices: Invoice[] = [
    {
      id: '1',
      organizationId: 'org-1',
      invoiceType: 'purchase',
      invoiceNumber: 'A1',
      invoiceDate: '2026-11-05',
      currency: 'TND',
      subtotalHt: 1000,
      vatRate: 19,
      vatAmount: 190,
      timbreFiscal: 1,
      totalTtc: 1191,
      paymentStatus: 'unpaid',
      validationStatus: 'validated',
      missingFields: [],
      isPossibleDuplicate: false,
      lineItems: [],
    },
    {
      id: '2',
      organizationId: 'org-1',
      invoiceType: 'sale',
      invoiceNumber: 'V1',
      invoiceDate: '2026-11-10',
      currency: 'TND',
      subtotalHt: 2000,
      vatRate: 19,
      vatAmount: 380,
      timbreFiscal: 1,
      totalTtc: 2381,
      paymentStatus: 'paid',
      validationStatus: 'validated',
      missingFields: [],
      isPossibleDuplicate: false,
      lineItems: [],
    },
    {
      id: '3',
      organizationId: 'org-1',
      invoiceType: 'purchase',
      invoiceNumber: 'PENDING-999',
      invoiceDate: '2026-11-12',
      currency: 'TND',
      subtotalHt: 9999,
      vatRate: 19,
      vatAmount: 1899.81,
      timbreFiscal: 1,
      totalTtc: 11899.81,
      paymentStatus: 'unpaid',
      validationStatus: 'pending_validation',
      missingFields: ['supplierTaxId'],
      isPossibleDuplicate: false,
      lineItems: [],
    },
  ];

  const anomalies: Anomaly[] = [
    {
      id: 'an-1',
      organizationId: 'org-1',
      anomalyType: 'missing_tax_id',
      severity: 'medium',
      explanation: 'Missing tax id',
      isResolved: false,
    },
  ];

  const kpis = computeDashboardKpis(invoices, anomalies);
  assert.equal(kpis.totalInvoicesProcessed, 3);
  assert.equal(kpis.totalPurchasesTnd, 1191);
  assert.equal(kpis.totalSalesTnd, 2381);
  assert.equal(kpis.unpaidInvoicesCount, 1);
  assert.equal(kpis.unpaidInvoicesTnd, 1191);
  assert.equal(kpis.pendingValidationsCount, 1);
  assert.equal(kpis.openAnomaliesCount, 1);
  assert.equal(kpis.monthlyOverview.length, 1);
  assert.equal(kpis.monthlyOverview[0].month, 'Nov');
});

test('reconcileInvoiceAndTransaction detects exact match and partial payments', () => {
  const inv: Invoice = {
    id: 'inv-1',
    organizationId: 'org-1',
    invoiceType: 'purchase',
    invoiceNumber: 'STEG-4419',
    currency: 'TND',
    subtotalHt: 1000,
    vatRate: 19,
    vatAmount: 190,
    timbreFiscal: 1,
    totalTtc: 1191,
    paymentStatus: 'unpaid',
    validationStatus: 'validated',
    missingFields: [],
    isPossibleDuplicate: false,
    lineItems: [],
  };
  const exactTx: Transaction = {
    id: 'tx-1',
    organizationId: 'org-1',
    reference: 'VIR-STEG-4419',
    description: 'Paiement facture STEG-4419',
    amount: 1191,
    currency: 'TND',
    direction: 'debit',
    transactionDate: '2026-11-20',
    isReconciled: false,
  };
  const partialTx: Transaction = { ...exactTx, amount: 700, reference: 'ACOMPTE' };

  assert.equal(reconcileInvoiceAndTransaction(inv, exactTx).status, 'matched');
  const partial = reconcileInvoiceAndTransaction(inv, partialTx);
  assert.equal(partial.status, 'partially_matched');
  assert.equal(partial.differenceAmount, 491);
});

test('detectAccountingAnomalies identifies unusual VAT rates and duplicates without labeling fraud', () => {
  const findings = detectAccountingAnomalies([
    {
      id: 'inv-a',
      organizationId: 'org-1',
      invoiceType: 'purchase',
      invoiceNumber: 'DUP-1',
      supplierTaxId: '',
      currency: 'TND',
      subtotalHt: 100,
      vatRate: 25,
      vatAmount: 25,
      timbreFiscal: 1,
      totalTtc: 126,
      paymentStatus: 'unpaid',
      validationStatus: 'pending_validation',
      missingFields: [],
      isPossibleDuplicate: false,
      lineItems: [],
    },
    {
      id: 'inv-b',
      organizationId: 'org-1',
      invoiceType: 'purchase',
      invoiceNumber: 'DUP-1',
      supplierTaxId: '123/A/M/000',
      currency: 'TND',
      subtotalHt: 100,
      vatRate: 19,
      vatAmount: 19,
      timbreFiscal: 1,
      totalTtc: 120,
      paymentStatus: 'unpaid',
      validationStatus: 'pending_validation',
      missingFields: [],
      isPossibleDuplicate: false,
      lineItems: [],
    },
  ]);

  assert.ok(findings.some((f) => f.anomalyType === 'missing_tax_id'));
  assert.ok(findings.some((f) => f.anomalyType === 'unusual_vat_rate'));
  assert.ok(findings.some((f) => f.anomalyType === 'possible_duplicate_invoice'));
  assert.equal(
    findings.some((f) => f.explanation.toLowerCase().includes('fraude')),
    false
  );
});
