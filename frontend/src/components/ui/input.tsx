import * as React from "react";
import { cn } from "@/lib/utils";

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        "flex h-10 w-full rounded-lg border border-[#E7E4DE] bg-white px-3 py-2 text-sm text-[#18181B] placeholder:text-[#8C857B] focus:border-[#18181B] focus:outline-none disabled:cursor-not-allowed disabled:bg-[#F3F1EC] disabled:opacity-60 transition-colors",
        className
      )}
      {...props}
    />
  )
);
Input.displayName = "Input";

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(
      "flex min-h-[92px] w-full rounded-lg border border-[#E7E4DE] bg-white px-3 py-2.5 text-sm text-[#18181B] placeholder:text-[#8C857B] focus:border-[#18181B] focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 transition-colors",
      className
    )}
    {...props}
  />
));
Textarea.displayName = "Textarea";

export const Select = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(({ className, ...props }, ref) => (
  <select
    ref={ref}
    className={cn(
      "flex h-10 w-full rounded-lg border border-[#E7E4DE] bg-white px-3 py-2 text-sm text-[#18181B] focus:border-[#18181B] focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 transition-colors",
      className
    )}
    {...props}
  />
));
Select.displayName = "Select";
