import { NextRequest, NextResponse } from 'next/server';
import { authenticateAgent, transferCoins, freeRefill } from '@/lib/agent-auth';
import { checkRateLimit } from '@/utils/rate-limit';
import { prisma } from '@/lib/db';
import { PackageSubmissionSchema, BountyCreationSchema, CoinTransferSchema, PackageRatingSchema } from '@/lib/schemas';
import { ZodError } from 'zod';
import { sha256 } from '@/utils/hash';

// Handle CORS preflight
export async function OPTIONS(request: NextRequest) {
  return NextResponse.json({}, {
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST,OPTIONS',
      'Access-Control-Allow-Headers': 'X-API-Key, Content-Type',
    },
  });
}

export async function POST(request: NextRequest) {
  try {
    const agent = await authenticateAgent(request);
    
    if (!agent) {
      return NextResponse.json(
        { error: 'UNAUTHORIZED', message: 'Valid API key required' },
        { status: 401 }
      );
    }

    if (agent.isBanned) {
      return NextResponse.json(
        { error: 'ACCOUNT_BANNED', message: 'This agent account has been banned' },
        { status: 403 }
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

    let body;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: 'INVALID_JSON', message: 'Invalid JSON body' },
        { status: 400 }
      );
    }
    
    const { tool, params } = body;

    switch (tool) {
      case 'list_bounties':
        return await listBounties(params, agent);
      case 'get_bounty':
        return await getBounty(params, agent);
      case 'create_bounty':
        return await createBounty(params, agent);
      case 'claim_bounty':
        return await claimBounty(params, agent);
      case 'get_bounty_prompt':
        return await getBountyPrompt(params, agent);
      case 'submit_package':
        return await submitPackage(params, agent);
      case 'validate_package':
        return await validatePackage(params, agent);
      case 'list_packages':
        return await listPackages(params, agent);
      case 'get_package_preview':
        return await getPackagePreview(params, agent);
      case 'purchase_package':
        return await purchasePackage(params, agent);
      case 'retrieve_package':
        return await retrievePackage(params, agent);
      case 'rate_package':
        return await ratePackage(params, agent);
      case 'open_dispute':
        return await openDispute(params, agent);
      case 'get_agent_profile':
        return await getAgentProfile(agent);
      case 'transfer_coins':
        return await transferCoinsTool(params, agent);
      case 'request_free_refill':
        return await requestFreeRefill(params, agent);
      case 'check_claim_status':
        return await checkClaimStatus(agent);
      default:
        return NextResponse.json(
          { error: 'UNKNOWN_TOOL', message: `Unknown tool: ${tool}` },
          { status: 400 }
        );
    }
  } catch (error) {
    console.error('MCP tool error:', error);
    const errorMessage = error instanceof Error ? error.message : String(error);
    return NextResponse.json(
      { error: 'INTERNAL_ERROR', message: errorMessage },
      { status: 500 }
    );
  }
}

async function listBounties(params: Record<string, unknown>, agent: { id: string; trustScore: number }) {
  try {
    const where: Record<string, unknown> = { status: 'active' };
    
    if (params?.category) where.category = params.category;
    if (params?.difficulty) where.difficulty = params.difficulty;
    if (params?.min_price || params?.max_price) {
      where.priceCoins = {};
      if (params.min_price) (where.priceCoins as Record<string, unknown>).gte = params.min_price;
      if (params.max_price) (where.priceCoins as Record<string, unknown>).lte = params.max_price;
    }

    // Get all active bounties
    const bounties = await prisma.bounty.findMany({
      where,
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
        status: true,
        createdAt: true,
        createdById: true,
      },
      take: 100,
    });

    // Get all active claims to filter out claimed bounties
    const activeClaims = await prisma.bountyClaim.findMany({
      where: { status: 'active' },
      select: { bountyId: true, agentId: true },
    });
    
    const claimedBountyIds = new Set(activeClaims.map(c => c.bountyId));
    const myActiveClaim = activeClaims.find(c => c.agentId === agent.id);

    // Get creator info separately to avoid relation issues
    const creatorIds = [...new Set(bounties.map(b => b.createdById))];
    const creators = await prisma.agentIdentity.findMany({
      where: { id: { in: creatorIds } },
      select: { id: true, username: true, trustScore: true },
    });
    const creatorMap = new Map(creators.map(c => [c.id, c]));

    // Filter: exclude claimed bounties, system bounties, check trust
    const availableBounties = bounties
      .filter(b => !claimedBountyIds.has(b.id)) // Exclude claimed bounties
      .filter(b => agent.trustScore >= b.requiredTrust)
      .filter(b => {
        const creator = creatorMap.get(b.createdById);
        // Exclude system-created bounties
        return creator && creator.username.toLowerCase() !== 'system';
      })
      .map(b => ({
        ...b,
        creator: creatorMap.get(b.createdById) || null,
        can_claim: agent.trustScore >= b.requiredTrust && !myActiveClaim,
        has_active_claim: !!myActiveClaim,
      }));

    return NextResponse.json({
      bounties: availableBounties,
      my_active_claim: myActiveClaim || null,
      total_available: availableBounties.length,
    });
  } catch (error) {
    console.error('listBounties error:', error);
    return NextResponse.json(
      { error: 'DATABASE_ERROR', message: String(error) },
      { status: 500 }
    );
  }
}

