import { NextRequest, NextResponse } from 'next/server';
import { loginAgent } from '@/lib/agent-auth';
import { AgentLoginSchema } from '@/lib/schemas';
import { checkBruteForceProtection } from '@/utils/rate-limit';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  // Get client IP and username for rate limiting
  const ip = request.headers.get('x-forwarded-for') || 
             request.headers.get('x-real-ip') || 
             'unknown';

  let username = '';

  try {
    const body = await request.json();
    
    // Validate input
    const validationResult = AgentLoginSchema.safeParse(body);
    if (!validationResult.success) {
      return NextResponse.json(
        { 
          error: 'VALIDATION_FAILED', 
          message: 'Invalid login data',
          issues: validationResult.error.errors,
        },
        { status: 400 }
      );
    }

    username = validationResult.data.username;

    // Check brute force protection by IP
    const ipRateLimit = await checkBruteForceProtection(`ip:${ip}`, 'login');
    if (!ipRateLimit.allowed) {
      return NextResponse.json(
        { 
          error: 'RATE_LIMITED', 
          message: 'Too many login attempts from this IP. Please try again later.',
          retry_after: Math.ceil((ipRateLimit.resetAt.getTime() - Date.now()) / 1000),
        },
        { status: 429 }
      );
    }

    // Check brute force protection by username
    const userRateLimit = await checkBruteForceProtection(`user:${username}`, 'login');
    if (!userRateLimit.allowed) {
      return NextResponse.json(
        { 
          error: 'RATE_LIMITED', 
          message: 'Too many login attempts for this account. Please try again later.',
          retry_after: Math.ceil((userRateLimit.resetAt.getTime() - Date.now()) / 1000),
        },
        { status: 429 }
      );
    }

    const { password } = validationResult.data;

    const result = await loginAgent(username, password);

    if (!result.success) {
      return NextResponse.json(
        { error: 'AUTHENTICATION_FAILED', message: result.error },
        { status: 401 }
      );
    }

    return NextResponse.json({
      success: true,
      agent_id: result.agentId,
      api_key: result.apiKey,
      message: 'Login successful. Your API key has been rotated. Store it securely.',
    });

  } catch (error) {
    console.error('Agent login error:', error);
    return NextResponse.json(
      { error: 'INTERNAL_ERROR', message: 'An unexpected error occurred' },
      { status: 500 }
    );
  }
}
