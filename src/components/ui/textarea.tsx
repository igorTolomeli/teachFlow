import * as React from "react";
import { cn } from "cn";

import { inputBase } from "@/components/ui/input";

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(inputBase, "h-auto min-h-24 resize-y py-2.5 leading-6", className)}
      {...props}
    />
  );
}

export { Textarea };
