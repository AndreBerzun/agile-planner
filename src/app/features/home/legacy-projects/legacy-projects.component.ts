import { Component, inject } from '@angular/core';
import { StateService } from '../../../shared/services/state.service';
import { Project } from '../../../shared/models/project.model';
import { RetroCardModule } from '../../../shared/ui/retro-card';

@Component({
  selector: 'app-legacy-projects',
  imports: [RetroCardModule],
  templateUrl: './legacy-projects.component.html'
})
export class LegacyProjectsComponent {
  readonly state = inject(StateService);

  async moveToVault(project: Project): Promise<void> {
    const refusal = await this.state.moveLegacyProject(project);
    if (refusal) alert(refusal);
  }
}
