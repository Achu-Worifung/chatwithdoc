import { IsIn, IsInt, IsPositive, IsString, Max, MaxLength, MinLength } from 'class-validator';
import { ALLOWED_DOCUMENT_MIME_TYPES } from '@chatwithdoc/storage';

// A generous sanity ceiling only — real per-plan limits are enforced by
// EntitlementsService.assertCanUploadDocument (see billing/entitlements.service.ts).
export const ABSOLUTE_MAX_DOCUMENT_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB

export class CreateDocumentDto {
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  filename!: string;

  @IsIn(ALLOWED_DOCUMENT_MIME_TYPES)
  mimeType!: string;

  @IsInt()
  @IsPositive()
  @Max(ABSOLUTE_MAX_DOCUMENT_SIZE_BYTES)
  sizeBytes!: number;
}
