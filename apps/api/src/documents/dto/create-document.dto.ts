import { IsIn, IsInt, IsPositive, IsString, Max, MaxLength, MinLength } from 'class-validator';
import { ALLOWED_DOCUMENT_MIME_TYPES } from '@chatwithdoc/storage';

// Flat ceiling for Phase 1; replaced by plan-based limits in Phase 3.
export const MAX_DOCUMENT_SIZE_BYTES = 20 * 1024 * 1024; // 20 MB

export class CreateDocumentDto {
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  filename!: string;

  @IsIn(ALLOWED_DOCUMENT_MIME_TYPES)
  mimeType!: string;

  @IsInt()
  @IsPositive()
  @Max(MAX_DOCUMENT_SIZE_BYTES)
  sizeBytes!: number;
}
