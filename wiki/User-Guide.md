# User Guide

## Registering and signing in

Navigate to `/auth/register` to create an account. The very first account registered on a fresh instance is automatically granted the **admin** role. All subsequent accounts receive the **editor** role.

If the admin has enabled SSO, a login button for the configured provider will appear on the login page alongside the username/password form.

---

## Note types

Each item you create has a type. The type determines how the content is stored and displayed.

| Type | Description |
|------|-------------|
| **Note** | Plain text. Supports multi-line content. |
| **Rich text** | Formatted text with bold, italic, headings, and lists. |
| **List** | A checklist where each item can be checked off individually. Supports categories and configurable completed-item behaviour. |
| **Code** | A code snippet with syntax highlighting. Choose from JavaScript, TypeScript, Python, Bash, SQL, JSON, HTML, CSS, or Other. |
| **Image** | An image upload. |
| **Drawing** | A freehand sketch created in the app. |

---

## Creating items

Click the **+** button (bottom-right) to open a new item. Select the type from the toolbar, add a title and content, then click the back arrow or tap outside to save.

For lists, press **Enter** after each line to add a checklist item. Double-click any checked item on the dashboard to toggle it.

---

## Organising items

### Pinning

Click the pin icon on any card to keep it at the top of the dashboard. Pinned items appear in their own row above regular items.

### Colours

Open the card menu (⋮) and select a background colour. Text automatically adjusts to remain readable against the chosen colour. Available colours: yellow, blue, green, red, purple, teal, pink, orange, or default (follows your theme).

### Labels

Labels are user-defined tags with a custom colour. You can apply multiple labels to a single item.

**Creating a label:**
1. Open the side drawer → **Labels** section → **Manage labels**
2. Enter a name, pick a colour, click **Add**

**Applying a label to an item:**
1. Open the card menu (⋮) → **Labels**
2. Toggle the labels you want

**Filtering by label:**
Click any label chip in the side drawer or on a card to filter the dashboard to items with that label.

---

## Archiving and trash

- **Archive** — moves an item out of the main view without deleting it. Access archived items from the side drawer.
- **Trash** — soft-deletes an item. Trashed items are permanently deleted after the retention period configured by your admin (default 30 days). Access the trash from the side drawer.
- Items can be restored from both archive and trash.

---

## Sharing

Items can be shared with other users on the same instance.

1. Open the card menu (⋮) → **Share**
2. Type the username of the person you want to share with
3. Choose **View only** or **Can edit**
4. Click **Share**

Shared items appear in the recipient's dashboard with a "Shared by …" badge. A recipient with edit access can modify the item's content; only the owner can delete the item or change sharing settings.

To remove a share, open the card menu → **Share** → click the × next to the user.

---

## Backup and restore

### Exporting your notes

Your data can be exported as a JSON file via the API:

```
GET https://<your-domain>/api/backup
```

Add query parameters to include archived or trashed items:

```
GET /api/backup?include_trashed=true&include_archived=true
```

The response is a JSON object containing all your items, labels, and metadata.

### Restoring from a backup

```
POST https://<your-domain>/api/restore
Content-Type: application/json

<backup JSON body>
```

Restore always creates new items — it never overwrites existing ones.

---

## Account settings

Open the side drawer → click your name at the top to access your profile.

| Setting | Description |
|---------|-------------|
| Display name | The name shown to other users |
| Email | Optional; used for display only |
| Avatar | Upload a profile image |
| Theme | Light or dark |
| Accent colour | One of 8 preset colours |
| Text size | Small, medium, or large |

### Changing your password

Profile → **Change password**. Requires your current password.

---

## Installing as an app (PWA)

Nota is a Progressive Web App. On supported browsers (Chrome, Edge, Safari on iOS) you will see an **Install** prompt. Once installed it runs in a standalone window with its own icon, indistinguishable from a native app.

**App shortcuts** are available on Android and desktop — long-press or right-click the app icon for:
- New Note
- New List

### Offline use

The service worker caches the app shell and recently viewed content. While offline:
- The dashboard displays cached items
- Changes you make are queued and synced automatically when the connection is restored
- A dedicated offline page is shown if you navigate to an uncached route
