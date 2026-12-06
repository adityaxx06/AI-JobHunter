import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "@/components/auth/LoginForm";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  // The form reads ?next= and ?notice= (useSearchParams needs a Suspense boundary).
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
