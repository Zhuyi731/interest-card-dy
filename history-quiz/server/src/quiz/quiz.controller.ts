import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Headers,
  HttpCode,
  NotFoundException,
  Param,
  Post,
} from '@nestjs/common';
import { QuizInputError } from './quiz-engine';
import { PaperAlreadySubmittedError } from './quiz-session.repository';
import { QuizService } from './quiz.service';
import type { PaperPayload, SessionReport, SubmitBody, SubmitResponse } from './quiz.types';

@Controller('api/quiz')
export class QuizController {
  constructor(private readonly quiz: QuizService) {}

  /** 落地页考场取一局新试卷。卡面的题目走 /api/dy_card/data。 */
  @Get('paper')
  getPaper(): PaperPayload {
    return this.quiz.newPaper();
  }

  /** 交卷（mutation）：只返回 sessionId，不返回界面字段。 */
  @Post('submit')
  @HttpCode(200)
  async submit(
    @Body() body: SubmitBody,
    @Headers('x-tt-openid') openid?: string,
    @Headers('x-tt-anonymous-openid') anonymousOpenid?: string,
  ): Promise<SubmitResponse> {
    try {
      return await this.quiz.submit(body ?? {}, { openid, anonymousOpenid });
    } catch (error: unknown) {
      if (error instanceof QuizInputError) {
        throw new BadRequestException(error.message);
      }
      if (error instanceof PaperAlreadySubmittedError) {
        throw new ConflictException(error.message);
      }
      throw error;
    }
  }

  @Get('session/:id')
  async getSession(@Param('id') id: string): Promise<SessionReport> {
    const report = await this.quiz.getReport(id);
    if (!report) {
      throw new NotFoundException('成绩单不存在');
    }
    return report;
  }
}
