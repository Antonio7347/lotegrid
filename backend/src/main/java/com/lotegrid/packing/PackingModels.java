package com.lotegrid.packing;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

public final class PackingModels {

    private PackingModels() {}

    public record ParticipantDemand(
            UUID participantId,
            String label,
            int quantity,
            boolean hubHost
    ) {}

    public record ContainerAllocation(
            UUID participantId,
            String label,
            int units,
            BigDecimal weightKg,
            BigDecimal volumeCm3,
            BigDecimal sharePct
    ) {}

    public record PackedContainer(
            int containerNumber,
            BigDecimal usedWeightKg,
            BigDecimal maxWeightKg,
            BigDecimal usedVolumeCm3,
            BigDecimal maxVolumeCm3,
            BigDecimal weightUtilizationPct,
            BigDecimal volumeUtilizationPct,
            int totalUnits,
            List<ContainerAllocation> allocations
    ) {}

    public record ParticipantFreightShare(
            UUID participantId,
            String label,
            int quantity,
            BigDecimal weightKg,
            BigDecimal volumeCm3,
            BigDecimal proportionalFreightMxn,
            List<Integer> assignedContainers,
            boolean hubHost
    ) {}

    public record PackDivisionStatus(
            int packSize,
            int totalUnits,
            int completedPacks,
            int remainderUnits,
            int unitsToCompleteNextPack,
            boolean packAligned
    ) {}

    public record PackingPlan(
            int containersUsed,
            int maxUnitsPerContainer,
            BigDecimal totalWeightKg,
            BigDecimal totalVolumeCm3,
            BigDecimal totalShippingCostMxn,
            List<PackedContainer> containers,
            List<ParticipantFreightShare> freightShares,
            PackDivisionStatus packStatus
    ) {}
}
