package com.lotegrid.pools;

import com.lotegrid.auth.LoteGridUserDetails;
import com.lotegrid.auth.UserRole;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/supplier/pools")
@RequiredArgsConstructor
public class SupplierPoolController {

    private final PoolService poolService;

    @GetMapping
    @PreAuthorize("hasAnyRole('SUPPLIER','ADMIN')")
    public ResponseEntity<List<PoolDtos.PoolDetailDto>> myPools(
            @AuthenticationPrincipal LoteGridUserDetails principal
    ) {
        return ResponseEntity.ok(poolService.getSupplierPools(principal.getUserId()));
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('SUPPLIER','ADMIN')")
    public ResponseEntity<PoolDtos.PoolDetailDto> create(
            @Valid @RequestBody PoolDtos.CreateSupplierPoolRequest request,
            @AuthenticationPrincipal LoteGridUserDetails principal
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(poolService.createSupplierPool(principal.getUserId(), request));
    }

    @PostMapping("/{id}/feature")
    @PreAuthorize("hasAnyRole('SUPPLIER','ADMIN')")
    public ResponseEntity<PoolDtos.PoolDetailDto> feature(
            @PathVariable UUID id,
            @AuthenticationPrincipal LoteGridUserDetails principal
    ) {
        boolean isAdmin = principal.getRole() == UserRole.ADMIN;
        return ResponseEntity.ok(poolService.featurePool(id, principal.getUserId(), isAdmin));
    }

    @PostMapping("/{id}/adopt")
    @PreAuthorize("hasAnyRole('SUPPLIER','ADMIN')")
    public ResponseEntity<PoolDtos.PoolDetailDto> adoptCommunityLead(
            @PathVariable UUID id,
            @AuthenticationPrincipal LoteGridUserDetails principal
    ) {
        return ResponseEntity.ok(poolService.adoptCommunityLead(id, principal.getUserId()));
    }

    @PostMapping("/{id}/settle")
    @PreAuthorize("hasAnyRole('SUPPLIER','ADMIN')")
    public ResponseEntity<PoolDtos.PoolDetailDto> settleEarly(
            @PathVariable UUID id,
            @AuthenticationPrincipal LoteGridUserDetails principal
    ) {
        return ResponseEntity.ok(poolService.settlePool(id, true, principal.getUserId()));
    }
}
