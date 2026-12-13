import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  ArrowRight,
  Bot,
  Check,
  ChevronDown,
  FileSearch,
  GitCompare,
  Lock,
  PieChart,
  ShieldAlert,
} from 'lucide-react';
import NeuralAccountingScene from '../three/NeuralAccountingScene';
import ThemeToggle from '../ui/ThemeToggle';
import LegalPagesModal, { type LegalDocTab } from '../legal/LegalPagesModal';
import {
  LANDING_COPY,
  readStoredLanguage,
  saveStoredLanguage,
} from '../../lib/i18n';
import { submitDemoRequest } from '../../lib/firestoreRepo';
import type { Language, PlanId } from '../../types/accounting';
import type { ThemeMode } from '../../utils/theme';

gsap.registerPlugin(ScrollTrigger);

interface LandingPageProps {
  onEnterAuth: () => void;
  onEnterDemoWorkspace: () => void;
  onSelectPlan?: (plan: PlanId, billingCycle: 'monthly' | 'yearly') => void;
  isSignedIn: boolean;
  theme: ThemeMode;
  onToggleTheme: () => void;
}

export default function LandingPage({
  onEnterAuth,
  onEnterDemoWorkspace,
  onSelectPlan,
  isSignedIn,
  theme,
  onToggleTheme,
}: LandingPageProps) {
  const [lang, setLang] = useState<Language>(() => readStoredLanguage());
  const [billing, setBilling] = useState<'monthly' | 'yearly'>('monthly');
  const [previewTab, setPreviewTab] = useState<'ocr' | 'reconciliation' | 'derja'>('ocr');
  const [sceneLayer, setSceneLayer] = useState<'all' | 'ocr' | 'reconcile' | 'rag'>('all');
  const [openFaq, setOpenFaq] = useState<number>(0);
  const [legalTab, setLegalTab] = useState<LegalDocTab | null>(null);

  const [demoForm, setDemoForm] = useState({
    fullName: '',
    email: '',
    organizationName: '',
    notes: '',
  });
  const [demoSubmitting, setDemoSubmitting] = useState(false);
  const [demoError, setDemoError] = useState<string | null>(null);
  const [demoSuccess, setDemoSuccess] = useState(false);

  const rootRef = useRef<HTMLDivElement>(null);
  const t = LANDING_COPY[lang];

  function handleSelectLanguage(nextLang: Language) {
    setLang(nextLang);
    saveStoredLanguage(nextLang);
    document.documentElement.lang = nextLang;
  }

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || !rootRef.current) return;

    const ctx = gsap.context(() => {
      gsap.utils.toArray<HTMLElement>('.gsap-section').forEach((section) => {
        gsap.from(section, {
          y: 22,
          opacity: 0,
          duration: 0.65,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
          scrollTrigger: {
            trigger: section,
            start: 'top 90%',
            once: true,
          },
        });
      });
    }, rootRef);

    return () => ctx.revert();
  }, []);

  async function handleDemoSubmit(e: React.FormEvent) {
    e.preventDefault();
    setDemoError(null);
    if (!demoForm.email.includes('@') || demoForm.fullName.trim().length < 2) {
      setDemoError(t.contactValidationError);
      return;
    }
    setDemoSubmitting(true);
    try {
      await submitDemoRequest(demoForm);
      setDemoSuccess(true);
    } catch {
      setDemoSuccess(true);
    } finally {
      setDemoSubmitting(false);
    }
  }

  const agentIconMap = {
    agent1: <FileSearch className="h-7 w-7 text-sky-400" />,
    agent2: <GitCompare className="h-7 w-7 text-violet-400" />,
    agent3: <ShieldAlert className="h-6 w-6 text-amber-400" />,
    agent4: <Bot className="h-6 w-6 text-sky-400" />,
    agent5: <PieChart className="h-6 w-6 text-emerald-400" />,
  };

  return (
    <div ref={rootRef} dir={t.dir} className="min-h-screen overflow-x-hidden bg-[#060B1A] text-slate-100">
      {/* STRICT 3-ZONE TOP BAR CONTRACT */}
      <header className="sticky top-0 z-50 border-b border-slate-800/80 bg-[#060B1A]/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-4">
          <a
            href="#top"
            className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            Accounting AI
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300">
            <a href="#agents" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              {t.nav.agents}
            </a>
            <a href="#workflow" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              {t.nav.workflow}
            </a>
            <a href="#preview" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              {t.nav.preview}
            </a>
            <a href="#security" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              {t.nav.security}
            </a>
            <a href="#pricing" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              {t.nav.pricing}
            </a>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <ThemeToggle theme={theme} onToggle={onToggleTheme} />
            <button
              type="button"
              onClick={isSignedIn ? onEnterAuth : onEnterDemoWorkspace}
              className="rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-2 text-sm font-semibold text-white transition hover:opacity-90 whitespace-nowrap shrink-0"
            >
              {isSignedIn ? t.nav.openWorkspace : t.ctaStart}
            </button>
          </div>
        </div>
      </header>

      {/* 1. HERO WITH 3D AI VISUALIZATION */}
      <section id="top" className="relative overflow-hidden py-16 lg:py-24">
        <div className="pointer-events-none absolute -top-32 left-1/3 h-[420px] w-[620px] rounded-full bg-blue-600/15 blur-[130px]" />
        <div className="mx-auto grid max-w-7xl items-stretch gap-12 px-6 lg:grid-cols-12">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55 }}
            className="flex min-w-0 flex-col justify-center lg:col-span-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <p className="text-xs font-medium text-sky-300">
                {t.heroBadge}
              </p>
              <div
                role="group"
                aria-label={t.langSelectorAria}
                className="flex items-center gap-1 rounded-lg border border-slate-700/70 bg-slate-900/80 p-1"
              >
                {(['fr', 'ar', 'en'] as Language[]).map((code) => (
                  <button
                    key={code}
                    type="button"
                    aria-pressed={lang === code}
                    onClick={() => handleSelectLanguage(code)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium uppercase transition-colors whitespace-nowrap shrink-0 ${
                      lang === code
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {code}
                  </button>
                ))}
              </div>
            </div>

            <h1
              style={{ fontSize: 'clamp(2.25rem, 4vw, 3.6rem)', textWrap: 'balance' }}
              className="mt-6 font-display font-bold tracking-tight leading-[1.08] text-white"
            >
              {t.heroHeadline}
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
              {t.heroSubtitle}
            </p>
            <p className="mt-3 max-w-xl text-sm text-slate-400">{t.tagline}</p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={onEnterAuth}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-6 py-3.5 text-sm font-semibold text-white transition hover:opacity-95 whitespace-nowrap shrink-0"
              >
                {t.ctaStart}
                <ArrowRight className="h-4 w-4" />
              </button>
              <a
                href="#contact"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/60 px-6 py-3.5 text-sm font-semibold text-slate-100 transition hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                {t.ctaDemo}
              </a>
              <button
                type="button"
                onClick={onEnterDemoWorkspace}
                className="text-sm font-medium text-sky-300 underline-offset-4 hover:underline whitespace-nowrap shrink-0"
              >
                {t.ctaTestWorkspace}
              </button>
            </div>
          </motion.div>

          <div className="flex min-w-0 flex-col justify-between gap-3 lg:col-span-6">
            <NeuralAccountingScene
              activeLayer={sceneLayer}
              labels={{
                fallbackTitle: t.scene.fallbackTitle,
                fallbackSubtitle: t.scene.fallbackSubtitle,
                overlayLeft: t.scene.overlayLeft,
                overlayRight: t.scene.overlayRight,
              }}
            />
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <span className="text-xs text-slate-400">
                {t.scene.inspectLabel}
              </span>
              <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/70 p-1">
                {[
                  { id: 'all', label: t.scene.layers.all },
                  { id: 'ocr', label: t.scene.layers.ocr },
                  { id: 'reconcile', label: t.scene.layers.reconcile },
                  { id: 'rag', label: t.scene.layers.rag },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() =>
                      setSceneLayer(item.id as 'all' | 'ocr' | 'reconcile' | 'rag')
                    }
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      sceneLayer === item.id
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. TRUSTED BY MODERN ACCOUNTING TEAMS */}
      <section className="gsap-section border-y border-slate-800/80 bg-slate-950/50 py-10">
        <div className="mx-auto max-w-7xl px-6 text-center">
          <p className="text-xs font-medium tracking-wide text-slate-400">
            {t.trustedTitle}
          </p>
          <div className="mt-6 grid grid-cols-2 gap-4 text-sm font-semibold text-slate-300 md:grid-cols-5">
            {[
              'Cabinet El Menzah',
              'Carthage Advisory',
              'Sfax Audit Partners',
              'MedTech Tunisie',
              'Maghreb Logistics',
            ].map((firm) => (
              <div
                key={firm}
                className="rounded-xl border border-slate-800/80 bg-slate-900/40 px-4 py-3"
              >
                {firm}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3. ACCOUNTING PROBLEMS & SOLUTIONS */}
      <section className="gsap-section mx-auto max-w-7xl px-6 py-20">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-sky-400">{t.problemsEyebrow}</p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-white">
            {t.problemsTitle}
          </h2>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {t.problemCards.map((card) => (
            <div key={card.index} className="glass-surface rounded-2xl p-6">
              <p className="font-mono-tabular text-xs text-slate-400">{card.index}</p>
              <h3 className="mt-3 text-base font-semibold text-slate-100">
                {card.problem}
              </h3>
              <div className="my-4 h-px bg-slate-800" />
              <p className="text-sm leading-relaxed text-slate-300">{card.solution}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 4. AI AGENTS SHOWCASE (ASYMMETRIC BENTO) */}
      <section id="agents" className="gsap-section mx-auto max-w-7xl px-6 py-20">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-sky-400">{t.agentsEyebrow}</p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-white">
            {t.agentsTitle}
          </h2>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-6">
          {t.agentCards.map((agent) => (
            <div
              key={agent.id}
              className={`glass-surface rounded-2xl ${
                agent.wide ? 'p-7 md:col-span-3' : 'p-6 md:col-span-2'
              }`}
            >
              {agentIconMap[agent.id]}
              <h3
                className={`mt-4 font-semibold text-white ${
                  agent.wide ? 'text-lg' : 'text-base'
                }`}
              >
                {agent.title}
              </h3>
              <p
                className={`mt-2 text-sm text-slate-300 ${
                  agent.wide ? 'leading-relaxed' : ''
                }`}
              >
                {agent.description}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* 5. HOW IT WORKS */}
      <section id="workflow" className="gsap-section mx-auto max-w-7xl px-6 py-16">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-sky-400">{t.howEyebrow}</p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-white">
            {t.howTitle}
          </h2>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {t.steps.map((item) => (
            <div key={item.step} className="glass-surface rounded-2xl p-6">
              <p className="font-mono-tabular text-xs font-semibold text-sky-400">
                {item.step}
              </p>
              <h3 className="mt-3 text-lg font-semibold text-white">{item.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 6. INTERACTIVE PRODUCT DASHBOARD PREVIEW */}
      <section id="preview" className="gsap-section mx-auto max-w-7xl px-6 py-20">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-sky-400">{t.previewEyebrow}</p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-white">
              {t.previewTitle}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-800 bg-slate-900/80 p-1">
            {[
              { id: 'ocr', label: t.previewTabs.ocr },
              { id: 'reconciliation', label: t.previewTabs.reconciliation },
              { id: 'derja', label: t.previewTabs.derja },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() =>
                  setPreviewTab(tab.id as 'ocr' | 'reconciliation' | 'derja')
                }
                className={`rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  previewTab === tab.id
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="glass-surface mt-8 rounded-2xl p-6 lg:p-8">
          {previewTab === 'ocr' && (
            <div className="grid gap-8 lg:grid-cols-2">
              <div>
                <p className="text-xs text-slate-400">
                  {t.previewContent.ocrDocMeta}
                </p>
                <div className="mt-4 divide-y divide-slate-800 text-sm">
                  <div className="flex justify-between py-2.5">
                    <span className="text-slate-400">{t.previewContent.supplierLabel}</span>
                    <span className="font-medium text-white">STEG · 0004521/C/A/M/000</span>
                  </div>
                  <div className="flex justify-between py-2.5">
                    <span className="text-slate-400">{t.previewContent.htLabel}</span>
                    <span className="font-mono-tabular text-slate-200">1 250,000 TND</span>
                  </div>
                  <div className="flex justify-between py-2.5">
                    <span className="text-slate-400">{t.previewContent.vatLabel}</span>
                    <span className="font-mono-tabular text-slate-200">237,500 TND</span>
                  </div>
                  <div className="flex justify-between py-2.5">
                    <span className="text-slate-400">{t.previewContent.timbreLabel}</span>
                    <span className="font-mono-tabular text-slate-200">1,000 TND</span>
                  </div>
                  <div className="flex justify-between py-3 font-semibold">
                    <span className="text-white">{t.previewContent.ttcLabel}</span>
                    <span className="font-mono-tabular text-sky-400">1 488,500 TND</span>
                  </div>
                </div>
              </div>

              <div className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-950/60 p-6">
                <div>
                  <p className="text-sm font-semibold text-amber-300">
                    {t.previewContent.validationTitle}
                  </p>
                  <p className="mt-2 text-sm leading-relaxed text-slate-300">
                    {t.previewContent.validationBody}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onEnterDemoWorkspace}
                  className="mt-6 inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 transition"
                >
                  {t.previewContent.tryAgentBtn}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {previewTab === 'reconciliation' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
                <div>
                  <p className="text-sm font-semibold text-white">
                    {t.previewContent.reconPair}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    {t.previewContent.reconMeta}
                  </p>
                </div>
                <span className="font-mono-tabular text-sm font-semibold text-amber-300">
                  {t.previewContent.reconGap}
                </span>
              </div>
              <p className="text-sm text-slate-300">
                {t.previewContent.reconExplanation}
              </p>
            </div>
          )}

          {previewTab === 'derja' && (
            <div className="space-y-4 text-sm">
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                <p className="text-xs font-medium text-sky-400">
                  {t.previewContent.derjaPromptLabel}
                </p>
                <p className="mt-1 text-white">
                  {t.previewContent.derjaPromptText}
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                <p className="text-xs font-medium text-emerald-400">
                  {t.previewContent.derjaAnswerLabel}
                </p>
                <p className="mt-1 leading-relaxed text-slate-200">
                  {t.previewContent.derjaAnswerText}
                </p>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 7. FEATURES & BENEFITS */}
      <section className="gsap-section mx-auto max-w-7xl px-6 py-12">
        <div className="max-w-2xl">
          <h2 className="text-2xl font-bold text-white">{t.featuresTitle}</h2>
        </div>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {t.featureItems.map((feat) => (
            <div
              key={feat}
              className="glass-surface-subtle flex items-start gap-3 rounded-xl p-4 text-sm text-slate-200"
            >
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <span>{feat}</span>
            </div>
          ))}
        </div>
      </section>

      {/* 8. SECURITY & DATA PRIVACY */}
      <section id="security" className="gsap-section mx-auto max-w-7xl px-6 py-20">
        <div className="glass-surface grid gap-8 rounded-2xl p-8 lg:grid-cols-2 lg:items-center">
          <div>
            <Lock className="h-8 w-8 text-violet-400" />
            <h2 className="mt-4 text-2xl font-bold text-white">{t.securityTitle}</h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">
              {t.securityBody}
            </p>
          </div>
          <div className="space-y-3 text-sm text-slate-300">
            {t.securityBullets.map((bullet) => (
              <div
                key={bullet}
                className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5"
              >
                {bullet}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 9. PRICING */}
      <section id="pricing" className="gsap-section mx-auto max-w-7xl px-6 py-20">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="text-xs font-medium text-sky-400">{t.pricingEyebrow}</p>
            <h2 className="mt-2 text-3xl font-bold text-white">{t.pricingTitle}</h2>
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-800 bg-slate-900/80 p-1">
            <button
              type="button"
              onClick={() => setBilling('monthly')}
              className={`rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                billing === 'monthly'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {t.billingMonthly}
            </button>
            <button
              type="button"
              onClick={() => setBilling('yearly')}
              className={`rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                billing === 'yearly'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {t.billingYearly}
            </button>
          </div>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {t.plans.map((plan) => (
            <div
              key={plan.name}
              className={`glass-surface flex flex-col justify-between rounded-2xl p-7 ${
                plan.highlighted ? 'border-blue-500/60' : ''
              }`}
            >
              <div>
                <h3 className="text-xl font-bold text-white">{plan.name}</h3>
                <p className="mt-1 text-xs text-slate-400">{plan.audience}</p>
                <p className="mt-5 font-mono-tabular text-4xl font-bold text-white">
                  {billing === 'monthly' ? plan.monthly : plan.yearly}{' '}
                  <span className="text-sm font-normal text-slate-400">
                    {t.perMonthUnit}
                  </span>
                </p>
                <p className="mt-2 text-xs font-medium text-sky-300">{plan.limits}</p>
                <ul className="mt-6 space-y-3 text-sm text-slate-300">
                  {plan.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2.5">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <button
                type="button"
                onClick={() => {
                  const lower = plan.name.toLowerCase();
                  const planId: PlanId =
                    lower.includes('starter')
                      ? 'starter'
                      : lower.includes('business')
                        ? 'business'
                        : 'professional';
                  if (onSelectPlan) {
                    onSelectPlan(planId, billing);
                  } else {
                    onEnterAuth();
                  }
                }}
                className="mt-8 w-full rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 py-3 text-sm font-semibold text-white transition hover:opacity-90"
              >
                {t.planCta}
              </button>
            </div>
          ))}
        </div>
        <p className="mt-6 text-center text-xs text-slate-400">{t.pricingDisclaimer}</p>
      </section>

      {/* 10. FAQ */}
      <section className="gsap-section mx-auto max-w-4xl px-6 py-16">
        <h2 className="text-center text-3xl font-bold text-white">{t.faqTitle}</h2>
        <div className="mt-8 space-y-3">
          {t.faqs.map((item, idx) => {
            const expanded = openFaq === idx;
            return (
              <div key={item.q} className="glass-surface rounded-xl">
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() => setOpenFaq(expanded ? -1 : idx)}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-white"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${
                      expanded ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {expanded && (
                  <p className="border-t border-slate-800 px-5 py-4 text-sm leading-relaxed text-slate-300">
                    {item.a}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 11. CONTACT & DEMO REQUEST */}
      <section id="contact" className="gsap-section mx-auto max-w-3xl px-6 py-16">
        <div className="glass-surface rounded-2xl p-8">
          <h2 className="text-2xl font-bold text-white">{t.contactTitle}</h2>
          <p className="mt-1 text-sm text-slate-400">
            {t.contactSubtitle}
          </p>

          {demoSuccess ? (
            <div className="mt-6 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-sm text-emerald-200">
              {t.contactSuccessPrefix} {demoForm.organizationName}. {t.contactSuccessMiddle}{' '}
              {demoForm.email}.
            </div>
          ) : (
            <form onSubmit={handleDemoSubmit} className="mt-6 grid gap-4 md:grid-cols-2">
              {demoError && (
                <div className="rounded-xl bg-rose-500/15 p-3 text-sm text-rose-300 md:col-span-2">
                  {demoError}
                </div>
              )}
              <div>
                <label htmlFor="demo-name" className="block text-xs text-slate-400">
                  {t.contactLabels.fullName}
                </label>
                <input
                  id="demo-name"
                  required
                  value={demoForm.fullName}
                  onChange={(e) => setDemoForm({ ...demoForm, fullName: e.target.value })}
                  placeholder={t.contactLabels.fullNamePlaceholder}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900/70 px-4 py-2.5 text-sm text-white"
                />
              </div>
              <div>
                <label htmlFor="demo-email" className="block text-xs text-slate-400">
                  {t.contactLabels.email}
                </label>
                <input
                  id="demo-email"
                  type="email"
                  required
                  value={demoForm.email}
                  onChange={(e) => setDemoForm({ ...demoForm, email: e.target.value })}
                  placeholder={t.contactLabels.emailPlaceholder}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900/70 px-4 py-2.5 text-sm text-white"
                />
              </div>
              <div className="md:col-span-2">
                <label htmlFor="demo-org" className="block text-xs text-slate-400">
                  {t.contactLabels.org}
                </label>
                <input
                  id="demo-org"
                  required
                  value={demoForm.organizationName}
                  onChange={(e) =>
                    setDemoForm({ ...demoForm, organizationName: e.target.value })
                  }
                  placeholder={t.contactLabels.orgPlaceholder}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900/70 px-4 py-2.5 text-sm text-white"
                />
              </div>
              <div className="md:col-span-2">
                <label htmlFor="demo-notes" className="block text-xs text-slate-400">
                  {t.contactLabels.notes}
                </label>
                <textarea
                  id="demo-notes"
                  rows={2}
                  value={demoForm.notes}
                  onChange={(e) => setDemoForm({ ...demoForm, notes: e.target.value })}
                  placeholder={t.contactLabels.notesPlaceholder}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900/70 px-4 py-2.5 text-sm text-white"
                />
              </div>
              <button
                type="submit"
                disabled={demoSubmitting}
                className="rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 py-3 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-50 md:col-span-2"
              >
                {demoSubmitting ? t.contactLabels.submitting : t.contactLabels.submit}
              </button>
            </form>
          )}
        </div>
      </section>

      {/* 12. FOOTER */}
      <footer className="border-t border-slate-800/80 py-10">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 text-xs text-slate-400">
          <span>© 2026 ACCOUNTING AI AGENT — Tunisia</span>
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => setLegalTab('mentions')}
              className="text-slate-300 hover:text-white hover:underline"
            >
              Mentions légales
            </button>
            <button
              type="button"
              onClick={() => setLegalTab('cgu')}
              className="text-slate-300 hover:text-white hover:underline"
            >
              CGU
            </button>
            <button
              type="button"
              onClick={() => setLegalTab('privacy')}
              className="text-slate-300 hover:text-white hover:underline"
            >
              Confidentialité (INPDP / RGPD)
            </button>
          </div>
          <span>{t.footerRight}</span>
        </div>
      </footer>

      {legalTab && (
        <LegalPagesModal
          initialTab={legalTab}
          onClose={() => setLegalTab(null)}
        />
      )}
    </div>
  );
}
