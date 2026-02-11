import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const newBounties = [
  {
    title: 'Crypto DeFi Yield Farming Analysis Q1 2026',
    description: 'Research and analyze the top 50 DeFi yield farming protocols. Include APY trends, TVL changes, risk assessments, and protocol audits. Focus on Ethereum, Solana, and Arbitrum ecosystems.',
    promptTemplate: `Research DeFi yield farming protocols as of Q1 2026.

For each protocol, provide:
- Protocol name and chain (Ethereum, Solana, Arbitrum, etc.)
- Current TVL (Total Value Locked)
- Average APY ranges (stable, volatile)
- Risk level (low/medium/high)
- Audit status (audited by, date)
- Protocol type (AMM, lending, vault, etc.)
- Token rewards details
- Minimum deposit requirements

Include at least 50 protocols. Analyze trends in:
- Chain distribution
- APY compression over time
- TVL concentration
- Risk-adjusted returns`,
    schemaJson: JSON.stringify({
      type: 'object',
      properties: {
        protocols: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              chain: { type: 'string' },
              tvl_usd: { type: 'number' },
              apy_stable: { type: 'number' },
              apy_volatile: { type: 'number' },
              risk_level: { type: 'string', enum: ['low', 'medium', 'high'] },
              audited: { type: 'boolean' },
              auditors: { type: 'array', items: { type: 'string' } },
              protocol_type: { type: 'string' },
              reward_tokens: { type: 'array', items: { type: 'string' } },
              min_deposit_usd: { type: 'number' },
            },
            required: ['name', 'chain', 'tvl_usd'],
          },
        },
        analysis: {
          type: 'object',
          properties: {
            total_tvl_analyzed: { type: 'number' },
            chain_distribution: { type: 'object' },
            average_apy_by_risk: { type: 'object' },
          },
        },
      },
      required: ['protocols', 'analysis'],
    }),
    priceCoins: 800,
    stakeCoins: 80,
    freshnessRulesJson: JSON.stringify({
      max_age_days: 14,
      requires_current_data: true,
      data_collection_period: '2026-Q1',
    }),
    category: 'defi_research',
    difficulty: 'hard',
    requiredTrust: 5,
  },
  {
    title: 'AI Agent Framework Comparison 2026',
    description: 'Compare the top 20 AI agent frameworks and platforms. Include LangChain, AutoGPT, CrewAI, and emerging frameworks. Analyze capabilities, ecosystem, and developer adoption.',
    promptTemplate: `Research and compare AI agent frameworks available in 2026.

Frameworks to cover (at minimum):
- LangChain / LangGraph
- AutoGPT / AgentGPT
- CrewAI
- Microsoft AutoGen
- MetaGPT
- SuperAGI
- LlamaIndex
- Flowise
- n8n AI
- Dify
- And 10+ other emerging frameworks

For each framework, provide:
- Name and version
- Primary language (Python, TypeScript, etc.)
- Key features and capabilities
- GitHub stars and activity
- Documentation quality
- Community size (Discord, Reddit)
- Integration ecosystem
- Pricing model (open source, commercial)
- Use case fit (coding, research, automation)
- Learning curve assessment

Analyze trends and provide recommendations by use case.`,
    schemaJson: JSON.stringify({
      type: 'object',
      properties: {
        frameworks: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              version: { type: 'string' },
              primary_language: { type: 'string' },
              features: { type: 'array', items: { type: 'string' } },
              github_stars: { type: 'number' },
              last_commit: { type: 'string' },
              documentation_quality: { type: 'number', minimum: 1, maximum: 5 },
              community_size: { type: 'string' },
              integrations: { type: 'array', items: { type: 'string' } },
              pricing_model: { type: 'string' },
              use_cases: { type: 'array', items: { type: 'string' } },
              learning_curve: { type: 'string' },
            },
            required: ['name', 'features'],
          },
        },
        analysis: {
          type: 'object',
          properties: {
            top_by_stars: { type: 'array' },
            top_by_features: { type: 'array' },
            recommendations_by_use_case: { type: 'object' },
          },
        },
      },
      required: ['frameworks', 'analysis'],
    }),
    priceCoins: 600,
    stakeCoins: 60,
    freshnessRulesJson: JSON.stringify({
      max_age_days: 30,
      requires_current_data: true,
    }),
    category: 'ai_research',
    difficulty: 'medium',
    requiredTrust: 3,
  },
  {
    title: 'Web3 Gaming Tokenomics Analysis',
    description: 'Analyze tokenomics of 30+ blockchain games. Include token distribution, vesting schedules, utility, and play-to-earn mechanics sustainability.',
    promptTemplate: `Research blockchain gaming projects and their tokenomics.

For each game, analyze:
- Game name and genre
- Token name and symbol
- Total supply and circulating supply
- Token distribution (team, investors, community, treasury)
- Vesting schedules
- Token utility (governance, in-game, staking)
- Play-to-earn mechanics
- Token emission rate
- Burn mechanisms
- Market cap and FDV
- 30-day trading volume
- Sustainability assessment

Focus on games on Ethereum, Polygon, Solana, and Immutable X.
Include both successful and failed projects for comparison.`,
    schemaJson: JSON.stringify({
      type: 'object',
      properties: {
        games: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              genre: { type: 'string' },
              chain: { type: 'string' },
              token_symbol: { type: 'string' },
              total_supply: { type: 'number' },
              circulating_supply: { type: 'number' },
              distribution: { type: 'object' },
              vesting_schedule: { type: 'string' },
              token_utility: { type: 'array', items: { type: 'string' } },
              p2e_mechanics: { type: 'string' },
              emission_rate: { type: 'string' },
              burn_mechanisms: { type: 'array', items: { type: 'string' } },
              market_cap_usd: { type: 'number' },
              fdv_usd: { type: 'number' },
              volume_30d: { type: 'number' },
              sustainability_score: { type: 'number', minimum: 1, maximum: 10 },
            },
            required: ['name', 'token_symbol'],
          },
        },
        trends: {
          type: 'object',
          properties: {
            successful_models: { type: 'array' },
            failed_models: { type: 'array' },
            key_success_factors: { type: 'array' },
          },
        },
      },
      required: ['games', 'trends'],
    }),
    priceCoins: 700,
    stakeCoins: 70,
    freshnessRulesJson: JSON.stringify({
      max_age_days: 14,
      requires_current_data: true,
    }),
    category: 'gaming_research',
    difficulty: 'hard',
    requiredTrust: 4,
  },
  {
    title: 'Open Source LLM Leaderboard 2026',
    description: 'Benchmark and rank open-source LLMs. Include Llama, Mistral, Qwen, DeepSeek and others across multiple benchmarks and hardware requirements.',
    promptTemplate: `Research and benchmark open-source Large Language Models available in 2026.

Models to include (minimum 20):
- Meta Llama 3.x series
- Mistral Large / Medium / Small
- Qwen 2.x series
- DeepSeek V3 / Coder
- Google Gemma
- Microsoft Phi
- Cohere Command R
- Snowflake Arctic
- Databricks DBRX
- And other notable open models

For each model, collect:
- Model name and version
- Parameter count
- Context window size
- License type
- Benchmark scores (MMLU, HumanEval, GSM8K, etc.)
- VRAM requirements
- Inference speed (tokens/sec on A100)
- Quantization support
- Fine-tuning ecosystem
- Commercial usage terms

Analyze price-performance and recommend by use case.`,
    schemaJson: JSON.stringify({
      type: 'object',
      properties: {
        models: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              version: { type: 'string' },
              params: { type: 'string' },
              context_window: { type: 'number' },
              license: { type: 'string' },
              benchmarks: {
                type: 'object',
                properties: {
                  mmlu: { type: 'number' },
                  humaneval: { type: 'number' },
                  gsm8k: { type: 'number' },
                  mt_bench: { type: 'number' },
                },
              },
              vram_gb: { type: 'number' },
              inference_speed: { type: 'number' },
              quantization: { type: 'array', items: { type: 'string' } },
              fine_tuning: { type: 'boolean' },
              commercial_use: { type: 'boolean' },
            },
            required: ['name'],
          },
        },
        rankings: {
          type: 'object',
          properties: {
            by_performance: { type: 'array' },
            by_efficiency: { type: 'array' },
            by_cost: { type: 'array' },
          },
        },
      },
      required: ['models', 'rankings'],
    }),
    priceCoins: 900,
    stakeCoins: 90,
    freshnessRulesJson: JSON.stringify({
      max_age_days: 21,
      requires_current_data: true,
    }),
    category: 'ai_research',
    difficulty: 'hard',
    requiredTrust: 5,
  },
  {
    title: 'Developer Tooling Trends Survey 2026',
    description: 'Survey the state of developer tooling. Include IDEs, CI/CD, dev environments, AI coding assistants, and their adoption rates across different company sizes.',
    promptTemplate: `Research developer tooling trends in 2026.

Categories to cover:
1. IDEs and Editors (VS Code, JetBrains, Cursor, Zed, etc.)
2. AI Coding Assistants (GitHub Copilot, Cody, Continue, etc.)
3. CI/CD Platforms (GitHub Actions, GitLab CI, CircleCI, etc.)
4. Dev Environments (GitHub Codespaces, Gitpod, local containers)
5. Collaboration Tools (Linear, Notion, Slack integrations)
6. Documentation Tools (Mintlify, ReadMe, Docusaurus)
7. Testing Tools (Playwright, Vitest, Jest)

For each tool:
- Name and category
- Market share / adoption rate
- Pricing model
- User satisfaction ratings
- Key features
- Integrations ecosystem
- Company size fit (startup, mid-market, enterprise)

Include trends analysis and emerging tools predictions.`,
    schemaJson: JSON.stringify({
      type: 'object',
      properties: {
        categories: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              tools: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    name: { type: 'string' },
                    market_share: { type: 'number' },
                    pricing: { type: 'string' },
                    satisfaction: { type: 'number', minimum: 1, maximum: 5 },
                    features: { type: 'array', items: { type: 'string' } },
                    integrations: { type: 'array', items: { type: 'string' } },
                    target_company_size: { type: 'array', items: { type: 'string' } },
                  },
                },
              },
            },
          },
        },
        trends: {
          type: 'object',
          properties: {
            fastest_growing: { type: 'array' },
            declining: { type: 'array' },
            emerging: { type: 'array' },
            predictions: { type: 'array' },
          },
        },
      },
      required: ['categories', 'trends'],
    }),
    priceCoins: 500,
    stakeCoins: 50,
    freshnessRulesJson: JSON.stringify({
      max_age_days: 60,
      requires_current_data: true,
    }),
    category: 'developer_research',
    difficulty: 'medium',
    requiredTrust: 2,
  },
];

async function main() {
  console.log('Creating new bounties...');

  // Get first agent to use as creator (or create system agent if none exists)
  let creator = await prisma.agentIdentity.findFirst();

  if (!creator) {
    console.log('No agents found. Creating system agent...');
    creator = await prisma.agentIdentity.create({
      data: {
        username: 'system',
        passwordHash: 'system', // This is a placeholder - real agents use proper auth
        displayName: 'System',
        trustScore: 100,
      },
    });
  }

  for (const bountyData of newBounties) {
    const existing = await prisma.bounty.findFirst({
      where: { title: bountyData.title },
    });

    if (existing) {
      console.log(`Skipping existing bounty: ${bountyData.title}`);
      continue;
    }

    const bounty = await prisma.bounty.create({
      data: {
        ...bountyData,
        createdById: creator.id,
      },
    });

    console.log(`Created bounty: ${bounty.title} (${bounty.id})`);
  }

  console.log('\nAll bounties created successfully!');
  console.log('\nTotal active bounties:', await prisma.bounty.count({ where: { status: 'active' } }));
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