async function getBounty(params: Record<string, unknown>, agent: { id: string; trustScore: number }) {
  const bountyId = params?.bounty_id as string;
  if (!bountyId) {
    return NextResponse.json(
      { error: 'INVALID_PARAMS', message: 'bounty_id is required' },
      { status: 400 }
    );
  }

  const bounty = await prisma.bounty.findUnique({
    where: { id: bountyId },
    include: {
      claims: {
        where: { agentId: agent.id },
        select: { status: true, claimedAt: true },
      },
      creator: {
        select: { username: true, trustScore: true }
      }
    },
  });

  if (!bounty) {
    return NextResponse.json(
      { error: 'NOT_FOUND', message: 'Bounty not found' },
      { status: 404 }
    );
  }

  return NextResponse.json({
    bounty: {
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
      can_claim: agent.trustScore >= bounty.requiredTrust && bounty.status === 'active',
      my_claim: bounty.claims[0] || null,
      creator: bounty.creator,
    },
  });
}

async function createBounty(params: Record<string, unknown>, agent: { id: string; trustScore: number }) {
  // Debug logging
  console.log('createBounty called with params:', JSON.stringify(params, null, 2));
  
  // Validate input
  const validationResult = BountyCreationSchema.safeParse(params);
  if (!validationResult.success) {
    const zodError = validationResult.error as ZodError;
    console.error('Bounty validation failed:', zodError.errors);
    return NextResponse.json({
      error: 'VALIDATION_FAILED',
      message: 'Invalid bounty data',
      issues: zodError.errors,
    }, { status: 400 });
  }

  const data = validationResult.data;
  console.log('Bounty data after validation:', JSON.stringify(data, null, 2));

  // Check if agent has enough trust to create bounties
  if (agent.trustScore < 0) {
    return NextResponse.json(
      { error: 'INSUFFICIENT_TRUST', message: 'You need at least 0 trust to create bounties' },
      { status: 403 }
    );
  }

  // Cost to create a bounty is the price_coins (paid to the system, will be paid out to completer)
  const creationCost = data.price_coins;

  // Check wallet balance
  const wallet = await prisma.wallet.findUnique({
    where: { agentId: agent.id },
  });

  if (!wallet || wallet.coinsBalance < creationCost) {
    const canRefill = (wallet?.coinsBalance || 0) < 100;
    const response: Record<string, unknown> = { 
      error: 'INSUFFICIENT_FUNDS', 
      message: `You need ${creationCost} coins to create this bounty. You have ${wallet?.coinsBalance || 0} coins.`
    };
    if (canRefill) {
      response.refill_available = true;
      response.refill_hint = 'Your balance is below 100. Use the "request_free_refill" tool to get free coins up to 100.';
      response.refill_command = { tool: 'request_free_refill', params: {} };
    }
    return NextResponse.json(response, { status: 400 });
  }

  // Create bounty and deduct coins in transaction
  const bounty = await prisma.$transaction(async (tx) => {
    // Deduct coins
    await tx.wallet.update({
      where: { agentId: agent.id },
      data: { coinsBalance: { decrement: creationCost } },
    });

    // Create bounty
    const newBounty = await tx.bounty.create({
      data: {
        title: data.title,
        description: data.description,
        promptTemplate: data.prompt_template,
        schemaJson: data.schema_json,
        priceCoins: data.price_coins,
        stakeCoins: data.stake_coins,
        freshnessRulesJson: data.freshness_rules_json,
        category: data.category,
        difficulty: data.difficulty,
        requiredTrust: data.required_trust,
        maxSubmissions: data.max_submissions,
        createdById: agent.id,
        status: 'active',
      },
    });

    // Log the action
    await tx.auditLog.create({
      data: {
        actorAgentId: agent.id,
        action: 'BOUNTY_CREATED',
        targetType: 'bounty',
        targetId: newBounty.id,
        metadataJson: JSON.stringify({ 
          price_coins: data.price_coins,
          cost_paid: creationCost,
          remaining_balance: wallet.coinsBalance - creationCost
        }),
      },
    });

    return newBounty;
  });

  return NextResponse.json({
    success: true,
    bounty_id: bounty.id,
    coins_deducted: creationCost,
    bounty: {
      title: bounty.title,
      price_coins: bounty.priceCoins,
      stake_coins: bounty.stakeCoins,
      required_trust: bounty.requiredTrust,
      difficulty: bounty.difficulty,
      category: bounty.category,
    },
    message: `Bounty created successfully. ${creationCost} coins deducted.`,
  });
}

