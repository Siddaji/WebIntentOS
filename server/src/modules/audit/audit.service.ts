import type { Prisma } from "@prisma/client";

type AuditTransaction = Pick<Prisma.TransactionClient, "auditLog">;

interface AuditEvent {
  userId: string;
  executionId?: string;
  action: string;
  details: Prisma.InputJsonObject;
}

export class AuditService {
  async recordEvent(
    transaction: AuditTransaction,
    event: AuditEvent,
  ): Promise<void> {
    await transaction.auditLog.create({
      data: {
        userId: event.userId,
        executionId: event.executionId,
        action: event.action,
        details: event.details,
      },
    });
  }
}
