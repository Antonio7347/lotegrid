import { useState } from "react";
import { motion } from "motion/react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { cn } from "@/lib/utils";

interface TemperatureControlProps {
  temperature: number;
  userVote: number | null;
  onVote: (direction: 1 | -1) => Promise<void> | void;
  size?: "sm" | "md";
}

export function TemperatureControl({
  temperature,
  userVote,
  onVote,
  size = "md",
}: TemperatureControlProps) {
  const [busy, setBusy] = useState(false);
  const [pulseKey, setPulseKey] = useState(0);

  const handleClick = async (e: React.MouseEvent, dir: 1 | -1) => {
    e.preventDefault();
    e.stopPropagation();
    if (busy) return;
    setBusy(true);
    setPulseKey((k) => k + 1);
    try {
      await onVote(dir);
    } finally {
      setBusy(false);
    }
  };

  const isHot = temperature >= 100;

  return (
    <div
      className="inline-flex items-center rounded-full border border-[#E7E4DE] bg-[#FAF9F7]"
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        disabled={busy}
        onClick={(e) => void handleClick(e, -1)}
        title="Enfriar oferta (-1°)"
        className={cn(
          "flex items-center justify-center rounded-l-full transition-colors cursor-pointer disabled:opacity-40",
          size === "sm" ? "h-7 w-7" : "h-8 w-8",
          userVote === -1
            ? "bg-[#EFF4FF] text-[#1D4ED8]"
            : "text-[#8C857B] hover:bg-[#ECE9E2] hover:text-[#18181B]"
        )}
      >
        <ChevronDown className="h-3.5 w-3.5" />
      </button>

      <motion.span
        key={`${pulseKey}-${temperature}`}
        initial={{ scale: 1 }}
        animate={{ scale: [1, 1.14, 1] }}
        transition={{ type: "spring", stiffness: 420, damping: 20 }}
        className={cn(
          "font-numeric px-1.5 text-center font-semibold",
          size === "sm" ? "text-xs min-w-[38px]" : "text-sm min-w-[44px]",
          isHot ? "text-[#C2410C]" : "text-[#18181B]"
        )}
      >
        {temperature}°
      </motion.span>

      <button
        type="button"
        disabled={busy}
        onClick={(e) => void handleClick(e, 1)}
        title="Subir temperatura (+1°)"
        className={cn(
          "flex items-center justify-center rounded-r-full transition-colors cursor-pointer disabled:opacity-40",
          size === "sm" ? "h-7 w-7" : "h-8 w-8",
          userVote === 1
            ? "bg-[#FFF3EC] text-[#C2410C]"
            : "text-[#8C857B] hover:bg-[#ECE9E2] hover:text-[#C2410C]"
        )}
      >
        <ChevronUp className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
