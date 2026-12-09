package com.lotegrid.admin;

import com.lotegrid.auth.UserRole;
import com.lotegrid.ledger.WalletDtos;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;

public final class AdminDtos {

    private AdminDtos() {}

    public record OpenDisputeRequest(
            @NotNull UUID voucherId,
            @NotBlank @Size(min = 10, max = 2000) String reason,
            @Size(max = 500) String evidenceUrl
    ) {}

    public record ResolveDisputeRequest(
            @NotNull DisputeStatus resolution,
            @NotBlank @Size(min = 5, max = 2000) String resolutionNotes
    ) {}

    public record DisputeDto(
            UUID id,
            UUID voucherId,
            String voucherCode,
            UUID poolId,
            String poolTitle,
            String merchantBusinessName,
            String supplierBusinessName,
            BigDecimal frozenEscrowMxn,
            String openedByName,
            String resolvedByName,
            String reason,
            String evidenceUrl,
            DisputeStatus status,
            String resolutionNotes,
            Instant createdAt,
            Instant resolvedAt
    ) {}

    public record EconomyDashboardDto(
            WalletDtos.ZeroSumAuditReport ledgerAudit,
            BigDecimal commissionRevenueMxn,
            BigDecimal featuredLotRevenueMxn,
            BigDecimal totalPlatformRevenueMxn,
            BigDecimal gmvMxn,
            BigDecimal totalMerchantSavingsMxn,
            long openPoolsCount,
            long fundedPoolsCount,
            long completedPoolsCount,
            long openDisputesCount,
            long merchantCount,
            long supplierCount,
            long adminCount
    ) {}

    public record VerifySupplierRequest(boolean verified) {}

    public record UpdateUserRoleRequest(@NotNull UserRole role) {}

    public record CreateAdminUserRequest(
            @NotBlank @Email @Size(max = 180) String email,
            @NotBlank @Size(min = 8, max = 72) String password,
            @NotBlank @Size(max = 120) String fullName,
            @NotBlank @Size(max = 150) String businessName,
            @Size(max = 80) String businessSector,
            @NotBlank @Size(max = 120) String cityZone,
            @NotNull UserRole role,
            boolean verified
    ) {}

    public record UpdateAdminUserRequest(
            @NotBlank @Size(max = 120) String fullName,
            @NotBlank @Size(max = 150) String businessName,
            @Size(max = 80) String businessSector,
            @NotBlank @Size(max = 120) String cityZone,
            @NotNull UserRole role,
            boolean verified,
            boolean active,
            @Size(max = 72) String newPassword
    ) {}

    public record DeleteUserResponse(
            UUID userId,
            boolean hardDeleted,
            String message
    ) {}

    public record UpdateConfigRequest(
            @NotBlank @Size(max = 255) String value,
            String description
    ) {}

    public record SystemConfigDto(
            String configKey,
            String configValue,
            String description,
            Instant updatedAt
    ) {}

    public record AuditLogDto(
            UUID id,
            String actorEmail,
            String actorBusinessName,
            UserRole actorRole,
            String action,
            String entityType,
            UUID entityId,
            Map<String, Object> payload,
            Instant createdAt
    ) {}
}
