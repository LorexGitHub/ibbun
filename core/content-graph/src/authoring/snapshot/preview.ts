import type { Row, Store, TableName } from "../store.ts";

type Fields = Record<string, unknown>;
type Layer = { rows: Map<string, Fields | null>; index: Map<string, Map<unknown, Set<string>>> };

const KEYS: Partial<Record<TableName, string[]>> = {
  sourceKey: ["dataset", "upstreamKey"],
  grammarPoint: ["studyItemId"],
  levelProcess: ["process"],
  computedLevel: ["recordId"],
};

const keyOf = (name: TableName, row: Fields) => (KEYS[name] || ["id"]).map((column) => row[column]).join("\0");
const matches = (row: Fields, where: object) => Object.entries(where).every(([column, value]) => row[column] === value);

const indexed = (layer: Layer, column: string) => {
  const known = layer.index.get(column);
  if (known) return known;
  const built = new Map<unknown, Set<string>>();
  layer.index.set(column, built);
  for (const [key, row] of layer.rows) if (row) built.set(row[column], (built.get(row[column]) || new Set()).add(key));
  return built;
};

const set = (layer: Layer, key: string, row: Fields | null) => {
  layer.rows.set(key, row);
  if (row) for (const [column, index] of layer.index) index.set(row[column], (index.get(row[column]) || new Set()).add(key));
};

// why: the circuit breaker must judge a whole run before its first write, and no transaction can hold a whole run
export const previewStore = (real: Store): Store => {
  const layers = new Map<TableName, Layer>();
  const layerOf = (name: TableName) => {
    const layer = layers.get(name) || { rows: new Map(), index: new Map() };
    layers.set(name, layer);
    return layer;
  };

  const rows = async <N extends TableName>(name: N, where: object = {}) => {
    const layer = layerOf(name);
    const base = (await real.rows(name, where)).filter((row) => !layer.rows.has(keyOf(name, row as Fields)));
    const [first] = Object.entries(where);
    const keys = first ? [...(indexed(layer, first[0]).get(first[1]) || [])] : [...layer.rows.keys()];
    const own = keys.flatMap((key) => {
      const row = layer.rows.get(key);
      return row && matches(row, where) ? [{ ...row }] : [];
    });
    return [...base, ...own] as Row<N>[];
  };

  const write = async (name: TableName, where: object, change: (row: Fields) => Fields | null) => {
    for (const row of (await rows(name, where)) as Fields[]) set(layerOf(name), keyOf(name, row), change(row));
  };

  const unused = async (): Promise<never> => {
    throw new Error("an import preview cannot do this");
  };
  const store: Store = {
    ...real,
    claim: unused,
    removeByIds: unused,
    bumpVersion: unused,
    rows,
    pick: async (name, columns, where = {}) =>
      (await rows(name, where)).map((row) => Object.fromEntries(columns.map((c) => [c, (row as Fields)[c as string]]))) as never,
    insert: async (name, added) => {
      for (const row of added as Fields[]) set(layerOf(name), keyOf(name, row), { ...row });
    },
    update: (name, where, patch) => write(name, where, (row) => ({ ...row, ...patch })),
    remove: (name, where) => write(name, where, () => null),
    forceBumpVersion: async () => 1,
    atomically: (work) => work(store),
  };
  return store;
};
