import { useEffect, useState } from "react";
import { Clock } from "lucide-react";
import { cn, formatCountdown } from "@/lib/utils";

interface CountdownClockProps {
  deadlineAt: string;
  compact?: boolean;
  className?: string;
}

export function CountdownClock({ deadlineAt, compact = false, className }: CountdownClockProps) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const { label, urgent, expired } = formatCountdown(deadlineAt, now);

  return (
    <span
      className={cn(
        "font-numeric inline-flex items-center gap-1.5 text-xs",
        expired
          ? "text-[#8C857B]"
          : urgent
          ? "text-[#B91C1C] font-medium"
          : "text-[#57534E]",
        className
      )}
    >
      <Clock className="h-3.5 w-3.5 shrink-0 opacity-75" />
      {!compact && <span className="font-sans text-[#8C857B]">Cierra en</span>}
      <span>{label}</span>
    </span>
  );
}
