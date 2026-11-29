import { ApiProperty } from '@nestjs/swagger';

class DonationOptionDoc {
  @ApiProperty({ type: String, format: 'uuid' }) id!: string;
  @ApiProperty({ type: String, example: '25.00' }) amount!: string;
  @ApiProperty({ type: String, example: 'BRL' }) currency!: 'BRL';
}

export class DonationOptionsEnvelopeDoc {
  @ApiProperty({ type: [DonationOptionDoc] }) data!: DonationOptionDoc[];
}
