import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bot,
  Building2,
  CheckCircle2,
  Cpu,
  CreditCard,
  Download,
  FileSpreadsheet,
  FileText,
  GitCompare,
  Landmark,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  PieChart,
  Plus,
  Receipt,
  Settings,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import DocumentUploadView from './DocumentUploadView';
import {
  AnomaliesView,
  ReconciliationView,
} from './ReconciliationAndAnomaliesView';
import RagAssistantView from './RagAssistantView';
import MultiAgentPipelineView from './MultiAgentPipelineView';
import { InvoicePaymentModal, SubscriptionCheckoutModal } from './PaymentModals';
import BankStatementImportModal from './BankStatementImportModal';
import LegalPagesModal, { type LegalDocTab } from '../legal/LegalPagesModal';
import ThemeToggle from '../ui/ThemeToggle';
import {
  generateFinancialNarrative,
  runAnomalyDetectionWithAI,
  runReconciliationWithAI,
} from '../../lib/aiClient';
import {
  exportInvoicesToExcel,
  exportMonthlyTaxSummaryToExcel,
  exportReportToPdf,
} from '../../lib/exporters';
import {
  persistAgentTask,
  persistAnomaliesBatch,
  persistAnomalyResolution,
  persistInvoicePaymentAndTransaction,
  persistInvoicePaymentStatus,
  persistInvoiceValidation,
  persistMemberUpdate,
  persistParty,
  persistReconciliationsBatch,
  persistReconciliationUpdate,
  persistReport,
  persistSubscriptionPayment,
  persistTransaction,
  persistTransactionsBatch,
  saveExtractedDocumentAndInvoice,
  updateOrganizationPaymentMethod,
  updateOrganizationPlan,
} from '../../lib/firestoreRepo';
import type {
  InvoicePaymentApiResult,
  SubscriptionPaymentApiResult,
} from '../../lib/paymentClient';
import { computeDashboardKpis, formatTND, roundMillimes } from '../../utils/accounting';
import {
  computeMonthlyTunisianTaxSummary,
  WITHHOLDING_TAX_OPTIONS,
  type WithholdingTaxRate,
} from '../../utils/tunisianTax';
import {
  PAYMENT_METHOD_OPTIONS,
  PLAN_CATALOG,
  SUBSCRIPTION_PAYMENT_METHOD_OPTIONS,
  computeSubscriptionAmountTnd,
  formatPaymentMethodLabel,
  formatSubscriptionPaymentMethodLabel,
} from '../../utils/paymentMethods';
import {
  deduplicateAnomalies,
  deduplicateReconciliations,
  sanitizeAnomalySeverity,
  sanitizeReconciliationStatus,
  truncateText,
} from '../../utils/agentPipeline';
import type { ThemeMode } from '../../utils/theme';
import type {
  AccountingDocument,
  AgentTask,
  Anomaly,
  AuditLog,
  FinancialReport,
  Invoice,
  Organization,
  OrgMember,
  OrgRole,
  Party,
  PaymentMethod,
  PaymentStatus,
  PlanId,
  ReconciliationResult,
  SubscriptionPayment,
  SubscriptionPaymentMethod,
  Transaction,
  WorkspaceModule,
} from '../../types/accounting';

export interface WorkspaceState {
  organization: Organization;
  members: OrgMember[];
  suppliers: Party[];
  customers: Party[];
  documents: AccountingDocument[];
  invoices: Invoice[];
  transactions: Transaction[];
  reconciliations: ReconciliationResult[];
  anomalies: Anomaly[];
  agentTasks: AgentTask[];
  reports: FinancialReport[];
  auditLogs: AuditLog[];
  subscriptionPayments: SubscriptionPayment[];
}

interface AccountingWorkspaceProps {
  initialState: WorkspaceState;
  initialModule?: WorkspaceModule;
  currentUser: { uid: string; email: string; displayName: string };
  currentRole: OrgRole;
  isDemoMode: boolean;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onExitToLanding: () => void;
  onSwitchOrg?: () => void;
  onSignOut?: () => void;
}

