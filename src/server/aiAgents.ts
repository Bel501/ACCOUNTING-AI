import {
  GoogleGenAI,
  ThinkingLevel,
  Type,
  type FunctionDeclaration,
} from '@google/genai';
import {
  isDailyQuotaExhausted,
  isRateLimitError,
  isTimeoutOrAbortError,
  isTransientGeminiError,
} from '../utils/geminiErrors.ts';
import {
  computeDashboardKpis,
  detectAccountingAnomalies,
  formatTND,
  reconcileInvoiceAndTransaction,
  roundMillimes,
  validateInvoiceIntegrity,
} from '../utils/accounting.ts';
import {
  coerceDateString,
  computeMonthlyTunisianTaxSummary,
  type WithholdingTaxRate,
} from '../utils/tunisianTax.ts';
import type {
  Anomaly,
  Invoice,
  ReconciliationResult,
  Transaction,
} from '../types/accounting.ts';

export const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'text/plain',
  'text/csv',
]);

const TAX_FUNCTION_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'tunisian_tax_monthly_summary',
    description:
      'Calcule les totaux mensuels de TVA tunisienne (19%, 13%, 7%), TVA déductible, TVA nette, timbre fiscal et retenue à la source à partir des factures validées de l’organisation.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        rsRatePct: {
          type: Type.NUMBER,
          description: 'Taux de retenue à la source en pourcentage (0, 1, 1.5, 3 ou 10).',
        },
        rsThresholdTnd: {
          type: Type.NUMBER,
          description: 'Seuil TTC en TND déclenchant la retenue à la source (1000 par défaut).',
        },
      },
    },
  },
  {
    name: 'invoice_integrity_check',
    description:
      'Vérifie l’intégrité arithmétique HT + TVA + Timbre = TTC et le taux de TVA tunisien pour une facture donnée par son numéro.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        invoiceNumber: {
          type: Type.STRING,
          description: 'Numéro de la facture à contrôler dans le contexte organisationnel.',
        },
      },
      required: ['invoiceNumber'],
    },
  },
];

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured in environment secrets. Please configure GEMINI_API_KEY in Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      timeout: 30000,
      retryOptions: { attempts: 1 },
      headers: {
        'User-Agent': 'accounting-ai-agent-tunisia',
      },
    },
  });
}

export function shouldUseDeterministicFallback(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  if (
    msg.includes('GEMINI_API_KEY') ||
    msg.includes('403') ||
    msg.includes('PERMISSION_DENIED') ||
    msg.includes('API_KEY_INVALID') ||
    isDailyQuotaExhausted(msg)
  ) {
    return false;
  }
  return isTransientGeminiError(msg) || isRateLimitError(msg) || isTimeoutOrAbortError(msg);
}

export function normalizeConfidenceScore(raw: unknown, fallback = 70): number {
  if (raw === null || raw === undefined || raw === '') return fallback;
  const num = Number(raw);
  if (!Number.isFinite(num)) return fallback;
  const scaled = num > 0 && num <= 1 ? num * 100 : num;
  return Math.min(100, Math.max(0, Math.round(scaled * 10) / 10));
}

function normalizePartialInvoice(raw: Record<string, unknown>, idx: number): Invoice {
  const invoiceDate = coerceDateString(raw.invoiceDate) || null;
  const createdAt = coerceDateString(raw.createdAt) || undefined;
  return {
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id : `inv-${idx}`,
    organizationId: typeof raw.organizationId === 'string' ? raw.organizationId : '',
    documentId: typeof raw.documentId === 'string' ? raw.documentId : null,
    invoiceType: raw.invoiceType === 'sale' ? 'sale' : 'purchase',
    invoiceNumber: typeof raw.invoiceNumber === 'string' ? raw.invoiceNumber : null,
    supplierName: typeof raw.supplierName === 'string' ? raw.supplierName : null,
    supplierTaxId: typeof raw.supplierTaxId === 'string' ? raw.supplierTaxId : null,
    customerName: typeof raw.customerName === 'string' ? raw.customerName : null,
    customerTaxId: typeof raw.customerTaxId === 'string' ? raw.customerTaxId : null,
    invoiceDate,
    dueDate: coerceDateString(raw.dueDate) || null,
    currency: typeof raw.currency === 'string' && raw.currency ? raw.currency : 'TND',
    subtotalHt: Number(raw.subtotalHt) || 0,
    vatRate: Number.isFinite(Number(raw.vatRate)) ? Number(raw.vatRate) : 19,
    vatAmount: Number(raw.vatAmount) || 0,
    timbreFiscal: Number(raw.timbreFiscal) || 0,
    totalTtc: Number(raw.totalTtc) || 0,
    paymentStatus:
      raw.paymentStatus === 'paid' || raw.paymentStatus === 'partial'
        ? raw.paymentStatus
        : 'unpaid',
    paymentMethod:
      typeof raw.paymentMethod === 'string'
        ? (raw.paymentMethod as Invoice['paymentMethod'])
        : 'non_specifie',
    validationStatus:
      raw.validationStatus === 'validated' || raw.validationStatus === 'rejected'
        ? raw.validationStatus
        : 'pending_validation',
    aiConfidence: typeof raw.aiConfidence === 'number' ? raw.aiConfidence : null,
    missingFields: Array.isArray(raw.missingFields) ? (raw.missingFields as string[]) : [],
    isPossibleDuplicate: Boolean(raw.isPossibleDuplicate),
    duplicateReason: typeof raw.duplicateReason === 'string' ? raw.duplicateReason : null,
    lineItems: Array.isArray(raw.lineItems) ? (raw.lineItems as Invoice['lineItems']) : [],
    createdAt,
  };
}

