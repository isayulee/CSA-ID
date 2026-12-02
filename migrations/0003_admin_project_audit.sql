-- Adds the Project actions and the `project` target type (§15.7). SQLite cannot change a check,
-- so this rebuilds admin_audit_log: copy every row, swap the tables, then recreate the index and the
-- append-only triggers, which went with the old table. Nothing references admin_audit_log, so the
-- swap cascades nowhere. Dropping a table fires none of its triggers.
CREATE TABLE `__new_admin_audit_log` (
	`id` text PRIMARY KEY NOT NULL,
	`actor_google_sub` text NOT NULL,
	`action` text NOT NULL,
	`target_type` text NOT NULL,
	`target_id` text NOT NULL,
	`target_label` text DEFAULT '' NOT NULL,
	`reason` text,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	CONSTRAINT "admin_audit_log_action_check" CHECK("action" in (
    'suspend', 'unsuspend', 'remove_images',
    'resolve_report', 'dismiss_report',
    'approve_peer_adviser', 'revoke_peer_adviser', 'update_peer_adviser',
    'assign_advising_request',
    'approve_kit_draft', 'reject_kit_draft',
    'update_course', 'merge_course', 'delete_course',
    'add_campus',
    'create_project', 'rename_project', 'archive_project', 'update_project_members'
  )),
	CONSTRAINT "admin_audit_log_target_type_check" CHECK("target_type" in ('profile', 'abuse_report', 'user', 'advising_request', 'kit_version', 'course', 'campus', 'project')),
	CONSTRAINT "admin_audit_log_target_id_check" CHECK(length("target_id") between 1 and 64),
	CONSTRAINT "admin_audit_log_target_label_check" CHECK(length("target_label") <= 128),
	CONSTRAINT "admin_audit_log_reason_check" CHECK("reason" is null or (length("reason") between 1 and 1000)),
	CONSTRAINT "admin_audit_log_target_matches_action_check" CHECK("target_type" = case
    when "action" in ('suspend', 'unsuspend', 'remove_images') then 'profile'
    when "action" in ('resolve_report', 'dismiss_report') then 'abuse_report'
    when "action" in ('approve_peer_adviser', 'revoke_peer_adviser', 'update_peer_adviser') then 'user'
    when "action" = 'assign_advising_request' then 'advising_request'
    when "action" in ('approve_kit_draft', 'reject_kit_draft') then 'kit_version'
    when "action" in ('update_course', 'merge_course', 'delete_course') then 'course'
    when "action" = 'add_campus' then 'campus'
    when "action" in ('create_project', 'rename_project', 'archive_project', 'update_project_members') then 'project'
  end)
);
--> statement-breakpoint
INSERT INTO `__new_admin_audit_log`("id", "actor_google_sub", "action", "target_type", "target_id", "target_label", "reason", "created_at") SELECT "id", "actor_google_sub", "action", "target_type", "target_id", "target_label", "reason", "created_at" FROM `admin_audit_log`;--> statement-breakpoint
DROP TABLE `admin_audit_log`;--> statement-breakpoint
ALTER TABLE `__new_admin_audit_log` RENAME TO `admin_audit_log`;--> statement-breakpoint
CREATE INDEX `admin_audit_log_target_idx` ON `admin_audit_log` (`target_type`,`target_id`,`created_at`);--> statement-breakpoint
CREATE TRIGGER `admin_audit_log_no_update` BEFORE UPDATE ON `admin_audit_log`
BEGIN
  SELECT RAISE(ABORT, 'admin audit log is append-only');
END;--> statement-breakpoint
CREATE TRIGGER `admin_audit_log_no_delete` BEFORE DELETE ON `admin_audit_log`
BEGIN
  SELECT RAISE(ABORT, 'admin audit log is append-only');
END;
