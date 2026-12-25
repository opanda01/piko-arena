/* global console, process */
// Prepares this repository for releases. Run it once, on your own computer:
//
//   node tools/setup-github.mjs
//
// 1. Creates the environments "production" and "google-play", which only the main branch may use.
//    Secrets stored there stay out of reach of pull requests and other branches.
// 2. Creates the upload key for Google Play and stores it as secrets of "google-play".
//
// Needs the GitHub CLI (gh auth login) and OpenSSL, which comes with Git. The key and its password
// are saved in your home folder, never in the repository, and are not printed.

import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

const KEY_DIR = path.join(homedir(), "piko-arena-keys");
const KEY_FILE = path.join(KEY_DIR, "piko-upload.p12");
const NOTE_FILE = path.join(KEY_DIR, "BENI-OKU.txt");
const KEY_ALIAS = "piko-upload";

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { maxBuffer: 1024 * 1024, ...options });
  if (result.error || result.status !== 0) {
    const reason = result.error?.message ?? result.stderr.toString().trim();
    throw new Error(`${command} ${args[0]} ${args[1] ?? ""}: ${reason}`);
  }
  return result.stdout;
}

const gh = (args, input) => run("gh", args, { input }).toString().trim();

function findOpenSsl() {
  const candidates = ["openssl", "C:\\Program Files\\Git\\usr\\bin\\openssl.exe"];
  const found = candidates.find((c) => spawnSync(c, ["version"]).status === 0);
  if (!found) throw new Error("OpenSSL was not found. Install Git for Windows or OpenSSL first.");
  return found;
}

function protectEnvironment(repo, name) {
  const base = `repos/${repo}/environments/${name}`;
  const policy = { protected_branches: false, custom_branch_policies: true };
  gh(["api", "-X", "PUT", base, "--input", "-"], JSON.stringify({ deployment_branch_policy: policy }));
  const branches = gh(["api", `${base}/deployment-branch-policies`, "--jq", ".branch_policies[].name"]);
  if (!branches.split("\n").includes("main")) {
    gh(["api", "-X", "POST", `${base}/deployment-branch-policies`, "-f", "name=main"]);
  }
  console.log(`Environment "${name}": only main may use it`);
}

/** The unencrypted key only passes through memory. */
function createKey(password) {
  const openssl = findOpenSsl();
  const env = { ...process.env, PIKO_KEY_PASSWORD: password };
  const subject = ["-subj", "/CN=Piko Arena"];
  // Google Play asks for an expiry date after 22 October 2033
  const certificate = ["req", "-x509", "-newkey", "rsa:4096", "-sha256", "-days", "10950", "-nodes"];
  const pem = run(openssl, [...certificate, ...subject, "-keyout", "-", "-out", "-"], { env });
  const bundle = ["pkcs12", "-export", "-name", KEY_ALIAS, "-passout", "env:PIKO_KEY_PASSWORD"];
  return run(openssl, bundle, { env, input: pem });
}

function main() {
  const repo = gh(["repo", "view", "--json", "nameWithOwner", "--jq", ".nameWithOwner"]);
  protectEnvironment(repo, "production");
  protectEnvironment(repo, "google-play");

  if (existsSync(KEY_FILE)) {
    console.log(`Upload key: already there (${KEY_FILE}), left as it is`);
  } else {
    const password = randomBytes(24).toString("base64url");
    const key = createKey(password);
    // Files last: if GitHub cannot be reached, the next run simply starts over
    const secrets = {
      UPLOAD_KEYSTORE_BASE64: key.toString("base64"),
      UPLOAD_KEYSTORE_PASS: password,
      UPLOAD_KEY_ALIAS: KEY_ALIAS,
      UPLOAD_KEY_PASS: password,
    };
    for (const [name, value] of Object.entries(secrets)) {
      gh(["secret", "set", name, "--env", "google-play", "--repo", repo], value);
    }
    mkdirSync(KEY_DIR, { recursive: true, mode: 0o700 });
    writeFileSync(KEY_FILE, key, { mode: 0o600, flag: "wx" });
    writeFileSync(
      NOTE_FILE,
      [
        "Piko Arena, Google Play yükleme anahtarı",
        "",
        `Dosya : ${path.basename(KEY_FILE)}`,
        `Takma ad (alias) : ${KEY_ALIAS}`,
        `Şifre : ${password}`,
        "",
        "Bu klasörün bir kopyasını güvenli bir yerde sakla (şifre yöneticisi, USB bellek).",
        "Kimseye gönderme, git deposuna koyma.",
        "Kaybolursa Play Console > Uygulama imzalama bölümünden yenisi istenebilir.",
        "",
      ].join("\r\n"),
      { mode: 0o600 }
    );
    console.log(`Upload key: created and stored as secrets. Keep a copy of ${KEY_DIR}`);
  }

  console.log(`\nLast step, for the server: add the secret SUPABASE_ACCESS_TOKEN to "production" at`);
  console.log(`https://github.com/${repo}/settings/environments (see supabase/README.md)`);
}

try {
  main();
} catch (err) {
  console.error(`Stopped: ${err.message}`);
  process.exitCode = 1;
}
