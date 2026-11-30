import { ApiPropertyOptional } from '@nestjs/swagger';
import { AppointmentStatus } from '@prisma/client';
import { IsEnum, IsISO8601, IsMongoId, IsOptional } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto.js';

export class QueryAppointmentsDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional() @IsMongoId()
  doctorId?: string;

  @ApiPropertyOptional()
  @IsOptional() @IsMongoId()
  patientId?: string;

  @ApiPropertyOptional({ enum: AppointmentStatus })
  @IsOptional() @IsEnum(AppointmentStatus)
  status?: AppointmentStatus;

  @ApiPropertyOptional({ example: '2026-12-01', description: 'Starts on/after' })
  @IsOptional() @IsISO8601()
  dateFrom?: string;

  @ApiPropertyOptional({ example: '2026-12-31', description: 'Starts on/before' })
  @IsOptional() @IsISO8601()
  dateTo?: string;
}
