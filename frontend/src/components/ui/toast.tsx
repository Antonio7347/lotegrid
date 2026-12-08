import React, { createContext, useCallback, useContext, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { AlertCircle, CheckCircle2, Flame, Info, X } from "lucide-react";

type ToastTone = "success" | "error" | "heat" | "info";

interface ToastMessage {
  id: string;
  tone: ToastTone;
  title: string;
  description?: string;
}

interface ToastContextValue {
  push: (tone: ToastTone, title: string, description?: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastMessage[]>([]);

  const dismiss = useCallback((id: string) => {
    setItems((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const push = useCallback((tone: ToastTone, title: string, description?: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setItems((prev) => [...prev.slice(-3), { id, tone, title, description }]);
    window.setTimeout(() => {
      setItems((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const iconFor = (tone: ToastTone) => {
    switch (tone) {
      case "success":
        return <CheckCircle2 className="h-4 w-4 text-[#15803D] shrink-0" />;
      case "error":
        return <AlertCircle className="h-4 w-4 text-[#B91C1C] shrink-0" />;
      case "heat":
        return <Flame className="h-4 w-4 text-[#C2410C] shrink-0" />;
      default:
        return <Info className="h-4 w-4 text-[#1D4ED8] shrink-0" />;
    }
  };

  return (
    <ToastContext.Provider value={{ push }}>
      {children}
      <div className="pointer-events-none fixed bottom-5 right-5 z-50 flex w-[calc(100vw-2.5rem)] max-w-sm flex-col gap-2">
        <AnimatePresence>
          {items.map((item) => (
            <motion.div
              key={item.id}
              initial={{ opacity: 0, y: 14, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.97 }}
              transition={{ type: "spring", stiffness: 360, damping: 28 }}
              className="pointer-events-auto flex items-start gap-3 rounded-xl border border-[#E7E4DE] bg-white px-4 py-3.5 shadow-[0_8px_24px_rgba(24,24,27,0.08)]"
            >
              <div className="mt-0.5">{iconFor(item.tone)}</div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-[#18181B]">{item.title}</p>
                {item.description && (
                  <p className="mt-0.5 text-xs text-[#57534E] leading-relaxed">{item.description}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                className="text-[#8C857B] hover:text-[#18181B] cursor-pointer"
                aria-label="Cerrar aviso"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast debe usarse dentro de ToastProvider");
  return ctx;
}
