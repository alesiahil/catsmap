-- Приглашение сразу в несколько точек: строки point_invites с общим group_token.
-- Ссылка t.me/<бот>?startapp=join_<group_token> добавляет во все точки группы.
-- Повторный запуск безопасен.
alter table point_invites add column if not exists group_token text;
create index if not exists point_invites_group_idx on point_invites (group_token);
