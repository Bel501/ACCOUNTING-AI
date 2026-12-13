import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  Upload,
  X,
} from 'lucide-react';
import type { PaymentMethod, Transaction } from '../../types/accounting';
import { formatTND, roundMillimes } from '../../utils/accounting';
import {
  TUNISIAN_BANK_PRESETS,
  generateSampleBankStatementCsv,
  parseBankStatementBuffer,
  type BankStatementParseResult,
  type ParsedBankStatementRow,
  type TunisianBankPreset,
} from '../../utils/bankStatementParser';
import { PAYMENT_METHOD_OPTIONS } from '../../utils/paymentMethods';

interface BankStatementImportModalProps {
  organizationId: string;
  existingTransactions: Transaction[];
  onClose: () => void;
  onImport: (
    transactions: Transaction[],
    summary: { fileName: string; bankPreset: TunisianBankPreset; skippedCount: number }
  ) => Promise<void>;
}

export default function BankStatementImportModal({
  organizationId,
  existingTransactions,
  onClose,
  onImport,
}: BankStatementImportModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [bankPreset, setBankPreset] = useState<TunisianBankPreset>('biat');
  const [bankAccountLabel, setBankAccountLabel] = useState(
    'BIAT — Compte Courant TND'
  );
  const [accountTouched, setAccountTouched] = useState(false);

  const [fileName, setFileName] = useState<string>('');
  const [parseResult, setParseResult] = useState<BankStatementParseResult | null>(null);
  const [rows, setRows] = useState<ParsedBankStatementRow[]>([]);
  const [parsing, setParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handlePresetChange(nextPreset: TunisianBankPreset) {
    setBankPreset(nextPreset);
    if (!accountTouched) {
      const info =
        TUNISIAN_BANK_PRESETS.find((b) => b.id === nextPreset) ??
        TUNISIAN_BANK_PRESETS[0];
      setBankAccountLabel(info.defaultAccountLabel);
    }
  }

  async function processBuffer(name: string, buffer: ArrayBuffer) {
    setError(null);
    setParsing(true);
    try {
      const parsed = parseBankStatementBuffer({
        fileName: name,
        buffer,
        bankPreset,
        bankAccountLabel,
        existingTransactions,
      });
      setFileName(name);
      setParseResult(parsed);
      setRows(parsed.rows);
      if (parsed.warnings.length > 0 && parsed.rows.length === 0) {
        setError(parsed.warnings[0]);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible de lire ce fichier CSV ou Excel.'
      );
    } finally {
      setParsing(false);
    }
  }

  async function handleFileSelect(file: File | undefined) {
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      setError('Le fichier dépasse la limite de 15 Mo.');
      return;
    }
    const buffer = await file.arrayBuffer();
    await processBuffer(file.name, buffer);
  }

  function handleDownloadSample() {
    const info =
      TUNISIAN_BANK_PRESETS.find((b) => b.id === bankPreset) ??
      TUNISIAN_BANK_PRESETS[0];
    const csv = generateSampleBankStatementCsv(bankPreset);
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = info.sampleFilename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  async function handleLoadSampleInPreview() {
    const info =
      TUNISIAN_BANK_PRESETS.find((b) => b.id === bankPreset) ??
      TUNISIAN_BANK_PRESETS[0];
    const csv = generateSampleBankStatementCsv(bankPreset);
    const buffer = new TextEncoder().encode(csv).buffer;
    await processBuffer(info.sampleFilename, buffer);
  }

  function toggleRowSelection(rowIndex: number) {
    setRows((prev) =>
      prev.map((row) =>
        row.rowIndex === rowIndex ? { ...row, selected: !row.selected } : row
      )
    );
  }

  function updateRowPaymentMethod(rowIndex: number, method: PaymentMethod) {
    setRows((prev) =>
      prev.map((row) =>
        row.rowIndex === rowIndex ? { ...row, paymentMethod: method } : row
      )
    );
  }

  function toggleAllRows(selectAll: boolean) {
    setRows((prev) => prev.map((row) => ({ ...row, selected: selectAll })));
  }

  const selectedRows = useMemo(() => rows.filter((r) => r.selected), [rows]);
  const selectedTotals = useMemo(() => {
    let debit = 0;
    let credit = 0;
    for (const r of selectedRows) {
      if (r.direction === 'debit') debit = roundMillimes(debit + r.amount);
      else credit = roundMillimes(credit + r.amount);
    }
    return { debit, credit };
  }, [selectedRows]);

  async function handleConfirmImport() {
    if (selectedRows.length === 0) return;
    setError(null);
    setImporting(true);
    try {
      const nowIso = new Date().toISOString();
      const baseStamp = Date.now().toString(36);
      const txs: Transaction[] = selectedRows.map((row, idx) => ({
        id: `tx-imp-${baseStamp}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
        organizationId,
        invoiceId: null,
        reference: row.reference.slice(0, 120),
        description: row.description.slice(0, 300),
        amount: roundMillimes(row.amount),
        currency: 'TND',
        direction: row.direction,
        transactionDate: row.transactionDate,
        bankAccount: (bankAccountLabel.trim() || row.bankAccount).slice(0, 100),
        paymentMethod: row.paymentMethod,
        isReconciled: false,
        createdAt: nowIso,
      }));

      await onImport(txs, {
        fileName: fileName || 'releve_bancaire.csv',
        bankPreset,
        skippedCount: parseResult?.skippedCount ?? 0,
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Erreur lors de l’enregistrement des transactions importées.'
      );
    } finally {
      setImporting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="bank-import-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
    >
      <div className="glass-surface flex max-h-[92vh] w-full max-w-4xl flex-col rounded-2xl p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="h-5 w-5 text-sky-400" />
            <div>
              <h2 id="bank-import-modal-title" className="text-lg font-bold text-white">
                Importer un relevé bancaire (CSV / Excel)
              </h2>
              <p className="text-xs text-slate-400">
                Formats supportés : BIAT, Attijari Bank, BNA, Amen Bank (CSV, XLSX, XLS — montants en TND).
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Fermer l’import bancaire"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 flex-1 space-y-4 overflow-y-auto pr-1">
          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300">
              {error}
            </div>
          )}

          {/* Preset & Account Selection */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-300">
                Banque tunisienne / Format du relevé
              </label>
              <select
                aria-label="Banque tunisienne"
                value={bankPreset}
                onChange={(e) => handlePresetChange(e.target.value as TunisianBankPreset)}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
              >
                {TUNISIAN_BANK_PRESETS.map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {preset.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300">
                Libellé compte bancaire / RIB (optionnel)
              </label>
              <input
                type="text"
                value={bankAccountLabel}
                onChange={(e) => {
                  setAccountTouched(true);
                  setBankAccountLabel(e.target.value);
                }}
                placeholder="ex. BIAT — RIB 08...9012"
                maxLength={100}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
              />
            </div>
          </div>

          {/* File Picker Dropzone */}
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              void handleFileSelect(e.dataTransfer.files?.[0]);
            }}
            className="rounded-2xl border border-dashed border-slate-700 bg-slate-950/50 p-5 text-center"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
              className="hidden"
              onChange={(e) => void handleFileSelect(e.target.files?.[0])}
            />
            <div className="flex flex-col items-center gap-2">
              {parsing ? (
                <Loader2 className="h-6 w-6 animate-spin text-sky-400" />
              ) : (
                <Upload className="h-6 w-6 text-sky-400" />
              )}
              <p className="text-sm font-medium text-white">
                {fileName
                  ? `Fichier chargé : ${fileName}`
                  : 'Glissez votre relevé CSV / Excel ici ou sélectionnez un fichier'}
              </p>
              <p className="text-xs text-slate-400">
                Détection automatique des colonnes Date, Référence, Libellé, Débit / Crédit et mode de paiement.
              </p>
              <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
                >
                  Choisir un fichier CSV / Excel
                </button>
                <button
                  type="button"
                  onClick={() => void handleLoadSampleInPreview()}
                  className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
                >
                  Tester avec un relevé exemple
                </button>
                <button
                  type="button"
                  onClick={handleDownloadSample}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-sky-300 hover:bg-slate-800"
                >
                  <Download className="h-3.5 w-3.5" />
                  Modèle CSV
                </button>
              </div>
            </div>
          </div>

          {/* Parsed Preview */}
          {parseResult && rows.length > 0 && (
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                  <p className="text-[11px] text-slate-400">Lignes sélectionnées</p>
                  <p className="mt-1 font-mono-tabular text-base font-bold text-white">
                    {selectedRows.length} / {rows.length}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                  <p className="text-[11px] text-slate-400">Total Débits (Sorties)</p>
                  <p className="mt-1 font-mono-tabular text-base font-bold text-slate-200">
                    -{formatTND(selectedTotals.debit)}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                  <p className="text-[11px] text-slate-400">Total Crédits (Entrées)</p>
                  <p className="mt-1 font-mono-tabular text-base font-bold text-emerald-400">
                    +{formatTND(selectedTotals.credit)}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                  <p className="text-[11px] text-slate-400">Doublons détectés</p>
                  <p className="mt-1 font-mono-tabular text-base font-bold text-amber-300">
                    {parseResult.duplicateCount}
                  </p>
                </div>
              </div>

              {parseResult.duplicateCount > 0 && (
                <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-300">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>
                    {parseResult.duplicateCount} opération(s) déjà présente(s) dans vos transactions ont été décochées automatiquement pour éviter les doublons.
                  </span>
                </div>
              )}

              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Aperçu avant import ({rows.length} opérations extraites)</span>
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => toggleAllRows(true)}
                    className="text-sky-300 hover:underline"
                  >
                    Tout sélectionner
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleAllRows(false)}
                    className="text-slate-400 hover:underline"
                  >
                    Tout décocher
                  </button>
                </div>
              </div>

              <div className="max-h-72 overflow-auto rounded-xl border border-slate-800 bg-slate-950/50">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 border-b border-slate-800 bg-slate-900 text-slate-400">
                    <tr>
                      <th className="py-2.5 pl-3 pr-2">Incl.</th>
                      <th className="py-2.5 px-2">Date</th>
                      <th className="py-2.5 px-2">Référence</th>
                      <th className="py-2.5 px-2">Libellé</th>
                      <th className="py-2.5 px-2">Mode</th>
                      <th className="py-2.5 px-2 text-right">Montant</th>
                      <th className="py-2.5 pl-2 pr-3">État</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {rows.map((row) => (
                      <tr
                        key={row.rowIndex}
                        className={row.selected ? '' : 'opacity-55'}
                      >
                        <td className="py-2 pl-3 pr-2">
                          <input
                            type="checkbox"
                            aria-label={`Sélectionner ligne ${row.rowIndex}`}
                            checked={row.selected}
                            onChange={() => toggleRowSelection(row.rowIndex)}
                            className="h-3.5 w-3.5 rounded border-slate-600 bg-slate-900"
                          />
                        </td>
                        <td className="py-2 px-2 font-mono-tabular text-slate-400">
                          {row.transactionDate}
                        </td>
                        <td className="py-2 px-2 font-mono-tabular text-white">
                          {row.reference}
                        </td>
                        <td className="max-w-[220px] truncate py-2 px-2 text-slate-200" title={row.description}>
                          {row.description}
                        </td>
                        <td className="py-2 px-2">
                          <select
                            aria-label={`Mode paiement ligne ${row.rowIndex}`}
                            value={row.paymentMethod}
                            onChange={(e) =>
                              updateRowPaymentMethod(
                                row.rowIndex,
                                e.target.value as PaymentMethod
                              )
                            }
                            className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-white"
                          >
                            {PAYMENT_METHOD_OPTIONS.filter(
                              (o) => o.value !== 'non_specifie'
                            ).map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.shortLabel}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td
                          className={`py-2 px-2 text-right font-mono-tabular font-semibold ${
                            row.direction === 'credit'
                              ? 'text-emerald-400'
                              : 'text-slate-200'
                          }`}
                        >
                          {row.direction === 'credit' ? '+' : '-'}
                          {formatTND(row.amount)}
                        </td>
                        <td className="py-2 pl-2 pr-3 text-[11px]">
                          {row.isDuplicate ? (
                            <span className="text-amber-300">Doublon</span>
                          ) : (
                            <span className="text-emerald-400">Prêt</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4">
          <p className="text-xs text-slate-400">
            Les transactions importées seront marquées « À rapprocher » pour l’Agent 2.
          </p>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
            >
              Annuler
            </button>
            <button
              type="button"
              disabled={importing || selectedRows.length === 0}
              onClick={() => void handleConfirmImport()}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              {importing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5" />
              )}
              Importer {selectedRows.length} transaction{selectedRows.length > 1 ? 's' : ''}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
