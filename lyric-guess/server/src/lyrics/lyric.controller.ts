import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Headers,
  HttpCode,
  NotFoundException,
  Post,
  Query,
} from '@nestjs/common';
import { GameOverError, LyricInputError } from './lyric-engine';
import { SessionNotFoundError } from './lyric-session.repository';
import { LyricService } from './lyric.service';
import type { ActionBody, ActionResponse, CatalogView, LandingView } from './lyric.types';

async function mapErrors<T>(task: () => Promise<T>): Promise<T> {
  try {
    return await task();
  } catch (error: unknown) {
    if (error instanceof LyricInputError) throw new BadRequestException(error.message);
    if (error instanceof GameOverError) throw new ConflictException(error.message);
    if (error instanceof SessionNotFoundError) throw new NotFoundException(error.message);
    throw error;
  }
}

/** 写接口（mutation）只返回 sessionId，不返回界面字段；卡面随后刷新 /api/dy_card/data。 */
@Controller('api/lyric')
export class LyricController {
  constructor(private readonly lyric: LyricService) {}

  @Post('guess')
  @HttpCode(200)
  guess(
    @Body() body: ActionBody,
    @Headers('x-tt-openid') openid?: string,
    @Headers('x-tt-anonymous-openid') anonymousOpenid?: string,
  ): Promise<ActionResponse> {
    return mapErrors(() => this.lyric.guess(body ?? {}, { openid, anonymousOpenid }));
  }

  @Post('hint')
  @HttpCode(200)
  hint(
    @Body() body: ActionBody,
    @Headers('x-tt-openid') openid?: string,
    @Headers('x-tt-anonymous-openid') anonymousOpenid?: string,
  ): Promise<ActionResponse> {
    return mapErrors(() => this.lyric.hint(body ?? {}, { openid, anonymousOpenid }));
  }

  @Post('give-up')
  @HttpCode(200)
  giveUp(
    @Body() body: ActionBody,
    @Headers('x-tt-openid') openid?: string,
    @Headers('x-tt-anonymous-openid') anonymousOpenid?: string,
  ): Promise<ActionResponse> {
    return mapErrors(() => this.lyric.giveUp(body ?? {}, { openid, anonymousOpenid }));
  }

  @Post('random')
  @HttpCode(200)
  random(
    @Body() body: ActionBody,
    @Headers('x-tt-openid') openid?: string,
    @Headers('x-tt-anonymous-openid') anonymousOpenid?: string,
  ): Promise<ActionResponse> {
    return mapErrors(() => this.lyric.random(body ?? {}, { openid, anonymousOpenid }));
  }

  /** 全屏页筛选面板：题库里每首歌的歌手、性别、类型。 */
  @Get('catalog')
  catalog(): CatalogView {
    return this.lyric.getCatalog();
  }

  /** 落地页读视图（含实时已猜出人数）。 */
  @Get('board')
  board(@Query('sessionId') sessionId?: string): Promise<LandingView> {
    return mapErrors(() => this.lyric.getLandingView(sessionId));
  }
}