const SIDEBAR_ITEMS: Array<{
  id: WorkspaceModule;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'agents', label: 'Workflow IA', icon: Cpu },
  { id: 'documents', label: 'Documents', icon: FileText },
  { id: 'invoices', label: 'Invoices', icon: Receipt },
  { id: 'suppliers', label: 'Suppliers', icon: Building2 },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'transactions', label: 'Transactions', icon: Landmark },
  { id: 'reconciliation', label: 'Reconciliation', icon: GitCompare },
  { id: 'anomalies', label: 'Anomalies', icon: AlertTriangle },
  { id: 'reports', label: 'Reports', icon: PieChart },
  { id: 'assistant', label: 'AI Assistant', icon: Bot },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function AccountingWorkspace({
  initialState,
  initialModule,
  currentUser,
  currentRole,
  isDemoMode,
  theme,
  onToggleTheme,
  onExitToLanding,
  onSwitchOrg,
  onSignOut,
}: AccountingWorkspaceProps) {
  const [state, setState] = useState<WorkspaceState>(initialState);
  const [activeModule, setActiveModule] = useState<WorkspaceModule>(
    initialModule ?? 'dashboard'
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [showSubscriptionCheckout, setShowSubscriptionCheckout] = useState(false);
  const [payingInvoice, setPayingInvoice] = useState<Invoice | null>(null);
  const [showBankImportModal, setShowBankImportModal] = useState(false);
  const [legalTab, setLegalTab] = useState<LegalDocTab | null>(null);

  // Invoices filters
  const [invoiceSearch, setInvoiceSearch] = useState('');
  const [invoiceTypeFilter, setInvoiceTypeFilter] = useState<'all' | 'purchase' | 'sale'>('all');
  const [invoiceValidationFilter, setInvoiceValidationFilter] = useState<
    'all' | 'pending_validation' | 'validated' | 'rejected'
  >('all');
  const [invoicePaymentMethodFilter, setInvoicePaymentMethodFilter] = useState<
    'all' | PaymentMethod
  >('all');

  // Party form state
  const [partyForm, setPartyForm] = useState({
    name: '',
    taxId: '',
    email: '',
    phone: '',
    city: 'Tunis',
  });
  const [savingParty, setSavingParty] = useState(false);

  // Transaction form state
  const [txForm, setTxForm] = useState({
    reference: '',
    description: '',
    amount: '',
    direction: 'debit' as 'debit' | 'credit',
    paymentMethod: 'virement' as PaymentMethod,
    transactionDate: new Date().toISOString().slice(0, 10),
    bankAccount: '',
  });
  const [savingTx, setSavingTx] = useState(false);

  // Reports state
  const [reportForm, setReportForm] = useState({
    title: 'Synthèse TVA & Trésorerie',
    reportType: 'monthly_vat' as FinancialReport['reportType'],
    periodLabel: 'Période en cours',
  });
  const [reportNarrative, setReportNarrative] = useState<string | null>(null);
  const [generatingNarrative, setGeneratingNarrative] = useState(false);
  const [savingReport, setSavingReport] = useState(false);
  const [rsRatePct, setRsRatePct] = useState<WithholdingTaxRate>(1);
  const [rsThresholdTnd, setRsThresholdTnd] = useState<number>(1000);

  const kpis = useMemo(
    () => computeDashboardKpis(state.invoices, state.anomalies),
    [state.invoices, state.anomalies]
  );

  const validatedInvoices = useMemo(
    () => state.invoices.filter((i) => i.validationStatus === 'validated'),
    [state.invoices]
  );

  const monthlyTaxSummary = useMemo(
    () =>
      computeMonthlyTunisianTaxSummary(state.invoices, {
        rsRatePct,
        rsThresholdTnd,
      }),
    [state.invoices, rsRatePct, rsThresholdTnd]
  );

  const canEdit = currentRole !== 'read_only';
  const canValidate = currentRole === 'cabinet_admin' || currentRole === 'accountant';
  const isOrgAdmin = currentRole === 'cabinet_admin';

  function makeAudit(
    action: string,
    resourceType: string,
    resourceId: string | null,
    details: string
  ): AuditLog {
    return {
      id: `log-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      organizationId: state.organization.id,
      userId: currentUser.uid,
      userEmail: currentUser.email,
      action,
      resourceType,
      resourceId,
      details,
      createdAt: new Date().toISOString(),
    };
  }

  async function handleDocumentProcessed(
    docRecord: AccountingDocument,
    invoiceRecord: Invoice,
    taskRecord: AgentTask
  ) {
    setActionError(null);
    const auditRecord = makeAudit(
      'document.ai_extracted',
      'document',
      docRecord.id,
      `Extraction IA sur ${docRecord.filename} (${formatTND(invoiceRecord.totalTtc)}) — en attente de validation`
    );

    if (!isDemoMode) {
      await saveExtractedDocumentAndInvoice(
        state.organization.id,
        docRecord,
        invoiceRecord,
        taskRecord,
        auditRecord
      );
    }

    setState((prev) => ({
      ...prev,
      organization: {
        ...prev.organization,
        docsUsed: prev.organization.docsUsed + 1,
      },
      documents: [docRecord, ...prev.documents],
      invoices: [invoiceRecord, ...prev.invoices],
      agentTasks: [taskRecord, ...prev.agentTasks],
      auditLogs: [auditRecord, ...prev.auditLogs],
    }));
  }

  async function handleValidateInvoice(
    invoiceId: string,
    documentId: string | null | undefined,
    updates: Partial<Invoice>
  ) {
    setActionError(null);
    const decisionLabel =
      updates.validationStatus === 'validated' ? 'invoice.validated' : 'invoice.rejected';
    const auditRecord = makeAudit(
      decisionLabel,
      'invoice',
      invoiceId,
      `Statut ${updates.validationStatus} sur facture ${updates.invoiceNumber || invoiceId}`
    );

    if (!isDemoMode) {
      await persistInvoiceValidation(
        state.organization.id,
        invoiceId,
        documentId,
        updates,
        auditRecord
      );
    }

    setState((prev) => ({
      ...prev,
      invoices: prev.invoices.map((inv) =>
        inv.id === invoiceId ? { ...inv, ...updates } : inv
      ),
      documents: documentId
        ? prev.documents.map((d) =>
            d.id === documentId
              ? {
                  ...d,
                  status: updates.validationStatus === 'validated' ? 'validated' : 'rejected',
                }
              : d
          )
        : prev.documents,
      auditLogs: [auditRecord, ...prev.auditLogs],
    }));
  }

  async function handleUpdateInvoicePayment(
    invoiceId: string,
    updates: { paymentStatus?: PaymentStatus; paymentMethod?: PaymentMethod }
  ) {
    if (!canValidate) return;
    setActionError(null);
    const detailParts: string[] = [];
    if (updates.paymentStatus !== undefined) {
      detailParts.push(`statut ${updates.paymentStatus}`);
    }
    if (updates.paymentMethod !== undefined) {
      detailParts.push(`mode ${formatPaymentMethodLabel(updates.paymentMethod)}`);
    }
    const auditRecord = makeAudit(
      'invoice.payment_updated',
      'invoice',
      invoiceId,
      `Paiement mis à jour (${detailParts.join(', ')})`
    );
    try {
      if (!isDemoMode) {
        await persistInvoicePaymentStatus(
          state.organization.id,
          invoiceId,
          updates,
          auditRecord
        );
      }
      setState((prev) => ({
        ...prev,
        invoices: prev.invoices.map((inv) =>
          inv.id === invoiceId ? { ...inv, ...updates } : inv
        ),
        auditLogs: [auditRecord, ...prev.auditLogs],
      }));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Erreur mise à jour paiement');
    }
  }

  async function handleUpdateReconciliation(
    reconId: string,
    updates: Partial<ReconciliationResult>
  ) {
    setActionError(null);
    const enrichedUpdates = { ...updates, reviewedBy: currentUser.uid };
    const auditRecord = makeAudit(
      'reconciliation.reviewed',
      'reconciliation',
      reconId,
      `Rapprochement mis à jour (${updates.status ?? 'ajusté'})`
    );
    if (!isDemoMode) {
      await persistReconciliationUpdate(
        state.organization.id,
        reconId,
        enrichedUpdates,
        auditRecord
      );
    }
    setState((prev) => ({
      ...prev,
      reconciliations: prev.reconciliations.map((r) =>
        r.id === reconId ? { ...r, ...enrichedUpdates } : r
      ),
      auditLogs: [auditRecord, ...prev.auditLogs],
    }));
  }

  async function handleAddAgentTask(taskRecord: AgentTask) {
    if (!isDemoMode) {
      try {
        await persistAgentTask(state.organization.id, taskRecord);
      } catch (err) {
        setActionError(err instanceof Error ? err.message : 'Erreur sauvegarde tâche agent');
      }
    }
    setState((prev) => ({
      ...prev,
      agentTasks: [taskRecord, ...prev.agentTasks],
    }));
  }

  async function handleAddReconciliations(
    items: ReconciliationResult[],
    executionMs?: number,
    summaryOverride?: string
  ) {
    const taskRecord: AgentTask = {
      id: `task-rec-${Date.now().toString(36)}`,
      organizationId: state.organization.id,
      agentName: 'Document Matching Agent',
      status: 'completed',
      summary:
        summaryOverride ||
        `${items.length} nouveau(x) rapprochement(s) généré(s) pour revue comptable`,
      executionMs: typeof executionMs === 'number' ? Math.round(executionMs) : 910,
      createdAt: new Date().toISOString(),
    };
    if (!isDemoMode && items.length > 0) {
      try {
        await persistReconciliationsBatch(state.organization.id, items, taskRecord);
      } catch (err) {
        setActionError(err instanceof Error ? err.message : 'Erreur sauvegarde rapprochements');
      }
    }
    setState((prev) => ({
      ...prev,
      reconciliations: [...items, ...prev.reconciliations],
      agentTasks: [taskRecord, ...prev.agentTasks],
    }));
  }

  async function handleResolveAnomaly(anomalyId: string) {
    setActionError(null);
    const auditRecord = makeAudit(
      'anomaly.resolved',
      'anomaly',
      anomalyId,
      `Point de vigilance ${anomalyId} vérifié par le comptable`
    );
    if (!isDemoMode) {
      await persistAnomalyResolution(
        state.organization.id,
        anomalyId,
        currentUser.uid,
        auditRecord
      );
    }
    setState((prev) => ({
      ...prev,
      anomalies: prev.anomalies.map((a) =>
        a.id === anomalyId ? { ...a, isResolved: true, resolvedBy: currentUser.uid } : a
      ),
      auditLogs: [auditRecord, ...prev.auditLogs],
    }));
  }

  async function handleAddAnomalies(
    items: Anomaly[],
    executionMs?: number,
    summaryOverride?: string
  ) {
    const taskRecord: AgentTask = {
      id: `task-an-${Date.now().toString(36)}`,
      organizationId: state.organization.id,
      agentName: 'Financial Anomaly Detection Agent',
      status: 'completed',
      summary:
        summaryOverride ||
        `${items.length} point(s) de vigilance détecté(s) sans qualification automatique de fraude`,
      executionMs: typeof executionMs === 'number' ? Math.round(executionMs) : 820,
      createdAt: new Date().toISOString(),
    };
    if (!isDemoMode && items.length > 0) {
      try {
        await persistAnomaliesBatch(state.organization.id, items, taskRecord);
      } catch (err) {
        setActionError(err instanceof Error ? err.message : 'Erreur sauvegarde anomalies');
      }
    }
    setState((prev) => ({
      ...prev,
      anomalies: [...items, ...prev.anomalies],
      agentTasks: [taskRecord, ...prev.agentTasks],
    }));
  }

  async function handleAutoChainAfterExtraction(newInvoice: Invoice) {
    const invoiceSlice = [newInvoice, ...state.invoices].slice(0, 20);
    const reconRes = await runReconciliationWithAI(
      invoiceSlice,
      state.transactions,
      newInvoice.id
    );
    const rawRecons: ReconciliationResult[] = reconRes.matches.map((m, idx) => ({
      id: `rec-auto-${Date.now().toString(36)}-${idx}`,
      organizationId: state.organization.id,
      invoiceId: m.invoiceId || newInvoice.id,
      transactionId: m.transactionId || null,
      sourceDocLabel: truncateText(m.sourceDocLabel || newInvoice.invoiceNumber || 'Facture', 190),
      matchingDocLabel: truncateText(m.matchingDocLabel || 'Transaction', 190),
      expectedAmount: roundMillimes(Number(m.expectedAmount) || 0),
      actualAmount: roundMillimes(Number(m.actualAmount) || 0),
      differenceAmount: roundMillimes(Number(m.differenceAmount) || 0),
      confidenceScore: Math.min(100, Math.max(0, Number(m.confidenceScore) || 50)),
      status: sanitizeReconciliationStatus(m.status),
      explanation: truncateText(m.explanation || 'Rapprochement automatique post-OCR.', 950),
      createdAt: new Date().toISOString(),
    }));
    const uniqueRecons = deduplicateReconciliations(rawRecons, state.reconciliations);
    if (uniqueRecons.length > 0) {
      await handleAddReconciliations(
        uniqueRecons,
        reconRes.executionMs,
        truncateText(
          `Liaison auto [Agent 1 → Agent 2] sur ${newInvoice.invoiceNumber || newInvoice.id} : ${uniqueRecons.length} rapprochement(s).`,
          560
        )
      );
    }

    const combinedRecons = [...uniqueRecons, ...state.reconciliations];
    const anomalyRes = await runAnomalyDetectionWithAI(
      invoiceSlice,
      state.transactions,
      combinedRecons.slice(0, 15),
      newInvoice.id
    );
    const rawAnomalies: Anomaly[] = anomalyRes.anomalies.map((a, idx) => ({
      id: `an-auto-${Date.now().toString(36)}-${idx}`,
      organizationId: state.organization.id,
      invoiceId: a.invoiceId || newInvoice.id,
      anomalyType: truncateText(a.anomalyType || 'data_inconsistency', 95),
      severity: sanitizeAnomalySeverity(a.severity),
      referenceLabel: a.referenceLabel ? truncateText(a.referenceLabel, 190) : null,
      explanation: truncateText(a.explanation || 'Point de vigilance détecté automatiquement.', 950),
      isResolved: false,
      createdAt: new Date().toISOString(),
    }));
    const uniqueAnomalies = deduplicateAnomalies(rawAnomalies, state.anomalies);
    if (uniqueAnomalies.length > 0) {
      await handleAddAnomalies(
        uniqueAnomalies,
        anomalyRes.executionMs,
        truncateText(
          `Liaison auto [Agent 2 → Agent 3] sur ${newInvoice.invoiceNumber || newInvoice.id} : ${uniqueAnomalies.length} alerte(s).`,
          560
        )
      );
    }

    return {
      reconCount: uniqueRecons.length,
      anomalyCount: uniqueAnomalies.length,
    };
  }

  async function handleAddParty(e: React.FormEvent, type: 'suppliers' | 'clients') {
    e.preventDefault();
    if (!canEdit || !partyForm.name.trim()) return;
    setSavingParty(true);
    setActionError(null);
    const newParty: Party = {
      id: `${type === 'suppliers' ? 'sup' : 'cli'}-${Date.now().toString(36)}`,
      organizationId: state.organization.id,
      name: partyForm.name.trim(),
      taxId: partyForm.taxId.trim() || null,
      email: partyForm.email.trim() || null,
      phone: partyForm.phone.trim() || null,
      city: partyForm.city.trim() || 'Tunis',
      createdAt: new Date().toISOString(),
    };
    try {
      if (!isDemoMode) {
        await persistParty(state.organization.id, type, newParty);
      }
      setState((prev) => ({
        ...prev,
        suppliers: type === 'suppliers' ? [newParty, ...prev.suppliers] : prev.suppliers,
        customers: type === 'clients' ? [newParty, ...prev.customers] : prev.customers,
      }));
      setPartyForm({ name: '', taxId: '', email: '', phone: '', city: 'Tunis' });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Erreur ajout tiers');
    } finally {
      setSavingParty(false);
    }
  }

  async function handleAddTransaction(e: React.FormEvent) {
    e.preventDefault();
    if (!canEdit || !txForm.reference.trim() || !txForm.description.trim()) return;
    setSavingTx(true);
    setActionError(null);
    const tx: Transaction = {
      id: `tx-${Date.now().toString(36)}`,
      organizationId: state.organization.id,
      invoiceId: null,
      reference: txForm.reference.trim(),
      description: txForm.description.trim(),
      amount: roundMillimes(Number(txForm.amount) || 0),
      currency: 'TND',
      direction: txForm.direction,
      transactionDate: txForm.transactionDate || '2026-12-06',
      bankAccount: txForm.bankAccount.trim() || null,
      paymentMethod: txForm.paymentMethod,
      isReconciled: false,
      createdAt: new Date().toISOString(),
    };
    const auditRecord = makeAudit(
      'transaction.created',
      'transaction',
      tx.id,
      `Écriture ${formatPaymentMethodLabel(tx.paymentMethod)} ${tx.reference} (${formatTND(tx.amount)})`
    );
    try {
      if (!isDemoMode) {
        await persistTransaction(state.organization.id, tx, auditRecord);
      }
      setState((prev) => ({
        ...prev,
        transactions: [tx, ...prev.transactions],
        auditLogs: [auditRecord, ...prev.auditLogs],
      }));
      setTxForm({
        reference: '',
        description: '',
        amount: '',
        direction: 'debit',
        paymentMethod: 'virement',
        transactionDate: new Date().toISOString().slice(0, 10),
        bankAccount: '',
      });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Erreur ajout transaction');
    } finally {
      setSavingTx(false);
    }
  }

  async function handleImportBankTransactions(
    importedTxs: Transaction[],
    summary: { fileName: string; bankPreset: string; skippedCount: number }
  ) {
    if (!canEdit || importedTxs.length === 0) return;
    setActionError(null);
    setActionSuccess(null);

    const auditRecord = makeAudit(
      'transactions.bank_statement_imported',
      'transaction',
      importedTxs[0].id,
      `Import relevé ${summary.bankPreset.toUpperCase()} (${summary.fileName}) : ${importedTxs.length} transaction(s) ajoutée(s).`
    );

    if (!isDemoMode) {
      await persistTransactionsBatch(state.organization.id, importedTxs, auditRecord);
    }

    setState((prev) => ({
      ...prev,
      transactions: [...importedTxs, ...prev.transactions],
      auditLogs: [auditRecord, ...prev.auditLogs],
    }));

    setActionSuccess(
      `${importedTxs.length} transaction(s) importée(s) depuis ${summary.fileName}. Vous pouvez maintenant lancer le Rapprochement (Agent 2).`
    );
  }

  async function handleGenerateReport(e: React.FormEvent) {
    e.preventDefault();
    if (!canValidate || !reportForm.title.trim()) return;
    setSavingReport(true);
    setActionError(null);

    const sales = validatedInvoices.filter((i) => i.invoiceType === 'sale');
    const purchases = validatedInvoices.filter((i) => i.invoiceType === 'purchase');
    const totalRevenueTnd = roundMillimes(sales.reduce((acc, i) => acc + i.totalTtc, 0));
    const totalExpensesTnd = roundMillimes(
      purchases.reduce((acc, i) => acc + i.totalTtc, 0)
    );
    const vatCollected = sales.reduce((acc, i) => acc + i.vatAmount, 0);
    const vatDeductible = purchases.reduce((acc, i) => acc + i.vatAmount, 0);
    const netVatTnd = roundMillimes(vatCollected - vatDeductible);

    const report: FinancialReport = {
      id: `rep-${Date.now().toString(36)}`,
      organizationId: state.organization.id,
      title: reportForm.title.trim(),
      reportType: reportForm.reportType,
      periodLabel: reportForm.periodLabel.trim() || 'Décembre 2026',
      totalRevenueTnd,
      totalExpensesTnd,
      netVatTnd,
      createdAt: new Date().toISOString(),
    };

    try {
      if (!isDemoMode) {
        await persistReport(state.organization.id, report);
      }
      setState((prev) => ({
        ...prev,
        reports: [report, ...prev.reports],
      }));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Erreur création rapport');
    } finally {
      setSavingReport(false);
    }
  }

  async function handleAiNarrative() {
    setActionError(null);
    setGeneratingNarrative(true);
    try {
      const res = await generateFinancialNarrative(
        validatedInvoices,
        reportForm.periodLabel
      );
      setReportNarrative(res.summary);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Erreur synthèse financière IA');
    } finally {
      setGeneratingNarrative(false);
    }
  }

  async function handlePlanChange(plan: PlanId, billingCycle: 'monthly' | 'yearly') {
    if (!isOrgAdmin) return;
    setActionError(null);
    setActionSuccess(null);
    const spec = PLAN_CATALOG[plan];
    try {
      if (!isDemoMode) {
        await updateOrganizationPlan(state.organization.id, plan, billingCycle);
      }
      setState((prev) => ({
        ...prev,
        organization: {
          ...prev.organization,
          plan,
          billingCycle,
          monthlyDocLimit: spec.monthlyDocLimit,
          maxUsers: spec.maxUsers,
        },
      }));
      setActionSuccess(
        `Offre ${spec.name} (${billingCycle === 'yearly' ? 'annuel' : 'mensuel'}) sélectionnée — cliquez sur « Payer et activer l’abonnement » pour régler.`
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Erreur mise à jour plan');
    }
  }

  async function handleSubscriptionPaymentMethodChange(
    method: SubscriptionPaymentMethod
  ) {
    if (!isOrgAdmin) return;
    setActionError(null);
    setActionSuccess(null);
    const auditRecord = makeAudit(
      'organization.payment_method_updated',
      'organization',
      state.organization.id,
      `Mode de paiement abonnement mis à jour : ${formatSubscriptionPaymentMethodLabel(method)}`
    );
    try {
      if (!isDemoMode) {
        await updateOrganizationPaymentMethod(state.organization.id, method);
      }
      setState((prev) => ({
        ...prev,
        organization: {
          ...prev.organization,
          subscriptionPaymentMethod: method,
        },
        auditLogs: [auditRecord, ...prev.auditLogs],
      }));
      setActionSuccess(
        `Mode de paiement « ${formatSubscriptionPaymentMethodLabel(method)} » sélectionné.`
      );
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Erreur mise à jour mode de paiement'
      );
    }
  }

  async function handleSubscriptionCheckoutSuccess(
    result: SubscriptionPaymentApiResult
  ) {
    setActionError(null);
    const paymentRecord: SubscriptionPayment = {
      id: result.paymentId,
      organizationId: state.organization.id,
      plan: result.plan,
      billingCycle: result.billingCycle,
      paymentMethod: result.paymentMethod,
      amountTnd: result.amountTnd,
      currency: 'TND',
      status: result.status,
      reference: result.reference,
      maskedAccount: result.maskedAccount,
      paidBy: currentUser.uid,
      createdAt: new Date().toISOString(),
    };
    const nextStatus = result.status === 'paid' ? 'active' : 'pending_verification';
    const auditRecord = makeAudit(
      'subscription.payment_recorded',
      'organization',
      state.organization.id,
      `Paiement abonnement ${PLAN_CATALOG[result.plan].name} (${formatTND(result.amountTnd)}) via ${formatSubscriptionPaymentMethodLabel(result.paymentMethod)} — Réf. ${result.reference}`
    );
    if (!isDemoMode) {
      await persistSubscriptionPayment(
        state.organization.id,
        paymentRecord,
        {
          plan: result.plan,
          billingCycle: result.billingCycle,
          subscriptionStatus: nextStatus,
          subscriptionPaymentMethod: result.paymentMethod,
          monthlyDocLimit: result.monthlyDocLimit,
          maxUsers: result.maxUsers,
        },
        auditRecord
      );
    }
    setState((prev) => ({
      ...prev,
      organization: {
        ...prev.organization,
        plan: result.plan,
        billingCycle: result.billingCycle,
        subscriptionStatus: nextStatus,
        subscriptionPaymentMethod: result.paymentMethod,
        monthlyDocLimit: result.monthlyDocLimit,
        maxUsers: result.maxUsers,
      },
      subscriptionPayments: [paymentRecord, ...prev.subscriptionPayments],
      auditLogs: [auditRecord, ...prev.auditLogs],
    }));
    setActionSuccess(
      result.status === 'paid'
        ? `Paiement confirmé (${formatTND(result.amountTnd)}) · Réf. ${result.reference} · Plan ${PLAN_CATALOG[result.plan].name} actif.`
        : `Ordre de paiement enregistré (${formatTND(result.amountTnd)}) · Réf. ${result.reference} · En attente de vérification bancaire.`
    );
  }

  async function handleInvoicePaymentModalSuccess(
    result: InvoicePaymentApiResult,
    meta: { paymentDate: string; bankAccount: string }
  ) {
    if (!payingInvoice) return;
    setActionError(null);
    const partyLabel =
      payingInvoice.supplierName || payingInvoice.customerName || 'Tiers';
    const tx: Transaction = {
      id: `tx-pay-${Date.now().toString(36)}`,
      organizationId: state.organization.id,
      invoiceId: payingInvoice.id,
      reference: result.reference,
      description: `Règlement facture ${payingInvoice.invoiceNumber || payingInvoice.id} — ${partyLabel}`,
      amount: result.amountTnd,
      currency: 'TND',
      direction: payingInvoice.invoiceType === 'purchase' ? 'debit' : 'credit',
      transactionDate: meta.paymentDate || new Date().toISOString().slice(0, 10),
      bankAccount: meta.bankAccount.trim() || null,
      paymentMethod: result.paymentMethod,
      isReconciled: true,
      createdAt: new Date().toISOString(),
    };
    const auditRecord = makeAudit(
      'invoice.payment_settled',
      'invoice',
      payingInvoice.id,
      `Règlement ${formatTND(result.amountTnd)} (${formatPaymentMethodLabel(result.paymentMethod)}) sur ${payingInvoice.invoiceNumber || payingInvoice.id} — Réf. ${result.reference}`
    );

    if (!isDemoMode) {
      await persistInvoicePaymentAndTransaction(
        state.organization.id,
        payingInvoice.id,
        {
          paymentStatus: result.paymentStatus,
          paymentMethod: result.paymentMethod,
        },
        tx,
        auditRecord
      );
    }

    setState((prev) => ({
      ...prev,
      invoices: prev.invoices.map((inv) =>
        inv.id === payingInvoice.id
          ? {
              ...inv,
              paymentStatus: result.paymentStatus,
              paymentMethod: result.paymentMethod,
            }
          : inv
      ),
      transactions: [tx, ...prev.transactions],
      auditLogs: [auditRecord, ...prev.auditLogs],
    }));
    setActionSuccess(
      `Règlement enregistré : ${formatTND(result.amountTnd)} sur ${payingInvoice.invoiceNumber || payingInvoice.id} (Réf. ${result.reference}).`
    );
    setPayingInvoice(null);
  }

  async function handleMemberRoleChange(member: OrgMember, role: OrgRole) {
    if (!isOrgAdmin || member.uid === currentUser.uid) return;
    setActionError(null);
    const auditRecord = makeAudit(
      'member.role_updated',
      'member',
      member.uid,
      `Rôle de ${member.email} modifié vers ${role}`
    );
    try {
      if (!isDemoMode) {
        await persistMemberUpdate(
          state.organization.id,
          member.uid,
          { role, isActive: member.isActive, fullName: member.fullName },
          auditRecord
        );
      }
      setState((prev) => ({
        ...prev,
        members: prev.members.map((m) =>
          m.uid === member.uid ? { ...m, role } : m
        ),
        auditLogs: [auditRecord, ...prev.auditLogs],
      }));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Erreur mise à jour rôle');
    }
  }

  const filteredInvoices = state.invoices.filter((inv) => {
    const matchType =
      invoiceTypeFilter === 'all' || inv.invoiceType === invoiceTypeFilter;
    const matchVal =
      invoiceValidationFilter === 'all' ||
      inv.validationStatus === invoiceValidationFilter;
    const invMethod = inv.paymentMethod ?? 'non_specifie';
    const matchMethod =
      invoicePaymentMethodFilter === 'all' ||
      invMethod === invoicePaymentMethodFilter;
    const q = invoiceSearch.trim().toLowerCase();
    const matchSearch =
      !q ||
      (inv.invoiceNumber || '').toLowerCase().includes(q) ||
      (inv.supplierName || '').toLowerCase().includes(q) ||
      (inv.customerName || '').toLowerCase().includes(q);
    return matchType && matchVal && matchMethod && matchSearch;
  });

  const maxChartTnd = Math.max(
    1000,
    ...kpis.monthlyOverview.map((m) => Math.max(m.purchasesTnd, m.salesTnd))
  );

  return (
    <div className="flex min-h-screen bg-[#060B1A] text-slate-100">
      {/* MOBILE OVERLAY SIDEBAR */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/75 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-slate-800/80 bg-[#070D20] transition-transform lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-800/80 px-5 py-4">
          <div>
            <p className="font-display text-sm font-bold tracking-tight text-white">
              Accounting AI
            </p>
            <p className="text-xs text-sky-400 truncate max-w-[168px]">
              {state.organization.name}
            </p>
          </div>
          <button
            type="button"
            aria-label="Fermer le menu"
            onClick={() => setMobileMenuOpen(false)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {SIDEBAR_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeModule === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveModule(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  active
                    ? 'bg-blue-600/20 text-white border border-blue-500/30'
                    : 'text-slate-400 hover:bg-slate-900/70 hover:text-slate-200'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className={`h-4 w-4 ${active ? 'text-sky-400' : 'text-slate-500'}`} />
                  {item.label}
                </span>
                {item.id === 'documents' && kpis.pendingValidationsCount > 0 && (
                  <span className="font-mono-tabular text-xs font-semibold text-amber-300">
                    {kpis.pendingValidationsCount}
                  </span>
                )}
                {item.id === 'anomalies' && kpis.openAnomaliesCount > 0 && (
                  <span className="font-mono-tabular text-xs font-semibold text-rose-400">
                    {kpis.openAnomaliesCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-800/80 p-4 text-xs text-slate-400 space-y-2.5">
          <div>
            <p className="font-medium text-slate-200 truncate">{currentUser.displayName}</p>
            <p className="text-slate-400">
              Rôle : {currentRole} · Plan {state.organization.plan}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={onExitToLanding}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-300 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Accueil
            </button>
            {onSwitchOrg && (
              <button
                type="button"
                onClick={onSwitchOrg}
                className="rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs text-sky-300 hover:text-white"
              >
                Organisations
              </button>
            )}
            {onSignOut && (
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs text-rose-300 hover:text-white"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-slate-500">
            <button
              type="button"
              onClick={() => setLegalTab('mentions')}
              className="hover:text-sky-300 transition"
            >
              Mentions légales
            </button>
            <span>·</span>
            <button
              type="button"
              onClick={() => setLegalTab('cgu')}
              className="hover:text-sky-300 transition"
            >
              CGU
            </button>
            <span>·</span>
            <button
              type="button"
              onClick={() => setLegalTab('privacy')}
              className="hover:text-sky-300 transition"
            >
              INPDP / RGPD
            </button>
          </div>
        </div>
      </aside>

      {/* MAIN WORKSPACE CONTENT */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-slate-800/80 bg-[#060B1A]/90 px-6 py-3.5 backdrop-blur-xl">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Ouvrir la navigation"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg border border-slate-800 p-2 text-slate-300 hover:bg-slate-900 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <p className="text-xs text-slate-400 truncate">
                {state.organization.name} · {state.organization.city}
                {state.organization.taxId ? ` · MF ${state.organization.taxId}` : ''}
                {isDemoMode ? ' · Session locale' : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <ThemeToggle theme={theme} onToggle={onToggleTheme} />
            <button
              type="button"
              onClick={() => setActiveModule('documents')}
              className="rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90 transition whitespace-nowrap"
            >
              Importer facture
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-6 space-y-6">
          {actionError && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
              <span>{actionError}</span>
              <button
                type="button"
                onClick={() => setActionError(null)}
                className="text-xs underline"
              >
                Fermer
              </button>
            </div>
          )}
          {actionSuccess && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-sm text-emerald-200">
              <span className="inline-flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                {actionSuccess}
              </span>
              <button
                type="button"
                onClick={() => setActionSuccess(null)}
                className="text-xs underline"
              >
                Fermer
              </button>
            </div>
          )}

          {/* 1. DASHBOARD */}
          {activeModule === 'dashboard' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-bold text-white">
                    Tableau de Bord Comptable (TND)
                  </h1>
                  <p className="mt-1 text-sm text-slate-400">
                    Les totaux financiers incluent uniquement les factures validées humainement.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveModule('agents')}
                    className="rounded-xl border border-blue-500/40 bg-blue-600/15 px-3.5 py-2 text-xs font-medium text-sky-300 hover:bg-blue-600/25"
                  >
                    Workflow Agents IA
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveModule('reconciliation')}
                    className="rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
                  >
                    Rapprochement IA
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveModule('assistant')}
                    className="rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-medium text-sky-300 hover:bg-slate-800"
                  >
                    Assistant Derja / FR
                  </button>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div className="glass-surface rounded-2xl p-5">
                  <p className="text-xs text-slate-400">Total achats validés</p>
                  <p className="mt-2 font-mono-tabular text-2xl font-bold text-white">
                    {formatTND(kpis.totalPurchasesTnd)}
                  </p>
                </div>
                <div className="glass-surface rounded-2xl p-5">
                  <p className="text-xs text-slate-400">Total ventes validées</p>
                  <p className="mt-2 font-mono-tabular text-2xl font-bold text-emerald-400">
                    {formatTND(kpis.totalSalesTnd)}
                  </p>
                </div>
                <div className="glass-surface rounded-2xl p-5">
                  <p className="text-xs text-slate-400">
                    Factures impayées validées ({kpis.unpaidInvoicesCount})
                  </p>
                  <p className="mt-2 font-mono-tabular text-2xl font-bold text-amber-300">
                    {formatTND(kpis.unpaidInvoicesTnd)}
                  </p>
                </div>
                <div className="glass-surface rounded-2xl p-5">
                  <p className="text-xs text-slate-400">Factures traitées</p>
                  <p className="mt-2 font-mono-tabular text-2xl font-bold text-white">
                    {kpis.totalInvoicesProcessed}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveModule('documents')}
                  className="glass-surface rounded-2xl p-5 text-left hover:border-amber-400/50 transition"
                >
                  <p className="text-xs text-slate-400">Validations en attente</p>
                  <p className="mt-2 font-mono-tabular text-2xl font-bold text-amber-300">
                    {kpis.pendingValidationsCount}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveModule('anomalies')}
                  className="glass-surface rounded-2xl p-5 text-left hover:border-rose-400/50 transition"
                >
                  <p className="text-xs text-slate-400">Anomalies ouvertes</p>
                  <p className="mt-2 font-mono-tabular text-2xl font-bold text-rose-400">
                    {kpis.openAnomaliesCount}
                  </p>
                </button>
              </div>

              <div className="grid gap-6 lg:grid-cols-12">
                <div className="glass-surface rounded-2xl p-6 lg:col-span-7">
                  <h2 className="text-base font-semibold text-white">
                    Aperçu financier mensuel (TND validés)
                  </h2>
                  <p className="mt-1 text-xs text-slate-400">
                    Comparatif achats vs ventes par mois sur pièces vérifiées.
                  </p>

                  {kpis.monthlyOverview.length === 0 ? (
                    <p className="mt-8 text-sm text-slate-400">
                      Aucune facture validée sur la période.
                    </p>
                  ) : (
                    <div className="mt-6 space-y-5">
                      {kpis.monthlyOverview.map((m) => (
                        <div key={m.month} className="space-y-2">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-slate-200">{m.month}</span>
                            <span className="font-mono-tabular text-slate-400">
                              Achats : {formatTND(m.purchasesTnd)} · Ventes :{' '}
                              {formatTND(m.salesTnd)}
                            </span>
                          </div>
                          <div className="space-y-1.5">
                            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-900">
                              <div
                                className="h-full rounded-full bg-sky-500"
                                style={{
                                  width: `${Math.min(100, (m.purchasesTnd / maxChartTnd) * 100)}%`,
                                }}
                              />
                            </div>
                            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-900">
                              <div
                                className="h-full rounded-full bg-emerald-500"
                                style={{
                                  width: `${Math.min(100, (m.salesTnd / maxChartTnd) * 100)}%`,
                                }}
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="glass-surface rounded-2xl p-6 lg:col-span-5">
                  <h2 className="text-base font-semibold text-white">Activité récente</h2>
                  <div className="mt-4 space-y-3">
                    {state.auditLogs.slice(0, 6).map((log) => (
                      <div
                        key={log.id}
                        className="rounded-xl border border-slate-800/80 bg-slate-950/50 p-3 text-xs"
                      >
                        <p className="font-medium text-sky-300">{log.action}</p>
                        <p className="mt-1 text-slate-200">{log.details || log.resourceType}</p>
                      </div>
                    ))}
                    {state.auditLogs.length === 0 && (
                      <p className="text-sm text-slate-400">Aucune action enregistrée.</p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 2. AI AGENTS */}
          {activeModule === 'agents' && (
            <MultiAgentPipelineView
              orgId={state.organization.id}
              orgName={state.organization.name}
              canEdit={canEdit}
              documents={state.documents}
              invoices={state.invoices}
              suppliers={state.suppliers}
              customers={state.customers}
              transactions={state.transactions}
              reconciliations={state.reconciliations}
              anomalies={state.anomalies}
              agentTasks={state.agentTasks}
              onNavigate={setActiveModule}
              onAddReconciliations={handleAddReconciliations}
              onAddAnomalies={handleAddAnomalies}
              onAddAgentTask={handleAddAgentTask}
            />
          )}

          {/* 3. DOCUMENTS */}
          {activeModule === 'documents' && (
            <DocumentUploadView
              orgId={state.organization.id}
              orgName={state.organization.name}
              userId={currentUser.uid}
              role={currentRole}
              documents={state.documents}
              invoices={state.invoices}
              onDocumentProcessed={handleDocumentProcessed}
              onAutoChainAfterExtraction={handleAutoChainAfterExtraction}
              onValidateInvoice={handleValidateInvoice}
            />
          )}

          {/* 4. INVOICES */}
          {activeModule === 'invoices' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-bold text-white">
                    Registre des Factures (TND)
                  </h1>
                  <p className="mt-1 text-sm text-slate-400">
                    Achats, ventes, TVA tunisienne et statut de validation comptable.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    exportInvoicesToExcel(filteredInvoices, state.organization.name)
                  }
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
                >
                  <FileSpreadsheet className="h-4 w-4 text-emerald-400" />
                  Exporter Excel
                </button>
              </div>

              <div className="glass-surface flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
                <input
                  value={invoiceSearch}
                  onChange={(e) => setInvoiceSearch(e.target.value)}
                  placeholder="Rechercher par numéro, fournisseur ou client..."
                  className="w-full max-w-xs rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs text-white"
                />
                <div className="flex flex-wrap gap-2">
                  <select
                    value={invoiceTypeFilter}
                    onChange={(e) =>
                      setInvoiceTypeFilter(e.target.value as 'all' | 'purchase' | 'sale')
                    }
                    className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                  >
                    <option value="all">Tous types</option>
                    <option value="purchase">Achats</option>
                    <option value="sale">Ventes</option>
                  </select>
                  <select
                    aria-label="Filtrer par statut de validation"
                    value={invoiceValidationFilter}
                    onChange={(e) =>
                      setInvoiceValidationFilter(
                        e.target.value as
                          | 'all'
                          | 'pending_validation'
                          | 'validated'
                          | 'rejected'
                      )
                    }
                    className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                  >
                    <option value="all">Tous statuts</option>
                    <option value="validated">Validées</option>
                    <option value="pending_validation">En attente</option>
                    <option value="rejected">Rejetées</option>
                  </select>
                  <select
                    aria-label="Filtrer par mode de paiement"
                    value={invoicePaymentMethodFilter}
                    onChange={(e) =>
                      setInvoicePaymentMethodFilter(
                        e.target.value as 'all' | PaymentMethod
                      )
                    }
                    className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                  >
                    <option value="all">Tous modes de paiement</option>
                    {PAYMENT_METHOD_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="glass-surface overflow-x-auto rounded-2xl p-5">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-800 text-xs text-slate-400">
                    <tr>
                      <th className="py-3 pr-4">N° Facture</th>
                      <th className="py-3 px-4">Type</th>
                      <th className="py-3 px-4">Tiers</th>
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4 text-right">HT</th>
                      <th className="py-3 px-4 text-right">TVA</th>
                      <th className="py-3 px-4 text-right">TTC</th>
                      <th className="py-3 px-4">Validation</th>
                      <th className="py-3 px-4">Mode de paiement</th>
                      <th className="py-3 pl-4">Paiement</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {filteredInvoices.map((inv) => (
                      <tr key={inv.id} className="hover:bg-slate-900/40">
                        <td className="py-3 pr-4 font-mono-tabular font-medium text-white">
                          {inv.invoiceNumber || '-'}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-300">
                          {inv.invoiceType === 'purchase' ? 'Achat' : 'Vente'}
                        </td>
                        <td className="py-3 px-4 text-slate-200">
                          {inv.supplierName || inv.customerName || '-'}
                        </td>
                        <td className="py-3 px-4 font-mono-tabular text-xs text-slate-400">
                          {inv.invoiceDate || '-'}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-tabular text-xs text-slate-300">
                          {formatTND(inv.subtotalHt)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-tabular text-xs text-slate-300">
                          {formatTND(inv.vatAmount)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-tabular font-semibold text-sky-300">
                          {formatTND(inv.totalTtc)}
                        </td>
                        <td className="py-3 px-4 text-xs">
                          {inv.validationStatus === 'pending_validation' ? (
                            <button
                              type="button"
                              onClick={() => setActiveModule('documents')}
                              className="text-amber-300 hover:underline"
                            >
                              À valider
                            </button>
                          ) : (
                            <span
                              className={
                                inv.validationStatus === 'validated'
                                  ? 'text-emerald-400'
                                  : 'text-rose-400'
                              }
                            >
                              {inv.validationStatus}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs">
                          {inv.validationStatus === 'validated' && canValidate ? (
                            <select
                              aria-label={`Mode de paiement ${inv.invoiceNumber || inv.id}`}
                              value={inv.paymentMethod ?? 'non_specifie'}
                              onChange={(e) =>
                                void handleUpdateInvoicePayment(inv.id, {
                                  paymentMethod: e.target.value as PaymentMethod,
                                })
                              }
                              className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white"
                            >
                              {PAYMENT_METHOD_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.shortLabel}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="text-slate-300">
                              {formatPaymentMethodLabel(inv.paymentMethod)}
                            </span>
                          )}
                        </td>
                        <td className="py-3 pl-4 text-xs">
                          {inv.validationStatus === 'validated' && canValidate ? (
                            <div className="flex items-center gap-2">
                              <select
                                aria-label={`Statut paiement ${inv.invoiceNumber || inv.id}`}
                                value={inv.paymentStatus}
                                onChange={(e) =>
                                  void handleUpdateInvoicePayment(inv.id, {
                                    paymentStatus: e.target.value as PaymentStatus,
                                  })
                                }
                                className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white"
                              >
                                <option value="unpaid">Impayée</option>
                                <option value="partial">Partielle</option>
                                <option value="paid">Payée</option>
                              </select>
                              {inv.paymentStatus !== 'paid' && (
                                <button
                                  type="button"
                                  onClick={() => setPayingInvoice(inv)}
                                  className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500"
                                >
                                  Payer
                                </button>
                              )}
                            </div>
                          ) : (
                            <span className="text-slate-400">{inv.paymentStatus}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                    {filteredInvoices.length === 0 && (
                      <tr>
                        <td colSpan={10} className="py-10 text-center text-sm text-slate-400">
                          Aucune facture enregistrée pour le moment. Importez votre première facture dans l’onglet Documents.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 5 & 6. SUPPLIERS & CUSTOMERS */}
          {(activeModule === 'suppliers' || activeModule === 'customers') && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-bold text-white">
                  {activeModule === 'suppliers'
                    ? 'Fournisseurs'
                    : 'Clients'}
                </h1>
                <p className="mt-1 text-sm text-slate-400">
                  Référentiel des tiers tunisiens avec matricule fiscal et coordonnées.
                </p>
              </div>

              {canEdit && (
                <form
                  onSubmit={(e) =>
                    void handleAddParty(
                      e,
                      activeModule === 'suppliers' ? 'suppliers' : 'clients'
                    )
                  }
                  className="glass-surface grid gap-3 rounded-2xl p-5 sm:grid-cols-2 lg:grid-cols-6"
                >
                  <input
                    required
                    value={partyForm.name}
                    onChange={(e) =>
                      setPartyForm({ ...partyForm, name: e.target.value })
                    }
                    placeholder="Raison sociale"
                    className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white lg:col-span-2"
                  />
                  <input
                    value={partyForm.taxId}
                    onChange={(e) =>
                      setPartyForm({ ...partyForm, taxId: e.target.value })
                    }
                    placeholder="Matricule Fiscal"
                    className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-mono-tabular text-xs text-white"
                  />
                  <input
                    value={partyForm.email}
                    onChange={(e) =>
                      setPartyForm({ ...partyForm, email: e.target.value })
                    }
                    placeholder="Email"
                    className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                  />
                  <input
                    value={partyForm.city}
                    onChange={(e) =>
                      setPartyForm({ ...partyForm, city: e.target.value })
                    }
                    placeholder="Ville"
                    className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                  />
                  <button
                    type="submit"
                    disabled={savingParty}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Ajouter
                  </button>
                </form>
              )}

              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {(activeModule === 'suppliers' ? state.suppliers : state.customers).map(
                  (party) => (
                    <div key={party.id} className="glass-surface rounded-2xl p-5">
                      <h2 className="text-base font-semibold text-white">{party.name}</h2>
                      <p className="mt-1 font-mono-tabular text-xs text-sky-300">
                        MF : {party.taxId || 'Non renseigné'}
                      </p>
                      <p className="mt-3 text-xs text-slate-400">
                        {party.city || 'Tunisie'} · {party.email || '-'} ·{' '}
                        {party.phone || '-'}
                      </p>
                    </div>
                  )
                )}
                {(activeModule === 'suppliers' ? state.suppliers : state.customers).length === 0 && (
                  <div className="glass-surface rounded-2xl p-6 text-sm text-slate-400 md:col-span-2 lg:col-span-3">
                    {activeModule === 'suppliers'
                      ? 'Aucun fournisseur enregistré pour le moment.'
                      : 'Aucun client enregistré pour le moment.'}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 7. TRANSACTIONS */}
          {activeModule === 'transactions' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-bold text-white">
                    Transactions Bancaires (TND)
                  </h1>
                  <p className="mt-1 text-sm text-slate-400">
                    Relevés bancaires (BIAT, Attijari, BNA, Amen Bank) utilisés par l’Agent 2 pour le rapprochement automatique.
                  </p>
                </div>
                {canEdit && (
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setShowBankImportModal(true)}
                      className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5" />
                      Importer relevé CSV / Excel
                    </button>
                    {state.transactions.some((tx) => !tx.isReconciled) && (
                      <button
                        type="button"
                        onClick={() => setActiveModule('reconciliation')}
                        className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-sky-300 hover:bg-slate-800"
                      >
                        <GitCompare className="h-3.5 w-3.5" />
                        Rapprocher (Agent 2)
                      </button>
                    )}
                  </div>
                )}
              </div>

              {canEdit && (
                <form
                  onSubmit={(e) => void handleAddTransaction(e)}
                  className="glass-surface grid gap-3 rounded-2xl p-5 sm:grid-cols-2 lg:grid-cols-12"
                >
                  <input
                    required
                    value={txForm.reference}
                    onChange={(e) =>
                      setTxForm({ ...txForm, reference: e.target.value })
                    }
                    placeholder="Référence paiement"
                    className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-mono-tabular text-xs text-white lg:col-span-3"
                  />
                  <input
                    required
                    value={txForm.description}
                    onChange={(e) =>
                      setTxForm({ ...txForm, description: e.target.value })
                    }
                    placeholder="Libellé bancaire"
                    className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white sm:col-span-2 lg:col-span-6"
                  />
                  <input
                    required
                    type="number"
                    step="0.001"
                    value={txForm.amount}
                    onChange={(e) => setTxForm({ ...txForm, amount: e.target.value })}
                    placeholder="Montant TND"
                    className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-mono-tabular text-xs text-white lg:col-span-3"
                  />
                  <select
                    aria-label="Sens de la transaction"
                    value={txForm.direction}
                    onChange={(e) =>
                      setTxForm({
                        ...txForm,
                        direction: e.target.value as 'debit' | 'credit',
                      })
                    }
                    className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white lg:col-span-4"
                  >
                    <option value="debit">Débit (Sortie)</option>
                    <option value="credit">Crédit (Entrée)</option>
                  </select>
                  <select
                    aria-label="Mode de paiement transaction"
                    value={txForm.paymentMethod}
                    onChange={(e) =>
                      setTxForm({
                        ...txForm,
                        paymentMethod: e.target.value as PaymentMethod,
                      })
                    }
                    className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white lg:col-span-5"
                  >
                    {PAYMENT_METHOD_OPTIONS.filter((o) => o.value !== 'non_specifie').map(
                      (opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      )
                    )}
                  </select>
                  <button
                    type="submit"
                    disabled={savingTx}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50 sm:col-span-2 lg:col-span-3"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Enregistrer
                  </button>
                </form>
              )}

              <div className="glass-surface overflow-x-auto rounded-2xl p-5">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-800 text-xs text-slate-400">
                    <tr>
                      <th className="py-3 pr-4">Date</th>
                      <th className="py-3 px-4">Référence</th>
                      <th className="py-3 px-4">Libellé</th>
                      <th className="py-3 px-4">Mode de paiement</th>
                      <th className="py-3 px-4">Compte</th>
                      <th className="py-3 px-4 text-right">Montant</th>
                      <th className="py-3 pl-4">Statut</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {state.transactions.map((tx) => (
                      <tr key={tx.id}>
                        <td className="py-3 pr-4 font-mono-tabular text-xs text-slate-400">
                          {tx.transactionDate}
                        </td>
                        <td className="py-3 px-4 font-mono-tabular text-xs text-white">
                          {tx.reference}
                        </td>
                        <td className="py-3 px-4 text-slate-200">{tx.description}</td>
                        <td className="py-3 px-4 text-xs text-sky-300">
                          {formatPaymentMethodLabel(tx.paymentMethod)}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-400">
                          {tx.bankAccount || '-'}
                        </td>
                        <td
                          className={`py-3 px-4 text-right font-mono-tabular font-semibold ${
                            tx.direction === 'credit'
                              ? 'text-emerald-400'
                              : 'text-slate-200'
                          }`}
                        >
                          {tx.direction === 'credit' ? '+' : '-'}
                          {formatTND(tx.amount)}
                        </td>
                        <td className="py-3 pl-4 text-xs">
                          <span
                            className={
                              tx.isReconciled ? 'text-emerald-400' : 'text-amber-300'
                            }
                          >
                            {tx.isReconciled ? 'Rapproché' : 'À rapprocher'}
                          </span>
                        </td>
                      </tr>
                    ))}
                    {state.transactions.length === 0 && (
                      <tr>
                        <td colSpan={7} className="py-10 text-center text-sm text-slate-400">
                          Aucune transaction bancaire enregistrée pour le moment.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 8. RECONCILIATION */}
          {activeModule === 'reconciliation' && (
            <ReconciliationView
              orgId={state.organization.id}
              role={currentRole}
              invoices={state.invoices}
              transactions={state.transactions}
              reconciliations={state.reconciliations}
              onUpdateReconciliation={handleUpdateReconciliation}
              onAddReconciliations={(items) => void handleAddReconciliations(items)}
            />
          )}

          {/* 9. ANOMALIES */}
          {activeModule === 'anomalies' && (
            <AnomaliesView
              orgId={state.organization.id}
              role={currentRole}
              invoices={state.invoices}
              transactions={state.transactions}
              anomalies={state.anomalies}
              onResolveAnomaly={handleResolveAnomaly}
              onAddAnomalies={(items) => void handleAddAnomalies(items)}
            />
          )}

          {/* 10. REPORTS */}
          {activeModule === 'reports' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-bold text-white">
                    Rapports Financiers & TVA (Agent 5)
                  </h1>
                  <p className="mt-1 text-sm text-slate-400">
                    Calculs effectués exclusivement à partir de {validatedInvoices.length} facture(s) validée(s).
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={generatingNarrative}
                    onClick={() => void handleAiNarrative()}
                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                  >
                    {generatingNarrative ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Sparkles className="h-4 w-4" />
                    )}
                    Synthèse financière IA
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      exportInvoicesToExcel(validatedInvoices, state.organization.name)
                    }
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
                  >
                    <Download className="h-4 w-4" />
                    Excel validé
                  </button>
                </div>
              </div>

              {reportNarrative && (
                <div className="glass-surface rounded-2xl p-6">
                  <h2 className="text-sm font-semibold text-sky-300">
                    Note de synthèse générée par Agent 5
                  </h2>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-200">
                    {reportNarrative}
                  </p>
                </div>
              )}

              {canValidate && (
                <form
                  onSubmit={(e) => void handleGenerateReport(e)}
                  className="glass-surface grid gap-3 rounded-2xl p-5 sm:grid-cols-2 lg:grid-cols-4"
                >
                  <input
                    required
                    value={reportForm.title}
                    onChange={(e) =>
                      setReportForm({ ...reportForm, title: e.target.value })
                    }
                    placeholder="Titre du rapport"
                    className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white lg:col-span-2"
                  />
                  <input
                    required
                    value={reportForm.periodLabel}
                    onChange={(e) =>
                      setReportForm({ ...reportForm, periodLabel: e.target.value })
                    }
                    placeholder="Période (ex: Décembre 2026)"
                    className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                  />
                  <button
                    type="submit"
                    disabled={savingReport}
                    className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
                  >
                    {savingReport ? 'Calcul...' : 'Générer rapport TND'}
                  </button>
                </form>
              )}

              <div className="grid gap-4 md:grid-cols-2">
                {state.reports.map((rep) => (
                  <div key={rep.id} className="glass-surface rounded-2xl p-6">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <h2 className="text-base font-semibold text-white">{rep.title}</h2>
                        <p className="mt-1 text-xs text-slate-400">
                          Période : {rep.periodLabel} · Type : {rep.reportType}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          exportReportToPdf(
                            rep,
                            state.organization.name,
                            validatedInvoices,
                            reportNarrative ?? undefined
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-sky-300 hover:bg-slate-800"
                      >
                        <Download className="h-3.5 w-3.5" /> PDF
                      </button>
                    </div>
                    <div className="mt-4 grid grid-cols-3 gap-3 border-t border-slate-800 pt-4 text-xs">
                      <div>
                        <p className="text-slate-400">Revenus</p>
                        <p className="mt-1 font-mono-tabular font-semibold text-emerald-400">
                          {formatTND(rep.totalRevenueTnd)}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-400">Dépenses</p>
                        <p className="mt-1 font-mono-tabular font-semibold text-white">
                          {formatTND(rep.totalExpensesTnd)}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-400">TVA Nette</p>
                        <p className="mt-1 font-mono-tabular font-semibold text-sky-300">
                          {formatTND(rep.netVatTnd)}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
                {state.reports.length === 0 && (
                  <div className="glass-surface rounded-2xl p-6 text-sm text-slate-400 md:col-span-2">
                    Aucun rapport financier généré pour le moment. Validez vos factures puis créez votre première synthèse TND ci-dessus.
                  </div>
                )}
              </div>

              {/* TABLEAU RÉCAPITULATIF MENSUEL TVA & RETENUE À LA SOURCE */}
              <div className="glass-surface rounded-2xl p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <h2 className="text-lg font-semibold text-white">
                      Tableau récapitulatif mensuel TVA &amp; Retenue à la Source (Tunisie)
                    </h2>
                    <p className="mt-1 text-xs text-slate-400">
                      Ventilation mensuelle par taux (19 %, 13 %, 7 %), timbre fiscal et retenue à la source sur achats validés &ge; seuil TTC.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <label className="flex items-center gap-2 text-xs text-slate-300">
                      <span>Taux RS :</span>
                      <select
                        aria-label="Taux de retenue à la source"
                        value={rsRatePct}
                        onChange={(e) =>
                          setRsRatePct(Number(e.target.value) as WithholdingTaxRate)
                        }
                        className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                      >
                        {WITHHOLDING_TAX_OPTIONS.map((opt) => (
                          <option key={opt.rate} value={opt.rate}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="flex items-center gap-1.5 text-xs text-slate-300">
                      <span>Seuil TTC :</span>
                      <input
                        aria-label="Seuil TTC Retenue à la Source"
                        type="number"
                        min={0}
                        step={100}
                        value={rsThresholdTnd}
                        onChange={(e) =>
                          setRsThresholdTnd(Math.max(0, Number(e.target.value) || 0))
                        }
                        className="w-24 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-mono-tabular text-white"
                      />
                    </label>
                    <button
                      type="button"
                      disabled={monthlyTaxSummary.rows.length === 0}
                      onClick={() =>
                        exportMonthlyTaxSummaryToExcel(
                          monthlyTaxSummary,
                          state.organization.name
                        )
                      }
                      className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-medium text-sky-300 hover:bg-slate-800 disabled:opacity-40"
                    >
                      <FileSpreadsheet className="h-4 w-4" />
                      Exporter TVA &amp; RS (Excel)
                    </button>
                  </div>
                </div>

                {monthlyTaxSummary.rows.length === 0 ? (
                  <p className="text-sm text-slate-400">
                    Aucune facture validée avec date exploitable pour calculer la déclaration mensuelle.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-800 text-slate-400">
                        <tr>
                          <th className="py-2.5 pr-3">Mois</th>
                          <th className="py-2.5 px-3 text-right">Ventes HT</th>
                          <th className="py-2.5 px-3 text-right">TVA Collectée (19/13/7%)</th>
                          <th className="py-2.5 px-3 text-right">TVA Déductible</th>
                          <th className="py-2.5 px-3 text-right">TVA Nette / Crédit</th>
                          <th className="py-2.5 px-3 text-right">Timbre Fiscal</th>
                          <th className="py-2.5 px-3 text-right">Base RS (&ge; {rsThresholdTnd} TND)</th>
                          <th className="py-2.5 pl-3 text-right">Retenue Source ({rsRatePct}%)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70">
                        {monthlyTaxSummary.rows.map((row) => {
                          const isCredit = row.netVatTnd < 0;
                          return (
                            <tr key={row.monthKey}>
                              <td className="py-3 pr-3 font-medium text-white whitespace-nowrap">
                                {row.monthLabel}
                                <span className="ml-1.5 text-[11px] text-slate-500">
                                  ({row.salesCount + row.purchasesCount})
                                </span>
                              </td>
                              <td className="py-3 px-3 text-right font-mono-tabular text-slate-200 whitespace-nowrap">
                                {formatTND(row.salesHt)}
                              </td>
                              <td className="py-3 px-3 text-right font-mono-tabular text-slate-200 whitespace-nowrap">
                                <div>{formatTND(row.vatCollectedTotal)}</div>
                                <div className="text-[10px] text-slate-500">
                                  19%: {row.vatCollected19.toFixed(3)} · 13%: {row.vatCollected13.toFixed(3)} · 7%: {row.vatCollected7.toFixed(3)}
                                </div>
                              </td>
                              <td className="py-3 px-3 text-right font-mono-tabular text-slate-300 whitespace-nowrap">
                                {formatTND(row.vatDeductibleTotal)}
                              </td>
                              <td className="py-3 px-3 text-right font-mono-tabular whitespace-nowrap">
                                <span
                                  className={`font-semibold ${
                                    isCredit ? 'text-emerald-400' : 'text-amber-300'
                                  }`}
                                >
                                  {formatTND(Math.abs(row.netVatTnd))}
                                </span>
                                <div className="text-[10px] text-slate-400">
                                  {isCredit ? 'Crédit de TVA' : 'TVA à payer'}
                                </div>
                              </td>
                              <td className="py-3 px-3 text-right font-mono-tabular text-slate-300 whitespace-nowrap">
                                {formatTND(row.totalTimbreFiscal)}
                              </td>
                              <td className="py-3 px-3 text-right font-mono-tabular text-slate-300 whitespace-nowrap">
                                {formatTND(row.rsBaseTtc)}
                              </td>
                              <td className="py-3 pl-3 text-right font-mono-tabular font-semibold text-sky-300 whitespace-nowrap">
                                {formatTND(row.rsAmountTnd)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot className="border-t-2 border-slate-700 bg-slate-950/50 font-semibold">
                        <tr>
                          <td className="py-3 pr-3 text-white">Total période validée</td>
                          <td className="py-3 px-3 text-right font-mono-tabular text-white whitespace-nowrap">
                            {formatTND(monthlyTaxSummary.totals.salesHt)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono-tabular text-white whitespace-nowrap">
                            {formatTND(monthlyTaxSummary.totals.vatCollectedTotal)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono-tabular text-slate-200 whitespace-nowrap">
                            {formatTND(monthlyTaxSummary.totals.vatDeductibleTotal)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono-tabular whitespace-nowrap">
                            <span
                              className={
                                monthlyTaxSummary.totals.netVatTnd < 0
                                  ? 'text-emerald-400'
                                  : 'text-amber-300'
                              }
                            >
                              {formatTND(Math.abs(monthlyTaxSummary.totals.netVatTnd))}
                            </span>
                            <span className="ml-1 text-[10px] text-slate-400">
                              ({monthlyTaxSummary.totals.netVatTnd < 0 ? 'Crédit' : 'À payer'})
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right font-mono-tabular text-slate-200 whitespace-nowrap">
                            {formatTND(monthlyTaxSummary.totals.totalTimbreFiscal)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono-tabular text-slate-200 whitespace-nowrap">
                            {formatTND(monthlyTaxSummary.totals.rsBaseTtc)}
                          </td>
                          <td className="py-3 pl-3 text-right font-mono-tabular text-sky-300 whitespace-nowrap">
                            {formatTND(monthlyTaxSummary.totals.rsAmountTnd)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                )}

                <p className="text-[11px] text-slate-400">
                  Note fiscale (Jibaya / DGI) : tableau préparatoire établi à partir des écritures validées humainement. La vérification des exonérations, prorata et attestations de retenue à la source reste sous la responsabilité du cabinet avant dépôt sur la plateforme Jibaya.
                </p>
              </div>
            </div>
          )}

          {/* 11. AI ASSISTANT */}
          {activeModule === 'assistant' && (
            <RagAssistantView
              orgName={state.organization.name}
              invoices={state.invoices}
              documents={state.documents}
              suppliers={state.suppliers}
              customers={state.customers}
              transactions={state.transactions}
              reconciliations={state.reconciliations}
              anomalies={state.anomalies}
            />
          )}

          {/* 12. SETTINGS */}
          {activeModule === 'settings' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-bold text-white">
                  Paramètres, RBAC & Audit
                </h1>
                <p className="mt-1 text-sm text-slate-400">
                  Gestion de l’organisation, quotas mensuels, membres et journal d’audit horodaté.
                </p>
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                <div className="glass-surface rounded-2xl p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-semibold text-white">
                      Organisation, Abonnement & Paiement
                    </h2>
                    <span
                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                        state.organization.subscriptionStatus === 'active'
                          ? 'bg-emerald-600/20 text-emerald-300'
                          : state.organization.subscriptionStatus === 'pending_verification'
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-blue-600/20 text-sky-300'
                      }`}
                    >
                      {state.organization.subscriptionStatus === 'active'
                        ? 'Abonnement actif'
                        : state.organization.subscriptionStatus === 'pending_verification'
                          ? 'Vérification en cours'
                          : 'Essai gratuit'}
                    </span>
                  </div>
                  <div className="space-y-2 text-sm">
                    <p className="text-slate-300">
                      Nom : <strong className="text-white">{state.organization.name}</strong>
                    </p>
                    <p className="text-slate-300">
                      Matricule Fiscal :{' '}
                      <span className="font-mono-tabular text-white">
                        {state.organization.taxId || 'À compléter'}
                      </span>
                    </p>
                    <p className="text-slate-300">
                      Consommation mensuelle :{' '}
                      <span className="font-mono-tabular text-sky-300">
                        {state.organization.docsUsed} / {state.organization.monthlyDocLimit} documents
                      </span>
                    </p>
                  </div>

                  <div className="border-t border-slate-800 pt-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-medium text-slate-300">
                        Offre & cycle de facturation (TND)
                      </p>
                      <div className="inline-flex rounded-lg border border-slate-700 bg-slate-900 p-0.5 text-[11px]">
                        <button
                          type="button"
                          disabled={!isOrgAdmin}
                          onClick={() =>
                            void handlePlanChange(state.organization.plan, 'monthly')
                          }
                          className={`rounded-md px-2.5 py-1 font-medium transition ${
                            state.organization.billingCycle === 'monthly'
                              ? 'bg-blue-600 text-white'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          Mensuel
                        </button>
                        <button
                          type="button"
                          disabled={!isOrgAdmin}
                          onClick={() =>
                            void handlePlanChange(state.organization.plan, 'yearly')
                          }
                          className={`rounded-md px-2.5 py-1 font-medium transition ${
                            state.organization.billingCycle === 'yearly'
                              ? 'bg-blue-600 text-white'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          Annuel (-20%)
                        </button>
                      </div>
                    </div>
                    <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                      {(['starter', 'professional', 'business'] as const).map((planId) => {
                        const spec = PLAN_CATALOG[planId];
                        const price =
                          state.organization.billingCycle === 'yearly'
                            ? spec.yearlyTotalTnd
                            : spec.monthlyTnd;
                        return (
                          <button
                            key={planId}
                            type="button"
                            disabled={!isOrgAdmin}
                            onClick={() =>
                              void handlePlanChange(
                                planId,
                                state.organization.billingCycle
                              )
                            }
                            className={`rounded-xl px-3 py-2 text-xs font-medium transition ${
                              state.organization.plan === planId
                                ? 'bg-blue-600 text-white'
                                : 'border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                            }`}
                          >
                            {spec.name} · {price} TND
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="border-t border-slate-800 pt-4">
                    <p className="text-xs font-medium text-slate-300">
                      Mode de paiement de l’abonnement
                    </p>
                    <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {SUBSCRIPTION_PAYMENT_METHOD_OPTIONS.map((opt) => {
                        const active =
                          (state.organization.subscriptionPaymentMethod ?? 'virement') ===
                          opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            disabled={!isOrgAdmin}
                            onClick={() =>
                              void handleSubscriptionPaymentMethodChange(opt.value)
                            }
                            className={`rounded-xl border p-3 text-left transition ${
                              active
                                ? 'border-sky-500 bg-blue-600/15 text-white'
                                : 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                            }`}
                          >
                            <p className="text-xs font-semibold">{opt.label}</p>
                            <p className="mt-0.5 text-[11px] text-slate-400">
                              {opt.subtitle}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                    {isOrgAdmin && (
                      <button
                        type="button"
                        onClick={() => setShowSubscriptionCheckout(true)}
                        className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-3 text-xs font-semibold text-white hover:opacity-90 transition"
                      >
                        <CreditCard className="h-4 w-4" />
                        Payer et activer l’abonnement (
                        {formatTND(
                          computeSubscriptionAmountTnd(
                            state.organization.plan,
                            state.organization.billingCycle
                          )
                        )}
                        )
                      </button>
                    )}
                  </div>
                </div>

                <div className="glass-surface rounded-2xl p-6">
                  <h2 className="text-base font-semibold text-white">
                    Membres & Contrôle d’Accès ({state.members.length})
                  </h2>
                  <div className="mt-4 space-y-3">
                    {state.members.map((member) => (
                      <div
                        key={member.uid}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/50 p-3.5 text-xs"
                      >
                        <div>
                          <p className="font-semibold text-white">{member.fullName}</p>
                          <p className="text-slate-400">{member.email}</p>
                        </div>
                        {isOrgAdmin && member.uid !== currentUser.uid ? (
                          <select
                            value={member.role}
                            onChange={(e) =>
                              void handleMemberRoleChange(
                                member,
                                e.target.value as OrgRole
                              )
                            }
                            className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                          >
                            <option value="cabinet_admin">cabinet_admin</option>
                            <option value="accountant">accountant</option>
                            <option value="collaborator">collaborator</option>
                            <option value="read_only">read_only</option>
                          </select>
                        ) : (
                          <span className="font-mono-tabular text-sky-300">
                            {member.role}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="glass-surface rounded-2xl p-6">
                <h2 className="text-base font-semibold text-white">
                  Journal d’Audit ({state.auditLogs.length})
                </h2>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-800 text-slate-400">
                      <tr>
                        <th className="py-2.5 pr-4">Action</th>
                        <th className="py-2.5 px-4">Utilisateur</th>
                        <th className="py-2.5 px-4">Ressource</th>
                        <th className="py-2.5 pl-4">Détails</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {state.auditLogs.map((log) => (
                        <tr key={log.id}>
                          <td className="py-2.5 pr-4 font-mono-tabular text-sky-300">
                            {log.action}
                          </td>
                          <td className="py-2.5 px-4 text-slate-300">
                            {log.userEmail || log.userId}
                          </td>
                          <td className="py-2.5 px-4 text-slate-400">
                            {log.resourceType}
                          </td>
                          <td className="py-2.5 pl-4 text-slate-200">
                            {log.details || '-'}
                          </td>
                        </tr>
                      ))}
                      {state.auditLogs.length === 0 && (
                        <tr>
                          <td colSpan={4} className="py-6 text-center text-xs text-slate-400">
                            Aucune action enregistrée dans le journal d’audit.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="glass-surface rounded-2xl p-6">
                <h2 className="text-base font-semibold text-white">
                  Historique des paiements d’abonnement ({state.subscriptionPayments.length})
                </h2>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-800 text-slate-400">
                      <tr>
                        <th className="py-2.5 pr-4">Référence</th>
                        <th className="py-2.5 px-4">Offre</th>
                        <th className="py-2.5 px-4">Mode</th>
                        <th className="py-2.5 px-4">Compte / Réf.</th>
                        <th className="py-2.5 px-4 text-right">Montant</th>
                        <th className="py-2.5 pl-4">Statut</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {state.subscriptionPayments.map((pay) => (
                        <tr key={pay.id}>
                          <td className="py-2.5 pr-4 font-mono-tabular text-white">
                            {pay.reference}
                          </td>
                          <td className="py-2.5 px-4 text-slate-300">
                            {PLAN_CATALOG[pay.plan]?.name || pay.plan} (
                            {pay.billingCycle === 'yearly' ? 'Annuel' : 'Mensuel'})
                          </td>
                          <td className="py-2.5 px-4 text-sky-300">
                            {formatSubscriptionPaymentMethodLabel(pay.paymentMethod)}
                          </td>
                          <td className="py-2.5 px-4 font-mono-tabular text-slate-400">
                            {pay.maskedAccount || '-'}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono-tabular font-semibold text-white">
                            {formatTND(pay.amountTnd)}
                          </td>
                          <td className="py-2.5 pl-4">
                            <span
                              className={
                                pay.status === 'paid'
                                  ? 'text-emerald-400'
                                  : 'text-amber-300'
                              }
                            >
                              {pay.status === 'paid'
                                ? 'Payé'
                                : 'En attente de vérification'}
                            </span>
                          </td>
                        </tr>
                      ))}
                      {state.subscriptionPayments.length === 0 && (
                        <tr>
                          <td colSpan={6} className="py-6 text-center text-xs text-slate-400">
                            Aucun règlement d’abonnement enregistré pour le moment.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="glass-surface rounded-2xl p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-300">
                      <ShieldCheck className="h-5 w-5" />
                    </div>
                    <div>
                      <h2 className="text-base font-semibold text-white">
                        Conformité légale, INPDP / RGPD &amp; Archivage 10 ans
                      </h2>
                      <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                        Conservation légale des justificatifs originaux pendant 10 ans (Code de Commerce art. 11) avec empreinte SHA-256, chiffrement des accès et conformité à la loi organique tunisienne n° 2004-63 (INPDP).
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setLegalTab('mentions')}
                      className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
                    >
                      Mentions légales
                    </button>
                    <button
                      type="button"
                      onClick={() => setLegalTab('cgu')}
                      className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
                    >
                      CGU &amp; Responsabilité
                    </button>
                    <button
                      type="button"
                      onClick={() => setLegalTab('privacy')}
                      className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20"
                    >
                      Confidentialité (INPDP / RGPD)
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {showSubscriptionCheckout && (
        <SubscriptionCheckoutModal
          organizationId={state.organization.id}
          organizationName={state.organization.name}
          initialPlan={state.organization.plan}
          initialBillingCycle={state.organization.billingCycle}
          initialMethod={state.organization.subscriptionPaymentMethod ?? 'carte_bancaire'}
          onClose={() => setShowSubscriptionCheckout(false)}
          onSuccess={handleSubscriptionCheckoutSuccess}
        />
      )}

      {payingInvoice && (
        <InvoicePaymentModal
          invoice={payingInvoice}
          onClose={() => setPayingInvoice(null)}
          onSuccess={handleInvoicePaymentModalSuccess}
        />
      )}

      {showBankImportModal && (
        <BankStatementImportModal
          organizationId={state.organization.id}
          existingTransactions={state.transactions}
          onClose={() => setShowBankImportModal(false)}
          onImport={handleImportBankTransactions}
        />
      )}

      {legalTab && (
        <LegalPagesModal
          initialTab={legalTab}
          onClose={() => setLegalTab(null)}
        />
      )}
    </div>
  );
}
