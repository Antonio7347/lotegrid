package com.lotegrid.pools;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface PoolParticipationRepository extends JpaRepository<PoolParticipation, UUID> {

    @Query("""
            SELECT pp FROM PoolParticipation pp
            JOIN FETCH pp.merchant
            WHERE pp.pool.id = :poolId
            ORDER BY pp.createdAt ASC
            """)
    List<PoolParticipation> findByPoolIdWithMerchant(UUID poolId);

    Optional<PoolParticipation> findByPoolIdAndMerchantId(UUID poolId, UUID merchantId);

    @Query("""
            SELECT pp FROM PoolParticipation pp
            JOIN FETCH pp.pool
            WHERE pp.merchant.id = :merchantId
            ORDER BY pp.createdAt DESC
            """)
    List<PoolParticipation> findByMerchantIdWithPool(UUID merchantId);

    boolean existsByPoolIdAndStatusNot(UUID poolId, ParticipationStatus status);

    boolean existsByMerchantId(UUID merchantId);
}
