package com.lotegrid.admin;

import com.lotegrid.auth.User;
import com.lotegrid.auth.UserRepository;
import com.lotegrid.common.AuditLogService;
import com.lotegrid.common.DomainException;
import com.lotegrid.common.SystemConfigService;
import com.lotegrid.ledger.DoubleEntryLedgerService;
import com.lotegrid.ledger.LedgerReferenceType;
import com.lotegrid.pools.ParticipationStatus;
import com.lotegrid.pools.PoolParticipation;
import com.lotegrid.pools.PoolParticipationRepository;
import com.lotegrid.vouchers.PickupVoucher;
import com.lotegrid.vouchers.PickupVoucherRepository;
import com.lotegrid.vouchers.VoucherService;
import com.lotegrid.vouchers.VoucherStatus;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class DisputeService {

    private final DisputeRepository disputeRepository;
    private final PickupVoucherRepository voucherRepository;
    private final PoolParticipationRepository participationRepository;
    private final UserRepository userRepository;
    private final DoubleEntryLedgerService ledgerService;
    private final VoucherService voucherService;
    private final SystemConfigService configService;
    private final AuditLogService auditLogService;

    @Transactional
    public AdminDtos.DisputeDto openDispute(UUID actorId, AdminDtos.OpenDisputeRequest request) {
        PickupVoucher voucher = voucherRepository.findByIdWithDetails(request.voucherId())
                .orElseThrow(() -> DomainException.notFound("VOUCHER_NOT_FOUND", "Vale QR no encontrado."));
        User actor = userRepository.findById(actorId)
                .orElseThrow(() -> DomainException.notFound("USER_NOT_FOUND", "Usuario no encontrado."));

        boolean isParty = voucher.getMerchant().getId().equals(actorId)
                || voucher.getSupplier().getId().equals(actorId);
        if (!isParty) {
            throw DomainException.forbidden("NOT_VOUCHER_PARTY",
                    "Solo el comerciante o proveedor involucrado puede abrir una disputa sobre este vale.");
        }
        if (voucher.getStatus() != VoucherStatus.ISSUED) {
            throw DomainException.conflict("VOUCHER_CANNOT_DISPUTE",
                    "Solo se pueden disputar vales en estado ISSUED (estado actual: " + voucher.getStatus() + ").");
        }

        voucher.setStatus(VoucherStatus.DISPUTED);
        voucherRepository.save(voucher);

        PoolParticipation participation = voucher.getParticipation();
        participation.setStatus(ParticipationStatus.DISPUTED);
        participationRepository.save(participation);

        Dispute dispute = disputeRepository.save(Dispute.builder()
                .voucher(voucher)
                .openedBy(actor)
                .reason(request.reason().trim())
                .evidenceUrl(request.evidenceUrl() != null && !request.evidenceUrl().isBlank() ? request.evidenceUrl().trim() : null)
                .status(DisputeStatus.OPEN)
                .build());

        auditLogService.record(actor, "DISPUTE_OPENED", "DISPUTE", dispute.getId(),
                Map.of("voucherCode", voucher.getVoucherCode(), "reason", dispute.getReason()));

        return toDto(disputeRepository.findByIdWithDetails(dispute.getId()).orElse(dispute));
    }

    @Transactional(readOnly = true)
    public List<AdminDtos.DisputeDto> listAll() {
        return disputeRepository.findAllWithDetails().stream().map(this::toDto).toList();
    }

    @Transactional(readOnly = true)
    public List<AdminDtos.DisputeDto> listForUser(UUID userId) {
        return disputeRepository.findByParticipantUserId(userId).stream().map(this::toDto).toList();
    }

    @Transactional
    public AdminDtos.DisputeDto resolveDispute(UUID disputeId, UUID adminId, AdminDtos.ResolveDisputeRequest request) {
        if (request.resolution() != DisputeStatus.RESOLVED_REFUND_MERCHANT
                && request.resolution() != DisputeStatus.RESOLVED_PAY_SUPPLIER) {
            throw DomainException.badRequest("INVALID_RESOLUTION",
                    "La resolución debe ser RESOLVED_REFUND_MERCHANT o RESOLVED_PAY_SUPPLIER.");
        }

        Dispute dispute = disputeRepository.findByIdWithDetails(disputeId)
                .orElseThrow(() -> DomainException.notFound("DISPUTE_NOT_FOUND", "Disputa no encontrada."));

        if (dispute.getStatus() == DisputeStatus.RESOLVED_REFUND_MERCHANT
                || dispute.getStatus() == DisputeStatus.RESOLVED_PAY_SUPPLIER) {
            throw DomainException.conflict("DISPUTE_ALREADY_RESOLVED", "Esta disputa ya fue resuelta.");
        }

        User admin = userRepository.findById(adminId)
                .orElseThrow(() -> DomainException.notFound("ADMIN_NOT_FOUND", "Administrador no encontrado."));

        PickupVoucher voucher = dispute.getVoucher();
        PoolParticipation participation = voucher.getParticipation();
        BigDecimal frozenEscrow = voucherService.computeFinalTotal(participation);

        if (request.resolution() == DisputeStatus.RESOLVED_REFUND_MERCHANT) {
            ledgerService.refundEscrow(
                    voucher.getMerchant().getId(),
                    frozenEscrow,
                    LedgerReferenceType.DISPUTE_RESOLUTION,
                    dispute.getId(),
                    "Resolución de disputa a favor del Comerciante · Vale " + voucher.getVoucherCode()
            );
            voucher.setStatus(VoucherStatus.REFUNDED);
            participation.setStatus(ParticipationStatus.REFUNDED);
        } else {
            BigDecimal feeRate = configService.getPlatformFeeRate();
            ledgerService.releaseVoucherEscrow(
                    voucher.getMerchant().getId(),
                    voucher.getSupplier().getId(),
                    frozenEscrow,
                    feeRate,
                    voucher.getId(),
                    "Resolución de disputa a favor del Proveedor · Vale " + voucher.getVoucherCode()
            );
            voucher.setStatus(VoucherStatus.REDEEMED);
            voucher.setRedeemedAt(Instant.now());
            voucher.setRedeemedBy(admin);
            participation.setStatus(ParticipationStatus.DELIVERED);
        }

        voucherRepository.save(voucher);
        participationRepository.save(participation);

        dispute.setStatus(request.resolution());
        dispute.setResolvedBy(admin);
        dispute.setResolutionNotes(request.resolutionNotes().trim());
        dispute.setResolvedAt(Instant.now());
        disputeRepository.save(dispute);

        auditLogService.record(admin, "DISPUTE_RESOLVED", "DISPUTE", dispute.getId(),
                Map.of(
                        "resolution", request.resolution().name(),
                        "voucherCode", voucher.getVoucherCode(),
                        "amountMxn", frozenEscrow
                ));

        return toDto(dispute);
    }

    private AdminDtos.DisputeDto toDto(Dispute d) {
        PickupVoucher v = d.getVoucher();
        BigDecimal frozen = voucherService.computeFinalTotal(v.getParticipation());
        return new AdminDtos.DisputeDto(
                d.getId(),
                v.getId(),
                v.getVoucherCode(),
                v.getPool().getId(),
                v.getPool().getTitle(),
                v.getMerchant().getBusinessName(),
                v.getSupplier().getBusinessName(),
                frozen,
                d.getOpenedBy().getBusinessName(),
                d.getResolvedBy() != null ? d.getResolvedBy().getFullName() : null,
                d.getReason(),
                d.getEvidenceUrl(),
                d.getStatus(),
                d.getResolutionNotes(),
                d.getCreatedAt(),
                d.getResolvedAt()
        );
    }
}
