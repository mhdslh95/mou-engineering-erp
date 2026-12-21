import { Module } from '@nestjs/common';
import { UserProfilesController } from './user-profiles.controller';
import { UserProfilesRepository } from './user-profiles.repository';
import { UserProfilesService } from './user-profiles.service';
@Module({controllers:[UserProfilesController],providers:[UserProfilesRepository,UserProfilesService],exports:[UserProfilesService]}) export class UserProfilesModule{}
