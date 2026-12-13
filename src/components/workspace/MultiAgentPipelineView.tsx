import { useMemo, useRef, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  FileSearch,
  FileUp,
  GitBranch,
  GitCompare,
  Loader2,
  PieChart,
  Play,
  Power,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  XCircle,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  runAnomalyDetectionWithAI,
  runPipelineSynthesisWithAI,
  runReconciliationWithAI,
} from '../../lib/aiClient';
import { roundMillimes } from '../../utils/accounting';
import {
  buildPipelineBriefingQuestion,
  computePipelineReadiness,
  deduplicateAnomalies,
  deduplicateReconciliations,
  sanitizeAnomalySeverity,
  sanitizeReconciliationStatus,
  truncateText,
  type AgentNodeId,
  type AgentRunStatus,
} from '../../utils/agentPipeline';
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  NODE_HEIGHT,
  NODE_WIDTH,
  WORKFLOW_EDGES,
  WORKFLOW_NODES,
  clampNodePosition,
  computeBezierEdgePath,
  createInitialNodePositions,
  getEdgeVisualState,
  type WorkflowNodeId,
  type WorkflowNodePosition,
} from '../../utils/n8nWorkflow';
import type {
  AccountingDocument,
  AgentTask,
  Anomaly,
  Invoice,
  Party,
  ReconciliationResult,
  Transaction,
  WorkspaceModule,
} from '../../types/accounting';

interface MultiAgentPipelineViewProps {
  orgId: string;
  orgName: string;
  canEdit: boolean;
  documents: AccountingDocument[];
  invoices: Invoice[];
  suppliers: Party[];
  customers: Party[];
  transactions: Transaction[];
  reconciliations: ReconciliationResult[];
  anomalies: Anomaly[];
  agentTasks: AgentTask[];
  onNavigate: (module: WorkspaceModule) => void;
  onAddReconciliations: (
    items: ReconciliationResult[],
    executionMs?: number,
    summaryOverride?: string
  ) => Promise<void>;
  onAddAnomalies: (
    items: Anomaly[],
    executionMs?: number,
    summaryOverride?: string
  ) => Promise<void>;
  onAddAgentTask: (task: AgentTask) => Promise<void>;
}

interface NodeRunState {
  status: AgentRunStatus;
  detail: string;
  executionMs?: number;
}

interface HandoffLogEntry {
  id: string;
  fromAgent: string;
  toAgent: string;
  payloadSummary: string;
  executionMs?: number;
}

const INITIAL_NODE_STATE: Record<WorkflowNodeId, NodeRunState> = {
  trigger: { status: 'idle', detail: 'Prêt à recevoir vos factures' },
  agent1: { status: 'idle', detail: 'Extraction OCR & champs TND' },
  agent2: { status: 'idle', detail: 'En attente des factures d’Agent 1' },
  agent3: { status: 'idle', detail: 'En attente des écarts d’Agent 2' },
  agent4: { status: 'idle', detail: 'En attente du contexte croisé' },
  agent5: { status: 'idle', detail: 'En attente des données validées' },
};

const NODE_ICONS: Record<WorkflowNodeId, typeof FileUp> = {
  trigger: FileUp,
  agent1: FileSearch,
  agent2: GitCompare,
  agent3: ShieldAlert,
  agent4: Bot,
  agent5: PieChart,
};

const ACCENT_CLASSES: Record<
  'sky' | 'blue' | 'violet' | 'amber' | 'cyan' | 'emerald',
  string
> = {
  sky: 'text-sky-400',
  blue: 'text-blue-400',
  violet: 'text-violet-400',
  amber: 'text-amber-400',
  cyan: 'text-cyan-400',
  emerald: 'text-emerald-400',
};

