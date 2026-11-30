-- Exclusão de usuários pelo Admin (auth.admin.deleteUser):
-- 1. Cargos e acessos a módulos do usuário são apagados junto (antes bloqueavam a exclusão: NO ACTION).
-- 2. Dados de conferência criados pelo usuário são MANTIDOS: o vínculo com o autor só fica vazio.
--    Antes, conf_registro e conf_modelo_item estavam em CASCADE, e apagar o usuário apagaria os
--    registros de conferência (e as pesagens ligadas a eles) que ele criou.

alter table public.sistema_usuario_cargo drop constraint if exists sistema_usuario_cargo_usuario_fkey;
alter table public.sistema_usuario_cargo
  add constraint sistema_usuario_cargo_usuario_fkey foreign key (usuario) references auth.users(id) on delete cascade;

alter table public.sistema_usuario_rota drop constraint if exists sistema_usuario_rota_usuario_fkey;
alter table public.sistema_usuario_rota
  add constraint sistema_usuario_rota_usuario_fkey foreign key (usuario) references auth.users(id) on delete cascade;

alter table public.conf_registro drop constraint if exists conf_registro_criador_id_fkey;
alter table public.conf_registro
  add constraint conf_registro_criador_id_fkey foreign key (criador_id) references auth.users(id) on delete set null;

alter table public.conf_modelo_item drop constraint if exists conf_modelo_item_criador_id_fkey;
alter table public.conf_modelo_item
  add constraint conf_modelo_item_criador_id_fkey foreign key (criador_id) references auth.users(id) on delete set null;
