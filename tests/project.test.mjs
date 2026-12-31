import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = relativePath => readFileSync(path.join(root, relativePath), "utf8");

test("entry pages resolve every local HTML and CSS asset", () => {
  for (const htmlPath of ["birthday.html", "index.html", "rose.html"]) {
    const html = read(htmlPath);
    for (const [, reference] of html.matchAll(/\b(?:src|href)="([^"]+)"/g)) {
      if (/^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i.test(reference)) continue;
      const localPath = decodeURIComponent(reference.split(/[?#]/, 1)[0]);
      assert.ok(existsSync(path.join(root, localPath)), `${htmlPath} references missing ${reference}`);
    }
  }

  for (const cssPath of ["src/styles/birthday.css", "src/styles/rose.css"]) {
    const css = read(cssPath);
    for (const match of css.matchAll(/url\((?:"([^"]+)"|'([^']+)'|([^)]*))\)/g)) {
      const reference = decodeURIComponent((match[1] || match[2] || match[3]).trim());
      if (/^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i.test(reference)) continue;
      assert.ok(
        existsSync(path.resolve(root, path.dirname(cssPath), reference)),
        `${cssPath} references missing ${reference}`
      );
    }
  }
});

test("Vercel builds and serves the birthday app with its embedded garden", () => {
  const packageJson = JSON.parse(read("package.json"));
  const config = JSON.parse(read("vercel.json"));
  assert.equal(packageJson.scripts.build, "node scripts/build.mjs");
  assert.equal(config.buildCommand, "npm run build");
  assert.equal(config.outputDirectory, "dist");
  assert.deepEqual(config.redirects, [
    { source: "/birthday.html", destination: "/index.html", permanent: true }
  ]);

  execFileSync(process.execPath, [path.join(root, "scripts/build.mjs")], { stdio: "pipe" });
  for (const relativePath of [
    "index.html",
    "birthday.html",
    "rose.html",
    "assets/rose/poster.jpg",
    "src/scripts/birthday.js",
    "her-garden/dist-single/index.html"
  ]) {
    assert.ok(existsSync(path.join(root, "dist", relativePath)), `build is missing ${relativePath}`);
  }
});

test("birthday scenes and deferred scripts stay in sequence", () => {
  const html = read("index.html");
  const scenes = [...html.matchAll(/<section\s+id="([^"]+)"\s+class="scene(?:\s[^"]*)?"/g)]
    .map(([, id]) => id);
  assert.deepEqual(scenes, ["lock", "rose", "hello", "letter", "gallery", "surprise", "garden"]);
  assert.doesNotMatch(html, /data-go=/);
  assert.doesNotMatch(html, /preview/i);
  assert.match(read("birthday.html"), /new URL\("index\.html", window\.location\.href\)/);
  assert.match(read("birthday.html"), /destination\.search = window\.location\.search/);
  assert.match(html, /id="pinForm" class="pin-form" hidden/);
  assert.match(html, /id="unlockCurtain"/);
  assert.match(html, /id="skipUnlock"/);
  assert.doesNotMatch(html, /letterRomanizedNepali|letterPrint|Nepali \(English letters\)|Print letter/);
  assert.match(html, /id="galleryField" class="gallery-field"/);
  assert.doesNotMatch(html, /galleryMotionToggle|Pause floating photos/);
  assert.match(html, /id="surprisePortrait" class="surprise-portrait" src="assets\/download\.png"/);
  assert.ok(existsSync(path.join(root, "assets/download.png")));
  assert.match(html, /src="src\/scripts\/birthday\.js" defer/);

  const scripts = [...html.matchAll(/<script src="([^"]+)" defer><\/script>/g)]
    .map(([, src]) => src);
  assert.deepEqual(scripts, [
    "src/scripts/birthday.js",
    "src/rose/languages.js",
    "src/rose/garden.js",
    "src/rose/film.js",
    "src/rose/sky.js",
    "src/rose/player.js"
  ]);
  const birthdayScript = read("src/scripts/birthday.js");
  assert.doesNotMatch(birthdayScript, /preview/i);
  assert.match(birthdayScript, /const PAGE_DWELL_MS = 45_000/);
  assert.match(birthdayScript, /let allPagesViewed = false/);
  assert.match(birthdayScript, /if \(started && !allPagesViewed\) startPageHold\(activeSceneId\)/);
  assert.doesNotMatch(html, /pageTimerSeconds|pageTimerText/);
  assert.match(birthdayScript, /const BIRTHDAY_PIN = "\d{4}"/);
  assert.match(birthdayScript, /function updateBirthdayCountdown\(/);
  assert.match(birthdayScript, /if \(!started && remaining <= 0\) showPinPrompt\(\)/);
  assert.match(birthdayScript, /pin !== BIRTHDAY_PIN/);
  assert.doesNotMatch(birthdayScript, /letterRomanizedNepali|letterLanguage|window\.print\(\)/);
  assert.match(birthdayScript, /paper\.lang = "ne-Latn"/);
  assert.match(birthdayScript, /classList\.add\("is-revealing"\)/);
  assert.match(birthdayScript, /className = "letter-word"/);
  assert.match(read("src/styles/birthday.css"), /\.letter\.is-revealing \.letter-word/);
  assert.doesNotMatch(read("src/styles/birthday.css"), /@media print|letter-language/);
  const styles = read("src/styles/birthday.css");
  assert.doesNotMatch(styles, /gallery-drift|gallery-revolve|gallery-ring|rotateX\(/);
  assert.match(birthdayScript, /function animateGalleryMotion\(/);
  assert.match(birthdayScript, /function resolveGalleryCollisions\(/);
  assert.match(birthdayScript, /function bounceGalleryBody\(/);
  assert.match(birthdayScript, /body\.speed = 8 \+ Math\.random\(\) \* 8/);
  assert.match(birthdayScript, /delta \* \.4/);
  assert.match(birthdayScript, /body\.heading = heading \+ \(Math\.random\(\) - \.5\) \* \.9/);
  assert.match(birthdayScript, /setGalleryCollisionHeading\(a,/);
  assert.match(birthdayScript, /requestAnimationFrame\(animateGalleryMotion\)/);
  assert.doesNotMatch(birthdayScript, /galleryMotionToggle|galleryPaused/);
  assert.doesNotMatch(birthdayScript, /renderAsciiPortrait|asciiPortrait/);
  assert.match(birthdayScript, /function finishUnlockTransition\(/);
  assert.ok(existsSync(path.join(root, "her-garden/dist-single/index.html")));
});

test("every gallery original has an optimized thumbnail", () => {
  const source = read("src/scripts/birthday.js");
  const list = source.match(/const galleryImages = \[([\s\S]*?)\];/);
  assert.ok(list, "gallery image list is present");
  const images = [...list[1].matchAll(/"([^"]+\.(?:png|jpe?g|webp))"/g)]
    .map(([, name]) => name);
  assert.ok(images.length > 0);
  assert.equal(new Set(images).size, images.length);
  const recentImages = [
    "IMG_20260503_065619.jpg.jpeg",
    "IMG_20260506_135550.jpg.jpeg",
    "IMG_20260622_102204_294.jpg.jpeg",
    "IMG_20260622_102204_295.jpg.jpeg",
    "IMG_20260728_104821.jpg.jpeg",
    "Screenshot_2026-05-05-22-19-25-52_a63b0f8076346d26cbdc1b971a1da2a7.jpg.jpeg",
    "Screenshot_2026-05-05-22-19-43-15_a63b0f8076346d26cbdc1b971a1da2a7.jpg.jpeg",
    "Screenshot_2026-05-05-22-19-55-38_a63b0f8076346d26cbdc1b971a1da2a7.jpg.jpeg",
    "Screenshot_2026-05-05-22-20-26-53_a63b0f8076346d26cbdc1b971a1da2a7.jpg.jpeg",
    "Screenshot_2026-05-05-22-20-49-45_a63b0f8076346d26cbdc1b971a1da2a7.jpg.jpeg"
  ];
  for (const image of recentImages) {
    assert.ok(images.includes(image), `new gallery image is missing: ${image}`);
  }

  for (const image of images) {
    assert.ok(existsSync(path.join(root, "assets/gallery/originals", image)), `missing original ${image}`);
    const thumbnail = image.replace(/\.[^.]+$/, ".webp");
    assert.ok(existsSync(path.join(root, "assets/gallery/optimized", thumbnail)), `missing thumbnail ${thumbnail}`);
  }
});

test("rose phrase list has 143 unique languages and phrases", () => {
  const sandbox = {};
  vm.runInNewContext(`${read("src/rose/languages.js")}\nglobalThis.languageRows = languages;`, sandbox);
  const rows = sandbox.languageRows;
  assert.equal(rows.length, 143);
  assert.equal(new Set(rows.map(([name]) => name)).size, 143);
  assert.equal(new Set(rows.map(([, phrase]) => phrase)).size, 143);
});

test("first-party JavaScript files pass Node syntax checks", () => {
  const files = [
    path.join(root, "src/scripts/birthday.js"),
    ...readdirSync(path.join(root, "src/rose"))
      .filter(file => file.endsWith(".js"))
      .map(file => path.join(root, "src/rose", file))
  ];
  for (const file of files) {
    execFileSync(process.execPath, ["--check", file], { stdio: "pipe" });
  }
});
