import { Module } from '@nestjs/common';
import { AuthorityController } from './authority.controller';
import { AuthorityRepository } from './authority.repository';
import { AuthorityService } from './authority.service';
@Module({ controllers: [AuthorityController], providers: [AuthorityRepository, AuthorityService], exports: [AuthorityService] }) export class AuthorityModule {}
