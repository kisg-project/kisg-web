import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { format, resolveConfig } from "prettier";

const DIR = "docs/fitur";
const OUT = "docs/TODO.md";
const check = process.argv.includes("--check");

const readme = readFileSync(join(DIR, "README.md"), "utf8");
const features = [...readme.matchAll(/^\| (\d+) \| ([^|]+?) \| \[([\w-]+\.md)\]/gm)].map((m) => ({
  no: Number(m[1]),
  name: m[2].trim(),
  file: m[3],
}));

const relink = (text) =>
  text.replace(
    /\]\((?!https?:|#|\/)(\.\.\/)?([^)]+)\)/g,
    (_, up, target) => `](${up ? "" : "fitur/"}${target})`,
  );

const section = (text, title) => {
  const start = text.search(new RegExp(`^## ${title}\\s*$`, "m"));
  if (start < 0) return "";
  const rest = text.slice(start).split("\n").slice(1);
  const end = rest.findIndex((line) => line.startsWith("## "));
  return (end < 0 ? rest : rest.slice(0, end)).join("\n").trim();
};

const rows = features.map((feature) => {
  const text = readFileSync(join(DIR, feature.file), "utf8");
  const open = [...text.matchAll(/^\s*- \[ \] (.+)$/gm)].map((m) => relink(m[1].trim()));
  const done = [...text.matchAll(/^\s*- \[x\] /gim)].length;
  return { ...feature, open, done, owner: relink(section(text, "Data dari owner")) };
});

const totalOpen = rows.reduce((sum, row) => sum + row.open.length, 0);
const totalDone = rows.reduce((sum, row) => sum + row.done, 0);
const percent = (done, open) =>
  done + open === 0 ? 100 : Math.round((done / (done + open)) * 100);

const lines = [
  "# Daftar tugas tersisa",
  "",
  "Dibuat otomatis oleh `pnpm todos` dari checklist di [`docs/fitur/`](fitur/README.md). Jangan diedit langsung: centang atau tambah butir di file fiturnya, lalu jalankan `pnpm todos`. CI menolak PR kalau file ini tidak sama dengan checklist.",
  "",
  `Total: ${String(totalDone)} butir selesai, ${String(totalOpen)} butir tersisa (${String(percent(totalDone, totalOpen))}% selesai). Urutan kerja ada di [katalog fitur](fitur/README.md#urutan-kerja).`,
  "",
  "## Ringkasan per fitur",
  "",
  "| No | Fitur | Selesai | Sisa | Progres |",
  "|---|---|---|---|---|",
  ...rows.map(
    (row) =>
      `| ${String(row.no)} | [${row.name}](fitur/${row.file}) | ${String(row.done)} | ${String(row.open.length)} | ${String(percent(row.done, row.open.length))}% |`,
  ),
  "",
  "## Butir tersisa",
  "",
];
for (const row of rows.filter((item) => item.open.length > 0)) {
  lines.push(
    `### ${String(row.no)}. ${row.name}`,
    "",
    ...row.open.map((item) => `- [ ] ${item}`),
    "",
  );
}
lines.push("## Data yang ditunggu dari owner", "");
for (const row of rows.filter((item) => item.owner)) {
  lines.push(`### ${row.name}`, "", row.owner, "");
}
const output = await format(`${lines.join("\n").trimEnd()}\n`, {
  ...(await resolveConfig(OUT)),
  parser: "markdown",
});

if (check) {
  let current = "";
  try {
    current = readFileSync(OUT, "utf8");
  } catch {
    current = "";
  }
  if (current.replace(/\r\n/g, "\n") !== output) {
    console.error(`${OUT} tidak sama dengan checklist di ${DIR}. Jalankan: pnpm todos`);
    process.exit(1);
  }
  console.log(`${OUT} sesuai dengan checklist.`);
} else {
  writeFileSync(OUT, output);
  console.log(`${OUT} diperbarui: ${String(totalOpen)} butir tersisa.`);
}