function normalizePartialTransaction(raw: Record<string, unknown>, idx: number): Transaction {
  return {
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id : `tx-${idx}`,
    organizationId: typeof raw.organizationId === 'string' ? raw.organizationId : '',
    invoiceId: typeof raw.invoiceId === 'string' ? raw.invoiceId : null,
    reference: typeof raw.reference === 'string' ? raw.reference : '',
    description: typeof raw.description === 'string' ? raw.description : '',
    amount: Number(raw.amount) || 0,
    currency: typeof raw.currency === 'string' && raw.currency ? raw.currency : 'TND',
    direction: raw.direction === 'credit' ? 'credit' : 'debit',
    transactionDate: coerceDateString(raw.transactionDate),
    bankAccount: typeof raw.bankAccount === 'string' ? raw.bankAccount : null,
    paymentMethod:
      typeof raw.paymentMethod === 'string'
        ? (raw.paymentMethod as Transaction['paymentMethod'])
        : 'non_specifie',
    isReconciled: Boolean(raw.isReconciled),
    createdAt: coerceDateString(raw.createdAt) || undefined,
  };
}

export function buildDeterministicReconciliation(
  invoicesInput: unknown[],
  transactionsInput: unknown[],
  focusInvoiceId?: unknown
) {
  const invoices = invoicesInput
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => normalizePartialInvoice(item, idx));
  const transactions = transactionsInput
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => normalizePartialTransaction(item, idx));

  if (invoices.length === 0 || transactions.length === 0) {
    return [];
  }

  const focusId = typeof focusInvoiceId === 'string' && focusInvoiceId.trim() ? focusInvoiceId.trim() : null;
  const orderedInvoices = focusId
    ? [...invoices].sort((a, b) => (a.id === focusId ? -1 : b.id === focusId ? 1 : 0))
    : invoices;

  const usedTxIds = new Set<string>();
  const matches: Array<{
    invoiceId: string | null;
    transactionId: string | null;
    sourceDocLabel: string;
    matchingDocLabel: string;
    expectedAmount: number;
    actualAmount: number;
    differenceAmount: number;
    confidenceScore: number;
    status: string;
    explanation: string;
  }> = [];

  for (const inv of orderedInvoices.slice(0, 25)) {
    const counterparty = (
      inv.invoiceType === 'sale' ? inv.customerName : inv.supplierName
    )?.trim();
    const expectedDir = inv.invoiceType === 'sale' ? 'credit' : 'debit';

    let bestCandidate: {
      tx: Transaction;
      res: ReturnType<typeof reconcileInvoiceAndTransaction>;
      rankScore: number;
    } | null = null;

    for (const tx of transactions) {
      if (usedTxIds.has(tx.id) && tx.invoiceId !== inv.id) continue;
      const res = reconcileInvoiceAndTransaction(inv, tx);
      const txText = `${tx.reference} ${tx.description}`.toLowerCase();
      const counterpartyMatch =
        Boolean(counterparty && counterparty.length >= 3) &&
        txText.includes(counterparty!.toLowerCase());
      const directionBonus = tx.direction === expectedDir ? 8 : 0;
      const directLinkBonus = tx.invoiceId === inv.id ? 20 : 0;
      const counterpartyBonus = counterpartyMatch ? 10 : 0;
      const diffPenalty = Math.min(40, Math.abs(res.differenceAmount) / 10);
      const rankScore =
        res.confidenceScore + directionBonus + directLinkBonus + counterpartyBonus - diffPenalty;

      if (!bestCandidate || rankScore > bestCandidate.rankScore) {
        bestCandidate = { tx, res, rankScore };
      }
    }

    if (!bestCandidate) continue;
    const { tx, res } = bestCandidate;
    if (res.status === 'matched' || res.status === 'requires_review') {
      usedTxIds.add(tx.id);
    }

    const sourceDocLabel = `${inv.invoiceNumber || inv.id}${
      counterparty ? ` — ${counterparty}` : ''
    }`;
    const matchingDocLabel = `${tx.reference || tx.description || tx.id}${
      tx.transactionDate ? ` (${tx.transactionDate})` : ''
    }`;

    matches.push({
      invoiceId: inv.id,
      transactionId: tx.id,
      sourceDocLabel,
      matchingDocLabel,
      expectedAmount: res.expectedAmount,
      actualAmount: res.actualAmount,
      differenceAmount: res.differenceAmount,
      confidenceScore: normalizeConfidenceScore(res.confidenceScore, 70),
      status: res.status,
      explanation: `${res.explanation} (Calcul déterministe appliqué lors de la saturation temporaire du service IA.)`,
    });
  }

  return matches;
}

export function buildDeterministicAnomalies(
  invoicesInput: unknown[],
  reconciliationsInput?: unknown,
  focusInvoiceId?: unknown
) {
  const invoices = invoicesInput
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => normalizePartialInvoice(item, idx));

  const findings: Array<{
    invoiceId: string | null;
    anomalyType: string;
    severity: string;
    referenceLabel: string | null;
    explanation: string;
  }> = detectAccountingAnomalies(invoices).map((item) => ({
    invoiceId: item.invoiceId || null,
    anomalyType: item.anomalyType,
    severity: item.severity,
    referenceLabel: item.referenceLabel || null,
    explanation: item.explanation,
  }));

  if (Array.isArray(reconciliationsInput)) {
    for (const rawRecon of reconciliationsInput.slice(0, 25)) {
      if (!rawRecon || typeof rawRecon !== 'object') continue;
      const r = rawRecon as Partial<ReconciliationResult>;
      const diff = Number(r.differenceAmount ?? 0);
      if (r.status === 'unmatched' || r.status === 'requires_review' || Math.abs(diff) > 0.01) {
        const sourceLabel =
          typeof r.sourceDocLabel === 'string' && r.sourceDocLabel.trim()
            ? r.sourceDocLabel.trim()
            : 'Pièce comptable';
        const matchLabel =
          typeof r.matchingDocLabel === 'string' && r.matchingDocLabel.trim()
            ? r.matchingDocLabel.trim()
            : 'Écriture bancaire';
        findings.push({
          invoiceId: typeof r.invoiceId === 'string' ? r.invoiceId : null,
          anomalyType: 'reconciliation_discrepancy',
          severity: r.status === 'unmatched' || Math.abs(diff) > 10 ? 'high' : 'medium',
          referenceLabel: sourceLabel,
          explanation: `Écart de rapprochement entre ${sourceLabel} et ${matchLabel} (${formatTND(
            Math.abs(diff)
          )}). Revue comptable humaine requise.`,
        });
      }
    }
  }

  const focusId = typeof focusInvoiceId === 'string' && focusInvoiceId.trim() ? focusInvoiceId.trim() : null;
  if (focusId) {
    findings.sort((a, b) => (a.invoiceId === focusId ? -1 : b.invoiceId === focusId ? 1 : 0));
  }
  return findings;
}

