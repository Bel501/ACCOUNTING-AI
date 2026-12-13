import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileText,
  FileUp,
  Loader2,
  Search,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { processInvoiceWithAI } from '../../lib/aiClient';
import {
  archiveOriginalDocument,
  downloadArchivedOriginal,
} from '../../lib/archiveStorage';
import { exportInvoicesToExcel } from '../../lib/exporters';
import {
  formatTND,
  roundMillimes,
  validateInvoiceIntegrity,
} from '../../utils/accounting';
import {
  PAYMENT_METHOD_OPTIONS,
  normalizePaymentMethod,
} from '../../utils/paymentMethods';
import { computeRetentionUntilDate } from '../../utils/tunisianTax';
import type {
  AccountingDocument,
  AgentTask,
  Invoice,
  InvoiceType,
  OrgRole,
  PaymentMethod,
  PaymentStatus,
} from '../../types/accounting';

interface DocumentUploadViewProps {
  orgId: string;
  orgName: string;
  userId: string;
  role: OrgRole;
  documents: AccountingDocument[];
  invoices: Invoice[];
  onDocumentProcessed: (
    docRecord: AccountingDocument,
    invoiceRecord: Invoice,
    taskRecord: AgentTask
  ) => Promise<void>;
  onAutoChainAfterExtraction?: (
    invoiceRecord: Invoice
  ) => Promise<{ reconCount: number; anomalyCount: number }>;
  onValidateInvoice: (
    invoiceId: string,
    documentId: string | null | undefined,
    updates: Partial<Invoice>
  ) => Promise<void>;
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('Impossible de lire le fichier.'));
    reader.readAsDataURL(file);
  });
}

