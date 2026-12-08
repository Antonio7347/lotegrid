# LOTEGRID — Especificación Maestra del Sistema (Single Source of Truth)

> **Instrucción para el Agente de IA (Antigravity / Neo):**
> Este documento es la autoridad única de negocio, arquitectura, algoritmos, base de datos, seguridad, diseño visual, MCPs e infraestructura de **LoteGrid**. Léelo completo antes de generar o modificar código. Está estrictamente prohibido:
> 1. Agregar roles fuera de los **3 roles definidos** (`MERCHANT`, `SUPPLIER`, `ADMIN`).
> 2. Simplificar el Escrow a un campo `balance` mutable sin **Libro Contable de Partida Doble Inmutable (`ledger_entries`)**.
> 3. Omitir el motor de **precios escalonados dinámicos**, el algoritmo de **Bin-Packing / reparto proporcional de flete** o la mecánica comunitaria estilo Promodescuentos (temperatura/votos).
> 4. Usar estética genérica de IA fuera del Design System de la Sección 4.

---

## 1. Modelo de Negocio Rentable y Reglas de Dominio Innegociables

**LoteGrid** es una **Central de Compras Colectivas B2B con Descubrimiento Social** (estilo *Promodescuentos* para negocios). Permite a pequeños comercios agrupar pedidos de insumos comunes para alcanzar mínimos de fábrica/mayorista, desbloquear descuentos por volumen en tiempo real y dividir tanto cajas maestras indivisibles como costos de flete de forma matemáticamente justa.

### Cómo Gana Dinero LoteGrid (Rentabilidad Real)
1. **Comisión por Lote Exitoso (`PLATFORM_FEE_RATE = 3.0%`):** Al validarse la entrega mediante Vale QR, el sistema retiene el `3%` del volumen transaccionado hacia la cuenta `PLATFORM_REVENUE` (el proveedor gana volumen asegurado sin costo de adquisición de clientes y los comerciantes siguen ahorrando 15–35% frente a precio menudeo).
2. **Lotes Destacados / Impulsados (`FEATURED_LOT_FEE = $199.00 MXN`):** Los proveedores mayoristas pueden pagar con su saldo para fijar un lote en la parte superior del feed de ofertas calientes.

### Reglas e Invariantes del Dominio
1. **Conservación de Dinero (Suma Cero en `MXN`):** En todo momento `SUM(USER_AVAILABLE + USER_ESCROW + SUPPLIER_PAYABLE + PLATFORM_REVENUE) == ABS(SYSTEM_FIAT_GATEWAY)`.
2. **Inmutabilidad del Ledger:** `ledger_entries` bloquea `UPDATE` y `DELETE` mediante Triggers de MySQL 8.4 (`trg_ledger_entries_no_update` y `trg_ledger_entries_no_delete`). Toda devolución de diferencia de precio o reembolso crea un asiento compensatorio nuevo.
3. **Prohibición de Saldo Negativo:** Ninguna cuenta `USER_AVAILABLE`, `USER_ESCROW` o `SUPPLIER_PAYABLE` puede bajar de `0.00`. Las mutaciones usan `@Transactional` + bloqueo optimista (`@Version`).
4. **Motor de Precios Escalonados Dinámicos (`DynamicTierEngine`):**
   - Cada lote define escalones ordenados (ej. Nivel 1: 10 u. a `$500`, Nivel 2: 30 u. a `$430`, Nivel 3: 60 u. a `$370`).
   - Al sumarse un participante, el sistema bloquea en `USER_ESCROW` el monto al precio del escalón vigente (`locked_amount_mxn`).
   - Cuando el volumen acumulado cruza un nuevo escalón, el precio unitario **baja en tiempo real para todos** y se transmite por **WebSockets (STOMP)**.
   - Al cerrar el lote exitosamente (`FUNDED`), el sistema calcula el precio final real y **reembolsa automáticamente la diferencia sobrante** (`locked_amount_mxn - final_total_mxn`) de `USER_ESCROW` a `USER_AVAILABLE` de cada comerciante.
5. **Regla "Todo o Nada" (`@Scheduled`):** Un proceso programado revisa lotes expirados (`deadline_at < NOW()`):
   - Si `current_quantity >= min_quantity_moq` y (si aplica) las cajas indivisibles cerraron múltiplo de `pack_size`: el lote pasa a `FUNDED`, ejecuta reembolso de excedentes, calcula el reparto óptimo (*Bin-Packing*) y emite los **Vales QR firmados (HMAC-SHA256)**.
   - Si no alcanzó el mínimo: el lote pasa a `FAILED_REFUNDED` y devuelve el `100%` del Escrow a cada participante.
6. **Algoritmo de Reparto Óptimo (`PackingOptimizerService` — Bin-Packing FFD):**
   - Para lotes con `fulfillment_mode = 'CONSOLIDATED_SHIPPING'`, el backend ejecuta **First-Fit Decreasing (FFD)** respetando `container_max_weight_kg` y `container_max_volume_cm3` para minimizar cajas maestras/tarimas enviadas.
   - El costo total de envío (`containers_used * shipping_cost_per_container_mxn`) se reparte proporcionalmente según el peso/volumen ocupado por cada participante:
     $$\text{Flete}_i = \text{FleteTotal} \times \left(0.5 \cdot \frac{\text{Peso}_i}{\text{PesoTotal}} + 0.5 \cdot \frac{\text{Volumen}_i}{\text{VolumenTotal}}\right)$$
   - Para lotes con `pack_size > 1` (cajas cerradas divisibles entre varios negocios), el sistema calcula cuántos paquetes indivisibles se completaron y cuántas unidades faltan exactamente para cerrar la siguiente caja.
7. **Seguridad de Entrega con Vale QR:** El dinero del lote solo pasa de `USER_ESCROW` a `SUPPLIER_PAYABLE` (menos `3%` a `PLATFORM_REVENUE`) cuando el `SUPPLIER` escanea y valida el **código QR + firma HMAC** del comerciante al entregarle su parte.

---

## 2. Seguridad, Autenticación y Matriz RBAC (3 Roles Estrictos)

El sistema maneja **exactamente 3 roles** (`MERCHANT`, `SUPPLIER`, `ADMIN`) más acceso público de lectura al feed de ofertas y calculadora de ahorro.

