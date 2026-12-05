import { Suspense } from "react";
import StudyManage from "@/components/studio/StudyManage";

export default function StudyPage() {
  return (
    <Suspense fallback={<div className="flex-1" />}>
      <StudyManage />
    </Suspense>
  );
}
