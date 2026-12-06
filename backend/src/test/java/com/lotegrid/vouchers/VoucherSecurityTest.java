package com.lotegrid.vouchers;

import com.lotegrid.auth.User;
import com.lotegrid.auth.UserRepository;
import com.lotegrid.auth.UserRole;
import com.lotegrid.common.DomainException;
import com.lotegrid.common.SystemConfigService;
import com.lotegrid.ledger.DoubleEntryLedgerService;
import com.lotegrid.pools.FulfillmentMode;
import com.lotegrid.pools.PoolDtos;
import com.lotegrid.pools.PoolService;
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
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class VoucherSecurityTest {

    @Autowired private VoucherCryptoService cryptoService;
    @Autowired private VoucherService voucherService;
    @Autowired private PoolService poolService;
    @Autowired private DoubleEntryLedgerService ledgerService;
    @Autowired private SystemConfigService configService;
    @Autowired private UserRepository userRepository;
    @Autowired private PasswordEncoder passwordEncoder;

    private User supplier;
    private User merchant;

    @BeforeEach
    void setUp() {
        configService.ensureDefaults();
        ledgerService.ensureSystemAccountsExist();
        poolService.ensureDefaultCategories();

        supplier = createUser("vsup-" + UUID.randomUUID() + "@test.mx", UserRole.SUPPLIER);
        merchant = createUser("vmer-" + UUID.randomUUID() + "@test.mx", UserRole.MERCHANT);
        ledgerService.depositFiat(merchant.getId(), new BigDecimal("15000.00"), "Recarga QR test");
    }

    @Test
    void shouldVerifyValidHmacAndRejectTamperedOrReusedVouchers() {
        PoolDtos.PoolDetailDto pool = poolService.createSupplierPool(supplier.getId(),
                new PoolDtos.CreateSupplierPoolRequest(
                        "limpieza-industrial",
                        "Lote Bidones QR Test",
                        "Prueba criptográfica de firma HMAC-SHA256 en Vales QR.",
                        null,
                        "bidón 20L",
                        new BigDecimal("350.00"),
                        5, 20, 1,
                        FulfillmentMode.WAREHOUSE_PICKUP,
                        "Bodega QR",
                        new BigDecimal("10.000"),
                        new BigDecimal("10000.00"),
                        new BigDecimal("50.000"),
                        new BigDecimal("100000.00"),
                        BigDecimal.ZERO,
                        Instant.now().plus(1, ChronoUnit.DAYS),
                        false,
                        List.of(new PoolDtos.TierInput(5, new BigDecimal("200.00")))
                ));

        poolService.joinPool(pool.id(), merchant.getId(), 5, false);
        poolService.settlePool(pool.id(), true, supplier.getId());

        List<VoucherDtos.VoucherDto> vouchers = voucherService.getMerchantVouchers(merchant.getId());
        assertThat(vouchers).hasSize(1);
        VoucherDtos.VoucherDto voucher = vouchers.getFirst();

        // 1. Tampered signature must fail
        String tamperedSig = voucher.hmacSignature().substring(0, voucher.hmacSignature().length() - 2) + "ff";
        assertThatThrownBy(() -> voucherService.redeemVoucher(
                new VoucherDtos.RedeemVoucherRequest(null, voucher.voucherCode(), tamperedSig),
                supplier.getId(), false
        )).isInstanceOf(DomainException.class).hasMessageContaining("HMAC");

        // 2. Valid QR payload redeems atomically (97% supplier, 3% platform)
        VoucherDtos.RedeemVoucherResponse redeemed = voucherService.redeemVoucher(
                new VoucherDtos.RedeemVoucherRequest(voucher.qrPayload(), null, null),
                supplier.getId(), false
        );
        assertThat(redeemed.voucher().status()).isEqualTo(VoucherStatus.REDEEMED);
        assertThat(redeemed.grossEscrowReleasedMxn()).isEqualByComparingTo("1000.00");
        assertThat(redeemed.supplierNetPayoutMxn()).isEqualByComparingTo("970.00");
        assertThat(redeemed.platformCommissionMxn()).isEqualByComparingTo("30.00");

        // 3. Reusing an already-redeemed QR voucher must be rejected
        assertThatThrownBy(() -> voucherService.redeemVoucher(
                new VoucherDtos.RedeemVoucherRequest(voucher.qrPayload(), null, null),
                supplier.getId(), false
        )).isInstanceOf(DomainException.class).hasMessageContaining("canjeado");
    }

    @Test
    void cryptoServiceShouldDetectQuantityOrCodeModification() {
        UUID poolId = UUID.randomUUID();
        UUID merchantId = UUID.randomUUID();
        UUID supplierId = UUID.randomUUID();
        String code = cryptoService.generateVoucherCode();
        String sig = cryptoService.sign(code, poolId, merchantId, supplierId, 10);

        assertThat(cryptoService.verify(code, poolId, merchantId, supplierId, 10, sig)).isTrue();
        assertThat(cryptoService.verify(code, poolId, merchantId, supplierId, 11, sig)).isFalse();
        assertThat(cryptoService.verify("LG-0000-0000", poolId, merchantId, supplierId, 10, sig)).isFalse();
    }

    private User createUser(String email, UserRole role) {
        User u = userRepository.save(User.builder()
                .email(email)
                .passwordHash(passwordEncoder.encode("Secret123!"))
                .fullName("Voucher User")
                .businessName("Negocio QR")
                .cityZone("CDMX")
                .role(role)
                .verified(true)
                .active(true)
                .build());
        ledgerService.initializeUserAccounts(u);
        return u;
    }
}
