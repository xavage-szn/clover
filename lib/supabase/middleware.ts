import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { getEnv } from "@/lib/env";
import type { Database } from "@/lib/types";

export async function updateSession(request: NextRequest) {
  // Server components read the path from this header, for example to give /admin its own frame.
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-pathname", request.nextUrl.pathname);
  let response = NextResponse.next({ request: { headers: requestHeaders } });

  const supabase = createServerClient<Database>(
    getEnv("NEXT_PUBLIC_SUPABASE_URL"),
    getEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY"),
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          requestHeaders.set("cookie", request.headers.get("cookie") ?? "");
          response = NextResponse.next({ request: { headers: requestHeaders } });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const path = request.nextUrl.pathname;

  /** Redirects while keeping any session cookies the refresh above just set. */
  const redirectTo = (pathname: string, search?: Record<string, string>) => {
    const url = request.nextUrl.clone();
    url.pathname = pathname;
    url.search = "";
    Object.entries(search ?? {}).forEach(([key, value]) => url.searchParams.set(key, value));
    const redirect = NextResponse.redirect(url);
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    return redirect;
  };

  const isAdminPath = path === "/admin" || path.startsWith("/admin/");
  const isApi = path.startsWith("/api/");

  // The admin console and the investor/business site are two separate places. An admin account
  // only ever sees /admin, and every other account is kept out of it.
  if (user && !isApi) {
    const { data: profile } = await (supabase as unknown as SupabaseClient)
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();
    const isAdmin = (profile as { role?: string } | null)?.role === "admin";

    if (isAdmin && !isAdminPath) return redirectTo("/admin");
    if (!isAdmin && isAdminPath) return redirectTo("/");
  }

  const protectedPaths = [
    "/dashboard",
    "/wallet",
    "/more",
    "/notifications",
    "/investments",
    "/offers",
    "/portfolio",
    "/my-listings",
    "/disbursements",
    "/listings/new",
    "/disputes",
    "/messages",
    "/onboarding",
    "/loans",
    "/contracts",
    "/trade",
    "/companies",
  ];

  // Viewing a single opportunity (/listings/<id>) requires an account.
  const isOpportunityDetail = /^\/listings\/[^/]+\/?$/.test(path);

  if (!user && (isOpportunityDetail || protectedPaths.some((prefix) => path.startsWith(prefix)))) {
    return redirectTo("/signin", { next: path });
  }

  // /admin is public: it shows the administrator sign-in. Pages under it need an admin session.
  if (!user && path.startsWith("/admin/")) return redirectTo("/admin");

  if (user && (path === "/signin" || path === "/signup")) return redirectTo("/");

  return response;
}
