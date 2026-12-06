package com.lotegrid.vouchers;

import com.lotegrid.auth.User;
import com.lotegrid.auth.UserRepository;
import com.lotegrid.common.AuditLogService;
import com.lotegrid.common.DomainException;
import com.lotegrid.common.SystemConfigService;
import com.lotegrid.ledger.DoubleEntryLedgerService;
import com.lotegrid.ledger.WalletDtos;
import com.lotegrid.pools.DealPool;
import com.lotegrid.pools.DealPoolRepository;
import com.lotegrid.pools.ParticipationStatus;
import com.lotegrid.pools.PoolParticipation;
import com.lotegrid.pools.PoolParticipationRepository;
import com.lotegrid.pools.PoolStatus;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class VoucherService {

    private final PickupVoucherRepository voucherRepository;
    private final VoucherCryptoService cryptoService;
    private final DoubleEntryLedgerService ledgerService;
    private final SystemConfigService configService;
    private final PoolParticipationRepository participationRepository;
    private final DealPoolRepository poolRepository;
    private final UserRepository userRepository;
    private final AuditLogService auditLogService;

    @Transactional
    public PickupVoucher issueVoucher(PoolParticipation participation, DealPool pool) {
        if (pool.getSupplier() == null) {
            throw DomainException.conflict("POOL_NO_SUPPLIER",
                    "No se puede emitir Vale QR sin proveedor asignado.");
        }
        return voucherRepository.findByParticipationId(participation.getId())
                .orElseGet(() -> {
                    String code = cryptoService.generateVoucherCode();
                    while (voucherRepository.findByVoucherCodeWithDetails(code).isPresent()) {
                        code = cryptoService.generateVoucherCode();
                    }
                    String signature = cryptoService.sign(
                            code,
                            pool.getId(),
                            participation.getMerchant().getId(),
                            pool.getSupplier().getId(),
                            participation.getQuantity()
                    );
                    int validityDays = configService.getVoucherValidityDays();
                    PickupVoucher voucher = PickupVoucher.builder()
                            .participation(participation)
                            .pool(pool)
                            .merchant(participation.getMerchant())
                            .supplier(pool.getSupplier())
                            .voucherCode(code)
                            .hmacSignature(signature)
                            .status(VoucherStatus.ISSUED)
                            .expiresAt(Instant.now().plus(validityDays, ChronoUnit.DAYS))
                            .build();
                    return voucherRepository.save(voucher);
                });
    }

    @Transactional(readOnly = true)
    public List<VoucherDtos.VoucherDto> getMerchantVouchers(UUID merchantId) {
        return voucherRepository.findByMerchantIdWithDetails(merchantId)
                .stream()
                .map(this::toDto)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<VoucherDtos.VoucherDto> getSupplierVouchers(UUID supplierId) {
        return voucherRepository.findBySupplierIdWithDetails(supplierId)
                .stream()
                .map(this::toDto)
                .toList();
    }

    @Transactional
    public VoucherDtos.RedeemVoucherResponse redeemVoucher(
            VoucherDtos.RedeemVoucherRequest request,
            UUID redeemerId,
            boolean isAdmin
    ) {
        VoucherCryptoService.ParsedQrInput parsed = cryptoService.parseQrInput(
                request.qrPayload(), request.voucherCode(), request.hmacSignature());

        if (parsed.voucherCode() == null || parsed.voucherCode().isBlank()
                || parsed.hmacSignature() == null || parsed.hmacSignature().isBlank()) {
            throw DomainException.badRequest("INVALID_QR_PAYLOAD",
                    "Debes proporcionar un payload QR válido o código de vale + firma HMAC.");
        }

        PickupVoucher voucher = voucherRepository.findByVoucherCodeWithDetails(parsed.voucherCode())
                .orElseThrow(() -> DomainException.notFound("VOUCHER_NOT_FOUND",
                        "Vale QR no encontrado: " + parsed.voucherCode()));

        if (!isAdmin && !voucher.getSupplier().getId().equals(redeemerId)) {
            throw DomainException.forbidden("VOUCHER_SUPPLIER_MISMATCH",
                    "Este Vale QR pertenece a otro proveedor mayorista.");
        }

        if (voucher.getStatus() == VoucherStatus.REDEEMED) {
            throw DomainException.conflict("VOUCHER_ALREADY_REDEEMED",
                    "Este Vale QR ya fue canjeado anteriormente.");
        }
        if (voucher.getStatus() == VoucherStatus.DISPUTED) {
            throw DomainException.conflict("VOUCHER_DISPUTED",
                    "Este Vale QR tiene una disputa activa y su Escrow está congelado.");
        }
        if (voucher.getStatus() != VoucherStatus.ISSUED) {
            throw DomainException.conflict("VOUCHER_NOT_REDEEMABLE",
                    "El Vale QR no está en estado ISSUED (actual: " + voucher.getStatus() + ").");
        }
        if (voucher.getExpiresAt().isBefore(Instant.now())) {
            throw DomainException.unprocessable("VOUCHER_EXPIRED",
                    "El Vale QR ha expirado el " + voucher.getExpiresAt());
        }

        boolean validSig = cryptoService.verify(
                voucher.getVoucherCode(),
                voucher.getPool().getId(),
                voucher.getMerchant().getId(),
                voucher.getSupplier().getId(),
                voucher.getParticipation().getQuantity(),
                parsed.hmacSignature()
        );
        if (!validSig || !voucher.getHmacSignature().equalsIgnoreCase(parsed.hmacSignature())) {
            throw DomainException.unprocessable("INVALID_HMAC_SIGNATURE",
                    "Firma criptográfica HMAC-SHA256 inválida. Posible código alterado.");
        }

        PoolParticipation participation = voucher.getParticipation();
        BigDecimal grossAmount = computeFinalTotal(participation);
        BigDecimal feeRate = configService.getPlatformFeeRate();

        WalletDtos.ReleaseBreakdown breakdown = ledgerService.releaseVoucherEscrow(
                voucher.getMerchant().getId(),
                voucher.getSupplier().getId(),
                grossAmount,
                feeRate,
                voucher.getId(),
                "Canje Vale QR " + voucher.getVoucherCode() + " · " + voucher.getPool().getTitle()
        );

        User redeemer = userRepository.findById(redeemerId).orElse(voucher.getSupplier());
        voucher.setStatus(VoucherStatus.REDEEMED);
        voucher.setRedeemedAt(Instant.now());
        voucher.setRedeemedBy(redeemer);
        voucherRepository.save(voucher);

        participation.setStatus(ParticipationStatus.DELIVERED);
        participationRepository.save(participation);

        DealPool pool = voucher.getPool();
        boolean hasUndelivered = participationRepository.existsByPoolIdAndStatusNot(
                pool.getId(), ParticipationStatus.DELIVERED);
        if (!hasUndelivered) {
            pool.setStatus(PoolStatus.COMPLETED);
            poolRepository.save(pool);
        }

        auditLogService.record(
                redeemer,
                "VOUCHER_REDEEMED",
                "PICKUP_VOUCHER",
                voucher.getId(),
                Map.of(
                        "voucherCode", voucher.getVoucherCode(),
                        "grossMxn", breakdown.grossAmountMxn(),
                        "supplierPayoutMxn", breakdown.supplierPayoutMxn(),
                        "commissionMxn", breakdown.platformCommissionMxn()
                )
        );

        return new VoucherDtos.RedeemVoucherResponse(
                toDto(voucher),
                breakdown.grossAmountMxn(),
                breakdown.supplierPayoutMxn(),
                breakdown.platformCommissionMxn(),
                feeRate
        );
    }

    public BigDecimal computeFinalTotal(PoolParticipation p) {
        BigDecimal unit = p.getFinalUnitPriceMxn() != null ? p.getFinalUnitPriceMxn() : p.getLockedUnitPriceMxn();
        BigDecimal freight = p.getFinalFreightMxn() != null ? p.getFinalFreightMxn() : p.getLockedFreightMxn();
        BigDecimal computed = unit.multiply(BigDecimal.valueOf(p.getQuantity()))
                .add(freight)
                .setScale(2, RoundingMode.HALF_UP);
        return computed.min(p.getLockedTotalMxn()).setScale(2, RoundingMode.HALF_UP);
    }

    public VoucherDtos.VoucherDto toDto(PickupVoucher v) {
        PoolParticipation p = v.getParticipation();
        BigDecimal unit = p.getFinalUnitPriceMxn() != null ? p.getFinalUnitPriceMxn() : p.getLockedUnitPriceMxn();
        BigDecimal freight = p.getFinalFreightMxn() != null ? p.getFinalFreightMxn() : p.getLockedFreightMxn();
        BigDecimal total = computeFinalTotal(p);
        return new VoucherDtos.VoucherDto(
                v.getId(),
                p.getId(),
                v.getPool().getId(),
                v.getPool().getTitle(),
                v.getPool().getUnitLabel(),
                v.getPool().getFulfillmentMode(),
                v.getPool().getPickupAddress(),
                v.getMerchant().getId(),
                v.getMerchant().getBusinessName(),
                v.getSupplier().getId(),
                v.getSupplier().getBusinessName(),
                p.getQuantity(),
                unit,
                freight,
                total,
                p.getRefundedSavingsMxn(),
                p.getAssignedContainerIds() != null ? p.getAssignedContainerIds() : List.of(),
                v.getVoucherCode(),
                v.getHmacSignature(),
                cryptoService.buildQrPayload(v.getVoucherCode(), v.getHmacSignature()),
                v.getStatus(),
                v.getExpiresAt(),
                v.getRedeemedAt(),
                v.getCreatedAt()
        );
    }
}
