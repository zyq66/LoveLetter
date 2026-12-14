#!/usr/bin/env node

import cloudbase from '@cloudbase/js-sdk';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';

const ENV_ID = 'loveapp-d0gwjimribc470041';
const STORAGE_BUCKET = '6c6f-loveapp-d0gwjimribc470041-1423004109';
const PAGE_SIZE = 50;
const MIGRATION_VERSION = 2;

function parseArgs(argv) {
  const flags = new Set(argv);
  return {
    apply: flags.has('--apply'),
    dryRun: !flags.has('--apply'),
    limit: readNumberFlag(argv, '--limit') ?? Infinity,
  };
}

function readNumberFlag(argv, name) {
  const index = argv.indexOf(name);
  if (index < 0) return undefined;
  const raw = argv[index + 1];
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? value : undefined;
}

function makeStorage() {
  const store = new Map();
  return {
    getItem: key => store.get(key) ?? null,
    setItem: (key, value) => { store.set(key, value); },
    removeItem: key => { store.delete(key); },
    clear: () => { store.clear(); },
    key: index => Array.from(store.keys())[index] ?? null,
    get length() { return store.size; },
  };
}

if (typeof globalThis.localStorage === 'undefined') globalThis.localStorage = makeStorage();
if (typeof globalThis.sessionStorage === 'undefined') globalThis.sessionStorage = makeStorage();

async function initDb() {
  const app = cloudbase.init({
    env: ENV_ID,
  });

  await app.auth({ persistence: 'none' }).anonymousAuthProvider().signIn();
  return app.database();
}

async function fetchAllPhotos(db) {
  const rows = [];
  let offset = 0;

  while (true) {
    const result = await db.collection('photos').skip(offset).limit(PAGE_SIZE).get();
    const batch = Array.isArray(result.data) ? result.data : [];
    if (batch.length === 0) break;
    rows.push(...batch);
    offset += batch.length;
    if (batch.length < PAGE_SIZE) break;
  }

  return rows;
}

function normalizeUrl(value) {
  return String(value || '').trim();
}

function isVideo(doc) {
  return doc.mediaType === 'video';
}

function shouldMigrate(doc) {
  if (doc.mediaMigrationVersion >= MIGRATION_VERSION) return false;
  if (isVideo(doc)) return false;
  return !!normalizeUrl(doc.originalUrl || doc.url);
}

function inferLabel(doc) {
  return doc.caption?.trim() || doc.id || doc._id || 'unknown';
}

async function downloadBuffer(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`download failed ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

async function uploadJpeg(app, buffer, cloudPath, tempDir) {
  const bucket = app.storage.from(STORAGE_BUCKET);
  const result = await bucket.upload(cloudPath, buffer, { upsert: true });
  return {
    url: `https://${STORAGE_BUCKET}.tcb.qcloud.la/${cloudPath}`,
    fileId: result?.data?.id || result?.data?.fullPath || result?.data?.path || '',
    cloudPath,
  };
}

async function migrateDoc(app, db, doc, apply, tempDir) {
  const sourceUrl = normalizeUrl(doc.originalUrl || doc.url);
  const imageBuffer = await downloadBuffer(sourceUrl);
  const jpeg = await sharp(imageBuffer).rotate().jpeg({ quality: 88 }).toBuffer();
  const thumb = await sharp(jpeg).resize({ width: 720, withoutEnlargement: true }).jpeg({ quality: 74 }).toBuffer();

  const day = new Date(doc.shotAt || doc.date || doc.uploadedAt || Date.now())
    .toISOString()
    .slice(0, 10)
    .replaceAll('-', '/');

  const originalPath = `album/originals/migrate-${day}/${doc.id || doc._id}-original.jpg`;
  const thumbnailPath = `album/thumbnails/migrate-${day}/${doc.id || doc._id}-thumbnail.jpg`;

  const original = apply ? await uploadJpeg(app, jpeg, originalPath, tempDir) : { url: `dry-run://${originalPath}`, fileId: '', cloudPath: originalPath };
  const thumbnail = apply ? await uploadJpeg(app, thumb, thumbnailPath, tempDir) : { url: `dry-run://${thumbnailPath}`, fileId: '', cloudPath: thumbnailPath };

  const update = {
    url: original.url,
    originalUrl: original.url,
    thumbnailUrl: thumbnail.url,
    originalFileId: original.fileId,
    thumbnailFileId: thumbnail.fileId,
    mediaType: 'image',
    mediaMigrationVersion: MIGRATION_VERSION,
    migratedAt: Date.now(),
  };

  if (apply) {
    await db.collection('photos').doc(doc.id || doc._id).update(update);
  }

  return {
    id: doc.id || doc._id,
    label: inferLabel(doc),
    sourceUrl,
    originalPath,
    thumbnailPath,
    applied: apply,
  };
}

async function main() {
  const { apply, limit } = parseArgs(process.argv.slice(2));
  const app = cloudbase.init({ env: ENV_ID });
  await app.auth({ persistence: 'none' }).anonymousAuthProvider().signIn();
  const db = app.database();
  const tempDir = await mkdtemp(path.join(os.tmpdir(), 'loveletter-migrate-'));

  const all = await fetchAllPhotos(db);
  const targets = all.filter(shouldMigrate).slice(0, limit);

  console.log(`[migration] found ${targets.length} image(s) to process${apply ? '' : ' (dry-run)'}`);

  const report = [];
  for (let index = 0; index < targets.length; index += 1) {
    const doc = targets[index];
    process.stdout.write(`[${index + 1}/${targets.length}] ${inferLabel(doc)} ... `);
    try {
      const item = await migrateDoc(app, db, doc, apply, tempDir);
      report.push(item);
      console.log(apply ? 'done' : 'preview');
    } catch (error) {
      console.log(`failed: ${error.message || String(error)}`);
    }
  }

  console.log(JSON.stringify(report, null, 2));
  if (!apply) {
    console.log('\nRun again with --apply to write the migrated JPEGs back to CloudBase.');
  }

  await rm(tempDir, { recursive: true, force: true });
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
