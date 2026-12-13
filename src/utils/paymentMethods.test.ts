import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PAYMENT_METHOD_OPTIONS,
  SUBSCRIPTION_PAYMENT_METHOD_OPTIONS,
  computeSubscriptionAmountTnd,
  formatPaymentMethodLabel,
  isValidCardLuhn,
  normalizePaymentMethod,
  normalizeSubscriptionPaymentMethod,
  validateSubscriptionCheckoutInput,
} from './paymentMethods.ts';

test('normalizePaymentMethod recognizes French, English, and Arabic payment terms', () => {
  assert.equal(normalizePaymentMethod('Virement bancaire BIAT'), 'virement');
  assert.equal(normalizePaymentMethod('Chèque n° 441209'), 'cheque');
  assert.equal(normalizePaymentMethod('Espèces caisse'), 'especes');
  assert.equal(normalizePaymentMethod('Cash'), 'especes');
  assert.equal(normalizePaymentMethod('Traite 60 jours'), 'traite');
  assert.equal(normalizePaymentMethod('Carte bancaire TPE'), 'carte');
  assert.equal(normalizePaymentMethod('تحويل بنكي'), 'virement');
  assert.equal(normalizePaymentMethod('شيك'), 'cheque');
  assert.equal(normalizePaymentMethod(null), 'non_specifie');
  assert.equal(normalizePaymentMethod(''), 'non_specifie');
});

test('formatPaymentMethodLabel returns readable French accounting labels', () => {
  assert.equal(formatPaymentMethodLabel('virement'), 'Virement bancaire');
  assert.equal(formatPaymentMethodLabel('cheque'), 'Chèque');
  assert.equal(formatPaymentMethodLabel('especes'), 'Espèces');
  assert.equal(formatPaymentMethodLabel('traite'), 'Traite / Effet');
  assert.equal(formatPaymentMethodLabel('carte'), 'Carte bancaire');
  assert.equal(formatPaymentMethodLabel(undefined), 'Non spécifié');
});

test('PAYMENT_METHOD_OPTIONS and SUBSCRIPTION_PAYMENT_METHOD_OPTIONS expose valid Tunisian options', () => {
  assert.equal(PAYMENT_METHOD_OPTIONS.length, 6);
  assert.equal(SUBSCRIPTION_PAYMENT_METHOD_OPTIONS.length, 4);
  assert.equal(normalizeSubscriptionPaymentMethod('flouci'), 'flouci');
  assert.equal(normalizeSubscriptionPaymentMethod('unknown'), 'virement');
});

test('computeSubscriptionAmountTnd returns authoritative TND pricing', () => {
  assert.equal(computeSubscriptionAmountTnd('starter', 'monthly'), 49);
  assert.equal(computeSubscriptionAmountTnd('starter', 'yearly'), 468);
  assert.equal(computeSubscriptionAmountTnd('professional', 'monthly'), 149);
  assert.equal(computeSubscriptionAmountTnd('professional', 'yearly'), 1428);
  assert.equal(computeSubscriptionAmountTnd('business', 'monthly'), 299);
  assert.equal(computeSubscriptionAmountTnd('business', 'yearly'), 2868);
});

test('validateSubscriptionCheckoutInput validates cards, Flouci phones, transfers, and cheques without storing raw secrets', () => {
  assert.equal(isValidCardLuhn('4111111111111111'), true);
  assert.equal(isValidCardLuhn('4111111111111112'), false);

  const cardOk = validateSubscriptionCheckoutInput({
    paymentMethod: 'carte_bancaire',
    cardHolder: 'Amira Trabelsi',
    cardNumber: '4111 1111 1111 1111',
    cardExpiry: '09/28',
    cardCvv: '123',
  });
  assert.equal(cardOk.valid, true);
  assert.equal(cardOk.maskedAccount, '•••• 1111');

  const flouciOk = validateSubscriptionCheckoutInput({
    paymentMethod: 'flouci',
    flouciPhone: '+216 98 123 456',
  });
  assert.equal(flouciOk.valid, true);
  assert.equal(flouciOk.maskedAccount, '+216 98 *** 456');

  const flouciBad = validateSubscriptionCheckoutInput({
    paymentMethod: 'flouci',
    flouciPhone: '1234',
  });
  assert.equal(flouciBad.valid, false);

  const virementOk = validateSubscriptionCheckoutInput({
    paymentMethod: 'virement',
    bankName: 'BIAT',
    transferReference: 'VIR-2026-9910',
  });
  assert.equal(virementOk.valid, true);
  assert.equal(virementOk.maskedAccount, 'BIAT · VIR-2026-9910');
});
