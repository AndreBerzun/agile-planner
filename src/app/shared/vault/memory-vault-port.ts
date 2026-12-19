import { PlannerFiles } from './planner-files';
import { VaultConfig, VaultPort } from './vault-port';

export class MemoryVaultPort extends VaultPort {
  private config: VaultConfig = {vaults: [], active: null};
  private readonly planners = new Map<string, PlannerFiles>();
  private readonly listeners = new Map<string, () => void>();
  private pickedVaults: string[] = [];

  constructor(private readonly vaultNamer: () => string = () => `Vault ${Date.now()}`) {
    super();
  }

  async loadConfig(): Promise<VaultConfig> {
    return {vaults: [...this.config.vaults], active: this.config.active};
  }

  async saveConfig(config: VaultConfig): Promise<void> {
    this.config = {vaults: [...config.vaults], active: config.active};
  }

  async pickVault(): Promise<string | null> {
    return this.pickedVaults.shift() ?? this.vaultNamer();
  }

  async readPlanner(vault: string): Promise<PlannerFiles> {
    return {...this.planners.get(vault)};
  }

  async writeFile(vault: string, path: string, content: string): Promise<void> {
    this.planners.set(vault, {...this.planners.get(vault), [path]: content});
  }

  async deleteFile(vault: string, path: string): Promise<void> {
    const files = {...this.planners.get(vault)};
    delete files[path];
    this.planners.set(vault, files);
  }

  watch(vault: string, onChange: () => void): void {
    this.listeners.set(vault, onChange);
  }

  choose(...vaults: string[]): void {
    this.pickedVaults = vaults;
  }

  files(vault: string): PlannerFiles {
    return {...this.planners.get(vault)};
  }

  edit(vault: string, path: string, content: string): void {
    this.planners.set(vault, {...this.planners.get(vault), [path]: content});
    this.listeners.get(vault)?.();
  }
}
