import { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "motion/react";
import {
  BadgeCheck,
  CheckCircle2,
  Pencil,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { adminApi } from "@/api/endpoints";
import { useAuth } from "@/context/AuthContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input, Select, Textarea } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { cn, formatMxn, formatShortDate, getApiErrorMessage } from "@/lib/utils";
import type {
  AuditLogItem,
  DisputeItem,
  DisputeStatus,
  EconomyDashboard,
  SystemConfigItem,
  UserProfile,
  UserRole,
} from "@/types/domain";

type AdminTab = "economy" | "disputes" | "users" | "config" | "audit";

const ROLE_LABELS: Record<UserRole, string> = {
  MERCHANT: "Comerciante",
  SUPPLIER: "Proveedor",
  ADMIN: "Admin",
};

function formatPayloadEntries(payload: Record<string, unknown> | null): Array<[string, string]> {
  if (!payload) return [];
  return Object.entries(payload).map(([k, v]) => [
    k,
    typeof v === "object" && v !== null ? JSON.stringify(v) : String(v ?? "—"),
  ]);
}

export function AdminConsolePage() {
  const { user: currentAdmin } = useAuth();
  const { push } = useToast();
  const [tab, setTab] = useState<AdminTab>("economy");
  const [dashboard, setDashboard] = useState<EconomyDashboard | null>(null);
  const [disputes, setDisputes] = useState<DisputeItem[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [configs, setConfigs] = useState<SystemConfigItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [configDrafts, setConfigDrafts] = useState<Record<string, string>>({});

  // User filters
  const [userSearch, setUserSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<"ALL" | UserRole>("ALL");

  // Dispute modal
  const [resolving, setResolving] = useState<{
    dispute: DisputeItem;
    resolution: DisputeStatus;
  } | null>(null);
  const [resolutionNotes, setResolutionNotes] = useState("");

  // Create user modal
  const [createUserOpen, setCreateUserOpen] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newFullName, setNewFullName] = useState("");
  const [newBusinessName, setNewBusinessName] = useState("");
  const [newSector, setNewSector] = useState("");
  const [newCityZone, setNewCityZone] = useState("CDMX");
  const [newRole, setNewRole] = useState<UserRole>("MERCHANT");
  const [newVerified, setNewVerified] = useState(false);

  // Edit user modal
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [editFullName, setEditFullName] = useState("");
  const [editBusinessName, setEditBusinessName] = useState("");
  const [editSector, setEditSector] = useState("");
  const [editCityZone, setEditCityZone] = useState("");
  const [editRole, setEditRole] = useState<UserRole>("MERCHANT");
  const [editVerified, setEditVerified] = useState(false);
  const [editActive, setEditActive] = useState(true);
  const [editNewPassword, setEditNewPassword] = useState("");

  // Delete user confirmation modal
  const [deletingUser, setDeletingUser] = useState<UserProfile | null>(null);

  const [busy, setBusy] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);

  const loadAll = useCallback(async () => {
    try {
      const [eco, disp, usr, cfg, logs] = await Promise.all([
        adminApi.economy(),
        adminApi.disputes(),
        adminApi.users(),
        adminApi.configs(),
        adminApi.auditLogs(80),
      ]);
      setDashboard(eco);
      setDisputes(disp);
      setUsers(usr);
      setConfigs(cfg);
      setAuditLogs(logs);
      const drafts: Record<string, string> = {};
      cfg.forEach((c) => {
        drafts[c.configKey] = c.configValue;
      });
      setConfigDrafts(drafts);
    } catch (err) {
      push("error", "No se pudo cargar el panel de administración", getApiErrorMessage(err));
    } finally {
      setInitialLoading(false);
    }
  }, [push]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== "ALL" && u.role !== roleFilter) return false;
      if (!q) return true;
      return (
        u.businessName.toLowerCase().includes(q) ||
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.cityZone.toLowerCase().includes(q)
      );
    });
  }, [users, userSearch, roleFilter]);

  const openEditModal = (u: UserProfile) => {
    setEditingUser(u);
    setEditFullName(u.fullName);
    setEditBusinessName(u.businessName);
    setEditSector(u.businessSector ?? "");
    setEditCityZone(u.cityZone);
    setEditRole(u.role);
    setEditVerified(u.verified);
    setEditActive(u.active);
    setEditNewPassword("");
  };

  const resetCreateForm = () => {
    setNewEmail("");
    setNewPassword("");
    setNewFullName("");
    setNewBusinessName("");
    setNewSector("");
    setNewCityZone("CDMX");
    setNewRole("MERCHANT");
    setNewVerified(false);
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const created = await adminApi.createUser({
        email: newEmail,
        password: newPassword,
        fullName: newFullName,
        businessName: newBusinessName,
        businessSector: newSector.trim() || undefined,
        cityZone: newCityZone,
        role: newRole,
        verified: newVerified,
      });
      push("success", "Usuario creado", `${created.businessName} (${ROLE_LABELS[created.role]})`);
      setCreateUserOpen(false);
      resetCreateForm();
      await loadAll();
    } catch (err) {
      push("error", "No se pudo crear el usuario", getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setBusy(true);
    try {
      const updated = await adminApi.updateUser(editingUser.id, {
        fullName: editFullName,
        businessName: editBusinessName,
        businessSector: editSector.trim() || undefined,
        cityZone: editCityZone,
        role: editRole,
        verified: editVerified,
        active: editActive,
        newPassword: editNewPassword.trim() || undefined,
      });
      push("success", "Usuario actualizado", updated.businessName);
      setEditingUser(null);
      await loadAll();
    } catch (err) {
      push("error", "No se pudo actualizar el usuario", getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteUser = async () => {
    if (!deletingUser) return;
    setBusy(true);
    try {
      const res = await adminApi.deleteUser(deletingUser.id);
      push(
        res.hardDeleted ? "success" : "info",
        res.hardDeleted ? "Usuario eliminado" : "Usuario desactivado",
        res.message
      );
      setDeletingUser(null);
      await loadAll();
    } catch (err) {
      push("error", "No se pudo eliminar el usuario", getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleResolveDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolving) return;
    setBusy(true);
    try {
      await adminApi.resolveDispute(resolving.dispute.id, resolving.resolution, resolutionNotes);
      push("success", "Disputa resuelta", "El asiento contable se aplicó atómicamente.");
      setResolving(null);
      setResolutionNotes("");
      await loadAll();
    } catch (err) {
      push("error", "No se pudo resolver la disputa", getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyToggle = async (u: UserProfile) => {
    try {
      await adminApi.verifySupplier(u.id, !u.verified);
      push("success", !u.verified ? "Usuario verificado" : "Sello retirado", u.businessName);
      await loadAll();
    } catch (err) {
      push("error", "Error actualizando verificación", getApiErrorMessage(err));
    }
  };

  const handleRoleChange = async (u: UserProfile, role: UserRole) => {
    try {
      await adminApi.updateRole(u.id, role);
      push("info", "Rol actualizado", `${u.businessName} ahora es ${ROLE_LABELS[role]}`);
      await loadAll();
    } catch (err) {
      push("error", "Error actualizando rol", getApiErrorMessage(err));
    }
  };

  const handleSaveConfig = async (key: string) => {
    try {
      await adminApi.updateConfig(key, configDrafts[key] ?? "");
      push("success", "Configuración guardada", `${key} = ${configDrafts[key]}`);
      await loadAll();
    } catch (err) {
      push("error", "Error al guardar", getApiErrorMessage(err));
    }
  };

  const audit = dashboard?.ledgerAudit;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      className="space-y-7"
    >
      {/* Header + Tabs */}
      <div className="space-y-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold text-[#18181B]">Administración y finanzas</h1>
          <p className="text-sm text-[#57534E]">
            Invariante contable de suma cero, gestión de usuarios, disputas de Escrow y parámetros globales.
          </p>
        </div>

        <div className="flex items-center gap-6 overflow-x-auto overflow-y-hidden border-b border-[#E7E4DE]">
          {[
            { id: "economy" as const, label: "Resumen financiero" },
            { id: "disputes" as const, label: `Disputas (${dashboard?.openDisputesCount ?? 0})` },
            { id: "users" as const, label: `Usuarios (${users.length})` },
            { id: "config" as const, label: "Parámetros" },
            { id: "audit" as const, label: "Bitácora" },
          ].map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={cn(
                  "relative pb-3 text-sm font-medium whitespace-nowrap transition-colors cursor-pointer",
                  active ? "text-[#18181B]" : "text-[#8C857B] hover:text-[#18181B]"
                )}
              >
                {item.label}
                {active && (
                  <motion.div
                    layoutId="adminUnderline"
                    transition={{ type: "spring", stiffness: 420, damping: 34 }}
                    className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-[#18181B]"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {initialLoading ? (
        <div className="space-y-4">
          <div className="h-44 animate-pulse rounded-2xl border border-[#E7E4DE] bg-white" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="h-28 animate-pulse rounded-2xl border border-[#E7E4DE] bg-white"
              />
            ))}
          </div>
        </div>
      ) : (
        <>
      {/* TAB 1: ECONOMY */}
      {tab === "economy" && dashboard && audit && (
        <div className="space-y-6">
          {/* Integrity Banner */}
          <section
            className={cn(
              "rounded-2xl border p-5 sm:p-6 space-y-5",
              audit.zeroSumValid && audit.doubleEntryBalanced
                ? "border-[#15803D]/25 bg-[#EDF7F0]/60"
                : "border-[#B91C1C]/30 bg-[#FEF2F2]"
            )}
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                {audit.zeroSumValid ? (
                  <ShieldCheck className="h-6 w-6 shrink-0 text-[#15803D]" />
                ) : (
                  <ShieldAlert className="h-6 w-6 shrink-0 text-[#B91C1C]" />
                )}
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#18181B]">
                    {audit.zeroSumValid
                      ? "Balance contable cuadrado (invariante suma cero válido)"
                      : "Descuadre detectado en libro contable"}
                  </p>
                  <p className="text-xs text-[#57534E]">
                    Todos los débitos coinciden exactamente con los créditos ({formatMxn(audit.totalDebitsMxn)}).
                  </p>
                </div>
              </div>
              <div className="text-left sm:text-right">
                <span className="block text-[11px] text-[#57534E]">Diferencia neta</span>
                <span className="font-numeric text-xl font-bold text-[#15803D]">
                  {formatMxn(audit.invariantDeltaMxn)}
                </span>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {[
                { label: "Saldo disponible", val: audit.totalUserAvailableMxn },
                { label: "En garantía Escrow", val: audit.totalUserEscrowMxn },
                { label: "Por pagar a proveedores", val: audit.totalSupplierPayableMxn },
                { label: "Ingresos LoteGrid", val: audit.totalPlatformRevenueMxn, highlight: true },
                { label: "Pasarela Fiat MXN", val: audit.systemFiatGatewayMxn },
              ].map((cell) => (
                <div
                  key={cell.label}
                  className="rounded-xl border border-[#E7E4DE] bg-white px-4 py-3 min-w-0"
                >
                  <span className="block text-[11px] text-[#8C857B] truncate">{cell.label}</span>
                  <span
                    className={cn(
                      "font-numeric mt-1 block text-base font-semibold break-all",
                      cell.highlight ? "text-[#15803D]" : "text-[#18181B]"
                    )}
                  >
                    {formatMxn(cell.val)}
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* Commercial KPIs */}
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-[#E7E4DE] bg-white p-5 space-y-1 min-w-0">
              <span className="text-xs text-[#57534E]">Comisiones por entrega (3%)</span>
              <p className="font-numeric text-2xl font-bold text-[#15803D] break-all">
                {formatMxn(dashboard.commissionRevenueMxn)}
              </p>
            </div>
            <div className="rounded-2xl border border-[#E7E4DE] bg-white p-5 space-y-1 min-w-0">
              <span className="text-xs text-[#57534E]">Lotes destacados ($199)</span>
              <p className="font-numeric text-2xl font-bold text-[#C2410C] break-all">
                {formatMxn(dashboard.featuredLotRevenueMxn)}
              </p>
            </div>
            <div className="rounded-2xl border border-[#E7E4DE] bg-white p-5 space-y-1 min-w-0">
              <span className="text-xs text-[#57534E]">Volumen transaccionado (GMV)</span>
              <p className="font-numeric text-2xl font-bold text-[#18181B] break-all">
                {formatMxn(dashboard.gmvMxn)}
              </p>
              <span className="block text-[11px] text-[#8C857B]">
                {dashboard.openPoolsCount} abiertos · {dashboard.fundedPoolsCount} fondeados
              </span>
            </div>
            <div className="rounded-2xl border border-[#E7E4DE] bg-white p-5 space-y-1 min-w-0">
              <span className="text-xs text-[#57534E]">Ahorro generado a PyMEs</span>
              <p className="font-numeric text-2xl font-bold text-[#1D4ED8] break-all">
                {formatMxn(dashboard.totalMerchantSavingsMxn)}
              </p>
              <span className="block text-[11px] text-[#8C857B]">
                {dashboard.merchantCount} comercios · {dashboard.supplierCount} proveedores
              </span>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: DISPUTES */}
      {tab === "disputes" && (
        <section className="space-y-4">
          {disputes.length === 0 ? (
            <div className="rounded-2xl border border-[#E7E4DE] bg-white p-10 text-center text-sm text-[#8C857B]">
              Sin disputas registradas.
            </div>
          ) : (
            disputes.map((d) => {
              const isOpen = d.status === "OPEN" || d.status === "UNDER_REVIEW";
              return (
                <div
                  key={d.id}
                  className="rounded-2xl border border-[#E7E4DE] bg-white p-5 sm:p-6 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={isOpen ? "alert" : "savings"}>
                          {isOpen ? "Abierta" : d.status}
                        </Badge>
                        <span className="font-numeric text-xs font-semibold text-[#18181B]">
                          Vale {d.voucherCode}
                        </span>
                        <span className="font-numeric text-xs text-[#1D4ED8] font-medium">
                          {formatMxn(d.frozenEscrowMxn)} en garantía
                        </span>
                      </div>
                      <h3 className="text-sm font-semibold text-[#18181B]">{d.poolTitle}</h3>
                      <p className="text-xs text-[#57534E]">
                        {d.merchantBusinessName} vs {d.supplierBusinessName}
                      </p>
                    </div>
                    <span className="font-numeric text-xs text-[#8C857B]">
                      {formatShortDate(d.createdAt)}
                    </span>
                  </div>

                  <div className="rounded-xl bg-[#FAF9F7] p-4 text-sm text-[#57534E]">
                    <p>{d.reason}</p>
                    {d.evidenceUrl && (
                      <p className="font-numeric mt-2 text-xs text-[#1D4ED8] break-all">
                        {d.evidenceUrl}
                      </p>
                    )}
                  </div>

                  {isOpen ? (
                    <div className="flex flex-wrap justify-end gap-2.5">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          setResolving({ dispute: d, resolution: "RESOLVED_REFUND_MERCHANT" })
                        }
                      >
                        Reembolsar al comerciante
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() =>
                          setResolving({ dispute: d, resolution: "RESOLVED_PAY_SUPPLIER" })
                        }
                      >
                        Liberar al proveedor
                      </Button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-xs text-[#15803D]">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>
                        Resuelto por {d.resolvedByName}: {d.resolutionNotes}
                      </span>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </section>
      )}

      {/* TAB 3: USERS (FULL CRUD + RESPONSIVE) */}
      {tab === "users" && (
        <section className="space-y-4">
          {/* Toolbar */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-1 flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#8C857B]" />
                <Input
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Buscar por negocio, nombre o correo..."
                  className="pl-9 h-9 bg-white"
                />
              </div>
              <Select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value as "ALL" | UserRole)}
                className="h-9 w-40 bg-white text-xs"
              >
                <option value="ALL">Todos los roles</option>
                <option value="MERCHANT">Comerciantes</option>
                <option value="SUPPLIER">Proveedores</option>
                <option value="ADMIN">Administradores</option>
              </Select>
            </div>

            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                resetCreateForm();
                setCreateUserOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              Nuevo usuario
            </Button>
          </div>

          {filteredUsers.length === 0 ? (
            <div className="rounded-2xl border border-[#E7E4DE] bg-white p-10 text-center text-xs text-[#8C857B]">
              No hay usuarios que coincidan con el filtro.
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden md:block rounded-2xl border border-[#E7E4DE] bg-white overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[820px] text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#F3F1EC] text-[11px] text-[#8C857B]">
                        <th className="px-5 py-3 font-medium">Negocio y contacto</th>
                        <th className="px-3 py-3 font-medium">Zona</th>
                        <th className="px-3 py-3 font-medium">Rol</th>
                        <th className="px-3 py-3 font-medium">Estado</th>
                        <th className="px-5 py-3 font-medium text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F3F1EC]">
                      {filteredUsers.map((u) => {
                        const isSelf = currentAdmin?.id === u.id;
                        return (
                          <tr
                            key={u.id}
                            className={cn("hover:bg-[#FAF9F7]", !u.active && "opacity-65")}
                          >
                            <td className="px-5 py-3.5 max-w-[320px]">
                              <div className="flex items-center gap-1.5">
                                <p className="font-semibold text-[#18181B] truncate">
                                  {u.businessName}
                                </p>
                                {isSelf && <Badge variant="escrow">Tú</Badge>}
                              </div>
                              <p className="font-numeric text-[11px] text-[#8C857B] truncate">
                                {u.fullName} · {u.email}
                              </p>
                            </td>
                            <td className="px-3 py-3.5 text-[#57534E] whitespace-nowrap">
                              {u.cityZone}
                            </td>
                            <td className="px-3 py-3.5">
                              <Select
                                value={u.role}
                                disabled={isSelf}
                                onChange={(e) =>
                                  void handleRoleChange(u, e.target.value as UserRole)
                                }
                                className="h-8 w-36 text-xs"
                              >
                                <option value="MERCHANT">Comerciante</option>
                                <option value="SUPPLIER">Proveedor</option>
                                <option value="ADMIN">Admin</option>
                              </Select>
                            </td>
                            <td className="px-3 py-3.5 whitespace-nowrap">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {u.active ? (
                                  <Badge variant="savings">Activo</Badge>
                                ) : (
                                  <Badge variant="alert">Desactivado</Badge>
                                )}
                                {u.verified ? (
                                  <Badge variant="escrow">
                                    <BadgeCheck className="h-3 w-3" /> Verificado
                                  </Badge>
                                ) : (
                                  <Badge variant="neutral">Pendiente</Badge>
                                )}
                              </div>
                            </td>
                            <td className="px-5 py-3.5 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <Button
                                  variant={u.verified ? "outline" : "secondary"}
                                  size="sm"
                                  onClick={() => void handleVerifyToggle(u)}
                                >
                                  {u.verified ? "Quitar sello" : "Verificar"}
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  title="Editar usuario"
                                  onClick={() => openEditModal(u)}
                                >
                                  <Pencil className="h-3.5 w-3.5 text-[#57534E]" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  disabled={isSelf}
                                  title={
                                    isSelf
                                      ? "No puedes eliminar tu propia cuenta"
                                      : "Eliminar o desactivar usuario"
                                  }
                                  onClick={() => setDeletingUser(u)}
                                >
                                  <Trash2 className="h-3.5 w-3.5 text-[#B91C1C]" />
                                </Button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Mobile User Cards (zero horizontal cutoff) */}
              <div className="md:hidden space-y-3">
                {filteredUsers.map((u) => {
                  const isSelf = currentAdmin?.id === u.id;
                  return (
                    <div
                      key={u.id}
                      className={cn(
                        "rounded-2xl border border-[#E7E4DE] bg-white p-4 space-y-3",
                        !u.active && "opacity-70"
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="font-semibold text-sm text-[#18181B] truncate">
                              {u.businessName}
                            </p>
                            {isSelf && <Badge variant="escrow">Tú</Badge>}
                          </div>
                          <p className="text-xs text-[#57534E]">{u.fullName}</p>
                          <p className="font-numeric text-[11px] text-[#8C857B] break-all">
                            {u.email}
                          </p>
                        </div>
                        <Badge variant="neutral">{ROLE_LABELS[u.role]}</Badge>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        {u.active ? (
                          <Badge variant="savings">Activo</Badge>
                        ) : (
                          <Badge variant="alert">Desactivado</Badge>
                        )}
                        {u.verified ? (
                          <Badge variant="escrow">
                            <BadgeCheck className="h-3 w-3" /> Verificado
                          </Badge>
                        ) : (
                          <Badge variant="neutral">Pendiente</Badge>
                        )}
                        <span className="text-[#8C857B] ml-auto">{u.cityZone}</span>
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#F3F1EC] pt-3">
                        <Button
                          variant={u.verified ? "outline" : "secondary"}
                          size="sm"
                          onClick={() => void handleVerifyToggle(u)}
                        >
                          {u.verified ? "Quitar sello" : "Verificar"}
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => openEditModal(u)}>
                          <Pencil className="h-3.5 w-3.5" />
                          Editar
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          disabled={isSelf}
                          onClick={() => setDeletingUser(u)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Eliminar
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </section>
      )}

      {/* TAB 4: CONFIG */}
      {tab === "config" && (
        <section className="grid gap-4 md:grid-cols-2">
          {configs.map((cfg) => (
            <div
              key={cfg.configKey}
              className="rounded-2xl border border-[#E7E4DE] bg-white p-5 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-numeric text-xs font-semibold text-[#18181B]">
                  {cfg.configKey}
                </span>
                <span className="font-numeric text-[11px] text-[#8C857B]">
                  {formatShortDate(cfg.updatedAt)}
                </span>
              </div>
              <p className="text-xs text-[#57534E]">{cfg.description}</p>
              <div className="flex items-center gap-2">
                <Input
                  value={configDrafts[cfg.configKey] ?? ""}
                  onChange={(e) =>
                    setConfigDrafts((prev) => ({ ...prev, [cfg.configKey]: e.target.value }))
                  }
                  className="font-numeric"
                />
                <Button variant="primary" onClick={() => void handleSaveConfig(cfg.configKey)}>
                  Guardar
                </Button>
              </div>
            </div>
          ))}
        </section>
      )}

      {/* TAB 5: AUDIT (ZERO CUT-OFF PAYLOADS + RESPONSIVE) */}
      {tab === "audit" && (
        <section>
          {auditLogs.length === 0 ? (
            <div className="rounded-2xl border border-[#E7E4DE] bg-white p-10 text-center text-xs text-[#8C857B]">
              Aún no hay eventos en la bitácora.
            </div>
          ) : (
            <>
              <div className="hidden md:block rounded-2xl border border-[#E7E4DE] bg-white overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[740px] text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#F3F1EC] text-[11px] text-[#8C857B]">
                        <th className="px-5 py-3 font-medium whitespace-nowrap">Fecha</th>
                        <th className="px-3 py-3 font-medium">Usuario</th>
                        <th className="px-3 py-3 font-medium">Acción</th>
                        <th className="px-5 py-3 font-medium">Detalle</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F3F1EC]">
                      {auditLogs.map((log) => {
                        const entries = formatPayloadEntries(log.payload);
                        return (
                          <tr key={log.id} className="hover:bg-[#FAF9F7] align-top">
                            <td className="font-numeric px-5 py-3 whitespace-nowrap text-[#57534E]">
                              {formatShortDate(log.createdAt)}
                            </td>
                            <td className="px-3 py-3 whitespace-nowrap">
                              <span className="font-medium text-[#18181B]">
                                {log.actorBusinessName}
                              </span>
                              <span className="block font-numeric text-[11px] text-[#8C857B]">
                                {log.actorEmail}
                              </span>
                            </td>
                            <td className="px-3 py-3 whitespace-nowrap">
                              <Badge variant="neutral">{log.action}</Badge>
                            </td>
                            <td className="px-5 py-3 text-[11px] text-[#57534E]">
                              {entries.length === 0 ? (
                                "—"
                              ) : (
                                <div className="flex flex-wrap gap-1.5">
                                  {entries.map(([k, v]) => (
                                    <span
                                      key={k}
                                      className="font-numeric rounded-md bg-[#FAF9F7] border border-[#E7E4DE] px-2 py-0.5 break-all"
                                    >
                                      <span className="text-[#8C857B]">{k}:</span> {v}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="md:hidden space-y-2.5">
                {auditLogs.map((log) => {
                  const entries = formatPayloadEntries(log.payload);
                  return (
                    <div
                      key={log.id}
                      className="rounded-xl border border-[#E7E4DE] bg-white p-4 space-y-2 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Badge variant="neutral">{log.action}</Badge>
                        <span className="font-numeric text-[11px] text-[#8C857B]">
                          {formatShortDate(log.createdAt)}
                        </span>
                      </div>
                      <div>
                        <p className="font-medium text-[#18181B]">{log.actorBusinessName}</p>
                        <p className="font-numeric text-[11px] text-[#8C857B]">{log.actorEmail}</p>
                      </div>
                      {entries.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {entries.map(([k, v]) => (
                            <span
                              key={k}
                              className="font-numeric rounded-md bg-[#FAF9F7] border border-[#E7E4DE] px-2 py-0.5 text-[11px] break-all"
                            >
                              <span className="text-[#8C857B]">{k}:</span> {v}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </section>
      )}
        </>
      )}

      {/* Create User Dialog */}
      <Dialog
        open={createUserOpen}
        onClose={() => setCreateUserOpen(false)}
        title="Registrar nuevo usuario"
        subtitle="Crea una cuenta con rol asignado y billetera Escrow MXN inicializada automáticamente."
      >
        <form onSubmit={(e) => void handleCreateUser(e)} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#57534E]">Rol</label>
              <Select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as UserRole)}
              >
                <option value="MERCHANT">Comerciante / PyME</option>
                <option value="SUPPLIER">Proveedor mayorista</option>
                <option value="ADMIN">Administrador</option>
              </Select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#57534E]">Ciudad y zona</label>
              <Input
                required
                value={newCityZone}
                onChange={(e) => setNewCityZone(e.target.value)}
                placeholder="CDMX · Roma Norte"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#57534E]">Nombre completo</label>
              <Input
                required
                value={newFullName}
                onChange={(e) => setNewFullName(e.target.value)}
                placeholder="Nombre y apellido"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#57534E]">Nombre del negocio</label>
              <Input
                required
                value={newBusinessName}
                onChange={(e) => setNewBusinessName(e.target.value)}
                placeholder="Razón social o comercio"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-[#57534E]">Giro o sector (opcional)</label>
            <Input
              value={newSector}
              onChange={(e) => setNewSector(e.target.value)}
              placeholder="Abarrotes, cafetería, ferretería..."
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#57534E]">Correo</label>
              <Input
                type="email"
                required
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="usuario@negocio.mx"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#57534E]">Contraseña inicial</label>
              <Input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Mínimo 8 caracteres"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-[#57534E] cursor-pointer">
            <input
              type="checkbox"
              checked={newVerified}
              onChange={(e) => setNewVerified(e.target.checked)}
              className="accent-[#18181B]"
            />
            Marcar cuenta como verificada
          </label>

          <div className="flex justify-end gap-2 pt-2 border-t border-[#F3F1EC]">
            <Button type="button" variant="outline" onClick={() => setCreateUserOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" disabled={busy}>
              {busy ? "Creando..." : "Crear usuario"}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Edit User Dialog */}
      <Dialog
        open={!!editingUser}
        onClose={() => setEditingUser(null)}
        title={`Editar usuario · ${editingUser?.businessName ?? ""}`}
        subtitle={editingUser?.email}
      >
        <form onSubmit={(e) => void handleUpdateUser(e)} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#57534E]">Nombre completo</label>
              <Input
                required
                value={editFullName}
                onChange={(e) => setEditFullName(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#57534E]">Nombre del negocio</label>
              <Input
                required
                value={editBusinessName}
                onChange={(e) => setEditBusinessName(e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#57534E]">Giro o sector</label>
              <Input
                value={editSector}
                onChange={(e) => setEditSector(e.target.value)}
                placeholder="Opcional"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#57534E]">Ciudad y zona</label>
              <Input
                required
                value={editCityZone}
                onChange={(e) => setEditCityZone(e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#57534E]">Rol</label>
              <Select
                value={editRole}
                disabled={currentAdmin?.id === editingUser?.id}
                onChange={(e) => setEditRole(e.target.value as UserRole)}
              >
                <option value="MERCHANT">Comerciante / PyME</option>
                <option value="SUPPLIER">Proveedor mayorista</option>
                <option value="ADMIN">Administrador</option>
              </Select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#57534E]">
                Restablecer contraseña (opcional)
              </label>
              <Input
                type="password"
                minLength={8}
                value={editNewPassword}
                onChange={(e) => setEditNewPassword(e.target.value)}
                placeholder="Dejar vacío para no cambiar"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-5 pt-1">
            <label className="flex items-center gap-2 text-xs text-[#57534E] cursor-pointer">
              <input
                type="checkbox"
                checked={editVerified}
                onChange={(e) => setEditVerified(e.target.checked)}
                className="accent-[#18181B]"
              />
              Verificado
            </label>
            <label className="flex items-center gap-2 text-xs text-[#57534E] cursor-pointer">
              <input
                type="checkbox"
                checked={editActive}
                disabled={currentAdmin?.id === editingUser?.id}
                onChange={(e) => setEditActive(e.target.checked)}
                className="accent-[#18181B]"
              />
              Cuenta activa (puede iniciar sesión)
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[#F3F1EC]">
            <Button type="button" variant="outline" onClick={() => setEditingUser(null)}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" disabled={busy}>
              {busy ? "Guardando..." : "Guardar cambios"}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Delete User Confirmation Dialog */}
      <Dialog
        open={!!deletingUser}
        onClose={() => setDeletingUser(null)}
        title="Eliminar usuario"
        subtitle={
          deletingUser
            ? `${deletingUser.businessName} (${deletingUser.email})`
            : undefined
        }
      >
        <div className="space-y-4">
          <div className="rounded-xl bg-[#FEF2F2] border border-[#B91C1C]/20 p-4 text-xs text-[#7F1D1D] space-y-1.5 leading-relaxed">
            <p className="font-semibold">Confirmación de baja de cuenta</p>
            <p>
              Si el usuario no tiene movimientos contables ni lotes registrados, será{" "}
              <strong>eliminado permanentemente</strong>. Si ya cuenta con historial financiero o
              lotes en el libro mayor inmutable, su cuenta será{" "}
              <strong>desactivada y sus sesiones revocadas</strong> para no romper el balance de
              suma cero.
            </p>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setDeletingUser(null)}>
              Cancelar
            </Button>
            <Button
              type="button"
              variant="danger"
              disabled={busy}
              onClick={() => void handleDeleteUser()}
            >
              {busy ? "Procesando..." : "Confirmar eliminación"}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Resolve Dispute Dialog */}
      <Dialog
        open={!!resolving}
        onClose={() => setResolving(null)}
        title={
          resolving?.resolution === "RESOLVED_REFUND_MERCHANT"
            ? "Reembolsar al comerciante"
            : "Liberar pago al proveedor"
        }
        subtitle={`Vale ${resolving?.dispute.voucherCode ?? ""} · ${formatMxn(
          resolving?.dispute.frozenEscrowMxn
        )}`}
      >
        <form onSubmit={(e) => void handleResolveDispute(e)} className="space-y-4">
          <div className="space-y-1">
            <label className="text-xs font-medium text-[#57534E]">Motivo de la resolución</label>
            <Textarea
              required
              minLength={5}
              value={resolutionNotes}
              onChange={(e) => setResolutionNotes(e.target.value)}
              placeholder="Indica el motivo del fallo para el registro de auditoría..."
            />
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="outline" onClick={() => setResolving(null)}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" disabled={busy}>
              {busy ? "Aplicando..." : "Confirmar"}
            </Button>
          </div>
        </form>
      </Dialog>
    </motion.div>
  );
}
