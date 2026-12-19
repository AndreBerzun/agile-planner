import { inject, Injectable, NgZone } from '@angular/core';
import { FormBuilder, FormGroup } from '@angular/forms';
import { moveItemInArray } from '@angular/cdk/drag-drop';
import { debounceTime, Subscription } from 'rxjs';
import { v4 as uuidv4 } from 'uuid';
import { AppStateFormModel, createAppStateForm } from '../models/app-state.model';
import { createSprintForm, Sprint, sprintFromForm } from '../models/sprint.model';
import { createProjectForm, Project, ProjectFormModel, projectFromForm } from '../models/project.model';
import { closingWeek } from './sprint-week';
import { splitDone } from './story-syntax';
import { StorageService } from './storage.service';
import { VaultPort } from '../vault/vault-port';
import {
  backlogFile,
  canonicalFiles,
  currentSprintFile,
  filesFromProject,
  isSprintPath,
  PlannerFiles,
  projectFromFiles
} from '../vault/planner-files';

export const saveDelay = 300;

@Injectable({
  providedIn: 'root'
})
export class StateService {
  private readonly fb = inject(FormBuilder);
  private readonly vaults = inject(VaultPort);
  private readonly legacyStorage = inject(StorageService);
  private readonly zone = inject(NgZone);
  private readonly known = new Map<string, PlannerFiles>();
  private readonly saving = new Map<string, Subscription>();
  readonly root: FormGroup<AppStateFormModel> = createAppStateForm(this.fb, {activeProjectId: '', projects: []});
  legacyProjects: Project[] = [];

  get projects(): FormGroup<ProjectFormModel>[] {
    return this.root.controls.projects.controls;
  }

  get activeProjectId(): string {
    return this.root.controls.activeProjectId.value!;
  }

  get form(): FormGroup<ProjectFormModel> {
    return this.projects.find(project => project.controls.id.value === this.activeProjectId) ?? this.projects[0];
  }

  get project(): Project {
    return projectFromForm(this.form);
  }

  get sprints(): Sprint[] {
    return this.project.sprints;
  }

  async load(): Promise<void> {
    const config = await this.vaults.loadConfig();
    for (const vault of config.vaults) {
      await this.openVault(vault);
    }
    this.selectProject(config.active && config.vaults.includes(config.active) ? config.active : config.vaults[0] ?? '');
    this.legacyProjects = this.legacyStorage.loadState()?.projects ?? [];
  }

  selectProject(id: string): void {
    this.root.controls.activeProjectId.setValue(id);
    void this.saveConfig();
  }

  async addVault(): Promise<void> {
    const vault = await this.vaults.pickVault();
    if (!vault) return;
    if (!this.hasVault(vault)) {
      await this.openVault(vault);
      await this.saveProject(vault);
    }
    this.selectProject(vault);
  }

  async moveLegacyProject(project: Project): Promise<string | null> {
    const vault = await this.vaults.pickVault();
    if (!vault) return null;
    const existing = await this.vaults.readPlanner(vault);
    if (this.hasVault(vault) || Object.keys(existing).length > 0) {
      return `${vault} already has a planner`;
    }

    for (const [path, content] of Object.entries(filesFromProject(project))) {
      await this.vaults.writeFile(vault, path, content);
    }
    this.legacyStorage.removeProject(project.id);
    this.legacyProjects = this.legacyProjects.filter(legacy => legacy.id !== project.id);
    await this.openVault(vault);
    this.selectProject(vault);
    return null;
  }

  sortProjects(previousIndex: number, currentIndex: number): void {
    moveItemInArray(this.projects, previousIndex, currentIndex);
    this.root.controls.projects.updateValueAndValidity();
    void this.saveConfig();
  }

  removeActiveProject(): void {
    const vault = this.activeProjectId;
    const index = this.projects.indexOf(this.form);
    this.saving.get(vault)?.unsubscribe();
    this.saving.delete(vault);
    this.known.delete(vault);
    this.root.controls.projects.removeAt(index);
    this.selectProject(this.projects[Math.max(0, index - 1)]?.controls.id.value ?? '');
  }

