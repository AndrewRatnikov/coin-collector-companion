import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

// POST /admin/coins/approve-group. No trimming or case change: the values must equal the stored
// ones exactly, as GET /admin/coins/import-groups returned them.
export class ApproveImportGroupDto {
  @ApiProperty({ example: 'Germany' })
  @IsString()
  @IsNotEmpty()
  country!: string;

  @ApiProperty({ example: '1 Mark' })
  @IsString()
  @IsNotEmpty()
  denomination!: string;
}
