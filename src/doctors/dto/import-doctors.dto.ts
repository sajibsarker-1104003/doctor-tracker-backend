import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, ValidateNested } from 'class-validator';
import { CreateDoctorDto } from './create-doctor.dto.js';

export class ImportDoctorsDto {
  @ApiProperty({ type: [CreateDoctorDto] })
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(500) @ValidateNested({ each: true }) @Type(() => CreateDoctorDto)
  rows!: CreateDoctorDto[];
}