export function buildDeterministicCfoSummary(
  validatedInvoicesInput: unknown[],
  periodLabel?: string,
  handoffContext?: Record<string, unknown>
): string {
  const validatedInvoices = validatedInvoicesInput
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => {
      const normalized = normalizePartialInvoice(item, idx);
      if (item.validationStatus === undefined) {
        normalized.validationStatus = 'validated';
      }
      return normalized;
    })
    .filter((inv) => inv.validationStatus === 'validated');

  if (validatedInvoices.length === 0) {
    return 'Aucune facture validée sur la période sélectionnée.';
  }

  const kpis = computeDashboardKpis(validatedInvoices, []);
  const tax = computeMonthlyTunisianTaxSummary(validatedInvoices);
  const label = periodLabel?.trim() || 'Période en cours';

  const alerts: string[] = [];
  const pendingCount = Number(handoffContext?.pendingValidationsCount ?? 0);
  const anomalyCount = Number(handoffContext?.openAnomaliesCount ?? 0);
  const unmatchedCount = Number(handoffContext?.unmatchedReconciliationsCount ?? 0);
  if (pendingCount > 0) alerts.push(`${pendingCount} facture(s) en attente de validation`);
  if (anomalyCount > 0) alerts.push(`${anomalyCount} anomalie(s) ouverte(s)`);
  if (unmatchedCount > 0) alerts.push(`${unmatchedCount} rapprochement(s) à vérifier`);

  const alertSentence =
    alerts.length > 0 ? ` Points de vigilance amont : ${alerts.join(', ')}.` : '';

  return `[Synthèse déterministe — service IA momentanément saturé] Période « ${label} » (${validatedInvoices.length} facture(s) validée(s)) : Ventes TTC ${formatTND(
    kpis.totalSalesTnd
  )}, Achats TTC ${formatTND(kpis.totalPurchasesTnd)}. TVA collectée ${formatTND(
    tax.totals.vatCollectedTotal
  )}, TVA déductible ${formatTND(tax.totals.vatDeductibleTotal)}, TVA nette ${formatTND(
    tax.totals.netVatTnd
  )} et Timbre fiscal ${formatTND(tax.totals.totalTimbreFiscal)}. Impayés validés : ${
    kpis.unpaidInvoicesCount
  } facture(s) pour ${formatTND(kpis.unpaidInvoicesTnd)}.${alertSentence}`;
}

