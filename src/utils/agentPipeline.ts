import type {
  AccountingDocument,
  Anomaly,
  AnomalySeverity,
  Invoice,
  ReconciliationResult,
  ReconciliationStatus,
  Transaction,
  WorkspaceModule,
} from '../types/accounting';

export type AgentNodeId = 'agent1' | 'agent2' | 'agent3' | 'agent4' | 'agent5';
export type AgentRunStatus = 'idle' | 'running' | 'completed' | 'skipped' | 'error';

export interface PipelineNodeDefinition {
  id: AgentNodeId;
  order: number;
  name: string;
  shortRole: string;
  upstreamIds: AgentNodeId[];
  downstreamIds: AgentNodeId[];
  inputLabel: string;
  outputLabel: string;
  targetModule: WorkspaceModule;
  ctaLabel: string;
}

export const PIPELINE_NODES: PipelineNodeDefinition[] = [
  {
    id: 'agent1',
    order: 1,
    name: 'Agent 1 — Invoice Processing',
    shortRole: 'OCR & Structuration HT / TVA / Timbre',
    upstreamIds: [],
    downstreamIds: ['agent2', 'agent3'],
    inputLabel: 'Pièces PDF, JPG, PNG, TXT',
    outputLabel: 'Factures structurées JSON',
    targetModule: 'documents',
    ctaLabel: 'Importer / Valider',
  },
  {
    id: 'agent2',
    order: 2,
    name: 'Agent 2 — Document Matching',
    shortRole: 'Rapprochement Factures ↔ Banque TND',
    upstreamIds: ['agent1'],
    downstreamIds: ['agent3', 'agent4'],
    inputLabel: 'Factures Agent 1 + Relevés bancaires',
    outputLabel: 'Rapprochements & écarts TND',
    targetModule: 'reconciliation',
    ctaLabel: 'Voir Rapprochements',
  },
  {
    id: 'agent3',
    order: 3,
    name: 'Agent 3 — Financial Anomaly',
    shortRole: 'Contrôle TVA, doublons & écarts',
    upstreamIds: ['agent1', 'agent2'],
    downstreamIds: ['agent4', 'agent5'],
    inputLabel: 'Factures + Écarts Agent 2',
    outputLabel: 'Points de vigilance sourcés',
    targetModule: 'anomalies',
    ctaLabel: 'Voir Anomalies',
  },
  {
    id: 'agent4',
    order: 4,
    name: 'Agent 4 — Accounting RAG',
    shortRole: 'Synthèse croisée FR / Arabe / Derja',
    upstreamIds: ['agent2', 'agent3'],
    downstreamIds: ['agent5'],
    inputLabel: 'Contexte complet + Résultats Agents 2 & 3',
    outputLabel: 'Briefing comptable cité',
    targetModule: 'assistant',
    ctaLabel: 'Ouvrir Assistant',
  },
  {
    id: 'agent5',
    order: 5,
    name: 'Agent 5 — Financial Reporting',
    shortRole: 'Synthèse CFO sur données validées',
    upstreamIds: ['agent3', 'agent4'],
    downstreamIds: [],
    inputLabel: 'Factures validées + Alertes Agent 3',
    outputLabel: 'Note exécutive TND & TVA',
    targetModule: 'reports',
    ctaLabel: 'Voir Rapports',
  },
];

export interface PipelineReadiness {
  documentsCount: number;
  invoicesCount: number;
  pendingValidationCount: number;
  validatedInvoicesCount: number;
  unreconciledTxCount: number;
  reconciliationsCount: number;
  openAnomaliesCount: number;
}

