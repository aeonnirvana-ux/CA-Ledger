import React, { useEffect, useState } from 'react';
import { Building2, FolderLock, Plus, Search, Store, User, Users, X } from 'lucide-react';
import { api } from '../api';
import type { ClientRecord, EntityType, StaffMember } from '../types';
import { isValidGSTIN, isValidPAN, isValidTAN, normalizeStatutoryId } from '../utils/caRules';
import { RetainerBadge } from './StatusBadge';

interface ClientsTabProps {
  staff: StaffMember[];
  initialSearch?: string;
  openCreateSignal: number;
  onOpenVaultFolder: (clientId: number) => void;
  onDataChanged: () => void;
  onNotify: (message: string) => void;
}

const ENTITY_TYPES: EntityType[] = [
  'Pvt Ltd',
  'Partnership / LLP',
  'Proprietorship',
  'Individual',
];

const ENTITY_SLIDE_META: Array<{
  type: EntityType;
  label: string;
  subtitle: string;
  gradient: string;
  ring: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    type: 'Pvt Ltd',
    label: 'Private Limited',
    subtitle: 'ROC, GST & Corporate ITR-6',
    gradient: 'from-[#0A84FF] to-[#5856D6]',
    ring: 'ring-[#007AFF]',
    icon: Building2,
  },
  {
    type: 'Partnership / LLP',
    label: 'Partnership & LLP',
    subtitle: 'Form 8/11, GST & Audit',
    gradient: 'from-[#AF52DE] to-[#7C3AED]',
    ring: 'ring-[#AF52DE]',
    icon: Users,
  },
  {
    type: 'Proprietorship',
    label: 'Proprietorships',
    subtitle: 'GSTR-1/3B & ITR-3/4',
    gradient: 'from-[#FF9500] to-[#FF5E3A]',
    ring: 'ring-[#FF9500]',
    icon: Store,
  },
  {
    type: 'Individual',
    label: 'Individuals & HNIs',
    subtitle: 'Capital Gains & Schedule FA',
    gradient: 'from-[#00B3A6] to-[#0EA5E9]',
    ring: 'ring-[#00B3A6]',
    icon: User,
  },
];

const ENTITY_AVATAR_BG: Record<EntityType, string> = {
  'Pvt Ltd': 'from-[#0A84FF] to-[#5856D6]',
  'Partnership / LLP': 'from-[#AF52DE] to-[#7C3AED]',
  Proprietorship: 'from-[#FF9500] to-[#FF5E3A]',
  Individual: 'from-[#00B3A6] to-[#0EA5E9]',
};

