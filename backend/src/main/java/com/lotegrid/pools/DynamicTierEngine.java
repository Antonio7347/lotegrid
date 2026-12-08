package com.lotegrid.pools;

import com.lotegrid.common.DomainException;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;

@Service
public class DynamicTierEngine {

    public record TierEvaluation(
            BigDecimal activeUnitPriceMxn,
            int activeTierOrder,
            BigDecimal bestTierPriceMxn,
            BigDecimal savingsPctVsRetail,
            Integer nextTierOrder,
            Integer nextTierMinQuantity,
            BigDecimal nextTierUnitPriceMxn,
            Integer unitsToNextTier,
            BigDecimal nextTierPriceDropMxn
    ) {}

    public TierEvaluation evaluate(
            BigDecimal retailReferencePriceMxn,
            List<PoolPriceTier> rawTiers,
            int totalQuantity
    ) {
        if (rawTiers == null || rawTiers.isEmpty()) {
            throw DomainException.badRequest("NO_PRICE_TIERS", "El lote debe definir al menos un escalón de precio.");
        }

        List<PoolPriceTier> tiers = rawTiers.stream()
                .sorted(Comparator.comparingInt(PoolPriceTier::getMinQuantity))
                .toList();

        PoolPriceTier active = tiers.getFirst();
        for (PoolPriceTier tier : tiers) {
            if (totalQuantity >= tier.getMinQuantity()) {
                active = tier;
            }
        }

        PoolPriceTier best = tiers.stream()
                .min(Comparator.comparing(PoolPriceTier::getUnitPriceMxn))
                .orElse(active);

        Optional<PoolPriceTier> nextOpt = tiers.stream()
                .filter(t -> t.getMinQuantity() > totalQuantity)
                .findFirst();

        BigDecimal savingsPct = calculateSavingsPct(retailReferencePriceMxn, active.getUnitPriceMxn());

        if (nextOpt.isPresent()) {
            PoolPriceTier next = nextOpt.get();
            int unitsNeeded = next.getMinQuantity() - totalQuantity;
            BigDecimal priceDrop = active.getUnitPriceMxn().subtract(next.getUnitPriceMxn())
                    .max(BigDecimal.ZERO)
                    .setScale(2, RoundingMode.HALF_UP);
            return new TierEvaluation(
                    active.getUnitPriceMxn().setScale(2, RoundingMode.HALF_UP),
                    active.getTierOrder(),
                    best.getUnitPriceMxn().setScale(2, RoundingMode.HALF_UP),
                    savingsPct,
                    (int) next.getTierOrder(),
                    next.getMinQuantity(),
                    next.getUnitPriceMxn().setScale(2, RoundingMode.HALF_UP),
                    unitsNeeded,
                    priceDrop
            );
        }

        return new TierEvaluation(
                active.getUnitPriceMxn().setScale(2, RoundingMode.HALF_UP),
                active.getTierOrder(),
                best.getUnitPriceMxn().setScale(2, RoundingMode.HALF_UP),
                savingsPct,
                null,
                null,
                null,
                0,
                BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP)
        );
    }

    public BigDecimal resolveUnitPrice(List<PoolPriceTier> tiers, int totalQuantity) {
        if (tiers == null || tiers.isEmpty()) {
            throw DomainException.badRequest("NO_PRICE_TIERS", "Escalones de precio ausentes.");
        }
        List<PoolPriceTier> sorted = tiers.stream()
                .sorted(Comparator.comparingInt(PoolPriceTier::getMinQuantity))
                .toList();
        PoolPriceTier active = sorted.getFirst();
        for (PoolPriceTier tier : sorted) {
            if (totalQuantity >= tier.getMinQuantity()) {
                active = tier;
            }
        }
        return active.getUnitPriceMxn().setScale(2, RoundingMode.HALF_UP);
    }

    public BigDecimal calculateSavingsPct(BigDecimal retailPrice, BigDecimal dealPrice) {
        if (retailPrice == null || retailPrice.compareTo(BigDecimal.ZERO) <= 0) {
            return BigDecimal.ZERO.setScale(1, RoundingMode.HALF_UP);
        }
        return retailPrice.subtract(dealPrice)
                .multiply(BigDecimal.valueOf(100))
                .divide(retailPrice, 1, RoundingMode.HALF_UP)
                .max(BigDecimal.ZERO);
    }

    public BigDecimal calculateTierDropRefund(
            BigDecimal lockedTotalMxn,
            int quantity,
            BigDecimal finalUnitPriceMxn,
            BigDecimal finalFreightMxn
    ) {
        BigDecimal finalTotal = finalUnitPriceMxn.multiply(BigDecimal.valueOf(quantity))
                .add(finalFreightMxn != null ? finalFreightMxn : BigDecimal.ZERO)
                .setScale(2, RoundingMode.HALF_UP);
        BigDecimal diff = lockedTotalMxn.subtract(finalTotal).setScale(2, RoundingMode.HALF_UP);
        return diff.compareTo(BigDecimal.ZERO) > 0 ? diff : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
    }

    public boolean canSettleSuccessfully(DealPool pool) {
        if (pool.getCurrentQuantity() < pool.getMinQuantityMoq()) {
            return false;
        }
        if (pool.getSupplier() == null) {
            return false;
        }
        int packSize = Math.max(pool.getPackSize(), 1);
        return packSize == 1 || (pool.getCurrentQuantity() % packSize == 0);
    }
}
