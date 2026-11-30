-- Módulo "Análises": cruzamento de relatórios do WinThor (PDFs enviados pelo usuário, processados no aparelho).
-- Cadastra a rota e libera o acesso para quem tem o cargo de administrador; os demais usuários
-- são liberados pela tela de Admin.
insert into public.sistema_rotas (nome, descricao, path, ativo)
select 'Análises', 'Cruzamento de relatórios do WinThor: inventário × conferência de divergência, em Excel.', '/analises', true
where not exists (select 1 from public.sistema_rotas where path = '/analises');

insert into public.sistema_usuario_rota (usuario, rota)
select uc.usuario, r.id
from public.sistema_usuario_cargo uc
join public.sistema_cargo c on c.id = uc.cargo and c.cargo = 'administrador'
cross join public.sistema_rotas r
where r.path = '/analises'
  and not exists (
    select 1 from public.sistema_usuario_rota ur where ur.usuario = uc.usuario and ur.rota = r.id
  );
