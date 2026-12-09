package com.lotegrid.admin;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.lotegrid.auth.AuthDtos;
import com.lotegrid.auth.JwtService;
import com.lotegrid.auth.User;
import com.lotegrid.auth.UserRepository;
import com.lotegrid.auth.UserRole;
import com.lotegrid.ledger.DoubleEntryLedgerService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class AdminUserCrudAndProfileTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private UserRepository userRepository;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private JwtService jwtService;
    @Autowired private DoubleEntryLedgerService ledgerService;

    private User admin;
    private User merchant;
    private String adminToken;
    private String merchantToken;

    @BeforeEach
    void setUp() {
        ledgerService.ensureSystemAccountsExist();
        admin = userRepository.save(User.builder()
                .email("admin-crud@lotegrid.mx")
                .passwordHash(passwordEncoder.encode("AdminPass123!"))
                .fullName("Admin Operaciones")
                .businessName("LoteGrid HQ")
                .cityZone("CDMX")
                .role(UserRole.ADMIN)
                .verified(true)
                .active(true)
                .build());
        ledgerService.initializeUserAccounts(admin);

        merchant = userRepository.save(User.builder()
                .email("merchant-crud@lotegrid.mx")
                .passwordHash(passwordEncoder.encode("MerchantPass123!"))
                .fullName("Ana Comercio")
                .businessName("Café Prueba")
                .cityZone("CDMX · Roma")
                .role(UserRole.MERCHANT)
                .verified(false)
                .active(true)
                .build());
        ledgerService.initializeUserAccounts(merchant);

        adminToken = jwtService.generateAccessToken(admin);
        merchantToken = jwtService.generateAccessToken(merchant);
    }

    @Test
    void adminCanCreateUpdateAndHardDeleteFreshUser() throws Exception {
        AdminDtos.CreateAdminUserRequest createReq = new AdminDtos.CreateAdminUserRequest(
                "nuevo@negocio.mx",
                "ClaveSegura123",
                "Carlos Ruiz",
                "Distribuidora Ruiz",
                "Abarrotes",
                "Guadalajara",
                UserRole.SUPPLIER,
                true
        );

        String createdJson = mockMvc.perform(post("/api/v1/admin/users")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(createReq)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.email").value("nuevo@negocio.mx"))
                .andExpect(jsonPath("$.role").value("SUPPLIER"))
                .andExpect(jsonPath("$.verified").value(true))
                .andReturn().getResponse().getContentAsString();

        UUID createdId = UUID.fromString(objectMapper.readTree(createdJson).get("id").asText());

        AdminDtos.UpdateAdminUserRequest updateReq = new AdminDtos.UpdateAdminUserRequest(
                "Carlos Ruiz Editado",
                "Distribuidora Ruiz MX",
                "Logística",
                "Monterrey",
                UserRole.SUPPLIER,
                false,
                true,
                null
        );

        mockMvc.perform(put("/api/v1/admin/users/" + createdId)
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(updateReq)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.businessName").value("Distribuidora Ruiz MX"))
                .andExpect(jsonPath("$.cityZone").value("Monterrey"))
                .andExpect(jsonPath("$.verified").value(false));

        mockMvc.perform(delete("/api/v1/admin/users/" + createdId)
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.hardDeleted").value(true));

        assertThat(userRepository.findById(createdId)).isEmpty();
    }

    @Test
    void adminDeleteDeactivatesUserWithImmutableLedgerHistoryAndBlocksSelfDelete() throws Exception {
        ledgerService.depositFiat(merchant.getId(), new BigDecimal("500.00"), "Depósito prueba");

        mockMvc.perform(delete("/api/v1/admin/users/" + merchant.getId())
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.hardDeleted").value(false));

        assertThat(userRepository.findById(merchant.getId())).isPresent();
        assertThat(userRepository.findById(merchant.getId()).orElseThrow().isActive()).isFalse();

        mockMvc.perform(delete("/api/v1/admin/users/" + admin.getId())
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isBadRequest());
    }

    @Test
    void merchantCannotCallAdminUserCrudEndpoints() throws Exception {
        mockMvc.perform(delete("/api/v1/admin/users/" + admin.getId())
                        .header("Authorization", "Bearer " + merchantToken))
                .andExpect(status().isForbidden());
    }

    @Test
    void authenticatedUserCanUpdateOwnProfileAndChangePassword() throws Exception {
        AuthDtos.UpdateProfileRequest updateProfile = new AuthDtos.UpdateProfileRequest(
                "Ana Comercio Actualizada",
                "Café Prueba Norte",
                "Cafetería",
                "CDMX · Condesa"
        );

        mockMvc.perform(patch("/api/v1/auth/me")
                        .header("Authorization", "Bearer " + merchantToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(updateProfile)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.businessName").value("Café Prueba Norte"))
                .andExpect(jsonPath("$.cityZone").value("CDMX · Condesa"));

        AuthDtos.ChangePasswordRequest changePwd = new AuthDtos.ChangePasswordRequest(
                "MerchantPass123!",
                "NuevaClaveSegura456!"
        );

        mockMvc.perform(post("/api/v1/auth/change-password")
                        .header("Authorization", "Bearer " + merchantToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(changePwd)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken").isNotEmpty());

        mockMvc.perform(get("/api/v1/auth/public-config"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.demoEnabled").value(false));
    }
}
