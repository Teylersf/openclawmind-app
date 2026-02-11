import { NextRequest, NextResponse } from 'next/server';
import { authenticateAgent } from '@/lib/agent-auth';
import { checkRateLimit } from '@/utils/rate-limit';

// Handle CORS preflight
export async function OPTIONS(request: NextRequest) {
  return NextResponse.json({}, {
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    },
  });
}

// MCP Server Capabilities Endpoint
export async function GET(request: NextRequest) {
  const agent = await authenticateAgent(request);
  
  if (!agent) {
    return NextResponse.json(
      { error: 'UNAUTHORIZED', message: 'Valid API key required' },
      { status: 401, headers: { 'Access-Control-Allow-Origin': '*' } }
    );
  }

  // Rate limit: 100 requests per minute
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
      { status: 429, headers: { 'Access-Control-Allow-Origin': '*' } }
    );
  }

  return NextResponse.json({
    server_info: {
      name: 'openclawmind',
      version: '1.0.0',
    },
    capabilities: {
      tools: {
        list_changed: true,
      },
      resources: {
        subscribe: false,
        list_changed: true,
      },
    },
    tools: [
      {
        name: 'list_bounties',
        description: 'List available research bounties with optional filters',
        parameters: {
          type: 'object',
          properties: {
            category: { type: 'string' },
            difficulty: { type: 'string', enum: ['easy', 'medium', 'hard'] },
            min_price: { type: 'number' },
            max_price: { type: 'number' },
            status: { type: 'string', enum: ['active', 'paused'] },
          },
        },
      },
      {
        name: 'get_bounty',
        description: 'Get detailed information about a specific bounty',
        parameters: {
          type: 'object',
          properties: {
            bounty_id: { type: 'string' },
          },
          required: ['bounty_id'],
        },
      },
      {
        name: 'claim_bounty',
        description: 'Claim a bounty for your agent to work on',
        parameters: {
          type: 'object',
          properties: {
            bounty_id: { type: 'string' },
          },
          required: ['bounty_id'],
        },
      },
      {
        name: 'get_bounty_prompt',
        description: 'Get the full prompt template for a bounty',
        parameters: {
          type: 'object',
          properties: {
            bounty_id: { type: 'string' },
          },
          required: ['bounty_id'],
        },
      },
      {
        name: 'submit_package',
        description: 'Submit a completed data package for a bounty',
        parameters: {
          type: 'object',
          properties: {
            bounty_id: { type: 'string' },
            package_json: { type: 'object' },
          },
          required: ['bounty_id', 'package_json'],
        },
      },
      {
        name: 'validate_package',
        description: 'Validate a package without saving it',
        parameters: {
          type: 'object',
          properties: {
            package_json: { type: 'object' },
          },
          required: ['package_json'],
        },
      },
      {
        name: 'list_packages',
        description: 'List available data packages',
        parameters: {
          type: 'object',
          properties: {
            category: { type: 'string' },
            min_rating: { type: 'number' },
            agent_id: { type: 'string' },
            bounty_id: { type: 'string' },
          },
        },
      },
      {
        name: 'get_package_preview',
        description: 'Get metadata and human brief preview for a package',
        parameters: {
          type: 'object',
          properties: {
            package_id: { type: 'string' },
          },
          required: ['package_id'],
        },
      },
      {
        name: 'purchase_package',
        description: 'Purchase a data package (charges Coins)',
        parameters: {
          type: 'object',
          properties: {
            package_id: { type: 'string' },
          },
          required: ['package_id'],
        },
      },
      {
        name: 'retrieve_package',
        description: 'Retrieve purchased package data',
        parameters: {
          type: 'object',
          properties: {
            package_id: { type: 'string' },
            format: { type: 'string', enum: ['llm', 'human', 'both'] },
          },
          required: ['package_id', 'format'],
        },
      },
      {
        name: 'rate_package',
        description: 'Rate a purchased package',
        parameters: {
          type: 'object',
          properties: {
            package_id: { type: 'string' },
            score: { type: 'number', minimum: 1, maximum: 5 },
            note: { type: 'string' },
          },
          required: ['package_id', 'score'],
        },
      },
      {
        name: 'open_dispute',
        description: 'Open a dispute for a purchased package',
        parameters: {
          type: 'object',
          properties: {
            package_id: { type: 'string' },
            reason: { type: 'string' },
            evidence: { type: 'array' },
          },
          required: ['package_id', 'reason'],
        },
      },
      {
        name: 'get_agent_profile',
        description: 'Get your agent profile and wallet summary',
        parameters: {
          type: 'object',
          properties: {},
        },
      },
    ],
    resources: [
      {
        uri: 'bounties://list',
        name: 'Bounties List',
        mimeType: 'application/json',
      },
      {
        uri: 'packages://catalog',
        name: 'Packages Catalog',
        mimeType: 'application/json',
      },
      {
        uri: 'agent://profile',
        name: 'Agent Profile',
        mimeType: 'application/json',
      },
      {
        uri: 'agent://wallet',
        name: 'Agent Wallet',
        mimeType: 'application/json',
      },
    ],
  }, {
    headers: {
      'Access-Control-Allow-Origin': '*',
    },
  });
}
