create index waitlist_entries_event_registration_idx on public.waitlist_entries (event_id, registration_id);
create index seat_offers_event_entry_idx on public.seat_offers (event_id, waitlist_entry_id);
create index notifications_event_offer_idx on public.notifications (event_id, offer_id);
