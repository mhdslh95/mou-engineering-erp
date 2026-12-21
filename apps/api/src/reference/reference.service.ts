import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { CreateCountryInput, CreateCurrencyInput, CreateExchangeRateInput, CreateUnitInput, UpdateCountryInput, UpdateCurrencyInput, UpdateExchangeRateInput, UpdateUnitInput } from '@mou/contracts';
import { DatabaseService } from '../database/database.service';
import { ReferenceRepository } from './reference.repository';
import type { Actor } from '../common/actor';
const unique=(e:unknown)=>typeof e==='object'&&e!==null&&'code'in e&&(e as {code?:string}).code==='23505';
async function dup<T>(label:string,code:string,work:()=>Promise<T>):Promise<T>{try{return await work();}catch(e){if(unique(e))throw new ConflictException(`${label} already exists: ${code}`);throw e;}}

const RATE_MIN=0.000001,RATE_MAX=1000000,DEVIATION_LIMIT=0.25;
function checkRateBounds(rate:number){if(!Number.isFinite(rate)||rate<RATE_MIN||rate>RATE_MAX)throw new BadRequestException(`Exchange rate must be between ${RATE_MIN} and ${RATE_MAX}`);}
async function checkDeviation(repo:ReferenceRepository,input:{legalEntityId:string;fromCurrency:string;toCurrency:string;rate:number;effectiveDate:string;confirmOutlier?:boolean},c:unknown){
 const latest=await repo.latestExchangeRate(input.legalEntityId,input.fromCurrency,input.toCurrency,input.effectiveDate,c as never);
 const inverse=await repo.latestExchangeRate(input.legalEntityId,input.toCurrency,input.fromCurrency,input.effectiveDate,c as never);
 const references=[latest?{label:'latest same-pair rate',value:latest.rate}:null,inverse&&inverse.rate>0?{label:'inverse-pair implied rate',value:1/inverse.rate}:null].filter(Boolean) as {label:string;value:number}[];
 for(const ref of references){const deviation=Math.abs(input.rate-ref.value)/ref.value;if(deviation>DEVIATION_LIMIT&&!input.confirmOutlier)throw new ConflictException({message:`Exchange rate deviates ${(deviation*100).toFixed(1)}% from ${ref.label} (${ref.value}); resend with confirmOutlier=true after human review`,code:'exchange_rate_outlier',reference:ref,deviation});}
}
@Injectable() export class ReferenceService{
 constructor(private readonly repo:ReferenceRepository,private readonly db:DatabaseService){}
 listCountries(){return this.repo.listCountries();}
 createCountry(input:CreateCountryInput,actor:Actor){return dup('Country',input.code,()=>this.db.transaction(async c=>{const v=await this.repo.createCountry(input,c);await this.repo.audit(actor,null,'country.created','country',v.code,v,c);return v;}));}
 updateCountry(code:string,input:UpdateCountryInput,actor:Actor){return this.db.transaction(async c=>{const before=await this.repo.getCountry(code,c);if(!before)throw new NotFoundException('Country not found');const updated=await this.repo.updateCountry(code,{...before,...input},c);if(!updated)throw new ConflictException({message:'Country version conflict',serverVersion:before.version,serverSnapshot:before});await this.repo.audit(actor,null,'country.updated','country',code,updated,c,before);return updated;});}
 archiveCountry(code:string,version:number,actor:Actor){return this.updateCountry(code,{expectedVersion:version,status:'archived'},actor);}
 listCurrencies(){return this.repo.listCurrencies();}
 createCurrency(input:CreateCurrencyInput,actor:Actor){return dup('Currency',input.code,()=>this.db.transaction(async c=>{const v=await this.repo.createCurrency(input,c);await this.repo.audit(actor,null,'currency.created','currency',v.code,v,c);return v;}));}
 updateCurrency(code:string,input:UpdateCurrencyInput,actor:Actor){return this.db.transaction(async c=>{const before=await this.repo.getCurrency(code,c);if(!before)throw new NotFoundException('Currency not found');const updated=await this.repo.updateCurrency(code,{...before,...input},c);if(!updated)throw new ConflictException({message:'Currency version conflict',serverVersion:before.version,serverSnapshot:before});await this.repo.audit(actor,null,'currency.updated','currency',code,updated,c,before);return updated;});}
 archiveCurrency(code:string,version:number,actor:Actor){return this.updateCurrency(code,{expectedVersion:version,status:'archived'},actor);}
 listUnits(){return this.repo.listUnits();}
 createUnit(input:CreateUnitInput,actor:Actor){return dup('Unit code',input.code,()=>this.db.transaction(async c=>{const v=await this.repo.createUnit(input,c);await this.repo.audit(actor,null,'unit.created','unit_of_measure',v.id,v,c);return v;}));}
 updateUnit(id:string,input:UpdateUnitInput,actor:Actor){return this.db.transaction(async c=>{const before=await this.repo.getUnit(id,c);if(!before)throw new NotFoundException('Unit not found');const updated=await this.repo.updateUnit(id,{...before,...input},c);if(!updated)throw new ConflictException({message:'Unit version conflict',serverVersion:before.version,serverSnapshot:before});await this.repo.audit(actor,null,'unit.updated','unit_of_measure',id,updated,c,before);return updated;});}
 archiveUnit(id:string,version:number,actor:Actor){return this.updateUnit(id,{expectedVersion:version,status:'archived'},actor);}
 listExchangeRates(entity:string){return this.repo.listExchangeRates(entity);}
 async createExchangeRate(input:CreateExchangeRateInput,actor:Actor){
  if(input.fromCurrency.toUpperCase()===input.toCurrency.toUpperCase())throw new BadRequestException('fromCurrency and toCurrency must differ');
  checkRateBounds(input.rate);
  return dup('Exchange rate',`${input.fromCurrency}/${input.toCurrency}/${input.effectiveDate}`,()=>this.db.transaction(async c=>{
   await checkDeviation(this.repo,input,c);
   const rate=await this.repo.createExchangeRate(input,actor,c);
   if(!rate)throw new BadRequestException('Legal entity or currency does not exist');
   await this.repo.audit(actor,input.legalEntityId,'exchange_rate.created','exchange_rate',rate.id,rate,c);return rate;
  }));
 }
 updateExchangeRate(id:string,input:UpdateExchangeRateInput,actor:Actor){return this.db.transaction(async c=>{const before=await this.repo.getExchangeRate(id,input.legalEntityId,c);if(!before)throw new NotFoundException('Exchange rate not found for legal entity');if(input.rate!==undefined){checkRateBounds(input.rate);await checkDeviation(this.repo,{legalEntityId:input.legalEntityId,fromCurrency:before.fromCurrency,toCurrency:before.toCurrency,rate:input.rate,effectiveDate:before.effectiveDate,confirmOutlier:input.confirmOutlier},c);}const updated=await this.repo.updateExchangeRate(id,{...before,...input},actor,c);if(!updated)throw new ConflictException({message:'Exchange rate version conflict',serverVersion:before.version,serverSnapshot:before});await this.repo.audit(actor,input.legalEntityId,'exchange_rate.updated','exchange_rate',id,updated,c,before);return updated;});}
 archiveExchangeRate(id:string,entity:string,version:number,actor:Actor){return this.updateExchangeRate(id,{legalEntityId:entity,expectedVersion:version,status:'archived'},actor);}
}
