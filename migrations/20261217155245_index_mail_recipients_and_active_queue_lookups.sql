create index event_mail_recipient on seatrelay_private.event_mail(recipient_id);
create index team_invites_due on seatrelay_private.team_invites(retry_at)
 where sent_at is null and attempts<5;
create index confirmed_event_reminders on public.event_registrations(event_id,updated_at)
 where status='confirmed';