export function buildDeterministicRagAnswer(params: {
  question: string;
  organizationContext: Record<string, unknown>;
  validatedInvoices?: unknown[];
  handoffContext?: Record<string, unknown>;
}): {
  answer: string;
  citations: Array<{ sourceLabel: string; reference: string; excerpt: string }>;
} {
  const ctx = params.organizationContext ?? {};
  const rawInvoices = Array.isArray(ctx.invoices) ? ctx.invoices : [];
  const invoices = rawInvoices
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => normalizePartialInvoice(item, idx));
  const rawAnomalies = Array.isArray(ctx.anomalies) ? (ctx.anomalies as Anomaly[]) : [];
  const rawRecons = Array.isArray(ctx.reconciliations)
    ? (ctx.reconciliations as ReconciliationResult[])
    : [];
  const orgName =
    typeof ctx.organizationName === 'string' && ctx.organizationName.trim()
      ? ctx.organizationName.trim()
      : 'Votre organisation';

  const kpis = computeDashboardKpis(invoices, rawAnomalies);
  const tax = computeMonthlyTunisianTaxSummary(invoices);
  const q = params.question.toLowerCase();

  const unpaidInvoices = invoices.filter((inv) => inv.paymentStatus !== 'paid');
  const openAnomalies = rawAnomalies.filter((a) => !a.isResolved);
  const flaggedRecons = rawRecons.filter(
    (r) => r.status === 'unmatched' || r.status === 'requires_review'
  );

  const citations: Array<{ sourceLabel: string; reference: string; excerpt: string }> = [];
  const citeInvoice = (inv: Invoice, labelPrefix: string) => {
    const party =
      (inv.invoiceType === 'sale' ? inv.customerName : inv.supplierName) || 'Tiers non spécifié';
    const ref = inv.invoiceNumber || inv.id;
    citations.push({
      sourceLabel: `${labelPrefix} — ${party}`,
      reference: ref,
      excerpt: `Date: ${inv.invoiceDate || 'N/D'} | TTC: ${formatTND(inv.totalTtc)} | Statut: ${
        inv.paymentStatus
      } (${inv.validationStatus})`,
    });
  };

  const parts: string[] = [
    `[Réponse déterministe sur les données réelles de ${orgName} — le service IA est momentanément saturé]`,
  ];

  const asksUnpaid =
    q.includes('impay') ||
    q.includes('unpaid') ||
    q.includes('tkhalsouch') ||
    q.includes('mazelt') ||
    q.includes('retard') ||
    q.includes('payer');
  const asksTax =
    q.includes('tva') ||
    q.includes('vat') ||
    q.includes('tax') ||
    q.includes('retenue') ||
    q.includes('timbre') ||
    q.includes('fiscal');
  const asksAnomalies =
    q.includes('anomal') ||
    q.includes('erreur') ||
    q.includes('doublon') ||
    q.includes('rapproche') ||
    q.includes('reconcil');

  if (asksUnpaid) {
    if (unpaidInvoices.length === 0) {
      parts.push('Aucune facture impayée n’est enregistrée dans le contexte actuel.');
    } else {
      const totalUnpaid = roundMillimes(
        unpaidInvoices.reduce((sum, inv) => sum + (Number(inv.totalTtc) || 0), 0)
      );
      const list = unpaidInvoices
        .slice(0, 6)
        .map((inv) => {
          citeInvoice(inv, 'Facture impayée');
          const party =
            (inv.invoiceType === 'sale' ? inv.customerName : inv.supplierName) || 'Tiers';
          return `${inv.invoiceNumber || inv.id} (${party}, ${inv.invoiceDate || 'date N/D'}, ${formatTND(
            inv.totalTtc
          )})`;
        })
        .join(' ; ');
      parts.push(
        `${unpaidInvoices.length} facture(s) non soldée(s) pour un total de ${formatTND(
          totalUnpaid
        )} : ${list}.`
      );
    }
  }

  if (asksTax || (!asksUnpaid && !asksAnomalies)) {
    parts.push(
      `TVA sur factures validées : collectée ${formatTND(
        tax.totals.vatCollectedTotal
      )}, déductible ${formatTND(tax.totals.vatDeductibleTotal)}, TVA nette ${formatTND(
        tax.totals.netVatTnd
      )}, timbre fiscal ${formatTND(tax.totals.totalTimbreFiscal)}.`
    );
  }

  if (asksAnomalies || openAnomalies.length > 0 || flaggedRecons.length > 0) {
    parts.push(
      `Vigilance : ${openAnomalies.length} anomalie(s) ouverte(s) et ${flaggedRecons.length} rapprochement(s) à vérifier.`
    );
    for (const a of openAnomalies.slice(0, 3)) {
      citations.push({
        sourceLabel: `Anomalie (${a.severity})`,
        reference: a.referenceLabel || a.anomalyType,
        excerpt: a.explanation,
      });
    }
  }

  if (citations.length === 0) {
    for (const inv of invoices.slice(0, 4)) {
      citeInvoice(inv, 'Facture');
    }
  }

  parts.push(
    `Synthèse globale : ${invoices.length} facture(s) au total (${kpis.pendingValidationsCount} en attente de validation), Ventes TTC validées ${formatTND(
      kpis.totalSalesTnd
    )}, Achats TTC validés ${formatTND(
      kpis.totalPurchasesTnd
    )}. Rappel : l’outil assiste le comptable sans soumettre de déclaration fiscale ni valider de paiement automatiquement.`
  );

  return {
    answer: parts.join('\n'),
    citations,
  };
}

async function generateContentWithRetry(
  ai: GoogleGenAI,
  params: Parameters<GoogleGenAI['models']['generateContent']>[0]
) {
  let lastError: unknown;
  let activeParams = params;
  const maxAttempts = 3;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await ai.models.generateContent(activeParams);
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);

      const dailyExhausted = isDailyQuotaExhausted(msg);
      const retryable = isTransientGeminiError(msg) || isRateLimitError(msg);

      if (dailyExhausted) {
        if (activeParams.model === 'gemini-4-hydrogen' && attempt < maxAttempts) {
          const { thinkingConfig: _tc, ...restConfig } = (activeParams.config ?? {}) as Record<
            string,
            unknown
          >;
          activeParams = {
            ...activeParams,
            model: 'gemini-3.1-flash-lite',
            config: restConfig as Parameters<GoogleGenAI['models']['generateContent']>[0]['config'],
          };
          continue;
        }
        throw err;
      }

      if (!retryable || attempt === maxAttempts) {
        throw err;
      }

      if (activeParams.model === 'gemini-4-hydrogen') {
        const { thinkingConfig: _tc, ...restConfig } = (activeParams.config ?? {}) as Record<
          string,
          unknown
        >;
        activeParams = {
          ...activeParams,
          model: 'gemini-3.1-flash-lite',
          config: restConfig as Parameters<GoogleGenAI['models']['generateContent']>[0]['config'],
        };
      }

      const delayMs = isRateLimitError(msg) ? attempt * 1000 : attempt * 700;
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
  throw lastError;
}

function safeParseJsonObject(rawText: string | undefined, fallback: Record<string, unknown>) {
  const trimmed = (rawText ?? '').trim();
  if (!trimmed) return fallback;
  try {
    return JSON.parse(trimmed) as Record<string, unknown>;
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(trimmed.slice(start, end + 1)) as Record<string, unknown>;
      } catch {
        return fallback;
      }
    }
    return fallback;
  }
}

