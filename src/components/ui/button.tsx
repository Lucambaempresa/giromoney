import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium ring-offset-background transition-all duration-200 ease-brand hover:-translate-y-px active:translate-y-0 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary-hover active:bg-primary-active",
        destructive: "bg-destructive text-destructive-foreground hover:bg-destructive/90",
        outline: "border border-border bg-background text-foreground hover:border-primary/40 hover:bg-muted/50",
        secondary: "border border-border bg-background text-foreground hover:border-primary/40 hover:bg-muted/50",
        ghost: "text-foreground hover:bg-muted",
        link: "text-primary-ink underline-offset-4 hover:underline",
      },
      size: {
        default: "h-11 px-6",
        sm: "h-10 px-5",
        lg: "h-12 px-8",
        icon: "h-11 w-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  loading?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, loading = false, disabled, children, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    const isDisabled = disabled || loading;
    let content = children;

    if (loading && asChild) {
      if (!React.isValidElement<{ children?: React.ReactNode }>(children)) {
        throw new Error("A loading button with asChild requires one React element child.");
      }

      content = React.cloneElement(children, {
        children: (
          <span className="inline-flex items-center justify-center gap-2">
            <Loader2 className="animate-spin" aria-hidden="true" />
            <span>{children.props.children}</span>
          </span>
        ),
      });
    } else if (loading) {
      content = (
        <>
          <Loader2 className="animate-spin" aria-hidden="true" />
          {children}
        </>
      );
    }

    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }), asChild && isDisabled && "pointer-events-none")}
        ref={ref}
        {...props}
        disabled={asChild ? undefined : isDisabled}
        aria-disabled={asChild && isDisabled ? true : undefined}
        aria-busy={loading || props["aria-busy"]}
      >
        {content}
      </Comp>
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
