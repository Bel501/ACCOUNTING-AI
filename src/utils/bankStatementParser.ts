import * as XLSX from 'xlsx';
import type { PaymentMethod, Transaction } from '../types/accounting';
import { roundMillimes } from './accounting';
import { normalizePaymentMethod } from './paymentMethods';

export type TunisianBankPreset = 'auto' | 'biat' | 'attijari' | 'bna' | 'amen';

export interface BankPresetInfo {
  id: TunisianBankPreset;
  label: string;
  defaultAccountLabel: string;
  sampleFilename: string;
}

export const TUNISIAN_BANK_PRESETS: BankPresetInfo[] = [
  {
    id: 'auto',
    label: 'Détection automatique (Toutes banques TN)',
    defaultAccountLabel: 'Compte Courant TND',
    sampleFilename: 'releve_bancaire_tunisie_exemple.csv',
  },
  {
    id: 'biat',
    label: 'BIAT (Banque Internationale Arabe de Tunisie)',
    defaultAccountLabel: 'BIAT — Compte Courant TND',
    sampleFilename: 'releve_biat_exemple.csv',
  },
  {
    id: 'attijari',
    label: 'Attijari Bank Tunisie',
    defaultAccountLabel: 'Attijari Bank — Compte TND',
    sampleFilename: 'releve_attijari_exemple.csv',
  },
  {
    id: 'bna',
    label: 'BNA (Banque Nationale Agricole)',
    defaultAccountLabel: 'BNA — Compte TND',
    sampleFilename: 'releve_bna_exemple.csv',
  },
  {
    id: 'amen',
    label: 'Amen Bank',
    defaultAccountLabel: 'Amen Bank — Compte TND',
    sampleFilename: 'releve_amen_exemple.csv',
  },
];

export interface ParsedBankStatementRow {
  rowIndex: number;
  transactionDate: string;
  reference: string;
  description: string;
  amount: number;
  direction: 'debit' | 'credit';
  paymentMethod: PaymentMethod;
  bankAccount: string;
  isDuplicate: boolean;
  selected: boolean;
}

export interface BankStatementParseResult {
  bankPreset: TunisianBankPreset;
  detectedHeaders: string[];
  rows: ParsedBankStatementRow[];
  skippedCount: number;
  duplicateCount: number;
  totalDebitTnd: number;
  totalCreditTnd: number;
  warnings: string[];
}

function normalizeHeader(raw: unknown): string {
  return String(raw ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function parseTndAmount(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) return null;
    return roundMillimes(raw);
  }

  let s = String(raw)
    .replace(/\u00a0|\u202f/g, ' ')
    .replace(/tnd|dt|dinar(?:s)?/gi, '')
    .trim();
  if (!s || s === '-' || s === '--') return null;

  let negative = false;
  if (s.startsWith('(') && s.endsWith(')')) {
    negative = true;
    s = s.slice(1, -1).trim();
  }
  if (s.startsWith('-')) {
    negative = true;
    s = s.slice(1).trim();
  } else if (s.startsWith('+')) {
    s = s.slice(1).trim();
  }

  // Strip spaces (thousands separators like "1 250,500")
  s = s.replace(/\s+/g, '');
  if (!/^[0-9.,]+$/.test(s)) return null;

  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');

  if (lastComma !== -1 && lastDot !== -1) {
    // Both separators exist -> rightmost is decimal separator
    if (lastComma > lastDot) {
      s = s.replace(/\./g, '').replace(',', '.');
    } else {
      s = s.replace(/,/g, '');
    }
  } else if (lastComma !== -1) {
    const decimals = s.length - lastComma - 1;
    if (decimals >= 1 && decimals <= 3 && s.indexOf(',') === lastComma) {
      s = s.replace(',', '.');
    } else {
      s = s.replace(/,/g, '');
    }
  } else if (lastDot !== -1) {
    const decimals = s.length - lastDot - 1;
    if (!(decimals >= 1 && decimals <= 3 && s.indexOf('.') === lastDot)) {
      s = s.replace(/\./g, '');
    }
  }

  const parsed = Number(s);
  if (!Number.isFinite(parsed)) return null;
  return roundMillimes(negative ? -parsed : parsed);
}

export function parseStatementDate(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return raw.toISOString().slice(0, 10);
  }
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 25000 && raw < 90000) {
    // Excel serial date (epoch 1899-12-30)
    const utcMillis = Math.round((raw - 25569) * 86400 * 1000);
    const d = new Date(utcMillis);
    if (!Number.isNaN(d.getTime())) {
      return d.toISOString().slice(0, 10);
    }
  }

  const s = String(raw).trim();
  if (!s) return null;

  // YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  // DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY (Tunisian standard)
  const frMatch = s.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2,4})/);
  if (frMatch) {
    const day = Number(frMatch[1]);
    const month = Number(frMatch[2]);
    let year = Number(frMatch[3]);
    if (year < 100) year += 2000;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31 && year >= 1990 && year <= 2100) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  return null;
}

