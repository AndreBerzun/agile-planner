import { FormArray, FormBuilder, FormControl, FormGroup } from '@angular/forms';
import { createProjectForm, Project, ProjectFormModel } from './project.model';

export type AppState = {
  activeProjectId: string;
  projects: Project[];
}

export type AppStateFormModel = {
  activeProjectId: FormControl<string | null>;
  projects: FormArray<FormGroup<ProjectFormModel>>;
}

export function createAppStateForm(fb: FormBuilder, state: AppState): FormGroup<AppStateFormModel> {
  return fb.group<AppStateFormModel>({
    activeProjectId: fb.control(state.activeProjectId),
    projects: fb.array(state.projects.map(project => createProjectForm(fb, project)))
  });
}

export type Story = {
  title: string;
  points: number;
  done: boolean;
}
