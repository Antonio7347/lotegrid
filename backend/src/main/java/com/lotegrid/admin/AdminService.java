package com.lotegrid.admin;

import com.lotegrid.auth.AuthDtos;
import com.lotegrid.auth.User;
import com.lotegrid.auth.UserRepository;
import com.lotegrid.auth.UserRole;
import com.lotegrid.common.AuditLog;
import com.lotegrid.common.AuditLogRepository;
import com.lotegrid.common.AuditLogService;
import com.lotegrid.common.DomainException;
import com.lotegrid.common.SystemConfig;
import com.lotegrid.common.SystemConfigService;
import com.lotegrid.ledger.DoubleEntryLedgerService;
import com.lotegrid.ledger.LedgerAccountType;
import com.lotegrid.ledger.LedgerEntryRepository;
import com.lotegrid.ledger.LedgerEntryType;
import com.lotegrid.ledger.LedgerReferenceType;
import com.lotegrid.ledger.WalletDtos;
import com.lotegrid.pools.DealPool;
import com.lotegrid.pools.DealPoolRepository;
import com.lotegrid.pools.PoolStatus;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class AdminService {

    private final DoubleEntryLedgerService ledgerService;
    private final LedgerEntryRepository ledgerEntryRepository;
    private final DealPoolRepository poolRepository;
    private final DisputeRepository disputeRepository;
    private final UserRepository userRepository;
    private final SystemConfigService configService;
    private final AuditLogRepository auditLogRepository;
    private final AuditLogService auditLogService;

    @Transactional(readOnly = true)
    public AdminDtos.EconomyDashboardDto getEconomyDashboard() {
        WalletDtos.ZeroSumAuditReport audit = ledgerService.verifyZeroSumInvariant();

        BigDecimal commissionRevenue = scale2(ledgerEntryRepository.sumAmountByAccountAndEntryAndRef(
                LedgerAccountType.PLATFORM_REVENUE, LedgerEntryType.CREDIT, LedgerReferenceType.PLATFORM_COMMISSION));
        BigDecimal featuredRevenue = scale2(ledgerEntryRepository.sumAmountByAccountAndEntryAndRef(
                LedgerAccountType.PLATFORM_REVENUE, LedgerEntryType.CREDIT, LedgerReferenceType.FEATURED_LOT_PAYMENT));

        List<DealPool> allPools = poolRepository.findAllWithDetails();
        BigDecimal gmv = BigDecimal.ZERO;
        BigDecimal totalSavings = BigDecimal.ZERO;

        for (DealPool p : allPools) {
            if (p.getStatus() == PoolStatus.FAILED_REFUNDED || p.getStatus() == PoolStatus.CANCELLED) continue;
            BigDecimal qty = BigDecimal.valueOf(p.getCurrentQuantity());
            BigDecimal poolVolume = p.getCurrentUnitPriceMxn().multiply(qty);
            BigDecimal retailVolume = p.getRetailReferencePriceMxn().multiply(qty);
            gmv = gmv.add(poolVolume);
            totalSavings = totalSavings.add(retailVolume.subtract(poolVolume).max(BigDecimal.ZERO));
        }

        return new AdminDtos.EconomyDashboardDto(
                audit,
                commissionRevenue,
                featuredRevenue,
                audit.totalPlatformRevenueMxn(),
                scale2(gmv),
                scale2(totalSavings),
                poolRepository.countByStatus(PoolStatus.OPEN),
                poolRepository.countByStatus(PoolStatus.FUNDED),
                poolRepository.countByStatus(PoolStatus.COMPLETED),
                disputeRepository.countByStatusIn(List.of(DisputeStatus.OPEN, DisputeStatus.UNDER_REVIEW)),
                userRepository.countByRole(UserRole.MERCHANT),
                userRepository.countByRole(UserRole.SUPPLIER),
                userRepository.countByRole(UserRole.ADMIN)
        );
    }

    @Transactional(readOnly = true)
    public List<AuthDtos.UserProfileDto> listUsers() {
        return userRepository.findAll(Sort.by(Sort.Direction.DESC, "createdAt"))
                .stream()
                .map(AuthDtos.UserProfileDto::from)
                .toList();
    }

    @Transactional
    public AuthDtos.UserProfileDto verifySupplier(UUID supplierId, boolean verified, UUID adminId) {
        User target = userRepository.findById(supplierId)
                .orElseThrow(() -> DomainException.notFound("USER_NOT_FOUND", "Usuario no encontrado."));
        target.setVerified(verified);
        userRepository.save(target);

        User admin = userRepository.findById(adminId).orElse(null);
        auditLogService.record(admin, verified ? "SUPPLIER_VERIFIED" : "SUPPLIER_UNVERIFIED",
                "USER", target.getId(), Map.of("email", target.getEmail(), "verified", verified));

        return AuthDtos.UserProfileDto.from(target);
    }

    @Transactional
    public AuthDtos.UserProfileDto updateUserRole(UUID userId, UserRole newRole, UUID adminId) {
        User target = userRepository.findById(userId)
                .orElseThrow(() -> DomainException.notFound("USER_NOT_FOUND", "Usuario no encontrado."));
        UserRole previous = target.getRole();
        target.setRole(newRole);
        userRepository.save(target);

        User admin = userRepository.findById(adminId).orElse(null);
        auditLogService.record(admin, "USER_ROLE_UPDATED", "USER", target.getId(),
                Map.of("previousRole", previous.name(), "newRole", newRole.name()));

        return AuthDtos.UserProfileDto.from(target);
    }

    @Transactional(readOnly = true)
    public List<AdminDtos.SystemConfigDto> getSystemConfigs() {
        return configService.findAll().stream()
                .map(c -> new AdminDtos.SystemConfigDto(
                        c.getConfigKey(), c.getConfigValue(), c.getDescription(), c.getUpdatedAt()))
                .toList();
    }

    @Transactional
    public AdminDtos.SystemConfigDto updateSystemConfig(String key, AdminDtos.UpdateConfigRequest req, UUID adminId) {
        SystemConfig saved = configService.update(key, req.value().trim(), req.description());
        User admin = userRepository.findById(adminId).orElse(null);
        auditLogService.record(admin, "SYSTEM_CONFIG_UPDATED", "SYSTEM_CONFIG", null,
                Map.of("key", key, "value", saved.getConfigValue()));
        return new AdminDtos.SystemConfigDto(
                saved.getConfigKey(), saved.getConfigValue(), saved.getDescription(), saved.getUpdatedAt());
    }

    @Transactional(readOnly = true)
    public List<AdminDtos.AuditLogDto> getRecentAuditLogs(int limit) {
        List<AuditLog> logs = auditLogRepository.findRecentWithActor(PageRequest.of(0, Math.min(Math.max(limit, 1), 200)));
        return logs.stream()
                .map(a -> new AdminDtos.AuditLogDto(
                        a.getId(),
                        a.getActor() != null ? a.getActor().getEmail() : "SYSTEM",
                        a.getActor() != null ? a.getActor().getBusinessName() : "Sistema LoteGrid",
                        a.getActor() != null ? a.getActor().getRole() : null,
                        a.getAction(),
                        a.getEntityType(),
                        a.getEntityId(),
                        a.getPayload(),
                        a.getCreatedAt()
                ))
                .toList();
    }

    private BigDecimal scale2(BigDecimal val) {
        return (val != null ? val : BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);
    }
}
