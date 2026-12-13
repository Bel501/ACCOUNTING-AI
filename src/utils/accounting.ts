import type {
  Anomaly,
  DashboardKpis,
  Invoice,
  InvoiceLineItem,
  ReconciliationStatus,
  Transaction,
} from '../types/accounting';

export const TUNISIAN_VAT_RATES = [0, 7, 13, 19] as const;

export function roundMillimes(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 1000) / 1000;
}

export function formatTND(value: number | string | null | undefined): string {
  const num = typeof value === 'string' ? parseFloat(value) : Number(value ?? 0);
  const safe = Number.isFinite(num) ? num : 0;
  return `${safe.toLocaleString('fr-TN', {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
  })} TND`;
}

export function computeInvoiceTotals(
  items: InvoiceLineItem[],
  timbreFiscal = 1.0
): {
  subtotalHt: number;
  vatAmount: number;
  timbreFiscal: number;
  totalTtc: number;
} {
  let subtotalHt = 0;
  let vatAmount = 0;

  for (const item of items) {
    const qty = Number(item.quantity) || 0;
    const price = Number(item.unitPriceHt) || 0;
    const lineHt = item.totalHt > 0 ? Number(item.totalHt) : qty * price;
    const rate = Number(item.vatRate) || 0;
    subtotalHt += lineHt;
    vatAmount += lineHt * (rate / 100);
  }

  const cleanHt = roundMillimes(subtotalHt);
  const cleanVat = roundMillimes(vatAmount);
  const cleanTimbre = roundMillimes(timbreFiscal);
  const totalTtc = roundMillimes(cleanHt + cleanVat + cleanTimbre);

  return {
    subtotalHt: cleanHt,
    vatAmount: cleanVat,
    timbreFiscal: cleanTimbre,
    totalTtc,
  };
}

export function validateInvoiceIntegrity(
  candidate: Partial<Invoice>,
  existingInvoices: Invoice[]
): {
  missingFields: string[];
  isPossibleDuplicate: boolean;
  duplicateReason: string | null;
  adjustedConfidence: number;
} {
  const asTrimmedStr = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  const missingFields: string[] = [];

  if (!asTrimmedStr(candidate.invoiceNumber)) missingFields.push('invoiceNumber');
  if (candidate.invoiceType === 'sale') {
    if (!asTrimmedStr(candidate.customerName)) missingFields.push('customerName');
  } else {
    if (!asTrimmedStr(candidate.supplierName)) missingFields.push('supplierName');
    if (!asTrimmedStr(candidate.supplierTaxId)) missingFields.push('supplierTaxId');
  }
  if (!asTrimmedStr(candidate.invoiceDate)) missingFields.push('invoiceDate');
  if (!candidate.totalTtc || Number(candidate.totalTtc) <= 0) {
    missingFields.push('totalTtc');
  }

  const ht = Number(candidate.subtotalHt ?? 0);
  const vat = Number(candidate.vatAmount ?? 0);
  const timbre = Number(candidate.timbreFiscal ?? 0);
  const ttc = Number(candidate.totalTtc ?? 0);

  if (ttc > 0 && Math.abs(ht + vat + timbre - ttc) > 0.5) {
    missingFields.push('arithmetic_mismatch_ht_tva_ttc');
  }

  const vatRate = Number(candidate.vatRate ?? 19);
  if (!TUNISIAN_VAT_RATES.includes(vatRate as (typeof TUNISIAN_VAT_RATES)[number])) {
    missingFields.push('non_standard_tunisian_vat_rate');
  }

  let isPossibleDuplicate = false;
  let duplicateReason: string | null = null;

  const cleanNum = asTrimmedStr(candidate.invoiceNumber).toLowerCase();
  if (cleanNum) {
    const match = existingInvoices.find(
      (inv) =>
        inv.id !== candidate.id &&
        asTrimmedStr(inv.invoiceNumber).toLowerCase() === cleanNum
    );
    if (match) {
      isPossibleDuplicate = true;
      duplicateReason = `Numéro de facture ${candidate.invoiceNumber} déjà présent dans l'organisation.`;
    }
  }

  if (!isPossibleDuplicate && asTrimmedStr(candidate.supplierName) && ttc > 0 && asTrimmedStr(candidate.invoiceDate)) {
    const similar = existingInvoices.find(
      (inv) =>
        inv.id !== candidate.id &&
        asTrimmedStr(inv.supplierName).toLowerCase() === asTrimmedStr(candidate.supplierName).toLowerCase() &&
        Math.abs(inv.totalTtc - ttc) < 0.005 &&
        asTrimmedStr(inv.invoiceDate) === asTrimmedStr(candidate.invoiceDate)
    );
    if (similar) {
      isPossibleDuplicate = true;
      duplicateReason = `Montant identique (${formatTND(ttc)}) pour ${candidate.supplierName} à la même date (${candidate.invoiceDate}).`;
    }
  }

  const baseConfidence = Number(candidate.aiConfidence ?? 88);
  const penalty = missingFields.length * 6 + (isPossibleDuplicate ? 15 : 0);
  const adjustedConfidence = Math.max(15, Math.min(99.5, Math.round((baseConfidence - penalty) * 10) / 10));

  return {
    missingFields,
    isPossibleDuplicate,
    duplicateReason,
    adjustedConfidence,
  };
}

