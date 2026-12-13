import { useState } from 'react';
import type { Brief } from '../engine/types';
import {
  buildExportFilename,
  exportBriefToMarkdown,
  exportBriefToText,
  exportProjectToJson,
  triggerFileDownload,
} from '../storage/export';
import type { ProjectRecord } from '../storage/migrate';

export interface ProjectListProps {
  projects: ProjectRecord[];
  activeProjectId: string | null;
  currentBrief: Brief | null;
  onCreateProject: (name: string) => void;
  onSelectProject: (projectId: string) => void;
  onRenameProject: (projectId: string, newName: string) => void;
  onDeleteProject: (projectId: string) => void;
  onImportProjectJson: (jsonText: string) => void;
  onClearAll: () => void;
  onNotify: (message: string) => void;
  onClose?: () => void;
}

function readFileText(file: File): Promise<string> {
  if (typeof file.text === 'function') {
    return file.text();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('Unable to read selected file.'));
    reader.readAsText(file);
  });
}

export function ProjectList({
  projects,
  activeProjectId,
  currentBrief,
  onCreateProject,
  onSelectProject,
  onRenameProject,
  onDeleteProject,
  onImportProjectJson,
  onClearAll,
  onNotify,
  onClose,
}: ProjectListProps) {
  const [newProjectName, setNewProjectName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const activeProject = projects.find((p) => p.id === activeProjectId) ?? null;
  const exportTarget = currentBrief ?? activeProject?.brief ?? null;

  function handleCreateSubmit(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = newProjectName.trim();
    if (!trimmed) {
      return;
    }
    onCreateProject(trimmed);
    setNewProjectName('');
  }

  function startRename(project: ProjectRecord) {
    setEditingId(project.id);
    setRenameValue(project.name);
  }

  function submitRename(projectId: string) {
    const trimmed = renameValue.trim();
    if (trimmed) {
      onRenameProject(projectId, trimmed);
    }
    setEditingId(null);
    setRenameValue('');
  }

  function handleExportTxt() {
    if (!exportTarget) {
      onNotify('Generate a brief before exporting.');
      return;
    }
    const content = exportBriefToText(exportTarget);
    const filename = buildExportFilename(activeProject?.name ?? exportTarget.name, 'txt');
    triggerFileDownload(filename, content, 'text/plain;charset=utf-8');
    onNotify(`Exported ${filename}`);
  }

  function handleExportMd() {
    if (!exportTarget) {
      onNotify('Generate a brief before exporting.');
      return;
    }
    const content = exportBriefToMarkdown(exportTarget);
    const filename = buildExportFilename(activeProject?.name ?? exportTarget.name, 'md');
    triggerFileDownload(filename, content, 'text/markdown;charset=utf-8');
    onNotify(`Exported ${filename}`);
  }

  function handleExportJson() {
    if (!activeProject && !exportTarget) {
      onNotify('No project data to export.');
      return;
    }
    const target = activeProject ?? exportTarget!;
    const content = exportProjectToJson(target);
    const filename = buildExportFilename(activeProject?.name ?? exportTarget?.name, 'json');
    triggerFileDownload(filename, content, 'application/json;charset=utf-8');
    onNotify(`Exported ${filename}`);
  }

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }
    try {
      const text = await readFileText(file);
      onImportProjectJson(text);
    } catch {
      onNotify('Unable to read the selected JSON file.');
    }
  }

  return (
    <section className="panel" aria-labelledby="projects-heading">
      {onClose ? (
        <div className="drawer-top-bar">
          <h2 id="projects-heading" className="drawer-title">
            Projects, Export &amp; Data
          </h2>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onClose}
            aria-label="Close projects drawer"
          >
            Close
          </button>
        </div>
      ) : (
        <div className="panel-header">
          <h2 id="projects-heading" className="panel-title">
            Projects, Export &amp; Data
          </h2>
        </div>
      )}

      <div className="panel-header" style={{ marginTop: onClose ? '12px' : 0 }}>
        <div className="item-card-actions">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleExportTxt}
            disabled={!exportTarget}
          >
            Export .txt
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleExportMd}
            disabled={!exportTarget}
          >
            Export .md
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleExportJson}
            disabled={!activeProject && !exportTarget}
          >
            Export .json
          </button>
          <label className="btn btn-secondary btn-sm file-import-label">
            Import .json
            <input
              type="file"
              accept=".json,application/json"
              className="sr-only"
              aria-label="Import project JSON"
              onChange={(e) => void handleFileChange(e)}
            />
          </label>
        </div>
      </div>

      <form className="inline-add-form" onSubmit={handleCreateSubmit}>
        <label htmlFor="new-project-name" className="sr-only">
          New project name
        </label>
        <input
          id="new-project-name"
          type="text"
          className="input-control"
          placeholder="New project name…"
          value={newProjectName}
          onChange={(e) => setNewProjectName(e.target.value)}
        />
        <button type="submit" className="btn btn-primary btn-sm">
          Create project
        </button>
      </form>

      <div className="brief-section">
        {projects.length === 0 ? (
          <p className="empty-hint">
            No saved projects yet. Generate a brief or create a project above.
          </p>
        ) : (
          <ul className="project-rows">
            {projects.map((project) => {
              const isActive = project.id === activeProjectId;
              const isEditing = editingId === project.id;
              return (
                <li key={project.id} className="project-row">
                  <div className="project-row-header">
                    {isEditing ? (
                      <div className="inline-add-form">
                        <label htmlFor={`rename-${project.id}`} className="sr-only">
                          Rename project {project.name}
                        </label>
                        <input
                          id={`rename-${project.id}`}
                          type="text"
                          className="input-control"
                          value={renameValue}
                          onChange={(e) => setRenameValue(e.target.value)}
                        />
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => submitRename(project.id)}
                        >
                          Save name
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => setEditingId(null)}
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="item-card-title-group">
                          <strong data-testid={isActive ? 'active-project-name' : undefined}>
                            {project.name}
                          </strong>
                          {isActive ? (
                            <span className="chip chip-confirmed">
                              <span aria-hidden="true">✓</span> Active
                            </span>
                          ) : null}
                        </div>
                        <div className="item-card-actions">
                          {!isActive ? (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => onSelectProject(project.id)}
                            >
                              Switch
                            </button>
                          ) : null}
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => startRename(project)}
                          >
                            Rename
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger-ghost btn-sm"
                            onClick={() => onDeleteProject(project.id)}
                            aria-label={`Delete project ${project.name}`}
                          >
                            Delete
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="brief-section">
        <div className="panel-header">
          <span className="field-label-sm">
            Saved locally in your browser. Clear removes all projects from this device.
          </span>
          {!confirmClearOpen ? (
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={() => setConfirmClearOpen(true)}
            >
              Clear all data
            </button>
          ) : null}
        </div>

        {confirmClearOpen ? (
          <div className="confirm-box" role="alertdialog" aria-label="Confirm clear all data">
            <p>Clear all saved projects and briefs from local storage? This cannot be undone.</p>
            <div className="item-card-actions">
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() => {
                  setConfirmClearOpen(false);
                  onClearAll();
                }}
              >
                Confirm clear all
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setConfirmClearOpen(false)}
              >
                Cancel
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
