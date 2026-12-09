import { useCallback, useEffect, useState } from "react";
import { motion } from "motion/react";
import { QRCodeSVG } from "qrcode.react";
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  ChevronDown,
  Copy,
  KeyRound,
  MapPin,
  Plus,
  QrCode,
} from "lucide-react";
import { disputesApi, vouchersApi, walletApi } from "@/api/endpoints";
import { useAuth } from "@/context/AuthContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input, Select, Textarea } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { cn, formatMxn, formatShortDate, getApiErrorMessage } from "@/lib/utils";
import type {
  LedgerAccountType,
  LedgerEntryItem,
  LedgerReferenceType,
  VoucherItem,
} from "@/types/domain";

const QUICK_DEPOSITS = [1000, 5000, 10000, 25000];

const REF_LABEL: Record<LedgerReferenceType, string> = {
  FIAT_DEPOSIT: "Recarga MXN",
  FIAT_WITHDRAWAL: "Retiro SPEI",
  POOL_ESCROW_LOCK: "Garantía de lote",
  TIER_DROP_REFUND: "Reembolso por baja de precio",
  POOL_FAILED_REFUND: "Devolución por lote no cerrado",
  VOUCHER_RELEASE_PAYOUT: "Pago por entrega QR",
  PLATFORM_COMMISSION: "Comisión LoteGrid",
  FEATURED_LOT_PAYMENT: "Lote destacado",
  DISPUTE_RESOLUTION: "Resolución de disputa",
};

const ACCOUNT_LABEL: Record<LedgerAccountType, string> = {
  USER_AVAILABLE: "Disponible",
  USER_ESCROW: "En garantía",
  SUPPLIER_PAYABLE: "Por cobrar",
  SYSTEM_FIAT_GATEWAY: "Pasarela MXN",
  PLATFORM_REVENUE: "Ingresos LoteGrid",
};

