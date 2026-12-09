import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "motion/react";
import { CheckCircle2, Plus, ScanLine, Sparkles, Trash2 } from "lucide-react";
import { poolsApi, supplierApi, vouchersApi } from "@/api/endpoints";
import { useAuth } from "@/context/AuthContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { BinPackingVisualizer } from "@/components/layout/BinPackingVisualizer";
import { cn, formatMxn, formatShortDate, getApiErrorMessage } from "@/lib/utils";
import type {
  CategoryItem,
  FulfillmentMode,
  PoolDetail,
  RedeemVoucherResponse,
  VoucherItem,
} from "@/types/domain";

type StudioTab = "scanner" | "builder" | "dispatch";

export function SupplierStudioPage() {
  const { refreshWallet } = useAuth();
  const { push } = useToast();

  const [activeTab, setActiveTab] = useState<StudioTab>("scanner");
  const [pools, setPools] = useState<PoolDetail[]>([]);
  const [vouchers, setVouchers] = useState<VoucherItem[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [selectedDispatchPoolId, setSelectedDispatchPoolId] = useState<string>("");

  const [qrInput, setQrInput] = useState("");
  const [manualCode, setManualCode] = useState("");
  const [manualHmac, setManualHmac] = useState("");
  const [redeemBusy, setRedeemBusy] = useState(false);
  const [lastRedeem, setLastRedeem] = useState<RedeemVoucherResponse | null>(null);

  const [categorySlug, setCategorySlug] = useState("empaques-desechables");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [unitLabel, setUnitLabel] = useState("caja 500 pzas");
  const [retailPrice, setRetailPrice] = useState("750");
  const [moq, setMoq] = useState("10");
  const [cap, setCap] = useState("50");
  const [packSize, setPackSize] = useState("1");
  const [fulfillmentMode, setFulfillmentMode] = useState<FulfillmentMode>("CONSOLIDATED_SHIPPING");
  const [pickupAddress, setPickupAddress] = useState("Hub Vallejo · Poniente 134 #680, CDMX");
  const [unitWeightKg, setUnitWeightKg] = useState("5.5");
  const [unitVolumeCm3, setUnitVolumeCm3] = useState("22000");
  const [containerMaxWeightKg, setContainerMaxWeightKg] = useState("50");
  const [containerMaxVolumeCm3, setContainerMaxVolumeCm3] = useState("180000");
  const [shippingCost, setShippingCost] = useState("390");
  const [durationHours, setDurationHours] = useState("48");
  const [featured, setFeatured] = useState(false);
  const [tiers, setTiers] = useState([
    { minQuantity: "10", unitPriceMxn: "590" },
    { minQuantity: "25", unitPriceMxn: "520" },
    { minQuantity: "50", unitPriceMxn: "460" },
  ]);
  const [createBusy, setCreateBusy] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);

  const loadData = useCallback(async () => {
    try {
      const [myPools, myVouchers, cats] = await Promise.all([
        supplierApi.myPools(),
        vouchersApi.supplierVouchers(),
        poolsApi.categories(),
      ]);
      setPools(myPools);
      setVouchers(myVouchers);
      setCategories(cats);
      if (myPools.length > 0 && !selectedDispatchPoolId) {
        setSelectedDispatchPoolId(myPools[0].id);
      }
    } catch (err) {
      push("error", "Error cargando datos del proveedor", getApiErrorMessage(err));
    } finally {
      setInitialLoading(false);
    }
  }, [push, selectedDispatchPoolId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleRedeem = async (e: React.FormEvent) => {
    e.preventDefault();
    setRedeemBusy(true);
    setLastRedeem(null);
    try {
      const result = await vouchersApi.redeem({
        qrPayload: qrInput.trim() || undefined,
        voucherCode: manualCode.trim() || undefined,
        hmacSignature: manualHmac.trim() || undefined,
      });
      setLastRedeem(result);
      setQrInput("");
      setManualCode("");
      setManualHmac("");
      await Promise.all([loadData(), refreshWallet()]);
      push(
        "success",
        "Entrega confirmada",
        `Se acreditaron ${formatMxn(result.supplierNetPayoutMxn)} a tu cuenta por cobrar.`
      );
    } catch (err) {
      push("error", "Vale QR no válido", getApiErrorMessage(err));
    } finally {
      setRedeemBusy(false);
    }
  };

  const handleCreatePool = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateBusy(true);
    try {
      const deadlineAt = new Date(Date.now() + Number(durationHours) * 3600 * 1000).toISOString();
      const created = await supplierApi.createPool({
        categorySlug,
        title,
        description,
        unitLabel,
        retailReferencePriceMxn: Number(retailPrice),
        minQuantityMoq: Number(moq),
        maxQuantityCap: Number(cap),
        packSize: Number(packSize),
        fulfillmentMode,
        pickupAddress,
        unitWeightKg: Number(unitWeightKg),
        unitVolumeCm3: Number(unitVolumeCm3),
        containerMaxWeightKg: Number(containerMaxWeightKg),
        containerMaxVolumeCm3: Number(containerMaxVolumeCm3),
        shippingCostPerContainerMxn:
          fulfillmentMode === "CONSOLIDATED_SHIPPING" ? Number(shippingCost) : 0,
        deadlineAt,
        featured,
        priceTiers: tiers.map((t) => ({
          minQuantity: Number(t.minQuantity),
          unitPriceMxn: Number(t.unitPriceMxn),
        })),
      });
      push("success", "Lote publicado", created.title);
      setTitle("");
      setDescription("");
      await Promise.all([loadData(), refreshWallet()]);
      setSelectedDispatchPoolId(created.id);
      setActiveTab("dispatch");
    } catch (err) {
      push("error", "No se pudo publicar el lote", getApiErrorMessage(err));
    } finally {
      setCreateBusy(false);
    }
  };

  const handleSettle = async (poolId: string) => {
    try {
      await supplierApi.settlePool(poolId);
      await Promise.all([loadData(), refreshWallet()]);
      push("success", "Lote cerrado", "Vales QR emitidos y diferencias reembolsadas.");
    } catch (err) {
      push("error", "No se pudo cerrar el lote", getApiErrorMessage(err));
    }
  };

  const handleFeature = async (poolId: string) => {
    try {
      await supplierApi.featurePool(poolId);
      await Promise.all([loadData(), refreshWallet()]);
      push("heat", "Lote destacado", "Tarifa de $199.00 MXN aplicada.");
    } catch (err) {
      push("error", "No se pudo destacar", getApiErrorMessage(err));
    }
  };

  const selectedDispatchPool = pools.find((p) => p.id === selectedDispatchPoolId) ?? pools[0] ?? null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      className="space-y-7"
    >
      {/* Header & Underline Tabs */}
      <div className="space-y-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold text-[#18181B]">Panel de proveedor</h1>
          <p className="text-sm text-[#57534E]">
            Valida entregas con Vale QR, publica nuevos lotes escalonados y revisa el plan de empaque.
          </p>
        </div>

        <div className="flex items-center gap-6 overflow-x-auto overflow-y-hidden border-b border-[#E7E4DE]">
          {[
            { id: "scanner" as const, label: "Validar entrega QR" },
            { id: "builder" as const, label: "Publicar lote" },
            { id: "dispatch" as const, label: "Plan de empaque" },
          ].map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "relative pb-3 text-sm font-medium whitespace-nowrap transition-colors cursor-pointer",
                  active ? "text-[#18181B]" : "text-[#8C857B] hover:text-[#18181B]"
                )}
              >
                {tab.label}
                {active && (
                  <motion.div
                    layoutId="supplierUnderline"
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
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-6 h-80 animate-pulse rounded-2xl border border-[#E7E4DE] bg-white" />
          <div className="lg:col-span-6 h-80 animate-pulse rounded-2xl border border-[#E7E4DE] bg-white" />
        </div>
      ) : (
        <>
      {/* TAB 1: QR VALIDATOR */}
      {activeTab === "scanner" && (
        <div className="grid gap-6 lg:grid-cols-12 items-start">
          <section className="lg:col-span-6 rounded-2xl border border-[#E7E4DE] bg-white p-6 space-y-5">
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-[#18181B]">Confirmar entrega con QR</h2>
              <p className="text-xs text-[#57534E]">
                Pega el código del vale del cliente para verificar su firma HMAC y liberar tu pago
                (97% para ti, 3% comisión).
              </p>
            </div>

            <form onSubmit={(e) => void handleRedeem(e)} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#57534E]">Código completo del QR</label>
                <Input
                  value={qrInput}
                  onChange={(e) => setQrInput(e.target.value)}
                  placeholder="LOTEGRID|v1|LG-XXXX-XXXX|..."
                  className="font-numeric text-xs"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#57534E]">O código manual</label>
                  <Input
                    value={manualCode}
                    onChange={(e) => setManualCode(e.target.value)}
                    placeholder="LG-8F4A-9921"
                    className="font-numeric"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#57534E]">Firma HMAC</label>
                  <Input
                    value={manualHmac}
                    onChange={(e) => setManualHmac(e.target.value)}
                    placeholder="64 caracteres hex"
                    className="font-numeric text-xs"
                  />
                </div>
              </div>

              <Button
                type="submit"
                variant="primary"
                size="lg"
                className="w-full"
                disabled={redeemBusy || (!qrInput.trim() && (!manualCode.trim() || !manualHmac.trim()))}
              >
                <ScanLine className="h-4 w-4" />
                {redeemBusy ? "Verificando firma..." : "Validar y liberar pago"}
              </Button>
            </form>

            {lastRedeem && (
              <div className="rounded-xl bg-[#EDF7F0] p-4 space-y-2.5 text-xs">
                <div className="flex items-center gap-2 font-semibold text-[#15803D]">
                  <CheckCircle2 className="h-4 w-4" />
                  Vale {lastRedeem.voucher.voucherCode} validado
                </div>
                <p className="text-[#18181B]">
                  Entrega <strong>{lastRedeem.voucher.quantity} {lastRedeem.voucher.unitLabel}</strong> a{" "}
                  <strong>{lastRedeem.voucher.merchantBusinessName}</strong>.
                </p>
                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#15803D]/15">
                  <div>
                    <span className="block text-[11px] text-[#57534E]">Total bruto</span>
                    <span className="font-numeric font-semibold text-[#18181B]">
                      {formatMxn(lastRedeem.grossEscrowReleasedMxn)}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[11px] text-[#15803D]">Tu pago (97%)</span>
                    <span className="font-numeric font-bold text-[#15803D]">
                      +{formatMxn(lastRedeem.supplierNetPayoutMxn)}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[11px] text-[#57534E]">Comisión (3%)</span>
                    <span className="font-numeric font-semibold text-[#57534E]">
                      {formatMxn(lastRedeem.platformCommissionMxn)}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </section>

          <section className="lg:col-span-6 rounded-2xl border border-[#E7E4DE] bg-white overflow-hidden">
            <div className="border-b border-[#F3F1EC] px-6 py-4">
              <h2 className="text-sm font-semibold text-[#18181B]">
                Vales emitidos en tus lotes ({vouchers.length})
              </h2>
            </div>
            {vouchers.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#8C857B]">
                No tienes vales emitidos todavía.
              </div>
            ) : (
              <div className="divide-y divide-[#F3F1EC]">
                {vouchers.map((v) => (
                  <div
                    key={v.id}
                    className="px-6 py-4 flex flex-wrap items-center justify-between gap-3 hover:bg-[#FAF9F7]"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-numeric text-xs font-semibold text-[#18181B]">
                          {v.voucherCode}
                        </span>
                        <Badge
                          variant={
                            v.status === "ISSUED"
                              ? "savings"
                              : v.status === "REDEEMED"
                              ? "escrow"
                              : "alert"
                          }
                        >
                          {v.status === "ISSUED" ? "Pendiente" : v.status === "REDEEMED" ? "Entregado" : v.status}
                        </Badge>
                      </div>
                      <p className="text-xs font-medium text-[#18181B] truncate">{v.poolTitle}</p>
                      <p className="text-xs text-[#57534E]">
                        {v.merchantBusinessName} · <span className="font-numeric">{v.quantity} u.</span> ·{" "}
                        <span className="font-numeric">{formatMxn(v.finalTotalMxn)}</span>
                      </p>
                    </div>
                    {v.status === "ISSUED" ? (
                      <Button variant="secondary" size="sm" onClick={() => setQrInput(v.qrPayload)}>
                        Usar código
                      </Button>
                    ) : (
                      <span className="font-numeric text-[11px] text-[#8C857B]">
                        {v.redeemedAt ? formatShortDate(v.redeemedAt) : v.status}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: POOL BUILDER */}
      {activeTab === "builder" && (
        <form
          onSubmit={(e) => void handleCreatePool(e)}
          className="rounded-2xl border border-[#E7E4DE] bg-white p-6 space-y-6"
        >
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#57534E]">Nombre del producto y presentación</label>
              <Input
                required
                minLength={5}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ej. Bolsas Kraft #8 con asa (Caja 400 pzas)"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#57534E]">Categoría</label>
              <Select value={categorySlug} onChange={(e) => setCategorySlug(e.target.value)}>
                {categories.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-[#57534E]">Descripción</label>
            <Textarea
              required
              minLength={10}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Especificaciones, marca, gramaje y condiciones de entrega..."
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#57534E]">Unidad</label>
              <Input required value={unitLabel} onChange={(e) => setUnitLabel(e.target.value)} />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#57534E]">Precio menudeo (MXN)</label>
              <Input type="number" step="0.01" required value={retailPrice} onChange={(e) => setRetailPrice(e.target.value)} className="font-numeric" />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#57534E]">Mínimo MOQ</label>
              <Input type="number" min="2" required value={moq} onChange={(e) => setMoq(e.target.value)} className="font-numeric" />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#57534E]">Máximo</label>
              <Input type="number" min="2" required value={cap} onChange={(e) => setCap(e.target.value)} className="font-numeric" />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#57534E]">Múltiplo caja</label>
              <Input type="number" min="1" required value={packSize} onChange={(e) => setPackSize(e.target.value)} className="font-numeric" />
            </div>
          </div>

          {/* Tiers */}
          <div className="rounded-xl bg-[#FAF9F7] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#18181B]">
                Escalones de precio por volumen
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setTiers((prev) => [...prev, { minQuantity: "", unitPriceMxn: "" }])}
              >
                <Plus className="h-3.5 w-3.5" />
                Añadir nivel
              </Button>
            </div>
            <div className="space-y-3">
              {tiers.map((tier, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end rounded-xl border border-[#E7E4DE] bg-white p-3 sm:border-0 sm:bg-transparent sm:p-0"
                >
                  <div className="flex items-center justify-between sm:col-span-2 sm:pb-2">
                    <span className="text-xs font-semibold text-[#57534E]">
                      Nivel {idx + 1}
                    </span>
                    {tiers.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="sm:hidden h-7 w-7"
                        onClick={() => setTiers((prev) => prev.filter((_, i) => i !== idx))}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-[#B91C1C]" />
                      </Button>
                    )}
                  </div>
                  <div className="sm:col-span-4 space-y-1">
                    <label className="text-[11px] text-[#8C857B]">Cantidad mínima</label>
                    <Input
                      type="number"
                      min="1"
                      required
                      placeholder="Ej. 10"
                      value={tier.minQuantity}
                      onChange={(e) =>
                        setTiers((prev) =>
                          prev.map((t, i) => (i === idx ? { ...t, minQuantity: e.target.value } : t))
                        )
                      }
                      className="font-numeric"
                    />
                  </div>
                  <div className="sm:col-span-5 space-y-1">
                    <label className="text-[11px] text-[#8C857B]">Precio unitario (MXN)</label>
                    <Input
                      type="number"
                      step="0.01"
                      min="1"
                      required
                      placeholder="Ej. 450.00"
                      value={tier.unitPriceMxn}
                      onChange={(e) =>
                        setTiers((prev) =>
                          prev.map((t, i) => (i === idx ? { ...t, unitPriceMxn: e.target.value } : t))
                        )
                      }
                      className="font-numeric"
                    />
                  </div>
                  <div className="hidden sm:flex sm:col-span-1 justify-end pb-0.5">
                    {tiers.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => setTiers((prev) => prev.filter((_, i) => i !== idx))}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-[#B91C1C]" />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#57534E]">Modo de entrega</label>
              <Select
                value={fulfillmentMode}
                onChange={(e) => setFulfillmentMode(e.target.value as FulfillmentMode)}
              >
                <option value="WAREHOUSE_PICKUP">Retiro en bodega</option>
                <option value="CONSOLIDATED_SHIPPING">Envío consolidado (flete dividido)</option>
              </Select>
            </div>
            <div className="space-y-1 md:col-span-2">
              <label className="text-xs font-medium text-[#57534E]">Dirección de entrega o bodega</label>
              <Input required value={pickupAddress} onChange={(e) => setPickupAddress(e.target.value)} />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <div className="space-y-1">
              <label className="text-xs text-[#57534E]">Peso/u (kg)</label>
              <Input type="number" step="0.01" required value={unitWeightKg} onChange={(e) => setUnitWeightKg(e.target.value)} className="font-numeric" />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-[#57534E]">Vol./u (cm³)</label>
              <Input type="number" step="1" required value={unitVolumeCm3} onChange={(e) => setUnitVolumeCm3(e.target.value)} className="font-numeric" />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-[#57534E]">Máx tarima (kg)</label>
              <Input type="number" step="0.1" required value={containerMaxWeightKg} onChange={(e) => setContainerMaxWeightKg(e.target.value)} className="font-numeric" />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-[#57534E]">Máx tarima (cm³)</label>
              <Input type="number" step="10" required value={containerMaxVolumeCm3} onChange={(e) => setContainerMaxVolumeCm3(e.target.value)} className="font-numeric" />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-[#57534E]">Flete/tarima</label>
              <Input
                type="number"
                step="0.01"
                disabled={fulfillmentMode === "WAREHOUSE_PICKUP"}
                value={shippingCost}
                onChange={(e) => setShippingCost(e.target.value)}
                className="font-numeric"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-[#57534E]">Duración (hrs)</label>
              <Input type="number" min="1" max="720" required value={durationHours} onChange={(e) => setDurationHours(e.target.value)} className="font-numeric" />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#F3F1EC] pt-5">
            <label className="flex items-center gap-2 text-xs text-[#57534E] cursor-pointer">
              <input
                type="checkbox"
                checked={featured}
                onChange={(e) => setFeatured(e.target.checked)}
                className="accent-[#18181B]"
              />
              <span>
                Destacar al inicio del catálogo (<strong className="font-numeric text-[#18181B]">$199.00 MXN</strong>)
              </span>
            </label>
            <Button type="submit" variant="primary" size="lg" disabled={createBusy}>
              {createBusy ? "Publicando..." : "Publicar lote"}
            </Button>
          </div>
        </form>
      )}

      {/* TAB 3: BIN-PACKING DISPATCH PLAN */}
      {activeTab === "dispatch" && (
        <div className="space-y-5">
          {pools.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D5D0C7] bg-white p-10 text-center space-y-3">
              <p className="text-sm font-semibold text-[#18181B]">Aún no tienes lotes publicados</p>
              <p className="text-xs text-[#57534E]">
                Crea tu primer lote con escalones de precio por volumen para ver aquí el reparto de
                tarimas y emitir Vales QR.
              </p>
              <Button variant="primary" size="sm" onClick={() => setActiveTab("builder")}>
                <Plus className="h-4 w-4" />
                Publicar lote
              </Button>
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {pools.map((p) => {
              const selected = selectedDispatchPool?.id === p.id;
              return (
                <div
                  key={p.id}
                  onClick={() => setSelectedDispatchPoolId(p.id)}
                  className={cn(
                    "cursor-pointer rounded-2xl border p-4 space-y-3 transition-all",
                    selected
                      ? "border-[#18181B] bg-white shadow-[0_6px_20px_rgba(24,24,27,0.05)]"
                      : "border-[#E7E4DE] bg-white hover:border-[#D5D0C7]"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant={p.status === "OPEN" ? "heat" : "savings"}>
                      {p.status === "OPEN" ? "Abierto" : p.status}
                    </Badge>
                    <span className="font-numeric text-xs font-medium text-[#57534E]">
                      {p.currentQuantity} / {p.maxQuantityCap} u.
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-[#18181B] line-clamp-2">{p.title}</h3>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      to={`/pools/${p.id}`}
                      onClick={(e) => e.stopPropagation()}
                      className="text-xs font-medium text-[#18181B] underline"
                    >
                      Ver lote
                    </Link>
                    {p.status === "OPEN" && !p.featured && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleFeature(p.id);
                        }}
                      >
                        <Sparkles className="h-3 w-3 text-[#C2410C]" /> Destacar $199
                      </Button>
                    )}
                    {p.canForceSettle && (
                      <Button
                        size="sm"
                        variant="savings"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleSettle(p.id);
                        }}
                      >
                        Cerrar y emitir QR
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          )}

          {selectedDispatchPool && (
            <BinPackingVisualizer
              plan={selectedDispatchPool.packingPlan}
              fulfillmentMode={selectedDispatchPool.fulfillmentMode}
              unitLabel={selectedDispatchPool.unitLabel}
            />
          )}
        </div>
      )}
        </>
      )}
    </motion.div>
  );
}
