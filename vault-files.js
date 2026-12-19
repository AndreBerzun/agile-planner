const fs = require('fs/promises');
const {watch} = require('fs');
const path = require('path');

const plannerFolder = 'Planner';
const sprintsFolder = 'Sprints';
const plannerFiles = ['Backlog.md', 'Current Sprint.md'];
const changeDelay = 200;

function plannerPath(vault, relativePath = '') {
  const root = path.resolve(vault, plannerFolder);
  const target = path.resolve(root, relativePath);
  if (target !== root && !target.startsWith(root + path.sep)) {
    throw new Error(`${relativePath} lies outside the planner folder`);
  }
  return target;
}

async function readIfPresent(file) {
  try {
    return await fs.readFile(file, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return undefined;
    throw error;
  }
}

async function namesIn(folder) {
  try {
    return await fs.readdir(folder);
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}

async function readPlanner(vault) {
  const files = {};
  for (const name of plannerFiles) {
    const content = await readIfPresent(plannerPath(vault, name));
    if (content !== undefined) files[name] = content;
  }
  for (const name of (await namesIn(plannerPath(vault, sprintsFolder))).filter(name => name.endsWith('.md'))) {
    const relativePath = `${sprintsFolder}/${name}`;
    const content = await readIfPresent(plannerPath(vault, relativePath));
    if (content !== undefined) files[relativePath] = content;
  }
  return files;
}

async function writePlannerFile(vault, relativePath, content) {
  const target = plannerPath(vault, relativePath);
  await fs.mkdir(path.dirname(target), {recursive: true});
  const staged = `${target}.${process.pid}.tmp`;
  await fs.writeFile(staged, content, 'utf8');
  await fs.rename(staged, target);
}

async function deletePlannerFile(vault, relativePath) {
  await fs.rm(plannerPath(vault, relativePath), {force: true});
}

async function watchPlanner(vault, onChange) {
  const folder = plannerPath(vault);
  await fs.mkdir(folder, {recursive: true});
  let pending;
  return watch(folder, {recursive: true}, (_event, name) => {
    if (name && name.endsWith('.tmp')) return;
    clearTimeout(pending);
    pending = setTimeout(onChange, changeDelay);
  });
}

module.exports = {readPlanner, writePlannerFile, deletePlannerFile, watchPlanner};
