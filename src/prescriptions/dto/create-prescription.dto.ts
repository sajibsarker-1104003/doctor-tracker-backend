import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize, ArrayMinSize, IsArray, IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min, ValidateNested,
} from 'class-validator';
import { Trim } from '../../common/decorators/transform.decorators.js';

export class PrescriptionItemDto {
  @ApiProperty({ example: 'Napa 500mg' })
  @IsString() @IsNotEmpty() @MaxLength(150) @Trim()
  medicine!: string;

  @ApiProperty({ example: '1 tablet' })
  @IsString() @IsNotEmpty() @MaxLength(100) @Trim()
  dose!: string;

  @ApiProperty({ example: '3 times a day' })
  @IsString() @IsNotEmpty() @MaxLength(100) @Trim()
  frequency!: string;

  @ApiProperty({ example: 5, minimum: 1, maximum: 365 })
  @IsInt() @Min(1) @Max(365)
  durationDays!: number;

  @ApiPropertyOptional({ example: 'After meals' })
  @IsOptional() @IsString() @MaxLength(200) @Trim()
  instructions?: string;
}

export class CreatePrescriptionDto {
  @ApiPropertyOptional({ example: 'Viral fever' })
  @IsOptional() @IsString() @MaxLength(200) @Trim()
  diagnosis?: string;

  @ApiPropertyOptional()
  @IsOptional() @IsString() @MaxLength(1000) @Trim()
  notes?: string;

  @ApiProperty({ type: [PrescriptionItemDto] })
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(30) @ValidateNested({ each: true }) @Type(() => PrescriptionItemDto)
  items!: PrescriptionItemDto[];
}
