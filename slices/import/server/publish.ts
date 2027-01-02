import { migrate, type Db, type Migration } from "@ibbun/db";

type Pool = Db["$client"];

type Row = Record<string, unknown>;
type Spec = {
  table: string;
  pk: string;
  lifecycle: boolean;
  refs: (row: Row) => [string, unknown][];
};

const fk =
  (...pairs: [column: string, table: string][]) =>
  (row: Row): [string, unknown][] =>
    pairs.map(([column, table]) => [table, row[column]]);
const own = (table: string, refs: Spec["refs"], extra: Partial<Spec> = {}): Spec => ({ table, pk: "id", lifecycle: true, refs, ...extra });
const ofStudyItem = (table: string): Spec => ({ table, pk: "study_item_id", lifecycle: false, refs: fk(["study_item_id", "study_item"]) });

export const PUBLISHED: Spec[] = [
  own("study_item", () => []),
  { table: "kanji", pk: "id", lifecycle: false, refs: () => [] },
  own("word", () => []),
  ofStudyItem("grammar_point"),
  own("word_form", fk(["word_id", "word"])),
  own("word_reading", fk(["word_id", "word"])),
  own("word_sense", fk(["word_id", "word"])),
  own("japanese_explanation", (r) => [["word_sense", r.word_sense_id], ["grammar_point", r.grammar_point_id]]),
  own("sentence", () => []),
  own("reading_passage", () => []),
  own("example", (r) => [["sentence", r.sentence_id], ["study_item", r.study_item_id], ["word_sense", r.target_sense_id]]),
  own("example_answer", fk(["example_id", "example"])),
  own("sentence_uses_word", (r) => [["sentence", r.sentence_id], ["word", r.word_id], ["word_form", r.form_id], ["word_reading", r.reading_id], ["word_sense", r.sense_id]]),
  own("sentence_demonstrates_grammar", fk(["sentence_id", "sentence"], ["grammar_point_id", "grammar_point"])),
  own("passage_contains_sentence", fk(["passage_id", "reading_passage"], ["sentence_id", "sentence"])),
  own("grammar_relates_to", fk(["from_id", "grammar_point"], ["to_id", "grammar_point"])),
  own("word_superseded_by", fk(["retired_word_id", "word"], ["word_id", "word"])),
  own("level_candidate", fk(["study_item_id", "study_item|word"])),
  { table: "computed_level", pk: "record_id", lifecycle: false, refs: (r) => [[String(r.record_table), r.record_id]] },
];

const PROVENANCE: Spec = { table: "provenance", pk: "id", lifecycle: false, refs: () => [] };
const BATCH = 500;
const q = (table: string) => `content_graph."${table}"`;
const LIVE = "approval = 'approved' AND NOT retired";

export type TableReport = { table: string; read: number; copied: number; changed: number };
export type PublishReport = { migrated: string[]; tables: TableReport[] };

async function* pages(source: Pool, table: string, pk: string, where: string) {
  let after: string | null = null;
  for (;;) {
    const { rows }: { rows: { id: string; row: Row }[] } = await source.query(
      `SELECT "${pk}"::text AS id, to_jsonb(t) AS row FROM ${q(table)} t WHERE (${where}) ${after === null ? "" : `AND "${pk}"::text > $1`} ORDER BY "${pk}"::text LIMIT ${BATCH}`,
      after === null ? [] : [after],
    );
    if (!rows.length) return;
    yield rows;
    after = rows[rows.length - 1]!.id;
  }
}

const upsert = async (target: Pool, spec: Spec, columns: string[], rows: Row[]) => {
  const set = columns.filter((c) => c !== spec.pk).map((c) => `"${c}" = EXCLUDED."${c}"`);
  const conflict = set.length ? `DO UPDATE SET ${set.join(", ")} WHERE (t.*) IS DISTINCT FROM (EXCLUDED.*)` : "DO NOTHING";
  const result = await target.query(
    `INSERT INTO ${q(spec.table)} AS t SELECT * FROM jsonb_populate_recordset(null::${q(spec.table)}, $1::jsonb) ON CONFLICT ("${spec.pk}") ${conflict}`,
    [JSON.stringify(rows)],
  );
  return Number(result.rowCount);
};

