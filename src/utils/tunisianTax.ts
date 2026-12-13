import type { Invoice } from '../types/accounting.ts';
import { roundMillimes } from './accounting.ts';

export type WithholdingTaxRate = 0 | 1 | 1.5 | 3 | 10;

export const WITHHOLDING_TAX_OPTIONS: Array<{
  rate: WithholdingTaxRate;
  label: string;
}> = [
  { rate: 1, label: '1,0% — Achats biens & services ≥ 1 000 TND TTC (régime IS)' },
  { rate: 1.5, label: '1,5% — Marchés & prestations ≥ 1 000 TND TTC' },
  { rate: 3, label: '3,0% — Commissions, courtages & prestations techniques' },
  { rate: 10, label: '10,0% — Honoraires (personnes morales / loyers)' },
  { rate: 0, label: '0,0% — Exonéré / non soumis à retenue' },
];

export interface MonthlyTunisianTaxRow {
  monthKey: string;
  monthLabel: string;
  salesCount: number;
  purchasesCount: number;
  salesHt: number;
  vatCollected19: number;
  vatCollected13: number;
  vatCollected7: number;
  vatCollectedOther: number;
  vatCollectedTotal: number;
  purchasesHt: number;
  vatDeductibleTotal: number;
  netVatTnd: number;
  totalTimbreFiscal: number;
  rsEligibleCount: number;
  rsBaseTtc: number;
  rsAmountTnd: number;
  netPayableAfterRsTnd: number;
}

export interface MonthlyTaxSummaryResult {
  rows: MonthlyTunisianTaxRow[];
  totals: MonthlyTunisianTaxRow;
  rsRatePct: WithholdingTaxRate;
  rsThresholdTnd: number;
}

const FRENCH_MONTHS = [
  'Janvier',
  'Février',
  'Mars',
  'Avril',
  'Mai',
  'Juin',
  'Juillet',
  'Août',
  'Septembre',
  'Octobre',
  'Novembre',
  'Décembre',
];

export function formatMonthLabel(monthKey: string): string {
  const m = monthKey.match(/^(\d{4})-(\d{2})$/);
  if (!m) return monthKey;
  const year = m[1];
  const idx = Number(m[2]) - 1;
  const monthName = FRENCH_MONTHS[idx] ?? m[2];
  return `${monthName} ${year}`;
}

export function coerceDateString(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? '' : value.toISOString();
  }
  if (value && typeof value === 'object') {
    const record = value as { toDate?: () => Date; seconds?: number };
    if (typeof record.toDate === 'function') {
      try {
        const d = record.toDate();
        return d instanceof Date && !Number.isNaN(d.getTime()) ? d.toISOString() : '';
      } catch {
        return '';
      }
    }
    if (typeof record.seconds === 'number' && Number.isFinite(record.seconds)) {
      const d = new Date(record.seconds * 1000);
      return Number.isNaN(d.getTime()) ? '' : d.toISOString();
    }
  }
  return '';
}

