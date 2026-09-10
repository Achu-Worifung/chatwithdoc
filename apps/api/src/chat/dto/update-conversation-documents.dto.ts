import { ArrayMaxSize, IsArray, IsOptional, IsString } from 'class-validator';

export class UpdateConversationDocumentsDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  add?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  remove?: string[];
}
