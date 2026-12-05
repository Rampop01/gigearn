import { Suspense } from "react";
import NewProject from "@/components/studio/NewProject";

export default function NewProjectPage() {
  return (
    <Suspense fallback={<div className="flex-1" />}>
      <NewProject />
    </Suspense>
  );
}
