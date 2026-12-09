package com.lotegrid.auth;

import com.lotegrid.common.AuditLogService;
import com.lotegrid.common.DomainException;
import com.lotegrid.ledger.DoubleEntryLedgerService;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class AuthService {

    private final UserRepository userRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final DoubleEntryLedgerService ledgerService;
    private final AuditLogService auditLogService;

    @Value("${lotegrid.seed.demo-enabled:false}")
    private boolean demoEnabled;

    public record AuthTokensResult(AuthDtos.AuthResponse response, String rawRefreshToken) {}

    @Transactional(readOnly = true)
    public AuthDtos.PublicAuthConfigDto getPublicConfig() {
        if (!demoEnabled) {
            return new AuthDtos.PublicAuthConfigDto(false, null);
        }
        String adminEmail = userRepository.findByRoleOrderByCreatedAtDesc(UserRole.ADMIN)
                .stream()
                .filter(User::isActive)
                .map(User::getEmail)
                .findFirst()
                .orElse("admin@lotegrid.mx");
        return new AuthDtos.PublicAuthConfigDto(true, adminEmail);
    }

    @Transactional
    public AuthTokensResult register(AuthDtos.RegisterRequest request) {
        if (request.role() == UserRole.ADMIN) {
            throw DomainException.forbidden("ADMIN_SELF_REGISTER_FORBIDDEN",
                    "No se permite el auto-registro con rol ADMIN.");
        }
        String normalizedEmail = request.email().trim().toLowerCase();
        if (userRepository.existsByEmailIgnoreCase(normalizedEmail)) {
            throw DomainException.conflict("EMAIL_ALREADY_REGISTERED",
                    "Ya existe una cuenta registrada con ese correo electrónico.");
        }

        User user = User.builder()
                .email(normalizedEmail)
                .passwordHash(passwordEncoder.encode(request.password()))
                .fullName(request.fullName().trim())
                .businessName(request.businessName().trim())
                .businessSector(request.businessSector() != null ? request.businessSector().trim() : null)
                .cityZone(request.cityZone().trim())
                .role(request.role())
                .verified(false)
                .active(true)
                .build();

        user = userRepository.save(user);
        ledgerService.initializeUserAccounts(user);

        return issueTokens(user);
    }

    @Transactional
    public AuthTokensResult login(AuthDtos.LoginRequest request) {
        User user = userRepository.findByEmailIgnoreCase(request.email().trim())
                .orElseThrow(() -> DomainException.unauthorized("INVALID_CREDENTIALS",
                        "Correo o contraseña incorrectos."));
        if (!user.isActive()) {
            throw DomainException.forbidden("ACCOUNT_DISABLED", "La cuenta está desactivada.");
        }
        if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            throw DomainException.unauthorized("INVALID_CREDENTIALS",
                    "Correo o contraseña incorrectos.");
        }

        return issueTokens(user);
    }

    @Transactional
    public AuthTokensResult refresh(String rawRefreshToken) {
        if (rawRefreshToken == null || rawRefreshToken.isBlank()) {
            throw DomainException.unauthorized("MISSING_REFRESH_TOKEN", "Refresh token ausente.");
        }
        String hash = jwtService.hashRefreshToken(rawRefreshToken);
        RefreshToken stored = refreshTokenRepository.findByTokenHash(hash)
                .orElseThrow(() -> DomainException.unauthorized("INVALID_REFRESH_TOKEN", "Refresh token inválido."));

        if (stored.isRevoked() || stored.getExpiresAt().isBefore(Instant.now())) {
            if (stored.isRevoked()) {
                refreshTokenRepository.revokeAllForUser(stored.getUser().getId());
            }
            throw DomainException.unauthorized("EXPIRED_REFRESH_TOKEN", "Refresh token expirado o revocado.");
        }

        stored.setRevoked(true);
        refreshTokenRepository.save(stored);

        User user = stored.getUser();
        if (!user.isActive()) {
            throw DomainException.forbidden("ACCOUNT_DISABLED", "La cuenta está desactivada.");
        }
        return issueTokens(user);
    }

    @Transactional
    public void logout(String rawRefreshToken) {
        if (rawRefreshToken == null || rawRefreshToken.isBlank()) {
            return;
        }
        String hash = jwtService.hashRefreshToken(rawRefreshToken);
        refreshTokenRepository.findByTokenHash(hash).ifPresent(token -> {
            token.setRevoked(true);
            refreshTokenRepository.save(token);
        });
    }

    @Transactional(readOnly = true)
    public AuthDtos.UserProfileDto getProfile(String email) {
        User user = userRepository.findByEmailIgnoreCase(email)
                .orElseThrow(() -> DomainException.notFound("USER_NOT_FOUND", "Usuario no encontrado."));
        return AuthDtos.UserProfileDto.from(user);
    }

    @Transactional
    public AuthDtos.UserProfileDto updateProfile(String email, AuthDtos.UpdateProfileRequest request) {
        User user = userRepository.findByEmailIgnoreCase(email)
                .orElseThrow(() -> DomainException.notFound("USER_NOT_FOUND", "Usuario no encontrado."));
        user.setFullName(request.fullName().trim());
        user.setBusinessName(request.businessName().trim());
        user.setBusinessSector(
                request.businessSector() != null && !request.businessSector().isBlank()
                        ? request.businessSector().trim()
                        : null
        );
        user.setCityZone(request.cityZone().trim());
        userRepository.save(user);

        auditLogService.record(user, "PROFILE_UPDATED", "USER", user.getId(),
                Map.of("businessName", user.getBusinessName(), "cityZone", user.getCityZone()));
        return AuthDtos.UserProfileDto.from(user);
    }

    @Transactional
    public AuthTokensResult changePassword(String email, AuthDtos.ChangePasswordRequest request) {
        User user = userRepository.findByEmailIgnoreCase(email)
                .orElseThrow(() -> DomainException.notFound("USER_NOT_FOUND", "Usuario no encontrado."));
        if (!passwordEncoder.matches(request.currentPassword(), user.getPasswordHash())) {
            throw DomainException.badRequest("INVALID_CURRENT_PASSWORD", "La contraseña actual no es correcta.");
        }
        if (request.currentPassword().equals(request.newPassword())) {
            throw DomainException.badRequest("SAME_PASSWORD", "La nueva contraseña debe ser diferente a la actual.");
        }
        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        userRepository.save(user);
        refreshTokenRepository.revokeAllForUser(user.getId());
        auditLogService.record(user, "PASSWORD_CHANGED", "USER", user.getId(), Map.of("email", user.getEmail()));
        return issueTokens(user);
    }

    private AuthTokensResult issueTokens(User user) {
        String accessToken = jwtService.generateAccessToken(user);
        String rawRefresh = jwtService.generateRawRefreshToken();
        RefreshToken refreshEntity = RefreshToken.builder()
                .user(user)
                .tokenHash(jwtService.hashRefreshToken(rawRefresh))
                .expiresAt(Instant.now().plusMillis(jwtService.getRefreshExpirationMs()))
                .revoked(false)
                .build();
        refreshTokenRepository.save(refreshEntity);

        AuthDtos.AuthResponse response = new AuthDtos.AuthResponse(
                accessToken,
                jwtService.getAccessExpirationMs(),
                AuthDtos.UserProfileDto.from(user)
        );
        return new AuthTokensResult(response, rawRefresh);
    }
}
