package com.lotegrid.vouchers;

import com.lotegrid.pools.FulfillmentMode;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class VoucherDtos {

    private VoucherDtos() {}

    public record RedeemVoucherRequest(
            String qrPayload,
            String voucherCode,
            String hmacSignature
    ) {}

    public record VoucherDto(
            UUID id,
            UUID participationId,
            UUID poolId,
            String poolTitle,
            String unitLabel,
            FulfillmentMode fulfillmentMode,
            String pickupAddress,
            UUID merchantId,
            String merchantBusinessName,
            UUID supplierId,
            String supplierBusinessName,
            int quantity,
            BigDecimal finalUnitPriceMxn,
            BigDecimal finalFreightMxn,
            BigDecimal finalTotalMxn,
            BigDecimal refundedSavingsMxn,
            List<Integer> assignedContainers,
            String voucherCode,
            String hmacSignature,
            String qrPayload,
            VoucherStatus status,
            Instant expiresAt,
            Instant redeemedAt,
            Instant createdAt
    ) {}

    public record RedeemVoucherResponse(
            VoucherDto voucher,
            BigDecimal grossEscrowReleasedMxn,
            BigDecimal supplierNetPayoutMxn,
            BigDecimal platformCommissionMxn,
            BigDecimal platformFeeRate
    ) {}
}
