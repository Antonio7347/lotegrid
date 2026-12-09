package com.lotegrid.ledger;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

public interface LedgerEntryRepository extends JpaRepository<LedgerEntry, UUID> {

    @Query("""
            SELECT e FROM LedgerEntry e
            JOIN FETCH e.transaction t
            JOIN FETCH e.account a
            WHERE a.user.id = :userId
            ORDER BY e.createdAt DESC, e.id DESC
            """)
    List<LedgerEntry> findUserStatement(UUID userId, Pageable pageable);

    @Query("""
            SELECT COALESCE(SUM(e.amount), 0) FROM LedgerEntry e
            WHERE e.account.accountType = :accountType
              AND e.entryType = :entryType
              AND e.transaction.referenceType = :referenceType
            """)
    BigDecimal sumAmountByAccountAndEntryAndRef(
            LedgerAccountType accountType,
            LedgerEntryType entryType,
            LedgerReferenceType referenceType
    );

    @Query("""
            SELECT COALESCE(SUM(e.amount), 0) FROM LedgerEntry e
            WHERE e.entryType = :entryType
            """)
    BigDecimal sumAllByEntryType(LedgerEntryType entryType);

    @Query("""
            SELECT COALESCE(SUM(e.amount), 0) FROM LedgerEntry e
            WHERE e.account.user.id = :userId
              AND e.account.accountType = 'USER_AVAILABLE'
              AND e.entryType = 'CREDIT'
              AND e.transaction.referenceType = 'TIER_DROP_REFUND'
            """)
    BigDecimal sumUserTierDropRefunds(UUID userId);

    boolean existsByAccountUserId(UUID userId);
}
