package com.lotegrid.admin;

import com.lotegrid.auth.AuthDtos;
import com.lotegrid.auth.LoteGridUserDetails;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/admin")
@PreAuthorize("hasRole('ADMIN')")
@RequiredArgsConstructor
public class AdminController {

    private final AdminService adminService;
    private final DisputeService disputeService;

    @GetMapping("/economy/dashboard")
    public ResponseEntity<AdminDtos.EconomyDashboardDto> economyDashboard() {
        return ResponseEntity.ok(adminService.getEconomyDashboard());
    }

    @GetMapping("/disputes")
    public ResponseEntity<List<AdminDtos.DisputeDto>> disputes() {
        return ResponseEntity.ok(disputeService.listAll());
    }

    @PostMapping("/disputes/{id}/resolve")
    public ResponseEntity<AdminDtos.DisputeDto> resolveDispute(
            @PathVariable UUID id,
            @Valid @RequestBody AdminDtos.ResolveDisputeRequest request,
            @AuthenticationPrincipal LoteGridUserDetails principal
    ) {
        return ResponseEntity.ok(disputeService.resolveDispute(id, principal.getUserId(), request));
    }

    @GetMapping("/users")
    public ResponseEntity<List<AuthDtos.UserProfileDto>> users() {
        return ResponseEntity.ok(adminService.listUsers());
    }

    @PatchMapping("/suppliers/{id}/verify")
    public ResponseEntity<AuthDtos.UserProfileDto> verifySupplier(
            @PathVariable UUID id,
            @RequestBody AdminDtos.VerifySupplierRequest request,
            @AuthenticationPrincipal LoteGridUserDetails principal
    ) {
        return ResponseEntity.ok(adminService.verifySupplier(id, request.verified(), principal.getUserId()));
    }

    @PatchMapping("/users/{id}/role")
    public ResponseEntity<AuthDtos.UserProfileDto> updateRole(
            @PathVariable UUID id,
            @Valid @RequestBody AdminDtos.UpdateUserRoleRequest request,
            @AuthenticationPrincipal LoteGridUserDetails principal
    ) {
        return ResponseEntity.ok(adminService.updateUserRole(id, request.role(), principal.getUserId()));
    }

    @GetMapping("/config")
    public ResponseEntity<List<AdminDtos.SystemConfigDto>> config() {
        return ResponseEntity.ok(adminService.getSystemConfigs());
    }

    @PutMapping("/config/{key}")
    public ResponseEntity<AdminDtos.SystemConfigDto> updateConfig(
            @PathVariable String key,
            @Valid @RequestBody AdminDtos.UpdateConfigRequest request,
            @AuthenticationPrincipal LoteGridUserDetails principal
    ) {
        return ResponseEntity.ok(adminService.updateSystemConfig(key, request, principal.getUserId()));
    }

    @GetMapping("/audit-logs")
    public ResponseEntity<List<AdminDtos.AuditLogDto>> auditLogs(
            @RequestParam(defaultValue = "80") int limit
    ) {
        return ResponseEntity.ok(adminService.getRecentAuditLogs(limit));
    }
}
