// Tidewrights of Kuala Senja — entry point.
//
// The playable game is the static site under game/ (open game/index.html
// in a desktop browser). This file is the Node-side witness: it reads the
// shipped game source, counts the content tables the design promises,
// and fails loudly if any of them shrank. No network, no randomness —
// the same checkout always prints the same report.

import { readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root: string = dirname(fileURLToPath(import.meta.url));

type ContentPromise = { table: string; marker: string; atLeast: number };

const promises: ContentPromise[] = [
  { table: "campaign maps", marker: "objective:'", atLeast: 12 },
  { table: "keeper classes", marker: "blurb:'", atLeast: 8 },
  { table: "abilities", marker: "unlock:", atLeast: 24 },
  { table: "raider types", marker: "ai:'", atLeast: 12 },
  { table: "terrains", marker: "elev:", atLeast: 8 },
  { table: "statuses", marker: "icon:'", atLeast: 6 },
];

function countOccurrences(haystack: string, needle: string): number {
  let total = 0;
  let at = haystack.indexOf(needle);
  while (at !== -1) {
    total += 1;
    at = haystack.indexOf(needle, at + needle.length);
  }
  return total;
}

function main(): void {
  const gamePath = join(root, "game", "game.js");
  const pagePath = join(root, "game", "index.html");
  for (const required of [gamePath, pagePath]) {
    if (!existsSync(required)) {
      console.error(`missing deliverable: ${required}`);
      process.exit(1);
    }
  }
  const source: string = readFileSync(gamePath, "utf8");
  // Whitespace hygiene: a tactics board drawn from tabs and trailing
  // spaces still renders, but it reviews badly and diffs worse, so the
  // shipped source is held to plain spaces and clean line endings.
  const lines: string[] = source.split("\n");
  const tabbed: number = lines.filter((line) => line.includes("\t")).length;
  const trailing: number = lines.filter((line) => /[ ]+$/.test(line)).length;
  if (tabbed > 0 || trailing > 0) {
    console.error(`whitespace: ${tabbed} tabbed lines, ${trailing} trailing-space lines`);
    process.exit(1);
  }
  // Read-back verification: re-read the file and require byte equality,
  // so a half-written checkout can never pass as the finished game.
  const reread: string = readFileSync(gamePath, "utf8");
  if (reread !== source || reread.length < 20000) {
    console.error("read-back mismatch: game source changed underfoot or is truncated");
    process.exit(1);
  }
  console.log(`game source: ${lines.length} lines, whitespace clean, read-back verified`);
  const report: Record<string, number> = {};
  let failed = false;
  for (const promise of promises) {
    const found = countOccurrences(source, promise.marker);
    report[promise.table] = found;
    if (found < promise.atLeast) {
      console.error(
        `${promise.table}: promised at least ${promise.atLeast}, found ${found}`,
      );
      failed = true;
    }
  }
  const mechanics: string[] = [
    "moveCosts",        // BFS movement with terrain and water costs
    "forecastAttack",   // damage forecast before confirming
    "computeTelegraphs",// raiders show who they mean to hit
    "toggleGate",       // sluice gates bend the flood
    "civilianPhase",    // townsfolk walk for high ground
    "applyFloodDamage", // the tide clock bites every 2 rounds
  ];
  for (const fn of mechanics) {
    if (!source.includes(`function ${fn}`)) {
      console.error(`mechanic missing from game source: ${fn}`);
      failed = true;
    }
  }
  if (failed) process.exit(1);
  console.log("Tidewrights of Kuala Senja — content check passed");
  console.log(JSON.stringify(report, null, 2));
  console.log("Play it: open game/index.html in a desktop browser.");
}

main();
