import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import type { CreateCountryInput, CreateCurrencyInput, CreateExchangeRateInput, CreateUnitInput } from '@mou/contracts';
import { DatabaseService } from '../database/database.service';
import { ReferenceRepository } from './reference.repository';
import type { Actor } from '../common/actor';
const unique=(e:unknown)=>typeof e==='object'&&e!==null&&'code'in e&&(e as {code?:string}).code==='23505';
async function dup<T>(label:string,code:string,work:()=>Promise<T>):Promise<T>{try{return await work();}catch(e){if(unique(e))throw new ConflictException(`${label} already exists: ${code}`);throw e;}}
@Injectable() export class ReferenceService{
 constructor(private readonly repo:ReferenceRepository,private readonly db:DatabaseService){}
 listCountries(){return this.repo.listCountries();}
 createCountry(input:CreateCountryInput){return dup('Country',input.code,()=>this.repo.createCountry(input));}
 listCurrencies(){return this.repo.listCurrencies();}
 createCurrency(input:CreateCurrencyInput){return dup('Currency',input.code,()=>this.repo.createCurrency(input));}
 listUnits(){return this.repo.listUnits();}
 createUnit(input:CreateUnitInput){return dup('Unit code',input.code,()=>this.repo.createUnit(input));}
 listExchangeRates(entity:string){return this.repo.listExchangeRates(entity);}
 createExchangeRate(input:CreateExchangeRateInput,actor:Actor){
  if(input.fromCurrency.toUpperCase()===input.toCurrency.toUpperCase())throw new BadRequestException('fromCurrency and toCurrency must differ');
  return dup('Exchange rate',`${input.fromCurrency}/${input.toCurrency}/${input.effectiveDate}`,()=>this.db.transaction(async c=>{
   const rate=await this.repo.createExchangeRate(input,actor,c);
   if(!rate)throw new BadRequestException('Legal entity or currency does not exist');
   await this.repo.audit(actor,input.legalEntityId,'exchange_rate.created','exchange_rate',rate.id,rate,c);return rate;
  }));
 }
}
