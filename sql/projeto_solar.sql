-- Projeto Solar (aba "PROJETO" do negócio solar): projetos executivos (unifilar, planta, situação) por negócio.
-- Armazenamento chave/valor por negócio (projetos/<id> e imagens/<id>_cob|loc|med). Mesmo controle de acesso do Orçamento Solar.
-- Catálogo e configurações do módulo ficam em public.solar_config (ids 'proj_catalogo' e 'proj_config'; só admin grava).
create table if not exists public.neg_projeto_solar(
  negocio_id uuid not null references public.negocios(id) on delete cascade,
  chave text not null,
  dados jsonb not null default '{}'::jsonb,
  atualizado_por uuid default auth.uid(),
  atualizado_em timestamptz not null default now(),
  primary key (negocio_id, chave)
);
alter table public.neg_projeto_solar enable row level security;
create policy ler on public.neg_projeto_solar for select to authenticated
  using ((select orcarede.meu_nivel()) is not null and privado.ve_negocio(negocio_id));
create policy criar on public.neg_projeto_solar for insert to authenticated
  with check ((select orcarede.meu_nivel()) in ('admin','editar') and privado.ve_negocio(negocio_id));
create policy alterar on public.neg_projeto_solar for update to authenticated
  using ((select orcarede.meu_nivel()) in ('admin','editar') and privado.ve_negocio(negocio_id))
  with check ((select orcarede.meu_nivel()) in ('admin','editar') and privado.ve_negocio(negocio_id));
create policy apagar on public.neg_projeto_solar for delete to authenticated
  using ((select orcarede.meu_nivel()) in ('admin','editar') and privado.ve_negocio(negocio_id));
grant select,insert,update,delete on public.neg_projeto_solar to authenticated;
