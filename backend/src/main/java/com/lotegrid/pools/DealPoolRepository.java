package com.lotegrid.pools;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface DealPoolRepository extends JpaRepository<DealPool, UUID> {

    @Query("""
            SELECT DISTINCT p FROM DealPool p
            LEFT JOIN FETCH p.priceTiers
            JOIN FETCH p.category
            JOIN FETCH p.creator
            LEFT JOIN FETCH p.supplier
            """)
    List<DealPool> findAllWithDetails();

    @Query("""
            SELECT DISTINCT p FROM DealPool p
            LEFT JOIN FETCH p.priceTiers
            JOIN FETCH p.category
            JOIN FETCH p.creator
            LEFT JOIN FETCH p.supplier
            WHERE p.id = :id
            """)
    Optional<DealPool> findByIdWithDetails(UUID id);

    @Query("""
            SELECT DISTINCT p FROM DealPool p
            LEFT JOIN FETCH p.priceTiers
            JOIN FETCH p.category
            JOIN FETCH p.creator
            LEFT JOIN FETCH p.supplier
            WHERE p.supplier.id = :supplierId OR p.creator.id = :supplierId
            ORDER BY p.createdAt DESC
            """)
    List<DealPool> findBySupplierOrCreator(UUID supplierId);

    @Query("""
            SELECT DISTINCT p FROM DealPool p
            LEFT JOIN FETCH p.priceTiers
            WHERE p.status = 'OPEN' AND p.deadlineAt <= :now
            """)
    List<DealPool> findExpiredOpenPools(Instant now);

    long countByStatus(PoolStatus status);

    boolean existsByCreatorIdOrSupplierId(UUID creatorId, UUID supplierId);
}
