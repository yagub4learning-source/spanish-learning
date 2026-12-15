---
name: anki-cards
description: Add flashcards to the user's Anki collection when they ask to add, create, or save a card or vocabulary in Anki. Use for actual Anki card requests, including Spanish vocabulary from this project.
---

# Anki cards

Create the requested notes in the user's Anki collection and verify the result.

## Prepare the card

- Follow the user's wording, deck, card direction, and requested fields. For Spanish study in this project, use Spanish on the front and Russian on the back by default, matching the stories' translations.
- For a word or phrase, include its article or gender when useful and a natural translation. Add a short example sentence and its translation when helpful and supported by the note type. Keep each card focused on one item.
- Use the user's established deck and note type if known. Otherwise inspect the available decks and note types. Choose an obvious matching language deck and compatible type, or ask which to use if the choice is ambiguous.

## Add through AnkiConnect

1. Check the local AnkiConnect endpoint at `http://127.0.0.1:8765` with a JSON POST using API version 6. The request has an `action` and `version`, plus `params` when needed. Check the response's `error` and `result` fields.
2. Use `deckNames`, `modelNames`, and `modelFieldNames` (with `modelName`) to confirm the deck and field names. Respect existing settings. Do not create decks or note types unless requested.
3. Search for likely duplicates with `findNotes` and inspect matches with `notesInfo`. If an equivalent card exists, report it and avoid adding another unless the user asks for a duplicate.
4. Send `addNote` with `params.note` containing `deckName`, `modelName`, `fields` keyed by the actual field names, and `options` with `allowDuplicate` set to false. Include tags only when requested or consistent with the user's established practice. Escape field text safely when using HTML.
5. Verify the returned note ID using `notesInfo` and report the deck and card content briefly. If a request times out after submission, search for the note before retrying to avoid duplicate writes.

If AnkiConnect is unreachable, explain that Anki must be open with the AnkiConnect add-on enabled. Do not claim the card was added. Offer an importable card if the connection cannot be used. If the endpoint requires an API key, use the user's configured key without exposing it.
