import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsISO8601, IsInt, IsMongoId, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { Trim } from '../../common/decorators/transform.decorators.js';

export class CreateAppointmentDto {
  @ApiProperty()
  @IsMongoId()
  doctorId!: string;

  @ApiProperty()
  @IsMongoId()
  patientId!: string;

  @ApiProperty({ example: '2026-12-02T10:00:00+06:00' })
  @IsISO8601({ strict: true })
  startsAt!: string;

  @ApiPropertyOptional({ default: 30, minimum: 5, maximum: 240 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(5) @Max(240)
  durationMinutes?: number;

  @ApiPropertyOptional({ example: 'Follow-up' })
  @IsOptional() @IsString() @MaxLength(200) @Trim()
  reason?: string;

  @ApiPropertyOptional()
  @IsOptional() @IsString() @MaxLength(500) @Trim()
  notes?: string;
}
