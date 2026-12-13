import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  GitCompare,
  Loader2,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import {
  runAnomalyDetectionWithAI,
  runReconciliationWithAI,
} from '../../lib/aiClient';
import { formatTND, roundMillimes } from '../../utils/accounting';
import {
  sanitizeAnomalySeverity,
  sanitizeReconciliationStatus,
  truncateText,
} from '../../utils/agentPipeline';
import type {
  Anomaly,
  Invoice,
  OrgRole,
  ReconciliationResult,
  ReconciliationStatus,
  Transaction,
} from '../../types/accounting';

interface ReconciliationViewProps {
  orgId: string;
  role: OrgRole;
  invoices: Invoice[];
  transactions: Transaction[];
  reconciliations: ReconciliationResult[];
  onUpdateReconciliation: (
    reconId: string,
    updates: Partial<ReconciliationResult>
  ) => Promise<void>;
  onAddReconciliations: (items: ReconciliationResult[]) => void;
}

export function ReconciliationView({
  orgId,
  role,
  invoices,
  transactions,
  reconciliations,
  onUpdateReconciliation,
  onAddReconciliations,
}: ReconciliationViewProps) {
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [manualActual, setManualActual] = useState('');

  const canReview = role === 'cabinet_admin' || role === 'accountant';

  async function handleRunAiReconciliation() {
    setError(null);
    setRunning(true);
    try {
      const res = await runReconciliationWithAI(invoices, transactions);
      const generated: ReconciliationResult[] = res.matches.map((m, idx) => {
        const expectedAmount = Math.max(0, roundMillimes(Number(m.expectedAmount) || 0));
        const actualAmount = Math.max(0, roundMillimes(Number(m.actualAmount) || 0));
        const differenceAmount = Number.isFinite(Number(m.differenceAmount))
          ? roundMillimes(Number(m.differenceAmount))
          : roundMillimes(expectedAmount - actualAmount);
        return {
          id: `rec-ai-${Date.now().toString(36)}-${idx}`,
          organizationId: orgId,
          invoiceId:
            typeof m.invoiceId === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(m.invoiceId.trim())
              ? m.invoiceId.trim()
              : null,
          transactionId:
            typeof m.transactionId === 'string' &&
            /^[a-zA-Z0-9_-]{1,128}$/.test(m.transactionId.trim())
              ? m.transactionId.trim()
              : null,
          sourceDocLabel: truncateText(m.sourceDocLabel || 'Facture', 190),
          matchingDocLabel: truncateText(m.matchingDocLabel || 'Transaction bancaire', 190),
          expectedAmount,
          actualAmount,
          differenceAmount,
          confidenceScore: Math.min(100, Math.max(0, Number(m.confidenceScore) || 75)),
          explanation: truncateText(m.explanation || 'Rapprochement proposé par Agent 2.', 950),
          status: sanitizeReconciliationStatus(m.status),
        };
      });
      if (generated.length > 0) {
        onAddReconciliations(generated);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur rapprochement IA');
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">
            Rapprochement Comptable & Bancaire
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Agent 2 : rapprochement factures, bons de commande et paiements TND avec validation humaine.
          </p>
        </div>
        <button
          type="button"
          disabled={running}
          onClick={handleRunAiReconciliation}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
        >
          {running ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <GitCompare className="h-4 w-4" />
          )}
          Lancer le rapprochement IA
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-sm text-rose-200">
          {error}
        </div>
      )}

      <div className="space-y-4">
        {reconciliations.map((rec) => (
          <div key={rec.id} className="glass-surface rounded-2xl p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-xs text-slate-400">
                  Source : {rec.sourceDocLabel} ↔ Correspondance : {rec.matchingDocLabel}
                </p>
                <p className="mt-2 text-sm text-slate-200">{rec.explanation}</p>
              </div>
              <div className="text-right">
                <p className="font-mono-tabular text-xs text-sky-300">
                  Confiance : {rec.confidenceScore}%
                </p>
                <p
                  className={`mt-1 text-xs font-semibold uppercase ${
                    rec.status === 'matched'
                      ? 'text-emerald-400'
                      : rec.status === 'partially_matched'
                      ? 'text-amber-300'
                      : rec.status === 'unmatched'
                      ? 'text-rose-400'
                      : 'text-sky-300'
                  }`}
                >
                  {rec.status}
                </p>
              </div>
            </div>

            <div className="mt-4 grid gap-4 border-t border-slate-800 pt-4 sm:grid-cols-3 text-sm">
              <div>
                <p className="text-xs text-slate-400">Montant attendu</p>
                <p className="mt-1 font-mono-tabular font-semibold text-white">
                  {formatTND(rec.expectedAmount)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Montant constaté</p>
                {editingId === rec.id ? (
                  <div className="mt-1 flex items-center gap-2">
                    <input
                      value={manualActual}
                      onChange={(e) => setManualActual(e.target.value)}
                      className="w-32 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 font-mono-tabular text-sm text-white"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const actual = roundMillimes(Number(manualActual) || 0);
                        const diff = roundMillimes(rec.expectedAmount - actual);
                        void onUpdateReconciliation(rec.id, {
                          actualAmount: actual,
                          differenceAmount: diff,
                          status: Math.abs(diff) <= 0.01 ? 'matched' : 'partially_matched',
                        });
                        setEditingId(null);
                      }}
                      className="rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white"
                    >
                      OK
                    </button>
                  </div>
                ) : (
                  <p className="mt-1 font-mono-tabular font-semibold text-white">
                    {formatTND(rec.actualAmount)}
                  </p>
                )}
              </div>
              <div>
                <p className="text-xs text-slate-400">Écart</p>
                <p
                  className={`mt-1 font-mono-tabular font-semibold ${
                    Math.abs(rec.differenceAmount) <= 0.01
                      ? 'text-emerald-400'
                      : 'text-amber-300'
                  }`}
                >
                  {formatTND(rec.differenceAmount)}
                </p>
              </div>
            </div>

            {canReview && (
              <div className="mt-4 flex flex-wrap gap-2.5 border-t border-slate-800 pt-4">
                <button
                  type="button"
                  onClick={() =>
                    void onUpdateReconciliation(rec.id, { status: 'matched' })
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600/20 px-3 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-600/30"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> Approuver
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void onUpdateReconciliation(rec.id, { status: 'unmatched' })
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600/20 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-600/30"
                >
                  <XCircle className="h-3.5 w-3.5" /> Rejeter
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(rec.id);
                    setManualActual(String(rec.actualAmount));
                  }}
                  className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800"
                >
                  Corriger manuellement
                </button>
              </div>
            )}
          </div>
        ))}
        {reconciliations.length === 0 && (
          <div className="glass-surface rounded-2xl p-8 text-center text-sm text-slate-400">
            Aucun rapprochement disponible pour le moment. Ajoutez des factures et des transactions bancaires puis lancez l’Agent 2.
          </div>
        )}
      </div>
    </div>
  );
}

