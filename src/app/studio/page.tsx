import { Suspense } from "react";
import StudioHome from "@/components/studio/StudioHome";

export default function StudioPage() {
  return (
    <Suspense fallback={<div className="flex-1" />}>
      <StudioHome />
    </Suspense>
  );
}