export function inferTransactionPaymentMethod(
  description: string,
  reference: string
): PaymentMethod {
  const combined = `${description} ${reference}`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  if (/\b(vir|virement|ov|transfert|rtgs)\b/.test(combined)) return 'virement';
  if (/\b(chq|cheque|remise cheque|rem chq)\b/.test(combined)) return 'cheque';
  if (/\b(eff|effet|traite|lcr|billet a ordre)\b/.test(combined)) return 'traite';
  if (/\b(tpe|carte|cib|monetique|edinar|e dinar|flouci|d17|konnect)\b/.test(combined)) {
    return 'carte';
  }
  if (/\b(esp|espece|especes|versement|retrait|gab|dab)\b/.test(combined)) {
    return 'especes';
  }

  const normalized = normalizePaymentMethod(combined);
  return normalized === 'non_specifie' ? 'virement' : normalized;
}

function detectCsvDelimiter(lines: string[]): string {
  const candidates = [';', ',', '\t'];
  let best = ';';
  let bestScore = -1;
  for (const delim of candidates) {
    const counts = lines.slice(0, 12).map((line) => line.split(delim).length - 1);
    const total = counts.reduce((acc, c) => acc + c, 0);
    if (total > bestScore) {
      bestScore = total;
      best = delim;
    }
  }
  return best;
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function decodeCsvBytes(buffer: ArrayBuffer): string {
  const utf8 = new TextDecoder('utf-8', { fatal: false }).decode(buffer);
  // Tunisian bank CSVs are frequently exported in Windows-1252 / ISO-8859-1
  if (utf8.includes('\uFFFD')) {
    try {
      return new TextDecoder('windows-1252').decode(buffer);
    } catch {
      return utf8;
    }
  }
  return utf8;
}

export function extractTabularRows(fileName: string, buffer: ArrayBuffer): unknown[][] {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.csv') || lower.endsWith('.txt')) {
    const text = decodeCsvBytes(buffer).replace(/^\uFEFF/, '');
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trimEnd())
      .filter((l) => l.trim().length > 0);
    if (lines.length === 0) return [];
    const delimiter = detectCsvDelimiter(lines);
    return lines.map((line) => splitCsvLine(line, delimiter));
  }

  const workbook = XLSX.read(buffer, {
    type: 'array',
    cellDates: true,
    raw: false,
  });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) return [];
  const sheet = workbook.Sheets[firstSheetName];
  return XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    blankrows: false,
  });
}

interface ColumnMapping {
  headerRowIndex: number;
  headers: string[];
  dateCol: number;
  refCol: number;
  descCol: number;
  debitCol: number;
  creditCol: number;
  amountCol: number;
  directionCol: number;
}

function findColumnIndex(headers: string[], candidates: string[]): number {
  for (const cand of candidates) {
    const idx = headers.findIndex((h) => h === cand);
    if (idx !== -1) return idx;
  }
  for (const cand of candidates) {
    const idx = headers.findIndex((h) => h.includes(cand));
    if (idx !== -1) return idx;
  }
  return -1;
}

function detectColumnMapping(rows: unknown[][]): ColumnMapping | null {
  const maxScan = Math.min(rows.length, 25);
  for (let i = 0; i < maxScan; i += 1) {
    const row = rows[i];
    if (!Array.isArray(row) || row.length < 2) continue;
    const headers = row.map((cell) => normalizeHeader(cell));

    const dateCol = findColumnIndex(headers, [
      'date operation',
      'date d operation',
      'date comptable',
      'date valeur',
      'date de valeur',
      'date op',
      'transaction date',
      'date',
    ]);
    const debitCol = findColumnIndex(headers, [
      'montant debit',
      'debit tnd',
      'mvt debit',
      'debit',
      'sortie',
    ]);
    const creditCol = findColumnIndex(headers, [
      'montant credit',
      'credit tnd',
      'mvt credit',
      'credit',
      'entree',
    ]);
    const amountCol = findColumnIndex(headers, [
      'montant tnd',
      'montant',
      'amount',
      'valeur operation',
    ]);
    const descCol = findColumnIndex(headers, [
      'libelle operation',
      'libelle',
      'designation',
      'motif',
      'nature operation',
      'description',
      'operation',
      'details',
    ]);
    const refCol = findColumnIndex(headers, [
      'reference',
      'ref operation',
      'ref op',
      'num piece',
      'numero piece',
      'n piece',
      'piece',
      'ref',
      'code',
    ]);
    const directionCol = findColumnIndex(headers, [
      'sens',
      'direction',
      'd c',
      'dc',
      'type',
    ]);

    const hasAmountAxis = (debitCol !== -1 && creditCol !== -1) || amountCol !== -1;
    if (dateCol !== -1 && (hasAmountAxis || descCol !== -1)) {
      return {
        headerRowIndex: i,
        headers: row.map((c) => String(c ?? '').trim()),
        dateCol,
        refCol,
        descCol,
        debitCol,
        creditCol,
        amountCol,
        directionCol,
      };
    }
  }
  return null;
}

