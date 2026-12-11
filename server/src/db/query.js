// Minimal Mongo-style query/update evaluation used by the JSON file driver.

export function getPath(obj, dotted) {
  return dotted.split(".").reduce((acc, key) => (acc == null ? undefined : acc[key]), obj);
}

function setPath(obj, dotted, value) {
  const keys = dotted.split(".");
  let cur = obj;
  for (let i = 0; i < keys.length - 1; i++) {
    if (cur[keys[i]] == null || typeof cur[keys[i]] !== "object") cur[keys[i]] = {};
    cur = cur[keys[i]];
  }
  cur[keys[keys.length - 1]] = value;
}

function unsetPath(obj, dotted) {
  const keys = dotted.split(".");
  let cur = obj;
  for (let i = 0; i < keys.length - 1; i++) {
    if (cur[keys[i]] == null) return;
    cur = cur[keys[i]];
  }
  delete cur[keys[keys.length - 1]];
}

const eq = (a, b) => (a instanceof Date || b instanceof Date ? +new Date(a) === +new Date(b) : a === b);

function matchValue(actual, cond) {
  if (cond && typeof cond === "object" && !Array.isArray(cond) && !(cond instanceof Date)) {
    return Object.entries(cond).every(([op, val]) => {
      switch (op) {
        case "$in":
          return Array.isArray(actual) ? actual.some((a) => val.includes(a)) : val.includes(actual);
        case "$nin":
          return Array.isArray(actual) ? !actual.some((a) => val.includes(a)) : !val.includes(actual);
        case "$ne":
          return Array.isArray(actual) ? !actual.includes(val) : !eq(actual, val);
        case "$gt": return actual > val;
        case "$gte": return actual >= val;
        case "$lt": return actual < val;
        case "$lte": return actual <= val;
        case "$exists": return (actual !== undefined) === Boolean(val);
        default: return false;
      }
    });
  }
  if (Array.isArray(actual)) return actual.some((a) => eq(a, cond));
  return eq(actual, cond);
}

export function matches(doc, filter = {}) {
  return Object.entries(filter).every(([key, cond]) => {
    if (key === "$or") return cond.some((sub) => matches(doc, sub));
    if (key === "$and") return cond.every((sub) => matches(doc, sub));
    return matchValue(getPath(doc, key), cond);
  });
}

export function applyUpdate(doc, update) {
  const ops = Object.keys(update).some((k) => k.startsWith("$")) ? update : { $set: update };
  for (const [op, fields] of Object.entries(ops)) {
    for (const [key, val] of Object.entries(fields || {})) {
      const current = getPath(doc, key);
      switch (op) {
        case "$set": setPath(doc, key, val); break;
        case "$unset": unsetPath(doc, key); break;
        case "$inc": setPath(doc, key, (Number(current) || 0) + val); break;
        case "$push": {
          const arr = Array.isArray(current) ? current : [];
          if (val && typeof val === "object" && "$each" in val) {
            arr.push(...val.$each);
            if (typeof val.$slice === "number") arr.splice(0, Math.max(0, arr.length - Math.abs(val.$slice)));
          } else arr.push(val);
          setPath(doc, key, arr);
          break;
        }
        case "$addToSet": {
          const arr = Array.isArray(current) ? current : [];
          if (!arr.some((a) => eq(a, val))) arr.push(val);
          setPath(doc, key, arr);
          break;
        }
        case "$pull": {
          const arr = Array.isArray(current) ? current : [];
          setPath(doc, key, arr.filter((a) => !matchValue(a, val)));
          break;
        }
        default:
          throw new Error(`Unsupported update operator ${op}`);
      }
    }
  }
  return doc;
}

export function sortDocs(docs, sort) {
  if (!sort) return docs;
  const entries = Object.entries(sort);
  return docs.sort((a, b) => {
    for (const [key, dir] of entries) {
      const av = getPath(a, key);
      const bv = getPath(b, key);
      if (av === bv) continue;
      if (av === undefined) return 1;
      if (bv === undefined) return -1;
      return (av > bv ? 1 : -1) * (dir < 0 ? -1 : 1);
    }
    return 0;
  });
}
