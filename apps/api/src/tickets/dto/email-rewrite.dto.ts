import { IsIn, IsString, MaxLength, MinLength } from 'class-validator';
import { RewriteTone } from '../../ai/ai.service';

export class EmailRewriteDto {
  @IsString()
  @MinLength(1)
  @MaxLength(6000)
  draftText!: string;

  @IsIn(['SOC_PROFESSIONAL', 'FORMAL', 'FRIENDLY', 'CONCISE', 'VERY_SHORT'])
  tone!: RewriteTone;
}
