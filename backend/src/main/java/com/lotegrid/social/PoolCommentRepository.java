package com.lotegrid.social;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.UUID;

public interface PoolCommentRepository extends JpaRepository<PoolComment, UUID> {

    @Query("""
            SELECT c FROM PoolComment c
            JOIN FETCH c.author
            WHERE c.pool.id = :poolId
            ORDER BY c.createdAt ASC
            """)
    List<PoolComment> findByPoolIdWithAuthor(UUID poolId);

    long countByPoolId(UUID poolId);

    boolean existsByAuthorId(UUID authorId);
}
