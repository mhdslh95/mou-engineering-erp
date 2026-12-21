import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ReferenceService } from './reference.service';
import { ArchiveReferenceDto, CreateCountryDto, CreateCurrencyDto, CreateExchangeRateDto, CreateUnitDto, UpdateCountryDto, UpdateCurrencyDto, UpdateExchangeRateDto, UpdateUnitDto } from './reference.dto';
import { CurrentActor, WriteAccessGuard, type Actor } from '../common/actor';
import { legalEntityId } from '../common/legal-entity-id';
@ApiTags('reference-data') @Controller('reference') export class ReferenceController{
 constructor(private readonly service:ReferenceService){}
 @Get('countries') countries(){return this.service.listCountries();}
 @Post('countries') @UseGuards(WriteAccessGuard) createCountry(@Body() dto:CreateCountryDto,@CurrentActor() actor:Actor){return this.service.createCountry(dto,actor);}
 @Patch('countries/:code') @UseGuards(WriteAccessGuard) updateCountry(@Param('code') code:string,@Body() dto:UpdateCountryDto,@CurrentActor() actor:Actor){return this.service.updateCountry(code,dto,actor);}
 @Post('countries/:code/archive') @UseGuards(WriteAccessGuard) archiveCountry(@Param('code') code:string,@Body() dto:ArchiveReferenceDto,@CurrentActor() actor:Actor){return this.service.archiveCountry(code,dto.expectedVersion,actor);}
 @Get('currencies') currencies(){return this.service.listCurrencies();}
 @Post('currencies') @UseGuards(WriteAccessGuard) createCurrency(@Body() dto:CreateCurrencyDto,@CurrentActor() actor:Actor){return this.service.createCurrency(dto,actor);}
 @Patch('currencies/:code') @UseGuards(WriteAccessGuard) updateCurrency(@Param('code') code:string,@Body() dto:UpdateCurrencyDto,@CurrentActor() actor:Actor){return this.service.updateCurrency(code,dto,actor);}
 @Post('currencies/:code/archive') @UseGuards(WriteAccessGuard) archiveCurrency(@Param('code') code:string,@Body() dto:ArchiveReferenceDto,@CurrentActor() actor:Actor){return this.service.archiveCurrency(code,dto.expectedVersion,actor);}
 @Get('units') units(){return this.service.listUnits();}
 @Post('units') @UseGuards(WriteAccessGuard) createUnit(@Body() dto:CreateUnitDto,@CurrentActor() actor:Actor){return this.service.createUnit(dto,actor);}
 @Patch('units/:id') @UseGuards(WriteAccessGuard) updateUnit(@Param('id',ParseUUIDPipe) id:string,@Body() dto:UpdateUnitDto,@CurrentActor() actor:Actor){return this.service.updateUnit(id,dto,actor);}
 @Post('units/:id/archive') @UseGuards(WriteAccessGuard) archiveUnit(@Param('id',ParseUUIDPipe) id:string,@Body() dto:ArchiveReferenceDto,@CurrentActor() actor:Actor){return this.service.archiveUnit(id,dto.expectedVersion,actor);}
 @Get('exchange-rates') exchangeRates(@Query('legalEntityId') e?:string){return this.service.listExchangeRates(legalEntityId(e));}
 @Post('exchange-rates') @UseGuards(WriteAccessGuard) createExchangeRate(@Body() dto:CreateExchangeRateDto,@CurrentActor() actor:Actor){return this.service.createExchangeRate(dto,actor);}
 @Patch('exchange-rates/:id') @UseGuards(WriteAccessGuard) updateExchangeRate(@Param('id',ParseUUIDPipe) id:string,@Body() dto:UpdateExchangeRateDto,@CurrentActor() actor:Actor){return this.service.updateExchangeRate(id,dto,actor);}
 @Post('exchange-rates/:id/archive') @UseGuards(WriteAccessGuard) archiveExchangeRate(@Param('id',ParseUUIDPipe) id:string,@Body() dto:ArchiveReferenceDto,@CurrentActor() actor:Actor){return this.service.archiveExchangeRate(id,legalEntityId(dto.legalEntityId),dto.expectedVersion,actor);}
}
