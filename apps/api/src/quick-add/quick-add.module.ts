import { Module } from '@nestjs/common';
import { QuickAddController } from './quick-add.controller';
import { QuickAddService } from './quick-add.service';

@Module({
  controllers: [QuickAddController],
  providers: [QuickAddService],
})
export class QuickAddModule {}
