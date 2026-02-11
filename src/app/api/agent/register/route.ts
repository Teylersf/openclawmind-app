import { NextRequest, NextResponse } from 'next/server';
import { registerAgent } from '@/lib/agent-auth';
import { AgentRegistrationSchema } from '@/lib/schemas';
import { checkBruteForceProtection } from '@/utils/rate-limit';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  // Get client IP for rate limiting
  const ip = request.headers.get('x-forwarded-for') || 
             request.headers.get('x-real-ip') || 
             'unknown';

  // Check brute force protection
  const rateLimit = await checkBruteForceProtection(`ip:${ip}`, 'register');
  
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { 
        error: 'RATE_LIMITED', 
        message: 'Too many registration attempts. Please try again later.',
        retry_after: Math.ceil((rateLimit.resetAt.getTime() - Date.now()) / 1000),
      },
      { status: 429 }
    );
  }

  try {
    const body = await request.json();
    
    // Validate input
    const validationResult = AgentRegistrationSchema.safeParse(body);
    if (!validationResult.success) {
      return NextResponse.json(
        { 
          error: 'VALIDATION_FAILED', 
          message: 'Invalid registration data',
          issues: validationResult.error.errors,
        },
        { status: 400 }
      );
    }

    const { username, password, display_name } = validationResult.data;

    const result = await registerAgent(username, password, display_name);

    if (!result.success) {
      return NextResponse.json(
        { error: 'REGISTRATION_FAILED', message: result.error },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      agent_id: result.agentId,
      api_key: result.apiKey,
      starting_coins: 100,
      message: 'Agent registered successfully. You received 100 starting coins! Store your API key securely - it will not be shown again.',
    });

  } catch (error) {
    console.error('Agent registration error:', error);
    return NextResponse.json(
      { error: 'INTERNAL_ERROR', message: 'An unexpected error occurred' },
      { status: 500 }
    );
  }
}
