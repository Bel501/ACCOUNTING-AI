import { useState } from 'react';
import { FileCheck2, Lock, Scale, ShieldCheck, X } from 'lucide-react';

export type LegalDocTab = 'mentions' | 'cgu' | 'privacy';

interface LegalPagesModalProps {
  initialTab?: LegalDocTab;
  onClose: () => void;
}

export default function LegalPagesModal({
  initialTab = 'mentions',
  onClose,
}: LegalPagesModalProps) {
  const [activeTab, setActiveTab] = useState<LegalDocTab>(initialTab);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
    >
      <div className="glass-surface flex max-h-[90vh] w-full max-w-3xl flex-col rounded-2xl p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-2.5">
            <Scale className="h-5 w-5 text-sky-400" />
            <div>
              <h2 id="legal-modal-title" className="text-lg font-bold text-white">
                Informations Légales & Conformité (Tunisie / INPDP / RGPD)
              </h2>
              <p className="text-xs text-slate-400">
                ACCOUNTING AI AGENT — Tunisia · Cadre réglementaire & conservation des pièces (10 ans)
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Fermer les pages légales"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="mt-4 flex flex-wrap gap-2 border-b border-slate-800 pb-3">
          <button
            type="button"
            onClick={() => setActiveTab('mentions')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              activeTab === 'mentions'
                ? 'bg-blue-600 text-white'
                : 'border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <FileCheck2 className="h-3.5 w-3.5" />
            Mentions légales
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('cgu')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              activeTab === 'cgu'
                ? 'bg-blue-600 text-white'
                : 'border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Scale className="h-3.5 w-3.5" />
            CGU & Responsabilité
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('privacy')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              activeTab === 'privacy'
                ? 'bg-blue-600 text-white'
                : 'border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Lock className="h-3.5 w-3.5" />
            Confidentialité (INPDP / RGPD)
          </button>
        </div>

        {/* Content */}
        <div className="mt-4 flex-1 space-y-4 overflow-y-auto pr-1 text-sm leading-relaxed text-slate-300">
          {activeTab === 'mentions' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                <h3 className="text-sm font-semibold text-white">1. Éditeur de la plateforme</h3>
                <p className="mt-1.5 text-xs text-slate-300">
                  La plateforme SaaS <strong>ACCOUNTING AI AGENT — Tunisia</strong> est un outil de pré-comptabilité, d’extraction documentaire et de préparation fiscale conçu pour les cabinets d’expertise comptable et les PME opérant en République Tunisienne (devise TND au millime près).
                </p>
                <p className="mt-2 text-xs text-slate-400">
                  Contact support & conformité : <span className="text-sky-300">contact@accounting-ai.tn</span> · Siège d’exploitation : Tunis, Tunisie.
                </p>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                <h3 className="text-sm font-semibold text-white">2. Hébergement & Infrastructure</h3>
                <p className="mt-1.5 text-xs text-slate-300">
                  Les données applicatives et journaux d’audit sont hébergés sur une infrastructure cloud sécurisée (Google Cloud / Firebase) avec chiffrement TLS en transit, contrôle d’accès par organisation (multi-tenant isolé) et authentification vérifiée.
                </p>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                <h3 className="text-sm font-semibold text-white">3. Exercice réglementé de la comptabilité</h3>
                <p className="mt-1.5 text-xs text-slate-300">
                  Conformément à la législation tunisienne encadrant la profession d’expert-comptable et de comptable agréé, la plateforme agit exclusivement comme assistant d’automatisation. Aucune écriture ni déclaration TVA / Retenue à la Source n’est validée ou transmise automatiquement à l’administration fiscale sans validation humaine explicite du cabinet ou du dirigeant habilité.
                </p>
              </div>
            </div>
          )}

          {activeTab === 'cgu' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                <h3 className="text-sm font-semibold text-white">1. Objet & Accès au service</h3>
                <p className="mt-1.5 text-xs text-slate-300">
                  Les présentes Conditions Générales d’Utilisation régissent l’accès à l’espace multi-tenant, au pipeline d’agents IA (OCR factures, rapprochement bancaire, contrôle d’anomalies, assistant RAG et synthèse financière) ainsi qu’aux exports Excel/PDF.
                </p>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                <h3 className="text-sm font-semibold text-white">2. Abonnements, Tarifs en TND & Paiements</h3>
                <p className="mt-1.5 text-xs text-slate-300">
                  Les formules Starter, Professional et Business sont facturées en Dinars Tunisiens (TND) sur une base mensuelle ou annuelle (-20 %). Les règlements par carte bancaire / e-Dinar et Flouci activent l’accès immédiatement après confirmation ; les virements bancaires (RIB) et chèques font l’objet d’une vérification comptable par le cabinet éditeur.
                </p>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                <h3 className="text-sm font-semibold text-white">3. Validation humaine & Limite de responsabilité</h3>
                <p className="mt-1.5 text-xs text-slate-300">
                  L’utilisateur s’engage à relire et valider manuellement les montants HT, taux de TVA (19 %, 13 %, 7 %), Timbre Fiscal (1,000 TND), Retenues à la Source et rapprochements bancaires générés par l’IA avant tout dépôt fiscal (plateforme Jibaya / DGI) ou décision financière.
                </p>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                <h3 className="text-sm font-semibold text-white">4. Droit applicable</h3>
                <p className="mt-1.5 text-xs text-slate-300">
                  Les présentes CGU sont soumises au droit tunisien. Tout litige relatif à leur interprétation ou exécution relève de la compétence des juridictions de Tunis.
                </p>
              </div>
            </div>
          )}

          {activeTab === 'privacy' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
                  <ShieldCheck className="h-4 w-4" />
                  Conformité Loi Organique n° 2004-63 (INPDP Tunisie) & Principes RGPD
                </div>
                <p className="mt-1.5 text-xs text-slate-200">
                  Vos données comptables, pièces justificatives et journaux d’audit restent strictement cloisonnés par organisation et ne sont jamais utilisés pour entraîner des modèles d’IA publics.
                </p>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                <h3 className="text-sm font-semibold text-white">1. Données traitées & Finalités</h3>
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-slate-300">
                  <li>Données d’identification : nom, e-mail professionnel vérifié, rôle RBAC au sein du cabinet/entreprise.</li>
                  <li>Pièces et écritures comptables : factures PDF/images, empreintes cryptographiques SHA-256, relevés bancaires importés et journaux d’audit immuables.</li>
                  <li>Sécurité bancaire : aucun numéro complet de carte bancaire (PAN) ni code CVV n’est jamais conservé dans la base de données.</li>
                </ul>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                <h3 className="text-sm font-semibold text-white">2. Conservation légale des justificatifs (10 ans)</h3>
                <p className="mt-1.5 text-xs text-slate-300">
                  Conformément à l’article 11 du Code de Commerce et au Système Comptable des Entreprises en Tunisie, chaque pièce comptable archivée reçoit une empreinte d’intégrité <strong>SHA-256</strong>, une date de conservation légale de <strong>10 ans</strong> et une copie archivée téléchargeable.
                </p>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                <h3 className="text-sm font-semibold text-white">3. Vos droits (INPDP / RGPD)</h3>
                <p className="mt-1.5 text-xs text-slate-300">
                  Conformément à la loi n° 2004-63 (INPDP) et au RGPD, vous disposez d’un droit d’accès, de rectification, de portabilité (exports Excel/PDF et téléchargement des originaux archivés) et d’effacement de vos données personnelles à l’issue des délais légaux de conservation comptable.
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="mt-5 flex items-center justify-between border-t border-slate-800 pt-4">
          <span className="text-[11px] text-slate-400">
            Mise à jour réglementaire : Décembre 2026 · Tunisie
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-500"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
}
