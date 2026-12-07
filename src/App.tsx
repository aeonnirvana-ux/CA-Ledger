import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import { api } from './api';
import { BillingTab } from './components/BillingTab';
import { ClientsTab } from './components/ClientsTab';
import { ComplianceTab } from './components/ComplianceTab';
import { DashboardTab } from './components/DashboardTab';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { VaultTab } from './components/VaultTab';
import type {
  BillingSummary,
  ClientRecord,
  ComplianceTask,
  DashboardSummary,
  StaffMember,
  TabKey,
} from './types';

export default function App() {
  const [activeTab, setActiveTab] = useState<TabKey>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [dashboard, setDashboard] = useState<DashboardSummary | null>(null);
  const [billingSummary, setBillingSummary] = useState<BillingSummary | null>(null);
  const [loadingDashboard, setLoadingDashboard] = useState(true);
  const [dashboardError, setDashboardError] = useState<string | null>(null);

  // Cross-tab navigation jump states
  const [clientSearchJump, setClientSearchJump] = useState('');
  const [taskSearchJump, setTaskSearchJump] = useState('');
  const [vaultTargetClientId, setVaultTargetClientId] = useState<number | null>(null);

  // Contextual header primary action triggers
  const [openAddClientSignal, setOpenAddClientSignal] = useState(0);
  const [openAddTaskSignal, setOpenAddTaskSignal] = useState(0);
  const [openAddInvoiceSignal, setOpenAddInvoiceSignal] = useState(0);

  // Toast feedback banner
  const [toast, setToast] = useState<string | null>(null);

  const notify = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const loadCoreData = useCallback(async () => {
    setLoadingDashboard(true);
    setDashboardError(null);
    try {
      const [dashRes, staffRes, invoiceRes] = await Promise.all([
        api.getDashboard(),
        api.getStaff(),
        api.getInvoices(),
      ]);
      setDashboard(dashRes);
      setStaff(staffRes);
      setBillingSummary(invoiceRes.summary);
    } catch (err) {
      setDashboardError(
        err instanceof Error ? err.message : 'Failed to connect to LedgerGuard CA server.'
      );
    } finally {
      setLoadingDashboard(false);
    }
  }, []);

  useEffect(() => {
    loadCoreData();
  }, [loadCoreData]);

  const handleJumpToClient = (client: ClientRecord) => {
    setClientSearchJump(client.pan_number);
    setActiveTab('clients');
  };

  const handleJumpToVault = (clientId: number) => {
    setVaultTargetClientId(clientId);
    setActiveTab('vault');
  };

  const handleJumpToTask = (task: ComplianceTask) => {
    setTaskSearchJump(task.client_name);
    setActiveTab('compliance');
  };

  const getPrimaryAction = () => {
    switch (activeTab) {
      case 'dashboard':
        return {
          label: '+ New Filing',
          onClick: () => {
            setActiveTab('compliance');
            setOpenAddTaskSignal((n) => n + 1);
          },
        };
      case 'clients':
        return {
          label: '+ Add Client',
          onClick: () => setOpenAddClientSignal((n) => n + 1),
        };
      case 'compliance':
        return {
          label: '+ New Filing',
          onClick: () => setOpenAddTaskSignal((n) => n + 1),
        };
      case 'billing':
        return {
          label: '+ New Invoice',
          onClick: () => setOpenAddInvoiceSignal((n) => n + 1),
        };
      default:
        return undefined;
    }
  };

  return (
    <div className="min-h-screen flex apple-canvas text-[#1D1D1F]">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        urgentCount={dashboard?.kpis.filings_due_this_week ?? 0}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <TopBar
          activeTab={activeTab}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onJumpToClient={handleJumpToClient}
          onJumpToVault={handleJumpToVault}
          onJumpToTask={handleJumpToTask}
          primaryAction={getPrimaryAction()}
        />

        <main className="flex-1 p-4 lg:p-8 max-w-[1440px] w-full mx-auto">
          {toast && (
            <div
              role="status"
              aria-live="polite"
              className="mb-5 px-4 py-3 rounded-2xl bg-[#1D1D1F]/92 backdrop-blur-xl text-white text-xs font-medium flex items-center justify-between gap-3 shadow-lg"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <CheckCircle2 className="w-4 h-4 text-[#34D399] shrink-0" aria-hidden="true" />
                <span className="truncate">{toast}</span>
              </div>
              <button
                type="button"
                onClick={() => setToast(null)}
                aria-label="Dismiss notification"
                className="p-1 rounded-full text-slate-300 hover:text-white hover:bg-white/10 shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {activeTab === 'dashboard' && (
            <DashboardTab
              data={dashboard}
              billingSummary={billingSummary}
              loading={loadingDashboard}
              error={dashboardError}
              onRefresh={loadCoreData}
              onNavigateTab={setActiveTab}
              onNotify={notify}
            />
          )}

          {activeTab === 'clients' && (
            <ClientsTab
              staff={staff}
              initialSearch={clientSearchJump}
              openCreateSignal={openAddClientSignal}
              onOpenVaultFolder={handleJumpToVault}
              onDataChanged={loadCoreData}
              onNotify={notify}
            />
          )}

          {activeTab === 'compliance' && (
            <ComplianceTab
              staff={staff}
              referenceDate={dashboard?.reference_date ?? '2026-12-04'}
              initialSearch={taskSearchJump}
              openCreateSignal={openAddTaskSignal}
              onDataChanged={loadCoreData}
              onNotify={notify}
            />
          )}

          {activeTab === 'vault' && (
            <VaultTab
              staff={staff}
              targetClientId={vaultTargetClientId}
              onClearTargetClient={() => setVaultTargetClientId(null)}
              onDataChanged={loadCoreData}
              onNotify={notify}
            />
          )}

          {activeTab === 'billing' && (
            <BillingTab
              openCreateSignal={openAddInvoiceSignal}
              onDataChanged={loadCoreData}
              onNotify={notify}
            />
          )}
        </main>
      </div>
    </div>
  );
}