export function extractInvoiceMonthKey(inv: Pick<Invoice, 'invoiceDate' | 'createdAt'>): string {
  const candidate = coerceDateString(inv.invoiceDate) || coerceDateString(inv.createdAt);
  const isoMatch = candidate.match(/^(\d{4})-(\d{2})/);
  if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}`;
  const frMatch = candidate.match(/^\d{2}\/(\d{2})\/(\d{4})$/);
  if (frMatch) return `${frMatch[2]}-${frMatch[1]}`;
  return 'Non datée';
}

export function computeRetentionUntilDate(baseDateStr?: unknown): string {
  const coerced = coerceDateString(baseDateStr);
  const parsed = coerced ? new Date(coerced) : new Date();
  const d = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  const retention = new Date(Date.UTC(d.getUTCFullYear() + 10, d.getUTCMonth(), d.getUTCDate()));
  return retention.toISOString().slice(0, 10);
}

function emptyRow(monthKey: string): MonthlyTunisianTaxRow {
  return {
    monthKey,
    monthLabel: formatMonthLabel(monthKey),
    salesCount: 0,
    purchasesCount: 0,
    salesHt: 0,
    vatCollected19: 0,
    vatCollected13: 0,
    vatCollected7: 0,
    vatCollectedOther: 0,
    vatCollectedTotal: 0,
    purchasesHt: 0,
    vatDeductibleTotal: 0,
    netVatTnd: 0,
    totalTimbreFiscal: 0,
    rsEligibleCount: 0,
    rsBaseTtc: 0,
    rsAmountTnd: 0,
    netPayableAfterRsTnd: 0,
  };
}

export function computeMonthlyTunisianTaxSummary(
  invoices: Invoice[],
  options?: {
    rsRatePct?: WithholdingTaxRate;
    rsThresholdTnd?: number;
  }
): MonthlyTaxSummaryResult {
  const rsRatePct: WithholdingTaxRate = options?.rsRatePct ?? 1;
  const rsThresholdTnd =
    typeof options?.rsThresholdTnd === 'number' && options.rsThresholdTnd >= 0
      ? options.rsThresholdTnd
      : 1000;

  const validated = invoices.filter((inv) => inv.validationStatus === 'validated');
  const map = new Map<string, MonthlyTunisianTaxRow>();

  for (const inv of validated) {
    const monthKey = extractInvoiceMonthKey(inv);
    const row = map.get(monthKey) ?? emptyRow(monthKey);

    const ht = roundMillimes(Number(inv.subtotalHt) || 0);
    const vat = roundMillimes(Number(inv.vatAmount) || 0);
    const timbre = roundMillimes(Number(inv.timbreFiscal) || 0);
    const ttc = roundMillimes(Number(inv.totalTtc) || 0);
    const vatRate = Number(inv.vatRate) || 0;

    row.totalTimbreFiscal = roundMillimes(row.totalTimbreFiscal + timbre);

    if (inv.invoiceType === 'sale') {
      row.salesCount += 1;
      row.salesHt = roundMillimes(row.salesHt + ht);
      row.vatCollectedTotal = roundMillimes(row.vatCollectedTotal + vat);
      if (Math.abs(vatRate - 19) < 0.1) {
        row.vatCollected19 = roundMillimes(row.vatCollected19 + vat);
      } else if (Math.abs(vatRate - 13) < 0.1) {
        row.vatCollected13 = roundMillimes(row.vatCollected13 + vat);
      } else if (Math.abs(vatRate - 7) < 0.1) {
        row.vatCollected7 = roundMillimes(row.vatCollected7 + vat);
      } else {
        row.vatCollectedOther = roundMillimes(row.vatCollectedOther + vat);
      }
    } else {
      row.purchasesCount += 1;
      row.purchasesHt = roundMillimes(row.purchasesHt + ht);
      row.vatDeductibleTotal = roundMillimes(row.vatDeductibleTotal + vat);

      if (rsRatePct > 0 && ttc >= rsThresholdTnd) {
        const rs = roundMillimes((ttc * rsRatePct) / 100);
        row.rsEligibleCount += 1;
        row.rsBaseTtc = roundMillimes(row.rsBaseTtc + ttc);
        row.rsAmountTnd = roundMillimes(row.rsAmountTnd + rs);
        row.netPayableAfterRsTnd = roundMillimes(row.netPayableAfterRsTnd + (ttc - rs));
      } else {
        row.netPayableAfterRsTnd = roundMillimes(row.netPayableAfterRsTnd + ttc);
      }
    }

    row.netVatTnd = roundMillimes(row.vatCollectedTotal - row.vatDeductibleTotal);
    map.set(monthKey, row);
  }

  const rows = Array.from(map.values()).sort((a, b) =>
    b.monthKey.localeCompare(a.monthKey)
  );

  const totals = emptyRow('TOTAL');
  totals.monthLabel = 'Total période validée';
  for (const r of rows) {
    totals.salesCount += r.salesCount;
    totals.purchasesCount += r.purchasesCount;
    totals.salesHt = roundMillimes(totals.salesHt + r.salesHt);
    totals.vatCollected19 = roundMillimes(totals.vatCollected19 + r.vatCollected19);
    totals.vatCollected13 = roundMillimes(totals.vatCollected13 + r.vatCollected13);
    totals.vatCollected7 = roundMillimes(totals.vatCollected7 + r.vatCollected7);
    totals.vatCollectedOther = roundMillimes(totals.vatCollectedOther + r.vatCollectedOther);
    totals.vatCollectedTotal = roundMillimes(totals.vatCollectedTotal + r.vatCollectedTotal);
    totals.purchasesHt = roundMillimes(totals.purchasesHt + r.purchasesHt);
    totals.vatDeductibleTotal = roundMillimes(totals.vatDeductibleTotal + r.vatDeductibleTotal);
    totals.netVatTnd = roundMillimes(totals.netVatTnd + r.netVatTnd);
    totals.totalTimbreFiscal = roundMillimes(totals.totalTimbreFiscal + r.totalTimbreFiscal);
    totals.rsEligibleCount += r.rsEligibleCount;
    totals.rsBaseTtc = roundMillimes(totals.rsBaseTtc + r.rsBaseTtc);
    totals.rsAmountTnd = roundMillimes(totals.rsAmountTnd + r.rsAmountTnd);
    totals.netPayableAfterRsTnd = roundMillimes(
      totals.netPayableAfterRsTnd + r.netPayableAfterRsTnd
    );
  }

  return {
    rows,
    totals,
    rsRatePct,
    rsThresholdTnd,
  };
}
