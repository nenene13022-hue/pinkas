export function PageSkeleton() {
  return (
    <div className="animate-pulse space-y-4" aria-hidden>
      <div className="h-4 w-28 rounded-full bg-muted" />
      <div className="h-9 w-52 rounded-2xl bg-muted" />
      <div className="h-36 rounded-3xl bg-muted" />
      <div className="h-28 rounded-3xl bg-muted" />
      <div className="h-28 rounded-3xl bg-muted" />
    </div>
  );
}
