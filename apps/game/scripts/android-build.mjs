/* global console, process */
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const gameDir = path.resolve(__dirname, "..");
const androidDir = path.join(gameDir, "android");

const mode = process.argv[2];
const TARGETS = {
  "review-apk": {
    gradleTask: "assembleReview",
    outputRel: path.join("app", "build", "outputs", "apk", "review", "app-review.apk"),
    distName: "piko-arena-review.apk",
    appId: "com.pikoarena.game.review",
  },
  "prod-aab": {
    gradleTask: "bundleRelease",
    outputRel: path.join("app", "build", "outputs", "bundle", "release", "app-release.aab"),
    distName: "piko-arena-prod.aab",
    appId: "com.pikoarena.game",
    // Play rejects unsigned bundles and reused version codes, so fail before a long Gradle build
    requiredEnv: [
      "UPLOAD_STORE_FILE",
      "UPLOAD_STORE_PASSWORD",
      "UPLOAD_KEY_ALIAS",
      "UPLOAD_KEY_PASSWORD",
      "ANDROID_VERSION_CODE",
    ],
  },
  // Same bundle without a signature: shows that a release still builds, but Play does not accept it
  "check-aab": {
    gradleTask: "bundleRelease",
    outputRel: path.join("app", "build", "outputs", "bundle", "release", "app-release.aab"),
    distName: "piko-arena-unsigned.aab",
    appId: "com.pikoarena.game",
  },
};

const target = TARGETS[mode];
if (!target) {
  console.error(`Usage: node scripts/android-build.mjs <${Object.keys(TARGETS).join("|")}>`);
  process.exit(1);
}

const missingEnv = (target.requiredEnv ?? []).filter((name) => !process.env[name]);
if (missingEnv.length > 0) {
  console.error(`Cannot build ${mode}; missing environment variables: ${missingEnv.join(", ")}`);
  process.exit(1);
}

const isWin = process.platform === "win32";
const gradlew = path.join(androidDir, isWin ? "gradlew.bat" : "gradlew");

const result = spawnSync(gradlew, [target.gradleTask], {
  cwd: androidDir,
  stdio: "inherit",
  shell: isWin,
});

if (result.error) {
  console.error(`Failed to start Gradle wrapper: ${result.error.message}`);
  process.exit(1);
}
if (result.status !== 0) {
  process.exit(result.status ?? 1);
}

const builtFile = path.join(androidDir, target.outputRel);
if (!existsSync(builtFile)) {
  console.error(`Expected build output not found: ${builtFile}`);
  process.exit(1);
}

const outDir = path.join(androidDir, "dist-artifacts");
mkdirSync(outDir, { recursive: true });
const copiedFile = path.join(outDir, target.distName);
copyFileSync(builtFile, copiedFile);

console.log(`\nAndroid ${mode} ready (${target.appId}):`);
console.log(`  Gradle output: ${builtFile}`);
console.log(`  Copied to:     ${copiedFile}`);