function executeEmbeddedTaxTool(
  toolName: string,
  args: Record<string, unknown>,
  orgInvoices: Invoice[]
): unknown {
  if (toolName === 'tunisian_tax_monthly_summary') {
    const allowedRates = new Set([0, 1, 1.5, 3, 10]);
    const rawRate = Number(args.rsRatePct);
    const rsRatePct = (allowedRates.has(rawRate) ? rawRate : 1) as WithholdingTaxRate;
    const rawThresh = Number(args.rsThresholdTnd);
    const rsThresholdTnd = Number.isFinite(rawThresh) && rawThresh >= 0 ? rawThresh : 1000;
    return computeMonthlyTunisianTaxSummary(orgInvoices, {
      rsRatePct,
      rsThresholdTnd,
    });
  }

  if (toolName === 'invoice_integrity_check') {
    const targetNum = String(args.invoiceNumber ?? '').trim().toLowerCase();
    const candidate =
      orgInvoices.find((i) => String(i.invoiceNumber ?? '').trim().toLowerCase() === targetNum) ??
      orgInvoices[0];
    if (!candidate) {
      return { found: false, message: 'Aucune facture correspondante dans le contexte.' };
    }
    const integrity = validateInvoiceIntegrity(candidate, orgInvoices);
    return {
      found: true,
      invoiceNumber: candidate.invoiceNumber,
      totalTtc: candidate.totalTtc,
      roundedTotalTtc: roundMillimes(Number(candidate.totalTtc ?? 0)),
      ...integrity,
    };
  }

  return { error: `Unknown tool: ${toolName}` };
}

function aiResponseArgs(
  contents: Array<Record<string, unknown>>,
  config: Record<string, unknown>
): Parameters<GoogleGenAI['models']['generateContent']>[0] {
  return {
    model: 'gemini-4-hydrogen',
    contents: contents as unknown as Parameters<GoogleGenAI['models']['generateContent']>[0]['contents'],
    config: config as unknown as Parameters<GoogleGenAI['models']['generateContent']>[0]['config'],
  };
}

async function runGeminiWithTaxTools(params: {
  ai: GoogleGenAI;
  systemInstruction: string;
  userPrompt: string;
  responseSchema: Record<string, unknown>;
  orgInvoices: Invoice[];
}): Promise<Record<string, unknown>> {
  const contents: Array<Record<string, unknown>> = [
    { role: 'user', parts: [{ text: params.userPrompt }] },
  ];

  const baseConfig: Record<string, unknown> = {
    systemInstruction: params.systemInstruction,
    thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    tools: [{ functionDeclarations: TAX_FUNCTION_DECLARATIONS }],
    responseMimeType: 'application/json',
    responseSchema: params.responseSchema,
  };

  let response = await generateContentWithRetry(
    params.ai,
    aiResponseArgs(contents, baseConfig)
  );

  for (let round = 0; round < 2; round++) {
    const functionCalls = response.functionCalls;
    const previousContent = response.candidates?.[0]?.content;
    if (!functionCalls || functionCalls.length === 0 || !previousContent) {
      break;
    }

    const responseParts: Array<Record<string, unknown>> = [];
    for (const fc of functionCalls) {
      const fcName = fc.name || 'unknown_tool';
      const fcArgs = (fc.args ?? {}) as Record<string, unknown>;
      const result = executeEmbeddedTaxTool(fcName, fcArgs, params.orgInvoices);
      responseParts.push({
        functionResponse: {
          id: fc.id,
          name: fcName,
          response: { result },
        },
      });
    }

    contents.push(previousContent as unknown as Record<string, unknown>);
    contents.push({ role: 'user', parts: responseParts });

    response = await generateContentWithRetry(
      params.ai,
      aiResponseArgs(contents, baseConfig)
    );
  }

  return safeParseJsonObject(response.text, {});
}

export async function runAgent1ExtractInvoice(args: Record<string, unknown>) {
  const started = Date.now();
  const { filename, mimeType, base64Data, existingInvoiceNumbers } = args;
  if (!filename || typeof filename !== 'string') {
    throw new Error('Filename is required.');
  }
  if (!mimeType || !ALLOWED_MIME_TYPES.has(String(mimeType))) {
    throw new Error('Format non supporté. Formats autorisés : PDF, JPG, PNG, WEBP, CSV, TXT.');
  }
  if (!base64Data || typeof base64Data !== 'string') {
    throw new Error('Document content is required.');
  }

  const ai = getGeminiClient();
  const systemInstruction = [
    'Tu es Agent 1, expert-comptable tunisien spécialisé en traitement automatisé de factures (FR, Arabe, Anglais).',
    'Analyse le document fourni (image, PDF ou texte) et extrais les champs comptables exacts au format JSON.',
    'Règles strictes :',
    '1. Ne jamais inventer ou deviner une valeur absente : mets null (chaîne vide pour les champs texte optionnels) si introuvable.',
    '2. En Tunisie, les taux de TVA standards sont 19%, 13%, 7% et 0%, et le droit de timbre fiscal général est souvent 1.000 TND.',
    '3. Formate les dates en YYYY-MM-DD si lisibles.',
    '4. Extrais aussi le mode de paiement (virement, cheque, especes, traite, carte ou non_specifie) s’il figure sur la pièce, et le texte OCR brut fidèle dans ocrText.',
    `5. Factures déjà existantes dans cette organisation (pour vérification de doublon) : ${JSON.stringify(
      Array.isArray(existingInvoiceNumbers) ? existingInvoiceNumbers.slice(0, 40) : []
    )}.`,
  ].join('\n');

  const parts: Array<{ inlineData?: { mimeType: string; data: string }; text?: string }> = [];
  if (mimeType === 'text/plain' || mimeType === 'text/csv') {
    const decodedText = Buffer.from(base64Data, 'base64').toString('utf8');
    parts.push({ text: `Contenu du document (${filename}):\n\n${decodedText.slice(0, 20000)}` });
  } else {
    parts.push({
      inlineData: {
        mimeType: String(mimeType),
        data: base64Data,
      },
    });
    parts.push({
      text: `Extrais toutes les données comptables de cette facture (${filename}) en TND ou devise d'origine.`,
    });
  }

  const response = await generateContentWithRetry(ai, {
    model: 'gemini-4-hydrogen',
    contents: { parts },
    config: {
      systemInstruction,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          invoiceType: { type: Type.STRING, description: "'purchase' or 'sale'" },
          invoiceNumber: { type: Type.STRING },
          supplierName: { type: Type.STRING },
          supplierTaxId: { type: Type.STRING, description: 'Matricule Fiscal fournisseur' },
          customerName: { type: Type.STRING },
          customerTaxId: { type: Type.STRING },
          invoiceDate: { type: Type.STRING, description: 'YYYY-MM-DD' },
          dueDate: { type: Type.STRING, description: 'YYYY-MM-DD' },
          currency: { type: Type.STRING },
          paymentMethod: {
            type: Type.STRING,
            description: "'virement', 'cheque', 'especes', 'traite', 'carte', or 'non_specifie'",
          },
          subtotalHt: { type: Type.NUMBER },
          vatRate: { type: Type.NUMBER },
          vatAmount: { type: Type.NUMBER },
          timbreFiscal: { type: Type.NUMBER },
          totalTtc: { type: Type.NUMBER },
          confidenceScore: { type: Type.NUMBER },
          ocrText: { type: Type.STRING },
          lineItems: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                description: { type: Type.STRING },
                quantity: { type: Type.NUMBER },
                unitPriceHt: { type: Type.NUMBER },
                vatRate: { type: Type.NUMBER },
                totalHt: { type: Type.NUMBER },
              },
            },
          },
        },
        required: [
          'invoiceType',
          'currency',
          'subtotalHt',
          'vatRate',
          'vatAmount',
          'timbreFiscal',
          'totalTtc',
          'confidenceScore',
          'ocrText',
          'lineItems',
        ],
      },
    },
  });

  const parsed = safeParseJsonObject(response.text, {});
  if (parsed && typeof parsed === 'object' && 'confidenceScore' in parsed) {
    parsed.confidenceScore = normalizeConfidenceScore(parsed.confidenceScore, 85);
  }
  return { extracted: parsed, executionMs: Date.now() - started };
}

