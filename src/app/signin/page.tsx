import { Suspense } from "react";
import SignIn from "@/components/app/SignIn";

export const metadata = { title: "Sign in · GigEarn" };

export default function SignInPage() {
  return (
    <Suspense fallback={<div className="flex-1" />}>
      <SignIn />
    </Suspense>
  );
}
