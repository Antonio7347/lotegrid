package com.lotegrid.admin;

import com.lotegrid.auth.LoteGridUserDetails;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/disputes")
@RequiredArgsConstructor
public class DisputeController {

    private final DisputeService disputeService;

    @PostMapping
    @PreAuthorize("hasAnyRole('MERCHANT','SUPPLIER')")
    public ResponseEntity<AdminDtos.DisputeDto> open(
            @AuthenticationPrincipal LoteGridUserDetails principal,
            @Valid @RequestBody AdminDtos.OpenDisputeRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(disputeService.openDispute(principal.getUserId(), request));
    }

    @GetMapping("/me")
    @PreAuthorize("hasAnyRole('MERCHANT','SUPPLIER','ADMIN')")
    public ResponseEntity<List<AdminDtos.DisputeDto>> myDisputes(
            @AuthenticationPrincipal LoteGridUserDetails principal
    ) {
        return ResponseEntity.ok(disputeService.listForUser(principal.getUserId()));
    }
}
