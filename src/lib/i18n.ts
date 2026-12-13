import type { Language } from '../types/accounting';

export interface LandingAgentCard {
  id: 'agent1' | 'agent2' | 'agent3' | 'agent4' | 'agent5';
  title: string;
  description: string;
  wide?: boolean;
}

export interface LandingProblemCard {
  index: string;
  problem: string;
  solution: string;
}

export interface LandingStepCard {
  step: string;
  title: string;
  desc: string;
}

export interface LandingPlanCard {
  name: string;
  audience: string;
  monthly: number;
  yearly: number;
  limits: string;
  features: string[];
  highlighted: boolean;
}

export interface LandingFaqItem {
  q: string;
  a: string;
}

export interface LandingCopy {
  dir: 'ltr' | 'rtl';
  nav: {
    agents: string;
    workflow: string;
    preview: string;
    security: string;
    pricing: string;
    openWorkspace: string;
  };
  heroBadge: string;
  langSelectorAria: string;
  tagline: string;
  heroHeadline: string;
  heroSubtitle: string;
  ctaStart: string;
  ctaDemo: string;
  ctaTestWorkspace: string;
  scene: {
    inspectLabel: string;
    layers: {
      all: string;
      ocr: string;
      reconcile: string;
      rag: string;
    };
    fallbackTitle: string;
    fallbackSubtitle: string;
    overlayLeft: string;
    overlayRight: string;
  };
  trustedTitle: string;
  problemsEyebrow: string;
  problemsTitle: string;
  problemCards: LandingProblemCard[];
  agentsEyebrow: string;
  agentsTitle: string;
  agentCards: LandingAgentCard[];
  howEyebrow: string;
  howTitle: string;
  steps: LandingStepCard[];
  previewEyebrow: string;
  previewTitle: string;
  previewTabs: {
    ocr: string;
    reconciliation: string;
    derja: string;
  };
  previewContent: {
    ocrDocMeta: string;
    supplierLabel: string;
    htLabel: string;
    vatLabel: string;
    timbreLabel: string;
    ttcLabel: string;
    validationTitle: string;
    validationBody: string;
    tryAgentBtn: string;
    reconPair: string;
    reconMeta: string;
    reconGap: string;
    reconExplanation: string;
    derjaPromptLabel: string;
    derjaPromptText: string;
    derjaAnswerLabel: string;
    derjaAnswerText: string;
  };
  featuresTitle: string;
  featureItems: string[];
  securityTitle: string;
  securityBody: string;
  securityBullets: string[];
  pricingEyebrow: string;
  pricingTitle: string;
  billingMonthly: string;
  billingYearly: string;
  perMonthUnit: string;
  planCta: string;
  plans: LandingPlanCard[];
  pricingDisclaimer: string;
  faqTitle: string;
  faqs: LandingFaqItem[];
  contactTitle: string;
  contactSubtitle: string;
  contactSuccessPrefix: string;
  contactSuccessMiddle: string;
  contactValidationError: string;
  contactLabels: {
    fullName: string;
    fullNamePlaceholder: string;
    email: string;
    emailPlaceholder: string;
    org: string;
    orgPlaceholder: string;
    notes: string;
    notesPlaceholder: string;
    submit: string;
    submitting: string;
  };
  footerRight: string;
}

