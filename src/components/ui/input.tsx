import * as React from "react";
import { cn } from "cn";

const inputBase =
  "h-11 w-full min-w-0 rounded-lg border border-input bg-card px-3.5 text-base font-medium text-foreground transition-[border-color,box-shadow] outline-none placeholder:font-normal placeholder:text-muted-foreground/80 hover:border-foreground/30 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/20 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-60 aria-invalid:border-danger aria-invalid:ring-3 aria-invalid:ring-danger/15 sm:text-[0.9375rem]";

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return <input type={type} data-slot="input" className={cn(inputBase, className)} {...props} />;
}

export { Input, inputBase };
