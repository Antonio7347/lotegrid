package com.lotegrid.admin;

import com.lotegrid.auth.AuthDtos;
import com.lotegrid.auth.RefreshTokenRepository;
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
import com.lotegrid.ledger.LedgerAccountRepository;
import com.lotegrid.ledger.LedgerAccountType;
import com.lotegrid.ledger.LedgerEntryRepository;
import com.lotegrid.ledger.LedgerEntryType;
import com.lotegrid.ledger.LedgerReferenceType;
import com.lotegrid.ledger.WalletDtos;
import com.lotegrid.pools.DealPool;
import com.lotegrid.pools.DealPoolRepository;
import com.lotegrid.pools.PoolParticipationRepository;
import com.lotegrid.pools.PoolStatus;
import com.lotegrid.social.PoolCommentRepository;
import com.lotegrid.social.PoolVoteRepository;
import com.lotegrid.vouchers.PickupVoucherRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.security.crypto.password.PasswordEncoder;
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
    private final LedgerAccountRepository ledgerAccountRepository;
    private final LedgerEntryRepository ledgerEntryRepository;
    private final DealPoolRepository poolRepository;
    private final PoolParticipationRepository participationRepository;
    private final PickupVoucherRepository voucherRepository;
    private final PoolCommentRepository commentRepository;
    private final PoolVoteRepository voteRepository;
    private final DisputeRepository disputeRepository;
    private final UserRepository userRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final PasswordEncoder passwordEncoder;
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
    public AuthDtos.UserProfileDto createUser(AdminDtos.CreateAdminUserRequest request, UUID adminId) {
        String normalizedEmail = request.email().trim().toLowerCase();
        if (userRepository.existsByEmailIgnoreCase(normalizedEmail)) {
            throw DomainException.conflict("EMAIL_ALREADY_REGISTERED",
                    "Ya existe una cuenta registrada con ese correo electrónico.");
        }

        User created = User.builder()
                .email(normalizedEmail)
                .passwordHash(passwordEncoder.encode(request.password()))
                .fullName(request.fullName().trim())
                .businessName(request.businessName().trim())
                .businessSector(
                        request.businessSector() != null && !request.businessSector().isBlank()
                                ? request.businessSector().trim()
                                : null
                )
                .cityZone(request.cityZone().trim())
                .role(request.role())
                .verified(request.verified())
                .active(true)
                .build();

        created = userRepository.save(created);
        ledgerService.initializeUserAccounts(created);

        User admin = userRepository.findById(adminId).orElse(null);
        auditLogService.record(admin, "USER_CREATED", "USER", created.getId(),
                Map.of("email", created.getEmail(), "role", created.getRole().name()));

        return AuthDtos.UserProfileDto.from(created);
    }

    @Transactional
    public AuthDtos.UserProfileDto updateUser(UUID userId, AdminDtos.UpdateAdminUserRequest request, UUID adminId) {
        User target = userRepository.findById(userId)
                .orElseThrow(() -> DomainException.notFound("USER_NOT_FOUND", "Usuario no encontrado."));

        if (userId.equals(adminId)) {
            if (request.role() != UserRole.ADMIN) {
                throw DomainException.badRequest("CANNOT_DEMOTE_SELF",
                        "No puedes quitarte el rol ADMIN a tu propia cuenta.");
            }
            if (!request.active()) {
                throw DomainException.badRequest("CANNOT_DEACTIVATE_SELF",
                        "No puedes desactivar tu propia cuenta de administrador.");
            }
        }

        if (request.newPassword() != null && !request.newPassword().isBlank()) {
            if (request.newPassword().length() < 8) {
                throw DomainException.badRequest("INVALID_PASSWORD",
                        "La nueva contraseña debe tener al menos 8 caracteres.");
            }
            target.setPasswordHash(passwordEncoder.encode(request.newPassword()));
            refreshTokenRepository.revokeAllForUser(userId);
        }

        target.setFullName(request.fullName().trim());
        target.setBusinessName(request.businessName().trim());
        target.setBusinessSector(
                request.businessSector() != null && !request.businessSector().isBlank()
                        ? request.businessSector().trim()
                        : null
        );
        target.setCityZone(request.cityZone().trim());
        target.setRole(request.role());
        target.setVerified(request.verified());
        boolean wasActive = target.isActive();
        target.setActive(request.active());
        userRepository.save(target);

        if (wasActive && !request.active()) {
            refreshTokenRepository.revokeAllForUser(userId);
        }

        User admin = userRepository.findById(adminId).orElse(null);
        auditLogService.record(admin, "USER_UPDATED", "USER", target.getId(),
                Map.of(
                        "email", target.getEmail(),
                        "role", target.getRole().name(),
                        "verified", target.isVerified(),
                        "active", target.isActive()
                ));

        return AuthDtos.UserProfileDto.from(target);
    }

    @Transactional
    public AdminDtos.DeleteUserResponse deleteUser(UUID userId, UUID adminId) {
        if (userId.equals(adminId)) {
            throw DomainException.badRequest("CANNOT_DELETE_SELF",
                    "No puedes eliminar tu propia cuenta de administrador.");
        }

        User target = userRepository.findById(userId)
                .orElseThrow(() -> DomainException.notFound("USER_NOT_FOUND", "Usuario no encontrado."));
        User admin = userRepository.findById(adminId).orElse(null);

        boolean hasNonZeroBalance = ledgerAccountRepository.findByUserId(userId).stream()
                .anyMatch(acc -> acc.getBalance() != null && acc.getBalance().compareTo(BigDecimal.ZERO) != 0);
        boolean hasImmutableHistory = hasNonZeroBalance
                || ledgerEntryRepository.existsByAccountUserId(userId)
                || poolRepository.existsByCreatorIdOrSupplierId(userId, userId)
                || participationRepository.existsByMerchantId(userId)
                || voucherRepository.existsByMerchantIdOrSupplierIdOrRedeemedById(userId, userId, userId)
                || disputeRepository.existsByOpenedByIdOrResolvedById(userId, userId)
                || commentRepository.existsByAuthorId(userId);

        if (hasImmutableHistory) {
            target.setActive(false);
            userRepository.save(target);
            refreshTokenRepository.revokeAllForUser(userId);
            auditLogService.record(admin, "USER_DEACTIVATED", "USER", target.getId(),
                    Map.of("email", target.getEmail(), "reason", "immutable_financial_or_pool_history"));
            return new AdminDtos.DeleteUserResponse(
                    userId,
                    false,
                    "El usuario tiene historial contable o lotes inmutables: se desactivó su cuenta y se revocó su acceso para preservar la integridad del libro mayor."
            );
        }

        String deletedEmail = target.getEmail();
        String deletedBusiness = target.getBusinessName();
        refreshTokenRepository.deleteByUserId(userId);
        voteRepository.deleteByIdUserId(userId);
        auditLogRepository.clearActorReferences(userId);
        ledgerAccountRepository.deleteByUserId(userId);
        userRepository.delete(target);

        auditLogService.record(admin, "USER_DELETED", "USER", userId,
                Map.of("email", deletedEmail, "businessName", deletedBusiness));

        return new AdminDtos.DeleteUserResponse(
                userId,
                true,
                "Usuario eliminado permanentemente del sistema."
        );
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
        if (userId.equals(adminId) && newRole != UserRole.ADMIN) {
            throw DomainException.badRequest("CANNOT_DEMOTE_SELF",
                    "No puedes quitarte el rol ADMIN a tu propia cuenta.");
        }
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