  addSprint(): void {
    this.form.controls.sprints.insert(0, createSprintForm(this.fb, {id: uuidv4(), ...closingWeek(new Date())}));
  }

  removeSprint(id: string): void {
    const sprints = this.form.controls.sprints;
    const index = sprints.controls.findIndex(sprint => sprint.value.id === id);
    sprints.removeAt(index);
  }

  finishCurrentSprint(): void {
    const currentSprint = sprintFromForm(this.form.controls.currentSprint);
    const {done, open} = splitDone(currentSprint.rawInput ?? '');
    const finishedSprint = {...currentSprint, rawInput: done, ...closingWeek(new Date())};

    this.form.controls.sprints.insert(0, createSprintForm(this.fb, finishedSprint));
    this.form.controls.currentSprint.reset({id: uuidv4(), rawInput: open});
  }

  private hasVault(vault: string): boolean {
    return this.formOf(vault) !== undefined;
  }

  private formOf(vault: string): FormGroup<ProjectFormModel> | undefined {
    return this.projects.find(project => project.controls.id.value === vault);
  }

  private async openVault(vault: string): Promise<void> {
    const files = await this.vaults.readPlanner(vault);
    this.known.set(vault, presentOnly(canonicalFiles(vault, files), files));
    const form = createProjectForm(this.fb, projectFromFiles(vault, files));
    this.root.controls.projects.push(form);
    this.saving.set(vault, form.valueChanges
      .pipe(debounceTime(saveDelay))
      .subscribe(() => void this.saveProject(vault)));
    this.vaults.watch(vault, () => this.zone.run(() => void this.reloadVault(vault)));
  }

  private async saveProject(vault: string): Promise<void> {
    const form = this.formOf(vault);
    if (!form) return;
    const previous = this.known.get(vault) ?? {};
    const next = filesFromProject(projectFromForm(form));
    this.known.set(vault, next);

    for (const [path, content] of Object.entries(next)) {
      if (previous[path] !== content) await this.vaults.writeFile(vault, path, content);
    }
    for (const path of Object.keys(previous)) {
      if (!(path in next)) await this.vaults.deleteFile(vault, path);
    }
  }

  private async reloadVault(vault: string): Promise<void> {
    const form = this.formOf(vault);
    if (!form) return;
    const files = await this.vaults.readPlanner(vault);
    const previous = this.known.get(vault) ?? {};
    const next = presentOnly(canonicalFiles(vault, files), files);
    this.known.set(vault, next);
    const outside = projectFromFiles(vault, files);

    if (previous[backlogFile] !== next[backlogFile]) {
      form.patchValue({backlog: outside.backlog, startingVelocity: outside.startingVelocity});
    }
    if (previous[currentSprintFile] !== next[currentSprintFile]) {
      form.controls.currentSprint.patchValue({rawInput: outside.currentSprint.rawInput});
    }
    if (sprintFilesDiffer(previous, next)) {
      form.controls.sprints.clear();
      outside.sprints.forEach(sprint => form.controls.sprints.push(createSprintForm(this.fb, sprint)));
    }
  }

  private async saveConfig(): Promise<void> {
    const vaults = this.projects.map(project => project.controls.id.value!);
    await this.vaults.saveConfig({vaults, active: this.activeProjectId || null});
  }
}

function sprintFilesDiffer(previous: PlannerFiles, next: PlannerFiles): boolean {
  const paths = new Set([...Object.keys(previous), ...Object.keys(next)].filter(isSprintPath));
  return [...paths].some(path => previous[path] !== next[path]);
}

function presentOnly(canonical: PlannerFiles, onDisk: PlannerFiles): PlannerFiles {
  return Object.fromEntries(Object.entries(canonical).filter(([path]) => path in onDisk));
}
