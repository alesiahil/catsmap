-- Фото загружаются из браузера напрямую в Storage по подписанной ссылке (без нашего сервера),
-- поэтому размер и тип файла проверяет сам bucket. Повторный запуск безопасен.
update storage.buckets
   set file_size_limit = 5 * 1024 * 1024,
       allowed_mime_types = array['image/jpeg', 'image/webp', 'image/png']
 where id = 'photos';
