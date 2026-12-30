import { PageSkeleton } from "@/components/Skeleton";

export default function DaftarLoading() {
  return (
    <div className="min-h-screen bg-[var(--bg-subtle)] px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-lg">
        <PageSkeleton variant="settings" />
      </div>
    </div>
  );
}
