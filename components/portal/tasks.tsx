"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { portalRequest } from "./portal-data";
import Link from "next/link";
import type { loadBoard, ProjectSummary } from "@/lib/portal/tasks";
import styles from "./tasks.module.css";

function useTaskChanges() {
  const router = useRouter();
  const active = useRef(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  async function change(endpoint: string, payload: object, nextPage?: string) {
    if (active.current) return false;
    active.current = true;
    setBusy(true);
    setMessage("");
    try {
      await portalRequest(`/api/portal/tasks/${endpoint}`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
      });
      setFailed(false);
      setMessage("Saved.");
      if (nextPage) router.push(nextPage);
      router.refresh();
      return true;
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : "Try again.");
      return false;
    } finally {
      active.current = false;
      setBusy(false);
    }
  }
  return { change, busy, status: message && <p role={failed ? "alert" : "status"}>{message}</p> };
}

function NameForm({ label, button, initial, maxLength, disabled, primary, submit }: {
  label: string; button: string; initial?: string; maxLength: number; disabled: boolean; primary?: boolean;
  submit: (name: string) => Promise<boolean>;
}) {
  return <form className={styles.nameForm} onSubmit={async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const name = String(new FormData(form).get("name")).trim();
    if (await submit(name) && initial === undefined) form.reset();
  }}>
    <label>{label} <input name="name" defaultValue={initial} maxLength={maxLength} required /></label>
    <button className={primary ? styles.primary : undefined} disabled={disabled}>{button}</button>
  </form>;
}

export function TasksProjects({ projects }: { projects: ProjectSummary[] }) {
  const { change, busy, status } = useTaskChanges();
  return <div className={styles.tasks}>
    <h1>Tasks</h1>
    {status}
    <section className={styles.projects} aria-labelledby="task-projects">
      <h2 id="task-projects">Projects</h2>
      {projects.length === 0 && <p>You have no Projects yet.</p>}
      {projects.map((project) => <section className={styles.project} key={project.id}>
        <h3>{project.name}</h3>
        {project.boards.length ? <ul className={styles.boardList}>
          {project.boards.map((board, index) => <li className={styles.boardRow} key={board.id}>
            <Link href={`/portal/tasks/${encodeURIComponent(board.id)}`}>{board.name}</Link>
            {project.manage && project.boards.length > 1 && <div className={styles.controls}>
              <button disabled={busy || index === 0} onClick={() => change("structure", { action: "move-board", boardId: board.id, direction: -1 })}>Move Board up</button>
              <button disabled={busy || index === project.boards.length - 1} onClick={() => change("structure", { action: "move-board", boardId: board.id, direction: 1 })}>Move Board down</button>
            </div>}
          </li>)}
        </ul> : <p>No Boards in this Project.</p>}
        {project.manage && <NameForm label="Board name" button="Create Board" maxLength={64} disabled={busy} primary
          submit={(name) => change("structure", { action: "create-board", projectId: project.id, name })} />}
      </section>)}
    </section>
  </div>;
}

type BoardData = NonNullable<Awaited<ReturnType<typeof loadBoard>>>;

type Assignee = { userId: string; name: string };
type BoardTask = BoardData["columns"][number]["tasks"][number];

function TaskForm({ task, assignees, busy, submit }: {
  task?: BoardTask; assignees: Assignee[]; busy: boolean; submit: (payload: object) => Promise<boolean>;
}) {
  const details = useRef<HTMLDetailsElement>(null);
  const assigneeIds = new Set(task?.assignees.map(({ userId }) => userId));
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    const saved = await submit({
      title: String(form.get("title")), description: String(form.get("description")),
      dueOn: form.get("dueOn") || null, assigneeIds: form.getAll("assignees"),
    });
    if (saved && !task && details.current) {
      element.reset();
      details.current.querySelector("summary")?.focus();
      details.current.open = false;
    }
  }
  return <details className={styles.taskForm} ref={details}>
    <summary>{task ? "Edit Task" : "Create Task"}</summary>
    <form className={styles.taskFields} onSubmit={save}>
      <label>Title <input name="title" required maxLength={200} defaultValue={task?.title} /></label>
      <label>Description <textarea name="description" rows={3} maxLength={4000} defaultValue={task?.description} /></label>
      <label>Due date <input name="dueOn" type="date" defaultValue={task?.dueOn ?? ""} /></label>
      <fieldset className={styles.assignees}>
        <legend>Assignees</legend>
        {assignees.length ? <div className={styles.assigneeList}>
          {assignees.map(({ userId, name }) => <label key={userId}>
            <input type="checkbox" name="assignees" value={userId} defaultChecked={assigneeIds.has(userId)} />
            {name}
          </label>)}
        </div> : <small>No eligible assignees</small>}
      </fieldset>
      <button className={styles.primary} disabled={busy}>{task ? "Save Task" : "Create Task"}</button>
    </form>
  </details>;
}

