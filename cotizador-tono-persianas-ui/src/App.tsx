import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import {
  countPendingPdfs,
  deleteLocalDraft,
  deleteLocalDraftByServerId,
  getCachedBundle,
  listLocalDrafts,
  saveLocalDraft,
} from "@/db/database";
import { createEmptyDraft, hasUserChanges } from "@/domain/folioUtils";
import {
  appendQuickQuoteToDraft,
  classifyQuoteDestination,
  createDraftFromQuickQuote,
  type QuickQuoteTransferPayload,
} from "@/domain/quickQuoteTransfer";
import { LoginScreen } from "@/features/auth/LoginScreen";
import { DashboardPage } from "@/features/dashboard/DashboardPage";
import { DocsPage } from "@/features/docs/DocsPage";
import { InventoryPage } from "@/features/inventory/InventoryPage";
import { ProfilePage } from "@/features/profile/ProfilePage";
import { QuickQuoteConvertModal } from "@/features/quick-quote/QuickQuoteConvertModal";
import { QuickQuotePage } from "@/features/quick-quote/QuickQuotePage";
import { QuoterWorkspace } from "@/features/quoter/QuoterWorkspace";
import { QuotesListPage } from "@/features/quotes/QuotesListPage";
import { SettingsPage } from "@/features/settings/SettingsPage";
import { VaultPage } from "@/features/vault/VaultPage";
import { useAppHistory } from "@/hooks/useAppHistory";
import { apiClient } from "@/services/apiClient";
import { flushPendingPdfUploads, refreshCatalogBundle } from "@/services/syncService";
import type {
  QuoteDraftRecord,
  ServerQuoteRecord,
  SyncBundle,
  UserProfile,
  YearlyStats,
} from "@/types/domain";

