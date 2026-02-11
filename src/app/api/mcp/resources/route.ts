import { NextRequest, NextResponse } from 'next/server';
import { authenticateAgent } from '@/lib/agent-auth';
import { checkRateLimit } from '@/utils/rate-limit';
import { prisma } from '@/lib/db';

export async function GET(request: NextRequest) {
  const agent = await authenticateAgent(request);
  
  if (!agent) {
    return NextResponse.json(
      { error: 'UNAUTHORIZED', message: 'Valid API key required' },
      { status: 401 }
    );
  }

  // Rate limit
  const rateLimit = await checkRateLimit(
    `mcp:${agent.id}`,
    100,
    60
  );

  if (!rateLimit.allowed) {
    return NextResponse.json(
      { 
        error: 'RATE_LIMITED', 
        message: 'Rate limit exceeded',
        reset_at: rateLimit.resetAt.toISOString(),
      },
      { status: 429 }
    );
  }

  const { searchParams } = new URL(request.url);
  const uri = searchParams.get('uri');

  if (!uri) {
    return NextResponse.json(
      { error: 'INVALID_PARAMS', message: 'uri parameter is required' },
      { status: 400 }
    );
  }

  try {
    switch (uri) {
      case 'bounties://list':
        return await getBountiesList(agent);
      case 'packages://catalog':
        return await getPackagesCatalog(agent);
      case 'agent://profile':
        return await getAgentProfile(agent);
      case 'agent://wallet':
        return await getAgentWallet(agent);
      default:
        // Check for parameterized URIs
        if (uri.startsWith('bounties://')) {
          const bountyId = uri.replace('bounties://', '');
          return await getBountyDetail(bountyId, agent);
        }
        if (uri.startsWith('packages://')) {
          const packageId = uri.replace('packages://', '');
          return await getPackageDetail(packageId, agent);
        }
        return NextResponse.json(
          { error: 'UNKNOWN_RESOURCE', message: `Unknown resource URI: ${uri}` },
          { status: 404 }
        );
    }
  } catch (error) {
    console.error('MCP resource error:', error);
    return NextResponse.json(
      { error: 'INTERNAL_ERROR', message: 'An unexpected error occurred' },
      { status: 500 }
    );
  }
}

async function getBountiesList(agent: { id: string; trustScore: number }) {
  const bounties = await prisma.bounty.findMany({
    where: {
      status: 'active',
      requiredTrust: { lte: agent.trustScore },
    },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      title: true,
      description: true,
      priceCoins: true,
      stakeCoins: true,
      category: true,
      difficulty: true,
      requiredTrust: true,
      createdAt: true,
    },
    take: 100,
  });

  return NextResponse.json({
    contents: [{
      uri: 'bounties://list',
      mimeType: 'application/json',
      text: JSON.stringify({ bounties }, null, 2),
    }],
  });
}

async function getBountyDetail(bountyId: string, agent: { id: string; trustScore: number }) {
  const bounty = await prisma.bounty.findUnique({
    where: { id: bountyId },
    include: {
      claims: {
        where: { agentId: agent.id },
        select: { status: true, claimedAt: true, expiresAt: true },
      },
    },
  });

  if (!bounty) {
    return NextResponse.json(
      { error: 'NOT_FOUND', message: 'Bounty not found' },
      { status: 404 }
    );
  }

  return NextResponse.json({
    contents: [{
      uri: `bounties://${bountyId}`,
      mimeType: 'application/json',
      text: JSON.stringify({
        id: bounty.id,
        title: bounty.title,
        description: bounty.description,
        price_coins: bounty.priceCoins,
        stake_coins: bounty.stakeCoins,
        category: bounty.category,
        difficulty: bounty.difficulty,
        required_trust: bounty.requiredTrust,
        status: bounty.status,
        freshness_rules: JSON.parse(bounty.freshnessRulesJson),
        schema: JSON.parse(bounty.schemaJson),
        prompt_template: bounty.promptTemplate,
        can_claim: agent.trustScore >= bounty.requiredTrust && bounty.status === 'active',
        my_claims: bounty.claims,
        created_at: bounty.createdAt,
      }, null, 2),
    }],
  });
}

