package com.lotegrid.social;

import com.lotegrid.auth.LoteGridUserDetails;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/pools")
@RequiredArgsConstructor
public class SocialController {

    private final SocialService socialService;

    @PostMapping("/{id}/vote")
    @PreAuthorize("hasAnyRole('MERCHANT','SUPPLIER','ADMIN')")
    public ResponseEntity<SocialDtos.VoteResponse> vote(
            @PathVariable UUID id,
            @AuthenticationPrincipal LoteGridUserDetails principal,
            @RequestBody SocialDtos.VoteRequest request
    ) {
        return ResponseEntity.ok(socialService.vote(id, principal.getUserId(), request.voteValue()));
    }

    @PostMapping("/{id}/comments")
    @PreAuthorize("hasAnyRole('MERCHANT','SUPPLIER','ADMIN')")
    public ResponseEntity<SocialDtos.CommentDto> addComment(
            @PathVariable UUID id,
            @AuthenticationPrincipal LoteGridUserDetails principal,
            @Valid @RequestBody SocialDtos.CreateCommentRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(socialService.addComment(id, principal.getUserId(), request.content()));
    }
}
