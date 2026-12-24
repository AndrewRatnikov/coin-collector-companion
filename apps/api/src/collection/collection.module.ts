import { Module } from '@nestjs/common';
import { CollectionAdditionsController } from './collection-additions.controller';
import { CollectionAdditionsService } from './collection-additions.service';
import { CollectionController } from './collection.controller';
import { CollectionService } from './collection.service';

@Module({
  controllers: [CollectionController, CollectionAdditionsController],
  providers: [CollectionService, CollectionAdditionsService],
})
export class CollectionModule {}
