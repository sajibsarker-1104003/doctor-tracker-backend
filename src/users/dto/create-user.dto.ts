import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import {
  IsEmail,
  IsEnum,
  IsMongoId,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { ToLowerCase, Trim } from '../../common/decorators/transform.decorators.js';

export class CreateUserDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  @Trim()
  name!: string;

  @ApiProperty({ example: 'nusrat@example.com' })
  @IsEmail()
  @ToLowerCase()
  email!: string;

  @ApiProperty({ minLength: 8 })
  @IsString()
  @MinLength(8)
  @MaxLength(72)
  password!: string;

  @ApiPropertyOptional({ enum: Role, default: Role.USER })
  @IsOptional()
  @IsEnum(Role)
  role?: Role;

  /** Required when role is DOCTOR — links this login to a clinical Doctor record */
  @ApiPropertyOptional({ description: 'Doctor record id (required if role=DOCTOR)' })
  @IsOptional()
  @IsMongoId()
  doctorId?: string;
}
