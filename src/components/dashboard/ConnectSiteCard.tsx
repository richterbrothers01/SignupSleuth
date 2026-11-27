"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import CopyButton from "./CopyButton";

/**
 * "Connect your site": how any site reports a signup to SignupSleuth.
 *
 * Copy and code examples come from INTEGRATION_GUIDE.md (the full
 * per-language guide) — they are copied from that file, not re-derived.
 * The snippet is THE integration path: it works on every site and every
 * language. There is no one-click connect in this build (deferred: it
 * would only cover sites on one auth tool, and matching a webhook signup
 * to the exact link is fuzzy, while the snippet is exact).
 *
 * Two paths, same API. Path A (browser) is the easiest and works for any
 * website. Path B (server) works in any backend language.
 */

const SCRIPT_TAG =
  '<script src="https://signupsleuth.vercel.app/snippet.js"></script>';
const REPORT_CALL = "SignupSleuth.reportSignup();";

const HTML_EXAMPLE = String.raw`<script src="https://signupsleuth.vercel.app/snippet.js"></script>
<script>
  document.getElementById("signup-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const ok = await createAccount(); // your own signup logic
    if (ok) SignupSleuth.reportSignup();
  });
</script>`;

const REACT_EXAMPLE = String.raw`// after a successful sign-up, e.g. after signUp.create() resolves
(window as any).SignupSleuth?.reportSignup();`;

const HIDDEN_FIELD = String.raw`<input type="hidden" name="ss_ref" value="brave-4821">`;

const API_EXAMPLE = String.raw`POST https://signupsleuth.vercel.app/api/signups
Content-Type: application/json

{"code": "brave-4821", "source": "link"}`;

interface LanguageExample {
  id: string;
  label: string;
  code: string;
}

const LANGUAGE_EXAMPLES: LanguageExample[] = [
  {
    id: "js",
    label: "JavaScript / TypeScript",
    code: String.raw`await fetch("https://signupsleuth.vercel.app/api/signups", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ code: ssRef, source: "link" }),
});`,
  },
  {
    id: "python",
    label: "Python",
    code: String.raw`import requests

requests.post(
    "https://signupsleuth.vercel.app/api/signups",
    json={"code": ss_ref, "source": "link"},
    timeout=5,
)`,
  },
  {
    id: "csharp",
    label: "C# (.NET)",
    code: String.raw`using var http = new HttpClient();
await http.PostAsJsonAsync(
    "https://signupsleuth.vercel.app/api/signups",
    new { code = ssRef, source = "link" });`,
  },
  {
    id: "java",
    label: "Java",
    code: String.raw`HttpClient client = HttpClient.newHttpClient();
HttpRequest req = HttpRequest.newBuilder()
    .uri(URI.create("https://signupsleuth.vercel.app/api/signups"))
    .header("Content-Type", "application/json")
    .POST(HttpRequest.BodyPublishers.ofString(
        "{\"code\":\"" + ssRef + "\",\"source\":\"link\"}"))
    .build();
client.send(req, HttpResponse.BodyHandlers.ofString());`,
  },
  {
    id: "php",
    label: "PHP",
    code: String.raw`$ch = curl_init("https://signupsleuth.vercel.app/api/signups");
curl_setopt($ch, CURLOPT_POST, true);
curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode(["code" => $ssRef, "source" => "link"]));
curl_setopt($ch, CURLOPT_HTTPHEADER, ["Content-Type: application/json"]);
curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
curl_exec($ch);
curl_close($ch);`,
  },
  {
    id: "go",
    label: "Go",
    code: String.raw`body, _ := json.Marshal(map[string]string{"code": ssRef, "source": "link"})
http.Post("https://signupsleuth.vercel.app/api/signups", "application/json", bytes.NewReader(body))`,
  },
  {
    id: "ruby",
    label: "Ruby",
    code: String.raw`require "net/http"
require "json"

Net::HTTP.post(
  URI("https://signupsleuth.vercel.app/api/signups"),
  { code: ss_ref, source: "link" }.to_json,
  "Content-Type" => "application/json",
)`,
  },
  {
    id: "cpp",
    label: "C++",
    code: String.raw`CURL *curl = curl_easy_init();
curl_easy_setopt(curl, CURLOPT_URL, "https://signupsleuth.vercel.app/api/signups");
struct curl_slist *headers = nullptr;
headers = curl_slist_append(headers, "Content-Type: application/json");
curl_easy_setopt(curl, CURLOPT_HTTPHEADER, headers);
std::string body = "{\"code\":\"" + ssRef + "\",\"source\":\"link\"}";
curl_easy_setopt(curl, CURLOPT_POSTFIELDS, body.c_str());
curl_easy_perform(curl);
curl_slist_free_all(headers);
curl_easy_cleanup(curl);`,
  },
  {
    id: "c",
    label: "C",
    code: String.raw`CURL *curl = curl_easy_init();
curl_easy_setopt(curl, CURLOPT_URL, "https://signupsleuth.vercel.app/api/signups");
struct curl_slist *headers = NULL;
headers = curl_slist_append(headers, "Content-Type: application/json");
curl_easy_setopt(curl, CURLOPT_HTTPHEADER, headers);
char body[256];
snprintf(body, sizeof(body), "{\"code\":\"%s\",\"source\":\"link\"}", ss_ref);
curl_easy_setopt(curl, CURLOPT_POSTFIELDS, body);
curl_easy_perform(curl);
curl_slist_free_all(headers);
curl_easy_cleanup(curl);`,
  },
];

