package com.lotegrid.admin;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface DisputeRepository extends JpaRepository<Dispute, UUID> {

    @Query("""
            SELECT d FROM Dispute d
            JOIN FETCH d.voucher v
            JOIN FETCH v.pool
            JOIN FETCH v.participation
            JOIN FETCH v.merchant
            JOIN FETCH v.supplier
            JOIN FETCH d.openedBy
            LEFT JOIN FETCH d.resolvedBy
            ORDER BY d.createdAt DESC
            """)
    List<Dispute> findAllWithDetails();

    @Query("""
            SELECT d FROM Dispute d
            JOIN FETCH d.voucher v
            JOIN FETCH v.pool
            JOIN FETCH v.participation
            JOIN FETCH v.merchant
            JOIN FETCH v.supplier
            JOIN FETCH d.openedBy
            LEFT JOIN FETCH d.resolvedBy
            WHERE d.id = :id
            """)
    Optional<Dispute> findByIdWithDetails(UUID id);

    @Query("""
            SELECT d FROM Dispute d
            JOIN FETCH d.voucher v
            JOIN FETCH v.pool
            JOIN FETCH v.participation
            JOIN FETCH v.merchant
            JOIN FETCH v.supplier
            JOIN FETCH d.openedBy
            LEFT JOIN FETCH d.resolvedBy
            WHERE d.openedBy.id = :userId OR v.merchant.id = :userId OR v.supplier.id = :userId
            ORDER BY d.createdAt DESC
            """)
    List<Dispute> findByParticipantUserId(UUID userId);

    long countByStatusIn(List<DisputeStatus> statuses);

    boolean existsByOpenedByIdOrResolvedById(UUID openedById, UUID resolvedById);
}
