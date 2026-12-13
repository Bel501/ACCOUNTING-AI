import type {
  PaymentMethod,
  PlanId,
  SubscriptionPaymentMethod,
} from '../types/accounting';

export interface PaymentMethodOption {
  value: PaymentMethod;
  label: string;
  shortLabel: string;
}

export const PAYMENT_METHOD_OPTIONS: PaymentMethodOption[] = [
  { value: 'virement', label: 'Virement bancaire', shortLabel: 'Virement' },
  { value: 'cheque', label: 'Chèque', shortLabel: 'Chèque' },
  { value: 'especes', label: 'Espèces', shortLabel: 'Espèces' },
  { value: 'traite', label: 'Traite / Effet', shortLabel: 'Traite' },
  { value: 'carte', label: 'Carte bancaire', shortLabel: 'Carte' },
  { value: 'non_specifie', label: 'Non spécifié', shortLabel: 'Non spécifié' },
];

export interface SubscriptionPaymentMethodOption {
  value: SubscriptionPaymentMethod;
  label: string;
  subtitle: string;
}

export const SUBSCRIPTION_PAYMENT_METHOD_OPTIONS: SubscriptionPaymentMethodOption[] = [
  {
    value: 'carte_bancaire',
    label: 'Carte bancaire / e-Dinar',
    subtitle: 'CIB, Visa, Mastercard ou e-Dinar Tunisien',
  },
  {
    value: 'virement',
    label: 'Virement bancaire (RIB)',
    subtitle: 'Règlement mensuel ou annuel sur facture cabinet',
  },
  {
    value: 'flouci',
    label: 'Flouci / D17 Mobile',
    subtitle: 'Paiement mobile instantané en TND',
  },
  {
    value: 'cheque',
    label: 'Chèque bancaire',
    subtitle: 'Remise annuelle ou trimestrielle au cabinet',
  },
];

export interface PlanPricingSpec {
  id: PlanId;
  name: string;
  monthlyTnd: number;
  yearlyMonthlyEquivalentTnd: number;
  yearlyTotalTnd: number;
  monthlyDocLimit: number;
  maxUsers: number;
}

export const PLAN_CATALOG: Record<PlanId, PlanPricingSpec> = {
  starter: {
    id: 'starter',
    name: 'Starter',
    monthlyTnd: 49,
    yearlyMonthlyEquivalentTnd: 39,
    yearlyTotalTnd: 39 * 12,
    monthlyDocLimit: 100,
    maxUsers: 1,
  },
  professional: {
    id: 'professional',
    name: 'Professional',
    monthlyTnd: 149,
    yearlyMonthlyEquivalentTnd: 119,
    yearlyTotalTnd: 119 * 12,
    monthlyDocLimit: 500,
    maxUsers: 5,
  },
  business: {
    id: 'business',
    name: 'Business',
    monthlyTnd: 299,
    yearlyMonthlyEquivalentTnd: 239,
    yearlyTotalTnd: 239 * 12,
    monthlyDocLimit: 2500,
    maxUsers: 25,
  },
};

export function computeSubscriptionAmountTnd(
  plan: PlanId,
  billingCycle: 'monthly' | 'yearly'
): number {
  const spec = PLAN_CATALOG[plan] ?? PLAN_CATALOG.professional;
  return billingCycle === 'yearly' ? spec.yearlyTotalTnd : spec.monthlyTnd;
}

const PAYMENT_METHOD_LABEL_MAP: Record<PaymentMethod, string> = {
  virement: 'Virement bancaire',
  cheque: 'Chèque',
  especes: 'Espèces',
  traite: 'Traite / Effet',
  carte: 'Carte bancaire',
  non_specifie: 'Non spécifié',
};

const SUBSCRIPTION_PAYMENT_LABEL_MAP: Record<SubscriptionPaymentMethod, string> = {
  carte_bancaire: 'Carte bancaire / e-Dinar',
  virement: 'Virement bancaire (RIB)',
  flouci: 'Flouci / D17 Mobile',
  cheque: 'Chèque bancaire',
};

export function formatPaymentMethodLabel(method?: PaymentMethod | null): string {
  if (!method) return PAYMENT_METHOD_LABEL_MAP.non_specifie;
  return PAYMENT_METHOD_LABEL_MAP[method] ?? PAYMENT_METHOD_LABEL_MAP.non_specifie;
}

export function formatSubscriptionPaymentMethodLabel(
  method?: SubscriptionPaymentMethod | null
): string {
  if (!method) return SUBSCRIPTION_PAYMENT_LABEL_MAP.virement;
  return SUBSCRIPTION_PAYMENT_LABEL_MAP[method] ?? SUBSCRIPTION_PAYMENT_LABEL_MAP.virement;
}

