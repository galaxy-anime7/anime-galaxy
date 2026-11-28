import { createRemoteJWKSet, jwtVerify } from "jose";

export interface Env {
  DB: D1Database;
  CLOUDFLARE_ACCOUNT_ID: string;
  CLOUDFLARE_API_TOKEN: string;
  STREAM_WEBHOOK_SECRET: string;
  ACCESS_TEAM_DOMAIN: string;
  ACCESS_AUD: string;
  ADMIN_EMAIL: string;
}

const unauthorized = () =>
  new Response(JSON.stringify({ error: "غير مصرح بالدخول" }), {
    status: 401,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });

export async function requireAdmin(request: Request, env: Env): Promise<Response | null> {
  const token = request.headers.get("Cf-Access-Jwt-Assertion");
  if (!token || !env.ACCESS_TEAM_DOMAIN || !env.ACCESS_AUD || !env.ADMIN_EMAIL) {
    return unauthorized();
  }

  try {
    const teamDomain = env.ACCESS_TEAM_DOMAIN.replace(/^https?:\/\//, "").replace(/\/$/, "");
    const issuer = `https://${teamDomain}`;
    const jwks = createRemoteJWKSet(new URL(`${issuer}/cdn-cgi/access/certs`));
    const { payload } = await jwtVerify(token, jwks, {
      issuer,
      audience: env.ACCESS_AUD,
    });

    const email = typeof payload.email === "string" ? payload.email.toLowerCase() : "";
    if (!email || email !== env.ADMIN_EMAIL.toLowerCase()) return unauthorized();
    return null;
  } catch {
    return unauthorized();
  }
}

export function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}
