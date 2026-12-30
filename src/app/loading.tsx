import { PageSkeleton } from "@/components/Skeleton";

export default function AppLoading() {
  return (
    <div className="min-h-screen bg-[var(--bg-subtle)] px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <PageSkeleton variant="cards" />
      </div>
    </div>
  );
}
