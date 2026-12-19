import { PlannerFiles } from './planner-files';
import { VaultConfig, VaultPort } from './vault-port';

export type PlannerBridge = {
  loadConfig(): Promise<VaultConfig>;
  saveConfig(config: VaultConfig): Promise<void>;
  pickVault(): Promise<string | null>;
  readPlanner(vault: string): Promise<PlannerFiles>;
  writeFile(vault: string, path: string, content: string): Promise<void>;
  deleteFile(vault: string, path: string): Promise<void>;
  watch(vault: string): Promise<void>;
  onChanged(listener: (vault: string) => void): void;
}

export class ElectronVaultPort extends VaultPort {
  private readonly listeners = new Map<string, () => void>();

  constructor(private readonly bridge: PlannerBridge) {
    super();
    bridge.onChanged(vault => this.listeners.get(vault)?.());
  }

  loadConfig(): Promise<VaultConfig> {
    return this.bridge.loadConfig();
  }

  saveConfig(config: VaultConfig): Promise<void> {
    return this.bridge.saveConfig(config);
  }

  pickVault(): Promise<string | null> {
    return this.bridge.pickVault();
  }

  readPlanner(vault: string): Promise<PlannerFiles> {
    return this.bridge.readPlanner(vault);
  }

  writeFile(vault: string, path: string, content: string): Promise<void> {
    return this.bridge.writeFile(vault, path, content);
  }

  deleteFile(vault: string, path: string): Promise<void> {
    return this.bridge.deleteFile(vault, path);
  }

  watch(vault: string, onChange: () => void): void {
    this.listeners.set(vault, onChange);
    void this.bridge.watch(vault);
  }
}
