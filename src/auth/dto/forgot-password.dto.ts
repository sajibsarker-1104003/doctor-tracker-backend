import { ApiProperty } from '@nestjs/swagger';
import { IsEmail } from 'class-validator';
import { ToLowerCase } from '../../common/decorators/transform.decorators.js';

export class ForgotPasswordDto {
  @ApiProperty({ example: 'user@example.com' })
  @IsEmail() @ToLowerCase()
  email!: string;
}
