package com.lotegrid.ledger;

import com.lotegrid.auth.User;
import com.lotegrid.auth.UserRepository;
import com.lotegrid.common.DomainException;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageRequest;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class DoubleEntryLedgerService {

    private final LedgerAccountRepository accountRepository;
    private final LedgerTransactionRepository transactionRepository;
    private final LedgerEntryRepository entryRepository;
    private final UserRepository userRepository;

    @Autowired(required = false)
    private SimpMessagingTemplate messagingTemplate;

    @Transactional
    public void ensureSystemAccountsExist() {
        createSystemAccountIfMissing(LedgerAccountType.SYSTEM_FIAT_GATEWAY);
        createSystemAccountIfMissing(LedgerAccountType.PLATFORM_REVENUE);
    }

    private void createSystemAccountIfMissing(LedgerAccountType type) {
        if (accountRepository.findByUserIsNullAndAccountType(type).isEmpty()) {
            accountRepository.save(LedgerAccount.builder()
                    .user(null)
                    .accountType(type)
                    .balance(BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP))
                    .build());
        }
    }

    @Transactional
    public void initializeUserAccounts(User user) {
        ensureSystemAccountsExist();
        createUserAccountIfMissing(user, LedgerAccountType.USER_AVAILABLE);
        createUserAccountIfMissing(user, LedgerAccountType.USER_ESCROW);
        createUserAccountIfMissing(user, LedgerAccountType.SUPPLIER_PAYABLE);
    }

    private void createUserAccountIfMissing(User user, LedgerAccountType type) {
        if (accountRepository.findByUserIdAndAccountType(user.getId(), type).isEmpty()) {
            accountRepository.save(LedgerAccount.builder()
                    .user(user)
                    .accountType(type)
                    .balance(BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP))
                    .build());
        }
    }

    @Transactional
    public LedgerTransaction depositFiat(UUID userId, BigDecimal amount, String description) {
        BigDecimal normalized = requirePositiveAmount(amount);
        LedgerAccount gateway = getSystemAccount(LedgerAccountType.SYSTEM_FIAT_GATEWAY);
        LedgerAccount available = getOrCreateUserAccount(userId, LedgerAccountType.USER_AVAILABLE);

        String desc = (description == null || description.isBlank())
                ? "Recarga simulada MXN en billetera LoteGrid"
                : description;

        LedgerTransaction tx = recordTransfer(
                gateway, available, normalized, LedgerReferenceType.FIAT_DEPOSIT, userId, desc);
        notifyWalletUpdate(userId, "FIAT_DEPOSIT", desc, normalized);
        return tx;
    }

    @Transactional
    public LedgerTransaction withdrawFiat(
            UUID userId, BigDecimal amount, LedgerAccountType sourceType, String description
    ) {
        BigDecimal normalized = requirePositiveAmount(amount);
        LedgerAccountType effectiveSource = sourceType != null ? sourceType : LedgerAccountType.USER_AVAILABLE;
        if (effectiveSource != LedgerAccountType.USER_AVAILABLE
                && effectiveSource != LedgerAccountType.SUPPLIER_PAYABLE) {
            throw DomainException.badRequest("INVALID_WITHDRAW_SOURCE",
                    "Solo puedes retirar desde USER_AVAILABLE o SUPPLIER_PAYABLE.");
        }

        LedgerAccount source = getOrCreateUserAccount(userId, effectiveSource);
        LedgerAccount gateway = getSystemAccount(LedgerAccountType.SYSTEM_FIAT_GATEWAY);

        String desc = (description == null || description.isBlank())
                ? "Retiro SPEI simulado MXN desde " + effectiveSource.name()
                : description;

        LedgerTransaction tx = recordTransfer(
                source, gateway, normalized, LedgerReferenceType.FIAT_WITHDRAWAL, userId, desc);
        notifyWalletUpdate(userId, "FIAT_WITHDRAWAL", desc, normalized);
        return tx;
    }

    @Transactional
    public LedgerTransaction lockEscrow(UUID merchantId, BigDecimal amount, UUID poolId, String description) {
        BigDecimal normalized = requirePositiveAmount(amount);
        LedgerAccount available = getOrCreateUserAccount(merchantId, LedgerAccountType.USER_AVAILABLE);
        LedgerAccount escrow = getOrCreateUserAccount(merchantId, LedgerAccountType.USER_ESCROW);

        LedgerTransaction tx = recordTransfer(
                available, escrow, normalized, LedgerReferenceType.POOL_ESCROW_LOCK, poolId, description);
        notifyWalletUpdate(merchantId, "POOL_ESCROW_LOCK", description, normalized);
        return tx;
    }

    @Transactional
    public LedgerTransaction refundEscrow(
            UUID merchantId,
            BigDecimal amount,
            LedgerReferenceType refType,
            UUID refId,
            String description
    ) {
        BigDecimal normalized = requirePositiveAmount(amount);
        LedgerAccount escrow = getOrCreateUserAccount(merchantId, LedgerAccountType.USER_ESCROW);
        LedgerAccount available = getOrCreateUserAccount(merchantId, LedgerAccountType.USER_AVAILABLE);

        LedgerTransaction tx = recordTransfer(escrow, available, normalized, refType, refId, description);
        notifyWalletUpdate(merchantId, refType.name(), description, normalized);
        return tx;
    }

    @Transactional
    public WalletDtos.ReleaseBreakdown releaseVoucherEscrow(
            UUID merchantId,
            UUID supplierId,
            BigDecimal grossAmount,
            BigDecimal feeRate,
            UUID voucherId,
            String description
    ) {
        BigDecimal gross = requirePositiveAmount(grossAmount);
        BigDecimal commission = gross.multiply(feeRate).setScale(2, RoundingMode.HALF_UP);
        BigDecimal supplierPayout = gross.subtract(commission);

        if (supplierPayout.compareTo(BigDecimal.ZERO) <= 0) {
            throw DomainException.badRequest("INVALID_PAYOUT", "El monto neto al proveedor debe ser positivo.");
        }

        LedgerAccount merchantEscrow = getOrCreateUserAccount(merchantId, LedgerAccountType.USER_ESCROW);
        LedgerAccount supplierPayable = getOrCreateUserAccount(supplierId, LedgerAccountType.SUPPLIER_PAYABLE);
        LedgerAccount platformRevenue = getSystemAccount(LedgerAccountType.PLATFORM_REVENUE);

        recordTransfer(
                merchantEscrow,
                supplierPayable,
                supplierPayout,
                LedgerReferenceType.VOUCHER_RELEASE_PAYOUT,
                voucherId,
                description + " (Pago neto proveedor 97%)"
        );

        if (commission.compareTo(BigDecimal.ZERO) > 0) {
            recordTransfer(
                    merchantEscrow,
                    platformRevenue,
                    commission,
                    LedgerReferenceType.PLATFORM_COMMISSION,
                    voucherId,
                    description + " (Comisión LoteGrid " + feeRate.multiply(BigDecimal.valueOf(100)).stripTrailingZeros().toPlainString() + "%)"
            );
        }

        notifyWalletUpdate(merchantId, "VOUCHER_REDEEMED", "Entrega validada y Escrow liberado", gross);
        notifyWalletUpdate(supplierId, "SUPPLIER_PAYOUT", "Pago acreditado por Vale QR validado", supplierPayout);

        return new WalletDtos.ReleaseBreakdown(gross, supplierPayout, commission);
    }

    @Transactional
    public LedgerTransaction chargeFeaturedLotFee(UUID userId, BigDecimal feeAmount, UUID poolId, String description) {
        BigDecimal fee = requirePositiveAmount(feeAmount);
        LedgerAccount available = getOrCreateUserAccount(userId, LedgerAccountType.USER_AVAILABLE);
        LedgerAccount source = available;

        if (available.getBalance().compareTo(fee) < 0) {
            LedgerAccount payable = getOrCreateUserAccount(userId, LedgerAccountType.SUPPLIER_PAYABLE);
            if (payable.getBalance().compareTo(fee) >= 0) {
                source = payable;
            }
        }

        LedgerAccount revenue = getSystemAccount(LedgerAccountType.PLATFORM_REVENUE);
        LedgerTransaction tx = recordTransfer(
                source, revenue, fee, LedgerReferenceType.FEATURED_LOT_PAYMENT, poolId, description);
        notifyWalletUpdate(userId, "FEATURED_LOT_PAYMENT", description, fee);
        return tx;
    }

    @Transactional
    public LedgerTransaction recordTransfer(
            LedgerAccount debitAccount,
            LedgerAccount creditAccount,
            BigDecimal amount,
            LedgerReferenceType referenceType,
            UUID referenceId,
            String description
    ) {
        BigDecimal normalized = requirePositiveAmount(amount);
        if (debitAccount.getId().equals(creditAccount.getId())) {
            throw DomainException.badRequest("SAME_ACCOUNT_TRANSFER",
                    "No se puede transferir hacia la misma cuenta contable.");
        }

        BigDecimal newDebitBalance = debitAccount.getBalance().subtract(normalized).setScale(2, RoundingMode.HALF_UP);
        if (debitAccount.getAccountType() != LedgerAccountType.SYSTEM_FIAT_GATEWAY
                && newDebitBalance.compareTo(BigDecimal.ZERO) < 0) {
            throw DomainException.unprocessable(
                    "INSUFFICIENT_FUNDS",
                    "Saldo insuficiente en cuenta " + debitAccount.getAccountType()
                            + " (disponible: $" + debitAccount.getBalance() + " MXN, requerido: $" + normalized + " MXN)."
            );
        }

        BigDecimal newCreditBalance = creditAccount.getBalance().add(normalized).setScale(2, RoundingMode.HALF_UP);

        debitAccount.setBalance(newDebitBalance);
        creditAccount.setBalance(newCreditBalance);
        accountRepository.save(debitAccount);
        accountRepository.save(creditAccount);

        LedgerTransaction tx = transactionRepository.save(LedgerTransaction.builder()
                .referenceType(referenceType)
                .referenceId(referenceId)
                .description(description)
                .build());

        entryRepository.save(LedgerEntry.builder()
                .transaction(tx)
                .account(debitAccount)
                .entryType(LedgerEntryType.DEBIT)
                .amount(normalized)
                .balanceAfter(newDebitBalance)
                .build());

        entryRepository.save(LedgerEntry.builder()
                .transaction(tx)
                .account(creditAccount)
                .entryType(LedgerEntryType.CREDIT)
                .amount(normalized)
                .balanceAfter(newCreditBalance)
                .build());

        return tx;
    }

    @Transactional(readOnly = true)
    public WalletDtos.WalletSummaryDto getWalletSummary(UUID userId) {
        BigDecimal available = accountRepository.findByUserIdAndAccountType(userId, LedgerAccountType.USER_AVAILABLE)
                .map(LedgerAccount::getBalance).orElse(BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP));
        BigDecimal escrow = accountRepository.findByUserIdAndAccountType(userId, LedgerAccountType.USER_ESCROW)
                .map(LedgerAccount::getBalance).orElse(BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP));
        BigDecimal payable = accountRepository.findByUserIdAndAccountType(userId, LedgerAccountType.SUPPLIER_PAYABLE)
                .map(LedgerAccount::getBalance).orElse(BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP));
        BigDecimal refunds = entryRepository.sumUserTierDropRefunds(userId);
        return new WalletDtos.WalletSummaryDto(
                available.setScale(2, RoundingMode.HALF_UP),
                escrow.setScale(2, RoundingMode.HALF_UP),
                payable.setScale(2, RoundingMode.HALF_UP),
                refunds.setScale(2, RoundingMode.HALF_UP),
                "MXN"
        );
    }

    @Transactional(readOnly = true)
    public List<WalletDtos.LedgerEntryDto> getUserStatement(UUID userId, int limit) {
        return entryRepository.findUserStatement(userId, PageRequest.of(0, Math.min(Math.max(limit, 1), 200)))
                .stream()
                .map(WalletDtos.LedgerEntryDto::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public WalletDtos.ZeroSumAuditReport verifyZeroSumInvariant() {
        BigDecimal userAvailable = scale2(accountRepository.sumBalanceByAccountType(LedgerAccountType.USER_AVAILABLE));
        BigDecimal userEscrow = scale2(accountRepository.sumBalanceByAccountType(LedgerAccountType.USER_ESCROW));
        BigDecimal supplierPayable = scale2(accountRepository.sumBalanceByAccountType(LedgerAccountType.SUPPLIER_PAYABLE));
        BigDecimal platformRevenue = scale2(accountRepository.sumBalanceByAccountType(LedgerAccountType.PLATFORM_REVENUE));
        BigDecimal fiatGateway = scale2(accountRepository.sumBalanceByAccountType(LedgerAccountType.SYSTEM_FIAT_GATEWAY));

        BigDecimal totalLiability = userAvailable.add(userEscrow).add(supplierPayable).add(platformRevenue);
        BigDecimal delta = totalLiability.add(fiatGateway).setScale(2, RoundingMode.HALF_UP);

        BigDecimal totalDebits = scale2(entryRepository.sumAllByEntryType(LedgerEntryType.DEBIT));
        BigDecimal totalCredits = scale2(entryRepository.sumAllByEntryType(LedgerEntryType.CREDIT));

        boolean zeroSumValid = totalLiability.compareTo(fiatGateway.abs()) == 0
                && delta.compareTo(BigDecimal.ZERO) == 0;
        boolean doubleEntryBalanced = totalDebits.compareTo(totalCredits) == 0;

        return new WalletDtos.ZeroSumAuditReport(
                userAvailable,
                userEscrow,
                supplierPayable,
                platformRevenue,
                fiatGateway,
                totalLiability,
                delta,
                totalDebits,
                totalCredits,
                zeroSumValid,
                doubleEntryBalanced
        );
    }

    private LedgerAccount getSystemAccount(LedgerAccountType type) {
        return accountRepository.findByUserIsNullAndAccountType(type)
                .orElseGet(() -> {
                    ensureSystemAccountsExist();
                    return accountRepository.findByUserIsNullAndAccountType(type)
                            .orElseThrow(() -> new IllegalStateException("Cuenta de sistema ausente: " + type));
                });
    }

    private LedgerAccount getOrCreateUserAccount(UUID userId, LedgerAccountType type) {
        return accountRepository.findByUserIdAndAccountType(userId, type)
                .orElseGet(() -> {
                    User user = userRepository.findById(userId)
                            .orElseThrow(() -> DomainException.notFound("USER_NOT_FOUND", "Usuario no encontrado."));
                    return accountRepository.save(LedgerAccount.builder()
                            .user(user)
                            .accountType(type)
                            .balance(BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP))
                            .build());
                });
    }

    private BigDecimal requirePositiveAmount(BigDecimal amount) {
        if (amount == null || amount.compareTo(BigDecimal.ZERO) <= 0) {
            throw DomainException.badRequest("INVALID_AMOUNT", "El monto debe ser mayor a 0.00 MXN.");
        }
        return amount.setScale(2, RoundingMode.HALF_UP);
    }

    private BigDecimal scale2(BigDecimal val) {
        return (val != null ? val : BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);
    }

    private void notifyWalletUpdate(UUID userId, String eventType, String message, BigDecimal amount) {
        if (messagingTemplate == null) return;
        userRepository.findById(userId).ifPresent(user -> {
            WalletDtos.WalletEventPayload payload = new WalletDtos.WalletEventPayload(
                    eventType, message, amount, getWalletSummary(userId), Instant.now()
            );
            messagingTemplate.convertAndSendToUser(user.getEmail(), "/queue/wallet", payload);
        });
    }
}