### Configuración Técnica de Spring Security 6
- **Autenticación Stateless:** JWT Access Token (`15 min`, HS256/HS512) + Refresh Token rotativo (`7 días`) guardado hasheado (SHA-256) en `refresh_tokens` y servido vía cookie `HttpOnly; SameSite=Strict`.
- **Contraseñas:** `BCryptPasswordEncoder` (fuerza 12).
- **Method Security:** `@EnableMethodSecurity` con `@PreAuthorize` obligatorio en cada endpoint.
- **WebSockets (STOMP):** Canal público `/topic/pools/{poolId}` para actualizaciones en vivo de termómetro, precio unitario y temperatura; canal privado autenticado `/user/queue/wallet` para notificaciones de reembolsos y Vales QR.

### Definición de los 3 Roles

| Rol | Authority Spring | Perfil Funcional | Permisos y Alcance Exacto |
| :--- | :--- | :--- | :--- |
| **Comerciante** | `ROLE_MERCHANT` | Tiendita, taller, cafetería, papelería o PyME | Explorar feed estilo Promodescuentos, votar temperatura (`+1°` / `-1°`), comentar, **proponer ofertas/demandas comunitarias**, recargar billetera simulada `MXN`, unirse a lotes bloqueando Escrow, consultar el reparto óptimo y descargar sus **Vales QR** de recolección, o abrir disputas. |
| **Proveedor** | `ROLE_SUPPLIER` | Mayorista, distribuidor o fábrica | Publicar lotes mayoristas verificados con escalones de precio, peso/volumen, modo de entrega (`WAREHOUSE_PICKUP` o `CONSOLIDATED_SHIPPING`), patrocinar lotes destacados, gestionar sus órdenes consolidadas, **escanear/validar Vales QR** para liberar pagos de Escrow y solicitar retiro de `SUPPLIER_PAYABLE`. |
| **Administrador** | `ROLE_ADMIN` | Operador de plataforma y árbitro | Verificar proveedores y aprobar propuestas comunitarias, resolver disputas congeladas (liberar o reembolsar Escrow), auditar invariante de suma cero del Ledger, consultar **Ingresos Reales (`PLATFORM_REVENUE`)**, gestionar `system_config`, roles y `audit_logs`. |

### Matriz de Endpoints REST

| Ruta Base | Métodos | `@PreAuthorize` | Propósito |
| :--- | :--- | :--- | :--- |
| `/api/v1/auth/**` | `POST` | `permitAll()` | Registro (`MERCHANT` o `SUPPLIER` crea cuentas contables), Login, Refresh, Logout |
| `/api/v1/pools` | `GET` | `permitAll()` | Feed estilo Promodescuentos (filtros: Más Calientes, Por Cerrar, Mayor Ahorro, Categoría) |
| `/api/v1/pools/{id}` | `GET` | `permitAll()` | Detalle del lote, escalones, termómetro, simulación de Bin-Packing y comentarios |
| `/actuator/health` | `GET` | `permitAll()` | Healthcheck para Docker Compose y Jenkins Smoke Test |
| `/api/v1/wallet/**` | `GET/POST` | `hasAnyRole('MERCHANT','SUPPLIER','ADMIN')` | Saldo disponible/Escrow/Por cobrar, extracto inmutable, recarga/retiro simulado `MXN` |
| `/api/v1/pools/{id}/vote` | `POST` | `hasAnyRole('MERCHANT','SUPPLIER','ADMIN')` | Votar oferta (`+1` fuego / `-1` frío) actualizando temperatura en vivo |
| `/api/v1/pools/{id}/comments` | `POST` | `hasAnyRole('MERCHANT','SUPPLIER','ADMIN')` | Publicar duda o reseña en la oferta |
| `/api/v1/pools/{id}/join` | `POST` | `hasRole('MERCHANT')` | Unirse al lote (bloquea Escrow, recalcula precio escalonado + Bin-Packing y emite STOMP) |
| `/api/v1/pools/community-lead` | `POST` | `hasRole('MERCHANT')` | Subir oferta comunitaria detectada / petición colectiva (estilo Promodescuentos) |
| `/api/v1/vouchers/me` | `GET` | `hasRole('MERCHANT')` | Consultar Vales QR firmados de lotes financiados (`FUNDED`) |
| `/api/v1/disputes` | `POST` | `hasAnyRole('MERCHANT','SUPPLIER')` | Abrir disputa sobre un Vale QR o lote con evidencia |
| `/api/v1/supplier/pools/**` | `POST/PUT/GET` | `hasAnyRole('SUPPLIER','ADMIN')` | Crear lotes mayoristas con escalones, peso/volumen, modo entrega y destacar lote |
| `/api/v1/supplier/vouchers/redeem` | `POST` | `hasAnyRole('SUPPLIER','ADMIN')` | Validar código QR + firma HMAC → entrega confirmada → libera Escrow y cobra fee 3% |
| `/api/v1/admin/economy/dashboard` | `GET` | `hasRole('ADMIN')` | Invariante suma cero `MXN`, `PLATFORM_REVENUE` (fees + destacados), GMV y ahorro total generado |
| `/api/v1/admin/disputes/**` | `GET/POST` | `hasRole('ADMIN')` | Resolver disputas (reembolsar Escrow al Merchant o liberar al Supplier) |
| `/api/v1/admin/suppliers/{id}/verify` | `PATCH` | `hasRole('ADMIN')` | Otorgar sello de Proveedor Verificado |
| `/api/v1/admin/config/**` | `GET/PUT` | `hasRole('ADMIN')` | Ajustar `PLATFORM_FEE_RATE`, `FEATURED_LOT_FEE`, límites operativos y roles |

---

## 3. Mapa de Pantallas y Experiencia de Usuario (7 Vistas)

Todas las rutas privadas protegen el acceso con `ProtectedRoute` validando sesión JWT y rol.

1. **`/` — Feed de Lotes Calientes "Radar Promodescuentos B2B" (Pública / Todos):**
   - Barra superior de ordenamiento rápido: **🔥 Más Calientes**, **⏳ Por Cerrar**, **📉 Mayor % Ahorro**, **📦 Cajas por Completar**.
   - Tarjetas densas de alta precisión (NO genéricas): badge de **Temperatura (`248°`)** votable al clic, precio menudeo tachado vs. precio actual del lote vs. precio objetivo del último escalón, **Termómetro de Escalones en vivo**, modo de entrega (`Retiro Bodega QR` o `Envío Consolidado`) y reloj regresivo tabular.
