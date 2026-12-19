import { TestBed } from '@angular/core/testing';
import { StateService, saveDelay } from './state.service';
import { VaultPort } from '../vault/vault-port';
import { MemoryVaultPort } from '../vault/memory-vault-port';
import { StorageService } from './storage.service';

const fisKarl = '/vaults/FisKarl';
const petFellows = '/vaults/PetFellows';

describe('StateService', () => {
  let vaults: MemoryVaultPort;
  let state: StateService;

  async function start(): Promise<void> {
    TestBed.configureTestingModule({providers: [{provide: VaultPort, useValue: vaults}]});
    state = TestBed.inject(StateService);
    await state.load();
  }

  function settle(milliseconds = saveDelay): Promise<void> {
    return jest.advanceTimersByTimeAsync(milliseconds);
  }

  beforeEach(() => {
    jest.useFakeTimers();
    localStorage.clear();
    vaults = new MemoryVaultPort();
  });

  afterEach(() => jest.useRealTimers());

  it('opens the vaults it was linked to, on the project last open', async () => {
    vaults.saveConfig({vaults: [fisKarl, petFellows], active: petFellows});
    vaults.writeFile(fisKarl, 'Backlog.md', '[1] Eval suite\n');

    await start();

    expect(state.projects.map(project => project.value.name)).toEqual(['FisKarl', 'PetFellows']);
    expect(state.project.name).toBe('PetFellows');
    state.selectProject(fisKarl);
    expect(state.project.backlog).toBe('[1] Eval suite');
  });

  it('links a picked vault and lays out its planner folder', async () => {
    await start();
    vaults.choose(fisKarl);

    await state.addVault();

    expect(state.project.name).toBe('FisKarl');
    expect(vaults.files(fisKarl)).toEqual({'Backlog.md': '', 'Current Sprint.md': ''});
  });

  it('remembers linked vaults and the open one for the next start', async () => {
    await start();
    vaults.choose(fisKarl, petFellows);
    await state.addVault();
    await state.addVault();

    expect(await vaults.loadConfig()).toEqual({vaults: [fisKarl, petFellows], active: petFellows});
  });

  it('writes an edit into the vault once typing pauses', async () => {
    vaults.saveConfig({vaults: [fisKarl], active: fisKarl});
    await start();

    state.form.controls.backlog.setValue('[2] Eval suite');
    await settle(saveDelay - 1);
    expect(vaults.files(fisKarl)['Backlog.md']).toBeUndefined();
    await settle(1);

    expect(vaults.files(fisKarl)['Backlog.md']).toBe('[2] Eval suite\n');
  });

  it('moves a sprint file when its start date changes', async () => {
    vaults.saveConfig({vaults: [fisKarl], active: fisKarl});
    vaults.writeFile(fisKarl, 'Sprints/2026-12-14.md', '---\nstart: 2026-12-14\n---\nx [1] Spike\n');
    await start();

    state.form.controls.sprints.at(0).controls.startDate!.setValue(new Date(2026, 11, 15));
    await settle();

    expect(Object.keys(vaults.files(fisKarl))).toEqual(['Backlog.md', 'Current Sprint.md', 'Sprints/2026-12-15.md']);
  });

  it('completes a sprint into its own file', async () => {
    vaults.saveConfig({vaults: [fisKarl], active: fisKarl});
    vaults.writeFile(fisKarl, 'Current Sprint.md', 'x [1] Done\n[2] Open\n');
    await start();

    state.finishCurrentSprint();
    await settle();

    const files = vaults.files(fisKarl);
    expect(files['Current Sprint.md']).toBe('[2] Open\n');
    expect(Object.entries(files).find(([path]) => path.startsWith('Sprints/'))?.[1]).toContain('x [1] Done\n');
  });

  it('shows a file edited outside the planner', async () => {
    vaults.saveConfig({vaults: [fisKarl], active: fisKarl});
    await start();

    vaults.edit(fisKarl, 'Current Sprint.md', '[0.5] Planner text from Claude\n');
    vaults.edit(fisKarl, 'Sprints/2026-12-07.md', '---\nstart: 2026-12-07\n---\nx [3] Earlier\n');
    await settle();

    expect(state.project.currentSprint.rawInput).toBe('[0.5] Planner text from Claude');
    expect(state.project.sprints.map(sprint => sprint.rawInput)).toEqual(['x [3] Earlier']);
  });

  it('leaves a hand-written file as it is until the planner changes it', async () => {
    vaults.saveConfig({vaults: [fisKarl], active: fisKarl});
    vaults.writeFile(fisKarl, 'Backlog.md', '---\ntags: planning\n---\n[1] One');
    await start();

    state.form.controls.currentSprint.controls.rawInput!.setValue('[1] Now');
    await settle();

    expect(vaults.files(fisKarl)['Backlog.md']).toBe('---\ntags: planning\n---\n[1] One');
  });

  it('unlinks a vault without touching its files', async () => {
    vaults.saveConfig({vaults: [fisKarl, petFellows], active: petFellows});
    vaults.writeFile(petFellows, 'Backlog.md', '[1] Keep me\n');
    await start();

    state.removeActiveProject();
    await settle();

    expect(state.projects.map(project => project.value.name)).toEqual(['FisKarl']);
    expect(vaults.files(petFellows)).toEqual({'Backlog.md': '[1] Keep me\n'});
  });

  describe('projects still in local storage', () => {
    const stored = {
      activeProjectId: 'p1',
      projects: [{id: 'p1', name: 'FisKarl', startingVelocity: 2, currentSprint: {id: 'c', rawInput: '[1] Now'}, backlog: '[3] Later', sprints: []}]
    };

    it('moves a project into a picked vault and out of local storage', async () => {
      localStorage.setItem('agile_planner_state', JSON.stringify(stored));
      await start();
      expect(state.legacyProjects.map(project => project.name)).toEqual(['FisKarl']);
      vaults.choose(fisKarl);

      const refusal = await state.moveLegacyProject(state.legacyProjects[0]);

      expect(refusal).toBeNull();
      expect(vaults.files(fisKarl)).toEqual({
        'Backlog.md': '---\nstarting_velocity: 2\n---\n[3] Later\n',
        'Current Sprint.md': '[1] Now\n'
      });
      expect(state.legacyProjects).toEqual([]);
      expect(TestBed.inject(StorageService).loadState()).toBeNull();
      expect(state.project.name).toBe('FisKarl');
    });

    it('refuses a vault that already has a planner and keeps the project stored', async () => {
      localStorage.setItem('agile_planner_state', JSON.stringify(stored));
      vaults.writeFile(fisKarl, 'Backlog.md', '[1] Already here\n');
      await start();
      vaults.choose(fisKarl);

      const refusal = await state.moveLegacyProject(state.legacyProjects[0]);

      expect(refusal).toBe('/vaults/FisKarl already has a planner');
      expect(vaults.files(fisKarl)).toEqual({'Backlog.md': '[1] Already here\n'});
      expect(state.legacyProjects.length).toBe(1);
    });
  });
});
