import type { PrismaClient } from '@prisma/client'
export function ownerId(db: Pick<PrismaClient, 'user'>): Promise<string | null>