export function computeDashboardKpis(
  invoices: Invoice[],
  anomalies: Anomaly[]
): DashboardKpis {
  const validated = invoices.filter((inv) => inv.validationStatus === 'validated');
  const pendingValidationsCount = invoices.filter(
    (inv) => inv.validationStatus === 'pending_validation'
  ).length;

  let totalPurchasesTnd = 0;
  let totalSalesTnd = 0;
  let unpaidInvoicesCount = 0;
  let unpaidInvoicesTnd = 0;

  const monthLabels = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sep', 'Oct', 'Nov', 'Déc'];
  const monthBuckets = monthLabels.map((month) => ({
    month,
    purchasesTnd: 0,
    salesTnd: 0,
  }));

  for (const inv of validated) {
    const amount = Number(inv.totalTtc) || 0;
    if (inv.invoiceType === 'purchase') {
      totalPurchasesTnd += amount;
    } else {
      totalSalesTnd += amount;
    }

    if (inv.paymentStatus !== 'paid') {
      unpaidInvoicesCount += 1;
      unpaidInvoicesTnd += amount;
    }

    if (typeof inv.invoiceDate === 'string' && /^\d{4}-\d{2}/.test(inv.invoiceDate)) {
      const monthIdx = parseInt(inv.invoiceDate.slice(5, 7), 10) - 1;
      if (monthIdx >= 0 && monthIdx < 12) {
        if (inv.invoiceType === 'purchase') {
          monthBuckets[monthIdx].purchasesTnd = roundMillimes(
            monthBuckets[monthIdx].purchasesTnd + amount
          );
        } else {
          monthBuckets[monthIdx].salesTnd = roundMillimes(
            monthBuckets[monthIdx].salesTnd + amount
          );
        }
      }
    }
  }

  return {
    totalInvoicesProcessed: invoices.length,
    totalPurchasesTnd: roundMillimes(totalPurchasesTnd),
    totalSalesTnd: roundMillimes(totalSalesTnd),
    unpaidInvoicesCount,
    unpaidInvoicesTnd: roundMillimes(unpaidInvoicesTnd),
    pendingValidationsCount,
    openAnomaliesCount: anomalies.filter((a) => !a.isResolved).length,
    monthlyOverview: monthBuckets.filter(
      (b) => b.purchasesTnd > 0 || b.salesTnd > 0
    ),
  };
}