2. **`/pools/:id` — Sala del Lote Colectivo (Pública en lectura / `MERCHANT` interactivo):**
   - **Termómetro Escalonado Interactivo (STOMP en vivo):** Barra segmentada mostrando hitos (`10 u. · $500` → `30 u. · $430` → `60 u. · $370`), contador exacto *"Faltan 4 cajas para bajar el precio a todos en -$60"*.
   - **Calculadora de Ahorro y Reparto Óptimo:** El comerciante mueve un slider de cantidad deseada y ve al instante: subtotal a bloquear en Escrow, reembolso estimado si se desbloquea el siguiente nivel, peso/volumen asignado, flete proporcional justo (calculado por *Bin-Packing*) y **margen de ahorro neto vs. menudeo**.
   - **Visualizador de Empaquetado (Bin-Packing 2D):** Representación gráfica minimalista de las cajas maestras/tarimas y qué porcentaje ocupa cada participante (o cuánto falta para cerrar la caja indivisible actual).
   - **Hilo Comunitario:** Comentarios y verificación de calidad estilo Promodescuentos.
3. **`/auth` — Acceso y Registro por Rol (Pública):**
   - Selector claro de perfil (`Comerciante / PyME` o `Proveedor Mayorista`) con datos del negocio (nombre comercial, giro y zona/ciudad).
4. **`/wallet` — Billetera Escrow, Vales QR y Libro Mayor (`MERCHANT` y `SUPPLIER`):**
   - KPIs numéricos tabulares: **Saldo Disponible**, **En Custodia (Escrow)**, **Ahorro Total Acumulado** (o **Por Cobrar** para Proveedor).
   - **Bóveda de Vales QR (`MERCHANT`):** Tarjetas tipo pase de abordar industrial con el código QR real (`qrcode.react`), unidades asignadas, dirección de bodega/Hub y estado (`LISTO PARA RECOGER` / `ENTREGADO`).
   - Botón de recarga simulada `MXN` + **Extracto Contable Inmutable (`ledger_entries`)** con IDs de transacción, devoluciones automáticas de diferencia de precio y timestamps ISO.
5. **`/supplier/studio` — Consola de Proveedor y Escáner QR (`SUPPLIER`):**
   - **Constructor de Lotes Escalonados:** Formulario interactivo para crear una oferta con tabla dinámica de niveles de descuento, dimensiones/peso para *Bin-Packing*, tamaño de caja indivisible (`pack_size`) y elección de logística (`WAREHOUSE_PICKUP` vs `CONSOLIDATED_SHIPPING`).
   - **Validador de Entregas QR:** Escáner de cámara / ingreso manual de código de Vale QR que verifica la firma HMAC en tiempo real, muestra las cajas exactas a entregar y dispara la liberación instantánea de Escrow.
   - Vista de **Plan de Empaque Consolidado** generado por el algoritmo *Bin-Packing* para preparar el despacho.
6. **`/community/new` — Publicar Oferta o Petición Colectiva (`MERCHANT`):**
   - Formulario rápido estilo Promodescuentos para que un comerciante publique un hallazgo mayorista o convoque una compra grupal local (*"Encontré café en grano de altura a $190/kg si juntamos 40 kg, ¿quién se suma?"*).
7. **`/admin` — Consola Financiera, Disputas y Verificación (`ADMIN` exclusivo):**
   - **Semáforo de Invariante Contable (`MXN` Suma Cero)** + **Panel de Rentabilidad (`PLATFORM_REVENUE`: Comisiones 3% + Lotes Destacados)**.
   - Bandeja de **Disputas de Escrow** con resolución atómica (*Reembolsar al Comerciante* / *Liberar al Proveedor*).
   - Verificación de Proveedores Mayoristas, gestión de `system_config`, roles y `audit_logs`.

---

## 4. Design System — "Industrial Deal Terminal" (Anti-IA Lavada)

> **PROHIBICIONES ESTRICTAS (Anti-Slop Rules):**
> - **PROHIBIDO** usar estética SaaS lavada (fondos blanco puro `#FFFFFF`, grises planos, degradados morados/violetas).
> - **PROHIBIDO** usar sombras difusas pesadas (`shadow-xl`, `shadow-2xl`). La jerarquía se construye únicamente con **capas tonales oscuras** y **líneas técnicas de 1px**.
> - **PROHIBIDO** renderizar precios, descuentos (`-28%`), temperaturas (`312°`), pesos (`kg`), volúmenes (`cm³`) o relojes regresivos sin `JetBrains Mono` + `tabular-nums`.
> - **PROHIBIDO** usar animaciones decorativas genéricas. Toda micro-interacción en `motion/react` debe consultar el MCP oficial de **Motion** para usar físicas *spring* calibradas y GPU-aceleradas.

### Tokens CSS y Tailwind v4 (`frontend/src/index.css`)

```css
@import "tailwindcss";

@theme {
  /* Tipografía de Alta Precisión */
  --font-display: "Space Grotesk", sans-serif;
  --font-sans: "Plus Jakarta Sans", sans-serif;
  --font-mono: "JetBrains Mono", monospace;

  /* Superficies (Industrial Matte Graphite) */
  --color-canvas: #0B0C0E;
  --color-surface: #13151A;
  --color-surface-elevated: #1A1D24;
  --color-surface-hover: #222630;

  /* Bordes (1px Hairlines) */
  --color-border-subtle: #242933;
  --color-border-strong: #323947;

  /* Texto */
  --color-text-primary: #F4F5F7;
  --color-text-secondary: #9CA3AF;
  --color-text-muted: #6B7280;

  /* Acentos Semánticos (Logística + Termómetro de Ofertas) */
  --color-heat: #F97316;           /* Naranja Industrial: Temperatura / Oferta Caliente / CTA */
  --color-heat-muted: #3B1D0A;     /* Fondo badge temperatura */
  --color-savings: #10B981;        /* Esmeralda Señal: Ahorro / Escalón Desbloqueado / QR OK */
  --color-savings-muted: #0C3124;  /* Fondo badge ahorro */
  --color-escrow: #38BDF8;         /* Azul Telemetría: Dinero en Custodia / Bin-Packing */
  --color-alert: #EF4444;          /* Rojo Crítico: Cierre Inminente / Disputa */
}

:root {
  color-scheme: dark;
  background-color: var(--color-canvas);
  color: var(--color-text-primary);
  font-family: var(--font-sans);
}

.font-numeric {
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.02em;
}

/* Textura técnica discreta para el visualizador de Bin-Packing y cabeceras */
.logistics-grid {
  background-color: #0B0C0E;
  background-image: linear-gradient(to right, #1A1D24 1px, transparent 1px),
                    linear-gradient(to bottom, #1A1D24 1px, transparent 1px);
  background-size: 28px 28px;
}
```