export function TasksBoard({ data, viewerId, assignees }: { data: BoardData; viewerId: string; assignees: Assignee[] }) {
  const { project, board, columns } = data;
  const open = !board.archived && !project.archived;
  const manage = open && project.manage;
  const { change, busy, status } = useTaskChanges();
  const dragTask = useRef<BoardTask | null>(null);
  function structure(action: string, fields: object = {}, nextPage?: string) {
    return change("structure", { action, boardId: board.id, ...fields }, nextPage);
  }
  function move(task: BoardTask, columnId: string, afterTaskId: string | null) {
    return change("move", { taskId: task.id, version: task.version, columnId, afterTaskId });
  }
  return <div className={styles.tasks}>
    <header className={styles.heading}>
      <Link href="/portal/tasks">All Projects</Link>
      <h1>{board.name}</h1>
      <p>{project.name}</p>
      {status}
      {manage && <div className={styles.boardControls}>
        <NameForm label="Board name" button="Rename Board" initial={board.name} maxLength={64} disabled={busy}
          submit={(name) => structure("rename-board", { name })} />
        <NameForm label="Column name" button="Add Column" maxLength={32} disabled={busy} primary
          submit={(name) => structure("add-column", { name })} />
        <button className={styles.quiet} disabled={busy} onClick={() => {
          if (window.confirm("Archive this Board?")) void structure("archive-board", {}, "/portal/tasks");
        }}>Archive Board</button>
      </div>}
      {(board.archived || project.archived) && <p>{project.archived ? "Archived Project" : "Archived Board"}</p>}
    </header>
    {columns.length ? <div className={styles.board}>
      {columns.map((column, index) => <section className={styles.column} key={column.id} aria-labelledby={`column-${column.id}`}
        onDragOver={(event) => { if (dragTask.current && !busy) event.preventDefault(); }}
        onDrop={(event) => {
          event.preventDefault();
          const task = dragTask.current;
          dragTask.current = null;
          if (task && !busy) void move(task, column.id, column.tasks.filter(({ id }) => id !== task.id).at(-1)?.id ?? null);
        }}>
        <h2 id={`column-${column.id}`}>{column.name}</h2>
        {column.isDone && <small>Done Column</small>}
        {manage && <details className={styles.taskForm}>
          <summary>Edit Column</summary>
          <NameForm label="Column name" button="Rename Column" initial={column.name} maxLength={32} disabled={busy}
            submit={(name) => structure("rename-column", { columnId: column.id, name })} />
          <div className={styles.controls}>
            <button disabled={busy || index === 0} onClick={() => structure("move-column", { columnId: column.id, direction: -1 })}>Move Column left</button>
            <button disabled={busy || index === columns.length - 1} onClick={() => structure("move-column", { columnId: column.id, direction: 1 })}>Move Column right</button>
            {!column.isDone && <>
              <button disabled={busy} onClick={() => structure("done-column", { columnId: column.id })}>Mark as Done Column</button>
              <button disabled={busy} onClick={() => {
                if (window.confirm("Delete this Column?")) void structure("delete-column", { columnId: column.id });
              }}>Delete Column</button>
            </>}
          </div>
        </details>}
        {manage && <TaskForm assignees={assignees} busy={busy}
          submit={(fields) => change("create", { ...fields, boardId: board.id, columnId: column.id })} />}
        {column.tasks.length ? <ul>
          {column.tasks.map((task, taskIndex) => {
            const mine = task.assignees.some((assignee) => assignee.userId === viewerId);
            const canMove = open && (manage || mine);
            return <li className={styles.task} key={task.id} data-mine={mine || undefined}
              draggable={canMove && !busy} onDragStart={(event) => {
                if (!canMove || busy) { event.preventDefault(); return; }
                dragTask.current = task;
                event.dataTransfer.setData("text/plain", task.id);
                event.dataTransfer.effectAllowed = "move";
              }} onDragEnd={() => { dragTask.current = null; }}
              onDrop={(event) => {
                const dragged = dragTask.current;
                if (!dragged || busy) return;
                event.preventDefault();
                event.stopPropagation();
                dragTask.current = null;
                if (dragged.id !== task.id) void move(dragged, column.id, task.id);
              }}>
              <h3>{task.title}</h3>
              {mine && <strong className={styles.assignment}>Assigned to you</strong>}
              {task.description && <p className={styles.description}>{task.description}</p>}
              {task.dueOn && <small>Due <time dateTime={task.dueOn}>{task.dueOn}</time></small>}
              {task.assignees.length > 0 && <small>{task.assignees.map(({ name }) => name).join(", ")}</small>}
              {canMove && <details className={styles.taskForm}>
                <summary>Move to…</summary>
                <div className={styles.controls}>
                  <button disabled={busy || taskIndex === 0}
                    onClick={() => move(task, column.id, column.tasks[taskIndex - 2]?.id ?? null)}>Move up in {column.name}</button>
                  <button disabled={busy || taskIndex === column.tasks.length - 1}
                    onClick={() => move(task, column.id, column.tasks[taskIndex + 1]?.id ?? null)}>Move down in {column.name}</button>
                  {columns.map((target) => <button key={target.id} disabled={busy || target.id === column.id}
                    onClick={() => move(task, target.id, target.tasks.at(-1)?.id ?? null)}>{target.name}</button>)}
                </div>
              </details>}
              {manage && <>
                <TaskForm key={task.version} task={task} assignees={assignees} busy={busy}
                  submit={(fields) => change("update", { ...fields, taskId: task.id, version: task.version })} />
                <button disabled={busy} onClick={() => {
                  if (window.confirm("Delete this Task?")) void change("delete", { taskId: task.id, version: task.version });
                }}>Delete Task</button>
              </>}
            </li>;
          })}
        </ul> : <p>No Tasks in this Column.</p>}
      </section>)}
    </div> : <p>No Columns on this Board.</p>}
  </div>;
}
