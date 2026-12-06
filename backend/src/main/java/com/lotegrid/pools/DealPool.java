package com.lotegrid.pools;

import com.lotegrid.auth.User;
import jakarta.persistence.CascadeType;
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
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Entity
@Table(name = "deal_pools")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class DealPool {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "creator_id", nullable = false)
    private User creator;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "supplier_id")
    private User supplier;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "category_id", nullable = false)
    private ProductCategory category;

    @Enumerated(EnumType.STRING)
    @Column(name = "source_type", length = 20, nullable = false)
    @Builder.Default
    private PoolSourceType sourceType = PoolSourceType.SUPPLIER_DIRECT;

    @Column(name = "title", length = 160, nullable = false)
    private String title;

    @Column(name = "description", columnDefinition = "TEXT", nullable = false)
    private String description;

    @Column(name = "image_url", length = 500)
    private String imageUrl;

    @Column(name = "unit_label", length = 40, nullable = false)
    @Builder.Default
    private String unitLabel = "unidad";

    @Column(name = "retail_reference_price_mxn", precision = 12, scale = 2, nullable = false)
    private BigDecimal retailReferencePriceMxn;

    @Column(name = "current_unit_price_mxn", precision = 12, scale = 2, nullable = false)
    private BigDecimal currentUnitPriceMxn;

    @Column(name = "min_quantity_moq", nullable = false)
    private int minQuantityMoq;

    @Column(name = "max_quantity_cap", nullable = false)
    private int maxQuantityCap;

    @Column(name = "current_quantity", nullable = false)
    @Builder.Default
    private int currentQuantity = 0;

    @Column(name = "pack_size", nullable = false)
    @Builder.Default
    private int packSize = 1;

    @Enumerated(EnumType.STRING)
    @Column(name = "fulfillment_mode", length = 25, nullable = false)
    @Builder.Default
    private FulfillmentMode fulfillmentMode = FulfillmentMode.WAREHOUSE_PICKUP;

    @Column(name = "pickup_address", length = 255, nullable = false)
    private String pickupAddress;

    @Column(name = "unit_weight_kg", precision = 10, scale = 3, nullable = false)
    @Builder.Default
    private BigDecimal unitWeightKg = new BigDecimal("1.000");

    @Column(name = "unit_volume_cm3", precision = 12, scale = 2, nullable = false)
    @Builder.Default
    private BigDecimal unitVolumeCm3 = new BigDecimal("1000.00");

    @Column(name = "container_max_weight_kg", precision = 10, scale = 3, nullable = false)
    @Builder.Default
    private BigDecimal containerMaxWeightKg = new BigDecimal("50.000");

    @Column(name = "container_max_volume_cm3", precision = 12, scale = 2, nullable = false)
    @Builder.Default
    private BigDecimal containerMaxVolumeCm3 = new BigDecimal("100000.00");

    @Column(name = "shipping_cost_per_container_mxn", precision = 12, scale = 2, nullable = false)
    @Builder.Default
    private BigDecimal shippingCostPerContainerMxn = new BigDecimal("0.00");

    @Column(name = "temperature_score", nullable = false)
    @Builder.Default
    private int temperatureScore = 1;

    @Column(name = "is_featured", nullable = false)
    @Builder.Default
    private boolean featured = false;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", length = 25, nullable = false)
    @Builder.Default
    private PoolStatus status = PoolStatus.OPEN;

    @Column(name = "deadline_at", nullable = false)
    private Instant deadlineAt;

    @Column(name = "funded_at")
    private Instant fundedAt;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "packing_summary_json")
    private Map<String, Object> packingSummaryJson;

    @OneToMany(mappedBy = "pool", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("tierOrder ASC")
    @Builder.Default
    private List<PoolPriceTier> priceTiers = new ArrayList<>();

    @Version
    @Column(name = "version", nullable = false)
    private Long version;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    void onCreate() {
        Instant now = Instant.now();
        if (this.createdAt == null) this.createdAt = now;
        this.updatedAt = now;
    }

    @PreUpdate
    void onUpdate() {
        this.updatedAt = Instant.now();
    }

    public void addPriceTier(PoolPriceTier tier) {
        tier.setPool(this);
        this.priceTiers.add(tier);
    }
}
