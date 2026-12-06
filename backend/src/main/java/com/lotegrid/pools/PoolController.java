package com.lotegrid.pools;

import com.lotegrid.auth.LoteGridUserDetails;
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
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/pools")
@RequiredArgsConstructor
public class PoolController {

    private final PoolService poolService;

    @GetMapping("/categories")
    public ResponseEntity<List<PoolDtos.CategoryDto>> categories() {
        return ResponseEntity.ok(poolService.listCategories());
    }

    @GetMapping
    public ResponseEntity<List<PoolDtos.PoolFeedItemDto>> feed(
            @RequestParam(defaultValue = "hot") String sort,
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "ALL") String status,
            @AuthenticationPrincipal LoteGridUserDetails principal
    ) {
        UUID userId = principal != null ? principal.getUserId() : null;
        return ResponseEntity.ok(poolService.getFeed(sort, category, search, status, userId));
    }

    @GetMapping("/{id}")
    public ResponseEntity<PoolDtos.PoolDetailDto> detail(
            @PathVariable UUID id,
            @AuthenticationPrincipal LoteGridUserDetails principal
    ) {
        UUID userId = principal != null ? principal.getUserId() : null;
        return ResponseEntity.ok(poolService.getPoolDetail(id, userId));
    }

    @PostMapping("/{id}/simulate")
    public ResponseEntity<PoolDtos.SimulationResponse> simulate(
            @PathVariable UUID id,
            @Valid @RequestBody PoolDtos.SimulateJoinRequest request,
            @AuthenticationPrincipal LoteGridUserDetails principal
    ) {
        UUID userId = principal != null ? principal.getUserId() : null;
        return ResponseEntity.ok(poolService.simulateJoin(id, request.quantity(), request.hubHost(), userId));
    }

    @PostMapping("/{id}/join")
    @PreAuthorize("hasRole('MERCHANT')")
    public ResponseEntity<PoolDtos.PoolDetailDto> join(
            @PathVariable UUID id,
            @Valid @RequestBody PoolDtos.JoinPoolRequest request,
            @AuthenticationPrincipal LoteGridUserDetails principal
    ) {
        return ResponseEntity.ok(poolService.joinPool(id, principal.getUserId(), request.quantity(), request.hubHost()));
    }

    @PostMapping("/community-lead")
    @PreAuthorize("hasRole('MERCHANT')")
    public ResponseEntity<PoolDtos.PoolDetailDto> createCommunityLead(
            @Valid @RequestBody PoolDtos.CreateCommunityLeadRequest request,
            @AuthenticationPrincipal LoteGridUserDetails principal
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(poolService.createCommunityLead(principal.getUserId(), request));
    }
}
