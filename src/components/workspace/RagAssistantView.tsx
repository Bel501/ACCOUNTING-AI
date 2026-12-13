import { useState } from 'react';
import { BookOpen, Loader2, Send } from 'lucide-react';
import { askRagAssistant } from '../../lib/aiClient';
import type {
  AccountingDocument,
  Anomaly,
  Invoice,
  Language,
  Party,
  ReconciliationResult,
  Transaction,
} from '../../types/accounting';

interface RagAssistantViewProps {
  orgName: string;
  invoices: Invoice[];
  documents: AccountingDocument[];
  suppliers: Party[];
  customers: Party[];
  transactions: Transaction[];
  reconciliations?: ReconciliationResult[];
  anomalies?: Anomaly[];
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  citations?: Array<{ sourceLabel: string; reference: string; excerpt: string }>;
}

const SAMPLE_PROMPTS = [
  'Aatini les factures eli mazelt ma tkhalsouch.',
  'Quel est le montant total de TVA sur les factures validées ?',
  'Quels fournisseurs ont des factures impayées ?',
  'Compare les achats et les ventes sur Novembre et Décembre.',
];

export default function RagAssistantView({
  orgName,
  invoices,
  documents,
  suppliers,
  customers,
  transactions,
  reconciliations = [],
  anomalies = [],
}: RagAssistantViewProps) {
  const [language, setLanguage] = useState<Language>('fr');
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: `Bonjour ! Je suis votre assistant RAG comptable pour ${orgName}. Posez vos questions en français, arabe, derja tunisienne ou anglais. Mes réponses s’appuient exclusivement sur vos documents autorisés.`,
    },
  ]);

  async function sendQuestion(q: string) {
    const trimmed = q.trim();
    if (!trimmed || loading) return;
    setError(null);

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const res = await askRagAssistant({
        question: trimmed,
        language,
        organizationContext: {
          organizationName: orgName,
          invoices,
          documents: documents.map(({ previewDataUrl: _p, ...rest }) => rest),
          suppliers,
          customers,
          transactions,
          reconciliations: reconciliations.slice(0, 20),
          anomalies: anomalies.slice(0, 20),
        },
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: res.answer,
          citations: res.citations,
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur Assistant RAG');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">
            Assistant Comptable Multilingue (RAG)
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Français · Arabe · Derja Tunisienne · Anglais — Réponses sourcées isolées à {orgName}.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-900 p-1">
          {(['fr', 'ar', 'en'] as Language[]).map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => setLanguage(code)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium uppercase ${
                language === code ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {code}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {SAMPLE_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            onClick={() => void sendQuestion(prompt)}
            className="rounded-xl border border-slate-800 bg-slate-900/70 px-3.5 py-2 text-xs text-slate-300 hover:border-blue-500/40 hover:text-white transition"
          >
            {prompt}
          </button>
        ))}
      </div>

      <div className="glass-surface flex h-[480px] flex-col justify-between rounded-2xl p-6">
        <div className="space-y-4 overflow-y-auto pr-2">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`rounded-2xl p-4 text-sm ${
                msg.role === 'user'
                  ? 'ml-auto max-w-2xl bg-blue-600/20 border border-blue-500/30 text-white'
                  : 'mr-auto max-w-3xl bg-slate-900/80 border border-slate-800 text-slate-200'
              }`}
            >
              <p className="whitespace-pre-wrap leading-relaxed">{msg.text}</p>
              {msg.citations && msg.citations.length > 0 && (
                <div className="mt-3 space-y-1.5 border-t border-slate-800 pt-3 text-xs text-slate-400">
                  {msg.citations.map((cit, idx) => (
                    <div key={idx} className="flex items-start gap-2">
                      <BookOpen className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-400" />
                      <span>
                        <strong className="text-sky-300">{cit.sourceLabel}</strong> ({cit.reference}) — {cit.excerpt}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
          {loading && (
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <Loader2 className="h-4 w-4 animate-spin text-sky-400" />
              Recherche dans vos documents comptables...
            </div>
          )}
        </div>

        {error && (
          <p className="my-2 text-xs text-rose-300">{error}</p>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendQuestion(input);
          }}
          className="mt-4 flex gap-3 border-t border-slate-800 pt-4"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ex: Aatini les factures eli mazelt ma tkhalsouch..."
            className="flex-1 rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-sm text-white"
          />
          <button
            type="submit"
            disabled={loading}
            aria-label="Envoyer la question"
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-5 py-3 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            Envoyer
          </button>
        </form>
      </div>
    </div>
  );
}
