"use client";

import { useLayoutEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import type { loadBoard, ProjectSummary } from "@/lib/portal/tasks";
import { NameForm, useTaskChanges } from "./tasks-controls";
import { CreateProject, EditProject } from "./tasks-project-admin";
import type { loadProjectManagement } from "@/lib/portal/project-admin";
import styles from "./tasks.module.css";

const defaultBoardIds = new Set(["board-peer-advisers", "board-student-assistants", "board-officers"]);

export function TasksProjects({ projects, projectManagement }: {
  projects: ProjectSummary[];
  projectManagement: Awaited<ReturnType<typeof loadProjectManagement>>;
}) {
  const { change, busy, clearStatus, status, statusTarget } = useTaskChanges();
  const [editing, setEditing] = useState(false);
  const canEdit = projects.some((project) => project.manage);
  function moveBoard(expectedOrder: string[], index: number, label: string, direction: -1 | 1) {
    const boardId = expectedOrder[index];
    const afterBoardId = expectedOrder[index + (direction < 0 ? -2 : 1)] ?? null;
    return change("boards/move", { boardId, afterBoardId, expectedOrder }, {
      feedback: { target: boardId, success: `${label} moved ${direction === -1 ? "up" : "down"}.` },
    });
  }

  return <div className={styles.tasks}>
    <header className={styles.projectsHeader}>
      <h1>Tasks</h1>
      {canEdit && <button type="button" onClick={() => {
        if (editing) clearStatus();
        setEditing(!editing);
      }}
        aria-expanded={editing} aria-controls="task-project-list" disabled={busy}>
        {editing ? "Done" : "Edit"}
      </button>}
    </header>
    <section className={styles.projects} aria-labelledby="task-projects">
      <h2 id="task-projects">Projects</h2>
      {projectManagement && <CreateProject candidates={projectManagement.candidates} />}
      <div id="task-project-list" className={styles.projectList}>
        {projects.length === 0 && <p className={styles.empty} role="status">You have no Projects yet.</p>}
        {projects.map((project) => <section className={styles.project} key={project.id}>
          <h3>{project.name}</h3>
          {projectManagement && <EditProject
            project={project} candidates={projectManagement.candidates}
            memberIds={projectManagement.membersByProject.get(project.id) ?? []} />}
          {project.boards.length ? <ul className={styles.boardList}>
            {project.boards.map((board, index) => {
              const isDefaultName = defaultBoardIds.has(board.id) && board.name === "Board";
              const label = isDefaultName ? `${project.name} Board` : board.name;
              const accessibleName = isDefaultName ? label : `${label} in ${project.name}`;
              return <li className={styles.boardRow} key={board.id}>
                <Link href={`/portal/tasks/${encodeURIComponent(board.id)}`}
                  aria-label={isDefaultName ? undefined : accessibleName}>{label} <span aria-hidden="true">→</span></Link>
                {editing && project.manage && project.boards.length > 1 && <div className={styles.controls}>
                  <button disabled={busy || index === 0} aria-label={`Move Board up, ${accessibleName}`}
                    onClick={() => moveBoard(project.boards.map((item) => item.id), index, label, -1)}>Move Board up</button>
                  <button disabled={busy || index === project.boards.length - 1} aria-label={`Move Board down, ${accessibleName}`}
                    onClick={() => moveBoard(project.boards.map((item) => item.id), index, label, 1)}>Move Board down</button>
                </div>}
                {statusTarget === board.id && <div className={styles.projectFeedback}>{status}</div>}
              </li>;
            })}
          </ul> : <p>No Boards in this Project.</p>}
          {project.manage && <div className={styles.projectEditor} hidden={!editing}>
            <NameForm label="Board name" button="Create Board" maxLength={64} disabled={busy} primary
              submit={(name) => change("boards/create", { projectId: project.id, name }, {
                feedback: { target: project.id, success: `Created ${name}.` },
              })} />
            {statusTarget === project.id && <div className={styles.projectFeedback}>{status}</div>}
          </div>}
        </section>)}
      </div>
    </section>
  </div>;
}

type BoardData = NonNullable<Awaited<ReturnType<typeof loadBoard>>>;

type Assignee = { userId: string; name: string };
type BoardTask = BoardData["columns"][number]["tasks"][number];
type Point = { x: number; y: number };

const cardSelector = "[data-task-id]";
const moveAnimation = "task-card-move";

function taskPositions(board: HTMLElement) {
  return new Map(Array.from(board.querySelectorAll<HTMLElement>(cardSelector), (card) => {
    const { left, top, bottom } = card.getBoundingClientRect();
    return [card.dataset.taskId, { x: left + window.scrollX, y: top + window.scrollY, top, bottom }];
  }));
}

function useTaskMotion(columns: BoardData["columns"]) {
  const boardElement = useRef<HTMLDivElement>(null);
  const pending = useRef<{
    id: string;
    version: number;
    restoreFocus: boolean;
    positions: ReturnType<typeof taskPositions>;
    dropPosition?: Point;
  } | null>(null);

  function capture(task: BoardTask, restoreFocus: boolean, dropPosition?: Point) {
    const board = boardElement.current;
    if (!board) return;
    pending.current = {
      id: task.id,
      version: task.version,
      restoreFocus,
      positions: taskPositions(board),
      dropPosition,
    };
  }

  useLayoutEffect(() => {
    const board = boardElement.current;
    const move = pending.current;
    if (!board || !move) return;
    const task = columns.flatMap((column) => column.tasks).find(({ id }) => id === move.id);
    if (task && task.version <= move.version) return;
    pending.current = null;

    const cards = Array.from(board.querySelectorAll<HTMLElement>(cardSelector));
    const moved = cards.find((card) => card.dataset.taskId === move.id);
    if (move.restoreFocus && document.activeElement === document.body) {
      moved?.querySelector<HTMLElement>("[data-task-move] > summary")?.focus();
    }
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    for (const card of cards) {
      card.getAnimations().find(({ id }) => id === moveAnimation)?.cancel();
    }
    const positions = taskPositions(board);
    for (const card of cards) {
      const before = (card === moved && move.dropPosition) || move.positions.get(card.dataset.taskId);
      const after = positions.get(card.dataset.taskId);
      if (!before || !after) continue;
      const x = before.x - after.x;
      const y = before.y - after.y;
      const visible = after.bottom > 0 && after.top < window.innerHeight;
      if (!visible) continue;
      if (reduceMotion || Math.abs(y) > window.innerHeight) {
        if (card === moved) {
          card.animate([
            { boxShadow: "inset 0 0 0 2px var(--crimson)" },
            { boxShadow: "inset 0 0 0 2px transparent" },
          ], { id: moveAnimation, duration: 220, easing: "ease-out" });
        }
      } else if (Math.abs(x) > 1 || Math.abs(y) > 1) {
        const zIndex = card === moved ? 1 : 0;
        card.animate([
          { transform: `translate(${x}px, ${y}px)`, zIndex },
          { transform: "translate(0, 0)", zIndex },
        ], { id: moveAnimation, duration: 280, easing: "cubic-bezier(.2,.75,.25,1)" });
      }
    }
  }, [columns]);

  return { boardElement, capture };
}

function BoardActionIcon({ type }: { type: "edit" | "add" }) {
  return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
    {type === "add" ? <path d="M12 5v14M5 12h14" /> : <path d="m15 6 3 3M4 20l4.3-.9L20 7.4a1.4 1.4 0 0 0 0-2l-1.4-1.4a1.4 1.4 0 0 0-2 0L4.9 15.7 4 20Z" />}
  </svg>;
}

function TaskForm({ label, task, assignees, busy, submit, onDelete }: {
  label: string; task?: BoardTask; assignees: Assignee[]; busy: boolean;
  submit: (payload: object) => Promise<boolean>; onDelete?: () => void;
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
    if (saved && details.current) {
      if (!task) element.reset();
      details.current.querySelector("summary")?.focus();
      details.current.open = false;
    }
  }
  return <details className={styles.iconDisclosure} ref={details}>
    <summary aria-label={label} title={label}><BoardActionIcon type={task ? "edit" : "add"} /></summary>
    <form key={task?.version} className={styles.taskFields} onSubmit={save}>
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
      <div className={styles.taskFormActions}>
        <button className={styles.primary} disabled={busy}>{task ? "Save Task" : "Create Task"}</button>
        {onDelete && <button type="button" disabled={busy} onClick={onDelete}>Delete Task</button>}
      </div>
    </form>
  </details>;
}

export function TasksBoard({ data, viewerId, assignees }: { data: BoardData; viewerId: string; assignees: Assignee[] }) {
  const { project, board, columns } = data;
  const open = !board.archived && !project.archived;
  const manage = open && project.manage;
  const { change, busy, status } = useTaskChanges();
  const dragTask = useRef<{ task: BoardTask; offset: Point } | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [dropColumn, setDropColumn] = useState<string | null>(null);
  const { boardElement, capture } = useTaskMotion(columns);
  const [focusView, setFocusView] = useState(false);
  const [activeColumn, setActiveColumn] = useState<string>();
  const focusedId = columns.find(({ id }) => id === activeColumn)?.id ?? columns[0]?.id;

  function endDrag() {
    dragTask.current = null;
    setDragging(null);
    setDropColumn(null);
  }
  function moveColumn(index: number, direction: -1 | 1) {
    const expectedOrder = columns.map((column) => column.id);
    const afterColumnId = expectedOrder[index + (direction < 0 ? -2 : 1)] ?? null;
    return change("columns/move", { columnId: expectedOrder[index], afterColumnId, expectedOrder });
  }
  function move(task: BoardTask, columnId: string, afterTaskId: string | null, dropPosition?: Point) {
    const focusedCard = document.activeElement?.closest("[data-task-move]")?.closest(cardSelector);
    return change("move", { taskId: task.id, version: task.version, columnId, afterTaskId }, {
      onSaved: () => capture(task, focusedCard?.getAttribute("data-task-id") === task.id, dropPosition),
    });
  }
  function drop(event: React.DragEvent, columnId: string, afterTaskId: string | null) {
    const dragged = dragTask.current;
    if (!dragged || busy) return;
    event.preventDefault();
    event.stopPropagation();
    endDrag();
    if (dragged.task.id !== afterTaskId) {
      void move(dragged.task, columnId, afterTaskId, {
        x: event.clientX + window.scrollX - dragged.offset.x,
        y: event.clientY + window.scrollY - dragged.offset.y,
      });
    }
  }
  return <div className={styles.tasks}>
    <header className={styles.heading}>
      <div className={styles.headingMeta}>
        <Link href="/portal/tasks">All Projects</Link>
        {status}
      </div>
      <h1>{board.name}</h1>
      <p>{project.name}</p>
      {manage && <div className={styles.boardControls}>
        <NameForm label="Board name" button="Rename Board" initial={board.name} maxLength={64} disabled={busy}
          submit={(name) => change("boards/rename", { boardId: board.id, name })} />
        <NameForm label="Column name" button="Add Column" maxLength={32} disabled={busy} primary
          submit={(name) => change("columns/create", { boardId: board.id, name })} />
        <button className={styles.quiet} disabled={busy} onClick={() => {
          if (window.confirm("Archive this Board?")) void change("boards/archive", { boardId: board.id, archived: true }, { nextPage: "/portal/tasks" });
        }}>Archive Board</button>
      </div>}
      {(board.archived || project.archived) && <p>{project.archived ? "Archived Project" : "Archived Board"}</p>}
    </header>
    {columns.length > 0 && <div className={styles.views} role="group" aria-label="Board layout">
      <button type="button" aria-pressed={!focusView} onClick={() => setFocusView(false)}>Board view</button>
      <button type="button" aria-pressed={focusView} onClick={() => setFocusView(true)}>Focus view</button>
    </div>}
    {focusView && columns.length > 0 && <div className={styles.views} role="group" aria-label="Columns">
      {columns.map((column) => <button type="button" key={column.id} aria-pressed={focusedId === column.id}
        onClick={() => setActiveColumn(column.id)}>{column.name}</button>)}
    </div>}
    {columns.length ? <div className={focusView ? styles.focusBoard : styles.board} ref={boardElement} role="region" aria-label="Board Columns" tabIndex={0} onDragLeave={(event) => {
      if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDropColumn(null);
    }}>
      {columns.map((column, index) => (!focusView || column.id === focusedId) && <section className={styles.column} key={column.id} aria-labelledby={`column-${column.id}`}
        data-drop-target={dropColumn === column.id || undefined}
        onDragOver={(event) => {
          if (!dragTask.current || busy) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = "move";
          setDropColumn(column.id);
        }}
        onDrop={(event) => drop(event, column.id, column.tasks.filter(({ id }) => id !== dragTask.current?.task.id).at(-1)?.id ?? null)}>
        <header className={styles.columnHeading}>
          <h2 id={`column-${column.id}`}>{column.name}</h2>
          <span aria-label={`${column.tasks.length} Tasks`}>{column.tasks.length}</span>
        </header>
        {column.isDone && <small>Done Column</small>}
        {manage && <details className={`${styles.iconDisclosure} ${styles.columnEditor}`}>
          <summary aria-label={`Edit Column: ${column.name}`} title={`Edit Column: ${column.name}`}>
            <BoardActionIcon type="edit" />
          </summary>
          <NameForm label="Column name" button="Rename Column" initial={column.name} maxLength={32} disabled={busy}
            submit={(name) => change("columns/rename", { columnId: column.id, name })} />
          <div className={styles.controls}>
            <button disabled={busy || index === 0} onClick={() => moveColumn(index, -1)}>Move Column left</button>
            <button disabled={busy || index === columns.length - 1} onClick={() => moveColumn(index, 1)}>Move Column right</button>
            {!column.isDone && <>
              <button disabled={busy} onClick={() => change("columns/done", { columnId: column.id })}>Mark as Done Column</button>
              <button disabled={busy || column.tasks.length > 0} onClick={() => {
                if (window.confirm("Delete this Column?")) void change("columns/delete", { columnId: column.id });
              }}>Delete Column</button>
            </>}
          </div>
          {!column.isDone && column.tasks.length > 0 && <p className={styles.columnHint}>
            Move or delete the Tasks in this Column before deleting it.
          </p>}
        </details>}
        {manage && <TaskForm label={`Add Task to ${column.name}`} assignees={assignees} busy={busy}
          submit={(fields) => change("create", { ...fields, boardId: board.id, columnId: column.id })} />}
        {column.tasks.length ? <ul>
          {column.tasks.map((task, taskIndex) => {
            const mine = task.assignees.some((assignee) => assignee.userId === viewerId);
            const canMove = open && (manage || mine);
            return <li className={styles.task} key={task.id} data-task-id={task.id} data-mine={mine || undefined}
              data-dragging={dragging === task.id || undefined}
              draggable={canMove && !busy} onDragStart={(event) => {
                if (!canMove || busy) { event.preventDefault(); return; }
                const { left, top } = event.currentTarget.getBoundingClientRect();
                dragTask.current = { task, offset: { x: event.clientX - left, y: event.clientY - top } };
                setDragging(task.id);
                event.dataTransfer.setData("text/plain", task.id);
                event.dataTransfer.effectAllowed = "move";
              }} onDragEnd={endDrag}
              onDrop={(event) => drop(event, column.id, task.id)}>
              <h3>{task.title}</h3>
              {mine && <strong className={styles.assignment}>Assigned to you</strong>}
              {task.description && <p className={styles.description}>{task.description}</p>}
              {task.dueOn && <small>Due <time dateTime={task.dueOn}>{task.dueOn}</time></small>}
              {task.assignees.length > 0 && <small>{task.assignees.map(({ name }) => name).join(", ")}</small>}
              {manage && <TaskForm label={`Edit Task: ${task.title}`} task={task} assignees={assignees} busy={busy}
                submit={(fields) => change("update", { ...fields, taskId: task.id, version: task.version })}
                onDelete={() => {
                  if (window.confirm("Delete this Task?")) void change("delete", { taskId: task.id, version: task.version });
                }} />}
              {canMove && <details className={styles.taskForm} data-task-move>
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
            </li>;
          })}
        </ul> : <p>No Tasks in this Column.</p>}
      </section>)}
    </div> : <p className={styles.empty} role="status">No Columns on this Board.</p>}
  </div>;
}
