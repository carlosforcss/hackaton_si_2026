-- =====================================================================
-- Plataforma de gestión de trámites — modelo de datos (PostgreSQL 16)
-- Applied by Alembic migration 002 on top of the existing `entity` / `users`
-- tables (entity = organization/tenant, users = internal users).
--
-- Idea central:
--   * DEFINICIÓN  = documento JSON versionado (lo que diseña el usuario o el agente)
--   * EJECUCIÓN   = filas relacionales (expedientes, pasos, entregas, evidencias)
--   Al abrir un expediente se "instancia" la versión publicada: cada paso del JSON
--   se vuelve una fila en case_steps. La definición nunca se edita en caliente.
--
-- Glosario (código en inglés, producto en español):
--   case_type          Tipo de trámite        (Crédito PyME, Alta de proveedor…)
--   case_type_version  Versión del flujo      (inmutable una vez publicada)
--   case               Expediente             (una instancia de un trámite, con folio)
--   party              Parte                  (persona física o moral)
--   case_party         Parte en el expediente (titular, solicitante, aval…)
--   user               Usuario interno
--   case.manager       Gestor responsable     (lleva el expediente de inicio a fin)
--   participant        Participante externo   (actúa sin cuenta, vía enlace + cookie)
--   case_step          Paso / actividad
--   step_kind          Tipo de paso           (subir documento, firmar, autorizar…)
--   step_submission    Entrega                (cada intento de completar un paso)
--   document_type      Tipo de documento      (catálogo de la organización)
--   case_document      Documento del exp.     (el requisito en un expediente)
--   evidence           Evidencia              (cada archivo/foto/firma/liga)
--   case_field_value   Valor propuesto        (valor de un campo con procedencia)
--   case_event         Bitácora               (append-only, encadenada con hash)
--
-- Differences from the original design annex (integer ids for tenant/users):
--   * org_id references entity(id); user references are integer.
--   * polymorphic actor/creator ids (user int | participant uuid) are text.
--   * event hashes use a timezone/DateStyle-independent timestamp format.
--   * inbox_items exposes org_id.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Enums (cerrados a propósito: son el "esqueleto" no flexible)
-- ---------------------------------------------------------------------
CREATE TYPE party_kind        AS ENUM ('individual', 'legal_entity');            -- persona física / moral
CREATE TYPE version_status    AS ENUM ('draft', 'published', 'archived');
CREATE TYPE authored_by       AS ENUM ('user', 'agent', 'import');
CREATE TYPE case_status       AS ENUM ('draft', 'open', 'on_hold', 'completed', 'cancelled', 'rejected');
CREATE TYPE step_status       AS ENUM ('blocked', 'ready', 'in_progress', 'in_review',
                                       'changes_requested', 'completed', 'skipped', 'cancelled');
CREATE TYPE assignee_type     AS ENUM ('manager', 'user', 'role', 'participant');
CREATE TYPE review_status     AS ENUM ('pending', 'approved', 'changes_requested', 'not_required');
CREATE TYPE actor_type        AS ENUM ('user', 'participant', 'system', 'agent');
CREATE TYPE evidence_kind     AS ENUM ('document', 'photo', 'signature', 'screenshot', 'link', 'other');
CREATE TYPE doc_ownership     AS ENUM ('party', 'case');      -- de la parte (reusable) / del expediente
CREATE TYPE capture_kind      AS ENUM ('file', 'photo', 'signature', 'generated');
CREATE TYPE doc_status        AS ENUM ('pending', 'in_review', 'valid', 'rejected', 'expired', 'waived');
CREATE TYPE field_source      AS ENUM ('manual', 'extracted', 'integration', 'reused');
CREATE TYPE field_value_status AS ENUM ('suggested', 'confirmed', 'rejected', 'superseded');

-- ---------------------------------------------------------------------
-- Internal users: roles used by the workflow ('gestor','analista','comite_credito'…)
-- ---------------------------------------------------------------------
ALTER TABLE users ADD COLUMN roles text[] NOT NULL DEFAULT '{}';
ALTER TABLE users ADD COLUMN full_name text;
UPDATE users SET full_name = split_part(email, '@', 1) WHERE full_name IS NULL;
ALTER TABLE users ALTER COLUMN full_name SET NOT NULL;

-- Parte: sujeto del trámite. Persona física o moral. NO necesariamente inicia sesión.
CREATE TABLE parties (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id        integer NOT NULL REFERENCES entity(id),
  kind          party_kind NOT NULL,
  legal_name    text NOT NULL,                       -- nombre o razón social
  display_name  text,                                -- nombre comercial / alias
  tax_id        text,                                -- RFC
  national_id   text,                                -- CURP (solo personas físicas)
  email         text,
  phone         text,
  attributes    jsonb NOT NULL DEFAULT '{}',         -- régimen fiscal, domicilio, giro…
  created_at    timestamptz NOT NULL DEFAULT now(),
  CHECK (kind = 'individual' OR national_id IS NULL)
);
CREATE UNIQUE INDEX parties_org_tax_id_uq ON parties (org_id, tax_id) WHERE tax_id IS NOT NULL;
CREATE INDEX parties_name_fts ON parties USING gin (to_tsvector('spanish', legal_name || ' ' || coalesce(display_name, '')));

