import { cn } from "@/lib/utils";

export function Progress({
  value,
  indeterminate = false,
  className,
}: {
  /** 0-100 */
  value?: number;
  indeterminate?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("h-1.5 w-full overflow-hidden rounded-full bg-muted", className)}>
      {indeterminate ? (
        <div className="animate-progress-indeterminate h-full w-1/3 rounded-full bg-primary" />
      ) : (
        <div
          className="h-full rounded-full bg-primary transition-[width] duration-500 ease-out"
          style={{ width: `${Math.min(100, Math.max(0, value ?? 0))}%` }}
        />
      )}
    </div>
  );
}
