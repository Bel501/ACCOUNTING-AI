import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeMonthlyTunisianTaxSummary,
  computeRetentionUntilDate,
  formatMonthLabel,
} from './tunisianTax.ts';
import type { Invoice } from '../types/accounting.ts';

function makeInvoice(overrides: Partial<Invoice>): Invoice {
  return {
    id: 'inv-1',
    organizationId: 'org-1',
    invoiceType: 'sale',
    invoiceNumber: 'FAC-1',
    invoiceDate: '2026-12-04',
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
    ...overrides,
  };
}

test('computeRetentionUntilDate computes +10 years ISO date for Tunisian legal archive', () => {
  assert.equal(computeRetentionUntilDate('2026-12-07T10:00:00Z'), '2036-12-07');
  assert.equal(formatMonthLabel('2026-12'), 'Décembre 2026');
});

test('computeMonthlyTunisianTaxSummary calculates TVA collected, deductible, net TVA, timbre, and RS >= 1000 TND strictly from validated invoices', () => {
  const invoices: Invoice[] = [
    makeInvoice({
      id: 'sale-19',
      invoiceType: 'sale',
      invoiceDate: '2026-12-04',
      subtotalHt: 2000,
      vatRate: 19,
      vatAmount: 380,
      timbreFiscal: 1,
      totalTtc: 2381,
    }),
    makeInvoice({
      id: 'sale-7',
      invoiceType: 'sale',
      invoiceDate: '2026-12-05',
      subtotalHt: 1000,
      vatRate: 7,
      vatAmount: 70,
      timbreFiscal: 1,
      totalTtc: 1071,
    }),
    makeInvoice({
      id: 'purchase-above-1000',
      invoiceType: 'purchase',
      invoiceDate: '2026-12-06',
      subtotalHt: 1000,
      vatRate: 19,
      vatAmount: 190,
      timbreFiscal: 1,
      totalTtc: 1191,
    }),
    makeInvoice({
      id: 'purchase-below-1000',
      invoiceType: 'purchase',
      invoiceDate: '2026-12-06',
      subtotalHt: 200,
      vatRate: 19,
      vatAmount: 38,
      timbreFiscal: 1,
      totalTtc: 239,
    }),
    makeInvoice({
      id: 'unvalidated-ignored',
      invoiceType: 'sale',
      invoiceDate: '2026-12-06',
      subtotalHt: 9999,
      vatRate: 19,
      vatAmount: 1899.81,
      timbreFiscal: 1,
      totalTtc: 11899.81,
      validationStatus: 'pending_validation',
    }),
  ];

  const summary = computeMonthlyTunisianTaxSummary(invoices, {
    rsRatePct: 1,
    rsThresholdTnd: 1000,
  });

  assert.equal(summary.rows.length, 1);
  const dec = summary.rows[0];
  assert.equal(dec.monthKey, '2026-12');
  assert.equal(dec.vatCollected19, 380);
  assert.equal(dec.vatCollected7, 70);
  assert.equal(dec.vatCollectedTotal, 450);
  assert.equal(dec.vatDeductibleTotal, 228);
  assert.equal(dec.netVatTnd, 222);
  assert.equal(dec.totalTimbreFiscal, 4);
  assert.equal(dec.rsEligibleCount, 1);
  assert.equal(dec.rsBaseTtc, 1191);
  assert.equal(dec.rsAmountTnd, 11.91);
  assert.equal(dec.netPayableAfterRsTnd, 1418.09);
});

test('extractInvoiceMonthKey and computeMonthlyTunisianTaxSummary handle Firestore Timestamp createdAt without TypeError', () => {
  const firestoreTimestampCreatedAt = {
    seconds: 1796601600,
    nanoseconds: 0,
    toDate: () => new Date('2026-12-07T00:00:00.000Z'),
  };
  const rawTimestampOnly = {
    seconds: 1793577600,
    nanoseconds: 0,
  };

  const invoices: Invoice[] = [
    makeInvoice({
      id: 'ts-method',
      invoiceDate: null,
      createdAt: firestoreTimestampCreatedAt as unknown as string,
      validationStatus: 'validated',
      subtotalHt: 100,
      vatAmount: 19,
      timbreFiscal: 1,
      totalTtc: 120,
    }),
    makeInvoice({
      id: 'ts-seconds',
      invoiceDate: '',
      createdAt: rawTimestampOnly as unknown as string,
      validationStatus: 'validated',
      subtotalHt: 200,
      vatAmount: 38,
      timbreFiscal: 1,
      totalTtc: 239,
    }),
  ];

  const summary = computeMonthlyTunisianTaxSummary(invoices);
  assert.equal(summary.rows.length, 2);
  assert.equal(summary.totals.salesHt, 300);
});
