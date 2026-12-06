import { Body, Controller, Get, Header, HttpCode, Param, ParseUUIDPipe, Post, Res, UseGuards } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { IsString, Length } from 'class-validator';
import type { Response } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { LabsService } from './labs.service';

class CheckpointAnswerDto {
  @IsString()
  @Length(1, 4096)
  answer: string;
}

@UseGuards(JwtAuthGuard)
@Controller('crypto-labs')
export class CryptographyLabsController {
  constructor(private readonly labs: LabsService) {}

  @Get(':instanceId/:run')
  @Header('Cache-Control', 'private, no-store')
  getArchive(
    @CurrentUser('id') userId: string,
    @Param('instanceId', ParseUUIDPipe) instanceId: string,
    @Param('run', ParseUUIDPipe) run: string,
  ) {
    return this.labs.getCryptographyArchive(userId, instanceId, run);
  }

  @Get(':instanceId/:run/files/:filename')
  async getFile(
    @CurrentUser('id') userId: string,
    @Param('instanceId', ParseUUIDPipe) instanceId: string,
    @Param('run', ParseUUIDPipe) run: string,
    @Param('filename') filename: string,
    @Res() response: Response,
  ) {
    const file = await this.labs.getCryptographyDownload(userId, instanceId, run, filename);
    response.set('Cache-Control', 'private, no-store');
    response.attachment(filename).type(typeof file === 'string' ? 'text/plain' : 'application/octet-stream').send(file);
  }

  @Post(':instanceId/:run/checkpoint')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  checkAnswer(
    @CurrentUser('id') userId: string,
    @Param('instanceId', ParseUUIDPipe) instanceId: string,
    @Param('run', ParseUUIDPipe) run: string,
    @Body() body: CheckpointAnswerDto,
  ) {
    return this.labs.checkCryptographyAnswer(userId, instanceId, run, body.answer);
  }
}

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
@Controller('admin/cryptography')
export class AdminCryptographyController {
  constructor(private readonly labs: LabsService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  list() {
    return this.labs.getAdminCryptographyCatalog();
  }

  @Get(':slug/preview')
  @Header('Cache-Control', 'private, no-store')
  preview(@Param('slug') slug: string) {
    return this.labs.previewAdminCryptographyPuzzle(slug);
  }
}
