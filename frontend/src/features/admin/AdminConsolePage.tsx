import { useCallback, useEffect, useState } from "react";
import { motion } from "motion/react";
import { BadgeCheck, CheckCircle2, ShieldAlert, ShieldCheck } from "lucide-react";
import { adminApi } from "@/api/endpoints";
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

export function AdminConsolePage() {
  const { push } = useToast();
  const [tab, setTab] = useState<AdminTab>("economy");
  const [dashboard, setDashboard] = useState<EconomyDashboard | null>(null);
  const [disputes, setDisputes] = useState<DisputeItem[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [configs, setConfigs] = useState<SystemConfigItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [configDrafts, setConfigDrafts] = useState<Record<string, string>>({});

  const [resolving, setResolving] = useState<{
    dispute: DisputeItem;
    resolution: DisputeStatus;
  } | null>(null);
  const [resolutionNotes, setResolutionNotes] = useState("");
  const [busy, setBusy] = useState(false);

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
    }
  }, [push]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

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
      push("success", !u.verified ? "Proveedor verificado" : "Sello retirado", u.businessName);
      await loadAll();
    } catch (err) {
      push("error", "Error actualizando verificación", getApiErrorMessage(err));
    }
  };

  const handleRoleChange = async (u: UserProfile, role: UserRole) => {
    try {
      await adminApi.updateRole(u.id, role);
      push("info", "Rol actualizado", `${u.businessName} ahora es ${role}`);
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
            Invariante contable de suma cero, ingresos de plataforma, disputas de Escrow y verificación.
          </p>
        </div>

        <div className="flex items-center gap-6 overflow-x-auto border-b border-[#E7E4DE]">
          {[
            { id: "economy" as const, label: "Resumen financiero" },
            { id: "disputes" as const, label: `Disputas (${dashboard?.openDisputesCount ?? 0})` },
            { id: "users" as const, label: "Usuarios y verificación" },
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

      {/* TAB 1: ECONOMY */}
      {tab === "economy" && dashboard && audit && (
        <div className="space-y-6">
          {/* Integrity Banner */}
          <section
            className={cn(
              "rounded-2xl border p-6 space-y-5",
              audit.zeroSumValid && audit.doubleEntryBalanced
                ? "border-[#15803D]/25 bg-[#EDF7F0]/60"
                : "border-[#B91C1C]/30 bg-[#FEF2F2]"
            )}
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                {audit.zeroSumValid ? (
                  <ShieldCheck className="h-6 w-6 text-[#15803D]" />
                ) : (
                  <ShieldAlert className="h-6 w-6 text-[#B91C1C]" />
                )}
                <div>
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
              <div className="text-right">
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
                  className="rounded-xl border border-[#E7E4DE] bg-white px-4 py-3"
                >
                  <span className="block text-[11px] text-[#8C857B]">{cell.label}</span>
                  <span
                    className={cn(
                      "font-numeric mt-1 block text-base font-semibold",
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
            <div className="rounded-2xl border border-[#E7E4DE] bg-white p-5 space-y-1">
              <span className="text-xs text-[#57534E]">Comisiones por entrega (3%)</span>
              <p className="font-numeric text-2xl font-bold text-[#15803D]">
                {formatMxn(dashboard.commissionRevenueMxn)}
              </p>
            </div>
            <div className="rounded-2xl border border-[#E7E4DE] bg-white p-5 space-y-1">
              <span className="text-xs text-[#57534E]">Lotes destacados ($199)</span>
              <p className="font-numeric text-2xl font-bold text-[#C2410C]">
                {formatMxn(dashboard.featuredLotRevenueMxn)}
              </p>
            </div>
            <div className="rounded-2xl border border-[#E7E4DE] bg-white p-5 space-y-1">
              <span className="text-xs text-[#57534E]">Volumen transaccionado (GMV)</span>
              <p className="font-numeric text-2xl font-bold text-[#18181B]">
                {formatMxn(dashboard.gmvMxn)}
              </p>
              <span className="block text-[11px] text-[#8C857B]">
                {dashboard.openPoolsCount} abiertos · {dashboard.fundedPoolsCount} fondeados
              </span>
            </div>
            <div className="rounded-2xl border border-[#E7E4DE] bg-white p-5 space-y-1">
              <span className="text-xs text-[#57534E]">Ahorro generado a PyMEs</span>
              <p className="font-numeric text-2xl font-bold text-[#1D4ED8]">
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
                  className="rounded-2xl border border-[#E7E4DE] bg-white p-6 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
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
                      <p className="font-numeric mt-2 text-xs text-[#1D4ED8]">{d.evidenceUrl}</p>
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
                      <CheckCircle2 className="h-4 w-4" />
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

      {/* TAB 3: USERS */}
      {tab === "users" && (
        <section className="rounded-2xl border border-[#E7E4DE] bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#F3F1EC] text-[11px] text-[#8C857B]">
                  <th className="px-6 py-3 font-medium">Negocio</th>
                  <th className="px-3 py-3 font-medium">Zona</th>
                  <th className="px-3 py-3 font-medium">Rol</th>
                  <th className="px-3 py-3 font-medium">Estado</th>
                  <th className="px-6 py-3 font-medium text-right">Verificación</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F1EC]">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-[#FAF9F7]">
                    <td className="px-6 py-3.5">
                      <p className="font-semibold text-[#18181B]">{u.businessName}</p>
                      <p className="font-numeric text-[11px] text-[#8C857B]">
                        {u.fullName} · {u.email}
                      </p>
                    </td>
                    <td className="px-3 py-3.5 text-[#57534E]">{u.cityZone}</td>
                    <td className="px-3 py-3.5">
                      <Select
                        value={u.role}
                        onChange={(e) => void handleRoleChange(u, e.target.value as UserRole)}
                        className="h-8 w-36 text-xs"
                      >
                        <option value="MERCHANT">MERCHANT</option>
                        <option value="SUPPLIER">SUPPLIER</option>
                        <option value="ADMIN">ADMIN</option>
                      </Select>
                    </td>
                    <td className="px-3 py-3.5">
                      {u.verified ? (
                        <Badge variant="savings">
                          <BadgeCheck className="h-3 w-3" /> Verificado
                        </Badge>
                      ) : (
                        <Badge variant="neutral">Pendiente</Badge>
                      )}
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <Button
                        variant={u.verified ? "outline" : "secondary"}
                        size="sm"
                        onClick={() => void handleVerifyToggle(u)}
                      >
                        {u.verified ? "Quitar sello" : "Verificar"}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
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
              <div className="flex items-center justify-between">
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

      {/* TAB 5: AUDIT */}
      {tab === "audit" && (
        <section className="rounded-2xl border border-[#E7E4DE] bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#F3F1EC] text-[11px] text-[#8C857B]">
                  <th className="px-6 py-3 font-medium">Fecha</th>
                  <th className="px-3 py-3 font-medium">Usuario</th>
                  <th className="px-3 py-3 font-medium">Acción</th>
                  <th className="px-6 py-3 font-medium">Detalle</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F1EC]">
                {auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-[#FAF9F7]">
                    <td className="font-numeric px-6 py-3 whitespace-nowrap text-[#57534E]">
                      {formatShortDate(log.createdAt)}
                    </td>
                    <td className="px-3 py-3">
                      <span className="font-medium text-[#18181B]">{log.actorBusinessName}</span>
                      <span className="block font-numeric text-[11px] text-[#8C857B]">
                        {log.actorEmail}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      <Badge variant="neutral">{log.action}</Badge>
                    </td>
                    <td className="font-numeric px-6 py-3 text-[11px] text-[#57534E] max-w-sm truncate">
                      {log.payload ? JSON.stringify(log.payload) : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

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
