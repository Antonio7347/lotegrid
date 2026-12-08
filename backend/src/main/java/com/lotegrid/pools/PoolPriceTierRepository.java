package com.lotegrid.pools;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface PoolPriceTierRepository extends JpaRepository<PoolPriceTier, UUID> {
    List<PoolPriceTier> findByPoolIdOrderByTierOrderAsc(UUID poolId);
}
