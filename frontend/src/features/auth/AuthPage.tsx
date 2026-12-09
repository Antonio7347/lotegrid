import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { motion } from "motion/react";
import {
  ArrowRight,
  Building2,
  QrCode,
  ShieldCheck,
  Store,
  TrendingDown,
  Users,
} from "lucide-react";
import { authApi } from "@/api/endpoints";
import { useAuth } from "@/context/AuthContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { cn, getApiErrorMessage } from "@/lib/utils";

const BUILD_DEMO_FLAG =
  import.meta.env.DEV || import.meta.env.VITE_ENABLE_DEMO_ACCOUNTS === "true";

interface QuickAccount {
  role: string;
  badge: "savings" | "heat" | "alert";
  name: string;
  email: string;
  note: string;
}

function buildQuickAccounts(adminEmail: string): QuickAccount[] {
  return [
    {
      role: "Comerciante",
      badge: "savings",
      name: "Cafetería Brasa & Grano",
      email: "cafe@lotegrid.mx",
      note: "Vale QR activo, saldo MXN y reservas en 3 lotes",
    },
    {
      role: "Comerciante",
      badge: "savings",
      name: "Abarrotes La Esquina",
      email: "tiendita@lotegrid.mx",
      note: "Incluye una disputa abierta para probar arbitraje",
    },
    {
      role: "Proveedor",
      badge: "heat",
      name: "BioPack Industrial MX",
      email: "empaques@lotegrid.mx",
      note: "Publica lotes escalonados y valida Vales QR",
    },
    {
      role: "Proveedor",
      badge: "heat",
      name: "Beneficio Sierra Alta",
      email: "cafetal@lotegrid.mx",
      note: "Proveedor verificado de café y abarrotes",
    },
    {
      role: "Administrador",
      badge: "alert",
      name: "Operaciones LoteGrid",
      email: adminEmail,
      note: "Auditoría suma cero, gestión de usuarios y disputas",
    },
  ];
}

const VALUE_HIGHLIGHTS = [
  {
    icon: TrendingDown,
    title: "Precios escalonados en vivo",
    desc: "Cuando más comercios se suman al lote, el precio baja automáticamente para todos y la diferencia se reembolsa al cierre.",
  },
  {
    icon: ShieldCheck,
    title: "Dinero protegido en Escrow MXN",
    desc: "Tu saldo queda resguardado en garantía mediante libro contable de partida doble inmutable hasta confirmar entrega.",
  },
  {
    icon: QrCode,
    title: "Vales QR firmados y reparto justo",
    desc: "Al cerrar el lote recibes tu pase QR con firma HMAC-SHA256 y cálculo proporcional de flete por peso y volumen.",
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
  const [showDemoAccounts, setShowDemoAccounts] = useState<boolean>(BUILD_DEMO_FLAG);
  const [demoAdminEmail, setDemoAdminEmail] = useState<string>("admin@vaoint.duckdns.org");

  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");

  const [role, setRole] = useState<"MERCHANT" | "SUPPLIER">("MERCHANT");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [businessSector, setBusinessSector] = useState("");
  const [cityZone, setCityZone] = useState("CDMX · Roma Norte");

  useEffect(() => {
    let mounted = true;
    void authApi
      .publicConfig()
      .then((cfg) => {
        if (!mounted) return;
        setShowDemoAccounts(cfg.demoEnabled || BUILD_DEMO_FLAG);
        if (cfg.demoAdminEmail) {
          setDemoAdminEmail(cfg.demoAdminEmail);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const quickAccounts = buildQuickAccounts(demoAdminEmail);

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
      push("success", `Hola, ${profile.businessName}`, "Sesión iniciada correctamente.");
      redirectAfterAuth(profile.role);
    } catch (err) {
      push("error", "No pudimos iniciar sesión", getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSelectQuickAccount = (selectedEmail: string) => {
    setMode("login");
    setLoginEmail(selectedEmail);
    push("info", "Correo cargado", "Ingresa la contraseña del perfil para continuar.");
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
      className="mx-auto max-w-5xl py-4 grid gap-8 lg:grid-cols-12 items-start"
    >
      {/* Form Card */}
      <section className="rounded-2xl border border-[#E7E4DE] bg-white p-6 sm:p-7 space-y-6 lg:col-span-7">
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
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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

      {/* Right Column: Quick Profiles Directory OR Value Proposition Showcase */}
      {showDemoAccounts ? (
        <aside className="lg:col-span-5 space-y-3">
          <div className="px-1">
            <div className="flex items-center gap-1.5">
              <Users className="h-4 w-4 text-[#15803D]" />
              <h2 className="text-sm font-semibold text-[#18181B]">Cuentas de acceso rápido</h2>
            </div>
            <p className="mt-0.5 text-xs text-[#57534E]">
              Selecciona cualquier rol para autocompletar el correo e iniciar sesión con su contraseña.
            </p>
          </div>

          <div className="space-y-2">
            {quickAccounts.map((acc) => (
              <button
                key={acc.email}
                type="button"
                disabled={busy}
                onClick={() => handleSelectQuickAccount(acc.email)}
                className={cn(
                  "w-full rounded-xl border bg-white p-3.5 text-left transition-colors cursor-pointer disabled:opacity-50",
                  loginEmail === acc.email
                    ? "border-[#18181B] shadow-[0_4px_14px_rgba(24,24,27,0.06)]"
                    : "border-[#E7E4DE] hover:border-[#18181B]"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#18181B] truncate">{acc.name}</span>
                  <Badge variant={acc.badge}>{acc.role}</Badge>
                </div>
                <p className="font-numeric mt-1 text-[11px] text-[#57534E] truncate">{acc.email}</p>
                <p className="mt-1 text-[11px] text-[#8C857B]">{acc.note}</p>
              </button>
            ))}
          </div>
        </aside>
      ) : (
        <aside className="lg:col-span-5 space-y-3">
          <div className="px-1">
            <h2 className="text-sm font-semibold text-[#18181B]">Así funciona LoteGrid</h2>
            <p className="mt-0.5 text-xs text-[#57534E]">
              Compras colectivas B2B diseñadas para pequeños y medianos negocios.
            </p>
          </div>
          <div className="space-y-2.5">
            {VALUE_HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-xl border border-[#E7E4DE] bg-white p-4 flex items-start gap-3"
                >
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#FAF9F7] border border-[#E7E4DE] text-[#18181B]">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="space-y-0.5">
                    <h3 className="text-xs font-semibold text-[#18181B]">{item.title}</h3>
                    <p className="text-[11px] text-[#57534E] leading-relaxed">{item.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </aside>
      )}
    </motion.div>
  );
}