function isSummaryOrBalanceLine(text: string): boolean {
  const norm = normalizeHeader(text);
  return (
    norm.startsWith('solde initial') ||
    norm.startsWith('solde precedent') ||
    norm.startsWith('solde final') ||
    norm.startsWith('solde au ') ||
    norm.startsWith('ancien solde') ||
    norm.startsWith('nouveau solde') ||
    norm.startsWith('total mouvement') ||
    norm.startsWith('total debit') ||
    norm.startsWith('total credit') ||
    norm === 'a reporter' ||
    norm === 'report'
  );
}

function makeDuplicateKey(date: string, amount: number, direction: 'debit' | 'credit', ref: string): string {
  return `${date}|${amount.toFixed(3)}|${direction}|${ref.trim().toLowerCase()}`;
}

export function parseBankStatementBuffer(params: {
  fileName: string;
  buffer: ArrayBuffer;
  bankPreset?: TunisianBankPreset;
  bankAccountLabel?: string;
  existingTransactions?: Transaction[];
}): BankStatementParseResult {
  const bankPreset = params.bankPreset ?? 'auto';
  const presetInfo =
    TUNISIAN_BANK_PRESETS.find((b) => b.id === bankPreset) ?? TUNISIAN_BANK_PRESETS[0];
  const bankAccount = (
    params.bankAccountLabel?.trim() || presetInfo.defaultAccountLabel
  ).slice(0, 100);

  const rawRows = extractTabularRows(params.fileName, params.buffer);
  const warnings: string[] = [];

  if (rawRows.length === 0) {
    return {
      bankPreset,
      detectedHeaders: [],
      rows: [],
      skippedCount: 0,
      duplicateCount: 0,
      totalDebitTnd: 0,
      totalCreditTnd: 0,
      warnings: ['Le fichier importé est vide ou illisible.'],
    };
  }

  const mapping = detectColumnMapping(rawRows);
  if (!mapping) {
    return {
      bankPreset,
      detectedHeaders: [],
      rows: [],
      skippedCount: rawRows.length,
      duplicateCount: 0,
      totalDebitTnd: 0,
      totalCreditTnd: 0,
      warnings: [
        'Colonnes requises non détectées (Date, Libellé, Débit/Crédit ou Montant). Téléchargez un modèle CSV ou vérifiez l’en-tête de votre relevé.',
      ],
    };
  }

  const existingKeys = new Set<string>();
  const existingDescKeys = new Set<string>();
  for (const tx of params.existingTransactions ?? []) {
    existingKeys.add(makeDuplicateKey(tx.transactionDate, tx.amount, tx.direction, tx.reference));
    existingDescKeys.add(
      `${tx.transactionDate}|${roundMillimes(tx.amount).toFixed(3)}|${tx.direction}|${tx.description
        .trim()
        .toLowerCase()
        .slice(0, 48)}`
    );
  }

  const parsedRows: ParsedBankStatementRow[] = [];
  let skippedCount = 0;
  let duplicateCount = 0;
  let totalDebitTnd = 0;
  let totalCreditTnd = 0;

  for (let r = mapping.headerRowIndex + 1; r < rawRows.length; r += 1) {
    const cells = rawRows[r];
    if (!Array.isArray(cells) || cells.every((c) => String(c ?? '').trim() === '')) {
      continue;
    }

    const rawDate = mapping.dateCol >= 0 ? cells[mapping.dateCol] : '';
    const rawDesc = mapping.descCol >= 0 ? String(cells[mapping.descCol] ?? '').trim() : '';
    const rawRef = mapping.refCol >= 0 ? String(cells[mapping.refCol] ?? '').trim() : '';

    if (isSummaryOrBalanceLine(rawDesc) || isSummaryOrBalanceLine(String(rawDate ?? ''))) {
      skippedCount += 1;
      continue;
    }

    const transactionDate = parseStatementDate(rawDate);
    if (!transactionDate) {
      skippedCount += 1;
      continue;
    }

    let amount: number | null = null;
    let direction: 'debit' | 'credit' = 'debit';

    if (mapping.debitCol !== -1 || mapping.creditCol !== -1) {
      const debitVal =
        mapping.debitCol !== -1 ? parseTndAmount(cells[mapping.debitCol]) : null;
      const creditVal =
        mapping.creditCol !== -1 ? parseTndAmount(cells[mapping.creditCol]) : null;

      if (debitVal !== null && Math.abs(debitVal) > 0.0001) {
        amount = Math.abs(debitVal);
        direction = 'debit';
      } else if (creditVal !== null && Math.abs(creditVal) > 0.0001) {
        amount = Math.abs(creditVal);
        direction = 'credit';
      }
    }

    if (amount === null && mapping.amountCol !== -1) {
      const singleVal = parseTndAmount(cells[mapping.amountCol]);
      if (singleVal !== null && Math.abs(singleVal) > 0.0001) {
        amount = Math.abs(singleVal);
        const rawDir =
          mapping.directionCol !== -1
            ? normalizeHeader(cells[mapping.directionCol])
            : '';
        if (rawDir) {
          if (rawDir === 'c' || rawDir.includes('credit') || rawDir.includes('entree')) {
            direction = 'credit';
          } else {
            direction = 'debit';
          }
        } else {
          direction = singleVal < 0 ? 'debit' : 'credit';
        }
      }
    }

    if (amount === null || amount <= 0) {
      skippedCount += 1;
      continue;
    }

    const description = (rawDesc || rawRef || `Opération bancaire ${transactionDate}`).slice(
      0,
      300
    );
    const reference = (
      rawRef ||
      `IMP-${bankPreset.toUpperCase()}-${transactionDate.replace(/-/g, '')}-${String(r + 1).padStart(3, '0')}`
    ).slice(0, 120);

    const paymentMethod = inferTransactionPaymentMethod(description, reference);

    const dupKey = makeDuplicateKey(transactionDate, amount, direction, reference);
    const descDupKey = `${transactionDate}|${amount.toFixed(3)}|${direction}|${description
      .trim()
      .toLowerCase()
      .slice(0, 48)}`;
    const isDuplicate = existingKeys.has(dupKey) || existingDescKeys.has(descDupKey);
    if (isDuplicate) duplicateCount += 1;

    if (direction === 'debit') totalDebitTnd = roundMillimes(totalDebitTnd + amount);
    else totalCreditTnd = roundMillimes(totalCreditTnd + amount);

    parsedRows.push({
      rowIndex: r + 1,
      transactionDate,
      reference,
      description,
      amount,
      direction,
      paymentMethod,
      bankAccount,
      isDuplicate,
      selected: !isDuplicate,
    });
  }

  if (parsedRows.length === 0) {
    warnings.push('Aucune ligne de transaction valide avec un montant supérieur à 0 TND.');
  }

  return {
    bankPreset,
    detectedHeaders: mapping.headers,
    rows: parsedRows,
    skippedCount,
    duplicateCount,
    totalDebitTnd,
    totalCreditTnd,
    warnings,
  };
}

