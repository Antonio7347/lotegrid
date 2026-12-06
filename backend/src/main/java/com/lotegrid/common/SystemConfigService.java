package com.lotegrid.common;

import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;

@Service
@RequiredArgsConstructor
public class SystemConfigService {

    public static final String KEY_PLATFORM_FEE_RATE = "PLATFORM_FEE_RATE";
    public static final String KEY_FEATURED_LOT_FEE_MXN = "FEATURED_LOT_FEE_MXN";
    public static final String KEY_HUB_HOST_DISCOUNT_RATE = "HUB_HOST_DISCOUNT_RATE";
    public static final String KEY_VOUCHER_VALIDITY_DAYS = "VOUCHER_VALIDITY_DAYS";

    private final SystemConfigRepository repository;

    @Value("${lotegrid.commerce.default-platform-fee-rate:0.03}")
    private BigDecimal defaultPlatformFeeRate;

    @Value("${lotegrid.commerce.default-featured-lot-fee-mxn:199.00}")
    private BigDecimal defaultFeaturedLotFeeMxn;

    @Transactional
    public void ensureDefaults() {
        createIfAbsent(KEY_PLATFORM_FEE_RATE, defaultPlatformFeeRate.toPlainString(),
                "Comisión de plataforma (3%) retenida al liberar Escrow tras escaneo QR");
        createIfAbsent(KEY_FEATURED_LOT_FEE_MXN, defaultFeaturedLotFeeMxn.toPlainString(),
                "Tarifa fija para destacar un lote en el feed principal");
        createIfAbsent(KEY_HUB_HOST_DISCOUNT_RATE, "0.05",
                "Descuento sobre flete otorgado al comerciante anfitrión de envío consolidado");
        createIfAbsent(KEY_VOUCHER_VALIDITY_DAYS, "7",
                "Días hábiles para recoger mercancía con Vale QR tras cerrarse un lote");
    }

    private void createIfAbsent(String key, String value, String description) {
        if (!repository.existsById(key)) {
            repository.save(SystemConfig.builder()
                    .configKey(key)
                    .configValue(value)
                    .description(description)
                    .build());
        }
    }

    @Transactional(readOnly = true)
    public BigDecimal getPlatformFeeRate() {
        return repository.findById(KEY_PLATFORM_FEE_RATE)
                .map(c -> new BigDecimal(c.getConfigValue()))
                .orElse(defaultPlatformFeeRate);
    }

    @Transactional(readOnly = true)
    public BigDecimal getFeaturedLotFeeMxn() {
        return repository.findById(KEY_FEATURED_LOT_FEE_MXN)
                .map(c -> new BigDecimal(c.getConfigValue()))
                .orElse(defaultFeaturedLotFeeMxn);
    }

    @Transactional(readOnly = true)
    public BigDecimal getHubHostDiscountRate() {
        return repository.findById(KEY_HUB_HOST_DISCOUNT_RATE)
                .map(c -> new BigDecimal(c.getConfigValue()))
                .orElse(new BigDecimal("0.05"));
    }

    @Transactional(readOnly = true)
    public int getVoucherValidityDays() {
        return repository.findById(KEY_VOUCHER_VALIDITY_DAYS)
                .map(c -> Integer.parseInt(c.getConfigValue()))
                .orElse(7);
    }

    @Transactional(readOnly = true)
    public List<SystemConfig> findAll() {
        return repository.findAll();
    }

    @Transactional
    public SystemConfig update(String key, String value, String description) {
        SystemConfig config = repository.findById(key)
                .orElseGet(() -> SystemConfig.builder().configKey(key).build());
        config.setConfigValue(value);
        if (description != null && !description.isBlank()) {
            config.setDescription(description);
        }
        return repository.save(config);
    }
}