export function computePipelineReadiness(params: {
  documents: AccountingDocument[];
  invoices: Invoice[];
  transactions: Transaction[];
  reconciliations: ReconciliationResult[];
  anomalies: Anomaly[];
}): PipelineReadiness {
  return {
    documentsCount: params.documents.length,
    invoicesCount: params.invoices.length,
    pendingValidationCount: params.invoices.filter(
      (i) => i.validationStatus === 'pending_validation'
    ).length,
    validatedInvoicesCount: params.invoices.filter(
      (i) => i.validationStatus === 'validated'
    ).length,
    unreconciledTxCount: params.transactions.filter((t) => !t.isReconciled).length,
    reconciliationsCount: params.reconciliations.length,
    openAnomaliesCount: params.anomalies.filter((a) => !a.isResolved).length,
  };
}

export function truncateText(value: unknown, maxLength: number): string {
  const clean = String(value ?? '').trim();
  if (clean.length <= maxLength) return clean;
  return `${clean.slice(0, Math.max(0, maxLength - 1))}…`;
}

const VALID_RECON_STATUSES = new Set<ReconciliationStatus>([
  'matched',
  'partially_matched',
  'unmatched',
  'requires_review',
]);

export function sanitizeReconciliationStatus(raw: string): ReconciliationStatus {
  if (VALID_RECON_STATUSES.has(raw as ReconciliationStatus)) {
    return raw as ReconciliationStatus;
  }
  return 'requires_review';
}

const VALID_SEVERITIES = new Set<AnomalySeverity>(['low', 'medium', 'high']);

export function sanitizeAnomalySeverity(raw: string): AnomalySeverity {
  if (VALID_SEVERITIES.has(raw as AnomalySeverity)) {
    return raw as AnomalySeverity;
  }
  return 'medium';
}

export function deduplicateReconciliations(
  incoming: ReconciliationResult[],
  existing: ReconciliationResult[]
): ReconciliationResult[] {
  const seen = new Set(
    existing.map((r) =>
      `${String(r.sourceDocLabel ?? '').trim().toLowerCase()}|${String(
        r.matchingDocLabel ?? ''
      )
        .trim()
        .toLowerCase()}|${r.status}`
    )
  );
  const result: ReconciliationResult[] = [];
  for (const item of incoming) {
    const key = `${String(item.sourceDocLabel ?? '').trim().toLowerCase()}|${String(
      item.matchingDocLabel ?? ''
    )
      .trim()
      .toLowerCase()}|${item.status}`;
    if (!seen.has(key)) {
      seen.add(key);
      result.push(item);
    }
  }
  return result;
}

export function deduplicateAnomalies(
  incoming: Anomaly[],
  existing: Anomaly[]
): Anomaly[] {
  const seen = new Set(
    existing.map((a) =>
      `${String(a.anomalyType ?? '').trim().toLowerCase()}|${String(
        a.referenceLabel ?? ''
      )
        .trim()
        .toLowerCase()}|${a.isResolved ? 'resolved' : 'open'}`
    )
  );
  const result: Anomaly[] = [];
  for (const item of incoming) {
    const key = `${String(item.anomalyType ?? '').trim().toLowerCase()}|${String(
      item.referenceLabel ?? ''
    )
      .trim()
      .toLowerCase()}|open`;
    if (!seen.has(key)) {
      seen.add(key);
      result.push(item);
    }
  }
  return result;
}

export function buildPipelineBriefingQuestion(params: {
  focusInvoiceLabel?: string | null;
  newReconciliationsCount: number;
  newAnomaliesCount: number;
  pendingValidationsCount: number;
}): string {
  const focusClause = params.focusInvoiceLabel
    ? `en particulier sur la pièce ${params.focusInvoiceLabel}, `
    : '';
  return [
    `Synthèse inter-agents : ${focusClause}résume en 3 points sourcés :`,
    `1) les factures impayées ou en attente de validation (${params.pendingValidationsCount} en attente),`,
    `2) l'impact des ${params.newReconciliationsCount} rapprochement(s) analysé(s) par l'Agent 2,`,
    `3) les ${params.newAnomaliesCount} point(s) de vigilance détecté(s) par l'Agent 3 à vérifier par le comptable.`,
  ].join(' ');
}
