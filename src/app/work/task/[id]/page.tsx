import { Suspense } from "react";
import TaskFlow from "@/components/work/TaskFlow";

export default function TaskPage() {
  return (
    <Suspense fallback={<div className="flex-1" />}>
      <TaskFlow />
    </Suspense>
  );
}
