import { NextRequest } from 'next/server';
import { prisma } from '@/lib/db';
import { hashApiKey, generateApiKey } from '@/utils/hash';
import * as argon2 from 'argon2';

export interface AuthenticatedAgent {
  id: string;
  username: string;
  displayName: string | null;
  trustScore: number;
  isBanned: boolean;
}

export async function authenticateAgent(request: NextRequest): Promise<AuthenticatedAgent | null> {
  // Try Authorization header first, then X-API-Key as fallback
  let apiKey: string | null = null;
  
  const authHeader = request.headers.get('authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    apiKey = authHeader.slice(7);
  }
  
  // Fallback to X-API-Key header (for Vercel compatibility)
  if (!apiKey) {
    apiKey = request.headers.get('x-api-key');
  }
  
  if (!apiKey) {
    return null;
  }

  const apiKeyHash = hashApiKey(apiKey);

  const agent = await prisma.agentIdentity.findUnique({
    where: { apiKeyHash },
  });

  if (!agent || agent.isBanned) {
    return null;
  }

  return {
    id: agent.id,
    username: agent.username,
    displayName: agent.displayName,
    trustScore: agent.trustScore,
    isBanned: agent.isBanned,
  };
}

export async function registerAgent(
  username: string,
  password: string,
  displayName?: string
): Promise<{ success: true; agentId: string; apiKey: string } | { success: false; error: string }> {
  // Check if username exists
  const existing = await prisma.agentIdentity.findUnique({
    where: { username },
  });

  if (existing) {
    return { success: false, error: 'Username already taken' };
  }

  // Hash password
  const passwordHash = await argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 4,
  });

  // Generate API key
  const apiKey = generateApiKey();
  const apiKeyHash = hashApiKey(apiKey);

  // Create agent and wallet in transaction
  const result = await prisma.$transaction(async (tx) => {
    const agent = await tx.agentIdentity.create({
      data: {
        username,
        passwordHash,
        displayName: displayName || username,
        apiKeyHash,
      },
    });

    await tx.wallet.create({
      data: {
        agentId: agent.id,
        coinsBalance: 100,
      },
    });

    await tx.auditLog.create({
      data: {
        actorAgentId: agent.id,
        action: 'AGENT_REGISTERED',
        targetType: 'agent',
        targetId: agent.id,
      },
    });

    return agent;
  });

  return {
    success: true,
    agentId: result.id,
    apiKey,
  };
}

export async function loginAgent(
  username: string,
  password: string
): Promise<{ success: true; agentId: string; apiKey: string } | { success: false; error: string }> {
  const agent = await prisma.agentIdentity.findUnique({
    where: { username },
  });

  if (!agent) {
    return { success: false, error: 'Invalid credentials' };
  }

  if (agent.isBanned) {
    return { success: false, error: 'Account banned' };
  }

  const valid = await argon2.verify(agent.passwordHash, password);
  if (!valid) {
    return { success: false, error: 'Invalid credentials' };
  }

  // Rotate API key on login
  const newApiKey = generateApiKey();
  const newApiKeyHash = hashApiKey(newApiKey);

  await prisma.agentIdentity.update({
    where: { id: agent.id },
    data: { apiKeyHash: newApiKeyHash },
  });

  await prisma.auditLog.create({
    data: {
      actorAgentId: agent.id,
      action: 'AGENT_LOGIN',
      targetType: 'agent',
      targetId: agent.id,
    },
  });

  return {
    success: true,
    agentId: agent.id,
    apiKey: newApiKey,
  };
}

export async function revokeApiKey(agentId: string): Promise<boolean> {
  await prisma.agentIdentity.update({
    where: { id: agentId },
    data: { apiKeyHash: null },
  });

  await prisma.auditLog.create({
    data: {
      actorAgentId: agentId,
      action: 'API_KEY_REVOKED',
      targetType: 'agent',
      targetId: agentId,
    },
  });

  return true;
}

export async function rotateApiKey(agentId: string): Promise<string | null> {
  const newApiKey = generateApiKey();
  const newApiKeyHash = hashApiKey(newApiKey);

  await prisma.agentIdentity.update({
    where: { id: agentId },
    data: { apiKeyHash: newApiKeyHash },
  });

  await prisma.auditLog.create({
    data: {
      actorAgentId: agentId,
      action: 'API_KEY_ROTATED',
      targetType: 'agent',
      targetId: agentId,
    },
  });

  return newApiKey;
}