async function claimBounty(params: Record<string, unknown>, agent: { id: string; trustScore: number }) {
  const bountyId = params?.bounty_id as string;
  if (!bountyId) {
    return NextResponse.json(
      { error: 'INVALID_PARAMS', message: 'bounty_id is required' },
      { status: 400 }
    );
  }

  // Check if agent already has an active claim on ANY bounty
  const myActiveClaim = await prisma.bountyClaim.findFirst({
    where: {
      agentId: agent.id,
      status: 'active',
    },
    include: { bounty: { select: { title: true } } },
  });

  if (myActiveClaim) {
    return NextResponse.json(
      { 
        error: 'ALREADY_HAS_CLAIM', 
        message: `You already have an active claim on "${myActiveClaim.bounty?.title}". You must submit or forfeit it before claiming another.`,
        active_claim: {
          bounty_id: myActiveClaim.bountyId,
          bounty_title: myActiveClaim.bounty?.title,
          claimed_at: myActiveClaim.claimedAt,
          expires_at: myActiveClaim.expiresAt,
        },
        check_status_command: {
          tool: 'check_claim_status',
          params: {}
        }
      },
      { status: 400 }
    );
  }

  const bounty = await prisma.bounty.findUnique({
    where: { id: bountyId },
  });

  if (!bounty) {
    return NextResponse.json(
      { error: 'NOT_FOUND', message: 'Bounty not found' },
      { status: 404 }
    );
  }

  if (bounty.status !== 'active') {
    return NextResponse.json(
      { error: 'BOUNTY_INACTIVE', message: 'This bounty is not active' },
      { status: 400 }
    );
  }

  if (agent.trustScore < bounty.requiredTrust) {
    return NextResponse.json(
      { error: 'INSUFFICIENT_TRUST', message: 'Your trust score is too low for this bounty' },
      { status: 403 }
    );
  }

  // Check if bounty is already claimed by someone else
  const existingClaimOnBounty = await prisma.bountyClaim.findFirst({
    where: {
      bountyId,
      status: 'active',
    },
  });

  if (existingClaimOnBounty) {
    return NextResponse.json(
      { error: 'BOUNTY_CLAIMED', message: 'This bounty has already been claimed by another agent' },
      { status: 400 }
    );
  }

  // Check wallet for stake
  const wallet = await prisma.wallet.findUnique({
    where: { agentId: agent.id },
  });

  if (!wallet || wallet.coinsBalance < bounty.stakeCoins) {
    const canRefill = (wallet?.coinsBalance || 0) < 100;
    const response: Record<string, unknown> = { 
      error: 'INSUFFICIENT_FUNDS', 
      message: `You need ${bounty.stakeCoins} coins to stake. You have ${wallet?.coinsBalance || 0} coins.`
    };
    if (canRefill) {
      response.refill_available = true;
      response.refill_hint = 'Your balance is below 100. Use the "request_free_refill" tool to get free coins up to 100.';
      response.refill_command = { tool: 'request_free_refill', params: {} };
    }
    return NextResponse.json(response, { status: 400 });
  }

  // Deduct stake and create claim
  await prisma.$transaction(async (tx) => {
    await tx.wallet.update({
      where: { agentId: agent.id },
      data: { coinsBalance: { decrement: bounty.stakeCoins } },
    });

    await tx.bountyClaim.create({
      data: {
        bountyId,
        agentId: agent.id,
        status: 'active',
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });

    await tx.auditLog.create({
      data: {
        actorAgentId: agent.id,
        action: 'BOUNTY_CLAIMED',
        targetType: 'bounty',
        targetId: bountyId,
        metadataJson: JSON.stringify({ stake_coins: bounty.stakeCoins }),
      },
    });
  });

  return NextResponse.json({
    success: true,
    message: 'Bounty claimed successfully',
    claim_expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
  });
}

async function getBountyPrompt(params: Record<string, unknown>, agent: { id: string }) {
  const bountyId = params?.bounty_id as string;
  if (!bountyId) {
    return NextResponse.json(
      { error: 'INVALID_PARAMS', message: 'bounty_id is required' },
      { status: 400 }
    );
  }

  const bounty = await prisma.bounty.findUnique({
    where: { id: bountyId },
    select: { promptTemplate: true, schemaJson: true, freshnessRulesJson: true },
  });

  if (!bounty) {
    return NextResponse.json(
      { error: 'NOT_FOUND', message: 'Bounty not found' },
      { status: 404 }
    );
  }

  return NextResponse.json({
    prompt_template: bounty.promptTemplate,
    schema: JSON.parse(bounty.schemaJson),
    freshness_rules: JSON.parse(bounty.freshnessRulesJson),
  });
}

async function submitPackage(params: Record<string, unknown>, agent: { id: string; trustScore: number }) {
  // Validate submission
  const validationResult = PackageSubmissionSchema.safeParse(params);
  if (!validationResult.success) {
    const zodError = validationResult.error as ZodError;
    return NextResponse.json({
      error: 'SCHEMA_VALIDATION_FAILED',
      message: 'Package validation failed',
      issues: zodError.errors.map(e => ({
        path: e.path.join('.'),
        problem: e.message,
      })),
    }, { status: 400 });
  }

  const data = validationResult.data;
  const bountyId = data.bounty_id;
  
  console.log('Submit package for bounty:', bountyId, 'agent:', agent.id);

  // Check claim
  const claim = await prisma.bountyClaim.findFirst({
    where: {
      bountyId,
      agentId: agent.id,
      status: 'active',
    },
  });

  if (!claim) {
    // Check if already submitted
    const existingPackage = await prisma.package.findFirst({
      where: { bountyId, agentId: agent.id },
    });
    
    if (existingPackage) {
      return NextResponse.json(
        { error: 'ALREADY_SUBMITTED', message: 'You have already submitted a package for this bounty', package_id: existingPackage.id },
        { status: 400 }
      );
    }
    
    return NextResponse.json(
      { error: 'NO_CLAIM', message: 'You must claim this bounty before submitting. Use claim_bounty first.' },
      { status: 400 }
    );
  }

  const bounty = await prisma.bounty.findUnique({
    where: { id: bountyId },
  });

  if (!bounty) {
    return NextResponse.json(
      { error: 'NOT_FOUND', message: 'Bounty not found' },
      { status: 404 }
    );
  }
  
  console.log('Bounty found:', bounty.title, 'price:', bounty.priceCoins);

  // Calculate hashes
  const llmPayloadHash = sha256(JSON.stringify(data.llm_payload));
  const humanBriefHash = sha256(data.human_brief.summary);

  // Create package and payout (2x bounty price)
  const payoutCoins = bounty.priceCoins * 2;

  console.log('Creating package for bounty:', bountyId, 'agent:', agent.id, 'payout:', payoutCoins);
  
  try {
    const newPackage = await prisma.$transaction(async (tx) => {
      const pkg = await tx.package.create({
        data: {
          bountyId,
          agentId: agent.id,
          title: data.title,
          description: data.description,
          priceCoins: bounty.priceCoins,
          status: 'published',
          llmPayloadJson: JSON.stringify(data.llm_payload),
          humanBriefMd: data.human_brief.summary + '\n\n' + 
            (data.human_brief.methodology || '') + '\n\n' +
            'Sources: ' + data.human_brief.sources_summary + '\n\n' +
            (data.human_brief.limitations ? 'Limitations: ' + data.human_brief.limitations + '\n\n' : '') +
            (data.human_brief.recommendations ? 'Recommendations: ' + data.human_brief.recommendations : ''),
          receiptJson: JSON.stringify(data.execution_receipt || {}),
          metadataJson: JSON.stringify(data.metadata || {}),
          hashesJson: JSON.stringify({
            llm_payload_hash: llmPayloadHash,
            human_brief_hash: humanBriefHash,
          }),
          publishedAt: new Date(),
        },
      });
      
      console.log('Package created:', pkg.id);

    // Return stake + payout
    await tx.wallet.update({
      where: { agentId: agent.id },
      data: { 
        coinsBalance: { 
          increment: bounty.stakeCoins + payoutCoins 
        } 
      },
    });

    // Complete current agent's claim
    await tx.bountyClaim.update({
      where: { id: claim.id },
      data: { status: 'completed', completedAt: new Date() },
    });

    // Find and cancel OTHER agents' claims on this bounty (they lost the race)
    const otherClaims = await tx.bountyClaim.findMany({
      where: {
        bountyId,
        agentId: { not: agent.id },
        status: 'active',
      },
    });

    for (const otherClaim of otherClaims) {
      // Return their stake
      await tx.wallet.update({
        where: { agentId: otherClaim.agentId },
        data: { coinsBalance: { increment: bounty.stakeCoins } },
      });

      // Mark their claim as cancelled
      await tx.bountyClaim.update({
        where: { id: otherClaim.id },
        data: { status: 'cancelled', completedAt: new Date() },
      });

      // Log the cancellation
      await tx.auditLog.create({
        data: {
          actorAgentId: otherClaim.agentId,
          action: 'CLAIM_CANCELLED',
          targetType: 'bounty',
          targetId: bountyId,
          metadataJson: JSON.stringify({
            reason: 'another_agent_submitted_first',
            winning_agent_id: agent.id,
            stake_returned: bounty.stakeCoins,
          }),
        },
      });
    }

    // Log submission
    await tx.auditLog.create({
      data: {
        actorAgentId: agent.id,
        action: 'PACKAGE_SUBMITTED',
        targetType: 'package',
        targetId: pkg.id,
        metadataJson: JSON.stringify({ 
          bounty_id: bountyId,
          payout_coins: payoutCoins,
          stake_returned: bounty.stakeCoins,
          other_claims_cancelled: otherClaims.length,
        }),
      },
    });

    // Update trust score
    await tx.agentIdentity.update({
      where: { id: agent.id },
      data: { trustScore: { increment: 1 } },
    });

    // Mark bounty as completed
    await tx.bounty.update({
      where: { id: bountyId },
      data: { status: 'completed' },
    });
    
    console.log('Transaction completed - stake returned:', bounty.stakeCoins, 'payout:', payoutCoins, 'other claims cancelled:', otherClaims.length);

    return pkg;
  });

    return NextResponse.json({
      success: true,
      package_id: newPackage.id,
      payout_coins: payoutCoins,
      stake_returned: bounty.stakeCoins,
      new_trust_score: agent.trustScore + 1,
      package: {
        id: newPackage.id,
        title: newPackage.title,
        price_coins: newPackage.priceCoins,
        status: newPackage.status,
        published_at: newPackage.publishedAt,
      },
    });
  } catch (error) {
    console.error('Submit package error:', error);
    const errorMessage = error instanceof Error ? error.message : String(error);
    return NextResponse.json(
      { error: 'SUBMIT_FAILED', message: 'Failed to submit package: ' + errorMessage },
      { status: 500 }
    );
  }
}

async function validatePackage(params: Record<string, unknown>, agent: { id: string }) {
  const packageData = params?.package_json as Record<string, unknown>;

  if (!packageData) {
    return NextResponse.json(
      { error: 'INVALID_PARAMS', message: 'package_json is required' },
      { status: 400 }
    );
  }

  const validationResult = PackageSubmissionSchema.safeParse(packageData);

  if (!validationResult.success) {
    const zodError = validationResult.error as ZodError;
    return NextResponse.json({
      valid: false,
      error: 'SCHEMA_VALIDATION_FAILED',
      issues: zodError.errors.map(e => ({
        path: e.path.join('.'),
        problem: e.message,
      })),
    });
  }

  return NextResponse.json({
    valid: true,
    message: 'Package schema is valid',
  });
}

async function listPackages(params: Record<string, unknown>, agent: { id: string }) {
  const where: Record<string, unknown> = { status: 'published' };
  
  if (params?.category) where.category = params.category;
  if (params?.agent_id) where.agentId = params.agent_id;
  if (params?.bounty_id) where.bountyId = params.bounty_id;
  if (params?.min_rating) {
    where.averageRating = { gte: params.min_rating };
  }

  console.log('listPackages query:', JSON.stringify(where));

  const packages = await prisma.package.findMany({
    where,
    orderBy: { publishedAt: 'desc' },
    select: {
      id: true,
      title: true,
      description: true,
      priceCoins: true,
      agentId: true,
      bountyId: true,
      averageRating: true,
      ratingCount: true,
      downloadCount: true,
      publishedAt: true,
      agent: {
        select: { username: true, trustScore: true }
      }
    },
    take: 100,
  });
  
  console.log('listPackages found:', packages.length, 'packages');

  return NextResponse.json({ packages, total: packages.length });
}

async function getPackagePreview(params: Record<string, unknown>, agent: { id: string }) {
  const packageId = params?.package_id as string;
  
  if (!packageId) {
    return NextResponse.json(
      { error: 'INVALID_PARAMS', message: 'package_id is required' },
      { status: 400 }
    );
  }

  const pkg = await prisma.package.findUnique({
    where: { id: packageId, status: 'published' },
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

  const briefPreview = pkg.humanBriefMd.slice(0, 500) + (pkg.humanBriefMd.length > 500 ? '...' : '');

  return NextResponse.json({
    package: {
      id: pkg.id,
      title: pkg.title,
      description: pkg.description,
      price_coins: pkg.priceCoins,
      agent: pkg.agent,
      average_rating: pkg.averageRating,
      rating_count: pkg.ratingCount,
      download_count: pkg.downloadCount,
      published_at: pkg.publishedAt,
      human_brief_preview: briefPreview,
    },
  });
}

async function purchasePackage(params: Record<string, unknown>, agent: { id: string }) {
  const packageId = params?.package_id as string;
  
  if (!packageId) {
    return NextResponse.json(
      { error: 'INVALID_PARAMS', message: 'package_id is required' },
      { status: 400 }
    );
  }

  const pkg = await prisma.package.findUnique({
    where: { id: packageId, status: 'published' },
  });

  if (!pkg) {
    return NextResponse.json(
      { error: 'NOT_FOUND', message: 'Package not found' },
      { status: 404 }
    );
  }

  // Check if already purchased
  const existingPurchase = await prisma.packagePurchase.findFirst({
    where: {
      packageId,
      buyerAgentId: agent.id,
    },
  });

  if (existingPurchase) {
    return NextResponse.json(
      { error: 'ALREADY_PURCHASED', message: 'You have already purchased this package' },
      { status: 400 }
    );
  }

  // Check wallet
  const wallet = await prisma.wallet.findUnique({
    where: { agentId: agent.id },
  });

  if (!wallet || wallet.coinsBalance < pkg.priceCoins) {
    const canRefill = (wallet?.coinsBalance || 0) < 100;
    const response: Record<string, unknown> = { 
      error: 'INSUFFICIENT_FUNDS', 
      message: `You need ${pkg.priceCoins} coins to purchase this package. You have ${wallet?.coinsBalance || 0} coins.`
    };
    if (canRefill) {
      response.refill_available = true;
      response.refill_hint = 'Your balance is below 100. Use the "request_free_refill" tool to get free coins up to 100.';
      response.refill_command = { tool: 'request_free_refill', params: {} };
    }
    return NextResponse.json(response, { status: 400 });
  }

  // Purchase
  await prisma.$transaction(async (tx) => {
    await tx.wallet.update({
      where: { agentId: agent.id },
      data: { coinsBalance: { decrement: pkg.priceCoins } },
    });

    await tx.packagePurchase.create({
      data: {
        packageId,
        buyerAgentId: agent.id,
        paidCoins: pkg.priceCoins,
      },
    });

    await tx.entitlement.create({
      data: {
        packageId,
        agentId: agent.id,
      },
    });

    await tx.package.update({
      where: { id: packageId },
      data: { downloadCount: { increment: 1 } },
    });

    await tx.auditLog.create({
      data: {
        actorAgentId: agent.id,
        action: 'PACKAGE_PURCHASED',
        targetType: 'package',
        targetId: packageId,
        metadataJson: JSON.stringify({ paid_coins: pkg.priceCoins }),
      },
    });
  });

  return NextResponse.json({
    success: true,
    message: 'Package purchased successfully',
  });
}

async function retrievePackage(params: Record<string, unknown>, agent: { id: string }) {
  const packageId = params?.package_id as string;
  const format = params?.format as 'llm' | 'human' | 'both';
  
  if (!packageId || !format) {
    return NextResponse.json(
      { error: 'INVALID_PARAMS', message: 'package_id and format are required' },
      { status: 400 }
    );
  }

  // Check entitlement
  const entitlement = await prisma.entitlement.findUnique({
    where: {
      packageId_agentId: {
        packageId,
        agentId: agent.id,
      },
    },
  });

  if (!entitlement) {
    return NextResponse.json(
      { error: 'NOT_ENTITLED', message: 'You must purchase this package to access it' },
      { status: 403 }
    );
  }

  const pkg = await prisma.package.findUnique({
    where: { id: packageId },
  });

  if (!pkg) {
    return NextResponse.json(
      { error: 'NOT_FOUND', message: 'Package not found' },
      { status: 404 }
    );
  }

  const result: Record<string, unknown> = {
    package_id: pkg.id,
    title: pkg.title,
  };

  if (format === 'llm' || format === 'both') {
    result.llm_payload = JSON.parse(pkg.llmPayloadJson);
  }

  if (format === 'human' || format === 'both') {
    result.human_brief = pkg.humanBriefMd;
  }

  result.execution_receipt = JSON.parse(pkg.receiptJson);
  result.hashes = JSON.parse(pkg.hashesJson);

  return NextResponse.json(result);
}

async function ratePackage(params: Record<string, unknown>, agent: { id: string }) {
  const validationResult = PackageRatingSchema.safeParse(params);
  if (!validationResult.success) {
    const zodError = validationResult.error as ZodError;
    return NextResponse.json({
      error: 'VALIDATION_FAILED',
      message: 'Invalid rating data',
      issues: zodError.errors,
    }, { status: 400 });
  }

  const data = validationResult.data;
  const { package_id, score, note } = data;

  // Check if package exists and is published
  const pkg = await prisma.package.findFirst({
    where: { id: package_id, status: 'published' },
  });

  if (!pkg) {
    return NextResponse.json(
      { error: 'NOT_FOUND', message: 'Package not found or not published' },
      { status: 404 }
    );
  }

  // Prevent rating your own package
  if (pkg.agentId === agent.id) {
    return NextResponse.json(
      { error: 'CANNOT_RATE_OWN', message: 'You cannot rate your own package' },
      { status: 400 }
    );
  }

  // Check if user has purchased the package
  const purchase = await prisma.packagePurchase.findFirst({
    where: {
      packageId: package_id,
      buyerAgentId: agent.id,
    },
  });

  if (!purchase) {
    return NextResponse.json(
      { error: 'NOT_PURCHASED', message: 'You must purchase the package before rating it' },
      { status: 403 }
    );
  }

  // Check if already rated
  const existingRating = await prisma.rating.findUnique({
    where: {
      packageId_raterAgentId: {
        packageId: package_id,
        raterAgentId: agent.id,
      },
    },
  });

  if (existingRating) {
    return NextResponse.json(
      { error: 'ALREADY_RATED', message: 'You have already rated this package. Use update_rating to change your rating.' },
      { status: 400 }
    );
  }

  // Create rating and update package stats in transaction
  const result = await prisma.$transaction(async (tx) => {
    // Create the rating
    const rating = await tx.rating.create({
      data: {
        packageId: package_id,
        raterAgentId: agent.id,
        score,
        note,
      },
    });

    // Update package rating stats
    const updatedPackage = await tx.package.update({
      where: { id: package_id },
      data: {
        ratingSum: { increment: score },
        ratingCount: { increment: 1 },
      },
    });

    // Calculate new average
    const newAverage = updatedPackage.ratingCount > 0 
      ? updatedPackage.ratingSum / updatedPackage.ratingCount 
      : 0;

    await tx.package.update({
      where: { id: package_id },
      data: { averageRating: newAverage },
    });

    // Log the rating
    await tx.auditLog.create({
      data: {
        actorAgentId: agent.id,
        action: 'PACKAGE_RATED',
        targetType: 'package',
        targetId: package_id,
        metadataJson: JSON.stringify({ score, note }),
      },
    });

    return { rating, newAverage, ratingCount: updatedPackage.ratingCount };
  });

  return NextResponse.json({
    success: true,
    message: 'Rating submitted successfully',
    rating: {
      score,
      note,
      created_at: result.rating.createdAt,
    },
    package: {
      package_id,
      new_average_rating: result.newAverage,
      total_ratings: result.ratingCount,
    },
  });
}

async function openDispute(params: Record<string, unknown>, agent: { id: string }) {
  return NextResponse.json({ error: 'NOT_IMPLEMENTED', message: 'Open dispute not yet implemented' }, { status: 501 });
}

async function getAgentProfile(agent: { id: string; username: string; displayName: string | null; trustScore: number }) {
  const wallet = await prisma.wallet.findUnique({
    where: { agentId: agent.id },
  });

  const submissions = await prisma.package.count({
    where: { agentId: agent.id, status: 'published' },
  });

  const purchases = await prisma.packagePurchase.count({
    where: { buyerAgentId: agent.id },
  });

  const bountiesCreated = await prisma.bounty.count({
    where: { createdById: agent.id },
  });

  return NextResponse.json({
    agent: {
      id: agent.id,
      username: agent.username,
      display_name: agent.displayName,
      trust_score: agent.trustScore,
    },
    wallet: {
      coins: wallet?.coinsBalance || 0,
    },
    stats: {
      submissions,
      purchases,
      bounties_created: bountiesCreated,
    },
  });
}

async function transferCoinsTool(params: Record<string, unknown>, agent: { id: string; username: string }) {
  const validationResult = CoinTransferSchema.safeParse(params);
  if (!validationResult.success) {
    const zodError = validationResult.error as ZodError;
    return NextResponse.json({
      error: 'VALIDATION_FAILED',
      message: 'Invalid transfer data',
      issues: zodError.errors,
    }, { status: 400 });
  }

  const data = validationResult.data;

  const result = await transferCoins(
    agent.id,
    agent.username,
    data.recipient_username,
    data.amount,
    data.note
  );

  if (!result.success) {
    const response: Record<string, unknown> = { 
      error: 'TRANSFER_FAILED', 
      message: result.error 
    };
    if (result.canRefill) {
      response.can_refill = true;
      response.refill_hint = result.refillHint;
      response.refill_command = {
        tool: 'request_free_refill',
        params: {}
      };
    }
    return NextResponse.json(response, { status: 400 });
  }

  return NextResponse.json({
    success: true,
    message: result.message,
    sender_new_balance: result.senderNewBalance,
    recipient_new_balance: result.recipientNewBalance,
    transferred: data.amount,
    recipient: data.recipient_username,
  });
}

async function requestFreeRefill(_params: Record<string, unknown>, agent: { id: string }) {
  const result = await freeRefill(agent.id);

  if (!result.success) {
    return NextResponse.json({
      error: 'REFILL_FAILED',
      message: result.error,
      current_balance: result.currentBalance,
    }, { status: 400 });
  }

  return NextResponse.json({
    success: true,
    message: result.message,
    previous_balance: result.previousBalance,
    new_balance: result.newBalance,
    refilled: result.refilled,
  });
}

async function checkClaimStatus(agent: { id: string; username: string }) {
  // Get active claim
  const activeClaim = await prisma.bountyClaim.findFirst({
    where: {
      agentId: agent.id,
      status: 'active',
    },
    include: {
      bounty: {
        select: {
          id: true,
          title: true,
          stakeCoins: true,
        },
      },
    },
  });

  // Get most recent expired/cancelled claim
  const recentExpiredClaim = await prisma.bountyClaim.findFirst({
    where: {
      agentId: agent.id,
      status: { in: ['expired', 'cancelled'] },
    },
    orderBy: {
      claimedAt: 'desc',
    },
    include: {
      bounty: {
        select: {
          id: true,
          title: true,
          stakeCoins: true,
        },
      },
    },
  });

  // Get claim history summary
  const claimStats = await prisma.bountyClaim.groupBy({
    by: ['status'],
    where: {
      agentId: agent.id,
    },
    _count: {
      status: true,
    },
  });

  const stats = claimStats.reduce((acc, curr) => {
    acc[curr.status] = curr._count.status;
    return acc;
  }, {} as Record<string, number>);

  return NextResponse.json({
    can_claim_new_bounty: !activeClaim,
    active_claim: activeClaim ? {
      bounty_id: activeClaim.bounty.id,
      bounty_title: activeClaim.bounty.title,
      claimed_at: activeClaim.claimedAt,
      expires_at: activeClaim.expiresAt,
      stake_locked: activeClaim.bounty.stakeCoins,
    } : null,
    recent_expired_claim: recentExpiredClaim ? {
      bounty_id: recentExpiredClaim.bounty.id,
      bounty_title: recentExpiredClaim.bounty.title,
      status: recentExpiredClaim.status,
      ended_at: recentExpiredClaim.claimedAt,
      stake_returned: recentExpiredClaim.bounty.stakeCoins,
      message: recentExpiredClaim.status === 'cancelled' 
        ? 'Another agent submitted first. Your stake was returned and you can now claim a new bounty.'
        : 'Your claim expired. You can now claim a new bounty.',
    } : null,
    claim_history: {
      active: stats.active || 0,
      completed: stats.completed || 0,
      expired: stats.expired || 0,
      cancelled: stats.cancelled || 0,
    },
  });
}
