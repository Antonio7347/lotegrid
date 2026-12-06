package com.lotegrid.vouchers;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.HexFormat;
import java.util.Locale;
import java.util.UUID;

@Slf4j
@Service
public class VoucherCryptoService {

    private static final String HMAC_ALGORITHM = "HmacSHA256";
    private final byte[] secretBytes;
    private final SecureRandom secureRandom = new SecureRandom();

    public VoucherCryptoService(
            @Value("${lotegrid.voucher.hmac-secret:}") String hmacSecret,
            @Value("${lotegrid.jwt.secret:}") String jwtSecret,
            Environment environment
    ) {
        boolean isProd = environment.acceptsProfiles(Profiles.of("prod"));
        this.secretBytes = resolveSecret(hmacSecret, jwtSecret, isProd);
    }

    private byte[] resolveSecret(String hmacSecret, String jwtSecret, boolean isProd) {
        if (hmacSecret == null || hmacSecret.isBlank()) {
            if (isProd) {
                throw new IllegalStateException(
                        "VOUCHER_HMAC_SECRET es obligatorio en perfil prod (mínimo 32 bytes; genera con: openssl rand -base64 48).");
            }
            byte[] ephemeral = new byte[48];
            secureRandom.nextBytes(ephemeral);
            log.warn("VOUCHER_HMAC_SECRET no definido: usando llave HMAC efímera en memoria para entorno local/test.");
            return ephemeral;
        }

        if (isProd) {
            String lower = hmacSecret.toLowerCase(Locale.ROOT);
            if (hmacSecret.length() < 32 || lower.contains("change_me") || lower.contains("replace")
                    || lower.contains("placeholder") || lower.contains("example")) {
                throw new IllegalStateException(
                        "VOUCHER_HMAC_SECRET inválido o débil en perfil prod.");
            }
            if (hmacSecret.equals(jwtSecret)) {
                throw new IllegalStateException(
                        "VOUCHER_HMAC_SECRET debe ser una llave independiente y distinta a JWT_SECRET.");
            }
        }
        return hmacSecret.getBytes(StandardCharsets.UTF_8);
    }

    public String generateVoucherCode() {
        byte[] bytes = new byte[4];
        secureRandom.nextBytes(bytes);
        String hex = HexFormat.of().withUpperCase().formatHex(bytes);
        return "LG-" + hex.substring(0, 4) + "-" + hex.substring(4, 8);
    }

    public String sign(String voucherCode, UUID poolId, UUID merchantId, UUID supplierId, int quantity) {
        String canonical = voucherCode + "|" + poolId + "|" + merchantId + "|" + supplierId + "|" + quantity;
        try {
            Mac mac = Mac.getInstance(HMAC_ALGORITHM);
            mac.init(new SecretKeySpec(secretBytes, HMAC_ALGORITHM));
            byte[] rawHmac = mac.doFinal(canonical.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(rawHmac);
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("HMAC-SHA256 signing failed", e);
        }
    }

    public boolean verify(
            String voucherCode,
            UUID poolId,
            UUID merchantId,
            UUID supplierId,
            int quantity,
            String providedSignature
    ) {
        if (providedSignature == null || providedSignature.isBlank()) {
            return false;
        }
        String expected = sign(voucherCode, poolId, merchantId, supplierId, quantity);
        return MessageDigest.isEqual(
                expected.getBytes(StandardCharsets.UTF_8),
                providedSignature.trim().toLowerCase().getBytes(StandardCharsets.UTF_8)
        );
    }

    public String buildQrPayload(String voucherCode, String hmacSignature) {
        return "LOTEGRID|v1|" + voucherCode + "|" + hmacSignature;
    }

    public record ParsedQrInput(String voucherCode, String hmacSignature) {}

    public ParsedQrInput parseQrInput(String qrPayload, String voucherCode, String hmacSignature) {
        if (qrPayload != null && !qrPayload.isBlank()) {
            String trimmed = qrPayload.trim();
            if (trimmed.startsWith("LOTEGRID|v1|")) {
                String[] parts = trimmed.split("\\|");
                if (parts.length == 4) {
                    return new ParsedQrInput(parts[2].trim().toUpperCase(), parts[3].trim().toLowerCase());
                }
            }
        }
        return new ParsedQrInput(
                voucherCode != null ? voucherCode.trim().toUpperCase() : null,
                hmacSignature != null ? hmacSignature.trim().toLowerCase() : null
        );
    }
}