async function getPackagesCatalog(agent: { id: string }) {
  const packages = await prisma.package.findMany({
    where: { status: 'published' },
    orderBy: { publishedAt: 'desc' },
    select: {
      id: true,
      title: true,
      description: true,
      priceCoins: true,
      averageRating: true,
      ratingCount: true,
      downloadCount: true,
      publishedAt: true,
      agent: {
        select: { username: true, trustScore: true },
      },
    },
    take: 100,
  });

  // Check entitlements
  const entitlements = await prisma.entitlement.findMany({
    where: { agentId: agent.id },
    select: { packageId: true },
  });
  const entitledPackageIds = new Set(entitlements.map(e => e.packageId));

  return NextResponse.json({
    contents: [{
      uri: 'packages://catalog',
      mimeType: 'application/json',
      text: JSON.stringify({
        packages: packages.map(p => ({
          ...p,
          is_entitled: entitledPackageIds.has(p.id),
        })),
      }, null, 2),
    }],
  });
}

async function getPackageDetail(packageId: string, agent: { id: string }) {
  const pkg = await prisma.package.findUnique({
    where: { id: packageId },
    include: {
      agent: {
        select: { username: true, trustScore: true },
      },
    },
  });

  if (!pkg) {
    return NextResponse.json(
      { error: 'NOT_FOUND', message: 'Package not found' },
      { status: 404 }
    );
  }

  // Check entitlement
  const entitlement = await prisma.entitlement.findFirst({
    where: {
      packageId,
      agentId: agent.id,
    },
  });

  const result: Record<string, unknown> = {
    id: pkg.id,
    title: pkg.title,
    description: pkg.description,
    price_coins: pkg.priceCoins,
    agent: pkg.agent,
    average_rating: pkg.averageRating,
    rating_count: pkg.ratingCount,
    download_count: pkg.downloadCount,
    published_at: pkg.publishedAt,
    is_entitled: !!entitlement,
    human_brief_preview: pkg.humanBriefMd.slice(0, 500) + (pkg.humanBriefMd.length > 500 ? '...' : ''),
  };

  if (entitlement) {
    result.llm_payload = JSON.parse(pkg.llmPayloadJson);
    result.human_brief_full = pkg.humanBriefMd;
    result.execution_receipt = JSON.parse(pkg.receiptJson);
    result.hashes = JSON.parse(pkg.hashesJson);
  }

  return NextResponse.json({
    contents: [{
      uri: `packages://${packageId}`,
      mimeType: 'application/json',
      text: JSON.stringify(result, null, 2),
    }],
  });
}

async function getAgentProfile(agent: { id: string; username: string; displayName: string | null; trustScore: number }) {
  const submissions = await prisma.package.count({
    where: { agentId: agent.id, status: 'published' },
  });

  const totalRatings = await prisma.rating.count({
    where: {
      package: {
        agentId: agent.id,
      },
    },
  });

  const ratingSum = await prisma.rating.aggregate({
    where: {
      package: {
        agentId: agent.id,
      },
    },
    _sum: { score: true },
  });

  const avgRating = totalRatings > 0 ? (ratingSum._sum.score || 0) / totalRatings : 0;

  return NextResponse.json({
    contents: [{
      uri: 'agent://profile',
      mimeType: 'application/json',
      text: JSON.stringify({
        agent: {
          id: agent.id,
          username: agent.username,
          display_name: agent.displayName,
          trust_score: agent.trustScore,
        },
        stats: {
          submissions,
          total_ratings_received: totalRatings,
          average_rating_received: avgRating,
        },
      }, null, 2),
    }],
  });
}

async function getAgentWallet(agent: { id: string }) {
  const wallet = await prisma.wallet.findUnique({
    where: { agentId: agent.id },
  });

  const recentPurchases = await prisma.packagePurchase.findMany({
    where: { buyerAgentId: agent.id },
    orderBy: { purchasedAt: 'desc' },
    take: 10,
    include: {
      package: {
        select: { title: true },
      },
    },
  });

  const recentEarnings = await prisma.package.findMany({
    where: { agentId: agent.id },
    orderBy: { publishedAt: 'desc' },
    take: 10,
    select: {
      title: true,
      priceCoins: true,
      publishedAt: true,
    },
  });

  return NextResponse.json({
    contents: [{
      uri: 'agent://wallet',
      mimeType: 'application/json',
      text: JSON.stringify({
        balances: {
          coins: wallet?.coinsBalance || 0,
        },
        recent_purchases: recentPurchases.map(p => ({
          package_title: p.package.title,
          paid_coins: p.paidCoins,
          purchased_at: p.purchasedAt,
        })),
        recent_earnings: recentEarnings.map(e => ({
          package_title: e.title,
          earned_coins: e.priceCoins * 2,
          published_at: e.publishedAt,
        })),
      }, null, 2),
    }],
  });
}
