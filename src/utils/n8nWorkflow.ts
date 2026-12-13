import type { AgentNodeId, AgentRunStatus } from './agentPipeline';
import type { WorkspaceModule } from '../types/accounting';

export type WorkflowNodeId = 'trigger' | AgentNodeId;

export interface WorkflowNodePosition {
  x: number;
  y: number;
}

export interface WorkflowNodeConfig {
  id: WorkflowNodeId;
  order: number;
  kind: 'trigger' | 'agent';
  title: string;
  subtitle: string;
  targetModule: WorkspaceModule;
  ctaLabel: string;
  canDisable: boolean;
  accentColor: 'sky' | 'blue' | 'violet' | 'amber' | 'cyan' | 'emerald';
  defaultPos: WorkflowNodePosition;
}

export interface WorkflowEdgeDefinition {
  id: string;
  from: WorkflowNodeId;
  to: WorkflowNodeId;
  label: string;
}

export const CANVAS_WIDTH = 1410;
export const CANVAS_HEIGHT = 480;
export const NODE_WIDTH = 226;
export const NODE_HEIGHT = 132;

export const WORKFLOW_NODES: WorkflowNodeConfig[] = [
  {
    id: 'trigger',
    order: 0,
    kind: 'trigger',
    title: 'Déclencheur Facture',
    subtitle: 'PDF, JPG, PNG, CSV',
    targetModule: 'documents',
    ctaLabel: 'Importer une facture',
    canDisable: false,
    accentColor: 'sky',
    defaultPos: { x: 20, y: 174 },
  },
  {
    id: 'agent1',
    order: 1,
    kind: 'agent',
    title: 'Agent 1 · OCR',
    subtitle: 'HT, TVA, Timbre TND',
    targetModule: 'documents',
    ctaLabel: 'Ouvrir Documents',
    canDisable: false,
    accentColor: 'blue',
    defaultPos: { x: 306, y: 174 },
  },
  {
    id: 'agent2',
    order: 2,
    kind: 'agent',
    title: 'Agent 2 · Matching',
    subtitle: 'Factures ↔ Banque',
    targetModule: 'reconciliation',
    ctaLabel: 'Ouvrir Rapprochements',
    canDisable: true,
    accentColor: 'violet',
    defaultPos: { x: 592, y: 34 },
  },
  {
    id: 'agent3',
    order: 3,
    kind: 'agent',
    title: 'Agent 3 · Anomalies',
    subtitle: 'TVA, doublons & écarts',
    targetModule: 'anomalies',
    ctaLabel: 'Ouvrir Anomalies',
    canDisable: true,
    accentColor: 'amber',
    defaultPos: { x: 592, y: 314 },
  },
  {
    id: 'agent4',
    order: 4,
    kind: 'agent',
    title: 'Agent 4 · RAG',
    subtitle: 'FR / Arabe / Derja',
    targetModule: 'assistant',
    ctaLabel: 'Ouvrir Assistant RAG',
    canDisable: true,
    accentColor: 'cyan',
    defaultPos: { x: 878, y: 174 },
  },
  {
    id: 'agent5',
    order: 5,
    kind: 'agent',
    title: 'Agent 5 · Reporting',
    subtitle: 'Synthèse CFO validée',
    targetModule: 'reports',
    ctaLabel: 'Ouvrir Rapports',
    canDisable: true,
    accentColor: 'emerald',
    defaultPos: { x: 1164, y: 174 },
  },
];

export const WORKFLOW_EDGES: WorkflowEdgeDefinition[] = [
  { id: 'e-trig-a1', from: 'trigger', to: 'agent1', label: 'Fichier' },
  { id: 'e-a1-a2', from: 'agent1', to: 'agent2', label: 'Facture' },
  { id: 'e-a1-a3', from: 'agent1', to: 'agent3', label: 'TVA' },
  { id: 'e-a2-a3', from: 'agent2', to: 'agent3', label: 'Écarts' },
  { id: 'e-a2-a4', from: 'agent2', to: 'agent4', label: 'Matchs' },
  { id: 'e-a3-a4', from: 'agent3', to: 'agent4', label: 'Alertes' },
  { id: 'e-a3-a5', from: 'agent3', to: 'agent5', label: 'Vigilance' },
  { id: 'e-a4-a5', from: 'agent4', to: 'agent5', label: 'Briefing' },
];

export function createInitialNodePositions(): Record<WorkflowNodeId, WorkflowNodePosition> {
  return {
    trigger: { ...WORKFLOW_NODES[0].defaultPos },
    agent1: { ...WORKFLOW_NODES[1].defaultPos },
    agent2: { ...WORKFLOW_NODES[2].defaultPos },
    agent3: { ...WORKFLOW_NODES[3].defaultPos },
    agent4: { ...WORKFLOW_NODES[4].defaultPos },
    agent5: { ...WORKFLOW_NODES[5].defaultPos },
  };
}

export function clampNodePosition(
  x: number,
  y: number,
  canvasWidth = CANVAS_WIDTH,
  canvasHeight = CANVAS_HEIGHT,
  nodeWidth = NODE_WIDTH,
  nodeHeight = NODE_HEIGHT
): WorkflowNodePosition {
  const maxX = Math.max(12, canvasWidth - nodeWidth - 12);
  const maxY = Math.max(12, canvasHeight - nodeHeight - 12);
  return {
    x: Math.round(Math.min(maxX, Math.max(12, x))),
    y: Math.round(Math.min(maxY, Math.max(12, y))),
  };
}

export interface BezierEdgeGeometry {
  path: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  midX: number;
  midY: number;
}

export function computeBezierEdgePath(
  fromPos: WorkflowNodePosition,
  toPos: WorkflowNodePosition,
  nodeWidth = NODE_WIDTH,
  nodeHeight = NODE_HEIGHT,
  arcDipY = 0
): BezierEdgeGeometry {
  const x1 = fromPos.x + nodeWidth;
  const y1 = fromPos.y + nodeHeight / 2;
  const x2 = toPos.x;
  const y2 = toPos.y + nodeHeight / 2;
  const deltaX = Math.max(44, Math.abs(x2 - x1) * 0.5);
  const cx1 = x1 + deltaX;
  const cx2 = x2 - deltaX;
  const cy1 = y1 + arcDipY;
  const cy2 = y2 + arcDipY;

  return {
    path: `M ${x1} ${y1} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${x2} ${y2}`,
    x1,
    y1,
    x2,
    y2,
    midX: Math.round((x1 + x2) / 2),
    midY: Math.round((y1 + y2) / 2 + 0.75 * arcDipY),
  };
}

export type EdgeVisualState = 'idle' | 'active' | 'completed' | 'error' | 'skipped';

export function getEdgeVisualState(
  fromStatus: AgentRunStatus,
  toStatus: AgentRunStatus
): EdgeVisualState {
  if (fromStatus === 'error' || toStatus === 'error') return 'error';
  if (fromStatus === 'skipped' || toStatus === 'skipped') return 'skipped';
  if (fromStatus === 'running' || (fromStatus === 'completed' && toStatus === 'running')) {
    return 'active';
  }
  if (fromStatus === 'completed' && toStatus === 'completed') {
    return 'completed';
  }
  return 'idle';
}
