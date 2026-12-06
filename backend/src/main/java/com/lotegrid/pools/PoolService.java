package com.lotegrid.pools;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.lotegrid.auth.User;
import com.lotegrid.auth.UserRepository;
import com.lotegrid.auth.UserRole;
import com.lotegrid.common.AuditLogService;
import com.lotegrid.common.DomainException;
import com.lotegrid.common.SystemConfigService;
import com.lotegrid.ledger.DoubleEntryLedgerService;
import com.lotegrid.ledger.LedgerReferenceType;
import com.lotegrid.packing.PackingModels;
import com.lotegrid.packing.PackingOptimizerService;
import com.lotegrid.social.PoolCommentRepository;
import com.lotegrid.social.PoolVote;
import com.lotegrid.social.PoolVoteRepository;
import com.lotegrid.social.SocialDtos;
import com.lotegrid.vouchers.VoucherService;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class PoolService {

    private final DealPoolRepository poolRepository;
    private final ProductCategoryRepository categoryRepository;
    private final PoolParticipationRepository participationRepository;
    private final PoolVoteRepository voteRepository;
    private final PoolCommentRepository commentRepository;
    private final UserRepository userRepository;
    private final DynamicTierEngine tierEngine;
    private final PackingOptimizerService packingOptimizer;
    private final DoubleEntryLedgerService ledgerService;
    private final VoucherService voucherService;
    private final SystemConfigService configService;
    private final AuditLogService auditLogService;
    private final ObjectMapper objectMapper;

    @Autowired(required = false)
    private SimpMessagingTemplate messagingTemplate;

    @Transactional
    public void ensureDefaultCategories() {
        Map<String, String> defaults = Map.of(
                "abarrotes-alimentos", "Abarrotes, Café e Insumos de Cocina",
                "empaques-desechables", "Empaques Biodegradables, Vasos y Cajas",
                "refacciones-lubricantes", "Aceites, Refacciones y Taller",
                "papeleria-oficina", "Papelería, Toner y Material de Impresión",
                "limpieza-industrial", "Químicos y Limpieza a Granel",
                "ferreteria-materiales", "Ferretería, Tornillería y Consumibles"
        );
        defaults.forEach((slug, name) -> {
            if (categoryRepository.findBySlug(slug).isEmpty()) {
                categoryRepository.save(ProductCategory.builder().slug(slug).name(name).build());
            }
        });
    }

    @Transactional(readOnly = true)
    public List<PoolDtos.CategoryDto> listCategories() {
        return categoryRepository.findAll().stream()
                .sorted(Comparator.comparing(ProductCategory::getName))
                .map(PoolDtos.CategoryDto::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<PoolDtos.PoolFeedItemDto> getFeed(
            String sort,
            String categorySlug,
            String search,
            String statusFilter,
            UUID currentUserId
    ) {
        Map<UUID, Integer> userVotes = new HashMap<>();
        if (currentUserId != null) {
            for (PoolVote v : voteRepository.findByIdUserId(currentUserId)) {
                userVotes.put(v.getId().getPoolId(), (int) v.getVoteValue());
            }
        }

        List<DealPool> all = poolRepository.findAllWithDetails();
        List<PoolDtos.PoolFeedItemDto> items = new ArrayList<>();

        for (DealPool p : all) {
            if (statusFilter != null && !statusFilter.isBlank() && !"ALL".equalsIgnoreCase(statusFilter)) {
                if (!p.getStatus().name().equalsIgnoreCase(statusFilter)) continue;
            }
            if (categorySlug != null && !categorySlug.isBlank() && !"all".equalsIgnoreCase(categorySlug)) {
                if (!p.getCategory().getSlug().equalsIgnoreCase(categorySlug)) continue;
            }
            if (search != null && !search.isBlank()) {
                String q = search.trim().toLowerCase();
                boolean matches = p.getTitle().toLowerCase().contains(q)
                        || p.getDescription().toLowerCase().contains(q)
                        || p.getCategory().getName().toLowerCase().contains(q)
                        || (p.getSupplier() != null && p.getSupplier().getBusinessName().toLowerCase().contains(q));
                if (!matches) continue;
            }

            DynamicTierEngine.TierEvaluation eval = tierEngine.evaluate(
                    p.getRetailReferencePriceMxn(), p.getPriceTiers(), p.getCurrentQuantity());
            PackingModels.PackDivisionStatus packStatus = packingOptimizer.computePackStatus(
                    p.getPackSize(), p.getCurrentQuantity());
            int participantCount = participationRepository.findByPoolIdWithMerchant(p.getId()).size();
            long commentCount = commentRepository.countByPoolId(p.getId());

            List<PoolDtos.PriceTierDto> tierDtos = p.getPriceTiers().stream()
                    .sorted(Comparator.comparingInt(PoolPriceTier::getTierOrder))
                    .map(t -> new PoolDtos.PriceTierDto(
                            t.getId(), t.getTierOrder(), t.getMinQuantity(), t.getUnitPriceMxn(),
                            p.getCurrentQuantity() >= t.getMinQuantity()
                    ))
                    .toList();

            items.add(new PoolDtos.PoolFeedItemDto(
                    p.getId(),
                    p.getTitle(),
                    p.getDescription(),
                    p.getImageUrl(),
                    p.getUnitLabel(),
                    p.getSourceType(),
                    p.getCategory().getSlug(),
                    p.getCategory().getName(),
                    p.getCreator().getBusinessName(),
                    p.getSupplier() != null ? p.getSupplier().getBusinessName() : null,
                    p.getSupplier() != null && p.getSupplier().isVerified(),
                    p.getRetailReferencePriceMxn(),
                    eval.activeUnitPriceMxn(),
                    eval.bestTierPriceMxn(),
                    eval.savingsPctVsRetail(),
                    p.getMinQuantityMoq(),
                    p.getMaxQuantityCap(),
                    p.getCurrentQuantity(),
                    p.getPackSize(),
                    packStatus.unitsToCompleteNextPack(),
                    eval.unitsToNextTier(),
                    eval.nextTierPriceDropMxn(),
                    eval.nextTierUnitPriceMxn(),
                    p.getFulfillmentMode(),
                    p.getPickupAddress(),
                    p.getTemperatureScore(),
                    userVotes.get(p.getId()),
                    p.isFeatured(),
                    p.getStatus(),
                    p.getDeadlineAt(),
                    participantCount,
                    commentCount,
                    tierDtos
            ));
        }

        String normalizedSort = sort == null ? "hot" : sort.toLowerCase();
        switch (normalizedSort) {
            case "closing" -> items.sort(Comparator
                    .comparing((PoolDtos.PoolFeedItemDto i) -> i.status() != PoolStatus.OPEN)
                    .thenComparing(PoolDtos.PoolFeedItemDto::deadlineAt));
            case "savings" -> items.sort(Comparator
                    .comparing(PoolDtos.PoolFeedItemDto::savingsPctVsRetail).reversed()
                    .thenComparing(Comparator.comparingInt(PoolDtos.PoolFeedItemDto::temperatureScore).reversed()));
            case "packs" -> items.sort(Comparator
                    .comparing((PoolDtos.PoolFeedItemDto i) -> i.status() != PoolStatus.OPEN)
                    .thenComparing((PoolDtos.PoolFeedItemDto i) -> i.packSize() <= 1 && (i.unitsToNextTier() == null || i.unitsToNextTier() == 0))
                    .thenComparingInt(i -> {
                        if (i.packSize() > 1 && i.unitsToCompleteNextPack() > 0) return i.unitsToCompleteNextPack();
                        return i.unitsToNextTier() != null && i.unitsToNextTier() > 0 ? i.unitsToNextTier() : 9999;
                    }));
            default -> items.sort(Comparator
                    .comparing((PoolDtos.PoolFeedItemDto i) -> i.status() != PoolStatus.OPEN)
                    .thenComparing(Comparator.comparing(PoolDtos.PoolFeedItemDto::featured).reversed())
                    .thenComparing(Comparator.comparingInt(PoolDtos.PoolFeedItemDto::temperatureScore).reversed()));
        }

        return items;
    }

    @Transactional(readOnly = true)
    public PoolDtos.PoolDetailDto getPoolDetail(UUID poolId, UUID currentUserId) {
        DealPool pool = poolRepository.findByIdWithDetails(poolId)
                .orElseThrow(() -> DomainException.notFound("POOL_NOT_FOUND", "Lote colectivo no encontrado."));

        List<PoolParticipation> participations = participationRepository.findByPoolIdWithMerchant(poolId);
        List<SocialDtos.CommentDto> comments = commentRepository.findByPoolIdWithAuthor(poolId)
                .stream().map(SocialDtos.CommentDto::from).toList();

        Integer userVote = currentUserId == null ? null
                : voteRepository.findByIdPoolIdAndIdUserId(poolId, currentUserId)
                .map(v -> (int) v.getVoteValue()).orElse(null);

        DynamicTierEngine.TierEvaluation eval = tierEngine.evaluate(
                pool.getRetailReferencePriceMxn(), pool.getPriceTiers(), pool.getCurrentQuantity());

        PackingModels.PackingPlan packingPlan = buildPackingPlan(pool, participations);

        List<PoolDtos.PriceTierDto> tierDtos = pool.getPriceTiers().stream()
                .sorted(Comparator.comparingInt(PoolPriceTier::getTierOrder))
                .map(t -> new PoolDtos.PriceTierDto(
                        t.getId(), t.getTierOrder(), t.getMinQuantity(), t.getUnitPriceMxn(),
                        pool.getCurrentQuantity() >= t.getMinQuantity()
                ))
                .toList();

        List<PoolDtos.ParticipationDto> partDtos = participations.stream().map(this::toParticipationDto).toList();
        PoolDtos.ParticipationDto myParticipation = currentUserId == null ? null
                : partDtos.stream().filter(p -> p.merchantId().equals(currentUserId)).findFirst().orElse(null);

        return new PoolDtos.PoolDetailDto(
                pool.getId(),
                pool.getTitle(),
                pool.getDescription(),
                pool.getImageUrl(),
                pool.getUnitLabel(),
                pool.getSourceType(),
                pool.getCategory().getSlug(),
                pool.getCategory().getName(),
                pool.getCreator().getId(),
                pool.getCreator().getBusinessName(),
                pool.getSupplier() != null ? pool.getSupplier().getId() : null,
                pool.getSupplier() != null ? pool.getSupplier().getBusinessName() : null,
                pool.getSupplier() != null && pool.getSupplier().isVerified(),
                pool.getRetailReferencePriceMxn(),
                eval.activeUnitPriceMxn(),
                eval.bestTierPriceMxn(),
                eval.savingsPctVsRetail(),
                eval.activeTierOrder(),
                eval.nextTierOrder(),
                eval.nextTierMinQuantity(),
                eval.nextTierUnitPriceMxn(),
                eval.unitsToNextTier(),
                eval.nextTierPriceDropMxn(),
                pool.getMinQuantityMoq(),
                pool.getMaxQuantityCap(),
                pool.getCurrentQuantity(),
                pool.getPackSize(),
                pool.getFulfillmentMode(),
                pool.getPickupAddress(),
                pool.getUnitWeightKg(),
                pool.getUnitVolumeCm3(),
                pool.getContainerMaxWeightKg(),
                pool.getContainerMaxVolumeCm3(),
                pool.getShippingCostPerContainerMxn(),
                pool.getTemperatureScore(),
                userVote,
                pool.isFeatured(),
                pool.getStatus(),
                pool.getDeadlineAt(),
                pool.getFundedAt(),
                pool.getCreatedAt(),
                tierDtos,
                packingPlan,
                partDtos,
                myParticipation,
                comments,
                pool.getStatus() == PoolStatus.OPEN && tierEngine.canSettleSuccessfully(pool)
        );
    }

    @Transactional(readOnly = true)
    public PoolDtos.SimulationResponse simulateJoin(UUID poolId, int quantity, boolean hubHost, UUID currentUserId) {
        DealPool pool = poolRepository.findByIdWithDetails(poolId)
                .orElseThrow(() -> DomainException.notFound("POOL_NOT_FOUND", "Lote colectivo no encontrado."));

        if (quantity < 1) {
            throw DomainException.badRequest("INVALID_QUANTITY", "La cantidad debe ser al menos 1.");
        }

        int currentQty = pool.getCurrentQuantity();
        int projectedTotalQty = Math.min(currentQty + quantity, pool.getMaxQuantityCap());
        int effectiveAddedQty = Math.max(1, projectedTotalQty - currentQty);

        DynamicTierEngine.TierEvaluation currentEval = tierEngine.evaluate(
                pool.getRetailReferencePriceMxn(), pool.getPriceTiers(), currentQty);
        DynamicTierEngine.TierEvaluation projectedEval = tierEngine.evaluate(
                pool.getRetailReferencePriceMxn(), pool.getPriceTiers(), projectedTotalQty);

        UUID simParticipantId = currentUserId != null ? currentUserId : UUID.nameUUIDFromBytes("simulator-preview".getBytes());
        List<PoolParticipation> existing = participationRepository.findByPoolIdWithMerchant(poolId);
        List<PackingModels.ParticipantDemand> demands = new ArrayList<>();
        boolean merged = false;
        for (PoolParticipation pp : existing) {
            if (currentUserId != null && pp.getMerchant().getId().equals(currentUserId)) {
                demands.add(new PackingModels.ParticipantDemand(
                        pp.getMerchant().getId(),
                        pp.getMerchant().getBusinessName() + " (Tú)",
                        pp.getQuantity() + effectiveAddedQty,
                        hubHost || pp.isHubHost()
                ));
                merged = true;
            } else {
                demands.add(new PackingModels.ParticipantDemand(
                        pp.getMerchant().getId(),
                        pp.getMerchant().getBusinessName(),
                        pp.getQuantity(),
                        pp.isHubHost()
                ));
            }
        }
        if (!merged) {
            demands.add(new PackingModels.ParticipantDemand(simParticipantId, "Tu Pedido (Simulación)", effectiveAddedQty, hubHost));
        }

        PackingModels.PackingPlan projectedPlan = packingOptimizer.optimize(
                pool.getUnitWeightKg(),
                pool.getUnitVolumeCm3(),
                pool.getContainerMaxWeightKg(),
                pool.getContainerMaxVolumeCm3(),
                pool.getShippingCostPerContainerMxn(),
                pool.getPackSize(),
                pool.getFulfillmentMode() == FulfillmentMode.CONSOLIDATED_SHIPPING,
                demands,
                configService.getHubHostDiscountRate()
        );

        BigDecimal estimatedFreight = projectedPlan.freightShares().stream()
                .filter(s -> s.participantId().equals(simParticipantId))
                .map(PackingModels.ParticipantFreightShare::proportionalFreightMxn)
                .findFirst()
                .orElse(BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP));

        BigDecimal subtotal = projectedEval.activeUnitPriceMxn()
                .multiply(BigDecimal.valueOf(effectiveAddedQty))
                .setScale(2, RoundingMode.HALF_UP);
        BigDecimal totalToLock = subtotal.add(estimatedFreight).setScale(2, RoundingMode.HALF_UP);

        BigDecimal refundNextTier = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        if (projectedEval.nextTierUnitPriceMxn() != null) {
            refundNextTier = projectedEval.activeUnitPriceMxn()
                    .subtract(projectedEval.nextTierUnitPriceMxn())
                    .max(BigDecimal.ZERO)
                    .multiply(BigDecimal.valueOf(effectiveAddedQty))
                    .setScale(2, RoundingMode.HALF_UP);
        }

        BigDecimal refundBestTier = projectedEval.activeUnitPriceMxn()
                .subtract(projectedEval.bestTierPriceMxn())
                .max(BigDecimal.ZERO)
                .multiply(BigDecimal.valueOf(effectiveAddedQty))
                .setScale(2, RoundingMode.HALF_UP);

        BigDecimal retailTotal = pool.getRetailReferencePriceMxn()
                .multiply(BigDecimal.valueOf(effectiveAddedQty))
                .setScale(2, RoundingMode.HALF_UP);
        BigDecimal netSavings = retailTotal.subtract(totalToLock).setScale(2, RoundingMode.HALF_UP);
        BigDecimal netSavingsPct = retailTotal.compareTo(BigDecimal.ZERO) > 0
                ? netSavings.multiply(BigDecimal.valueOf(100)).divide(retailTotal, 1, RoundingMode.HALF_UP)
                : BigDecimal.ZERO.setScale(1, RoundingMode.HALF_UP);

        BigDecimal pWeight = pool.getUnitWeightKg().multiply(BigDecimal.valueOf(effectiveAddedQty)).setScale(3, RoundingMode.HALF_UP);
        BigDecimal pVolume = pool.getUnitVolumeCm3().multiply(BigDecimal.valueOf(effectiveAddedQty)).setScale(2, RoundingMode.HALF_UP);
        boolean triggersNewTier = projectedEval.activeUnitPriceMxn().compareTo(currentEval.activeUnitPriceMxn()) < 0;

        return new PoolDtos.SimulationResponse(
                effectiveAddedQty,
                projectedTotalQty,
                projectedEval.activeUnitPriceMxn(),
                subtotal,
                estimatedFreight,
                totalToLock,
                refundNextTier,
                refundBestTier,
                retailTotal,
                netSavings,
                netSavingsPct,
                pWeight,
                pVolume,
                triggersNewTier,
                triggersNewTier ? projectedEval.activeTierOrder() : null,
                projectedPlan
        );
    }

    @Transactional
    public PoolDtos.PoolDetailDto joinPool(UUID poolId, UUID merchantId, int quantity, boolean hubHost) {
        DealPool pool = poolRepository.findByIdWithDetails(poolId)
                .orElseThrow(() -> DomainException.notFound("POOL_NOT_FOUND", "Lote colectivo no encontrado."));
        User merchant = userRepository.findById(merchantId)
                .orElseThrow(() -> DomainException.notFound("USER_NOT_FOUND", "Comerciante no encontrado."));

        if (pool.getStatus() != PoolStatus.OPEN) {
            throw DomainException.conflict("POOL_NOT_OPEN", "Este lote ya no acepta nuevos pedidos (estado: " + pool.getStatus() + ").");
        }
        if (pool.getDeadlineAt().isBefore(Instant.now())) {
            throw DomainException.conflict("POOL_EXPIRED", "El tiempo límite de este lote ha concluido.");
        }
        if (pool.getSupplier() == null) {
            throw DomainException.conflict("COMMUNITY_LEAD_PENDING_SUPPLIER",
                    "Esta propuesta comunitaria aún espera que un proveedor mayorista la adopte para bloquear Escrow.");
        }
        if (pool.getCurrentQuantity() + quantity > pool.getMaxQuantityCap()) {
            int available = pool.getMaxQuantityCap() - pool.getCurrentQuantity();
            throw DomainException.unprocessable("POOL_CAP_EXCEEDED",
                    "Solo quedan " + available + " unidades disponibles en este lote.");
        }

        BigDecimal previousUnitPrice = pool.getCurrentUnitPriceMxn();
        int newTotalQty = pool.getCurrentQuantity() + quantity;
        DynamicTierEngine.TierEvaluation newEval = tierEngine.evaluate(
                pool.getRetailReferencePriceMxn(), pool.getPriceTiers(), newTotalQty);
        BigDecimal activeUnitPrice = newEval.activeUnitPriceMxn();

        List<PoolParticipation> existingList = participationRepository.findByPoolIdWithMerchant(poolId);
        PoolParticipation existingMine = existingList.stream()
                .filter(p -> p.getMerchant().getId().equals(merchantId))
                .findFirst()
                .orElse(null);

        // Compute projected freight with this merchant's updated demand
        List<PackingModels.ParticipantDemand> demands = new ArrayList<>();
        for (PoolParticipation pp : existingList) {
            if (existingMine != null && pp.getId().equals(existingMine.getId())) {
                demands.add(new PackingModels.ParticipantDemand(
                        merchant.getId(), merchant.getBusinessName(), pp.getQuantity() + quantity, hubHost || pp.isHubHost()));
            } else {
                demands.add(new PackingModels.ParticipantDemand(
                        pp.getMerchant().getId(), pp.getMerchant().getBusinessName(), pp.getQuantity(), pp.isHubHost()));
            }
        }
        if (existingMine == null) {
            demands.add(new PackingModels.ParticipantDemand(merchant.getId(), merchant.getBusinessName(), quantity, hubHost));
        }

        PackingModels.PackingPlan updatedPlan = packingOptimizer.optimize(
                pool.getUnitWeightKg(),
                pool.getUnitVolumeCm3(),
                pool.getContainerMaxWeightKg(),
                pool.getContainerMaxVolumeCm3(),
                pool.getShippingCostPerContainerMxn(),
                pool.getPackSize(),
                pool.getFulfillmentMode() == FulfillmentMode.CONSOLIDATED_SHIPPING,
                demands,
                configService.getHubHostDiscountRate()
        );

        PackingModels.ParticipantFreightShare myShare = updatedPlan.freightShares().stream()
                .filter(s -> s.participantId().equals(merchantId))
                .findFirst()
                .orElseThrow();

        BigDecimal estimatedFreight = myShare.proportionalFreightMxn();
        BigDecimal incrementalSubtotal = activeUnitPrice.multiply(BigDecimal.valueOf(quantity)).setScale(2, RoundingMode.HALF_UP);
        BigDecimal incrementalFreight = existingMine == null
                ? estimatedFreight
                : estimatedFreight.subtract(existingMine.getLockedFreightMxn()).max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);
        BigDecimal amountToLock = incrementalSubtotal.add(incrementalFreight).setScale(2, RoundingMode.HALF_UP);

        ledgerService.lockEscrow(
                merchantId,
                amountToLock,
                pool.getId(),
                "Bloqueo Escrow · " + quantity + " " + pool.getUnitLabel() + " en " + pool.getTitle()
        );

        if (existingMine != null) {
            existingMine.setQuantity(existingMine.getQuantity() + quantity);
            existingMine.setLockedUnitPriceMxn(activeUnitPrice);
            existingMine.setLockedFreightMxn(existingMine.getLockedFreightMxn().add(incrementalFreight));
            existingMine.setLockedTotalMxn(existingMine.getLockedTotalMxn().add(amountToLock));
            existingMine.setAssignedContainerIds(myShare.assignedContainers());
            existingMine.setHubHost(existingMine.isHubHost() || hubHost);
            participationRepository.save(existingMine);
        } else {
            PoolParticipation created = PoolParticipation.builder()
                    .pool(pool)
                    .merchant(merchant)
                    .quantity(quantity)
                    .lockedUnitPriceMxn(activeUnitPrice)
                    .lockedFreightMxn(estimatedFreight)
                    .lockedTotalMxn(amountToLock)
                    .assignedContainerIds(myShare.assignedContainers())
                    .hubHost(hubHost)
                    .status(ParticipationStatus.ESCROW_LOCKED)
                    .build();
            participationRepository.save(created);
        }

        pool.setCurrentQuantity(newTotalQty);
        pool.setCurrentUnitPriceMxn(activeUnitPrice);
        pool.setPackingSummaryJson(toJsonMap(updatedPlan));
        poolRepository.save(pool);

        boolean tierDropped = activeUnitPrice.compareTo(previousUnitPrice) < 0;
        broadcastPoolEvent(pool, newEval, tierDropped ? "TIER_UNLOCKED" : "PARTICIPATION_JOINED", tierDropped);

        return getPoolDetail(poolId, merchantId);
    }

    @Transactional
    public PoolDtos.PoolDetailDto createSupplierPool(UUID supplierId, PoolDtos.CreateSupplierPoolRequest req) {
        User supplier = userRepository.findById(supplierId)
                .orElseThrow(() -> DomainException.notFound("USER_NOT_FOUND", "Proveedor no encontrado."));
        ProductCategory category = categoryRepository.findBySlug(req.categorySlug())
                .orElseThrow(() -> DomainException.badRequest("CATEGORY_NOT_FOUND", "Categoría inválida: " + req.categorySlug()));

        if (req.maxQuantityCap() < req.minQuantityMoq()) {
            throw DomainException.badRequest("INVALID_CAP", "La capacidad máxima debe ser >= MOQ.");
        }

        List<PoolDtos.TierInput> sortedTiers = req.priceTiers().stream()
                .sorted(Comparator.comparingInt(PoolDtos.TierInput::minQuantity))
                .toList();

        for (int i = 1; i < sortedTiers.size(); i++) {
            if (sortedTiers.get(i).minQuantity() <= sortedTiers.get(i - 1).minQuantity()) {
                throw DomainException.badRequest("DUPLICATE_TIER_QUANTITY", "Las cantidades mínimas de escalón deben ser estrictamente crecientes.");
            }
            if (sortedTiers.get(i).unitPriceMxn().compareTo(sortedTiers.get(i - 1).unitPriceMxn()) >= 0) {
                throw DomainException.badRequest("INVALID_TIER_PRICE", "El precio unitario debe bajar en cada escalón superior.");
            }
        }

        BigDecimal initialPrice = sortedTiers.getFirst().unitPriceMxn().setScale(2, RoundingMode.HALF_UP);

        DealPool pool = DealPool.builder()
                .creator(supplier)
                .supplier(supplier)
                .category(category)
                .sourceType(PoolSourceType.SUPPLIER_DIRECT)
                .title(req.title().trim())
                .description(req.description().trim())
                .imageUrl(req.imageUrl())
                .unitLabel(req.unitLabel().trim())
                .retailReferencePriceMxn(req.retailReferencePriceMxn().setScale(2, RoundingMode.HALF_UP))
                .currentUnitPriceMxn(initialPrice)
                .minQuantityMoq(req.minQuantityMoq())
                .maxQuantityCap(req.maxQuantityCap())
                .currentQuantity(0)
                .packSize(req.packSize())
                .fulfillmentMode(req.fulfillmentMode())
                .pickupAddress(req.pickupAddress().trim())
                .unitWeightKg(req.unitWeightKg())
                .unitVolumeCm3(req.unitVolumeCm3())
                .containerMaxWeightKg(req.containerMaxWeightKg())
                .containerMaxVolumeCm3(req.containerMaxVolumeCm3())
                .shippingCostPerContainerMxn(req.shippingCostPerContainerMxn())
                .temperatureScore(10)
                .featured(false)
                .status(PoolStatus.OPEN)
                .deadlineAt(req.deadlineAt())
                .build();

        short order = 1;
        for (PoolDtos.TierInput ti : sortedTiers) {
            pool.addPriceTier(PoolPriceTier.builder()
                    .tierOrder(order++)
                    .minQuantity(ti.minQuantity())
                    .unitPriceMxn(ti.unitPriceMxn().setScale(2, RoundingMode.HALF_UP))
                    .build());
        }

        pool = poolRepository.save(pool);

        if (req.featured()) {
            BigDecimal fee = configService.getFeaturedLotFeeMxn();
            ledgerService.chargeFeaturedLotFee(
                    supplierId, fee, pool.getId(), "Lote Destacado · " + pool.getTitle());
            pool.setFeatured(true);
            pool = poolRepository.save(pool);
        }

        auditLogService.record(supplier, "POOL_CREATED", "DEAL_POOL", pool.getId(),
                Map.of("title", pool.getTitle(), "featured", pool.isFeatured(), "moq", pool.getMinQuantityMoq()));

        return getPoolDetail(pool.getId(), supplierId);
    }

    @Transactional
    public PoolDtos.PoolDetailDto featurePool(UUID poolId, UUID actorId, boolean isAdmin) {
        DealPool pool = poolRepository.findByIdWithDetails(poolId)
                .orElseThrow(() -> DomainException.notFound("POOL_NOT_FOUND", "Lote no encontrado."));

        if (!isAdmin && (pool.getSupplier() == null || !pool.getSupplier().getId().equals(actorId))) {
            throw DomainException.forbidden("NOT_POOL_SUPPLIER", "Solo el proveedor dueño del lote puede destacarlo.");
        }
        if (pool.isFeatured()) {
            throw DomainException.conflict("ALREADY_FEATURED", "Este lote ya se encuentra destacado en el feed.");
        }
        if (pool.getStatus() != PoolStatus.OPEN) {
            throw DomainException.conflict("POOL_NOT_OPEN", "Solo se pueden destacar lotes abiertos.");
        }

        BigDecimal fee = configService.getFeaturedLotFeeMxn();
        ledgerService.chargeFeaturedLotFee(actorId, fee, pool.getId(), "Lote Destacado · " + pool.getTitle());
        pool.setFeatured(true);
        poolRepository.save(pool);

        User actor = userRepository.findById(actorId).orElse(null);
        auditLogService.record(actor, "POOL_FEATURED", "DEAL_POOL", pool.getId(), Map.of("feeMxn", fee));

        return getPoolDetail(poolId, actorId);
    }

    @Transactional
    public PoolDtos.PoolDetailDto createCommunityLead(UUID merchantId, PoolDtos.CreateCommunityLeadRequest req) {
        User merchant = userRepository.findById(merchantId)
                .orElseThrow(() -> DomainException.notFound("USER_NOT_FOUND", "Usuario no encontrado."));
        ProductCategory category = categoryRepository.findBySlug(req.categorySlug())
                .orElseThrow(() -> DomainException.badRequest("CATEGORY_NOT_FOUND", "Categoría inválida."));

        if (req.maxQuantityCap() < req.minQuantityMoq()) {
            throw DomainException.badRequest("INVALID_CAP", "La capacidad máxima debe ser >= MOQ.");
        }

        DealPool pool = DealPool.builder()
                .creator(merchant)
                .supplier(null)
                .category(category)
                .sourceType(PoolSourceType.COMMUNITY_LEAD)
                .title(req.title().trim())
                .description(req.description().trim())
                .unitLabel(req.unitLabel().trim())
                .retailReferencePriceMxn(req.retailReferencePriceMxn().setScale(2, RoundingMode.HALF_UP))
                .currentUnitPriceMxn(req.targetUnitPriceMxn().setScale(2, RoundingMode.HALF_UP))
                .minQuantityMoq(req.minQuantityMoq())
                .maxQuantityCap(req.maxQuantityCap())
                .currentQuantity(0)
                .packSize(req.packSize())
                .fulfillmentMode(req.fulfillmentMode())
                .pickupAddress(req.pickupAddress().trim())
                .temperatureScore(5)
                .featured(false)
                .status(PoolStatus.OPEN)
                .deadlineAt(Instant.now().plus(req.durationDays(), ChronoUnit.DAYS))
                .build();

        pool.addPriceTier(PoolPriceTier.builder()
                .tierOrder((short) 1)
                .minQuantity(req.minQuantityMoq())
                .unitPriceMxn(req.targetUnitPriceMxn().setScale(2, RoundingMode.HALF_UP))
                .build());

        pool = poolRepository.save(pool);
        auditLogService.record(merchant, "COMMUNITY_LEAD_CREATED", "DEAL_POOL", pool.getId(),
                Map.of("title", pool.getTitle(), "targetPriceMxn", req.targetUnitPriceMxn()));

        return getPoolDetail(pool.getId(), merchantId);
    }

    @Transactional
    public PoolDtos.PoolDetailDto adoptCommunityLead(UUID poolId, UUID supplierId) {
        DealPool pool = poolRepository.findByIdWithDetails(poolId)
                .orElseThrow(() -> DomainException.notFound("POOL_NOT_FOUND", "Lote no encontrado."));
        User supplier = userRepository.findById(supplierId)
                .orElseThrow(() -> DomainException.notFound("USER_NOT_FOUND", "Proveedor no encontrado."));

        if (supplier.getRole() != UserRole.SUPPLIER && supplier.getRole() != UserRole.ADMIN) {
            throw DomainException.forbidden("SUPPLIER_REQUIRED", "Solo un proveedor puede adoptar una petición comunitaria.");
        }
        if (pool.getSupplier() != null) {
            throw DomainException.conflict("ALREADY_HAS_SUPPLIER", "Este lote ya tiene un proveedor asignado.");
        }

        pool.setSupplier(supplier);
        poolRepository.save(pool);
        auditLogService.record(supplier, "COMMUNITY_LEAD_ADOPTED", "DEAL_POOL", pool.getId(),
                Map.of("supplierBusinessName", supplier.getBusinessName()));
        return getPoolDetail(poolId, supplierId);
    }

    @Transactional(readOnly = true)
    public List<PoolDtos.PoolDetailDto> getSupplierPools(UUID supplierId) {
        return poolRepository.findBySupplierOrCreator(supplierId).stream()
                .map(p -> getPoolDetail(p.getId(), supplierId))
                .toList();
    }

    @Transactional
    public PoolDtos.PoolDetailDto settlePool(UUID poolId, boolean forceEarly, UUID actorId) {
        DealPool pool = poolRepository.findByIdWithDetails(poolId)
                .orElseThrow(() -> DomainException.notFound("POOL_NOT_FOUND", "Lote no encontrado."));

        if (pool.getStatus() != PoolStatus.OPEN) {
            return getPoolDetail(poolId, actorId);
        }

        if (forceEarly && !tierEngine.canSettleSuccessfully(pool)) {
            throw DomainException.unprocessable("POOL_CANNOT_SETTLE_EARLY",
                    "No se puede cerrar anticipadamente: falta alcanzar el MOQ (" + pool.getMinQuantityMoq()
                            + ") o completar múltiplo de caja (" + pool.getPackSize() + ").");
        }

        List<PoolParticipation> participations = participationRepository.findByPoolIdWithMerchant(poolId);

        if (tierEngine.canSettleSuccessfully(pool)) {
            BigDecimal finalUnitPrice = tierEngine.resolveUnitPrice(pool.getPriceTiers(), pool.getCurrentQuantity());
            PackingModels.PackingPlan finalPlan = buildPackingPlan(pool, participations);

            Map<UUID, PackingModels.ParticipantFreightShare> shareMap = new HashMap<>();
            for (PackingModels.ParticipantFreightShare share : finalPlan.freightShares()) {
                shareMap.put(share.participantId(), share);
            }

            pool.setCurrentUnitPriceMxn(finalUnitPrice);
            pool.setPackingSummaryJson(toJsonMap(finalPlan));
            pool.setStatus(PoolStatus.FUNDED);
            pool.setFundedAt(Instant.now());
            poolRepository.save(pool);

            for (PoolParticipation p : participations) {
                PackingModels.ParticipantFreightShare share = shareMap.get(p.getMerchant().getId());
                BigDecimal finalFreight = share != null ? share.proportionalFreightMxn() : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
                List<Integer> assignedContainers = share != null ? share.assignedContainers() : List.of();

                BigDecimal rawFinalTotal = finalUnitPrice.multiply(BigDecimal.valueOf(p.getQuantity()))
                        .add(finalFreight).setScale(2, RoundingMode.HALF_UP);
                if (rawFinalTotal.compareTo(p.getLockedTotalMxn()) > 0) {
                    // Never exceed locked Escrow; absorb difference in freight adjustment
                    BigDecimal maxFreight = p.getLockedTotalMxn()
                            .subtract(finalUnitPrice.multiply(BigDecimal.valueOf(p.getQuantity())))
                            .max(BigDecimal.ZERO)
                            .setScale(2, RoundingMode.HALF_UP);
                    finalFreight = maxFreight;
                }

                BigDecimal refund = tierEngine.calculateTierDropRefund(
                        p.getLockedTotalMxn(), p.getQuantity(), finalUnitPrice, finalFreight);

                if (refund.compareTo(BigDecimal.ZERO) > 0) {
                    ledgerService.refundEscrow(
                            p.getMerchant().getId(),
                            refund,
                            LedgerReferenceType.TIER_DROP_REFUND,
                            pool.getId(),
                            "Reembolso automático por baja de escalón · " + pool.getTitle()
                    );
                }

                p.setFinalUnitPriceMxn(finalUnitPrice);
                p.setFinalFreightMxn(finalFreight);
                p.setRefundedSavingsMxn(refund);
                p.setAssignedContainerIds(assignedContainers);
                p.setStatus(ParticipationStatus.CONFIRMED_VOUCHER_ISSUED);
                participationRepository.save(p);

                voucherService.issueVoucher(p, pool);
            }

            DynamicTierEngine.TierEvaluation eval = tierEngine.evaluate(
                    pool.getRetailReferencePriceMxn(), pool.getPriceTiers(), pool.getCurrentQuantity());
            broadcastPoolEvent(pool, eval, "POOL_FUNDED", false);
        } else {
            pool.setStatus(PoolStatus.FAILED_REFUNDED);
            poolRepository.save(pool);

            for (PoolParticipation p : participations) {
                if (p.getStatus() == ParticipationStatus.ESCROW_LOCKED && p.getLockedTotalMxn().compareTo(BigDecimal.ZERO) > 0) {
                    ledgerService.refundEscrow(
                            p.getMerchant().getId(),
                            p.getLockedTotalMxn(),
                            LedgerReferenceType.POOL_FAILED_REFUND,
                            pool.getId(),
                            "Reembolso 100% Todo o Nada (MOQ no alcanzado) · " + pool.getTitle()
                    );
                    p.setStatus(ParticipationStatus.REFUNDED);
                    p.setRefundedSavingsMxn(p.getLockedTotalMxn());
                    participationRepository.save(p);
                }
            }

            DynamicTierEngine.TierEvaluation eval = tierEngine.evaluate(
                    pool.getRetailReferencePriceMxn(), pool.getPriceTiers(), pool.getCurrentQuantity());
            broadcastPoolEvent(pool, eval, "POOL_FAILED_REFUNDED", false);
        }

        return getPoolDetail(poolId, actorId);
    }

    @Transactional
    public int settleExpiredPools() {
        List<DealPool> expired = poolRepository.findExpiredOpenPools(Instant.now());
        for (DealPool p : expired) {
            settlePool(p.getId(), false, null);
        }
        return expired.size();
    }

    public PackingModels.PackingPlan buildPackingPlan(DealPool pool, List<PoolParticipation> participations) {
        List<PackingModels.ParticipantDemand> demands = participations.stream()
                .map(pp -> new PackingModels.ParticipantDemand(
                        pp.getMerchant().getId(),
                        pp.getMerchant().getBusinessName(),
                        pp.getQuantity(),
                        pp.isHubHost()
                ))
                .toList();

        return packingOptimizer.optimize(
                pool.getUnitWeightKg(),
                pool.getUnitVolumeCm3(),
                pool.getContainerMaxWeightKg(),
                pool.getContainerMaxVolumeCm3(),
                pool.getShippingCostPerContainerMxn(),
                pool.getPackSize(),
                pool.getFulfillmentMode() == FulfillmentMode.CONSOLIDATED_SHIPPING,
                demands,
                configService.getHubHostDiscountRate()
        );
    }

    private PoolDtos.ParticipationDto toParticipationDto(PoolParticipation pp) {
        return new PoolDtos.ParticipationDto(
                pp.getId(),
                pp.getMerchant().getId(),
                pp.getMerchant().getBusinessName(),
                pp.getMerchant().getCityZone(),
                pp.getQuantity(),
                pp.getLockedUnitPriceMxn(),
                pp.getLockedFreightMxn(),
                pp.getLockedTotalMxn(),
                pp.getFinalUnitPriceMxn(),
                pp.getFinalFreightMxn(),
                pp.getRefundedSavingsMxn(),
                pp.getAssignedContainerIds() != null ? pp.getAssignedContainerIds() : List.of(),
                pp.isHubHost(),
                pp.getStatus(),
                pp.getCreatedAt()
        );
    }

    private Map<String, Object> toJsonMap(PackingModels.PackingPlan plan) {
        return objectMapper.convertValue(plan, new TypeReference<>() {});
    }

    private void broadcastPoolEvent(
            DealPool pool, DynamicTierEngine.TierEvaluation eval, String eventType, boolean tierDropped
    ) {
        if (messagingTemplate == null) return;
        PoolDtos.PoolLiveEvent event = new PoolDtos.PoolLiveEvent(
                eventType,
                pool.getId(),
                pool.getCurrentQuantity(),
                eval.activeUnitPriceMxn(),
                eval.savingsPctVsRetail(),
                eval.unitsToNextTier(),
                eval.nextTierPriceDropMxn(),
                pool.getTemperatureScore(),
                pool.getStatus(),
                tierDropped,
                Instant.now()
        );
        messagingTemplate.convertAndSend("/topic/pools/" + pool.getId(), event);
        messagingTemplate.convertAndSend("/topic/pools", event);
    }
}
