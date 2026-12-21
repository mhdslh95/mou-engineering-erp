import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ReferenceService } from './reference.service';
import { ArchiveReferenceDto, CreateCountryDto, CreateCurrencyDto, CreateExchangeRateDto, CreateUnitDto, UpdateCountryDto, UpdateCurrencyDto, UpdateExchangeRateDto, UpdateUnitDto } from './reference.dto';
import {CurrentActor, type Actor, RequirePermission } from '../common/actor';
import { legalEntityId } from '../common/legal-entity-id';
@ApiTags('reference-data') @Controller('reference') export class ReferenceController{
 constructor(private readonly service:ReferenceService){}
 @RequirePermission('master_data.read') @Get('countries') countries(){return this.service.listCountries();}
 @RequirePermission('master_data.write') @Post('countries') createCountry(@Body() dto:CreateCountryDto,@CurrentActor() actor:Actor){return this.service.createCountry(dto,actor);}
 @RequirePermission('master_data.write') @Patch('countries/:code') updateCountry(@Param('code') code:string,@Body() dto:UpdateCountryDto,@CurrentActor() actor:Actor){return this.service.updateCountry(code,dto,actor);}
 @RequirePermission('master_data.write') @Post('countries/:code/archive') archiveCountry(@Param('code') code:string,@Body() dto:ArchiveReferenceDto,@CurrentActor() actor:Actor){return this.service.archiveCountry(code,dto.expectedVersion,actor);}
 @RequirePermission('master_data.read') @Get('currencies') currencies(){return this.service.listCurrencies();}
 @RequirePermission('master_data.write') @Post('currencies') createCurrency(@Body() dto:CreateCurrencyDto,@CurrentActor() actor:Actor){return this.service.createCurrency(dto,actor);}
 @RequirePermission('master_data.write') @Patch('currencies/:code') updateCurrency(@Param('code') code:string,@Body() dto:UpdateCurrencyDto,@CurrentActor() actor:Actor){return this.service.updateCurrency(code,dto,actor);}
 @RequirePermission('master_data.write') @Post('currencies/:code/archive') archiveCurrency(@Param('code') code:string,@Body() dto:ArchiveReferenceDto,@CurrentActor() actor:Actor){return this.service.archiveCurrency(code,dto.expectedVersion,actor);}
 @RequirePermission('master_data.read') @Get('units') units(){return this.service.listUnits();}
 @RequirePermission('master_data.write') @Post('units') createUnit(@Body() dto:CreateUnitDto,@CurrentActor() actor:Actor){return this.service.createUnit(dto,actor);}
 @RequirePermission('master_data.write') @Patch('units/:id') updateUnit(@Param('id',ParseUUIDPipe) id:string,@Body() dto:UpdateUnitDto,@CurrentActor() actor:Actor){return this.service.updateUnit(id,dto,actor);}
 @RequirePermission('master_data.write') @Post('units/:id/archive') archiveUnit(@Param('id',ParseUUIDPipe) id:string,@Body() dto:ArchiveReferenceDto,@CurrentActor() actor:Actor){return this.service.archiveUnit(id,dto.expectedVersion,actor);}
 @RequirePermission('master_data.read') @Get('exchange-rates') exchangeRates(@Query('legalEntityId') e?:string){return this.service.listExchangeRates(legalEntityId(e));}
 @RequirePermission('master_data.write') @Post('exchange-rates') createExchangeRate(@Body() dto:CreateExchangeRateDto,@CurrentActor() actor:Actor){return this.service.createExchangeRate(dto,actor);}
 @RequirePermission('master_data.write') @Patch('exchange-rates/:id') updateExchangeRate(@Param('id',ParseUUIDPipe) id:string,@Body() dto:UpdateExchangeRateDto,@CurrentActor() actor:Actor){return this.service.updateExchangeRate(id,dto,actor);}
 @RequirePermission('master_data.write') @Post('exchange-rates/:id/archive') archiveExchangeRate(@Param('id',ParseUUIDPipe) id:string,@Body() dto:ArchiveReferenceDto,@CurrentActor() actor:Actor){return this.service.archiveExchangeRate(id,legalEntityId(dto.legalEntityId),dto.expectedVersion,actor);}
}
