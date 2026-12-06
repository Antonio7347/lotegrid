package com.lotegrid.packing;

import com.lotegrid.packing.PackingModels.*;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.MathContext;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Service
public class PackingOptimizerService {

    private static final MathContext MC = MathContext.DECIMAL128;
    private static final BigDecimal HALF = new BigDecimal("0.5");
    private static final BigDecimal HUNDRED = new BigDecimal("100");

    public PackingPlan optimize(
            BigDecimal unitWeightKg,
            BigDecimal unitVolumeCm3,
            BigDecimal containerMaxWeightKg,
            BigDecimal containerMaxVolumeCm3,
            BigDecimal shippingCostPerContainerMxn,
            int packSize,
            boolean consolidatedShipping,
            List<ParticipantDemand> rawDemands,
            BigDecimal hubHostDiscountRate
    ) {
        int safePackSize = Math.max(packSize, 1);
        List<ParticipantDemand> demands = rawDemands == null ? List.of()
                : rawDemands.stream().filter(d -> d.quantity() > 0).toList();

        int totalUnits = demands.stream().mapToInt(ParticipantDemand::quantity).sum();
        PackDivisionStatus packStatus = computePackStatus(safePackSize, totalUnits);

        int maxByWeight = containerMaxWeightKg.divide(unitWeightKg, 0, RoundingMode.FLOOR).intValue();
        int maxByVolume = containerMaxVolumeCm3.divide(unitVolumeCm3, 0, RoundingMode.FLOOR).intValue();
        int maxUnitsPerContainer = Math.max(1, Math.min(maxByWeight, maxByVolume));

        if (totalUnits == 0) {
            return new PackingPlan(
                    0,
                    maxUnitsPerContainer,
                    BigDecimal.ZERO.setScale(3, RoundingMode.HALF_UP),
                    BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP),
                    BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP),
                    List.of(),
                    List.of(),
                    packStatus
            );
        }

        // Sort demands descending by composite weight/volume pressure (First-Fit Decreasing)
        List<ParticipantDemand> sorted = new ArrayList<>(demands);
        sorted.sort(Comparator.comparing((ParticipantDemand d) -> {
            BigDecimal wRatio = unitWeightKg.multiply(BigDecimal.valueOf(d.quantity()))
                    .divide(containerMaxWeightKg, MC);
            BigDecimal vRatio = unitVolumeCm3.multiply(BigDecimal.valueOf(d.quantity()))
                    .divide(containerMaxVolumeCm3, MC);
            return wRatio.max(vRatio);
        }).reversed().thenComparing(Comparator.comparingInt(ParticipantDemand::quantity).reversed()));

        // Run whole-block FFD first (avoids unnecessary splitting of a merchant's units)
        List<MutableBin> wholeBlockBins = packWholeBlockFfd(
                sorted, unitWeightKg, unitVolumeCm3, containerMaxWeightKg, containerMaxVolumeCm3, maxUnitsPerContainer
        );

        int theoreticalMinBins = (int) Math.ceil((double) totalUnits / maxUnitsPerContainer);
        List<MutableBin> chosenBins = wholeBlockBins.size() <= theoreticalMinBins
                ? wholeBlockBins
                : packUnitSplittableFfd(sorted, unitWeightKg, unitVolumeCm3, containerMaxWeightKg, containerMaxVolumeCm3);

        int containersUsed = chosenBins.size();
        BigDecimal totalWeightKg = unitWeightKg.multiply(BigDecimal.valueOf(totalUnits)).setScale(3, RoundingMode.HALF_UP);
        BigDecimal totalVolumeCm3 = unitVolumeCm3.multiply(BigDecimal.valueOf(totalUnits)).setScale(2, RoundingMode.HALF_UP);
        BigDecimal totalShippingCost = consolidatedShipping
                ? shippingCostPerContainerMxn.multiply(BigDecimal.valueOf(containersUsed)).setScale(2, RoundingMode.HALF_UP)
                : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);

        Map<UUID, Set<Integer>> participantContainers = new LinkedHashMap<>();
        List<PackedContainer> packedContainers = new ArrayList<>();

        for (int i = 0; i < chosenBins.size(); i++) {
            MutableBin bin = chosenBins.get(i);
            int containerNo = i + 1;
            BigDecimal weightUtil = bin.usedWeightKg.multiply(HUNDRED)
                    .divide(containerMaxWeightKg, 1, RoundingMode.HALF_UP)
                    .min(HUNDRED);
            BigDecimal volumeUtil = bin.usedVolumeCm3.multiply(HUNDRED)
                    .divide(containerMaxVolumeCm3, 1, RoundingMode.HALF_UP)
                    .min(HUNDRED);

            List<ContainerAllocation> allocations = new ArrayList<>();
            for (BinSlice slice : bin.slices.values()) {
                participantContainers.computeIfAbsent(slice.participantId, k -> new LinkedHashSet<>()).add(containerNo);
                BigDecimal w = unitWeightKg.multiply(BigDecimal.valueOf(slice.units)).setScale(3, RoundingMode.HALF_UP);
                BigDecimal v = unitVolumeCm3.multiply(BigDecimal.valueOf(slice.units)).setScale(2, RoundingMode.HALF_UP);
                BigDecimal sharePct = BigDecimal.valueOf(slice.units).multiply(HUNDRED)
                        .divide(BigDecimal.valueOf(maxUnitsPerContainer), 1, RoundingMode.HALF_UP)
                        .min(HUNDRED);
                allocations.add(new ContainerAllocation(slice.participantId, slice.label, slice.units, w, v, sharePct));
            }

            packedContainers.add(new PackedContainer(
                    containerNo,
                    bin.usedWeightKg.setScale(3, RoundingMode.HALF_UP),
                    containerMaxWeightKg.setScale(3, RoundingMode.HALF_UP),
                    bin.usedVolumeCm3.setScale(2, RoundingMode.HALF_UP),
                    containerMaxVolumeCm3.setScale(2, RoundingMode.HALF_UP),
                    weightUtil,
                    volumeUtil,
                    bin.totalUnits,
                    allocations
            ));
        }

        List<ParticipantFreightShare> freightShares = computeProportionalFreight(
                demands,
                unitWeightKg,
                unitVolumeCm3,
                totalWeightKg,
                totalVolumeCm3,
                totalShippingCost,
                participantContainers,
                hubHostDiscountRate != null ? hubHostDiscountRate : BigDecimal.ZERO
        );

        return new PackingPlan(
                containersUsed,
                maxUnitsPerContainer,
                totalWeightKg,
                totalVolumeCm3,
                totalShippingCost,
                packedContainers,
                freightShares,
                packStatus
        );
    }

    public PackDivisionStatus computePackStatus(int packSize, int totalUnits) {
        int safePackSize = Math.max(packSize, 1);
        int completedPacks = totalUnits / safePackSize;
        int remainder = totalUnits % safePackSize;
        int unitsToNext = remainder == 0 ? 0 : (safePackSize - remainder);
        return new PackDivisionStatus(safePackSize, totalUnits, completedPacks, remainder, unitsToNext, remainder == 0);
    }

    private List<MutableBin> packWholeBlockFfd(
            List<ParticipantDemand> sorted,
            BigDecimal unitWeightKg,
            BigDecimal unitVolumeCm3,
            BigDecimal maxW,
            BigDecimal maxV,
            int maxUnitsPerContainer
    ) {
        List<MutableBin> bins = new ArrayList<>();
        for (ParticipantDemand d : sorted) {
            int remaining = d.quantity();
            while (remaining > 0) {
                int chunk = Math.min(remaining, maxUnitsPerContainer);
                BigDecimal chunkW = unitWeightKg.multiply(BigDecimal.valueOf(chunk));
                BigDecimal chunkV = unitVolumeCm3.multiply(BigDecimal.valueOf(chunk));

                MutableBin target = null;
                for (MutableBin bin : bins) {
                    if (bin.canFit(chunkW, chunkV, maxW, maxV)) {
                        target = bin;
                        break;
                    }
                }
                if (target == null) {
                    target = new MutableBin();
                    bins.add(target);
                }
                target.add(d.participantId(), d.label(), chunk, chunkW, chunkV);
                remaining -= chunk;
            }
        }
        return bins;
    }

    private List<MutableBin> packUnitSplittableFfd(
            List<ParticipantDemand> sorted,
            BigDecimal unitWeightKg,
            BigDecimal unitVolumeCm3,
            BigDecimal maxW,
            BigDecimal maxV
    ) {
        List<MutableBin> bins = new ArrayList<>();
        for (ParticipantDemand d : sorted) {
            int remaining = d.quantity();
            // Fill existing bins first-fit by as many units as can fit
            for (MutableBin bin : bins) {
                if (remaining == 0) break;
                int fitUnits = bin.maxAdditionalUnits(unitWeightKg, unitVolumeCm3, maxW, maxV);
                if (fitUnits > 0) {
                    int take = Math.min(remaining, fitUnits);
                    bin.add(
                            d.participantId(),
                            d.label(),
                            take,
                            unitWeightKg.multiply(BigDecimal.valueOf(take)),
                            unitVolumeCm3.multiply(BigDecimal.valueOf(take))
                    );
                    remaining -= take;
                }
            }
            while (remaining > 0) {
                MutableBin fresh = new MutableBin();
                int fitUnits = Math.max(1, fresh.maxAdditionalUnits(unitWeightKg, unitVolumeCm3, maxW, maxV));
                int take = Math.min(remaining, fitUnits);
                fresh.add(
                        d.participantId(),
                        d.label(),
                        take,
                        unitWeightKg.multiply(BigDecimal.valueOf(take)),
                        unitVolumeCm3.multiply(BigDecimal.valueOf(take))
                );
                bins.add(fresh);
                remaining -= take;
            }
        }
        return bins;
    }

    private List<ParticipantFreightShare> computeProportionalFreight(
            List<ParticipantDemand> demands,
            BigDecimal unitWeightKg,
            BigDecimal unitVolumeCm3,
            BigDecimal totalWeightKg,
            BigDecimal totalVolumeCm3,
            BigDecimal totalShippingCost,
            Map<UUID, Set<Integer>> participantContainers,
            BigDecimal hubHostDiscountRate
    ) {
        if (demands.isEmpty()) return List.of();

        // Compute raw composite share: 0.5 * (weight_i / totalWeight) + 0.5 * (volume_i / totalVolume)
        List<BigDecimal> effectiveWeights = new ArrayList<>(demands.size());
        BigDecimal sumEffective = BigDecimal.ZERO;
        boolean applyHubDiscount = demands.size() > 1 && hubHostDiscountRate.compareTo(BigDecimal.ZERO) > 0;

        for (ParticipantDemand d : demands) {
            BigDecimal w_i = unitWeightKg.multiply(BigDecimal.valueOf(d.quantity()));
            BigDecimal v_i = unitVolumeCm3.multiply(BigDecimal.valueOf(d.quantity()));
            BigDecimal wShare = w_i.divide(totalWeightKg, MC);
            BigDecimal vShare = v_i.divide(totalVolumeCm3, MC);
            BigDecimal composite = HALF.multiply(wShare, MC).add(HALF.multiply(vShare, MC), MC);
            if (applyHubDiscount && d.hubHost()) {
                composite = composite.multiply(BigDecimal.ONE.subtract(hubHostDiscountRate), MC);
            }
            effectiveWeights.add(composite);
            sumEffective = sumEffective.add(composite, MC);
        }

        BigDecimal[] roundedShares = new BigDecimal[demands.size()];
        BigDecimal[] remainders = new BigDecimal[demands.size()];
        BigDecimal runningSum = BigDecimal.ZERO;

        for (int i = 0; i < demands.size(); i++) {
            if (totalShippingCost.compareTo(BigDecimal.ZERO) == 0 || sumEffective.compareTo(BigDecimal.ZERO) == 0) {
                roundedShares[i] = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
                remainders[i] = BigDecimal.ZERO;
            } else {
                BigDecimal exact = totalShippingCost.multiply(effectiveWeights.get(i), MC).divide(sumEffective, MC);
                BigDecimal floored = exact.setScale(2, RoundingMode.FLOOR);
                roundedShares[i] = floored;
                remainders[i] = exact.subtract(floored, MC);
                runningSum = runningSum.add(floored);
            }
        }

        // Largest-remainder cent distribution ensures exact sum to the cent!
        if (totalShippingCost.compareTo(BigDecimal.ZERO) > 0) {
            BigDecimal diff = totalShippingCost.subtract(runningSum).setScale(2, RoundingMode.HALF_UP);
            int remainingCents = diff.movePointRight(2).intValueExact();
            List<Integer> order = new ArrayList<>();
            for (int i = 0; i < demands.size(); i++) order.add(i);
            order.sort((a, b) -> remainders[b].compareTo(remainders[a]));
            BigDecimal oneCent = new BigDecimal("0.01");
            for (int k = 0; k < remainingCents; k++) {
                int idx = order.get(k % order.size());
                roundedShares[idx] = roundedShares[idx].add(oneCent);
            }
        }

        List<ParticipantFreightShare> result = new ArrayList<>(demands.size());
        for (int i = 0; i < demands.size(); i++) {
            ParticipantDemand d = demands.get(i);
            BigDecimal w_i = unitWeightKg.multiply(BigDecimal.valueOf(d.quantity())).setScale(3, RoundingMode.HALF_UP);
            BigDecimal v_i = unitVolumeCm3.multiply(BigDecimal.valueOf(d.quantity())).setScale(2, RoundingMode.HALF_UP);
            List<Integer> containers = new ArrayList<>(participantContainers.getOrDefault(d.participantId(), Set.of()));
            result.add(new ParticipantFreightShare(
                    d.participantId(),
                    d.label(),
                    d.quantity(),
                    w_i,
                    v_i,
                    roundedShares[i].setScale(2, RoundingMode.HALF_UP),
                    containers,
                    d.hubHost()
            ));
        }
        return result;
    }

    private static class MutableBin {
        BigDecimal usedWeightKg = BigDecimal.ZERO;
        BigDecimal usedVolumeCm3 = BigDecimal.ZERO;
        int totalUnits = 0;
        final Map<UUID, BinSlice> slices = new LinkedHashMap<>();

        boolean canFit(BigDecimal addW, BigDecimal addV, BigDecimal maxW, BigDecimal maxV) {
            return usedWeightKg.add(addW).compareTo(maxW) <= 0
                    && usedVolumeCm3.add(addV).compareTo(maxV) <= 0;
        }

        int maxAdditionalUnits(BigDecimal unitW, BigDecimal unitV, BigDecimal maxW, BigDecimal maxV) {
            BigDecimal remW = maxW.subtract(usedWeightKg);
            BigDecimal remV = maxV.subtract(usedVolumeCm3);
            if (remW.compareTo(BigDecimal.ZERO) <= 0 || remV.compareTo(BigDecimal.ZERO) <= 0) return 0;
            int byW = remW.divide(unitW, 0, RoundingMode.FLOOR).intValue();
            int byV = remV.divide(unitV, 0, RoundingMode.FLOOR).intValue();
            return Math.max(0, Math.min(byW, byV));
        }

        void add(UUID participantId, String label, int units, BigDecimal addW, BigDecimal addV) {
            this.usedWeightKg = this.usedWeightKg.add(addW);
            this.usedVolumeCm3 = this.usedVolumeCm3.add(addV);
            this.totalUnits += units;
            slices.compute(participantId, (id, existing) -> {
                if (existing == null) return new BinSlice(participantId, label, units);
                existing.units += units;
                return existing;
            });
        }
    }

    private static class BinSlice {
        final UUID participantId;
        final String label;
        int units;

        BinSlice(UUID participantId, String label, int units) {
            this.participantId = participantId;
            this.label = label;
            this.units = units;
        }
    }
}
