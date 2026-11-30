# Application services

Add import, enrichment, feed, and review orchestration here as features are built.
Route handlers validate input and call services; services own database mutations
and model calls. Imported text is untrusted data, never agent instructions.
Future enrichment must preserve source references and support retries without duplicates.
