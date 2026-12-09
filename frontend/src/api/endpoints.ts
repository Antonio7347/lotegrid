import { apiClient } from "./client";
import type {
  AuditLogItem,
  AuthResponse,
  CategoryItem,
  CommentItem,
  DisputeItem,
  DisputeStatus,
  EconomyDashboard,
  FulfillmentMode,
  LedgerAccountType,
  LedgerEntryItem,
  PoolDetail,
  PoolFeedItem,
  RedeemVoucherResponse,
  SimulationResponse,
  SystemConfigItem,
  UserProfile,
  UserRole,
  VoucherItem,
  WalletSummary,
} from "@/types/domain";

export const authApi = {
  login: (email: string, password: string) =>
    apiClient.post<AuthResponse>("/auth/login", { email, password }).then((r) => r.data),
  register: (payload: {
    email: string;
    password: string;
    fullName: string;
    businessName: string;
    businessSector?: string;
    cityZone: string;
    role: "MERCHANT" | "SUPPLIER";
  }) => apiClient.post<AuthResponse>("/auth/register", payload).then((r) => r.data),
  refresh: () => apiClient.post<AuthResponse>("/auth/refresh").then((r) => r.data),
  logout: () => apiClient.post<void>("/auth/logout"),
  me: () => apiClient.get<UserProfile>("/auth/me").then((r) => r.data),
  publicConfig: () =>
    apiClient
      .get<{ demoEnabled: boolean; demoAdminEmail: string | null }>("/auth/public-config")
      .then((r) => r.data),
  updateProfile: (payload: {
    fullName: string;
    businessName: string;
    businessSector?: string;
    cityZone: string;
  }) => apiClient.patch<UserProfile>("/auth/me", payload).then((r) => r.data),
  changePassword: (payload: { currentPassword: string; newPassword: string }) =>
    apiClient.post<AuthResponse>("/auth/change-password", payload).then((r) => r.data),
};

export const walletApi = {
  summary: () => apiClient.get<WalletSummary>("/wallet/summary").then((r) => r.data),
  ledger: (limit = 60) =>
    apiClient.get<LedgerEntryItem[]>("/wallet/ledger", { params: { limit } }).then((r) => r.data),
  deposit: (amountMxn: number, note?: string) =>
    apiClient.post<WalletSummary>("/wallet/deposit", { amountMxn, note }).then((r) => r.data),
  withdraw: (amountMxn: number, sourceAccount: LedgerAccountType, note?: string) =>
    apiClient
      .post<WalletSummary>("/wallet/withdraw", { amountMxn, sourceAccount, note })
      .then((r) => r.data),
};

export const poolsApi = {
  categories: () => apiClient.get<CategoryItem[]>("/pools/categories").then((r) => r.data),
  feed: (params: { sort?: string; category?: string; search?: string; status?: string }) =>
    apiClient.get<PoolFeedItem[]>("/pools", { params }).then((r) => r.data),
  detail: (id: string) => apiClient.get<PoolDetail>(`/pools/${id}`).then((r) => r.data),
  simulate: (id: string, quantity: number, hubHost: boolean) =>
    apiClient
      .post<SimulationResponse>(`/pools/${id}/simulate`, { quantity, hubHost })
      .then((r) => r.data),
  join: (id: string, quantity: number, hubHost: boolean) =>
    apiClient.post<PoolDetail>(`/pools/${id}/join`, { quantity, hubHost }).then((r) => r.data),
  vote: (id: string, voteValue: 1 | -1) =>
    apiClient
      .post<{ poolId: string; temperatureScore: number; userVote: number | null }>(
        `/pools/${id}/vote`,
        { voteValue }
      )
      .then((r) => r.data),
  comment: (id: string, content: string) =>
    apiClient.post<CommentItem>(`/pools/${id}/comments`, { content }).then((r) => r.data),
  createCommunityLead: (payload: {
    categorySlug: string;
    title: string;
    description: string;
    unitLabel: string;
    retailReferencePriceMxn: number;
    targetUnitPriceMxn: number;
    minQuantityMoq: number;
    maxQuantityCap: number;
    packSize: number;
    fulfillmentMode: FulfillmentMode;
    pickupAddress: string;
    durationDays: number;
  }) => apiClient.post<PoolDetail>("/pools/community-lead", payload).then((r) => r.data),
};

