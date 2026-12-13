import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import {
  generateSampleBankStatementCsv,
  parseBankStatementBuffer,
  parseStatementDate,
  parseTndAmount,
} from './bankStatementParser.ts';
import type { Transaction } from '../types/accounting.ts';

test('parseTndAmount handles Tunisian spaces, commas, TND suffix, and parentheses', () => {
  assert.equal(parseTndAmount('1 488,500'), 1488.5);
  assert.equal(parseTndAmount('1.250,350 TND'), 1250.35);
  assert.equal(parseTndAmount('(450,125)'), -450.125);
  assert.equal(parseTndAmount('-'), null);
  assert.equal(parseTndAmount(''), null);
});

test('parseStatementDate handles DD/MM/YYYY, ISO, and Excel serial dates', () => {
  assert.equal(parseStatementDate('06/12/2026'), '2026-12-06');
  assert.equal(parseStatementDate('2026-12-06'), '2026-12-06');
  assert.equal(parseStatementDate(46362), '2026-12-06');
  assert.equal(parseStatementDate('Solde initial'), null);
});

test('parseBankStatementBuffer parses BIAT/BNA/Amen semicolon CSV with metadata preamble and skips balances', () => {
  const csv = [
    'Banque BIAT - Extrait de compte;;;;;',
    'RIB: 08001000123456789012;;;;;',
    'Date Opération;Date Valeur;Référence;Libellé;Débit;Crédit',
    '01/12/2026;;SOLDE;Solde initial au 01/12/2026;;12 500,000',
    '04/12/2026;04/12/2026;VIR-BIAT-101;VIREMENT RECU CLIENT MEDITERRANEE;;1 488,500',
    '05/12/2026;05/12/2026;CHQ-BIAT-202;PAIEMENT CHEQUE STEG;346,000;',
    '06/12/2026;06/12/2026;EFF-BIAT-303;REGLEMENT TRAITE FOURNISSEUR;950,250;',
    '06/12/2026;;;Total mouvements;1 296,250;1 488,500',
  ].join('\n');

  const buffer = new TextEncoder().encode(csv).buffer;
  const result = parseBankStatementBuffer({
    fileName: 'extrait_biat.csv',
    buffer,
    bankPreset: 'biat',
  });

  assert.equal(result.rows.length, 3);
  assert.equal(result.totalCreditTnd, 1488.5);
  assert.equal(result.totalDebitTnd, 1296.25);
  assert.equal(result.rows[0].direction, 'credit');
  assert.equal(result.rows[0].paymentMethod, 'virement');
  assert.equal(result.rows[1].paymentMethod, 'cheque');
  assert.equal(result.rows[2].paymentMethod, 'traite');
});

test('parseBankStatementBuffer parses Attijari single-amount + Sens format and Excel (.xlsx) files', () => {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([
    ['Date', 'Réf', 'Libellé Opération', 'Sens', 'Montant TND'],
    ['04/12/2026', 'TPE-901', 'ENCAISSEMENT CARTE TPE CLIENT', 'C', '720,000'],
    ['05/12/2026', 'VIR-902', 'VIREMENT SALAIRES EQUIPE', 'D', '4 200,000'],
  ]);
  XLSX.utils.book_append_sheet(wb, ws, 'Releve');
  const xlsxArray = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;

  const existing: Transaction[] = [
    {
      id: 'tx-1',
      organizationId: 'org-1',
      reference: 'TPE-901',
      description: 'ENCAISSEMENT CARTE TPE CLIENT',
      amount: 720,
      currency: 'TND',
      direction: 'credit',
      transactionDate: '2026-12-04',
      isReconciled: false,
    },
  ];

  const result = parseBankStatementBuffer({
    fileName: 'releve_attijari.xlsx',
    buffer: xlsxArray,
    bankPreset: 'attijari',
    existingTransactions: existing,
  });

  assert.equal(result.rows.length, 2);
  assert.equal(result.duplicateCount, 1);
  assert.equal(result.rows[0].isDuplicate, true);
  assert.equal(result.rows[0].selected, false);
  assert.equal(result.rows[0].paymentMethod, 'carte');
  assert.equal(result.rows[1].isDuplicate, false);
  assert.equal(result.rows[1].selected, true);
  assert.equal(result.rows[1].direction, 'debit');
  assert.equal(result.rows[1].amount, 4200);
});

test('generateSampleBankStatementCsv produces parseable Tunisian sample statements', () => {
  for (const preset of ['biat', 'attijari', 'bna', 'amen'] as const) {
    const csv = generateSampleBankStatementCsv(preset);
    const buffer = new TextEncoder().encode(csv).buffer;
    const parsed = parseBankStatementBuffer({
      fileName: `sample_${preset}.csv`,
      buffer,
      bankPreset: preset,
    });
    assert.ok(parsed.rows.length >= 4, `Expected >= 4 sample rows for ${preset}`);
  }
});
