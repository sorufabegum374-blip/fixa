import { createFileRoute, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { safeRedirect } from "@/lib/auth-client";
import { AuthLayout } from "@/components/auth-layout";
import { AuthForm } from "@/components/auth-form";

export const Route = createFileRoute("/login")({
  validateSearch: (s: Record<string, unknown>): { redirect?: string } => (typeof s["redirect"] === "string" ? { redirect: s["redirect"] } : {}),
  ssr: false,
  beforeLoad: async ({ search }) => {
    const { data } = await supabase.auth.getSession();
    if (data.session) throw redirect({ href: safeRedirect(search.redirect), replace: true });
  },
  head: () => ({
    meta: [
      { title: "Sign in — Nova AI" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "description", content: "Access your Nova AI workspace." },
      { property: "og:title", content: "Sign in — Nova AI" },
      { property: "og:description", content: "Access your Nova AI workspace." },
    ],
  }),
  component: function Page() {
    const { redirect: to } = Route.useSearch();
    return (
      <AuthLayout>
        <AuthForm mode="login" redirectTo={to} />
      </AuthLayout>
    );
  },
});
