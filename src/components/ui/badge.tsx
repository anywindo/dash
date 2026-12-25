import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors",
  {
    variants: {
      variant: {
        default: "border-transparent bg-primary text-primary-foreground",
        secondary: "border-border bg-secondary text-muted-foreground",
        destructive:
          "border-[hsl(var(--err-border))] bg-[hsl(var(--err-bg))] text-[hsl(var(--err-fg))]",
        outline: "border-border text-foreground",
        success:
          "border-[hsl(var(--ok-border))] bg-[hsl(var(--ok-bg))] text-[hsl(var(--ok-fg))]",
        warning:
          "border-[hsl(var(--warn-border))] bg-[hsl(var(--warn-bg))] text-[hsl(var(--warn-fg))]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
