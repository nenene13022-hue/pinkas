import type { LucideIcon } from "lucide-react";

export function EmptyState({
  icon: Icon,
  title,
  body,
  action,
}: {
  icon: LucideIcon;
  title: string;
  body: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="animate-rise flex flex-col items-center rounded-3xl border bg-card px-6 py-12 text-center shadow-soft">
      <div className="grid size-16 place-items-center rounded-2xl bg-accent text-primary">
        <Icon className="size-7" aria-hidden />
      </div>
      <h2 className="mt-5 text-xl font-bold tracking-tight">{title}</h2>
      <p className="mt-2 max-w-sm text-pretty text-muted-foreground">{body}</p>
      {action ? <div className="mt-6">{action}</div> : null}
    </div>
  );
}
