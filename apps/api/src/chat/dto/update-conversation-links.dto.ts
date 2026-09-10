import { ArrayMaxSize, IsArray, IsOptional, IsString } from 'class-validator';

export class UpdateConversationLinksDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(3)
  @IsString({ each: true })
  add?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(3)
  @IsString({ each: true })
  remove?: string[];
}
