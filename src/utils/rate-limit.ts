import { prisma } from '@/lib/db';

interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: Date;
}

export async function checkRateLimit(
  key: string,
  maxRequests: number,
  windowSeconds: number
): Promise<RateLimitResult> {
  const now = new Date();
  const windowStart = new Date(now.getTime() - windowSeconds * 1000);
  const expiresAt = new Date(now.getTime() + windowSeconds * 1000);

  // Clean up old entries and get current count
  await prisma.rateLimitEntry.deleteMany({
    where: {
      key,
      windowStart: {
        lt: windowStart,
      },
    },
  });

  const entry = await prisma.rateLimitEntry.findUnique({
    where: { key },
  });

  if (!entry) {
    await prisma.rateLimitEntry.create({
      data: {
        key,
        count: 1,
        windowStart: now,
        expiresAt,
      },
    });
    return {
      allowed: true,
      remaining: maxRequests - 1,
      resetAt: expiresAt,
    };
  }

  if (entry.count >= maxRequests) {
    return {
      allowed: false,
      remaining: 0,
      resetAt: entry.expiresAt,
    };
  }

  await prisma.rateLimitEntry.update({
    where: { key },
    data: {
      count: { increment: 1 },
    },
  });

  return {
    allowed: true,
    remaining: maxRequests - entry.count - 1,
    resetAt: entry.expiresAt,
  };
}

export async function checkBruteForceProtection(
  identifier: string,
  type: 'login' | 'register' = 'login'
): Promise<RateLimitResult> {
  const maxAttempts = type === 'login' ? 5 : 3;
  const windowSeconds = 900; // 15 minutes
  const key = `${type}:${identifier}`;
  
  return checkRateLimit(key, maxAttempts, windowSeconds);
}