export function normalizePaymentMethod(raw?: string | null): PaymentMethod {
  if (!raw || typeof raw !== 'string') return 'non_specifie';
  const cleaned = raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (!cleaned) return 'non_specifie';

  if (
    cleaned.includes('virement') ||
    cleaned.includes('wire') ||
    cleaned.includes('transfer') ||
    cleaned.includes('rib') ||
    cleaned.includes('تحويل')
  ) {
    return 'virement';
  }
  if (
    cleaned.includes('cheque') ||
    cleaned.includes('check') ||
    cleaned.includes('chq') ||
    cleaned.includes('شيك')
  ) {
    return 'cheque';
  }
  if (
    cleaned.includes('espece') ||
    cleaned.includes('cash') ||
    cleaned.includes('caisse') ||
    cleaned.includes('liquide') ||
    cleaned.includes('نقد')
  ) {
    return 'especes';
  }
  if (
    cleaned.includes('traite') ||
    cleaned.includes('effet') ||
    cleaned.includes('lettre de change') ||
    cleaned.includes('كمبيالة')
  ) {
    return 'traite';
  }
  if (
    cleaned.includes('carte') ||
    cleaned.includes('card') ||
    cleaned.includes('tpe') ||
    cleaned.includes('edinar') ||
    cleaned.includes('e-dinar') ||
    cleaned.includes('بطاقة')
  ) {
    return 'carte';
  }

  return 'non_specifie';
}

export function normalizeSubscriptionPaymentMethod(
  raw?: string | null
): SubscriptionPaymentMethod {
  if (
    raw === 'carte_bancaire' ||
    raw === 'virement' ||
    raw === 'cheque' ||
    raw === 'flouci'
  ) {
    return raw;
  }
  return 'virement';
}

export function isValidCardLuhn(rawDigits: string): boolean {
  const digits = rawDigits.replace(/\D/g, '');
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let d = parseInt(digits[i], 10);
    if (shouldDouble) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

export function maskCardLast4(cardNumber: string): string {
  const digits = cardNumber.replace(/\D/g, '');
  const last4 = digits.slice(-4) || '0000';
  return `•••• ${last4}`;
}

export interface SubscriptionCheckoutPayload {
  paymentMethod: SubscriptionPaymentMethod;
  cardHolder?: string;
  cardNumber?: string;
  cardExpiry?: string;
  cardCvv?: string;
  flouciPhone?: string;
  bankName?: string;
  transferReference?: string;
  chequeNumber?: string;
}

export function validateSubscriptionCheckoutInput(
  input: SubscriptionCheckoutPayload
): { valid: boolean; error?: string; maskedAccount: string } {
  if (input.paymentMethod === 'carte_bancaire') {
    const holder = (input.cardHolder || '').trim();
    const digits = (input.cardNumber || '').replace(/\D/g, '');
    const expiry = (input.cardExpiry || '').trim();
    const cvv = (input.cardCvv || '').replace(/\D/g, '');

    if (holder.length < 2) {
      return {
        valid: false,
        error: 'Veuillez saisir le nom du titulaire de la carte.',
        maskedAccount: '',
      };
    }
    if (!isValidCardLuhn(digits)) {
      return {
        valid: false,
        error: 'Numéro de carte bancaire / e-Dinar invalide.',
        maskedAccount: '',
      };
    }
    if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(expiry)) {
      return {
        valid: false,
        error: 'Date d’expiration invalide (format MM/AA).',
        maskedAccount: '',
      };
    }
    if (cvv.length < 3 || cvv.length > 4) {
      return {
        valid: false,
        error: 'Code de sécurité CVV invalide (3 ou 4 chiffres).',
        maskedAccount: '',
      };
    }
    return { valid: true, maskedAccount: maskCardLast4(digits) };
  }

  if (input.paymentMethod === 'flouci') {
    const phoneDigits = (input.flouciPhone || '').replace(/\D/g, '');
    const local8 = phoneDigits.startsWith('216') ? phoneDigits.slice(3) : phoneDigits;
    if (!/^[24579]\d{7}$/.test(local8)) {
      return {
        valid: false,
        error: 'Numéro Flouci / D17 tunisien invalide (8 chiffres, ex: 98 123 456).',
        maskedAccount: '',
      };
    }
    return {
      valid: true,
      maskedAccount: `+216 ${local8.slice(0, 2)} *** ${local8.slice(-3)}`,
    };
  }

  if (input.paymentMethod === 'virement') {
    const ref = (input.transferReference || '').trim();
    const bank = (input.bankName || '').trim();
    if (ref.length < 3) {
      return {
        valid: false,
        error: 'Veuillez saisir la référence du virement bancaire.',
        maskedAccount: '',
      };
    }
    return {
      valid: true,
      maskedAccount: bank ? `${bank} · ${ref.slice(0, 24)}` : ref.slice(0, 32),
    };
  }

  if (input.paymentMethod === 'cheque') {
    const chq = (input.chequeNumber || '').trim();
    const bank = (input.bankName || '').trim();
    if (chq.length < 4) {
      return {
        valid: false,
        error: 'Veuillez saisir le numéro du chèque bancaire.',
        maskedAccount: '',
      };
    }
    return {
      valid: true,
      maskedAccount: bank
        ? `Chèque N° ${chq.slice(0, 16)} (${bank})`
        : `Chèque N° ${chq.slice(0, 20)}`,
    };
  }

  return {
    valid: false,
    error: 'Mode de paiement non reconnu.',
    maskedAccount: '',
  };
}
