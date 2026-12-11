import { Module } from '@nestjs/common';
import { LyricController } from './lyric.controller';
import { LyricSessionRepository } from './lyric-session.repository';
import { LyricService } from './lyric.service';

@Module({
  controllers: [LyricController],
  providers: [LyricService, LyricSessionRepository],
  exports: [LyricService],
})
export class LyricModule {}
