package com.lotegrid.ledger;

import com.lotegrid.auth.LoteGridUserDetails;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/wallet")
@RequiredArgsConstructor
public class WalletController {

    private final DoubleEntryLedgerService ledgerService;

    @GetMapping("/summary")
    @PreAuthorize("hasAnyRole('MERCHANT','SUPPLIER','ADMIN')")
    public ResponseEntity<WalletDtos.WalletSummaryDto> summary(
            @AuthenticationPrincipal LoteGridUserDetails principal
    ) {
        return ResponseEntity.ok(ledgerService.getWalletSummary(principal.getUserId()));
    }

    @GetMapping("/ledger")
    @PreAuthorize("hasAnyRole('MERCHANT','SUPPLIER','ADMIN')")
    public ResponseEntity<List<WalletDtos.LedgerEntryDto>> ledger(
            @AuthenticationPrincipal LoteGridUserDetails principal,
            @RequestParam(defaultValue = "60") int limit
    ) {
        return ResponseEntity.ok(ledgerService.getUserStatement(principal.getUserId(), limit));
    }

    @PostMapping("/deposit")
    @PreAuthorize("hasAnyRole('MERCHANT','SUPPLIER','ADMIN')")
    public ResponseEntity<WalletDtos.WalletSummaryDto> deposit(
            @AuthenticationPrincipal LoteGridUserDetails principal,
            @Valid @RequestBody WalletDtos.DepositRequest request
    ) {
        ledgerService.depositFiat(principal.getUserId(), request.amountMxn(), request.note());
        return ResponseEntity.ok(ledgerService.getWalletSummary(principal.getUserId()));
    }

    @PostMapping("/withdraw")
    @PreAuthorize("hasAnyRole('MERCHANT','SUPPLIER','ADMIN')")
    public ResponseEntity<WalletDtos.WalletSummaryDto> withdraw(
            @AuthenticationPrincipal LoteGridUserDetails principal,
            @Valid @RequestBody WalletDtos.WithdrawRequest request
    ) {
        ledgerService.withdrawFiat(
                principal.getUserId(),
                request.amountMxn(),
                request.sourceAccount(),
                request.note()
        );
        return ResponseEntity.ok(ledgerService.getWalletSummary(principal.getUserId()));
    }
}
