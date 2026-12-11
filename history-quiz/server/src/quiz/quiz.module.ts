import { Module } from '@nestjs/common';
import { QuizController } from './quiz.controller';
import { QuizSessionRepository } from './quiz-session.repository';
import { QuizService } from './quiz.service';

@Module({
  controllers: [QuizController],
  providers: [QuizService, QuizSessionRepository],
  exports: [QuizService],
})
export class QuizModule {}
