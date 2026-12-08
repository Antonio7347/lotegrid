package com.lotegrid.social;

import com.lotegrid.auth.UserRole;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.UUID;

public final class SocialDtos {

    private SocialDtos() {}

    public record VoteRequest(short voteValue) {}

    public record VoteResponse(
            UUID poolId,
            int temperatureScore,
            Integer userVote
    ) {}

    public record CreateCommentRequest(
            @NotBlank @Size(min = 2, max = 1000) String content
    ) {}

    public record CommentDto(
            UUID id,
            UUID poolId,
            UUID authorId,
            String authorName,
            String authorBusinessName,
            UserRole authorRole,
            boolean authorVerified,
            String content,
            Instant createdAt
    ) {
        public static CommentDto from(PoolComment c) {
            return new CommentDto(
                    c.getId(),
                    c.getPool().getId(),
                    c.getAuthor().getId(),
                    c.getAuthor().getFullName(),
                    c.getAuthor().getBusinessName(),
                    c.getAuthor().getRole(),
                    c.getAuthor().isVerified(),
                    c.getContent(),
                    c.getCreatedAt()
            );
        }
    }
}
