package com.lotegrid.packing;

import com.lotegrid.packing.PackingModels.*;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

class PackingOptimizerServiceTest {

    private final PackingOptimizerService optimizer = new PackingOptimizerService();

    @Test
    void shouldPackWithFfdRespectingCombinedWeightAndVolumeAndReconcileFreightToExactCent() {
        UUID m1 = UUID.randomUUID();
        UUID m2 = UUID.randomUUID();
        UUID m3 = UUID.randomUUID();

        // Unit: 7.5 kg, 25,000 cm3 | Container max: 50 kg, 150,000 cm3 -> max by weight = 6, max by vol = 6
        // Demands: 5 + 4 + 3 = 12 units -> optimal FFD packs into exactly 2 containers (6 + 6)!
        PackingPlan plan = optimizer.optimize(
                new BigDecimal("7.500"),
                new BigDecimal("25000.00"),
                new BigDecimal("50.000"),
                new BigDecimal("150000.00"),
                new BigDecimal("333.33"),
                1,
                true,
                List.of(
                        new ParticipantDemand(m1, "Comercio A", 5, false),
                        new ParticipantDemand(m2, "Comercio B", 4, false),
                        new ParticipantDemand(m3, "Comercio C", 3, false)
                ),
                new BigDecimal("0.05")
        );

        assertThat(plan.containersUsed()).isEqualTo(2);
        assertThat(plan.totalShippingCostMxn()).isEqualByComparingTo("666.66");

        // Every container must stay within both weight AND volume caps
        for (PackedContainer c : plan.containers()) {
            assertThat(c.usedWeightKg()).isLessThanOrEqualTo(c.maxWeightKg());
            assertThat(c.usedVolumeCm3()).isLessThanOrEqualTo(c.maxVolumeCm3());
        }

        // Sum of proportional freights MUST equal totalShippingCostMxn to the exact cent
        BigDecimal sumFreight = plan.freightShares().stream()
                .map(ParticipantFreightShare::proportionalFreightMxn)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        assertThat(sumFreight).isEqualByComparingTo(plan.totalShippingCostMxn());
    }

    @Test
    void shouldRespectVolumeBottleneckWhenItemsAreLightButBulky() {
        UUID m1 = UUID.randomUUID();
        UUID m2 = UUID.randomUUID();

        // Very light (1 kg) but bulky (40,000 cm3) in 100,000 cm3 container -> max 2 units/container!
        // 5 total units -> needs ceil(5 / 2) = 3 containers
        PackingPlan plan = optimizer.optimize(
                new BigDecimal("1.000"),
                new BigDecimal("40000.00"),
                new BigDecimal("50.000"),
                new BigDecimal("100000.00"),
                new BigDecimal("250.00"),
                1,
                true,
                List.of(
                        new ParticipantDemand(m1, "Cafetería Uno", 3, true),
                        new ParticipantDemand(m2, "Cafetería Dos", 2, false)
                ),
                new BigDecimal("0.05")
        );

        assertThat(plan.maxUnitsPerContainer()).isEqualTo(2);
        assertThat(plan.containersUsed()).isEqualTo(3);
        assertThat(plan.totalShippingCostMxn()).isEqualByComparingTo("750.00");

        BigDecimal sumFreight = plan.freightShares().stream()
                .map(ParticipantFreightShare::proportionalFreightMxn)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        assertThat(sumFreight).isEqualByComparingTo("750.00");
    }

    @Test
    void shouldTrackIndivisiblePackSizeDivisionAccurately() {
        PackDivisionStatus incomplete = optimizer.computePackStatus(4, 14);
        assertThat(incomplete.completedPacks()).isEqualTo(3);
        assertThat(incomplete.remainderUnits()).isEqualTo(2);
        assertThat(incomplete.unitsToCompleteNextPack()).isEqualTo(2);
        assertThat(incomplete.packAligned()).isFalse();

        PackDivisionStatus aligned = optimizer.computePackStatus(4, 16);
        assertThat(aligned.completedPacks()).isEqualTo(4);
        assertThat(aligned.remainderUnits()).isEqualTo(0);
        assertThat(aligned.unitsToCompleteNextPack()).isEqualTo(0);
        assertThat(aligned.packAligned()).isTrue();
    }
}
