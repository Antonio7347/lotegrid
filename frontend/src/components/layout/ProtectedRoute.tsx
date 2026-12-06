import React from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import type { UserRole } from "@/types/domain";

interface ProtectedRouteProps {
  allowedRoles?: UserRole[];
  children: React.ReactNode;
}

export function ProtectedRoute({ allowedRoles, children }: ProtectedRouteProps) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-[55vh] items-center justify-center">
        <div className="flex items-center gap-2.5 text-sm text-[#57534E]">
          <span className="h-2 w-2 animate-pulse rounded-full bg-[#18181B]" />
          <span>Cargando tu sesión...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/auth" state={{ from: location.pathname }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return (
      <div className="mx-auto max-w-md py-16">
        <div className="rounded-2xl border border-[#E7E4DE] bg-white p-6 space-y-3">
          <h2 className="text-base font-semibold text-[#18181B]">
            Esta sección no está disponible para tu cuenta
          </h2>
          <p className="text-sm text-[#57534E] leading-relaxed">
            Iniciaste sesión como <strong>{user.businessName}</strong> ({user.role}). Para abrir esta
            vista necesitas permisos de {allowedRoles.join(" o ")}.
          </p>
          <div className="pt-2 flex gap-2">
            <Link to="/">
              <Button variant="primary" size="sm">Volver a explorar</Button>
            </Link>
            <Link to="/auth">
              <Button variant="outline" size="sm">Cambiar cuenta</Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
