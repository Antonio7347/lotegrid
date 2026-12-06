package com.lotegrid.pools;

import com.lotegrid.packing.PackingModels;
import com.lotegrid.social.SocialDtos;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Future;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class PoolDtos {

    private PoolDtos() {}

    public record CategoryDto(UUID id, String slug, String name) {
        public static CategoryDto from(ProductCategory c) {
            return new CategoryDto(c.getId(), c.getSlug(), c.getName());
        }
    }

    public record PriceTierDto(
            UUID id,
            short tierOrder,
            int minQuantity,
            BigDecimal unitPriceMxn,
            boolean unlocked
    ) {}

    public record TierInput(
            @Min(1) int minQuantity,
            @NotNull @DecimalMin("0.01") BigDecimal unitPriceMxn
    ) {}

    public record CreateSupplierPoolRequest(
            @NotBlank String categorySlug,
            @NotBlank @Size(min = 5, max = 160) String title,
            @NotBlank @Size(min = 10, max = 4000) String description,
            @Size(max = 500) String imageUrl,
            @NotBlank @Size(max = 40) String unitLabel,
            @NotNull @DecimalMin("1.00") BigDecimal retailReferencePriceMxn,
            @Min(2) int minQuantityMoq,
            @Min(2) int maxQuantityCap,
            @Min(1) int packSize,
            @NotNull FulfillmentMode fulfillmentMode,
            @NotBlank @Size(max = 255) String pickupAddress,
            @NotNull @DecimalMin("0.010") BigDecimal unitWeightKg,
            @NotNull @DecimalMin("1.00") BigDecimal unitVolumeCm3,
            @NotNull @DecimalMin("1.000") BigDecimal containerMaxWeightKg,
            @NotNull @DecimalMin("100.00") BigDecimal containerMaxVolumeCm3,
            @NotNull @DecimalMin("0.00") BigDecimal shippingCostPerContainerMxn,
            @NotNull @Future Instant deadlineAt,
            boolean featured,
            @NotEmpty @Valid List<TierInput> priceTiers
    ) {}

    public record CreateCommunityLeadRequest(
            @NotBlank String categorySlug,
            @NotBlank @Size(min = 5, max = 160) String title,
            @NotBlank @Size(min = 10, max = 3000) String description,
            @NotBlank @Size(max = 40) String unitLabel,
            @NotNull @DecimalMin("1.00") BigDecimal retailReferencePriceMxn,
            @NotNull @DecimalMin("1.00") BigDecimal targetUnitPriceMxn,
            @Min(2) int minQuantityMoq,
            @Min(2) int maxQuantityCap,
            @Min(1) int packSize,
            @NotNull FulfillmentMode fulfillmentMode,
            @NotBlank @Size(max = 255) String pickupAddress,
            @Min(1) @Max(30) int durationDays
    ) {}

    public record JoinPoolRequest(
            @Min(1) int quantity,
            boolean hubHost
    ) {}

    public record SimulateJoinRequest(
            @Min(1) int quantity,
            boolean hubHost
    ) {}

    public record ParticipationDto(
            UUID id,
            UUID merchantId,
            String merchantBusinessName,
            String merchantCityZone,
            int quantity,
            BigDecimal lockedUnitPriceMxn,
            BigDecimal lockedFreightMxn,
            BigDecimal lockedTotalMxn,
            BigDecimal finalUnitPriceMxn,
            BigDecimal finalFreightMxn,
            BigDecimal refundedSavingsMxn,
            List<Integer> assignedContainerIds,
            boolean hubHost,
            ParticipationStatus status,
            Instant createdAt
    ) {}

    public record PoolFeedItemDto(
            UUID id,
            String title,
            String description,
            String imageUrl,
            String unitLabel,
            PoolSourceType sourceType,
            String categorySlug,
            String categoryName,
            String creatorBusinessName,
            String supplierBusinessName,
            boolean supplierVerified,
            BigDecimal retailReferencePriceMxn,
            BigDecimal currentUnitPriceMxn,
            BigDecimal bestTierPriceMxn,
            BigDecimal savingsPctVsRetail,
            int minQuantityMoq,
            int maxQuantityCap,
            int currentQuantity,
            int packSize,
            int unitsToCompleteNextPack,
            Integer unitsToNextTier,
            BigDecimal nextTierPriceDropMxn,
            BigDecimal nextTierUnitPriceMxn,
            FulfillmentMode fulfillmentMode,
            String pickupAddress,
            int temperatureScore,
            Integer userVote,
            boolean featured,
            PoolStatus status,
            Instant deadlineAt,
            int participantCount,
            long commentCount,
            List<PriceTierDto> priceTiers
    ) {}

    public record PoolDetailDto(
            UUID id,
            String title,
            String description,
            String imageUrl,
            String unitLabel,
            PoolSourceType sourceType,
            String categorySlug,
            String categoryName,
            UUID creatorId,
            String creatorBusinessName,
            UUID supplierId,
            String supplierBusinessName,
            boolean supplierVerified,
            BigDecimal retailReferencePriceMxn,
            BigDecimal currentUnitPriceMxn,
            BigDecimal bestTierPriceMxn,
            BigDecimal savingsPctVsRetail,
            int activeTierOrder,
            Integer nextTierOrder,
            Integer nextTierMinQuantity,
            BigDecimal nextTierUnitPriceMxn,
            Integer unitsToNextTier,
            BigDecimal nextTierPriceDropMxn,
            int minQuantityMoq,
            int maxQuantityCap,
            int currentQuantity,
            int packSize,
            FulfillmentMode fulfillmentMode,
            String pickupAddress,
            BigDecimal unitWeightKg,
            BigDecimal unitVolumeCm3,
            BigDecimal containerMaxWeightKg,
            BigDecimal containerMaxVolumeCm3,
            BigDecimal shippingCostPerContainerMxn,
            int temperatureScore,
            Integer userVote,
            boolean featured,
            PoolStatus status,
            Instant deadlineAt,
            Instant fundedAt,
            Instant createdAt,
            List<PriceTierDto> priceTiers,
            PackingModels.PackingPlan packingPlan,
            List<ParticipationDto> participations,
            ParticipationDto myParticipation,
            List<SocialDtos.CommentDto> comments,
            boolean canForceSettle
    ) {}

    public record SimulationResponse(
            int requestedQuantity,
            int projectedTotalQuantity,
            BigDecimal projectedUnitPriceMxn,
            BigDecimal subtotalToLockMxn,
            BigDecimal estimatedFreightMxn,
            BigDecimal totalToLockMxn,
            BigDecimal estimatedRefundIfNextTierMxn,
            BigDecimal estimatedRefundIfBestTierMxn,
            BigDecimal retailComparisonTotalMxn,
            BigDecimal netSavingsVsRetailMxn,
            BigDecimal netSavingsPct,
            BigDecimal participantWeightKg,
            BigDecimal participantVolumeCm3,
            boolean triggersNewTier,
            Integer newTierOrder,
            PackingModels.PackingPlan projectedPackingPlan
    ) {}

    public record PoolLiveEvent(
            String type,
            UUID poolId,
            int currentQuantity,
            BigDecimal currentUnitPriceMxn,
            BigDecimal savingsPctVsRetail,
            Integer unitsToNextTier,
            BigDecimal nextTierPriceDropMxn,
            int temperatureScore,
            PoolStatus status,
            boolean tierDropped,
            Instant timestamp
    ) {}
}
