import { format, isValid, parseISO } from 'date-fns';
import { v4 as uuidv4 } from 'uuid';
import { Project } from '../models/project.model';
import { Sprint } from '../models/sprint.model';

export type PlannerFiles = Record<string, string>;

export const backlogFile = 'Backlog.md';
export const currentSprintFile = 'Current Sprint.md';
export const sprintsFolder = 'Sprints';

const startingVelocityProperty = 'starting_velocity';
const undatedSprintName = 'Undated';
const propertyDate = 'yyyy-MM-dd';

type Properties = Record<string, string>;

type MarkdownDocument = {
  properties: Properties;
  body: string;
}

export function filesFromProject(project: Project): PlannerFiles {
  const files: PlannerFiles = {
    [backlogFile]: renderDocument({properties: backlogProperties(project), body: project.backlog}),
    [currentSprintFile]: renderDocument({properties: {}, body: project.currentSprint.rawInput ?? ''})
  };
  for (const sprint of project.sprints) {
    files[freeSprintPath(files, sprint)] = renderDocument({properties: sprintProperties(sprint), body: sprint.rawInput ?? ''});
  }
  return files;
}

export function projectFromFiles(vault: string, files: PlannerFiles): Project {
  const backlog = parseDocument(files[backlogFile] ?? '');
  const currentSprint = parseDocument(files[currentSprintFile] ?? '');
  return {
    id: vault,
    name: vaultName(vault),
    startingVelocity: Number(backlog.properties[startingVelocityProperty]) || 0,
    currentSprint: {id: uuidv4(), rawInput: currentSprint.body},
    backlog: backlog.body,
    sprints: Object.keys(files)
      .filter(isSprintPath)
      .map(path => sprintFromDocument(parseDocument(files[path])))
      .sort(newestFirst)
  };
}

export function canonicalFiles(vault: string, files: PlannerFiles): PlannerFiles {
  return filesFromProject(projectFromFiles(vault, files));
}

export function isSprintPath(path: string): boolean {
  return new RegExp(`^${sprintsFolder}/[^/]+\\.md$`).test(path);
}

export function vaultName(vault: string): string {
  return vault.split(/[\\/]/).filter(segment => segment !== '').pop() ?? vault;
}

export function toDate(value: unknown): Date | undefined {
  if (value === null || value === undefined || value === '') return undefined;
  const date = value instanceof Date ? value : new Date(typeof value === 'string' ? value : Number(value));
  return isValid(date) ? date : undefined;
}

function backlogProperties(project: Project): Properties {
  return project.startingVelocity > 0 ? {[startingVelocityProperty]: String(project.startingVelocity)} : {};
}

function sprintProperties(sprint: Sprint): Properties {
  const properties: Properties = {};
  const start = toDate(sprint.startDate);
  const end = toDate(sprint.endDate);
  if (start) properties['start'] = format(start, propertyDate);
  if (end) properties['end'] = format(end, propertyDate);
  return properties;
}

function sprintFromDocument(document: MarkdownDocument): Sprint {
  return {
    id: uuidv4(),
    startDate: propertyToDate(document.properties['start']),
    endDate: propertyToDate(document.properties['end']),
    rawInput: document.body
  };
}

function propertyToDate(value: string | undefined): Date | undefined {
  if (!value) return undefined;
  const date = parseISO(value);
  return isValid(date) ? date : undefined;
}

function freeSprintPath(files: PlannerFiles, sprint: Sprint): string {
  const start = toDate(sprint.startDate);
  const name = start ? format(start, propertyDate) : undatedSprintName;
  let path = `${sprintsFolder}/${name}.md`;
  for (let copy = 2; path in files; copy++) {
    path = `${sprintsFolder}/${name} ${copy}.md`;
  }
  return path;
}

function newestFirst(left: Sprint, right: Sprint): number {
  return (right.startDate?.getTime() ?? -Infinity) - (left.startDate?.getTime() ?? -Infinity) || 0;
}

function renderDocument(document: MarkdownDocument): string {
  const body = document.body === '' ? '' : `${document.body}\n`;
  const entries = Object.entries(document.properties);
  if (entries.length === 0) return body;
  return `---\n${entries.map(([key, value]) => `${key}: ${value}`).join('\n')}\n---\n${body}`;
}

function parseDocument(content: string): MarkdownDocument {
  const text = content.replace(/\r\n/g, '\n');
  const frontmatter = text.match(/^---\n([\s\S]*?)\n?---(?:\n|$)/);
  const body = frontmatter ? text.slice(frontmatter[0].length) : text;
  return {
    properties: frontmatter ? parseProperties(frontmatter[1]) : {},
    body: body.replace(/\n$/, '')
  };
}

function parseProperties(block: string): Properties {
  const properties: Properties = {};
  for (const line of block.split('\n')) {
    const match = line.match(/^([^:#\s][^:]*):\s*(.*)$/);
    if (match) properties[match[1].trim()] = match[2].trim().replace(/^["']|["']$/g, '');
  }
  return properties;
}