export async function runAgent2ReconcileTransactions(args: Record<string, unknown>) {
  const started = Date.now();
  const { invoices, transactions, focusInvoiceId } = args;
  if (!Array.isArray(invoices) || !Array.isArray(transactions)) {
    throw new Error('invoices and transactions arrays are required.');
  }
  if (invoices.length === 0 || transactions.length === 0) {
    return { matches: [], executionMs: Math.max(1, Date.now() - started) };
  }

  const focusNote = focusInvoiceId
    ? `Priorité d'analyse : facture extraite ID "${String(focusInvoiceId)}" transmise par Agent 1.`
    : '';
  try {
    const ai = getGeminiClient();
    const response = await generateContentWithRetry(ai, {
      model: 'gemini-4-hydrogen',
      contents: `${focusNote}\nAnalyse ces factures et transactions bancaires (TND) pour proposer des rapprochements avec score de confiance et explication claire en français :\nFactures: ${JSON.stringify(
        invoices.slice(0, 25)
      )}\nTransactions: ${JSON.stringify(transactions.slice(0, 25))}`,
      config: {
        systemInstruction:
          'Tu es Agent 2, agent de rapprochement comptable tunisien connecté à Agent 1. Ne fabrique aucun montant. Explique exactement pourquoi deux documents correspondent ou présentent un écart.',
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            matches: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  invoiceId: { type: Type.STRING },
                  transactionId: { type: Type.STRING },
                  sourceDocLabel: { type: Type.STRING },
                  matchingDocLabel: { type: Type.STRING },
                  expectedAmount: { type: Type.NUMBER },
                  actualAmount: { type: Type.NUMBER },
                  differenceAmount: { type: Type.NUMBER },
                  confidenceScore: { type: Type.NUMBER },
                  status: { type: Type.STRING },
                  explanation: { type: Type.STRING },
                },
                required: [
                  'sourceDocLabel',
                  'matchingDocLabel',
                  'expectedAmount',
                  'actualAmount',
                  'status',
                  'explanation',
                ],
              },
            },
          },
        },
      },
    });

    const parsed = safeParseJsonObject(response.text, { matches: [] });
    const rawMatches = Array.isArray(parsed.matches) ? parsed.matches : [];
    const matches = rawMatches.map((m: Record<string, unknown>) => ({
      invoiceId: typeof m.invoiceId === 'string' ? m.invoiceId : null,
      transactionId: typeof m.transactionId === 'string' ? m.transactionId : null,
      sourceDocLabel:
        typeof m.sourceDocLabel === 'string' && m.sourceDocLabel.trim()
          ? m.sourceDocLabel.trim()
          : 'Facture',
      matchingDocLabel:
        typeof m.matchingDocLabel === 'string' && m.matchingDocLabel.trim()
          ? m.matchingDocLabel.trim()
          : 'Transaction bancaire',
      expectedAmount: Math.max(0, Number(m.expectedAmount) || 0),
      actualAmount: Math.max(0, Number(m.actualAmount) || 0),
      differenceAmount: Number.isFinite(Number(m.differenceAmount))
        ? Number(m.differenceAmount)
        : 0,
      confidenceScore: normalizeConfidenceScore(m.confidenceScore, 70),
      status: typeof m.status === 'string' && m.status.trim() ? m.status.trim() : 'requires_review',
      explanation:
        typeof m.explanation === 'string' && m.explanation.trim()
          ? m.explanation.trim()
          : 'Rapprochement proposé par Agent 2.',
    }));

    return { matches, executionMs: Date.now() - started };
  } catch (err) {
    if (!shouldUseDeterministicFallback(err)) {
      throw err;
    }
    return {
      matches: buildDeterministicReconciliation(invoices, transactions, focusInvoiceId),
      executionMs: Date.now() - started,
    };
  }
}

