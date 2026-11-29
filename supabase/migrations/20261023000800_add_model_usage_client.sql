alter table public.model_usage
  add column if not exists client text not null default 'python-rag'
  check (client in ('python-rag', 'continue'));
