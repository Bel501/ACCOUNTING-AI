import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildDeterministicAnomalies,
  buildDeterministicCfoSummary,
  buildDeterministicRagAnswer,
  buildDeterministicReconciliation,
  normalizeConfidenceScore,
  shouldUseDeterministicFallback,
} from './aiAgents.ts';

test('normalizeConfidenceScore scales 0..1 values to percentage and clamps bounds', () => {
  assert.equal(normalizeConfidenceScore(1), 100);
  assert.equal(normalizeConfidenceScore(0.925), 92.5);
  assert.equal(normalizeConfidenceScore(88), 88);
  assert.equal(normalizeConfidenceScore(140), 100);
  assert.equal(normalizeConfidenceScore(-5), 0);
  assert.equal(normalizeConfidenceScore(undefined, 70), 70);
});

test('shouldUseDeterministicFallback activates on 503/504/429 burst but never on auth or daily quota', () => {
  assert.equal(
    shouldUseDeterministicFallback(new Error('503 Service Unavailable high demand')),
    true
  );
  assert.equal(
    shouldUseDeterministicFallback(new Error('504 DEADLINE_EXCEEDED')),
    true
  );
  assert.equal(
    shouldUseDeterministicFallback(new Error('This operation was aborted')),
    true
  );
  assert.equal(
    shouldUseDeterministicFallback(new Error('429 RESOURCE_EXHAUSTED')),
    true
  );

  assert.equal(
    shouldUseDeterministicFallback(new Error('GEMINI_API_KEY is not configured')),
    false
  );
  assert.equal(
    shouldUseDeterministicFallback(new Error('403 PERMISSION_DENIED API_KEY_INVALID')),
    false
  );
  assert.equal(
    shouldUseDeterministicFallback(
      new Error('429 RESOURCE_EXHAUSTED free_tier_requests PerDay limit reached')
    ),
    false
  );
});

test('buildDeterministicReconciliation matches invoice and bank transaction by reference and amount', () => {
  const invoices = [
    {
      id: 'inv-1',
      invoiceType: 'purchase',
      invoiceNumber: 'FAC-2026-011',
      supplierName: 'Ste Tunisienne Telecom',
      totalTtc: 1191.0,
      invoiceDate: '2026-03-10',
    },
    {
      id: 'inv-2',
      invoiceType: 'sale',
      invoiceNumber: 'VTE-2026-004',
      customerName: 'Alpha Services SARL',
      totalTtc: 2381.0,
      invoiceDate: '2026-03-14',
    },
  ];

  const transactions = [
    {
      id: 'tx-1',
      reference: 'VIR FAC-2026-011',
      description: 'Virement Ste Tunisienne Telecom',
      amount: 1191.0,
      direction: 'debit',
      transactionDate: '2026-03-12',
    },
    {
      id: 'tx-2',
      reference: 'ENC-9988',
      description: 'Virement Alpha Services',
      amount: 2000.0,
      direction: 'credit',
      transactionDate: '2026-03-20',
    },
  ];

  const matches = buildDeterministicReconciliation(invoices, transactions, 'inv-1');
  assert.equal(matches.length, 2);
  assert.equal(matches[0].invoiceId, 'inv-1');
  assert.equal(matches[0].transactionId, 'tx-1');
  assert.equal(matches[0].status, 'matched');
  assert.equal(matches[0].differenceAmount, 0);
  assert.ok(matches[0].confidenceScore >= 90);

  assert.equal(matches[1].invoiceId, 'inv-2');
  assert.equal(matches[1].transactionId, 'tx-2');
  assert.equal(matches[1].status, 'partially_matched');
  assert.equal(matches[1].differenceAmount, 381);
});

test('buildDeterministicAnomalies flags Tunisian accounting issues and reconciliation gaps without fraud labels', () => {
  const invoices = [
    {
      id: 'inv-a',
      invoiceType: 'purchase',
      invoiceNumber: 'FA-100',
      supplierName: 'Fournisseur Sans MF',
      supplierTaxId: '',
      subtotalHt: 100,
      vatRate: 25,
      vatAmount: 25,
      timbreFiscal: 1,
      totalTtc: 140,
    },
  ];
  const reconciliations = [
    {
      invoiceId: 'inv-a',
      sourceDocLabel: 'FA-100',
      matchingDocLabel: 'VIR-99',
      differenceAmount: 40,
      status: 'unmatched',
    },
  ];

  const anomalies = buildDeterministicAnomalies(invoices, reconciliations, 'inv-a');
  const types = new Set(anomalies.map((a) => a.anomalyType));
  assert.ok(types.has('missing_tax_id'));
  assert.ok(types.has('unusual_vat_rate'));
  assert.ok(types.has('arithmetic_discrepancy'));
  assert.ok(types.has('reconciliation_discrepancy'));
  for (const a of anomalies) {
    assert.equal(a.explanation.toLowerCase().includes('fraude'), false);
  }
});

test('buildDeterministicCfoSummary and buildDeterministicRagAnswer compute factual TND figures', () => {
  const validatedInvoices = [
    {
      id: 'inv-s1',
      invoiceType: 'sale',
      invoiceNumber: 'FV-01',
      customerName: 'Client Beta',
      invoiceDate: '2026-03-05',
      subtotalHt: 1000,
      vatRate: 19,
      vatAmount: 190,
      timbreFiscal: 1,
      totalTtc: 1191,
      paymentStatus: 'unpaid',
      validationStatus: 'validated',
    },
    {
      id: 'inv-p1',
      invoiceType: 'purchase',
      invoiceNumber: 'FA-01',
      supplierName: 'Fournisseur Gamma',
      invoiceDate: '2026-03-08',
      subtotalHt: 500,
      vatRate: 19,
      vatAmount: 95,
      timbreFiscal: 1,
      totalTtc: 596,
      paymentStatus: 'paid',
      validationStatus: 'validated',
    },
  ];

  const cfo = buildDeterministicCfoSummary(validatedInvoices, 'Mars 2026', {
    openAnomaliesCount: 1,
  });
  assert.match(cfo, /Mars 2026/);
  assert.match(cfo, /95,000 TND|95\.000 TND/);
  assert.match(cfo, /190,000 TND|190\.000 TND/);
  assert.match(cfo, /1 anomalie/);

  const rag = buildDeterministicRagAnswer({
    question: 'Aatini les factures eli mazelt ma tkhalsouch ?',
    organizationContext: {
      organizationName: 'Cabinet Carthage',
      invoices: validatedInvoices,
      anomalies: [],
      reconciliations: [],
    },
  });
  assert.match(rag.answer, /FV-01/);
  assert.match(rag.answer, /Client Beta/);
  assert.ok(rag.citations.length >= 1);
  assert.equal(rag.citations[0].reference, 'FV-01');
});