-- Participante externo: humano que actúa en pasos sin cuenta interna.
-- Se autentica con enlace mágico / OTP → sesión en Redis → cookie httpOnly.
-- Puede representar a una parte (el representante legal de la persona moral, p. ej.).
CREATE TABLE participants (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      integer NOT NULL REFERENCES entity(id),
  party_id    uuid REFERENCES parties(id),
  full_name   text NOT NULL,
  email       text,
  phone       text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  CHECK (email IS NOT NULL OR phone IS NOT NULL)
);
CREATE INDEX participants_party_idx ON participants (party_id);

-- ---------------------------------------------------------------------
-- Catálogo de tipos de paso (el "vocabulario" que puede usar el agente)
-- ---------------------------------------------------------------------
CREATE TABLE step_kinds (
  key             text PRIMARY KEY,                  -- 'document_upload', 'e_signature'…
  name            text NOT NULL,
  description     text NOT NULL,                     -- también lo lee el agente
  config_schema   jsonb NOT NULL DEFAULT '{}',
  output_schema   jsonb NOT NULL DEFAULT '{}',
  default_review  boolean NOT NULL DEFAULT false
);

INSERT INTO step_kinds (key, name, description, default_review) VALUES
 ('form',            'Captura de datos',      'Formulario que captura campos del trámite (fuente manual)',                      false),
 ('document_upload', 'Subir documento',       'Cumple uno o más requisitos subiendo archivos; dispara extracción de campos',    true),
 ('photo_capture',   'Tomar foto',            'Cumple un requisito con fotos de la cámara, con geolocalización opcional',       false),
 ('e_signature',     'Firma electrónica',     'Firma un documento generado o existente y produce un requisito',                 false),
 ('approval',        'Autorización',          'Revisa campos y documentos y aprueba, rechaza o pide cambios; se bloquea con conflictos', false),
 ('external_action', 'Acción externa',        'Algo hecho fuera de la plataforma; guarda folio y/o cumple un requisito con el acuse', false),
 ('checklist',       'Lista de verificación', 'Casillas que alguien confirma',                                                   false);

-- ---------------------------------------------------------------------
-- Catálogo de tipos de documento (compartido por todos los tipos de trámite)
-- ---------------------------------------------------------------------
CREATE TABLE document_types (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id        integer NOT NULL REFERENCES entity(id),
  key           text NOT NULL,                     -- 'ine', 'csf', 'acta_constitutiva'
  name          text NOT NULL,
  description   text NOT NULL,                     -- la leen el agente y el extractor
  applies_to    party_kind[] NOT NULL DEFAULT '{individual,legal_entity}',
  ownership     doc_ownership NOT NULL,            -- 'party' → se puede reusar en otros expedientes
  capture       capture_kind NOT NULL DEFAULT 'file',
  accept        text[] NOT NULL DEFAULT '{application/pdf,image/jpeg,image/png}',
  max_age_days  int,                               -- vigencia por fecha de emisión (CSF ≤ 90 días)
  has_expiry    boolean NOT NULL DEFAULT false,    -- vigencia por fecha de vencimiento (INE)
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, key)
);

-- ---------------------------------------------------------------------
-- Definición: tipo de trámite + versiones inmutables
-- ---------------------------------------------------------------------
CREATE TABLE case_types (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id              integer NOT NULL REFERENCES entity(id),
  key                 text NOT NULL,                 -- 'credito_pyme'
  name                text NOT NULL,                 -- 'Crédito PyME'
  category            text NOT NULL,                 -- 'financiero','rh','gobierno','proveedores'…
  folio_prefix        text NOT NULL,                 -- 'CPY' → CPY-2026-000042
  description         text,
  current_version_id  uuid,                          -- FK abajo (referencia circular)
  created_at          timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, key)
);

CREATE TABLE case_type_versions (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_type_id     uuid NOT NULL REFERENCES case_types(id),
  version          int  NOT NULL,
  status           version_status NOT NULL DEFAULT 'draft',
  definition       jsonb NOT NULL,                   -- ver contracts/definition.schema.json
  definition_hash  text GENERATED ALWAYS AS (encode(sha256(definition::text::bytea), 'hex')) STORED,
  authored_by      authored_by NOT NULL DEFAULT 'user',
  author_user_id   integer REFERENCES users(id),
  agent_session_id text,                             -- referencia a la conversación del agente
  changelog        text,                             -- "Agregué paso de aval" (útil para el agente)
  created_at       timestamptz NOT NULL DEFAULT now(),
  published_at     timestamptz,
  UNIQUE (case_type_id, version)
);
ALTER TABLE case_types
  ADD CONSTRAINT case_types_current_version_fk FOREIGN KEY (current_version_id) REFERENCES case_type_versions(id);