export function generateSampleBankStatementCsv(bankPreset: TunisianBankPreset): string {
  const bankTag =
    bankPreset === 'auto' ? 'BIAT' : bankPreset.toUpperCase();

  if (bankPreset === 'attijari') {
    return [
      'Date Opération;Réf;Libellé Opération;Sens;Montant TND',
      `04/12/2026;VIR-${bankTag}-2601;VIREMENT RECU CLIENT CARTHAGE DISTRIBUTION;C;1488,500`,
      `05/12/2026;CHQ-${bankTag}-8841;PAIEMENT CHEQUE FOURNISSEUR TUNIS TELECOM;D;346,000`,
      `06/12/2026;OV-${bankTag}-9102;ORDRE VIREMENT LOYER CABINET TUNIS;D;1850,000`,
      `06/12/2026;TPE-${bankTag}-4420;ENCAISSEMENT CARTE TPE FACTURE FAC-2026-118;C;720,000`,
    ].join('\n');
  }

  return [
    `Relevé de compte ${bankTag} - Compte Courant TND;;;;;`,
    'Date Opération;Date Valeur;Référence;Libellé;Débit;Crédit',
    `04/12/2026;04/12/2026;VIR-${bankTag}-2601;VIREMENT RECU CLIENT CARTHAGE DISTRIBUTION;;1 488,500`,
    `05/12/2026;05/12/2026;CHQ-${bankTag}-8841;PAIEMENT CHEQUE FOURNISSEUR STEG TUNISIE;346,000;`,
    `06/12/2026;06/12/2026;OV-${bankTag}-9102;VIREMENT FOURNISSEUR TOPNET PRO;185,200;`,
    `06/12/2026;06/12/2026;EFF-${bankTag}-3319;REGLEMENT TRAITE FOURNISSEUR ATLAS;1 190,000;`,
  ].join('\n');
}
