import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsEmail, ValidateNested } from 'class-validator';
import { ToLowerCase } from '../../common/decorators/transform.decorators.js';
import { CreatePatientDto } from './create-patient.dto.js';

export class ImportPatientRowDto extends CreatePatientDto {
  @ApiProperty({ description: 'Email of an existing doctor who will own this patient' })
  @IsEmail() @ToLowerCase()
  doctorEmail!: string;
}

export class ImportPatientsDto {
  @ApiProperty({ type: [ImportPatientRowDto] })
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(500) @ValidateNested({ each: true }) @Type(() => ImportPatientRowDto)
  rows!: ImportPatientRowDto[];
}
