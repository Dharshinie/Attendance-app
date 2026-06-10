ALTER TABLE public.workers
  ADD COLUMN IF NOT EXISTS employee_id text,
  ADD COLUMN IF NOT EXISTS note text,
  ADD COLUMN IF NOT EXISTS country_code text NOT NULL DEFAULT '+91';

CREATE UNIQUE INDEX IF NOT EXISTS workers_employee_id_unique
  ON public.workers (employee_id) WHERE employee_id IS NOT NULL;