async function computeSha256Hex(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export default function DocumentUploadView({
  orgId,
  orgName,
  userId,
  role,
  documents,
  invoices,
  onDocumentProcessed,
  onAutoChainAfterExtraction,
  onValidateInvoice,
}: DocumentUploadViewProps) {
  const [processing, setProcessing] = useState(false);
  const [autoChainAgents, setAutoChainAgents] = useState(true);
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'ai_extracted' | 'validated' | 'rejected'>('all');

  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string | null>(
    invoices.find((i) => i.validationStatus === 'pending_validation')?.id ?? null
  );
  const [previewDoc, setPreviewDoc] = useState<AccountingDocument | null>(
    documents[0] ?? null
  );

  const safePdfUrl = useMemo(() => {
    const raw = previewDoc?.previewDataUrl;
    if (!raw || previewDoc?.contentType !== 'application/pdf') return null;
    if (raw.startsWith('blob:')) return raw;
    if (raw.startsWith('data:application/pdf')) {
      try {
        const base64 = raw.split(',')[1] || '';
        const binary = atob(base64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
        return URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
      } catch {
        return null;
      }
    }
    return null;
  }, [previewDoc]);

  useEffect(() => {
    return () => {
      if (safePdfUrl && previewDoc?.previewDataUrl?.startsWith('data:')) {
        URL.revokeObjectURL(safePdfUrl);
      }
    };
  }, [safePdfUrl, previewDoc]);

  const activeInvoice = invoices.find((inv) => inv.id === selectedInvoiceId) || null;
  const [editForm, setEditForm] = useState<{
    invoiceType: InvoiceType;
    invoiceNumber: string;
    supplierName: string;
    supplierTaxId: string;
    customerName: string;
    invoiceDate: string;
    dueDate: string;
    subtotalHt: string;
    vatRate: string;
    vatAmount: string;
    timbreFiscal: string;
    totalTtc: string;
    paymentStatus: PaymentStatus;
    paymentMethod: PaymentMethod;
  } | null>(null);

  const canEdit = role !== 'read_only';
  const canValidate = role === 'cabinet_admin' || role === 'accountant';

  function loadInvoiceIntoEditor(inv: Invoice) {
    setSelectedInvoiceId(inv.id);
    const matchingDoc = documents.find((d) => d.id === inv.documentId) || null;
    if (matchingDoc) setPreviewDoc(matchingDoc);
    setEditForm({
      invoiceType: inv.invoiceType,
      invoiceNumber: inv.invoiceNumber || '',
      supplierName: inv.supplierName || '',
      supplierTaxId: inv.supplierTaxId || '',
      customerName: inv.customerName || '',
      invoiceDate: inv.invoiceDate || '',
      dueDate: inv.dueDate || '',
      subtotalHt: String(inv.subtotalHt),
      vatRate: String(inv.vatRate),
      vatAmount: String(inv.vatAmount),
      timbreFiscal: String(inv.timbreFiscal),
      totalTtc: String(inv.totalTtc),
      paymentStatus: inv.paymentStatus,
      paymentMethod: inv.paymentMethod ?? 'non_specifie',
    });
  }

  async function processSingleFile(file: File) {
    if (!canEdit) {
      setError('Votre rôle lecture seule ne permet pas l’importation de documents.');
      return;
    }
    setError(null);
    setSuccessMsg(null);
    setProcessing(true);

    try {
      const [base64Data, sha256] = await Promise.all([
        readFileAsBase64(file),
        computeSha256Hex(file),
      ]);

      const existingNumbers = invoices
        .map((i) => i.invoiceNumber)
        .filter((n): n is string => Boolean(n));

      const aiRes = await processInvoiceWithAI({
        filename: file.name,
        mimeType: file.type || 'application/octet-stream',
        base64Data,
        existingInvoiceNumbers: existingNumbers,
      });

      const docId = `doc-${Date.now().toString(36)}`;
      const invId = `inv-${Date.now().toString(36)}`;
      const ex = aiRes.extracted;
      const retentionUntil = computeRetentionUntilDate(ex.invoiceDate || null);

      const archiveRes = await archiveOriginalDocument({
        orgId,
        docId,
        file,
        sha256,
        retentionUntil,
      });

      const previewUrl =
        file.type === 'application/pdf'
          ? URL.createObjectURL(file)
          : file.type.startsWith('image/')
          ? `data:${file.type};base64,${base64Data}`
          : null;

      const candidateInvoice: Partial<Invoice> = {
        id: invId,
        invoiceType: ex.invoiceType === 'sale' ? 'sale' : 'purchase',
        invoiceNumber: ex.invoiceNumber || '',
        supplierName: ex.supplierName || '',
        supplierTaxId: ex.supplierTaxId || '',
        customerName: ex.customerName || '',
        customerTaxId: ex.customerTaxId || '',
        invoiceDate: ex.invoiceDate || '',
        dueDate: ex.dueDate || '',
        currency: ex.currency || 'TND',
        subtotalHt: roundMillimes(Number(ex.subtotalHt) || 0),
        vatRate: Number(ex.vatRate) || 19,
        vatAmount: roundMillimes(Number(ex.vatAmount) || 0),
        timbreFiscal: roundMillimes(Number(ex.timbreFiscal ?? 1)),
        totalTtc: roundMillimes(Number(ex.totalTtc) || 0),
        aiConfidence: Number(ex.confidenceScore) || 85,
      };

      const integrity = validateInvoiceIntegrity(candidateInvoice, invoices);

      const newDoc: AccountingDocument = {
        id: docId,
        organizationId: orgId,
        uploadedBy: userId,
        filename: file.name,
        contentType: file.type || 'application/pdf',
        fileSizeBytes: file.size,
        fileSha256: sha256,
        documentCategory: 'invoice',
        status: 'ai_extracted',
        ocrText: ex.ocrText || '',
        aiConfidenceScore: integrity.adjustedConfidence,
        retentionUntil,
        archiveStoragePath: archiveRes.archiveStoragePath,
        archiveDownloadUrl: archiveRes.archiveDownloadUrl,
        previewDataUrl: previewUrl,
        createdAt: new Date().toISOString(),
      };

      const newInvoice: Invoice = {
        id: invId,
        organizationId: orgId,
        documentId: docId,
        invoiceType: candidateInvoice.invoiceType!,
        invoiceNumber: candidateInvoice.invoiceNumber || null,
        supplierName: candidateInvoice.supplierName || null,
        supplierTaxId: candidateInvoice.supplierTaxId || null,
        customerName: candidateInvoice.customerName || null,
        customerTaxId: candidateInvoice.customerTaxId || null,
        invoiceDate: candidateInvoice.invoiceDate || null,
        dueDate: candidateInvoice.dueDate || null,
        currency: candidateInvoice.currency!,
        subtotalHt: candidateInvoice.subtotalHt!,
        vatRate: candidateInvoice.vatRate!,
        vatAmount: candidateInvoice.vatAmount!,
        timbreFiscal: candidateInvoice.timbreFiscal!,
        totalTtc: candidateInvoice.totalTtc!,
        paymentStatus: 'unpaid',
        paymentMethod: normalizePaymentMethod(ex.paymentMethod),
        validationStatus: 'pending_validation',
        aiConfidence: integrity.adjustedConfidence,
        missingFields: integrity.missingFields,
        isPossibleDuplicate: integrity.isPossibleDuplicate,
        duplicateReason: integrity.duplicateReason,
        lineItems: Array.isArray(ex.lineItems) ? ex.lineItems : [],
        createdAt: new Date().toISOString(),
      };

      const taskRecord: AgentTask = {
        id: `task-${Date.now().toString(36)}`,
        organizationId: orgId,
        documentId: docId,
        agentName: 'Invoice Processing Agent',
        status: 'completed',
        summary: `Extraction de ${file.name} (${formatTND(newInvoice.totalTtc)}) · Confiance ${integrity.adjustedConfidence}%`,
        executionMs: aiRes.executionMs,
        createdAt: new Date().toISOString(),
      };

      await onDocumentProcessed(newDoc, newInvoice, taskRecord);
      setPreviewDoc(newDoc);
      loadInvoiceIntoEditor(newInvoice);

      if (autoChainAgents && onAutoChainAfterExtraction) {
        try {
          const chainRes = await onAutoChainAfterExtraction(newInvoice);
          setSuccessMsg(
            `Document "${file.name}" analysé par Agent 1 (${aiRes.executionMs} ms) → chaîné vers Agent 2 (${chainRes.reconCount} rappr.) & Agent 3 (${chainRes.anomalyCount} alerte(s)). Vérifiez puis validez.`
          );
        } catch {
          setSuccessMsg(
            `Document "${file.name}" analysé par Agent 1 (${aiRes.executionMs} ms). Vérifiez puis validez.`
          );
        }
      } else {
        setSuccessMsg(
          `Document "${file.name}" analysé par l’Agent Factures IA (${aiRes.executionMs} ms). Vérifiez puis validez.`
        );
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erreur lors du traitement de la facture.'
      );
    } finally {
      setProcessing(false);
    }
  }

  async function handleFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    for (const file of Array.from(fileList)) {
      await processSingleFile(file);
    }
  }

  async function handleSampleInvoiceTest() {
    const sampleText = [
      'SOCIETE TUNISIENNE DE LOGISTIQUE SARL',
      'Matricule Fiscal: 1544210/B/M/000',
      'FACTURE N°: STL-2026-0772',
      'Date: 2026-12-04  |  Echeance: 2027-01-04',
      `Client: ${orgName || 'Mon Entreprise SARL'}`,
      '----------------------------------------',
      '1. Transport frigorifique Tunis-Sfax | Qte: 1 | PU HT: 850.000 TND',
      'Total HT: 850.000 TND',
      'TVA 19%: 161.500 TND',
      'Droit de Timbre Fiscal: 1.000 TND',
      'Net a payer TTC: 1012.500 TND',
      'Mode de reglement: Virement bancaire',
    ].join('\n');
    const file = new File([sampleText], 'Facture_STL_2026_0772.txt', {
      type: 'text/plain',
    });
    await processSingleFile(file);
  }

  async function submitValidation(decision: 'validated' | 'rejected') {
    if (!activeInvoice || !editForm) return;
    setError(null);
    try {
      const updates: Partial<Invoice> =
        decision === 'validated'
          ? {
              invoiceType: editForm.invoiceType,
              invoiceNumber: editForm.invoiceNumber || null,
              supplierName: editForm.supplierName || null,
              supplierTaxId: editForm.supplierTaxId || null,
              customerName: editForm.customerName || null,
              invoiceDate: editForm.invoiceDate || null,
              dueDate: editForm.dueDate || null,
              subtotalHt: roundMillimes(Number(editForm.subtotalHt) || 0),
              vatRate: Number(editForm.vatRate) || 19,
              vatAmount: roundMillimes(Number(editForm.vatAmount) || 0),
              timbreFiscal: roundMillimes(Number(editForm.timbreFiscal) || 0),
              totalTtc: roundMillimes(Number(editForm.totalTtc) || 0),
              paymentStatus: editForm.paymentStatus,
              paymentMethod: editForm.paymentMethod,
              validationStatus: 'validated',
              missingFields: [],
              validatedBy: userId,
            }
          : {
              validationStatus: 'rejected',
              rejectionReason: 'Document rejeté après vérification humaine.',
            };

      await onValidateInvoice(activeInvoice.id, activeInvoice.documentId, updates);
      setSuccessMsg(
        decision === 'validated'
          ? `Facture ${editForm.invoiceNumber || activeInvoice.id} validée et intégrée aux rapports.`
          : 'Facture marquée comme rejetée.'
      );
      setSelectedInvoiceId(null);
      setEditForm(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de validation.');
    }
  }

  const filteredDocs = documents.filter((d) => {
    const matchStatus = statusFilter === 'all' || d.status === statusFilter;
    const matchSearch =
      !search.trim() ||
      d.filename.toLowerCase().includes(search.toLowerCase()) ||
      (d.ocrText || '').toLowerCase().includes(search.toLowerCase());
    return matchStatus && matchSearch;
  });

  const pendingInvoices = invoices.filter(
    (inv) => inv.validationStatus === 'pending_validation'
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">
            Documents & Agent Factures IA
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Workflow : Import → OCR IA (Agent 1) → Liaison Agents 2 & 3 → Validation humaine obligatoire
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-200">
            <input
              type="checkbox"
              checked={autoChainAgents}
              onChange={(e) => setAutoChainAgents(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate-600"
            />
            <span>Liaison auto (Agents 2 & 3)</span>
          </label>
          <button
            type="button"
            disabled={processing}
            onClick={handleSampleInvoiceTest}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-medium text-sky-300 hover:bg-slate-800 transition"
          >
            <Sparkles className="h-4 w-4" />
            Tester une facture type tunisienne
          </button>
          <button
            type="button"
            onClick={() => exportInvoicesToExcel(invoices, orgName)}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 transition"
          >
            <Download className="h-4 w-4" />
            Exporter Excel
          </button>
        </div>
      </div>

      {/* DRAG AND DROP UPLOAD */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          void handleFiles(e.dataTransfer.files);
        }}
        className={`glass-surface rounded-2xl border-2 border-dashed p-8 text-center transition ${
          dragOver ? 'border-sky-400 bg-blue-600/10' : 'border-slate-700'
        }`}
      >
        <label className="flex cursor-pointer flex-col items-center">
          {processing ? (
            <>
              <Loader2 className="h-9 w-9 animate-spin text-sky-400" />
              <p className="mt-3 text-sm font-medium text-white">
                Extraction OCR & Structuration Gemini AI en cours...
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Analyse HT, TVA (19 % / 13 % / 7 %), timbre fiscal et contrôle doublon.
              </p>
            </>
          ) : (
            <>
              <FileUp className="h-9 w-9 text-sky-400" />
              <p className="mt-3 text-sm font-semibold text-white">
                Glissez-déposez vos factures (PDF, JPG, PNG) ou cliquez pour parcourir
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Envois multiples pris en charge · Aucune donnée validée automatiquement sans votre accord
              </p>
            </>
          )}
          <input
            type="file"
            multiple
            accept=".pdf,.jpg,.jpeg,.png,.webp,.txt,.csv"
            disabled={processing}
            className="sr-only"
            onChange={(e) => void handleFiles(e.target.files)}
          />
        </label>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-sm text-emerald-200">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* PENDING VALIDATIONS QUEUE */}
      {pendingInvoices.length > 0 && (
        <div className="glass-surface rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-amber-300">
              Factures en attente de validation humaine ({pendingInvoices.length})
            </h2>
            <div className="flex flex-wrap gap-2">
              {pendingInvoices.map((inv) => (
                <button
                  key={inv.id}
                  type="button"
                  onClick={() => loadInvoiceIntoEditor(inv)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    selectedInvoiceId === inv.id
                      ? 'bg-blue-600 text-white'
                      : 'border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {inv.invoiceNumber || inv.supplierName || inv.id} ·{' '}
                  <span className="font-mono-tabular">{formatTND(inv.totalTtc)}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* HUMAN VALIDATION WORKBENCH + PREVIEW */}
      {activeInvoice && editForm && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="glass-surface rounded-2xl p-6 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
              <div>
                <h2 className="text-lg font-semibold text-white">
                  Validation Comptable Manuelle
                </h2>
                <p className="text-xs text-slate-400">
                  Confiance IA :{' '}
                  <span className="font-mono-tabular text-sky-300">
                    {activeInvoice.aiConfidence ?? 0}%
                  </span>{' '}
                  · Statut : {activeInvoice.validationStatus}
                </p>
              </div>
              {activeInvoice.isPossibleDuplicate && (
                <span className="text-xs font-medium text-rose-300">
                  Alerte doublon : {activeInvoice.duplicateReason}
                </span>
              )}
            </div>

            {activeInvoice.missingFields.length > 0 && (
              <div className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                Champs à vérifier : {activeInvoice.missingFields.join(' · ')}
              </div>
            )}

            <div className="mt-5 grid gap-4 sm:grid-cols-2 text-sm">
              <div>
                <label className="text-xs text-slate-400">Type de facture</label>
                <select
                  value={editForm.invoiceType}
                  onChange={(e) =>
                    setEditForm({
                      ...editForm,
                      invoiceType: e.target.value as InvoiceType,
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white"
                >
                  <option value="purchase">Achat (Fournisseur)</option>
                  <option value="sale">Vente (Client)</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-400">N° Facture</label>
                <input
                  value={editForm.invoiceNumber}
                  onChange={(e) =>
                    setEditForm({ ...editForm, invoiceNumber: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-mono-tabular text-white"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400">
                  {editForm.invoiceType === 'sale' ? 'Client' : 'Fournisseur'}
                </label>
                <input
                  value={
                    editForm.invoiceType === 'sale'
                      ? editForm.customerName
                      : editForm.supplierName
                  }
                  onChange={(e) =>
                    editForm.invoiceType === 'sale'
                      ? setEditForm({ ...editForm, customerName: e.target.value })
                      : setEditForm({ ...editForm, supplierName: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400">Matricule Fiscal</label>
                <input
                  value={editForm.supplierTaxId}
                  onChange={(e) =>
                    setEditForm({ ...editForm, supplierTaxId: e.target.value })
                  }
                  placeholder="0001234/A/M/000"
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-mono-tabular text-white"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400">Date facture</label>
                <input
                  type="date"
                  value={editForm.invoiceDate}
                  onChange={(e) =>
                    setEditForm({ ...editForm, invoiceDate: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-mono-tabular text-white"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400">Statut paiement</label>
                <select
                  value={editForm.paymentStatus}
                  onChange={(e) =>
                    setEditForm({
                      ...editForm,
                      paymentStatus: e.target.value as PaymentStatus,
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white"
                >
                  <option value="unpaid">Impayée</option>
                  <option value="partial">Partielle</option>
                  <option value="paid">Payée</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-400">Mode de paiement</label>
                <select
                  aria-label="Mode de paiement"
                  value={editForm.paymentMethod}
                  onChange={(e) =>
                    setEditForm({
                      ...editForm,
                      paymentMethod: e.target.value as PaymentMethod,
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white"
                >
                  {PAYMENT_METHOD_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-400">Montant HT (TND)</label>
                <input
                  value={editForm.subtotalHt}
                  onChange={(e) =>
                    setEditForm({ ...editForm, subtotalHt: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-mono-tabular text-white"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400">TVA (TND)</label>
                <input
                  value={editForm.vatAmount}
                  onChange={(e) =>
                    setEditForm({ ...editForm, vatAmount: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-mono-tabular text-white"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400">Timbre Fiscal (TND)</label>
                <input
                  value={editForm.timbreFiscal}
                  onChange={(e) =>
                    setEditForm({ ...editForm, timbreFiscal: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-mono-tabular text-white"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400">Total TTC (TND)</label>
                <input
                  value={editForm.totalTtc}
                  onChange={(e) =>
                    setEditForm({ ...editForm, totalTtc: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-mono-tabular font-semibold text-sky-300"
                />
              </div>
            </div>

            {canValidate ? (
              <div className="mt-6 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => void submitValidation('validated')}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500 transition"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Valider la facture
                </button>
                <button
                  type="button"
                  onClick={() => void submitValidation('rejected')}
                  className="inline-flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-5 py-2.5 text-sm font-medium text-rose-300 hover:bg-rose-500/20 transition"
                >
                  <XCircle className="h-4 w-4" />
                  Rejeter
                </button>
              </div>
            ) : (
              <p className="mt-5 text-xs text-amber-300">
                Seuls les rôles Cabinet Admin ou Accountant peuvent valider définitivement une pièce comptable.
              </p>
            )}
          </div>

          <div className="glass-surface rounded-2xl p-6 lg:col-span-5">
            <h3 className="text-sm font-semibold text-white">
              Aperçu du document & Texte OCR
            </h3>
            {previewDoc ? (
              <div className="mt-4 space-y-4">
                <p className="text-xs text-slate-400">
                  {previewDoc.filename} · {(previewDoc.fileSizeBytes / 1024).toFixed(1)} Ko
                </p>
                {previewDoc.previewDataUrl &&
                previewDoc.contentType.startsWith('image/') ? (
                  <img
                    src={previewDoc.previewDataUrl}
                    alt={previewDoc.filename}
                    className="max-h-56 w-full rounded-xl border border-slate-800 object-contain bg-slate-950"
                  />
                ) : safePdfUrl &&
                  previewDoc.contentType === 'application/pdf' ? (
                  <div className="space-y-2">
                    <object
                      data={safePdfUrl}
                      type="application/pdf"
                      aria-label={previewDoc.filename}
                      className="h-56 w-full rounded-xl border border-slate-800 bg-slate-950"
                    >
                      <div className="flex h-56 flex-col items-center justify-center gap-3 rounded-xl border border-slate-800 bg-slate-950 p-4 text-center text-xs text-slate-400">
                        <FileText className="h-6 w-6 text-sky-400" />
                        <p>
                          L’aperçu PDF intégré est désactivé par votre navigateur. Le texte OCR extrait est affiché ci-dessous.
                        </p>
                        <a
                          href={safePdfUrl}
                          download={previewDoc.filename}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-sky-300 hover:bg-slate-800"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Télécharger le PDF
                        </a>
                      </div>
                    </object>
                    <a
                      href={safePdfUrl}
                      download={previewDoc.filename}
                      className="inline-flex items-center gap-1.5 text-xs text-sky-400 hover:underline"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Télécharger {previewDoc.filename}
                    </a>
                  </div>
                ) : (
                  <div className="flex h-28 items-center justify-center rounded-xl border border-slate-800 bg-slate-950 text-xs text-slate-400">
                    <FileText className="mr-2 h-4 w-4" /> Aperçu textuel OCR disponible ci-dessous
                  </div>
                )}
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-emerald-300">
                        Archivage légal 10 ans (Code de Commerce Tunisie)
                      </p>
                      <p className="mt-0.5 font-mono-tabular text-[11px] text-slate-300">
                        Conservation jusqu’au{' '}
                        {previewDoc.retentionUntil ||
                          computeRetentionUntilDate(previewDoc.createdAt)}{' '}
                        · SHA-256 : {previewDoc.fileSha256.slice(0, 16)}…
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void downloadArchivedOriginal({
                          docId: previewDoc.id,
                          filename: previewDoc.filename,
                          archiveDownloadUrl: previewDoc.archiveDownloadUrl,
                          previewDataUrl: previewDoc.previewDataUrl,
                        }).then((ok) => {
                          if (!ok) {
                            setError(
                              'Fichier binaire non présent sur ce navigateur (ex. pièce de démonstration ou importée depuis un autre poste).'
                            );
                          }
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-blue-500"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Télécharger l’original
                    </button>
                  </div>
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-400">Texte OCR extrait</p>
                  <pre className="mt-1.5 max-h-48 overflow-auto whitespace-pre-wrap rounded-xl border border-slate-800 bg-slate-950 p-3 font-mono-tabular text-xs text-slate-300">
                    {previewDoc.ocrText || 'Aucun texte OCR enregistré.'}
                  </pre>
                </div>
              </div>
            ) : (
              <p className="mt-4 text-sm text-slate-400">
                Sélectionnez un document dans l’historique pour inspecter son contenu OCR.
              </p>
            )}
          </div>
        </div>
      )}

      {/* DOCUMENT HISTORY & SEARCH */}
      <div className="glass-surface rounded-2xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-base font-semibold text-white">
            Historique des documents ({filteredDocs.length})
          </h2>
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Rechercher un fichier ou OCR..."
                className="rounded-xl border border-slate-700 bg-slate-900 pl-9 pr-4 py-2 text-xs text-white"
              />
            </div>
            <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 p-1">
              {(['all', 'ai_extracted', 'validated', 'rejected'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    statusFilter === st
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {st === 'all' ? 'Tous' : st}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-800 text-xs text-slate-400">
              <tr>
                <th className="py-3 pr-4">Fichier</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Conservation 10 ans</th>
                <th className="py-3 px-4">Confiance IA</th>
                <th className="py-3 px-4">Statut</th>
                <th className="py-3 pl-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {filteredDocs.map((docItem) => {
                const linkedInv = invoices.find((i) => i.documentId === docItem.id);
                return (
                  <tr key={docItem.id} className="hover:bg-slate-900/40">
                    <td className="py-3 pr-4 font-medium text-slate-200">
                      {docItem.filename}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-400">
                      {docItem.contentType}
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-xs text-emerald-400">
                      {docItem.retentionUntil ||
                        computeRetentionUntilDate(docItem.createdAt)}
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-xs text-sky-300">
                      {docItem.aiConfidenceScore != null
                        ? `${docItem.aiConfidenceScore}%`
                        : '-'}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <span
                        className={
                          docItem.status === 'validated'
                            ? 'text-emerald-400'
                            : docItem.status === 'rejected'
                            ? 'text-rose-400'
                            : 'text-amber-300'
                        }
                      >
                        {docItem.status}
                      </span>
                    </td>
                    <td className="py-3 pl-4 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setPreviewDoc(docItem);
                          if (linkedInv) loadInvoiceIntoEditor(linkedInv);
                        }}
                        className="text-xs font-medium text-sky-400 hover:underline"
                      >
                        Inspecter
                      </button>
                    </td>
                  </tr>
                );
              })}
              {filteredDocs.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-sm text-slate-400">
                    Aucun document trouvé pour ce filtre.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
