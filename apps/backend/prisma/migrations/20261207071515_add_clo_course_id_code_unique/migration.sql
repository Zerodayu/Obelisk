-- NOTE: schema declares @@unique([courseId, code]) on Clo but no migration ever created it — deployed DBs lack the index (upserts fail 42P10).
CREATE UNIQUE INDEX "clo_course_id_code_key" ON "clo"("course_id", "code");
