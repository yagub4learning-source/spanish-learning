begin;

-- Allow visitors to add one validated card at a time without direct table insert access.
create or replace function public.add_manual_flashcard(
  p_front text,
  p_back text,
  p_category text default '',
  p_direction text default 'Recognition'
) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  next_order integer;
  new_card_id text := gen_random_uuid()::text;
  category_name text;
begin
  if p_front is null or length(btrim(p_front)) not between 1 and 4000 then
    raise exception 'Invalid front side';
  end if;
  if p_back is null or length(btrim(p_back)) not between 1 and 4000 then
    raise exception 'Invalid answer';
  end if;
  if length(btrim(coalesce(p_category, ''))) > 80 then
    raise exception 'Category must be 80 characters or fewer';
  end if;
  if p_direction not in ('Recognition', 'Recall') then
    raise exception 'Invalid card direction';
  end if;

  category_name := coalesce(nullif(btrim(p_category), ''), 'Ручные карточки') || ' · ' || p_direction;

  perform pg_advisory_xact_lock(hashtext('shared_flashcards_sort_order'));
  select coalesce(max(sort_order), 0) + 1 into next_order
    from public.shared_flashcards;

  insert into public.shared_flashcards (card_id, front, back, category, sort_order)
  values (new_card_id, btrim(p_front), btrim(p_back), category_name, next_order);

  return new_card_id;
end;
$$;

revoke all on function public.add_manual_flashcard(text, text, text, text) from public, anon, authenticated;
grant execute on function public.add_manual_flashcard(text, text, text, text) to anon, authenticated;

notify pgrst, 'reload schema';
commit;
