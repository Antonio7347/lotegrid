package com.lotegrid.social;

import com.lotegrid.auth.User;
import com.lotegrid.auth.UserRepository;
import com.lotegrid.common.DomainException;
import com.lotegrid.pools.DealPool;
import com.lotegrid.pools.DealPoolRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class SocialService {

    private final DealPoolRepository poolRepository;
    private final UserRepository userRepository;
    private final PoolVoteRepository voteRepository;
    private final PoolCommentRepository commentRepository;

    @Autowired(required = false)
    private SimpMessagingTemplate messagingTemplate;

    @Transactional
    public SocialDtos.VoteResponse vote(UUID poolId, UUID userId, short voteValue) {
        if (voteValue != 1 && voteValue != -1) {
            throw DomainException.badRequest("INVALID_VOTE", "El voto debe ser +1 (fuego) o -1 (frío).");
        }

        DealPool pool = poolRepository.findById(poolId)
                .orElseThrow(() -> DomainException.notFound("POOL_NOT_FOUND", "Lote no encontrado."));
        User user = userRepository.findById(userId)
                .orElseThrow(() -> DomainException.notFound("USER_NOT_FOUND", "Usuario no encontrado."));

        Optional<PoolVote> existingOpt = voteRepository.findByIdPoolIdAndIdUserId(poolId, userId);
        Integer resultingVote;

        if (existingOpt.isPresent()) {
            PoolVote existing = existingOpt.get();
            if (existing.getVoteValue() == voteValue) {
                // Toggle off
                pool.setTemperatureScore(pool.getTemperatureScore() - existing.getVoteValue());
                voteRepository.delete(existing);
                resultingVote = null;
            } else {
                // Switch polarity (-1 <-> +1 changes temperature by ±2)
                int delta = voteValue - existing.getVoteValue();
                existing.setVoteValue(voteValue);
                voteRepository.save(existing);
                pool.setTemperatureScore(pool.getTemperatureScore() + delta);
                resultingVote = (int) voteValue;
            }
        } else {
            PoolVote vote = PoolVote.builder()
                    .id(new PoolVoteId(poolId, userId))
                    .pool(pool)
                    .user(user)
                    .voteValue(voteValue)
                    .build();
            voteRepository.save(vote);
            pool.setTemperatureScore(pool.getTemperatureScore() + voteValue);
            resultingVote = (int) voteValue;
        }

        poolRepository.save(pool);

        if (messagingTemplate != null) {
            Map<String, Object> event = Map.of(
                    "type", "TEMPERATURE_UPDATED",
                    "poolId", poolId.toString(),
                    "temperatureScore", pool.getTemperatureScore(),
                    "timestamp", Instant.now().toString()
            );
            messagingTemplate.convertAndSend("/topic/pools/" + poolId, event);
            messagingTemplate.convertAndSend("/topic/pools", event);
        }

        return new SocialDtos.VoteResponse(poolId, pool.getTemperatureScore(), resultingVote);
    }

    @Transactional
    public SocialDtos.CommentDto addComment(UUID poolId, UUID authorId, String content) {
        DealPool pool = poolRepository.findById(poolId)
                .orElseThrow(() -> DomainException.notFound("POOL_NOT_FOUND", "Lote no encontrado."));
        User author = userRepository.findById(authorId)
                .orElseThrow(() -> DomainException.notFound("USER_NOT_FOUND", "Usuario no encontrado."));

        PoolComment saved = commentRepository.save(PoolComment.builder()
                .pool(pool)
                .author(author)
                .content(content.trim())
                .build());

        SocialDtos.CommentDto dto = SocialDtos.CommentDto.from(saved);

        if (messagingTemplate != null) {
            Map<String, Object> event = Map.of(
                    "type", "COMMENT_ADDED",
                    "poolId", poolId.toString(),
                    "comment", dto,
                    "timestamp", Instant.now().toString()
            );
            messagingTemplate.convertAndSend("/topic/pools/" + poolId, event);
        }

        return dto;
    }
}
