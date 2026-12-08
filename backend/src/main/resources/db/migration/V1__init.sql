-- ============================================================================
-- LOTEGRID — Flyway Migration V1: Collective B2B Buying, Bin-Packing & Escrow
-- Engine: PostgreSQL 16+ | Currency: MXN
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. CONFIGURACIÓN ECONÓMICA Y OPERATIVA
-- ----------------------------------------------------------------------------
CREATE TABLE system_config (
    config_key   VARCHAR(64) PRIMARY KEY,
    config_value VARCHAR(255) NOT NULL,
    description  TEXT,
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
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
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email            VARCHAR(180) NOT NULL UNIQUE,
    password_hash    VARCHAR(255) NOT NULL,
    full_name        VARCHAR(120) NOT NULL,
    business_name    VARCHAR(150) NOT NULL,
    business_sector  VARCHAR(80),
    city_zone        VARCHAR(120) NOT NULL,
    role             VARCHAR(20)  NOT NULL DEFAULT 'MERCHANT'
                     CONSTRAINT chk_users_role CHECK (role IN ('MERCHANT', 'SUPPLIER', 'ADMIN')),
    is_verified      BOOLEAN      NOT NULL DEFAULT FALSE,
    reputation_score NUMERIC(4,2) NOT NULL DEFAULT 5.00
                     CONSTRAINT chk_users_reputation CHECK (reputation_score >= 0.00 AND reputation_score <= 5.00),
    is_active        BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_users_role ON users(role);
CREATE INDEX idx_users_zone ON users(city_zone);

CREATE TABLE refresh_tokens (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash  VARCHAR(128) NOT NULL UNIQUE,
    expires_at  TIMESTAMPTZ NOT NULL,
    revoked     BOOLEAN NOT NULL DEFAULT FALSE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_refresh_tokens_user ON refresh_tokens(user_id);

-- ----------------------------------------------------------------------------
-- 3. CATEGORÍAS, LOTES COLECTIVOS Y ESCALONES DE PRECIO DINÁMICOS
-- ----------------------------------------------------------------------------
CREATE TABLE product_categories (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug       VARCHAR(80)  NOT NULL UNIQUE,
    name       VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE deal_pools (
    id                              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    creator_id                      UUID NOT NULL REFERENCES users(id),
    supplier_id                     UUID REFERENCES users(id),
    category_id                     UUID NOT NULL REFERENCES product_categories(id),
    source_type                     VARCHAR(20) NOT NULL DEFAULT 'SUPPLIER_DIRECT'
                                    CONSTRAINT chk_pool_source CHECK (source_type IN ('SUPPLIER_DIRECT', 'COMMUNITY_LEAD')),
    title                           VARCHAR(160) NOT NULL,
    description                     TEXT NOT NULL,
    image_url                       VARCHAR(500),
    unit_label                      VARCHAR(40) NOT NULL DEFAULT 'unidad',
    retail_reference_price_mxn      NUMERIC(12,2) NOT NULL CONSTRAINT chk_retail_price CHECK (retail_reference_price_mxn > 0.00),
    current_unit_price_mxn          NUMERIC(12,2) NOT NULL CONSTRAINT chk_current_price CHECK (current_unit_price_mxn > 0.00),
    min_quantity_moq                INT NOT NULL CONSTRAINT chk_moq CHECK (min_quantity_moq >= 2),
    max_quantity_cap                INT NOT NULL CONSTRAINT chk_cap CHECK (max_quantity_cap >= min_quantity_moq),
    current_quantity                INT NOT NULL DEFAULT 0 CONSTRAINT chk_cur_qty CHECK (current_quantity >= 0),
    pack_size                       INT NOT NULL DEFAULT 1 CONSTRAINT chk_pack_size CHECK (pack_size >= 1),
    fulfillment_mode                VARCHAR(25) NOT NULL DEFAULT 'WAREHOUSE_PICKUP'
                                    CONSTRAINT chk_fulfillment_mode CHECK (fulfillment_mode IN ('WAREHOUSE_PICKUP', 'CONSOLIDATED_SHIPPING')),
    pickup_address                  VARCHAR(255) NOT NULL,
    unit_weight_kg                  NUMERIC(10,3) NOT NULL DEFAULT 1.000 CONSTRAINT chk_weight CHECK (unit_weight_kg > 0.000),
    unit_volume_cm3                 NUMERIC(12,2) NOT NULL DEFAULT 1000.00 CONSTRAINT chk_volume CHECK (unit_volume_cm3 > 0.00),
    container_max_weight_kg         NUMERIC(10,3) NOT NULL DEFAULT 50.000,
    container_max_volume_cm3        NUMERIC(12,2) NOT NULL DEFAULT 100000.00,
    shipping_cost_per_container_mxn NUMERIC(12,2) NOT NULL DEFAULT 0.00 CONSTRAINT chk_ship_cost CHECK (shipping_cost_per_container_mxn >= 0.00),
    temperature_score               INT NOT NULL DEFAULT 1,
    is_featured                     BOOLEAN NOT NULL DEFAULT FALSE,
    status                          VARCHAR(25) NOT NULL DEFAULT 'OPEN'
                                    CONSTRAINT chk_pool_status CHECK (
                                        status IN ('OPEN', 'FUNDED', 'PACKING', 'READY_FOR_PICKUP', 'COMPLETED', 'FAILED_REFUNDED', 'CANCELLED')
                                    ),
    deadline_at                     TIMESTAMPTZ NOT NULL,
    funded_at                       TIMESTAMPTZ,
    packing_summary_json            JSONB,
    version                         BIGINT NOT NULL DEFAULT 0,
    created_at                      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at                      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_pools_feed_heat ON deal_pools(status, is_featured DESC, temperature_score DESC);
CREATE INDEX idx_pools_deadline ON deal_pools(status, deadline_at ASC);

CREATE TABLE pool_price_tiers (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    pool_id        UUID NOT NULL REFERENCES deal_pools(id) ON DELETE CASCADE,
    tier_order     SMALLINT NOT NULL,
    min_quantity   INT NOT NULL CONSTRAINT chk_tier_min_qty CHECK (min_quantity >= 1),
    unit_price_mxn NUMERIC(12,2) NOT NULL CONSTRAINT chk_tier_price CHECK (unit_price_mxn > 0.00),
    UNIQUE (pool_id, tier_order),
    UNIQUE (pool_id, min_quantity)
);

-- ----------------------------------------------------------------------------
-- 4. PARTICIPACIONES EN LOTES, VALES QR Y MECÁNICA SOCIAL (VOTOS/COMENTARIOS)
-- ----------------------------------------------------------------------------
CREATE TABLE pool_participations (
    id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    pool_id                UUID NOT NULL REFERENCES deal_pools(id) ON DELETE RESTRICT,
    merchant_id            UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    quantity               INT NOT NULL CONSTRAINT chk_part_qty CHECK (quantity >= 1),
    locked_unit_price_mxn  NUMERIC(12,2) NOT NULL,
    locked_freight_mxn     NUMERIC(12,2) NOT NULL DEFAULT 0.00,
    locked_total_mxn       NUMERIC(12,2) NOT NULL,
    final_unit_price_mxn   NUMERIC(12,2),
    final_freight_mxn      NUMERIC(12,2),
    refunded_savings_mxn   NUMERIC(12,2) NOT NULL DEFAULT 0.00,
    assigned_container_ids JSONB,
    is_hub_host            BOOLEAN NOT NULL DEFAULT FALSE,
    status                 VARCHAR(25) NOT NULL DEFAULT 'ESCROW_LOCKED'
                           CONSTRAINT chk_part_status CHECK (
                               status IN ('ESCROW_LOCKED', 'CONFIRMED_VOUCHER_ISSUED', 'DELIVERED', 'REFUNDED', 'DISPUTED')
                           ),
    created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (pool_id, merchant_id)
);

CREATE INDEX idx_participations_pool ON pool_participations(pool_id);
CREATE INDEX idx_participations_merchant ON pool_participations(merchant_id);

CREATE TABLE pickup_vouchers (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    participation_id UUID NOT NULL UNIQUE REFERENCES pool_participations(id) ON DELETE RESTRICT,
    pool_id          UUID NOT NULL REFERENCES deal_pools(id) ON DELETE RESTRICT,
    merchant_id      UUID NOT NULL REFERENCES users(id),
    supplier_id      UUID NOT NULL REFERENCES users(id),
    voucher_code     VARCHAR(36) NOT NULL UNIQUE,
    hmac_signature   VARCHAR(128) NOT NULL,
    status           VARCHAR(20) NOT NULL DEFAULT 'ISSUED'
                     CONSTRAINT chk_voucher_status CHECK (status IN ('ISSUED', 'REDEEMED', 'DISPUTED', 'REFUNDED')),
    expires_at       TIMESTAMPTZ NOT NULL,
    redeemed_at      TIMESTAMPTZ,
    redeemed_by      UUID REFERENCES users(id),
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE pool_votes (
    pool_id    UUID NOT NULL REFERENCES deal_pools(id) ON DELETE CASCADE,
    user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    vote_value SMALLINT NOT NULL CONSTRAINT chk_vote_val CHECK (vote_value IN (-1, 1)),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (pool_id, user_id)
);

CREATE TABLE pool_comments (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    pool_id    UUID NOT NULL REFERENCES deal_pools(id) ON DELETE CASCADE,
    author_id  UUID NOT NULL REFERENCES users(id),
    content    TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_pool_comments_pool ON pool_comments(pool_id, created_at ASC);

-- ----------------------------------------------------------------------------
-- 5. LIBRO CONTABLE INMUTABLE DE ESCROW (DOUBLE-ENTRY LEDGER EN MXN)
-- ----------------------------------------------------------------------------
CREATE TABLE ledger_accounts (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id      UUID REFERENCES users(id) ON DELETE RESTRICT,
    account_type VARCHAR(25) NOT NULL
                 CONSTRAINT chk_account_type CHECK (
                     account_type IN (
                         'USER_AVAILABLE',
                         'USER_ESCROW',
                         'SUPPLIER_PAYABLE',
                         'SYSTEM_FIAT_GATEWAY',
                         'PLATFORM_REVENUE'
                     )
                 ),
    balance      NUMERIC(14,2) NOT NULL DEFAULT 0.00,
    version      BIGINT NOT NULL DEFAULT 0,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_non_negative_balances CHECK (
        account_type = 'SYSTEM_FIAT_GATEWAY' OR balance >= 0.00
    ),
    UNIQUE (user_id, account_type)
);

CREATE UNIQUE INDEX uq_system_accounts ON ledger_accounts(account_type)
    WHERE user_id IS NULL;

INSERT INTO ledger_accounts (user_id, account_type, balance) VALUES
    (NULL, 'SYSTEM_FIAT_GATEWAY', 0.00),
    (NULL, 'PLATFORM_REVENUE', 0.00);

CREATE TABLE ledger_transactions (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reference_type VARCHAR(35) NOT NULL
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
                   ),
    reference_id   UUID,
    description    VARCHAR(255) NOT NULL,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE ledger_entries (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    transaction_id UUID NOT NULL REFERENCES ledger_transactions(id) ON DELETE RESTRICT,
    account_id     UUID NOT NULL REFERENCES ledger_accounts(id) ON DELETE RESTRICT,
    entry_type     VARCHAR(10) NOT NULL CONSTRAINT chk_entry_type CHECK (entry_type IN ('DEBIT', 'CREDIT')),
    amount         NUMERIC(14,2) NOT NULL CONSTRAINT chk_entry_amount CHECK (amount > 0.00),
    balance_after  NUMERIC(14,2) NOT NULL,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_ledger_entries_account_date ON ledger_entries(account_id, created_at DESC);

CREATE OR REPLACE FUNCTION prevent_ledger_mutation()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'LoteGrid Ledger Violation: ledger_entries es inmutable (operación % prohibida)', TG_OP;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_ledger_entries_immutable
BEFORE UPDATE OR DELETE ON ledger_entries
FOR EACH ROW EXECUTE FUNCTION prevent_ledger_mutation();

-- ----------------------------------------------------------------------------
-- 6. DISPUTAS Y BITÁCORA DE AUDITORÍA (ADMIN)
-- ----------------------------------------------------------------------------
CREATE TABLE disputes (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    voucher_id       UUID NOT NULL REFERENCES pickup_vouchers(id) ON DELETE RESTRICT,
    opened_by        UUID NOT NULL REFERENCES users(id),
    resolved_by      UUID REFERENCES users(id),
    reason           TEXT NOT NULL,
    evidence_url     VARCHAR(500),
    status           VARCHAR(25) NOT NULL DEFAULT 'OPEN'
                     CONSTRAINT chk_dispute_status CHECK (
                         status IN ('OPEN', 'UNDER_REVIEW', 'RESOLVED_REFUND_MERCHANT', 'RESOLVED_PAY_SUPPLIER')
                     ),
    resolution_notes TEXT,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    resolved_at      TIMESTAMPTZ
);

CREATE TABLE audit_logs (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id    UUID REFERENCES users(id) ON DELETE SET NULL,
    action      VARCHAR(80) NOT NULL,
    entity_type VARCHAR(50) NOT NULL,
    entity_id   UUID,
    payload     JSONB,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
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
