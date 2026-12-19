import { canonicalFiles, filesFromProject, projectFromFiles, vaultName } from './planner-files';
import { Project } from '../models/project.model';

const vault = '/home/andre/Documents/FisKarl';

function project(overrides: Partial<Project> = {}): Project {
  return {
    id: vault,
    name: 'FisKarl',
    startingVelocity: 0,
    currentSprint: {id: 'current', rawInput: '## Eval\n[1] Scan receipts'},
    backlog: '## Data store\n[0.5] Sync spike',
    sprints: [],
    ...overrides
  };
}

describe('planner files', () => {
  it('writes the backlog and the current sprint as plain markdown', () => {
    expect(filesFromProject(project())).toEqual({
      'Backlog.md': '## Data store\n[0.5] Sync spike\n',
      'Current Sprint.md': '## Eval\n[1] Scan receipts\n'
    });
  });

  it('keeps the starting velocity as a property of the backlog', () => {
    expect(filesFromProject(project({startingVelocity: 4.5}))['Backlog.md'])
      .toBe('---\nstarting_velocity: 4.5\n---\n## Data store\n[0.5] Sync spike\n');
  });

  it('names each past sprint after its start date', () => {
    const files = filesFromProject(project({
      sprints: [{id: 's1', startDate: new Date(2026, 11, 14), endDate: new Date(2026, 11, 20), rawInput: 'x [1] Spike'}]
    }));

    expect(files['Sprints/2026-12-14.md']).toBe('---\nstart: 2026-12-14\nend: 2026-12-20\n---\nx [1] Spike\n');
  });

  it('accepts sprint dates the date picker hands over as moments', () => {
    const moment = {valueOf: () => new Date(2026, 11, 7).getTime()};
    const files = filesFromProject(project({sprints: [{id: 's1', startDate: moment as unknown as Date}]}));

    expect(Object.keys(files)).toContain('Sprints/2026-12-07.md');
  });

  it('numbers sprints that share a start date and files undated ones apart', () => {
    const start = new Date(2026, 11, 14);
    const files = filesFromProject(project({
      sprints: [{id: 'a', startDate: start}, {id: 'b', startDate: start}, {id: 'c'}]
    }));

    expect(Object.keys(files)).toEqual(expect.arrayContaining(['Sprints/2026-12-14.md', 'Sprints/2026-12-14 2.md', 'Sprints/Undated.md']));
  });

  it('reads a vault back into the project it was written from', () => {
    const written = project({
      startingVelocity: 3,
      sprints: [
        {id: 'old', startDate: new Date(2026, 11, 7), endDate: new Date(2026, 11, 13), rawInput: 'x [2] Old'},
        {id: 'new', startDate: new Date(2026, 11, 14), endDate: new Date(2026, 11, 20), rawInput: 'x [1] New'}
      ]
    });

    const read = projectFromFiles(vault, filesFromProject(written));

    expect(read.name).toBe('FisKarl');
    expect(read.startingVelocity).toBe(3);
    expect(read.backlog).toBe(written.backlog);
    expect(read.currentSprint.rawInput).toBe(written.currentSprint.rawInput);
    expect(read.sprints.map(sprint => [sprint.rawInput, sprint.startDate, sprint.endDate])).toEqual([
      ['x [1] New', new Date(2026, 11, 14), new Date(2026, 11, 20)],
      ['x [2] Old', new Date(2026, 11, 7), new Date(2026, 11, 13)]
    ]);
  });

  it('reads files an editor saved with Windows line endings and quoted properties', () => {
    const read = projectFromFiles(vault, {
      'Backlog.md': '---\r\nstarting_velocity: "2"\r\ntags: planning\r\n---\r\n[1] One\r\n',
      'Sprints/whatever.md': "---\nstart: '2026-12-14'\n---\nx [1] Done\n"
    });

    expect(read.startingVelocity).toBe(2);
    expect(read.backlog).toBe('[1] One');
    expect(read.sprints[0].startDate).toEqual(new Date(2026, 11, 14));
  });

  it('starts an empty project for a vault without a planner', () => {
    const read = projectFromFiles(vault, {});

    expect(read).toEqual(expect.objectContaining({backlog: '', startingVelocity: 0, sprints: []}));
    expect(read.currentSprint.rawInput).toBe('');
  });

  it('ignores files outside the planner convention', () => {
    expect(projectFromFiles(vault, {'Notes.md': '[5] Stray', 'Sprints/old/2026-01-01.md': 'x [1] Deep'}).sprints).toEqual([]);
  });

  it('rewrites hand-made files in the planner own form', () => {
    expect(canonicalFiles(vault, {'Backlog.md': '[1] One'})).toEqual({'Backlog.md': '[1] One\n', 'Current Sprint.md': ''});
  });

  it('names a project after its vault folder', () => {
    expect(vaultName('/home/andre/Documents/PetFellows/')).toBe('PetFellows');
  });
});
