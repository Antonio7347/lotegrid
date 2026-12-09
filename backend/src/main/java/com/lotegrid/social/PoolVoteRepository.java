package com.lotegrid.social;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface PoolVoteRepository extends JpaRepository<PoolVote, PoolVoteId> {
    Optional<PoolVote> findByIdPoolIdAndIdUserId(UUID poolId, UUID userId);
    List<PoolVote> findByIdUserId(UUID userId);
    void deleteByIdUserId(UUID userId);
}