### Reglas de Componentes y Coreografía con Motion (`motion/react`)
- **Importación moderna:** Siempre `import { motion, AnimatePresence } from "motion/react"` (nunca `framer-motion`).
- **Radios de borde industriales:** `rounded-md` (6px) en botones, inputs y badges de temperatura; `rounded-lg` (8px) en tarjetas de lotes y vales QR.
- **Coreografía clave:**
  - *Termómetro de Escalones:* Relleno fluido con `transition={{ type: "spring", stiffness: 260, damping: 28 }}` y pulso esmeralda al cruzar un hito de precio en vivo por WebSockets.
  - *Voto de Temperatura (`+1°`):* Micro-rebote elástico en el contador numérico (`scale: [1, 1.18, 1]`).
  - *Visualizador Bin-Packing:* Bloques proporcionales animándose con `layout` cuando el usuario mueve el slider de unidades para ver cómo cambia el empaque y su costo de flete.
  - *Tabs del Feed:* Indicador activo deslizante con `layoutId="activeFeedTab"`.

---

## 5. Configuración de MCPs para Antigravity (`mcp_config.json`) — Con Motion MCP y Sin Figma

Configura estos **6 servidores MCP** en Antigravity (incluyendo **Motion MCP** para animaciones de calidad editorial y **sin Figma**).

```json
{
  "mcpServers": {
    "motion": {
      "url": "[https://mcp.motion.dev](https://mcp.motion.dev)"
    },
    "shadcn": {
      "command": "npx",
      "args": ["-y", "shadcn@latest", "mcp"]
    },
    "magic-21st": {
      "command": "npx",
      "args": ["-y", "@21st-dev/magic@latest"],
      "env": {
        "API_KEY": "${TWENTY_FIRST_API_KEY}"
      }
    },
    "context7": {
      "command": "npx",
      "args": ["-y", "@upstash/context7-mcp@latest"]
    },
    "playwright": {
      "command": "npx",
      "args": ["-y", "@playwright/mcp@latest"]
    },
    "mysql": {
      "command": "npx",
      "args": [
        "-y",
        "@benborla29/mcp-server-mysql"
      ],
      "env": {
        "MYSQL_HOST": "localhost",
        "MYSQL_PORT": "3306",
        "MYSQL_USER": "<DB_USER>",
        "MYSQL_PASS": "<DB_PASSWORD>",
        "MYSQL_DB": "<DB_NAME>"
      }
    }
  }
}
```

### Protocolo Obligatorio de Uso de MCPs para el Agente
1. **Animaciones con `motion` MCP:** Consulta `https://mcp.motion.dev` antes de construir el termómetro interactivo, `layoutId` en filtros, bloques de Bin-Packing y drawers; garantiza animaciones GPU-aceleradas y respeto a `prefers-reduced-motion`.
2. **Primitivos UI con `shadcn` MCP:** Instala y compone `Button`, `Dialog`, `Sheet`, `Table`, `Tabs`, `Badge`, `Slider`, `Progress`, `Select` personalizados con los tokens *Graphite, Heat Orange & Signal Emerald*.
3. **Bloques de alto impacto con `magic-21st` MCP:** Úsalo para estructurar tarjetas densas del feed, Bento KPIs de la billetera/admin y el pase visual del Vale QR, adaptando el 100% de colores a la Sección 4.
4. **Documentación vigente con `context7` MCP:** Consulta las APIs actualizadas de `Tailwind CSS v4`, `Spring Boot 3.4+`, `Spring Security 6`, `@stomp/stompjs` y `qrcode.react`.
5. **Verificación de BD con `mysql` MCP / cliente MySQL 8.4:** Inspecciona las migraciones de Flyway, prueba los triggers de inmutabilidad y verifica que la suma cero del Ledger cuadra tras cerrar lotes o canjear Vales QR.
6. **Auditoría Visual Obligatoria con `playwright` MCP:** Al finalizar cada pantalla, abre `http://localhost:3000`, captura vistas en Desktop (`1440x900`) y Mobile (`390x844`), valida 0 errores en consola y corrige cualquier fallo de contraste, alineación o aspecto lavado.

---

## 6. Esquema Completo de Base de Datos MySQL 8.4 (Flyway `V1__init.sql`)

Guardar exactamente en `backend/src/main/resources/db/migration/V1__init.sql`. Cubre los **3 roles**, **Lotes Escalonados**, **Mecánica Promodescuentos (votos/temperatura/comentarios)**, **Bin-Packing y Flete Proporcional**, **Escrow Inmutable de Partida Doble**, **Vales QR firmados** y **Disputas**.

