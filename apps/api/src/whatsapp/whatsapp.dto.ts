import { IsString, MaxLength, MinLength } from 'class-validator';

export class SendWhatsappDto {
  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  bodyText!: string;
}
