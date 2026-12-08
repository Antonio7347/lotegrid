export type UserRole = "MERCHANT" | "SUPPLIER" | "ADMIN";
export type PoolSourceType = "SUPPLIER_DIRECT" | "COMMUNITY_LEAD";
export type FulfillmentMode = "WAREHOUSE_PICKUP" | "CONSOLIDATED_SHIPPING";
export type PoolStatus =
  | "OPEN"
  | "FUNDED"
  | "PACKING"
  | "READY_FOR_PICKUP"
  | "COMPLETED"
  | "FAILED_REFUNDED"
  | "CANCELLED";
export type ParticipationStatus =
  | "ESCROW_LOCKED"
  | "CONFIRMED_VOUCHER_ISSUED"
  | "DELIVERED"
  | "REFUNDED"
  | "DISPUTED";
export type VoucherStatus = "ISSUED" | "REDEEMED" | "DISPUTED" | "REFUNDED";
export type DisputeStatus =
  | "OPEN"
  | "UNDER_REVIEW"
  | "RESOLVED_REFUND_MERCHANT"
  | "RESOLVED_PAY_SUPPLIER";
export type LedgerAccountType =
  | "USER_AVAILABLE"
  | "USER_ESCROW"
  | "SUPPLIER_PAYABLE"
  | "SYSTEM_FIAT_GATEWAY"
  | "PLATFORM_REVENUE";
export type LedgerEntryType = "DEBIT" | "CREDIT";
export type LedgerReferenceType =
  | "FIAT_DEPOSIT"
  | "FIAT_WITHDRAWAL"
  | "POOL_ESCROW_LOCK"
  | "TIER_DROP_REFUND"
  | "POOL_FAILED_REFUND"
  | "VOUCHER_RELEASE_PAYOUT"
  | "PLATFORM_COMMISSION"
  | "FEATURED_LOT_PAYMENT"
  | "DISPUTE_RESOLUTION";

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  businessName: string;
  businessSector: string | null;
  cityZone: string;
  role: UserRole;
  verified: boolean;
  reputationScore: number;
  active: boolean;
  createdAt: string;
}

export interface AuthResponse {
  accessToken: string;
  expiresInMs: number;
  user: UserProfile;
}

export interface WalletSummary {
  availableMxn: number;
  escrowMxn: number;
  supplierPayableMxn: number;
  tierDropRefundsMxn: number;
  currency: string;
}

export interface LedgerEntryItem {
  id: string;
  transactionId: string;
  accountType: LedgerAccountType;
  entryType: LedgerEntryType;
  referenceType: LedgerReferenceType;
  referenceId: string | null;
  amountMxn: number;
  balanceAfterMxn: number;
  description: string;
  createdAt: string;
}

export interface CategoryItem {
  id: string;
  slug: string;
  name: string;
}

export interface PriceTier {
  id: string;
  tierOrder: number;
  minQuantity: number;
  unitPriceMxn: number;
  unlocked: boolean;
}

export interface ContainerAllocation {
  participantId: string;
  label: string;
  units: number;
  weightKg: number;
  volumeCm3: number;
  sharePct: number;
}

export interface PackedContainer {
  containerNumber: number;
  usedWeightKg: number;
  maxWeightKg: number;
  usedVolumeCm3: number;
  maxVolumeCm3: number;
  weightUtilizationPct: number;
  volumeUtilizationPct: number;
  totalUnits: number;
  allocations: ContainerAllocation[];
}

export interface ParticipantFreightShare {
  participantId: string;
  label: string;
  quantity: number;
  weightKg: number;
  volumeCm3: number;
  proportionalFreightMxn: number;
  assignedContainers: number[];
  hubHost: boolean;
}

export interface PackDivisionStatus {
  packSize: number;
  totalUnits: number;
  completedPacks: number;
  remainderUnits: number;
  unitsToCompleteNextPack: number;
  packAligned: boolean;
}

export interface PackingPlan {
  containersUsed: number;
  maxUnitsPerContainer: number;
  totalWeightKg: number;
  totalVolumeCm3: number;
  totalShippingCostMxn: number;
  containers: PackedContainer[];
  freightShares: ParticipantFreightShare[];
  packStatus: PackDivisionStatus;
}

export interface ParticipationItem {
  id: string;
  merchantId: string;
  merchantBusinessName: string;
  merchantCityZone: string;
  quantity: number;
  lockedUnitPriceMxn: number;
  lockedFreightMxn: number;
  lockedTotalMxn: number;
  finalUnitPriceMxn: number | null;
  finalFreightMxn: number | null;
  refundedSavingsMxn: number;
  assignedContainerIds: number[];
  hubHost: boolean;
  status: ParticipationStatus;
  createdAt: string;
}

export interface CommentItem {
  id: string;
  poolId: string;
  authorId: string;
  authorName: string;
  authorBusinessName: string;
  authorRole: UserRole;
  authorVerified: boolean;
  content: string;
  createdAt: string;
}

export interface PoolFeedItem {
  id: string;
  title: string;
  description: string;
  imageUrl: string | null;
  unitLabel: string;
  sourceType: PoolSourceType;
  categorySlug: string;
  categoryName: string;
  creatorBusinessName: string;
  supplierBusinessName: string | null;
  supplierVerified: boolean;
  retailReferencePriceMxn: number;
  currentUnitPriceMxn: number;
  bestTierPriceMxn: number;
  savingsPctVsRetail: number;
  minQuantityMoq: number;
  maxQuantityCap: number;
  currentQuantity: number;
  packSize: number;
  unitsToCompleteNextPack: number;
  unitsToNextTier: number | null;
  nextTierPriceDropMxn: number;
  nextTierUnitPriceMxn: number | null;
  fulfillmentMode: FulfillmentMode;
  pickupAddress: string;
  temperatureScore: number;
  userVote: number | null;
  featured: boolean;
  status: PoolStatus;
  deadlineAt: string;
  participantCount: number;
  commentCount: number;
  priceTiers: PriceTier[];
}

