import { Suspense } from "react";
import SampleSurvey from "./SampleSurvey";

export default function Page() {
  return (
    <Suspense fallback={null}>
      <SampleSurvey />
    </Suspense>
  );
}
