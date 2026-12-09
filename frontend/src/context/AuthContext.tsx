import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { authApi, walletApi } from "@/api/endpoints";
import {
  decodeJwtClaims,
  getAccessToken,
  setAccessToken,
  type DecodedJwtClaims,
} from "@/api/client";
import { stompManager } from "@/api/stomp";
import type { UserProfile, WalletSummary } from "@/types/domain";

interface AuthContextValue {
  user: UserProfile | null;
  wallet: WalletSummary | null;
  accessToken: string | null;
  jwtClaims: DecodedJwtClaims | null;
  loading: boolean;
  wsConnected: boolean;
  login: (email: string, password: string) => Promise<UserProfile>;
  register: (payload: {
    email: string;
    password: string;
    fullName: string;
    businessName: string;
    businessSector?: string;
    cityZone: string;
    role: "MERCHANT" | "SUPPLIER";
  }) => Promise<UserProfile>;
  logout: () => Promise<void>;
  refreshWallet: () => Promise<void>;
  updateProfile: (payload: {
    fullName: string;
    businessName: string;
    businessSector?: string;
    cityZone: string;
  }) => Promise<UserProfile>;
  changePassword: (payload: {
    currentPassword: string;
    newPassword: string;
  }) => Promise<UserProfile>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [wallet, setWallet] = useState<WalletSummary | null>(null);
  const [tokenState, setTokenState] = useState<string | null>(() => getAccessToken());
  const [loading, setLoading] = useState(true);
  const [wsConnected, setWsConnected] = useState(false);

  const syncToken = useCallback((tok: string | null) => {
    setAccessToken(tok);
    setTokenState(tok);
  }, []);

  const refreshWallet = useCallback(async () => {
    if (!getAccessToken()) {
      setWallet(null);
      return;
    }
    try {
      const summary = await walletApi.summary();
      setWallet(summary);
    } catch {
      // Wallet refresh skipped if session expired
    }
  }, []);

  useEffect(() => {
    const unsubStatus = stompManager.onConnectionChange(setWsConnected);
    stompManager.connect();
    return unsubStatus;
  }, []);

  useEffect(() => {
    let active = true;
    async function bootstrap() {
      try {
        if (getAccessToken()) {
          const profile = await authApi.me();
          if (active) {
            setUser(profile);
            await refreshWallet();
          }
        } else {
          const refreshed = await authApi.refresh();
          syncToken(refreshed.accessToken);
          if (active) {
            setUser(refreshed.user);
            await refreshWallet();
          }
        }
      } catch {
        syncToken(null);
        if (active) {
          setUser(null);
          setWallet(null);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void bootstrap();
    return () => {
      active = false;
    };
  }, [refreshWallet, syncToken]);

  useEffect(() => {
    if (!user) return;
    stompManager.reconnectWithFreshAuth();
    const unsubWallet = stompManager.subscribe<{ summary?: WalletSummary }>(
      "/user/queue/wallet",
      (payload) => {
        if (payload?.summary) {
          setWallet(payload.summary);
        } else {
          void refreshWallet();
        }
      }
    );
    return unsubWallet;
  }, [user, refreshWallet]);

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await authApi.login(email, password);
      syncToken(res.accessToken);
      setUser(res.user);
      await refreshWallet();
      return res.user;
    },
    [refreshWallet, syncToken]
  );

  const register = useCallback(
    async (payload: {
      email: string;
      password: string;
      fullName: string;
      businessName: string;
      businessSector?: string;
      cityZone: string;
      role: "MERCHANT" | "SUPPLIER";
    }) => {
      const res = await authApi.register(payload);
      syncToken(res.accessToken);
      setUser(res.user);
      await refreshWallet();
      return res.user;
    },
    [refreshWallet, syncToken]
  );

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // ignore
    }
    syncToken(null);
    setUser(null);
    setWallet(null);
    stompManager.reconnectWithFreshAuth();
  }, [syncToken]);

  const updateProfile = useCallback(
    async (payload: {
      fullName: string;
      businessName: string;
      businessSector?: string;
      cityZone: string;
    }) => {
      const updated = await authApi.updateProfile(payload);
      setUser(updated);
      return updated;
    },
    []
  );

  const changePassword = useCallback(
    async (payload: { currentPassword: string; newPassword: string }) => {
      const res = await authApi.changePassword(payload);
      syncToken(res.accessToken);
      setUser(res.user);
      return res.user;
    },
    [syncToken]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        wallet,
        accessToken: tokenState,
        jwtClaims: decodeJwtClaims(tokenState),
        loading,
        wsConnected,
        login,
        register,
        logout,
        refreshWallet,
        updateProfile,
        changePassword,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth debe usarse dentro de AuthProvider");
  return ctx;
}