export async function runAgent3DetectAnomalies(args: Record<string, unknown>) {
  const started = Date.now();
  const { invoices, transactions, reconciliations, focusInvoiceId } = args;
  if (!Array.isArray(invoices)) {
    throw new Error('invoices array is required.');
  }
  if (invoices.length === 0) {
    return { anomalies: [], executionMs: Math.max(1, Date.now() - started) };
  }

  const reconHandoff =
    Array.isArray(reconciliations) && reconciliations.length > 0
      ? `\nRapprochements transmis par Agent 2 : ${JSON.stringify(reconciliations.slice(0, 20))}`
      : '';
  const focusNote = focusInvoiceId
    ? `Pièce prioritaire transmise par Agent 1 : "${String(focusInvoiceId)}".\n`
    : '';

  try {
    const ai = getGeminiClient();
    const response = await generateContentWithRetry(ai, {
      model: 'gemini-4-hydrogen',
      contents: `${focusNote}Inspecte ces factures, transactions et écarts de rapprochement pour repérer les incohérences (écarts HT+TVA+Timbre vs TTC, taux TVA inhabituels, doublons potentiels, écarts de paiement, matricules manquants) :\nFactures: ${JSON.stringify(
        invoices.slice(0, 30)
      )}\nTransactions: ${JSON.stringify((Array.isArray(transactions) ? transactions : []).slice(0, 20))}${reconHandoff}`,
      config: {
        systemInstruction:
          "Tu es Agent 3, agent de détection d'anomalies comptables en Tunisie connecté aux Agents 1 et 2. RÈGLE IMPÉRATIVE : ne classe JAMAIS une transaction ou facture comme 'fraude'. Indique uniquement des incohérences factuelles nécessitant une revue humaine.",
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            anomalies: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  invoiceId: { type: Type.STRING },
                  anomalyType: { type: Type.STRING },
                  severity: { type: Type.STRING },
                  referenceLabel: { type: Type.STRING },
                  explanation: { type: Type.STRING },
                },
                required: ['anomalyType', 'severity', 'explanation'],
              },
            },
          },
        },
      },
    });

    const parsed = safeParseJsonObject(response.text, { anomalies: [] });
    const rawAnomalies = Array.isArray(parsed.anomalies) ? parsed.anomalies : [];
    const anomalies = rawAnomalies.map((a: Record<string, unknown>) => ({
      invoiceId: typeof a.invoiceId === 'string' ? a.invoiceId : null,
      anomalyType:
        typeof a.anomalyType === 'string' && a.anomalyType.trim()
          ? a.anomalyType.trim()
          : 'data_inconsistency',
      severity: typeof a.severity === 'string' && a.severity.trim() ? a.severity.trim() : 'medium',
      referenceLabel:
        typeof a.referenceLabel === 'string' && a.referenceLabel.trim()
          ? a.referenceLabel.trim()
          : null,
      explanation:
        typeof a.explanation === 'string' && a.explanation.trim()
          ? a.explanation.trim()
          : 'Point de vigilance comptable à vérifier.',
    }));

    return { anomalies, executionMs: Date.now() - started };
  } catch (err) {
    if (!shouldUseDeterministicFallback(err)) {
      throw err;
    }
    return {
      anomalies: buildDeterministicAnomalies(invoices, reconciliations, focusInvoiceId),
      executionMs: Date.now() - started,
    };
  }
}

export async function runAgent4RagAssistant(args: Record<string, unknown>) {
  const started = Date.now();
  const { question, language, organizationContext } = args;
  if (!question || typeof question !== 'string' || !question.trim()) {
    throw new Error('Question is required.');
  }

  const orgCtx = (organizationContext ?? {}) as Record<string, unknown>;
  const orgInvoices = Array.isArray(orgCtx.invoices) ? (orgCtx.invoices as Invoice[]) : [];

  const systemInstruction = [
    'Tu es Agent 4, assistant comptable IA multilingue de ACCOUNTING AI AGENT — Tunisia.',
    'Tu comprends parfaitement le Français, l’Arabe, la Derja tunisienne (ex: "Aatini les factures eli mazelt ma tkhalsouch") et l’Anglais.',
    'Réponds dans la langue de la question (ou en français clair si la question est en Derja franco-arabe, en reprenant les termes pertinents).',
    'Pour les calculs de TVA mensuelle, retenue à la source ou vérification arithmétique d’une facture, utilise si besoin les fonctions disponibles.',
    'RÈGLES STRICTES :',
    '1. Utilise UNIQUEMENT les données de l’organisation fournies dans le contexte ci-dessous.',
    '2. N’invente JAMAIS un chiffre, une facture ou un fournisseur manquant. Si une information est absente, dis-le explicitement.',
    '3. Cite toujours tes sources (numéro de facture, nom du document, date, montant en TND à 3 décimales).',
    '4. Rappel : l’IA assiste le comptable mais ne soumet jamais de déclaration fiscale et ne valide aucun paiement de manière autonome.',
    `Contexte comptable autorisé de l'organisation :\n${JSON.stringify(orgCtx)}`,
  ].join('\n');

  try {
    const ai = getGeminiClient();
    const parsed = await runGeminiWithTaxTools({
      ai,
      systemInstruction,
      userPrompt: `Langue préférée UI: ${String(language || 'fr')}\nQuestion utilisateur: ${question.trim()}`,
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          answer: { type: Type.STRING },
          citations: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                sourceLabel: { type: Type.STRING },
                reference: { type: Type.STRING },
                excerpt: { type: Type.STRING },
              },
            },
          },
        },
        required: ['answer', 'citations'],
      },
      orgInvoices,
    });

    return {
      answer: typeof parsed.answer === 'string' ? parsed.answer : 'Aucune réponse générée.',
      citations: Array.isArray(parsed.citations) ? parsed.citations : [],
      executionMs: Date.now() - started,
    };
  } catch (err) {
    if (!shouldUseDeterministicFallback(err)) {
      throw err;
    }
    const fallback = buildDeterministicRagAnswer({
      question: question.trim(),
      organizationContext: orgCtx,
    });
    return {
      ...fallback,
      executionMs: Date.now() - started,
    };
  }
}

