import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { motion } from "motion/react";
import { ArrowRight, Building2, ShieldCheck, Store } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { cn, getApiErrorMessage } from "@/lib/utils";

const SHOW_DEV_DEMO_ACCOUNTS =
  import.meta.env.DEV || import.meta.env.VITE_ENABLE_DEMO_ACCOUNTS === "true";

const DEV_DEMO_ACCOUNTS = [
  {
    role: "Comerciante",
    badge: "savings" as const,
    name: "Cafetería Brasa & Grano",
    email: "cafe@lotegrid.mx",
    note: "Vale QR activo, saldo MXN y reservas en 3 lotes",
  },
  {
    role: "Comerciante",
    badge: "savings" as const,
    name: "Abarrotes La Esquina",
    email: "tiendita@lotegrid.mx",
    note: "Incluye una disputa abierta para probar arbitraje",
  },
  {
    role: "Proveedor",
    badge: "heat" as const,
    name: "BioPack Industrial MX",
    email: "empaques@lotegrid.mx",
    note: "Publica lotes escalonados y valida Vales QR",
  },
  {
    role: "Proveedor",
    badge: "heat" as const,
    name: "Beneficio Sierra Alta",
    email: "cafetal@lotegrid.mx",
    note: "Proveedor verificado de café y abarrotes",
  },
  {
    role: "Administrador",
    badge: "alert" as const,
    name: "Operaciones LoteGrid",
    email: "admin@lotegrid.mx",
    note: "Auditoría suma cero, comisiones y disputas",
  },
];

