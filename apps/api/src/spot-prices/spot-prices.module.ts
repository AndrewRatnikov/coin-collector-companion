import { Module } from '@nestjs/common';
import { SpotPricesService } from './spot-prices.service';

@Module({
  providers: [SpotPricesService],
  exports: [SpotPricesService],
})
export class SpotPricesModule {}
