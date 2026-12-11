import { Module, NestModule, MiddlewareConsumer } from '@nestjs/common';
import { HealthController } from './app.controller';
import { LoggerMiddleware } from './logger.middleware';
import { CardDataModule } from './card-data/card-data.module';
import { LyricModule } from './lyrics/lyric.module';

@Module({
  imports: [LyricModule, CardDataModule],
  controllers: [HealthController],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(LoggerMiddleware).forRoutes('*');
  }
}
