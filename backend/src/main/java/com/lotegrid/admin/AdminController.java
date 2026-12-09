package com.lotegrid.admin;

import com.lotegrid.auth.AuthDtos;
import com.lotegrid.auth.LoteGridUserDetails;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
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

    @PostMapping("/users")
    public ResponseEntity<AuthDtos.UserProfileDto> createUser(
            @Valid @RequestBody AdminDtos.CreateAdminUserRequest request,
            @AuthenticationPrincipal LoteGridUserDetails principal
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(adminService.createUser(request, principal.getUserId()));
    }

    @PutMapping("/users/{id}")
    public ResponseEntity<AuthDtos.UserProfileDto> updateUser(
            @PathVariable UUID id,
            @Valid @RequestBody AdminDtos.UpdateAdminUserRequest request,
            @AuthenticationPrincipal LoteGridUserDetails principal
    ) {
        return ResponseEntity.ok(adminService.updateUser(id, request, principal.getUserId()));
    }

    @DeleteMapping("/users/{id}")
    public ResponseEntity<AdminDtos.DeleteUserResponse> deleteUser(
            @PathVariable UUID id,
            @AuthenticationPrincipal LoteGridUserDetails principal
    ) {
        return ResponseEntity.ok(adminService.deleteUser(id, principal.getUserId()));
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
