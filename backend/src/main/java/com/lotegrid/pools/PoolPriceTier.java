package com.lotegrid.pools;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.util.UUID;

@Entity
@Table(
        name = "pool_price_tiers",
        uniqueConstraints = {
                @UniqueConstraint(columnNames = {"pool_id", "tier_order"}),
                @UniqueConstraint(columnNames = {"pool_id", "min_quantity"})
        }
)
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PoolPriceTier {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "pool_id", nullable = false)
    private DealPool pool;

    @Column(name = "tier_order", nullable = false)
    private short tierOrder;

    @Column(name = "min_quantity", nullable = false)
    private int minQuantity;

    @Column(name = "unit_price_mxn", precision = 12, scale = 2, nullable = false)
    private BigDecimal unitPriceMxn;
}