```sql
-- ============================================================================
-- LOTEGRID — Flyway Migration V1: Collective B2B Buying, Bin-Packing & Escrow
-- Engine: MySQL 8.4 | Currency: MXN
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. CONFIGURACIÓN ECONÓMICA Y OPERATIVA
-- ----------------------------------------------------------------------------
CREATE TABLE system_config (
    config_key   VARCHAR(64) NOT NULL,
    config_value VARCHAR(255) NOT NULL,
    description  TEXT,
    updated_at   DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (config_key)
);

INSERT INTO system_config (config_key, config_value, description) VALUES
    ('PLATFORM_FEE_RATE', '0.03', 'Comisión de plataforma (3%) retenida al liberar Escrow tras escaneo QR'),
    ('FEATURED_LOT_FEE_MXN', '199.00', 'Tarifa fija para destacar un lote en el feed principal'),
    ('HUB_HOST_DISCOUNT_RATE', '0.05', 'Descuento sobre flete otorgado al comerciante anfitrión de envío consolidado'),
    ('VOUCHER_VALIDITY_DAYS', '7', 'Días hábiles para recoger mercancía con Vale QR tras cerrarse un lote');

-- ----------------------------------------------------------------------------
-- 2. USUARIOS, RBAC ESTRICTO (3 ROLES) Y TOKENS
-- ----------------------------------------------------------------------------
CREATE TABLE users (
    id               CHAR(36) NOT NULL DEFAULT (UUID()),
    email            VARCHAR(180) NOT NULL UNIQUE,
    password_hash    VARCHAR(255) NOT NULL,
    full_name        VARCHAR(120) NOT NULL,
    business_name    VARCHAR(150) NOT NULL,
    business_sector  VARCHAR(80),
    city_zone        VARCHAR(120) NOT NULL,
    role             VARCHAR(20)  NOT NULL DEFAULT 'MERCHANT',
    is_verified      BOOLEAN      NOT NULL DEFAULT FALSE,
    reputation_score DECIMAL(4,2) NOT NULL DEFAULT 5.00,
    is_active        BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at       DATETIME(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at       DATETIME(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    CONSTRAINT chk_users_role CHECK (role IN ('MERCHANT', 'SUPPLIER', 'ADMIN')),
    CONSTRAINT chk_users_reputation CHECK (reputation_score >= 0.00 AND reputation_score <= 5.00)
);

CREATE INDEX idx_users_role ON users(role);
CREATE INDEX idx_users_zone ON users(city_zone);

CREATE TABLE refresh_tokens (
    id          CHAR(36) NOT NULL DEFAULT (UUID()),
    user_id     CHAR(36) NOT NULL,
    token_hash  VARCHAR(128) NOT NULL UNIQUE,
    expires_at  DATETIME(6) NOT NULL,
    revoked     BOOLEAN NOT NULL DEFAULT FALSE,
    created_at  DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX idx_refresh_tokens_user ON refresh_tokens(user_id);

-- ----------------------------------------------------------------------------
-- 3. CATEGORÍAS, LOTES COLECTIVOS Y ESCALONES DE PRECIO DINÁMICOS
-- ----------------------------------------------------------------------------
CREATE TABLE product_categories (
    id         CHAR(36) NOT NULL DEFAULT (UUID()),
    slug       VARCHAR(80)  NOT NULL UNIQUE,
    name       VARCHAR(100) NOT NULL,
    created_at DATETIME(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id)
);

CREATE TABLE deal_pools (
    id                              CHAR(36) NOT NULL DEFAULT (UUID()),
    creator_id                      CHAR(36) NOT NULL,
    supplier_id                     CHAR(36),
    category_id                     CHAR(36) NOT NULL,
    source_type                     VARCHAR(20) NOT NULL DEFAULT 'SUPPLIER_DIRECT',
    title                           VARCHAR(160) NOT NULL,
    description                     TEXT NOT NULL,
    image_url                       VARCHAR(500),
    unit_label                      VARCHAR(40) NOT NULL DEFAULT 'unidad',
    retail_reference_price_mxn      DECIMAL(12,2) NOT NULL,
    current_unit_price_mxn          DECIMAL(12,2) NOT NULL,
    min_quantity_moq                INT NOT NULL,
    max_quantity_cap                INT NOT NULL,
    current_quantity                INT NOT NULL DEFAULT 0,
    pack_size                       INT NOT NULL DEFAULT 1,
    fulfillment_mode                VARCHAR(25) NOT NULL DEFAULT 'WAREHOUSE_PICKUP',
    pickup_address                  VARCHAR(255) NOT NULL,
    unit_weight_kg                  DECIMAL(10,3) NOT NULL DEFAULT 1.000,
    unit_volume_cm3                 DECIMAL(12,2) NOT NULL DEFAULT 1000.00,
    container_max_weight_kg         DECIMAL(10,3) NOT NULL DEFAULT 50.000,
    container_max_volume_cm3        DECIMAL(12,2) NOT NULL DEFAULT 100000.00,
    shipping_cost_per_container_mxn DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    temperature_score               INT NOT NULL DEFAULT 1,
    is_featured                     BOOLEAN NOT NULL DEFAULT FALSE,
    status                          VARCHAR(25) NOT NULL DEFAULT 'OPEN',
    deadline_at                     DATETIME(6) NOT NULL,
    funded_at                       DATETIME(6),
    packing_summary_json            JSON,
    version                         BIGINT NOT NULL DEFAULT 0,
    created_at                      DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at                      DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    CONSTRAINT chk_pool_source CHECK (source_type IN ('SUPPLIER_DIRECT', 'COMMUNITY_LEAD')),
    CONSTRAINT chk_retail_price CHECK (retail_reference_price_mxn > 0.00),
    CONSTRAINT chk_current_price CHECK (current_unit_price_mxn > 0.00),
    CONSTRAINT chk_moq CHECK (min_quantity_moq >= 2),
    CONSTRAINT chk_cap CHECK (max_quantity_cap >= min_quantity_moq),
    CONSTRAINT chk_cur_qty CHECK (current_quantity >= 0),
    CONSTRAINT chk_pack_size CHECK (pack_size >= 1),
    CONSTRAINT chk_fulfillment_mode CHECK (fulfillment_mode IN ('WAREHOUSE_PICKUP', 'CONSOLIDATED_SHIPPING')),
    CONSTRAINT chk_weight CHECK (unit_weight_kg > 0.000),
    CONSTRAINT chk_volume CHECK (unit_volume_cm3 > 0.00),
    CONSTRAINT chk_ship_cost CHECK (shipping_cost_per_container_mxn >= 0.00),
    CONSTRAINT chk_pool_status CHECK (
        status IN ('OPEN', 'FUNDED', 'PACKING', 'READY_FOR_PICKUP', 'COMPLETED', 'FAILED_REFUNDED', 'CANCELLED')
    ),
    FOREIGN KEY (creator_id) REFERENCES users(id),
    FOREIGN KEY (supplier_id) REFERENCES users(id),
    FOREIGN KEY (category_id) REFERENCES product_categories(id)
);

CREATE INDEX idx_pools_feed_heat ON deal_pools(status, is_featured DESC, temperature_score DESC);
CREATE INDEX idx_pools_deadline ON deal_pools(status, deadline_at ASC);

CREATE TABLE pool_price_tiers (
    id             CHAR(36) NOT NULL DEFAULT (UUID()),
    pool_id        CHAR(36) NOT NULL,
    tier_order     SMALLINT NOT NULL,
    min_quantity   INT NOT NULL,
    unit_price_mxn DECIMAL(12,2) NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT chk_tier_min_qty CHECK (min_quantity >= 1),
    CONSTRAINT chk_tier_price CHECK (unit_price_mxn > 0.00),
    UNIQUE (pool_id, tier_order),
    UNIQUE (pool_id, min_quantity),
    FOREIGN KEY (pool_id) REFERENCES deal_pools(id) ON DELETE CASCADE
);

-- ----------------------------------------------------------------------------
-- 4. PARTICIPACIONES EN LOTES, VALES QR Y MECÁNICA SOCIAL (VOTOS/COMENTARIOS)
-- ----------------------------------------------------------------------------
CREATE TABLE pool_participations (
    id                     CHAR(36) NOT NULL DEFAULT (UUID()),
    pool_id                CHAR(36) NOT NULL,
    merchant_id            CHAR(36) NOT NULL,
    quantity               INT NOT NULL,
    locked_unit_price_mxn  DECIMAL(12,2) NOT NULL,
    locked_freight_mxn     DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    locked_total_mxn       DECIMAL(12,2) NOT NULL,
    final_unit_price_mxn   DECIMAL(12,2),
    final_freight_mxn      DECIMAL(12,2),
    refunded_savings_mxn   DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    assigned_container_ids JSON,
    is_hub_host            BOOLEAN NOT NULL DEFAULT FALSE,
    status                 VARCHAR(25) NOT NULL DEFAULT 'ESCROW_LOCKED',
    created_at             DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    CONSTRAINT chk_part_qty CHECK (quantity >= 1),
    CONSTRAINT chk_part_status CHECK (
        status IN ('ESCROW_LOCKED', 'CONFIRMED_VOUCHER_ISSUED', 'DELIVERED', 'REFUNDED', 'DISPUTED')
    ),
    UNIQUE (pool_id, merchant_id),
    FOREIGN KEY (pool_id) REFERENCES deal_pools(id) ON DELETE RESTRICT,
    FOREIGN KEY (merchant_id) REFERENCES users(id) ON DELETE RESTRICT
);

CREATE INDEX idx_participations_pool ON pool_participations(pool_id);
CREATE INDEX idx_participations_merchant ON pool_participations(merchant_id);

CREATE TABLE pickup_vouchers (
    id               CHAR(36) NOT NULL DEFAULT (UUID()),
    participation_id CHAR(36) NOT NULL UNIQUE,
    pool_id          CHAR(36) NOT NULL,
    merchant_id      CHAR(36) NOT NULL,
    supplier_id      CHAR(36) NOT NULL,
    voucher_code     VARCHAR(36) NOT NULL UNIQUE,
    hmac_signature   VARCHAR(128) NOT NULL,
    status           VARCHAR(20) NOT NULL DEFAULT 'ISSUED',
    expires_at       DATETIME(6) NOT NULL,
    redeemed_at      DATETIME(6),
    redeemed_by      CHAR(36),
    created_at       DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    CONSTRAINT chk_voucher_status CHECK (status IN ('ISSUED', 'REDEEMED', 'DISPUTED', 'REFUNDED')),
    FOREIGN KEY (participation_id) REFERENCES pool_participations(id) ON DELETE RESTRICT,
    FOREIGN KEY (pool_id) REFERENCES deal_pools(id) ON DELETE RESTRICT,
    FOREIGN KEY (merchant_id) REFERENCES users(id),
    FOREIGN KEY (supplier_id) REFERENCES users(id),
    FOREIGN KEY (redeemed_by) REFERENCES users(id)
);

CREATE TABLE pool_votes (
    pool_id    CHAR(36) NOT NULL,
    user_id    CHAR(36) NOT NULL,
    vote_value SMALLINT NOT NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (pool_id, user_id),
    CONSTRAINT chk_vote_val CHECK (vote_value IN (-1, 1)),
    FOREIGN KEY (pool_id) REFERENCES deal_pools(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE pool_comments (
    id         CHAR(36) NOT NULL DEFAULT (UUID()),
    pool_id    CHAR(36) NOT NULL,
    author_id  CHAR(36) NOT NULL,
    content    TEXT NOT NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    FOREIGN KEY (pool_id) REFERENCES deal_pools(id) ON DELETE CASCADE,
    FOREIGN KEY (author_id) REFERENCES users(id)
);

CREATE INDEX idx_pool_comments_pool ON pool_comments(pool_id, created_at ASC);

-- ----------------------------------------------------------------------------
-- 5. LIBRO CONTABLE INMUTABLE DE ESCROW (DOUBLE-ENTRY LEDGER EN MXN)
-- ----------------------------------------------------------------------------
CREATE TABLE ledger_accounts (
    id                 CHAR(36) NOT NULL DEFAULT (UUID()),
    user_id            CHAR(36),
    account_type       VARCHAR(25) NOT NULL,
    balance            DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    version            BIGINT NOT NULL DEFAULT 0,
    created_at         DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    system_account_key VARCHAR(25) GENERATED ALWAYS AS (IF(user_id IS NULL, account_type, NULL)) STORED,
    PRIMARY KEY (id),
    CONSTRAINT chk_account_type CHECK (
        account_type IN (
            'USER_AVAILABLE',
            'USER_ESCROW',
            'SUPPLIER_PAYABLE',
            'SYSTEM_FIAT_GATEWAY',
            'PLATFORM_REVENUE'
        )
    ),
    CONSTRAINT chk_non_negative_balances CHECK (
        account_type = 'SYSTEM_FIAT_GATEWAY' OR balance >= 0.00
    ),
    UNIQUE (user_id, account_type),
    CONSTRAINT uq_system_accounts UNIQUE (system_account_key),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT
);

INSERT INTO ledger_accounts (user_id, account_type, balance) VALUES
    (NULL, 'SYSTEM_FIAT_GATEWAY', 0.00),
    (NULL, 'PLATFORM_REVENUE', 0.00);

CREATE TABLE ledger_transactions (
    id             CHAR(36) NOT NULL DEFAULT (UUID()),
    reference_type VARCHAR(35) NOT NULL,
    reference_id   CHAR(36),
    description    VARCHAR(255) NOT NULL,
    created_at     DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    CONSTRAINT chk_tx_ref_type CHECK (
        reference_type IN (
            'FIAT_DEPOSIT',
            'FIAT_WITHDRAWAL',
            'POOL_ESCROW_LOCK',
            'TIER_DROP_REFUND',
            'POOL_FAILED_REFUND',
            'VOUCHER_RELEASE_PAYOUT',
            'PLATFORM_COMMISSION',
            'FEATURED_LOT_PAYMENT',
            'DISPUTE_RESOLUTION'
        )
    )
);

CREATE TABLE ledger_entries (
    id             CHAR(36) NOT NULL DEFAULT (UUID()),
    transaction_id CHAR(36) NOT NULL,
    account_id     CHAR(36) NOT NULL,
    entry_type     VARCHAR(10) NOT NULL,
    amount         DECIMAL(14,2) NOT NULL,
    balance_after  DECIMAL(14,2) NOT NULL,
    created_at     DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    CONSTRAINT chk_entry_type CHECK (entry_type IN ('DEBIT', 'CREDIT')),
    CONSTRAINT chk_entry_amount CHECK (amount > 0.00),
    FOREIGN KEY (transaction_id) REFERENCES ledger_transactions(id) ON DELETE RESTRICT,
    FOREIGN KEY (account_id) REFERENCES ledger_accounts(id) ON DELETE RESTRICT
);

CREATE INDEX idx_ledger_entries_account_date ON ledger_entries(account_id, created_at DESC);

CREATE TRIGGER trg_ledger_entries_no_update BEFORE UPDATE ON ledger_entries
FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'LoteGrid Ledger Violation: ledger_entries es inmutable (operación UPDATE prohibida)';

CREATE TRIGGER trg_ledger_entries_no_delete BEFORE DELETE ON ledger_entries
FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'LoteGrid Ledger Violation: ledger_entries es inmutable (operación DELETE prohibida)';

-- ----------------------------------------------------------------------------
-- 6. DISPUTAS Y BITÁCORA DE AUDITORÍA (ADMIN)
-- ----------------------------------------------------------------------------
CREATE TABLE disputes (
    id               CHAR(36) NOT NULL DEFAULT (UUID()),
    voucher_id       CHAR(36) NOT NULL,
    opened_by        CHAR(36) NOT NULL,
    resolved_by      CHAR(36),
    reason           TEXT NOT NULL,
    evidence_url     VARCHAR(500),
    status           VARCHAR(25) NOT NULL DEFAULT 'OPEN',
    resolution_notes TEXT,
    created_at       DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    resolved_at      DATETIME(6),
    PRIMARY KEY (id),
    CONSTRAINT chk_dispute_status CHECK (
        status IN ('OPEN', 'UNDER_REVIEW', 'RESOLVED_REFUND_MERCHANT', 'RESOLVED_PAY_SUPPLIER')
    ),
    FOREIGN KEY (voucher_id) REFERENCES pickup_vouchers(id) ON DELETE RESTRICT,
    FOREIGN KEY (opened_by) REFERENCES users(id),
    FOREIGN KEY (resolved_by) REFERENCES users(id)
);

CREATE TABLE audit_logs (
    id          CHAR(36) NOT NULL DEFAULT (UUID()),
    actor_id    CHAR(36),
    action      VARCHAR(80) NOT NULL,
    entity_type VARCHAR(50) NOT NULL,
    entity_id   CHAR(36),
    payload     JSON,
    created_at  DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    FOREIGN KEY (actor_id) REFERENCES users(id) ON DELETE SET NULL
);

CREATE INDEX idx_audit_logs_date ON audit_logs(created_at DESC);

-- ----------------------------------------------------------------------------
-- 7. SEMILLA DE CATEGORÍAS DE INSUMOS B2B
-- ----------------------------------------------------------------------------
INSERT INTO product_categories (slug, name) VALUES
    ('abarrotes-alimentos', 'Abarrotes, Café e Insumos de Cocina'),
    ('empaques-desechables', 'Empaques Biodegradables, Vasos y Cajas'),
    ('refacciones-lubricantes', 'Aceites, Refacciones y Taller'),
    ('papeleria-oficina', 'Papelería, Toner y Material de Impresión'),
    ('limpieza-industrial', 'Químicos y Limpieza a Granel'),
    ('ferreteria-materiales', 'Ferretería, Tornillería y Consumibles');
```

