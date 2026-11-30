import { ApiProperty } from '@nestjs/swagger';
import { IsMongoId } from 'class-validator';

export class TransferPatientDto {
  @ApiProperty({ description: 'Doctor who takes over the patient' })
  @IsMongoId()
  doctorId!: string;
}
