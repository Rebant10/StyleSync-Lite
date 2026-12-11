import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { MongoClient } from "mongodb";
import { config } from "../config.js";
import { applyUpdate, matches, sortDocs } from "./query.js";

export const newId = () => crypto.randomBytes(12).toString("hex");

const COLLECTIONS = ["users", "clothes", "outfits", "plans"];
const clone = (v) => (v === undefined ? v : structuredClone(v));

function createFileDriver(filePath) {
  let state = Object.fromEntries(COLLECTIONS.map((c) => [c, []]));
  if (fs.existsSync(filePath)) {
    try {
      state = { ...state, ...JSON.parse(fs.readFileSync(filePath, "utf8")) };
    } catch (e) {
      const backup = `${filePath}.corrupt-${Date.now()}`;
      fs.copyFileSync(filePath, backup);
      console.error(`[db] Could not parse ${filePath}; backed up to ${backup}`, e.message);
    }
  }

  const persist = () => {
    const tmp = `${filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(state));
    fs.renameSync(tmp, filePath);
  };

  const collection = (name) => {
    if (!state[name]) state[name] = [];
    const rows = () => state[name];
    return {
      async find(filter = {}, { sort, limit, skip = 0 } = {}) {
        let out = rows().filter((d) => matches(d, filter));
        out = sortDocs(out, sort).slice(skip, limit ? skip + limit : undefined);
        return clone(out);
      },
      async findOne(filter = {}) {
        return clone(rows().find((d) => matches(d, filter)) || null);
      },
      async countDocuments(filter = {}) {
        return rows().filter((d) => matches(d, filter)).length;
      },
      async insertOne(doc) {
        const now = new Date().toISOString();
        const row = { _id: newId(), createdAt: now, updatedAt: now, ...clone(doc) };
        rows().push(row);
        persist();
        return clone(row);
      },
      async insertMany(docs) {
        const now = new Date().toISOString();
        const created = docs.map((d) => ({ _id: newId(), createdAt: now, updatedAt: now, ...clone(d) }));
        rows().push(...created);
        persist();
        return clone(created);
      },
      async updateOne(filter, update, { upsert = false } = {}) {
        let row = rows().find((d) => matches(d, filter));
        if (!row && upsert) {
          row = { _id: newId(), createdAt: new Date().toISOString(), ...Object.fromEntries(Object.entries(filter).filter(([k, v]) => !k.startsWith("$") && typeof v !== "object")) };
          rows().push(row);
        }
        if (!row) return null;
        applyUpdate(row, update);
        row.updatedAt = new Date().toISOString();
        persist();
        return clone(row);
      },
      async updateMany(filter, update) {
        const hits = rows().filter((d) => matches(d, filter));
        hits.forEach((row) => {
          applyUpdate(row, update);
          row.updatedAt = new Date().toISOString();
        });
        if (hits.length) persist();
        return hits.length;
      },
      async deleteOne(filter) {
        const idx = rows().findIndex((d) => matches(d, filter));
        if (idx === -1) return 0;
        rows().splice(idx, 1);
        persist();
        return 1;
      },
      async deleteMany(filter) {
        const before = rows().length;
        state[name] = rows().filter((d) => !matches(d, filter));
        const removed = before - state[name].length;
        if (removed) persist();
        return removed;
      },
    };
  };

  return { kind: "file", location: filePath, collection };
}

async function createMongoDriver(uri) {
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 6000 });
  await client.connect();
  // Atlas connection strings often name no database; then it's "stylesync" rather than the driver's "test".
  const database = client.db(process.env.MONGODB_DB || /^mongodb(?:\+srv)?:\/\/[^/]+\/([^?]+)/.exec(uri)?.[1] || "stylesync");
  await database.collection("users").createIndex({ email: 1 }, { unique: true });
  await database.collection("clothes").createIndex({ userId: 1 });
  await database.collection("outfits").createIndex({ userId: 1 });
  await database.collection("outfits").createIndex({ shareId: 1 }, { sparse: true });
  await database.collection("plans").createIndex({ userId: 1, date: 1 }, { unique: true });

  const collection = (name) => {
    const col = database.collection(name);
    return {
      find: (filter = {}, { sort, limit, skip } = {}) => {
        let cursor = col.find(filter);
        if (sort) cursor = cursor.sort(sort);
        if (skip) cursor = cursor.skip(skip);
        if (limit) cursor = cursor.limit(limit);
        return cursor.toArray();
      },
      findOne: (filter = {}) => col.findOne(filter),
      countDocuments: (filter = {}) => col.countDocuments(filter),
      async insertOne(doc) {
        const now = new Date().toISOString();
        const row = { _id: newId(), createdAt: now, updatedAt: now, ...doc };
        await col.insertOne(row);
        return row;
      },
      async insertMany(docs) {
        const now = new Date().toISOString();
        const rows = docs.map((d) => ({ _id: newId(), createdAt: now, updatedAt: now, ...d }));
        if (rows.length) await col.insertMany(rows);
        return rows;
      },
      async updateOne(filter, update, { upsert = false } = {}) {
        const ops = Object.keys(update).some((k) => k.startsWith("$")) ? { ...update } : { $set: update };
        ops.$set = { ...(ops.$set || {}), updatedAt: new Date().toISOString() };
        if (upsert) ops.$setOnInsert = { _id: newId(), createdAt: new Date().toISOString() };
        return col.findOneAndUpdate(filter, ops, { returnDocument: "after", upsert });
      },
      async updateMany(filter, update) {
        const ops = Object.keys(update).some((k) => k.startsWith("$")) ? update : { $set: update };
        const res = await col.updateMany(filter, ops);
        return res.modifiedCount;
      },
      async deleteOne(filter) {
        return (await col.deleteOne(filter)).deletedCount;
      },
      async deleteMany(filter) {
        return (await col.deleteMany(filter)).deletedCount;
      },
    };
  };

  return { kind: "mongo", location: uri.replace(/\/\/[^@]*@/, "//***@"), collection };
}

let driver = null;

export async function initDb() {
  if (config.mongoUri) {
    try {
      driver = await createMongoDriver(config.mongoUri);
      console.log(`[db] Connected to MongoDB (${driver.location})`);
      return driver;
    } catch (e) {
      console.warn(`[db] MongoDB unavailable (${e.message}). Falling back to local JSON store.`);
    }
  }
  driver = createFileDriver(path.join(config.dataDir, "stylesync-db.json"));
  console.log(`[db] Using local JSON store at ${driver.location}`);
  return driver;
}

export function dbInfo() {
  return { kind: driver?.kind || "none" };
}

export const db = new Proxy(
  {},
  {
    get(_t, name) {
      if (!driver) throw new Error("Database not initialised");
      return driver.collection(String(name));
    },
  },
);
