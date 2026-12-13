import { useState } from 'react';
import { CheckCircle2, CreditCard, Loader2, ShieldCheck, X } from 'lucide-react';
import {
  processInvoicePayment,
  processSubscriptionPayment,
  type InvoicePaymentApiResult,
  type SubscriptionPaymentApiResult,
} from '../../lib/paymentClient';
import { formatTND, roundMillimes } from '../../utils/accounting';
import {
  PAYMENT_METHOD_OPTIONS,
  PLAN_CATALOG,
  SUBSCRIPTION_PAYMENT_METHOD_OPTIONS,
  computeSubscriptionAmountTnd,
} from '../../utils/paymentMethods';
import type {
  Invoice,
  PaymentMethod,
  PlanId,
  SubscriptionPaymentMethod,
} from '../../types/accounting';

interface SubscriptionCheckoutModalProps {
  organizationId: string;
  organizationName: string;
  initialPlan: PlanId;
  initialBillingCycle: 'monthly' | 'yearly';
  initialMethod: SubscriptionPaymentMethod;
  onClose: () => void;
  onSuccess: (result: SubscriptionPaymentApiResult) => Promise<void>;
}

export function SubscriptionCheckoutModal({
  organizationId,
  organizationName,
  initialPlan,
  initialBillingCycle,
  initialMethod,
  onClose,
  onSuccess,
}: SubscriptionCheckoutModalProps) {
  const [plan, setPlan] = useState<PlanId>(initialPlan);
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>(initialBillingCycle);
  const [paymentMethod, setPaymentMethod] =
    useState<SubscriptionPaymentMethod>(initialMethod);

  const [cardHolder, setCardHolder] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [flouciPhone, setFlouciPhone] = useState('');
  const [bankName, setBankName] = useState('BIAT');
  const [transferReference, setTransferReference] = useState('');
  const [chequeNumber, setChequeNumber] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [konnectPayUrl, setKonnectPayUrl] = useState<string | null>(null);

  const amountTnd = computeSubscriptionAmountTnd(plan, billingCycle);
  const spec = PLAN_CATALOG[plan];

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const result = await processSubscriptionPayment({
        organizationId,
        plan,
        billingCycle,
        paymentMethod,
        cardHolder,
        cardNumber,
        cardExpiry,
        cardCvv,
        flouciPhone,
        bankName,
        transferReference,
        chequeNumber,
      });

      // Clear sensitive card form fields immediately from memory
      setCardNumber('');
      setCardCvv('');

      await onSuccess(result);

      if (result.payUrl) {
        setKonnectPayUrl(result.payUrl);
      } else {
        onClose();
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erreur lors de la validation du paiement.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="subscription-checkout-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
    >
      <div className="glass-surface max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-2.5">
            <CreditCard className="h-5 w-5 text-sky-400" />
            <div>
              <h2 id="subscription-checkout-title" className="text-lg font-bold text-white">
                Paiement de l’abonnement (TND)
              </h2>
              <p className="text-xs text-slate-400">{organizationName}</p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Fermer la fenêtre de paiement"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {konnectPayUrl ? (
          <div className="mt-5 space-y-4">
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-sm text-emerald-200">
              <div className="flex items-center gap-2 font-semibold">
                <CheckCircle2 className="h-4 w-4" />
                Session de paiement Konnect initialisée
              </div>
              <p className="mt-1 text-xs">
                Votre abonnement a été enregistré. Finalisez le paiement sur la page sécurisée Konnect ci-dessous.
              </p>
            </div>
            <div className="flex flex-wrap justify-end gap-3">
              <a
                href={konnectPayUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-500"
              >
                Ouvrir le terminal Konnect
              </a>
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-medium text-slate-200"
              >
                Fermer
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-5">
            {error && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300">
                {error}
              </div>
            )}

            {/* Plan & Billing Cycle Selection */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-300">
                  Offre choisie
                </label>
                <select
                  aria-label="Offre abonnement"
                  value={plan}
                  onChange={(e) => setPlan(e.target.value as PlanId)}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                >
                  <option value="starter">Starter (100 docs · 1 utilisateur)</option>
                  <option value="professional">Professional (500 docs · 5 utilisateurs)</option>
                  <option value="business">Business (2 500 docs · 25 utilisateurs)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300">
                  Cycle de facturation
                </label>
                <select
                  aria-label="Cycle de facturation"
                  value={billingCycle}
                  onChange={(e) =>
                    setBillingCycle(e.target.value as 'monthly' | 'yearly')
                  }
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                >
                  <option value="monthly">Mensuel ({spec.monthlyTnd} TND / mois)</option>
                  <option value="yearly">
                    Annuel -20% ({spec.yearlyTotalTnd} TND / an)
                  </option>
                </select>
              </div>
            </div>

            {/* Payment Method Selector */}
            <div>
              <p className="text-xs font-medium text-slate-300">Mode de paiement</p>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {SUBSCRIPTION_PAYMENT_METHOD_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      setPaymentMethod(opt.value);
                      setError(null);
                    }}
                    className={`rounded-xl border p-2.5 text-left transition ${
                      paymentMethod === opt.value
                        ? 'border-sky-500 bg-blue-600/20 text-white'
                        : 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <p className="text-xs font-semibold">{opt.label}</p>
                    <p className="mt-0.5 text-[11px] text-slate-400">{opt.subtitle}</p>
                  </button>
                ))}
              </div>
            </div>

            {/* Method-Specific Form */}
            {paymentMethod === 'carte_bancaire' && (
              <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/50 p-4">
                <div>
                  <label className="block text-xs text-slate-300">
                    Nom du titulaire
                  </label>
                  <input
                    required
                    value={cardHolder}
                    onChange={(e) => setCardHolder(e.target.value)}
                    placeholder="Ex: Amira Trabelsi"
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300">
                    Numéro de carte (CIB / Visa / Mastercard / e-Dinar)
                  </label>
                  <input
                    required
                    inputMode="numeric"
                    value={cardNumber}
                    onChange={(e) => setCardNumber(e.target.value)}
                    placeholder="4532 0000 0000 0000"
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-mono-tabular text-xs text-white"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-300">
                      Expiration (MM/AA)
                    </label>
                    <input
                      required
                      value={cardExpiry}
                      onChange={(e) => setCardExpiry(e.target.value)}
                      placeholder="09/28"
                      maxLength={5}
                      className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-mono-tabular text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300">CVV</label>
                    <input
                      required
                      type="password"
                      inputMode="numeric"
                      value={cardCvv}
                      onChange={(e) => setCardCvv(e.target.value)}
                      placeholder="123"
                      maxLength={4}
                      className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-mono-tabular text-xs text-white"
                    />
                  </div>
                </div>
              </div>
            )}

            {paymentMethod === 'flouci' && (
              <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/50 p-4">
                <label className="block text-xs text-slate-300">
                  Numéro de mobile Flouci / D17 (Tunisie)
                </label>
                <input
                  required
                  value={flouciPhone}
                  onChange={(e) => setFlouciPhone(e.target.value)}
                  placeholder="+216 98 123 456"
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-mono-tabular text-xs text-white"
                />
                <p className="text-[11px] text-slate-400">
                  Un justificatif instantané TND est généré dès validation du règlement mobile.
                </p>
              </div>
            )}

            {paymentMethod === 'virement' && (
              <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/50 p-4">
                <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-3 text-xs">
                  <p className="font-semibold text-sky-300">Coordonnées bancaires (RIB)</p>
                  <p className="mt-1 font-mono-tabular text-slate-200">
                    TN59 0800 1000 1234 5678 9012 · BIAT Tunis
                  </p>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs text-slate-300">Banque émettrice</label>
                    <input
                      value={bankName}
                      onChange={(e) => setBankName(e.target.value)}
                      placeholder="BIAT / Attijari / BNA..."
                      className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300">
                      Référence du virement
                    </label>
                    <input
                      required
                      value={transferReference}
                      onChange={(e) => setTransferReference(e.target.value)}
                      placeholder="VIR-2026-8841"
                      className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-mono-tabular text-xs text-white"
                    />
                  </div>
                </div>
              </div>
            )}

            {paymentMethod === 'cheque' && (
              <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/50 p-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs text-slate-300">N° du chèque</label>
                    <input
                      required
                      value={chequeNumber}
                      onChange={(e) => setChequeNumber(e.target.value)}
                      placeholder="CHQ-441209"
                      className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-mono-tabular text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300">Banque tirée</label>
                    <input
                      value={bankName}
                      onChange={(e) => setBankName(e.target.value)}
                      placeholder="BIAT / STB / Amen Bank"
                      className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Total Summary + Submit */}
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
              <div>
                <p className="text-xs text-slate-400">Total à régler</p>
                <p className="font-mono-tabular text-xl font-bold text-sky-300">
                  {formatTND(amountTnd)}
                </p>
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-medium text-slate-300 hover:bg-slate-800"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-5 py-2.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ShieldCheck className="h-4 w-4" />
                  )}
                  Confirmer le paiement
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

interface InvoicePaymentModalProps {
  invoice: Invoice;
  onClose: () => void;
  onSuccess: (
    result: InvoicePaymentApiResult,
    meta: { paymentDate: string; bankAccount: string }
  ) => Promise<void>;
}

export function InvoicePaymentModal({
  invoice,
  onClose,
  onSuccess,
}: InvoicePaymentModalProps) {
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    invoice.paymentMethod && invoice.paymentMethod !== 'non_specifie'
      ? invoice.paymentMethod
      : 'virement'
  );
  const [amountTnd, setAmountTnd] = useState(
    String(roundMillimes(invoice.totalTtc || 0))
  );
  const [reference, setReference] = useState(
    `REG-${invoice.invoiceNumber || invoice.id.slice(-6)}`
  );
  const [bankAccount, setBankAccount] = useState('BIAT Entreprise TN59');
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().slice(0, 10));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const parsedAmount = roundMillimes(Number(amountTnd));
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('Veuillez saisir un montant valide supérieur à 0 TND.');
      return;
    }
    setSubmitting(true);
    try {
      const result = await processInvoicePayment({
        invoiceId: invoice.id,
        amountTnd: parsedAmount,
        totalTtc: invoice.totalTtc,
        paymentMethod,
        reference,
      });
      await onSuccess(result, { paymentDate, bankAccount });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erreur lors de l’enregistrement du paiement.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="invoice-payment-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
    >
      <div className="glass-surface w-full max-w-lg rounded-2xl p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <h2 id="invoice-payment-title" className="text-lg font-bold text-white">
              Régler la facture {invoice.invoiceNumber || invoice.id}
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              {invoice.supplierName || invoice.customerName || 'Tiers comptable'} · Total TTC :{' '}
              <span className="font-mono-tabular font-semibold text-sky-300">
                {formatTND(invoice.totalTtc)}
              </span>
            </p>
          </div>
          <button
            type="button"
            aria-label="Fermer le règlement facture"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-4">
          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300">
              {error}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs text-slate-300">Mode de paiement</label>
              <select
                aria-label="Mode de paiement facture"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
              >
                {PAYMENT_METHOD_OPTIONS.filter((o) => o.value !== 'non_specifie').map(
                  (opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  )
                )}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-300">Montant réglé (TND)</label>
              <input
                required
                type="number"
                step="0.001"
                value={amountTnd}
                onChange={(e) => setAmountTnd(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-mono-tabular text-xs text-white"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs text-slate-300">Référence paiement</label>
              <input
                required
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-mono-tabular text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300">Date du règlement</label>
              <input
                type="date"
                required
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-mono-tabular text-xs text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-300">Compte bancaire / Caisse</label>
            <input
              value={bankAccount}
              onChange={(e) => setBankAccount(e.target.value)}
              placeholder="Ex: BIAT Entreprise / Caisse TND"
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-800 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              {submitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5" />
              )}
              Valider le règlement
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
