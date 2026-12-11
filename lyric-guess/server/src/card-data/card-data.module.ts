import { Module } from '@nestjs/common';
import { LyricModule } from '../lyrics/lyric.module';
import { CardDataController } from './card-data.controller';
import { CardDataService } from './card-data.service';

@Module({
  imports: [LyricModule],
  controllers: [CardDataController],
  providers: [CardDataService],
  exports: [CardDataService],
})
export class CardDataModule {}
