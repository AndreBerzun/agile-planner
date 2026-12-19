import { Component } from '@angular/core';
import { StateService } from '../../../shared/services/state.service';

@Component({
  selector: 'app-storage',
  imports: [],
  templateUrl: './storage.component.html'
})
export class StorageComponent {
  constructor(private readonly state: StateService) {
  }

  removeProject(): void {
    if (confirm(`Remove ${this.state.project.name} from the planner? Its files stay in the vault.`)) {
      this.state.removeActiveProject();
    }
  }
}
