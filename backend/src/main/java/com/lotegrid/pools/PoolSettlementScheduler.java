package com.lotegrid.pools;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Slf4j
@Component
@RequiredArgsConstructor
public class PoolSettlementScheduler {

    private final PoolService poolService;

    @Scheduled(fixedDelay = 30000, initialDelay = 15000)
    public void runAllOrNothingSettlement() {
        int settled = poolService.settleExpiredPools();
        if (settled > 0) {
            log.info("LoteGrid All-or-Nothing Settlement closed {} expired pool(s).", settled);
        }
    }
}
