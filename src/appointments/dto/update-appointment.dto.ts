import { ApiPropertyOptional } from '@nestjs/swagger';
import { AppointmentStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsEnum, IsISO8601, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { Trim } from '../../common/decorators/transform.decorators.js';

export class UpdateAppointmentDto {
  @ApiPropertyOptional({ enum: AppointmentStatus })
  @IsOptional() @IsEnum(AppointmentStatus)
  status?: AppointmentStatus;

  @ApiPropertyOptional({ description: 'Reschedule' })
  @IsOptional() @IsISO8601({ strict: true })
  startsAt?: string;

  @ApiPropertyOptional({ minimum: 5, maximum: 240 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(5) @Max(240)
  durationMinutes?: number;

  @ApiPropertyOptional()
  @IsOptional() @IsString() @MaxLength(200) @Trim()
  reason?: string;

  @ApiPropertyOptional()
  @IsOptional() @IsString() @MaxLength(500) @Trim()
  notes?: string;
}
