package com.lotegrid.common;

import com.lotegrid.admin.AdminDtos;
import com.lotegrid.admin.DisputeService;
import com.lotegrid.auth.User;
import com.lotegrid.auth.UserRepository;
import com.lotegrid.auth.UserRole;
import com.lotegrid.ledger.DoubleEntryLedgerService;
import com.lotegrid.pools.DealPool;
import com.lotegrid.pools.DealPoolRepository;
import com.lotegrid.pools.FulfillmentMode;
import com.lotegrid.pools.PoolDtos;
import com.lotegrid.pools.PoolService;
import com.lotegrid.social.SocialService;
import com.lotegrid.vouchers.VoucherDtos;
import com.lotegrid.vouchers.VoucherService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.security.SecureRandom;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Base64;
import java.util.List;
import java.util.UUID;

/**
 * Inicializador de datos de LoteGrid:
 * - Siempre asegura configuración base, cuentas de sistema del Ledger y categorías.
 * - Si se proveen ADMIN_EMAIL y ADMIN_PASSWORD por variables de entorno, crea el Admin inicial (idempotente).
 * - Solo si `lotegrid.seed.demo-enabled=true` (habilitado por defecto en dev/h2, desactivado en prod) siembra el catálogo demo.
 */
@Slf4j
@Component
@Profile("!test")
@RequiredArgsConstructor
public class DataInitializer implements ApplicationRunner {

    private final SystemConfigService systemConfigService;
    private final DoubleEntryLedgerService ledgerService;
    private final PoolService poolService;
    private final SocialService socialService;
    private final VoucherService voucherService;
    private final DisputeService disputeService;
    private final UserRepository userRepository;
    private final DealPoolRepository poolRepository;
    private final PasswordEncoder passwordEncoder;
    private final Environment environment;

    @Value("${lotegrid.seed.admin-email:}")
    private String adminEmail;

    @Value("${lotegrid.seed.admin-password:}")
    private String adminPassword;

    @Value("${lotegrid.seed.admin-name:Operaciones LoteGrid}")
    private String adminName;

    @Value("${lotegrid.seed.demo-enabled:false}")
    private boolean demoEnabled;

    @Value("${lotegrid.seed.demo-password:}")
    private String demoPassword;

