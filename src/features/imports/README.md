# Imports

Own pasted URL validation, WhatsApp text-export parsing, source detection,
canonicalization, deduplication, and import-result UI here.
Start with manual URLs, then add WhatsApp. Reddit/X exports are later adapters;
their formats and access must be verified against real samples first.
Keep parsers pure and persistence in `src/server/services/`.
