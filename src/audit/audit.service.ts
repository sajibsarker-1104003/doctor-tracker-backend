import { Injectable, Logger } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { dateRange, paginationMeta, skipTake } from '../common/utils/query.util.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { QueryAuditDto } from './dto/query-audit.dto.js';

export interface AuditEntry {
  userId?: string;
  userEmail?: string;
  method: string;
  path: string;
  resource: string;
  resourceId?: string;
  statusCode: number;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** Fire-and-forget: an audit failure must never break the request. */
  record(entry: AuditEntry) {
    this.prisma.auditLog.create({ data: entry }).catch((e: unknown) => {
      this.logger.warn(`Audit write failed: ${e instanceof Error ? e.message : String(e)}`);
    });
  }

  async findAll(q: QueryAuditDto) {
    const where: Prisma.AuditLogWhereInput = {
      resource: q.resource,
      method: q.method,
      userId: q.userId,
      createdAt: dateRange(q.dateFrom, q.dateTo),
    };
    const [data, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        orderBy: [{ createdAt: q.sortOrder }, { id: q.sortOrder }],
        ...skipTake(q.page, q.limit),
      }),
      this.prisma.auditLog.count({ where }),
    ]);
    return { data, meta: paginationMeta(total, q.page, q.limit) };
  }
}
