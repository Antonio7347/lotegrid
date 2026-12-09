import { motion } from "motion/react";
import { Box, Truck } from "lucide-react";
import { cn, formatMxn, formatNumber } from "@/lib/utils";
import type { FulfillmentMode, PackingPlan } from "@/types/domain";

const BLOCK_STYLES = [
  { bg: "bg-[#E7EFEA]", border: "border-[#B8D4C2]", text: "text-[#14532D]" },
  { bg: "bg-[#FBECE5]", border: "border-[#F0C4AE]", text: "text-[#9A3412]" },
  { bg: "bg-[#E8EEF9]", border: "border-[#BFCFEF]", text: "text-[#1E3A8A]" },
  { bg: "bg-[#F4EFE4]", border: "border-[#DFD2B8]", text: "text-[#713F12]" },
  { bg: "bg-[#F3E8EE]", border: "border-[#DFC2D1]", text: "text-[#831843]" },
];

interface BinPackingVisualizerProps {
  plan: PackingPlan;
  fulfillmentMode: FulfillmentMode;
  unitLabel: string;
  highlightParticipantId?: string;
}

export function BinPackingVisualizer({
  plan,
  fulfillmentMode,
  unitLabel,
  highlightParticipantId,
}: BinPackingVisualizerProps) {
  const colorMap = new Map<string, (typeof BLOCK_STYLES)[number]>();
  plan.freightShares.forEach((share, idx) => {
    colorMap.set(share.participantId, BLOCK_STYLES[idx % BLOCK_STYLES.length]);
  });

  const { packStatus } = plan;

  return (
    <section className="rounded-2xl border border-[#E7E4DE] bg-white overflow-hidden">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F3F1EC] px-6 py-4">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <Box className="h-4 w-4 text-[#57534E]" />
            <h3 className="text-sm font-semibold text-[#18181B]">
              Reparto de empaque y flete
            </h3>
          </div>
          <p className="text-xs text-[#57534E]">
            {fulfillmentMode === "CONSOLIDATED_SHIPPING"
              ? "Calculado con empaquetado óptimo por peso y volumen (50% peso, 50% volumen)"
              : "Distribución en bodega y control de cajas cerradas"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs">
          <div>
            <span className="text-[#8C857B]">Tarimas </span>
            <span className="font-numeric font-semibold text-[#18181B]">{plan.containersUsed}</span>
          </div>
          <div>
            <span className="text-[#8C857B]">Peso total </span>
            <span className="font-numeric font-semibold text-[#18181B]">
              {formatNumber(plan.totalWeightKg, 1)} kg
            </span>
          </div>
          {fulfillmentMode === "CONSOLIDATED_SHIPPING" && (
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#EFF4FF] px-3 py-1 text-[#1D4ED8] font-medium">
              <Truck className="h-3.5 w-3.5" />
              <span className="font-numeric">{formatMxn(plan.totalShippingCostMxn)}</span>
            </div>
          )}
        </div>
      </div>

      {/* Indivisible pack size bar */}
      {packStatus.packSize > 1 && (
        <div className="border-b border-[#F3F1EC] bg-[#FAF9F7] px-6 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-[#57534E]">
              Paquete indivisible de <strong className="font-numeric text-[#18181B]">{packStatus.packSize}</strong> unidades
            </span>
            <span
              className={cn(
                "font-medium",
                packStatus.packAligned ? "text-[#15803D]" : "text-[#C2410C]"
              )}
            >
              {packStatus.packAligned
                ? `${packStatus.completedPacks} paquetes completos`
                : `Faltan ${packStatus.unitsToCompleteNextPack} para cerrar el paquete #${packStatus.completedPacks + 1}`}
            </span>
          </div>
          <div className="mt-2 grid grid-cols-4 gap-1.5 sm:grid-cols-8">
            {Array.from({ length: packStatus.packSize }).map((_, idx) => {
              const filled =
                packStatus.packAligned && packStatus.totalUnits > 0
                  ? true
                  : idx < packStatus.remainderUnits;
              return (
                <div
                  key={idx}
                  className={cn(
                    "h-2 rounded-full transition-colors",
                    filled ? "bg-[#15803D]" : "bg-[#E7E4DE]"
                  )}
                />
              );
            })}
          </div>
        </div>
      )}

      {/* 2D Containers Grid */}
      <div className="p-6 bg-[#FAF9F7]/60">
        {plan.containers.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#D5D0C7] bg-white p-8 text-center text-xs text-[#57534E]">
            Ajusta tu cantidad en la calculadora para ver cómo se distribuyen las cajas y el flete.
          </div>
        ) : (
          <div className="grid gap-3.5 md:grid-cols-2">
            {plan.containers.map((container) => (
              <motion.div
                key={container.containerNumber}
                layout
                transition={{ type: "spring", stiffness: 280, damping: 28 }}
                className="rounded-xl border border-[#E7E4DE] bg-white p-4 space-y-3"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#18181B]">
                    Tarima #{container.containerNumber}
                  </span>
                  <span className="font-numeric text-[#57534E]">
                    {container.totalUnits} / {plan.maxUnitsPerContainer} {unitLabel}
                  </span>
                </div>

                {/* Proportional Allocation Blocks */}
                <div className="flex h-12 w-full gap-1.5 rounded-lg bg-[#F3F1EC] p-1">
                  {container.allocations.map((alloc) => {
                    const style = colorMap.get(alloc.participantId) ?? BLOCK_STYLES[0];
                    const isMine =
                      highlightParticipantId === alloc.participantId ||
                      alloc.label.includes("Simulación") ||
                      alloc.label.includes("(Tú)");
                    const widthPct = Math.max(
                      10,
                      (alloc.units / Math.max(plan.maxUnitsPerContainer, 1)) * 100
                    );
                    return (
                      <motion.div
                        key={`${container.containerNumber}-${alloc.participantId}`}
                        layout
                        transition={{ type: "spring", stiffness: 300, damping: 28 }}
                        style={{ width: `${widthPct}%` }}
                        title={`${alloc.label}: ${alloc.units} u. (${alloc.weightKg} kg)`}
                        className={cn(
                          "flex flex-col items-center justify-center rounded-md border px-1.5 overflow-hidden",
                          style.bg,
                          style.border,
                          isMine && "ring-1.5 ring-[#18181B]"
                        )}
                      >
                        <span className={cn("font-numeric text-xs font-semibold leading-none", style.text)}>
                          {alloc.units}u
                        </span>
                        <span className="mt-0.5 max-w-full truncate text-[10px] text-[#57534E]">
                          {alloc.label.split(" ")[0]}
                        </span>
                      </motion.div>
                    );
                  })}
                  {container.totalUnits < plan.maxUnitsPerContainer && (
                    <div className="flex flex-1 items-center justify-center rounded-md border border-dashed border-[#D5D0C7] text-[10px] font-numeric text-[#8C857B]">
                      +{plan.maxUnitsPerContainer - container.totalUnits}
                    </div>
                  )}
                </div>

                {/* Calm Weight & Volume Bars */}
                <div className="grid grid-cols-2 gap-3 text-[11px]">
                  <div>
                    <div className="flex justify-between text-[#57534E]">
                      <span>Peso</span>
                      <span className="font-numeric text-[#18181B]">
                        {formatNumber(container.usedWeightKg, 1)} / {formatNumber(container.maxWeightKg, 0)} kg
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 rounded-full bg-[#ECE9E2] overflow-hidden">
                      <motion.div
                        layout
                        style={{ width: `${Math.min(100, container.weightUtilizationPct)}%` }}
                        className="h-full rounded-full bg-[#18181B]"
                      />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-[#57534E]">
                      <span>Volumen</span>
                      <span className="font-numeric text-[#18181B]">
                        {formatNumber(container.volumeUtilizationPct, 0)}%
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 rounded-full bg-[#ECE9E2] overflow-hidden">
                      <motion.div
                        layout
                        style={{ width: `${Math.min(100, container.volumeUtilizationPct)}%` }}
                        className="h-full rounded-full bg-[#57534E]"
                      />
                    </div>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </div>

      {/* Freight Share Table */}
      {plan.freightShares.length > 0 && (
        <div className="border-t border-[#F3F1EC] overflow-x-auto">
          <table className="w-full min-w-[540px] text-left text-xs">
            <thead>
              <tr className="border-b border-[#F3F1EC] text-[11px] text-[#8C857B]">
                <th className="px-6 py-3 font-medium">Negocio</th>
                <th className="px-3 py-3 font-medium text-right whitespace-nowrap">Unidades</th>
                <th className="px-3 py-3 font-medium text-right whitespace-nowrap">Peso</th>
                <th className="px-3 py-3 font-medium text-center whitespace-nowrap">Tarima</th>
                <th className="px-6 py-3 font-medium text-right whitespace-nowrap">Flete justo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3F1EC]">
              {plan.freightShares.map((share) => {
                const style = colorMap.get(share.participantId) ?? BLOCK_STYLES[0];
                return (
                  <tr key={share.participantId} className="hover:bg-[#FAF9F7]">
                    <td className="px-6 py-3 font-medium text-[#18181B]">
                      <div className="flex items-center gap-2">
                        <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full border", style.bg, style.border)} />
                        <span>{share.label}</span>
                        {share.hubHost && (
                          <span className="rounded-full bg-[#EDF7F0] px-2 py-0.5 text-[10px] font-medium text-[#15803D] whitespace-nowrap">
                            Anfitrión -5%
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="font-numeric px-3 py-3 text-right text-[#18181B] whitespace-nowrap">{share.quantity}</td>
                    <td className="font-numeric px-3 py-3 text-right text-[#57534E] whitespace-nowrap">
                      {formatNumber(share.weightKg, 1)} kg
                    </td>
                    <td className="font-numeric px-3 py-3 text-center text-[#57534E] whitespace-nowrap">
                      {share.assignedContainers.map((c) => `#${c}`).join(", ")}
                    </td>
                    <td className="font-numeric px-6 py-3 text-right font-semibold text-[#18181B] whitespace-nowrap">
                      {formatMxn(share.proportionalFreightMxn)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
