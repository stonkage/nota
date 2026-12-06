# API

Another app or a script can read and update **chosen notes** with a personal API token, for example a garden app that adds low-stock items to a shopping list.

## Make a token

Profile (click your avatar), **API tokens**:

1. Give it a name, for example "Garden app".
2. Tick the notes it may use. You can pick notes you own, or notes shared with you with edit access. A read-only token can also use notes shared with you read-only.
3. Leave **Allow it to edit these notes** on if it needs to change them.
4. Click **Create token**, then copy the token. It starts with `nota_` and **is shown only once**.

The list shows each token's notes, whether it can edit, and when it was last used. **Revoke** stops it at once. You can have up to 20 tokens.

## What a token can do

Only two calls, and only on its own notes:

| Call | What it does |
|------|--------------|
| `GET /api/v1/items` | The token's notes, with their checklist items |
| `PUT /api/v1/items/{id}` | Update one of them (needs a token that can edit). Fields you leave out are unchanged; `checklist_items`, when sent, **replaces the whole list**, so read it first and send it back with your change |

Send the token in a header: `Authorization: Bearer nota_...`.

A token cannot do anything else: no new notes, no deleting, no sharing, no backups, no admin, no profile, no making or revoking tokens. The backend checks this on every request, whatever path is used. It never carries more than editor rights, even when an admin made it. Only a SHA-256 hash of the token is stored.

Example: add an item to a list.

```sh
T=nota_...
curl -s -H "Authorization: Bearer $T" https://notes.example.com/api/v1/items        # find the list and its checklist_items
curl -s -X PUT -H "Authorization: Bearer $T" -H "Content-Type: application/json" \
  -d '{"checklist_items":[{"text":"Hose fitting","checked":false,"position":1},{"text":"Gyganic","checked":false,"position":2}]}' \
  https://notes.example.com/api/v1/items/42
```

The end-to-end check of all of this is `tests/api_tokens_e2e.py`. Run it only against a throwaway instance: it registers users.