-- Una versión publicada no se toca: los expedientes vivos dependen de ella.
CREATE FUNCTION forbid_published_definition_edit() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status <> 'draft' AND NEW.definition IS DISTINCT FROM OLD.definition THEN
    RAISE EXCEPTION 'La versión % ya está publicada; crea una nueva versión', OLD.version;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER case_type_versions_immutable BEFORE UPDATE ON case_type_versions
  FOR EACH ROW EXECUTE FUNCTION forbid_published_definition_edit();

-- ---------------------------------------------------------------------
-- Ejecución: expediente
-- ---------------------------------------------------------------------
CREATE TABLE folio_counters (
  case_type_id  uuid NOT NULL REFERENCES case_types(id),
  year          int  NOT NULL,
  last_value    int  NOT NULL DEFAULT 0,
  PRIMARY KEY (case_type_id, year)
);

CREATE TABLE cases (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id                integer NOT NULL REFERENCES entity(id),
  case_type_id          uuid NOT NULL REFERENCES case_types(id),
  case_type_version_id  uuid NOT NULL REFERENCES case_type_versions(id),
  folio                 text NOT NULL,               -- id interno legible
  external_ref          text,                        -- folio en otra plataforma (SAT, banco, gobierno)
  title                 text NOT NULL,
  status                case_status NOT NULL DEFAULT 'open',
  manager_user_id       integer NOT NULL REFERENCES users(id),   -- Gestor responsable
  primary_party_id      uuid REFERENCES parties(id),             -- Titular (denormalizado para filtrar)
  attributes            jsonb NOT NULL DEFAULT '{}',             -- campos del trámite (monto, plazo…)
  priority              smallint NOT NULL DEFAULT 0,
  progress              numeric(5,2) NOT NULL DEFAULT 0,         -- % pasos cerrados (denormalizado)
  current_stage         text,
  due_at                timestamptz,
  opened_at             timestamptz NOT NULL DEFAULT now(),
  closed_at             timestamptz,
  updated_at            timestamptz NOT NULL DEFAULT now(),
  search                tsvector GENERATED ALWAYS AS (
                          to_tsvector('spanish', folio || ' ' || title || ' ' || coalesce(external_ref, ''))
                        ) STORED,
  UNIQUE (org_id, folio)
);
CREATE INDEX cases_type_status_idx  ON cases (org_id, case_type_id, status, opened_at DESC);
CREATE INDEX cases_manager_idx      ON cases (org_id, manager_user_id, status);
CREATE INDEX cases_party_idx        ON cases (primary_party_id);
CREATE INDEX cases_due_idx          ON cases (org_id, due_at) WHERE status IN ('open', 'on_hold');
CREATE INDEX cases_attributes_gin   ON cases USING gin (attributes jsonb_path_ops);
CREATE INDEX cases_search_gin       ON cases USING gin (search);

CREATE TABLE case_parties (
  case_id     uuid NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  party_id    uuid NOT NULL REFERENCES parties(id),
  role        text NOT NULL,
  is_primary  boolean NOT NULL DEFAULT false,
  PRIMARY KEY (case_id, party_id, role)
);
CREATE INDEX case_parties_party_idx ON case_parties (party_id, role);
CREATE UNIQUE INDEX case_parties_one_primary ON case_parties (case_id) WHERE is_primary;

CREATE TABLE case_watchers (
  case_id  uuid NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  user_id  integer NOT NULL REFERENCES users(id),
  PRIMARY KEY (case_id, user_id)
);

-- ---------------------------------------------------------------------
-- Ejecución: pasos (instanciados desde la definición)
-- ---------------------------------------------------------------------
CREATE TABLE case_steps (
  id                       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id                  uuid NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  step_key                 text NOT NULL,            -- 'acta_constitutiva'
  stage_key                text,                     -- 'integracion'
  name                     text NOT NULL,
  kind                     text NOT NULL REFERENCES step_kinds(key),
  config                   jsonb NOT NULL DEFAULT '{}',   -- snapshot de la definición
  depends_on               text[] NOT NULL DEFAULT '{}',  -- DAG: permite pasos en paralelo
  position                 int  NOT NULL,
  status                   step_status NOT NULL DEFAULT 'blocked',
  requires_review          boolean NOT NULL DEFAULT false,
  assignee_type            assignee_type NOT NULL,
  assignee_user_id         integer REFERENCES users(id),
  assignee_role            text,
  assignee_participant_id  uuid REFERENCES participants(id),
  reviewer_role            text,
  due_at                   timestamptz,
  started_at               timestamptz,
  completed_at             timestamptz,
  UNIQUE (case_id, step_key),
  CHECK (
    (assignee_type = 'manager')
    OR (assignee_type = 'user'        AND assignee_user_id IS NOT NULL)
    OR (assignee_type = 'role'        AND assignee_role IS NOT NULL)
    OR (assignee_type = 'participant' AND assignee_participant_id IS NOT NULL)
  )
);
CREATE INDEX case_steps_inbox_user ON case_steps (assignee_user_id, status);
CREATE INDEX case_steps_inbox_role ON case_steps (assignee_role, status);
CREATE INDEX case_steps_inbox_ext  ON case_steps (assignee_participant_id, status);