export function AuthPage() {
  const { login, register } = useAuth();
  const { push } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const fromPath = (location.state as { from?: string } | null)?.from || "/";

  const [mode, setMode] = useState<"login" | "register">("login");
  const [busy, setBusy] = useState(false);

  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");

  const [role, setRole] = useState<"MERCHANT" | "SUPPLIER">("MERCHANT");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [businessSector, setBusinessSector] = useState("");
  const [cityZone, setCityZone] = useState("CDMX · Roma Norte");

  const redirectAfterAuth = (userRole: string) => {
    if (fromPath && fromPath !== "/auth") {
      navigate(fromPath, { replace: true });
      return;
    }
    if (userRole === "ADMIN") navigate("/admin", { replace: true });
    else if (userRole === "SUPPLIER") navigate("/supplier/studio", { replace: true });
    else navigate("/", { replace: true });
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const profile = await login(loginEmail, loginPassword);
      push("success", `Hola, ${profile.businessName}`, "Sesión JWT iniciada correctamente.");
      redirectAfterAuth(profile.role);
    } catch (err) {
      push("error", "No pudimos iniciar sesión", getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSelectDevAccount = (demoEmail: string) => {
    setMode("login");
    setLoginEmail(demoEmail);
    push("info", "Correo cargado", "Ingresa la contraseña configurada para tu entorno local.");
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const profile = await register({
        email,
        password,
        fullName,
        businessName,
        businessSector: businessSector || undefined,
        cityZone,
        role,
      });
      push("success", "Cuenta creada", "Tu billetera Escrow en MXN ya está lista.");
      redirectAfterAuth(profile.role);
    } catch (err) {
      push("error", "No se pudo crear la cuenta", getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      className={cn(
        "mx-auto py-4",
        SHOW_DEV_DEMO_ACCOUNTS
          ? "max-w-5xl grid gap-8 lg:grid-cols-12 items-start"
          : "max-w-lg"
      )}
    >
      {/* Form Card */}
      <section
        className={cn(
          "rounded-2xl border border-[#E7E4DE] bg-white p-7 space-y-6",
          SHOW_DEV_DEMO_ACCOUNTS && "lg:col-span-7"
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-[#18181B]">
              {mode === "login" ? "Entrar a LoteGrid" : "Crea tu cuenta"}
            </h1>
            <p className="mt-1 text-xs text-[#57534E]">
              Sesión protegida con JWT firmado y cookie HttpOnly de renovación.
            </p>
          </div>

          <div className="inline-flex rounded-lg bg-[#F3F1EC] p-1">
            {(["login", "register"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setMode(tab)}
                className={cn(
                  "relative rounded-md px-3.5 py-1.5 text-xs font-medium cursor-pointer transition-colors",
                  mode === tab ? "text-[#18181B]" : "text-[#57534E] hover:text-[#18181B]"
                )}
              >
                {mode === tab && (
                  <motion.div
                    layoutId="authModePill"
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-md bg-white shadow-[0_1px_2px_rgba(24,24,27,0.08)]"
                  />
                )}
                <span className="relative z-10">
                  {tab === "login" ? "Iniciar sesión" : "Registrarse"}
                </span>
              </button>
            ))}
          </div>
        </div>

        {mode === "login" ? (
          <form onSubmit={(e) => void handleLogin(e)} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#57534E]">Correo</label>
              <Input
                type="email"
                required
                autoComplete="email"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="nombre@negocio.mx"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#57534E]">Contraseña</label>
              <Input
                type="password"
                required
                autoComplete="current-password"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="••••••••"
              />
            </div>
            <Button type="submit" variant="primary" size="lg" className="w-full" disabled={busy}>
              {busy ? "Verificando..." : "Continuar"}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </form>
        ) : (
          <form onSubmit={(e) => void handleRegister(e)} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#57534E]">Tipo de cuenta</label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setRole("MERCHANT")}
                  className={cn(
                    "rounded-xl border p-3.5 text-left transition-all cursor-pointer",
                    role === "MERCHANT"
                      ? "border-[#18181B] bg-[#FAF9F7]"
                      : "border-[#E7E4DE] bg-white hover:border-[#D5D0C7]"
                  )}
                >
                  <Building2 className="h-4 w-4 text-[#18181B]" />
                  <p className="mt-2 text-xs font-semibold text-[#18181B]">Comerciante / PyME</p>
                  <p className="mt-0.5 text-[11px] text-[#57534E]">
                    Participa en lotes y obtén Vales QR.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setRole("SUPPLIER")}
                  className={cn(
                    "rounded-xl border p-3.5 text-left transition-all cursor-pointer",
                    role === "SUPPLIER"
                      ? "border-[#18181B] bg-[#FAF9F7]"
                      : "border-[#E7E4DE] bg-white hover:border-[#D5D0C7]"
                  )}
                >
                  <Store className="h-4 w-4 text-[#18181B]" />
                  <p className="mt-2 text-xs font-semibold text-[#18181B]">Proveedor mayorista</p>
                  <p className="mt-0.5 text-[11px] text-[#57534E]">
                    Publica escalones y entrega por QR.
                  </p>
                </button>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#57534E]">Tu nombre</label>
                <Input required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Mariana López" />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#57534E]">Nombre del negocio</label>
                <Input required value={businessName} onChange={(e) => setBusinessName(e.target.value)} placeholder="Cafetería Origen" />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#57534E]">Giro (opcional)</label>
                <Input value={businessSector} onChange={(e) => setBusinessSector(e.target.value)} placeholder="Cafetería, abarrotes, taller" />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#57534E]">Ciudad y zona</label>
                <Input required value={cityZone} onChange={(e) => setCityZone(e.target.value)} />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#57534E]">Correo</label>
                <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="contacto@negocio.mx" />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#57534E]">Contraseña</label>
                <Input type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Mínimo 8 caracteres" />
              </div>
            </div>

            <Button type="submit" variant="primary" size="lg" className="w-full" disabled={busy}>
              {busy ? "Creando cuenta..." : "Crear cuenta"}
            </Button>
          </form>
        )}
      </section>

      {/* Local-only Demo Directory (never rendered in prod builds; contains zero hardcoded passwords) */}
      {SHOW_DEV_DEMO_ACCOUNTS && (
        <aside className="lg:col-span-5 space-y-3">
          <div className="px-1">
            <div className="flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-[#15803D]" />
              <h2 className="text-sm font-semibold text-[#18181B]">Perfiles demo (solo entorno local)</h2>
            </div>
            <p className="mt-0.5 text-xs text-[#57534E]">
              Haz clic para autocompletar el correo. Las contraseñas se configuran por variable de entorno (`DEMO_USER_PASSWORD` / `ADMIN_PASSWORD`).
            </p>
          </div>

          <div className="space-y-2">
            {DEV_DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.email}
                type="button"
                disabled={busy}
                onClick={() => handleSelectDevAccount(acc.email)}
                className="w-full rounded-xl border border-[#E7E4DE] bg-white p-3.5 text-left hover:border-[#18181B] transition-colors cursor-pointer disabled:opacity-50"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#18181B]">{acc.name}</span>
                  <Badge variant={acc.badge}>{acc.role}</Badge>
                </div>
                <p className="font-numeric mt-1 text-[11px] text-[#57534E]">{acc.email}</p>
                <p className="mt-1 text-[11px] text-[#8C857B]">{acc.note}</p>
              </button>
            ))}
          </div>
        </aside>
      )}
    </motion.div>
  );
}
