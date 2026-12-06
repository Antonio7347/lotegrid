package com.lotegrid.pools;

import com.lotegrid.auth.User;
import com.lotegrid.auth.UserRepository;
import com.lotegrid.auth.UserRole;
import com.lotegrid.common.SystemConfigService;
import com.lotegrid.ledger.DoubleEntryLedgerService;
import com.lotegrid.ledger.WalletDtos;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class DynamicTierEngineTest {

    @Autowired private DynamicTierEngine tierEngine;
    @Autowired private PoolService poolService;
    @Autowired private DoubleEntryLedgerService ledgerService;
    @Autowired private SystemConfigService configService;
    @Autowired private UserRepository userRepository;
    @Autowired private DealPoolRepository poolRepository;
    @Autowired private PasswordEncoder passwordEncoder;

    private User supplier;
    private User merchantA;
    private User merchantB;

    @BeforeEach
    void setUp() {
        configService.ensureDefaults();
        ledgerService.ensureSystemAccountsExist();
        poolService.ensureDefaultCategories();

        supplier = createUser("sup-" + UUID.randomUUID() + "@test.mx", "Proveedor Test", UserRole.SUPPLIER);
        merchantA = createUser("ma-" + UUID.randomUUID() + "@test.mx", "Comercio Alpha", UserRole.MERCHANT);
        merchantB = createUser("mb-" + UUID.randomUUID() + "@test.mx", "Comercio Beta", UserRole.MERCHANT);

        ledgerService.depositFiat(merchantA.getId(), new BigDecimal("20000.00"), "Depósito inicial A");
        ledgerService.depositFiat(merchantB.getId(), new BigDecimal("20000.00"), "Depósito inicial B");
    }

    @Test
    void shouldDropPriceAcrossTiersAndRefundExcessOnSettlement() {
        PoolDtos.PoolDetailDto pool = poolService.createSupplierPool(supplier.getId(),
                new PoolDtos.CreateSupplierPoolRequest(
                        "abarrotes-alimentos",
                        "Lote Café Escalonado Test",
                        "Descripción detallada de prueba para escalones dinámicos.",
                        null,
                        "bolsa 1 kg",
                        new BigDecimal("600.00"),
                        10, 60, 1,
                        FulfillmentMode.WAREHOUSE_PICKUP,
                        "Bodega Test 1",
                        new BigDecimal("1.000"),
                        new BigDecimal("1000.00"),
                        new BigDecimal("50.000"),
                        new BigDecimal("100000.00"),
                        BigDecimal.ZERO,
                        Instant.now().plus(2, ChronoUnit.DAYS),
                        false,
                        List.of(
                                new PoolDtos.TierInput(10, new BigDecimal("500.00")),
                                new PoolDtos.TierInput(30, new BigDecimal("430.00")),
                                new PoolDtos.TierInput(60, new BigDecimal("370.00"))
                        )
                ));

        // Merchant A joins 10 units at Tier 1 ($500 -> locks $5,000)
        PoolDtos.PoolDetailDto afterA = poolService.joinPool(pool.id(), merchantA.getId(), 10, false);
        assertThat(afterA.currentUnitPriceMxn()).isEqualByComparingTo("500.00");
        assertThat(afterA.unitsToNextTier()).isEqualTo(20);
        assertThat(ledgerService.getWalletSummary(merchantA.getId()).escrowMxn()).isEqualByComparingTo("5000.00");

        // Merchant B joins 20 units -> total 30 -> unlocks Tier 2 ($430) for everyone!
        PoolDtos.PoolDetailDto afterB = poolService.joinPool(pool.id(), merchantB.getId(), 20, false);
        assertThat(afterB.currentUnitPriceMxn()).isEqualByComparingTo("430.00");
        assertThat(ledgerService.getWalletSummary(merchantB.getId()).escrowMxn()).isEqualByComparingTo("8600.00");

        // Settle pool: Merchant A gets automatic TIER_DROP_REFUND = 10 * ($500 - $430) = $700.00!
        PoolDtos.PoolDetailDto settled = poolService.settlePool(pool.id(), true, supplier.getId());
        assertThat(settled.status()).isEqualTo(PoolStatus.FUNDED);

        WalletDtos.WalletSummaryDto walletA = ledgerService.getWalletSummary(merchantA.getId());
        assertThat(walletA.availableMxn()).isEqualByComparingTo("15700.00"); // 20000 - 5000 + 700
        assertThat(walletA.escrowMxn()).isEqualByComparingTo("4300.00");     // 10 * 430
        assertThat(walletA.tierDropRefundsMxn()).isEqualByComparingTo("700.00");

        // Zero-sum conservation holds
        assertThat(ledgerService.verifyZeroSumInvariant().zeroSumValid()).isTrue();
    }

    @Test
    void shouldFailAndRefund100PercentWhenMoqNotMet() {
        PoolDtos.PoolDetailDto poolDto = poolService.createSupplierPool(supplier.getId(),
                new PoolDtos.CreateSupplierPoolRequest(
                        "empaques-desechables",
                        "Lote Fallido MOQ Test",
                        "Prueba de regla Todo o Nada cuando no alcanza MOQ.",
                        null,
                        "caja",
                        new BigDecimal("400.00"),
                        20, 40, 1,
                        FulfillmentMode.WAREHOUSE_PICKUP,
                        "Bodega Test 2",
                        new BigDecimal("2.000"),
                        new BigDecimal("2000.00"),
                        new BigDecimal("50.000"),
                        new BigDecimal("100000.00"),
                        BigDecimal.ZERO,
                        Instant.now().plus(2, ChronoUnit.HOURS),
                        false,
                        List.of(
                                new PoolDtos.TierInput(20, new BigDecimal("300.00")),
                                new PoolDtos.TierInput(40, new BigDecimal("250.00"))
                        )
                ));

        // Only 5 units joined (MOQ is 20)
        poolService.joinPool(poolDto.id(), merchantA.getId(), 5, false);
        assertThat(ledgerService.getWalletSummary(merchantA.getId()).escrowMxn()).isEqualByComparingTo("1500.00");
        assertThat(ledgerService.getWalletSummary(merchantA.getId()).availableMxn()).isEqualByComparingTo("18500.00");

        // Expire deadline and settle
        DealPool entity = poolRepository.findById(poolDto.id()).orElseThrow();
        entity.setDeadlineAt(Instant.now().minus(5, ChronoUnit.MINUTES));
        poolRepository.saveAndFlush(entity);

        PoolDtos.PoolDetailDto settled = poolService.settlePool(poolDto.id(), false, null);
        assertThat(settled.status()).isEqualTo(PoolStatus.FAILED_REFUNDED);

        // 100% Escrow returned to Available
        WalletDtos.WalletSummaryDto walletA = ledgerService.getWalletSummary(merchantA.getId());
        assertThat(walletA.availableMxn()).isEqualByComparingTo("20000.00");
        assertThat(walletA.escrowMxn()).isEqualByComparingTo("0.00");
        assertThat(ledgerService.verifyZeroSumInvariant().zeroSumValid()).isTrue();
    }

    @Test
    void unitCalculationOfTierDropRefundShouldNeverBeNegative() {
        BigDecimal refund = tierEngine.calculateTierDropRefund(
                new BigDecimal("5000.00"), 10, new BigDecimal("430.00"), new BigDecimal("120.00")
        );
        assertThat(refund).isEqualByComparingTo("580.00");

        BigDecimal zeroRefund = tierEngine.calculateTierDropRefund(
                new BigDecimal("4000.00"), 10, new BigDecimal("430.00"), BigDecimal.ZERO
        );
        assertThat(zeroRefund).isEqualByComparingTo("0.00");
    }

    private User createUser(String email, String business, UserRole role) {
        User u = userRepository.save(User.builder()
                .email(email)
                .passwordHash(passwordEncoder.encode("Secret123!"))
                .fullName(business)
                .businessName(business)
                .cityZone("CDMX")
                .role(role)
                .verified(true)
                .active(true)
                .build());
        ledgerService.initializeUserAccounts(u);
        return u;
    }
}
