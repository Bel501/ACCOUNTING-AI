import test from 'node:test';
import assert from 'node:assert/strict';
import { LANDING_COPY, readStoredLanguage } from './i18n.ts';

test('LANDING_COPY.fr uses French hero headline, subtitle, and CTAs with no English mixing', () => {
  const fr = LANDING_COPY.fr;
  assert.equal(fr.dir, 'ltr');
  assert.equal(fr.heroHeadline, 'Votre comptabilité, propulsée par l’IA.');
  assert.ok(!fr.heroHeadline.includes('Your Accounting'));
  assert.ok(!fr.heroSubtitle.includes('The intelligent AI accounting assistant'));
  assert.equal(fr.ctaStart, 'Démarrer gratuitement');
  assert.equal(fr.ctaDemo, 'Demander une démo');
  assert.equal(fr.agentCards.length, 5);
  assert.ok(fr.agentCards.every((a) => !a.title.includes('Invoice Processing Agent')));
});

test('LANDING_COPY.ar uses RTL direction and Arabic hero copy', () => {
  const ar = LANDING_COPY.ar;
  assert.equal(ar.dir, 'rtl');
  assert.ok(!ar.heroHeadline.includes('Your Accounting'));
  assert.equal(ar.agentCards.length, 5);
  assert.equal(ar.plans.length, 3);
});

test('LANDING_COPY.en provides complete English localization across sections', () => {
  const en = LANDING_COPY.en;
  assert.equal(en.dir, 'ltr');
  assert.equal(en.heroHeadline, 'Your Accounting, Powered by AI.');
  assert.equal(en.ctaStart, 'Start Free');
  assert.equal(en.ctaDemo, 'Request a Demo');
  assert.equal(en.agentCards.length, 5);
  assert.equal(en.faqs.length, 4);
});

test('readStoredLanguage defaults safely to fr in non-browser environment', () => {
  assert.equal(readStoredLanguage(), 'fr');
});
