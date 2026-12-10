export function CouponCardSkeleton() {
  return (
    <div className="border border-border bg-card">
      <div className="aspect-[3/2] w-full animate-pulse bg-background-alt motion-reduce:animate-none" />
      <div className="space-y-2 px-3.5 pb-4 pt-3">
        <div className="h-3 w-1/2 animate-pulse bg-border/70 motion-reduce:animate-none" />
        <div className="h-4 w-4/5 animate-pulse bg-border/70 motion-reduce:animate-none" />
        <div className="h-3 w-2/3 animate-pulse bg-border/70 motion-reduce:animate-none" />
      </div>
    </div>
  );
}
