import { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { ArrowLeft, Building2, LogIn, ShieldCheck } from 'lucide-react';
import { auth, googleProvider } from '../../lib/firebase';
import ThemeToggle from '../ui/ThemeToggle';
import type { Organization } from '../../types/accounting';
import type { ThemeMode } from '../../utils/theme';

interface AuthViewProps {
  user: { uid: string; email: string; displayName: string } | null;
  organizations: Organization[];
  theme: ThemeMode;
  onToggleTheme: () => void;
  onSelectOrganization: (org: Organization) => void;
  onCreateOrganization: (params: {
    orgName: string;
    taxId: string;
    city: string;
    seedDemo: boolean;
  }) => Promise<void>;
  onEnterDemoWorkspace: () => void;
  onBackToLanding: () => void;
}

export default function AuthView({
  user,
  organizations,
  theme,
  onToggleTheme,
  onSelectOrganization,
  onCreateOrganization,
  onEnterDemoWorkspace,
  onBackToLanding,
}: AuthViewProps) {
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [orgName, setOrgName] = useState('');
  const [taxId, setTaxId] = useState('');
  const [city, setCity] = useState('Tunis');
  const [creating, setCreating] = useState(false);

  async function handleGoogleSignIn() {
    setAuthError(null);
    setAuthLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (
        msg.includes('popup-blocked') ||
        msg.includes('network-request-failed') ||
        msg.includes('internal-error')
      ) {
        setAuthError(
          'La fenêtre de connexion Google a été bloquée par votre navigateur (ex. Brave Shields ou bloqueur de pop-ups). Autorisez les pop-ups/cookies tiers pour ce site ou utilisez le Workspace Démo ci-dessous.'
        );
      } else {
        setAuthError(msg || 'Impossible de finaliser la connexion Google.');
      }
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleCreateOrg(e: React.FormEvent) {
    e.preventDefault();
    if (orgName.trim().length < 2) {
      setAuthError('Veuillez saisir le nom du cabinet ou de l’entreprise.');
      return;
    }
    setAuthError(null);
    setCreating(true);
    try {
      await onCreateOrganization({
        orgName: orgName.trim(),
        taxId: taxId.trim(),
        city: city.trim() || 'Tunis',
        seedDemo: false,
      });
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Erreur lors de la création de l’organisation.'
      );
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#060B1A] px-4 py-12">
      <div className="w-full max-w-xl">
        <div className="mb-6 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBackToLanding}
            className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            Retour à l’accueil
          </button>
          <ThemeToggle theme={theme} onToggle={onToggleTheme} />
        </div>

        <div className="glass-surface rounded-2xl p-8">
          <div className="flex items-center justify-between gap-4 border-b border-slate-800 pb-5">
            <div>
              <h1 className="text-2xl font-bold text-white">
                {user ? 'Espace Multi-Tenant' : 'Connexion Sécurisée'}
              </h1>
              <p className="mt-1 text-sm text-slate-400">
                {user
                  ? `Connecté en tant que ${user.email}`
                  : 'Authentification isolée par organisation comptable.'}
              </p>
            </div>
            <ShieldCheck className="h-7 w-7 text-sky-400 shrink-0" />
          </div>

          {authError && (
            <div className="mt-5 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-sm text-rose-300">
              {authError}
            </div>
          )}

          {!user ? (
            <div className="mt-6 space-y-5">
              <button
                type="button"
                disabled={authLoading}
                onClick={handleGoogleSignIn}
                className="flex w-full items-center justify-center gap-3 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-5 py-3.5 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
              >
                <LogIn className="h-4 w-4" />
                {authLoading ? 'Connexion Google en cours...' : 'Continuer avec Google'}
              </button>

              <div className="relative flex items-center py-2">
                <div className="grow border-t border-slate-800" />
                <span className="mx-3 text-xs text-slate-500">ou</span>
                <div className="grow border-t border-slate-800" />
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-5">
                <p className="text-sm font-semibold text-white">
                  Ouvrir un espace vierge (session locale)
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">
                  Accédez à votre tableau de bord vierge (0,000 TND), importez vos propres factures et testez les agents IA sans données pré-remplies.
                </p>
                <button
                  type="button"
                  onClick={onEnterDemoWorkspace}
                  className="mt-4 w-full rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm font-medium text-sky-300 hover:bg-slate-800 transition"
                >
                  Ouvrir l’espace vierge (Session locale)
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-6 space-y-6">
              {organizations.length > 0 && (
                <div>
                  <h2 className="text-sm font-semibold text-slate-200">
                    Vos organisations
                  </h2>
                  <div className="mt-3 space-y-2.5">
                    {organizations.map((org) => (
                      <button
                        key={org.id}
                        type="button"
                        onClick={() => onSelectOrganization(org)}
                        className="flex w-full items-center justify-between rounded-xl border border-slate-800 bg-slate-900/60 px-4 py-3 text-left hover:border-blue-500/50 transition"
                      >
                        <div>
                          <p className="text-sm font-semibold text-white">{org.name}</p>
                          <p className="text-xs text-slate-400">
                            {org.city} · {org.taxId || 'Matricule à compléter'} · Plan {org.plan}
                          </p>
                        </div>
                        <span className="text-xs font-medium text-sky-400">Ouvrir</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <form onSubmit={handleCreateOrg} className="space-y-4 border-t border-slate-800 pt-6">
                <div className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-sky-400" />
                  <h2 className="text-sm font-semibold text-white">
                    Créer un nouveau cabinet ou entreprise
                  </h2>
                </div>

                <div>
                  <label htmlFor="org-name" className="block text-xs text-slate-400">
                    Raison sociale
                  </label>
                  <input
                    id="org-name"
                    required
                    value={orgName}
                    onChange={(e) => setOrgName(e.target.value)}
                    placeholder="Ex: Mon Cabinet Comptable"
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900/70 px-4 py-2.5 text-sm text-white"
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="org-taxid" className="block text-xs text-slate-400">
                      Matricule Fiscal (optionnel)
                    </label>
                    <input
                      id="org-taxid"
                      value={taxId}
                      onChange={(e) => setTaxId(e.target.value)}
                      placeholder="0000000/A/M/000"
                      className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900/70 px-4 py-2.5 text-sm font-mono-tabular text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="org-city" className="block text-xs text-slate-400">
                      Ville
                    </label>
                    <input
                      id="org-city"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="Tunis"
                      className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900/70 px-4 py-2.5 text-sm text-white"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={creating}
                  className="w-full rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 py-3 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
                >
                  {creating ? 'Création et isolation...' : 'Créer mon espace comptable'}
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
