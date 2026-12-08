package com.lotegrid.auth;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Base64;
import java.util.Date;
import java.util.HexFormat;
import java.util.Locale;
import java.util.Map;

@Slf4j
@Service
public class JwtService {

    private final SecretKey signingKey;
    private final long accessExpirationMs;
    private final long refreshExpirationMs;
    private final SecureRandom secureRandom = new SecureRandom();

    public JwtService(
            @Value("${lotegrid.jwt.secret:}") String secret,
            @Value("${lotegrid.jwt.expiration-ms:900000}") long accessExpirationMs,
            @Value("${lotegrid.jwt.refresh-expiration-ms:604800000}") long refreshExpirationMs,
            Environment environment
    ) {
        boolean isProd = environment.acceptsProfiles(Profiles.of("prod"));
        this.signingKey = deriveKey(secret, isProd);
        this.accessExpirationMs = accessExpirationMs;
        this.refreshExpirationMs = refreshExpirationMs;
    }

    private SecretKey deriveKey(String secret, boolean isProd) {
        if (secret == null || secret.isBlank()) {
            if (isProd) {
                throw new IllegalStateException(
                        "JWT_SECRET es obligatorio en perfil prod (mínimo 32 bytes; genera con: openssl rand -base64 48).");
            }
            byte[] ephemeral = new byte[48];
            secureRandom.nextBytes(ephemeral);
            log.warn("JWT_SECRET no definido: usando llave efímera en memoria para entorno local/test.");
            return Keys.hmacShaKeyFor(ephemeral);
        }

        if (isProd) {
            String lower = secret.toLowerCase(Locale.ROOT);
            if (secret.length() < 32 || lower.contains("change_me") || lower.contains("replace")
                    || lower.contains("placeholder") || lower.contains("example")) {
                throw new IllegalStateException(
                        "JWT_SECRET inválido o débil en perfil prod: proporciona un secreto criptográfico real de al menos 32 caracteres.");
            }
        }

        byte[] keyBytes;
        try {
            byte[] decoded = Base64.getDecoder().decode(secret);
            keyBytes = decoded.length >= 32 ? decoded : sha256Bytes(secret);
        } catch (IllegalArgumentException ex) {
            keyBytes = secret.getBytes(StandardCharsets.UTF_8);
            if (keyBytes.length < 32) {
                keyBytes = sha256Bytes(secret);
            }
        }
        return Keys.hmacShaKeyFor(keyBytes);
    }

    private byte[] sha256Bytes(String value) {
        try {
            return MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 unavailable", e);
        }
    }

    public String generateAccessToken(User user) {
        Instant now = Instant.now();
        return Jwts.builder()
                .subject(user.getEmail())
                .claims(Map.of(
                        "uid", user.getId().toString(),
                        "role", user.getRole().name(),
                        "business", user.getBusinessName()
                ))
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plusMillis(accessExpirationMs)))
                .signWith(signingKey)
                .compact();
    }

    public String generateRawRefreshToken() {
        byte[] bytes = new byte[48];
        secureRandom.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    public String hashRefreshToken(String rawToken) {
        return HexFormat.of().formatHex(sha256Bytes(rawToken));
    }

    public Claims parseClaims(String token) {
        return Jwts.parser()
                .verifyWith(signingKey)
                .build()
                .parseSignedClaims(token)
                .getPayload();
    }

    public String extractEmail(String token) {
        return parseClaims(token).getSubject();
    }

    public boolean isTokenValid(String token) {
        try {
            Claims claims = parseClaims(token);
            return claims.getExpiration().after(new Date());
        } catch (JwtException | IllegalArgumentException ex) {
            return false;
        }
    }

    public long getAccessExpirationMs() {
        return accessExpirationMs;
    }

    public long getRefreshExpirationMs() {
        return refreshExpirationMs;
    }
}
