#!/usr/bin/env python3
"""
End-to-end check of personal API tokens against a THROWAWAY Nota (empty database: the first
user registered becomes admin). Never point it at the real instance.

    WEB=http://127.0.0.1:3000 API=http://127.0.0.1:8000 python3 tests/api_tokens_e2e.py

WEB is the Next.js app (public routes), API the FastAPI backend (to prove the backend itself
enforces the token's limits, not only the /api/v1 pass-through).
"""
import json
import os
import sys
import urllib.error
import urllib.request

WEB = os.environ.get("WEB", "http://127.0.0.1:3000").rstrip("/")
API = os.environ.get("API", "http://127.0.0.1:8000").rstrip("/")
results = []


def call(method, url, body=None, cookie=None, bearer=None):
    headers = {"Content-Type": "application/json"}
    if cookie:
        headers["Cookie"] = cookie
    if bearer:
        headers["Authorization"] = "Bearer " + bearer
    req = urllib.request.Request(url, json.dumps(body).encode() if body is not None else None, headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            raw = r.read()
            return r.status, (json.loads(raw) if raw else None), r.headers
    except urllib.error.HTTPError as e:
        raw = e.read()
        try:
            data = json.loads(raw) if raw else None
        except ValueError:
            data = raw.decode(errors="replace")
        return e.code, data, e.headers


def check(name, cond, detail=""):
    results.append((bool(cond), name, detail))


def session(user, pw):
    call("POST", WEB + "/api/auth/register", {"username": user, "password": pw})
    st, _, h = call("POST", WEB + "/api/auth/login", {"username": user, "password": pw})
    assert st == 200, "login " + user
    return "; ".join(c.split(";")[0] for c in h.get_all("Set-Cookie"))


rob = session("rob", "correct horse battery 1")
other = session("other", "correct horse battery 2")

_, bunnings, _ = call("POST", WEB + "/api/items", {"title": "Bunnings", "item_type": "list", "checklist_items": [{"text": "Hose fitting", "position": 1}]}, cookie=rob)
_, secret, _ = call("POST", WEB + "/api/items", {"title": "Private", "content": "do not read"}, cookie=rob)
_, others, _ = call("POST", WEB + "/api/items", {"title": "Other's list", "item_type": "list"}, cookie=other)

# --- making tokens ---
st, tok, _ = call("POST", WEB + "/api/me/tokens", {"name": "Garden app", "item_ids": [bunnings["id"]], "can_edit": True}, cookie=rob)
check("create token", st == 201 and tok["token"].startswith("nota_") and tok["item_titles"] == ["Bunnings"], (st, tok))
token = tok["token"]
st, lst, _ = call("GET", WEB + "/api/me/tokens", cookie=rob)
check("list shows the token but never its value", st == 200 and len(lst) == 1 and "token" not in lst[0] and lst[0]["prefix"] == token[:12], lst)
st, d, _ = call("POST", WEB + "/api/me/tokens", {"name": "x", "item_ids": [others["id"]]}, cookie=rob)
check("cannot scope a token to someone else's note (even as admin)", st == 400, (st, d))
st, d, _ = call("POST", WEB + "/api/me/tokens", {"name": "x", "item_ids": []}, cookie=rob)
check("a token needs at least one note", st == 422, st)

# --- using a token through /api/v1 ---
st, items, _ = call("GET", WEB + "/api/v1/items", bearer=token)
check("token lists only its note", st == 200 and [i["title"] for i in items] == ["Bunnings"], (st, items))
new_list = items[0]["checklist_items"] + [{"text": "Gyganic", "checked": False, "position": 2}]
st, upd, _ = call("PUT", WEB + "/api/v1/items/%d" % bunnings["id"], {"checklist_items": new_list, "archived": False}, bearer=token)
texts = lambda item: [c["text"] for c in sorted(item["checklist_items"], key=lambda c: c["position"])]  # noqa: E731
check("token updates its note", st == 200 and texts(upd) == ["Hose fitting", "Gyganic"], (st, texts(upd) if st == 200 else upd))
st, mine, _ = call("GET", WEB + "/api/items", cookie=rob)
b = next(i for i in mine if i["id"] == bunnings["id"])
check("the change is visible to the owner", texts(b) == ["Hose fitting", "Gyganic"])
st, d, _ = call("PUT", WEB + "/api/v1/items/%d" % secret["id"], {"content": "pwned"}, bearer=token)
check("token cannot touch another note of the owner", st == 403, (st, d))
st, d, _ = call("PUT", WEB + "/api/v1/items/%d" % others["id"], {"title": "pwned"}, bearer=token)
check("token cannot touch another user's note", st == 403, (st, d))
st, d, _ = call("GET", WEB + "/api/v1/items", bearer="nota_wrong")
check("unknown token is refused", st == 401, st)
st, d, _ = call("GET", WEB + "/api/v1/items")
check("no token is refused", st == 401, st)
st, d, _ = call("GET", WEB + "/api/v1/items", cookie=rob)
check("/api/v1 ignores the browser session cookie", st == 401, st)
st, d, _ = call("GET", WEB + "/api/items", bearer=token)
check("session routes ignore a bearer token", st == 401, st)

# --- the backend itself enforces the limits ---
for method, path, body in [("GET", "/me", None), ("PATCH", "/me", {"display_name": "x"}), ("GET", "/me/tokens", None),
                           ("POST", "/me/tokens", {"name": "y", "item_ids": [bunnings["id"]]}), ("DELETE", "/items/%d" % bunnings["id"], None),
                           ("POST", "/items", {"title": "new"}), ("GET", "/backup", None), ("GET", "/admin", None),
                           ("GET", "/items/%d/shares" % bunnings["id"], None), ("POST", "/items/%d/shares" % bunnings["id"], {"username": "other"})]:
    st, d, _ = call(method, API + path, body, bearer=token)
    check("backend refuses a token on %s %s" % (method, path), st == 403, (st, d))

# --- read-only token ---
_, ro, _ = call("POST", WEB + "/api/me/tokens", {"name": "Read only", "item_ids": [bunnings["id"]], "can_edit": False}, cookie=rob)
st, _, _ = call("GET", WEB + "/api/v1/items", bearer=ro["token"])
check("read-only token can list", st == 200, st)
st, d, _ = call("PUT", WEB + "/api/v1/items/%d" % bunnings["id"], {"title": "x"}, bearer=ro["token"])
check("read-only token cannot edit", st == 403, (st, d))

# --- last used, revoke ---
_, lst, _ = call("GET", WEB + "/api/me/tokens", cookie=rob)
garden = next(t for t in lst if t["name"] == "Garden app")
check("last used is recorded", garden["last_used_at"] is not None, garden)
st, _, _ = call("DELETE", WEB + "/api/me/tokens/%d" % garden["id"], cookie=other)
check("someone else cannot revoke it", st == 404, st)
st, _, _ = call("DELETE", WEB + "/api/me/tokens/%d" % garden["id"], cookie=rob)
check("revoke", st == 204, st)
st, _, _ = call("GET", WEB + "/api/v1/items", bearer=token)
check("revoked token stops working", st == 401, st)

failed = [r for r in results if not r[0]]
for ok, name, detail in results:
    print(("ok   " if ok else "FAIL ") + name + ("" if ok else "  -> " + str(detail)[:300]))
print("%d of %d checks passed" % (len(results) - len(failed), len(results)))
sys.exit(1 if failed else 0)