export default function MultiAgentPipelineView({
  orgId,
  orgName,
  canEdit,
  documents,
  invoices,
  suppliers,
  customers,
  transactions,
  reconciliations,
  anomalies,
  agentTasks,
  onNavigate,
  onAddReconciliations,
  onAddAnomalies,
  onAddAgentTask,
}: MultiAgentPipelineViewProps) {
  const [focusInvoiceId, setFocusInvoiceId] = useState<string>('all');
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [zoom, setZoom] = useState<number>(0.78);
  const [selectedNodeId, setSelectedNodeId] = useState<WorkflowNodeId>('agent1');
  const [nodePositions, setNodePositions] = useState<
    Record<WorkflowNodeId, WorkflowNodePosition>
  >(() => createInitialNodePositions());
  const [disabledNodes, setDisabledNodes] = useState<Record<AgentNodeId, boolean>>({
    agent1: false,
    agent2: false,
    agent3: false,
    agent4: false,
    agent5: false,
  });

  const [nodeStates, setNodeStates] =
    useState<Record<WorkflowNodeId, NodeRunState>>(INITIAL_NODE_STATE);
  const [handoffLogs, setHandoffLogs] = useState<HandoffLogEntry[]>([]);
  const [ragBriefing, setRagBriefing] = useState<{
    answer: string;
    citations: Array<{ sourceLabel: string; reference: string; excerpt: string }>;
  } | null>(null);
  const [cfoNarrative, setCfoNarrative] = useState<string | null>(null);

  const dragRef = useRef<{
    nodeId: WorkflowNodeId;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const readiness = useMemo(
    () =>
      computePipelineReadiness({
        documents,
        invoices,
        transactions,
        reconciliations,
        anomalies,
      }),
    [documents, invoices, transactions, reconciliations, anomalies]
  );

  function getMetricBadge(nodeId: WorkflowNodeId): string {
    switch (nodeId) {
      case 'trigger':
        return `${readiness.documentsCount} pièce(s) importée(s)`;
      case 'agent1':
        return `${readiness.invoicesCount} fact. · ${readiness.pendingValidationCount} à valider`;
      case 'agent2':
        return `${readiness.reconciliationsCount} rappr. · ${readiness.unreconciledTxCount} tx libres`;
      case 'agent3':
        return `${readiness.openAnomaliesCount} alerte(s) ouverte(s)`;
      case 'agent4':
        return `${readiness.invoicesCount} fact. indexée(s)`;
      case 'agent5':
        return `${readiness.validatedInvoicesCount} fact. validée(s)`;
    }
  }

  function updateNode(nodeId: WorkflowNodeId, next: NodeRunState) {
    setNodeStates((prev) => ({ ...prev, [nodeId]: next }));
  }

  function toggleNodeEnabled(nodeId: AgentNodeId) {
    if (running || nodeId === 'agent1') return;
    setDisabledNodes((prev) => {
      const nextDisabled = !prev[nodeId];
      updateNode(nodeId, {
        status: nextDisabled ? 'skipped' : 'idle',
        detail: nextDisabled
          ? 'Nœud désactivé (contourné dans le workflow)'
          : INITIAL_NODE_STATE[nodeId].detail,
      });
      return { ...prev, [nodeId]: nextDisabled };
    });
  }

  function handleNodePointerDown(
    e: React.PointerEvent<HTMLDivElement>,
    nodeId: WorkflowNodeId
  ) {
    if ((e.target as HTMLElement).closest('button')) {
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    setSelectedNodeId(nodeId);
    dragRef.current = {
      nodeId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: nodePositions[nodeId].x,
      origY: nodePositions[nodeId].y,
    };
  }

  function handleNodePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = (e.clientX - drag.startClientX) / zoom;
    const dy = (e.clientY - drag.startClientY) / zoom;
    const clamped = clampNodePosition(drag.origX + dx, drag.origY + dy);
    setNodePositions((prev) => ({
      ...prev,
      [drag.nodeId]: clamped,
    }));
  }

  function handleNodePointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (dragRef.current) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore if pointer already released
      }
      dragRef.current = null;
    }
  }

  async function runConnectedPipeline() {
    if (!canEdit || running || invoices.length === 0) return;
    setRunning(true);
    setError(null);
    setHandoffLogs([]);
    setRagBriefing(null);
    setCfoNarrative(null);

    const selectedInvoice =
      focusInvoiceId !== 'all'
        ? invoices.find((i) => i.id === focusInvoiceId) || null
        : null;
    const targetInvoices = (selectedInvoice ? [selectedInvoice] : invoices).map(
      ({ lineItems: _li, ...rest }) => ({ ...rest, lineItems: [] })
    );
    const focusLabel = selectedInvoice
      ? selectedInvoice.invoiceNumber || selectedInvoice.id
      : null;

    setNodeStates({
      trigger: { status: 'completed', detail: `${documents.length} fichier(s) source prêt(s)`, executionMs: 5 },
      agent1: { status: 'running', detail: 'Préparation du contexte factures...' },
      agent2: disabledNodes.agent2
        ? { status: 'skipped', detail: 'Contourné par l’utilisateur' }
        : { status: 'idle', detail: 'En attente du flux Agent 1' },
      agent3: disabledNodes.agent3
        ? { status: 'skipped', detail: 'Contourné par l’utilisateur' }
        : { status: 'idle', detail: 'En attente du flux amont' },
      agent4: disabledNodes.agent4
        ? { status: 'skipped', detail: 'Contourné par l’utilisateur' }
        : { status: 'idle', detail: 'En attente des Agents 2 & 3' },
      agent5: disabledNodes.agent5
        ? { status: 'skipped', detail: 'Contourné par l’utilisateur' }
        : { status: 'idle', detail: 'En attente d’Agent 3 & Agent 4' },
    });

    try {
      // STEP 1 — Agent 1 context handoff
      const step1Summary = selectedInvoice
        ? `Pièce ${focusLabel} (${selectedInvoice.totalTtc.toFixed(3)} TND) transmise`
        : `${targetInvoices.length} facture(s) et ${documents.length} document(s) transmis`;
      updateNode('agent1', {
        status: 'completed',
        detail: step1Summary,
        executionMs: 12,
      });
      setHandoffLogs((prev) => [
        ...prev,
        {
          id: `ho-1-${Date.now()}`,
          fromAgent: 'Agent 1 (Factures)',
          toAgent: disabledNodes.agent2 ? 'Agent 3 (Anomalies)' : 'Agent 2 (Rapprochement)',
          payloadSummary: step1Summary,
        },
      ]);

      // STEP 2 — Agent 2: Document Matching (if enabled)
      let rawReconsCount = 0;
      let allReconsForHandoff = [...reconciliations];

      if (!disabledNodes.agent2) {
        updateNode('agent2', {
          status: 'running',
          detail: 'Analyse croisée factures ↔ transactions TND...',
        });
        const reconRes = await runReconciliationWithAI(
          targetInvoices,
          transactions,
          selectedInvoice?.id ?? null
        );
        const rawRecons: ReconciliationResult[] = reconRes.matches.map((m, idx) => ({
          id: `rec-pipe-${Date.now().toString(36)}-${idx}`,
          organizationId: orgId,
          invoiceId: m.invoiceId || selectedInvoice?.id || null,
          transactionId: m.transactionId || null,
          sourceDocLabel: truncateText(m.sourceDocLabel || 'Facture', 190),
          matchingDocLabel: truncateText(m.matchingDocLabel || 'Transaction bancaire', 190),
          expectedAmount: roundMillimes(Number(m.expectedAmount) || 0),
          actualAmount: roundMillimes(Number(m.actualAmount) || 0),
          differenceAmount: roundMillimes(Number(m.differenceAmount) || 0),
          confidenceScore: Math.min(100, Math.max(0, Number(m.confidenceScore) || 50)),
          status: sanitizeReconciliationStatus(m.status),
          explanation: truncateText(m.explanation || 'Rapprochement généré par workflow.', 950),
          createdAt: new Date().toISOString(),
        }));
        rawReconsCount = rawRecons.length;
        const uniqueRecons = deduplicateReconciliations(rawRecons, reconciliations);
        if (uniqueRecons.length > 0) {
          await onAddReconciliations(
            uniqueRecons,
            reconRes.executionMs,
            truncateText(
              `Workflow [Agent 1 → Agent 2] : ${uniqueRecons.length} nouveau(x) rapprochement(s) généré(s).`,
              560
            )
          );
        } else {
          await onAddAgentTask({
            id: `task-p2-${Date.now().toString(36)}`,
            organizationId: orgId,
            documentId: selectedInvoice?.documentId ?? null,
            agentName: 'Agent 2 (Workflow)',
            status: 'completed',
            summary: truncateText(
              `Workflow [Agent 1 → Agent 2] : ${rawRecons.length} correspondance(s) vérifiée(s), aucun doublon ajouté.`,
              560
            ),
            executionMs: reconRes.executionMs,
            createdAt: new Date().toISOString(),
          });
        }
        allReconsForHandoff = [...uniqueRecons, ...reconciliations];
        updateNode('agent2', {
          status: 'completed',
          detail: `${rawRecons.length} analyse(s) · ${uniqueRecons.length} nouveau(x)`,
          executionMs: reconRes.executionMs,
        });
        setHandoffLogs((prev) => [
          ...prev,
          {
            id: `ho-2-${Date.now()}`,
            fromAgent: 'Agent 2 (Rapprochement)',
            toAgent: disabledNodes.agent3 ? 'Agent 4 (RAG)' : 'Agent 3 (Anomalies)',
            payloadSummary: `${rawRecons.length} résultat(s) transmis`,
            executionMs: reconRes.executionMs,
          },
        ]);
      }

      // STEP 3 — Agent 3: Anomaly Detection (if enabled)
      const allReconsCompact = allReconsForHandoff.slice(0, 12).map((r) => ({
        ...r,
        explanation: truncateText(r.explanation, 160),
      }));
      let rawAnomaliesCount = 0;
      let allAnomaliesForHandoff = [...anomalies];

      if (!disabledNodes.agent3) {
        updateNode('agent3', {
          status: 'running',
          detail: 'Audit des factures & écarts transmis...',
        });
        const anomalyRes = await runAnomalyDetectionWithAI(
          targetInvoices,
          transactions,
          allReconsCompact,
          selectedInvoice?.id ?? null
        );
        const rawAnomalies: Anomaly[] = anomalyRes.anomalies.map((a, idx) => ({
          id: `an-pipe-${Date.now().toString(36)}-${idx}`,
          organizationId: orgId,
          invoiceId: a.invoiceId || selectedInvoice?.id || null,
          anomalyType: truncateText(a.anomalyType || 'data_inconsistency', 95),
          severity: sanitizeAnomalySeverity(a.severity),
          referenceLabel: a.referenceLabel ? truncateText(a.referenceLabel, 190) : null,
          explanation: truncateText(
            a.explanation || 'Point de vigilance détecté par le workflow.',
            950
          ),
          isResolved: false,
          createdAt: new Date().toISOString(),
        }));
        rawAnomaliesCount = rawAnomalies.length;
        const uniqueAnomalies = deduplicateAnomalies(rawAnomalies, anomalies);
        if (uniqueAnomalies.length > 0) {
          await onAddAnomalies(
            uniqueAnomalies,
            anomalyRes.executionMs,
            truncateText(
              `Workflow [Agent 2 → Agent 3] : ${uniqueAnomalies.length} nouveau(x) point(s) de vigilance détecté(s).`,
              560
            )
          );
        } else {
          await onAddAgentTask({
            id: `task-p3-${Date.now().toString(36)}`,
            organizationId: orgId,
            documentId: selectedInvoice?.documentId ?? null,
            agentName: 'Agent 3 (Workflow)',
            status: 'completed',
            summary: truncateText(
              `Workflow [Agent 2 → Agent 3] : ${rawAnomalies.length} point(s) analysé(s), aucune nouvelle alerte.`,
              560
            ),
            executionMs: anomalyRes.executionMs,
            createdAt: new Date().toISOString(),
          });
        }
        allAnomaliesForHandoff = [...uniqueAnomalies, ...anomalies];
        updateNode('agent3', {
          status: 'completed',
          detail: `${rawAnomalies.length} point(s) · ${uniqueAnomalies.length} alerte(s)`,
          executionMs: anomalyRes.executionMs,
        });
        setHandoffLogs((prev) => [
          ...prev,
          {
            id: `ho-3-${Date.now()}`,
            fromAgent: 'Agent 3 (Anomalies)',
            toAgent: 'Agents 4 (RAG) & 5 (Reporting)',
            payloadSummary: `${allAnomaliesForHandoff.filter((a) => !a.isResolved).length} alerte(s) ouverte(s) transmise(s)`,
            executionMs: anomalyRes.executionMs,
          },
        ]);
      }

      // STEP 4 & 5 — Downstream Synthesis (if either Agent 4 or Agent 5 is enabled)
      if (!disabledNodes.agent4 || !disabledNodes.agent5) {
        if (!disabledNodes.agent4) {
          updateNode('agent4', {
            status: 'running',
            detail: 'Corrélation RAG sur factures, rapprochements & anomalies...',
          });
        }
        if (!disabledNodes.agent5) {
          updateNode('agent5', {
            status: 'running',
            detail: 'Rédaction synthèse financière (factures validées uniquement)...',
          });
        }

        const ragQuestion = buildPipelineBriefingQuestion({
          focusInvoiceLabel: focusLabel,
          newReconciliationsCount: rawReconsCount,
          newAnomaliesCount: rawAnomaliesCount,
          pendingValidationsCount: readiness.pendingValidationCount,
        });
        const compactInvoices = invoices
          .slice(0, 20)
          .map(({ lineItems: _li, ...rest }) => ({ ...rest, lineItems: [] }));
        const validatedOnly = compactInvoices.filter(
          (i) => i.validationStatus === 'validated'
        );
        const openAnomaliesTotal = allAnomaliesForHandoff.filter((a) => !a.isResolved).length;
        const unmatchedTotal = allReconsForHandoff.filter(
          (r) => r.status === 'unmatched' || r.status === 'requires_review'
        ).length;
        const compactDocs = documents
          .slice(0, 15)
          .map(({ previewDataUrl: _p, ocrText, ...rest }) => ({
            ...rest,
            ocrText: ocrText ? truncateText(ocrText, 400) : null,
          }));
        const compactAnomalies = allAnomaliesForHandoff.slice(0, 12).map((a) => ({
          ...a,
          explanation: truncateText(a.explanation, 160),
        }));

        const synthRes = await runPipelineSynthesisWithAI({
          question: ragQuestion,
          organizationContext: {
            organizationName: orgName,
            invoices: compactInvoices,
            documents: compactDocs,
            suppliers,
            customers,
            transactions: transactions.slice(0, 20),
            reconciliations: allReconsCompact,
            anomalies: compactAnomalies,
          },
          validatedInvoices: validatedOnly,
          handoffContext: {
            openAnomaliesCount: openAnomaliesTotal,
            unmatchedReconciliationsCount: unmatchedTotal,
            pendingValidationsCount: readiness.pendingValidationCount,
          },
        });

        if (!disabledNodes.agent4) {
          setRagBriefing({
            answer: synthRes.ragAnswer,
            citations: synthRes.citations,
          });
          updateNode('agent4', {
            status: 'completed',
            detail: `Briefing généré (${synthRes.citations.length} citation(s))`,
            executionMs: synthRes.executionMs,
          });
          await onAddAgentTask({
            id: `task-p4-${Date.now().toString(36)}`,
            organizationId: orgId,
            documentId: null,
            agentName: 'Agent 4 — RAG (Workflow)',
            status: 'completed',
            summary: truncateText(
              `Workflow [Agent 3 → Agent 4] : synthèse croisée produite (${synthRes.citations.length} citation(s)).`,
              560
            ),
            executionMs: synthRes.executionMs,
            createdAt: new Date().toISOString(),
          });
        }

        if (!disabledNodes.agent5) {
          setCfoNarrative(synthRes.cfoSummary);
          updateNode('agent5', {
            status: 'completed',
            detail: `Synthèse prête (${validatedOnly.length} fact. validée(s))`,
            executionMs: synthRes.executionMs,
          });
          await onAddAgentTask({
            id: `task-p5-${Date.now().toString(36)}`,
            organizationId: orgId,
            documentId: null,
            agentName: 'Agent 5 — Reporting (Workflow)',
            status: 'completed',
            summary: truncateText(
              `Workflow [Agents 3 & 4 → Agent 5] : note financière générée sur ${validatedOnly.length} facture(s) validée(s).`,
              560
            ),
            executionMs: synthRes.executionMs,
            createdAt: new Date().toISOString(),
          });
          setHandoffLogs((prev) => [
            ...prev,
            {
              id: `ho-4-${Date.now()}`,
              fromAgent: disabledNodes.agent4 ? 'Agent 3 (Anomalies)' : 'Agent 4 (RAG)',
              toAgent: 'Agent 5 (Reporting CFO)',
              payloadSummary: `${validatedOnly.length} facture(s) validée(s) consolidée(s)`,
              executionMs: synthRes.executionMs,
            },
          ]);
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur dans le workflow multi-agents.';
      setError(msg);
      setNodeStates((prev) => {
        const next = { ...prev };
        (Object.keys(next) as WorkflowNodeId[]).forEach((k) => {
          if (next[k].status === 'running') {
            next[k] = { status: 'error', detail: msg };
          }
        });
        return next;
      });
    } finally {
      setRunning(false);
    }
  }

  const selectedNodeConfig = WORKFLOW_NODES.find((n) => n.id === selectedNodeId) || WORKFLOW_NODES[1];
  const selectedNodeState = nodeStates[selectedNodeConfig.id];
  const incomingEdges = WORKFLOW_EDGES.filter((e) => e.to === selectedNodeConfig.id);
  const outgoingEdges = WORKFLOW_EDGES.filter((e) => e.from === selectedNodeConfig.id);

  function getInspectorJson(nodeId: WorkflowNodeId): { input: unknown; output: unknown } {
    switch (nodeId) {
      case 'trigger':
        return {
          input: { source: 'Upload PDF / JPG / PNG / CSV', organization: orgName },
          output: {
            documentsQueued: documents.slice(0, 5).map((d) => ({
              id: d.id,
              filename: d.filename,
              status: d.status,
            })),
          },
        };
      case 'agent1':
        return {
          input: { documentsCount: documents.length },
          output: {
            invoicesExtracted: invoices.slice(0, 5).map((i) => ({
              invoiceNumber: i.invoiceNumber,
              totalTtc: i.totalTtc,
              validationStatus: i.validationStatus,
            })),
          },
        };
      case 'agent2':
        return {
          input: {
            invoicesCount: invoices.length,
            transactionsCount: transactions.length,
          },
          output: {
            reconciliations: reconciliations.slice(0, 5).map((r) => ({
              source: r.sourceDocLabel,
              status: r.status,
              differenceTnd: r.differenceAmount,
            })),
          },
        };
      case 'agent3':
        return {
          input: {
            invoicesCount: invoices.length,
            reconciliationsCount: reconciliations.length,
          },
          output: {
            anomalies: anomalies.slice(0, 5).map((a) => ({
              type: a.anomalyType,
              severity: a.severity,
              resolved: a.isResolved,
            })),
          },
        };
      case 'agent4':
        return {
          input: {
            invoicesCount: invoices.length,
            reconciliationsCount: reconciliations.length,
            openAnomalies: anomalies.filter((a) => !a.isResolved).length,
          },
          output: ragBriefing ?? {
            indexedRecords: invoices.length + documents.length,
            status: 'Prêt pour corrélation multilingue',
          },
        };
      case 'agent5':
        return {
          input: {
            validatedInvoicesCount: readiness.validatedInvoicesCount,
            openAnomalies: readiness.openAnomaliesCount,
          },
          output: cfoNarrative
            ? { cfoSummary: cfoNarrative }
            : {
                validatedTotalCount: readiness.validatedInvoicesCount,
                note: 'Calculs financiers strictement limités aux factures validées.',
              },
        };
    }
  }

  const inspectorData = getInspectorJson(selectedNodeConfig.id);

  return (
    <div className="space-y-5">
      {/* WORKFLOW HEADER & EXECUTION CONTROLS */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-sky-400">
            <GitBranch className="h-4 w-4" />
            <span>Éditeur de Workflow Visuel · 5 Agents IA Connectés</span>
          </div>
          <h1 className="mt-1 text-2xl font-bold text-white">
            Workflow Automatisé des Agents IA
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Déplacez les nœuds, activez ou désactivez chaque étape et inspectez les données transmises en direct.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Périmètre du workflow"
            value={focusInvoiceId}
            onChange={(e) => setFocusInvoiceId(e.target.value)}
            disabled={running}
            className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
          >
            <option value="all">Toutes les factures ({invoices.length})</option>
            {invoices.map((inv) => (
              <option key={inv.id} value={inv.id}>
                {inv.invoiceNumber || inv.id} · {inv.totalTtc.toFixed(3)} TND
              </option>
            ))}
          </select>

          {invoices.length === 0 && (
            <button
              type="button"
              onClick={() => onNavigate('documents')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-medium text-sky-300 hover:bg-slate-800 transition"
            >
              <FileUp className="h-3.5 w-3.5" />
              Importer une facture
            </button>
          )}

          <button
            type="button"
            disabled={!canEdit || running || invoices.length === 0}
            onClick={() => void runConnectedPipeline()}
            data-testid="run-agent-pipeline"
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-2 text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
          >
            {running ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Play className="h-4 w-4" />
            )}
            {running ? 'Exécution en cours...' : 'Exécuter le workflow'}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
          {error}
        </div>
      )}

      {/* N8N-STYLE DOTTED WORKFLOW CANVAS */}
      <div className="glass-surface overflow-hidden rounded-2xl">
        {/* Canvas Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 px-4 py-2.5 text-xs">
          <div className="flex items-center gap-3 text-slate-400">
            <span>Glissez-déposez les nœuds sur la grille</span>
            <span aria-hidden="true">·</span>
            <span>Cliquez sur un nœud pour inspecter son flux Entrée/Sortie</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              aria-label="Zoom arrière"
              onClick={() => setZoom((z) => Math.max(0.65, Number((z - 0.1).toFixed(2))))}
              className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:bg-slate-800"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <span className="min-w-[44px] text-center font-mono-tabular text-slate-300">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              aria-label="Zoom avant"
              onClick={() => setZoom((z) => Math.min(1.2, Number((z + 0.1).toFixed(2))))}
              className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:bg-slate-800"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setNodePositions(createInitialNodePositions());
                setZoom(0.78);
              }}
              className="ml-1 inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-slate-300 hover:bg-slate-800"
            >
              <RotateCcw className="h-3 w-3" />
              Réinitialiser
            </button>
          </div>
        </div>

        {/* Scrollable & Zoomable Grid Canvas */}
        <div className="n8n-canvas-grid relative overflow-auto p-3" data-testid="n8n-workflow-canvas">
          <div
            style={{
              width: `${CANVAS_WIDTH * zoom}px`,
              height: `${CANVAS_HEIGHT * zoom}px`,
            }}
            className="relative mx-auto"
          >
            <div
              style={{
                width: `${CANVAS_WIDTH}px`,
                height: `${CANVAS_HEIGHT}px`,
                transform: `scale(${zoom})`,
                transformOrigin: 'top left',
              }}
              className="relative"
            >
              {/* SVG BEZIER CONNECTORS LAYER */}
              <svg
                width={CANVAS_WIDTH}
                height={CANVAS_HEIGHT}
                className="pointer-events-none absolute inset-0"
              >
                <defs>
                  <marker
                    id="n8n-arrow-idle"
                    markerWidth="8"
                    markerHeight="8"
                    refX="6"
                    refY="3"
                    orient="auto"
                  >
                    <path d="M0,0 L0,6 L6,3 z" fill="#64748b" />
                  </marker>
                  <marker
                    id="n8n-arrow-active"
                    markerWidth="8"
                    markerHeight="8"
                    refX="6"
                    refY="3"
                    orient="auto"
                  >
                    <path d="M0,0 L0,6 L6,3 z" fill="#38bdf8" />
                  </marker>
                  <marker
                    id="n8n-arrow-completed"
                    markerWidth="8"
                    markerHeight="8"
                    refX="6"
                    refY="3"
                    orient="auto"
                  >
                    <path d="M0,0 L0,6 L6,3 z" fill="#10b981" />
                  </marker>
                </defs>

                {WORKFLOW_EDGES.map((edge) => {
                  const fromPos = nodePositions[edge.from];
                  const toPos = nodePositions[edge.to];
                  const geom = computeBezierEdgePath(
                    fromPos,
                    toPos,
                    NODE_WIDTH,
                    NODE_HEIGHT,
                    edge.id === 'e-a3-a5' ? 68 : 0
                  );
                  const state = getEdgeVisualState(
                    nodeStates[edge.from].status,
                    nodeStates[edge.to].status
                  );

                  const stroke =
                    state === 'active'
                      ? '#38bdf8'
                      : state === 'completed'
                      ? '#10b981'
                      : state === 'error'
                      ? '#f43f5e'
                      : state === 'skipped'
                      ? 'rgba(148, 163, 184, 0.25)'
                      : 'rgba(148, 163, 184, 0.5)';

                  const marker =
                    state === 'active'
                      ? 'url(#n8n-arrow-active)'
                      : state === 'completed'
                      ? 'url(#n8n-arrow-completed)'
                      : 'url(#n8n-arrow-idle)';

                  return (
                    <g key={edge.id}>
                      <path
                        d={geom.path}
                        fill="none"
                        stroke={stroke}
                        strokeWidth={state === 'active' || state === 'completed' ? 2.5 : 1.75}
                        strokeDasharray={state === 'skipped' ? '4 4' : undefined}
                        className={state === 'active' ? 'n8n-edge-active' : undefined}
                        markerEnd={marker}
                      />
                    </g>
                  );
                })}
              </svg>

              {/* EDGE LABELS LAYER */}
              {WORKFLOW_EDGES.map((edge) => {
                const geom = computeBezierEdgePath(
                  nodePositions[edge.from],
                  nodePositions[edge.to],
                  NODE_WIDTH,
                  NODE_HEIGHT,
                  edge.id === 'e-a3-a5' ? 68 : 0
                );
                const state = getEdgeVisualState(
                  nodeStates[edge.from].status,
                  nodeStates[edge.to].status
                );
                return (
                  <div
                    key={`${edge.id}-lbl`}
                    style={{
                      left: `${geom.midX}px`,
                      top: `${geom.midY}px`,
                      transform: 'translate(-50%, -50%)',
                    }}
                    className={`pointer-events-none absolute rounded-md border px-1.5 py-0.5 text-[10px] font-medium whitespace-nowrap ${
                      state === 'active'
                        ? 'border-sky-400/60 bg-slate-900 text-sky-300'
                        : state === 'completed'
                        ? 'border-emerald-500/50 bg-slate-900 text-emerald-300'
                        : 'border-slate-700 bg-slate-900 text-slate-400'
                    }`}
                  >
                    {edge.label}
                  </div>
                );
              })}

              {/* DRAGGABLE N8N WORKFLOW NODES */}
              {WORKFLOW_NODES.map((node) => {
                const pos = nodePositions[node.id];
                const st = nodeStates[node.id];
                const Icon = NODE_ICONS[node.id];
                const isSelected = selectedNodeId === node.id;
                const isDisabled =
                  node.id !== 'trigger' && disabledNodes[node.id as AgentNodeId];

                const borderClass = isSelected
                  ? 'border-sky-400 ring-2 ring-sky-400/30'
                  : st.status === 'completed'
                  ? 'border-emerald-500/60'
                  : st.status === 'running'
                  ? 'border-blue-500'
                  : st.status === 'error'
                  ? 'border-rose-500/70'
                  : 'border-slate-700/80';

                return (
                  <div
                    key={node.id}
                    data-testid={`workflow-node-${node.id}`}
                    onPointerDown={(e) => handleNodePointerDown(e, node.id)}
                    onPointerMove={handleNodePointerMove}
                    onPointerUp={handleNodePointerUp}
                    style={{
                      left: `${pos.x}px`,
                      top: `${pos.y}px`,
                      width: `${NODE_WIDTH}px`,
                      height: `${NODE_HEIGHT}px`,
                    }}
                    className={`glass-surface absolute flex cursor-grab active:cursor-grabbing select-none flex-col justify-between rounded-xl p-3 transition-shadow ${borderClass} ${
                      isDisabled ? 'opacity-55' : ''
                    }`}
                  >
                    {/* Left Input Port */}
                    {node.id !== 'trigger' && (
                      <span
                        aria-hidden="true"
                        className="absolute -left-1.5 top-1/2 h-3 w-3 -translate-y-1/2 rounded-full border-2 border-sky-400 bg-slate-950"
                      />
                    )}

                    {/* Right Output Port */}
                    {node.id !== 'agent5' && (
                      <span
                        aria-hidden="true"
                        className="absolute -right-1.5 top-1/2 h-3 w-3 -translate-y-1/2 rounded-full border-2 border-violet-400 bg-slate-950"
                      />
                    )}

                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Icon className={`h-4 w-4 shrink-0 ${ACCENT_CLASSES[node.accentColor]}`} />
                        <div className="min-w-0">
                          <h2 className="truncate text-xs font-semibold text-white">
                            {node.title}
                          </h2>
                          <p className="truncate text-[11px] text-slate-400">
                            {node.subtitle}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {st.status === 'running' && (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-400" />
                        )}
                        {st.status === 'completed' && (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                        )}
                        {st.status === 'error' && (
                          <XCircle className="h-3.5 w-3.5 text-rose-400" />
                        )}
                        {st.status === 'idle' && (
                          <Sparkles className="h-3 w-3 text-slate-500" />
                        )}
                        {node.canDisable && (
                          <button
                            type="button"
                            aria-label={
                              isDisabled ? `Activer ${node.title}` : `Désactiver ${node.title}`
                            }
                            onClick={() => toggleNodeEnabled(node.id as AgentNodeId)}
                            className={`rounded p-0.5 transition ${
                              isDisabled
                                ? 'text-slate-500 hover:text-white'
                                : 'text-emerald-400 hover:text-emerald-300'
                            }`}
                          >
                            <Power className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="border-t border-slate-800/70 pt-2">
                      <p className="font-mono-tabular text-[11px] text-sky-300 truncate">
                        {getMetricBadge(node.id)}
                      </p>
                      <p className="mt-0.5 truncate text-[10px] text-slate-400">
                        {st.detail}
                        {st.executionMs ? ` · ${st.executionMs} ms` : ''}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* N8N NODE INSPECTOR PANEL (INPUT / PARAMETERS / OUTPUT JSON) */}
      <div className="glass-surface rounded-2xl p-5" data-testid="workflow-node-inspector">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <p className="text-xs font-medium text-sky-400">
              Inspecteur de nœud · Entrée / Paramètres / Sortie JSON
            </p>
            <h2 className="mt-0.5 text-base font-bold text-white">
              {selectedNodeConfig.title} — {selectedNodeConfig.subtitle}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {selectedNodeConfig.canDisable && (
              <button
                type="button"
                disabled={running}
                onClick={() => toggleNodeEnabled(selectedNodeConfig.id as AgentNodeId)}
                className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
              >
                {disabledNodes[selectedNodeConfig.id as AgentNodeId]
                  ? 'Réactiver ce nœud'
                  : 'Désactiver ce nœud'}
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate(selectedNodeConfig.targetModule)}
              className="rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-500 transition"
            >
              {selectedNodeConfig.ctaLabel}
            </button>
          </div>
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-3">
          {/* INPUT */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
            <p className="text-xs font-semibold text-slate-200">
              Entrée ({incomingEdges.length} flux amont)
            </p>
            <p className="mt-1 text-[11px] text-slate-400">
              {incomingEdges.length === 0
                ? 'Point d’entrée initial du workflow (Upload).'
                : incomingEdges.map((e) => e.label).join(' · ')}
            </p>
            <pre className="mt-3 max-h-40 overflow-auto rounded-lg bg-slate-900/90 p-3 font-mono-tabular text-[11px] text-slate-300">
              {JSON.stringify(inspectorData.input, null, 2)}
            </pre>
          </div>

          {/* EXECUTION STATE */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 flex flex-col justify-between">
            <div>
              <p className="text-xs font-semibold text-slate-200">
                Statut d’exécution
              </p>
              <p className="mt-2 text-xs text-slate-300">
                État actuel :{' '}
                <strong className="font-mono-tabular text-sky-300">
                  {selectedNodeState.status}
                </strong>
              </p>
              <p className="mt-1.5 text-xs text-slate-400">
                {selectedNodeState.detail}
              </p>
            </div>
            <p className="mt-4 border-t border-slate-800 pt-3 text-[11px] text-slate-400">
              Sorties connectées :{' '}
              {outgoingEdges.length === 0
                ? 'Fin de chaîne (Rapports validés)'
                : outgoingEdges.map((e) => e.label).join(' · ')}
            </p>
          </div>

          {/* OUTPUT JSON */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
            <p className="text-xs font-semibold text-emerald-300">
              Sortie structurée (JSON)
            </p>
            <p className="mt-1 text-[11px] text-slate-400">
              Données transmises aux nœuds suivants
            </p>
            <pre className="mt-3 max-h-40 overflow-auto rounded-lg bg-slate-900/90 p-3 font-mono-tabular text-[11px] text-emerald-200">
              {JSON.stringify(inspectorData.output, null, 2)}
            </pre>
          </div>
        </div>
      </div>

      {/* LIVE HANDOFF RESULTS */}
      {(handoffLogs.length > 0 || ragBriefing || cfoNarrative) && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="glass-surface rounded-2xl p-6 lg:col-span-5">
            <h2 className="text-base font-semibold text-white">
              Flux transmis entre les nœuds
            </h2>
            <div className="mt-4 space-y-3">
              {handoffLogs.map((entry) => (
                <div
                  key={entry.id}
                  className="rounded-xl border border-slate-800 bg-slate-950/50 p-3.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sky-300">
                      {entry.fromAgent} → {entry.toAgent}
                    </span>
                    {entry.executionMs !== undefined && (
                      <span className="font-mono-tabular text-slate-400">
                        {entry.executionMs} ms
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 text-slate-300">{entry.payloadSummary}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="glass-surface rounded-2xl p-6 lg:col-span-7 space-y-5">
            {ragBriefing && (
              <div>
                <h2 className="text-base font-semibold text-white">
                  Synthèse croisée — Agent 4 (RAG)
                </h2>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-200">
                  {ragBriefing.answer}
                </p>
                {ragBriefing.citations.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {ragBriefing.citations.slice(0, 4).map((c, idx) => (
                      <span
                        key={idx}
                        className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-sky-300"
                      >
                        {c.sourceLabel} ({c.reference})
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            {cfoNarrative && (
              <div className="border-t border-slate-800 pt-4">
                <h2 className="text-base font-semibold text-white">
                  Note exécutive CFO — Agent 5 (Données validées uniquement)
                </h2>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-200">
                  {cfoNarrative}
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* EXECUTION HISTORY */}
      <div className="glass-surface rounded-2xl p-6">
        <h2 className="text-base font-semibold text-white">
          Journal d’exécution du workflow ({agentTasks.length})
        </h2>
        <div className="mt-4 space-y-3">
          {agentTasks.map((task) => (
            <div
              key={task.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/50 p-4 text-xs"
            >
              <div>
                <p className="font-semibold text-white">{task.agentName}</p>
                <p className="mt-1 text-slate-300">{task.summary}</p>
              </div>
              <span className="font-mono-tabular text-sky-300">
                {task.executionMs ? `${task.executionMs} ms · ` : ''}
                {task.status}
              </span>
            </div>
          ))}
          {agentTasks.length === 0 && (
            <p className="py-4 text-center text-sm text-slate-400">
              Aucune exécution enregistrée pour le moment. Importez une facture puis lancez le workflow.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
