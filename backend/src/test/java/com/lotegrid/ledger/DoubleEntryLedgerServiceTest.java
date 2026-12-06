package com.lotegrid.ledger;

import com.lotegrid.auth.User;
import com.lotegrid.auth.UserRepository;
import com.lotegrid.auth.UserRole;
import com.lotegrid.common.DomainException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class DoubleEntryLedgerServiceTest {

    @Autowired private DoubleEntryLedgerService ledgerService;
    @Autowired private UserRepository userRepository;
    @Autowired private PasswordEncoder passwordEncoder;

    private User merchant;
    private User supplier;

    @BeforeEach
    void setUp() {
        ledgerService.ensureSystemAccountsExist();
        merchant = createUser("m-" + UUID.randomUUID() + "@ledger.mx", UserRole.MERCHANT);
        supplier = createUser("s-" + UUID.randomUUID() + "@ledger.mx", UserRole.SUPPLIER);
    }

    @Test
    void shouldPreserveZeroSumAndSplit97ToSupplierAnd3ToPlatformOnVoucherRelease() {
        ledgerService.depositFiat(merchant.getId(), new BigDecimal("10000.00"), "Recarga MXN");
        ledgerService.lockEscrow(merchant.getId(), new BigDecimal("4000.00"), UUID.randomUUID(), "Bloqueo lote");

        WalletDtos.WalletSummaryDto afterLock = ledgerService.getWalletSummary(merchant.getId());
        assertThat(afterLock.availableMxn()).isEqualByComparingTo("6000.00");
        assertThat(afterLock.escrowMxn()).isEqualByComparingTo("4000.00");

        WalletDtos.ReleaseBreakdown breakdown = ledgerService.releaseVoucherEscrow(
                merchant.getId(),
                supplier.getId(),
                new BigDecimal("4000.00"),
                new BigDecimal("0.03"),
                UUID.randomUUID(),
                "Liberación Vale QR"
        );

        assertThat(breakdown.supplierPayoutMxn()).isEqualByComparingTo("3880.00");
        assertThat(breakdown.platformCommissionMxn()).isEqualByComparingTo("120.00");

        assertThat(ledgerService.getWalletSummary(merchant.getId()).escrowMxn()).isEqualByComparingTo("0.00");
        assertThat(ledgerService.getWalletSummary(supplier.getId()).supplierPayableMxn()).isEqualByComparingTo("3880.00");

        WalletDtos.ZeroSumAuditReport audit = ledgerService.verifyZeroSumInvariant();
        assertThat(audit.zeroSumValid()).isTrue();
        assertThat(audit.doubleEntryBalanced()).isTrue();
        assertThat(audit.invariantDeltaMxn()).isEqualByComparingTo("0.00");
        assertThat(audit.totalDebitsMxn()).isEqualByComparingTo(audit.totalCreditsMxn());
    }

    @Test
    void shouldRejectNegativeBalanceOnEscrowLockAndWithdrawal() {
        ledgerService.depositFiat(merchant.getId(), new BigDecimal("500.00"), "Depósito pequeño");

        assertThatThrownBy(() ->
                ledgerService.lockEscrow(merchant.getId(), new BigDecimal("500.01"), UUID.randomUUID(), "Exceso"))
                .isInstanceOf(DomainException.class)
                .hasMessageContaining("Saldo insuficiente");

        assertThatThrownBy(() ->
                ledgerService.withdrawFiat(merchant.getId(), new BigDecimal("600.00"), LedgerAccountType.USER_AVAILABLE, "Retiro excesivo"))
                .isInstanceOf(DomainException.class)
                .hasMessageContaining("Saldo insuficiente");

        assertThat(ledgerService.getWalletSummary(merchant.getId()).availableMxn()).isEqualByComparingTo("500.00");
        assertThat(ledgerService.verifyZeroSumInvariant().zeroSumValid()).isTrue();
    }

    private User createUser(String email, UserRole role) {
        User u = userRepository.save(User.builder()
                .email(email)
                .passwordHash(passwordEncoder.encode("Password123!"))
                .fullName("Test User")
                .businessName("Negocio Test")
                .cityZone("CDMX")
                .role(role)
                .active(true)
                .build());
        ledgerService.initializeUserAccounts(u);
        return u;
    }
}
