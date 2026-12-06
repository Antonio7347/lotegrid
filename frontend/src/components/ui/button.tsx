import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#18181B]/20 disabled:pointer-events-none disabled:opacity-45 cursor-pointer select-none active:scale-[0.985]",
  {
    variants: {
      variant: {
        primary: "bg-[#18181B] text-white hover:bg-[#27272A]",
        heat: "bg-[#C2410C] text-white hover:bg-[#9A3412]",
        savings: "bg-[#15803D] text-white hover:bg-[#166534]",
        escrow: "bg-[#1D4ED8] text-white hover:bg-[#1E40AF]",
        danger: "bg-[#B91C1C] text-white hover:bg-[#991B1B]",
        secondary:
          "bg-[#F3F1EC] text-[#18181B] border border-[#E7E4DE] hover:bg-[#ECE9E2]",
        outline:
          "bg-white text-[#18181B] border border-[#E7E4DE] hover:bg-[#FAF9F7] hover:border-[#D5D0C7]",
        ghost: "bg-transparent text-[#57534E] hover:text-[#18181B] hover:bg-[#F3F1EC]",
      },
      size: {
        sm: "h-8 px-3 text-xs",
        md: "h-9 px-4 text-sm",
        lg: "h-11 px-5 text-sm font-medium",
        icon: "h-8 w-8 p-0",
      },
    },
    defaultVariants: {
      variant: "secondary",
      size: "md",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => (
    <button ref={ref} className={cn(buttonVariants({ variant, size, className }))} {...props} />
  )
);
Button.displayName = "Button";
