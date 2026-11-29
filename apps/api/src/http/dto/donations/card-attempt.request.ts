import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { Allow, Equals, IsDefined, IsIn, IsObject, IsOptional, Matches, ValidateNested } from 'class-validator';

const cardMethods = ['visa', 'master', 'amex', 'elo', 'hipercard', 'diners', 'discover', 'cabal', 'debvisa', 'debmaster', 'debelo', 'maestro'];

class CardIdentificationRequest {
  @ApiProperty({ enum: ['CPF'] })
  @Equals('CPF')
  type!: 'CPF';

  @ApiProperty({ type: String, description: 'CPF com 11 dígitos', writeOnly: true })
  @Matches(/^\d{11}$/)
  number!: string;
}

export class CardAttemptRequest {
  @ApiProperty({ type: String, description: 'Token retornado pelo Card Payment Brick', writeOnly: true })
  @Matches(/^[A-Za-z0-9_-]{1,256}$/)
  token!: string;

  @ApiProperty({ enum: cardMethods })
  @IsIn(cardMethods)
  payment_method_id!: string;

  @ApiPropertyOptional({ type: String, example: '310' })
  @IsOptional()
  @Matches(/^[1-9]\d{0,8}$/)
  issuer_id?: string;

  @ApiProperty({ type: CardIdentificationRequest, writeOnly: true })
  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => CardIdentificationRequest)
  identification!: CardIdentificationRequest;

  @Allow()
  transaction_amount?: unknown;
}
