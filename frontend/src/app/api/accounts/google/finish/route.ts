import { NextResponse, type NextRequest } from "next/server";

const storeApi = process.env.STORE_API_URL ?? "http://127.0.0.1:51994";

/**
 * Google returns the browser to /api/accounts/google/finish, which the API
 * answers with a bare status. This handler (it takes precedence over the /api
 * rewrite) asks the API for that status, keeps its session cookies, and sends
 * the customer to a page that explains the result.
 */
export async function GET(request: NextRequest) {
  let status = 0;
  let requiresProfile = false;
  let cookies: string[] = [];
  try {
    const upstream = await fetch(`${storeApi}/api/accounts/google/finish`, {
      headers: { cookie: request.headers.get("cookie") ?? "", accept: "application/json" },
      cache: "no-store",
      redirect: "manual",
    });
    status = upstream.status;
    cookies = upstream.headers.getSetCookie();
    if (status === 200) requiresProfile = Boolean(((await upstream.json()) as { requiresProfile?: boolean }).requiresProfile);
  } catch {
    status = 0;
  }

  const target = status === 204 ? "/giris?google=ok"
    : requiresProfile ? "/giris/google"
    : status === 409 ? "/giris?google=conflict"
    : "/giris?google=failed";

  // A relative Location keeps the browser on the host it used, so its cookies still apply.
  const response = new NextResponse(null, { status: 303, headers: { location: target, "cache-control": "no-store" } });
  for (const cookie of cookies) response.headers.append("set-cookie", cookie);
  return response;
}
