import { SignJWT, base64url, jwtVerify } from 'jose';

export interface TokenPayload {
  sub: string;
  admin: number;
  jti: string;
}

const enc = (secret: string) => new TextEncoder().encode(secret);

export async function signToken(secret: string, payload: TokenPayload): Promise<string> {
  return new SignJWT({ admin: payload.admin })
    .setSubject(payload.sub)
    .setJti(payload.jti)
    .setIssuedAt()
    .setExpirationTime('7d')
    .setProtectedHeader({ alg: 'HS256' })
    .sign(enc(secret));
}

/** 过期与无效均返回 null（前端收到 401 后自行跳登录） */
export async function verifyToken(secret: string, token: string): Promise<TokenPayload | null> {
  try {
    const { payload } = await jwtVerify(token, enc(secret));
    if (typeof payload.sub !== 'string') return null;
    // 升级前签发的 JWT 没有 jti，沿用到过期，不向客户端或 Turnstile 发送凭证本身。
    const jti = payload.jti ?? base64url.encode(new Uint8Array(await crypto.subtle.digest('SHA-256', enc(token))));
    return { sub: payload.sub, admin: typeof payload.admin === 'number' ? payload.admin : 0, jti };
  } catch {
    return null;
  }
}
