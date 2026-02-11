import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

export async function GET() {
  try {
    // Test database connection
    const bountyCount = await prisma.bounty.count();
    const agentCount = await prisma.agentIdentity.count();
    const packageCount = await prisma.package.count();
    
    return NextResponse.json({
      status: 'healthy',
      database: 'connected',
      counts: {
        bounties: bountyCount,
        agents: agentCount,
        packages: packageCount,
      },
      env: {
        hasDatabaseUrl: !!process.env.DATABASE_URL,
        appUrl: process.env.APP_URL,
      },
    });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    return NextResponse.json(
      {
        status: 'unhealthy',
        database: 'disconnected',
        error: errorMessage,
        env: {
          hasDatabaseUrl: !!process.env.DATABASE_URL,
        },
      },
      { status: 500 }
    );
  }
}
