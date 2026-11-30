import { Module } from '@nestjs/common';
import { RevalidationModule } from '../revalidation/revalidation.module.js';
import { TeamSetupController } from './team-setup.controller.js';
import { TeamSetupService } from './team-setup.service.js';

@Module({
  imports: [RevalidationModule],
  controllers: [TeamSetupController],
  providers: [TeamSetupService],
})
export class TeamSetupModule {}
