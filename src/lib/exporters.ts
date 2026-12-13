import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import type { FinancialReport, Invoice } from '../types/accounting';
import { formatTND } from '../utils/accounting';
import { formatPaymentMethodLabel } from '../utils/paymentMethods';
import type { MonthlyTaxSummaryResult } from '../utils/tunisianTax';

export function exportInvoicesToExcel(invoices: Invoice[], orgName: string) {
  const rows = invoices.map((inv) => ({
    'N° Facture': inv.invoiceNumber || '-',
    Type: inv.invoiceType === 'purchase' ? 'Achat' : 'Vente',
    Tiers: inv.supplierName || inv.customerName || '-',
    'Matricule Fiscal': inv.supplierTaxId || inv.customerTaxId || '-',
    Date: inv.invoiceDate || '-',
    Échéance: inv.dueDate || '-',
    'HT (TND)': inv.subtotalHt,
    'TVA (%)': inv.vatRate,
    'TVA (TND)': inv.vatAmount,
    'Timbre (TND)': inv.timbreFiscal,
    'TTC (TND)': inv.totalTtc,
    Validation: inv.validationStatus,
    Paiement: inv.paymentStatus,
    'Mode de paiement': formatPaymentMethodLabel(inv.paymentMethod),
  }));

  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Factures TND');
  const safeOrg = orgName.replace(/[^a-zA-Z0-9]+/g, '_').slice(0, 24) || 'Cabinet';
  XLSX.writeFile(workbook, `${safeOrg}_factures_tnd.xlsx`);
}

export function exportMonthlyTaxSummaryToExcel(
  summary: MonthlyTaxSummaryResult,
  orgName: string
) {
  const rows: Array<Record<string, string | number>> = summary.rows.map((r) => ({
    Mois: r.monthLabel,
    'Ventes HT (TND)': r.salesHt,
    'TVA Collectée 19% (TND)': r.vatCollected19,
    'TVA Collectée 13% (TND)': r.vatCollected13,
    'TVA Collectée 7% (TND)': r.vatCollected7,
    'Total TVA Collectée (TND)': r.vatCollectedTotal,
    'Achats HT (TND)': r.purchasesHt,
    'TVA Déductible (TND)': r.vatDeductibleTotal,
    'TVA Nette à payer / Crédit (TND)': r.netVatTnd,
    'Timbre Fiscal (TND)': r.totalTimbreFiscal,
    [`Base RS TTC >= ${summary.rsThresholdTnd} TND`]: r.rsBaseTtc,
    'Taux RS (%)': summary.rsRatePct,
    'Montant Retenue à la Source (TND)': r.rsAmountTnd,
    'Net à payer Fournisseurs (TND)': r.netPayableAfterRsTnd,
    'Factures validées': r.salesCount + r.purchasesCount,
  }));

  rows.push({
    Mois: 'TOTAL PÉRIODE VALIDÉE',
    'Ventes HT (TND)': summary.totals.salesHt,
    'TVA Collectée 19% (TND)': summary.totals.vatCollected19,
    'TVA Collectée 13% (TND)': summary.totals.vatCollected13,
    'TVA Collectée 7% (TND)': summary.totals.vatCollected7,
    'Total TVA Collectée (TND)': summary.totals.vatCollectedTotal,
    'Achats HT (TND)': summary.totals.purchasesHt,
    'TVA Déductible (TND)': summary.totals.vatDeductibleTotal,
    'TVA Nette à payer / Crédit (TND)': summary.totals.netVatTnd,
    'Timbre Fiscal (TND)': summary.totals.totalTimbreFiscal,
    [`Base RS TTC >= ${summary.rsThresholdTnd} TND`]: summary.totals.rsBaseTtc,
    'Taux RS (%)': summary.rsRatePct,
    'Montant Retenue à la Source (TND)': summary.totals.rsAmountTnd,
    'Net à payer Fournisseurs (TND)': summary.totals.netPayableAfterRsTnd,
    'Factures validées':
      summary.totals.salesCount + summary.totals.purchasesCount,
  });

  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'TVA & Retenue Source');
  const safeOrg = orgName.replace(/[^a-zA-Z0-9]+/g, '_').slice(0, 24) || 'Cabinet';
  XLSX.writeFile(workbook, `${safeOrg}_tva_retenue_source.xlsx`);
}

export function exportReportToPdf(
  report: FinancialReport,
  orgName: string,
  validatedInvoices: Invoice[],
  aiNarrative?: string
) {
  const doc = new jsPDF();
  doc.setFontSize(16);
  doc.text('ACCOUNTING AI AGENT — Tunisia', 14, 18);
  doc.setFontSize(11);
  doc.text(`Organisation : ${orgName}`, 14, 26);
  doc.text(`Rapport : ${report.title}`, 14, 33);
  doc.text(`Période : ${report.periodLabel}`, 14, 40);

  doc.setFontSize(12);
  doc.text(`Revenus validés : ${formatTND(report.totalRevenueTnd)}`, 14, 52);
  doc.text(`Dépenses validées : ${formatTND(report.totalExpensesTnd)}`, 14, 59);
  doc.text(`TVA Nette : ${formatTND(report.netVatTnd)}`, 14, 66);

  let y = 78;
  if (aiNarrative) {
    doc.setFontSize(10);
    const wrapped = doc.splitTextToSize(`Synthèse financière : ${aiNarrative}`, 180);
    doc.text(wrapped, 14, y);
    y += wrapped.length * 5 + 8;
  }

  doc.setFontSize(11);
  doc.text(`Pièces validées incluses (${validatedInvoices.length}) :`, 14, y);
  y += 7;
  doc.setFontSize(9);

  for (const inv of validatedInvoices.slice(0, 18)) {
    const line = `${inv.invoiceDate || '-'}  |  ${inv.invoiceNumber || '-'}  |  ${
      inv.supplierName || inv.customerName || '-'
    }  |  ${formatTND(inv.totalTtc)}`;
    doc.text(line.slice(0, 95), 14, y);
    y += 6;
    if (y > 275) break;
  }

  doc.setFontSize(8);
  doc.text(
    'Document généré à partir des écritures validées humainement. La conformité fiscale reste sous la responsabilité d’un expert-comptable.',
    14,
    286
  );
  doc.save(`${report.title.replace(/[^a-zA-Z0-9]+/g, '_').slice(0, 32)}.pdf`);
}