---

## 7. Monorepo, Docker Compose, Variables de Entorno y Jenkins CI/CD

### Estructura del Monorepo
```text
lotegrid/
├── LOTEGRID_SYSTEM_SPEC.md       # Este documento maestro
├── infra/
│   ├── .env.example              # Plantilla de entorno (versionada)
│   ├── .env                      # Variables locales (en .gitignore)
│   ├── docker-compose.yml        # EC2 compartida: Backend + Frontend (redes db-net y proxy-net)
│   ├── docker-compose.override.yml # Desarrollo local: MySQL 8.4 + puerto backend
│   ├── Jenkinsfile               # Pipeline CI/CD declarativo (Script Path: infra/Jenkinsfile)
│   └── jenkins/
│       ├── Dockerfile            # jenkins/jenkins:lts + docker-cli + compose-plugin
│       └── docker-compose.jenkins.yml
├── backend/                      # Java 21 + Spring Boot 3.4 + Maven
│   ├── Dockerfile                # Multi-stage (maven:3.9-temurin-21 -> jre-21-alpine)
│   ├── pom.xml
│   └── src/main/java/com/lotegrid/
│       ├── auth/                 # SecurityConfig, JwtService, RefreshToken, AuthController
│       ├── pools/                # DealPool, PriceTiers, DynamicTierEngine, @Scheduled cierre
│       ├── packing/              # PackingOptimizerService (Bin-Packing FFD + Flete Proporcional)
│       ├── social/               # Votos temperatura Promodescuentos + Comentarios + STOMP
│       ├── vouchers/             # Generación y verificación criptográfica HMAC-SHA256 de Vales QR
│       ├── ledger/               # DoubleEntryLedgerService (@Transactional + @Version)
│       ├── admin/                # Invariante suma cero, PLATFORM_REVENUE, disputas, audit_logs
│       └── common/               # RFC 7807 ProblemDetail, OpenAPI Swagger, DataSeeder (perfil dev)
└── frontend/                     # React 19 + Vite + TypeScript + Tailwind v4 + Motion
    ├── Dockerfile                # Multi-stage (node:22-alpine -> nginx:1.27-alpine)
    ├── nginx.conf                # SPA fallback + reverse proxy /api y /ws hacia backend:8080
    └── src/
        ├── api/                  # Axios + Refresh Token interceptor + cliente STOMP
        ├── components/ui/        # Primitivos shadcn adaptados a Graphite/Heat/Savings
        ├── components/layout/    # AppShell, Navbar con saldo Escrow en vivo y badge de rol
        └── features/
            ├── feed/             # Feed estilo Promodescuentos con filtros y votación en vivo
            ├── pool-detail/      # Termómetro STOMP + Calculadora de Ahorro + Bin-Packing 2D
            ├── auth/             # Login y Registro (Comerciante / Proveedor)
            ├── wallet/           # Billetera Escrow, Bóveda de Vales QR y Extracto Inmutable
            ├── supplier/         # Constructor de Lotes Escalonados + Escáner Validador QR
            ├── community/        # Publicar oferta/petición colectiva comunitaria
            └── admin/            # Consola Económica, Disputas y Verificación de Proveedores
```