CREATE TABLE step_submissions (
  id                         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_step_id               uuid NOT NULL REFERENCES case_steps(id) ON DELETE CASCADE,
  attempt                    int  NOT NULL,
  data                       jsonb NOT NULL DEFAULT '{}',   -- validado contra step_kinds.output_schema
  submitted_by_type          actor_type NOT NULL,
  submitted_by_user_id       integer REFERENCES users(id),
  submitted_by_participant_id uuid REFERENCES participants(id),
  submitted_at               timestamptz NOT NULL DEFAULT now(),
  review_status              review_status NOT NULL DEFAULT 'pending',
  reviewed_by_user_id        integer REFERENCES users(id),
  reviewed_at                timestamptz,
  review_note                text,
  UNIQUE (case_step_id, attempt)
);

CREATE TABLE evidences (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id         uuid NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  case_step_id    uuid REFERENCES case_steps(id),
  submission_id   uuid REFERENCES step_submissions(id),
  document_id     uuid,                              -- FK a case_documents (abajo)
  kind            evidence_kind NOT NULL,
  storage_key     text,                              -- s3://bucket/org/case/...
  url             text,                              -- para kind='link' (registro en otra plataforma)
  filename        text,
  mime_type       text,
  size_bytes      bigint,
  sha256          text,
  capture_meta    jsonb NOT NULL DEFAULT '{}',       -- geo, dispositivo, IP, user-agent, OCR…
  uploaded_by_type actor_type NOT NULL,
  uploaded_by_id  text,                              -- user id (int) or participant id (uuid)
  created_at      timestamptz NOT NULL DEFAULT now(),
  CHECK (storage_key IS NOT NULL OR url IS NOT NULL)
);
CREATE INDEX evidences_case_idx ON evidences (case_id, created_at);

CREATE TABLE case_documents (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id             uuid NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  requirement_key     text NOT NULL,                 -- 'ine_representante'
  label               text NOT NULL,
  document_type_id    uuid NOT NULL REFERENCES document_types(id),
  party_id            uuid REFERENCES parties(id),   -- de quién es (NULL = del expediente)
  required            boolean NOT NULL DEFAULT true,
  max_age_days        int,                           -- efectiva: requisito ?? tipo
  status              doc_status NOT NULL DEFAULT 'pending',
  current_evidence_id uuid REFERENCES evidences(id),
  issued_at           date,                          -- metadato intrínseco (para max_age_days)
  expires_at          date,                          -- metadato intrínseco (para has_expiry)
  validated_by        integer REFERENCES users(id),
  validated_at        timestamptz,
  reused_from_id      uuid REFERENCES case_documents(id),
  UNIQUE (case_id, requirement_key)
);
CREATE INDEX case_documents_reuse_idx ON case_documents (party_id, document_type_id, status);
ALTER TABLE evidences ADD CONSTRAINT evidences_document_fk FOREIGN KEY (document_id) REFERENCES case_documents(id);

CREATE TABLE case_field_values (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id              uuid NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  field_key            text NOT NULL,
  value                jsonb NOT NULL,
  source               field_source NOT NULL,
  document_id          uuid REFERENCES case_documents(id),
  evidence_id          uuid REFERENCES evidences(id),
  case_step_id         uuid REFERENCES case_steps(id),   -- formulario que lo capturó
  confidence           numeric(4,3),                      -- solo para 'extracted'
  status               field_value_status NOT NULL DEFAULT 'suggested',
  created_by_type      actor_type NOT NULL,
  created_by_id        text,                              -- user id (int) or participant id (uuid)
  created_at           timestamptz NOT NULL DEFAULT now(),
  confirmed_by_user_id integer REFERENCES users(id),
  confirmed_at         timestamptz,
  CHECK (source <> 'extracted' OR document_id IS NOT NULL)
);
CREATE INDEX case_field_values_idx ON case_field_values (case_id, field_key, status);

