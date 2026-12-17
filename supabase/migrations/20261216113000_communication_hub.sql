CREATE TABLE public.communication_contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 120),
  phone text NOT NULL CHECK (phone ~ '^\+[1-9][0-9]{7,14}$'),
  channels text[] NOT NULL DEFAULT ARRAY['sms']::text[]
    CHECK (cardinality(channels) > 0 AND channels <@ ARRAY['sms', 'whatsapp']::text[]),
  tags text[] NOT NULL DEFAULT ARRAY[]::text[],
  marketing_opt_in boolean NOT NULL DEFAULT false,
  consent_source text,
  consented_at timestamptz,
  consent_revoked_at timestamptz,
  created_by uuid NOT NULL REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    NOT marketing_opt_in
    OR (
      consent_source IS NOT NULL
      AND length(btrim(consent_source)) > 0
      AND consented_at IS NOT NULL
      AND consent_revoked_at IS NULL
    )
  )
);

CREATE TABLE public.communication_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 120),
  channel text NOT NULL CHECK (channel IN ('sms', 'whatsapp')),
  purpose text NOT NULL CHECK (purpose IN ('marketing', 'transactional')),
  body text NOT NULL CHECK (length(btrim(body)) BETWEEN 1 AND 4000),
  created_by uuid NOT NULL REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.communication_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 120),
  channel text NOT NULL CHECK (channel IN ('sms', 'whatsapp')),
  template_id uuid REFERENCES public.communication_templates(id) ON DELETE SET NULL,
  body text NOT NULL CHECK (length(btrim(body)) BETWEEN 1 AND 4000),
  status text NOT NULL DEFAULT 'draft' CHECK (status = 'draft'),
  created_by uuid NOT NULL REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.communication_campaign_contacts (
  campaign_id uuid NOT NULL REFERENCES public.communication_campaigns(id) ON DELETE CASCADE,
  contact_id uuid NOT NULL REFERENCES public.communication_contacts(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (campaign_id, contact_id)
);

ALTER TABLE public.communication_contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.communication_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.communication_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.communication_campaign_contacts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage communication contacts"
  ON public.communication_contacts FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins manage communication templates"
  ON public.communication_templates FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins manage communication campaigns"
  ON public.communication_campaigns FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins manage communication campaign contacts"
  ON public.communication_campaign_contacts FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.communication_contacts,
  public.communication_templates,
  public.communication_campaigns,
  public.communication_campaign_contacts
TO authenticated;

CREATE OR REPLACE FUNCTION public.guard_communication_campaign_contact()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  contact_is_eligible boolean;
BEGIN
  SELECT contact.marketing_opt_in AND campaign.channel = ANY(contact.channels)
  INTO contact_is_eligible
  FROM public.communication_contacts AS contact
  JOIN public.communication_campaigns AS campaign ON campaign.id = NEW.campaign_id
  WHERE contact.id = NEW.contact_id;

  IF contact_is_eligible IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Campaign recipients must have marketing consent for the selected channel.';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER guard_communication_campaign_contact
  BEFORE INSERT OR UPDATE OF campaign_id, contact_id
  ON public.communication_campaign_contacts
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_communication_campaign_contact();

CREATE OR REPLACE FUNCTION public.create_communication_campaign(
  p_name text,
  p_channel text,
  p_body text,
  p_template_id uuid,
  p_contact_ids uuid[]
)
RETURNS uuid
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  new_campaign_id uuid;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Only administrators can create communication campaigns.';
  END IF;

  IF p_name IS NULL OR length(btrim(p_name)) NOT BETWEEN 1 AND 120
    OR p_body IS NULL OR length(btrim(p_body)) NOT BETWEEN 1 AND 4000
    OR p_channel IS NULL OR p_channel NOT IN ('sms', 'whatsapp')
    OR cardinality(p_contact_ids) IS NULL
    OR cardinality(p_contact_ids) = 0 THEN
    RAISE EXCEPTION 'Invalid campaign details.';
  END IF;

  IF p_template_id IS NOT NULL AND NOT EXISTS (
    SELECT 1
    FROM public.communication_templates AS template
    WHERE template.id = p_template_id
      AND template.channel = p_channel
      AND template.purpose = 'marketing'
  ) THEN
    RAISE EXCEPTION 'The selected template is not available for this campaign channel.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM unnest(p_contact_ids) AS requested(contact_id)
    LEFT JOIN public.communication_contacts AS contact ON contact.id = requested.contact_id
    WHERE contact.id IS NULL
      OR NOT contact.marketing_opt_in
      OR NOT (p_channel = ANY(contact.channels))
  ) THEN
    RAISE EXCEPTION 'All campaign recipients must have marketing consent for the selected channel.';
  END IF;

  INSERT INTO public.communication_campaigns (name, channel, template_id, body, created_by)
  VALUES (btrim(p_name), p_channel, p_template_id, btrim(p_body), auth.uid())
  RETURNING id INTO new_campaign_id;

  INSERT INTO public.communication_campaign_contacts (campaign_id, contact_id)
  SELECT new_campaign_id, requested.contact_id
  FROM (SELECT DISTINCT unnest(p_contact_ids) AS contact_id) AS requested;

  RETURN new_campaign_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_communication_campaign(text, text, text, uuid, uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_communication_campaign(text, text, text, uuid, uuid[]) TO authenticated;
