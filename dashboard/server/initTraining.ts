import { ensureTrainingInitialized, getTrainingDir } from './storage.js';

ensureTrainingInitialized();
console.log('Training directory initialized at:', getTrainingDir());
