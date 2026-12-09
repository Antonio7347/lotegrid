import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "motion/react";
import {
  BadgeCheck,
  Building2,
  Calendar,
  KeyRound,
  Lock,
  Mail,
  MapPin,
  Save,
  ShieldCheck,
  Star,
  Store,
  Wallet,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { formatMxn, formatNumber, formatShortDate, getApiErrorMessage } from "@/lib/utils";
import type { UserRole } from "@/types/domain";

const ROLE_META: Record<UserRole, { label: string; variant: "savings" | "heat" | "alert" }> = {
  MERCHANT: { label: "Comerciante / PyME", variant: "savings" },
  SUPPLIER: { label: "Proveedor mayorista", variant: "heat" },
  ADMIN: { label: "Administrador", variant: "alert" },
};

export function ProfilePage() {
  const { user, wallet, jwtClaims, updateProfile, changePassword } = useAuth();
  const { push } = useToast();

  const [fullName, setFullName] = useState(user?.fullName ?? "");
  const [businessName, setBusinessName] = useState(user?.businessName ?? "");
  const [businessSector, setBusinessSector] = useState(user?.businessSector ?? "");
  const [cityZone, setCityZone] = useState(user?.cityZone ?? "");
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPwd, setSavingPwd] = useState(false);

  useEffect(() => {
    if (!user) return;
    setFullName(user.fullName);
    setBusinessName(user.businessName);
    setBusinessSector(user.businessSector ?? "");
    setCityZone(user.cityZone);
  }, [user]);

  if (!user) return null;

  const initials = user.businessName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");

  const roleInfo = ROLE_META[user.role];

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await updateProfile({
        fullName,
        businessName,
        businessSector: businessSector.trim() || undefined,
        cityZone,
      });
      push("success", "Perfil actualizado", "Tus datos de negocio se guardaron correctamente.");
    } catch (err) {
      push("error", "No se pudo actualizar el perfil", getApiErrorMessage(err));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      push("error", "Las contraseñas no coinciden", "Verifica la confirmación de tu nueva contraseña.");
      return;
    }
    setSavingPwd(true);
    try {
      await changePassword({ currentPassword, newPassword });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      push("success", "Contraseña actualizada", "Tu sesión JWT se renovó de forma segura.");
    } catch (err) {
      push("error", "No se pudo cambiar la contraseña", getApiErrorMessage(err));
    } finally {
      setSavingPwd(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      className="space-y-7"
    >
      {/* Header */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold text-[#18181B]">Mi perfil</h1>
          <p className="text-sm text-[#57534E]">
            Consulta tu identidad en la plataforma, actualiza datos de tu negocio y gestiona tu contraseña.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/wallet">
            <Button variant="outline" size="sm">
              <Wallet className="h-3.5 w-3.5" />
              Ir a billetera
            </Button>
          </Link>
          {(user.role === "SUPPLIER" || user.role === "ADMIN") && (
            <Link to="/supplier/studio">
              <Button variant="outline" size="sm">
                <Store className="h-3.5 w-3.5" />
                Panel proveedor
              </Button>
            </Link>
          )}
          {user.role === "ADMIN" && (
            <Link to="/admin">
              <Button variant="primary" size="sm">
                <ShieldCheck className="h-3.5 w-3.5" />
                Administración
              </Button>
            </Link>
          )}
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-12 items-start">
        {/* Left Identity Summary */}
        <aside className="lg:col-span-4 space-y-5">
          <section className="rounded-2xl border border-[#E7E4DE] bg-white p-6 space-y-5">
            <div className="flex items-start gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#18181B] text-white font-display font-bold text-base">
                {initials || "LG"}
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-1.5">
                  <h2 className="truncate text-base font-bold text-[#18181B]">
                    {user.businessName}
                  </h2>
                  {user.verified && (
                    <BadgeCheck className="h-4 w-4 shrink-0 text-[#15803D]" />
                  )}
                </div>
                <p className="truncate text-xs text-[#57534E]">{user.fullName}</p>
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <Badge variant={roleInfo.variant}>{roleInfo.label}</Badge>
                  <Badge variant={user.active ? "savings" : "alert"}>
                    {user.active ? "Activa" : "Desactivada"}
                  </Badge>
                </div>
              </div>
            </div>

            <div className="space-y-2.5 border-t border-[#F3F1EC] pt-4 text-xs text-[#57534E]">
              <div className="flex items-center gap-2 min-w-0">
                <Mail className="h-3.5 w-3.5 shrink-0 text-[#8C857B]" />
                <span className="font-numeric truncate">{user.email}</span>
              </div>
              <div className="flex items-center gap-2 min-w-0">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-[#8C857B]" />
                <span className="truncate">{user.cityZone}</span>
              </div>
              {user.businessSector && (
                <div className="flex items-center gap-2 min-w-0">
                  <Building2 className="h-3.5 w-3.5 shrink-0 text-[#8C857B]" />
                  <span className="truncate">{user.businessSector}</span>
                </div>
              )}
              <div className="flex items-center gap-2">
                <Star className="h-3.5 w-3.5 shrink-0 text-[#C2410C]" />
                <span>
                  Reputación:{" "}
                  <strong className="font-numeric text-[#18181B]">
                    {formatNumber(user.reputationScore, 2)} / 5.00
                  </strong>
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Calendar className="h-3.5 w-3.5 shrink-0 text-[#8C857B]" />
                <span>Miembro desde {formatShortDate(user.createdAt)}</span>
              </div>
            </div>
          </section>

          {wallet && (
            <section className="rounded-2xl border border-[#E7E4DE] bg-white p-5 space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#8C857B]">
                Resumen de billetera
              </h3>
              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#57534E]">Saldo disponible</span>
                  <span className="font-numeric font-semibold text-[#18181B]">
                    {formatMxn(wallet.availableMxn)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#57534E]">En garantía (Escrow)</span>
                  <span className="font-numeric font-semibold text-[#1D4ED8]">
                    {formatMxn(wallet.escrowMxn)}
                  </span>
                </div>
                {user.role === "SUPPLIER" && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#57534E]">Por cobrar</span>
                    <span className="font-numeric font-semibold text-[#15803D]">
                      {formatMxn(wallet.supplierPayableMxn)}
                    </span>
                  </div>
                )}
              </div>
            </section>
          )}

          <section className="rounded-2xl border border-[#E7E4DE] bg-white p-5 space-y-2.5 text-xs">
            <div className="flex items-center gap-2 font-semibold text-[#18181B]">
              <KeyRound className="h-3.5 w-3.5 text-[#15803D]" />
              Sesión JWT verificada
            </div>
            <p className="text-[#57534E]">
              Identificador:{" "}
              <span className="font-numeric text-[11px] text-[#18181B] break-all">{user.id}</span>
            </p>
            {jwtClaims?.exp && (
              <p className="text-[#57534E]">
                Token activo hasta:{" "}
                <span className="font-numeric text-[#18181B]">
                  {formatShortDate(new Date(jwtClaims.exp * 1000).toISOString())}
                </span>
              </p>
            )}
          </section>
        </aside>

        {/* Right Edit Forms */}
        <div className="lg:col-span-8 space-y-6">
          {/* Profile Edit Form */}
          <section className="rounded-2xl border border-[#E7E4DE] bg-white p-6 space-y-5">
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-[#18181B]">Información del negocio</h2>
              <p className="text-xs text-[#57534E]">
                Estos datos aparecen en tus lotes, comentarios y comprobantes de entrega.
              </p>
            </div>

            <form onSubmit={(e) => void handleSaveProfile(e)} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#57534E]">Nombre completo</label>
                  <Input
                    required
                    maxLength={120}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#57534E]">Nombre del negocio</label>
                  <Input
                    required
                    maxLength={150}
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#57534E]">Giro o sector (opcional)</label>
                  <Input
                    maxLength={80}
                    value={businessSector}
                    onChange={(e) => setBusinessSector(e.target.value)}
                    placeholder="Cafetería, abarrotes, logística..."
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#57534E]">Ciudad y zona</label>
                  <Input
                    required
                    maxLength={120}
                    value={cityZone}
                    onChange={(e) => setCityZone(e.target.value)}
                  />
                </div>
              </div>

              <div className="flex justify-end border-t border-[#F3F1EC] pt-4">
                <Button type="submit" variant="primary" disabled={savingProfile}>
                  <Save className="h-4 w-4" />
                  {savingProfile ? "Guardando..." : "Guardar cambios"}
                </Button>
              </div>
            </form>
          </section>

          {/* Change Password Form */}
          <section className="rounded-2xl border border-[#E7E4DE] bg-white p-6 space-y-5">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Lock className="h-4 w-4 text-[#57534E]" />
                <h2 className="text-base font-semibold text-[#18181B]">Seguridad y contraseña</h2>
              </div>
              <p className="text-xs text-[#57534E]">
                Al cambiar tu contraseña se revocan las sesiones previas y se renueva tu token de acceso.
              </p>
            </div>

            <form onSubmit={(e) => void handleChangePassword(e)} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#57534E]">Contraseña actual</label>
                <Input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="••••••••"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#57534E]">Nueva contraseña</label>
                  <Input
                    type="password"
                    required
                    minLength={8}
                    maxLength={72}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Mínimo 8 caracteres"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#57534E]">Confirmar nueva contraseña</label>
                  <Input
                    type="password"
                    required
                    minLength={8}
                    maxLength={72}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repite la contraseña"
                  />
                </div>
              </div>

              <div className="flex justify-end border-t border-[#F3F1EC] pt-4">
                <Button type="submit" variant="secondary" disabled={savingPwd}>
                  {savingPwd ? "Actualizando..." : "Actualizar contraseña"}
                </Button>
              </div>
            </form>
          </section>
        </div>
      </div>
    </motion.div>
  );
}
