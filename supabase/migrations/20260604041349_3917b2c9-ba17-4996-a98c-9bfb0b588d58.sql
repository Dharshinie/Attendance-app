
create policy "auth read worker docs" on storage.objects for select to authenticated using (bucket_id = 'worker-documents');
create policy "auth insert worker docs" on storage.objects for insert to authenticated with check (bucket_id = 'worker-documents');
create policy "auth update worker docs" on storage.objects for update to authenticated using (bucket_id = 'worker-documents');
create policy "auth delete worker docs" on storage.objects for delete to authenticated using (bucket_id = 'worker-documents');
