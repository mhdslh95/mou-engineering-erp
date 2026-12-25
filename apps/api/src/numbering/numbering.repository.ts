import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import type { CreateNumberingRuleInput, NumberingRule, UpdateNumberingRuleInput } from '@mou/contracts';
import { DatabaseService, Queryable } from '../database/database.service';
import type { Actor } from '../common/actor';
type Row=Record<string,unknown>;const iso=(v:unknown)=>v instanceof Date?v.toISOString():String(v);
@Injectable() export class NumberingRepository{
 constructor(private readonly db:DatabaseService){}
 private q(c?:Queryable){return c??this.db;}
 private map(r:Row):NumberingRule{return{id:String(r.id),legalEntityId:String(r.legal_entity_id),projectId:r.project_id?String(r.project_id):null,documentType:r.document_type as NumberingRule['documentType'],prefix:String(r.prefix),padding:Number(r.padding),nextValue:Number(r.next_value),resetPeriod:r.reset_period as NumberingRule['resetPeriod'],status:r.status as NumberingRule['status'],version:Number(r.version),createdAt:iso(r.created_at),updatedAt:iso(r.updated_at)};}
 async validateScope(input:{legalEntityId:string;projectId?:string|null},c?:Queryable){const{rows}=await this.q(c).query<Row>(`SELECT EXISTS(SELECT 1 FROM legal_entities WHERE id=$1) entity_ok,($2::uuid IS NULL OR EXISTS(SELECT 1 FROM projects WHERE id=$2 AND legal_entity_id=$1)) project_ok`,[input.legalEntityId,input.projectId??null]);return Boolean(rows[0].entity_ok&&rows[0].project_ok);}
 async list(entity:string){const{rows}=await this.db.query<Row>('SELECT * FROM numbering_rules WHERE legal_entity_id=$1 ORDER BY document_type,prefix',[entity]);return rows.map(r=>this.map(r));}
 async get(id:string,entity:string,c?:Queryable){const{rows}=await this.q(c).query<Row>('SELECT * FROM numbering_rules WHERE id=$1 AND legal_entity_id=$2',[id,entity]);return rows[0]?this.map(rows[0]):null;}
 async create(input:CreateNumberingRuleInput,actor:Actor,c?:Queryable){if(!await this.validateScope(input,c))return null;const{rows}=await this.q(c).query<Row>(`INSERT INTO numbering_rules(id,legal_entity_id,project_id,document_type,prefix,padding,next_value,reset_period,status,created_by,updated_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$10) RETURNING *`,[input.id??randomUUID(),input.legalEntityId,input.projectId??null,input.documentType,input.prefix,input.padding??6,input.nextValue??1,input.resetPeriod??'never',input.status??'active',actor.id]);return this.map(rows[0]);}
 async update(id:string,input:UpdateNumberingRuleInput,actor:Actor,c?:Queryable){if(!await this.validateScope(input,c))return 'invalid-scope' as const;const{rows}=await this.q(c).query<Row>(`UPDATE numbering_rules SET project_id=$2,document_type=COALESCE($3,document_type),prefix=COALESCE($4,prefix),padding=COALESCE($5,padding),reset_period=COALESCE($6,reset_period),status=COALESCE($7,status),version=version+1,updated_by=$8,updated_at=now() WHERE id=$1 AND legal_entity_id=$9 AND version=$10 RETURNING *`,[id,input.projectId??null,input.documentType??null,input.prefix??null,input.padding??null,input.resetPeriod??null,input.status??null,actor.id,input.legalEntityId,input.expectedVersion]);return rows[0]?this.map(rows[0]):null;}
 async ensureDefaults(entity:string,c?:Queryable){
   const defaults:[string,string][]=[['purchase_request','PR-{YYYY}-'],['purchase_order','PO-{YYYY}-'],['purchase_order_receipt','GR-{YYYY}-']];
   for(const[documentType,prefix]of defaults){
     await this.q(c).query(`INSERT INTO numbering_rules(id,legal_entity_id,project_id,document_type,prefix,padding,next_value,reset_period,status,created_by,updated_by)
       SELECT $1,$2,NULL,$3,$4,4,1,'yearly','active','system','system'
       WHERE NOT EXISTS (SELECT 1 FROM numbering_rules WHERE legal_entity_id=$2 AND document_type=$3 AND project_id IS NULL)`,
       [randomUUID(),entity,documentType,prefix]);
   }
 }
 async generate(id:string,entity:string,c?:Queryable){
   const year=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Cairo',year:'numeric'}).format(new Date());
   const{rows}=await this.q(c).query<Row>(`UPDATE numbering_rules SET
     next_value=CASE WHEN reset_period='yearly' AND last_period IS DISTINCT FROM $3 THEN 2 ELSE next_value+1 END,
     last_period=CASE WHEN reset_period='yearly' THEN $3 ELSE last_period END,
     updated_at=now()
     WHERE id=$1 AND legal_entity_id=$2 AND status='active'
     RETURNING *,CASE WHEN reset_period='yearly' AND last_period IS DISTINCT FROM $3 THEN 1 ELSE next_value - 1 END AS generated_value`,[id,entity,year]);
   if(!rows[0])return null;const rule=this.map(rows[0]);const value=Number(rows[0].generated_value);
   return{rule,value,formatted:`${rule.prefix.replace('{YYYY}',year)}${String(value).padStart(rule.padding,'0')}`};
 }
 async audit(actor:Actor,entity:string,action:string,id:string,before:unknown,after:unknown,c?:Queryable){await this.q(c).query(`INSERT INTO audit_events(id,legal_entity_id,actor_id,actor_role,action,entity_type,entity_id,before_snapshot,after_snapshot) VALUES($1,$2,$3,$4,$5,'numbering_rule',$6,$7,$8)`,[randomUUID(),entity,actor.id,actor.role,action,id,before?JSON.stringify(before):null,JSON.stringify(after)]);}
}