    @Override
    public void run(ApplicationArguments args) {
        systemConfigService.ensureDefaults();
        ledgerService.ensureSystemAccountsExist();
        poolService.ensureDefaultCategories();

        boolean isProd = environment.acceptsProfiles(Profiles.of("prod"));

        // 1. Seed initial admin from env vars if configured and absent
        if (adminEmail != null && !adminEmail.isBlank()
                && adminPassword != null && !adminPassword.isBlank()
                && userRepository.findByEmailIgnoreCase(adminEmail.trim()).isEmpty()) {
            createUser(adminEmail.trim(), adminPassword, adminName, "Operaciones LoteGrid",
                    "Administración y Finanzas", "CDMX", UserRole.ADMIN, true);
            log.info("LoteGrid DataInitializer: administrador inicial creado desde variables de entorno ({}).", adminEmail.trim());
        }

        // 2. Demo dataset only when explicitly enabled and DB has no demo users yet
        if (!demoEnabled) {
            log.info("LoteGrid DataInitializer: SEED_DEMO_DATA=false, omitiendo datos de demostración.");
            return;
        }
        if (poolRepository.count() > 0) {
            log.info("LoteGrid DataInitializer: lotes existentes detectados, omitiendo semilla demo.");
            return;
        }

        String effectiveDemoPass = resolveDemoPassword(isProd);
        log.info("LoteGrid DataInitializer: sembrando catálogo demo, cuentas Escrow, lotes, Vales QR y disputa...");

        User admin = userRepository.findByRoleOrderByCreatedAtDesc(UserRole.ADMIN).stream().findFirst()
                .orElseGet(() -> createUser("admin@lotegrid.mx", effectiveDemoPass, "Sofía Morales",
                        "Operaciones LoteGrid", "Administración y Finanzas", "CDMX · Reforma", UserRole.ADMIN, true));

        User supplierCoffee = createUser("cafetal@lotegrid.mx", effectiveDemoPass, "Humberto Domínguez",
                "Beneficio Sierra Alta", "Café y Abarrotes", "CDMX · Central de Abastos", UserRole.SUPPLIER, true);
        User supplierPack = createUser("empaques@lotegrid.mx", effectiveDemoPass, "Claudia Reyes",
                "BioPack Industrial MX", "Empaques y Químicos", "Hub Vallejo, CDMX", UserRole.SUPPLIER, true);

        User merchantCafe = createUser("cafe@lotegrid.mx", effectiveDemoPass, "Valeria Ortiz",
                "Cafetería Brasa & Grano", "Cafetería de Especialidad", "CDMX · Roma Norte", UserRole.MERCHANT, false);
        User merchantStore = createUser("tiendita@lotegrid.mx", effectiveDemoPass, "Ramiro Paredes",
                "Abarrotes La Esquina", "Tienda de Abarrotes", "CDMX · Narvarte", UserRole.MERCHANT, false);
        User merchantWorkshop = createUser("taller@lotegrid.mx", effectiveDemoPass, "Esteban Cruz",
                "Taller Torque Norte", "Taller Automotriz", "CDMX · Azcapotzalco", UserRole.MERCHANT, false);

        ledgerService.depositFiat(supplierCoffee.getId(), new BigDecimal("2500.00"), "Saldo inicial proveedor");
        ledgerService.depositFiat(supplierPack.getId(), new BigDecimal("2500.00"), "Saldo inicial proveedor");
        ledgerService.depositFiat(merchantCafe.getId(), new BigDecimal("45000.00"), "Recarga inicial MXN");
        ledgerService.depositFiat(merchantStore.getId(), new BigDecimal("40000.00"), "Recarga inicial MXN");
        ledgerService.depositFiat(merchantWorkshop.getId(), new BigDecimal("50000.00"), "Recarga inicial MXN");

        PoolDtos.PoolDetailDto cupsPool = poolService.createSupplierPool(supplierPack.getId(),
                new PoolDtos.CreateSupplierPoolRequest(
                        "empaques-desechables",
                        "Vasos Kraft Biodegradables 12 oz con Tapa (Caja 500 pzas)",
                        "Vaso doble pared cartón kraft de 300 g certificado compostable con tapa antiderrame. Pensado para barras de café y cafeterías locales. Envío consolidado desde Vallejo dividiendo el flete por peso y volumen.",
                        "https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&w=900&q=80",
                        "caja 500 pzas",
                        new BigDecimal("690.00"),
                        10, 60, 1,
                        FulfillmentMode.CONSOLIDATED_SHIPPING,
                        "Hub Vallejo · Poniente 134 #680, CDMX",
                        new BigDecimal("6.200"),
                        new BigDecimal("28000.00"),
                        new BigDecimal("50.000"),
                        new BigDecimal("180000.00"),
                        new BigDecimal("420.00"),
                        Instant.now().plus(19, ChronoUnit.HOURS),
                        true,
                        List.of(
                                new PoolDtos.TierInput(10, new BigDecimal("540.00")),
                                new PoolDtos.TierInput(30, new BigDecimal("465.00")),
                                new PoolDtos.TierInput(60, new BigDecimal("410.00"))
                        )
                ));
        poolService.joinPool(cupsPool.id(), merchantCafe.getId(), 14, true);
        poolService.joinPool(cupsPool.id(), merchantStore.getId(), 12, false);
        setBaseTemperature(cupsPool.id(), 246);

        PoolDtos.PoolDetailDto coffeePool = poolService.createSupplierPool(supplierCoffee.getId(),
                new PoolDtos.CreateSupplierPoolRequest(
                        "abarrotes-alimentos",
                        "Café en Grano de Altura Veracruz Lavado (Bolsa 1 kg)",
                        "Cosecha 2026 tostado medio fresco bajo pedido al cerrar el lote. Notas a cacao, piloncillo y almendra tostada. Retiro directo en Central de Abastos presentando tu Vale QR.",
                        "https://images.unsplash.com/photo-1447933601403-0c6688de566e?auto=format&fit=crop&w=900&q=80",
                        "bolsa 1 kg",
                        new BigDecimal("320.00"),
                        10, 50, 1,
                        FulfillmentMode.WAREHOUSE_PICKUP,
                        "Bodega J-42 · Central de Abastos, CDMX",
                        new BigDecimal("1.050"),
                        new BigDecimal("2800.00"),
                        new BigDecimal("40.000"),
                        new BigDecimal("120000.00"),
                        new BigDecimal("0.00"),
                        Instant.now().plus(34, ChronoUnit.HOURS),
                        false,
                        List.of(
                                new PoolDtos.TierInput(10, new BigDecimal("245.00")),
                                new PoolDtos.TierInput(25, new BigDecimal("215.00")),
                                new PoolDtos.TierInput(50, new BigDecimal("189.00"))
                        )
                ));
        poolService.joinPool(coffeePool.id(), merchantCafe.getId(), 12, false);
        poolService.joinPool(coffeePool.id(), merchantStore.getId(), 10, false);
        setBaseTemperature(coffeePool.id(), 182);

        PoolDtos.PoolDetailDto oilPool = poolService.createSupplierPool(supplierPack.getId(),
                new PoolDtos.CreateSupplierPoolRequest(
                        "refacciones-lubricantes",
                        "Aceite Sintético 5W-30 API SP (Caja 12 L · Paquete ×4)",
                        "Lubricante 100% sintético para motores turbo y GDI. El fabricante despacha únicamente múltiplos cerrados de 4 cajas maestras. Faltan solo 2 cajas para completar el 4° paquete y bajar el precio.",
                        "https://images.unsplash.com/photo-1487754180451-c456f719a1fc?auto=format&fit=crop&w=900&q=80",
                        "caja 12 L",
                        new BigDecimal("1620.00"),
                        8, 32, 4,
                        FulfillmentMode.WAREHOUSE_PICKUP,
                        "Almacén Industrial Norte · Calz. Vallejo 1120, CDMX",
                        new BigDecimal("11.400"),
                        new BigDecimal("19500.00"),
                        new BigDecimal("60.000"),
                        new BigDecimal("120000.00"),
                        new BigDecimal("0.00"),
                        Instant.now().plus(11, ChronoUnit.HOURS),
                        false,
                        List.of(
                                new PoolDtos.TierInput(8, new BigDecimal("1280.00")),
                                new PoolDtos.TierInput(16, new BigDecimal("1140.00")),
                                new PoolDtos.TierInput(32, new BigDecimal("995.00"))
                        )
                ));
        poolService.joinPool(oilPool.id(), merchantWorkshop.getId(), 10, false);
        poolService.joinPool(oilPool.id(), merchantStore.getId(), 4, false);
        setBaseTemperature(oilPool.id(), 138);

        PoolDtos.PoolDetailDto paperPool = poolService.createSupplierPool(supplierCoffee.getId(),
                new PoolDtos.CreateSupplierPoolRequest(
                        "papeleria-oficina",
                        "Papel Bond Carta 75 g Blancura 96% (Caja 5,000 hojas)",
                        "Caja sellada de fábrica con 10 paquetes de 500 hojas para papelerías, centros de copiado y oficinas. Tarima consolidada con reparto justo de flete.",
                        "https://images.unsplash.com/photo-1586075010923-2dd4570fb338?auto=format&fit=crop&w=900&q=80",
                        "caja 5,000 hojas",
                        new BigDecimal("890.00"),
                        12, 48, 1,
                        FulfillmentMode.CONSOLIDATED_SHIPPING,
                        "Centro Logístico Pantaco · Av. Ceylán 450, CDMX",
                        new BigDecimal("22.500"),
                        new BigDecimal("34000.00"),
                        new BigDecimal("90.000"),
                        new BigDecimal("160000.00"),
                        new BigDecimal("380.00"),
                        Instant.now().plus(48, ChronoUnit.HOURS),
                        false,
                        List.of(
                                new PoolDtos.TierInput(12, new BigDecimal("680.00")),
                                new PoolDtos.TierInput(24, new BigDecimal("595.00")),
                                new PoolDtos.TierInput(48, new BigDecimal("520.00"))
                        )
                ));
        poolService.joinPool(paperPool.id(), merchantStore.getId(), 11, true);
        poolService.joinPool(paperPool.id(), merchantWorkshop.getId(), 10, false);
        setBaseTemperature(paperPool.id(), 112);

        PoolDtos.PoolDetailDto detergentPool = poolService.createSupplierPool(supplierPack.getId(),
                new PoolDtos.CreateSupplierPoolRequest(
                        "limpieza-industrial",
                        "Detergente Neutro Biodegradable Concentrado (Bidón 20 L)",
                        "Fórmula grado alimenticio para cocinas, cafeterías y talleres. Este lote alcanzó el nivel 2, reembolsó la diferencia automáticamente y emitió sus Vales QR.",
                        "https://images.unsplash.com/photo-1585421514738-01798e348b17?auto=format&fit=crop&w=900&q=80",
                        "bidón 20 L",
                        new BigDecimal("440.00"),
                        6, 24, 1,
                        FulfillmentMode.WAREHOUSE_PICKUP,
                        "Hub Vallejo · Poniente 134 #680, CDMX",
                        new BigDecimal("20.500"),
                        new BigDecimal("24000.00"),
                        new BigDecimal("85.000"),
                        new BigDecimal("110000.00"),
                        new BigDecimal("0.00"),
                        Instant.now().plus(6, ChronoUnit.HOURS),
                        false,
                        List.of(
                                new PoolDtos.TierInput(6, new BigDecimal("340.00")),
                                new PoolDtos.TierInput(12, new BigDecimal("290.00"))
                        )
                ));
        poolService.joinPool(detergentPool.id(), merchantCafe.getId(), 6, false);
        poolService.joinPool(detergentPool.id(), merchantStore.getId(), 6, false);
        poolService.settlePool(detergentPool.id(), true, supplierPack.getId());
        setBaseTemperature(detergentPool.id(), 94);

        List<VoucherDtos.VoucherDto> storeVouchers = voucherService.getMerchantVouchers(merchantStore.getId());
        if (!storeVouchers.isEmpty()) {
            disputeService.openDispute(merchantStore.getId(), new AdminDtos.OpenDisputeRequest(
                    storeVouchers.getFirst().id(),
                    "Al llegar a bodega 2 de los 6 bidones tenían el sello roto; solicitamos reposición o reembolso.",
                    "https://evidencia.lotegrid.mx/demo/bidon-sello-001.jpg"
            ));
        }

        PoolDtos.PoolDetailDto communityLead = poolService.createCommunityLead(merchantCafe.getId(),
                new PoolDtos.CreateCommunityLeadRequest(
                        "abarrotes-alimentos",
                        "¿Quién se suma a 40 costales de Azúcar Mascabado Orgánico 25 kg directo de ingenio?",
                        "Contacté un ingenio en Córdoba que nos deja el costal de 25 kg en $545 si juntamos 40 costales entre cafeterías y panaderías de la Roma, Condesa y Narvarte.",
                        "costal 25 kg",
                        new BigDecimal("740.00"),
                        new BigDecimal("545.00"),
                        20, 40, 1,
                        FulfillmentMode.CONSOLIDATED_SHIPPING,
                        "Roma Norte · Colima #214, CDMX",
                        5
                ));
        setBaseTemperature(communityLead.id(), 79);

        socialService.vote(cupsPool.id(), merchantCafe.getId(), (short) 1);
        socialService.vote(cupsPool.id(), merchantStore.getId(), (short) 1);
        socialService.vote(cupsPool.id(), merchantWorkshop.getId(), (short) 1);
        socialService.vote(coffeePool.id(), merchantCafe.getId(), (short) 1);
        socialService.vote(coffeePool.id(), merchantWorkshop.getId(), (short) 1);
        socialService.vote(oilPool.id(), merchantWorkshop.getId(), (short) 1);

        socialService.addComment(cupsPool.id(), merchantCafe.getId(),
                "Ya usamos estos vasos el mes pasado: la tapa sella bien con bebidas calientes y el cartón no se ablanda. Solo faltan 4 cajas para bajar a $465.");
        socialService.addComment(cupsPool.id(), supplierPack.getId(),
                "Confirmado: al llegar a 30 cajas el sistema devuelve automáticamente los $75 por caja a cada participante al cerrar el lote.");
        socialService.addComment(coffeePool.id(), merchantStore.getId(),
                "¿El tueste se hace después del cierre? Me sirve recién tostado para venderlo en tienda.");
        socialService.addComment(coffeePool.id(), supplierCoffee.getId(),
                "Así es Ramiro, tostamos el mismo día que cierra el lote y entregamos con fecha de tueste impresa.");
        socialService.addComment(oilPool.id(), merchantWorkshop.getId(),
                "Si otro taller entra con 2 cajas cerramos el múltiplo de 4 y bajamos de $1,280 a $1,140.");

        log.info("LoteGrid DataInitializer listo. Admin: {} | Suma cero válida: {}",
                admin.getEmail(), ledgerService.verifyZeroSumInvariant().zeroSumValid());
    }

    private String resolveDemoPassword(boolean isProd) {
        if (demoPassword != null && !demoPassword.isBlank()) {
            return demoPassword;
        }
        byte[] random = new byte[12];
        new SecureRandom().nextBytes(random);
        String generated = Base64.getUrlEncoder().withoutPadding().encodeToString(random);
        if (!isProd) {
            log.warn("DEMO_USER_PASSWORD no configurado. Contraseña temporal generada para cuentas demo locales: {}", generated);
        }
        return generated;
    }

    private User createUser(
            String email, String rawPassword, String fullName, String businessName,
            String sector, String zone, UserRole role, boolean verified
    ) {
        User u = userRepository.save(User.builder()
                .email(email)
                .passwordHash(passwordEncoder.encode(rawPassword))
                .fullName(fullName)
                .businessName(businessName)
                .businessSector(sector)
                .cityZone(zone)
                .role(role)
                .verified(verified)
                .active(true)
                .build());
        ledgerService.initializeUserAccounts(u);
        return u;
    }

    private void setBaseTemperature(UUID poolId, int temp) {
        DealPool pool = poolRepository.findById(poolId).orElseThrow();
        pool.setTemperatureScore(temp);
        poolRepository.save(pool);
    }
}
