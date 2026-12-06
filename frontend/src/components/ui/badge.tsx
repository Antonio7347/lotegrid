import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap",
  {
    variants: {
      variant: {
        neutral: "bg-[#F3F1EC] text-[#57534E]",
        heat: "bg-[#FFF3EC] text-[#C2410C]",
        savings: "bg-[#EDF7F0] text-[#15803D]",
        escrow: "bg-[#EFF4FF] text-[#1D4ED8]",
        alert: "bg-[#FEF2F2] text-[#B91C1C]",
      },
    },
    defaultVariants: {
      variant: "neutral",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant, className }))} {...props} />;
}
