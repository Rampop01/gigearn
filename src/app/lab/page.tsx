import { Suspense } from "react";
import FiberLab from "@/components/lab/FiberLab";

export default function LabPage() {
  return (
    <Suspense fallback={null}>
      <FiberLab />
    </Suspense>
  );
}