### Variables de Entorno (`infra/.env.example`)
```env
# === MySQL 8.4 ===
DB_NAME=lotegrid_db
DB_USER=lotegrid_user
DB_PASSWORD=
DB_ROOT_PASSWORD=
DB_PORT=3306

# === Backend Spring Boot ===
SPRING_PROFILES_ACTIVE=prod
BACKEND_PORT=8080
JWT_SECRET=
VOUCHER_HMAC_SECRET=
JWT_EXPIRATION_MS=900000
JWT_REFRESH_EXPIRATION_MS=604800000
CORS_ALLOWED_ORIGINS=http://localhost:3000
JAVA_OPTS=-Xmx256m -Xss512k -XX:+UseSerialGC

# === Administrador inicial y datos demo (solo en entornos dev/test) ===
ADMIN_EMAIL=
ADMIN_PASSWORD=
ADMIN_NAME=Operaciones LoteGrid
SEED_DEMO_DATA=false
DEMO_USER_PASSWORD=

# === Parámetros Comerciales ===
PLATFORM_FEE_RATE=0.03
FEATURED_LOT_FEE_MXN=199.00
COOKIE_SECURE=false

# === Frontend Vite / Nginx ===
VITE_ENABLE_DEMO_ACCOUNTS=false
```

### Estándares de Calidad Obligatorios para Jenkins (`infra/Jenkinsfile`)
El pipeline corre pruebas antes de construir imágenes Docker y desplegar en la EC2 compartida (`test` -> `/lotegrid-test/`, `prod` -> `/lotegrid/`):
1. **Pruebas Unitarias Obligatorias (JUnit 5 + Mockito):**
   - `DynamicTierEngineTest`: valida el descenso de precio al cruzar escalones, el cálculo exacto de reembolso de excedentes (`TIER_DROP_REFUND`) y el cierre fallido (`FAILED_REFUNDED`) si no alcanza MOQ.
   - `PackingOptimizerServiceTest`: verifica el empaque **First-Fit Decreasing (Bin-Packing)** con restricciones combinadas de peso y volumen, división de cajas indivisibles (`pack_size`) y que la suma de fletes proporcionales cuadre al centavo con el flete total.
   - `DoubleEntryLedgerServiceTest`: verifica la conservación de masa (`SUM(DEBIT) == SUM(CREDIT)`), bloqueo Escrow, liberación exacta al escanear QR (`97%` a `SUPPLIER_PAYABLE` + `3%` a `PLATFORM_REVENUE`) y rechazo de saldo negativo.
   - `VoucherSecurityTest` & `SecurityRbacTest`: valida firmas HMAC-SHA256 (rechazando códigos alterados o reutilizados) y comprueba con `MockMvc` que `MERCHANT` recibe `403` en `/api/v1/supplier/**` y `/api/v1/admin/**`, y `SUPPLIER` recibe `403` en `/api/v1/admin/**`.
