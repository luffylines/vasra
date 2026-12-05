-- Correct URL validation to avoid SQL-string backslash ambiguity.
ALTER TABLE vasra.sk_meeting_documents DROP CONSTRAINT IF EXISTS sk_meeting_documents_drive_url;
ALTER TABLE vasra.sk_meeting_documents ADD CONSTRAINT sk_meeting_documents_drive_url
 CHECK(drive_url ~ '^https://drive[.]google[.]com/(file/d/|open[?]id=)[A-Za-z0-9_-]+');
-- The application function is replaced by the live migration
-- fix_sk_meeting_drive_url_validation_20261206.
