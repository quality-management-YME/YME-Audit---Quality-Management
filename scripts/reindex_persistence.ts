import fs from 'fs';
import path from 'path';
import { initDataStore, persistToDisk, getObjectives } from '../src/server/dataStore';
import { mapResponsavelToDepartment } from '../src/utils/excelParser';

console.log('--- RE-INDEXING PERSISTENCE ---');
initDataStore();

const objectives = getObjectives();
console.log(`Loaded ${objectives.length} objectives.`);

// Re-map responsavel to primaryDepartment with updated comprehensive classifier
let updatedCount = 0;
for (const obj of objectives) {
  const { primaryDepartment, sharedDepartments } = mapResponsavelToDepartment(obj.responsavel);
  if (obj.primaryDepartment !== primaryDepartment) {
    console.log(`Re-mapped ${obj.id} (${obj.title.slice(0, 30)}...): "${obj.primaryDepartment}" -> "${primaryDepartment}" (resp: "${obj.responsavel}")`);
    obj.primaryDepartment = primaryDepartment;
    obj.sharedDepartments = sharedDepartments;
    updatedCount++;
  }
}

persistToDisk();
console.log(`Successfully re-indexed persistence. Re-mapped: ${updatedCount} objectives.`);