export function reconcileInvoiceAndTransaction(
  invoice: Invoice,
  transaction: Transaction
): {
  expectedAmount: number;
  actualAmount: number;
  differenceAmount: number;
  confidenceScore: number;
  status: ReconciliationStatus;
  explanation: string;
} {
  const expectedAmount = roundMillimes(invoice.totalTtc);
  const actualAmount = roundMillimes(transaction.amount);
  const differenceAmount = roundMillimes(expectedAmount - actualAmount);
  const absDiff = Math.abs(differenceAmount);

  const refMatch = Boolean(
    invoice.invoiceNumber &&
      (transaction.reference.toLowerCase().includes(invoice.invoiceNumber.toLowerCase()) ||
        transaction.description.toLowerCase().includes(invoice.invoiceNumber.toLowerCase()))
  );

  if (absDiff <= 0.01 && refMatch) {
    return {
      expectedAmount,
      actualAmount,
      differenceAmount,
      confidenceScore: 98.5,
      status: 'matched',
      explanation: `Correspondance exacte de référence (${invoice.invoiceNumber}) et de montant (${formatTND(expectedAmount)}).`,
    };
  }

  if (absDiff <= 0.01) {
    return {
      expectedAmount,
      actualAmount,
      differenceAmount,
      confidenceScore: 86,
      status: 'requires_review',
      explanation: `Montant concordant (${formatTND(expectedAmount)}), mais référence non explicite sur le libellé bancaire.`,
    };
  }

  if (actualAmount > 0 && actualAmount < expectedAmount) {
    return {
      expectedAmount,
      actualAmount,
      differenceAmount,
      confidenceScore: 74,
      status: 'partially_matched',
      explanation: `Règlement partiel détecté : écart restant de ${formatTND(absDiff)}.`,
    };
  }

  return {
    expectedAmount,
    actualAmount,
    differenceAmount,
    confidenceScore: 38,
    status: 'unmatched',
    explanation: `Écart significatif de ${formatTND(absDiff)} entre la facture et l'écriture.`,
  };
}

export function detectAccountingAnomalies(
  invoices: Invoice[]
): Array<{
  invoiceId: string;
  anomalyType: string;
  severity: 'low' | 'medium' | 'high';
  explanation: string;
  referenceLabel: string;
}> {
  const findings: Array<{
    invoiceId: string;
    anomalyType: string;
    severity: 'low' | 'medium' | 'high';
    explanation: string;
    referenceLabel: string;
  }> = [];

  const seenNumbers = new Map<string, string>();

  for (const inv of invoices) {
    const label = inv.invoiceNumber || inv.supplierName || inv.id;

    if (inv.invoiceType === 'purchase' && !inv.supplierTaxId?.trim()) {
      findings.push({
        invoiceId: inv.id,
        anomalyType: 'missing_tax_id',
        severity: 'medium',
        referenceLabel: label,
        explanation: `Matricule fiscal fournisseur manquant sur ${label} : vérification humaine requise avant déduction TVA.`,
      });
    }

    if (!TUNISIAN_VAT_RATES.includes(Number(inv.vatRate) as (typeof TUNISIAN_VAT_RATES)[number])) {
      findings.push({
        invoiceId: inv.id,
        anomalyType: 'unusual_vat_rate',
        severity: 'high',
        referenceLabel: label,
        explanation: `Taux de TVA inhabituel (${inv.vatRate}%) détecté sur ${label} hors barèmes usuels tunisiens (0%, 7%, 13%, 19%). À vérifier par le comptable.`,
      });
    }

    if (inv.totalTtc > 0 && Math.abs(inv.subtotalHt + inv.vatAmount + inv.timbreFiscal - inv.totalTtc) > 0.5) {
      findings.push({
        invoiceId: inv.id,
        anomalyType: 'arithmetic_discrepancy',
        severity: 'high',
        referenceLabel: label,
        explanation: `Écart arithmétique entre HT (${formatTND(inv.subtotalHt)}) + TVA (${formatTND(inv.vatAmount)}) + Timbre (${formatTND(inv.timbreFiscal)}) et TTC (${formatTND(inv.totalTtc)}).`,
      });
    }

    if (inv.invoiceNumber) {
      const key = inv.invoiceNumber.trim().toLowerCase();
      if (seenNumbers.has(key)) {
        findings.push({
          invoiceId: inv.id,
          anomalyType: 'possible_duplicate_invoice',
          severity: 'high',
          referenceLabel: label,
          explanation: `Possible doublon détecté : le numéro ${inv.invoiceNumber} apparaît plusieurs fois dans le journal de l'organisation.`,
        });
      } else {
        seenNumbers.set(key, inv.id);
      }
    }
  }

  return findings;
}
