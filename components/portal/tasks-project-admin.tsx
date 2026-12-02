"use client";

import type { ProjectSummary } from "@/lib/portal/tasks";
import type { loadProjectManagement } from "@/lib/portal/project-admin";
import { NameForm, useTaskChanges } from "./tasks-controls";
import styles from "./tasks.module.css";

type Candidates = NonNullable<Awaited<ReturnType<typeof loadProjectManagement>>>["candidates"];

const projectActions = "/api/admin/projects";

function MemberPicker({ candidates, initial = [] }: { candidates: Candidates; initial?: string[] }) {
  const selected = new Set(initial);
  return <fieldset className={styles.assignees}>
    <legend>Project members</legend>
    {candidates.length ? <div className={styles.assigneeList}>
      {candidates.map(({ userId, name }) => <label key={userId}>
        <input type="checkbox" name="memberIds" value={userId} defaultChecked={selected.has(userId)} />
        {name}
      </label>)}
    </div> : <p>No eligible Peer Advisers.</p>}
  </fieldset>;
}

export function CreateProject({ candidates }: { candidates: Candidates }) {
  const { change, busy, status } = useTaskChanges(projectActions);
  return <details className={`${styles.project} ${styles.projectManagement}`}>
    <summary>New Project</summary>
    <form className={styles.taskFields} onSubmit={async (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const data = new FormData(form);
      if (await change("create", { name: data.get("name"), memberIds: data.getAll("memberIds") }, {
        feedback: { target: "create", success: "Project created." },
      })) form.reset();
    }}>
      <fieldset className={styles.projectFields} disabled={busy}>
        <label>Project name <input name="name" maxLength={64} required /></label>
        <MemberPicker candidates={candidates} />
        <button className={styles.primary}>Create Project</button>
      </fieldset>
      {status}
    </form>
  </details>;
}

export function EditProject({ project, candidates, memberIds }: {
  project: ProjectSummary; candidates: Candidates; memberIds: string[];
}) {
  const { change, busy, status } = useTaskChanges(projectActions);
  const projectId = project.id;
  const custom = project.defaultKey === null;
  return <details className={styles.projectManagement}>
    <summary>Manage Project</summary>
    <div className={styles.taskFields}>
      <NameForm key={project.name} label="Project name" button="Rename Project" initial={project.name}
        maxLength={64} disabled={busy} submit={(name) => change("rename", { projectId, name })} />
      {custom && <>
        <form key={memberIds.join(",")} onSubmit={(event) => {
          event.preventDefault();
          const memberIds = new FormData(event.currentTarget).getAll("memberIds");
          void change("members", { projectId, memberIds }, {
            feedback: { target: projectId, success: "Project members saved." },
          });
        }}>
          <fieldset className={styles.projectFields} disabled={busy}>
            <MemberPicker candidates={candidates} initial={memberIds} />
            <button>Save Project members</button>
          </fieldset>
        </form>
        <button className={styles.quiet} disabled={busy} onClick={() => {
          if (window.confirm(`Archive ${project.name}? Its Boards will be read-only.`)) void change("archive", { projectId });
        }}>Archive Project</button>
      </>}
      {status}
    </div>
  </details>;
}
