import { Module, NestModule, MiddlewareConsumer } from '@nestjs/common';
import { HealthController } from './app.controller';
import { LoggerMiddleware } from './logger.middleware';
import { CardDataModule } from './card-data/card-data.module';
import { QuizModule } from './quiz/quiz.module';

@Module({
  imports: [QuizModule, CardDataModule],
  controllers: [HealthController],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(LoggerMiddleware).forRoutes('*');
  }
}
