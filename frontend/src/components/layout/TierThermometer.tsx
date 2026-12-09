import { motion } from "motion/react";
import { Check } from "lucide-react";
import { cn, formatMxn } from "@/lib/utils";
import type { PriceTier } from "@/types/domain";

interface TierThermometerProps {
  tiers: PriceTier[];
  currentQuantity: number;
  projectedQuantity?: number;
  maxQuantityCap: number;
  unitLabel: string;
  unitsToNextTier: number | null;
  nextTierPriceDropMxn: number;
  pulseTierDrop?: boolean;
  compact?: boolean;
}

export function TierThermometer({
  tiers,
  currentQuantity,
  projectedQuantity,
  maxQuantityCap,
  unitLabel,
  unitsToNextTier,
  nextTierPriceDropMxn,
  pulseTierDrop = false,
  compact = false,
}: TierThermometerProps) {
  const sorted = [...tiers].sort((a, b) => a.minQuantity - b.minQuantity);
  const scaleMax = Math.max(
    maxQuantityCap,
    sorted.length > 0 ? sorted[sorted.length - 1].minQuantity : 1,
    1
  );

  const currentPct = Math.min(100, (currentQuantity / scaleMax) * 100);
  const projectedPct =
    projectedQuantity !== undefined
      ? Math.min(100, (projectedQuantity / scaleMax) * 100)
      : currentPct;

  const hasUnlockedAny = sorted.some((t) => currentQuantity >= t.minQuantity);

  return (
    <div className="space-y-2.5">
      {/* Top concise caption */}
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
        <span className="text-[#57534E]">
          <strong className="font-numeric font-semibold text-[#18181B]">
            {currentQuantity}
          </strong>{" "}
          de <span className="font-numeric">{maxQuantityCap}</span> {unitLabel}
          {projectedQuantity !== undefined && projectedQuantity > currentQuantity && (
            <span className="font-numeric ml-2 text-[#1D4ED8] font-medium">
              → {projectedQuantity} con tu pedido
            </span>
          )}
        </span>

        {unitsToNextTier && unitsToNextTier > 0 && nextTierPriceDropMxn > 0 ? (
          <span className="text-[#15803D] font-medium">
            Faltan <span className="font-numeric font-semibold">{unitsToNextTier}</span> para bajar{" "}
            <span className="font-numeric font-semibold">-{formatMxn(nextTierPriceDropMxn)}</span>
          </span>
        ) : hasUnlockedAny ? (
          <span className="text-[#15803D] font-medium">Mejor precio alcanzado</span>
        ) : null}
      </div>

      {/* Slim minimal progress track */}
      <div className="relative h-2 w-full overflow-hidden rounded-full bg-[#ECE9E2]">
        {projectedPct > currentPct && (
          <motion.div
            initial={false}
            animate={{ width: `${projectedPct}%` }}
            transition={{ type: "spring", stiffness: 240, damping: 28 }}
            className="absolute inset-y-0 left-0 rounded-full bg-[#1D4ED8]/25"
          />
        )}

        <motion.div
          initial={false}
          animate={{
            width: `${currentPct}%`,
            scaleY: pulseTierDrop ? 1.25 : 1,
          }}
          transition={{ type: "spring", stiffness: 240, damping: 28 }}
          className={cn(
            "relative h-full rounded-full",
            hasUnlockedAny ? "bg-[#15803D]" : "bg-[#C2410C]"
          )}
        />
      </div>

      {/* Detailed milestone steps (full mode only, keeps feed cards calm and uncluttered) */}
      {!compact && (
        <div
          className={cn(
            "grid gap-2 pt-1",
            sorted.length >= 3
              ? "grid-cols-1 sm:grid-cols-3"
              : sorted.length === 2
              ? "grid-cols-1 sm:grid-cols-2"
              : "grid-cols-1"
          )}
        >
          {sorted.map((tier) => {
            const unlocked = currentQuantity >= tier.minQuantity;
            const willUnlock =
              !unlocked && projectedQuantity !== undefined && projectedQuantity >= tier.minQuantity;
            return (
              <motion.div
                key={tier.id}
                layout
                className={cn(
                  "flex items-center justify-between rounded-xl border px-3 py-2.5 transition-colors",
                  unlocked
                    ? "border-[#15803D]/25 bg-[#EDF7F0]"
                    : willUnlock
                    ? "border-[#1D4ED8]/30 bg-[#EFF4FF]"
                    : "border-[#E7E4DE] bg-[#FAF9F7]"
                )}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={cn(
                      "flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-numeric font-semibold",
                      unlocked
                        ? "bg-[#15803D] text-white"
                        : willUnlock
                        ? "bg-[#1D4ED8] text-white"
                        : "bg-[#E7E4DE] text-[#57534E]"
                    )}
                  >
                    {unlocked ? <Check className="h-3 w-3" /> : tier.tierOrder}
                  </span>
                  <span className="font-numeric text-xs text-[#57534E] truncate">
                    {tier.minQuantity}+ u.
                  </span>
                </div>
                <span
                  className={cn(
                    "font-numeric text-xs font-semibold",
                    unlocked
                      ? "text-[#15803D]"
                      : willUnlock
                      ? "text-[#1D4ED8]"
                      : "text-[#18181B]"
                  )}
                >
                  {formatMxn(tier.unitPriceMxn)}
                </span>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
}
