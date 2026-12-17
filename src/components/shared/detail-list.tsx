import { cn } from "cn";

export function DetailList({ className, ...props }: React.ComponentProps<"dl">) {
  return <dl className={cn("divide-y divide-border", className)} {...props} />;
}

export function DetailRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <dt className="text-caption text-muted-foreground">{label}</dt>
      <dd className="min-w-0 font-bold break-words sm:text-right">{children}</dd>
    </div>
  );
}
