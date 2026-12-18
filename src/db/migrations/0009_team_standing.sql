CREATE TABLE "team_standing" (
	"team_id" uuid PRIMARY KEY NOT NULL,
	"position" integer NOT NULL,
	"played" integer NOT NULL,
	"points" integer NOT NULL,
	"form" text NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "team_standing_form" CHECK ("team_standing"."form" ~ '^[WDL]{0,5}$')
);
--> statement-breakpoint
ALTER TABLE "team_standing" ADD CONSTRAINT "team_standing_team_id_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("id") ON DELETE cascade ON UPDATE no action;