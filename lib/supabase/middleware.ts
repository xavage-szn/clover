import { createServerClient } from "@supabase/ssr";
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
  ];

  // Viewing a single opportunity (/listings/<id>) requires an account.
  const isOpportunityDetail = /^\/listings\/[^/]+\/?$/.test(path);

  if (!user && (isOpportunityDetail || protectedPaths.some((prefix) => path.startsWith(prefix)))) {
    const url = request.nextUrl.clone();
    url.pathname = "/signin";
    url.searchParams.set("next", path);
    return NextResponse.redirect(url);
  }

  // /admin is public: it shows the administrator sign-in. Pages under it need a session, and the
  // admin layout then checks that the account really is an admin.
  if (!user && path.startsWith("/admin/")) {
    const url = request.nextUrl.clone();
    url.pathname = "/admin";
    url.search = "";
    return NextResponse.redirect(url);
  }

  if (user && (path === "/signin" || path === "/signup")) {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    return NextResponse.redirect(url);
  }

  return response;
}
