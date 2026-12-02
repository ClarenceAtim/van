import { Suspense } from "react";
import { LoginForms } from "@/components/auth/login-forms";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({ title: "Sign in", description: "Sign in to your Heaven Reptiles account.", path: "/login", noIndex: true });

export default function LoginPage() {
  return (
    <div className="mx-auto max-w-md px-4 py-14">
      <h1 className="mb-2 text-4xl font-semibold">Sign in</h1>
      <p className="mb-8 text-muted-foreground">Track orders, save addresses and keep a wishlist.</p>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading sign-in…</p>}>
        <LoginForms />
      </Suspense>
    </div>
  );
}
