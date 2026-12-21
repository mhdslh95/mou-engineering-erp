import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { CreateCountryInput, CreateCurrencyInput, CreateExchangeRateInput, CreateUnitInput, UpdateCountryInput, UpdateCurrencyInput, UpdateExchangeRateInput, UpdateUnitInput } from '@mou/contracts';
import { DatabaseService } from '../database/database.service';
import { ReferenceRepository } from './reference.repository';
import type { Actor } from '../common/actor';
const unique=(e:unknown)=>typeof e==='object'&&e!==null&&'code'in e&&(e as {code?:string}).code==='23505';
async function dup<T>(label:string,code:string,work:()=>Promise<T>):Promise<T>{try{return await work();}catch(e){if(unique(e))throw new ConflictException(`${label} already exists: ${code}`);throw e;}}

const RATE_MIN=0.000001,DEVIATION_LIMIT=0.25;
function rateMax(){const v=Number(process.env.EXCHANGE_RATE_MAX);return Number.isFinite(v)&&v>0?v:1000000;}
function checkRateBounds(rate:number){if(!Number.isFinite(rate)||rate<RATE_MIN||rate>rateMax())throw new BadRequestException(`Exchange rate must be between ${RATE_MIN} and ${rateMax()} (EXCHANGE_RATE_MAX)`);}
async function checkDeviation(repo:ReferenceRepository,input:{legalEntityId:string;fromCurrency:string;toCurrency:string;rate:number;effectiveDate:string;confirmOutlier?:boolean},c:unknown){
 const [before,after,invBefore,invAfter]=await Promise.all([
  repo.latestExchangeRate(input.legalEntityId,input.fromCurrency,input.toCurrency,input.effectiveDate,c as never),
  repo.nearestExchangeRateAfter(input.legalEntityId,input.fromCurrency,input.toCurrency,input.effectiveDate,c as never),
  repo.latestExchangeRate(input.legalEntityId,input.toCurrency,input.fromCurrency,input.effectiveDate,c as never),
  repo.nearestExchangeRateAfter(input.legalEntityId,input.toCurrency,input.fromCurrency,input.effectiveDate,c as never)]);
 const references=[
  before?{label:'latest same-pair rate before date',value:before.rate}:null,
  after?{label:'nearest same-pair rate after date',value:after.rate}:null,
  invBefore&&invBefore.rate>0?{label:'inverse-pair implied rate before date',value:1/invBefore.rate}:null,
  invAfter&&invAfter.rate>0?{label:'inverse-pair implied rate after date',value:1/invAfter.rate}:null,
 ].filter(Boolean) as {label:string;value:number}[];
 let worst:{label:string;value:number;deviation:number}|null=null;
 for(const ref of references){const deviation=Math.abs(input.rate-ref.value)/ref.value;if(!worst||deviation>worst.deviation)worst={...ref,deviation};}
 // Exactly 25.0% deviation passes: rejection is strictly greater than 0.25.
 if(worst&&worst.deviation>DEVIATION_LIMIT){if(!input.confirmOutlier)throw new ConflictException({message:`Exchange rate deviates ${(worst.deviation*100).toFixed(1)}% from ${worst.label} (${worst.value}); resend with confirmOutlier=true after human review`,code:'exchange_rate_outlier',reference:{label:worst.label,value:worst.value},deviation:worst.deviation});return{confirmOutlier:true,deviation:worst.deviation,referenceLabel:worst.label,referenceValue:worst.value};}
 return null;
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
   const outlier=await checkDeviation(this.repo,input,c);
   const {confirmOutlier:_ignored,...rateInput}=input;const rate=await this.repo.createExchangeRate(rateInput,actor,c);
   if(!rate)throw new BadRequestException('Legal entity or currency does not exist');
   await this.repo.audit(actor,input.legalEntityId,outlier?'exchange_rate.created_outlier':'exchange_rate.created','exchange_rate',rate.id,outlier?{...rate,outlier}:rate,c);return rate;
  }));
 }
 updateExchangeRate(id:string,input:UpdateExchangeRateInput,actor:Actor){return this.db.transaction(async c=>{const before=await this.repo.getExchangeRate(id,input.legalEntityId,c);if(!before)throw new NotFoundException('Exchange rate not found for legal entity');let outlier=null;if(input.rate!==undefined){checkRateBounds(input.rate);outlier=await checkDeviation(this.repo,{legalEntityId:input.legalEntityId,fromCurrency:before.fromCurrency,toCurrency:before.toCurrency,rate:input.rate,effectiveDate:before.effectiveDate,confirmOutlier:input.confirmOutlier},c);}const {confirmOutlier:_ignored,...updateInput}=input;const updated=await this.repo.updateExchangeRate(id,{...before,...updateInput},actor,c);if(!updated)throw new ConflictException({message:'Exchange rate version conflict',serverVersion:before.version,serverSnapshot:before});await this.repo.audit(actor,input.legalEntityId,outlier?'exchange_rate.updated_outlier':'exchange_rate.updated','exchange_rate',id,outlier?{...updated,outlier}:updated,c,before);return updated;});}
 archiveExchangeRate(id:string,entity:string,version:number,actor:Actor){return this.updateExchangeRate(id,{legalEntityId:entity,expectedVersion:version,status:'archived'},actor);}
}
