import { GenericPageSkeleton, GroupsSkeleton } from "@/components/dashboard/Skeleton";

export default function Loading() {
  return (
    <>
      <GenericPageSkeleton label="Loading groups" />
      <div className="mt-4">
        <GroupsSkeleton />
      </div>
    </>
  );
}
