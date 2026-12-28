# SignupSleuth integration guide — how any site reports a signup

## One line. That is the whole integration.

Install site-wide, once: paste this in your root layout/template before `</body>` so it loads on every page:

```html
<script src="https://sign.upsleuth.workers.dev/snippet.js"></script>
```

Done. No second call, no extra code. The snippet detects the signup
itself and reports it to SignupSleuth.

## How it works, in one paragraph

A visitor clicks your short link and lands anywhere on your site with the
link's code in the address bar, like
`yoursite.com/?ss_ref=brave-4821`. The script saves that code on any
landing page, then watches for the signup wherever it happens — signup
page, modal, or inline form. Forms are classified first (new-password =
signup, current-password = login), so returning logins are never counted.
When the signup succeeds it reports once, and the signup shows under that
post on your dashboard. (In Next.js, put the `<script>` tag in your root
`layout.tsx`.) It never reads input values — no passwords, no emails.

The script detects success however it happens, whichever fires first:

1. A success message appears (MutationObserver — covers modals).
2. SPA navigation away from the auth view.
3. A successful fetch/XHR call to a signup/register/auth endpoint
   (URL + status only; bodies never read).
4. The browser leaves the page (classic form submit) — reported with
   `sendBeacon`, then taken back if the page reloads showing an
   error, so a failed signup is not counted.

It never stops, changes or re-sends a form submit. It only watches.

## Honest limits

- A failed classic-form signup is counted for a second or two, until the
  reload retracts it — the dashboard may briefly show it, then it
  disappears.
- If a visitor closes the tab right after a failed submit, the retract
  never runs and that one stays counted.
- A site whose signup succeeds with no URL change, no success text and
  no navigation is the rare case where the manual override below is the
  answer.

## The API (the same for every language)

```
POST https://signupsleuth.vercel.app/api/signups
Content-Type: application/json

{"code": "brave-4821", "source": "link"}
```

- `code` is the `ss_ref` value from the signup page URL.
- `source` is `"link"`.
- Success: `201` with the recorded signup. Bad or missing code: `400`.
- Report only AFTER the account is created successfully, never on a
  failed signup. No API key is needed; the short code itself identifies
  the link.
- Optional: `attemptId` — a random id your code generates per signup
  attempt. If you send one, a failed signup can be taken back with the
  retract endpoint below.

```
POST https://signupsleuth.vercel.app/api/signups/retract
Content-Type: application/json

{"code": "brave-4821", "attemptId": "<the same id>"}
```

Deletes the signup recorded for that exact code + attempt id. `200`
either way (nothing matched is not an error). It can never delete by
code alone.

## Path B — server (any backend language)

Prefer to report the signup from your server instead of the browser?
Same result. The visitor lands on
`yoursite.com/signup?ss_ref=brave-4821`. Your signup page must carry
that value to the server. The simplest way is a hidden field in the
form:

```html
<input type="hidden" name="ss_ref" value="brave-4821">
```

