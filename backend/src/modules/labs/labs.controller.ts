import {
  Controller,
  Get,
  Post,
  Param,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
  ParseUUIDPipe,
  NotFoundException,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiParam,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { LabsService } from './labs.service';
import { HEADER_INSPECTION_PATH, HEADER_LAB } from './hosted-header-lab';
import { TEMPLATE_REVIEW_PATH, TEMPLATE_REVIEW_SLUG } from './lab-target';
import { templateReviewPage } from './template-review-page';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@ApiTags('Player Lab Instances')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard)
@Controller('labs')
export class LabsController {
  constructor(private readonly labsService: LabsService) {}

  @Get('header-inspection/:instanceId/:run')
  async inspectHeaders(
    @CurrentUser('id') userId: string,
    @Param('instanceId', ParseUUIDPipe) instanceId: string,
    @Param('run', ParseUUIDPipe) run: string,
    @Res() response: Response,
  ) {
    const flag = await this.labsService.webSessionFlag(userId, HEADER_LAB, `${HEADER_INSPECTION_PATH}/${instanceId}/${run}`);
    if (!flag) throw new NotFoundException('This inspection session is inactive.');
    response.set({
      'Cache-Control': 'private, no-store',
      'X-Foundations-Trace': flag,
      'Referrer-Policy': 'no-referrer',
    }).type('html').send(`<!doctype html><html lang="en"><meta charset="utf-8">
      <meta name="viewport" content="width=device-width,initial-scale=1">
      <title>HTTP header inspection</title><main><h1>HTTP header inspection</h1>
      <p>Open the Network tab in your browser and reload this page. Select the document request
      and inspect its response headers. Submit the value of X-Foundations-Trace in your challenge workspace.</p></main></html>`);
  }

  @Get('template-review/:instanceId/:run')
  async reviewTemplate(
    @CurrentUser('id') userId: string,
    @Param('instanceId', ParseUUIDPipe) instanceId: string,
    @Param('run', ParseUUIDPipe) run: string,
    @Query('line') line: string | undefined,
    @Query('repair') repair: string | undefined,
    @Res() response: Response,
  ) {
    const path = `${TEMPLATE_REVIEW_PATH}/${instanceId}/${run}`;
    const flag = await this.labsService.webSessionFlag(userId, TEMPLATE_REVIEW_SLUG, path);
    if (!flag) throw new NotFoundException('This review session is inactive.');
    response.set({ 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' })
      .type('html').send(templateReviewPage(line, repair, flag));
  }

  @Get(':challengeId/open/:instanceId')
  async openHosted(
    @CurrentUser('id') userId: string,
    @Param('challengeId') slug: string,
    @Param('instanceId', ParseUUIDPipe) instanceId: string,
    @Res() response: Response,
  ) {
    const destination = await this.labsService.openHostedInstance(userId, slug, instanceId);
    response.set({ 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' }).redirect(302, destination);
  }

  @Post(':challengeId/start')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Launch or resume an isolated target lab instance' })
  @ApiParam({ name: 'challengeId', description: 'Challenge UUID' })
  @ApiResponse({
    status: 200,
    description: 'Lab instance ready with target URL',
  })
  async startLab(
    @Param('challengeId') challengeId: string,
    @CurrentUser() user: any,
  ) {
    return this.labsService.startLab(user.id, challengeId);
  }

  @Post(':challengeId/stop')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Stop the player’s active integrated lab instance' })
  @ApiParam({ name: 'challengeId', description: 'Challenge UUID or slug' })
  @ApiResponse({ status: 200, description: 'Latest lab status after the stop request' })
  async stopLab(
    @Param('challengeId') challengeId: string,
    @CurrentUser() user: any,
  ) {
    return this.labsService.stopLab(user.id, challengeId);
  }

  @Post(':challengeId/reset')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Reset lab instance with a fresh environment and new unique flag',
  })
  @ApiParam({ name: 'challengeId', description: 'Challenge UUID' })
  @ApiResponse({ status: 200, description: 'Lab instance reset successfully' })
  async resetLab(
    @Param('challengeId') challengeId: string,
    @CurrentUser() user: any,
  ) {
    return this.labsService.resetLab(user.id, challengeId);
  }

  @Post(':challengeId/extend')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Extend an active running lab instance by 15 minutes',
  })
  @ApiParam({ name: 'challengeId', description: 'Challenge UUID or slug' })
  @ApiResponse({ status: 200, description: 'Lab session extended by 15 minutes' })
  async extendLab(
    @Param('challengeId') challengeId: string,
    @CurrentUser() user: any,
  ) {
    return this.labsService.extendLab(user.id, challengeId);
  }

  @Get(':challengeId/status')
  @ApiOperation({ summary: 'Read current lab status without initializing a target' })
  @ApiParam({ name: 'challengeId', description: 'Challenge UUID or slug' })
  @ApiResponse({ status: 200, description: 'Current lab status details' })
  async getStatus(
    @Param('challengeId') challengeId: string,
    @CurrentUser() user: any,
  ) {
    return this.labsService.getStatus(user.id, challengeId);
  }

  @Get(':challengeId/target')
  @ApiOperation({
    summary: 'Read the active integrated target URL and status without launching it',
  })
  @ApiParam({ name: 'challengeId', description: 'Challenge UUID or slug' })
  @ApiResponse({ status: 200, description: 'Target details with active URL' })
  async getTarget(
    @Param('challengeId') challengeId: string,
    @CurrentUser() user: any,
  ) {
    return this.labsService.getStatus(user.id, challengeId);
  }
}
