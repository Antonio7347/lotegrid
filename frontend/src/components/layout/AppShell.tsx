import React, { useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { LogOut, Menu, User as UserIcon, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { cn, formatMxn } from "@/lib/utils";

const ROLE_NAME = {
  MERCHANT: "Comerciante",
  SUPPLIER: "Proveedor",
  ADMIN: "Admin",
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, wallet, wsConnected, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate("/");
    setMobileOpen(false);
  };

  const navItems = [
    { to: "/", label: "Explorar", show: true },
    { to: "/wallet", label: "Billetera y vales", show: !!user },
    { to: "/community/new", label: "Proponer compra", show: user?.role === "MERCHANT" },
    {
      to: "/supplier/studio",
      label: "Proveedor",
      show: user?.role === "SUPPLIER" || user?.role === "ADMIN",
    },
    { to: "/admin", label: "Administración", show: user?.role === "ADMIN" },
  ].filter((item) => item.show);

  return (
    <div className="min-h-screen bg-[#FAF9F7] text-[#18181B] flex flex-col">
      {/* Minimalist Top Bar */}
      <header className="sticky top-0 z-40 border-b border-[#E7E4DE] bg-[#FAF9F7]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-5">
          {/* Brand + Nav */}
          <div className="flex items-center gap-6 min-w-0">
            <Link to="/" className="flex items-center gap-2.5 shrink-0">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#18181B] text-white font-semibold text-xs tracking-tight">
                LG
              </div>
              <span className="font-display text-[17px] font-bold tracking-tight text-[#18181B]">
                LoteGrid
              </span>
            </Link>

            <nav className="hidden lg:flex items-center gap-1">
              {navItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === "/"}
                  className={({ isActive }) =>
                    cn(
                      "rounded-lg px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-colors",
                      isActive
                        ? "bg-[#ECE9E2] text-[#18181B]"
                        : "text-[#57534E] hover:text-[#18181B] hover:bg-[#F3F1EC]"
                    )
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>
          </div>

          {/* Right Account & Balance */}
          <div className="flex items-center gap-2.5 shrink-0">
            {user && wallet && (
              <Link
                to="/wallet"
                className="hidden sm:flex items-center gap-2 rounded-full border border-[#E7E4DE] bg-white px-3 py-1.5 text-xs hover:border-[#D5D0C7] transition-colors"
                title="Ver billetera y garantía Escrow"
              >
                <span
                  className={cn(
                    "h-2 w-2 shrink-0 rounded-full",
                    wsConnected ? "bg-[#15803D]" : "bg-[#D5D0C7]"
                  )}
                />
                <span className="font-numeric font-semibold text-[#18181B] whitespace-nowrap">
                  {formatMxn(wallet.availableMxn)}
                </span>
                <span className="hidden xl:inline text-[#D5D0C7]">|</span>
                <span className="hidden xl:inline text-[#57534E] whitespace-nowrap">
                  {user.role === "SUPPLIER" ? "Por cobrar " : "En garantía "}
                  <strong className="font-numeric text-[#18181B]">
                    {formatMxn(
                      user.role === "SUPPLIER" ? wallet.supplierPayableMxn : wallet.escrowMxn
                    )}
                  </strong>
                </span>
              </Link>
            )}

            {user ? (
              <div className="hidden sm:flex items-center gap-1.5">
                <Link
                  to="/profile"
                  className="flex items-center gap-2 rounded-xl px-2.5 py-1.5 hover:bg-[#ECE9E2]/70 transition-colors"
                  title="Ver y editar mi perfil"
                >
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#ECE9E2] text-[#18181B]">
                    <UserIcon className="h-3.5 w-3.5" />
                  </div>
                  <div className="text-left leading-tight max-w-[140px]">
                    <p className="truncate text-xs font-semibold text-[#18181B]">
                      {user.businessName}
                    </p>
                    <p className="text-[11px] text-[#8C857B]">{ROLE_NAME[user.role]}</p>
                  </div>
                </Link>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => void handleLogout()}
                  title="Cerrar sesión"
                >
                  <LogOut className="h-4 w-4" />
                </Button>
              </div>
            ) : (
              <Link to="/auth">
                <Button variant="primary" size="sm">
                  Iniciar sesión
                </Button>
              </Link>
            )}

            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              className="lg:hidden rounded-lg border border-[#E7E4DE] bg-white p-2 text-[#57534E] hover:text-[#18181B] cursor-pointer"
              aria-label="Abrir menú"
            >
              {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile / Tablet Drawer */}
        <AnimatePresence>
          {mobileOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="lg:hidden overflow-hidden border-t border-[#E7E4DE] bg-white"
            >
              <div className="px-5 py-4 space-y-3">
                {user && wallet && (
                  <div className="grid grid-cols-2 gap-3 rounded-xl bg-[#FAF9F7] p-3">
                    <div>
                      <span className="block text-[11px] text-[#8C857B]">Disponible</span>
                      <span className="font-numeric text-sm font-semibold text-[#18181B]">
                        {formatMxn(wallet.availableMxn)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[11px] text-[#8C857B]">
                        {user.role === "SUPPLIER" ? "Por cobrar" : "En garantía"}
                      </span>
                      <span className="font-numeric text-sm font-semibold text-[#18181B]">
                        {formatMxn(
                          user.role === "SUPPLIER" ? wallet.supplierPayableMxn : wallet.escrowMxn
                        )}
                      </span>
                    </div>
                  </div>
                )}

                <div className="flex flex-col gap-1">
                  {navItems.map((item) => (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.to === "/"}
                      onClick={() => setMobileOpen(false)}
                      className={({ isActive }) =>
                        cn(
                          "rounded-lg px-3 py-2 text-sm font-medium",
                          isActive ? "bg-[#F3F1EC] text-[#18181B]" : "text-[#57534E]"
                        )
                      }
                    >
                      {item.label}
                    </NavLink>
                  ))}
                  {user && (
                    <NavLink
                      to="/profile"
                      onClick={() => setMobileOpen(false)}
                      className={({ isActive }) =>
                        cn(
                          "rounded-lg px-3 py-2 text-sm font-medium",
                          isActive ? "bg-[#F3F1EC] text-[#18181B]" : "text-[#57534E]"
                        )
                      }
                    >
                      Mi perfil
                    </NavLink>
                  )}
                </div>

                {user && (
                  <div className="flex items-center justify-between gap-3 border-t border-[#F3F1EC] pt-3">
                    <Link
                      to="/profile"
                      onClick={() => setMobileOpen(false)}
                      className="min-w-0 flex-1"
                    >
                      <p className="truncate text-xs font-semibold text-[#18181B]">
                        {user.businessName}
                      </p>
                      <p className="truncate text-[11px] text-[#8C857B]">{user.email}</p>
                    </Link>
                    <Button variant="outline" size="sm" onClick={() => void handleLogout()}>
                      Salir
                    </Button>
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 sm:px-5 py-6 sm:py-8">{children}</main>

      {/* Quiet Footer */}
      <footer className="border-t border-[#E7E4DE] py-6 mt-12">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 sm:px-5 text-xs text-[#8C857B]">
          <span>LoteGrid · Compras colectivas para negocios en México</span>
          <span>Pagos protegidos en Escrow MXN · Vales QR firmados</span>
        </div>
      </footer>
    </div>
  );
}
