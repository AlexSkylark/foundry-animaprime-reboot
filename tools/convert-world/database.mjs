/** Foundry's databases: one record for each document, also for those inside another, under `!scenes.tokens!<scene>.<token>`. */
import { ClassicLevel } from "classic-level";

const open = async (folder) => {
  const database = new ClassicLevel(folder, { keyEncoding: "utf8", valueEncoding: "utf8", createIfMissing: false });
  await database.open();
  return database;
};

/**
 * @param {string} folder
 * @param {(key: string) => void} onDamaged  Told of each record that is no document. It is left out.
 * @returns {Promise<Map<string, object>>}
 */
export async function readRecords(folder, onDamaged) {
  const database = await open(folder);
  const records = new Map();
  try {
    for await (const [key, text] of database.iterator()) {
      try {
        const document = JSON.parse(text);
        if (!/^![\w.]+![^!]+$/.test(key) || !document || typeof document !== "object") throw new Error("no document");
        records.set(key, document);
      } catch {
        onDamaged(key);
      }
    }
  } finally {
    await database.close();
  }
  return records;
}

/** Makes the database hold these records and nothing else. */
export async function writeRecords(folder, records) {
  const database = await open(folder);
  try {
    const batch = database.batch();
    for await (const key of database.keys()) if (!records.has(key)) batch.del(key);
    for (const [key, document] of records) batch.put(key, JSON.stringify(document));
    await batch.write();
  } finally {
    await database.close();
  }
}