-- Conflicto = más de un valor distinto vivo (sugerido o confirmado) para el mismo campo
CREATE VIEW case_field_conflicts AS
SELECT case_id, field_key, jsonb_agg(DISTINCT value) AS candidate_values, count(DISTINCT value) AS n
FROM case_field_values
WHERE status IN ('suggested', 'confirmed')
GROUP BY case_id, field_key
HAVING count(DISTINCT value) > 1;

CREATE TABLE case_access_grants (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id         uuid NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  participant_id  uuid NOT NULL REFERENCES participants(id),
  step_keys       text[],                            -- NULL = todos sus pasos asignados
  can_view_case   boolean NOT NULL DEFAULT false,    -- ¿ve el avance general?
  expires_at      timestamptz NOT NULL,
  revoked_at      timestamptz,
  created_by      integer REFERENCES users(id),
  created_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (case_id, participant_id)
);

-- ---------------------------------------------------------------------
-- Bitácora: append-only y encadenada (cada evento firma al anterior)
-- ---------------------------------------------------------------------
CREATE TABLE case_events (
  id           bigserial PRIMARY KEY,
  case_id      uuid NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  seq          int  NOT NULL,
  occurred_at  timestamptz NOT NULL DEFAULT clock_timestamp(),
  actor_type   actor_type NOT NULL,
  actor_id     text,                                 -- user id (int) or participant id (uuid)
  event_type   text NOT NULL,                        -- 'case.opened','step.submitted','step.approved'…
  case_step_id uuid REFERENCES case_steps(id),
  payload      jsonb NOT NULL DEFAULT '{}',
  prev_hash    text,
  hash         text NOT NULL,
  UNIQUE (case_id, seq)
);