function AuthenticatedApp() {
  const { user, loading, logout } = useAuth();
  const { activeTab, navigate, goBack } = useAppHistory();
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
  const [bundle, setBundle] = useState<SyncBundle | null>(null);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [yearlyStats, setYearlyStats] = useState<YearlyStats | null>(null);
  const [serverQuotes, setServerQuotes] = useState<ServerQuoteRecord[]>([]);
  const [localDrafts, setLocalDrafts] = useState<QuoteDraftRecord[]>([]);
  const [pendingPdfs, setPendingPdfs] = useState(0);
  const [syncing, setSyncing] = useState(false);

  const [activeDraft, setActiveDraft] = useState<QuoteDraftRecord>(() => createEmptyDraft(null));
  const [quoterStep, setQuoterStep] = useState<1 | 2 | 3 | 4>(1);
  const [pendingQuickTransfer, setPendingQuickTransfer] = useState<QuickQuoteTransferPayload | null>(null);

  const refreshQuotesAndCounts = useCallback(async () => {
    const [pdfs, drafts] = await Promise.all([countPendingPdfs(), listLocalDrafts()]);
    setPendingPdfs(pdfs);
    setLocalDrafts(drafts);
    if (navigator.onLine) {
      try {
        const [stats, quotes, usersList] = await Promise.all([
          apiClient.getYearlyStats(),
          apiClient.listQuotes(),
          apiClient.listUsers().catch(() => [] as UserProfile[]),
        ]);
        setYearlyStats(stats);
        setServerQuotes(quotes);
        if (usersList.length > 0) setUsers(usersList);
      } catch {
        // Modo sin conexión o servidor temporalmente no disponible
      }
    }
  }, []);

  const syncAll = useCallback(async () => {
    if (!user) return;
    setSyncing(true);
    try {
      const cached = await getCachedBundle();
      if (cached) setBundle(cached);
      if (navigator.onLine) {
        const fresh = await refreshCatalogBundle();
        if (fresh) {
          setBundle(fresh);
          setActiveDraft((prev) =>
            hasUserChanges(prev, fresh) ? prev : createEmptyDraft(fresh, user),
          );
        }
        await flushPendingPdfUploads();
      }
      await refreshQuotesAndCounts();
    } finally {
      setSyncing(false);
    }
  }, [user, refreshQuotesAndCounts]);

  useEffect(() => {
    void syncAll();
  }, [syncAll]);

  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      void syncAll();
    };
    const onOffline = () => setIsOnline(false);
    const onFocus = () => {
      if (navigator.onLine) void syncAll();
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    window.addEventListener("focus", onFocus);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("focus", onFocus);
    };
  }, [syncAll]);

  if (loading) {
    return (
      <div className="min-h-dvh flex items-center justify-center text-sm text-stone-500">
        Cargando Toño Persianas...
      </div>
    );
  }

  if (!user) {
    return <LoginScreen />;
  }

  function handleOpenQuote(draft: QuoteDraftRecord, targetStep: 1 | 2 | 3 | 4) {
    setActiveDraft(draft);
    setQuoterStep(targetStep);
    navigate("cotizador");
  }

  function handleNewFormalQuote() {
    if (!hasUserChanges(activeDraft, bundle)) {
      setActiveDraft(createEmptyDraft(bundle, user));
      setQuoterStep(1);
    }
    navigate("cotizador");
  }

  async function handleDeleteDraftGlobal(target: QuoteDraftRecord) {
    if (target.serverId) {
      await apiClient.deleteQuote(target.serverId);
      await deleteLocalDraftByServerId(target.serverId);
    }
    await deleteLocalDraft(target.localId);
    if (
      activeDraft.localId === target.localId ||
      (target.serverId && activeDraft.serverId === target.serverId)
    ) {
      setActiveDraft(createEmptyDraft(bundle, user));
      setQuoterStep(1);
    }
    await refreshQuotesAndCounts();
  }

  async function handleReassignOwnerGlobal(quoteId: string, newOwnerId: string) {
    const updated = await apiClient.reassignQuoteOwner(quoteId, newOwnerId);
    if (activeDraft.serverId === quoteId) {
      setActiveDraft((prev) => ({
        ...prev,
        ownerUserId: updated.owner_user_id,
        ownerName: updated.owner_name,
      }));
    }
    await refreshQuotesAndCounts();
  }

  async function handleCancelQuoteGlobal(quoteId: string) {
    const updated = await apiClient.transitionQuote(quoteId, "CANCELADA");
    if (activeDraft.serverId === quoteId) {
      setActiveDraft((prev) => ({
        ...prev,
        status: updated.status,
        cancelledFromStatus: updated.cancelled_from_status,
      }));
    }
    await refreshQuotesAndCounts();
  }

  async function handleRestoreQuoteGlobal(quoteId: string) {
    const updated = await apiClient.restoreCancelledQuote(quoteId);
    if (activeDraft.serverId === quoteId) {
      setActiveDraft((prev) => ({
        ...prev,
        status: updated.status,
        cancelledFromStatus: null,
      }));
    }
    await refreshQuotesAndCounts();
  }

  function handleConvertQuickQuote(payload: QuickQuoteTransferPayload) {
    const dest = classifyQuoteDestination(activeDraft, bundle, user);
    if (dest === "CLEAN_NEW") {
      setActiveDraft(createDraftFromQuickQuote(payload, bundle, user));
      setQuoterStep(1);
      navigate("cotizador");
      return;
    }
    setPendingQuickTransfer(payload);
  }

  function handleAppendQuickTransfer() {
    if (!pendingQuickTransfer) return;
    setActiveDraft((prev) => appendQuickQuoteToDraft(prev, pendingQuickTransfer, bundle));
    setPendingQuickTransfer(null);
    setQuoterStep(1);
    navigate("cotizador");
  }

  async function handleCreateNewFromQuickTransfer() {
    if (!pendingQuickTransfer) return;
    const dest = classifyQuoteDestination(activeDraft, bundle, user);
    if (dest === "DRAFT_DIRTY") {
      await saveLocalDraft(activeDraft);
      await refreshQuotesAndCounts();
    }
    setActiveDraft(createDraftFromQuickQuote(pendingQuickTransfer, bundle, user));
    setPendingQuickTransfer(null);
    setQuoterStep(1);
    navigate("cotizador");
  }

  const pendingDestination = pendingQuickTransfer
    ? classifyQuoteDestination(activeDraft, bundle, user)
    : null;

  return (
    <AppShell
      activeTab={activeTab}
      onTabChange={navigate}
      onBack={goBack}
      onLogout={logout}
      user={user}
      isOnline={isOnline}
      pendingPdfsCount={pendingPdfs}
      syncing={syncing}
      onSyncNow={() => void syncAll()}
    >
      {activeTab === "inicio" && (
        <DashboardPage
          bundle={bundle}
          user={user}
          yearlyStats={yearlyStats}
          serverQuotes={serverQuotes}
          localDrafts={localDrafts}
          pendingPdfsCount={pendingPdfs}
          isOnline={isOnline}
          onNavigate={navigate}
          onNewFormalQuote={handleNewFormalQuote}
          onOpenQuote={handleOpenQuote}
          onDeleteDraft={handleDeleteDraftGlobal}
          onSyncNow={() => void syncAll()}
        />
      )}
      {activeTab === "cotizaciones" && (
        <QuotesListPage
          bundle={bundle}
          user={user}
          users={users}
          serverQuotes={serverQuotes}
          localDrafts={localDrafts}
          isOnline={isOnline}
          onNewQuote={handleNewFormalQuote}
          onOpenQuote={handleOpenQuote}
          onDeleteDraft={handleDeleteDraftGlobal}
          onReassignOwner={handleReassignOwnerGlobal}
          onCancelQuote={handleCancelQuoteGlobal}
          onRestoreQuote={handleRestoreQuoteGlobal}
        />
      )}
      {activeTab === "rapido" && (
        <QuickQuotePage
          bundle={bundle}
          isOnline={isOnline}
          onConvertToFormal={handleConvertQuickQuote}
        />
      )}
      {activeTab === "cotizador" && (
        <QuoterWorkspace
          bundle={bundle}
          user={user}
          users={users}
          serverQuotes={serverQuotes}
          isOnline={isOnline}
          draft={activeDraft}
          step={quoterStep}
          onDraftChange={setActiveDraft}
          onStepChange={setQuoterStep}
          onDeleteDraftGlobal={handleDeleteDraftGlobal}
          onReassignOwnerGlobal={handleReassignOwnerGlobal}
          onRefreshBundle={syncAll}
          onQuotesChanged={refreshQuotesAndCounts}
        />
      )}
      {activeTab === "inventario" && (
        <InventoryPage
          bundle={bundle}
          user={user}
          isOnline={isOnline}
          onRefreshBundle={syncAll}
        />
      )}
      {activeTab === "ajustes" && (
        <SettingsPage
          settings={bundle?.settings ?? null}
          isOnline={isOnline}
          onRefresh={syncAll}
        />
      )}
      {activeTab === "perfil" && <ProfilePage isOnline={isOnline} />}
      {activeTab === "ayuda" && <DocsPage suppliers={bundle?.suppliers ?? []} />}
      <QuickQuoteConvertModal
        destination={pendingDestination}
        activeDraft={activeDraft}
        itemCount={pendingQuickTransfer?.items.length ?? 0}
        onAppendToCurrent={handleAppendQuickTransfer}
        onCreateNew={() => void handleCreateNewFromQuickTransfer()}
        onClose={() => setPendingQuickTransfer(null)}
      />
    </AppShell>
  );
}

const VAULT_ROUTE = (import.meta.env.VITE_VAULT_ROUTE || "/acceso-maestro-tp").replace(/\/+$/, "");

function isVaultPathname(pathname: string): boolean {
  return pathname.replace(/\/+$/, "") === VAULT_ROUTE;
}

function RootRouter() {
  const [inVault, setInVault] = useState(() => isVaultPathname(window.location.pathname));

  useEffect(() => {
    const onPopState = () => setInVault(isVaultPathname(window.location.pathname));
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  if (inVault) {
    return (
      <VaultPage
        onExitVault={() => {
          window.history.replaceState(null, "", "/");
          setInVault(false);
        }}
      />
    );
  }
  return <AuthenticatedApp />;
}

export default function App() {
  return (
    <AuthProvider>
      <RootRouter />
    </AuthProvider>
  );
}
