import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsISO8601, IsMongoId, IsOptional, IsString } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto.js';

export class QueryAuditDto extends PaginationQueryDto {
  @ApiPropertyOptional({ example: 'patients' })
  @IsOptional() @IsString()
  resource?: string;

  @ApiPropertyOptional({ enum: ['POST', 'PATCH', 'PUT', 'DELETE'] })
  @IsOptional() @IsIn(['POST', 'PATCH', 'PUT', 'DELETE'])
  method?: string;

  @ApiPropertyOptional()
  @IsOptional() @IsMongoId()
  userId?: string;

  @ApiPropertyOptional({ example: '2026-11-01' })
  @IsOptional() @IsISO8601()
  dateFrom?: string;

  @ApiPropertyOptional({ example: '2026-11-30' })
  @IsOptional() @IsISO8601()
  dateTo?: string;
}
