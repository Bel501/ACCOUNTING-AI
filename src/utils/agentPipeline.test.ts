import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PIPELINE_NODES,
  buildPipelineBriefingQuestion,
  computePipelineReadiness,
  deduplicateAnomalies,
  deduplicateReconciliations,
  sanitizeAnomalySeverity,
  sanitizeReconciliationStatus,
  truncateText,
} from './agentPipeline';
import { createDemoSeedState } from '../lib/demoSeed';

test('PIPELINE_NODES defines 5 connected agents in order with upstream/downstream links', () => {
  assert.equal(PIPELINE_NODES.length, 5);
  assert.deepEqual(
    PIPELINE_NODES.map((n) => n.id),
    ['agent1', 'agent2', 'agent3', 'agent4', 'agent5']
  );
  assert.ok(PIPELINE_NODES[0].downstreamIds.includes('agent2'));
  assert.ok(PIPELINE_NODES[1].upstreamIds.includes('agent1'));
  assert.ok(PIPELINE_NODES[2].upstreamIds.includes('agent2'));
  assert.ok(PIPELINE_NODES[3].upstreamIds.includes('agent3'));
  assert.ok(PIPELINE_NODES[4].upstreamIds.includes('agent4'));
});

test('computePipelineReadiness counts pending validations, unreconciled tx, and open anomalies accurately', () => {
  const demo = createDemoSeedState('org-test', 'uid-1', 'a@b.tn', 'Cabinet Test');
  const readiness = computePipelineReadiness(demo);
  assert.equal(readiness.documentsCount, demo.documents.length);
  assert.equal(readiness.invoicesCount, demo.invoices.length);
  assert.equal(readiness.pendingValidationCount, 1);
  assert.equal(readiness.validatedInvoicesCount, 4);
  assert.equal(readiness.openAnomaliesCount, 2);
});

test('deduplicateReconciliations and deduplicateAnomalies prevent duplicate cards across runs', () => {
  const existingRec = [
    {
      id: 'rec-1',
      organizationId: 'org-1',
      sourceDocLabel: 'FAC-001',
      matchingDocLabel: 'VIR-001',
      expectedAmount: 100,
      actualAmount: 100,
      differenceAmount: 0,
      confidenceScore: 95,
      explanation: 'OK',
      status: 'matched' as const,
    },
  ];
  const incomingRec = [
    { ...existingRec[0], id: 'rec-2', sourceDocLabel: ' fac-001 ', matchingDocLabel: 'vir-001' },
    {
      ...existingRec[0],
      id: 'rec-3',
      sourceDocLabel: 'FAC-002',
      matchingDocLabel: 'VIR-002',
      status: 'partially_matched' as const,
    },
  ];
  const mergedRec = deduplicateReconciliations(incomingRec, existingRec);
  assert.equal(mergedRec.length, 1);
  assert.equal(mergedRec[0].id, 'rec-3');

  const existingAn = [
    {
      id: 'an-1',
      organizationId: 'org-1',
      anomalyType: 'duplicate_invoice',
      severity: 'high' as const,
      explanation: 'Doublon',
      referenceLabel: 'FAC-001',
      isResolved: false,
    },
  ];
  const incomingAn = [
    { ...existingAn[0], id: 'an-2', referenceLabel: 'fac-001' },
    {
      ...existingAn[0],
      id: 'an-3',
      anomalyType: 'vat_rate_unusual',
      referenceLabel: 'FAC-009',
    },
  ];
  const mergedAn = deduplicateAnomalies(incomingAn, existingAn);
  assert.equal(mergedAn.length, 1);
  assert.equal(mergedAn[0].id, 'an-3');
});

test('sanitizers, truncation, and briefing question builder enforce safe bounds', () => {
  assert.equal(sanitizeReconciliationStatus('matched'), 'matched');
  assert.equal(sanitizeReconciliationStatus('invalid_status'), 'requires_review');
  assert.equal(sanitizeAnomalySeverity('high'), 'high');
  assert.equal(sanitizeAnomalySeverity('critical'), 'medium');
  assert.equal(truncateText('abcdef', 4), 'abc…');
  assert.equal(truncateText(undefined, 10), '');
  const q = buildPipelineBriefingQuestion({
    focusInvoiceLabel: 'STL-2026-0772',
    newReconciliationsCount: 2,
    newAnomaliesCount: 1,
    pendingValidationsCount: 1,
  });
  assert.ok(q.includes('STL-2026-0772'));
  assert.ok(q.includes('Agent 2'));
  assert.ok(q.includes('Agent 3'));
});
