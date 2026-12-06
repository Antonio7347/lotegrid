package com.lotegrid.auth;

import com.lotegrid.common.SystemConfigService;
import com.lotegrid.ledger.DoubleEntryLedgerService;
import com.lotegrid.pools.PoolService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class SecurityRbacTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private JwtService jwtService;
    @Autowired private UserRepository userRepository;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private DoubleEntryLedgerService ledgerService;
    @Autowired private SystemConfigService configService;
    @Autowired private PoolService poolService;

    private String merchantToken;
    private String supplierToken;
    private String adminToken;

    @BeforeEach
    void setUp() {
        configService.ensureDefaults();
        ledgerService.ensureSystemAccountsExist();
        poolService.ensureDefaultCategories();

        merchantToken = jwtService.generateAccessToken(createUser("rbac-m-" + UUID.randomUUID() + "@test.mx", UserRole.MERCHANT));
        supplierToken = jwtService.generateAccessToken(createUser("rbac-s-" + UUID.randomUUID() + "@test.mx", UserRole.SUPPLIER));
        adminToken = jwtService.generateAccessToken(createUser("rbac-a-" + UUID.randomUUID() + "@test.mx", UserRole.ADMIN));
    }

    @Test
    void publicEndpointsShouldBeAccessibleWithoutAuth() throws Exception {
        mockMvc.perform(get("/api/v1/pools"))
                .andExpect(status().isOk());

        mockMvc.perform(get("/actuator/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"));
    }

    @Test
    void unauthenticatedRequestsToPrivateRoutesShouldReturn401() throws Exception {
        mockMvc.perform(get("/api/v1/wallet/summary"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void merchantMustReceive403OnSupplierAndAdminRoutes() throws Exception {
        mockMvc.perform(get("/api/v1/supplier/pools")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + merchantToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/v1/admin/economy/dashboard")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + merchantToken))
                .andExpect(status().isForbidden());

        // Merchant CAN access wallet and own vouchers
        mockMvc.perform(get("/api/v1/wallet/summary")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + merchantToken))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/v1/vouchers/me")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + merchantToken))
                .andExpect(status().isOk());
    }

    @Test
    void supplierMustReceive403OnAdminRoutesAnd200OnSupplierRoutes() throws Exception {
        mockMvc.perform(get("/api/v1/admin/economy/dashboard")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + supplierToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/v1/supplier/pools")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + supplierToken))
                .andExpect(status().isOk());
    }

    @Test
    void adminMustAccessEconomyDashboardAndVerifyZeroSum() throws Exception {
        mockMvc.perform(get("/api/v1/admin/economy/dashboard")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ledgerAudit.zeroSumValid").value(true));
    }

    private User createUser(String email, UserRole role) {
        User u = userRepository.save(User.builder()
                .email(email)
                .passwordHash(passwordEncoder.encode("Secret123!"))
                .fullName("RBAC " + role)
                .businessName("Negocio " + role)
                .cityZone("CDMX")
                .role(role)
                .verified(true)
                .active(true)
                .build());
        ledgerService.initializeUserAccounts(u);
        return u;
    }
}
