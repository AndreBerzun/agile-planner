import { TestBed } from '@angular/core/testing';
import { StorageService } from './storage.service';

describe('StorageService', () => {
  let service: StorageService;
  const legacyState = {
    currentSprint: null,
    sprints: [{id: 's1', startDate: '2026-09-20T22:00:00.000Z', endDate: '2026-09-26T22:00:00.000Z', rawInput: '[1] Done'}],
    backlogs: [{id: 'b1', rawInput: '# One', expanded: true}, {id: 'b2', rawInput: '# Two', expanded: false}],
    storyAttic: 'Attic'
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [StorageService]
    });
    service = TestBed.inject(StorageService);
    localStorage.clear();
  });

  it('should return null without saved state', () => {
    expect(service.loadState()).toBeNull();
  });

  it('should migrate a saved legacy state into one project', () => {
    localStorage.setItem('agile_planner_state', JSON.stringify(legacyState));

    const state = service.loadState()!;

    expect(state.projects.length).toBe(1);
    expect(state.activeProjectId).toBe(state.projects[0].id);
    expect(state.projects[0].currentSprint.id).toBeTruthy();
    expect(state.projects[0].backlog).toBe('# One\n\n# Two\n\nAttic');
    expect(state.projects[0].sprints[0].startDate).toEqual(new Date('2026-09-20T22:00:00.000Z'));
  });

  it('should drop a moved project and keep the others', () => {
    localStorage.setItem('agile_planner_state', JSON.stringify({
      activeProjectId: 'a',
      projects: [{id: 'a', name: 'A', sprints: []}, {id: 'b', name: 'B', sprints: []}]
    }));

    service.removeProject('a');

    expect(service.loadState()!.projects.map(project => project.name)).toEqual(['B']);
  });

  it('should forget local storage once the last project moved', () => {
    localStorage.setItem('agile_planner_state', JSON.stringify(legacyState));

    service.removeProject(service.loadState()!.projects[0].id);

    expect(service.loadState()).toBeNull();
  });
});
