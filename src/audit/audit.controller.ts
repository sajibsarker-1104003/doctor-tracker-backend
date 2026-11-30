import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { ApiCommonErrors } from '../common/decorators/api-common-errors.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { AuditService } from './audit.service.js';
import { QueryAuditDto } from './dto/query-audit.dto.js';

@ApiTags('Audit')
@ApiBearerAuth()
@ApiCommonErrors()
@Controller('audit-logs')
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get()
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: 'Who changed what (ADMIN)' })
  findAll(@Query() query: QueryAuditDto) {
    return this.audit.findAll(query);
  }
}
