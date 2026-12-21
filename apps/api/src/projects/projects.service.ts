import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { CreateProjectInput, CreateSiteInput, UpdateProjectInput, UpdateSiteInput } from '@mou/contracts';
import { DatabaseService, Queryable } from '../database/database.service';
import { ProjectsRepository } from './projects.repository';
import type { Actor } from '../common/actor';

@Injectable()
export class ProjectsService {
  constructor(private readonly repo: ProjectsRepository, private readonly db: DatabaseService) {}
  listLegalEntities() { return this.repo.listLegalEntities(); }
  listBranches() { return this.repo.listBranches(); }
  listProjects(search?: string, status?: string) { return this.repo.listProjects(search, status); }
  async getProject(id: string) { const p = await this.repo.getProject(id); if (!p) throw new NotFoundException('Project not found'); return p; }
  async createProject(input: CreateProjectInput, actor: Actor, client?: Queryable) {
    const run = async (c?: Queryable) => { const p = await this.repo.createProject(input, actor, c); await this.repo.audit(actor,'project.created','project',p.id,null,p,c); return p; };
    return client ? run(client) : this.db.transaction(run);
  }
  async updateProject(id: string, input: UpdateProjectInput, actor: Actor, client?: Queryable) {
    const run = async (c?: Queryable) => {
      const before = await this.repo.getProject(id, c); if (!before) throw new NotFoundException('Project not found');
      const merged: UpdateProjectInput = { ...before, ...input, branchId: input.branchId === undefined ? before.branchId : input.branchId,
        startDate: input.startDate === undefined ? before.startDate : input.startDate,
        plannedEndDate: input.plannedEndDate === undefined ? before.plannedEndDate : input.plannedEndDate,
        managerName: input.managerName === undefined ? before.managerName : input.managerName };
      const updated = await this.repo.updateProject(id, merged, actor, c);
      if (!updated) throw new ConflictException({ message: 'Project version conflict', serverVersion: before.version, serverSnapshot: before });
      await this.repo.audit(actor,'project.updated','project',id,before,updated,c); return updated;
    };
    return client ? run(client) : this.db.transaction(run);
  }
  async archiveProject(id: string, expectedVersion: number, actor: Actor) {
    return this.updateProject(id, { expectedVersion, status: 'archived' }, actor);
  }
  async listSites(projectId: string) { await this.getProject(projectId); return this.repo.listSites(projectId); }
  async getSite(id: string) { const s = await this.repo.getSite(id); if (!s) throw new NotFoundException('Site not found'); return s; }
  async createSite(input: CreateSiteInput, actor: Actor, client?: Queryable) {
    const run = async (c?: Queryable) => { const s = await this.repo.createSite(input, actor, c); await this.repo.audit(actor,'site.created','site',s.id,null,s,c); return s; };
    return client ? run(client) : this.db.transaction(run);
  }
  async updateSite(id: string, input: UpdateSiteInput, actor: Actor, client?: Queryable) {
    const run = async (c?: Queryable) => {
      const before = await this.repo.getSite(id, c); if (!before) throw new NotFoundException('Site not found');
      const merged: UpdateSiteInput = { ...before, ...input,
        address: input.address === undefined ? before.address : input.address,
        latitude: input.latitude === undefined ? before.latitude : input.latitude,
        longitude: input.longitude === undefined ? before.longitude : input.longitude };
      const updated = await this.repo.updateSite(id, merged, actor, c);
      if (!updated) throw new ConflictException({ message: 'Site version conflict', serverVersion: before.version, serverSnapshot: before });
      await this.repo.audit(actor,'site.updated','site',id,before,updated,c); return updated;
    };
    return client ? run(client) : this.db.transaction(run);
  }
}
