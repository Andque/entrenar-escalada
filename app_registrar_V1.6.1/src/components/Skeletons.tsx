
export function ActivityCardSkeleton() {
  return (
    <div className="flex flex-col bg-surface-container-lowest rounded-3xl overflow-hidden border border-white/5 shadow-lg motion-safe:animate-pulse">
      {/* Image skeleton */}
      <div className="aspect-video w-full bg-surface-container-high relative overflow-hidden" />
      
      {/* Content */}
      <div className="p-5 flex flex-col flex-grow space-y-3">
        <div className="flex justify-between items-start gap-4">
          <div className="h-5 bg-surface-container-high rounded-md w-3/5" />
          <div className="h-3 bg-surface-container-high rounded-md w-16 shrink-0" />
        </div>

        <div className="h-4 bg-surface-container-high rounded-md w-4/5" />

        <div className="flex gap-2 pt-1">
          <div className="h-5 bg-surface-container-high rounded-full w-14" />
          <div className="h-5 bg-surface-container-high rounded-full w-16" />
        </div>

        <div className="mt-auto pt-4 border-t border-outline-variant/10 flex items-center justify-between">
          <div className="flex gap-2">
            <div className="h-6 bg-surface-container-high rounded-lg w-16" />
            <div className="h-6 bg-surface-container-high rounded-lg w-16" />
          </div>
          <div className="w-8 h-8 rounded-full bg-surface-container" />
        </div>
      </div>
    </div>
  );
}

export function ActivityListSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
      {Array.from({ length: count }, (_, i) => (
        <ActivityCardSkeleton key={i} />
      ))}
    </div>
  );
}

export function ActivityDetailSkeleton() {
  return (
    <div className="max-w-4xl mx-auto space-y-6 motion-safe:animate-pulse pb-16">
      {/* Title & header */}
      <div className="flex justify-between items-start gap-4">
        <div className="space-y-2 flex-grow">
          <div className="h-8 bg-surface-container-high rounded-lg w-2/3" />
          <div className="h-4 bg-surface-container-high rounded w-1/3" />
        </div>
        <div className="flex gap-2">
          <div className="w-10 h-10 rounded-full bg-surface-container-high" />
          <div className="w-10 h-10 rounded-full bg-surface-container-high" />
        </div>
      </div>

      {/* Hero map / image container */}
      <div className="aspect-[16/9] w-full bg-surface-container-high rounded-3xl overflow-hidden border border-white/5 shadow-md" />

      {/* Metrics Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="bg-surface-container-lowest border border-white/5 rounded-2xl p-4 space-y-2">
            <div className="h-3 bg-surface-container-high rounded w-16" />
            <div className="h-6 bg-surface-container-high rounded w-20" />
          </div>
        ))}
      </div>

      {/* Elevation chart placeholder */}
      <div className="h-56 bg-surface-container-lowest border border-white/5 rounded-3xl p-4" />
    </div>
  );
}
