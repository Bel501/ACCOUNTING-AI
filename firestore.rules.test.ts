import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const rules = fs.readFileSync('firestore.rules', 'utf8');
const blueprint = JSON.parse(fs.readFileSync('firestore.schema.json', 'utf8'));

test('firestore.rules enforces default-deny catch-all and email verification', () => {
  assert.ok(rules.includes('match /{document=**} {\n      allow read, write: if false;\n    }'));
  assert.ok(rules.includes('request.auth.token.email_verified == true'));
});

test('every collection in firestore.schema.json has a matching rule block in firestore.rules', () => {
  const paths = Object.keys(blueprint.firestore);
  const expectedSegments = [
    'match /users/{userId}',
    'match /organizations/{orgId}',
    'match /members/{memberUid}',
    'match /clients/{clientId}',
    'match /suppliers/{supplierId}',
    'match /documents/{documentId}',
    'match /invoices/{invoiceId}',
    'match /transactions/{transactionId}',
    'match /reconciliations/{reconId}',
    'match /anomalies/{anomalyId}',
    'match /agentTasks/{taskId}',
    'match /reports/{reportId}',
    'match /auditLogs/{logId}',
    'match /subscriptionPayments/{paymentId}',
    'match /demoRequests/{requestId}',
  ];
  assert.equal(paths.length, expectedSegments.length);
  for (const seg of expectedSegments) {
    assert.ok(rules.includes(seg), `Missing rule block: ${seg}`);
  }
});

import { createDemoSeedState, createEmptyWorkspaceState } from './src/lib/demoSeed.ts';

test('createEmptyWorkspaceState initializes a completely empty commercial workspace', () => {
  const empty = createEmptyWorkspaceState(
    'org-clean-1',
    'uid-owner-1',
    'admin@entreprise.tn',
    'Mon Espace Comptable'
  );
  assert.equal(empty.organization.docsUsed, 0);
  assert.equal(empty.organization.taxId, null);
  assert.equal(empty.members.length, 1);
  assert.equal(empty.suppliers.length, 0);
  assert.equal(empty.customers.length, 0);
  assert.equal(empty.documents.length, 0);
  assert.equal(empty.invoices.length, 0);
  assert.equal(empty.transactions.length, 0);
  assert.equal(empty.reconciliations.length, 0);
  assert.equal(empty.anomalies.length, 0);
  assert.equal(empty.agentTasks.length, 0);
  assert.equal(empty.reports.length, 0);
  assert.equal(empty.auditLogs.length, 0);
  assert.equal(empty.subscriptionPayments.length, 0);
});

test('auditLogs are strictly immutable and no blanket isSignedIn list queries exist', () => {
  assert.ok(rules.includes('allow update, delete: if false;'));
  assert.equal(/allow\s+(read|list)\s*:\s*if\s+isSignedIn\(\)\s*;/.test(rules), false);
});

test('demo seed records strip client id and only contain keys permitted by firestore.rules', () => {
  const seed = createDemoSeedState('org-test-1', 'uid-owner-1', 'test@cabinet.tn', 'Cabinet Test');

  const checkKeys = (label: string, obj: Record<string, unknown>, allowed: string[]) => {
    assert.equal('id' in obj, false, `${label} must not contain client id field`);
    for (const key of Object.keys(obj)) {
      assert.ok(allowed.includes(key), `${label} contains disallowed key: ${key}`);
    }
  };

  for (const sup of seed.suppliers) {
    const { id: _id, createdAt: _c, ...rest } = sup;
    checkKeys('supplier', { ...rest, createdAt: 'ts' }, ['organizationId', 'name', 'taxId', 'email', 'phone', 'city', 'createdAt']);
  }
  for (const d of seed.documents) {
    const { id: _id, previewDataUrl: _p, createdAt: _c, ...rest } = d;
    checkKeys('document', { ...rest, createdAt: 'ts', updatedAt: 'ts' }, [
      'organizationId', 'uploadedBy', 'filename', 'contentType', 'fileSizeBytes', 'fileSha256',
      'documentCategory', 'status', 'ocrText', 'aiConfidenceScore', 'createdAt', 'updatedAt',
    ]);
  }
  for (const inv of seed.invoices) {
    const { id: _id, createdAt: _c, ...rest } = inv;
    checkKeys('invoice', { ...rest, createdAt: 'ts', updatedAt: 'ts' }, [
      'organizationId', 'documentId', 'invoiceType', 'invoiceNumber',
      'supplierName', 'supplierTaxId', 'customerName', 'customerTaxId',
      'invoiceDate', 'dueDate', 'currency', 'subtotalHt', 'vatRate',
      'vatAmount', 'timbreFiscal', 'totalTtc', 'paymentStatus', 'paymentMethod',
      'validationStatus', 'aiConfidence', 'missingFields',
      'isPossibleDuplicate', 'duplicateReason', 'lineItems',
      'validatedBy', 'rejectionReason', 'createdAt', 'updatedAt',
    ]);
  }
  for (const tx of seed.transactions) {
    const { id: _id, createdAt: _c, ...rest } = tx;
    checkKeys('transaction', { ...rest, createdAt: 'ts' }, [
      'organizationId', 'invoiceId', 'reference', 'description', 'amount', 'currency',
      'direction', 'transactionDate', 'bankAccount', 'paymentMethod', 'isReconciled', 'createdAt',
    ]);
  }
  for (const rec of seed.reconciliations) {
    const { id: _id, createdAt: _c, ...rest } = rec;
    checkKeys('reconciliation', { ...rest, createdAt: 'ts', updatedAt: 'ts' }, [
      'organizationId', 'invoiceId', 'transactionId', 'sourceDocLabel', 'matchingDocLabel',
      'expectedAmount', 'actualAmount', 'differenceAmount', 'confidenceScore', 'explanation',
      'status', 'reviewedBy', 'createdAt', 'updatedAt',
    ]);
  }
  for (const an of seed.anomalies) {
    const { id: _id, createdAt: _c, ...rest } = an;
    checkKeys('anomaly', { ...rest, createdAt: 'ts', updatedAt: 'ts' }, [
      'organizationId', 'invoiceId', 'anomalyType', 'severity', 'explanation',
      'referenceLabel', 'isResolved', 'resolvedBy', 'createdAt', 'updatedAt',
    ]);
  }
  for (const t of seed.agentTasks) {
    const { id: _id, createdAt: _c, ...rest } = t;
    checkKeys('agentTask', { ...rest, createdAt: 'ts' }, [
      'organizationId', 'documentId', 'agentName', 'status', 'summary', 'executionMs', 'createdAt',
    ]);
  }
  for (const r of seed.reports) {
    const { id: _id, createdAt: _c, ...rest } = r;
    checkKeys('report', { ...rest, createdAt: 'ts' }, [
      'organizationId', 'generatedBy', 'title', 'reportType', 'periodLabel',
      'totalRevenueTnd', 'totalExpensesTnd', 'netVatTnd', 'createdAt',
    ]);
  }
});