const columnsOf = async (pool: Pool, table: string) =>
  (
    await pool.query<{ column_name: string }>(
      "SELECT column_name FROM information_schema.columns WHERE table_schema = 'content_graph' AND table_name = $1 ORDER BY ordinal_position",
      [table],
    )
  ).rows.map((r) => r.column_name);

const IDENTITIES = [
  { table: "source_key", id: "record_id", keys: ["dataset", "upstream_key"] },
  { table: "kanji", id: "id", keys: ["literal"] },
];

const findOtherId = async (source: Pool, target: Pool, { table, id, keys }: (typeof IDENTITIES)[number]): Promise<string | undefined> => {
  if (!(await columnsOf(target, table)).length) return undefined;
  const { rows } = await source.query<{ row: Row }>(`SELECT to_jsonb(t) AS row FROM ${q(table)} t`);
  const sameKey = keys.map((k) => `t."${k}" = s."${k}"`).join(" AND ");
  for (let start = 0; start < rows.length; start += BATCH) {
    const clash = await target.query<{ name: string }>(
      `SELECT concat_ws(':', ${keys.map((k) => `t."${k}"`).join(", ")}) AS name FROM ${q(table)} t
       JOIN jsonb_populate_recordset(null::${q(table)}, $1::jsonb) s ON ${sameKey} WHERE t."${id}" <> s."${id}" LIMIT 1`,
      [JSON.stringify(rows.slice(start, start + BATCH).map((r) => r.row))],
    );
    if (clash.rows[0]) return `${table} ${clash.rows[0].name}`;
  }
  return undefined;
};

const refuseOtherIds = async (source: Pool, target: Pool) => {
  for (const identity of IDENTITIES) {
    const clash = await findOtherId(source, target, identity);
    if (clash) {
      throw new Error(
        `content:publish matches records by id, and the target holds the same content under other ids (first found: ${clash}). Publishing would add a second copy. Nothing was written. Change the target in place instead, for example with pnpm content:import --online`,
      );
    }
  }
};

export const publishContent = async (source: Pool, target: Pool, migrations: Migration[]): Promise<PublishReport> => {
  await refuseOtherIds(source, target);
  const migrated = await migrate(target, migrations);
  return { migrated, tables: await copyContent(source, target) };
};

const copyContent = async (source: Pool, target: Pool): Promise<TableReport[]> => {
  const copied = new Map<string, Set<string>>();
  const tables: TableReport[] = [];
  for (const [spec, where] of plan()) {
    const ids = new Set<string>();
    copied.set(spec.table, ids);
    tables.push(await copyTable({ source, target, spec, where, copied, ids }));
  }
  return tables;
};

const plan = (): [Spec, string][] => {
  const liveProvenance = PUBLISHED.filter((s) => s.lifecycle)
    .map((s) => `SELECT provenance_id FROM ${q(s.table)} WHERE ${LIVE}`)
    .join(" UNION ");
  return [[PROVENANCE, `id IN (${liveProvenance})`], ...PUBLISHED.map((s): [Spec, string] => [s, s.lifecycle ? LIVE : "true"])];
};

type TableJob = { source: Pool; target: Pool; spec: Spec; where: string; copied: Map<string, Set<string>>; ids: Set<string> };

const copyTable = async ({ source, target, spec, where, copied, ids }: TableJob): Promise<TableReport> => {
  const columns = await columnsOf(target, spec.table);
  const report: TableReport = { table: spec.table, read: 0, copied: 0, changed: 0 };
  const parentsCopied = (row: Row) =>
    spec.refs(row).every(([tables, id]) => id == null || tables.split("|").some((table) => copied.get(table)!.has(String(id))));
  for await (const page of pages(source, spec.table, spec.pk, where)) {
    const keep = page.filter(({ row }) => parentsCopied(row));
    for (const { id, row } of keep) {
      ids.add(id);
    }
    report.read += page.length;
    report.copied += keep.length;
    if (keep.length) report.changed += await upsert(target, spec, columns, keep.map((k) => k.row));
  }
  return report;
};
