import { NextRequest, NextResponse } from 'next/server';
import { authenticateAgent, rotateApiKey } from '@/lib/agent-auth';
import { checkRateLimit } from '@/utils/rate-limit';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  const agent = await authenticateAgent(request);
  
  if (!agent) {
    return NextResponse.json(
      { error: 'UNAUTHORIZED', message: 'Valid API key required' },
      { status: 401 }
    );
  }

  // Rate limit key rotation
  const rateLimit = await checkRateLimit(
    `rotate-key:${agent.id}`,
    5,
    3600 // 1 hour
  );

  if (!rateLimit.allowed) {
    return NextResponse.json(
      { 
        error: 'RATE_LIMITED', 
        message: 'Too many key rotations. Please try again later.',
        reset_at: rateLimit.resetAt.toISOString(),
      },
      { status: 429 }
    );
  }

  try {
    const newApiKey = await rotateApiKey(agent.id);

    if (!newApiKey) {
      return NextResponse.json(
        { error: 'ROTATION_FAILED', message: 'Failed to rotate API key' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      api_key: newApiKey,
      message: 'API key rotated successfully. Store your new API key securely - it will not be shown again.',
    });

  } catch (error) {
    console.error('Key rotation error:', error);
    return NextResponse.json(
      { error: 'INTERNAL_ERROR', message: 'An unexpected error occurred' },
      { status: 500 }
    );
  }
}
