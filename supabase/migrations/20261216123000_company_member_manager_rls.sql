CREATE OR REPLACE FUNCTION public.can_manage_company_members(_empresa_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() = _empresa_user_id
  OR EXISTS (
    SELECT 1
    FROM public.empresa_membros em
    WHERE em.empresa_user_id = _empresa_user_id
      AND em.membro_user_id = auth.uid()
      AND em.status = 'active'
      AND em.role = 'gestor'
  );
$$;

REVOKE ALL ON FUNCTION public.can_manage_company_members(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_manage_company_members(uuid) TO authenticated;

CREATE POLICY "Gestor gere membros da empresa"
  ON public.empresa_membros FOR ALL
  TO authenticated
  USING (public.can_manage_company_members(empresa_user_id))
  WITH CHECK (public.can_manage_company_members(empresa_user_id));
