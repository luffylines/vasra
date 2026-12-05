-- Unified SK Minutes + SK Resolutions public registry.
-- Original Google Drive PDFs remain in Drive; only metadata and viewer links are stored.
CREATE TABLE IF NOT EXISTS vasra.sk_meeting_documents (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 document_type text NOT NULL CHECK(document_type IN ('minutes','resolution')),
 year integer NOT NULL CHECK(year BETWEEN 2000 AND 2100),
 title text NOT NULL CHECK(length(title) BETWEEN 3 AND 180),
 description text NOT NULL DEFAULT '' CHECK(length(description)<=1200),
 drive_url text NOT NULL CHECK(length(drive_url) BETWEEN 35 AND 1500),
 drive_file_id text NOT NULL,
 published boolean NOT NULL DEFAULT false,
 created_by uuid REFERENCES vasra.users(id) ON DELETE SET NULL,
 updated_by uuid REFERENCES vasra.users(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 CONSTRAINT sk_meeting_documents_unique UNIQUE(document_type,year,drive_file_id),
 CONSTRAINT sk_meeting_documents_drive_url CHECK(
  drive_url ~ '^https://drive\\.google\\.com/(file/d/|open\\?id=)[A-Za-z0-9_-]+'
 )
);
CREATE INDEX IF NOT EXISTS sk_meeting_documents_public_idx
 ON vasra.sk_meeting_documents(published,year DESC,document_type,title);
ALTER TABLE vasra.sk_meeting_documents ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON vasra.sk_meeting_documents FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON vasra.sk_meeting_documents TO service_role;

CREATE OR REPLACE FUNCTION public.vasra_sk_meeting_documents(
 action text,payload jsonb DEFAULT '{}'::jsonb,session_hash text DEFAULT NULL)
 RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $fn$
DECLARE
 actor vasra.users;
 row_item jsonb;
 saved vasra.sk_meeting_documents;
 selected_id uuid;
 kind text;
 year_value integer;
 title_value text;
 desc_value text;
 url_value text;
 file_id text;
 pub boolean;
 rows_value jsonb;
 result jsonb;
 saved_count integer:=0;
 duplicate_count integer:=0;
 failed_count integer:=0;
 idx integer:=0;
 errors jsonb:='[]'::jsonb;
BEGIN
 IF action='public_list' THEN
  RETURN jsonb_build_object('ok',true,'documents',coalesce((
   SELECT jsonb_agg(jsonb_build_object('id',d.id,'type',d.document_type,
    'year',d.year,'title',d.title,'description',d.description,'url',d.drive_url,
    'published_at',d.updated_at)
    ORDER BY d.year DESC,d.document_type,d.title)
   FROM vasra.sk_meeting_documents d WHERE d.published
  ),'[]'::jsonb));
 END IF;
 SELECT u.* INTO actor FROM vasra.sessions s JOIN vasra.users u ON u.id=s.user_id
 WHERE s.token=session_hash AND s.expires>clock_timestamp()
  AND u.role IN ('sk','chairman') AND u.disabled_at IS NULL AND NOT u.must_change
  AND (u.role='chairman' OR u.position='secretary')
 LIMIT 1;
 IF actor.id IS NULL THEN RETURN jsonb_build_object('error',403); END IF;
 IF action='staff_list' THEN
  RETURN jsonb_build_object('ok',true,'documents',coalesce((
   SELECT jsonb_agg(jsonb_build_object('id',d.id,'type',d.document_type,
    'year',d.year,'title',d.title,'description',d.description,'url',d.drive_url,
    'file_id',d.drive_file_id,'published',d.published,'created_at',d.created_at,
    'updated_at',d.updated_at)
    ORDER BY d.year DESC,d.document_type,d.created_at DESC)
   FROM vasra.sk_meeting_documents d
  ),'[]'::jsonb));
 END IF;
 IF action='save' THEN
  kind=coalesce(payload->>'type','');
  title_value=btrim(coalesce(payload->>'title',''));
  desc_value=btrim(coalesce(payload->>'description',''));
  url_value=btrim(coalesce(payload->>'url',''));
  IF kind NOT IN ('minutes','resolution')
   OR coalesce(payload->>'year','') !~ '^20[0-9]{2}$'
   OR length(title_value) NOT BETWEEN 3 AND 180 OR length(desc_value)>1200
   OR length(url_value) NOT BETWEEN 35 AND 1500
   OR url_value !~ '^https://drive\\.google\\.com/(file/d/|open\\?id=)[A-Za-z0-9_-]+'
  THEN RETURN jsonb_build_object('error',400); END IF;
  year_value=(payload->>'year')::integer;
  file_id=coalesce(nullif(payload->>'file_id',''),substring(url_value from '/file/d/([A-Za-z0-9_-]+)'),substring(url_value from '[?&]id=([A-Za-z0-9_-]+)'));
  IF file_id IS NULL OR length(file_id)>200 THEN RETURN jsonb_build_object('error',400); END IF;
  pub=coalesce((payload->>'published')::boolean,false);
  IF nullif(payload->>'id','') IS NOT NULL THEN
   selected_id=(payload->>'id')::uuid;
   UPDATE vasra.sk_meeting_documents d SET document_type=kind,year=year_value,
    title=title_value,description=desc_value,drive_url=url_value,drive_file_id=file_id,
    published=pub,updated_by=actor.id,updated_at=clock_timestamp()
   WHERE d.id=selected_id RETURNING d.* INTO saved;
   IF NOT FOUND THEN RETURN jsonb_build_object('error',404); END IF;
  ELSE
   INSERT INTO vasra.sk_meeting_documents(document_type,year,title,description,drive_url,drive_file_id,published,created_by,updated_by)
   VALUES(kind,year_value,title_value,desc_value,url_value,file_id,pub,actor.id,actor.id)
   RETURNING * INTO saved;
  END IF;
  INSERT INTO vasra.audit(actor_id,actor_name,action,entity,details)
   VALUES(actor.id,actor.name,'sk_meeting_document_saved',saved.id::text,
    jsonb_build_object('type',kind,'year',year_value,'published',pub));
  RETURN jsonb_build_object('ok',true,'id',saved.id,'published',pub);
 END IF;
 IF action='delete' THEN
  selected_id=(payload->>'id')::uuid;
  DELETE FROM vasra.sk_meeting_documents WHERE id=selected_id RETURNING * INTO saved;
  IF NOT FOUND THEN RETURN jsonb_build_object('error',404); END IF;
  INSERT INTO vasra.audit(actor_id,actor_name,action,entity,details)
   VALUES(actor.id,actor.name,'sk_meeting_document_deleted',saved.id::text,
    jsonb_build_object('type',saved.document_type,'year',saved.year,'title',saved.title));
  RETURN jsonb_build_object('ok',true,'id',saved.id);
 END IF;
 IF action='bulk_import' THEN
  rows_value=payload->'rows';
  IF jsonb_typeof(rows_value) IS DISTINCT FROM 'array' OR jsonb_array_length(rows_value)<1 OR jsonb_array_length(rows_value)>150
   THEN RETURN jsonb_build_object('error',400,'reason','batch_size_1_to_150'); END IF;
  FOR row_item IN SELECT value FROM jsonb_array_elements(rows_value) LOOP
   idx=idx+1;
   result=public.vasra_sk_meeting_documents('save',row_item,session_hash);
   IF coalesce((result->>'ok')::boolean,false) THEN saved_count=saved_count+1;
   ELSIF result->>'error'='409' THEN duplicate_count=duplicate_count+1;
   ELSE failed_count=failed_count+1;errors=errors||jsonb_build_array(jsonb_build_object('row',idx,'reason','invalid_or_unavailable')); END IF;
  END LOOP;
  RETURN jsonb_build_object('ok',true,'saved',saved_count,'duplicates',duplicate_count,'failed',failed_count,'errors',errors);
 END IF;
 RETURN jsonb_build_object('error',404);
EXCEPTION WHEN unique_violation THEN
 IF action='save' THEN RETURN jsonb_build_object('error',409); END IF;
 RETURN jsonb_build_object('error',400);
END;
$fn$;
REVOKE ALL ON FUNCTION public.vasra_sk_meeting_documents(text,jsonb,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.vasra_sk_meeting_documents(text,jsonb,text) TO service_role;