export function ClientsTab({
  staff,
  initialSearch = '',
  openCreateSignal,
  onOpenVaultFolder,
  onDataChanged,
  onNotify,
}: ClientsTabProps) {
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [allClients, setAllClients] = useState<ClientRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState(initialSearch);
  const [entityFilter, setEntityFilter] = useState('ALL');
  const [staffFilter, setStaffFilter] = useState('ALL');
  const [retainerFilter, setRetainerFilter] = useState('ALL');

  const [showAddModal, setShowAddModal] = useState(false);

  useEffect(() => {
    if (initialSearch) {
      setSearch(initialSearch);
    }
  }, [initialSearch]);

  useEffect(() => {
    if (openCreateSignal > 0) {
      setShowAddModal(true);
    }
  }, [openCreateSignal]);

  const fetchClients = async () => {
    setLoading(true);
    setError(null);
    try {
      const [filtered, total] = await Promise.all([
        api.getClients({
          search,
          entity_type: entityFilter,
          staff_id: staffFilter,
          retainer_status: retainerFilter,
        }),
        api.getClients(),
      ]);
      setClients(filtered);
      setAllClients(total);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load clients.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      fetchClients();
    }, 120);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, entityFilter, staffFilter, retainerFilter]);

  const handleToggleRetainer = async (client: ClientRecord) => {
    const nextStatus = client.retainer_status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    try {
      const updated = await api.updateClient(client.id, { retainer_status: nextStatus });
      setClients((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      setAllClients((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      onNotify(`${updated.client_name} retainer marked ${updated.retainer_status}.`);
      onDataChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update retainer status.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Interactive Multi-Color Entity Slide Filter Cards */}
      <section aria-label="Client entity distribution cards">
        <div className="slide-rail flex gap-3.5 overflow-x-auto snap-x snap-mandatory pb-1 -mx-1 px-1">
          {ENTITY_SLIDE_META.map((item) => {
            const Icon = item.icon;
            const count = allClients.filter((c) => c.entity_type === item.type).length;
            const active = entityFilter === item.type;
            return (
              <button
                key={item.type}
                type="button"
                onClick={() => setEntityFilter(active ? 'ALL' : item.type)}
                aria-pressed={active}
                className={`snap-start shrink-0 w-[240px] sm:flex-1 sm:min-w-[210px] text-left rounded-3xl p-4 transition-all duration-200 ${
                  active
                    ? `bg-gradient-to-br ${item.gradient} text-white shadow-lg ring-2 ring-offset-2 ${item.ring}`
                    : 'apple-surface hover:bg-white hover:translate-y-[-1px]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`w-9 h-9 rounded-2xl flex items-center justify-center ${
                      active
                        ? 'bg-white/20 text-white'
                        : `bg-gradient-to-br ${item.gradient} text-white shadow-xs`
                    }`}
                  >
                    <Icon className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <span
                    className={`font-mono tabular-nums text-2xl font-bold ${
                      active ? 'text-white' : 'text-[#1D1D1F]'
                    }`}
                  >
                    {count}
                  </span>
                </div>
                <p
                  className={`mt-3 text-sm font-bold ${
                    active ? 'text-white' : 'text-[#1D1D1F]'
                  }`}
                >
                  {item.label}
                </p>
                <p
                  className={`text-[11.5px] mt-0.5 ${
                    active ? 'text-white/85' : 'text-slate-500'
                  }`}
                >
                  {item.subtitle}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Filter Toolbar */}
      <div className="apple-surface rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Name, PAN, GSTIN, or Code..."
              aria-label="Search clients by Name, PAN, or GSTIN"
              className="w-full h-9 pl-9 pr-3 rounded-xl border border-slate-200/80 bg-slate-900/[0.03] text-sm text-[#1D1D1F] placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20"
            />
          </div>

          <select
            value={entityFilter}
            onChange={(e) => setEntityFilter(e.target.value)}
            aria-label="Filter by Entity Type"
            className="h-9 px-3 rounded-xl border border-slate-200/80 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20"
          >
            <option value="ALL">All Entity Types</option>
            {ENTITY_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>

          <select
            value={staffFilter}
            onChange={(e) => setStaffFilter(e.target.value)}
            aria-label="Filter by Assigned Staff"
            className="h-9 px-3 rounded-xl border border-slate-200/80 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20"
          >
            <option value="ALL">All Staff Members</option>
            {staff.map((member) => (
              <option key={member.id} value={String(member.id)}>
                {member.full_name}
              </option>
            ))}
          </select>

          <select
            value={retainerFilter}
            onChange={(e) => setRetainerFilter(e.target.value)}
            aria-label="Filter by Retainer Status"
            className="h-9 px-3 rounded-xl border border-slate-200/80 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20"
          >
            <option value="ALL">All Retainers</option>
            <option value="ACTIVE">Active Only</option>
            <option value="INACTIVE">Inactive Only</option>
          </select>
        </div>

        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="sm:hidden inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-gradient-to-b from-[#0A84FF] to-[#007AFF] text-white text-xs font-semibold hover:brightness-105 whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          Add New Client
        </button>
      </div>

      {/* Directory Table */}
      <div className="apple-surface rounded-3xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200/70 flex items-center justify-between">
          <p className="text-xs font-medium text-slate-500">
            Showing <span className="font-mono tabular-nums font-bold text-[#1D1D1F]">{clients.length}</span> client records
          </p>
          {(search || entityFilter !== 'ALL' || staffFilter !== 'ALL' || retainerFilter !== 'ALL') && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setEntityFilter('ALL');
                setStaffFilter('ALL');
                setRetainerFilter('ALL');
              }}
              className="text-xs font-semibold text-[#007AFF] hover:underline"
            >
              Reset filters
            </button>
          )}
        </div>

        {error && <div className="p-5 text-sm text-rose-700 bg-rose-50">{error}</div>}

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading client directory...</div>
        ) : clients.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-semibold text-slate-700">No clients match your current filters.</p>
            <p className="text-xs text-slate-500 mt-1">Try adjusting your PAN/GSTIN search or add a new client.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200/70 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 px-6">Code &amp; Client Name</th>
                  <th className="py-3 px-3">Statutory IDs (PAN / GSTIN / TAN)</th>
                  <th className="py-3 px-3">Primary Contact</th>
                  <th className="py-3 px-3">Assigned Staff</th>
                  <th className="py-3 px-3">Retainer</th>
                  <th className="py-3 px-6 text-right">Vault</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100/90 text-[13px]">
                {clients.map((client) => (
                  <tr key={client.id} className="hover:bg-blue-50/35 transition-colors">
                    <td className="py-3.5 px-6">
                      <div className="flex items-center gap-3">
                        <span
                          className={`w-9 h-9 rounded-2xl bg-gradient-to-br ${ENTITY_AVATAR_BG[client.entity_type]} text-white text-xs font-bold flex items-center justify-center shrink-0 shadow-xs`}
                          aria-hidden="true"
                        >
                          {client.client_name.slice(0, 2).toUpperCase()}
                        </span>
                        <div>
                          <p className="font-semibold text-[#1D1D1F]">{client.client_name}</p>
                          <p className="text-xs text-slate-500 mt-0.5">
                            <span className="font-mono text-slate-700 font-medium">{client.client_code}</span>
                            <span aria-hidden="true"> · </span>
                            <span>{client.entity_type}</span>
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-3 font-mono tabular-nums text-xs">
                      <p className="text-[#1D1D1F] font-semibold">PAN: {client.pan_number}</p>
                      <p className="text-slate-500 mt-0.5">
                        {client.gstin ? `GSTIN: ${client.gstin}` : 'GSTIN: Unregistered'}
                      </p>
                      {client.tan_number && (
                        <p className="text-slate-500">TAN: {client.tan_number}</p>
                      )}
                    </td>
                    <td className="py-3.5 px-3">
                      <p className="text-[#1D1D1F] font-medium">{client.contact_person}</p>
                      <p className="text-xs text-slate-500 font-mono tabular-nums">{client.mobile_number}</p>
                      <p className="text-xs text-slate-500">{client.email}</p>
                    </td>
                    <td className="py-3.5 px-3 text-slate-700 whitespace-nowrap">
                      {client.assigned_staff_name}
                    </td>
                    <td className="py-3.5 px-3">
                      <button
                        type="button"
                        onClick={() => handleToggleRetainer(client)}
                        aria-label={`Toggle retainer status for ${client.client_name}`}
                        title="Click to toggle Active / Inactive retainer"
                        className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF]/25 rounded-lg"
                      >
                        <RetainerBadge status={client.retainer_status} />
                      </button>
                    </td>
                    <td className="py-3.5 px-6 text-right">
                      <button
                        type="button"
                        onClick={() => onOpenVaultFolder(client.id)}
                        aria-label={`Open encrypted vault for ${client.client_name}`}
                        className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl border border-purple-200/80 bg-purple-50/70 text-xs font-semibold text-[#8C32BC] hover:bg-purple-100 whitespace-nowrap transition-colors"
                      >
                        <FolderLock className="w-3.5 h-3.5" aria-hidden="true" />
                        Open Vault
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showAddModal && (
        <AddClientModal
          staff={staff}
          onClose={() => setShowAddModal(false)}
          onCreated={(created) => {
            setShowAddModal(false);
            onNotify(
              `Client ${created.client_code} (${created.client_name}) created and encrypted vault folder provisioned.`
            );
            fetchClients();
            onDataChanged();
          }}
        />
      )}
    </div>
  );
}

function AddClientModal({
  staff,
  onClose,
  onCreated,
}: {
  staff: StaffMember[];
  onClose: () => void;
  onCreated: (client: ClientRecord) => void;
}) {
  const [clientName, setClientName] = useState('');
  const [entityType, setEntityType] = useState<EntityType>('Pvt Ltd');
  const [panNumber, setPanNumber] = useState('');
  const [gstin, setGstin] = useState('');
  const [tanNumber, setTanNumber] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [email, setEmail] = useState('');
  const [assignedStaffId, setAssignedStaffId] = useState<string>(staff[0] ? String(staff[0].id) : '1');
  const [retainerStatus, setRetainerStatus] = useState<'ACTIVE' | 'INACTIVE'>('ACTIVE');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const pan = normalizeStatutoryId(panNumber);
    const gst = normalizeStatutoryId(gstin);
    const tan = normalizeStatutoryId(tanNumber);

    if (!clientName.trim()) {
      setError('Client / Business Name is required.');
      return;
    }
    if (!isValidPAN(pan)) {
      setError('PAN must be a valid 10-character Indian PAN (e.g., AABCV8821K).');
      return;
    }
    if (gst && !isValidGSTIN(gst)) {
      setError('GSTIN must be a valid 15-character uppercase GSTIN (e.g., 27AABCV8821K1Z5).');
      return;
    }
    if (tan && !isValidTAN(tan)) {
      setError('TAN must be a valid 10-character TAN (e.g., MUMV45812B).');
      return;
    }

    setSubmitting(true);
    try {
      const created = await api.createClient({
        client_name: clientName.trim(),
        entity_type: entityType,
        pan_number: pan,
        gstin: gst || undefined,
        tan_number: tan || undefined,
        contact_person: contactPerson.trim(),
        mobile_number: mobileNumber.trim(),
        email: email.trim(),
        assigned_staff_id: Number(assignedStaffId),
        retainer_status: retainerStatus,
      });
      onCreated(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save client.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/40 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-client-title"
    >
      <div className="bg-white/95 backdrop-blur-xl border border-white/80 rounded-3xl shadow-2xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200/70 flex items-center justify-between shrink-0">
          <div>
            <h2 id="add-client-title" className="text-sm font-bold text-[#1D1D1F]">
              Add New Client to Practice Directory
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Automatically provisions a PAN-locked encrypted folder in Document Vault
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close add client modal"
            className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4">
          {error && (
            <div role="alert" className="px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="client-name" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Client / Business Legal Name <span className="text-rose-500">*</span>
              </label>
              <input
                id="client-name"
                type="text"
                required
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="e.g., Vanguard Precision Components Pvt Ltd"
                className="w-full h-10 px-3.5 rounded-xl border border-slate-200 bg-slate-50/70 text-sm text-[#1D1D1F] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/25"
              />
            </div>

            <div>
              <label htmlFor="entity-type" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Entity Type <span className="text-rose-500">*</span>
              </label>
              <select
                id="entity-type"
                value={entityType}
                onChange={(e) => setEntityType(e.target.value as EntityType)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm text-[#1D1D1F] focus:outline-none focus:ring-2 focus:ring-[#007AFF]/25"
              >
                {ENTITY_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="pan-number" className="block text-xs font-semibold text-slate-700 mb-1.5">
                PAN Number (10-char) <span className="text-rose-500">*</span>
              </label>
              <input
                id="pan-number"
                type="text"
                required
                maxLength={10}
                value={panNumber}
                onChange={(e) => setPanNumber(e.target.value.toUpperCase())}
                placeholder="AABCV8821K"
                className="w-full h-10 px-3.5 rounded-xl border border-slate-200 bg-slate-50/70 text-sm font-mono uppercase text-[#1D1D1F] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/25"
              />
            </div>

            <div>
              <label htmlFor="gstin-number" className="block text-xs font-semibold text-slate-700 mb-1.5">
                GSTIN (15-char, optional)
              </label>
              <input
                id="gstin-number"
                type="text"
                maxLength={15}
                value={gstin}
                onChange={(e) => setGstin(e.target.value.toUpperCase())}
                placeholder="27AABCV8821K1Z5"
                className="w-full h-10 px-3.5 rounded-xl border border-slate-200 bg-slate-50/70 text-sm font-mono uppercase text-[#1D1D1F] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/25"
              />
            </div>

            <div>
              <label htmlFor="tan-number" className="block text-xs font-semibold text-slate-700 mb-1.5">
                TAN Number (10-char, optional)
              </label>
              <input
                id="tan-number"
                type="text"
                maxLength={10}
                value={tanNumber}
                onChange={(e) => setTanNumber(e.target.value.toUpperCase())}
                placeholder="MUMV45812B"
                className="w-full h-10 px-3.5 rounded-xl border border-slate-200 bg-slate-50/70 text-sm font-mono uppercase text-[#1D1D1F] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/25"
              />
            </div>

            <div>
              <label htmlFor="contact-person" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Contact Person <span className="text-rose-500">*</span>
              </label>
              <input
                id="contact-person"
                type="text"
                required
                value={contactPerson}
                onChange={(e) => setContactPerson(e.target.value)}
                placeholder="Siddharth Gokhale"
                className="w-full h-10 px-3.5 rounded-xl border border-slate-200 bg-slate-50/70 text-sm text-[#1D1D1F] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/25"
              />
            </div>

            <div>
              <label htmlFor="mobile-number" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Mobile Number <span className="text-rose-500">*</span>
              </label>
              <input
                id="mobile-number"
                type="tel"
                required
                value={mobileNumber}
                onChange={(e) => setMobileNumber(e.target.value)}
                placeholder="+91 98205 11420"
                className="w-full h-10 px-3.5 rounded-xl border border-slate-200 bg-slate-50/70 text-sm font-mono text-[#1D1D1F] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/25"
              />
            </div>

            <div>
              <label htmlFor="client-email" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Email Address <span className="text-rose-500">*</span>
              </label>
              <input
                id="client-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="accounts@vanguardprecision.in"
                className="w-full h-10 px-3.5 rounded-xl border border-slate-200 bg-slate-50/70 text-sm text-[#1D1D1F] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/25"
              />
            </div>

            <div>
              <label htmlFor="assigned-staff" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Assigned CA / Article <span className="text-rose-500">*</span>
              </label>
              <select
                id="assigned-staff"
                value={assignedStaffId}
                onChange={(e) => setAssignedStaffId(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm text-[#1D1D1F]"
              >
                {staff.map((m) => (
                  <option key={m.id} value={String(m.id)}>
                    {m.full_name} ({m.role})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="retainer-status" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Retainer Status
              </label>
              <select
                id="retainer-status"
                value={retainerStatus}
                onChange={(e) => setRetainerStatus(e.target.value as 'ACTIVE' | 'INACTIVE')}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm text-[#1D1D1F]"
              >
                <option value="ACTIVE">ACTIVE</option>
                <option value="INACTIVE">INACTIVE</option>
              </select>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="h-9 px-4 rounded-xl bg-gradient-to-b from-[#0A84FF] to-[#007AFF] text-white text-xs font-semibold shadow-sm hover:brightness-105 disabled:opacity-60"
            >
              {submitting ? 'Creating Client...' : 'Create Client & Provision Vault'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
