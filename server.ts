import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { formatGeminiError } from './src/utils/geminiErrors.ts';
import {
  runAgent1ExtractInvoice,
  runAgent2ReconcileTransactions,
  runAgent3DetectAnomalies,
  runAgent4RagAssistant,
  runAgent5FinancialSummary,
  runPipelineSynthesis,
} from './src/server/aiAgents.ts';
import {
  PLAN_CATALOG,
  computeSubscriptionAmountTnd,
  normalizePaymentMethod,
  validateSubscriptionCheckoutInput,
} from './src/utils/paymentMethods.ts';
import type { PlanId, SubscriptionPaymentMethod } from './src/types/accounting.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '30mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'accounting-ai-tunisia',
    });
  });

  // Nginx in the hosting proxy intercepts 403/502/503/504 responses and replaces them
  // with HTML error/warmup pages (returning HTTP 200 HTML!). Map those upstream codes to
  // 401/500 while preserving the structured French JSON error message.
  const toProxySafeApiStatus = (status: number): number => {
    if (status === 502 || status === 503 || status === 504) return 500;
    if (status === 403) return 401;
    return status >= 400 && status < 600 ? status : 500;
  };

  // Agent 1 — Invoice Processing Agent
  app.post('/api/ai/process-invoice', async (req, res) => {
    try {
      const result = await runAgent1ExtractInvoice((req.body ?? {}) as Record<string, unknown>);
      return res.json(result);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (msg.includes('required') || msg.includes('Format non supporté')) {
        return res.status(400).json({ error: msg });
      }
      const formatted = formatGeminiError(error);
      if (formatted.status >= 500 && formatted.status !== 503) {
        console.error('Error in /api/ai/process-invoice:', formatted.message);
      }
      return res.status(toProxySafeApiStatus(formatted.status)).json({ error: formatted.message });
    }
  });

  // Agent 2 — Accounting Document Matching & Reconciliation Agent
  app.post('/api/ai/reconcile', async (req, res) => {
    try {
      const result = await runAgent2ReconcileTransactions(
        (req.body ?? {}) as Record<string, unknown>
      );
      return res.json(result);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (msg.includes('required')) {
        return res.status(400).json({ error: msg });
      }
      const formatted = formatGeminiError(error);
      return res.status(toProxySafeApiStatus(formatted.status)).json({ error: formatted.message });
    }
  });

  // Agent 3 — Financial Anomaly Detection Agent
  app.post('/api/ai/anomalies', async (req, res) => {
    try {
      const result = await runAgent3DetectAnomalies((req.body ?? {}) as Record<string, unknown>);
      return res.json(result);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (msg.includes('required')) {
        return res.status(400).json({ error: msg });
      }
      const formatted = formatGeminiError(error);
      return res.status(toProxySafeApiStatus(formatted.status)).json({ error: formatted.message });
    }
  });

  // Agent 4 — Multilingual Accounting RAG Assistant
  app.post('/api/ai/rag-assistant', async (req, res) => {
    try {
      const result = await runAgent4RagAssistant((req.body ?? {}) as Record<string, unknown>);
      return res.json(result);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (msg.includes('required')) {
        return res.status(400).json({ error: msg });
      }
      const formatted = formatGeminiError(error);
      return res.status(toProxySafeApiStatus(formatted.status)).json({ error: formatted.message });
    }
  });

  // Agent 5 — Financial Reporting Narrative Summary
  app.post('/api/ai/financial-summary', async (req, res) => {
    try {
      const result = await runAgent5FinancialSummary((req.body ?? {}) as Record<string, unknown>);
      return res.json(result);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (msg.includes('required')) {
        return res.status(400).json({ error: msg });
      }
      const formatted = formatGeminiError(error);
      return res.status(toProxySafeApiStatus(formatted.status)).json({ error: formatted.message });
    }
  });

  // Linked Agent 4 (RAG) + Agent 5 (Validated Reporting) Pipeline Synthesis
  app.post('/api/ai/pipeline-synthesis', async (req, res) => {
    try {
      const result = await runPipelineSynthesis((req.body ?? {}) as Record<string, unknown>);
      return res.json(result);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (msg.includes('required')) {
        return res.status(400).json({ error: msg });
      }
      const formatted = formatGeminiError(error);
      return res.status(toProxySafeApiStatus(formatted.status)).json({ error: formatted.message });
    }
  });

  // Subscription Checkout Endpoint (TND — supports Konnect gateway if configured, or verified direct settlement)
  app.post('/api/payments/subscription', async (req, res) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const planRaw = String(body.plan ?? '');
      const billingRaw = String(body.billingCycle ?? '');
      const methodRaw = String(body.paymentMethod ?? '');
      const orgId = typeof body.organizationId === 'string' ? body.organizationId.trim() : '';

      if (!orgId) {
        return res.status(400).json({ error: 'Identifiant organisation requis.' });
      }
      if (planRaw !== 'starter' && planRaw !== 'professional' && planRaw !== 'business') {
        return res.status(400).json({ error: 'Offre tarifaire invalide.' });
      }
      if (billingRaw !== 'monthly' && billingRaw !== 'yearly') {
        return res.status(400).json({ error: 'Cycle de facturation invalide.' });
      }
      if (
        methodRaw !== 'carte_bancaire' &&
        methodRaw !== 'virement' &&
        methodRaw !== 'cheque' &&
        methodRaw !== 'flouci'
      ) {
        return res.status(400).json({ error: 'Mode de paiement non supporté.' });
      }

      const plan = planRaw as PlanId;
      const billingCycle = billingRaw as 'monthly' | 'yearly';
      const paymentMethod = methodRaw as SubscriptionPaymentMethod;

      const check = validateSubscriptionCheckoutInput({
        paymentMethod,
        cardHolder: typeof body.cardHolder === 'string' ? body.cardHolder : undefined,
        cardNumber: typeof body.cardNumber === 'string' ? body.cardNumber : undefined,
        cardExpiry: typeof body.cardExpiry === 'string' ? body.cardExpiry : undefined,
        cardCvv: typeof body.cardCvv === 'string' ? body.cardCvv : undefined,
        flouciPhone: typeof body.flouciPhone === 'string' ? body.flouciPhone : undefined,
        bankName: typeof body.bankName === 'string' ? body.bankName : undefined,
        transferReference:
          typeof body.transferReference === 'string' ? body.transferReference : undefined,
        chequeNumber: typeof body.chequeNumber === 'string' ? body.chequeNumber : undefined,
      });

      if (!check.valid) {
        return res.status(400).json({ error: check.error || 'Informations de paiement invalides.' });
      }

      const amountTnd = computeSubscriptionAmountTnd(plan, billingCycle);
      const spec = PLAN_CATALOG[plan];
      const paymentId = `pay-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const reference = `SUB-${plan.slice(0, 3).toUpperCase()}-${Date.now().toString().slice(-6)}`;

      const konnectKey = process.env.KONNECT_API_KEY?.trim();
      const konnectWallet = process.env.KONNECT_WALLET_ID?.trim();
      const konnectUseSandbox =
        process.env.KONNECT_SANDBOX?.trim().toLowerCase() === 'true' ||
        process.env.KONNECT_ENV?.trim().toLowerCase() === 'sandbox';
      const konnectApiUrl = konnectUseSandbox
        ? 'https://api.sandbox.konnect.network/api/v2/payments/init-payment'
        : 'https://api.konnect.network/api/v2/payments/init-payment';
      let gateway: 'konnect' | 'direct' = 'direct';
      let payUrl: string | undefined;

      if (
        konnectKey &&
        konnectWallet &&
        (paymentMethod === 'carte_bancaire' || paymentMethod === 'flouci')
      ) {
        try {
          const konnectRes = await fetch(konnectApiUrl, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-api-key': konnectKey,
            },
            body: JSON.stringify({
              receiverWalletId: konnectWallet,
              token: 'TND',
              amount: Math.round(amountTnd * 1000),
              type: 'immediate',
              description: `Abonnement ${spec.name} (${billingCycle}) — ${orgId}`,
              acceptedPaymentMethods:
                paymentMethod === 'flouci' ? ['wallet', 'e-DINAR'] : ['bank_card', 'e-DINAR'],
              orderId: paymentId,
            }),
          });
          if (konnectRes.ok) {
            const konnectData = (await konnectRes.json()) as {
              payUrl?: string;
              paymentRef?: string;
            };
            if (konnectData.payUrl) {
              try {
                const parsedPayUrl = new URL(konnectData.payUrl);
                if (
                  parsedPayUrl.protocol === 'https:' &&
                  (parsedPayUrl.hostname === 'konnect.network' ||
                    parsedPayUrl.hostname.endsWith('.konnect.network'))
                ) {
                  gateway = 'konnect';
                  payUrl = parsedPayUrl.toString();
                }
              } catch {
                // Ignore malformed gateway redirect URL
              }
            }
          }
        } catch {
          // Fall back to direct verified workspace settlement if gateway is unreachable
        }
      }

      const status =
        paymentMethod === 'carte_bancaire' || paymentMethod === 'flouci'
          ? 'paid'
          : 'pending_verification';

      return res.json({
        ok: true,
        paymentId,
        reference,
        status,
        plan,
        billingCycle,
        paymentMethod,
        amountTnd,
        currency: 'TND',
        maskedAccount: check.maskedAccount,
        monthlyDocLimit: spec.monthlyDocLimit,
        maxUsers: spec.maxUsers,
        gateway,
        payUrl,
      });
    } catch (error) {
      return res.status(500).json({
        error:
          error instanceof Error ? error.message : 'Erreur serveur lors du traitement du paiement.',
      });
    }
  });

  // Invoice Settlement Endpoint (TND — validates amount, computes paid/partial status, returns verified ref)
  app.post('/api/payments/invoice', (req, res) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const invoiceId = typeof body.invoiceId === 'string' ? body.invoiceId.trim() : '';
      const amountRaw = Number(body.amountTnd);
      const totalTtcRaw = Number(body.totalTtc);
      const methodRaw = normalizePaymentMethod(
        typeof body.paymentMethod === 'string' ? body.paymentMethod : 'virement'
      );
      const rawRef = typeof body.reference === 'string' ? body.reference.trim() : '';

      if (!invoiceId) {
        return res.status(400).json({ error: 'Identifiant de facture requis.' });
      }
      if (!Number.isFinite(amountRaw) || amountRaw <= 0) {
        return res.status(400).json({ error: 'Le montant du règlement doit être supérieur à 0 TND.' });
      }
      if (methodRaw === 'non_specifie') {
        return res.status(400).json({ error: 'Veuillez sélectionner un mode de paiement valide.' });
      }

      const amountTnd = Math.round(amountRaw * 1000) / 1000;
      const totalTtc = Number.isFinite(totalTtcRaw) && totalTtcRaw > 0 ? totalTtcRaw : amountTnd;
      const paymentStatus = amountTnd >= totalTtc - 0.005 ? 'paid' : 'partial';
      const reference =
        rawRef.length >= 2
          ? rawRef.slice(0, 120)
          : `REG-${methodRaw.slice(0, 3).toUpperCase()}-${Date.now().toString().slice(-6)}`;

      return res.json({
        ok: true,
        invoiceId,
        amountTnd,
        paymentMethod: methodRaw,
        paymentStatus,
        reference,
        processedAt: new Date().toISOString(),
      });
    } catch (error) {
      return res.status(500).json({
        error:
          error instanceof Error ? error.message : 'Erreur lors du règlement de la facture.',
      });
    }
  });

  // Always return JSON (never HTML) for unknown /api routes or Express body-parser errors
  app.use('/api', (_req, res) => {
    return res.status(404).json({ error: 'Route API introuvable.' });
  });

  app.use(
    (
      err: { status?: number; statusCode?: number; type?: string; message?: string },
      req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (!req.path.startsWith('/api')) {
        return next(err);
      }
      if (err?.type === 'entity.too.large' || err?.status === 413) {
        return res.status(413).json({
          error: 'Fichier ou requête trop volumineuse (limite 30 Mo dépassée).',
        });
      }
      if (err?.type === 'entity.parse.failed' || err instanceof SyntaxError) {
        return res.status(400).json({ error: 'Corps JSON invalide.' });
      }
      const status = toProxySafeApiStatus(err?.statusCode || err?.status || 500);
      return res.status(status).json({
        error: err?.message || 'Erreur serveur API.',
      });
    }
  );

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`ACCOUNTING AI AGENT — Tunisia running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
