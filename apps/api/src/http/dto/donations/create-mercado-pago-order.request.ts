import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

export class CreateMercadoPagoOrderRequest {
  @ApiProperty({ type: String, format: 'uuid', description: 'ID de uma opção retornada pelo catálogo de apoio' })
  @IsUUID('4')
  optionId!: string;
}
