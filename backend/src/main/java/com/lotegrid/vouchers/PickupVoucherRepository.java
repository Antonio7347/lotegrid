package com.lotegrid.vouchers;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface PickupVoucherRepository extends JpaRepository<PickupVoucher, UUID> {

    @Query("""
            SELECT v FROM PickupVoucher v
            JOIN FETCH v.pool
            JOIN FETCH v.participation
            JOIN FETCH v.merchant
            JOIN FETCH v.supplier
            WHERE v.voucherCode = :voucherCode
            """)
    Optional<PickupVoucher> findByVoucherCodeWithDetails(String voucherCode);

    @Query("""
            SELECT v FROM PickupVoucher v
            JOIN FETCH v.pool
            JOIN FETCH v.participation
            JOIN FETCH v.merchant
            JOIN FETCH v.supplier
            WHERE v.id = :id
            """)
    Optional<PickupVoucher> findByIdWithDetails(UUID id);

    @Query("""
            SELECT v FROM PickupVoucher v
            JOIN FETCH v.pool
            JOIN FETCH v.participation
            JOIN FETCH v.merchant
            JOIN FETCH v.supplier
            WHERE v.merchant.id = :merchantId
            ORDER BY v.createdAt DESC
            """)
    List<PickupVoucher> findByMerchantIdWithDetails(UUID merchantId);

    @Query("""
            SELECT v FROM PickupVoucher v
            JOIN FETCH v.pool
            JOIN FETCH v.participation
            JOIN FETCH v.merchant
            JOIN FETCH v.supplier
            WHERE v.supplier.id = :supplierId
            ORDER BY v.createdAt DESC
            """)
    List<PickupVoucher> findBySupplierIdWithDetails(UUID supplierId);

    Optional<PickupVoucher> findByParticipationId(UUID participationId);

    boolean existsByMerchantIdOrSupplierIdOrRedeemedById(UUID merchantId, UUID supplierId, UUID redeemedById);
}
