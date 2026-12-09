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