(Fill the value from the URL with one line of JS, or render it from the
server. Or keep `?ss_ref=...` on the form's submit URL.)

Then, after the account is created, the server sends the POST above.
Examples:

### JavaScript / TypeScript (Node)

```js
await fetch("https://signupsleuth.vercel.app/api/signups", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ code: ssRef, source: "link" }),
});
```

### Python

```python
import requests

requests.post(
    "https://signupsleuth.vercel.app/api/signups",
    json={"code": ss_ref, "source": "link"},
    timeout=5,
)
```

### C# (.NET)

```csharp
using var http = new HttpClient();
await http.PostAsJsonAsync(
    "https://signupsleuth.vercel.app/api/signups",
    new { code = ssRef, source = "link" });
```

### Java (11+, java.net.http)

```java
HttpClient client = HttpClient.newHttpClient();
HttpRequest req = HttpRequest.newBuilder()
    .uri(URI.create("https://signupsleuth.vercel.app/api/signups"))
    .header("Content-Type", "application/json")
    .POST(HttpRequest.BodyPublishers.ofString(
        "{\"code\":\"" + ssRef + "\",\"source\":\"link\"}"))
    .build();
client.send(req, HttpResponse.BodyHandlers.ofString());
```

### PHP

```php
$ch = curl_init("https://signupsleuth.vercel.app/api/signups");
curl_setopt($ch, CURLOPT_POST, true);
curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode(["code" => $ssRef, "source" => "link"]));
curl_setopt($ch, CURLOPT_HTTPHEADER, ["Content-Type: application/json"]);
curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
curl_exec($ch);
curl_close($ch);
```

### Go

```go
body, _ := json.Marshal(map[string]string{"code": ssRef, "source": "link"})
http.Post("https://signupsleuth.vercel.app/api/signups", "application/json", bytes.NewReader(body))
```

### Ruby

```ruby
require "net/http"
require "json"

Net::HTTP.post(
  URI("https://signupsleuth.vercel.app/api/signups"),
  { code: ss_ref, source: "link" }.to_json,
  "Content-Type" => "application/json",
)
```

### C++ (libcurl)

```cpp
CURL *curl = curl_easy_init();
curl_easy_setopt(curl, CURLOPT_URL, "https://signupsleuth.vercel.app/api/signups");
struct curl_slist *headers = nullptr;
headers = curl_slist_append(headers, "Content-Type: application/json");
curl_easy_setopt(curl, CURLOPT_HTTPHEADER, headers);
std::string body = "{\"code\":\"" + ssRef + "\",\"source\":\"link\"}";
curl_easy_setopt(curl, CURLOPT_POSTFIELDS, body.c_str());
curl_easy_perform(curl);
curl_slist_free_all(headers);
curl_easy_cleanup(curl);
```

### C (libcurl)

```c
CURL *curl = curl_easy_init();
curl_easy_setopt(curl, CURLOPT_URL, "https://signupsleuth.vercel.app/api/signups");
struct curl_slist *headers = NULL;
headers = curl_slist_append(headers, "Content-Type: application/json");
curl_easy_setopt(curl, CURLOPT_HTTPHEADER, headers);
char body[256];
snprintf(body, sizeof(body), "{\"code\":\"%s\",\"source\":\"link\"}", ss_ref);
curl_easy_setopt(curl, CURLOPT_POSTFIELDS, body);
curl_easy_perform(curl);
curl_slist_free_all(headers);
curl_easy_cleanup(curl);
```

## Test it (works for both paths)

1. Create a link on the SignupSleuth dashboard.
2. Open the short link. Check the address bar: it must end in
   `?ss_ref=<your code>`.
3. Sign up with a test account.
4. Open the dashboard. The signup shows under that post, and clicks
   go up by 1.

## What each side does

- The visitor does nothing. They click, sign up, never see SignupSleuth.
- The site owner pastes the one line above, once per site.
- Without it, clicks are still counted, but signups cannot be seen. No
  tool can see a signup on a site that reports nothing; that is how
  browsers work.

## Manual override (only if auto-detect does not fit)

The snippet also exposes `SignupSleuth.reportSignup()`. Call it after a
signup succeeds, only when auto-detect does not fit your site — for
example, a signup that succeeds with no URL change, no success text and
no navigation. It is optional, never required:

```js
SignupSleuth.reportSignup();
```

```tsx
// React / Next.js / TSX — after a successful sign-up, e.g. after
// signUp.create() resolves
(window as any).SignupSleuth?.reportSignup();
```

The `?.` means nothing breaks if the script has not loaded yet.

## Insights extras (29 Dec 2026)

All optional, all deterministic — no AI service involved.

- **Angle/format tags**: pick them when creating a link; Insights ranks
  which hooks and shapes convert.
- **Lag + unknown trend**: automatic. The snippet stores the first
  click time and reports click→signup lag; a signup with no stored
  code is reported as unknown with only your site's hostname, so the
  unknown share is visible instead of hidden.
- **Activation**: call `SignupSleuth.reportActivation("activated")`
  when a new user first does the core action. Posts then rank by
  activated users, not raw signups.
- **How-did-you-hear mismatch**: pass the answer your own form
  collected: `SignupSleuth.reportSignup({ selfReport: answer })`.
  The snippet never reads input values itself.
- **Bio link**: create one in Insights (`/bio/yourname`); it always
  points at your newest post, or rotates daily.
- **Weekly report + link-down alerts**: set a webhook in Insights.
  Email sending needs `RESEND_API_KEY` + `REPORT_FROM_EMAIL` on the
  server; the scheduled sweep is `POST /api/cron/weekly` with
  `Authorization: Bearer $CRON_SECRET`.
- **Competitor watch**: public homepage status/headline/signup page
  snapshots only. Their traffic and signups are never claimed.
