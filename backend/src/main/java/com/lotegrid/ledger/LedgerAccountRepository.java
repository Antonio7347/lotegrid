package com.lotegrid.ledger;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface LedgerAccountRepository extends JpaRepository<LedgerAccount, UUID> {

    Optional<LedgerAccount> findByUserIdAndAccountType(UUID userId, LedgerAccountType accountType);

    Optional<LedgerAccount> findByUserIsNullAndAccountType(LedgerAccountType accountType);

    List<LedgerAccount> findByUserId(UUID userId);

    @Query("SELECT COALESCE(SUM(a.balance), 0) FROM LedgerAccount a WHERE a.accountType = :accountType")
    BigDecimal sumBalanceByAccountType(LedgerAccountType accountType);

    void deleteByUserId(UUID userId);
}
