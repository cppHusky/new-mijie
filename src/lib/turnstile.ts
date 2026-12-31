import type { Context } from 'hono';
import type { Env, Variables } from '../env';

type C = Context<{ Bindings: Env; Variables: Variables }>;

export function verificationUnavailable(c: C) {
  return c.json({ error: '验证服务暂不可用，请稍后重试' }, 503);
}

/** 两个密钥都未配置时允许本地开发；配置不完整或 Siteverify 故障时拒绝本次操作。 */
export async function verifyTurnstile(
  c: C,
  token: unknown,
  action: string,
  cData?: string
): Promise<Response | null> {
  const { TURNSTILE_SECRET: secret, TURNSTILE_KEY: key } = c.env;
  if (!secret && !key) return null;
  const invalid = () => c.json({ error: '验证失败或已过期，请重新验证' }, 403);
  if (!secret || !key) return verificationUnavailable(c);
  if (typeof token !== 'string' || !token || token.length > 2048) return invalid();

  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: new URLSearchParams({ secret, response: token }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return verificationUnavailable(c);
    const result = await res.json<{
      success: boolean;
      hostname: string;
      action: string;
      cdata?: string;
    }>();
    if (
      result.success !== true ||
      result.hostname !== new URL(c.req.url).hostname ||
      result.action !== action ||
      (cData !== undefined && result.cdata !== cData)
    ) return invalid();
    return null;
  } catch {
    return verificationUnavailable(c);
  }
}
