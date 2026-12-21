import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import type { Country, CreateCountryInput, CreateCurrencyInput, CreateExchangeRateInput, CreateUnitInput, Currency, ExchangeRate, UnitOfMeasure } from '@mou/contracts';
import { DatabaseService, Queryable } from '../database/database.service';
import type { Actor } from '../common/actor';
type Row=Record<string,unknown>;const iso=(v:unknown)=>v instanceof Date?v.toISOString():String(v);
const dateOnly=(v:unknown)=>v instanceof Date?v.toISOString().slice(0,10):String(v).slice(0,10);
@Injectable() export class ReferenceRepository{
 constructor(private readonly db:DatabaseService){}
 private q(c?:Queryable){return c??this.db;}
 async listCountries(){const{rows}=await this.db.query<Row>('SELECT * FROM countries ORDER BY code');return rows.map((r):Country=>({code:String(r.code),nameAr:String(r.name_ar),nameEn:String(r.name_en),status:r.status as Country['status'],version:Number(r.version),createdAt:iso(r.created_at),updatedAt:iso(r.updated_at)}));}
 async createCountry(input:CreateCountryInput,c?:Queryable){const{rows}=await this.q(c).query<Row>('INSERT INTO countries(code,name_ar,name_en,status) VALUES($1,$2,$3,$4) RETURNING *',[input.code.toUpperCase(),input.nameAr,input.nameEn,input.status??'active']);const r=rows[0];return{code:String(r.code),nameAr:String(r.name_ar),nameEn:String(r.name_en),status:r.status,version:Number(r.version),createdAt:iso(r.created_at),updatedAt:iso(r.updated_at)} as Country;}
 async listCurrencies(){const{rows}=await this.db.query<Row>('SELECT * FROM currencies ORDER BY code');return rows.map((r):Currency=>({code:String(r.code),nameAr:String(r.name_ar),nameEn:String(r.name_en),symbol:r.symbol?String(r.symbol):null,decimalPlaces:Number(r.decimal_places),status:r.status as Currency['status'],version:Number(r.version),createdAt:iso(r.created_at),updatedAt:iso(r.updated_at)}));}
 async createCurrency(input:CreateCurrencyInput,c?:Queryable){const{rows}=await this.q(c).query<Row>('INSERT INTO currencies(code,name_ar,name_en,symbol,decimal_places,status) VALUES($1,$2,$3,$4,$5,$6) RETURNING *',[input.code.toUpperCase(),input.nameAr,input.nameEn,input.symbol??null,input.decimalPlaces??2,input.status??'active']);const r=rows[0];return{code:String(r.code),nameAr:String(r.name_ar),nameEn:String(r.name_en),symbol:r.symbol?String(r.symbol):null,decimalPlaces:Number(r.decimal_places),status:r.status,version:Number(r.version),createdAt:iso(r.created_at),updatedAt:iso(r.updated_at)} as Currency;}
 async listUnits(){const{rows}=await this.db.query<Row>('SELECT * FROM units_of_measure ORDER BY category,code');return rows.map((r):UnitOfMeasure=>({id:String(r.id),code:String(r.code),nameAr:String(r.name_ar),nameEn:String(r.name_en),symbol:String(r.symbol),category:String(r.category),status:r.status as UnitOfMeasure['status'],version:Number(r.version),createdAt:iso(r.created_at),updatedAt:iso(r.updated_at)}));}
 async createUnit(input:CreateUnitInput,c?:Queryable){const{rows}=await this.q(c).query<Row>('INSERT INTO units_of_measure(id,code,name_ar,name_en,symbol,category,status) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *',[input.id??randomUUID(),input.code,input.nameAr,input.nameEn,input.symbol,input.category,input.status??'active']);const r=rows[0];return{id:String(r.id),code:String(r.code),nameAr:String(r.name_ar),nameEn:String(r.name_en),symbol:String(r.symbol),category:String(r.category),status:r.status,version:Number(r.version),createdAt:iso(r.created_at),updatedAt:iso(r.updated_at)} as UnitOfMeasure;}
 async listExchangeRates(entity:string){const{rows}=await this.db.query<Row>('SELECT * FROM exchange_rates WHERE legal_entity_id=$1 ORDER BY effective_date DESC,from_currency,to_currency',[entity]);return rows.map(r=>this.mapRate(r));}
 async createExchangeRate(input:CreateExchangeRateInput,actor:Actor,c?:Queryable){
  const checks=await this.q(c).query<Row>(`SELECT
    EXISTS(SELECT 1 FROM legal_entities WHERE id=$1) AS entity_ok,
    EXISTS(SELECT 1 FROM currencies WHERE code=$2) AS from_ok,
    EXISTS(SELECT 1 FROM currencies WHERE code=$3) AS to_ok`,[input.legalEntityId,input.fromCurrency.toUpperCase(),input.toCurrency.toUpperCase()]);
  if(!checks.rows[0].entity_ok||!checks.rows[0].from_ok||!checks.rows[0].to_ok)return null;
  const{rows}=await this.q(c).query<Row>(`INSERT INTO exchange_rates(id,legal_entity_id,from_currency,to_currency,rate,effective_date,source,status,created_by,updated_by)
   VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$9) RETURNING *`,
   [input.id??randomUUID(),input.legalEntityId,input.fromCurrency.toUpperCase(),input.toCurrency.toUpperCase(),input.rate,input.effectiveDate,input.source??'manual',input.status??'active',actor.id]);
  return rows[0]?this.mapRate(rows[0]):null;
 }
 private mapRate(r:Row):ExchangeRate{return{id:String(r.id),legalEntityId:String(r.legal_entity_id),fromCurrency:String(r.from_currency),toCurrency:String(r.to_currency),rate:Number(r.rate),effectiveDate:dateOnly(r.effective_date),source:String(r.source),status:r.status as ExchangeRate['status'],version:Number(r.version),createdAt:iso(r.created_at),updatedAt:iso(r.updated_at)};}
 async audit(actor:Actor,entity:string|null,action:string,type:string,id:string,after:unknown,c?:Queryable){
  if(!entity)return;
  await this.q(c).query(`INSERT INTO audit_events(id,legal_entity_id,actor_id,actor_role,action,entity_type,entity_id,after_snapshot) VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,[randomUUID(),entity,actor.id,actor.role,action,type,id,JSON.stringify(after)]);
 }
}