interface AnomaliesViewProps {
  orgId: string;
  role: OrgRole;
  invoices: Invoice[];
  transactions: Transaction[];
  anomalies: Anomaly[];
  onResolveAnomaly: (anomalyId: string) => Promise<void>;
  onAddAnomalies: (items: Anomaly[]) => void;
}

export function AnomaliesView({
  orgId,
  role,
  invoices,
  transactions,
  anomalies,
  onResolveAnomaly,
  onAddAnomalies,
}: AnomaliesViewProps) {
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canResolve = role === 'cabinet_admin' || role === 'accountant';

  async function handleScanAnomalies() {
    setError(null);
    setScanning(true);
    try {
      const res = await runAnomalyDetectionWithAI(invoices, transactions);
      const added: Anomaly[] = res.anomalies.map((a, idx) => ({
        id: `an-ai-${Date.now().toString(36)}-${idx}`,
        organizationId: orgId,
        invoiceId:
          typeof a.invoiceId === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(a.invoiceId.trim())
            ? a.invoiceId.trim()
            : null,
        anomalyType: truncateText(a.anomalyType || 'data_inconsistency', 95),
        severity: sanitizeAnomalySeverity(a.severity),
        referenceLabel: a.referenceLabel ? truncateText(a.referenceLabel, 190) : null,
        explanation: truncateText(
          a.explanation || 'Point de vigilance détecté pour vérification humaine.',
          950
        ),
        isResolved: false,
      }));
      if (added.length > 0) {
        onAddAnomalies(added);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur détection anomalies');
    } finally {
      setScanning(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">
            Détection d’Anomalies Financières
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Agent 3 : signale les écarts de TVA, doublons et pièces manquantes pour vérification humaine (sans qualification automatique de fraude).
          </p>
        </div>
        <button
          type="button"
          disabled={scanning}
          onClick={handleScanAnomalies}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
        >
          {scanning ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <AlertTriangle className="h-4 w-4" />
          )}
          Analyser via Agent Anomalies IA
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-sm text-rose-200">
          {error}
        </div>
      )}

      <div className="space-y-4">
        {anomalies.map((an) => (
          <div key={an.id} className="glass-surface rounded-2xl p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-xs text-slate-400">
                  {an.referenceLabel || 'Pièce comptable'} · {an.anomalyType} · Gravité{' '}
                  <span
                    className={
                      an.severity === 'high'
                        ? 'font-semibold text-rose-400'
                        : an.severity === 'medium'
                        ? 'font-semibold text-amber-300'
                        : 'text-sky-300'
                    }
                  >
                    {an.severity}
                  </span>
                </p>
                <p className="mt-2 text-sm text-slate-100">{an.explanation}</p>
              </div>
              {an.isResolved ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400">
                  <ShieldCheck className="h-4 w-4" /> Vérifié
                </span>
              ) : (
                canResolve && (
                  <button
                    type="button"
                    onClick={() => void onResolveAnomaly(an.id)}
                    className="rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800"
                  >
                    Marquer vérifié
                  </button>
                )
              )}
            </div>
          </div>
        ))}
        {anomalies.length === 0 && (
          <div className="glass-surface rounded-2xl p-8 text-center text-sm text-slate-400">
            Aucune anomalie détectée pour le moment. Importez des documents pour activer l’analyse comptable.
          </div>
        )}
      </div>
    </div>
  );
}
