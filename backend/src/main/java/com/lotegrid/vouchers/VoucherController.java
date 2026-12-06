package com.lotegrid.vouchers;

import com.lotegrid.auth.LoteGridUserDetails;
import com.lotegrid.auth.UserRole;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequiredArgsConstructor
public class VoucherController {

    private final VoucherService voucherService;

    @GetMapping("/api/v1/vouchers/me")
    @PreAuthorize("hasRole('MERCHANT')")
    public ResponseEntity<List<VoucherDtos.VoucherDto>> myVouchers(
            @AuthenticationPrincipal LoteGridUserDetails principal
    ) {
        return ResponseEntity.ok(voucherService.getMerchantVouchers(principal.getUserId()));
    }

    @GetMapping("/api/v1/supplier/vouchers")
    @PreAuthorize("hasAnyRole('SUPPLIER','ADMIN')")
    public ResponseEntity<List<VoucherDtos.VoucherDto>> supplierVouchers(
            @AuthenticationPrincipal LoteGridUserDetails principal
    ) {
        return ResponseEntity.ok(voucherService.getSupplierVouchers(principal.getUserId()));
    }

    @PostMapping("/api/v1/supplier/vouchers/redeem")
    @PreAuthorize("hasAnyRole('SUPPLIER','ADMIN')")
    public ResponseEntity<VoucherDtos.RedeemVoucherResponse> redeemVoucher(
            @AuthenticationPrincipal LoteGridUserDetails principal,
            @Valid @RequestBody VoucherDtos.RedeemVoucherRequest request
    ) {
        boolean isAdmin = principal.getRole() == UserRole.ADMIN;
        return ResponseEntity.ok(voucherService.redeemVoucher(request, principal.getUserId(), isAdmin));
    }
}
