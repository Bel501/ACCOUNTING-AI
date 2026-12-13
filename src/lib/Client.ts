import type {
  AccountingDocument,
  Anomaly,
  Invoice,
  InvoiceLineItem,
  Language,
  Party,
  ReconciliationResult,
  Transaction,
} from '../types/accounting';

class NonJsonResponseError extends Error {
  status: number;
  isHtml: boolean;

  constructor(message: string, status: number, isHtml: boolean) {
    super(message);
    this.name = 'NonJsonResponseError';
    this.status = status;
    this.isHtml = isHtml;
  }
}

export async function safeParseJsonResponse<T = unknown>(
  res: Response,
  endpointLabel: string
): Promise<T> {
  const rawText = await res.text();
  const trimmed = rawText.trim();
  const looksLikeHtml =
    trimmed.startsWith('<!') ||
    trimmed.toLowerCase().startsWith('<html') ||
    (res.headers.get('content-type') || '').toLowerCase().includes('text/html');

  if (!trimmed) {
    if (!res.ok) {
      throw new Error(`Erreur serveur HTTP ${res.status} sur ${endpointLabel}.`);
    }
    return {} as T;
  }

  if (looksLikeHtml) {
    throw new NonJsonResponseError(
      `Le serveur backend n’a pas répondu en JSON sur ${endpointLabel} (HTTP ${res.status}, réponse HTML reçue). Vérifiez que le serveur Node/Express est actif et rechargez la page.`,
      res.status,
      true
    );
  }

  try {
    return JSON.parse(trimmed) as T;
  } catch {
    throw new NonJsonResponseError(
      `Réponse JSON invalide reçue depuis ${endpointLabel} (HTTP ${res.status}).`,
      res.status,
      false
    );
  }
}

async function postAiJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(body),
  });
  const data = await safeParseJsonResponse<T & { error?: string }>(res, url);
  if (!res.ok) {
    throw new Error(data.error || `Erreur serveur HTTP ${res.status}`);
  }
  return data;
}

export interface ProcessInvoiceApiResult {
  extracted: {
    invoiceType: 'purchase' | 'sale';
    invoiceNumber: string | null;
    supplierName: string | null;
    supplierTaxId: string | null;
    customerName: string | null;
    customerTaxId: string | null;
    invoiceDate: string | null;
    dueDate: string | null;
    currency: string;
    paymentMethod?: string | null;
    subtotalHt: number;
    vatRate: number;
    vatAmount: number;
    timbreFiscal: number;
    totalTtc: number;
    confidenceScore: number;
    ocrText: string;
    lineItems: InvoiceLineItem[];
  };
  executionMs: number;
}

export async function processInvoiceWithAI(params: {
  filename: string;
  mimeType: string;
  base64Data: string;
  existingInvoiceNumbers: string[];
}): Promise<ProcessInvoiceApiResult> {
  return postAiJson<ProcessInvoiceApiResult>('/api/ai/process-invoice', params);
}

export async function runReconciliationWithAI(
  invoices: Invoice[],
  transactions: Transaction[],
  focusInvoiceId?: string | null
) {
  return postAiJson<{
    matches: Array<{
      invoiceId?: string;
      transactionId?: string;
      sourceDocLabel: string;
      matchingDocLabel: string;
      expectedAmount: number;
      actualAmount: number;
      differenceAmount: number;
      confidenceScore: number;
      status: 'matched' | 'partially_matched' | 'unmatched' | 'requires_review';
      explanation: string;
    }>;
    executionMs: number;
  }>('/api/ai/reconcile', { invoices, transactions, focusInvoiceId });
}

export async function runAnomalyDetectionWithAI(
  invoices: Invoice[],
  transactions: Transaction[],
  reconciliations?: ReconciliationResult[],
  focusInvoiceId?: string | null
) {
  return postAiJson<{
    anomalies: Array<{
      invoiceId?: string;
      anomalyType: string;
      severity: 'low' | 'medium' | 'high';
      referenceLabel: string;
      explanation: string;
    }>;
    executionMs: number;
  }>('/api/ai/anomalies', {
    invoices,
    transactions,
    reconciliations,
    focusInvoiceId,
  });
}

export async function askRagAssistant(params: {
  question: string;
  language: Language;
  organizationContext: {
    organizationName: string;
    invoices: Invoice[];
    documents: AccountingDocument[];
    suppliers: Party[];
    customers: Party[];
    transactions: Transaction[];
    reconciliations?: ReconciliationResult[];
    anomalies?: Anomaly[];
  };
}) {
  return postAiJson<{
    answer: string;
    citations: Array<{ sourceLabel: string; reference: string; excerpt: string }>;
    executionMs: number;
  }>('/api/ai/rag-assistant', params);
}

export async function generateFinancialNarrative(
  validatedInvoices: Invoice[],
  periodLabel: string,
  handoffContext?: {
    openAnomaliesCount?: number;
    unmatchedReconciliationsCount?: number;
    pendingValidationsCount?: number;
  }
) {
  return postAiJson<{ summary: string; executionMs?: number }>('/api/ai/financial-summary', {
    validatedInvoices,
    periodLabel,
    handoffContext,
  });
}

export async function runPipelineSynthesisWithAI(params: {
  question: string;
  organizationContext: {
    organizationName: string;
    invoices: Invoice[];
    documents: AccountingDocument[];
    suppliers: Party[];
    customers: Party[];
    transactions: Transaction[];
    reconciliations?: ReconciliationResult[];
    anomalies?: Anomaly[];
  };
  validatedInvoices: Invoice[];
  handoffContext: {
    openAnomaliesCount: number;
    unmatchedReconciliationsCount: number;
    pendingValidationsCount: number;
  };
}) {
  return postAiJson<{
    ragAnswer: string;
    citations: Array<{ sourceLabel: string; reference: string; excerpt: string }>;
    cfoSummary: string;
    executionMs: number;
  }>('/api/ai/pipeline-synthesis', params);
}
