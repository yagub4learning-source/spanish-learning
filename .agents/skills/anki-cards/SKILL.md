---
name: anki-cards
description: Add flashcards to the user's Anki collection when they ask to add, create, or save a card or vocabulary in Anki. Use for actual Anki card requests, including Spanish vocabulary from this project.
---

# Anki cards

Create the requested notes in the user's Anki collection and verify the result.

## Add through AnkiConnect

Use the command-line `curl` for AnkiConnect API calls. Send JSON with `-H 'Content-Type: application/json'` and `--data`. For example, check the API version with

```sh
curl -X POST http://localhost:8765/ \
  -H 'Content-Type: application/json' \
  --data '{"action":"version","version":6}'
```

1. Check the local AnkiConnect endpoint at `localhost:8765` with a JSON POST using API version 6. The request has an `action` and `version`, plus `params` when needed. Check the response's `error` and `result` fields. If the sandbox cannot connect, retry the read-only version check outside the sandbox using the available approval mechanism. A sandbox connection failure alone does not establish that Anki is offline.
2. Use `deckNames`, `modelNames`, and `modelFieldNames` (with `modelName`) to confirm the deck and field names. Respect existing settings. Do not create decks or note types unless requested.
3. Search for likely duplicates with `findNotes` and inspect matches with `notesInfo`. If an equivalent card exists, report it and avoid adding another unless the user asks for a duplicate.
4. Send `addNote` with `params.note` containing `deckName`, `modelName`, `fields` keyed by the actual field names, and `options` with `allowDuplicate` set to false. Include tags only when requested or consistent with the user's established practice. Escape field text safely when using HTML.
5. Verify the returned note ID using `notesInfo` and report the deck and card content briefly. If a request times out after submission, search for the note before retrying to avoid duplicate writes.

If AnkiConnect is unreachable, explain that Anki must be open with the AnkiConnect add-on enabled. Do not claim the card was added. Offer an importable card if the connection cannot be used. If the endpoint requires an API key, use the user's configured key without exposing it.
