const {contextBridge, ipcRenderer} = require('electron');

contextBridge.exposeInMainWorld('planner', {
  loadConfig: () => ipcRenderer.invoke('planner:load-config'),
  saveConfig: config => ipcRenderer.invoke('planner:save-config', config),
  pickVault: () => ipcRenderer.invoke('planner:pick-vault'),
  readPlanner: vault => ipcRenderer.invoke('planner:read', vault),
  writeFile: (vault, path, content) => ipcRenderer.invoke('planner:write', vault, path, content),
  deleteFile: (vault, path) => ipcRenderer.invoke('planner:delete', vault, path),
  watch: vault => ipcRenderer.invoke('planner:watch', vault),
  onChanged: listener => ipcRenderer.on('planner:changed', (_event, vault) => listener(vault))
});
