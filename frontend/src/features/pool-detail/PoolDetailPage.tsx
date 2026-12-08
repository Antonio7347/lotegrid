import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { motion } from "motion/react";
import {
  ArrowLeft,
  BadgeCheck,
  CheckCircle2,
  MapPin,
  MessageSquare,
  Send,
  Sparkles,
  Store,
  Truck,
  Users,
  Warehouse,
} from "lucide-react";
import { poolsApi, supplierApi } from "@/api/endpoints";
import { stompManager } from "@/api/stomp";
import { useAuth } from "@/context/AuthContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { BinPackingVisualizer } from "@/components/layout/BinPackingVisualizer";
import { CountdownClock } from "@/components/layout/CountdownClock";
import { TemperatureControl } from "@/components/layout/TemperatureControl";
import { TierThermometer } from "@/components/layout/TierThermometer";
import { formatMxn, formatNumber, formatShortDate, getApiErrorMessage } from "@/lib/utils";
import type { CommentItem, PoolDetail, SimulationResponse } from "@/types/domain";

export function PoolDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, wallet, refreshWallet } = useAuth();
  const { push } = useToast();

  const [pool, setPool] = useState<PoolDetail | null>(null);
  const [loading, setLoading] = useState(true);

  const [quantity, setQuantity] = useState<number>(4);
  const [hubHost, setHubHost] = useState<boolean>(false);
  const [simulation, setSimulation] = useState<SimulationResponse | null>(null);
  const [simLoading, setSimLoading] = useState(false);

  const [joining, setJoining] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [pulseTierDrop, setPulseTierDrop] = useState(false);

  const [commentText, setCommentText] = useState("");
  const [commentBusy, setCommentBusy] = useState(false);

  const loadPool = useCallback(async () => {
    if (!id) return;
    try {
      const data = await poolsApi.detail(id);
      setPool(data);
      const remaining = Math.max(1, data.maxQuantityCap - data.currentQuantity);
      setQuantity((prev) => {
        if (data.unitsToNextTier && data.unitsToNextTier > 0 && data.unitsToNextTier <= remaining) {
          return prev === 4 ? data.unitsToNextTier : Math.min(prev, remaining);
        }
        return Math.min(Math.max(prev, 1), remaining);
      });
    } catch (err) {
      push("error", "No se encontró el lote", getApiErrorMessage(err));
      navigate("/");
    } finally {
      setLoading(false);
    }
  }, [id, navigate, push]);

  useEffect(() => {
    void loadPool();
  }, [loadPool]);

  useEffect(() => {
    if (!pool || pool.status !== "OPEN") return;
    const remaining = Math.max(0, pool.maxQuantityCap - pool.currentQuantity);
    if (remaining <= 0) return;
    const clampedQty = Math.min(Math.max(quantity, 1), remaining);

    const timer = window.setTimeout(() => {
      setSimLoading(true);
      void poolsApi
        .simulate(pool.id, clampedQty, hubHost)
        .then(setSimulation)
        .catch(() => {})
        .finally(() => setSimLoading(false));
    }, 100);

    return () => window.clearTimeout(timer);
  }, [pool, quantity, hubHost]);

  useEffect(() => {
    if (!id) return;
    return stompManager.subscribe<{
      type?: string;
      temperatureScore?: number;
      tierDropped?: boolean;
      currentUnitPriceMxn?: number;
      comment?: CommentItem;
    }>(`/topic/pools/${id}`, (event) => {
      if (event.type === "TEMPERATURE_UPDATED" && event.temperatureScore !== undefined) {
        setPool((prev) => (prev ? { ...prev, temperatureScore: event.temperatureScore! } : prev));
      } else if (event.type === "COMMENT_ADDED" && event.comment) {
        setPool((prev) => {
          if (!prev || prev.comments.some((c) => c.id === event.comment!.id)) return prev;
          return { ...prev, comments: [...prev.comments, event.comment!] };
        });
      } else if (
        event.type === "TIER_UNLOCKED" ||
        event.type === "PARTICIPATION_JOINED" ||
        event.type === "POOL_FUNDED" ||
        event.type === "POOL_FAILED_REFUNDED"
      ) {
        if (event.tierDropped) {
          setPulseTierDrop(true);
          window.setTimeout(() => setPulseTierDrop(false), 2000);
          push(
            "success",
            "Bajó el precio del lote",
            event.currentUnitPriceMxn
              ? `Nuevo precio vigente para todos: ${formatMxn(event.currentUnitPriceMxn)}.`
              : undefined
          );
        }
        void loadPool();
      }
    });
  }, [id, loadPool, push]);

  const handleVote = async (dir: 1 | -1) => {
    if (!pool) return;
    if (!user) {
      push("info", "Inicia sesión para votar");
      navigate("/auth");
      return;
    }
    try {
      const res = await poolsApi.vote(pool.id, dir);
      setPool((prev) =>
        prev ? { ...prev, temperatureScore: res.temperatureScore, userVote: res.userVote } : prev
      );
    } catch (err) {
      push("error", "No se pudo registrar el voto", getApiErrorMessage(err));
    }
  };

  const handleJoin = async () => {
    if (!pool) return;
    if (!user) {
      navigate("/auth");
      return;
    }
    setJoining(true);
    try {
      const updated = await poolsApi.join(pool.id, quantity, hubHost);
      setPool(updated);
      await refreshWallet();
      push(
        "success",
        "Pedido reservado en garantía",
        `Reservaste ${quantity} ${pool.unitLabel} a ${formatMxn(updated.currentUnitPriceMxn)}.`
      );
    } catch (err) {
      push("error", "No se pudo completar la reserva", getApiErrorMessage(err));
    } finally {
      setJoining(false);
    }
  };

  const handleComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pool || !commentText.trim()) return;
    setCommentBusy(true);
    try {
      const created = await poolsApi.comment(pool.id, commentText.trim());
      setPool((prev) => {
        if (!prev || prev.comments.some((c) => c.id === created.id)) return prev;
        return { ...prev, comments: [...prev.comments, created] };
      });
      setCommentText("");
    } catch (err) {
      push("error", "No se pudo publicar tu comentario", getApiErrorMessage(err));
    } finally {
      setCommentBusy(false);
    }
  };

  const handleAdoptLead = async () => {
    if (!pool) return;
    setActionBusy(true);
    try {
      const updated = await supplierApi.adoptLead(pool.id);
      setPool(updated);
      push("success", "Petición adoptada", "Ya eres el proveedor oficial de esta compra colectiva.");
    } catch (err) {
      push("error", "No se pudo adoptar la petición", getApiErrorMessage(err));
    } finally {
      setActionBusy(false);
    }
  };

  const handleForceSettle = async () => {
    if (!pool) return;
    setActionBusy(true);
    try {
      const updated = await supplierApi.settlePool(pool.id);
      setPool(updated);
      await refreshWallet();
      push(
        "success",
        "Lote cerrado y Vales QR emitidos",
        "Se devolvieron las diferencias de precio y se generaron los códigos QR."
      );
    } catch (err) {
      push("error", "No se pudo cerrar el lote", getApiErrorMessage(err));
    } finally {
      setActionBusy(false);
    }
  };

  const handleFeaturePool = async () => {
    if (!pool) return;
    setActionBusy(true);
    try {
      const updated = await supplierApi.featurePool(pool.id);
      setPool(updated);
      await refreshWallet();
      push("heat", "Lote destacado", "Se cobraron $199.00 MXN de tu saldo.");
    } catch (err) {
      push("error", "No se pudo destacar el lote", getApiErrorMessage(err));
    } finally {
      setActionBusy(false);
    }
  };

  if (loading || !pool) {
    return (
      <div className="space-y-4">
        <div className="h-44 animate-pulse rounded-2xl border border-[#E7E4DE] bg-white" />
        <div className="h-80 animate-pulse rounded-2xl border border-[#E7E4DE] bg-white" />
      </div>
    );
  }

  const remainingCap = Math.max(0, pool.maxQuantityCap - pool.currentQuantity);
  const canJoin =
    pool.status === "OPEN" &&
    remainingCap > 0 &&
    pool.supplierId !== null &&
    user?.role === "MERCHANT";
  const isOwnerSupplierOrAdmin =
    user && (user.role === "ADMIN" || (user.role === "SUPPLIER" && pool.supplierId === user.id));

  const displayedPackingPlan =
    pool.status === "OPEN" && simulation?.projectedPackingPlan
      ? simulation.projectedPackingPlan
      : pool.packingPlan;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      className="space-y-6"
    >
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#57534E] hover:text-[#18181B] transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver a explorar
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          {user && (user.role === "SUPPLIER" || user.role === "ADMIN") && !pool.supplierId && (
            <Button variant="primary" size="sm" disabled={actionBusy} onClick={() => void handleAdoptLead()}>
              <Store className="h-3.5 w-3.5" />
              Adoptar como proveedor
            </Button>
          )}
          {isOwnerSupplierOrAdmin && pool.status === "OPEN" && !pool.featured && (
            <Button variant="outline" size="sm" disabled={actionBusy} onClick={() => void handleFeaturePool()}>
              <Sparkles className="h-3.5 w-3.5 text-[#C2410C]" />
              Destacar ($199 MXN)
            </Button>
          )}
          {isOwnerSupplierOrAdmin && pool.canForceSettle && (
            <Button variant="savings" size="sm" disabled={actionBusy} onClick={() => void handleForceSettle()}>
              <CheckCircle2 className="h-3.5 w-3.5" />
              Cerrar lote y emitir QR
            </Button>
          )}
        </div>
      </div>

      {/* Main Layout */}
      <div className="grid gap-8 lg:grid-cols-12 items-start">
        {/* Left Column */}
        <div className="space-y-6 lg:col-span-7 xl:col-span-8">
          {/* Editorial Main Card */}
          <section className="rounded-2xl border border-[#E7E4DE] bg-white overflow-hidden">
            {pool.imageUrl && (
              <div className="h-60 sm:h-72 w-full overflow-hidden bg-[#F3F1EC]">
                <img
                  src={pool.imageUrl}
                  alt={pool.title}
                  className="h-full w-full object-cover"
                />
              </div>
            )}

            <div className="p-6 space-y-6">
              {/* Meta + Vote */}
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-2 flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="neutral">{pool.categoryName}</Badge>
                    {pool.status !== "OPEN" && (
                      <Badge variant={pool.status === "FUNDED" ? "savings" : "alert"}>
                        {pool.status === "FUNDED" ? "Fondeado" : pool.status}
                      </Badge>
                    )}
                    <CountdownClock deadlineAt={pool.deadlineAt} />
                  </div>

                  <h1 className="text-xl font-bold text-[#18181B] sm:text-2xl leading-snug">
                    {pool.title}
                  </h1>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-[#57534E]">
                    {pool.supplierBusinessName ? (
                      <span className="inline-flex items-center gap-1 font-medium text-[#18181B]">
                        {pool.supplierBusinessName}
                        {pool.supplierVerified && (
                          <BadgeCheck className="h-4 w-4 text-[#15803D]" />
                        )}
                      </span>
                    ) : (
                      <span className="text-[#1D4ED8] font-medium">
                        Propuesto por {pool.creatorBusinessName} · Esperando proveedor
                      </span>
                    )}
                    <span className="text-[#D5D0C7]">·</span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-[#8C857B]" />
                      {pool.pickupAddress}
                    </span>
                  </div>
                </div>

                <TemperatureControl
                  temperature={pool.temperatureScore}
                  userVote={pool.userVote}
                  onVote={handleVote}
                />
              </div>

              <p className="text-sm text-[#57534E] leading-relaxed">{pool.description}</p>

              {/* Full Interactive Tier Thermometer */}
              <div className="rounded-xl border border-[#F3F1EC] bg-[#FAF9F7] p-4">
                <TierThermometer
                  tiers={pool.priceTiers}
                  currentQuantity={pool.currentQuantity}
                  projectedQuantity={
                    pool.status === "OPEN" && simulation
                      ? simulation.projectedTotalQuantity
                      : undefined
                  }
                  maxQuantityCap={pool.maxQuantityCap}
                  unitLabel={pool.unitLabel}
                  unitsToNextTier={pool.unitsToNextTier}
                  nextTierPriceDropMxn={pool.nextTierPriceDropMxn}
                  pulseTierDrop={pulseTierDrop}
                />
              </div>

              {/* Quiet Specs Row */}
              <div className="grid grid-cols-2 gap-4 border-t border-[#F3F1EC] pt-5 text-xs sm:grid-cols-4">
                <div>
                  <span className="block text-[#8C857B]">Entrega</span>
                  <span className="mt-0.5 inline-flex items-center gap-1 font-medium text-[#18181B]">
                    {pool.fulfillmentMode === "CONSOLIDATED_SHIPPING" ? (
                      <>
                        <Truck className="h-3.5 w-3.5 text-[#57534E]" /> Envío consolidado
                      </>
                    ) : (
                      <>
                        <Warehouse className="h-3.5 w-3.5 text-[#57534E]" /> Retiro en bodega
                      </>
                    )}
                  </span>
                </div>
                <div>
                  <span className="block text-[#8C857B]">Peso por unidad</span>
                  <span className="font-numeric mt-0.5 block font-medium text-[#18181B]">
                    {formatNumber(pool.unitWeightKg, 2)} kg
                  </span>
                </div>
                <div>
                  <span className="block text-[#8C857B]">Capacidad tarima</span>
                  <span className="font-numeric mt-0.5 block font-medium text-[#18181B]">
                    {formatNumber(pool.containerMaxWeightKg, 0)} kg
                  </span>
                </div>
                <div>
                  <span className="block text-[#8C857B]">Flete por tarima</span>
                  <span className="font-numeric mt-0.5 block font-medium text-[#18181B]">
                    {pool.fulfillmentMode === "CONSOLIDATED_SHIPPING"
                      ? formatMxn(pool.shippingCostPerContainerMxn)
                      : "Sin costo"}
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* 2D Bin-Packing Visualizer */}
          <BinPackingVisualizer
            plan={displayedPackingPlan}
            fulfillmentMode={pool.fulfillmentMode}
            unitLabel={pool.unitLabel}
            highlightParticipantId={user?.id}
          />

          {/* Participants */}
          <section className="rounded-2xl border border-[#E7E4DE] bg-white overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#F3F1EC] px-6 py-4">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-[#57534E]" />
                <h3 className="text-sm font-semibold text-[#18181B]">
                  Negocios participando ({pool.participations.length})
                </h3>
              </div>
              <span className="font-numeric text-xs text-[#8C857B]">
                Mínimo {pool.minQuantityMoq} · Máximo {pool.maxQuantityCap}
              </span>
            </div>
            {pool.participations.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#8C857B]">
                Todavía no se suma ningún negocio. Puedes abrir el lote con tu pedido.
              </div>
            ) : (
              <div className="divide-y divide-[#F3F1EC]">
                {pool.participations.map((pp) => (
                  <div
                    key={pp.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-6 py-3.5 text-xs"
                  >
                    <div>
                      <p className="font-medium text-[#18181B]">{pp.merchantBusinessName}</p>
                      <p className="text-[#8C857B]">{pp.merchantCityZone}</p>
                    </div>
                    <div className="flex items-center gap-5">
                      <span className="font-numeric font-semibold text-[#18181B]">
                        {pp.quantity} u.
                      </span>
                      <span className="font-numeric text-[#57534E]">
                        {formatMxn(pp.lockedTotalMxn)}
                      </span>
                      {pp.refundedSavingsMxn > 0 && (
                        <span className="font-numeric font-medium text-[#15803D]">
                          +{formatMxn(pp.refundedSavingsMxn)} devueltos
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Comments */}
          <section className="rounded-2xl border border-[#E7E4DE] bg-white p-6 space-y-5">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-[#57534E]" />
              <h3 className="text-sm font-semibold text-[#18181B]">
                Conversación ({pool.comments.length})
              </h3>
            </div>

            <div className="space-y-3">
              {pool.comments.length === 0 ? (
                <p className="text-xs text-[#8C857B]">
                  Pregunta por calidad, fechas de entrega o coordina con otros comercios.
                </p>
              ) : (
                pool.comments.map((c) => (
                  <div key={c.id} className="rounded-xl bg-[#FAF9F7] p-4 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-[#18181B]">{c.authorBusinessName}</span>
                        {c.authorVerified && <BadgeCheck className="h-3.5 w-3.5 text-[#15803D]" />}
                        {c.authorRole === "SUPPLIER" && <Badge variant="heat">Proveedor</Badge>}
                      </div>
                      <span className="font-numeric text-[11px] text-[#8C857B]">
                        {formatShortDate(c.createdAt)}
                      </span>
                    </div>
                    <p className="text-sm text-[#57534E] leading-relaxed">{c.content}</p>
                  </div>
                ))
              )}
            </div>

            {user ? (
              <form onSubmit={(e) => void handleComment(e)} className="space-y-2.5 pt-2">
                <Textarea
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Escribe una duda o reseña para el grupo..."
                  className="min-h-[80px]"
                />
                <div className="flex justify-end">
                  <Button
                    type="submit"
                    variant="secondary"
                    size="sm"
                    disabled={commentBusy || !commentText.trim()}
                  >
                    <Send className="h-3.5 w-3.5" />
                    Comentar
                  </Button>
                </div>
              </form>
            ) : (
              <p className="text-xs text-[#8C857B]">
                <Link to="/auth" className="text-[#18181B] font-medium underline">
                  Inicia sesión
                </Link>{" "}
                para participar en la conversación.
              </p>
            )}
          </section>
        </div>

        {/* Right Sticky Order Card */}
        <aside className="lg:col-span-5 xl:col-span-4 lg:sticky lg:top-24">
          <div className="rounded-2xl border border-[#E7E4DE] bg-white p-6 space-y-5 shadow-[0_8px_30px_rgba(24,24,27,0.04)]">
            {/* Active Price Header */}
            <div className="space-y-1">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-numeric text-3xl font-bold text-[#18181B]">
                  {formatMxn(
                    pool.status === "OPEN" && simulation
                      ? simulation.projectedUnitPriceMxn
                      : pool.currentUnitPriceMxn
                  )}
                </span>
                <span className="font-numeric rounded-full bg-[#EDF7F0] px-2.5 py-0.5 text-xs font-semibold text-[#15803D]">
                  -{pool.savingsPctVsRetail}%
                </span>
              </div>
              <p className="text-xs text-[#8C857B]">
                por {pool.unitLabel} · menudeo{" "}
                <span className="font-numeric line-through">
                  {formatMxn(pool.retailReferencePriceMxn)}
                </span>
              </p>
            </div>

            {pool.status !== "OPEN" ? (
              <div className="rounded-xl bg-[#EDF7F0] p-4 text-xs text-[#15803D] space-y-2">
                <p className="font-semibold">Este lote cerró como {pool.status}.</p>
                {pool.myParticipation && (
                  <Link to="/wallet" className="inline-block underline font-medium">
                    Ver mi Vale QR en billetera →
                  </Link>
                )}
              </div>
            ) : (
              <>
                {/* Quantity Control */}
                <div className="space-y-3 border-t border-[#F3F1EC] pt-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[#57534E]">Tu cantidad</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                        className="h-8 w-8 rounded-lg border border-[#E7E4DE] bg-[#FAF9F7] font-numeric text-sm font-medium text-[#18181B] hover:bg-[#ECE9E2] cursor-pointer"
                      >
                        -
                      </button>
                      <span className="font-numeric min-w-[36px] text-center text-base font-semibold text-[#18181B]">
                        {quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => setQuantity((q) => Math.min(Math.max(remainingCap, 1), q + 1))}
                        className="h-8 w-8 rounded-lg border border-[#E7E4DE] bg-[#FAF9F7] font-numeric text-sm font-medium text-[#18181B] hover:bg-[#ECE9E2] cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  <input
                    type="range"
                    min={1}
                    max={Math.max(remainingCap, 1)}
                    value={Math.min(quantity, Math.max(remainingCap, 1))}
                    onChange={(e) => setQuantity(Number(e.target.value))}
                    className="w-full"
                  />

                  <div className="flex justify-between font-numeric text-[11px] text-[#8C857B]">
                    <span>1 u.</span>
                    <span>Quedan {remainingCap} disponibles</span>
                  </div>
                </div>

                {pool.fulfillmentMode === "CONSOLIDATED_SHIPPING" && (
                  <label className="flex items-start gap-2.5 rounded-xl bg-[#FAF9F7] p-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={hubHost}
                      onChange={(e) => setHubHost(e.target.checked)}
                      className="mt-0.5 accent-[#18181B]"
                    />
                    <span className="text-xs text-[#57534E] leading-relaxed">
                      <strong className="text-[#18181B]">Recibir la tarima en mi local (-5% flete)</strong>
                      <span className="block text-[11px] text-[#8C857B]">
                        Actúas como punto de entrega cercano para el grupo.
                      </span>
                    </span>
                  </label>
                )}

                {simulation?.triggersNewTier && (
                  <div className="rounded-xl bg-[#EDF7F0] px-3.5 py-2.5 text-xs font-medium text-[#15803D]">
                    Tu pedido desbloquea el nivel {simulation.newTierOrder} y baja el precio a{" "}
                    <span className="font-numeric font-semibold">
                      {formatMxn(simulation.projectedUnitPriceMxn)}
                    </span>{" "}
                    para todos.
                  </div>
                )}

                {/* Calm Line-Item Summary */}
                {simulation && (
                  <div className="space-y-2.5 border-t border-[#F3F1EC] pt-4 text-xs">
                    <div className="flex justify-between text-[#57534E]">
                      <span>
                        {simulation.requestedQuantity} ×{" "}
                        <span className="font-numeric">
                          {formatMxn(simulation.projectedUnitPriceMxn)}
                        </span>
                      </span>
                      <span className="font-numeric text-[#18181B]">
                        {formatMxn(simulation.subtotalToLockMxn)}
                      </span>
                    </div>
                    <div className="flex justify-between text-[#57534E]">
                      <span>Flete proporcional estimado</span>
                      <span className="font-numeric text-[#18181B]">
                        {formatMxn(simulation.estimatedFreightMxn)}
                      </span>
                    </div>
                    <div className="flex justify-between border-t border-[#F3F1EC] pt-2.5 text-sm font-semibold text-[#18181B]">
                      <span>Total en garantía Escrow</span>
                      <span className="font-numeric">
                        {simLoading ? "..." : formatMxn(simulation.totalToLockMxn)}
                      </span>
                    </div>

                    <div className="flex justify-between text-xs text-[#15803D]">
                      <span>Ahorro estimado vs. menudeo</span>
                      <span className="font-numeric font-semibold">
                        {formatMxn(simulation.netSavingsVsRetailMxn)}
                      </span>
                    </div>

                    {simulation.estimatedRefundIfNextTierMxn > 0 && (
                      <div className="flex justify-between text-[11px] text-[#57534E]">
                        <span>Si baja al siguiente nivel te reembolsamos</span>
                        <span className="font-numeric font-medium text-[#15803D]">
                          +{formatMxn(simulation.estimatedRefundIfNextTierMxn)}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {/* CTA */}
                {!user ? (
                  <Link to="/auth" className="block">
                    <Button variant="primary" size="lg" className="w-full">
                      Iniciar sesión para reservar
                    </Button>
                  </Link>
                ) : user.role !== "MERCHANT" ? (
                  <p className="rounded-xl bg-[#FAF9F7] p-3 text-xs text-[#57534E]">
                    Estás viendo este lote como <strong>{user.role}</strong>. Solo los comercios
                    reservan unidades.
                  </p>
                ) : !pool.supplierId ? (
                  <p className="rounded-xl bg-[#EFF4FF] p-3 text-xs text-[#1D4ED8]">
                    Esta propuesta espera que un proveedor mayorista la adopte para abrir reservas.
                  </p>
                ) : (
                  <div className="space-y-2">
                    <Button
                      variant="primary"
                      size="lg"
                      className="w-full"
                      disabled={!canJoin || joining}
                      onClick={() => void handleJoin()}
                    >
                      {joining
                        ? "Reservando..."
                        : pool.myParticipation
                        ? `Agregar ${quantity} unidades más`
                        : `Reservar ${quantity} unidades`}
                    </Button>
                    {wallet && (
                      <p className="text-center text-[11px] text-[#8C857B]">
                        Saldo disponible:{" "}
                        <span className="font-numeric font-medium text-[#18181B]">
                          {formatMxn(wallet.availableMxn)}
                        </span>
                      </p>
                    )}
                  </div>
                )}
              </>
            )}

            {pool.myParticipation && (
              <div className="rounded-xl bg-[#EFF4FF] p-3.5 text-xs text-[#1D4ED8] space-y-1">
                <p className="font-semibold">Ya participas en este lote</p>
                <p>
                  <span className="font-numeric font-semibold">{pool.myParticipation.quantity}</span>{" "}
                  {pool.unitLabel} ·{" "}
                  <span className="font-numeric font-semibold">
                    {formatMxn(pool.myParticipation.lockedTotalMxn)}
                  </span>{" "}
                  en garantía.
                </p>
              </div>
            )}
          </div>
        </aside>
      </div>
    </motion.div>
  );
}