function CodeBlock({ code, label }: { code: string; label: string }) {
  return (
    <div className="overflow-hidden rounded-lg border border-white/10 bg-[#101010]">
      <div className="flex items-center justify-between gap-2 border-b border-white/10 px-3 py-2">
        <span className="font-mono text-[10px] font-bold tracking-widest text-white/40 uppercase">
          {label}
        </span>
        <CopyButton text={code} />
      </div>
      <pre className="overflow-x-auto px-3 py-3 font-mono text-xs leading-relaxed text-white/80">
        <code>{code}</code>
      </pre>
    </div>
  );
}

export default function ConnectSiteCard() {
  const [serverOpen, setServerOpen] = useState(false);
  const [language, setLanguage] = useState<string>("js");
  const selected = LANGUAGE_EXAMPLES.find((l) => l.id === language) ??
    LANGUAGE_EXAMPLES[0];

  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: "easeOut" }}
      aria-label="Connect your site"
      className="rounded-2xl border border-primary/40 bg-primary/5 p-5 backdrop-blur-sm sm:p-6"
    >
      <h2 className="text-lg font-bold tracking-tight">Connect your site</h2>
      <p className="mt-1 text-xs leading-relaxed text-white/50">
        Paste this on your signup page. That is the whole setup. It works on
        any site, any software.
      </p>
      <p className="mt-2 text-xs leading-relaxed text-white/50">
        A visitor clicks your short link and lands on your signup page with
        the link&apos;s code in the address bar, like{" "}
        <span className="font-mono text-white/70">
          yoursite.com/signup?ss_ref=brave-4821
        </span>
        . Your site reports the signup back to SignupSleuth once, after the
        account is created. That is the whole integration.
      </p>

      {/* Path A — browser */}
      <div className="mt-6">
        <p className="font-mono text-[10px] font-bold tracking-widest text-primary uppercase">
          Path A — Browser (any website)
        </p>
        <div className="mt-3 space-y-4">
          <div>
            <p className="font-mono text-[10px] font-bold tracking-widest text-white/40 uppercase">
              Step 1 — Add this line to your signup page
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-white/10 bg-[#101010] px-3 py-2.5">
              <code className="min-w-0 flex-1 break-all font-mono text-xs text-white">
                {SCRIPT_TAG}
              </code>
              <CopyButton text={SCRIPT_TAG} />
            </div>
          </div>

          <div>
            <p className="font-mono text-[10px] font-bold tracking-widest text-white/40 uppercase">
              Step 2 — Call this right after a signup succeeds
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-white/10 bg-[#101010] px-3 py-2.5">
              <code className="min-w-0 flex-1 break-all font-mono text-xs text-white">
                {REPORT_CALL}
              </code>
              <CopyButton text={REPORT_CALL} />
            </div>
            <p className="mt-2 text-xs leading-relaxed text-white/50">
              The script saves the ss_ref code from the URL when the page
              loads (so it survives the visitor navigating around before
              signing up), and reportSignup() sends it to SignupSleuth and
              clears it.
            </p>
          </div>

          <div className="space-y-3">
            <CodeBlock code={HTML_EXAMPLE} label="HTML example" />
            <CodeBlock code={REACT_EXAMPLE} label="React / Next.js / TSX example" />
            <p className="text-xs leading-relaxed text-white/50">
              Put the script tag in the signup page (in Next.js, in the page
              component or in layout.tsx for the signup route). The ?. means
              nothing breaks if the script has not loaded yet.
            </p>
          </div>
        </div>
      </div>

      {/* Path B — server */}
      <div className="mt-6 border-t border-white/10 pt-5">
        <button
          type="button"
          onClick={() => setServerOpen((v) => !v)}
          aria-expanded={serverOpen}
          className="flex w-full items-center justify-between gap-3 text-left transition-colors duration-200 active:scale-[0.99]"
        >
          <span>
            <span className="font-mono text-[10px] font-bold tracking-widest text-primary uppercase">
              Path B — Server (any backend language)
            </span>
            <span className="mt-1 block text-xs leading-relaxed text-white/50">
              Prefer to report the signup from your server instead? Same
              result, in JS, Python, C#, Java, PHP, Go, Ruby, C++ or C.
            </span>
          </span>
          <span
            aria-hidden
            className="shrink-0 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 font-mono text-[11px] font-bold text-white/70"
          >
            {serverOpen ? "Hide" : "Show"}
          </span>
        </button>

        <AnimatePresence initial={false}>
          {serverOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.25, ease: "easeOut" }}
              className="overflow-hidden"
            >
              <div className="space-y-4 pt-4">
                <p className="text-xs leading-relaxed text-white/50">
                  The visitor lands on{" "}
                  <span className="font-mono text-white/70">
                    yoursite.com/signup?ss_ref=brave-4821
                  </span>
                  . Your signup page must carry that value to the server.
                  The simplest way is a hidden field in the form:
                </p>
                <CodeBlock code={HIDDEN_FIELD} label="Hidden field" />
                <p className="text-xs leading-relaxed text-white/50">
                  Fill the value from the URL with one line of JS, or render
                  it from the server. Or keep ?ss_ref=... on the form&apos;s
                  submit URL. Then, after the account is created, the server
                  sends this POST. No API key is needed; the short code
                  itself identifies the link. Report only AFTER the account
                  is created successfully, never on a failed signup.
                </p>
                <CodeBlock code={API_EXAMPLE} label="The API (same for every language)" />

                <div
                  className="flex flex-wrap gap-1.5"
                  role="group"
                  aria-label="Backend language"
                >
                  {LANGUAGE_EXAMPLES.map((lang) => (
                    <button
                      key={lang.id}
                      type="button"
                      onClick={() => setLanguage(lang.id)}
                      aria-pressed={language === lang.id}
                      className={cn(
                        "rounded-full border px-3 py-1.5 font-mono text-[11px] font-bold transition-all duration-200 active:scale-[0.97]",
                        language === lang.id
                          ? "border-primary bg-primary text-[#101010]"
                          : "border-white/10 bg-white/5 text-white/60 hover:border-white/25 hover:text-white"
                      )}
                    >
                      {lang.label}
                    </button>
                  ))}
                </div>
                <CodeBlock code={selected.code} label={selected.label} />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Test it */}
      <div className="mt-6 border-t border-white/10 pt-5">
        <p className="font-mono text-[10px] font-bold tracking-widest text-white/40 uppercase">
          Test it
        </p>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-xs leading-relaxed text-white/60">
          <li>Create a link on the SignupSleuth dashboard.</li>
          <li>
            Open the short link. Check the address bar: it must end in{" "}
            <span className="font-mono text-white/80">?ss_ref=&lt;your code&gt;</span>.
          </li>
          <li>Sign up with a test account.</li>
          <li>
            Refresh the dashboard. The signup shows under that post, and
            clicks go up by 1.
          </li>
        </ol>
      </div>

      <p className="mt-5 rounded-lg border border-white/10 bg-white/[0.03] px-4 py-3 text-xs leading-relaxed text-white/60">
        Without this line, clicks are counted but signups cannot be seen — no
        tool can see a signup on a site that installs nothing.
      </p>
    </motion.section>
  );
}
