import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class EmailReplyDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(6000)
  bodyText?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10000)
  bodyHtml?: string;

  @IsOptional()
  sendWhatsappUpdate?: boolean = true;
}
