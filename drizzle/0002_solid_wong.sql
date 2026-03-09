CREATE TYPE "public"."audit_result" AS ENUM('success', 'fail');--> statement-breakpoint
CREATE TYPE "public"."chapter_job_status" AS ENUM('queued', 'running', 'succeeded', 'failed');--> statement-breakpoint
CREATE TYPE "public"."generation_stage" AS ENUM('intake', 'plan', 'author', 'improve');--> statement-breakpoint
CREATE TABLE "chapter_generation_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"chapter_order" integer NOT NULL,
	"status" "chapter_job_status" DEFAULT 'queued' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"max_attempts" integer DEFAULT 3 NOT NULL,
	"error_code" text,
	"error_message" text,
	"started_at" timestamp,
	"finished_at" timestamp,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "chapter_lessons_current" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"chapter_order" integer NOT NULL,
	"title" text NOT NULL,
	"content" text NOT NULL,
	"metadata" jsonb,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "course_plan_chapters_current" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"chapter_order" integer NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"topics" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"estimated_minutes" integer,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "course_plans_current" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"difficulty" text NOT NULL,
	"estimated_minutes" integer NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "generation_audit_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"stage" "generation_stage" NOT NULL,
	"trigger_reason" text NOT NULL,
	"result" "audit_result" NOT NULL,
	"error_code" text,
	"error_message" text,
	"started_at" timestamp DEFAULT now() NOT NULL,
	"finished_at" timestamp,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "idempotency_keys" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" text NOT NULL,
	"session_id" uuid NOT NULL,
	"stage" "generation_stage" NOT NULL,
	"target" text NOT NULL,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
ALTER TABLE "chapter_generation_jobs" ADD CONSTRAINT "chapter_generation_jobs_session_id_course_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."course_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chapter_lessons_current" ADD CONSTRAINT "chapter_lessons_current_session_id_course_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."course_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_plan_chapters_current" ADD CONSTRAINT "course_plan_chapters_current_session_id_course_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."course_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_plans_current" ADD CONSTRAINT "course_plans_current_session_id_course_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."course_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "generation_audit_logs" ADD CONSTRAINT "generation_audit_logs_session_id_course_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."course_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "idempotency_keys" ADD CONSTRAINT "idempotency_keys_session_id_course_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."course_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "chapter_generation_jobs_session_order_unique_idx" ON "chapter_generation_jobs" USING btree ("session_id","chapter_order");--> statement-breakpoint
CREATE UNIQUE INDEX "chapter_lessons_current_session_order_unique_idx" ON "chapter_lessons_current" USING btree ("session_id","chapter_order");--> statement-breakpoint
CREATE UNIQUE INDEX "course_plan_chapters_current_session_order_unique_idx" ON "course_plan_chapters_current" USING btree ("session_id","chapter_order");--> statement-breakpoint
CREATE UNIQUE INDEX "course_plans_current_session_unique_idx" ON "course_plans_current" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "generation_audit_logs_session_stage_idx" ON "generation_audit_logs" USING btree ("session_id","stage");--> statement-breakpoint
CREATE UNIQUE INDEX "idempotency_keys_key_unique_idx" ON "idempotency_keys" USING btree ("key");--> statement-breakpoint
CREATE UNIQUE INDEX "idempotency_keys_scope_unique_idx" ON "idempotency_keys" USING btree ("session_id","stage","target");