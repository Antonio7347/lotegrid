package com.lotegrid.auth;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public final class AuthDtos {

    private AuthDtos() {}

    public record RegisterRequest(
            @NotBlank @Email @Size(max = 180) String email,
            @NotBlank @Size(min = 8, max = 72) String password,
            @NotBlank @Size(max = 120) String fullName,
            @NotBlank @Size(max = 150) String businessName,
            @Size(max = 80) String businessSector,
            @NotBlank @Size(max = 120) String cityZone,
            @NotNull UserRole role
    ) {}

    public record LoginRequest(
            @NotBlank @Email String email,
            @NotBlank String password
    ) {}

    public record UserProfileDto(
            UUID id,
            String email,
            String fullName,
            String businessName,
            String businessSector,
            String cityZone,
            UserRole role,
            boolean verified,
            BigDecimal reputationScore,
            boolean active,
            Instant createdAt
    ) {
        public static UserProfileDto from(User u) {
            return new UserProfileDto(
                    u.getId(),
                    u.getEmail(),
                    u.getFullName(),
                    u.getBusinessName(),
                    u.getBusinessSector(),
                    u.getCityZone(),
                    u.getRole(),
                    u.isVerified(),
                    u.getReputationScore(),
                    u.isActive(),
                    u.getCreatedAt()
            );
        }
    }

    public record AuthResponse(
            String accessToken,
            long expiresInMs,
            UserProfileDto user
    ) {}

    public record UpdateProfileRequest(
            @NotBlank @Size(max = 120) String fullName,
            @NotBlank @Size(max = 150) String businessName,
            @Size(max = 80) String businessSector,
            @NotBlank @Size(max = 120) String cityZone
    ) {}

    public record ChangePasswordRequest(
            @NotBlank String currentPassword,
            @NotBlank @Size(min = 8, max = 72) String newPassword
    ) {}

    public record PublicAuthConfigDto(
            boolean demoEnabled,
            String demoAdminEmail
    ) {}
}
