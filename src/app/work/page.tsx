import { Suspense } from "react";
import WorkHome from "@/components/work/WorkHome";

export default function WorkPage() {
  return (
    <Suspense fallback={<div className="flex-1" />}>
      <WorkHome />
    </Suspense>
  );
}
