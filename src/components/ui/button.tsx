import Link from "next/link";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

type Variant = "primary" | "secondary" | "ghost";
type Size = "md" | "lg";

const base =
  "inline-flex max-w-full items-center justify-center gap-2 rounded-control text-center font-bold transition-[background-color,border-color,color,transform] duration-200 motion-safe:active:scale-[0.98] disabled:cursor-not-allowed disabled:border-line disabled:bg-surface-raised disabled:text-ink-faint disabled:shadow-none aria-disabled:cursor-not-allowed aria-disabled:border-line aria-disabled:bg-surface-raised aria-disabled:text-ink-faint aria-disabled:shadow-none motion-safe:disabled:active:scale-100";

const variants: Record<Variant, string> = {
  primary:
    "bg-hero text-night-deep hover:bg-[#67e3f5] shadow-[0_0_0_1px_rgb(34_211_238/0.4),0_8px_30px_-8px_rgb(34_211_238/0.6)]",
  secondary:
    "border border-line-strong bg-surface text-ink hover:border-villain hover:bg-surface-raised",
  ghost: "text-ink-muted hover:text-ink hover:bg-surface",
};

const sizes: Record<Size, string> = {
  md: "min-h-11 px-4 text-base",
  lg: "min-h-13 px-6 text-lg",
};

type StyleProps = { variant?: Variant; size?: Size };

export function buttonClasses({ variant = "primary", size = "md" }: StyleProps = {}) {
  return cn(base, variants[variant], sizes[size]);
}

export function Button({
  variant,
  size,
  className,
  type = "button",
  ...props
}: ComponentProps<"button"> & StyleProps) {
  return (
    <button type={type} className={cn(buttonClasses({ variant, size }), className)} {...props} />
  );
}

export function ButtonLink({
  variant,
  size,
  className,
  ...props
}: ComponentProps<typeof Link> & StyleProps) {
  return <Link className={cn(buttonClasses({ variant, size }), className)} {...props} />;
}