-- Canonical text of the hashed event; timestamp rendered independent of session settings.
CREATE FUNCTION case_event_digest(
  p_prev text, p_case uuid, p_seq int, p_type text, p_actor_type actor_type,
  p_actor_id text, p_at timestamptz, p_payload jsonb
) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT encode(sha256(convert_to(
      coalesce(p_prev, 'GENESIS') || '|' || p_case || '|' || p_seq || '|' ||
      p_type || '|' || p_actor_type || '|' || coalesce(p_actor_id, '') || '|' ||
      to_char(p_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US') || '|' || p_payload::text, 'UTF8')), 'hex')
$$;

CREATE FUNCTION case_event_chain() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE last record;
BEGIN
  -- Serializa por expediente para que la cadena no se bifurque
  PERFORM pg_advisory_xact_lock(hashtext(NEW.case_id::text));
  SELECT seq, hash INTO last FROM case_events WHERE case_id = NEW.case_id ORDER BY seq DESC LIMIT 1;
  NEW.seq       := coalesce(last.seq, 0) + 1;
  NEW.prev_hash := last.hash;
  NEW.hash := case_event_digest(NEW.prev_hash, NEW.case_id, NEW.seq, NEW.event_type, NEW.actor_type,
                                NEW.actor_id, NEW.occurred_at, NEW.payload);
  RETURN NEW;
END $$;
CREATE TRIGGER case_events_chain BEFORE INSERT ON case_events
  FOR EACH ROW EXECUTE FUNCTION case_event_chain();

CREATE FUNCTION case_events_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'La bitácora es de solo escritura'; END $$;
CREATE TRIGGER case_events_no_update BEFORE UPDATE OR DELETE ON case_events
  FOR EACH ROW EXECUTE FUNCTION case_events_append_only();

-- Verifica la cadena completa de un expediente (botón "Verificar integridad")
CREATE FUNCTION verify_case_chain(p_case uuid) RETURNS TABLE (ok boolean, broken_at int) LANGUAGE plpgsql AS $$
DECLARE e record; prev text := NULL; expected text;
BEGIN
  FOR e IN SELECT * FROM case_events WHERE case_id = p_case ORDER BY seq LOOP
    expected := case_event_digest(prev, e.case_id, e.seq, e.event_type, e.actor_type, e.actor_id,
                                  e.occurred_at, e.payload);
    IF e.hash <> expected OR e.prev_hash IS DISTINCT FROM prev THEN
      ok := false; broken_at := e.seq; RETURN NEXT; RETURN;
    END IF;
    prev := e.hash;
  END LOOP;
  ok := true; broken_at := NULL; RETURN NEXT;
END $$;

-- ---------------------------------------------------------------------
-- Motor mínimo: folio, instanciación y avance del DAG
-- ---------------------------------------------------------------------
CREATE FUNCTION next_folio(p_case_type uuid) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v int; y int := extract(year FROM now()); prefix text;
BEGIN
  SELECT folio_prefix INTO prefix FROM case_types WHERE id = p_case_type;
  INSERT INTO folio_counters (case_type_id, year, last_value) VALUES (p_case_type, y, 1)
  ON CONFLICT (case_type_id, year) DO UPDATE SET last_value = folio_counters.last_value + 1
  RETURNING last_value INTO v;
  RETURN prefix || '-' || y || '-' || lpad(v::text, 6, '0');
END $$;

-- Recalcula qué pasos quedan listos (todas sus dependencias cerradas) y el % de avance
CREATE FUNCTION refresh_case_progress(p_case uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  UPDATE case_steps s SET status = 'ready'
  WHERE s.case_id = p_case AND s.status = 'blocked'
    AND NOT EXISTS (
      SELECT 1 FROM unnest(s.depends_on) d(key)
      JOIN case_steps dep ON dep.case_id = s.case_id AND dep.step_key = d.key
      WHERE dep.status NOT IN ('completed', 'skipped'));

  UPDATE cases c SET
    progress = sub.pct,
    current_stage = sub.stage,
    status = CASE WHEN sub.pct = 100 THEN 'completed'::case_status ELSE c.status END,
    closed_at = CASE WHEN sub.pct = 100 THEN now() ELSE c.closed_at END,
    updated_at = now()
  FROM (
    SELECT round(100.0 * count(*) FILTER (WHERE status IN ('completed','skipped','cancelled')) / count(*), 2) AS pct,
           (SELECT stage_key FROM case_steps x WHERE x.case_id = p_case
              AND x.status NOT IN ('completed','skipped','cancelled') ORDER BY position LIMIT 1) AS stage
    FROM case_steps WHERE case_id = p_case
  ) sub
  WHERE c.id = p_case;
END $$;

CREATE FUNCTION on_step_closed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM refresh_case_progress(NEW.case_id);
  RETURN NULL;
END $$;
CREATE TRIGGER case_steps_closed AFTER UPDATE OF status ON case_steps
  FOR EACH ROW WHEN (NEW.status IN ('completed', 'skipped', 'cancelled') AND OLD.status IS DISTINCT FROM NEW.status)
  EXECUTE FUNCTION on_step_closed();

-- Busca un documento vigente de la misma parte y tipo en otro expediente (reuso)
CREATE FUNCTION find_reusable_document(p_party uuid, p_type uuid, p_max_age int)
RETURNS case_documents LANGUAGE sql STABLE AS $$
  SELECT d.* FROM case_documents d
  JOIN document_types t ON t.id = d.document_type_id
  WHERE d.party_id = p_party AND d.document_type_id = p_type
    AND t.ownership = 'party' AND d.status = 'valid'
    AND (d.expires_at IS NULL OR d.expires_at > current_date)
    AND (p_max_age IS NULL OR d.issued_at >= current_date - p_max_age)
  ORDER BY d.validated_at DESC NULLS LAST
  LIMIT 1
$$;

-- Abre un expediente desde la versión publicada actual del tipo de trámite.
-- p_parties:    [{"party_id": "...", "role": "acreditado", "is_primary": true}, ...]
-- p_attributes: valores iniciales capturados al abrir (quedan como 'manual' confirmados)
-- Pasos: assignee 'party_role' → participante vinculado a esa parte.
-- Requisitos: si el tipo es de la parte y hay uno vigente en otro expediente, se reusa,
-- y los pasos cuyos requisitos quedan todos válidos se completan solos.
CREATE FUNCTION open_case(
  p_case_type uuid, p_manager integer, p_title text,
  p_parties jsonb, p_attributes jsonb DEFAULT '{}'
) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE
  ct record; ver record; v_case uuid; st jsonb; rq jsonb; i int := 0;
  a jsonb; a_type assignee_type; a_user integer; a_role text; a_part uuid; prim uuid;
  dt record; v_party uuid; v_age int; reuse case_documents; kv record;
BEGIN
  SELECT * INTO ct FROM case_types WHERE id = p_case_type;
  SELECT * INTO ver FROM case_type_versions WHERE id = ct.current_version_id AND status = 'published';
  IF ver.id IS NULL THEN RAISE EXCEPTION 'El tipo % no tiene versión publicada', ct.key; END IF;

  SELECT (p->>'party_id')::uuid INTO prim FROM jsonb_array_elements(p_parties) p
   WHERE coalesce((p->>'is_primary')::boolean, false) LIMIT 1;

  INSERT INTO cases (org_id, case_type_id, case_type_version_id, folio, title, manager_user_id,
                     primary_party_id, attributes, due_at)
  VALUES (ct.org_id, ct.id, ver.id, next_folio(ct.id), p_title, p_manager,
          prim, p_attributes,
          now() + make_interval(days => coalesce((ver.definition->>'sla_days')::int, 30)))
  RETURNING id INTO v_case;

  INSERT INTO case_events (case_id, actor_type, actor_id, event_type, payload)
  VALUES (v_case, 'user', p_manager::text, 'case.opened',
          jsonb_build_object('version', ver.version, 'definition_hash', ver.definition_hash));

  INSERT INTO case_parties (case_id, party_id, role, is_primary)
  SELECT v_case, (p->>'party_id')::uuid, p->>'role', coalesce((p->>'is_primary')::boolean, false)
  FROM jsonb_array_elements(p_parties) p;

  -- Valores iniciales → procedencia manual confirmada
  FOR kv IN SELECT * FROM jsonb_each(p_attributes) LOOP
    INSERT INTO case_field_values (case_id, field_key, value, source, status, created_by_type, created_by_id,
                                   confirmed_by_user_id, confirmed_at)
    VALUES (v_case, kv.key, kv.value, 'manual', 'confirmed', 'user', p_manager::text, p_manager, now());
  END LOOP;

  -- Requisitos → documentos del expediente (con reuso)
  FOR rq IN SELECT * FROM jsonb_array_elements(coalesce(ver.definition->'requirements', '[]')) LOOP
    SELECT * INTO dt FROM document_types WHERE org_id = ct.org_id AND key = rq->>'document_type';
    IF dt.id IS NULL THEN RAISE EXCEPTION 'Tipo de documento % no existe en el catálogo', rq->>'document_type'; END IF;

    v_party := NULL;
    IF rq ? 'about_role' THEN
      SELECT party_id INTO v_party FROM case_parties WHERE case_id = v_case AND role = rq->>'about_role' LIMIT 1;
    END IF;
    v_age := coalesce((rq->>'max_age_days')::int, dt.max_age_days);

    reuse := NULL;
    IF dt.ownership = 'party' AND v_party IS NOT NULL THEN
      reuse := find_reusable_document(v_party, dt.id, v_age);
    END IF;

    INSERT INTO case_documents (case_id, requirement_key, label, document_type_id, party_id, required, max_age_days,
                                status, current_evidence_id, issued_at, expires_at, validated_at, reused_from_id)
    VALUES (v_case, rq->>'key', rq->>'label', dt.id, v_party, coalesce((rq->>'required')::boolean, true), v_age,
            CASE WHEN reuse.id IS NOT NULL THEN 'valid'::doc_status ELSE 'pending'::doc_status END,
            reuse.current_evidence_id, reuse.issued_at, reuse.expires_at,
            CASE WHEN reuse.id IS NOT NULL THEN now() END, reuse.id);

    IF reuse.id IS NOT NULL THEN
      INSERT INTO case_events (case_id, actor_type, event_type, payload)
      VALUES (v_case, 'system', 'document.reused',
              jsonb_build_object('requirement', rq->>'key', 'from_case', reuse.case_id, 'from_document', reuse.id));
    END IF;
  END LOOP;

  -- Pasos
  FOR st IN SELECT * FROM jsonb_array_elements(ver.definition->'steps') LOOP
    i := i + 1;
    a := coalesce(st->'assignee', '{"type":"manager"}');
    a_user := NULL; a_role := NULL; a_part := NULL;
    CASE a->>'type'
      WHEN 'manager' THEN a_type := 'manager';
      WHEN 'role'    THEN a_type := 'role'; a_role := a->>'role';
      WHEN 'user'    THEN a_type := 'user'; a_user := (a->>'user_id')::integer;
      WHEN 'party_role' THEN
        a_type := 'participant';
        SELECT pa.id INTO a_part FROM case_parties cp JOIN participants pa ON pa.party_id = cp.party_id
         WHERE cp.case_id = v_case AND cp.role = a->>'role' ORDER BY pa.created_at LIMIT 1;
        IF a_part IS NULL THEN a_type := 'manager'; END IF;   -- sin contacto: lo cubre el gestor
      ELSE RAISE EXCEPTION 'assignee.type desconocido: %', a->>'type';
    END CASE;

    INSERT INTO case_steps (case_id, step_key, stage_key, name, kind, config, depends_on, position,
                            requires_review, reviewer_role, assignee_type, assignee_user_id,
                            assignee_role, assignee_participant_id, due_at)
    VALUES (v_case, st->>'key', st->>'stage', st->>'name', st->>'kind', coalesce(st->'config', '{}'),
            coalesce(ARRAY(SELECT jsonb_array_elements_text(st->'depends_on')), '{}'), i,
            coalesce((st->'review'->>'required')::boolean, false), st->'review'->>'role',
            a_type, a_user, a_role, a_part,
            CASE WHEN st ? 'due_in_days' THEN now() + make_interval(days => (st->>'due_in_days')::int) END);
  END LOOP;

  -- Pasos cuyos requisitos ya están todos válidos (por reuso) → completados
  UPDATE case_steps s SET status = 'completed', completed_at = now()
  WHERE s.case_id = v_case
    AND jsonb_array_length(coalesce(s.config->'fulfills', '[]')) > 0
    AND NOT EXISTS (
      SELECT 1 FROM jsonb_array_elements_text(s.config->'fulfills') f(req)
      LEFT JOIN case_documents d ON d.case_id = s.case_id AND d.requirement_key = f.req
      WHERE d.status IS DISTINCT FROM 'valid');

  INSERT INTO case_events (case_id, actor_type, event_type, case_step_id, payload)
  SELECT v_case, 'system', 'step.auto_completed', id, jsonb_build_object('step', step_key, 'reason', 'documents_reused')
  FROM case_steps WHERE case_id = v_case AND status = 'completed';

  -- Acceso de participantes externos a sus pasos
  INSERT INTO case_access_grants (case_id, participant_id, expires_at, created_by)
  SELECT DISTINCT v_case, assignee_participant_id, now() + interval '30 days', p_manager
  FROM case_steps WHERE case_id = v_case AND assignee_participant_id IS NOT NULL;

  PERFORM refresh_case_progress(v_case);
  RETURN v_case;
END $$;

-- Un humano elige el valor bueno de un campo: confirma uno, retira los demás vivos,
-- y actualiza cases.attributes (lo que usan los filtros).
CREATE FUNCTION confirm_field_value(p_value uuid, p_user integer) RETURNS void LANGUAGE plpgsql AS $$
DECLARE v record;
BEGIN
  SELECT * INTO v FROM case_field_values WHERE id = p_value;
  UPDATE case_field_values SET status = 'superseded'
   WHERE case_id = v.case_id AND field_key = v.field_key AND id <> v.id AND status IN ('suggested', 'confirmed');
  UPDATE case_field_values SET status = 'confirmed', confirmed_by_user_id = p_user, confirmed_at = now()
   WHERE id = v.id;
  UPDATE cases SET attributes = jsonb_set(attributes, ARRAY[v.field_key], v.value), updated_at = now()
   WHERE id = v.case_id;
  -- p_user NULL = automatic confirmation by the system (high-confidence extraction)
  INSERT INTO case_events (case_id, actor_type, actor_id, event_type, payload)
  VALUES (v.case_id, CASE WHEN p_user IS NULL THEN 'system' ELSE 'user' END::actor_type, p_user::text, 'field.confirmed',
          jsonb_build_object('field', v.field_key, 'value', v.value, 'source', v.source));
END $$;

-- Lo que impide cerrar una autorización: documentos que muestra y no están válidos,
-- y campos en conflicto cuya definición dice on_conflict = "block".
CREATE FUNCTION step_blockers(p_step uuid)
RETURNS TABLE (kind text, ref text, detail text) LANGUAGE sql STABLE AS $$
  WITH s AS (
    SELECT cs.*, v.definition FROM case_steps cs
    JOIN cases c ON c.id = cs.case_id
    JOIN case_type_versions v ON v.id = c.case_type_version_id
    WHERE cs.id = p_step
  )
  SELECT 'document', d.requirement_key, 'estado: ' || d.status
  FROM s JOIN case_documents d ON d.case_id = s.case_id
  WHERE d.requirement_key IN (SELECT jsonb_array_elements_text(s.config->'show'->'documents'))
    AND d.status NOT IN ('valid', 'waived')
  UNION ALL
  SELECT 'conflict', cf.field_key, 'valores: ' || cf.candidate_values::text
  FROM s JOIN case_field_conflicts cf ON cf.case_id = s.case_id
  WHERE EXISTS (SELECT 1 FROM jsonb_array_elements(s.definition->'fields') f
                WHERE f->>'key' = cf.field_key AND f->>'on_conflict' = 'block')
$$;

CREATE FUNCTION guard_approval_close() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE b text;
BEGIN
  SELECT string_agg(kind || ':' || ref || ' (' || detail || ')', '; ') INTO b FROM step_blockers(NEW.id);
  IF b IS NOT NULL THEN
    RAISE EXCEPTION 'No se puede cerrar "%": %', NEW.name, b;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER case_steps_guard_approval BEFORE UPDATE OF status ON case_steps
  FOR EACH ROW WHEN (NEW.kind = 'approval' AND NEW.status = 'completed' AND OLD.status IS DISTINCT FROM NEW.status)
  EXECUTE FUNCTION guard_approval_close();

-- Vista para la bandeja "Mis pendientes" (internos)
CREATE VIEW inbox_items AS
SELECT s.id AS step_id, s.step_key, s.name AS step_name, s.kind, s.status, s.due_at,
       c.id AS case_id, c.org_id, c.folio, c.title, c.manager_user_id, ct.name AS case_type,
       p.legal_name AS titular,
       s.assignee_type, s.assignee_user_id, s.assignee_role, s.assignee_participant_id, s.reviewer_role
FROM case_steps s
JOIN cases c       ON c.id = s.case_id
JOIN case_types ct ON ct.id = c.case_type_id
LEFT JOIN parties p ON p.id = c.primary_party_id
WHERE s.status IN ('ready', 'in_progress', 'in_review', 'changes_requested')
  AND c.status = 'open';
