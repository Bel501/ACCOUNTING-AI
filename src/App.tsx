import { Component, type ErrorInfo, type ReactNode, useEffect, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import LandingPage from './components/landing/LandingPage';
import AuthView from './components/auth/AuthView';
import AccountingWorkspace, {
  type WorkspaceState,
} from './components/workspace/AccountingWorkspace';
import { auth } from './lib/firebase';
import { createEmptyWorkspaceState } from './lib/demoSeed';
import {
  createOrganizationWithDemoSeed,
  ensureUserProfile,
  listUserOrganizations,
  loadOrganizationWorkspace,
} from './lib/firestoreRepo';
import type {
  Organization,
  OrgRole,
  PlanId,
  WorkspaceModule,
} from './types/accounting';
import { PLAN_CATALOG } from './utils/paymentMethods';
import {
  applyTheme,
  readStoredTheme,
  toggleThemeMode,
  type ThemeMode,
} from './utils/theme';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Une erreur inattendue est survenue.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('AppErrorBoundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#060B1A] p-6 text-slate-100">
          <div className="glass-surface max-w-lg rounded-2xl p-8 text-center">
            <h1 className="text-xl font-bold text-white">
              Interruption de sécurité ou de chargement
            </h1>
            <p className="mt-3 text-sm text-slate-300">
              L’espace comptable a rencontré une erreur lors de l’accès aux données.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-500"
            >
              Recharger l’application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

type ActiveView = 'landing' | 'auth' | 'workspace';

function AppShell() {
  const [view, setView] = useState<ActiveView>(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') return 'workspace';
    if (params.get('view') === 'auth') return 'auth';
    return 'landing';
  });

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<{
    uid: string;
    email: string;
    displayName: string;
  } | null>(null);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [workspaceState, setWorkspaceState] = useState<WorkspaceState | null>(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      return createEmptyWorkspaceState(
        'local-workspace',
        'local-user',
        'admin@entreprise.tn',
        'Mon Espace Comptable',
        'Administrateur'
      );
    }
    return null;
  });
  const [isDemoMode, setIsDemoMode] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('autostart') === '1';
  });
  const [loadingOrg, setLoadingOrg] = useState(false);
  const [theme, setTheme] = useState<ThemeMode>(() => readStoredTheme());
  const [pendingPlan, setPendingPlan] = useState<{
    plan: PlanId;
    billingCycle: 'monthly' | 'yearly';
  } | null>(null);
  const [workspaceInitialModule, setWorkspaceInitialModule] =
    useState<WorkspaceModule>('dashboard');

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  function handleToggleTheme() {
    setTheme((prev) => toggleThemeMode(prev));
  }

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setUser(null);
        setOrganizations([]);
        setAuthReady(true);
        return;
      }

      const nextUser = {
        uid: fbUser.uid,
        email: fbUser.email || 'utilisateur@cabinet.tn',
        displayName: fbUser.displayName || fbUser.email?.split('@')[0] || 'Utilisateur',
      };
      setUser(nextUser);

      try {
        await ensureUserProfile(nextUser.uid, nextUser.email, nextUser.displayName);
        const orgs = await listUserOrganizations(nextUser.uid);
        setOrganizations(orgs);
      } catch (err) {
        console.error('Error initializing user workspace metadata:', err);
      } finally {
        setAuthReady(true);
      }
    });

    return () => unsubscribe();
  }, []);

  function openDemoWorkspace(overridePlan?: {
    plan: PlanId;
    billingCycle: 'monthly' | 'yearly';
    module?: WorkspaceModule;
  }) {
    const emptyState = createEmptyWorkspaceState(
      'local-workspace',
      'local-user',
      'admin@entreprise.tn',
      'Mon Espace Comptable',
      'Administrateur'
    );
    if (overridePlan) {
      const spec = PLAN_CATALOG[overridePlan.plan];
      emptyState.organization = {
        ...emptyState.organization,
        plan: overridePlan.plan,
        billingCycle: overridePlan.billingCycle,
        monthlyDocLimit: spec.monthlyDocLimit,
        maxUsers: spec.maxUsers,
      };
      setWorkspaceInitialModule(overridePlan.module ?? 'settings');
    } else {
      setWorkspaceInitialModule('dashboard');
    }
    setIsDemoMode(true);
    setWorkspaceState(emptyState);
    setView('workspace');
  }

  async function handleSelectOrganization(org: Organization) {
    setLoadingOrg(true);
    try {
      const data = await loadOrganizationWorkspace(org.id);
      const nextOrg = pendingPlan
        ? {
            ...org,
            plan: pendingPlan.plan,
            billingCycle: pendingPlan.billingCycle,
            monthlyDocLimit: PLAN_CATALOG[pendingPlan.plan].monthlyDocLimit,
            maxUsers: PLAN_CATALOG[pendingPlan.plan].maxUsers,
          }
        : org;
      setWorkspaceInitialModule(pendingPlan ? 'settings' : 'dashboard');
      setPendingPlan(null);
      setIsDemoMode(false);
      setWorkspaceState({
        organization: nextOrg,
        ...data,
      });
      setView('workspace');
    } finally {
      setLoadingOrg(false);
    }
  }

  async function handleCreateOrganization(params: {
    orgName: string;
    taxId: string;
    city: string;
    seedDemo: boolean;
  }) {
    if (!user) return;
    const org = await createOrganizationWithDemoSeed({
      ownerUid: user.uid,
      ownerEmail: user.email,
      ownerName: user.displayName,
      orgName: params.orgName,
      taxId: params.taxId,
      city: params.city,
      seedDemo: params.seedDemo,
    });
    setOrganizations((prev) => [org, ...prev]);
    await handleSelectOrganization(org);
  }

  async function handleSignOut() {
    await signOut(auth);
    setWorkspaceState(null);
    setIsDemoMode(false);
    setView('landing');
  }

  if (loadingOrg || (!authReady && view === 'auth')) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#060B1A] text-slate-300">
        <p className="text-sm">Chargement de l’espace comptable isolé...</p>
      </div>
    );
  }

  if (view === 'workspace' && workspaceState) {
    const activeMember = workspaceState.members.find(
      (m) => m.uid === (isDemoMode ? 'local-user' : user?.uid)
    );
    const currentRole: OrgRole = activeMember?.role || 'cabinet_admin';
    const activeUser = isDemoMode
      ? {
          uid: 'local-user',
          email: 'admin@entreprise.tn',
          displayName: 'Administrateur',
        }
      : user || {
          uid: 'local-user',
          email: 'admin@entreprise.tn',
          displayName: 'Utilisateur',
        };

    return (
      <AccountingWorkspace
        key={`${workspaceState.organization.id}-${workspaceInitialModule}`}
        initialState={workspaceState}
        initialModule={workspaceInitialModule}
        currentUser={activeUser}
        currentRole={currentRole}
        isDemoMode={isDemoMode}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onExitToLanding={() => setView('landing')}
        onSwitchOrg={!isDemoMode && user ? () => setView('auth') : undefined}
        onSignOut={!isDemoMode && user ? () => void handleSignOut() : undefined}
      />
    );
  }

  if (view === 'auth') {
    return (
      <AuthView
        user={user}
        organizations={organizations}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onSelectOrganization={(org) => void handleSelectOrganization(org)}
        onCreateOrganization={handleCreateOrganization}
        onEnterDemoWorkspace={() =>
          openDemoWorkspace(
            pendingPlan ? { ...pendingPlan, module: 'settings' } : undefined
          )
        }
        onBackToLanding={() => setView('landing')}
      />
    );
  }

  return (
    <LandingPage
      isSignedIn={Boolean(user)}
      theme={theme}
      onToggleTheme={handleToggleTheme}
      onEnterAuth={() => setView('auth')}
      onEnterDemoWorkspace={() => openDemoWorkspace()}
      onSelectPlan={(plan, billingCycle) => {
        setPendingPlan({ plan, billingCycle });
        if (user && organizations.length === 1) {
          void handleSelectOrganization(organizations[0]);
        } else {
          setView('auth');
        }
      }}
    />
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <AppShell />
    </AppErrorBoundary>
  );
}
