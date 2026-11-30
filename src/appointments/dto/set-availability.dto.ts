import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsInt, Matches, Max, Min, ValidateNested } from 'class-validator';

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

export class AvailabilitySlotDto {
  @ApiProperty({ minimum: 0, maximum: 6, description: '0 = Sunday' })
  @IsInt() @Min(0) @Max(6)
  dayOfWeek!: number;

  @ApiProperty({ example: '09:00' })
  @Matches(HHMM, { message: 'startTime must be HH:mm (24h)' })
  startTime!: string;

  @ApiProperty({ example: '13:00' })
  @Matches(HHMM, { message: 'endTime must be HH:mm (24h)' })
  endTime!: string;
}

export class SetAvailabilityDto {
  @ApiProperty({ type: [AvailabilitySlotDto], description: 'Replaces the whole weekly schedule. Empty = no restriction.' })
  @IsArray() @ArrayMaxSize(42) @ValidateNested({ each: true }) @Type(() => AvailabilitySlotDto)
  slots!: AvailabilitySlotDto[];
}
