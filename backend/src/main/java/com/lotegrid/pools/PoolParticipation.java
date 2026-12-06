package com.lotegrid.pools;

import com.lotegrid.auth.User;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Entity
@Table(
        name = "pool_participations",
        uniqueConstraints = @UniqueConstraint(columnNames = {"pool_id", "merchant_id"})
)
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PoolParticipation {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "pool_id", nullable = false)
    private DealPool pool;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "merchant_id", nullable = false)
    private User merchant;

    @Column(name = "quantity", nullable = false)
    private int quantity;

    @Column(name = "locked_unit_price_mxn", precision = 12, scale = 2, nullable = false)
    private BigDecimal lockedUnitPriceMxn;

    @Column(name = "locked_freight_mxn", precision = 12, scale = 2, nullable = false)
    @Builder.Default
    private BigDecimal lockedFreightMxn = new BigDecimal("0.00");

    @Column(name = "locked_total_mxn", precision = 12, scale = 2, nullable = false)
    private BigDecimal lockedTotalMxn;

    @Column(name = "final_unit_price_mxn", precision = 12, scale = 2)
    private BigDecimal finalUnitPriceMxn;

    @Column(name = "final_freight_mxn", precision = 12, scale = 2)
    private BigDecimal finalFreightMxn;

    @Column(name = "refunded_savings_mxn", precision = 12, scale = 2, nullable = false)
    @Builder.Default
    private BigDecimal refundedSavingsMxn = new BigDecimal("0.00");

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "assigned_container_ids")
    private List<Integer> assignedContainerIds;

    @Column(name = "is_hub_host", nullable = false)
    @Builder.Default
    private boolean hubHost = false;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", length = 25, nullable = false)
    @Builder.Default
    private ParticipationStatus status = ParticipationStatus.ESCROW_LOCKED;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @PrePersist
    void onCreate() {
        if (this.createdAt == null) this.createdAt = Instant.now();
    }
}