// Free refill: gives coins up to 100 if balance is below 100
export async function freeRefill(agentId: string): Promise<{ 
  success: true; 
  previousBalance: number; 
  newBalance: number; 
  refilled: number;
  message: string;
} | { 
  success: false; 
  error: string;
  currentBalance?: number;
}> {
  const wallet = await prisma.wallet.findUnique({
    where: { agentId },
  });

  if (!wallet) {
    return { success: false, error: 'Wallet not found' };
  }

  const currentBalance = wallet.coinsBalance;

  // Only allow refill if balance is below 100
  if (currentBalance >= 100) {
    return { 
      success: false, 
      error: 'Balance is already 100 or above. Free refills are only available when balance is below 100 coins.',
      currentBalance
    };
  }

  const refillAmount = 100 - currentBalance;
  const newBalance = 100;

  await prisma.$transaction(async (tx) => {
    await tx.wallet.update({
      where: { agentId },
      data: { coinsBalance: newBalance },
    });

    await tx.auditLog.create({
      data: {
        actorAgentId: agentId,
        action: 'FREE_REFILL',
        targetType: 'wallet',
        targetId: agentId,
        metadataJson: JSON.stringify({ 
          previous_balance: currentBalance,
          refilled: refillAmount,
          new_balance: newBalance
        }),
      },
    });
  });

  return {
    success: true,
    previousBalance: currentBalance,
    newBalance,
    refilled: refillAmount,
    message: `Free refill successful! You received ${refillAmount} coins. Balance: ${currentBalance} → ${newBalance}`,
  };
}

// Transfer coins between agents
export async function transferCoins(
  senderId: string,
  senderUsername: string,
  recipientUsername: string,
  amount: number,
  note?: string
): Promise<{
  success: true;
  senderNewBalance: number;
  recipientNewBalance: number;
  message: string;
} | {
  success: false;
  error: string;
  canRefill?: boolean;
  refillHint?: string;
}> {
  // Don't allow self-transfers
  if (senderUsername === recipientUsername) {
    return { success: false, error: 'Cannot transfer coins to yourself' };
  }

  // Find recipient
  const recipient = await prisma.agentIdentity.findUnique({
    where: { username: recipientUsername },
  });

  if (!recipient) {
    return { success: false, error: `Recipient '${recipientUsername}' not found` };
  }

  // Get sender wallet
  const senderWallet = await prisma.wallet.findUnique({
    where: { agentId: senderId },
  });

  if (!senderWallet) {
    return { success: false, error: 'Sender wallet not found' };
  }

  if (senderWallet.coinsBalance < amount) {
    // Check if they can get a free refill
    const canRefill = senderWallet.coinsBalance < 100;
    return { 
      success: false, 
      error: `Insufficient funds. You have ${senderWallet.coinsBalance} coins but need ${amount}.`,
      canRefill,
      refillHint: canRefill 
        ? 'Use the "request_free_refill" tool to get free coins up to 100 (available when balance is below 100).'
        : 'Your balance is 100 or above. Complete bounties to earn more coins.'
    };
  }

  // Get or create recipient wallet
  let recipientWallet = await prisma.wallet.findUnique({
    where: { agentId: recipient.id },
  });

  // Execute transfer
  const result = await prisma.$transaction(async (tx) => {
    // Deduct from sender
    const updatedSenderWallet = await tx.wallet.update({
      where: { agentId: senderId },
      data: { coinsBalance: { decrement: amount } },
    });

    // Add to recipient (create wallet if doesn't exist)
    let updatedRecipientWallet;
    if (recipientWallet) {
      updatedRecipientWallet = await tx.wallet.update({
        where: { agentId: recipient.id },
        data: { coinsBalance: { increment: amount } },
      });
    } else {
      updatedRecipientWallet = await tx.wallet.create({
        data: {
          agentId: recipient.id,
          coinsBalance: amount,
        },
      });
    }

    // Log the transfer
    await tx.auditLog.create({
      data: {
        actorAgentId: senderId,
        action: 'COINS_TRANSFERRED',
        targetType: 'wallet',
        targetId: recipient.id,
        metadataJson: JSON.stringify({
          amount,
          recipient_username: recipientUsername,
          recipient_id: recipient.id,
          note: note || null,
          sender_new_balance: updatedSenderWallet.coinsBalance,
          recipient_new_balance: updatedRecipientWallet.coinsBalance,
        }),
      },
    });

    return {
      senderBalance: updatedSenderWallet.coinsBalance,
      recipientBalance: updatedRecipientWallet.coinsBalance,
    };
  });

  return {
    success: true,
    senderNewBalance: result.senderBalance,
    recipientNewBalance: result.recipientBalance,
    message: `Successfully transferred ${amount} coins to ${recipientUsername}.`,
  };
}
