import type {
  PaymentMethod,
  PaymentStatus,
  PlanId,
  SubscriptionPaymentMethod,
} from '../types/accounting';
import type { SubscriptionCheckoutPayload } from '../utils/paymentMethods';

export interface SubscriptionPaymentApiResult {
  ok: boolean;
  paymentId: string;
  reference: string;
  status: 'paid' | 'pending_verification';
  plan: PlanId;
  billingCycle: 'monthly' | 'yearly';
  paymentMethod: SubscriptionPaymentMethod;
  amountTnd: number;
  currency: 'TND';
  maskedAccount: string;
  monthlyDocLimit: number;
  maxUsers: number;
  gateway: 'konnect' | 'direct';
  payUrl?: string;
}

export interface InvoicePaymentApiResult {
  ok: boolean;
  invoiceId: string;
  amountTnd: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  reference: string;
  processedAt: string;
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(body),
  });
  const rawText = await res.text();
  const trimmed = rawText.trim();
  const looksLikeHtml =
    trimmed.startsWith('<!') ||
    trimmed.toLowerCase().startsWith('<html') ||
    (res.headers.get('content-type') || '').toLowerCase().includes('text/html');

  if (looksLikeHtml) {
    throw new Error(
      `Le serveur de paiement n’a pas répondu en JSON (HTTP ${res.status}). Rechargez la page ou vérifiez le serveur backend.`
    );
  }

  let data: ({ error?: string } & T) | undefined;
  try {
    data = trimmed ? (JSON.parse(trimmed) as { error?: string } & T) : ({} as { error?: string } & T);
  } catch {
    throw new Error(`Réponse JSON invalide du serveur de paiement (HTTP ${res.status}).`);
  }

  if (!res.ok) {
    throw new Error(data.error || `Erreur paiement HTTP ${res.status}`);
  }
  return data;
}

export function processSubscriptionPayment(
  params: SubscriptionCheckoutPayload & {
    organizationId: string;
    plan: PlanId;
    billingCycle: 'monthly' | 'yearly';
  }
): Promise<SubscriptionPaymentApiResult> {
  return postJson<SubscriptionPaymentApiResult>('/api/payments/subscription', params);
}

export function processInvoicePayment(params: {
  invoiceId: string;
  amountTnd: number;
  totalTtc: number;
  paymentMethod: PaymentMethod;
  reference?: string;
}): Promise<InvoicePaymentApiResult> {
  return postJson<InvoicePaymentApiResult>('/api/payments/invoice', params);
}
