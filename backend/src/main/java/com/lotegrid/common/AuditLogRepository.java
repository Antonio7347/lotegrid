package com.lotegrid.common;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.UUID;

public interface AuditLogRepository extends JpaRepository<AuditLog, UUID> {

    @Query("SELECT a FROM AuditLog a LEFT JOIN FETCH a.actor ORDER BY a.createdAt DESC")
    List<AuditLog> findRecentWithActor(Pageable pageable);

    @Modifying
    @Query("UPDATE AuditLog a SET a.actor = null WHERE a.actor.id = :userId")
    void clearActorReferences(UUID userId);
}