export async function runAgent5FinancialSummary(args: Record<string, unknown>) {
  const started = Date.now();
  const { validatedInvoices, periodLabel, handoffContext } = args;
  if (!Array.isArray(validatedInvoices)) {
    throw new Error('validatedInvoices array is required.');
  }
  if (validatedInvoices.length === 0) {
    return {
      summary: 'Aucune facture validée sur la période sélectionnée.',
      executionMs: Math.max(1, Date.now() - started),
    };
  }

  const handoffNote = handoffContext
    ? `\nAlertes opérationnelles transmises par les Agents 2 & 3 (hors calcul des totaux validés) : ${JSON.stringify(
        handoffContext
      )}`
    : '';

  try {
    const ai = getGeminiClient();
    const response = await generateContentWithRetry(ai, {
      model: 'gemini-4-hydrogen',
      contents: `Génère une note de synthèse financière exécutive (max 140 mots) pour la période "${
        String(periodLabel || 'Période en cours')
      }" en TND à partir uniquement de ces factures validées : ${JSON.stringify(
        validatedInvoices.slice(0, 40)
      )}${handoffNote}`,
      config: {
        systemInstruction:
          'Tu es Agent 5, directeur financier en Tunisie connecté aux autres agents IA. Rédige une synthèse claire en français basée exclusivement sur les factures validées transmises (TVA collectée/déductible, trésorerie impayée), tout en mentionnant brièvement les éventuels points de vigilance ou factures en attente transmis par les agents amont.',
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    return {
      summary: (response.text ?? '').trim(),
      executionMs: Date.now() - started,
    };
  } catch (err) {
    if (!shouldUseDeterministicFallback(err)) {
      throw err;
    }
    return {
      summary: buildDeterministicCfoSummary(
        validatedInvoices,
        typeof periodLabel === 'string' ? periodLabel : undefined,
        (handoffContext ?? undefined) as Record<string, unknown> | undefined
      ),
      executionMs: Date.now() - started,
    };
  }
}

export async function runPipelineSynthesis(args: Record<string, unknown>) {
  const started = Date.now();
  const { question, organizationContext, validatedInvoices, handoffContext } = args;
  if (!question || !Array.isArray(validatedInvoices)) {
    throw new Error('question and validatedInvoices are required.');
  }

  const orgCtx = (organizationContext ?? {}) as Record<string, unknown>;
  const orgInvoices = Array.isArray(orgCtx.invoices) ? (orgCtx.invoices as Invoice[]) : [];

  const systemInstruction = [
    'Tu exécutes la phase finale liée entre Agent 4 (RAG Comptable Tunisie) et Agent 5 (Reporting CFO).',
    'RÈGLES STRICTES :',
    '1. ragAnswer : réponds précisément à la question en citant factures, montants TND (3 décimales), rapprochements (Agent 2) et anomalies (Agent 3) sans jamais inventer de chiffre.',
    '2. citations : liste les sources vérifiables utilisées.',
    '3. cfoSummary : rédige une note financière exécutive (max 120 mots) calculée EXCLUSIVEMENT sur validatedInvoices (TVA collectée/déductible, impayés validés), tout en signalant brièvement les alertes/validations en attente transmises par les agents amont.',
  ].join('\n');

  try {
    const ai = getGeminiClient();
    const parsed = await runGeminiWithTaxTools({
      ai,
      systemInstruction,
      userPrompt: `Question RAG : ${String(question)}\nContexte organisation (Agents 1-3) : ${JSON.stringify(
        orgCtx
      )}\nFactures validées pour calcul CFO : ${JSON.stringify(
        validatedInvoices.slice(0, 30)
      )}\nAlertes amont : ${JSON.stringify(handoffContext ?? {})}`,
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          ragAnswer: { type: Type.STRING },
          citations: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                sourceLabel: { type: Type.STRING },
                reference: { type: Type.STRING },
                excerpt: { type: Type.STRING },
              },
            },
          },
          cfoSummary: { type: Type.STRING },
        },
        required: ['ragAnswer', 'citations', 'cfoSummary'],
      },
      orgInvoices,
    });

    return {
      ragAnswer: typeof parsed.ragAnswer === 'string' ? parsed.ragAnswer : '',
      citations: Array.isArray(parsed.citations) ? parsed.citations : [],
      cfoSummary: typeof parsed.cfoSummary === 'string' ? parsed.cfoSummary : '',
      executionMs: Date.now() - started,
    };
  } catch (err) {
    if (!shouldUseDeterministicFallback(err)) {
      throw err;
    }
    const rag = buildDeterministicRagAnswer({
      question: String(question),
      organizationContext: orgCtx,
      validatedInvoices,
      handoffContext: (handoffContext ?? undefined) as Record<string, unknown> | undefined,
    });
    const cfoSummary = buildDeterministicCfoSummary(
      validatedInvoices,
      'Synthèse Pipeline',
      (handoffContext ?? undefined) as Record<string, unknown> | undefined
    );
    return {
      ragAnswer: rag.answer,
      citations: rag.citations,
      cfoSummary,
      executionMs: Date.now() - started,
    };
  }
}
