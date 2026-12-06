package com.lotegrid.ledger;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public final class WalletDtos {

    private WalletDtos() {}

    public record DepositRequest(
            @NotNull @DecimalMin("10.00") @DecimalMax("500000.00") BigDecimal amountMxn,
            String note
    ) {}

    public record WithdrawRequest(
            @NotNull @DecimalMin("10.00") @DecimalMax("500000.00") BigDecimal amountMxn,
            LedgerAccountType sourceAccount,
            String note
    ) {}

    public record WalletSummaryDto(
            BigDecimal availableMxn,
            BigDecimal escrowMxn,
            BigDecimal supplierPayableMxn,
            BigDecimal tierDropRefundsMxn,
            String currency
    ) {}

    public record LedgerEntryDto(
            UUID id,
            UUID transactionId,
            LedgerAccountType accountType,
            LedgerEntryType entryType,
            LedgerReferenceType referenceType,
            UUID referenceId,
            BigDecimal amountMxn,
            BigDecimal balanceAfterMxn,
            String description,
            Instant createdAt
    ) {
        public static LedgerEntryDto from(LedgerEntry e) {
            return new LedgerEntryDto(
                    e.getId(),
                    e.getTransaction().getId(),
                    e.getAccount().getAccountType(),
                    e.getEntryType(),
                    e.getTransaction().getReferenceType(),
                    e.getTransaction().getReferenceId(),
                    e.getAmount(),
                    e.getBalanceAfter(),
                    e.getTransaction().getDescription(),
                    e.getCreatedAt()
            );
        }
    }

    public record ReleaseBreakdown(
            BigDecimal grossAmountMxn,
            BigDecimal supplierPayoutMxn,
            BigDecimal platformCommissionMxn
    ) {}

    public record ZeroSumAuditReport(
            BigDecimal totalUserAvailableMxn,
            BigDecimal totalUserEscrowMxn,
            BigDecimal totalSupplierPayableMxn,
            BigDecimal totalPlatformRevenueMxn,
            BigDecimal systemFiatGatewayMxn,
            BigDecimal totalCirculatingLiabilityMxn,
            BigDecimal invariantDeltaMxn,
            BigDecimal totalDebitsMxn,
            BigDecimal totalCreditsMxn,
            boolean zeroSumValid,
            boolean doubleEntryBalanced
    ) {}

    public record WalletEventPayload(
            String eventType,
            String message,
            BigDecimal amountMxn,
            WalletSummaryDto summary,
            Instant timestamp
    ) {}
}
