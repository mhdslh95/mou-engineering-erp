import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ReferenceService } from './reference.service';
import { CreateCountryDto, CreateCurrencyDto, CreateExchangeRateDto, CreateUnitDto } from './reference.dto';
import { CurrentActor, WriteAccessGuard, type Actor } from '../common/actor';
import { legalEntityId } from '../common/legal-entity-id';
@ApiTags('reference-data') @Controller('reference') export class ReferenceController{
 constructor(private readonly service:ReferenceService){}
 @Get('countries') countries(){return this.service.listCountries();}
 @Post('countries') @UseGuards(WriteAccessGuard) createCountry(@Body() dto:CreateCountryDto){return this.service.createCountry(dto);}
 @Get('currencies') currencies(){return this.service.listCurrencies();}
 @Post('currencies') @UseGuards(WriteAccessGuard) createCurrency(@Body() dto:CreateCurrencyDto){return this.service.createCurrency(dto);}
 @Get('units') units(){return this.service.listUnits();}
 @Post('units') @UseGuards(WriteAccessGuard) createUnit(@Body() dto:CreateUnitDto){return this.service.createUnit(dto);}
 @Get('exchange-rates') exchangeRates(@Query('legalEntityId') e?:string){return this.service.listExchangeRates(legalEntityId(e));}
 @Post('exchange-rates') @UseGuards(WriteAccessGuard) createExchangeRate(@Body() dto:CreateExchangeRateDto,@CurrentActor() actor:Actor){return this.service.createExchangeRate(dto,actor);}
}