2. **Frontend Gate:** `npm ci && npm run lint && npm run build` con TypeScript estricto (`"strict": true`) y soporte `VITE_BASE`.
3. **Despliegue y Smoke Test:** `docker compose -f infra/docker-compose.yml --env-file "$ENV_FILE" up -d --remove-orphans`, verificando estado `healthy` de `lotegrid-backend-<env>` y respuesta HTTP `200` de `lotegrid-frontend-<env>` por `proxy-net`.

---

## 8. Plan de Ejecución por Fases (Para Antigravity / Neo)

Ejecuta estrictamente en orden secuencial, validando pruebas, base de datos y vista visual antes de pasar a la siguiente fase:

- **Fase 1 — Infraestructura y Cimientos:** Crear monorepo, `infra/.env.example`, `infra/docker-compose.yml`, `infra/docker-compose.override.yml`, Dockerfiles multi-stage, `frontend/nginx.conf`, `infra/Jenkinsfile`, esqueleto Spring Boot 3 con Flyway `V1__init.sql` (MySQL 8.4) y validar levantamiento con `docker compose --project-directory infra up -d`.
- **Fase 2 — Seguridad RBAC (3 Roles) + Ledger Escrow + Seeder Dev:** Implementar `auth`, creación automática de cuentas contables (`USER_AVAILABLE`, `USER_ESCROW`, `SUPPLIER_PAYABLE`), recarga simulada `MXN` y un `DataSeeder` (solo perfil `dev`) que cree **1 `ADMIN`, 2 `SUPPLIER` verificados y 3 `MERCHANT`** (Cafetería, Tiendita, Taller) con 4 lotes activos realistas (2 `WAREHOUSE_PICKUP` y 2 `CONSOLIDATED_SHIPPING` a punto de desbloquear el siguiente escalón de precio). Ejecutar JUnit.
- **Fase 3 — Motor de Escalones + Bin-Packing + Vales QR + STOMP:** Implementar `pools` (`DynamicTierEngine`, cierre automático `@Scheduled`), `packing` (`PackingOptimizerService` FFD + flete proporcional), `social` (votos de temperatura + comentarios + WebSockets) y `vouchers` (HMAC-SHA256 + redención atómica con cobro de comisión `3%`). Ejecutar toda la suite JUnit.
- **Fase 4 — Gobernanza (`ADMIN`):** Implementar panel de invariante suma cero, reporte de `PLATFORM_REVENUE`, resolución de disputas, verificación de proveedores, `system_config` y `audit_logs`.
- **Fase 5 — Frontend Design System + Feed Promodescuentos + Sala de Lote:** Configurar React + Vite + Tailwind v4 con tokens de la Sección 4, fuentes (`Space Grotesk`, `Plus Jakarta Sans`, `JetBrains Mono`), `motion/react` (consultando MCP `motion`), `shadcn` y `magic-21st`. Construir Feed de Ofertas Calientes, Detalle del Lote con Termómetro STOMP, Calculadora de Ahorro y Visualizador 2D de Bin-Packing.
- **Fase 6 — Billetera QR + Consola Proveedor + Admin + Auditoría Playwright + Jenkins:** Construir Billetera Escrow con Vales QR (`qrcode.react`), Consola de Proveedor con validador QR, formulario de Petición Comunitaria y Consola Admin. Auditar visualmente las 7 vistas con MCP `playwright` (Desktop `1440x900` + Mobile `390x844`), pulir detalles y correr el pipeline completo en Jenkins.
