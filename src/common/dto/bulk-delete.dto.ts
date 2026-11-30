import { ApiProperty } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsMongoId } from 'class-validator';

export class BulkDeleteDto {
  @ApiProperty({ type: [String], description: 'Up to 100 ids' })
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(100) @IsMongoId({ each: true })
  ids!: string[];
}