export interface PoolDetail {
  id: string;
  title: string;
  description: string;
  imageUrl: string | null;
  unitLabel: string;
  sourceType: PoolSourceType;
  categorySlug: string;
  categoryName: string;
  creatorId: string;
  creatorBusinessName: string;
  supplierId: string | null;
  supplierBusinessName: string | null;
  supplierVerified: boolean;
  retailReferencePriceMxn: number;
  currentUnitPriceMxn: number;
  bestTierPriceMxn: number;
  savingsPctVsRetail: number;
  activeTierOrder: number;
  nextTierOrder: number | null;
  nextTierMinQuantity: number | null;
  nextTierUnitPriceMxn: number | null;
  unitsToNextTier: number | null;
  nextTierPriceDropMxn: number;
  minQuantityMoq: number;
  maxQuantityCap: number;
  currentQuantity: number;
  packSize: number;
  fulfillmentMode: FulfillmentMode;
  pickupAddress: string;
  unitWeightKg: number;
  unitVolumeCm3: number;
  containerMaxWeightKg: number;
  containerMaxVolumeCm3: number;
  shippingCostPerContainerMxn: number;
  temperatureScore: number;
  userVote: number | null;
  featured: boolean;
  status: PoolStatus;
  deadlineAt: string;
  fundedAt: string | null;
  createdAt: string;
  priceTiers: PriceTier[];
  packingPlan: PackingPlan;
  participations: ParticipationItem[];
  myParticipation: ParticipationItem | null;
  comments: CommentItem[];
  canForceSettle: boolean;
}

export interface SimulationResponse {
  requestedQuantity: number;
  projectedTotalQuantity: number;
  projectedUnitPriceMxn: number;
  subtotalToLockMxn: number;
  estimatedFreightMxn: number;
  totalToLockMxn: number;
  estimatedRefundIfNextTierMxn: number;
  estimatedRefundIfBestTierMxn: number;
  retailComparisonTotalMxn: number;
  netSavingsVsRetailMxn: number;
  netSavingsPct: number;
  participantWeightKg: number;
  participantVolumeCm3: number;
  triggersNewTier: boolean;
  newTierOrder: number | null;
  projectedPackingPlan: PackingPlan;
}

export interface VoucherItem {
  id: string;
  participationId: string;
  poolId: string;
  poolTitle: string;
  unitLabel: string;
  fulfillmentMode: FulfillmentMode;
  pickupAddress: string;
  merchantId: string;
  merchantBusinessName: string;
  supplierId: string;
  supplierBusinessName: string;
  quantity: number;
  finalUnitPriceMxn: number;
  finalFreightMxn: number;
  finalTotalMxn: number;
  refundedSavingsMxn: number;
  assignedContainers: number[];
  voucherCode: string;
  hmacSignature: string;
  qrPayload: string;
  status: VoucherStatus;
  expiresAt: string;
  redeemedAt: string | null;
  createdAt: string;
}

export interface RedeemVoucherResponse {
  voucher: VoucherItem;
  grossEscrowReleasedMxn: number;
  supplierNetPayoutMxn: number;
  platformCommissionMxn: number;
  platformFeeRate: number;
}

export interface DisputeItem {
  id: string;
  voucherId: string;
  voucherCode: string;
  poolId: string;
  poolTitle: string;
  merchantBusinessName: string;
  supplierBusinessName: string;
  frozenEscrowMxn: number;
  openedByName: string;
  resolvedByName: string | null;
  reason: string;
  evidenceUrl: string | null;
  status: DisputeStatus;
  resolutionNotes: string | null;
  createdAt: string;
  resolvedAt: string | null;
}

export interface ZeroSumAuditReport {
  totalUserAvailableMxn: number;
  totalUserEscrowMxn: number;
  totalSupplierPayableMxn: number;
  totalPlatformRevenueMxn: number;
  systemFiatGatewayMxn: number;
  totalCirculatingLiabilityMxn: number;
  invariantDeltaMxn: number;
  totalDebitsMxn: number;
  totalCreditsMxn: number;
  zeroSumValid: boolean;
  doubleEntryBalanced: boolean;
}

export interface EconomyDashboard {
  ledgerAudit: ZeroSumAuditReport;
  commissionRevenueMxn: number;
  featuredLotRevenueMxn: number;
  totalPlatformRevenueMxn: number;
  gmvMxn: number;
  totalMerchantSavingsMxn: number;
  openPoolsCount: number;
  fundedPoolsCount: number;
  completedPoolsCount: number;
  openDisputesCount: number;
  merchantCount: number;
  supplierCount: number;
  adminCount: number;
}

export interface SystemConfigItem {
  configKey: string;
  configValue: string;
  description: string | null;
  updatedAt: string;
}

export interface AuditLogItem {
  id: string;
  actorEmail: string;
  actorBusinessName: string;
  actorRole: UserRole | null;
  action: string;
  entityType: string;
  entityId: string | null;
  payload: Record<string, unknown> | null;
  createdAt: string;
}