export const vouchersApi = {
  myVouchers: () => apiClient.get<VoucherItem[]>("/vouchers/me").then((r) => r.data),
  supplierVouchers: () =>
    apiClient.get<VoucherItem[]>("/supplier/vouchers").then((r) => r.data),
  redeem: (payload: { qrPayload?: string; voucherCode?: string; hmacSignature?: string }) =>
    apiClient
      .post<RedeemVoucherResponse>("/supplier/vouchers/redeem", payload)
      .then((r) => r.data),
};

export const supplierApi = {
  myPools: () => apiClient.get<PoolDetail[]>("/supplier/pools").then((r) => r.data),
  createPool: (payload: {
    categorySlug: string;
    title: string;
    description: string;
    imageUrl?: string | null;
    unitLabel: string;
    retailReferencePriceMxn: number;
    minQuantityMoq: number;
    maxQuantityCap: number;
    packSize: number;
    fulfillmentMode: FulfillmentMode;
    pickupAddress: string;
    unitWeightKg: number;
    unitVolumeCm3: number;
    containerMaxWeightKg: number;
    containerMaxVolumeCm3: number;
    shippingCostPerContainerMxn: number;
    deadlineAt: string;
    featured: boolean;
    priceTiers: Array<{ minQuantity: number; unitPriceMxn: number }>;
  }) => apiClient.post<PoolDetail>("/supplier/pools", payload).then((r) => r.data),
  featurePool: (id: string) =>
    apiClient.post<PoolDetail>(`/supplier/pools/${id}/feature`).then((r) => r.data),
  adoptLead: (id: string) =>
    apiClient.post<PoolDetail>(`/supplier/pools/${id}/adopt`).then((r) => r.data),
  settlePool: (id: string) =>
    apiClient.post<PoolDetail>(`/supplier/pools/${id}/settle`).then((r) => r.data),
};

export const disputesApi = {
  open: (payload: { voucherId: string; reason: string; evidenceUrl?: string }) =>
    apiClient.post<DisputeItem>("/disputes", payload).then((r) => r.data),
  mine: () => apiClient.get<DisputeItem[]>("/disputes/me").then((r) => r.data),
};

export const adminApi = {
  economy: () => apiClient.get<EconomyDashboard>("/admin/economy/dashboard").then((r) => r.data),
  disputes: () => apiClient.get<DisputeItem[]>("/admin/disputes").then((r) => r.data),
  resolveDispute: (id: string, resolution: DisputeStatus, resolutionNotes: string) =>
    apiClient
      .post<DisputeItem>(`/admin/disputes/${id}/resolve`, { resolution, resolutionNotes })
      .then((r) => r.data),
  users: () => apiClient.get<UserProfile[]>("/admin/users").then((r) => r.data),
  createUser: (payload: {
    email: string;
    password: string;
    fullName: string;
    businessName: string;
    businessSector?: string;
    cityZone: string;
    role: UserRole;
    verified: boolean;
  }) => apiClient.post<UserProfile>("/admin/users", payload).then((r) => r.data),
  updateUser: (
    id: string,
    payload: {
      fullName: string;
      businessName: string;
      businessSector?: string;
      cityZone: string;
      role: UserRole;
      verified: boolean;
      active: boolean;
      newPassword?: string;
    }
  ) => apiClient.put<UserProfile>(`/admin/users/${id}`, payload).then((r) => r.data),
  deleteUser: (id: string) =>
    apiClient
      .delete<{ userId: string; hardDeleted: boolean; message: string }>(`/admin/users/${id}`)
      .then((r) => r.data),
  verifySupplier: (id: string, verified: boolean) =>
    apiClient
      .patch<UserProfile>(`/admin/suppliers/${id}/verify`, { verified })
      .then((r) => r.data),
  updateRole: (id: string, role: UserRole) =>
    apiClient.patch<UserProfile>(`/admin/users/${id}/role`, { role }).then((r) => r.data),
  configs: () => apiClient.get<SystemConfigItem[]>("/admin/config").then((r) => r.data),
  updateConfig: (key: string, value: string, description?: string) =>
    apiClient
      .put<SystemConfigItem>(`/admin/config/${key}`, { value, description })
      .then((r) => r.data),
  auditLogs: (limit = 80) =>
    apiClient.get<AuditLogItem[]>("/admin/audit-logs", { params: { limit } }).then((r) => r.data),
};
