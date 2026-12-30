import React from "react";

export function SkeletonBlock({
  className = "",
}: {
  className?: string;
}) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800 ${className}`}
    />
  );
}

export function PageSkeleton({
  variant = "cards",
}: {
  variant?: "cards" | "settings" | "table";
}) {
  return (
    <div
      role="status"
      aria-label="Memuat halaman"
      className="space-y-6"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <SkeletonBlock className="h-8 w-52" />
          <SkeletonBlock className="h-4 w-72 max-w-full" />
        </div>
        <SkeletonBlock className="h-11 w-44" />
      </div>

      {variant === "table" ? (
        <div className="kosly-surface p-5 space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[0, 1, 2, 3].map((item) => (
              <SkeletonBlock key={item} className="h-24" />
            ))}
          </div>
          <SkeletonBlock className="h-12 w-full" />
          <div className="space-y-3">
            {[0, 1, 2, 3, 4].map((item) => (
              <SkeletonBlock key={item} className="h-16 w-full" />
            ))}
          </div>
        </div>
      ) : variant === "settings" ? (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="kosly-surface p-6 space-y-4 lg:col-span-7">
            <SkeletonBlock className="h-7 w-48" />
            <SkeletonBlock className="h-4 w-full" />
            <SkeletonBlock className="h-11 w-full" />
            <SkeletonBlock className="h-11 w-full" />
            <SkeletonBlock className="h-11 w-2/3" />
          </div>
          <div className="kosly-surface p-6 space-y-4 lg:col-span-5">
            <SkeletonBlock className="h-7 w-40" />
            <SkeletonBlock className="h-24 w-full" />
            <SkeletonBlock className="h-11 w-full" />
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <SkeletonBlock className="h-28 w-full" />
          <div className="grid gap-4 md:grid-cols-3">
            {[0, 1, 2].map((item) => (
              <SkeletonBlock key={item} className="h-36" />
            ))}
          </div>
          <SkeletonBlock className="h-52 w-full" />
        </div>
      )}
    </div>
  );
}
