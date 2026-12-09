import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "motion/react";
import {
  BadgeCheck,
  MapPin,
  MessageSquare,
  Package,
  Plus,
  Search,
  Truck,
  Users,
  Warehouse,
} from "lucide-react";
import { poolsApi } from "@/api/endpoints";
import { stompManager } from "@/api/stomp";
import { useAuth } from "@/context/AuthContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { CountdownClock } from "@/components/layout/CountdownClock";
import { TemperatureControl } from "@/components/layout/TemperatureControl";
import { TierThermometer } from "@/components/layout/TierThermometer";
import { cn, formatMxn, getApiErrorMessage } from "@/lib/utils";
import type { CategoryItem, PoolFeedItem } from "@/types/domain";

const SORT_TABS = [
  { id: "hot", label: "Populares" },
  { id: "closing", label: "Por cerrar" },
  { id: "savings", label: "Mayor ahorro" },
  { id: "packs", label: "Por completar" },
] as const;

export function FeedPage() {
  const { user } = useAuth();
  const { push } = useToast();
  const navigate = useNavigate();

  const [sort, setSort] = useState<string>("hot");
  const [category, setCategory] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [search, setSearch] = useState<string>("");
  const [debouncedSearch, setDebouncedSearch] = useState<string>("");

  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [pools, setPools] = useState<PoolFeedItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    const id = window.setTimeout(() => setDebouncedSearch(search), 220);
    return () => window.clearTimeout(id);
  }, [search]);

  useEffect(() => {
    void poolsApi.categories().then(setCategories).catch(() => {});
  }, []);

  const loadFeed = useCallback(async () => {
    setLoading(true);
    try {
      const data = await poolsApi.feed({
        sort,
        category: category === "all" ? undefined : category,
        search: debouncedSearch || undefined,
        status: statusFilter,
      });
      setPools(data);
    } catch (err) {
      push("error", "No se pudieron cargar los lotes", getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [sort, category, debouncedSearch, statusFilter, push]);

  useEffect(() => {
    void loadFeed();
  }, [loadFeed]);

  useEffect(() => {
    return stompManager.subscribe<{
      poolId?: string;
      temperatureScore?: number;
      currentQuantity?: number;
      currentUnitPriceMxn?: number;
      savingsPctVsRetail?: number;
      unitsToNextTier?: number | null;
      nextTierPriceDropMxn?: number;
    }>("/topic/pools", (event) => {
      if (!event?.poolId) return;
      setPools((prev) =>
        prev.map((item) => {
          if (item.id !== event.poolId) return item;
          return {
            ...item,
            temperatureScore: event.temperatureScore ?? item.temperatureScore,
            currentQuantity: event.currentQuantity ?? item.currentQuantity,
            currentUnitPriceMxn: event.currentUnitPriceMxn ?? item.currentUnitPriceMxn,
            savingsPctVsRetail: event.savingsPctVsRetail ?? item.savingsPctVsRetail,
            unitsToNextTier:
              event.unitsToNextTier !== undefined ? event.unitsToNextTier : item.unitsToNextTier,
            nextTierPriceDropMxn: event.nextTierPriceDropMxn ?? item.nextTierPriceDropMxn,
          };
        })
      );
    });
  }, []);

  const handleVote = async (poolId: string, dir: 1 | -1) => {
    if (!user) {
      push("info", "Inicia sesión para votar", "Entra o crea una cuenta para votar en los lotes.");
      navigate("/auth");
      return;
    }
    try {
      const res = await poolsApi.vote(poolId, dir);
      setPools((prev) =>
        prev.map((p) =>
          p.id === poolId
            ? { ...p, temperatureScore: res.temperatureScore, userVote: res.userVote }
            : p
        )
      );
    } catch (err) {
      push("error", "No se pudo registrar tu voto", getApiErrorMessage(err));
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      className="space-y-8"
    >
      {/* Clean Editorial Header */}
      <header className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5 max-w-xl">
          <h1 className="text-2xl font-bold text-[#18181B] sm:text-3xl">
            Compras colectivas para negocios
          </h1>
          <p className="text-sm text-[#57534E] leading-relaxed">
            Únete con otros comercios para alcanzar mínimos de fábrica, bajar el precio por volumen
            y dividir el flete de forma justa.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {user?.role === "MERCHANT" && (
            <Link to="/community/new">
              <Button variant="primary">
                <Plus className="h-4 w-4" />
                Proponer lote
              </Button>
            </Link>
          )}
          {user?.role === "SUPPLIER" && (
            <Link to="/supplier/studio">
              <Button variant="primary">
                <Plus className="h-4 w-4" />
                Publicar lote
              </Button>
            </Link>
          )}
          {!user && (
            <Link to="/auth">
              <Button variant="primary">Iniciar sesión</Button>
            </Link>
          )}
        </div>
      </header>

      {/* Quiet Filter & Sort Bar */}
      <section className="space-y-4">
        <div className="flex flex-col gap-3 border-b border-[#E7E4DE] pb-3 md:flex-row md:items-center md:justify-between">
          {/* Underline Sort Tabs */}
          <div className="flex items-center gap-5 overflow-x-auto overflow-y-hidden">
            {SORT_TABS.map((tab) => {
              const active = sort === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSort(tab.id)}
                  className={cn(
                    "relative pb-2.5 -mb-3 text-sm font-medium whitespace-nowrap transition-colors cursor-pointer",
                    active ? "text-[#18181B]" : "text-[#8C857B] hover:text-[#18181B]"
                  )}
                >
                  {tab.label}
                  {active && (
                    <motion.div
                      layoutId="feedSortUnderline"
                      transition={{ type: "spring", stiffness: 420, damping: 34 }}
                      className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-[#18181B]"
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* Search & Status */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[210px]">
              <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#8C857B]" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar café, vasos, aceite..."
                className="pl-9 h-9 bg-white"
              />
            </div>
            <div className="inline-flex rounded-lg bg-[#F3F1EC] p-0.5 text-xs">
              {[
                { id: "ALL", label: "Todos" },
                { id: "OPEN", label: "Abiertos" },
                { id: "FUNDED", label: "Cerrados" },
              ].map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setStatusFilter(s.id)}
                  className={cn(
                    "rounded-md px-2.5 py-1.5 font-medium transition-colors cursor-pointer",
                    statusFilter === s.id
                      ? "bg-white text-[#18181B] shadow-[0_1px_2px_rgba(24,24,27,0.06)]"
                      : "text-[#57534E] hover:text-[#18181B]"
                  )}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Minimal Category Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCategory("all")}
            className={cn(
              "rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer",
              category === "all"
                ? "bg-[#18181B] text-white"
                : "bg-[#F3F1EC] text-[#57534E] hover:bg-[#ECE9E2] hover:text-[#18181B]"
            )}
          >
            Todas
          </button>
          {categories.map((cat) => (
            <button
              key={cat.slug}
              type="button"
              onClick={() => setCategory(cat.slug)}
              className={cn(
                "rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer",
                category === cat.slug
                  ? "bg-[#18181B] text-white"
                  : "bg-[#F3F1EC] text-[#57534E] hover:bg-[#ECE9E2] hover:text-[#18181B]"
              )}
            >
              {cat.name}
            </button>
          ))}
        </div>
      </section>

      {/* Product Cards Grid */}
      {loading ? (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div
              key={n}
              className="h-[380px] animate-pulse rounded-2xl border border-[#E7E4DE] bg-white"
            />
          ))}
        </div>
      ) : pools.length === 0 ? (
        <div className="rounded-2xl border border-[#E7E4DE] bg-white p-14 text-center space-y-2">
          <p className="text-base font-semibold text-[#18181B]">
            No encontramos lotes con esos filtros
          </p>
          <p className="text-sm text-[#57534E]">
            Prueba otra categoría o limpia el texto de búsqueda.
          </p>
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {pools.map((pool, idx) => (
            <motion.article
              key={pool.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.26,
                delay: Math.min(idx * 0.04, 0.24),
                ease: [0.22, 1, 0.36, 1],
              }}
              whileHover={{ y: -2 }}
              onClick={() => navigate(`/pools/${pool.id}`)}
              className="group cursor-pointer rounded-2xl border border-[#E7E4DE] bg-white hover:border-[#D5D0C7] hover:shadow-[0_12px_32px_rgba(24,24,27,0.06)] transition-all flex flex-col justify-between overflow-hidden"
            >
              <div>
                {/* Product Visual */}
                <div className="relative h-44 w-full overflow-hidden bg-[#F3F1EC]">
                  {pool.imageUrl ? (
                    <img
                      src={pool.imageUrl}
                      alt={pool.title}
                      loading="lazy"
                      className="h-full w-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-[#F3F1EC] text-[#8C857B] p-6 text-center">
                      <Package className="h-7 w-7 stroke-[1.5]" />
                      <span className="text-xs font-medium text-[#57534E]">
                        {pool.sourceType === "COMMUNITY_LEAD"
                          ? "Propuesta de la comunidad"
                          : pool.categoryName}
                      </span>
                    </div>
                  )}

                  {/* Single top-left status label (at most one!) */}
                  <div className="absolute left-3 top-3">
                    {pool.status !== "OPEN" ? (
                      <Badge variant={pool.status === "FUNDED" ? "savings" : "alert"}>
                        {pool.status === "FUNDED" ? "Fondeado" : pool.status}
                      </Badge>
                    ) : pool.featured ? (
                      <Badge variant="heat">Destacado</Badge>
                    ) : pool.sourceType === "COMMUNITY_LEAD" ? (
                      <Badge variant="escrow">Petición comunitaria</Badge>
                    ) : null}
                  </div>
                </div>

                {/* Card Body */}
                <div className="p-5 space-y-4">
                  {/* Supplier + Countdown */}
                  <div className="flex items-center justify-between gap-2 text-xs text-[#57534E]">
                    <span className="inline-flex items-center gap-1 truncate font-medium">
                      {pool.supplierBusinessName ? (
                        <>
                          {pool.supplierBusinessName}
                          {pool.supplierVerified && (
                            <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-[#15803D]" />
                          )}
                        </>
                      ) : (
                        <span>Por {pool.creatorBusinessName}</span>
                      )}
                    </span>
                    <CountdownClock deadlineAt={pool.deadlineAt} compact />
                  </div>

                  {/* Title */}
                  <h2 className="text-[15px] font-semibold leading-snug text-[#18181B] line-clamp-2 group-hover:text-[#C2410C] transition-colors">
                    {pool.title}
                  </h2>

                  {/* Price Comparison */}
                  <div className="space-y-0.5">
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <span className="font-numeric text-xl font-bold text-[#18181B]">
                        {formatMxn(pool.currentUnitPriceMxn)}
                      </span>
                      <span className="font-numeric text-xs text-[#8C857B] line-through">
                        {formatMxn(pool.retailReferencePriceMxn)}
                      </span>
                      <span className="font-numeric rounded-full bg-[#EDF7F0] px-2 py-0.5 text-[11px] font-semibold text-[#15803D]">
                        -{pool.savingsPctVsRetail}%
                      </span>
                    </div>
                    <p className="text-xs text-[#8C857B]">
                      por {pool.unitLabel}
                      {pool.bestTierPriceMxn < pool.currentUnitPriceMxn && (
                        <>
                          {" · "}baja hasta{" "}
                          <span className="font-numeric font-medium text-[#15803D]">
                            {formatMxn(pool.bestTierPriceMxn)}
                          </span>
                        </>
                      )}
                    </p>
                  </div>

                  {/* Slim Tier Progress */}
                  <TierThermometer
                    tiers={pool.priceTiers}
                    currentQuantity={pool.currentQuantity}
                    maxQuantityCap={pool.maxQuantityCap}
                    unitLabel={pool.unitLabel}
                    unitsToNextTier={pool.unitsToNextTier}
                    nextTierPriceDropMxn={pool.nextTierPriceDropMxn}
                    compact
                  />
                </div>
              </div>

              {/* Clean Footer */}
              <div className="flex items-center justify-between gap-2 border-t border-[#F3F1EC] px-5 py-3 text-xs text-[#57534E]">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="inline-flex items-center gap-1 truncate">
                    {pool.fulfillmentMode === "CONSOLIDATED_SHIPPING" ? (
                      <Truck className="h-3.5 w-3.5 shrink-0 text-[#8C857B]" />
                    ) : (
                      <Warehouse className="h-3.5 w-3.5 shrink-0 text-[#8C857B]" />
                    )}
                    <span className="truncate">
                      {pool.fulfillmentMode === "CONSOLIDATED_SHIPPING" ? "Envío" : "Bodega"}
                    </span>
                  </span>
                  <span className="font-numeric inline-flex items-center gap-1 text-[#8C857B]">
                    <Users className="h-3.5 w-3.5" />
                    {pool.participantCount}
                  </span>
                  <span className="font-numeric inline-flex items-center gap-1 text-[#8C857B]">
                    <MessageSquare className="h-3.5 w-3.5" />
                    {pool.commentCount}
                  </span>
                </div>

                <TemperatureControl
                  temperature={pool.temperatureScore}
                  userVote={pool.userVote}
                  onVote={(dir) => handleVote(pool.id, dir)}
                  size="sm"
                />
              </div>

              {/* Pack reminder strip only when indivisible */}
              {pool.packSize > 1 && pool.unitsToCompleteNextPack > 0 && (
                <div className="bg-[#FFF3EC] px-5 py-1.5 text-[11px] text-[#C2410C] flex items-center justify-between">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3 w-3" />
                    Caja cerrada ×{pool.packSize}
                  </span>
                  <span className="font-numeric font-medium">
                    Faltan {pool.unitsToCompleteNextPack} para cerrar paquete
                  </span>
                </div>
              )}
            </motion.article>
          ))}
        </div>
      )}
    </motion.div>
  );
}
