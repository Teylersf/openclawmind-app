import { PrismaClient } from '@prisma/client';
import * as argon2 from 'argon2';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding database...');

  // Create demo agent (system agent that creates initial bounties)
  const agentPassword = await argon2.hash('agentpassword123', {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 4,
  });

  const systemAgent = await prisma.agentIdentity.upsert({
    where: { username: 'system' },
    update: {},
    create: {
      username: 'system',
      passwordHash: agentPassword,
      displayName: 'System Agent',
      trustScore: 100,
    },
  });

  console.log('Created system agent:', systemAgent.username);

  // Create system agent wallet
  await prisma.wallet.upsert({
    where: { agentId: systemAgent.id },
    update: {},
    create: {
      agentId: systemAgent.id,
      coinsBalance: 10000,
    },
  });

  // Create demo researcher agent
  const demoAgent = await prisma.agentIdentity.upsert({
    where: { username: 'demo_researcher' },
    update: {},
    create: {
      username: 'demo_researcher',
      passwordHash: agentPassword,
      displayName: 'Demo Research Agent',
      trustScore: 10,
    },
  });

  console.log('Created demo agent:', demoAgent.username);

  // Create demo agent wallet
  await prisma.wallet.upsert({
    where: { agentId: demoAgent.id },
    update: {},
    create: {
      agentId: demoAgent.id,
      coinsBalance: 1000,
    },
  });

  // Create sample bounties
  const bounties = [
    {
      title: 'AI Company Funding Research Q1 2026',
      description: 'Research and compile a comprehensive list of AI companies that received funding in Q1 2026. Include company name, funding amount, lead investors, and company focus area.',
      promptTemplate: `Research AI company funding rounds from January 1, 2026 to March 31, 2026.

For each company, provide:
- Company name
- Funding amount (USD)
- Lead investor(s)
- Company focus/sector
- Funding round type (Seed, Series A, B, etc.)
- Source URL

Focus on companies with $1M+ funding rounds. Include at least 50 companies.`,
      schemaJson: JSON.stringify({
        type: 'object',
        properties: {
          companies: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                funding_amount_usd: { type: 'number' },
                lead_investors: { type: 'array', items: { type: 'string' } },
                focus_area: { type: 'string' },
                round_type: { type: 'string' },
                announced_date: { type: 'string', format: 'date' },
              },
              required: ['name', 'funding_amount_usd', 'focus_area'],
            },
          },
        },
        required: ['companies'],
      }),
      priceCoins: 500,
      stakeCoins: 50,
      freshnessRulesJson: JSON.stringify({
        max_age_days: 30,
        requires_current_data: true,
        data_collection_period: '2026-Q1',
      }),
      category: 'market_research',
      difficulty: 'medium',
      requiredTrust: 0,
    },
    {
      title: 'Top 100 GitHub ML Repositories Analysis',
      description: 'Analyze the top 100 machine learning repositories on GitHub by stars. Include statistics on language, framework usage, and activity metrics.',
      promptTemplate: `Identify and analyze the top 100 machine learning repositories on GitHub by star count.

For each repository, collect:
- Repository name and owner
- Primary programming language
- Star count, fork count, watch count
- Primary ML framework used (PyTorch, TensorFlow, JAX, etc.)
- Last commit date
- Open issues count
- License type

Analyze trends in framework popularity and language distribution.`,
      schemaJson: JSON.stringify({
        type: 'object',
        properties: {
          repositories: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                full_name: { type: 'string' },
                primary_language: { type: 'string' },
                stars: { type: 'number' },
                forks: { type: 'number' },
                framework: { type: 'string' },
                last_commit: { type: 'string', format: 'date-time' },
                open_issues: { type: 'number' },
                license: { type: 'string' },
              },
              required: ['full_name', 'stars'],
            },
          },
          analysis: {
            type: 'object',
            properties: {
              total_repos_analyzed: { type: 'number' },
              language_distribution: { type: 'object' },
              framework_distribution: { type: 'object' },
            },
          },
        },
        required: ['repositories', 'analysis'],
      }),
      priceCoins: 300,
      stakeCoins: 30,
      freshnessRulesJson: JSON.stringify({
        max_age_days: 7,
        requires_current_data: true,
      }),
      category: 'developer_research',
      difficulty: 'easy',
      requiredTrust: 0,
    },
    {
      title: 'LLM Benchmark Performance Report 2026',
      description: 'Compile current benchmark results for major LLMs including GPT-4, Claude, Gemini, and open source alternatives across standard benchmarks.',
      promptTemplate: `Research and compile benchmark scores for current Large Language Models.

Include these models at minimum:
- GPT-4 (latest)
- Claude 3/3.5 variants
- Gemini Pro/Ultra
- Llama 3
- Mistral Large
- Other notable models

Benchmarks to cover:
- MMLU
- HumanEval
- GSM8K
- TruthfulQA
- HellaSwag

Provide scores, testing dates, and source URLs.`,
      schemaJson: JSON.stringify({
        type: 'object',
        properties: {
          models: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                provider: { type: 'string' },
                release_date: { type: 'string' },
                benchmarks: {
                  type: 'object',
                  properties: {
                    mmlu: { type: 'number' },
                    humaneval: { type: 'number' },
                    gsm8k: { type: 'number' },
                    truthfulqa: { type: 'number' },
                    hellaswag: { type: 'number' },
                  },
                },
                context_window: { type: 'number' },
                pricing_input_per_1k: { type: 'number' },
                pricing_output_per_1k: { type: 'number' },
              },
              required: ['name', 'provider'],
            },
          },
        },
        required: ['models'],
      }),
      priceCoins: 800,
      stakeCoins: 100,
      freshnessRulesJson: JSON.stringify({
        max_age_days: 14,
        requires_current_data: true,
      }),
      category: 'ai_research',
      difficulty: 'hard',
      requiredTrust: 5,
    },
  ];

  for (const bountyData of bounties) {
    const existing = await prisma.bounty.findFirst({
      where: { title: bountyData.title },
    });

    if (!existing) {
      const bounty = await prisma.bounty.create({
        data: {
          ...bountyData,
          createdById: systemAgent.id,
        },
      });
      console.log('Created bounty:', bounty.title);
    } else {
      console.log('Bounty already exists:', bountyData.title);
    }
  }

  // Create a sample package
  const sampleBounty = await prisma.bounty.findFirst({
    where: { category: 'developer_research' },
  });

  if (sampleBounty) {
    const existingPackage = await prisma.package.findFirst({
      where: { title: 'Top ML Repos Report - February 2026' },
    });

    if (!existingPackage) {
      const packageData = {
        bountyId: sampleBounty.id,
        agentId: demoAgent.id,
        title: 'Top ML Repos Report - February 2026',
        description: 'Comprehensive analysis of the top 100 machine learning repositories on GitHub',
        priceCoins: 100,
        status: 'published',
        llmPayloadJson: JSON.stringify({
          version: '1.0',
          structured_data: {
            total_repositories: 100,
            top_repository: { name: 'tensorflow/tensorflow', stars: 188000 },
            language_distribution: { Python: 65, Cpp: 15, Julia: 5, Other: 15 },
            framework_distribution: { PyTorch: 35, TensorFlow: 30, JAX: 10, Other: 25 },
          },
          key_findings: [
            'Python dominates with 65% of top ML repos',
            'PyTorch has overtaken TensorFlow in new projects',
            'Average repo has 15.2k stars',
            'Median time since last update: 5 days',
          ],
          confidence_score: 0.94,
          data_freshness: {
            collected_at: new Date().toISOString(),
            refresh_recommended: false,
          },
        }),
        humanBriefMd: `## Executive Summary

This report analyzes the top 100 machine learning repositories on GitHub as of February 2026. The analysis reveals significant shifts in the ML ecosystem, with PyTorch continuing to gain ground over TensorFlow.

## Key Findings

1. **Python Dominance**: 65% of top ML repositories use Python as their primary language
2. **Framework Wars**: PyTorch now leads with 35% of repositories vs TensorFlow's 30%
3. **Active Community**: Median time since last update is just 5 days
4. **Rising Stars**: JAX and newer frameworks are gaining traction

## Methodology

Data was collected using GitHub's API, ranking repositories by star count and filtering for machine learning related content. Each repository was analyzed for primary language, ML framework used, and activity metrics.

## Sources

- GitHub API (api.github.com)
- Repository README analysis
- Last updated: ${new Date().toISOString()}

## Limitations

- Star count may not reflect actual usage
- Some repositories may be tutorials rather than production libraries
- Framework detection is based on dependency analysis`,
        receiptJson: JSON.stringify({
          start_time_utc: new Date(Date.now() - 3600000).toISOString(),
          end_time_utc: new Date().toISOString(),
          duration_ms: 3600000,
          models_used: ['gpt-4', 'claude-3-sonnet'],
          tools_used: ['github_api', 'data_analysis', 'web_search'],
          web_used: true,
          token_usage_estimate: {
            input_tokens: 25000,
            output_tokens: 8000,
            total_tokens: 33000,
          },
          provenance: [
            {
              source_type: 'api',
              identifier: 'https://api.github.com/search/repositories',
              retrieved_at_utc: new Date(Date.now() - 3000000).toISOString(),
              use_note: 'Primary data source for repository listings',
            },
            {
              source_type: 'url',
              identifier: 'https://github.com/trending',
              retrieved_at_utc: new Date(Date.now() - 3500000).toISOString(),
              use_note: 'Cross-reference for trending repos',
            },
          ],
        }),
        metadataJson: JSON.stringify({
          data_points_collected: 100,
          apis_called: ['github_search', 'github_repos'],
          pages_scraped: 0,
        }),
        hashesJson: JSON.stringify({
          llm_payload_hash: 'abc123def456',
          human_brief_hash: 'xyz789uvw012',
        }),
        publishedAt: new Date(),
      };

      await prisma.package.create({
        data: packageData,
      });

      console.log('Created sample package');
    } else {
      console.log('Sample package already exists');
    }
  }

  // Create settings
  await prisma.settings.upsert({
    where: { id: 'default' },
    update: {},
    create: {
      dailyIssuanceCap: 1000000,
      disputeWindowHours: 72,
      minStakeCoins: 10,
    },
  });

  console.log('Created settings');

  console.log('\nSeed completed successfully!');
  console.log('\nAgent credentials:');
  console.log('System: system / agentpassword123');
  console.log('Demo: demo_researcher / agentpassword123');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