export function WalletPage() {
  const { user, wallet, accessToken, jwtClaims, refreshWallet } = useAuth();
  const { push } = useToast();

  const [entries, setEntries] = useState<LedgerEntryItem[]>([]);
  const [vouchers, setVouchers] = useState<VoucherItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [depositOpen, setDepositOpen] = useState(false);
  const [depositAmount, setDepositAmount] = useState("5000");
  const [depositNote, setDepositNote] = useState("Recarga SPEI simulada");
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState("1000");
  const [withdrawSource, setWithdrawSource] = useState<LedgerAccountType>(
    user?.role === "SUPPLIER" ? "SUPPLIER_PAYABLE" : "USER_AVAILABLE"
  );
  const [busy, setBusy] = useState(false);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [disputeVoucher, setDisputeVoucher] = useState<VoucherItem | null>(null);
  const [disputeReason, setDisputeReason] = useState("");
  const [disputeEvidence, setDisputeEvidence] = useState("");
  const [jwtOpen, setJwtOpen] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [ledgerData, voucherData] = await Promise.all([
        walletApi.ledger(80),
        user?.role === "MERCHANT" ? vouchersApi.myVouchers() : Promise.resolve([]),
      ]);
      setEntries(ledgerData);
      setVouchers(voucherData);
    } catch (err) {
      push("error", "No pudimos cargar tu billetera", getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [user?.role, push]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await walletApi.deposit(Number(depositAmount), depositNote);
      await Promise.all([refreshWallet(), loadData()]);
      setDepositOpen(false);
      push("success", "Saldo recargado", `+${formatMxn(Number(depositAmount))} agregados.`);
    } catch (err) {
      push("error", "No se pudo completar la recarga", getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await walletApi.withdraw(Number(withdrawAmount), withdrawSource, "Retiro SPEI simulado");
      await Promise.all([refreshWallet(), loadData()]);
      setWithdrawOpen(false);
      push("success", "Retiro procesado", `-${formatMxn(Number(withdrawAmount))} retirados.`);
    } catch (err) {
      push("error", "No se pudo retirar", getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleOpenDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!disputeVoucher) return;
    setBusy(true);
    try {
      await disputesApi.open({
        voucherId: disputeVoucher.id,
        reason: disputeReason,
        evidenceUrl: disputeEvidence || undefined,
      });
      setDisputeVoucher(null);
      setDisputeReason("");
      setDisputeEvidence("");
      await loadData();
      push(
        "heat",
        "Reporte enviado",
        "El dinero permanece en garantía mientras un administrador revisa el caso."
      );
    } catch (err) {
      push("error", "No se pudo abrir el reporte", getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const copyText = async (text: string, id: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      push("info", label);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      push("error", "No se pudo copiar");
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      className="space-y-8"
    >
      {/* Header */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold text-[#18181B]">Billetera y vales QR</h1>
          <p className="text-sm text-[#57534E]">
            Administra tu saldo en MXN, consulta tus vales de recolección y revisa cada asiento contable.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <Button variant="primary" onClick={() => setDepositOpen(true)}>
            <Plus className="h-4 w-4" />
            Recargar saldo
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              setWithdrawSource(
                user?.role === "SUPPLIER" ? "SUPPLIER_PAYABLE" : "USER_AVAILABLE"
              );
              setWithdrawOpen(true);
            }}
          >
            <ArrowUpRight className="h-4 w-4" />
            Retirar
          </Button>
        </div>
      </header>

      {/* Clean Balance Row */}
      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#E7E4DE] bg-white p-5 space-y-1">
          <span className="text-xs font-medium text-[#57534E]">Disponible</span>
          <p className="font-numeric text-3xl font-bold text-[#18181B]">
            {formatMxn(wallet?.availableMxn)}
          </p>
          <span className="block text-xs text-[#8C857B]">Listo para unirte a lotes o retirar</span>
        </div>

        <div className="rounded-2xl border border-[#E7E4DE] bg-white p-5 space-y-1">
          <span className="text-xs font-medium text-[#57534E]">En garantía (Escrow)</span>
          <p className="font-numeric text-3xl font-bold text-[#1D4ED8]">
            {formatMxn(wallet?.escrowMxn)}
          </p>
          <span className="block text-xs text-[#8C857B]">
            Protegido hasta validar tu entrega con QR
          </span>
        </div>

        {user?.role === "SUPPLIER" ? (
          <div className="rounded-2xl border border-[#E7E4DE] bg-white p-5 space-y-1">
            <span className="text-xs font-medium text-[#57534E]">Por cobrar</span>
            <p className="font-numeric text-3xl font-bold text-[#15803D]">
              {formatMxn(wallet?.supplierPayableMxn)}
            </p>
            <span className="block text-xs text-[#8C857B]">Liberado tras escanear Vales QR</span>
          </div>
        ) : (
          <div className="rounded-2xl border border-[#E7E4DE] bg-white p-5 space-y-1">
            <span className="text-xs font-medium text-[#57534E]">Reembolsos por baja de precio</span>
            <p className="font-numeric text-3xl font-bold text-[#15803D]">
              {formatMxn(wallet?.tierDropRefundsMxn)}
            </p>
            <span className="block text-xs text-[#8C857B]">
              Devuelto automáticamente al bajar de escalón
            </span>
          </div>
        )}
      </section>

      {/* QR Vouchers (Merchant) */}
      {user?.role === "MERCHANT" && (
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <QrCode className="h-4 w-4 text-[#57534E]" />
            <h2 className="text-base font-semibold text-[#18181B]">
              Vales QR de recolección ({vouchers.length})
            </h2>
          </div>

          {vouchers.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D5D0C7] bg-white p-10 text-center text-sm text-[#57534E]">
              Aún no tienes vales emitidos. Cuando un lote en el que participas cierre con éxito, tu
              pase QR aparecerá aquí.
            </div>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {vouchers.map((v) => (
                <div
                  key={v.id}
                  className="rounded-2xl border border-[#E7E4DE] bg-white overflow-hidden grid sm:grid-cols-12"
                >
                  <div className="sm:col-span-8 p-5 flex flex-col justify-between gap-4 border-b sm:border-b-0 sm:border-r border-dashed border-[#D5D0C7]">
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-numeric text-xs font-semibold text-[#18181B]">
                          {v.voucherCode}
                        </span>
                        <Badge
                          variant={
                            v.status === "ISSUED"
                              ? "savings"
                              : v.status === "REDEEMED"
                              ? "escrow"
                              : v.status === "DISPUTED"
                              ? "alert"
                              : "neutral"
                          }
                        >
                          {v.status === "ISSUED"
                            ? "Listo para recoger"
                            : v.status === "REDEEMED"
                            ? "Entregado"
                            : v.status === "DISPUTED"
                            ? "En revisión"
                            : v.status}
                        </Badge>
                      </div>

                      <h3 className="text-sm font-semibold text-[#18181B] leading-snug">
                        {v.poolTitle}
                      </h3>

                      <p className="inline-flex items-center gap-1.5 text-xs text-[#57534E]">
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-[#8C857B]" />
                        {v.pickupAddress}
                      </p>

                      <div className="grid grid-cols-3 gap-2 rounded-xl bg-[#FAF9F7] p-3 text-[11px] sm:text-xs">
                        <div className="min-w-0">
                          <span className="block text-[10px] sm:text-[11px] text-[#8C857B]">Cantidad</span>
                          <span className="font-numeric font-semibold text-[#18181B] break-words">
                            {v.quantity} u.
                          </span>
                        </div>
                        <div className="min-w-0">
                          <span className="block text-[10px] sm:text-[11px] text-[#8C857B]">Total</span>
                          <span className="font-numeric font-semibold text-[#18181B] break-words">
                            {formatMxn(v.finalTotalMxn)}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <span className="block text-[10px] sm:text-[11px] text-[#8C857B]">Reembolso</span>
                          <span className="font-numeric font-semibold text-[#15803D] break-words">
                            {v.refundedSavingsMxn > 0
                              ? `+${formatMxn(v.refundedSavingsMxn)}`
                              : "$0.00"}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span className="font-numeric text-[11px] text-[#8C857B]">
                        Vence {formatShortDate(v.expiresAt)}
                      </span>
                      <div className="flex gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => void copyText(v.qrPayload, v.id, "Código QR copiado")}
                        >
                          {copiedId === v.id ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-[#15803D]" /> Copiado
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" /> Copiar QR
                            </>
                          )}
                        </Button>
                        {v.status === "ISSUED" && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setDisputeVoucher(v)}
                            className="text-[#B91C1C] hover:bg-[#FEF2F2]"
                          >
                            <AlertTriangle className="h-3.5 w-3.5" />
                            Reportar
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="sm:col-span-4 bg-[#FAF9F7] flex flex-col items-center justify-center p-5 gap-2">
                    <div className="rounded-xl border border-[#E7E4DE] bg-white p-3">
                      <QRCodeSVG
                        value={v.qrPayload}
                        size={124}
                        level="M"
                        bgColor="#FFFFFF"
                        fgColor="#18181B"
                      />
                    </div>
                    <span className="text-[11px] text-[#57534E] text-center font-medium">
                      {v.supplierBusinessName}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Ledger Statement */}
      <section className="rounded-2xl border border-[#E7E4DE] bg-white overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F3F1EC] px-6 py-4">
          <h2 className="text-sm font-semibold text-[#18181B]">
            Historial contable inmutable ({entries.length})
          </h2>
          <span className="text-xs text-[#8C857B]">Partida doble verificada en MXN</span>
        </div>

        {loading ? (
          <div className="p-10 text-center text-xs text-[#8C857B]">Cargando movimientos...</div>
        ) : entries.length === 0 ? (
          <div className="p-10 text-center text-xs text-[#8C857B]">
            Aún no hay movimientos registrados.
          </div>
        ) : (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full min-w-[700px] text-left text-xs">
                <thead>
                  <tr className="border-b border-[#F3F1EC] text-[11px] text-[#8C857B]">
                    <th className="px-6 py-3 font-medium">Fecha</th>
                    <th className="px-3 py-3 font-medium">Movimiento</th>
                    <th className="px-3 py-3 font-medium">Cuenta</th>
                    <th className="px-3 py-3 font-medium">Detalle</th>
                    <th className="px-3 py-3 font-medium text-right">Monto</th>
                    <th className="px-6 py-3 font-medium text-right">Saldo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3F1EC]">
                  {entries.map((entry) => {
                    const isCredit = entry.entryType === "CREDIT";
                    return (
                      <tr key={entry.id} className="hover:bg-[#FAF9F7]">
                        <td className="font-numeric px-6 py-3 whitespace-nowrap text-[#57534E]">
                          {formatShortDate(entry.createdAt)}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap font-medium text-[#18181B]">
                          {REF_LABEL[entry.referenceType] ?? entry.referenceType}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap text-[#57534E]">
                          {ACCOUNT_LABEL[entry.accountType] ?? entry.accountType}
                        </td>
                        <td className="px-3 py-3 text-[#57534E] max-w-xs break-words">
                          {entry.description}
                        </td>
                        <td
                          className={cn(
                            "font-numeric px-3 py-3 text-right font-semibold whitespace-nowrap",
                            isCredit ? "text-[#15803D]" : "text-[#18181B]"
                          )}
                        >
                          {isCredit ? "+" : "-"}
                          {formatMxn(entry.amountMxn)}
                        </td>
                        <td className="font-numeric px-6 py-3 text-right text-[#57534E] whitespace-nowrap">
                          {formatMxn(entry.balanceAfterMxn)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="md:hidden divide-y divide-[#F3F1EC]">
              {entries.map((entry) => {
                const isCredit = entry.entryType === "CREDIT";
                return (
                  <div key={entry.id} className="p-4 space-y-1.5 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-semibold text-[#18181B]">
                        {REF_LABEL[entry.referenceType] ?? entry.referenceType}
                      </span>
                      <span
                        className={cn(
                          "font-numeric font-semibold whitespace-nowrap",
                          isCredit ? "text-[#15803D]" : "text-[#18181B]"
                        )}
                      >
                        {isCredit ? "+" : "-"}
                        {formatMxn(entry.amountMxn)}
                      </span>
                    </div>
                    <p className="text-[#57534E] break-words">{entry.description}</p>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8C857B]">
                      <span>
                        {ACCOUNT_LABEL[entry.accountType] ?? entry.accountType} ·{" "}
                        {formatShortDate(entry.createdAt)}
                      </span>
                      <span className="font-numeric">
                        Saldo: {formatMxn(entry.balanceAfterMxn)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>

      {/* Subtle Collapsible JWT Session Inspector */}
      {accessToken && (
        <section className="rounded-2xl border border-[#E7E4DE] bg-white overflow-hidden">
          <button
            type="button"
            onClick={() => setJwtOpen((v) => !v)}
            className="flex w-full items-center justify-between px-6 py-3.5 text-xs font-medium text-[#57534E] hover:bg-[#FAF9F7] cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <KeyRound className="h-3.5 w-3.5 text-[#15803D]" />
              Sesión JWT activa ({jwtClaims?.role ?? user?.role})
            </span>
            <ChevronDown
              className={cn("h-4 w-4 transition-transform", jwtOpen && "rotate-180")}
            />
          </button>
          {jwtOpen && (
            <div className="border-t border-[#F3F1EC] bg-[#FAF9F7] px-6 py-4 space-y-3 text-xs">
              <div className="grid gap-2 sm:grid-cols-3">
                <div>
                  <span className="block text-[11px] text-[#8C857B]">Subject (sub)</span>
                  <span className="font-numeric text-[#18181B]">{jwtClaims?.sub}</span>
                </div>
                <div>
                  <span className="block text-[11px] text-[#8C857B]">Rol en token</span>
                  <span className="font-numeric text-[#18181B]">{jwtClaims?.role}</span>
                </div>
                <div>
                  <span className="block text-[11px] text-[#8C857B]">Expira</span>
                  <span className="font-numeric text-[#18181B]">
                    {jwtClaims?.exp ? formatShortDate(new Date(jwtClaims.exp * 1000).toISOString()) : "—"}
                  </span>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-lg border border-[#E7E4DE] bg-white p-2.5">
                <code className="font-numeric text-[11px] text-[#57534E] truncate">
                  Bearer {accessToken}
                </code>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void copyText(accessToken, "jwt", "Token JWT copiado")}
                >
                  {copiedId === "jwt" ? "Copiado" : "Copiar JWT"}
                </Button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Deposit Dialog */}
      <Dialog
        open={depositOpen}
        onClose={() => setDepositOpen(false)}
        title="Recargar saldo (MXN)"
        subtitle="Simula un depósito SPEI instantáneo registrado con partida doble."
      >
        <form onSubmit={(e) => void handleDeposit(e)} className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {QUICK_DEPOSITS.map((amt) => (
              <button
                key={amt}
                type="button"
                onClick={() => setDepositAmount(String(amt))}
                className="font-numeric rounded-full border border-[#E7E4DE] bg-[#FAF9F7] px-3 py-1 text-xs font-medium text-[#18181B] hover:border-[#18181B] cursor-pointer"
              >
                +{formatMxn(amt)}
              </button>
            ))}
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-[#57534E]">Monto en MXN</label>
            <Input
              type="number"
              step="0.01"
              min="10"
              max="500000"
              required
              value={depositAmount}
              onChange={(e) => setDepositAmount(e.target.value)}
              className="font-numeric"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-[#57534E]">Referencia</label>
            <Input value={depositNote} onChange={(e) => setDepositNote(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="outline" onClick={() => setDepositOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" disabled={busy}>
              {busy ? "Recargando..." : "Confirmar recarga"}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Withdraw Dialog */}
      <Dialog
        open={withdrawOpen}
        onClose={() => setWithdrawOpen(false)}
        title="Retirar fondos (MXN)"
        subtitle="Retira saldo disponible hacia tu cuenta bancaria."
      >
        <form onSubmit={(e) => void handleWithdraw(e)} className="space-y-4">
          <div className="space-y-1">
            <label className="text-xs font-medium text-[#57534E]">Cuenta origen</label>
            <Select
              value={withdrawSource}
              onChange={(e) => setWithdrawSource(e.target.value as LedgerAccountType)}
            >
              <option value="USER_AVAILABLE">
                Disponible ({formatMxn(wallet?.availableMxn)})
              </option>
              {(user?.role === "SUPPLIER" || (wallet?.supplierPayableMxn ?? 0) > 0) && (
                <option value="SUPPLIER_PAYABLE">
                  Por cobrar ({formatMxn(wallet?.supplierPayableMxn)})
                </option>
              )}
            </Select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-[#57534E]">Monto a retirar</label>
            <Input
              type="number"
              step="0.01"
              min="10"
              required
              value={withdrawAmount}
              onChange={(e) => setWithdrawAmount(e.target.value)}
              className="font-numeric"
            />
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="outline" onClick={() => setWithdrawOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" disabled={busy}>
              {busy ? "Procesando..." : "Confirmar retiro"}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Dispute Dialog */}
      <Dialog
        open={!!disputeVoucher}
        onClose={() => setDisputeVoucher(null)}
        title={`Reportar incidencia · ${disputeVoucher?.voucherCode ?? ""}`}
        subtitle="El saldo en garantía queda protegido hasta que el equipo revise el caso."
      >
        <form onSubmit={(e) => void handleOpenDispute(e)} className="space-y-4">
          <div className="space-y-1">
            <label className="text-xs font-medium text-[#57534E]">¿Qué ocurrió?</label>
            <Textarea
              required
              minLength={10}
              value={disputeReason}
              onChange={(e) => setDisputeReason(e.target.value)}
              placeholder="Describe el problema con la mercancía o la entrega..."
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-[#57534E]">Enlace a foto o evidencia (opcional)</label>
            <Input
              value={disputeEvidence}
              onChange={(e) => setDisputeEvidence(e.target.value)}
              placeholder="https://..."
            />
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="outline" onClick={() => setDisputeVoucher(null)}>
              Cancelar
            </Button>
            <Button type="submit" variant="danger" disabled={busy}>
              {busy ? "Enviando..." : "Enviar reporte"}
            </Button>
          </div>
        </form>
      </Dialog>
    </motion.div>
  );
}
