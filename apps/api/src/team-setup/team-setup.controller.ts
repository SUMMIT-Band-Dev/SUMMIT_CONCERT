import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import {
  ApplyTeamSetupDto,
  TeamSetupRequestDto,
} from './dto/team-setup.dto.js';
import { TeamSetupService } from './team-setup.service.js';

@Controller('team-setup')
export class TeamSetupController {
  constructor(private readonly service: TeamSetupService) {}

  @Post('preview')
  @HttpCode(HttpStatus.OK)
  preview(@Body() dto: TeamSetupRequestDto) {
    return this.service.preview(dto);
  }

  @Post('apply')
  @HttpCode(HttpStatus.OK)
  apply(@Body() dto: ApplyTeamSetupDto) {
    return this.service.apply(dto);
  }
}