export const LANDING_COPY: Record<Language, LandingCopy> = {
  fr: {
    dir: 'ltr',
    nav: {
      agents: 'Agents IA',
      workflow: 'Processus',
      preview: 'Aperçu',
      security: 'Sécurité',
      pricing: 'Tarifs',
      openWorkspace: 'Ouvrir l’espace',
    },
    heroBadge: 'Édition Tunisie · Millimes TND · Contrôle Humain',
    langSelectorAria: 'Sélecteur de langue',
    tagline:
      'Automatisez votre comptabilité. Comprenez vos documents. Prenez de meilleures décisions.',
    heroHeadline: 'Votre comptabilité, propulsée par l’IA.',
    heroSubtitle:
      'L’assistant comptable IA intelligent conçu pour les entreprises et cabinets comptables tunisiens.',
    ctaStart: 'Démarrer gratuitement',
    ctaDemo: 'Demander une démo',
    ctaTestWorkspace: 'Tester l’espace comptable en TND',
    scene: {
      inspectLabel: 'Inspecter les couches IA en temps réel',
      layers: {
        all: 'Noyau',
        ocr: 'OCR Factures',
        reconcile: 'Rapprochement',
        rag: 'RAG Derja',
      },
      fallbackTitle: 'Moteur Multi-Agents Comptable — Tunisie',
      fallbackSubtitle: 'OCR · Rapprochement Bancaire · RAG Multilingue · Contrôle Humain',
      overlayLeft: 'Architecture Multi-Agents · OCR FR / AR / EN',
      overlayRight: 'Précision TND (0,001 DT)',
    },
    trustedTitle:
      'Adopté par les directions financières et cabinets comptables modernes en Tunisie',
    problemsEyebrow: '01. Diagnostic métier',
    problemsTitle: 'Éliminez la saisie manuelle et les écarts de TVA',
    problemCards: [
      {
        index: '01',
        problem: 'Saisie manuelle lente des factures papier, tickets et PDF scannés.',
        solution:
          'Extraction structurée HT, TVA (19 %, 13 %, 7 %) et timbre fiscal 1,000 DT avec score de confiance.',
      },
      {
        index: '02',
        problem: 'Doublons fournisseurs et écarts non détectés lors des clôtures.',
        solution:
          'Rapprochement automatique entre factures, bons de commande et virements bancaires TND.',
      },
      {
        index: '03',
        problem: 'Temps perdu à retrouver une pièce dans des archives dispersées.',
        solution:
          'Assistant RAG multilingue (FR, Arabe, Derja) avec citations exactes des documents autorisés.',
      },
    ],
    agentsEyebrow: '02. Architecture modulaire',
    agentsTitle: 'Architecture modulaire à 5 Agents IA',
    agentCards: [
      {
        id: 'agent1',
        title: 'Agent 1 — Traitement des factures',
        description:
          'Traitement PDF, JPG et PNG : extraction du numéro, fournisseur, matricule fiscal, dates, lignes, HT, TVA, TTC, détection de doublons et validation humaine obligatoire.',
        wide: true,
      },
      {
        id: 'agent2',
        title: 'Agent 2 — Rapprochement documentaire',
        description:
          'Rapprochement factures, bons de commande, bons de livraison et paiements bancaires avec score de confiance et explication détaillée des écarts.',
        wide: true,
      },
      {
        id: 'agent3',
        title: 'Agent 3 — Détection d’anomalies',
        description:
          'Signale les TVA atypiques, doublons potentiels et pièces manquantes sans jamais qualifier automatiquement de fraude.',
      },
      {
        id: 'agent4',
        title: 'Agent 4 — Assistant RAG comptable',
        description:
          'Comprend Français, Arabe, Derja tunisienne et Anglais. Répond avec citations vérifiables sans jamais inventer de montant.',
      },
      {
        id: 'agent5',
        title: 'Agent 5 — Reporting financier',
        description:
          'Synthèses mensuelles TVA, trésorerie et exports Excel / PDF calculés uniquement sur les écritures validées.',
      },
    ],
    howEyebrow: '03. Chaîne comptable',
    howTitle: 'De la pièce justificative au reporting validé en 3 étapes',
    steps: [
      {
        step: 'Étape 01',
        title: 'Importation sécurisée',
        desc: 'Déposez vos factures PDF, JPG ou PNG dans votre organisation isolée avec contrôle de format et de taille.',
      },
      {
        step: 'Étape 02',
        title: 'OCR & Extraction structurée',
        desc: 'L’Agent Factures extrait les montants en TND, repère les champs manquants et alerte en cas de doublon.',
      },
      {
        step: 'Étape 03',
        title: 'Validation humaine & Rapports',
        desc: 'Le comptable approuve ou corrige avant intégration dans le grand livre, le RAG et les exports Excel/PDF.',
      },
    ],
    previewEyebrow: '04. Démonstration interactive',
    previewTitle: 'Aperçu interactif du cockpit financier en TND',
    previewTabs: {
      ocr: 'Agent Factures',
      reconciliation: 'Rapprochement',
      derja: 'Assistant Derja',
    },
    previewContent: {
      ocrDocMeta: 'Document : Facture_STEG_Nov2026.pdf · Confiance IA : 95,1 %',
      supplierLabel: 'Fournisseur',
      htLabel: 'Montant HT',
      vatLabel: 'TVA (19 %)',
      timbreLabel: 'Timbre Fiscal',
      ttcLabel: 'Total TTC',
      validationTitle: 'Validation humaine requise avant comptabilisation',
      validationBody:
        'L’IA structure chaque champ et vérifie la cohérence arithmétique HT + TVA + Timbre = TTC. Le collaborateur ou l’expert-comptable valide en un clic.',
      tryAgentBtn: 'Essayer l’Agent Factures dans le Workspace',
      reconPair:
        'Facture FAC-2026-0118 (Carthage Digital) ↔ Virement Attijari #ACOMPTE-CARTHAGE-0118',
      reconMeta: 'Statut : Rapprochement partiel · Confiance IA : 79 %',
      reconGap: 'Écart : 2 856,000 TND',
      reconExplanation:
        'Explication IA : Acompte encaissé de 2 500,000 TND sur 5 356,000 TND attendus. Le solde reste suivi en créance client jusqu’au règlement final.',
      derjaPromptLabel: 'Question en Derja tunisienne',
      derjaPromptText: '"Aatini les factures eli mazelt ma tkhalsouch."',
      derjaAnswerLabel: 'Réponse sourcée',
      derjaAnswerText:
        'Voici les factures impayées validées dans votre espace : STEG-2026-4419 (1 488,500 TND, échéance 2026-12-05) et FAC-2026-0118 Carthage Digital (5 356,000 TND). [Source : Registre Factures Validées]',
    },
    featuresTitle: 'Conçu pour la précision du dinar tunisien et le contrôle comptable',
    featureItems: [
      'Calculs exacts en millimes (3 décimales TND)',
      'TVA tunisienne (19 %, 13 %, 7 %) & Timbre 1,000 DT',
      'RBAC 4 rôles : Admin, Comptable, Collaborateur, Lecture',
      'Exports Excel (.xlsx) et PDF basés sur les données validées',
    ],
    securityTitle: 'Sécurité multi-tenant, fiabilité comptable et protection INPDP',
    securityBody:
      'Chaque organisation bénéficie d’une isolation stricte par identifiant d’organisation, d’un contrôle d’accès basé sur les rôles, d’une traçabilité complète des actions et de garde-fous alignés sur les principes tunisiens de protection des données personnelles (INPDP).',
    securityBullets: [
      'L’IA ne soumet jamais de déclaration fiscale autonome et n’approuve aucun paiement.',
      'Aucune revendication automatique de conformité fiscale sans validation par un professionnel habilité.',
      'Cloisonnement strict : aucun utilisateur ne peut consulter les pièces d’une autre entreprise.',
    ],
    pricingEyebrow: '05. Offre commerciale',
    pricingTitle: 'Plans de lancement transparents en TND',
    billingMonthly: 'Facturation mensuelle',
    billingYearly: 'Facturation annuelle (-20 %)',
    perMonthUnit: 'TND / mois',
    planCta: 'Démarrer l’essai gratuit',
    plans: [
      {
        name: 'Starter',
        audience: 'Pour indépendants et TPE tunisiennes',
        monthly: 49,
        yearly: 39,
        limits: '100 documents/mois · 1 utilisateur',
        features: [
          'Extraction IA des factures (HT, TVA, Timbre 1,000 DT)',
          'Contrôle doublons et champs manquants',
          'Validation humaine obligatoire avant export',
        ],
        highlighted: false,
      },
      {
        name: 'Professional',
        audience: 'Pour cabinets comptables et PME structurées',
        monthly: 149,
        yearly: 119,
        limits: '500 documents/mois · Jusqu’à 5 utilisateurs',
        features: [
          'Agent Rapprochement Factures / Paiements',
          'Assistant RAG multilingue (FR / Arabe / Derja)',
          'Journal d’audit complet & isolation multi-tenant',
        ],
        highlighted: true,
      },
      {
        name: 'Business',
        audience: 'Pour directions financières et grands cabinets',
        monthly: 299,
        yearly: 239,
        limits: '2 500+ documents/mois · Équipes étendues',
        features: [
          'Suite complète des 5 Agents IA + Détection d’anomalies',
          'Rapports mensuels TVA & Trésorerie (Excel / PDF)',
          'Support prioritaire & gouvernance RBAC avancée',
        ],
        highlighted: false,
      },
    ],
    pricingDisclaimer:
      'Tarifs de lancement indicatifs en TND. Aucun paiement réel activé avant configuration du prestataire.',
    faqTitle: 'Questions fréquentes',
    faqs: [
      {
        q: 'L’OCR gère-t-il les factures tunisiennes mixtes en français et en arabe ?',
        a: 'Oui. Le moteur multimodal analyse les PDF natifs, scans et photos JPG/PNG en français, arabe et anglais, puis structure HT, TVA (19 %, 13 %, 7 %), droit de timbre (1,000 DT) et TTC.',
      },
      {
        q: 'Une facture extraite modifie-t-elle automatiquement la comptabilité ?',
        a: 'Jamais. Chaque document reste en attente de validation humaine. Seules les factures explicitement validées par un comptable alimentent les KPIs, la TVA et les exports.',
      },
      {
        q: 'Comment garantissez-vous l’isolation entre cabinets et clients ?',
        a: 'Chaque organisation dispose de son propre cloisonnement logique (organizationId), de règles d’accès strictes côté base de données et d’un journal d’audit horodaté.',
      },
      {
        q: 'L’assistant peut-il déposer des déclarations fiscales à notre place ?',
        a: 'Non. La plateforme prépare les synthèses et aide au contrôle, mais ne soumet aucune déclaration fiscale ni n’approuve de paiement automatiquement.',
      },
    ],
    contactTitle: 'Demander une démonstration personnalisée',
    contactSubtitle:
      'Présentation guidée adaptée à votre volume de dossiers et votre organisation.',
    contactSuccessPrefix: 'Demande enregistrée pour',
    contactSuccessMiddle: 'Notre équipe vous contactera à',
    contactValidationError:
      'Veuillez saisir un nom complet et un email professionnel valide.',
    contactLabels: {
      fullName: 'Nom complet',
      fullNamePlaceholder: 'Ex: Amira Trabelsi',
      email: 'Email professionnel',
      emailPlaceholder: 'contact@cabinet.tn',
      org: 'Cabinet comptable / Entreprise',
      orgPlaceholder: 'Ex: Cabinet El Menzah & Associés',
      notes: 'Volume mensuel estimé ou besoins',
      notesPlaceholder: 'Nombre de dossiers, factures mensuelles, besoins RAG...',
      submit: 'Envoyer la demande de démo',
      submitting: 'Envoi en cours...',
    },
    footerRight: 'Assistance IA comptable · Validation professionnelle requise',
  },
  ar: {
    dir: 'rtl',
    nav: {
      agents: 'وكلاء الذكاء',
      workflow: 'سير العمل',
      preview: 'معاينة',
      security: 'الأمان',
      pricing: 'الأسعار',
      openWorkspace: 'فتح مساحة العمل',
    },
    heroBadge: 'نسخة تونس · دقة المليم التونسي · رقابة بشرية',
    langSelectorAria: 'اختيار اللغة',
    tagline: 'أتمتة المحاسبة. فهم الوثائق. اتخاذ قرارات أفضل.',
    heroHeadline: 'محاسبتكم، مدعومة بالذكاء الاصطناعي.',
    heroSubtitle:
      'المساعد المحاسبي الذكي المصمم خصيصاً للشركات ومكاتب المحاسبة في تونس.',
    ctaStart: 'ابدأ مجاناً',
    ctaDemo: 'اطلب عرضاً توضيحياً',
    ctaTestWorkspace: 'تجربة فضاء المحاسبة بالدينار التونسي',
    scene: {
      inspectLabel: 'استكشاف طبقات الذكاء الاصطناعي مباشرة',
      layers: {
        all: 'النواة',
        ocr: 'قراءة الفواتير',
        reconcile: 'المطابقة',
        rag: 'المساعد التونسي',
      },
      fallbackTitle: 'محرك الوكلاء المحاسبيين — تونس',
      fallbackSubtitle: 'قراءة الفواتير · المطابقة البنكية · البحث الذكي · رقابة بشرية',
      overlayLeft: 'منظومة متعددة الوكلاء · فرنسي / عربي / إنجليزي',
      overlayRight: 'دقة الدينار التونسي (0.001 د.ت)',
    },
    trustedTitle:
      'موثوق به من طرف مكاتب الخبرة المحاسبية والإدارات المالية في تونس',
    problemsEyebrow: '01. التشخيص المهني',
    problemsTitle: 'وداعاً للإدخال اليدوي وأخطاء الأداء على القيمة المضافة',
    problemCards: [
      {
        index: '01',
        problem: 'الإدخال اليدوي البطيء للفواتير الورقية وملفات PDF الممسوحة ضوئياً.',
        solution:
          'استخراج مهيكل للمبلغ الصافي والأداء (19%، 13%، 7%) والطابع الجبائي 1.000 د.ت مع درجة ثقة.',
      },
      {
        index: '02',
        problem: 'فواتير مكررة وفروقات غير مكتشفة عند الإغلاق المحاسبي.',
        solution:
          'مطابقة آلية بين الفواتير وأذون الطلب والتحويلات البنكية بالدينار التونسي.',
      },
      {
        index: '03',
        problem: 'ضياع الوقت في البحث عن الوثائق داخل الأرشيف المتفرق.',
        solution:
          'مساعد ذكي متعدد اللغات (فرنسية، عربية، دارجة تونسية) مع استشهادات دقيقة من الوثائق.',
      },
    ],
    agentsEyebrow: '02. هندسة معيارية',
    agentsTitle: 'منظومة ذكاء اصطناعي من 5 وكلاء متخصصين',
    agentCards: [
      {
        id: 'agent1',
        title: 'الوكيل 1 — معالجة الفواتير',
        description:
          'معالجة PDF وJPG وPNG: استخراج رقم الفاتورة، المزود، المعرف الجبائي، التواريخ، المبالغ، كشف التكرار والتحقق البشري الإلزامي.',
        wide: true,
      },
      {
        id: 'agent2',
        title: 'الوكيل 2 — مطابقة الوثائق',
        description:
          'مطابقة الفواتير مع أذون الطلب ووصول التسليم والدفوعات البنكية مع درجة ثقة وتفسير واضح للفروقات.',
        wide: true,
      },
      {
        id: 'agent3',
        title: 'الوكيل 3 — كشف الشذوذات المالية',
        description:
          'رصد نسب الأداء غير الاعتيادية والتكرارات والوثائق الناقصة دون تصنيف أي عملية كاحتيال تلقائياً.',
      },
      {
        id: 'agent4',
        title: 'الوكيل 4 — المساعد المحاسبي RAG',
        description:
          'يفهم الفرنسية والعربية والدارجة التونسية والإنجليزية ويجيب بمصادر موثقة دون اختلاق أي رقم.',
      },
      {
        id: 'agent5',
        title: 'الوكيل 5 — التقارير المالية',
        description:
          'ملخصات شهرية للأداء والسيولة وتصدير Excel وPDF اعتماداً على القيود المصادق عليها فقط.',
      },
    ],
    howEyebrow: '03. مسار المعالجة',
    howTitle: 'من الفاتورة الورقية إلى التقارير المدققة في 3 خطوات',
    steps: [
      {
        step: 'الخطوة 01',
        title: 'رفع آمن للوثائق',
        desc: 'ارفع فواتير PDF أو JPG أو PNG داخل مؤسستك المعزولة مع فحص الصيغة والحجم.',
      },
      {
        step: 'الخطوة 02',
        title: 'القراءة والاستخراج المهيكل',
        desc: 'يستخرج وكيل الفواتير المبالغ بالدينار التونسي ويكتشف الحقول الناقصة والتكرارات.',
      },
      {
        step: 'الخطوة 03',
        title: 'المصادقة البشرية والتقارير',
        desc: 'يصادق المحاسب أو يصحح البيانات قبل إدماجها في المؤشرات والتقارير المصدرة.',
      },
    ],
    previewEyebrow: '04. معاينة تفاعلية',
    previewTitle: 'معاينة تفاعلية للوحة التحكم المالية بالدينار التونسي',
    previewTabs: {
      ocr: 'وكيل الفواتير',
      reconciliation: 'المطابقة',
      derja: 'المساعد بالدارجة',
    },
    previewContent: {
      ocrDocMeta: 'الوثيقة: Facture_STEG_Nov2026.pdf · ثقة الذكاء الاصطناعي: 95.1%',
      supplierLabel: 'المزود',
      htLabel: 'المبلغ دون أداء (HT)',
      vatLabel: 'الأداء (19%)',
      timbreLabel: 'الطابع الجبائي',
      ttcLabel: 'المبلغ الإجمالي (TTC)',
      validationTitle: 'المصادقة البشرية مطلوبة قبل الترحيل المحاسبي',
      validationBody:
        'ينظم الذكاء الاصطناعي الحقول ويتحقق من المعادلة الحسابية، ثم يصادق المحاسب بنقرة واحدة.',
      tryAgentBtn: 'تجربة وكيل الفواتير في مساحة العمل',
      reconPair:
        'فاتورة FAC-2026-0118 (Carthage Digital) ↔ تحويل بنكي Attijari #ACOMPTE-CARTHAGE-0118',
      reconMeta: 'الحالة: مطابقة جزئية · ثقة الذكاء الاصطناعي: 79%',
      reconGap: 'الفارق: 2,856.000 د.ت',
      reconExplanation:
        'تفسير الذكاء الاصطناعي: تم تحصيل تسبقة بقيمة 2,500.000 د.ت من أصل 5,356.000 د.ت، ويبقى الرصيد متابعاً حتى الخلاص الكامل.',
      derjaPromptLabel: 'سؤال بالدارجة التونسية',
      derjaPromptText: '"أعطيني الفواتير اللي مازالت ما تخلصتش."',
      derjaAnswerLabel: 'إجابة موثقة بالمصادر',
      derjaAnswerText:
        'إليك الفواتير غير الخالصة المصادق عليها: STEG-2026-4419 (1,488.500 د.ت) وFAC-2026-0118 Carthage Digital (5,356.000 د.ت). [المصدر: سجل الفواتير المصادق عليها]',
    },
    featuresTitle: 'دقة المليم التونسي مع رقابة محاسبية بشرية إلزامية',
    featureItems: [
      'حسابات دقيقة بالمليم (3 أرقام بعد الفاصلة)',
      'الأداء التونسي (19%، 13%، 7%) والطابع الجبائي 1.000 د.ت',
      'صلاحيات متعددة: مدير، محاسب، متعاون، قراءة فقط',
      'تصدير Excel وPDF بناءً على المعطيات المصادق عليها فقط',
    ],
    securityTitle: 'عزل المؤسسات وحماية المعطيات الشخصية (INPDP)',
    securityBody:
      'تحظى كل مؤسسة بعزل صارم للبيانات عبر معرف المؤسسة، وصلاحيات وصول حسب الدور، وسجل تدقيق مؤرخ متوافق مع مبادئ حماية المعطيات الشخصية في تونس.',
    securityBullets: [
      'لا يقدم الذكاء الاصطناعي أي تصريح جبائي تلقائي ولا يصادق على أي دفع.',
      'لا يتم إقرار أي مطابقة جبائية آلية دون مراجعة مهني مختص.',
      'عزل كامل: لا يمكن لأي مستخدم الاطلاع على وثائق مؤسسة أخرى.',
    ],
    pricingEyebrow: '05. العرض التجاري',
    pricingTitle: 'خطط الاشتراك المقترحة بالدينار التونسي',
    billingMonthly: 'دفع شهري',
    billingYearly: 'دفع سنوي (خصم 20%)',
    perMonthUnit: 'د.ت / شهر',
    planCta: 'ابدأ التجربة المجانية',
    plans: [
      {
        name: 'Starter',
        audience: 'للمستقلين والمؤسسات الصغرى في تونس',
        monthly: 49,
        yearly: 39,
        limits: '100 وثيقة/شهر · مستخدم واحد',
        features: [
          'استخراج ذكي للفواتير (HT، الأداء، الطابع 1.000 د.ت)',
          'فحص التكرارات والحقول الناقصة',
          'مصادقة بشرية إلزامية قبل التصدير',
        ],
        highlighted: false,
      },
      {
        name: 'Professional',
        audience: 'لمكاتب المحاسبة والشركات المتوسطة',
        monthly: 149,
        yearly: 119,
        limits: '500 وثيقة/شهر · حتى 5 مستخدمين',
        features: [
          'وكيل مطابقة الفواتير والدفوعات',
          'مساعد RAG متعدد اللغات (فرنسي / عربي / دارجة)',
          'سجل تدقيق كامل وعزل متعدد المؤسسات',
        ],
        highlighted: true,
      },
      {
        name: 'Business',
        audience: 'للإدارات المالية والمكاتب الكبرى',
        monthly: 299,
        yearly: 239,
        limits: '2,500+ وثيقة/شهر · فرق موسعة',
        features: [
          'منظومة الوكلاء الخمسة كاملة + كشف الشذوذات',
          'تقارير شهرية للأداء والسيولة (Excel / PDF)',
          'دعم ذو أولوية وحوكمة صلاحيات متقدمة',
        ],
        highlighted: false,
      },
    ],
    pricingDisclaimer:
      'أسعار إطلاق مقترحة بالدينار التونسي بدون تفعيل دفع إلكتروني حالياً.',
    faqTitle: 'الأسئلة الشائعة',
    faqs: [
      {
        q: 'هل يدعم النظام الفواتير التونسية المختلطة بالفرنسية والعربية؟',
        a: 'نعم، يحلل المحرك ملفات PDF والصور بالفرنسية والعربية والإنجليزية ويستخرج المبالغ بالدينار التونسي بدقة.',
      },
      {
        q: 'هل تعدل الفاتورة المستخرجة الحسابات تلقائياً؟',
        a: 'أبداً، تبقى كل وثيقة بانتظار المصادقة البشرية قبل احتسابها في المؤشرات أو تقارير الأداء.',
      },
      {
        q: 'كيف تضمنون عزل بيانات كل مكتب أو شركة؟',
        a: 'كل مؤسسة معزولة منطقياً بمعرف خاص وقواعد أمان صارمة وسجل تدقيق كامل.',
      },
      {
        q: 'هل يمكن للمساعد إرسال التصاريح الجبائية نيابة عنا؟',
        a: 'لا، المنصة تجهز التقارير وتساعد على المراجعة دون إرسال تصاريح أو اعتماد دفوعات آلياً.',
      },
    ],
    contactTitle: 'اطلب عرضاً توضيحياً لمكتبك',
    contactSubtitle: 'عرض مباشر مخصص لحجم ملفاتك واحتياجات فريقك.',
    contactSuccessPrefix: 'تم تسجيل الطلب لصالح',
    contactSuccessMiddle: 'سيتواصل معكم فريقنا على البريد',
    contactValidationError: 'يرجى إدخال الاسم الكامل وبريد إلكتروني مهني صحيح.',
    contactLabels: {
      fullName: 'الاسم الكامل',
      fullNamePlaceholder: 'مثال: أميرة الطرابلسي',
      email: 'البريد الإلكتروني المهني',
      emailPlaceholder: 'contact@cabinet.tn',
      org: 'مكتب المحاسبة / الشركة',
      orgPlaceholder: 'مثال: مكتب المنزه للمحاسبة',
      notes: 'الحجم الشهري التقديري أو الاحتياجات',
      notesPlaceholder: 'عدد الملفات، الفواتير الشهرية، احتياجات البحث...',
      submit: 'إرسال طلب العرض التوضيحي',
      submitting: 'جاري الإرسال...',
    },
    footerRight: 'مساعدة محاسبية بالذكاء الاصطناعي · المصادقة المهنية إلزامية',
  },
  en: {
    dir: 'ltr',
    nav: {
      agents: 'AI Agents',
      workflow: 'Workflow',
      preview: 'Preview',
      security: 'Security',
      pricing: 'Pricing',
      openWorkspace: 'Open Workspace',
    },
    heroBadge: 'Tunisia Edition · TND Millimes · Human Control',
    langSelectorAria: 'Language selector',
    tagline:
      'Automate your accounting. Understand your documents. Make better decisions.',
    heroHeadline: 'Your Accounting, Powered by AI.',
    heroSubtitle:
      'The intelligent AI accounting assistant built for Tunisian businesses and accounting firms.',
    ctaStart: 'Start Free',
    ctaDemo: 'Request a Demo',
    ctaTestWorkspace: 'Try the TND Accounting Workspace',
    scene: {
      inspectLabel: 'Inspect AI layers in real time',
      layers: {
        all: 'Core',
        ocr: 'Invoice OCR',
        reconcile: 'Matching',
        rag: 'Derja RAG',
      },
      fallbackTitle: 'Multi-Agent Accounting Engine — Tunisia',
      fallbackSubtitle: 'OCR · Bank Matching · Multilingual RAG · Human Validation',
      overlayLeft: 'Multi-Agent Architecture · FR / AR / EN OCR',
      overlayRight: 'TND Precision (0.001 DT)',
    },
    trustedTitle: 'Built for modern Tunisian accounting firms and SME finance teams',
    problemsEyebrow: '01. Industry Diagnosis',
    problemsTitle: 'Replace manual invoice entry with verifiable AI workflows',
    problemCards: [
      {
        index: '01',
        problem: 'Slow manual entry of paper invoices, receipts, and scanned PDFs.',
        solution:
          'Structured extraction of HT, VAT (19%, 13%, 7%), and 1.000 DT stamp duty with confidence scores.',
      },
      {
        index: '02',
        problem: 'Duplicate supplier bills and missed discrepancies during period close.',
        solution:
          'Automated matching across invoices, purchase orders, and TND bank transfers.',
      },
      {
        index: '03',
        problem: 'Hours lost searching for supporting records across scattered folders.',
        solution:
          'Multilingual RAG assistant (French, Arabic, Tunisian Derja) with exact citations from authorized documents.',
      },
    ],
    agentsEyebrow: '02. Modular Architecture',
    agentsTitle: 'Modular 5-Agent Accounting Architecture',
    agentCards: [
      {
        id: 'agent1',
        title: 'Agent 1 — Invoice Processing Agent',
        description:
          'Processes PDF, JPG, and PNG invoices: extracts invoice number, supplier, tax ID, dates, line items, HT, VAT, TTC, detects duplicates, and enforces human validation.',
        wide: true,
      },
      {
        id: 'agent2',
        title: 'Agent 2 — Document Matching Agent',
        description:
          'Matches invoices, purchase orders, delivery notes, and bank payments with confidence scores and clear gap explanations.',
        wide: true,
      },
      {
        id: 'agent3',
        title: 'Agent 3 — Anomaly Detection',
        description:
          'Flags unusual VAT rates, potential duplicates, and missing supporting records without ever classifying items as fraud.',
      },
      {
        id: 'agent4',
        title: 'Agent 4 — Accounting RAG Agent',
        description:
          'Understands French, Arabic, Tunisian Derja, and English. Answers strictly with verifiable citations and never invents figures.',
      },
      {
        id: 'agent5',
        title: 'Agent 5 — Financial Reporting',
        description:
          'Generates monthly VAT, cash-flow summaries, and Excel / PDF exports strictly from validated accounting entries.',
      },
    ],
    howEyebrow: '03. Accounting Pipeline',
    howTitle: 'From scanned invoice to validated ledger in 3 clear steps',
    steps: [
      {
        step: 'Step 01',
        title: 'Secure Upload',
        desc: 'Upload PDF, JPG, or PNG invoices into your isolated organization with format and size validation.',
      },
      {
        step: 'Step 02',
        title: 'OCR & Structured Extraction',
        desc: 'The Invoice Agent extracts TND amounts, detects missing fields, and warns on potential duplicates.',
      },
      {
        step: 'Step 03',
        title: 'Human Validation & Reporting',
        desc: 'Your accountant reviews and approves entries before updating KPIs, RAG search, and Excel/PDF exports.',
      },
    ],
    previewEyebrow: '04. Interactive Walkthrough',
    previewTitle: 'Interactive TND Accounting Workspace Preview',
    previewTabs: {
      ocr: 'Invoice Agent',
      reconciliation: 'Reconciliation',
      derja: 'Derja Assistant',
    },
    previewContent: {
      ocrDocMeta: 'Document: Facture_STEG_Nov2026.pdf · AI Confidence: 95.1%',
      supplierLabel: 'Supplier',
      htLabel: 'Subtotal (HT)',
      vatLabel: 'VAT (19%)',
      timbreLabel: 'Stamp Duty',
      ttcLabel: 'Total (TTC)',
      validationTitle: 'Human validation required before posting',
      validationBody:
        'AI structures every field and checks HT + VAT + Stamp Duty = TTC arithmetic. Your accountant confirms with one click.',
      tryAgentBtn: 'Try Invoice Agent in Workspace',
      reconPair:
        'Invoice FAC-2026-0118 (Carthage Digital) ↔ Attijari Wire #ACOMPTE-CARTHAGE-0118',
      reconMeta: 'Status: Partial Match · AI Confidence: 79%',
      reconGap: 'Variance: 2,856.000 TND',
      reconExplanation:
        'AI Explanation: Deposit of 2,500.000 TND received out of 5,356.000 TND expected. Remaining balance stays tracked as open receivable.',
      derjaPromptLabel: 'Question in Tunisian Derja',
      derjaPromptText: '"Aatini les factures eli mazelt ma tkhalsouch."',
      derjaAnswerLabel: 'Cited Response',
      derjaAnswerText:
        'Here are the validated unpaid invoices in your organization: STEG-2026-4419 (1,488.500 TND, due 2026-12-05) and FAC-2026-0118 Carthage Digital (5,356.000 TND). [Source: Validated Invoice Register]',
    },
    featuresTitle: 'Engineered for Tunisian millime precision and auditability',
    featureItems: [
      'Exact millime math (3 TND decimal places)',
      'Tunisian VAT (19%, 13%, 7%) & 1.000 DT Stamp Duty',
      '4-role RBAC: Admin, Accountant, Collaborator, Read-Only',
      'Excel (.xlsx) & PDF exports built strictly from validated data',
    ],
    securityTitle: 'Tenant isolation, accounting reliability & INPDP safeguards',
    securityBody:
      'Every organization gets strict tenant isolation by organization ID, role-based access control, immutable audit trails, and safeguards aligned with Tunisian personal data protection principles (INPDP).',
    securityBullets: [
      'AI never submits autonomous tax filings and never approves payments.',
      'No automated tax compliance claim without review by a qualified professional.',
      'Strict tenant boundary: no user can view records from another company.',
    ],
    pricingEyebrow: '05. Commercial Plans',
    pricingTitle: 'Proposed Launch Plans in TND',
    billingMonthly: 'Monthly billing',
    billingYearly: 'Annual billing (-20%)',
    perMonthUnit: 'TND / month',
    planCta: 'Start free trial',
    plans: [
      {
        name: 'Starter',
        audience: 'For freelancers and small Tunisian businesses',
        monthly: 49,
        yearly: 39,
        limits: '100 documents/month · 1 user',
        features: [
          'AI invoice extraction (HT, VAT, 1.000 DT Stamp Duty)',
          'Duplicate and missing-field checks',
          'Mandatory human validation before export',
        ],
        highlighted: false,
      },
      {
        name: 'Professional',
        audience: 'For accounting firms and structured SMEs',
        monthly: 149,
        yearly: 119,
        limits: '500 documents/month · Up to 5 users',
        features: [
          'Invoice / Payment Matching Agent',
          'Multilingual RAG Assistant (FR / Arabic / Derja)',
          'Full audit log & multi-tenant isolation',
        ],
        highlighted: true,
      },
      {
        name: 'Business',
        audience: 'For finance departments and larger firms',
        monthly: 299,
        yearly: 239,
        limits: '2,500+ documents/month · Extended teams',
        features: [
          'Full 5-Agent AI Suite + Anomaly Detection',
          'Monthly VAT & Cash-Flow Reports (Excel / PDF)',
          'Priority support & advanced RBAC governance',
        ],
        highlighted: false,
      },
    ],
    pricingDisclaimer:
      'Proposed launch prices in TND. Real payment processing stays disabled until payment gateway configuration.',
    faqTitle: 'Frequently Asked Questions',
    faqs: [
      {
        q: 'Does OCR handle mixed French and Arabic Tunisian invoices?',
        a: 'Yes. The multimodal engine reads native PDFs, scans, and JPG/PNG photos in French, Arabic, and English, structuring HT, VAT (19%, 13%, 7%), stamp duty (1.000 DT), and TTC.',
      },
      {
        q: 'Does an extracted invoice automatically alter our ledger?',
        a: 'Never. Every document waits for human validation. Only invoices explicitly approved by an accountant update KPIs, VAT totals, and exports.',
      },
      {
        q: 'How is data isolated between accounting firms and clients?',
        a: 'Each organization is isolated by organizationId with strict database security rules and timestamped audit logs.',
      },
      {
        q: 'Can the assistant file tax returns on our behalf?',
        a: 'No. The platform prepares summaries and supports review, but never files tax returns or authorizes payments automatically.',
      },
    ],
    contactTitle: 'Request a live firm walkthrough',
    contactSubtitle:
      'Guided walkthrough tailored to your monthly document volume and team structure.',
    contactSuccessPrefix: 'Request saved for',
    contactSuccessMiddle: 'Our team will contact you at',
    contactValidationError: 'Please enter your full name and a valid business email.',
    contactLabels: {
      fullName: 'Full name',
      fullNamePlaceholder: 'e.g. Amira Trabelsi',
      email: 'Business email',
      emailPlaceholder: 'contact@cabinet.tn',
      org: 'Accounting firm / Company',
      orgPlaceholder: 'e.g. Cabinet El Menzah & Associés',
      notes: 'Estimated monthly volume or needs',
      notesPlaceholder: 'Number of clients, monthly invoices, RAG requirements...',
      submit: 'Send demo request',
      submitting: 'Sending...',
    },
    footerRight: 'AI Accounting Assistance · Professional Validation Required',
  },
};

export function readStoredLanguage(): Language {
  try {
    const raw = localStorage.getItem('accounting_ai_lang');
    if (raw === 'fr' || raw === 'ar' || raw === 'en') {
      return raw;
    }
  } catch {
    // ignore storage failures
  }
  return 'fr';
}

export function saveStoredLanguage(lang: Language): void {
  try {
    localStorage.setItem('accounting_ai_lang', lang);
  } catch {
    // ignore storage failures
  }
}
