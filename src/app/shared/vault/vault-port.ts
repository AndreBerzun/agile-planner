import { PlannerFiles } from './planner-files';

export type VaultConfig = {
  vaults: string[];
  active: string | null;
}

export abstract class VaultPort {
  abstract loadConfig(): Promise<VaultConfig>;

  abstract saveConfig(config: VaultConfig): Promise<void>;

  abstract pickVault(): Promise<string | null>;

  abstract readPlanner(vault: string): Promise<PlannerFiles>;

  abstract writeFile(vault: string, path: string, content: string): Promise<void>;

  abstract deleteFile(vault: string, path: string): Promise<void>;

  abstract watch(vault: string, onChange: () => void): void;
}
